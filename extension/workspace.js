import {send,statusLabel,icon} from './ui.js';
import {canDesign,designQueue,nextDesign,nextOrder,unopened,saleQueue,transitions} from '../src/lib/workQueue.mjs';
import {planQuick,resolveQuickChoice,quickEligible} from './quickSelection.mjs';
import {handoffKey} from './handoffState.mjs';
export function mountWorkspace(el,{getContext,onError,onChanged,side=null,onHandoffSeen=()=>{}}){
 let data=null,view='',scope=null,mode=null,filter='all',busy=false,request=0,code='',account=null,conversationKey=null,pending=null,choiceId='',draftTaskId=null,handoff=null;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn,cls='work-button')=>{const b=node('button',text,cls);b.type='button';b.disabled=busy;b.onclick=fn;return b;};
 const prefKey=()=> 'workPreferences:'+data?.user?.uid;
 function savePref(){if(data?.user)void chrome.storage.local.set({[prefKey()]:{scope,mode}}).catch(()=>{});}
 async function action(m){
  if(busy)return;busy=true;render();
  try{
   const tabId=getContext()?.tabId;
   let r;
   if(m.type==='QUICK_FINISH'){
    // Acquire the same per-task lease as the queue, then confirm against the
    // original captured conversation and task. Failure leaves the lease usable.
    await send({type:'START_CURRENT_ORDER',id:m.id,key:m.key,expectedStatus:m.expectedStatus,scope:m.scope,tabId});
    r=await send({type:'FINISH_ORDER',id:m.id,key:m.key,code:m.code,tabId});
   }else r=await send({...m,tabId});
   if(r.empty)onError('Không còn công việc trong vòng xử lý này.');
   if(r.changed||r.skipped||r.reset){code='';draftTaskId=null;pending=null;choiceId='';if(view==='direct')view='';if(r.changed)await onChanged?.();await reload();}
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
    if(data.flow?.mode==='order'&&data.flow.id){onError('Hoàn tất hoặc bỏ qua đơn đang xử lý trước.');return;}
    mode='design';scope='all';view='';pending=null;choiceId='';render();await action({type:'NEXT_TASK'});return;
   }
   scope='all';view='tasks';filter='new';pending=null;choiceId='';render();
   // Merely viewing the list does not clear new-design work. A real design click removes it for everyone.
   return;
  }
  if(!['deposit','order'].includes(id))return;
  const snapshot=handoff?.items?.filter(t=>t.status===(id==='deposit'?'WAITING_DEPOSIT':'WAITING_ORDER'))||[];
  const previousAccount=account;
  scope='mine';if(view==='direct'){pending=null;choiceId='';}view=id;
  const ok=await reload(true);if(!ok||!data?.user||(previousAccount&&account!==previousAccount))return;
  if(view!==id&&view!=='')return;
  scope='mine';view=id;render();
  const keys=new Set((data.rows||[]).filter(t=>t.createdByUid===data.user.uid&&t.status===(id==='deposit'?'WAITING_DEPOSIT':'WAITING_ORDER')).map(handoffKey));
  onHandoffSeen(snapshot.filter(t=>keys.has(t.key)).map(t=>t.key));
 }
 function toggle(id){if(view==='direct'){pending=null;choiceId='';}view=view===id?'':id;render();}
 function render(){
  const focused=el.getRootNode()?.activeElement,restoreCode=focused?.getAttribute?.('aria-label')==='Mã đơn Sapo'&&el.contains(focused),caret=restoreCode?[focused.selectionStart,focused.selectionEnd]:null;
  el.replaceChildren();if(side){side.replaceChildren();side.hidden=true;}
  el.closest('.fixed-main')?.classList.toggle('order-active',!!(data?.user&&data.flow?.mode==='order'&&data.flow.id));
  if(!data?.user){code='';draftTaskId=null;return;}
  const rows=data.rows||[],design=canDesign(data.user.role),ctx=getContext(),key=ctx?.conversation?.conversationKey;
  if(conversationKey!==key){conversationKey=key;code='';draftTaskId=null;pending=null;choiceId='';if(view==='direct')view='';}
  const selected=scope==='mine'?rows.filter(t=>t.createdByUid===data.user.uid):rows;
  const queue=designQueue(selected),deposit=saleQueue(selected,'WAITING_DEPOSIT'),order=saleQueue(selected,'WAITING_ORDER');
  const groups=[['tasks','Task',queue],['deposit','Đợi cọc',deposit],['order','Đợi lên đơn',order]];
  const header=node('div',undefined,'work-header');header.append(node('strong','Tổng công việc'),node('strong',String(selected.length),'work-total'),btn('↻',()=>reload(true)));el.append(header);
  const scopes=node('div',undefined,'work-filter');
  for(const [k,l] of [['mine','Của tôi'],['all','Tất cả']])scopes.append(btn(l,()=>{scope=k;savePref();render();},'work-filter-button'+(scope===k?' selected':'')));el.append(scopes);
  const tiles=node('div',undefined,'work-grid');for(const [id,label,items] of groups){const n=id==='deposit'?handoff?.newDeposit:id==='order'?handoff?.newOrder:id==='tasks'?handoff?.newDesign:0;const b=btn('',()=>{if(n&&view!==id)void openHandoff(id==='tasks'?'design':id);else toggle(id);},'work-tile '+id+(view===id?' selected':''));b.append(node('strong',String(items.length)),node('span',label));if(n){const fresh=node('small','+'+n+' mới','handoff-new');b.append(fresh);}tiles.append(b);}el.append(tiles);
  const flow=data.flow?.mode==='order'?data.flow:null;
  const directTasks=key?(ctx?.rows||[]).filter(t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)&&(scope==='all'||(t.createdByUid||rows.find(r=>r.id===t.id)?.createdByUid)===data.user.uid)):[];
  const matching=!!flow?.id&&key===flow.key;
  // A claimed order pins the target. Manual conversations never reuse a selection.
  const pinned=matching?{id:flow.id,name:flow.name,status:flow.expectedStatus||'WAITING_ORDER'}:null;
  const target=flow?.id?pinned:directTasks.length===1?directTasks[0]:null;
  if(flow?.id&&pending){pending=null;choiceId='';if(view==='direct')view='';}
  if(pinned&&code&&draftTaskId!==pinned.id){code='';draftTaskId=null;}
  function applyQuick(kind,t,orderCode=code){
   if(!t||!key||busy||getContext()?.conversation?.conversationKey!==key)return;
   if(kind==='finish'){
    if(!orderCode.trim()||!quickEligible(t,kind))return;
    code=orderCode;draftTaskId=t.id;
    if(flow?.id){if(!matching||flow.id!==t.id)return;void action({type:'FINISH_ORDER',id:t.id,key,code:orderCode});}
    else void action({type:'QUICK_FINISH',id:t.id,key,expectedStatus:t.status,code:orderCode,scope:scope==='all'?'all':'mine'});
    return;
   }
   if(!quickEligible(t,kind))return;
   if(kind==='NO_ORDER'&&!window.confirm('Chuyển '+t.name+' sang Đuổi khách?'))return;
   if(flow?.id){if(kind==='NO_ORDER'&&matching&&flow.id===t.id)void action({type:'REJECT_ORDER',id:t.id,key});return;}
   void action({type:'SET_STATUS',id:t.id,expectedStatus:t.status,status:kind,key,quick:true,scope:scope==='all'?'all':'mine'});
  }
  function choose(kind){
   if(busy||!key||getContext()?.conversation?.conversationKey!==key||(flow?.id&&!matching))return;
   const plan=planQuick({rows:directTasks,key,kind,code,draftTaskId,pinned});
   if(plan.target){applyQuick(kind,plan.target);return;}
   if(plan.pending){pending=plan.pending;choiceId='';view='direct';render();}
  }
  const quick=node('section',undefined,'quick-current');
  const heading=node('div',undefined,'quick-heading');
  heading.append(node('strong','Khách hiện tại'),node('small',!key?'Chưa chọn hội thoại':flow?.id&&!matching?'Đang giữ đơn khác':target?statusLabel[target.status]||target.status:directTasks.length>1?directTasks.length+' task':'Chưa có task phù hợp'));
  quick.append(heading);
  if(target){const name=node('div',target.name||'Task đang xử lý','quick-target');name.title=target.name||'';quick.append(name);}
  const usable=!!key&&!busy&&!pending&&(!flow?.id||matching)&&(!!target||directTasks.length>1);
  const candidates=flow?.id?(pinned?[pinned]:[]):directTasks;
  function quickButton(label,kind,cls){const b=btn(label,()=>choose(kind),cls);b.disabled=!usable||!candidates.some(t=>quickEligible(t,kind))||(!!flow?.id&&!['finish','NO_ORDER'].includes(kind));return b;}
  if(design){const statuses=node('div',undefined,'quick-statuses');
   statuses.append(quickButton('Đợi cọc','WAITING_DEPOSIT','quick-deposit'),quickButton('Đợi lên đơn','WAITING_ORDER','quick-wait'),quickButton('Đuổi khách','NO_ORDER','work-danger'));quick.append(statuses);}
  const form=node('form',undefined,'quick-order-form');const input=node('input');input.type='text';input.maxLength=100;input.placeholder='Mã đơn Sapo…';input.setAttribute('aria-label','Mã đơn Sapo');input.value=code;input.disabled=!usable||!candidates.some(t=>quickEligible(t,'finish'));
  const save=btn('Lên đơn Sapo',()=>{},'quick-save');save.type='submit';
  save.disabled=input.disabled||!code.trim();
  input.oninput=()=>{code=input.value;draftTaskId=target?.id||null;save.disabled=input.disabled||!code.trim();};
  form.onsubmit=e=>{e.preventDefault();if(!save.disabled)choose('finish');};form.append(input,save);
  if(!design){const reject=quickButton('Đuổi khách','NO_ORDER','work-danger quick-reject');reject.title='Đuổi khách';reject.setAttribute('aria-label','Đuổi khách');form.append(reject);}
  quick.append(form);el.prepend(quick);
  if(restoreCode&&!input.disabled){input.focus();if(caret)input.setSelectionRange(...caret);}
  if(design){const switcher=node('div',undefined,'work-filter work-mode');
   for(const [k,l] of [['design','Thiết kế'],['order','Lên đơn hàng']])switcher.append(btn(l,()=>{if(flow?.id&&k==='design'){onError('Hoàn tất hoặc bỏ qua đơn đang xử lý trước.');return;}mode=k;savePref();render();},'work-filter-button mode-'+k+(mode===k?' selected':'')));el.append(switcher);}
  const box=node('div',undefined,'work-next fixed-action '+(mode==='design'&&design?'action-design':flow?.id?'action-order action-active':'action-order'));
  if(mode==='design'&&design){
   const next=nextDesign(rows,key);box.append(node('small','TASK TIẾP THEO'),node('strong',next?.name||'Không còn task khác','work-name'));
   const b=btn('Mở task tiếp theo →',()=>action({type:'NEXT_TASK'}),'primary');b.disabled=busy||!next;box.append(b,node('small','Ưu tiên task mới, rồi lần mở lâu nhất.'));
  }else{
   const all=scope==='all',next=nextOrder(rows,data.user.uid,{all,skip:flow?.all===all?flow.skip||[]:[]});
   if(flow?.id){
    box.append(node('small','ĐANG LÊN ĐƠN'),node('strong',flow.name||'Task đang xử lý','work-name'));
    const lease=node('div',undefined,'work-lease');lease.append(node('small','Giữ chỗ đến '+new Date(flow.expiresAt||0).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})),btn('Gia hạn 5 phút',()=>action({type:'RENEW_ORDER',id:flow.id}),'work-filter-button'));lease.title='Hết giờ cần gia hạn trước khi xác nhận.';box.append(lease);
    const tools=node('div',undefined,'work-filter order-tools');tools.append(btn('Bỏ qua',()=>action({type:'SKIP_ORDER',id:flow.id})));box.append(tools);
    if(!matching){box.append(btn('Mở lại hội thoại',()=>action({type:'OPEN_TASK',id:flow.id,expectedStatus:flow.expectedStatus||'WAITING_ORDER',purpose:'order'}),'primary'));box.append(node('small','Chỉ xác nhận mã tại đúng hội thoại.'));}
   }else{
    box.append(node('small','ĐƠN HÀNG TIẾP THEO'),node('strong',next?.name||'Không còn đơn trong vòng xử lý','work-name'));
    const b=btn(flow?.started?'Lên đơn hàng tiếp theo →':'Lên đơn hàng →',()=>action({type:'NEXT_ORDER',scope:all?'all':'mine'}),'primary');b.disabled=busy||!next;box.append(b,node('small',all?'Đơn của tất cả nhân viên':'Chỉ đơn do tôi tạo'));
    if(flow?.skip?.length)box.append(btn('Xem lại đơn đã bỏ qua',()=>action({type:'RESET_ORDER',scope:all?'all':'mine'})));
   }
  }
  for(const title of box.querySelectorAll('.work-name'))title.title=title.textContent;el.append(box);
  const links=node('div',undefined,'work-links');
  const taskList=btn('Danh sách Task',()=>toggle('current')),taskHistory=btn('Lịch sử',()=>toggle('history'));
  taskList.prepend(icon('list'));taskHistory.prepend(icon('history'));links.append(taskList,taskHistory);el.append(links);
  if(!view)return;
  const pane=side||node('div',undefined,'work-inline');if(side)side.hidden=false;else el.append(pane);
  const title=node('div',undefined,'work-header');title.append(node('strong',groups.find(g=>g[0]===view)?.[1]||(view==='direct'?'Chọn task khách này':view==='current'?'Task hội thoại':'Lịch sử hội thoại')),btn('×',()=>toggle(view)));pane.append(title);
  if(view==='direct'){
   const selection=pending;
   if(!selection){view='';render();return;}
   const kind=selection.kind,label=kind==='finish'?'Lên đơn Sapo':kind==='NO_ORDER'?'Đuổi khách':statusLabel[kind];
   pane.append(node('strong',label,'quick-choice-label'));
   if(kind==='finish')pane.append(node('div','Mã đơn: '+selection.code,'quick-choice-code'));
   const list=node('div',undefined,'work-list quick-choice-list');pane.append(list);
   const available=directTasks.filter(t=>resolveQuickChoice(selection,directTasks,key,t.id));
   if(!available.length)list.append(node('p','Task đã thay đổi. Hủy và thử lại.','muted'));
   const confirm=btn('Xác nhận '+label,()=>{
    if(pending!==selection||busy||getContext()?.conversation?.conversationKey!==selection.key)return;
    const ctxNow=getContext(),liveRows=(ctxNow?.rows||[]).filter(t=>scope==='all'||(t.createdByUid||rows.find(r=>r.id===t.id)?.createdByUid)===data.user.uid);
    const t=resolveQuickChoice(selection,liveRows,ctxNow?.conversation?.conversationKey,choiceId);
    if(!t){onError('Task đã thay đổi. Hãy chọn lại.');render();return;}
    pending=null;choiceId='';view='';
    applyQuick(kind,t,selection.code);render();
   },kind==='NO_ORDER'?'work-danger':'primary quick-confirm');
   confirm.disabled=busy||!available.some(t=>t.id===choiceId);
   for(const t of available){
    const label=node('label',undefined,'quick-choice-row'+(choiceId===t.id?' selected':''));
    const radio=node('input');radio.type='radio';radio.name='quick-task-choice';radio.value=t.id;radio.checked=choiceId===t.id;radio.disabled=busy;
    const content=node('div',undefined,'quick-choice-text');content.append(node('strong',t.name),node('small',statusLabel[t.status],'muted'));
    radio.onchange=()=>{choiceId=t.id;confirm.disabled=busy;for(const row of list.querySelectorAll('.quick-choice-row'))row.classList.toggle('selected',!!row.querySelector('input')?.checked);};
    label.append(radio,content);list.append(label);
   }
   const controls=node('div',undefined,'quick-choice-controls');
   controls.append(btn('Hủy',()=>toggle('direct')),confirm);pane.append(controls);return;
  }
  if(view==='tasks'){
   const tabs=node('div',undefined,'work-filter');for(const [k,l] of [['all','Tất cả'],['new','Mới tạo'],['seen','Đang xử lý']])tabs.append(btn(l,()=>{filter=k;render();},'work-filter-button'+(filter===k?' selected':'')));pane.append(tabs);
  }
  if(['current','history'].includes(view)){
   const list=node('div',undefined,'work-list');pane.append(list);
   if(!key){list.append(node('p','Chưa chọn hội thoại.','muted'));return;}
   const items=view==='current'?(ctx?.rows||[]):(ctx?.historyRows||[]);
   renderConversation(list,items,{getContext,onError,onChanged:async()=>{await onChanged?.();await reload();}});
   if(view==='history'&&ctx?.loadHistory) pane.append(btn(ctx.historyLoaded?'Xem thêm 20 task':'Tải lịch sử (20 task)',()=>ctx.loadHistory()));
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
 async function reload(force=false){const n=++request;try{const r=await send({type:'WORK',tabId:getContext()?.tabId,refresh:force});if(n!==request)return;data=r;if(account!==r.user?.uid){account=r.user?.uid;code='';draftTaskId=null;pending=null;choiceId='';conversationKey=null;const pref=account?(await chrome.storage.local.get(prefKey()))[prefKey()]:null;if(n!==request)return;scope=pref?.scope||(canDesign(r.user?.role)?'all':'mine');mode=pref?.mode||(canDesign(r.user?.role)?'design':'order');view='';}if(r.flow?.mode==='order'&&r.flow.id){mode='order';if(view==='direct'){view='';pending=null;choiceId='';}}render();return true;}catch(e){if(n===request){onError(e.message);}return false;}}
 function clear(){request++;handoff=null;data=null;account=null;view='';code='';conversationKey=null;pending=null;choiceId='';draftTaskId=null;render();}
 return {reload,clear,contextChanged:render,openHandoff,setHandoff(value){handoff=value;if(data?.user)render();}};
}
function renderConversation(el,rows,options){
 for(const t of rows){const row=document.createElement('div');row.className='task';row.dataset.taskId=t.id;const title=document.createElement('span');title.textContent=t.name;const status=document.createElement('small');status.textContent=statusLabel[t.status]||t.status;row.append(title,status);el.append(row);}
 if(!rows.length)el.textContent='Chưa có task.';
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
    save.onclick=async()=>{if(!select.value)return;if(select.value==='NO_ORDER'&&!window.confirm('Chuyển task này sang Đuổi khách?'))return;save.disabled=true;select.disabled=true;try{const ctx=getContext();if(!ctx?.conversation)throw Error('Hội thoại đã thay đổi.');const r=await send({type:'SET_STATUS',id:t.id,expectedStatus:t.status,status:select.value,code:code.value,key:ctx?.conversation?.conversationKey,tabId:ctx?.tabId});if(r.changed)await onChanged();}catch(e){onError(e.message);}finally{save.disabled=false;select.disabled=false;}};
    row.append(select,code,save);
  }
}
