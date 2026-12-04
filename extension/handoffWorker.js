import {getFirestore,collection,query,where,onSnapshot} from 'firebase/firestore';
import {reconcileHandoffs,acknowledgeHandoffs} from './handoffState.mjs';
import {waitingTime} from '../src/lib/workQueue.mjs';
// Single shared listener for the signed-in SALE. No task collection polling.
export function installHandoffWorker({app,auth,profile,supportedPage,allowed,parseConversation}){
 const ports=new Map();let uid=null,stop=null,epoch=0,rows=[],state=null,summary=null,chain=Promise.resolve(),batchTimer=null,lastAlert=0,queuedAlert=false,retryAt=0;
 let displayName='';
 const key=u=>'handoffSeenV1:'+u;
 function publish(animate=false){
  const active=[...ports].reverse().find(([,p])=>p.visible)?.[0];
  for(const port of ports.keys())try{port.postMessage({type:'handoff',summary:summary?{...summary,displayName}:null,animate:animate&&port===active});}catch{}
 }
 function cancel(){
  epoch++;stop?.();stop=null;uid=null;displayName='';rows=[];state=null;summary=null;clearTimeout(batchTimer);batchTimer=null;queuedAlert=false;retryAt=0;publish();
 }
 function scheduleAlert(){
  queuedAlert=true;if(batchTimer)return;
  batchTimer=setTimeout(()=>{batchTimer=null;if(!queuedAlert)return;queuedAlert=false;lastAlert=Date.now();publish(true);},Math.max(700,5000-(Date.now()-lastAlert)));
 }
 function serialize(fn){chain=chain.catch(()=>{}).then(fn);return chain;}
 async function ensure(){
  if(!ports.size)return;
  const user=await profile();
  if(!ports.size)return;
  if(user?.role!=='SALE'){if(uid)cancel();return;}
  if(uid===user.uid&&stop){const name=user.displayName||'';if(displayName!==name){displayName=name;publish();}return;}
  if(Date.now()<retryAt)return;
  cancel();uid=user.uid;displayName=user.displayName||'';const captured=++epoch,currentUid=uid;
  const storeKey=key(currentUid);
  state=(await chrome.storage.local.get(storeKey))[storeKey]||null;
  if(captured!==epoch||auth.currentUser?.uid!==currentUid||!ports.size)return;
  const db=getFirestore(app);
  stop=onSnapshot(query(collection(db,'tasks'),where('createdByUid','==',currentUid),where('status','in',['WAITING_DEPOSIT','WAITING_ORDER'])),{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache)return; // Never announce a partial cached snapshot.
   void serialize(async()=>{
    if(captured!==epoch||auth.currentUser?.uid!==currentUid)return;
    rows=snap.docs.map(d=>({id:d.id,...d.data()})).filter(t=>allowed(parseConversation(t.url))).map(t=>({id:t.id,status:t.status,createdByUid:t.createdByUid,updatedByUid:t.updatedByUid,saleWaitingAt:waitingTime(t)}));
    const next=reconcileHandoffs(state,rows,currentUid);state=next.state;summary=next.summary;
    await chrome.storage.local.set({[storeKey]:state}).catch(()=>{});
    if(captured!==epoch||auth.currentUser?.uid!==currentUid)return;
    publish();if(next.added)scheduleAlert();
   });
  },error=>{
   if(captured!==epoch)return;
   console.warn('Khach Oi handoff listener:',error.code||error.message);
   stop=null;summary=null;retryAt=Date.now()+60000;publish();
  });
 }
 chrome.runtime.onConnect?.addListener(port=>{
  const s=port.sender;
  if(port.name!=='khachoi-handoff'||s?.id!==chrome.runtime.id||s.frameId!==0||!supportedPage(s.url)){return;}
  ports.set(port,{visible:false});
  port.onDisconnect.addListener(()=>{ports.delete(port);if(!ports.size)cancel();});
  port.onMessage.addListener(m=>{
   if(!ports.has(port))return;
   if(m?.type==='ping'){
    const entry=ports.get(port);entry.visible=m.visible===true;
    // Local heartbeat keeps MV3 worker alive while Sapo is open. No Firestore poll.
    void serialize(ensure).catch(()=>{});return;
   }
   if(m?.type==='seen'&&Array.isArray(m.keys)&&m.keys.length<=1000){
    const captured=epoch;
    void serialize(async()=>{
     if(captured!==epoch||!uid||!state||auth.currentUser?.uid!==uid)return;
     state=acknowledgeHandoffs(state,m.keys.filter(k=>typeof k==='string'));
     const next=reconcileHandoffs(state,rows,uid);state=next.state;summary=next.summary;
     await chrome.storage.local.set({[key(uid)]:state}).catch(()=>{});if(captured===epoch)publish();
    });
   }
  });
  if(summary)publish();void serialize(ensure).catch(()=>{});
 });
 // Authentication transitions clear old counts immediately.
 chrome.storage.onChanged?.addListener((changes,area)=>{if(area==='local'&&changes.authRevision){cancel();void serialize(ensure).catch(()=>{});}});
 return {stop:cancel};
}
