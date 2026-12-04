import {createMessagePicker,handoffGroup} from './handoffMessages.mjs';
const robot='<svg viewBox="0 0 72 72" width="55" height="55" aria-hidden="true"><circle cx="36" cy="36" r="33" fill="#dbeafe"/><g class="handoff-robot"><path d="M36 24V13" stroke="#2563eb" stroke-width="3"/><circle cx="36" cy="12" r="4" fill="#f59e0b"/><rect x="17" y="23" width="38" height="38" rx="13" fill="#2563eb"/><rect x="22" y="28" width="28" height="22" rx="9" fill="white"/><circle cx="30" cy="38" r="3" fill="#1e293b"/><circle cx="42" cy="38" r="3" fill="#1e293b"/><path d="M32 43Q36 48 40 43" stroke="#1e293b" stroke-width="2" fill="none"/><path d="M17 40L8 30M55 40L64 27" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/></g></svg>';
export function mountHandoffNotice(el,badges,{onOpen,motion,onResize}){
 let data=null,timer=null,shown=false,phrase=null;
 const pick=createMessagePicker();
 const themes={coin:'🪙',wallet:'👛',relay:'🏃',ball:'⚽',robot:'🤖',flag:'🏁',bell:'🔔',rocket:'🚀',cart:'🛒',check:'✅',palette:'🎨',brush:'🖌️',bulb:'💡',pencil:'✏️',sparkles:'✨'};
 const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 function dismiss(){clearTimeout(timer);shown=false;phrase=null;el.hidden=true;el.classList.remove('handoff-animate');}
 function render(){
  badges.replaceChildren();const d=data,unread=(d?.newDeposit||0)+(d?.newOrder||0)+(d?.newDesign||0);
  badges.hidden=!d||!unread;
  if(!d){dismiss();return;}
  for(const [id,n,title] of [['deposit',d.newDeposit,'Đợi cọc mới'],['order',d.newOrder,'Đợi lên đơn mới'],['design',d.newDesign,'Task mới chờ thiết kế']])if(n){const b=make('span','handoff-badge '+id,String(n));b.title=title+': '+n;badges.append(b);}
  if(!shown||!unread){dismiss();return;}
  el.replaceChildren();el.hidden=false;
  const header=make('div','handoff-head');const mascot=make('div','handoff-mascot');mascot.innerHTML=robot;
  if(phrase){const prop=make('span','handoff-prop theme-'+phrase.theme,themes[phrase.theme]||'✨');prop.setAttribute('aria-hidden','true');mascot.append(prop);}
  const info=make('div','handoff-copy');info.append(make('strong','',phrase?.title||'Sale ơi, đến lượt bạn!'),make('small','',phrase?.subtitle||''),make('small','handoff-unread',unread+' task mới cần xem'));
  const close=make('button','handoff-close','×');close.type='button';close.setAttribute('aria-label','Đóng thông báo');close.onclick=dismiss;
  header.append(mascot,info,close);el.append(header);
  for(const [id,n,total,label] of [['deposit',d.newDeposit,d.deposit,'Đợi cọc'],['order',d.newOrder,d.order,'Đợi lên đơn'],['design',d.newDesign,d.design,'Task mới']]){
   if(!total)continue;
   const b=make('button','handoff-item '+id);b.type='button';const text=make('span','');text.append(make('strong','',label),make('small','',n?'+'+n+' mới':'Đã xem'));
   const pict=make('span','handoff-pict');pict.textContent=id==='deposit'?'🪙':id==='design'?'🎨':'🛒';
   b.append(pict,text,make('strong','handoff-total',String(total)));b.onclick=()=>onOpen(id);el.append(b);
  }
  if(d.newDesign){const next=make('button','handoff-design-next','Mở task tiếp theo →');next.type='button';next.onclick=()=>onOpen('design-next');el.append(next);}
  const later=make('button','handoff-later','Để lát nữa');later.type='button';later.onclick=dismiss;el.append(later);
 }
 return {dismiss,update(summary,animate){
  const oldName=data?.displayName;data=summary;
  if(animate&&summary&&handoffGroup(summary)){phrase=pick(summary,summary.displayName);shown=true;clearTimeout(timer);el.classList.toggle('handoff-animate',motion());
   // End only the motion, not the notification. Sale dismisses explicitly.
   timer=setTimeout(()=>{el.classList.remove('handoff-animate');timer=null;},5000);}
  else if(shown&&summary&&handoffGroup(summary)&&(phrase?.group!==handoffGroup(summary)||oldName!==summary.displayName)){phrase=pick(summary,summary.displayName);}
  render();onResize?.();return shown&&!el.hidden;
 }};
}
