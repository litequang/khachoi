// Human-friendly copy; no network, no changes to tasks or notification counts.
export const shortSaleName=displayName=>{
 const parts=String(displayName||'').trim().split(/\s+/u).filter(Boolean);
 return (parts.at(-1)||'Sale').slice(0,40);
};
const line=(title,subtitle,theme)=>({title,subtitle,theme});
export const messageBanks={
 deposit:[
  line('Alo {name} ơi!','Khách đang chờ cọc, tới lượt bạn rồi!','coin'),
  line('{name} ơi, ví lên sóng!','Thiết kế vừa chuyền việc thu cọc.','wallet'),
  line('Ting ting, {name} ơi!','Có khách cần hẹn cọc nè.','coin'),
  line('{name} ơi, tiếp sức nhé!','Đội thiết kế đã bàn giao phần việc rồi.','relay'),
  line('Đến lượt {name} ra sân!','Một pha nhắc cọc thật đẹp nào!','ball'),
  line('Bíp bíp, gọi {name}!','Khách đợi cọc đang xếp hàng.','robot'),
  line('{name} ơi, ví sẵn sàng chưa?','Mở danh sách để xem khách cần thu cọc nhé.','wallet'),
  line('Trạm thu cọc gọi {name}!','Có công việc mới cần bạn tiếp nhận.','flag'),
  line('{name} ơi, chuyền bóng nè!','Đến lượt Sale hỗ trợ khách đặt cọc.','ball'),
  line('Gõ cửa nhẹ, {name} ơi!','Có khách đang đợi bước đặt cọc.','bell'),
  line('{name} ơi, nhiệm vụ mới!','Đội thiết kế gửi lời nhờ thu cọc.','rocket'),
  line('Xin chào đội trưởng {name}!','Danh sách đợi cọc vừa có thêm việc.','flag')
 ],
 order:[
  line('Alo {name} ơi!','Đến lượt bạn lên đơn Sapo!','cart'),
  line('{name} ơi, chốt đơn nào!','Có task mới đã sẵn sàng lên đơn.','check'),
  line('Xe đẩy đến rồi, {name}!','Cùng đưa task sang đơn Sapo nhé.','cart'),
  line('{name} ơi, chuyền bóng đẹp!','Đến lượt bạn hoàn thành pha lên đơn.','ball'),
  line('Bíp bíp, {name} ơi!','Trạm lên đơn có việc mới.','robot'),
  line('{name} ơi, chuẩn bị xuất phát!','Có khách đang chờ lên đơn Sapo.','rocket'),
  line('Đội trưởng {name}, tới lượt!','Thiết kế vừa chuyển task sang đợi lên đơn.','flag'),
  line('{name} ơi, bước cuối rồi!','Mở Sapo để hoàn tất công việc nhé.','check'),
  line('Có chuyến hàng mới, {name}!','Xe đẩy đang đợi đơn Sapo.','cart'),
  line('{name} ơi, tiếp sức nào!','Đơn hàng mới cần bạn xử lý.','relay'),
  line('Gõ cửa nhẹ, {name} ơi!','Danh sách lên đơn vừa có thêm task.','bell'),
  line('{name} ơi, khởi động nào!','Có việc mới ở trạm lên đơn.','rocket')
 ],
 mixed:[
  line('Alo {name} ơi!','Đến lượt bạn! Có cả khách đợi cọc và đợi lên đơn.','robot'),
  line('{name} ơi, có việc mới nè!','Hai nhóm công việc vừa có thêm task.','bell'),
  line('Chuyền bóng cho {name}!','Cả thu cọc lẫn lên đơn đang chờ bạn.','ball'),
  line('Đội trưởng {name}, nhận nhiệm vụ!','Kiểm tra hai danh sách mới nhé.','flag'),
  line('{name} ơi, tiếp sức đồng đội!','Thiết kế bàn giao cả hai nhóm công việc.','relay'),
  line('Bíp bíp, gọi {name}!','Ví và xe đẩy cùng gọi tên bạn.','robot'),
  line('{name} ơi, trạm Sale lên đèn!','Có khách chờ cọc và khách chờ lên đơn.','bell'),
  line('Xin mời {name} vào sân!','Một lượt kiểm tra hai hàng đợi nào.','ball'),
  line('{name} ơi, có tín hiệu mới!','Hai nhóm công việc cần bạn xem.','rocket'),
  line('Alo đội trưởng {name}!','Từng task một, mình cùng xử lý nhé.','flag'),
  line('{name} ơi, nhận gậy tiếp sức!','Đến lượt Sale chăm sóc khách hàng.','relay'),
  line('Khách Ơi gọi {name}!','Hai nhóm task mới đã vào hàng đợi.','robot')
 ]
};
export const handoffGroup=summary=>summary?.newDeposit>0&&summary?.newOrder>0?'mixed':summary?.newDeposit>0?'deposit':summary?.newOrder>0?'order':null;
// Shuffle bag: every phrase plays once per cycle, no immediate repeat across cycles.
export function createMessagePicker(random=Math.random){
 const bags=new Map();let last=null;
 return (summary,displayName)=>{
  const group=handoffGroup(summary);if(!group)return null;
  const bank=messageBanks[group];
  let bag=bags.get(group);
  if(!bag?.length){
   bag=bank.map((_,i)=>i);
   for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
   if(group+':'+bag.at(-1)===last&&bag.length>1)[bag[0],bag[bag.length-1]]=[bag[bag.length-1],bag[0]];
   bags.set(group,bag);
  }
  const index=bag.pop();last=group+':'+index;const msg=bank[index],name=shortSaleName(displayName);
  return {id:last,group,theme:msg.theme,title:msg.title.replaceAll('{name}',()=>name),subtitle:msg.subtitle.replaceAll('{name}',()=>name)};
 };
}
