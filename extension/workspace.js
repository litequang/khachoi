import {send,statusLabel} from './ui.js';
import {canDesign,designQueue,nextDesign,nextOrder,unopened,saleQueue,transitions} from '../src/lib/workQueue.mjs';
import {parseConversation} from '../src/lib/conversation.mjs';
export function mountWorkspace(el,{getContext,onError,onChanged,side=null}){
 let data=null,view='',scope=null,mode=null,filter='all',busy=false,request=0,code='',codeId=null,account=null;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,fn,cls='work-button')=>{const b=node('button',text,cls);b.type='button';b.disabled=busy;b.onclick=fn;return b;};
 const prefKey=()=> 'workPreferences:'+data?.user?.uid;
 function savePref(){if(data?.user)void chrome.storage.local.set({[prefKey()]:{scope,mode}}).catch(()=>{});}
 async function action(m){
  if(busy)return;busy=true;render();
  try{
   const r=await send({...m,tabId:getContext()?.tabId});
   if(r.empty)onError('Không còn công việc trong vòng xử lý này.');
   if(r.changed||r.skipped||r.reset){code='';codeId=null;await reload();if(r.changed)await onChanged?.();}
   else if(r.opened||r.renewed)await reload();
  }catch(e){onError(e.message);await reload();}
  finally{busy=false;render();}
 }
 function toggle(id){view=view===id?'':id;render();}
 function render(){
  el.replaceChildren();if(side){side.replaceChildren();side.hidden=true;}
  el.closest('.fixed-main')?.classList.toggle('order-active',!!(data?.user&&data.flow?.mode==='order'&&data.flow.id));
  if(!data?.user)return;
  const rows=data.rows||[],design=canDesign(data.user.role),ctx=getContext(),key=ctx?.conversation?.conversationKey;
  const selected=scope==='mine'?rows.filter(t=>t.createdByUid===data.user.uid):rows;
  const queue=designQueue(selected),deposit=saleQueue(selected,'WAITING_DEPOSIT'),order=saleQueue(selected,'WAITING_ORDER');
  const groups=[['tasks','Task',queue],['deposit','Đợi cọc',deposit],['order','Đợi lên đơn',order]];
  const header=node('div',undefined,'work-header');header.append(node('strong','Tổng công việc'),node('strong',String(selected.length),'work-total'),btn('↻',()=>reload(true)));el.append(header);
  const scopes=node('div',undefined,'work-filter');
  for(const [k,l] of [['mine','Của tôi'],['all','Tất cả']])scopes.append(btn(l,()=>{scope=k;savePref();render();},'work-filter-button'+(scope===k?' selected':'')));el.append(scopes);
  const tiles=node('div',undefined,'work-grid');for(const [id,label,items] of groups){const b=btn('',()=>toggle(id),'work-tile '+id+(view===id?' selected':''));b.append(node('strong',String(items.length)),node('span',label));tiles.append(b);}el.append(tiles);
  const flow=data.flow?.mode==='order'?data.flow:null;
  const directTasks=key?(ctx?.rows||[]).filter(t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)&&(design||(t.createdByUid||rows.find(r=>r.id===t.id)?.createdByUid)===data.user.uid)):[];
  const startDirect=t=>action({type:'START_CURRENT_ORDER',id:t.id,key,expectedStatus:t.status,scope:design&&scope==='all'?'all':'mine'});
  if(design){const switcher=node('div',undefined,'work-filter work-mode');
   for(const [k,l] of [['design','Thiết kế'],['order','Lên đơn hàng']])switcher.append(btn(l,()=>{if(flow?.id&&k==='design'){onError('Hoàn tất hoặc bỏ qua đơn đang xử lý trước.');return;}mode=k;savePref();render();},'work-filter-button mode-'+k+(mode===k?' selected':'')));el.append(switcher);}
  const box=node('div',undefined,'work-next fixed-action '+(mode==='design'&&design?'action-design':flow?.id?'action-order action-active':'action-order'));
  if(mode==='design'&&design){
   const next=nextDesign(rows,key);box.append(node('small','TASK TIẾP THEO'),node('strong',next?.name||'Không còn task khác','work-name'));
   const b=btn('Mở task tiếp theo →',()=>action({type:'NEXT_TASK'}),'primary');b.disabled=busy||!next;box.append(b,node('small','Ưu tiên task mới, rồi lần mở lâu nhất.'));
  }else{
   const all=design&&scope==='all',next=nextOrder(rows,data.user.uid,{all,skip:flow?.all===all?flow.skip||[]:[]});
   if(flow?.id){
    if(codeId!==flow.id){codeId=flow.id;code='';}
    const matching=key===flow.key;
    box.append(node('small','ĐANG LÊN ĐƠN'),node('strong',flow.name||'Task đang xử lý','work-name'));
    const lease=node('div',undefined,'work-lease');lease.append(node('small','Giữ chỗ đến '+new Date(flow.expiresAt||0).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})),btn('Gia hạn 5 phút',()=>action({type:'RENEW_ORDER',id:flow.id}),'work-filter-button'));lease.title='Hết giờ cần gia hạn trước khi xác nhận.';box.append(lease);
    const form=node('form',undefined,'work-order-form');const input=node('input');input.type='text';input.maxLength=100;input.placeholder='Nhập mã đơn Sapo…';input.setAttribute('aria-label','Mã đơn Sapo');input.value=code;input.disabled=!matching||busy;
    const save=btn('Xác nhận đã lên đơn',()=>{},'primary');save.type='submit';save.disabled=busy||!matching||!code.trim();input.oninput=()=>{code=input.value;save.disabled=busy||!matching||!code.trim();};
    form.onsubmit=e=>{e.preventDefault();if(matching&&code.trim())void action({type:'FINISH_ORDER',id:flow.id,key,code});};form.append(input,save);if(matching)box.append(form);
    const tools=node('div',undefined,'work-filter order-tools');tools.append(btn('Bỏ qua',()=>action({type:'SKIP_ORDER',id:flow.id})),btn('Đuổi khách',()=>{if(window.confirm('Chuyển task này sang Đuổi khách?'))void action({type:'REJECT_ORDER',id:flow.id,key});},'work-danger'));box.append(tools);
    if(!matching){box.append(btn('Mở lại hội thoại',()=>action({type:'OPEN_TASK',id:flow.id,expectedStatus:flow.expectedStatus||'WAITING_ORDER',purpose:'order'}),'primary'));box.append(node('small','Chỉ xác nhận mã tại đúng hội thoại.'));}
   }else{
    box.append(node('small','ĐƠN HÀNG TIẾP THEO'),node('strong',next?.name||'Không còn đơn trong vòng xử lý','work-name'));
    const b=btn(flow?.started?'Lên đơn hàng tiếp theo →':'Lên đơn hàng →',()=>action({type:'NEXT_ORDER',scope:all?'all':'mine'}),'primary');b.disabled=busy||!next;box.append(b,node('small',all?'Đơn của tất cả nhân viên':'Chỉ đơn do tôi tạo'));
    if(flow?.skip?.length)box.append(btn('Xem lại đơn đã bỏ qua',()=>action({type:'RESET_ORDER',scope:all?'all':'mine'})));
   }
  }
  if(!flow?.id&&directTasks.length){const direct=btn('Lên đơn khách này'+(directTasks.length>1?' ('+directTasks.length+')':''),()=>{if(directTasks.length===1)void startDirect(directTasks[0]);else toggle('direct');},'work-direct');box.append(direct);}
  for(const title of box.querySelectorAll('.work-name'))title.title=title.textContent;el.append(box);
  const links=node('div',undefined,'work-links');
  links.append(btn('Task hội thoại ‹',()=>toggle('current')),btn('Lịch sử ‹',()=>toggle('history')));el.append(links);
  if(!view)return;
  const pane=side||node('div',undefined,'work-inline');if(side)side.hidden=false;else el.append(pane);
  const title=node('div',undefined,'work-header');title.append(node('strong',groups.find(g=>g[0]===view)?.[1]||(view==='direct'?'Chọn task lên đơn':view==='current'?'Task hội thoại':'Lịch sử hội thoại')),btn('×',()=>toggle(view)));pane.append(title);
  if(view==='direct'){
   const list=node('div',undefined,'work-list');pane.append(list);
   if(!directTasks.length)list.append(node('p','Không có task phù hợp trong hội thoại này.','muted'));
   for(const t of directTasks){const row=node('div',undefined,'work-row');row.append(node('strong',t.name),node('small',statusLabel[t.status],'muted'),btn('Lên đơn task này',()=>{view='';void startDirect(t);},'work-direct'));list.append(row);}return;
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
 async function reload(force=false){const n=++request;try{const r=await send({type:'WORK',tabId:getContext()?.tabId,refresh:force});if(n!==request)return;data=r;if(account!==r.user?.uid){account=r.user?.uid;code='';codeId=null;const pref=account?(await chrome.storage.local.get(prefKey()))[prefKey()]:null;if(n!==request)return;scope=pref?.scope||(canDesign(r.user?.role)?'all':'mine');mode=pref?.mode||(canDesign(r.user?.role)?'design':'order');view='';}if(r.flow?.mode==='order'&&r.flow.id){mode='order';if(view==='direct')view='';}render();}catch(e){if(n===request){onError(e.message);}}}
 function clear(){request++;data=null;account=null;view='';code='';codeId=null;render();}
 return {reload,clear,contextChanged:render};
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
