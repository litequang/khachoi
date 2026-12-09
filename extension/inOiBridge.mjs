// No Firestore reads. Feed only confirmed snapshots already obtained by caller.
export function createInOiBridge({storage,send,activeUid}){
 let tail=Promise.resolve();
 const serial=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
 const key=(uid,target)=>'inoi.bridge.outbox.v2.'+uid+'.'+target;
 const validId=id=>typeof id==='string'&&/^[a-p]{32}$/.test(id);
 async function config(uid){
  const k='inoi.bridge.pair.v1.'+uid;
  const c=(await storage.get(k))[k];
  return c?.enabled===true&&validId(c.extensionId)?c:null;
 }
 async function flushInternal(uid,c){
  if(activeUid()!==uid)return;
  const k=key(uid,c.extensionId),rows=(await storage.get(k))[k]||[];
  while(rows.length&&activeUid()===uid){
   const current=await config(uid);if(current?.extensionId!==c.extensionId)return;
   const msg=rows[0];let ack;
   try{ack=await send(c.extensionId,msg);}catch{return;}
   if(ack?.ok!==true||ack.data?.taskId!==msg.task.id||ack.data?.sourceUpdatedAt?.seconds!==msg.task.updatedAt.seconds||ack.data?.sourceUpdatedAt?.nanoseconds!==msg.task.updatedAt.nanoseconds||!['stored','duplicate','older'].includes(ack.data?.status))return;
   rows.shift();await storage.set({[k]:rows});
  }
 }
 return {
  observe(uid,docs){return serial(async()=>{
   if(activeUid()!==uid)return;
   const c=await config(uid);if(!c)return;
   const k=key(uid,c.extensionId),rows=(await storage.get(k))[k]||[];
   for(const d of docs){
    const t=d.data(),v=t.updatedAt;
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(d.id)||!Number.isSafeInteger(v?.seconds)||!Number.isInteger(v?.nanoseconds))continue;
    if(!['SAPO_ORDERED','NO_ORDER'].includes(t.status))continue;
    const task={id:d.id,updatedAt:{seconds:v.seconds,nanoseconds:v.nanoseconds},state:t.status==='SAPO_ORDERED'?'ACTIVE':'RETIRED'};
    if(task.state==='ACTIVE'){
     if(typeof t.sapoOrderCode!=='string'||!t.sapoOrderCode.trim()||typeof t.url!=='string')continue;
     Object.assign(task,{status:t.status,sapoOrderCode:t.sapoOrderCode,url:t.url});
    }
    const msg={namespace:'khachoi-inoi',version:1,type:'task.changed',task};
    if(!rows.some(x=>JSON.stringify(x)===JSON.stringify(msg)))rows.push(msg);
   }
   if(activeUid()!==uid)return;
   if(rows.length>5000)throw Error('In Oi bridge queue full; manual recovery required');
   await storage.set({[k]:rows});
   await flushInternal(uid,c);
  });},
  flush(uid){return serial(async()=>{const c=await config(uid);if(c)await flushInternal(uid,c);});}
 };
}
