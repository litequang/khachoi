export const handoffStages={WAITING_DEPOSIT:'deposit',WAITING_ORDER:'order'};
export function handoffKey(row){return JSON.stringify([row.id,row.status,row.saleWaitingAt||0]);}
export function reconcileHandoffs(previous,rows,uid,role='SALE'){
 const design=role==='DESIGNER';
 const current=rows.filter(r=>design?r.status==='DESIGNING'&&Number(r.linkClickCount)===0&&r.createdByUid!==uid: r.createdByUid===uid&&handoffStages[r.status]).map(r=>({...r,key:handoffKey(r)}));
 const before=new Set(previous?.known||[]),seen=new Set(previous?.seen||[]);
 const known=current.map(r=>r.key);
 // First installation establishes a baseline rather than celebrating old backlog.
 if(!previous)for(const key of known)seen.add(key);
 // A Sale's own transition is not a new handoff notification.
 for(const r of current)if(!design&&!before.has(r.key)&&r.updatedByUid===uid)seen.add(r.key);
 const announced=new Set(previous?.announced||[]);
 const next={known,seen:known.filter(key=>seen.has(key)),announced:known.filter(key=>announced.has(key))};
 const fresh=current.filter(r=>!seen.has(r.key));
 const added=previous?fresh.filter(r=>!before.has(r.key)):[];
 const summary={deposit:0,order:0,newDeposit:0,newOrder:0,items:fresh.map(r=>({id:r.id,key:r.key,status:r.status}))};
 if(design){summary.design=current.length;summary.newDesign=fresh.length;}else{
 for(const r of current)summary[handoffStages[r.status]]++;
 for(const r of fresh)summary[r.status==='WAITING_DEPOSIT'?'newDeposit':'newOrder']++;}
 return {state:next,summary,added:added.length};
}
export function acknowledgeHandoffs(state,keys){
 const valid=new Set(state?.known||[]);return {...state,seen:[...new Set([...(state?.seen||[]),...keys.filter(k=>valid.has(k))])]};
}

export function unannouncedHandoffs(state,summary){
 const announced=new Set(state?.announced||[]);
 return (summary?.items||[]).map(t=>t.key).filter(k=>!announced.has(k));
}
export function markHandoffsAnnounced(state,keys){
 const valid=new Set(state?.known||[]);
 return {...state,announced:[...new Set([...(state?.announced||[]),...keys.filter(k=>valid.has(k))])]};
}
