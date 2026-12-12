// Local-only deposit review history. No task schema changes.
import {waitingTime,saleQueue} from '../src/lib/workQueue.mjs';
export function depositState(value){
 const out=new Map();
 for(const r of Array.isArray(value)?value:[]){
  if(!r||typeof r.id!=='string'||!r.id||r.id.length>1500||r.id.includes('/')||!Number.isFinite(r.waitingAt)||!Number.isFinite(r.at)||r.at<0)continue;
  out.set(r.id,{id:r.id,waitingAt:r.waitingAt,at:r.at,mine:r.mine===true,all:r.all===true});
 }
 return [...out.values()];
}
export const depositRows=(rows,uid,all)=>saleQueue(rows.filter(t=>all||t.createdByUid===uid),'WAITING_DEPOSIT');
export function depositProgress(rows,uid,all,state){
 const items=depositRows(rows,uid,all),flag=all?'all':'mine',records=new Map(depositState(state).map(r=>[r.id,r]));
 const record=t=>{const r=records.get(t.id);return r?.waitingAt===waitingTime(t)?r:null;};
 const pending=items.filter(t=>!record(t)?.[flag]).sort((a,b)=>(record(a)?.at||0)-(record(b)?.at||0)||waitingTime(a)-waitingTime(b)||String(a.id).localeCompare(String(b.id)));
 return {total:items.length,checked:items.length-pending.length,next:pending[0]||null};
}
export function markDeposit(state,t,uid,all,at){
 const list=depositState(state),old=list.find(r=>r.id===t.id&&r.waitingAt===waitingTime(t));
 return [...list.filter(x=>x.id!==t.id),{id:t.id,waitingAt:waitingTime(t),at,mine:!!old?.mine||t.createdByUid===uid,all:!!old?.all||all}];
}
export function resetDeposit(state,all){return depositState(state).map(r=>({...r,[all?'all':'mine']:false}));}
export function depositMatches(task,flow,user,key){
 return !!task&&task.status==='WAITING_DEPOSIT'&&waitingTime(task)===flow.waitingAt&&(flow.all||task.createdByUid===user.uid)&&(!key||flow.key===key);
}
