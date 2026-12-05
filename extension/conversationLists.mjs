const active=new Set(['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER']);
const terminal=new Set(['SAPO_ORDERED','NO_ORDER']);
export function splitConversationLists(rows=[],history=[]){
 const current=rows.filter(t=>active.has(t.status));
 const currentIds=new Set(current.map(t=>t.id));
 const done=[...new Map([...history,...rows].filter(t=>terminal.has(t.status)&&!currentIds.has(t.id)).map(t=>[t.id,t])).values()].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
 return {current,done,all:[...current,...done]};
}
export const needsFirstHistory=(view,context)=>['current','history'].includes(view)&&!!context?.conversation&&!!context?.user&&!context.historyLoaded&&!context.historyBusy&&typeof context.loadHistory==='function';
// A successful known write can patch the shared pages without another query.
export function rememberConversationChange(history=[],change){
 if(!change?.task?.id)return history;
 const rest=history.filter(t=>t.id!==change.task.id);
 return terminal.has(change.status)?[...rest,{...change.task,status:change.status,...(change.status==='SAPO_ORDERED'?{sapoOrderCode:String(change.code||'').trim()}: {})}]:rest;
}
