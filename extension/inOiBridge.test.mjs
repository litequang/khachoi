import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInOiBridge} from './inOiBridge.mjs';
const target='a'.repeat(32),uid='u';
const doc={id:'task1',data:()=>({status:'SAPO_ORDERED',sapoOrderCode:'SON00001',url:'https://example.mysapo.net/admin/apps/social-channel/facebook/all?conversationId=A',updatedAt:{seconds:1,nanoseconds:0}})};
test('persist before send and retry until matching revision ACK',async()=>{
 const data={'inoi.bridge.pair.v1.u':{enabled:true,extensionId:target}};
 const storage={get:async k=>({[k]:structuredClone(data[k])}),set:async x=>Object.assign(data,structuredClone(x))};
 let valid=false;
 const key='inoi.bridge.outbox.v2.u.'+target;
 const bridge=createInOiBridge({storage,activeUid:()=>uid,send:async(id,msg)=>{
  assert.equal(id,target);assert.equal(data[key].length,1);
  return {ok:true,data:{taskId:msg.task.id,status:'stored',sourceUpdatedAt:{seconds:valid?1:2,nanoseconds:0}}};
 }});
 await bridge.observe(uid,[doc]);assert.equal(data[key].length,1);
 valid=true;await bridge.flush(uid);assert.equal(data[key].length,0);
});
