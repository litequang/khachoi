export const defaults={floating:true,count:true,autoClose:true,position:null};
export const statusLabel={DESIGNING:'Đang thiết kế',WAITING_DEPOSIT:'Chờ cọc',WAITING_ORDER:'Đợi lên đơn',SAPO_ORDERED:'Đã lên đơn',NO_ORDER:'Không đặt hàng'};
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
@media(prefers-reduced-motion:reduce){.floating{transition:none}}
`;
