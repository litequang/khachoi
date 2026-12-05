import { parseConversation } from '../src/lib/conversation.mjs';
import { defaults,send,renderRows,openCount,css,decorateBrand,renderIdentity } from './ui.js';
import {mountWorkspace,attachTaskActions} from './workspace.js';
import {connectHandoffs} from './handoffClient.js';
import {mountHandoffNotice} from './handoffNotice.js';
import {rememberConversationChange} from './conversationLists.mjs';
const host=document.createElement('div');
host.style.cssText='all:initial;position:fixed;right:18px;bottom:90px;z-index:2147483646;display:none';
const root=host.attachShadow({mode:'closed'});
const style=document.createElement('style');style.textContent=css;
const wrap=document.createElement('div');
wrap.innerHTML='<button class="floating" id="toggle" aria-label="Tạo task Khách Ơi" aria-expanded="false" aria-controls="panel" title="Bấm để tạo task; kéo để di chuyển"><span class="floating-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H5l-3 2v-7.5A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11.5h8M12 7.5v8"/></svg></span><span class="floating-label"><span class="floating-title">Khách Ơi</span><span class="floating-subtitle">Công việc</span></span><span id="count" class="count" hidden></span><span id="handoff-badges" class="handoff-badges" hidden></span></button><div id="handoff-notice" class="handoff-notice" hidden></div><section class="panel fixed-main no-create" id="panel" hidden style="position:absolute;bottom:100%;right:0;margin-bottom:8px"><div class="head"><strong>Khách Ơi</strong><button id="close" aria-label="Đóng">×</button></div><div id="who" class="muted"></div><button id="login" hidden>Đăng nhập Khách Ơi</button><div class="create-slot"><form id="form" hidden><input id="name" type="text" maxlength="300" required placeholder="Nhập tên task…" aria-label="Tên task"><button class="primary" id="submit">＋ Tạo task</button></form></div><div id="msg" role="status" class="work-toast" hidden></div><div id="workspace"></div><aside id="work-side" class="panel work-side" hidden></aside><div class="bar" id="actions" hidden><span class="muted">Task của hội thoại</span><button id="refresh">Làm mới</button></div><div id="rows" class="tasks"></div><button id="history" hidden>Lịch sử (20 task)</button></section>';
root.append(style,wrap);document.documentElement.append(host);
const $=id=>root.getElementById(id);
decorateBrand(root.querySelector('.head strong'));
let settings={...defaults},url='',key='',epoch=0,current=null,busy=false,drag=null,skipClick=false,duplicateName='',historyRows=[],historyCursor=null,historyLoaded=false,historyBusy=false,historyRequest=0,badgeExpiry=0,panelPosition=null;
const workspace=mountWorkspace($('workspace'),{getContext:()=>current?{...current,historyRows,historyLoaded,historyBusy,loadHistory:(!historyLoaded||historyCursor)?()=>$('history').onclick():null}:null,side:$('work-side'),onError:e=>message(e,true),onChanged:refreshAfterChange,onHandoffSeen:keys=>handoffs.seen(keys)});
const notice=mountHandoffNotice($('handoff-notice'),$('handoff-badges'),{onOpen:async group=>{notice.dismiss();if($('panel').hidden){$('panel').hidden=false;$('toggle').setAttribute('aria-expanded','true');place(true);await load();}await workspace.openHandoff(group);},motion:()=>settings.handoffAnimation!==false,onResize:()=>place()});
const handoffs=connectHandoffs({enabled:()=>settings.floating&&chatPage(location.href),visible:()=>document.visibilityState==='visible',onUpdate:(summary,animate,status,errorCode)=>{const subtitle=root.querySelector('.floating-subtitle');subtitle.textContent=status==='error'?'Thông báo chưa kết nối':'Công việc';subtitle.title=status==='ready'?'Thông báo công việc: đã kết nối':status==='error'?'Thông báo lỗi: '+errorCode:status==='connecting'?'Đang kết nối thông báo':'';const shown=notice.update(summary,animate&&document.visibilityState==='visible'&&chatPage(location.href)&&settings.floating);workspace.setHandoff(summary);return shown&&animate&&document.visibilityState==='visible';}});
document.addEventListener('visibilitychange',()=>handoffs.refresh());window.addEventListener('blur',()=>handoffs.refresh());window.addEventListener('pagehide',e=>{if(!e.persisted)handoffs.stop();});window.addEventListener('pageshow',()=>handoffs.refresh());
function chatPage(raw){try{const u=new URL(raw);return /^\/admin\/apps\/socials?-channel\/[a-z0-9-]+\/[a-z0-9-]+\/?$/i.test(u.pathname);}catch{return false;}}
function place(reposition=false) {
  if(settings.position) {
    const button=$('toggle').getBoundingClientRect();
    const x=Math.min(Math.max(8,settings.position.x),Math.max(8,innerWidth-button.width-8));
    const y=Math.min(Math.max(8,settings.position.y),Math.max(8,innerHeight-button.height-8));
    host.style.left=x+'px';host.style.top=y+'px';host.style.right='auto';host.style.bottom='auto';
  } else {host.style.left='auto';host.style.top='auto';host.style.right='18px';host.style.bottom='90px';}
  const r=host.getBoundingClientRect();
  const width=Math.min(320,innerWidth-16),height=Math.min(520,innerHeight-16);
  const x=panelPosition&&!reposition?panelPosition.x:Math.max(8,Math.min(r.right-width,innerWidth-width-8));
  const y=panelPosition&&!reposition?panelPosition.y:r.top>=height+16?r.top-height-8:Math.min(r.bottom+8,innerHeight-height-8);
  if(!$('panel').hidden)panelPosition={x,y};
  Object.assign($('panel').style,{position:'fixed',width:width+'px',height:height+'px',left:x+'px',top:Math.max(8,y)+'px',right:'auto',bottom:'auto',margin:'0',maxHeight:'none',overflow:'visible'});
  const side=$('work-side'),sw=Math.min(330,innerWidth-16);
  const sx=x>=sw+16?x-sw-8:x+width+sw+8<=innerWidth?x+width+8:x;
  const n=$('handoff-notice'),nw=Math.min(290,innerWidth-16);let nx=Math.max(8,Math.min(r.right-nw,innerWidth-nw-8));if(!$('panel').hidden&&x>=nw+16)nx=x-nw-8;Object.assign(n.style,{position:'fixed',width:nw+'px',left:nx+'px',bottom:'auto'});const nh=n.hidden?260:n.getBoundingClientRect().height;let ny=r.top-nh-8;if(!$('panel').hidden)ny=Math.max(8,y);else if(ny<8)ny=r.bottom+8;n.style.top=Math.max(8,Math.min(ny,innerHeight-nh-8))+'px';
  Object.assign(side.style,{position:'fixed',left:sx+'px',top:Math.max(8,y)+'px',width:(sx===x?width:sw)+'px',height:height+'px'});
}
let toastTimer;function message(value,error=false){clearTimeout(toastTimer);$('msg').textContent=value;$('msg').className='work-toast '+(error?'error':'notice');$('msg').hidden=!value;if(value)toastTimer=setTimeout(()=>{$('msg').hidden=true;},4500);}
function closePanel(){workspace.closeMenu();$('panel').hidden=true;panelPosition=null;$('toggle').setAttribute('aria-expanded','false');}
function resetHistory(){historyRequest++;historyRows=[];historyCursor=null;historyLoaded=false;historyBusy=false;$('history').disabled=false;}
async function refreshAfterChange(change){check();if(change?.key===key&&change?.uid===current?.user?.uid)historyRows=rememberConversationChange(historyRows,change);await load(true);}
function clear() {$('panel').classList.add('no-create');$('who').textContent='';badgeExpiry=0;resetHistory();$('history').hidden=true;current=null;duplicateName='';$('name').value='';closePanel();$('count').hidden=true;$('rows').replaceChildren();$('form').hidden=true;$('login').hidden=true;$('actions').hidden=true;message('');}
function apply(data) {
  current=data;renderIdentity($('who'),data.user);
  $('login').hidden=!!data.user;$('form').hidden=!data.user||!data.conversation;$('panel').classList.toggle('no-create',!data.user||!data.conversation);$('actions').hidden=!data.user||!data.conversation;
  $('count').hidden=!settings.count||!data.user||!data.conversation;$('count').textContent=openCount(data.rows);$('count').title='Số task theo lần đồng bộ gần nhất';
  // Use the cache's original expiry, including when CONTEXT was a cache hit.
  // Looking at history must not extend the badge's lifetime.
  void badge();
  $('history').hidden=!data.user||!data.conversation||(historyLoaded&&!historyCursor);$('history').textContent=historyLoaded?'Xem thêm 20 task':'Lịch sử (20 task)';
  if(data.user&&data.conversation){const rows=[...data.rows,...historyRows];renderRows($('rows'),rows);attachTaskActions($('rows'),rows,{getContext:()=>current,onError:e=>message(e,true),onChanged:async change=>{await refreshAfterChange(change);await workspace.reload();}});}else $('rows').replaceChildren();
  workspace.contextChanged();
  place();
}
async function load(force=false) {
  const captured=epoch;
  try {const data=await send({type:'CONTEXT',refresh:force,key:key||undefined});if(captured!==epoch || (data.conversation?.conversationKey||'')!==key)return;apply(data);if($('msg').textContent==='Đang tải hội thoại…')message('');}
  catch(e){if(captured===epoch){$('count').hidden=true;$('form').hidden=true;$('panel').classList.add('no-create');$('login').hidden=false;$('history').hidden=true;$('rows').replaceChildren();current=null;message(e.message,true);}}
}
async function badge() {
  const captured=epoch;
  if(!settings.count)return;
  try{const d=await send({type:'BADGE',key});if(captured!==epoch||d.conversation?.conversationKey!==key)return;$('count').hidden=d.count===null;$('count').textContent=d.count??'';badgeExpiry=d.expiresAt||0;place();}catch{}
}
$('history').onclick=async()=>{
  if(historyBusy||!current?.user||!current.conversation||(historyLoaded&&!historyCursor))return;
  const captured=epoch,token=++historyRequest;historyBusy=true;$('history').disabled=true;workspace.contextChanged();
  try{const d=await send({type:'HISTORY',key,cursor:historyCursor});check();if(captured!==epoch||token!==historyRequest||!current?.user)return;historyRows=[...new Map([...d.rows,...historyRows].map(t=>[t.id,t])).values()];historyCursor=d.next;historyLoaded=true;apply(current);if(!historyRows.length)message('Chưa có lịch sử đã hoàn thành.');workspace.contextChanged();}
  catch(e){if(captured===epoch&&token===historyRequest)message(e.message,true);}finally{if(token===historyRequest){historyBusy=false;$('history').disabled=false;workspace.contextChanged();}}
};
async function resume(){try{const r=await send({type:'RESUME_FLOW'});if(r.resume&&settings.floating&&chatPage(location.href)){$('panel').hidden=false;$('toggle').setAttribute('aria-expanded','true');place(true);await load();await workspace.reload();}}catch{}}
function check() {
  if(badgeExpiry&&Date.now()>=badgeExpiry){$('count').hidden=true;badgeExpiry=0;}
  if(!host.isConnected) document.documentElement.append(host);
  if(url!==location.href) {
    url=location.href;handoffs.refresh();const c=parseConversation(url);const next=c?.conversationKey||'';
    if(key!==next){const wasOpen=!$('panel').hidden,position=panelPosition;key=next;epoch++;clear();if(wasOpen)panelPosition=position;workspace.contextChanged();if(settings.floating&&chatPage(url)){host.style.display='block';place();if(wasOpen){$('panel').hidden=false;$('toggle').setAttribute('aria-expanded','true');message('Đang tải hội thoại…');void load();}else if(key)void badge();}}
  }
  host.style.display=chatPage(url)&&settings.floating?'block':'none';
}
chrome.storage.local.get('settings').then(r=>{settings={...defaults,...r.settings};check();place();handoffs.refresh();if(key&&settings.floating){void badge();void resume();}});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.workRevision&&!$('panel').hidden){void workspace.reload();}if(area==='local'&&changes.authRevision){notice.update(null,false);workspace.setHandoff(null);handoffs.refresh();epoch++;clear();workspace.clear();if(key&&settings.floating)void badge();}if(area==='local'&&changes.settings){settings={...defaults,...changes.settings.newValue};check();place();handoffs.refresh();$('count').hidden=true;if(key&&settings.floating)void badge();}});
setInterval(check,350);window.addEventListener('popstate',check);window.addEventListener('resize',()=>place(true));
window.addEventListener('focus',()=>{check();handoffs.refresh();if(!settings.floating||!chatPage(location.href))return;if($('panel').hidden){if(key)void badge();}else{void load();void workspace.reload();}});
$('toggle').onclick=()=>{if(skipClick){skipClick=false;return;}check();if(!chatPage(location.href))return;$('panel').hidden=!$('panel').hidden;$('toggle').setAttribute('aria-expanded',String(!$('panel').hidden));if($('panel').hidden)workspace.closeMenu();if(!$('panel').hidden){place();void load();void workspace.reload();if(key)$('name').focus();}};
$('close').onclick=closePanel;
$('login').onclick=()=>send({type:'OPEN_LOGIN'}).catch(e=>message(e.message,true));
$('refresh').onclick=()=>{resetHistory();void load(true).then(()=>workspace.refreshOpenHistory());void workspace.reload(true);};
$('name').oninput=()=>{duplicateName='';message('');};
$('form').onsubmit=async e=>{
  e.preventDefault();check();if(busy||!current?.user||!key)return;
  const name=$('name').value.trim(),captured=epoch,oldKey=key;
  if(!name)return;busy=true;$('submit').disabled=true;
  try {
    const data=await send({type:'CREATE',key:oldKey,name,confirmDuplicate:duplicateName===name});
    if(captured!==epoch)return;
    if(data.duplicate){duplicateName=name;message('Đã có task trùng tên đang xử lý. Bấm Tạo task lần nữa nếu vẫn muốn tạo.',true);return;}
    if(!data.created)throw new Error('Chưa tạo được task. Kiểm tra đăng nhập.');
    apply({...current,rows:data.rows});$('name').value='';duplicateName='';message('Đã tạo task!');
    if(settings.autoClose)closePanel();else void workspace.reload();
  }catch(e){if(captured===epoch)message(e.message,true);}
  finally{busy=false;$('submit').disabled=false;}
};
$('toggle').onpointerdown=e=>{if(e.button!==0)return;const r=host.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};$('toggle').setPointerCapture(e.pointerId);};
$('toggle').onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>6)drag.moved=true;if(drag.moved){settings.position={x:drag.left+dx,y:drag.top+dy};place(true);}};
$('toggle').onpointerup=()=>{if(drag?.moved){skipClick=true;void chrome.storage.local.set({settings});setTimeout(()=>{skipClick=false;},200);}drag=null;};
$('toggle').onpointercancel=()=>{drag=null;};
check();
