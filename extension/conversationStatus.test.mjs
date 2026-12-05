import test from 'node:test';
import assert from 'node:assert/strict';
import {stateId,allowedConversationAction,resolveConversationAction,menuPosition} from './conversationStatus.mjs';
const task={id:'a',status:'DESIGNING',createdByUid:'u',linkClickCount:0};
const c={key:'tenant:A',user:{uid:'u',role:'SALE'},scope:'mine'};
test('new and designing are derived, sale only orders or rejects',()=>{
 assert.equal(stateId(task),'new');assert.equal(stateId({...task,linkClickCount:1}),'designing');
 assert.equal(allowedConversationAction(task,'WAITING_DEPOSIT',c),false);
 assert.equal(allowedConversationAction(task,'SAPO_ORDERED',c),true);
 assert.equal(allowedConversationAction(task,'new',c),false);
 assert.equal(allowedConversationAction(task,'WAITING_DEPOSIT',{...c,user:{uid:'u',role:'DESIGNER'}}),true);
});
test('scope and active order lease prevent wrong task mutations',()=>{
 const other={...task,id:'b',createdByUid:'other'};
 assert.equal(allowedConversationAction(other,'SAPO_ORDERED',c),false);
 assert.equal(allowedConversationAction(other,'SAPO_ORDERED',{...c,scope:'all'}),true);
 const flow={id:'b',key:c.key,expectedStatus:'DESIGNING'};
 assert.equal(allowedConversationAction(task,'SAPO_ORDERED',{...c,flow}),false);
 assert.equal(allowedConversationAction(other,'SAPO_ORDERED',{...c,flow}),true);
 assert.equal(allowedConversationAction(other,'SAPO_ORDERED',{...c,flow:{...flow,key:'tenant:B'}}),false);
});
test('selection is bound to exact row, status, account and conversation',()=>{
 const selection={id:'a',status:'DESIGNING',uid:'u',key:c.key};
 assert.equal(resolveConversationAction(selection,[task],c,'SAPO_ORDERED'),task);
 assert.equal(resolveConversationAction(selection,[{...task,status:'WAITING_ORDER'}],c,'SAPO_ORDERED'),null);
 assert.equal(resolveConversationAction(selection,[task],{...c,key:'tenant:B'},'SAPO_ORDERED'),null);
 assert.equal(resolveConversationAction(selection,[task],{...c,user:{uid:'b',role:'SALE'}},'SAPO_ORDERED'),null);
});
test('menu prefers below and flips above without leaving viewport',()=>{
 assert.deepEqual(menuPosition({top:100,bottom:130,right:300},220,200,320,600),{left:80,top:134,maxHeight:458});
 assert.deepEqual(menuPosition({top:480,bottom:510,right:310},220,200,320,600),{left:90,top:276,maxHeight:468});
});
