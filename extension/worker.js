import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth/web-extension';
import { getFirestore, collection, getDocs, getDoc, doc, addDoc, serverTimestamp } from 'firebase/firestore/lite';
import { parseConversation, taskMatches, isOpenTask, normalizedName, makeTask } from '../src/lib/conversation.mjs';

const app = initializeApp({
  apiKey:import.meta.env.VITE_FIREBASE_API_KEY, authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID, appId:import.meta.env.VITE_FIREBASE_APP_ID
});
const auth = initializeAuth(app,{persistence:indexedDBLocalPersistence});
const db = getFirestore(app);
const supported = new Set(['tui-giay-banh-mi-ha-noi.mysapo.net','in-dongduong.mysapogo.com']);
const allowed = c => c && supported.has(c.tenant) ? c : null;
let cache = null, inflight = null, generation = 0;
const reset = () => {cache=null; inflight=null; generation++;};
auth.onAuthStateChanged(()=>reset());
async function profile() {
  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  if(!uid) return null;
  const snap = await getDoc(doc(db,'users',uid));
  if(auth.currentUser?.uid !== uid) throw new Error('Tài khoản đã thay đổi.');
  const data=snap.data();
  if(!data?.active || !['SALE','ADMIN'].includes(data.role)) return null;
  return { ...data, uid, displayName:data.displayName || data.name || data.username || '' };
}
async function tasks(uid,force=false) {
  if(!force && cache?.uid===uid && Date.now()-cache.time<120000) return cache.rows;
  if(inflight?.uid===uid) return inflight.promise;
  const epoch=generation;
  const promise=getDocs(collection(db,'tasks')).then(snap=>{
    const rows=snap.docs.map(d=>({...d.data(),id:d.id}));
    if(epoch!==generation || auth.currentUser?.uid!==uid) throw new Error('Phiên đã thay đổi.');
    cache={uid,time:Date.now(),rows}; return rows;
  }).finally(()=>{if(inflight?.promise===promise) inflight=null;});
  inflight={uid,promise}; return promise;
}
function compact(rows,c) {
  return rows.filter(t=>taskMatches(t,c)).map(t=>({id:t.id,name:String(t.name||''),status:t.status,createdAt:t.createdAt?.seconds||0})).sort((a,b)=>b.createdAt-a.createdAt);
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
    if(m.type==='LOGOUT') {await signOut(auth);reset();return {};}
    const username=String(m.username||'').trim().toLowerCase();
    if(!username || username.includes('@')) throw new Error('Nhập tên tài khoản Khách Ơi.');
    await signInWithEmailAndPassword(auth,username+'@task.local',String(m.password||''));
    const user=await profile();
    if(!user) {await signOut(auth);throw new Error('Tài khoản chưa hoạt động hoặc không có vai trò SALE/ADMIN.');}
    return {user:{name:user.displayName,role:user.role}};
  }
  if(m.type==='OPEN_LOGIN') {
    if(!trusted) await context(sender,false);
    await chrome.tabs.create({url:chrome.runtime.getURL('popup.html')});return {};
  }
  if(!['CONTEXT','CREATE'].includes(m.type)) throw new Error('Yêu cầu không hợp lệ.');
  const ctx=await context(sender,trusted,m.tabId);
  const user=await profile();
  const info=user?{name:user.displayName,role:user.role}:null;
  if(!ctx.conversation || !user) return {user:info,conversation:ctx.conversation,tabId:ctx.tabId,rows:[]};
  if(m.type==='CONTEXT') {
    const rows=compact(await tasks(user.uid,m.refresh===true),ctx.conversation);
    return {user:info,conversation:ctx.conversation,tabId:ctx.tabId,rows};
  }
  if(m.key!==ctx.conversation.conversationKey) throw new Error('Đã chuyển khách. Mở lại form để tạo task.');
  const name=String(m.name||'').trim();
  if(!name || name.length>300) throw new Error('Nhập tên task từ 1–300 ký tự.');
  const rows=compact(await tasks(user.uid),ctx.conversation);
  if(!m.confirmDuplicate && rows.some(t=>isOpenTask(t)&&normalizedName(t.name)===normalizedName(name))) return {duplicate:true};
  const now=await context(sender,trusted,ctx.tabId);
  if(now.conversation?.conversationKey!==m.key || auth.currentUser?.uid!==user.uid) throw new Error('Hội thoại hoặc tài khoản đã thay đổi.');
  const payload=makeTask(name,now.url,user,serverTimestamp(),'EXTENSION');
  const result=await addDoc(collection(db,'tasks'),payload);
  const entry={...payload,id:result.id,createdAt:{seconds:Math.floor(Date.now()/1000)}};
  if(cache?.uid===user.uid) cache.rows.unshift(entry);
  return {created:true,rows:[{id:result.id,name,status:'DESIGNING',createdAt:entry.createdAt.seconds},...rows]};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(!m || typeof m.type!=='string') return false;
  handle(m,sender).then(data=>respond({ok:true,...data}),err=>respond({ok:false,error:err?.code?.startsWith('auth/')?'Không đăng nhập được. Kiểm tra tài khoản và mật khẩu.':err?.message||'Có lỗi xảy ra.'}));
  return true;
});
