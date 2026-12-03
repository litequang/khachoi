export const defaults={floating:true,count:true,autoClose:true,position:null};
export const statusLabel={DESIGNING:'Đang thiết kế',WAITING_DEPOSIT:'Chờ cọc',SAPO_ORDERED:'Đã lên đơn',NO_ORDER:'Không đặt hàng'};
export async function send(message) {
  const res=await chrome.runtime.sendMessage(message);
  if(!res?.ok) throw new Error(res?.error||'Không thể kết nối Khách Ơi.');
  return res;
}
export const openCount=rows=>rows.filter(t=>['DESIGNING','WAITING_DEPOSIT'].includes(t.status)).length;
export function renderRows(element,rows) {
  element.replaceChildren();
  for(const [label,filter] of [['Đang xử lý',t=>['DESIGNING','WAITING_DEPOSIT'].includes(t.status)],['Lịch sử',t=>!['DESIGNING','WAITING_DEPOSIT'].includes(t.status)]]) {
    const items=rows.filter(filter); if(!items.length) continue;
    const heading=document.createElement('h4');heading.textContent=label+' ('+items.length+')';element.append(heading);
    for(const t of items) {
      const row=document.createElement('div');row.className='task';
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
button,input{font:inherit}button{cursor:pointer;border:0;border-radius:9px;padding:9px 12px;background:#eaf0f9;color:#1e3a8a;font-weight:600}button:disabled{opacity:.5;cursor:wait}button.primary{background:#2563eb;color:white;width:100%}input[type=text],input[type=password]{width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:9px;margin:7px 0;color:#1e293b;background:white}input:focus{outline:2px solid #93c5fd} .muted{font-size:12px;color:#64748b}.error{color:#b91c1c;font-size:12px;white-space:pre-wrap}.notice{font-size:12px;color:#15803d}.tasks{max-height:210px;overflow:auto;margin-top:12px;font-size:12px;color:#64748b}.task{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid #e2e8f0;color:#1e293b}.task span{overflow-wrap:anywhere}.task small{color:#475569;text-align:right;flex-shrink:0}h4{margin:8px 0;color:#475569}label{display:block;margin:8px 0} .floating{display:flex;align-items:center;gap:8px;background:#2563eb;color:white;border-radius:24px;padding:11px 15px;box-shadow:0 5px 20px #1e40af50;touch-action:none;user-select:none}.count{background:white;color:#1d4ed8;padding:1px 7px;border-radius:15px}.bar{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px}.bar button{font-size:12px}
`;
