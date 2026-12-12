import {send,statusLabel,icon} from './ui.js';
import {canDesign,designQueue,nextDesign,nextOrder,unopened,saleQueue,transitions} from '../src/lib/workQueue.mjs';
import {depositProgress} from './depositQueue.mjs';
import {mountConversationMenu} from './conversationMenu.js';
import {allowedConversationAction} from './conversationStatus.mjs';
import {handoffKey} from './handoffState.mjs';
import {splitConversationLists,needsFirstHistory} from './conversationLists.mjs';
export function mountWorkspace(el,{getContext,onError,onChanged,side=null,onHandoffSeen=()=>{}}){
 let data=null,view='',scope=null,mode=null,filter='all',busy=false,request=0,account=null,conversationKey=null,handoff=null;
 const menu=mountConversationMenu(el,{onError,onAction:applyConversationAction});
 function currentContext(){const c=getContext();return {key:c?.conversation?.conversationKey,user:data?.user,scope,flow:data?.flow?.mode==='order'?data.flow:null};}
 function conversationRows(){const c=getContext();return splitConversationLists(c?.rows,c?.historyRows).current;}
 function applyConversationAction({task,kind,code,key,uid}){
  const c=currentContext(),live=conversationRows().find(t=>t.id===task.id);
  if(busy||c.key!==key||c.user?.uid!==uid||live?.status!==task.status||!allowedConversationAction(live,kind,c)){onError('Task hoặc hội thoại đã thay đổi. Hãy thử lại.');return;}
  if(kind==='SAPO_ORDERED'){
   if(!code.trim())return;
   void action(c.flow?.id?{type:'FINISH_ORDER',id:task.id,key,code}:{type:'QUICK_FINISH',id:task.id,key,expectedStatus:task.status,code,scope:scope==='all'?'all':'mine'});
  }else if(c.flow?.id){if(kind==='NO_ORDER')void action({type:'REJECT_ORDER',id:task.id,key});}
  else void action({type:'SET_STATUS',id:task.id,expectedStatus:task.status,status:kind,key,quick:true,scope:scope==='all'?'all':'mine'});
 }
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn,cls='work-button')=>{const b=node('button',text,cls);b.type='button';b.disabled=busy;b.onclick=fn;return b;};
 const prefKey=()=> 'workPreferences:'+data?.user?.uid;
 function savePref(){if(data?.user)void chrome.storage.local.set({[prefKey()]:{scope,mode}}).catch(()=>{});}
 function chooseMode(next){const active=data?.flow;if(active?.id&&['order','deposit'].includes(active.mode)&&next!==active.mode){onError('Hoàn tất hoặc bỏ lượt đang xử lý trước.');return false;}mode=next;savePref();return true;}
 function groupMode(id){return id==='deposit'?'deposit':id==='order'?'order':'design';}
 async function action(m){
  if(busy)return;busy=true;render();
  const changedTask=conversationRows().find(t=>t.id===m.id),changedUid=data?.user?.uid;
  try{
   const tabId=getContext()?.tabId;
   let r;
   if(m.type==='QUICK_FINISH'){
    // Acquire the same per-task lease as the queue, then confirm against the
    // original captured conversation and task. Failure leaves the lease usable.
    await send({type:'START_CURRENT_ORDER',id:m.id,key:m.key,expectedStatus:m.expectedStatus,scope:m.scope,tabId,uid:changedUid});
    r=await send({type:'FINISH_ORDER',id:m.id,key:m.key,code:m.code,tabId,uid:changedUid});
   }else r=await send({...m,tabId,uid:changedUid});
   if(data?.user?.uid!==changedUid)return;
   if(r.reserved)onError('Các task còn lại đang được kiểm tra ở tab khác.');
   if(r.empty&&!r.checked)onError('Không còn công việc trong vòng xử lý này.');
   if(r.changed||r.skipped||r.reset||r.checked){menu.close();if(r.changed){await onChanged?.({task:changedTask,key:m.key,uid:changedUid,status:m.type==='FINISH_ORDER'||m.type==='QUICK_FINISH'?'SAPO_ORDERED':m.type==='REJECT_ORDER'?'NO_ORDER':m.status,code:m.code});await refreshOpenHistory();}await reload();}
   else if(r.opened||r.renewed)await reload();
  }catch(e){onError(e.message);await reload();}
  finally{busy=false;render();}
 }
 async function openHandoff(id){
  if(busy)return;
  if(id==='design'||id==='design-next'){
   const previousAccount=account;
   if(!await reload(true)||data?.user?.role!=='DESIGNER'||(previousAccount&&account!==previousAccount))return;
   if(id==='design-next'){
    if(!chooseMode('design'))return;
    scope='all';savePref();view='';menu.close();render();await action({type:'NEXT_TASK'});return;
   }
   scope='all';view='tasks';filter='new';menu.close();render();
   // Merely viewing the list does not clear new-design work. A real design click removes it for everyone.
   return;
  }
  if(!['deposit','order'].includes(id))return;
  const snapshot=handoff?.items?.filter(t=>t.status===(id==='deposit'?'WAITING_DEPOSIT':'WAITING_ORDER'))||[];
  const previousAccount=account;
  if(data?.flow?.mode==='deposit'&&data.flow.id&&data.flow.all){onError('Hoàn tất hoặc bỏ lượt kiểm tra hiện tại trước khi đổi phạm vi.');return;}
  if(!chooseMode(id))return;
  scope='mine';savePref();menu.close();view=id;
  const ok=await reload(true);if(!ok||!data?.user||(previousAccount&&account!==previousAccount))return;
  if(view!==id&&view!=='')return;
  scope='mine';view=id;if(!chooseMode(id))return;render();
  const keys=new Set((data.rows||[]).filter(t=>t.createdByUid===data.user.uid&&t.status===(id==='deposit'?'WAITING_DEPOSIT':'WAITING_ORDER')).map(handoffKey));
  onHandoffSeen(snapshot.filter(t=>keys.has(t.key)).map(t=>t.key));
 }
 function toggle(id){menu.close();view=view===id?'':id;render();void refreshOpenHistory();}
 async function refreshOpenHistory(){const c=getContext();if(needsFirstHistory(view,c))await c.loadHistory();}
 function render(){
  el.replaceChildren();if(side){side.replaceChildren();side.hidden=true;}
  el.closest('.fixed-main')?.classList.toggle('order-active',!!(data?.user&&data.flow?.mode==='order'&&data.flow.id));
  if(!data?.user){menu.close();return;}
  const rows=data.rows||[],design=canDesign(data.user.role),ctx=getContext(),key=ctx?.conversation?.conversationKey;
  if(conversationKey!==key){conversationKey=key;menu.close();if(['current','history'].includes(view))view='';}
  const selected=scope==='mine'?rows.filter(t=>t.createdByUid===data.user.uid):rows;
  const queue=designQueue(selected),deposit=saleQueue(selected,'WAITING_DEPOSIT'),order=saleQueue(selected,'WAITING_ORDER');
  const groups=[['tasks','Task',queue],['deposit','Đợi cọc',deposit],['order','Đợi lên đơn',order]];
  const header=node('div',undefined,'work-header');header.append(node('strong','Tổng công việc'),node('strong',String(selected.length),'work-total'),btn('↻',()=>reload(true)));el.append(header);
  const scopes=node('div',undefined,'work-filter');
  for(const [k,l] of [['mine','Của tôi'],['all','Tất cả']])scopes.append(btn(l,()=>{if(data.flow?.mode==='deposit'&&data.flow.id&&k!==(data.flow.all?'all':'mine')){onError('Hoàn tất hoặc bỏ lượt kiểm tra cọc trước khi đổi phạm vi.');return;}scope=k;savePref();render();},'work-filter-button'+(scope===k?' selected':'')));el.append(scopes);
  const tiles=node('div',undefined,'work-grid');for(const [id,label,items] of groups){const n=id==='deposit'?handoff?.newDeposit:id==='order'?handoff?.newOrder:id==='tasks'?handoff?.newDesign:0;const b=btn('',()=>{const next=groupMode(id);if(!chooseMode(next))return;if(n&&view!==id&&scope==='mine')void openHandoff(id==='tasks'?'design':id);else toggle(id);},'work-tile '+id+(mode===groupMode(id)?' selected':''));b.append(node('strong',String(items.length)),node('span',label));if(n){const fresh=node('small','+'+n+' mới','handoff-new');b.append(fresh);}tiles.append(b);}el.append(tiles);
  const flow=data.flow?.mode==='order'?data.flow:null;
  const checking=data.flow?.mode==='deposit'&&data.flow.id?data.flow:null;
  const matching=!!flow?.id&&key===flow.key;
  const quick=node('section',undefined,'quick-current conversation-current');
  const heading=node('div',undefined,'quick-heading');
  const currentRows=key?conversationRows():[];
  heading.append(node('strong','Công việc của khách'),node('small',!key?'':currentRows.length+' task'));
  quick.append(heading);
  if(flow?.id&&!matching)quick.append(node('small','Đang giữ đơn ở hội thoại khác','muted'));
  el.prepend(quick);
  menu.render(quick,currentRows,currentContext(),busy);
  if(design){const switcher=node('div',undefined,'work-filter work-mode');
   for(const [k,l] of [['design','Thiết kế'],['order','Lên đơn hàng']])switcher.append(btn(l,()=>{if(chooseMode(k))render();},'work-filter-button mode-'+k+(mode===k?' selected':'')));el.append(switcher);}
  const box=node('div',undefined,'work-next fixed-action '+(flow?.id?'action-order action-active':mode==='deposit'?'action-deposit':mode==='design'&&design?'action-design':'action-order'));
  if(mode==='deposit'&&!flow?.id){
   const all=scope==='all',p=depositProgress(rows,data.user.uid,all,data.depositChecks);
   box.append(node('small',checking?'ĐANG KIỂM TRA CỌC':'CHỜ KIỂM TRA CỌC'),node('strong',checking?.name||p.next?.name||(p.total?'Đã kiểm tra hết lượt này':'Không có task đợi cọc'),'work-name'));
   if(checking){
    const tools=node('div',undefined,'deposit-tools');
    if(key===checking.key){
     tools.append(btn('Chưa cọc · Tiếp →',()=>action({type:'CHECK_DEPOSIT',id:checking.id,key:checking.key,received:false}),'primary'),btn('Đã cọc',()=>{if(window.confirm('Xác nhận '+checking.name+' đã cọc và chuyển sang Đợi lên đơn?'))void action({type:'CHECK_DEPOSIT',id:checking.id,key:checking.key,received:true,status:'WAITING_ORDER'});},'deposit-paid'));
    }else tools.append(btn('Mở lại hội thoại',()=>action({type:'NEXT_DEPOSIT',scope}),'primary'));
    tools.append(btn('Bỏ lượt',()=>action({type:'CANCEL_DEPOSIT',id:checking.id}),'work-filter-button'));box.append(tools);
   }else{
    const b=btn(p.next?'Kiểm tra cọc tiếp theo →':'Bắt đầu lượt kiểm tra mới',()=>action({type:p.next?'NEXT_DEPOSIT':'RESET_DEPOSIT',scope}),'primary');b.disabled=busy||!p.total;box.append(b);
   }
   box.append(node('small',p.checked+'/'+p.total+' đã kiểm tra trong lượt này'));
  }else if(mode==='design'){
   const next=nextDesign(selected,key);box.append(node('small','TASK TIẾP THEO'),node('strong',next?.name||'Không còn task khác','work-name'));
   const b=btn('Mở task tiếp theo →',()=>action({type:'NEXT_TASK',scope}),'primary');b.disabled=busy||!next||!design;box.append(b,node('small',design?'Ưu tiên task mới, rồi lần mở lâu nhất.':'Chỉ thiết kế hoặc admin được mở hàng đợi task.'));
  }else{
   const all=scope==='all',next=nextOrder(rows,data.user.uid,{all,skip:flow?.all===all?flow.skip||[]:[]});
   if(flow?.id){
    box.append(node('small','ĐANG LÊN ĐƠN'),node('strong',flow.name||'Task đang xử lý','work-name'));
    const lease=node('div',undefined,'work-lease');lease.append(node('small','Giữ chỗ đến '+new Date(flow.expiresAt||0).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})),btn('Gia hạn 5 phút',()=>action({type:'RENEW_ORDER',id:flow.id}),'work-filter-button'));lease.title='Hết giờ cần gia hạn trước khi xác nhận.';box.append(lease);
    const tools=node('div',undefined,'work-filter order-tools');tools.append(btn('Bỏ qua',()=>action({type:'SKIP_ORDER',id:flow.id})));box.append(tools);
    if(!matching){box.append(btn('Mở lại hội thoại',()=>action({type:'OPEN_TASK',id:flow.id,expectedStatus:flow.expectedStatus||'WAITING_ORDER',purpose:'order'}),'primary'));box.append(node('small','Chỉ xác nhận mã tại đúng hội thoại.'));}
   }else{
    box.append(node('small','ĐƠN HÀNG TIẾP THEO'),node('strong',next?.name||'Không còn đơn trong vòng xử lý','work-name'));
    const b=btn('Mở task lên đơn tiếp theo →',()=>action({type:'NEXT_ORDER',scope:all?'all':'mine'}),'primary');b.disabled=busy||!next;box.append(b,node('small',all?'Đơn của tất cả nhân viên':'Chỉ đơn do tôi tạo'));
    if(flow?.skip?.length)box.append(btn('Xem lại đơn đã bỏ qua',()=>action({type:'RESET_ORDER',scope:all?'all':'mine'})));
   }
  }
  for(const title of box.querySelectorAll('.work-name'))title.title=title.textContent;el.append(box);
  const links=node('div',undefined,'work-links');
  const taskList=btn('Danh sách Task',()=>toggle('current')),taskHistory=btn('Lịch sử',()=>toggle('history'));
  taskList.prepend(icon('list'));taskHistory.prepend(icon('history'));links.append(taskList,taskHistory);el.append(links);
  if(!view)return;
  const pane=side||node('div',undefined,'work-inline');if(side)side.hidden=false;else el.append(pane);
  const title=node('div',undefined,'work-header');title.append(node('strong',groups.find(g=>g[0]===view)?.[1]||(view==='current'?'Task hội thoại':'Lịch sử hội thoại')),btn('×',()=>toggle(view)));pane.append(title);
  if(view==='tasks'){
   const tabs=node('div',undefined,'work-filter');for(const [k,l] of [['all','Tất cả'],['new','Mới tạo'],['seen','Đang xử lý']])tabs.append(btn(l,()=>{filter=k;render();},'work-filter-button'+(filter===k?' selected':'')));pane.append(tabs);
  }
  if(['current','history'].includes(view)){
   const list=node('div',undefined,'work-list');pane.append(list);
   if(!key){list.append(node('p','Chưa chọn hội thoại.','muted'));return;}
   const lists=splitConversationLists(ctx?.rows,ctx?.historyRows);
   const options={getContext,onError,onChanged:async change=>{await onChanged?.(change);await refreshOpenHistory();await reload();}};
   if(view==='current'){
    list.append(node('h4','Đang xử lý ('+lists.current.length+')','conversation-list-heading'));
    renderConversation(list,lists.current,options);
   }
   list.append(node('h4','Đã kết thúc'+(ctx.historyLoaded?' ('+lists.done.length+(ctx.loadHistory?'+':'')+')':''),'conversation-list-heading'));
   if(ctx.historyLoaded||lists.done.length)renderConversation(list,lists.done,options);
   else list.append(node('small',ctx.historyBusy?'Đang tải lịch sử…':'Chưa tải lịch sử','muted'));
   if(ctx.loadHistory){const more=btn(ctx.historyBusy?'Đang tải…':ctx.historyLoaded?'Xem thêm 20 task':'Tải lịch sử (20 task)',()=>ctx.loadHistory());more.disabled=busy||ctx.historyBusy;pane.append(more);}
   return;
  }
  let items=groups.find(g=>g[0]===view)?.[2]||[];
  if(view==='tasks')items=items.filter(t=>filter==='all'||(filter==='new'?unopened(t):!unopened(t)));
  const list=node('div',undefined,'work-list');pane.append(list);
  if(!items.length)list.append(node('p','Không có công việc.','muted'));
  for(const t of items){
   const row=node('div',undefined,'work-row');const top=node('div',undefined,'work-row-head');
   top.append(btn(t.name+' ↗',()=>action({type:'OPEN_TASK',id:t.id,expectedStatus:t.status,purpose:mode}),'work-link'));row.append(top);
   row.append(node('small',(t.createdByName||'')+' · '+(t.status==='DESIGNING'?(unopened(t)?'Mới tạo':'Đang xử lý · '+t.linkClickCount+' lượt mở'):statusLabel[t.status]),'muted'));
   const details=node('details');const summary=node('summary','Thao tác ⋯');details.append(summary);
   for(const s of transitions[t.status]||[]){
    if(s==='SAPO_ORDERED')continue; // order code belongs to current conversation or order flow.
    details.append(btn(s==='NO_ORDER'?'Đuổi khách':statusLabel[s],()=>{if(s==='NO_ORDER'&&!window.confirm('Chuyển '+t.name+' sang Đuổi khách?'))return;void action({type:'SET_STATUS',id:t.id,expectedStatus:t.status,status:s});},s==='NO_ORDER'?'work-danger':'work-button'));
   }row.append(details);list.append(row);
  }
  pane.append(node('small','Cũ nhất trước · Cache 60 giây','muted'));
 }
 async function reload(force=false){const n=++request;try{const r=await send({type:'WORK',tabId:getContext()?.tabId,refresh:force});if(n!==request)return;data=r;if(account!==r.user?.uid){account=r.user?.uid;menu.close();conversationKey=null;const pref=account?(await chrome.storage.local.get(prefKey()))[prefKey()]:null;if(n!==request)return;scope=['mine','all'].includes(pref?.scope)?pref.scope:(canDesign(r.user?.role)?'all':'mine');mode=['design','deposit','order'].includes(pref?.mode)?pref.mode:(canDesign(r.user?.role)?'design':'order');view='';}if(r.flow?.mode==='order'&&r.flow.id){mode='order';}else if(r.flow?.mode==='deposit'&&r.flow.id){mode='deposit';scope=r.flow.all?'all':'mine';}render();return true;}catch(e){if(n===request){onError(e.message);}return false;}}
 function clear(){request++;handoff=null;data=null;account=null;view='';conversationKey=null;menu.close();render();}
 // Local review updates are shared across tabs without querying Firestore.
 chrome.storage.onChanged?.addListener((changes,area)=>{
  if(!data?.user)return;
  if(area==='local'&&changes['depositReview.v1:'+data.user.uid]){
   data.depositChecks=changes['depositReview.v1:'+data.user.uid].newValue||[];render();
  }
  const tab=getContext()?.tabId;
  if(area==='session'&&Number.isInteger(tab)&&changes['quickTask:flow:'+data.user.uid+':'+tab])void reload();
 });
 return {reload,clear,contextChanged:render,refreshOpenHistory,openHandoff,closeMenu:menu.close,setHandoff(value){handoff=value;if(data?.user)render();}};
}
function renderConversation(el,rows,options){
 for(const t of rows){const row=document.createElement('div');row.className='task';row.dataset.taskId=t.id;const title=document.createElement('span');title.textContent=t.name;const status=document.createElement('small');status.textContent=statusLabel[t.status]||t.status;row.append(title,status);if(t.status==='SAPO_ORDERED'&&t.sapoOrderCode){const code=document.createElement('small');code.className='conversation-history-code';code.textContent='Mã Sapo: '+t.sapoOrderCode;row.append(code);}el.append(row);}
 if(!rows.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Chưa có task.';el.append(empty);}
 attachTaskActions(el,rows,options);
}
export function attachTaskActions(element,rows,{getContext,onError,onChanged}){
  for(const row of Array.from(element.querySelectorAll('.task'))){
    const t=rows.find(t=>t.id===row.dataset.taskId);if(!t||!transitions[t.status]?.length)continue;
    const select=document.createElement('select');select.setAttribute('aria-label','Cập nhật '+t.name);select.className='work-status';
    const def=document.createElement('option');def.value='';def.textContent='Cập nhật…';select.append(def);
    for(const status of transitions[t.status]){const o=document.createElement('option');o.value=status;o.textContent=status==='NO_ORDER'?'Đuổi khách':statusLabel[status]||status;select.append(o);}
    const code=document.createElement('input');code.type='text';code.placeholder='Mã đơn Sapo';code.hidden=true;code.maxLength=100;
    const save=document.createElement('button');save.type='button';save.textContent='Lưu';save.hidden=true;
    select.onchange=()=>{code.hidden=select.value!=='SAPO_ORDERED';save.hidden=!select.value;};
    save.onclick=async()=>{if(!select.value)return;if(select.value==='NO_ORDER'&&!window.confirm('Chuyển task này sang Đuổi khách?'))return;save.disabled=true;select.disabled=true;try{const ctx=getContext();if(!ctx?.conversation)throw Error('Hội thoại đã thay đổi.');const r=await send({type:'SET_STATUS',id:t.id,expectedStatus:t.status,status:select.value,code:code.value,key:ctx?.conversation?.conversationKey,tabId:ctx?.tabId});if(r.changed)await onChanged({task:t,key:ctx.conversation.conversationKey,uid:ctx.user?.uid,status:select.value,code:code.value});}catch(e){onError(e.message);}finally{save.disabled=false;select.disabled=false;}};
    row.append(select,code,save);
  }
}
