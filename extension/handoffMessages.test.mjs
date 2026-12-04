import test from 'node:test';
import assert from 'node:assert/strict';
import {shortSaleName,messageBanks,handoffGroup,createMessagePicker} from './handoffMessages.mjs';
test('Vietnamese name and missing-name fallback',()=>{
 assert.equal(shortSaleName('  Nguyễn Thị Dung '),'Dung');
 assert.equal(shortSaleName('Đỗ Mỹ Duyên'),'Duyên');
 assert.equal(shortSaleName(''), 'Sale');
});
test('all 36 phrases are selected once per group cycle and contain the right name',()=>{
 for(const [group,summary] of [['deposit',{newDeposit:1}],['order',{newOrder:1}],['mixed',{newDeposit:1,newOrder:1}]]){
  const pick=createMessagePicker(()=>0.4),seen=new Set();let previous=null;
  for(let i=0;i<messageBanks[group].length*2;i++){
   const msg=pick(summary,'Nguyễn Thị Dung');
   assert.equal(msg.group,group);assert.ok(msg.title.includes('Dung'));assert.ok(!msg.title.includes('{name}'));assert.notEqual(msg.id,previous);previous=msg.id;
   if(i<messageBanks[group].length)seen.add(msg.id);
  }
  assert.equal(seen.size,12);
 }
});
test('zero unread produces no message and categories match actual unread counts',()=>{
 const pick=createMessagePicker();
 assert.equal(pick({newDeposit:0,newOrder:0},'Dung'),null);
 assert.equal(handoffGroup({deposit:20,order:30,newDeposit:0,newOrder:2}),'order');
});
test('name substitution is literal, not markup or replacement tokens',()=>{
 const msg=createMessagePicker(()=>0)({newDeposit:1},'$&');
 assert.ok(msg.title.includes('$&'));assert.ok(!msg.title.includes('{name}'));
});

test('36 designer messages rotate with the designer name',()=>{
 const pick=createMessagePicker(()=>0.4),ids=new Set();let previous=null;
 for(let i=0;i<36;i++){const m=pick({newDesign:2},'Trần Văn Hùng');assert.equal(m.group,'design');assert.ok(m.title.includes('Hùng'));assert.notEqual(m.id,previous);ids.add(m.id);previous=m.id;}
 assert.equal(ids.size,36);
});
