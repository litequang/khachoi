import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth/web-extension';
import { getFirestore, collection, getDocs, getDoc, doc, addDoc, serverTimestamp, query, where, orderBy, documentId, limit, startAfter } from 'firebase/firestore/lite';
import { parseConversation, taskMatches, isOpenTask, normalizedName, makeTask } from '../src/lib/conversation.mjs';

const app = initializeApp({
  apiKey:import.meta.env.VITE_FIREBASE_API_KEY, authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID, appId:import.meta.env.VITE_FIREBASE_APP_ID
});
const auth = initializeAuth(app,{persistence:indexedDBLocalPersistence});
const db = getFirestore(app);
const supported = new Set(['tui-giay-banh-mi-ha-noi.mysapo.net','in-dongduong.mysapogo.com']);
const allowed = c => c && supported.has(c.tenant) ? c : null;
const TTL=60000, PAGE=20;
let profileCache=null, readyCache=null, generation=0;
const inflight=new Map();
const reset=()=>{profileCache=null;readyCache=null;generation++;inflight.clear();};
const keyFor=(uid,key)=>'quickTask:'+uid+':'+key;
let cacheQueue=Promise.resolve();
async function clearSession() {
  reset();
  await cacheQueue.catch(()=>{});
  const all=await chrome.storage.session.get(null);
  await chrome.storage.session.remove(Object.keys(all).filter(k=>k.startsWith('quickTask:')));
  await chrome.storage.local.set({authRevision:Date.now()});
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
    const old=Object.entries(all).filter(([k])=>k.startsWith('quickTask:')&&k!==id).sort((a,b)=>b[1].time-a[1].time);
    await chrome.storage.session.remove(old.filter(([,v],i)=>i>=49||Date.now()-v.time>TTL).map(([k])=>k));
    await chrome.storage.session.set({[id]:{time:Date.now(),rows}});
  });
  cacheQueue=work;await work;
}
function compact(rows,c) {
  return rows.filter(t=>taskMatches(t,c)).map(t=>({id:t.id,name:String(t.name||''),status:t.status,createdAt:t.conversationSortMs||0})).sort((a,b)=>b.createdAt-a.createdAt);
}
async function activeTasks(uid,c,force=false) {
  const id=keyFor(uid,c.conversationKey);
  if(inflight.has(id))return inflight.get(id);
  const previous=!force&&await cached(uid,c.conversationKey);
  if(previous)return previous.rows;
  if(inflight.has(id))return inflight.get(id);
  const epoch=generation;
  const promise=getDocs(query(collection(db,'tasks'),where('conversationKey','==',c.conversationKey),where('status','in',['DESIGNING','WAITING_DEPOSIT']))).then(async snap=>{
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
async function context(sender, trusted, targetId) {
  let tab;
  if(trusted) {
    if(Number.isInteger(targetId)) tab=await chrome.tabs.get(targetId);
    else [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  } else {
    if(sender.frameId!==0 || !Number.isInteger(sender.tab?.id)) throw new Error('Nguồn không hợp lệ.');
    const original=allowed(parseConversation(sender.url));
    tab=await chrome.tabs.get(sender.tab.id);
    const current=allowed(parseConversation(tab.url));
    if(!original || !current || original.conversationKey!==current.conversationKey) throw new Error('Hội thoại đã thay đổi.');
  }
  return {tabId:tab?.id,url:tab?.url||'',conversation:allowed(parseConversation(tab?.url))};
}
async function handle(m,sender) {
  const trusted=sender.url===chrome.runtime.getURL('popup.html') || sender.url?.startsWith(chrome.runtime.getURL('popup.html')+'?');
  if(sender.id!==chrome.runtime.id) throw new Error('Nguồn không hợp lệ.');
  if(m.type==='LOGIN' || m.type==='LOGOUT') {
    if(!trusted) throw new Error('Chỉ đăng nhập từ cửa sổ tiện ích.');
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
  }
  if(m.type==='OPEN_LOGIN') {
    if(!trusted) await context(sender,false);
    await chrome.tabs.create({url:chrome.runtime.getURL('popup.html')});return {};
  }
  if(!['CONTEXT','BADGE','HISTORY','CREATE'].includes(m.type)) throw new Error('Yêu cầu không hợp lệ.');
  const ctx=await context(sender,trusted,m.tabId);
  if(m.type==='BADGE') {
    await auth.authStateReady();
    const uid=auth.currentUser?.uid;
    const entry=uid&&ctx.conversation?await cached(uid,ctx.conversation.conversationKey):null;
    return {conversation:ctx.conversation,count:entry?entry.rows.length:null,expiresAt:entry?entry.time+TTL:null};
  }
  const user=await profile(m.type==='CREATE');
  const info=user?{name:user.displayName,role:user.role}:null;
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
    return result;
  }
  const name=String(m.name||'').trim();
  if(!name || name.length>300) throw new Error('Nhập tên task từ 1–300 ký tự.');
  const rows=await activeTasks(user.uid,ctx.conversation);
  if(!m.confirmDuplicate && rows.some(t=>isOpenTask(t)&&normalizedName(t.name)===normalizedName(name))) return {duplicate:true};
  const now=await context(sender,trusted,ctx.tabId);
  if(now.conversation?.conversationKey!==m.key || auth.currentUser?.uid!==user.uid) throw new Error('Hội thoại hoặc tài khoản đã thay đổi.');
  const payload=makeTask(name,now.url,user,serverTimestamp(),'EXTENSION');
  const result=await addDoc(collection(db,'tasks'),payload);
  const updated=[{id:result.id,name,status:'DESIGNING',createdAt:payload.conversationSortMs},...rows];
  // Cache is an optimization only; do not report a successful write as failed if storage fails.
  try {await saveCache(user.uid,ctx.conversation.conversationKey,updated);}catch{}
  return {created:true,rows:updated};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(!m || typeof m.type!=='string') return false;
  handle(m,sender).then(data=>respond({ok:true,...data}),err=>respond({ok:false,error:err?.code?.startsWith('auth/')?'Không đăng nhập được. Kiểm tra tài khoản và mật khẩu.':err?.message||'Có lỗi xảy ra.'}));
  return true;
});
