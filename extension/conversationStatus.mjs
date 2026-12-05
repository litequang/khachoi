import {canDesign,unopened,transitions} from '../src/lib/workQueue.mjs';
export const conversationStates=[
 {id:'new',label:'Mới tạo',tone:'new',symbol:'✦'},
 {id:'designing',label:'Đang thiết kế',tone:'designing',symbol:'◉'},
 {id:'WAITING_DEPOSIT',label:'Đợi cọc',tone:'deposit',symbol:'wallet'},
 {id:'WAITING_ORDER',label:'Đợi lên đơn',tone:'order',symbol:'cart'},
 {id:'SAPO_ORDERED',label:'Đã lên đơn',tone:'done',symbol:'check'},
 {id:'NO_ORDER',label:'Đuổi khách',tone:'reject',symbol:'reject'}
];
export function stateId(task){return task.status==='DESIGNING'?(unopened(task)?'new':'designing'):task.status;}
export function allowedConversationAction(task,kind,{user,scope,key,flow}={}){
 if(!task||!key||!user?.uid||!['SALE','DESIGNER','ADMIN'].includes(user.role))return false;
 if(!['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(task.status))return false;
 if(!transitions[task.status]?.includes(kind))return false;
 if(!canDesign(user.role)&&!['SAPO_ORDERED','NO_ORDER'].includes(kind))return false;
 if(flow?.id)return flow.id===task.id&&flow.key===key&&task.status===(flow.expectedStatus||'WAITING_ORDER')&&['SAPO_ORDERED','NO_ORDER'].includes(kind);
 return scope==='all'||task.createdByUid===user.uid;
}
export function resolveConversationAction(selection,rows,context,kind){
 if(!selection||selection.key!==context.key||selection.uid!==context.user?.uid)return null;
 const row=rows.find(t=>t.id===selection.id);
 return row&&row.status===selection.status&&allowedConversationAction(row,kind,context)?row:null;
}
// Measured size is clipped to the viewport. Prefer below, flip above if there
// is insufficient space, and use the larger side in a very short viewport.
export function menuPosition(anchor,width,height,viewportWidth,viewportHeight){
 const margin=8,gap=4,below=viewportHeight-anchor.bottom-gap-margin,above=anchor.top-gap-margin;
 const up=height>below&&above>below;
 const maxHeight=Math.max(0,up?above:below);
 const shownHeight=Math.min(height,maxHeight);
 return {left:Math.max(margin,Math.min(anchor.right-width,viewportWidth-width-margin)),top:Math.max(margin,up?anchor.top-gap-shownHeight:anchor.bottom+gap),maxHeight};
}
