import {send,statusLabel} from './ui.js';
import {canDesign,designQueue,nextDesign,unopened,saleQueue,transitions} from '../src/lib/workQueue.mjs';
export function mountWorkspace(el,{getContext,onError,onChanged}){
  let data=null,view='',scope='all',busy=false,request=0;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const btn=(text,fn,cls='work-button')=>{const b=node('button',text,cls);b.type='button';b.disabled=busy;b.onclick=fn;return b;};
  const message=async(m)=>{if(busy)return;busy=true;render();try{const r=await send({...m,tabId:getContext()?.tabId});if(r.empty)onError('Không còn task khác để mở.');if(r.opened)await reload();if(r.changed){await reload(true);await onChanged?.();}}catch(e){onError(e.message);await reload(false);}finally{busy=false;render();}};
  function render(){
    el.replaceChildren();if(!data?.user)return;
    const rows=data.rows||[],mine=scope==='mine'?rows.filter(t=>t.createdByUid===data.user.uid):rows;
    const design=canDesign(data.user.role),queue=designQueue(rows),fresh=queue.filter(unopened),seen=queue.filter(t=>!unopened(t)),deposit=saleQueue(mine,'WAITING_DEPOSIT'),order=saleQueue(mine,'WAITING_ORDER');
    const title=node('div',undefined,'work-header');title.append(node('strong','Việc cần xử lý'),btn('↻',()=>reload(true)));el.append(title);
    const filter=node('div',undefined,'work-filter');
    for(const [k,label] of [['all','Tất cả'],['mine','Của tôi']])filter.append(btn(label,()=>{scope=k;render();},'work-filter-button'+(scope===k?' selected':'')));
    el.append(filter);
    if(!view||(!design&&['new','seen'].includes(view)))view=design?'new':'deposit';
    const tabs=node('div',undefined,'work-grid');
    const groups=[...(design?[['new','Task mới',fresh],['seen','Đã mở',seen]]:[]),['deposit','Đợi cọc',deposit],['order','Đợi lên đơn',order]];
    for(const [id,label,items] of groups){const b=btn('',()=>{view=id;render();},'work-tile '+id+(view===id?' selected':''));b.append(node('strong',String(items.length)),node('span',label));tabs.append(b);}el.append(tabs);
    if(design){
      const next=nextDesign(rows,getContext()?.conversation?.conversationKey||null);
      const box=node('div',undefined,'work-next');box.append(node('small','TASK TIẾP THEO'),node('strong',next?.name||'Không còn task khác'));
      const b=btn('Mở task tiếp theo →',()=>message({type:'NEXT_TASK'}),'primary');b.disabled=busy||!next;box.append(b);el.append(box);
    }
    const list=node('div',undefined,'work-list');const items=groups.find(g=>g[0]===view)?.[2]||[];
    if(!items.length)list.append(node('div','Không có công việc.','muted'));
    for(const t of items){const row=node('div',undefined,'work-row');const link=btn(t.name+' ↗',()=>message({type:'OPEN_TASK',id:t.id,expectedStatus:t.status}),'work-link');row.append(link,node('small',(t.createdByName||'')+' · '+statusLabel[t.status],'muted'));list.append(row);}
    el.append(list,node('small','Đồng bộ theo nhu cầu · cache 60 giây','muted'));
  }
  async function reload(force=false){const n=++request;try{const r=await send({type:'WORK',tabId:getContext()?.tabId,refresh:force});if(n===request){data=r;render();}}catch(e){if(n===request){data=null;render();onError(e.message);}}}
  function clear(){request++;data=null;render();}
  return {reload,clear,contextChanged:render};
}
export function attachTaskActions(element,rows,{getContext,onError,onChanged}){
  for(const row of Array.from(element.querySelectorAll('.task'))){
    const t=rows.find(t=>t.id===row.dataset.taskId);if(!t||!transitions[t.status]?.length)continue;
    const select=document.createElement('select');select.setAttribute('aria-label','Cập nhật '+t.name);select.className='work-status';
    const def=document.createElement('option');def.value='';def.textContent='Cập nhật…';select.append(def);
    for(const status of transitions[t.status]){const o=document.createElement('option');o.value=status;o.textContent=statusLabel[status]||status;select.append(o);}
    const code=document.createElement('input');code.type='text';code.placeholder='Mã đơn Sapo';code.hidden=true;code.maxLength=100;
    const save=document.createElement('button');save.type='button';save.textContent='Lưu';save.hidden=true;
    select.onchange=()=>{code.hidden=select.value!=='SAPO_ORDERED';save.hidden=!select.value;};
    save.onclick=async()=>{if(!select.value)return;save.disabled=true;select.disabled=true;try{const ctx=getContext();if(!ctx?.conversation)throw Error('Hội thoại đã thay đổi.');const r=await send({type:'SET_STATUS',id:t.id,expectedStatus:t.status,status:select.value,code:code.value,key:ctx?.conversation?.conversationKey,tabId:ctx?.tabId});if(r.changed)await onChanged();}catch(e){onError(e.message);}finally{save.disabled=false;select.disabled=false;}};
    row.append(select,code,save);
  }
}
