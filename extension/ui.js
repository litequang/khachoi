export const defaults={floating:true,count:true,autoClose:true,position:null,handoffAnimation:true};
export const statusLabel={DESIGNING:'Đang thiết kế',WAITING_DEPOSIT:'Chờ cọc',WAITING_ORDER:'Đợi lên đơn',SAPO_ORDERED:'Đã lên đơn',NO_ORDER:'Không đặt hàng'};
const iconShapes={
 sparkle:'<path d="M12 2 14.7 9.3 22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7L12 2Z"/>',wallet:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M21 10h-5a2 2 0 0 0 0 4h5M17 12h.01"/>',cart:'<path d="M2 3h3l3 12h11l3-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',check:'<path d="m5 12 4 4L19 6"/>',reject:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 6 0 0 1 12-1m2-7 6 6m0-6-6 6"/>',chevron:'<path d="m6 9 6 6 6-6"/>',
 brand:'<path d="M21 11a8 8 0 0 1-8 8H6l-4 3V11a9 9 0 0 1 18-4"/><path d="M7 12c2 3 5 3 7 0M8 8h.01M14 8h.01M20 1v4M18 3h4"/>',
 list:'<path d="m3 6 1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2M10 6h11M10 12h11M10 18h11"/>',
 history:'<path d="M3 11a9 9 0 1 1 2.5 7M3 4v7h7M12 7v5l3 2"/>',
 SALE:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a21 21 0 0 0 18 0M12 12v3"/>',
 DESIGNER:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.5-3.3 1.7 1.7 0 0 1 1.2-2.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7.5" cy="10" r=".7"/><circle cx="10" cy="6.5" r=".7"/><circle cx="14.5" cy="7" r=".7"/>',
 ADMIN:'<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4Z"/><path d="m8 12 3 3 5-6"/>'
};
export function icon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round',class:'ui-icon','aria-hidden':'true',focusable:'false'}))svg.setAttribute(key,value);
 svg.innerHTML=iconShapes[kind]||iconShapes.brand;return svg;
}
export function decorateBrand(element){element.classList.add('brand-title');element.prepend(icon('brand'));}
export function renderIdentity(element,user){
 element.replaceChildren();element.classList.add('identity');
 if(!user){element.textContent='Chưa đăng nhập';return;}
 const badge=document.createElement('span'),name=document.createElement('span');
 badge.className='role-badge role-'+user.role;
 badge.title={SALE:'Bán hàng (SALE)',DESIGNER:'Thiết kế',ADMIN:'Quản trị'}[user.role]||user.role;
 badge.setAttribute('aria-label',badge.title);badge.setAttribute('role','img');badge.append(icon(user.role));
 name.className='identity-name';name.textContent=user.name||'';name.title=user.name||'';element.append(badge,name);
}
export async function send(message) {
  const res=await chrome.runtime.sendMessage(message);
  if(!res?.ok) throw new Error(res?.error||'Không thể kết nối Khách Ơi.');
  return res;
}
export const openCount=rows=>rows.filter(t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)).length;
export function renderRows(element,rows) {
  element.replaceChildren();
  for(const [label,filter] of [['Đang xử lý',t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)],['Lịch sử',t=>!['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)]]) {
    const items=rows.filter(filter); if(!items.length) continue;
    const heading=document.createElement('h4');heading.textContent=label+' ('+items.length+')';element.append(heading);
    for(const t of items) {
      const row=document.createElement('div');row.className='task';row.dataset.taskId=t.id;
      const title=document.createElement('span');title.textContent=t.name;
      const state=document.createElement('small');state.textContent=statusLabel[t.status]||t.status||'';
      row.append(title,state);element.append(row);
    }
  }
  if(!rows.length) element.textContent='Chưa có task của hội thoại này.';
}
export const css=String.raw`
*{box-sizing:border-box} [hidden]{display:none!important} .panel{background:#fff;color:#1e293b;border:1px solid #dbe3ef;border-radius:18px;padding:16px;box-shadow:0 12px 40px #0f172a25;font:14px/1.45 system-ui,sans-serif;width:340px;max-width:calc(100vw - 24px)}
.head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}.head strong{font-size:18px}
button,input{font:inherit}button{cursor:pointer;border:0;border-radius:9px;padding:9px 12px;background:#eaf0f9;color:#1e3a8a;font-weight:600}button:disabled{opacity:.5;cursor:wait}button.primary{background:#2563eb;color:white;width:100%}input[type=text],input[type=password]{width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:9px;margin:7px 0;color:#1e293b;background:white}input:focus{outline:2px solid #93c5fd} .muted{font-size:12px;color:#64748b}.error{color:#b91c1c;font-size:12px;white-space:pre-wrap}.notice{font-size:12px;color:#15803d}.tasks{max-height:210px;overflow:auto;margin-top:12px;font-size:12px;color:#64748b}.task{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid #e2e8f0;color:#1e293b}.task span{overflow-wrap:anywhere}.task small{color:#475569;text-align:right;flex-shrink:0}h4{margin:8px 0;color:#475569}label{display:block;margin:8px 0}
.floating{display:flex;align-items:center;gap:10px;min-height:54px;padding:8px 14px 8px 9px;border:1px solid #ffffff80;border-radius:19px;background:linear-gradient(125deg,#2563eb,#1d4ed8 48%,#4f46e5);color:#fff;box-shadow:0 8px 24px #1d4ed845,0 2px 6px #0f172a20,inset 0 1px 0 #ffffff35;font:600 14px/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;touch-action:none;user-select:none;transition:box-shadow .18s,filter .18s}
.floating:hover{filter:brightness(1.08);box-shadow:0 10px 28px #1d4ed860,0 3px 8px #0f172a25,inset 0 1px 0 #ffffff45}.floating:active{filter:brightness(.96)}.floating:focus-visible{outline:3px solid #93c5fd;outline-offset:3px}.floating-icon{display:grid;place-items:center;flex-shrink:0;width:36px;height:36px;border:1px solid #ffffff40;border-radius:12px;background:#ffffff20}.floating-icon svg{display:block}.floating-label{display:flex;flex-direction:column;gap:3px;text-align:left;white-space:nowrap}.floating-title{font-size:14px;font-weight:750;letter-spacing:-.15px}.floating-subtitle{font-size:10px;font-weight:500;color:#dbeafe;letter-spacing:.25px}.count{display:grid;place-items:center;min-width:23px;height:23px;margin-left:3px;padding:0 6px;border-radius:9px;background:#fff;color:#1d4ed8;font-size:12px;font-weight:800;box-shadow:0 1px 3px #0f172a18}.bar{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px}.bar button{font-size:12px}
.work-header{display:flex;align-items:center;justify-content:space-between;margin-top:12px}.work-header button{padding:4px 9px}.work-filter{display:flex;gap:5px;margin:7px 0}.work-filter-button{padding:4px 9px;font-size:11px;background:#f1f5f9;color:#64748b}.work-filter-button.selected{background:#dbeafe;color:#1d4ed8}.work-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.work-tile{background:#f8fafc;border:1px solid #e2e8f0;display:flex;flex-direction:column;text-align:left;gap:3px;padding:9px 11px;color:#334155}.work-tile strong{font-size:22px;line-height:1.1}.work-tile span{font-size:11px}.work-tile.new{color:#2563eb}.work-tile.seen,.work-tile.deposit{color:#b45309}.work-tile.order{color:#15803d}.work-tile.selected{border-color:currentColor;background:#f0f6ff}.work-next{background:#eff6ff;border-radius:12px;padding:10px;margin-top:8px;display:grid;gap:5px}.work-next small{font-size:10px;color:#64748b}.work-next strong{overflow-wrap:anywhere}.work-list{max-height:180px;overflow:auto;margin:6px 0}.work-row{display:grid;gap:2px;padding:5px 0;border-bottom:1px solid #e2e8f0}.work-link{text-align:left;background:transparent;color:#1d4ed8;padding:4px 0;overflow-wrap:anywhere}.task{flex-wrap:wrap}.task .work-status{width:100%;font:inherit;border:1px solid #cbd5e1;border-radius:7px;padding:5px;background:#fff;color:#334155}
.fixed-main{display:flex;flex-direction:column;gap:4px;padding:13px}.fixed-main .head{margin-bottom:1px}.fixed-main .create-slot{height:84px;flex:none}.fixed-main #workspace{flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable}.fixed-main #rows,.fixed-main #actions,.fixed-main #history,.legacy-rows,.legacy-history{display:none!important}.work-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.work-tile{padding:9px 6px;align-items:center;text-align:center;min-height:64px}.work-tile.tasks{color:#2563eb}.work-total{margin-left:auto;font-size:20px}.work-name{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;min-height:20px}.fixed-action{min-height:142px;max-height:225px;overflow:auto;align-content:start}.fixed-action .work-filter{margin:0}.work-links{display:grid;gap:5px;margin-top:9px}.work-links button{text-align:left;font-size:12px;background:#f8fafc;color:#334155}.work-side{display:flex;flex-direction:column;gap:8px;z-index:2;padding:14px;overflow:hidden}.work-side .work-header{margin:0;flex:none}.work-side .work-list{flex:1;min-height:0;max-height:none;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}.work-inline .work-list{max-height:220px}.work-row details{font-size:12px;color:#64748b}.work-row details button{display:block;margin:4px 0;width:100%;text-align:left}.work-danger{color:#b91c1c;background:#fff1f2;font-size:12px}.work-toast{position:absolute;bottom:10px;left:10px;right:10px;background:white;border:1px solid #cbd5e1;padding:9px;border-radius:9px;box-shadow:0 3px 15px #0f172a30;z-index:5;overflow-wrap:anywhere;pointer-events:none}.work-side .task{font-size:13px}.work-inline{border-top:1px solid #e2e8f0;margin-top:10px;padding-top:8px}.work-filter-button{flex:1;white-space:nowrap}
@media(prefers-reduced-motion:reduce){.floating{transition:none}}
.work-tile{margin:0;max-height:none;overflow:visible;font-size:14px}
.fixed-main.order-active .create-slot{display:none}.fixed-main.order-active .fixed-action{max-height:280px}.work-lease{display:flex;gap:6px;align-items:center}.work-lease small{flex:1}.work-lease button{flex:none;padding:4px 6px}

/* Compact control panel; list pane owns scrolling at standard desktop heights. */
.panel{--design:#2563eb;--deposit:#b45309;--order:#15803d}
.work-mode .mode-design.selected{background:#dbeafe;color:#1d4ed8}
.work-mode .mode-order.selected{background:#dcfce7;color:#166534}
.work-tile.tasks{background:#f5f9ff;color:var(--design)}
.work-tile.deposit{background:#fffbeb;color:var(--deposit)}
.work-tile.order{background:#f0fdf4;color:var(--order)}
.work-tile.tasks.selected{background:#dbeafe;border-color:#2563eb}
.work-tile.deposit.selected{background:#fef3c7;border-color:#b45309}
.work-tile.order.selected{background:#dcfce7;border-color:#15803d}
.action-order{background:#f0fdf4;border:1px solid #dcfce7}
.action-order small{color:#37644a}
.action-order button.primary{background:#15803d;color:#fff}
.action-order.action-active button.primary{background:#166534}
.action-design{background:#eff6ff;border:1px solid #dbeafe}
.action-design button.primary{background:#2563eb}
.order-tools button{flex:1;font-size:12px;background:#e2e8f0;color:#475569}
.order-tools button.work-danger{background:#fff1f2;color:#b91c1c;border:1px solid #fecdd3}
.fixed-main{padding:12px;gap:4px;font-size:13px;line-height:1.3}
.fixed-main .head{height:30px;flex:none;margin:0}
.fixed-main .head strong{font-size:17px}
.fixed-main .head button{width:30px;height:30px;padding:0}
.fixed-main #who{height:16px;flex:none;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.fixed-main .create-slot{height:36px;flex:none;margin:3px 0}
.fixed-main.no-create .create-slot,.fixed-main.order-active .create-slot{display:none}
.fixed-main .create-slot form{display:flex;align-items:center;gap:5px;height:36px}
.fixed-main .create-slot input{flex:1;min-width:0;margin:0;height:36px;padding:7px 8px;font-size:12px}
.fixed-main .create-slot button{width:auto;flex:none;white-space:nowrap;padding:0 10px;height:36px;font-size:12px}
.fixed-main #workspace{display:flex;flex-direction:column;gap:5px;flex:1;min-height:0;overflow:visible;scrollbar-gutter:auto}
.fixed-main #workspace> *{flex-shrink:0}
.fixed-main #workspace>.work-header{margin:0;min-height:26px;gap:6px}
.fixed-main #workspace>.work-header button{padding:3px 8px}
.fixed-main .work-total{font-size:19px}
.fixed-main #workspace>.work-filter{margin:0;min-height:24px}
.fixed-main .work-filter-button{padding:4px 6px;line-height:16px}
.fixed-main .work-grid{gap:5px}
.fixed-main .work-tile{min-height:54px;padding:5px 4px;gap:3px}
.fixed-main .work-tile strong{font-size:20px}
.fixed-main .work-tile span{font-size:10px;white-space:nowrap}
.fixed-main .fixed-action{margin:0;min-height:140px;max-height:none;padding:9px;gap:5px;overflow:visible;align-content:start}
.fixed-main .fixed-action.action-active{min-height:180px;max-height:none}
.fixed-main .work-name{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:17px;line-height:18px}
.fixed-main .fixed-action button{padding:6px 8px;min-height:28px;font-size:12px}
.fixed-main .fixed-action button.primary{min-height:34px}
.fixed-main .fixed-action small{font-size:10px;line-height:13px}
.fixed-main .work-lease{gap:4px}
.fixed-main .work-lease button{min-height:24px;padding:3px 6px;font-size:11px}
.fixed-main .work-order-form{display:grid;gap:4px;margin:0}
.fixed-main .work-order-form input{height:32px;margin:0;padding:5px 8px;font-size:12px}
.fixed-main .order-tools{margin:0;gap:5px}
.fixed-main .work-links{margin-top:auto;grid-template-columns:1fr 1fr;gap:5px}
.fixed-main .work-links button{text-align:center;min-height:30px;padding:6px 4px;white-space:nowrap;font-size:11px;border:1px solid #e2e8f0}
.fixed-main .work-side .work-name{white-space:normal}
.work-direct{background:#dcfce7;color:#166534;border:1px solid #86efac;font-weight:650}
.fixed-main .fixed-action .work-direct{min-height:28px;padding:5px 8px}
.fixed-main .fixed-action:has(.work-direct){min-height:140px}
.fixed-main .fixed-action:has(.work-direct) small:last-of-type{font-size:10px}
@media(max-height:505px){
 .fixed-main #workspace{overflow:auto;scrollbar-gutter:stable}
}
@media(max-width:300px){
 .fixed-main #workspace{overflow:auto;scrollbar-gutter:stable}
 .fixed-main .work-tile span{white-space:normal}
}

/* Current conversation controls stay above the queue, including active orders. */
.quick-current{display:grid;gap:4px;padding:6px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px}
.quick-heading{display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:11px;min-height:15px}
.quick-heading small{color:#64748b;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.quick-statuses{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.quick-current button{font-size:11px;line-height:15px;min-height:29px;padding:5px 5px;white-space:nowrap}
.quick-deposit{background:#fef3c7;color:#92400e}.quick-wait{background:#dcfce7;color:#166534}
.quick-current .work-danger{background:#fff1f2;color:#b91c1c;border:1px solid #fecdd3}
.quick-order-form{display:flex;align-items:center;gap:4px;margin:0}
.quick-order-form input[type=text]{flex:1;min-width:0;width:0;height:30px;margin:0;padding:5px 6px;font-size:11px}
.quick-save{flex:none;background:#15803d;color:#fff}
.quick-reject{flex:none}
.quick-picker{text-overflow:ellipsis;overflow:hidden;background:#e2e8f0;color:#334155;text-align:left}
.fixed-main.order-active:not(.no-create) .create-slot{display:block}
.fixed-main #workspace{gap:4px;overflow:auto;scrollbar-gutter:auto}
.fixed-main .fixed-action,.fixed-main.order-active .fixed-action{min-height:0;max-height:none;padding:7px;gap:3px}
.fixed-main .fixed-action.action-active{min-height:0}
.fixed-main .fixed-action button.primary{min-height:30px}
.fixed-main .fixed-action .order-tools button{min-height:25px}
.fixed-main .work-links{margin-top:auto}
@media(max-height:536px){.fixed-main #workspace{overflow:auto}}

.quick-target{font-size:11px;font-weight:650;color:#334155;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:15px}
.quick-choice-label{font-size:13px;color:#334155}
.quick-choice-code{background:#f0fdf4;border:1px solid #dcfce7;color:#166534;border-radius:8px;padding:8px;overflow-wrap:anywhere;font-size:12px}
.quick-choice-row{display:flex;gap:9px;align-items:center;padding:9px;border:1px solid #e2e8f0;border-radius:8px;margin:5px 0;cursor:pointer}
.quick-choice-row.selected{background:#eff6ff;border-color:#93c5fd}
.quick-choice-row input{flex:none;margin:0;accent-color:#2563eb}
.quick-choice-text{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
.quick-choice-controls{display:flex;gap:6px;flex:none}
.quick-choice-controls button{flex:1;font-size:12px}
.quick-choice-controls .quick-confirm{background:#15803d;color:white}
/* The current-conversation header already explains a held order. Avoid
   repeating its headings and keep every control inside the fixed panel. */
.fixed-main #workspace{gap:2px}
.fixed-main .fixed-action{gap:2px;padding:6px}
.fixed-main .action-order>small:first-child{display:none}
.fixed-main.order-active .fixed-action>small{display:none}
.ui-icon{width:16px;height:16px;display:block;flex:none}.brand-title{display:flex;align-items:center;gap:7px}.brand-title .ui-icon{width:23px;height:23px;color:#2563eb}.identity{display:flex;align-items:center;gap:6px;min-width:0}.identity-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.role-badge{width:16px;height:16px;flex:none;display:grid;place-items:center;border-radius:5px;background:#dbeafe;color:#1d4ed8}.role-badge .ui-icon{width:13px;height:13px}.role-DESIGNER{background:#f3e8ff;color:#7e22ce}.role-ADMIN{background:#fef3c7;color:#a16207}.work-links button{display:flex;align-items:center;justify-content:center;gap:5px}.work-links .ui-icon{width:14px;height:14px}

.handoff-badges{display:flex;gap:3px;align-items:center;flex:none}.handoff-badge{min-width:22px;text-align:center;padding:3px 5px;border-radius:8px;font-size:11px;font-weight:800;line-height:16px;color:white}.handoff-badge.deposit{background:#b45309}.handoff-badge.order{background:#15803d}
.handoff-notice{box-sizing:border-box;z-index:4;padding:12px;border:1px solid #dbe3ef;background:white;color:#1e293b;border-radius:16px;box-shadow:0 12px 36px #0f172a30;font:13px/1.35 system-ui,sans-serif;display:grid;gap:6px}
.handoff-head{display:flex;gap:6px;align-items:center}.handoff-mascot{flex:none}.handoff-copy{display:grid;gap:4px;flex:1}.handoff-copy small,.handoff-item small{display:block;font-size:11px;color:#64748b}.handoff-close{padding:3px 8px;background:#f1f5f9;color:#64748b;align-self:flex-start}
.handoff-item{display:flex;gap:8px;align-items:center;text-align:left;padding:8px;border:1px solid}.handoff-item span:nth-child(2){flex:1}.handoff-item.deposit{background:#fffbeb;border-color:#fde68a;color:#92400e}.handoff-item.order{background:#f0fdf4;border-color:#bbf7d0;color:#166534}.handoff-total{font-size:20px}.handoff-pict{font-size:21px}.handoff-later{font-size:12px;padding:6px;background:#f1f5f9;color:#475569}
.handoff-new{position:absolute;top:2px;right:3px;font-size:9px;line-height:12px;color:inherit;background:#fff;border-radius:5px;padding:0 3px}.work-tile{position:relative}.work-tile:has(.handoff-new) strong{margin-top:5px}
.handoff-animate .handoff-robot{animation:handoff-bob .8s ease-in-out 5;transform-box:fill-box;transform-origin:center}.handoff-animate .handoff-item.deposit .handoff-pict{animation:handoff-bob .7s ease-in-out 4}.handoff-animate .handoff-item.order .handoff-pict{animation:handoff-roll .9s ease-in-out 4}
@keyframes handoff-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}@keyframes handoff-roll{0%,100%{transform:translateX(0)}50%{transform:translateX(4px)}}
@media(prefers-reduced-motion:reduce){.handoff-animate .handoff-robot,.handoff-animate .handoff-pict{animation:none!important}}

.handoff-mascot{position:relative;width:60px;min-height:60px;display:grid;place-items:center}
.handoff-prop{position:absolute;right:-1px;bottom:-1px;font-size:21px;line-height:26px;min-width:26px;text-align:center;background:white;border:1px solid #e2e8f0;border-radius:50%;box-shadow:0 2px 5px #0f172a15}
.handoff-copy strong{color:#1d4ed8;overflow-wrap:anywhere;line-height:1.25}.handoff-copy small{line-height:1.3}.handoff-copy .handoff-unread{font-weight:650;color:#475569}
.handoff-animate .handoff-prop{animation:handoff-bob .8s ease-in-out 4}
.handoff-animate .handoff-prop.theme-ball,.handoff-animate .handoff-prop.theme-cart,.handoff-animate .handoff-prop.theme-relay{animation:handoff-roll .8s ease-in-out 4}
.handoff-animate .handoff-prop.theme-bell,.handoff-animate .handoff-prop.theme-flag{animation:handoff-wave .7s ease-in-out 4}
@keyframes handoff-wave{0%,100%{transform:rotate(0deg)}25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}
@media(prefers-reduced-motion:reduce){.handoff-animate .handoff-prop{animation:none!important}}

.handoff-notice{z-index:20;max-height:calc(100vh - 16px);overflow:auto}.handoff-notice .handoff-copy{min-width:0}

.handoff-badge.design{background:#2563eb}.handoff-item.design{background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8}.handoff-design-next{background:#2563eb;color:#fff;font-weight:650;padding:8px;border-radius:8px}.handoff-animate .handoff-item.design .handoff-pict{animation:handoff-wave .8s ease-in-out 4}

.conversation-current{gap:3px;padding:6px}
.fixed-main #workspace>.conversation-current{flex-shrink:1;min-height:0;grid-template-rows:auto minmax(0,1fr)}
.fixed-main .conversation-task-list{min-height:0}
.conversation-task-list{max-height:120px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;min-width:0}
.conversation-task-row{display:flex;align-items:center;gap:5px;min-height:32px;border-bottom:1px solid #e7edf4;min-width:0}
.conversation-task-row:last-child{border-bottom:0}.conversation-task-icon{flex:none;width:18px;display:grid;place-items:center}.conversation-task-icon .ui-icon{width:15px;height:15px}
.conversation-task-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:600;color:#1e293b}
.conversation-state{display:flex;align-items:center;justify-content:space-between;gap:2px;width:106px;flex:none;border-radius:7px;font-size:10px!important;padding:4px 5px!important;min-height:26px!important;line-height:15px!important}.conversation-state span{white-space:nowrap}.conversation-state .ui-icon{width:12px;height:12px}
.state-new{color:#2563eb;background:#eff6ff}.state-designing{color:#7e22ce;background:#f3e8ff}.state-deposit{color:#a16207;background:#fef3c7}.state-order{color:#15803d;background:#dcfce7}.state-done{color:#047857;background:#d1fae5}.state-reject{color:#b91c1c;background:#fee2e2}.conversation-task-icon{background:transparent}
.conversation-menu{position:fixed;z-index:40;display:grid;gap:3px;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:7px;border:1px solid #dbe3ef;border-radius:12px;background:#fff;color:#1e293b;box-shadow:0 8px 24px #0f172a35;font:12px/1.35 system-ui,sans-serif}
.conversation-menu-title{font-size:11px;font-weight:650;padding:4px 5px 7px;border-bottom:1px solid #e2e8f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.conversation-menu-item{display:flex;align-items:center;gap:7px;min-height:29px;text-align:left;font-size:12px;padding:5px 7px;background:transparent}.conversation-menu-item span{flex:1}.conversation-menu-item[aria-current=true]{background:#f1f5f9;opacity:1}.conversation-menu-item:disabled:not([aria-current=true]){opacity:.42;cursor:default}.conversation-menu-item:not(:disabled):hover{background:#f1f5f9}
.conversation-menu-order{display:grid;gap:5px;border-top:1px solid #e2e8f0;padding-top:5px}.conversation-menu-order input[type=text]{margin:0;padding:7px;font-size:12px}.conversation-menu-save{background:#15803d;color:#fff;padding:7px;font-size:12px}

.conversation-list-heading{font-size:11px;margin:8px 0 3px;color:#64748b}.conversation-history-code{flex-basis:100%;text-align:left!important;color:#047857!important;overflow-wrap:anywhere;white-space:normal}

.action-deposit{background:#fffbeb;border:1px solid #fde68a}
.action-deposit small{color:#92400e}.action-deposit button.primary{background:#b45309;color:white}
.deposit-tools{display:flex;gap:4px;min-width:0}.deposit-tools button{padding:5px 4px;min-width:0;font-size:10px!important;white-space:nowrap}.deposit-tools .primary{flex:1}.deposit-paid{background:#15803d;color:#fff}
`;
