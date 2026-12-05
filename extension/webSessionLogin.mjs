import {WEB_SESSION_PATH,WEB_SESSION_TYPE,webSessionOrigins} from '../src/lib/extensionSessionConfig.mjs';

const KEY='webSessionRequestV1',TTL=120000;
export function installWebSessionLogin({chrome,auth,projectId,validate,commit,now=()=>Date.now(),random=()=>crypto.randomUUID()+crypto.randomUUID()}){
 const origins=webSessionOrigins(projectId);let busy=false;
 const read=async()=>(await chrome.storage.session.get(KEY))[KEY];
 const erase=()=>chrome.storage.session.remove([KEY]);
 const validSender=(sender,pending)=>{
  try{const u=new URL(sender.url);return origins.includes(u.origin)&&u.pathname===WEB_SESSION_PATH&&sender.frameId===0&&Number.isInteger(sender.tab?.id)&&sender.tab.id===pending.tabId&&(!sender.origin||sender.origin===u.origin);}catch{return false;}
 };
 return {
  async begin(){
   if(busy)throw Error('Đang kết nối tài khoản web.');
   if(!origins.length)throw Error('Thiếu địa chỉ web Khách Ơi.');
   await auth.authStateReady();
   const nonce=random(),pending={nonce,uid:auth.currentUser?.uid||null,expiresAt:now()+TTL,tabId:null};
   await chrome.storage.session.set({[KEY]:pending});
   try{
    // Reuse the first-party origin actually signed in on the PC. The two
    // default Hosting domains have separate browser persistence.
    const tabs=await chrome.tabs.query?.({url:origins.map(o=>o+'/*')})||[];
    const existing=tabs.filter(t=>{try{return origins.includes(new URL(t.url).origin);}catch{return false;}}).sort((a,b)=>Number(b.active)-Number(a.active)||(b.lastAccessed||0)-(a.lastAccessed||0))[0];
    const origin=existing?new URL(existing.url).origin:origins[0];
    const fragment=new URLSearchParams({extension:chrome.runtime.id,request:nonce});
    const tab=await chrome.tabs.create({url:origin+WEB_SESSION_PATH+'#'+fragment.toString(),active:true});
    if((await read())?.nonce===nonce)await chrome.storage.session.set({[KEY]:{...pending,tabId:tab.id}});
    return {opened:true};
   }catch{await erase();throw Error('Không mở được web Khách Ơi.');}
  },
  async cancel(){await erase();},
  async receive(message,sender){
   if(message?.type!==WEB_SESSION_TYPE)throw Error('Yêu cầu kết nối không hợp lệ.');
   const pending=await read();
   if(!pending||pending.expiresAt<=now()||message.request!==pending.nonce||message.projectId!==projectId||!validSender(sender,pending))throw Error('Yêu cầu kết nối không hợp lệ hoặc đã hết hạn. Bấm lại từ extension.');
   if(busy)throw Error('Đang kết nối tài khoản web.');
   busy=true;
   try{
    await auth.authStateReady();
    if((auth.currentUser?.uid||null)!==pending.uid)throw Error('Tài khoản extension đã thay đổi. Bấm kết nối lại.');
    const result=await validate(message.session);
    const current=await read();
    if(current?.nonce!==pending.nonce||pending.expiresAt<=now()||(auth.currentUser?.uid||null)!==pending.uid)throw Error('Yêu cầu đã bị hủy hoặc tài khoản đã thay đổi.');
    await erase(); // One use, consumed before changing extension authentication.
    await commit(result,pending.uid);
    return {connected:true,uid:result.profile.uid,name:result.profile.displayName,role:result.profile.role};
   }finally{busy=false;}
  }
 };
}
