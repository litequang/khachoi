// Human-friendly copy; no network, no changes to tasks or notification counts.
export const shortSaleName=displayName=>{
 const parts=String(displayName||'').trim().split(/\s+/u).filter(Boolean);
 return (parts.at(-1)||'Sale').slice(0,40);
};
const line=(title,subtitle,theme)=>({title,subtitle,theme});
export const messageBanks={
 design:[
  line("Alo {name} ơi!","Khách mới đang chờ tài năng của bạn!","palette"),
  line("{name} ơi, lên ý tưởng nào!","Có task mới cần thiết kế.","bulb"),
  line("Triệu hồi họa sĩ {name}!","Đến giờ sáng tạo rồi!","brush"),
  line("{name} ơi, khách gọi kìa!","Chuẩn bị tung tuyệt chiêu thiết kế nhé!","sparkles"),
  line("Đội trưởng {name}, nhận nhiệm vụ!","Có task mới trong hàng đợi.","ball"),
  line("{name} ơi, bút đâu rồi?","Bắt đầu phác thảo ý tưởng nào.","pencil"),
  line("Bíp bíp, gọi {name}!","Trạm thiết kế vừa có việc mới.","robot"),
  line("{name} ơi, màu sắc lên sóng!","Có khách đang chờ bản thiết kế.","palette"),
  line("Alo xưởng sáng tạo, {name} ơi!","Một task mới vừa ghé qua.","brush"),
  line("{name} ơi, bật chế độ sáng tạo!","Mở task tiếp theo nhé.","bulb"),
  line("Ting ting, {name} ơi!","Khách mới gửi tín hiệu tới thiết kế.","bell"),
  line("{name} ơi, tiếp sức đồng đội!","Hàng đợi thiết kế vừa có thêm việc.","relay"),
  line("Mời {name} vào sân!","Đến lượt đội thiết kế xử lý task mới.","ball"),
  line("{name} ơi, lên đường nào!","Một ý tưởng mới đang chờ khám phá.","rocket"),
  line("{name} ơi, bàn vẽ gọi kìa!","Task mới đã vào danh sách.","pencil"),
  line("Xin chào họa sĩ {name}!","Một cơ hội sáng tạo vừa xuất hiện.","brush"),
  line("{name} ơi, pha màu thôi!","Khách đang chờ bạn xem task.","palette"),
  line("Đội thiết kế gọi {name}!","Có công việc mới cần tiếp nhận.","flag"),
  line("{name} ơi, mở hộp ý tưởng!","Thêm một task mới để khám phá.","bulb"),
  line("Gõ cửa nhẹ, {name} ơi!","Có khách mới cần thiết kế.","bell"),
  line("{name} ơi, nhiệm vụ sáng tạo!","Mời bạn xem danh sách task mới.","rocket"),
  line("Khách Ơi gọi {name}!","Một task chưa mở đang chờ xử lý.","robot"),
  line("{name} ơi, nét vẽ đầu tiên!","Bắt đầu với task ưu tiên trong hàng đợi.","pencil"),
  line("{name} ơi, tung màu nào!","Có thêm việc cho đội thiết kế.","sparkles"),
  line("Alo đội trưởng {name}!","Kiểm tra hàng đợi thiết kế nhé.","flag"),
  line("{name} ơi, chuyền bóng nè!","Đến lượt bạn tiếp sức cho khách.","ball"),
  line("{name} ơi, ý tưởng bật đèn!","Khách mới cần sự sáng tạo của bạn.","bulb"),
  line("{name} ơi, bàn làm việc lên đèn!","Một task mới cần được mở.","brush"),
  line("{name} ơi, nhận gậy tiếp sức!","Cùng xử lý công việc mới nhé.","relay"),
  line("Xin mời {name} trổ tài!","Hàng đợi có thêm task chưa mở.","palette"),
  line("{name} ơi, có tín hiệu mới!","Khách đang chờ đội thiết kế.","bell"),
  line("{name} ơi, khởi động nào!","Có task mới cần bạn xem.","rocket"),
  line("{name} ơi, mở màn sáng tạo!","Một khách mới đang đợi ý tưởng.","sparkles"),
  line("Bút thần gọi {name}!","Có công việc mới trên bàn thiết kế.","pencil"),
  line("{name} ơi, đến lượt bạn!","Một task mới đã vào hàng đợi.","check"),
  line("Trạm thiết kế xin gọi {name}!","Mở task tiếp theo để bắt đầu nhé.","robot")
 ],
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
export const handoffGroup=summary=>summary?.newDesign>0?'design':summary?.newDeposit>0&&summary?.newOrder>0?'mixed':summary?.newDeposit>0?'deposit':summary?.newOrder>0?'order':null;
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
  const index=bag.pop();last=group+':'+index;const msg=bank[index],name=String(displayName||'').trim()?shortSaleName(displayName):group==='design'?'Thiết kế':'Sale';
  return {id:last,group,theme:msg.theme,title:msg.title.replaceAll('{name}',()=>name),subtitle:msg.subtitle.replaceAll('{name}',()=>name)};
 };
}
