import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, signInWithEmailAndPassword, signOut, updateCurrentUser } from 'firebase/auth/web-extension';
import { getFirestore, collection, getDocs, getDoc, doc, addDoc, serverTimestamp, query, where, orderBy, documentId, limit, startAfter, runTransaction, increment } from 'firebase/firestore/lite';
import {installHandoffWorker} from './handoffWorker.js';
import { parseConversation, taskMatches, isOpenTask, normalizedName, makeTask } from '../src/lib/conversation.mjs';
import {ACTIVE_STATUSES,SALE_STATUSES,canDesign,nextDesign,nextOrder,designOpenPatch,statusPatch,designTime,createdTime,waitingTime} from '../src/lib/workQueue.mjs';
import {depositState,depositProgress,markDeposit,resetDeposit,depositMatches} from './depositQueue.mjs';
import {installWebSessionLogin} from './webSessionLogin.mjs';
import {validateWebSession} from './webSessionAdapter.mjs';

const app = initializeApp({
  apiKey:import.meta.env.VITE_FIREBASE_API_KEY, authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID, appId:import.meta.env.VITE_FIREBASE_APP_ID
});
const auth = initializeAuth(app,{persistence:indexedDBLocalPersistence});
const db = getFirestore(app);
const supported = host => /^[a-z0-9-]+\.(mysapo\.net|mysapogo\.com)$/.test(host);
const allowed = c => c && supported(c.tenant) ? c : null;
const TTL=60000, PAGE=20;
let profileCache=null, readyCache=null, generation=0, sessionGeneration=0;
let queueFlight=null;
let authChanging=false;
const queueKey=(uid,role)=>'quickTask:queue:'+uid+':'+role;
const flowKey=(uid,tab)=>'quickTask:flow:'+uid+':'+tab;
const flowLocks=new Set(),depositLocks=new Set();
const inflight=new Map();
const reset=()=>{profileCache=null;readyCache=null;generation++;sessionGeneration++;inflight.clear();queueFlight=null;};
const keyFor=(uid,key)=>'quickTask:'+uid+':'+key;
let cacheQueue=Promise.resolve();
async function clearSession(notify=true) {
  reset();
  await cacheQueue.catch(()=>{});
  const all=await chrome.storage.session.get(null);
  await chrome.storage.session.remove(Object.keys(all).filter(k=>k.startsWith('quickTask:')));
  if(notify)await chrome.storage.local.set({authRevision:Date.now()});
}
async function profile(force=false) {
  await auth.authStateReady();
  const uid=auth.currentUser?.uid;
  if(!uid)return null;
  if(!force&&profileCache?.uid===uid&&Date.now()-profileCache.time<TTL)return profileCache.user;
  const snap=await getDoc(doc(db,'users',uid));
  if(auth.currentUser?.uid!==uid)throw new Error('Tài khoản đã thay đổi.');
  const data=snap.data();
  const user=data?.active===true&&['SALE','ADMIN','DESIGNER'].includes(data.role)?{...data,uid,displayName:data.displayName||data.name||data.username||''}:null;
  profileCache={uid,time:Date.now(),user};
  return user;
}
async function assertReady(uid) {
  if(readyCache?.uid===uid&&Date.now()-readyCache.time<TTL)return;
  const snap=await getDoc(doc(db,'system','conversationIndexV1'));
  if(snap.data()?.complete!==true)throw new Error('Admin cần hoàn tất chuẩn hóa task cũ trong Dữ liệu hệ thống trước khi dùng extension.');
  readyCache={uid,time:Date.now()};
}
async function cached(uid,key) {
  const id=keyFor(uid,key);
  try {
    const row=(await chrome.storage.session.get(id))[id];
    return row&&Array.isArray(row.rows)&&Date.now()-row.time<TTL?row:null;
  } catch { return null; }
}
async function saveCache(uid,key,rows) {
  const id=keyFor(uid,key),epoch=generation;
  const work=cacheQueue.catch(()=>{}).then(async()=>{
    if(epoch!==generation||auth.currentUser?.uid!==uid)return;
    const all=await chrome.storage.session.get(null);
    const old=Object.entries(all).filter(([k])=>k.startsWith('quickTask:')&&!k.startsWith('quickTask:queue:')&&!k.startsWith('quickTask:flow:')&&k!==id).sort((a,b)=>b[1].time-a[1].time);
    await chrome.storage.session.remove(old.filter(([,v],i)=>i>=49||Date.now()-v.time>TTL).map(([k])=>k));
    await chrome.storage.session.set({[id]:{time:Date.now(),rows}});
  });
  cacheQueue=work;await work;
}
function compact(rows,c) {
  return rows.filter(t=>taskMatches(t,c)).map(t=>({id:t.id,name:String(t.name||''),status:t.status,createdByUid:t.createdByUid||'',createdAt:t.conversationSortMs||0,linkClickCount:t.linkClickCount||0,...(t.status==='SAPO_ORDERED'?{sapoOrderCode:String(t.sapoOrderCode||'')}: {})})).sort((a,b)=>b.createdAt-a.createdAt);
}
async function activeTasks(uid,c,force=false) {
  const id=keyFor(uid,c.conversationKey);
  if(inflight.has(id))return inflight.get(id);
  const previous=!force&&await cached(uid,c.conversationKey);
  if(previous)return previous.rows;
  if(inflight.has(id))return inflight.get(id);
  const epoch=generation;
  const promise=getDocs(query(collection(db,'tasks'),where('conversationKey','==',c.conversationKey),where('status','in',ACTIVE_STATUSES))).then(async snap=>{
    if(epoch!==generation||auth.currentUser?.uid!==uid)throw new Error('Phiên đã thay đổi.');
    const rows=compact(snap.docs.map(d=>({...d.data(),id:d.id})),c);
    try{await saveCache(uid,c.conversationKey,rows);}catch{}return rows;
  }).finally(()=>{if(inflight.get(id)===promise)inflight.delete(id);});
  inflight.set(id,promise);return promise;
}
async function history(c,cursor) {
  const clauses=[where('conversationKey','==',c.conversationKey),where('status','in',['SAPO_ORDERED','NO_ORDER']),orderBy('conversationSortMs','desc'),orderBy(documentId(),'desc')];
  if(cursor) {
    if(!Number.isFinite(cursor.ms)||typeof cursor.id!=='string'||!cursor.id||cursor.id.includes('/'))throw new Error('Trang lịch sử không hợp lệ.');
    clauses.push(startAfter(cursor.ms,cursor.id));
  }
  const snap=await getDocs(query(collection(db,'tasks'),...clauses,limit(PAGE)));
  const last=snap.docs.at(-1);
  return {rows:compact(snap.docs.map(d=>({...d.data(),id:d.id})),c),next:snap.size===PAGE?{ms:last.data().conversationSortMs,id:last.id}:null};
}
function supportedPage(raw){
  try{const u=new URL(raw);return u.protocol==='https:'&&supported(u.hostname)&&!u.port&&!u.username&&!u.password&&/^\/admin\/apps\/socials?-channel\/[a-z0-9-]+\/[a-z0-9-]+\/?$/i.test(u.pathname);}catch{return false;}
}
function queueRow(d){
  const t=d.data();return {id:d.id,name:String(t.name||''),url:t.url,status:t.status,createdByUid:t.createdByUid||'',createdByName:t.createdByName||'',linkClickCount:t.linkClickCount||0,createdAt:createdTime(t),lastDesignOpenedAt:designTime(t),saleWaitingAt:waitingTime(t)};
}
async function workRows(user,force=false){
  const id=queueKey(user.uid,user.role);
  let entry;try{entry=(await chrome.storage.session.get(id))[id];}catch{}
  if(entry&&Array.isArray(entry.rows)&&Date.now()-entry.time<TTL&&!force)return entry.rows;
  if(queueFlight?.id===id)return queueFlight.promise;
  const epoch=generation;
  const promise=getDocs(query(collection(db,'tasks'),where('status','in',ACTIVE_STATUSES))).then(async snap=>{
    if(epoch!==generation||auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');
    const rows=snap.docs.map(queueRow).filter(t=>allowed(parseConversation(t.url)));
    const work=cacheQueue.catch(()=>{}).then(async()=>{
      if(epoch!==generation||auth.currentUser?.uid!==user.uid)return;
      await chrome.storage.session.set({[id]:{time:Date.now(),rows}});
    });
    cacheQueue=work;try{await work;}catch{}
    if(epoch!==generation||auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');
    return rows;
  }).finally(()=>{if(queueFlight?.promise===promise)queueFlight=null;});
  queueFlight={id,promise};return promise;
}
async function invalidateWork(user,c){
  generation++;queueFlight=null;inflight.clear();
  try{await cacheQueue.catch(()=>{});await chrome.storage.session.remove([queueKey(user.uid,user.role),...(c?[keyFor(user.uid,c.conversationKey)]:[])]);}catch{}
  try{await chrome.storage.local.set({workRevision:Date.now()});}catch{}
}
// Patch the shared active queue without extending its original TTL. A write
// never needs to fetch all active tasks again just to update one known row.
async function updateWork(user,id,task,c){
  generation++;queueFlight=null;inflight.clear();
  const epoch=sessionGeneration,key=queueKey(user.uid,user.role);
  const work=cacheQueue.catch(()=>{}).then(async()=>{
    if(epoch!==sessionGeneration||auth.currentUser?.uid!==user.uid)return;
    let refreshFailed=false;
    // Resolve server timestamps with one serialized point read. Approximating
    // the design clock would make the next transaction reject our own cache.
    if(task&&ACTIVE_STATUSES.includes(task.status)){
      try{task=(await getDoc(doc(db,'tasks',id))).data()||task;}catch{refreshFailed=true;}
    }
    if(epoch!==sessionGeneration||auth.currentUser?.uid!==user.uid)return;
    const entry=(await chrome.storage.session.get(key))[key];
    if(refreshFailed)await chrome.storage.session.remove([key]);
    else if(entry&&Array.isArray(entry.rows)){
      const rows=entry.rows.filter(t=>t.id!==id);
      if(task&&ACTIVE_STATUSES.includes(task.status)&&allowed(parseConversation(task.url)))rows.push(queueRow({id,data:()=>task}));
      await chrome.storage.session.set({[key]:{time:entry.time,rows}});
    }
    if(c)await chrome.storage.session.remove([keyFor(user.uid,c.conversationKey)]);
  });
  cacheQueue=work;try{await work;}catch{}
  try{await chrome.storage.local.set({workRevision:crypto.randomUUID()});}catch{}
}
async function getFlow(uid,tabId){
 if(!Number.isInteger(tabId))return null;
 try{return (await chrome.storage.session.get(flowKey(uid,tabId)))[flowKey(uid,tabId)]||null;}catch{return null;}
}
async function putFlow(uid,tabId,flow){
 if(!Number.isInteger(tabId))throw Error('Không tìm thấy tab làm việc.');
 const epoch=sessionGeneration;
 const work=cacheQueue.catch(()=>{}).then(async()=>{
   if(auth.currentUser?.uid!==uid||epoch!==sessionGeneration)throw Error('Phiên đã thay đổi.');
   await chrome.storage.session.set({[flowKey(uid,tabId)]:flow});
 });cacheQueue=work;await work;
}
async function navigate(ctx,user,target,flow){
 const epoch=sessionGeneration;
 const guard=()=>{if(epoch!==sessionGeneration||auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');};
 const same=ctx.tabId&&supportedPage(ctx.url)&&new URL(ctx.url).hostname===new URL(target.url).hostname;
 let tabId=ctx.tabId;
 if(!same){const tab=await chrome.tabs.create({url:'about:blank',active:true});tabId=tab.id;}
 guard();
 await putFlow(user.uid,tabId,{...flow,key:parseConversation(target.url).conversationKey,resume:true});
 guard();
 await chrome.tabs.update(tabId,{url:target.url,active:true});
 return tabId;
}
async function context(sender, trusted, targetId, allowList=false, requestedKey=undefined) {
  let tab;
  if(trusted) {
    if(Number.isInteger(targetId)) tab=await chrome.tabs.get(targetId);
    else [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  } else {
    if(sender.frameId!==0 || !Number.isInteger(sender.tab?.id)) throw new Error('Nguồn không hợp lệ.');
    const original=allowed(parseConversation(sender.url));
    tab=await chrome.tabs.get(sender.tab.id);
    const current=allowed(parseConversation(tab.url));
    if(!supportedPage(sender.url)||!supportedPage(tab.url)||new URL(sender.url).hostname!==new URL(tab.url).hostname)throw Error('Trang Sapo không hợp lệ.');
    if(!allowList && (!current || (requestedKey!==undefined ? requestedKey!==current.conversationKey : !original||original.conversationKey!==current.conversationKey)))throw Error('Hội thoại đã thay đổi.');
  }
  return {tabId:tab?.id,url:tab?.url||'',conversation:allowed(parseConversation(tab?.url))};
}
// Review marks are per account/browser, never a Firestore write.
const depositKey=uid=>'depositReview.v1:'+uid;
async function readDeposit(uid){return depositState((await chrome.storage.local.get(depositKey(uid)))[depositKey(uid)]);}
async function saveDeposit(uid,epoch,state){
 if(auth.currentUser?.uid!==uid||epoch!==sessionGeneration)throw Error('Phiên đã thay đổi.');
 await chrome.storage.local.set({[depositKey(uid)]:state});
}
async function depositFlows(uid){
 const entries=await chrome.storage.session.get(null),flows=[];
 for(const [key,flow] of Object.entries(entries)){
  if(!key.startsWith('quickTask:flow:'+uid+':')||flow?.mode!=='deposit'||!flow.id)continue;
  const tabId=Number(key.slice(key.lastIndexOf(':')+1));
  try{await chrome.tabs.get(tabId);flows.push({...flow,tabId});}
  catch{await chrome.storage.session.remove([key]);}
 }
 return flows;
}
async function depositFlow(m,ctx,user,sender,trusted){
 const uid=user.uid,epoch=sessionGeneration,flow=await getFlow(uid,ctx.tabId);
 if(flow?.mode==='order'&&flow.id)throw Error('Hoàn tất hoặc bỏ qua đơn đang giữ chỗ trước.');
 const active=flow?.mode==='deposit'&&flow.id?flow:null;
 const all=active?active.all:m.scope==='all';
 let checks=await readDeposit(uid);
 const guard=()=>{if(auth.currentUser?.uid!==uid||epoch!==sessionGeneration)throw Error('Phiên đã thay đổi.');};
 guard();
 if(m.type==='RESET_DEPOSIT'){
  if((await depositFlows(uid)).length)throw Error('Hoàn tất hoặc bỏ lượt kiểm tra ở các tab trước.');
  await saveDeposit(uid,epoch,resetDeposit(checks,all));return {reset:true};
 }
 if(m.type==='CANCEL_DEPOSIT'){
  if(!active||m.id!==active.id)throw Error('Không có lượt kiểm tra đang mở.');
  await putFlow(uid,ctx.tabId,{mode:'deposit',id:null,all,resume:false});return {skipped:true};
 }
 async function openNext(existing=null){
  const others=(await depositFlows(uid)).filter(f=>f.tabId!==ctx.tabId);
  const rows=await workRows(user);guard();
  const next=existing||depositProgress(rows.filter(t=>!others.some(f=>f.id===t.id)),uid,all,checks).next;
  if(!next)return depositProgress(rows,uid,all,checks).next?{reserved:true}:{empty:true};
  const target=(await getDoc(doc(db,'tasks',next.id))).data();guard();
  const key=allowed(parseConversation(target?.url))?.conversationKey;
  const pick=existing||{id:next.id,waitingAt:waitingTime(next),all,key};
  if(!key||!depositMatches(target,pick,user,key)){
   await invalidateWork(user,key?parseConversation(target.url):null);
   throw Error('Task đợi cọc đã thay đổi. Hãy kiểm tra lại danh sách.');
  }
  const tabId=await navigate(ctx,user,target,{mode:'deposit',id:pick.id,name:target.name,waitingAt:pick.waitingAt,all});
  if(Number.isInteger(ctx.tabId)&&tabId!==ctx.tabId)await putFlow(uid,ctx.tabId,{mode:'deposit',id:null,all,resume:false});
  return {opened:true};
 }
 if(m.type==='NEXT_DEPOSIT')return openNext(active);
 if(m.type!=='CHECK_DEPOSIT'||!active||m.id!==active.id||m.key!==active.key||ctx.conversation?.conversationKey!==active.key||typeof m.received!=='boolean')throw Error('Hãy mở đúng hội thoại đang kiểm tra cọc.');
 const ref=doc(db,'tasks',active.id);
 let task,patch;
 const validate=async t=>{
  guard();const live=await context(sender,trusted,ctx.tabId,true);guard();
  if(!depositMatches(t,active,user,live.conversation?.conversationKey)||!live.conversation||parseConversation(t?.url)?.conversationKey!==active.key)throw Error('Task hoặc hội thoại đã thay đổi.');
 };
 if(m.received){
  await runTransaction(db,async tx=>{
   task=(await tx.get(ref)).data();
   const claim=(await tx.get(doc(db,'orderClaims',active.id))).data();
   if(claim?.expiresAt>Date.now())throw Error('Task đang được giữ chỗ lên đơn.');
   await validate(task);patch=statusPatch(task,'WAITING_ORDER','',user,serverTimestamp());tx.update(ref,patch);
  });
  await putFlow(uid,ctx.tabId,{mode:'deposit',id:null,all,resume:false});
  await updateWork(user,active.id,{...task,...patch,saleWaitingAt:Date.now()},parseConversation(task.url));
  return {changed:true};
 }
 task=(await getDoc(ref)).data();await validate(task);
 checks=markDeposit(checks,{...task,id:active.id},uid,all,Date.now());
 await saveDeposit(uid,epoch,checks);
 await putFlow(uid,ctx.tabId,{mode:'deposit',id:null,all,resume:false});
 return {checked:true,...await openNext()};
}

async function orderFlow(m,ctx,user,sender,trusted){
 const flow=await getFlow(user.uid,ctx.tabId);
 if(flow?.mode==='deposit'&&flow.id)throw Error('Hoàn tất hoặc bỏ lượt kiểm tra cọc trước.');
 const current=flow?.mode==='order'?flow:null;
 const all=m.scope==='all';
 const sameScope=!!current&&current.all===all;
 const skip=sameScope?(current.skip||[]):[];
 if(m.type==='RESET_ORDER'){
   if(current?.id)throw Error('Hãy hoàn tất hoặc bỏ qua đơn đang xử lý.');
   await putFlow(user.uid,ctx.tabId,{mode:'order',id:null,all,skip:[],started:false,resume:false});return {reset:true};
 }
 if(m.type==='START_CURRENT_ORDER'){
   if(current?.id)throw Error('Hoàn tất hoặc bỏ qua đơn đang xử lý trước.');
   if(typeof m.id!=='string'||!m.id||m.id.length>1500||m.id.includes('/')||['.','..'].includes(m.id))throw Error('Task không hợp lệ.');
   if(!ctx.conversation||m.key!==ctx.conversation.conversationKey)throw Error('Hội thoại đã thay đổi.');
   const token=crypto.randomUUID();let target,expiresAt;
   await runTransaction(db,async tx=>{
     const ref=doc(db,'tasks',m.id),lease=doc(db,'orderClaims',m.id);
     target=(await tx.get(ref)).data();const claim=(await tx.get(lease)).data();
     if(auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');
     if(!target||!ACTIVE_STATUSES.includes(target.status)||target.status!==m.expectedStatus||!allowed(parseConversation(target.url))||parseConversation(target.url)?.conversationKey!==m.key)throw Error('Task hoặc hội thoại đã thay đổi. Làm mới danh sách.');
     if(!all&&target.createdByUid!==user.uid)throw Error('Chọn Tất cả để lên đơn hỗ trợ nhân viên khác.');
     if(claim?.expiresAt>Date.now())throw Error('Task đang được nhân viên hoặc tab khác giữ chỗ.');
     if((await context(sender,trusted,ctx.tabId,true)).conversation?.conversationKey!==m.key)throw Error('Hội thoại đã thay đổi.');
     expiresAt=Date.now()+5*60000;tx.set(lease,{uid:user.uid,token,expiresAt});
   });
   try{
     await putFlow(user.uid,ctx.tabId,{mode:'order',id:m.id,name:target.name,key:m.key,token,expiresAt,all,skip,started:true,resume:true,direct:true,expectedStatus:target.status});
   }catch(error){await releaseOrder(user,m.id,token);throw error;}
   return {opened:true};
 }
 if(m.type==='NEXT_ORDER'){
   if(current?.id)throw Error('Đang có đơn chưa hoàn tất. Hãy mở lại hội thoại hoặc bỏ qua.');
   const rows=await workRows(user),excluded=[...skip];
   // Bounded point reads, no scan of history or background polling. An atomic
   // lease prevents two PCs (including the same login) selecting the same order.
   for(let attempt=0;attempt<20;attempt++){
     const candidate=nextOrder(rows,user.uid,{all,skip:excluded});
     if(!candidate)return {empty:true};
     excluded.push(candidate.id);
     const token=crypto.randomUUID();let target,claimed=false,expiresAt;
     try{await runTransaction(db,async tx=>{
       const ref=doc(db,'tasks',candidate.id),lease=doc(db,'orderClaims',candidate.id);
       target=(await tx.get(ref)).data();const claim=(await tx.get(lease)).data();claimed=false;
       if(auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');
       if(!target||target.status!=='WAITING_ORDER'||(!all&&target.createdByUid!==user.uid)||!allowed(parseConversation(target.url)))return;
       if(claim?.expiresAt>Date.now())return;
       expiresAt=Date.now()+5*60000;tx.set(lease,{uid:user.uid,token,expiresAt});claimed=true;
     });}catch(error){
       if(error?.code!=='permission-denied')throw error;
       const claim=(await getDoc(doc(db,'orderClaims',candidate.id))).data();
       if(!(claim?.expiresAt>Date.now()&&claim.token!==token))throw error;
       claimed=false;
     }
     if(!claimed)continue;
     try{await navigate(ctx,user,target,{mode:'order',id:candidate.id,name:target.name,token,expiresAt,all,skip,started:true});}
     catch(error){await releaseOrder(user,candidate.id,token);throw error;}
     return {opened:true};
   }
   throw Error('Các đơn ưu tiên đang được giữ chỗ. Làm mới hoặc thử lại sau.');
 }
 if(!current?.id||m.id!==current.id)throw Error('Không có đơn đang xử lý.');
 if(m.type==='RENEW_ORDER'){
   let expiresAt;
   await runTransaction(db,async tx=>{
     const ref=doc(db,'orderClaims',current.id),claim=(await tx.get(ref)).data();
     const task=(await tx.get(doc(db,'tasks',current.id))).data();
     if(task?.status!==(current.expectedStatus||'WAITING_ORDER')||claim?.uid!==user.uid||claim?.token!==current.token)throw Error('Lượt giữ chỗ đã thay đổi. Bỏ qua và chọn lại đơn.');
     expiresAt=Date.now()+5*60000;tx.set(ref,{uid:user.uid,token:current.token,expiresAt});
   });
   await putFlow(user.uid,ctx.tabId,{...current,expiresAt});return {renewed:true};
 }
 if(m.type==='SKIP_ORDER'){
   await releaseOrder(user,current.id,current.token);
   await putFlow(user.uid,ctx.tabId,{...current,id:null,skip:[...new Set([...(current.skip||[]),current.id])],resume:false});return {skipped:true};
 }
 if(ctx.conversation?.conversationKey!==current.key||m.key!==current.key)throw Error('Hãy quay lại đúng hội thoại của đơn đang xử lý.');
 let task,patch;
 await runTransaction(db,async tx=>{
   const ref=doc(db,'tasks',current.id),snap=await tx.get(ref);task=snap.data();
   const lease=doc(db,'orderClaims',current.id),claim=(await tx.get(lease)).data();
   if(!current.token||claim?.uid!==user.uid||claim?.token!==current.token)throw Error('Lượt giữ chỗ đã thay đổi. Bỏ qua và chọn lại đơn trước khi xử lý.');
   if(claim.expiresAt<=Date.now())throw Error('Đã hết thời gian giữ chỗ. Gia hạn trước khi xác nhận mã đơn.');
   if(!task||task.status!==(current.expectedStatus||'WAITING_ORDER')||(!current.all&&task.createdByUid!==user.uid)||parseConversation(task.url)?.conversationKey!==current.key||auth.currentUser?.uid!==user.uid)throw Error('Đơn đã được xử lý hoặc thay đổi. Kiểm tra trước khi tạo đơn khác.');
   const live=await context(sender,trusted,ctx.tabId,true);
   if(live.conversation?.conversationKey!==current.key)throw Error('Hội thoại đã thay đổi.');
   patch=statusPatch(task,m.type==='REJECT_ORDER'?'NO_ORDER':'SAPO_ORDERED',m.code,user,serverTimestamp());
   tx.update(ref,patch);tx.delete(lease);
 });
 try{await putFlow(user.uid,ctx.tabId,{...current,id:null,started:true,resume:false});}catch{}
 await updateWork(user,current.id,{...task,...patch},parseConversation(task.url));return {changed:true};
}
async function releaseOrder(user,id,token){
 await runTransaction(db,async tx=>{
   const ref=doc(db,'orderClaims',id),claim=(await tx.get(ref)).data();
   if(claim?.uid===user.uid&&claim.token===token)tx.delete(ref);
 });
}
async function handle(m,sender) {
  const trusted=sender.url===chrome.runtime.getURL('popup.html') || sender.url?.startsWith(chrome.runtime.getURL('popup.html')+'?');
  if(sender.id!==chrome.runtime.id) throw new Error('Nguồn không hợp lệ.');
  if(m.type==='LOGIN_WEB'){
    if(!trusted)throw Error('Chỉ kết nối từ cửa sổ tiện ích.');
    if(authChanging)throw Error('Đang thay đổi tài khoản.');
    return webSessionLogin.begin();
  }
  if(m.type==='HANDOFF_DIAGNOSTICS'){
    if(!trusted)throw Error('Chỉ kiểm tra kết nối từ cửa sổ tiện ích.');
    await auth.authStateReady();
    return {diagnostics:handoffWorker?.diagnostics()||{status:'unavailable'}};
  }
  if(m.type==='LOGIN' || m.type==='LOGOUT') {
    if(!trusted) throw new Error('Chỉ đăng nhập từ cửa sổ tiện ích.');
    if(authChanging)throw Error('Đang thay đổi tài khoản.');
    authChanging=true;
    try{
    await webSessionLogin?.cancel();
    await auth.authStateReady();
    if(m.type==='LOGOUT') {await signOut(auth);await clearSession();return {};}
    const username=String(m.username||'').trim().toLowerCase();
    if(!username || username.includes('@')) throw new Error('Nhập tên tài khoản Khách Ơi.');
    await clearSession();
    try {
      await signInWithEmailAndPassword(auth,username+'@task.local',String(m.password||''));
      const user=await profile();
      if(!user) throw new Error('Tài khoản chưa hoạt động hoặc chưa được cấp quyền trong ứng dụng.');
      return {user:{name:user.displayName,role:user.role}};
    } catch(error) {
      await signOut(auth);await clearSession();throw error;
    }
    }finally{authChanging=false;}
  }
  if(m.type==='OPEN_LOGIN') {
    if(!trusted) await context(sender,false,undefined,true);
    await chrome.tabs.create({url:chrome.runtime.getURL('popup.html')});return {};
  }
  if(m.type==='RESUME_FLOW'){
    const ctx=await context(sender,trusted,m.tabId,true);
    await auth.authStateReady();
    const uid=auth.currentUser?.uid;
    const flow=uid&&await getFlow(uid,ctx.tabId);
    return {resume:!!(flow?.resume&&flow.key===ctx.conversation?.conversationKey),flow:flow?.key===ctx.conversation?.conversationKey?flow:null};
  }
  if(['WORK','OPEN_TASK','NEXT_TASK','SET_STATUS','NEXT_ORDER','START_CURRENT_ORDER','FINISH_ORDER','REJECT_ORDER','SKIP_ORDER','RESET_ORDER','RENEW_ORDER','NEXT_DEPOSIT','CHECK_DEPOSIT','CANCEL_DEPOSIT','RESET_DEPOSIT'].includes(m.type)){
    const ctx=await context(sender,trusted,m.tabId,true);
    const user=await profile(m.type!=='WORK');
    if(!user)return {user:null,rows:[]};
    if(m.uid!==undefined&&m.uid!==user.uid)throw Error('Tài khoản đã thay đổi.');
    if(m.type==='WORK'){
      const epoch=sessionGeneration;
      const rows=await workRows(user,m.refresh===true);
      const flow=await getFlow(user.uid,ctx.tabId),depositChecks=await readDeposit(user.uid);
      if(epoch!==sessionGeneration||auth.currentUser?.uid!==user.uid)throw Error('Phiên đã thay đổi.');
      return {user:{name:user.displayName,role:user.role,uid:user.uid},rows,flow,depositChecks};
    }
    const currentUid=user.uid;
    if(['NEXT_DEPOSIT','CHECK_DEPOSIT','CANCEL_DEPOSIT','RESET_DEPOSIT'].includes(m.type)){
      const lock=flowKey(user.uid,ctx.tabId);if(flowLocks.has(lock)||depositLocks.has(user.uid))throw Error('Đang kiểm tra cọc, vui lòng thử lại.');
      flowLocks.add(lock);depositLocks.add(user.uid);try{return await depositFlow(m,ctx,user,sender,trusted);}finally{flowLocks.delete(lock);depositLocks.delete(user.uid);}
    }
    if(['NEXT_ORDER','START_CURRENT_ORDER','FINISH_ORDER','REJECT_ORDER','SKIP_ORDER','RESET_ORDER','RENEW_ORDER'].includes(m.type)){
      const lock=flowKey(user.uid,ctx.tabId);if(flowLocks.has(lock))throw Error('Đang xử lý, vui lòng thử lại.');flowLocks.add(lock);
      try{return await orderFlow(m,ctx,user,sender,trusted);}finally{flowLocks.delete(lock);}
    }
    const idValid=id=>typeof id==='string'&&id.length>0&&id.length<=1500&&!id.includes('/')&&!['.','..'].includes(id);
    if(m.type==='SET_STATUS'){
      if(m.quick&&(!m.key||!['WAITING_DEPOSIT','WAITING_ORDER','NO_ORDER'].includes(m.status)||(!canDesign(user.role)&&m.status!=='NO_ORDER')))throw Error('Thao tác nhanh không hợp lệ.');
      if(!idValid(m.id))throw Error('Task không hợp lệ.');
      if(m.key&&m.key!==ctx.conversation?.conversationKey)throw Error('Hội thoại đã thay đổi.');
      let changed,patch;
      await runTransaction(db,async tx=>{
        const ref=doc(db,'tasks',m.id),snap=await tx.get(ref),task=snap.data();
        const claim=(await tx.get(doc(db,'orderClaims',m.id))).data();
        if(claim?.expiresAt>Date.now())throw Error('Task đang được giữ chỗ lên đơn. Hoàn tất hoặc bỏ qua trong bảng lên đơn trước.');
        if(!task||!allowed(parseConversation(task.url))||task.status!==m.expectedStatus||auth.currentUser?.uid!==currentUid)throw Error('Task đã thay đổi. Làm mới danh sách.');
        if(m.key&&parseConversation(task.url)?.conversationKey!==m.key)throw Error('Không đúng hội thoại.');
        if(m.quick&&m.scope!=='all'&&task.createdByUid!==user.uid)throw Error('Chọn Tất cả để hỗ trợ task của nhân viên khác.');
        if(m.key&&(await context(sender,trusted,ctx.tabId,true)).conversation?.conversationKey!==m.key)throw Error('Hội thoại đã thay đổi.');
        patch=statusPatch(task,m.status,m.code,user,serverTimestamp());
        tx.update(ref,patch);changed=task;
      });
      await updateWork(user,m.id,{...changed,...patch,saleWaitingAt:patch.saleWaitingAt?Date.now():changed.saleWaitingAt},parseConversation(changed.url));return {changed:true};
    }
    let candidate;
    if(m.type==='NEXT_TASK'){
      const flow=await getFlow(user.uid,ctx.tabId);if(flow?.id&&['order','deposit'].includes(flow.mode))throw Error('Hoàn tất hoặc bỏ lượt đang xử lý trước.');
      if(!canDesign(user.role))throw Error('Chỉ thiết kế hoặc admin được mở hàng đợi thiết kế.');
      const rows=await workRows(user);
      candidate=nextDesign(m.scope==='mine'?rows.filter(t=>t.createdByUid===user.uid):rows,ctx.conversation?.conversationKey||null);
      if(!candidate)return {empty:true};
    }else{
      if(!idValid(m.id))throw Error('Task không hợp lệ.');
      candidate={id:m.id,status:m.expectedStatus};
    }
    let target;
    const designClick=user.role==='DESIGNER'&&(m.type==='NEXT_TASK'||(m.type==='OPEN_TASK'&&m.expectedStatus==='DESIGNING'&&m.purpose!=='order'));
    if(designClick){
      await runTransaction(db,async tx=>{
        const ref=doc(db,'tasks',candidate.id),snap=await tx.get(ref),task=snap.data();
        if(!task||!allowed(parseConversation(task.url))||auth.currentUser?.uid!==currentUid)throw Error('Task không còn khả dụng.');
        if(candidate.status&&task.status!==candidate.status)throw Error('Task đã đổi trạng thái. Làm mới danh sách.');
        if(m.type==='NEXT_TASK'&&(task.status!=='DESIGNING'||(task.linkClickCount||0)!==candidate.linkClickCount||designTime(task)!==candidate.lastDesignOpenedAt))throw Error('Đồng nghiệp vừa mở task này. Làm mới danh sách rồi thử lại.');
        tx.update(ref,designOpenPatch(user,serverTimestamp(),increment));target=task;
      }).catch(async e=>{await invalidateWork(user,null);throw e;});
    }else{
      const snap=await getDoc(doc(db,'tasks',candidate.id));target=snap.data();
      if(!target||!allowed(parseConversation(target.url))||(candidate.status&&target.status!==candidate.status)||auth.currentUser?.uid!==currentUid)throw Error('Task đã thay đổi.');
    }
    if(designClick)await updateWork(user,candidate.id,{...target,linkClickCount:(Number(target.linkClickCount)||0)+1,lastDesignOpenedAt:Date.now()},parseConversation(target.url));
    if(m.type==='NEXT_TASK')await navigate(ctx,user,target,{mode:'design',id:candidate.id});
    else if(ctx.tabId&&supportedPage(ctx.url)&&new URL(ctx.url).hostname===new URL(target.url).hostname)await chrome.tabs.update(ctx.tabId,{url:target.url,active:true});
    else await chrome.tabs.create({url:target.url});
    return {opened:true};
  }
  if(!['CONTEXT','BADGE','HISTORY','CREATE'].includes(m.type)) throw new Error('Yêu cầu không hợp lệ.');
  const ctx=await context(sender,trusted,m.tabId,m.type==='CONTEXT'&&!m.key,m.key);
  if(m.type==='BADGE') {
    await auth.authStateReady();
    const uid=auth.currentUser?.uid;
    const entry=uid&&ctx.conversation?await cached(uid,ctx.conversation.conversationKey):null;
    return {conversation:ctx.conversation,count:entry?entry.rows.length:null,expiresAt:entry?entry.time+TTL:null};
  }
  const user=await profile(m.type==='CREATE');
  const info=user?{name:user.displayName,role:user.role,uid:user.uid}:null;
  if(!ctx.conversation || !user) return {user:info,conversation:ctx.conversation,tabId:ctx.tabId,rows:[]};
  await assertReady(user.uid);
  if(m.type==='CONTEXT') {
    const rows=await activeTasks(user.uid,ctx.conversation,m.refresh===true);
    return {user:info,conversation:ctx.conversation,tabId:ctx.tabId,rows};
  }
  if(m.key!==ctx.conversation.conversationKey) throw new Error('Đã chuyển khách. Mở lại form để tiếp tục.');
  if(m.type==='HISTORY') {
    const result=await history(ctx.conversation,m.cursor);
    if(auth.currentUser?.uid!==user.uid)throw new Error('Tài khoản đã thay đổi.');
    if((await context(sender,trusted,ctx.tabId,false,m.key)).conversation?.conversationKey!==m.key)throw new Error('Đã chuyển khách. Mở lại lịch sử.');
    return result;
  }
  const name=String(m.name||'').trim();
  if(!name || name.length>300) throw new Error('Nhập tên task từ 1–300 ký tự.');
  const rows=await activeTasks(user.uid,ctx.conversation);
  if(!m.confirmDuplicate && rows.some(t=>isOpenTask(t)&&normalizedName(t.name)===normalizedName(name))) return {duplicate:true};
  const now=await context(sender,trusted,ctx.tabId,false,m.key);
  if(now.conversation?.conversationKey!==m.key || auth.currentUser?.uid!==user.uid) throw new Error('Hội thoại hoặc tài khoản đã thay đổi.');
  const payload=makeTask(name,now.url,user,serverTimestamp(),'EXTENSION');
  const result=await addDoc(collection(db,'tasks'),payload);
  const updated=[{id:result.id,name,status:'DESIGNING',createdByUid:user.uid,createdAt:payload.conversationSortMs},...rows];
  // Cache is an optimization only; do not report a successful write as failed if storage fails.
  try {await updateWork(user,result.id,{...payload,createdAt:Date.now()},ctx.conversation);await saveCache(user.uid,ctx.conversation.conversationKey,updated);}catch{}
  return {created:true,rows:updated};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(!m || typeof m.type!=='string') return false;
  handle(m,sender).then(data=>respond({ok:true,...data}),err=>{
    const action={CREATE:'tạo task',OPEN_TASK:'mở task',NEXT_TASK:'mở task tiếp theo',SET_STATUS:'cập nhật trạng thái',NEXT_ORDER:'giữ chỗ lên đơn',START_CURRENT_ORDER:'giữ chỗ lên đơn khách này',FINISH_ORDER:'xác nhận lên đơn',REJECT_ORDER:'đuổi khách',SKIP_ORDER:'bỏ qua đơn'}[m.type]||'đọc danh sách task';
    respond({ok:false,operation:m.type,code:err?.code||null,error:err?.code==='permission-denied'?`Không có quyền ${action}. Vui lòng liên hệ quản trị viên.`:err?.code?.startsWith('auth/')?'Không đăng nhập được. Kiểm tra tài khoản và mật khẩu.':err?.message||'Có lỗi xảy ra.'});
  });
  return true;
});

chrome.tabs.onRemoved?.addListener(async tabId=>{try{const all=await chrome.storage.session.get(null);await chrome.storage.session.remove(Object.keys(all).filter(k=>k.startsWith('quickTask:flow:')&&k.endsWith(':'+tabId)));}catch{}});

const webSessionLogin=chrome.runtime.onMessageExternal?installWebSessionLogin({chrome,auth,projectId:app.options.projectId,validate:session=>validateWebSession(app,session),commit:async(result,expectedUid)=>{
 if(authChanging||(auth.currentUser?.uid||null)!==expectedUid)throw Error('Tài khoản đã thay đổi. Kết nối lại từ extension.');
 authChanging=true;
 try{await clearSession(false);await updateCurrentUser(auth,result.user);profileCache={uid:result.profile.uid,time:Date.now(),user:result.profile};await chrome.storage.local.set({authRevision:Date.now()});}finally{authChanging=false;}
}}):null;
chrome.runtime.onMessageExternal?.addListener((message,sender,respond)=>{
 webSessionLogin.receive(message,sender).then(result=>respond({ok:true,...result})).catch(error=>respond({ok:false,error:error.code?.startsWith('auth/')?'Phiên web đã hết hạn hoặc không hợp lệ. Đăng nhập lại web Khách Ơi.':error.code?'Không xác minh được quyền tài khoản. Thử lại sau.':error.message}));return true;
});
const handoffWorker=chrome.runtime.onConnect?installHandoffWorker({app,auth,profile,supportedPage,allowed,parseConversation}):null;
