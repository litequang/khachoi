import test from 'node:test';
import assert from 'node:assert/strict';
import {planQuick,resolveQuickChoice} from './quickSelection.mjs';
const rows=[{id:'a',status:'WAITING_ORDER'},{id:'b',status:'WAITING_DEPOSIT'},{id:'c',status:'DESIGNING'}];
const order={key:'chat',kind:'finish',code:'1233'};
test('multiple tasks require explicit choice even if a draft was associated with one',()=>{
 const r=planQuick({...order,rows,draftTaskId:'a'});
 assert.equal(r.target,undefined);assert.equal(r.pending.code,'1233');
 assert.equal(resolveQuickChoice(r.pending,rows,'chat',null),null);
 assert.equal(resolveQuickChoice(r.pending,rows,'chat','c').id,'c');
});
test('single task and claimed queue are direct; changed single target requires confirmation',()=>{
 assert.equal(planQuick({...order,rows:[rows[0]],draftTaskId:'a'}).target.id,'a');
 assert.ok(planQuick({...order,rows:[rows[1]],draftTaskId:'a'}).pending);
 assert.equal(planQuick({...order,rows,pinned:rows[1]}).target.id,'b');
 assert.equal(planQuick({...order,rows:[]}).target,undefined);
});
test('status chooser does not auto-select sole eligible row in a multi-task conversation',()=>{
 const {pending}=planQuick({rows:rows.slice(0,2),key:'chat',kind:'WAITING_ORDER'});
 assert.deepEqual(pending.candidates,[{id:'b',status:'WAITING_DEPOSIT'}]);
 assert.equal(resolveQuickChoice(pending,rows,'chat','a'),null);
});
test('changed conversation, status or removed task invalidate the pending selection',()=>{
 const {pending}=planQuick({...order,rows});
 assert.equal(resolveQuickChoice(pending,rows,'other','a'),null);
 assert.equal(resolveQuickChoice(pending,rows.slice(1),'chat','a'),null);
 assert.equal(resolveQuickChoice(pending,[{id:'a',status:'DESIGNING'}],'chat','a'),null);
 assert.equal(resolveQuickChoice(pending,[{id:'a',status:'SAPO_ORDERED'}],'chat','a'),null);
});
