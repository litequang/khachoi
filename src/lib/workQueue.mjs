import { historyTime, parseConversation } from './conversation.mjs';
export const ACTIVE_STATUSES=['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'];
export const SALE_STATUSES=['WAITING_DEPOSIT','WAITING_ORDER'];
export const canDesign=role=>['DESIGNER','ADMIN'].includes(role);
export const unopened=t=>!(Number(t.linkClickCount)>0);
export const createdTime=t=>historyTime(t.createdAt)||historyTime(t.updatedAt);
export const designTime=t=>historyTime(t.lastDesignOpenedAt)||historyTime(t.updatedAt)||createdTime(t);
export const waitingTime=t=>historyTime(t.saleWaitingAt)||historyTime(t.designCompletedAt)||createdTime(t);
export const compareDesign=(a,b)=>Number(!unopened(a))-Number(!unopened(b))||(unopened(a)?createdTime(a)-createdTime(b):designTime(a)-designTime(b))||String(a.id).localeCompare(String(b.id));
export const designQueue=rows=>rows.filter(t=>t.status==='DESIGNING').sort(compareDesign);
export const nextDesign=(rows,currentKey)=>designQueue(rows).find(t=>!currentKey||parseConversation(t.url)?.conversationKey!==currentKey)||null;
export const saleQueue=(rows,status)=>rows.filter(t=>t.status===status).sort((a,b)=>waitingTime(a)-waitingTime(b)||String(a.id).localeCompare(String(b.id)));
export const transitions={DESIGNING:['WAITING_DEPOSIT','WAITING_ORDER','SAPO_ORDERED','NO_ORDER'],WAITING_DEPOSIT:['WAITING_ORDER','SAPO_ORDERED','NO_ORDER'],WAITING_ORDER:['WAITING_DEPOSIT','SAPO_ORDERED','NO_ORDER'],NO_ORDER:['DESIGNING','SAPO_ORDERED'],SAPO_ORDERED:[]};
export function designOpenPatch(user,stamp,increment){
 if(user?.role!=='DESIGNER')return null;
 return {linkClickCount:increment(1),lastDesignOpenedAt:stamp,updatedAt:stamp,updatedByUid:user.uid,updatedByName:user.displayName||null};
}
export function statusPatch(task,status,code,user,stamp){
 if(!user?.uid||user.active!==true||!['SALE','DESIGNER','ADMIN'].includes(user.role)||!transitions[task.status]?.includes(status))throw Error('Trạng thái công việc đã thay đổi hoặc không hợp lệ.');
 const p={status,updatedAt:stamp,updatedByUid:user.uid,updatedByName:user.displayName||null};
 if(SALE_STATUSES.includes(status)){p.saleWaitingAt=stamp;if(!task.designCompletedAt||task.status==='DESIGNING')p.designCompletedAt=stamp;}
 if(status==='SAPO_ORDERED'){const v=String(code||'').trim();if(!v||v.length>100)throw Error('Nhập mã đơn Sapo hợp lệ.');p.sapoOrderCode=v;p.sapoOrderedAt=stamp;}
 if(status==='NO_ORDER')p.noOrderAt=stamp;
 return p;
}

// Order queue is independent of designer click priority. Same conversation may have multiple orders.
export function nextOrder(rows,uid,{all=false,skip=[]}={}){
 return saleQueue(rows.filter(t=>(all||t.createdByUid===uid)&&!skip.includes(t.id)),'WAITING_ORDER')[0]||null;
}
