import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileHandoffs,acknowledgeHandoffs,handoffKey,unannouncedHandoffs,markHandoffsAnnounced} from './handoffState.mjs';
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

test('unseen alerts remain deliverable until shown, even across worker restart',()=>{
 const rows=[row('a','WAITING_DEPOSIT'),row('b','WAITING_ORDER')];
 const initial=reconcileHandoffs({known:[],seen:[]},rows,'sale');
 const resumed=reconcileHandoffs(initial.state,rows,'sale');
 assert.equal(unannouncedHandoffs(resumed.state,resumed.summary).length,2);
 const delivered=markHandoffsAnnounced(resumed.state,[handoffKey(rows[0])]);
 const next=reconcileHandoffs(delivered,rows,'sale');
 assert.equal(next.summary.newDeposit,1);
 assert.equal(unannouncedHandoffs(next.state,next.summary).length,1);
 const moved=reconcileHandoffs(delivered,[row('a','WAITING_ORDER',2)],'sale');
 assert.equal(unannouncedHandoffs(moved.state,moved.summary).length,1);
});

test('designer new tasks exclude self and disappear globally on first design open',()=>{
 const design=(id,uid,count=0)=>({id,createdByUid:uid,status:'DESIGNING',linkClickCount:count,saleWaitingAt:1});
 const rows=[design('a','sale'),design('b','other'),design('c','designer'),design('d','sale',1)];
 const initial=reconcileHandoffs({known:[],seen:[]},rows,'designer','DESIGNER');
 assert.equal(initial.summary.design,2);assert.equal(initial.summary.newDesign,2);assert.equal(initial.summary.newDeposit,0);
 const opened=reconcileHandoffs(initial.state,[design('a','sale',1),...rows.slice(1)],'designer','DESIGNER');
 assert.equal(opened.summary.newDesign,1);assert.equal(opened.summary.items[0].id,'b');
 const finished=reconcileHandoffs(opened.state,[],'designer','DESIGNER');
 assert.equal(finished.summary.newDesign,0);
});
