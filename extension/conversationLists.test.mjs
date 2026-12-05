import test from 'node:test';
import assert from 'node:assert/strict';
import {splitConversationLists,needsFirstHistory} from './conversationLists.mjs';
test('compact list excludes both terminal statuses even when history loaded',()=>{
 const rows=[{id:'a',status:'DESIGNING'},{id:'b',status:'WAITING_DEPOSIT'},{id:'c',status:'WAITING_ORDER'},{id:'d',status:'SAPO_ORDERED'}];
 const history=[{id:'d',status:'SAPO_ORDERED'},{id:'e',status:'NO_ORDER'}];
 const lists=splitConversationLists(rows,history);
 assert.deepEqual(lists.current.map(t=>t.id),['a','b','c']);assert.deepEqual(lists.done.map(t=>t.id),['d','e']);assert.equal(lists.all.length,5);
});
test('reopened active task overrides stale history',()=>{
 const lists=splitConversationLists([{id:'a',status:'DESIGNING'}],[{id:'a',status:'NO_ORDER'}]);
 assert.equal(lists.done.length,0);
});
test('history is lazy and first page shared across both footer views',()=>{
 const ctx={conversation:{conversationKey:'a'},user:{name:'Sale'},loadHistory:()=>{}};
 assert.equal(needsFirstHistory('',ctx),false);
 assert.equal(needsFirstHistory('current',ctx),true);assert.equal(needsFirstHistory('history',ctx),true);
 assert.equal(needsFirstHistory('history',{...ctx,historyLoaded:true}),false);
 assert.equal(needsFirstHistory('current',{...ctx,historyBusy:true}),false);
});
