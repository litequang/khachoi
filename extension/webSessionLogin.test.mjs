import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {installWebSessionLogin} from './webSessionLogin.mjs';
import {WEB_SESSION_TYPE,KHACHOI_EXTENSION_ID,INOI_EXTENSION_ID,extensionSessionName} from '../src/lib/extensionSessionConfig.mjs';

function fixture(shared={}){
 const state={time:1000,storage:{},uid:null,validated:0,committed:0,opened:[],...shared};
 const auth={get currentUser(){return state.uid?{uid:state.uid}:null;},authStateReady:async()=>{}};
 const chrome={runtime:{id:KHACHOI_EXTENSION_ID},storage:{session:{get:async key=>({[key]:structuredClone(state.storage[key])}),set:async row=>Object.assign(state.storage,structuredClone(row)),remove:async keys=>{for(const k of keys)delete state.storage[k];}}},tabs:{create:async options=>{state.opened.push(options);return {id:5};}}};
 const api=installWebSessionLogin({chrome,auth,projectId:'khachoi',now:()=>state.time,random:()=> 'test-request',validate:async session=>{state.validated++;if(state.validation)await state.validation();return {user:{uid:session.uid},profile:{uid:session.uid,displayName:'Sale',role:'SALE'}};},commit:async result=>{state.committed++;state.uid=result.user.uid;}});
 const message={type:WEB_SESSION_TYPE,projectId:'khachoi',request:'test-request',session:{uid:'sale',refreshToken:'test-only-not-a-real-token'}};
 const sender={url:'https://khachoi.web.app/extension-login#request=test-request',origin:'https://khachoi.web.app',frameId:0,tab:{id:5}};
 return {api,state,message,sender};
}
test('web connection uses an explicit one-use tab request and never stores or echoes credentials',async()=>{
 const f=fixture();await f.api.begin();
 assert.ok(f.state.opened[0].url.startsWith('https://khachoi.web.app/extension-login#'));
 assert.ok(!f.state.opened[0].url.includes('refreshToken'));
 assert.ok(!JSON.stringify(f.state.storage).includes('test-only'));
 const restarted=fixture(f.state);
 const result=await restarted.api.receive(f.message,f.sender);
 assert.equal(result.uid,'sale');assert.equal(result.role,'SALE');
 assert.ok(!JSON.stringify(result).includes('refreshToken'));
 assert.deepEqual(restarted.state.storage,{});
 await assert.rejects(restarted.api.receive(f.message,f.sender));
 assert.equal(restarted.state.committed,1);
});
test('external login rejects unsolicited, expired, wrong-origin, wrong-tab, subframe and wrong-project messages before validation',async()=>{
 for(const alter of [f=>{},f=>{f.state.time+=120001;},f=>{f.message.request='wrong';},f=>{f.message.projectId='other-project';},f=>{f.sender.tab.id=6;},f=>{f.sender.frameId=1;},f=>{f.sender.origin='https://evil.test';},f=>{f.sender.url='https://khachoi.web.app.evil.test/extension-login';},f=>{f.sender.url='https://khachoi.web.app/';}]){
  const f=fixture();if(alter.toString()!=='f=>{}')await f.api.begin();alter(f);
  await assert.rejects(f.api.receive(f.message,f.sender));assert.equal(f.state.validated,0);assert.equal(f.state.committed,0);
 }
});
test('cancel, logout, account changes, expiry or another request during validation cannot commit a late session',async()=>{
 for(const action of [f=>f.api.cancel(),f=>{f.state.uid='different';},f=>{f.state.time+=120001;},f=>{f.state.storage.webSessionRequestV1.nonce='new-request';}]){
  let release;const barrier=new Promise(r=>{release=r;});
  const f=fixture({validation:()=>barrier});await f.api.begin();
  const pending=f.api.receive(f.message,f.sender);await new Promise(setImmediate);
  await assert.rejects(f.api.receive(f.message,f.sender),/Đang kết nối/);
  await action(f);release();await assert.rejects(pending);assert.equal(f.state.committed,0);
 }
});
test('manifest identity matches the web allowlist and only the production web bridge is externally connectable',async()=>{
 const manifest=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url),'utf8'));
 const hash=createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest().subarray(0,16);
 const id=[...hash].map(n=>String.fromCharCode(97+(n>>4),97+(n&15))).join('');
 assert.equal(id,KHACHOI_EXTENSION_ID);
 assert.deepEqual(manifest.externally_connectable.matches,['https://khachoi.web.app/extension-login*','https://khachoi.firebaseapp.com/extension-login*']);
 assert.equal(manifest.externally_connectable.ids,undefined);
});

test('web connection selects the existing first-party Hosting origin without requesting task data',async()=>{
 const storage={},opened=[];
 const api=installWebSessionLogin({chrome:{runtime:{id:KHACHOI_EXTENSION_ID},storage:{session:{get:async key=>({[key]:storage[key]}),set:async value=>Object.assign(storage,value)}},tabs:{query:async()=>[{url:'https://khachoi.firebaseapp.com/',active:true},{url:'https://khachoi.web.app/',active:false,lastAccessed:9999},{url:'https://evil.test/',active:true}],create:async options=>{opened.push(options.url);return {id:1};}}},auth:{currentUser:null,authStateReady:async()=>{}},projectId:'khachoi'});
 await api.begin();assert.ok(opened[0].startsWith('https://khachoi.firebaseapp.com/extension-login#'));
});

test('web login accepts exactly the two approved extension identities',()=>{
 assert.equal(extensionSessionName(KHACHOI_EXTENSION_ID),'Khách Ơi');
 assert.equal(extensionSessionName(INOI_EXTENSION_ID),'In Ơi');
 for(const value of [null,undefined,'',INOI_EXTENSION_ID+'x',INOI_EXTENSION_ID.toUpperCase(),'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'])assert.equal(extensionSessionName(value),null);
});
