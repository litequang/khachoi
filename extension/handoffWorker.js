import {getFirestore,collection,query,where,onSnapshot} from 'firebase/firestore';
import {reconcileHandoffs,acknowledgeHandoffs,unannouncedHandoffs,markHandoffsAnnounced} from './handoffState.mjs';
import {waitingTime,createdTime} from '../src/lib/workQueue.mjs';
export function installHandoffWorker({app,auth,profile,supportedPage,allowed,parseConversation}){
 const ports=new Map();let uid=null,role=null,stop=null,epoch=0,rows=[],state=null,summary=null,chain=Promise.resolve(),timer=null,lastAlert=0,retryAt=0,displayName='',status='connecting',errorCode='',delivery=null,deliverySeq=0,lastServerSnapshotAt=null,serverRows=0,uidMatches=null;
 const key=(u,r=role)=>r==='DESIGNER'?'designSeenV1:'+u:'handoffSeenV1:'+u;
 function send(port,message){try{port.postMessage(message);return true;}catch{return false;}}
 function payload(){return {type:'handoff',summary:summary?{...summary,displayName}:null,status,errorCode};}
 function publish(){for(const port of ports.keys())send(port,payload());}
 function cancel(){
  epoch++;stop?.();stop=null;uid=null;role=null;displayName='';rows=[];state=null;summary=null;lastServerSnapshotAt=null;serverRows=0;uidMatches=null;clearTimeout(timer);timer=null;delivery=null;retryAt=0;lastAlert=0;status='connecting';errorCode='';publish();
 }
 function serialize(fn){chain=chain.catch(()=>{}).then(fn);return chain;}
 function activePort(){return [...ports].filter(([,p])=>p.visible).sort((a,b)=>b[1].focused-a[1].focused||b[1].at-a[1].at)[0]?.[0];}
 function schedule(){
  if(timer||delivery||!activePort()||!unannouncedHandoffs(state,summary).length)return;
  timer=setTimeout(()=>{timer=null;
   const port=activePort(),keys=unannouncedHandoffs(state,summary);
   if(!port||!keys.length||delivery)return;
   const id=String(epoch)+':'+(++deliverySeq);
   delivery={id,port,keys};
   if(!send(port,{...payload(),animate:true,deliveryId:id})){delivery=null;return;}
   timer=setTimeout(()=>{timer=null;if(delivery?.id===id){delivery=null;lastAlert=Date.now();schedule();}},6000);
  },Math.max(700,5000-(Date.now()-lastAlert)));
 }
 async function ensure(){
  if(!ports.size)return;
  const user=await profile();
  if(!ports.size)return;
  if(!['SALE','DESIGNER'].includes(user?.role)){if(uid)cancel();status=user?'not-subscribed':'signed-out';publish();return;}
  if(uid===user.uid&&role===user.role&&stop){const name=user.displayName||'';if(displayName!==name){displayName=name;publish();}return;}
  if(Date.now()<retryAt)return;
  cancel();uid=user.uid;role=user.role;displayName=user.displayName||'';const captured=++epoch,currentUid=uid,currentRole=role,design=role==='DESIGNER',storeKey=key(currentUid,currentRole);
  try{state=(await chrome.storage.local.get(storeKey))[storeKey]||null;}catch{state=null;}
  if(captured!==epoch||auth.currentUser?.uid!==currentUid||!ports.size)return;
  const fail=error=>{if(captured!==epoch)return;console.warn('Khach Oi handoff listener:',error.code||error.message);stop=null;status='error';errorCode=error.code||'unavailable';retryAt=Date.now()+60000;publish();};
  try{
   const db=getFirestore(app);
   const scoped=design?query(collection(db,'tasks'),where('status','==','DESIGNING'),where('linkClickCount','==',0)):query(collection(db,'tasks'),where('createdByUid','==',currentUid),where('status','in',['WAITING_DEPOSIT','WAITING_ORDER']));
   stop=onSnapshot(scoped,{includeMetadataChanges:true},snap=>{
    if(snap.metadata.fromCache){if(captured===epoch&&status!=='ready'){status='connecting';publish();}return;}
    void serialize(async()=>{
     if(captured!==epoch||auth.currentUser?.uid!==currentUid)return;
     lastServerSnapshotAt=Date.now();serverRows=snap.size;uidMatches=design?null:snap.docs.every(d=>d.data().createdByUid===currentUid);
     rows=snap.docs.map(d=>({id:d.id,...d.data()})).filter(t=>allowed(parseConversation(t.url))).map(t=>({id:t.id,status:t.status,createdByUid:t.createdByUid,updatedByUid:t.updatedByUid,linkClickCount:t.linkClickCount,saleWaitingAt:design?createdTime(t):waitingTime(t)}));
     const next=reconcileHandoffs(state,rows,currentUid,currentRole);state=next.state;summary=next.summary;status='ready';errorCode='';
     await chrome.storage.local.set({[storeKey]:state}).catch(()=>{});
     if(captured!==epoch||auth.currentUser?.uid!==currentUid)return;
     publish();schedule();
    });
   },fail);
  }catch(error){fail(error);}
 }
 chrome.runtime.onConnect?.addListener(port=>{
  const s=port.sender;
  if(port.name!=='khachoi-handoff'||s?.id!==chrome.runtime.id||s.frameId!==0||!supportedPage(s.url))return;
  ports.set(port,{visible:false,focused:0,at:0});
  port.onDisconnect.addListener(()=>{ports.delete(port);if(delivery?.port===port){delivery=null;clearTimeout(timer);timer=null;}if(!ports.size)cancel();else schedule();});
  port.onMessage.addListener(m=>{
   if(!ports.has(port))return;
   if(m?.type==='ping'){
    const entry=ports.get(port);entry.visible=m.visible===true;entry.focused=m.focused===true?1:0;entry.at=Date.now();
    void serialize(ensure).then(schedule).catch(()=>{status='error';errorCode='connection';publish();});return;
   }
   if(m?.type==='shown'&&delivery?.port===port&&delivery.id===m.deliveryId){
    const captured=epoch,keys=delivery.keys;
    clearTimeout(timer);timer=null;delivery=null;lastAlert=Date.now();
    void serialize(async()=>{
     if(captured!==epoch||!uid||!state||auth.currentUser?.uid!==uid)return;
     state=markHandoffsAnnounced(state,keys);
     await chrome.storage.local.set({[key(uid)]:state}).catch(()=>{});if(captured===epoch)schedule();
    });return;
   }
   if(m?.type==='seen'&&Array.isArray(m.keys)&&m.keys.length<=1000){
    const captured=epoch;
    void serialize(async()=>{
     if(captured!==epoch||!uid||!state||auth.currentUser?.uid!==uid)return;
     state=acknowledgeHandoffs(state,m.keys.filter(k=>typeof k==='string'));
     const next=reconcileHandoffs(state,rows,uid,role);state=next.state;summary=next.summary;
     await chrome.storage.local.set({[key(uid)]:state}).catch(()=>{});if(captured===epoch){publish();schedule();}
    });
   }
  });
  send(port,payload());void serialize(ensure).catch(()=>{status='error';errorCode='connection';publish();});
 });
 chrome.storage.onChanged?.addListener((changes,area)=>{if(area==='local'&&changes.authRevision){cancel();void serialize(ensure).catch(()=>{});}});
 // Read-only diagnostics: no extra query, task content, token or persistent log.
 return {stop:cancel,diagnostics:()=>({projectId:app.options.projectId,accountUid:auth.currentUser?.uid||null,listenerUid:uid,listenerRole:role,status,errorCode,lastServerSnapshotAt,serverRows,eligibleRows:rows.length,uidMatches,connectedTabs:ports.size,visibleTabs:[...ports.values()].filter(p=>p.visible).length,unread:(summary?.newDeposit||0)+(summary?.newOrder||0)+(summary?.newDesign||0)})};
}
