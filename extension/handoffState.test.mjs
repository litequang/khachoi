import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileHandoffs,acknowledgeHandoffs,handoffKey} from './handoffState.mjs';
const row=(id,status,stamp=1,uid='sale')=>({id,status,saleWaitingAt:stamp,createdByUid:uid});
test('initial backlog is silent and other employees are excluded',()=>{
 const r=reconcileHandoffs(null,[row('a','WAITING_DEPOSIT'),row('b','WAITING_ORDER',1,'other')],'sale');
 assert.equal(r.summary.deposit,1);assert.equal(r.summary.newDeposit,0);assert.equal(r.summary.order,0);assert.equal(r.added,0);
});
test('new stages accumulate independently and survive restart',()=>{
 const initial=reconcileHandoffs(null,[],'sale');
 const rows=[row('a','WAITING_DEPOSIT'),row('b','WAITING_ORDER')];
 const r=reconcileHandoffs(initial.state,rows,'sale');
 assert.equal(r.added,2);assert.equal(r.summary.newDeposit,1);assert.equal(r.summary.newOrder,1);
 const again=reconcileHandoffs(r.state,rows,'sale');
 assert.equal(again.added,0);assert.equal(again.summary.newOrder,1);
});
test('acknowledging one group preserves other unread; new event for same task stays unread',()=>{
 const rows=[row('a','WAITING_DEPOSIT'),row('b','WAITING_ORDER')];
 const r=reconcileHandoffs({known:[],seen:[]},rows,'sale');
 const seen=acknowledgeHandoffs(r.state,[handoffKey(rows[0]),'invalid']);
 const next=reconcileHandoffs(seen,rows,'sale');
 assert.equal(next.summary.deposit,1);assert.equal(next.summary.newDeposit,0);assert.equal(next.summary.newOrder,1);
 const moved=reconcileHandoffs(next.state,[row('a','WAITING_ORDER',2)],'sale');
 assert.equal(moved.summary.deposit,0);assert.equal(moved.summary.newOrder,1);assert.equal(moved.added,1);
});

test('own status change updates counts without an alert',()=>{const r=reconcileHandoffs({known:[],seen:[]},[{...row('a','WAITING_ORDER'),updatedByUid:'sale'}],'sale');assert.equal(r.summary.order,1);assert.equal(r.summary.newOrder,0);assert.equal(r.added,0);});
