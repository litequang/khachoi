import {conversationStates,stateId,allowedConversationAction,resolveConversationAction,menuPosition} from './conversationStatus.mjs';
import {icon} from './ui.js';
export function mountConversationMenu(container,{onAction,onError}){
 const root=container.getRootNode(),doc=container.ownerDocument;
 const portal=doc.createElement('div');portal.className='conversation-menu';portal.hidden=true;
 (root.nodeType===9?doc.body:root).append(portal);
 let selection=null,ctx=null,rows=[],anchor=null,code='',order=false,busy=false;
 const make=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 function stateIcon(s){const symbols={new:'sparkle',designing:'DESIGNER',deposit:'wallet',order:'cart',done:'check',reject:'reject'};return icon(symbols[s.tone]);}
 function close(focus=false){
  const old=anchor;selection=null;anchor=null;code='';order=false;portal.hidden=true;portal.replaceChildren();
  old?.setAttribute('aria-expanded','false');
  if(focus&&old?.isConnected)old.focus();
 }
 function place(){
  if(!selection||portal.hidden||!anchor?.isConnected)return;
  const a=anchor.getBoundingClientRect(),list=anchor.closest('.conversation-task-list')?.getBoundingClientRect();
  if(a.bottom<=0||a.top>=innerHeight||list&&(a.bottom<=list.top||a.top>=list.bottom)){close();return;}
  portal.style.width=Math.min(220,innerWidth-16)+'px';portal.style.maxHeight='none';
  const pos=menuPosition(a,portal.getBoundingClientRect().width,portal.getBoundingClientRect().height,innerWidth,innerHeight);
  Object.assign(portal.style,{left:pos.left+'px',top:pos.top+'px',maxHeight:pos.maxHeight+'px'});
 }
 function valid(kind){return resolveConversationAction(selection,rows,ctx||{},kind);}
 function submit(kind){
  const t=valid(kind);if(busy||!t){close();onError('Task hoặc hội thoại đã thay đổi. Hãy thử lại.');return;}
  if(kind==='SAPO_ORDERED'&&!code.trim())return;
  if(kind==='NO_ORDER'&&!window.confirm('Chuyển '+t.name+' sang Đuổi khách?'))return;
  const request={task:t,kind,code:code.trim(),key:selection.key,uid:selection.uid};
  close();void onAction(request);
 }
 function paintMenu(){
  if(!selection||!anchor)return;
  const t=rows.find(t=>t.id===selection.id);if(!t){close();return;}
  portal.replaceChildren();
  const heading=make('div','conversation-menu-title',t.name);heading.title=t.name;portal.append(heading);
  for(const s of conversationStates){
   const b=make('button','conversation-menu-item state-'+s.tone);b.type='button';b.dataset.state=s.id;
   const current=stateId(t)===s.id;b.disabled=busy||!valid(s.id);b.setAttribute('aria-current',current?'true':'false');
   b.append(stateIcon(s),make('span','',s.label));if(current)b.append(icon('check'));
   if(s.id==='new'||s.id==='designing')b.title='Tự xác định theo lượt mở task thiết kế';
   b.onclick=()=>{if(!valid(s.id))return;if(s.id==='SAPO_ORDERED'){order=true;paintMenu();portal.querySelector('input')?.focus();}else submit(s.id);};portal.append(b);
  }
  if(order&&valid('SAPO_ORDERED')){
   const form=make('form','conversation-menu-order');const input=make('input');input.type='text';input.maxLength=100;input.placeholder='Mã đơn Sapo…';input.setAttribute('aria-label','Mã đơn Sapo');input.value=code;
   const save=make('button','conversation-menu-save','Xác nhận lên đơn');save.type='submit';save.disabled=!code.trim();input.oninput=()=>{code=input.value;save.disabled=!code.trim();};form.onsubmit=e=>{e.preventDefault();submit('SAPO_ORDERED');};form.append(input,save);portal.append(form);
  }
  portal.hidden=false;anchor.setAttribute('aria-expanded','true');place();
 }
 function open(t,b){
  if(selection?.id===t.id){close(true);return;}
  close();selection={id:t.id,status:t.status,key:ctx.key,uid:ctx.user.uid};anchor=b;paintMenu();
 }
 function outside(e){
  if(!selection)return;
  const path=e.composedPath();
  if(path.includes(portal)||path.some(n=>n?.classList?.contains('conversation-state')))return;
  // Closed shadow roots retarget events at document; the root handler decides
  // whether a click inside this extension is outside the menu.
  if(root.nodeType!==9&&e.currentTarget===doc&&path.includes(root.host))return;
  close();
 }
 doc.addEventListener('pointerdown',outside,true);
 if(root.nodeType!==9)root.addEventListener('pointerdown',outside,true);
 const escape=e=>{if(selection&&e.key==='Escape'){e.preventDefault();close(true);}};
 doc.addEventListener('keydown',escape,true);
 window.addEventListener('resize',place);
 window.addEventListener('scroll',e=>{if(e.target===doc)place();},true);
 function render(section,nextRows,nextContext,isBusy){
  const priorAnchor=anchor,prior=selection;const previousInput=portal.querySelector('input'),focused=root.activeElement===previousInput&&!!previousInput;
  const caret=focused?[previousInput.selectionStart,previousInput.selectionEnd]:null;
  rows=nextRows;ctx=nextContext;busy=isBusy;
  const list=make('div','conversation-task-list');
  list.setAttribute('aria-label','Công việc của khách');
  if(!ctx.key)list.append(make('small','muted','Chưa chọn hội thoại'));
  else if(!rows.length)list.append(make('small','muted','Chưa có công việc'));
  const scroll=priorAnchor?.closest('.conversation-task-list')?.scrollTop||0;
  let selectedAnchor=null;
  for(const t of rows){
   const s=conversationStates.find(s=>s.id===stateId(t));if(!s)continue;
   const row=make('div','conversation-task-row');row.dataset.taskId=t.id;
   const mark=make('span','conversation-task-icon state-'+s.tone);mark.append(stateIcon(s));mark.title=s.label;
   const name=make('span','conversation-task-name',t.name);name.title=t.name;
   const b=make('button','conversation-state state-'+s.tone);b.type='button';b.dataset.taskId=t.id;
   b.append(make('span','',s.label),icon('chevron'));b.setAttribute('aria-label','Trạng thái '+t.name+': '+s.label);b.setAttribute('aria-expanded','false');b.disabled=busy;b.onclick=()=>open(t,b);
   if(prior?.id===t.id)selectedAnchor=b;
   row.append(mark,name,b);list.append(row);
  }
  section.append(list);list.scrollTop=scroll;
  list.addEventListener('scroll',()=>{if(selection)place();},{passive:true});
  if(prior){
   const live=rows.find(t=>t.id===prior.id);
   if(!selectedAnchor||busy||prior.key!==ctx.key||prior.uid!==ctx.user?.uid||live?.status!==prior.status){close();return;}
   anchor=selectedAnchor;
   if(order&&!valid('SAPO_ORDERED')){close();return;}
   paintMenu();if(focused){const input=portal.querySelector('input');input?.focus();if(caret)input?.setSelectionRange(...caret);}
  }
 }
 return {render,close};
}
