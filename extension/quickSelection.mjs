import {transitions} from '../src/lib/workQueue.mjs';
export const quickStatus=kind=>kind==='finish'?'SAPO_ORDERED':kind;
export const quickEligible=(t,kind)=>!!transitions[t.status]?.includes(quickStatus(kind));
// Explicit picker even if only one of multiple tasks supports the requested change.
// An unbound or previously bound draft never silently moves to a new single task.
export function planQuick({rows,key,kind,code='',draftTaskId=null,pinned=null}){
 if(!key||(kind==='finish'&&!code.trim()))return {};
 if(pinned)return quickEligible(pinned,kind)?{target:pinned}:{};
 const eligible=rows.filter(t=>quickEligible(t,kind));
 if(!eligible.length)return {};
 if(rows.length===1&&(kind!=='finish'||draftTaskId===rows[0].id))return {target:eligible[0]};
 return {pending:{key,kind,code:kind==='finish'?code:'',candidates:eligible.map(t=>({id:t.id,status:t.status}))}};
}
export function resolveQuickChoice(pending,rows,key,id){
 if(!pending||pending.key!==key||!id)return null;
 const snapshot=pending.candidates.find(t=>t.id===id);
 const live=rows.find(t=>t.id===id);
 return snapshot&&live&&snapshot.status===live.status&&quickEligible(live,pending.kind)?live:null;
}
