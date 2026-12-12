import test from 'node:test';
import assert from 'node:assert/strict';
import {depositState,depositProgress,markDeposit,resetDeposit,depositMatches} from './depositQueue.mjs';
const row=(id,owner='u',waiting=1)=>({id,name:id,status:'WAITING_DEPOSIT',createdByUid:owner,saleWaitingAt:waiting});
test('scope, oldest first, no repeat until explicit reset',()=>{
 const rows=[row('b','u',2),row('a'),row('other','v',0)];let state=[];
 assert.equal(depositProgress(rows,'u',false,state).next.id,'a');
 state=markDeposit(state,rows[1],'u',false,100);
 assert.equal(depositProgress(rows,'u',false,state).next.id,'b');
 state=markDeposit(state,rows[0],'u',false,200);
 assert.equal(depositProgress(rows,'u',false,state).next,null);
 assert.equal(depositProgress(rows,'u',true,state).next.id,'other');
 state=resetDeposit(state,false);assert.equal(depositProgress(rows,'u',false,state).next.id,'a');
});
test('new work precedes previously checked work; reset retains oldest check priority and scopes',()=>{
 const rows=[row('a'),row('b'),row('new','v',9)];
 let state=markDeposit([],rows[1],'u',true,100);
 state=markDeposit(state,rows[0],'u',true,200);
 state=resetDeposit(state,true);
 assert.equal(depositProgress(rows,'u',true,state).next.id,'new');
 assert.equal(depositProgress(rows.slice(0,2),'u',true,state).next.id,'b');
 assert.equal(depositProgress(rows,'u',false,state).checked,2);
 assert.deepEqual(depositState([null,{id:'bad/path',at:1,waitingAt:1},{id:'a',at:NaN,waitingAt:1}]),[]);
});
test('a task that reenters deposit is a new waiting revision',()=>{
 const a=row('a');const state=markDeposit([],a,'u',true,100);
 const b={...a,saleWaitingAt:9};assert.equal(depositProgress([b],'u',true,state).next.id,'a');
 assert(!depositMatches(b,{waitingAt:1,all:true,key:'k'},{uid:'u'},'k'));
 assert(!depositMatches(a,{waitingAt:1,all:false,key:'k'},{uid:'v'},'k'));
});
