import test from 'node:test';
import assert from 'node:assert/strict';
import {designQueue,nextDesign,designOpenPatch,statusPatch,saleQueue,nextOrder} from '../src/lib/workQueue.mjs';
const url='https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=';
const task=(id,createdAt,linkClickCount,lastDesignOpenedAt,updatedAt=999,status='DESIGNING')=>({id,url:url+id,status,createdAt,linkClickCount,lastDesignOpenedAt,updatedAt});
test('unopened oldest first then opened oldest by design click, not updatedAt',()=>{
 const rows=[task('seen2',1,2,40,2),task('new2',30,0,0),task('seen1',2,1,10,900),task('new1',20,0,0),task('closed',0,0,0,0,'WAITING_ORDER')];
 assert.deepEqual(designQueue(rows).map(t=>t.id),['new1','new2','seen1','seen2']);
 assert.equal(nextDesign(rows,'in-dongduong.mysapogo.com:new1').id,'new2');
});
test('legacy fallback and deterministic tie break',()=>assert.deepEqual(designQueue([task('b',1,2,0,10),task('a',2,1,0,10)]).map(t=>t.id),['a','b']));
test('only designer click advances design clock',()=>{
 assert.equal(designOpenPatch({role:'SALE'},'stamp',x=>x),null);
 assert.equal(designOpenPatch({role:'ADMIN'},'stamp',x=>x),null);
 assert.deepEqual(designOpenPatch({role:'DESIGNER',uid:'u'},'stamp',x=>x),{linkClickCount:1,lastDesignOpenedAt:'stamp',updatedAt:'stamp',updatedByUid:'u',updatedByName:null});
});
test('status handoff preserves design click timestamp and completion',()=>{
 const u={uid:'u',active:true,role:'SALE'};
 const p=statusPatch({status:'WAITING_DEPOSIT',designCompletedAt:12},'WAITING_ORDER','',u,'stamp');
 assert.equal(p.saleWaitingAt,'stamp');assert.equal(p.designCompletedAt,undefined);assert.equal(p.lastDesignOpenedAt,undefined);
 assert.throws(()=>statusPatch({status:'WAITING_ORDER'},'SAPO_ORDERED','',u,'stamp'));
 assert.equal(statusPatch({status:'WAITING_ORDER'},'SAPO_ORDERED',' DH1 ',u,'stamp').sapoOrderCode,'DH1');
});
test('sale queue oldest handoff first',()=>assert.deepEqual(saleQueue([{id:'a',status:'WAITING_ORDER',saleWaitingAt:20},{id:'b',status:'WAITING_ORDER',saleWaitingAt:10}], 'WAITING_ORDER').map(t=>t.id),['b','a']));

test('sale order sequence is own tasks oldest handoff first; skip and all explicit',()=>{const rows=[{id:'other',status:'WAITING_ORDER',createdByUid:'v',saleWaitingAt:1},{id:'b',status:'WAITING_ORDER',createdByUid:'u',saleWaitingAt:3},{id:'a',status:'WAITING_ORDER',createdByUid:'u',saleWaitingAt:2},{id:'design',status:'DESIGNING',createdByUid:'u',saleWaitingAt:0}];assert.equal(nextOrder(rows,'u').id,'a');assert.equal(nextOrder(rows,'u',{skip:['a']}).id,'b');assert.equal(nextOrder(rows,'u',{all:true}).id,'other');assert.equal(nextOrder(rows,'u',{skip:['a','b']}),null);});
