import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, orderBy, documentId, limit, startAfter, serverTimestamp, writeBatch, terminate, Timestamp, runTransaction, increment } from 'firebase/firestore';
import { loginWithProfile } from '../src/lib/login.mjs';
import { makeTask, conversationPatch } from '../src/lib/conversation.mjs';
import { restoreTaskData } from '../src/lib/backup.mjs';
import { designOpenPatch, statusPatch } from '../src/lib/workQueue.mjs';
import { installHandoffWorker } from '../extension/handoffWorker.js';
import { createMessagePicker } from '../extension/handoffMessages.mjs';

// Hard stop if run outside the isolated local demo project. Never use .env.
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8085', 'Start firebase.emulator.json first');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9095', 'Auth emulator is required');
const projectId = 'demo-khachoi-review';
const url = 'https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=legacy';
const password = 'test-password-123';
const clients = {};
const apps = [];
function client(name) {
  const app = initializeApp({ projectId, apiKey: 'demo-key', appId: 'demo-app' }, name);
  const auth = getAuth(app), db = getFirestore(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9095', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  apps.push({ app, db });
  return { auth, db };
}
function encode(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)])) } };
}
async function seed(path, data) {
  const response = await fetch(`http://127.0.0.1:8085/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)])) })
  });
  assert.equal(response.ok, true, await response.text());
}
const denied = promise => assert.rejects(promise, error => error.code === 'permission-denied');

before(async () => {
  await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9095/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });
  for (const [name, role, active] of [['sale', 'SALE', true], ['designer', 'DESIGNER', true], ['admin', 'ADMIN', true], ['disabled', 'SALE', false], ['disabledadmin', 'ADMIN', false], ['missing', null, true], ['unknown', 'UNKNOWN', true]]) {
    const instance = client(name);
    const credential = await createUserWithEmailAndPassword(instance.auth, `${name}@task.local`, password);
    instance.uid = credential.user.uid;
    if (role) await seed(`users/${instance.uid}`, { username: name, displayName: name, role, active });
    clients[name] = instance;
  }
  clients.anonymous = client('anonymous');
  await seed('system/conversationIndexV1', { complete: false, scanned: 0 });
  await seed('tasks/legacy', { name: 'Legacy task', url, status: 'WAITING_DEPOSIT', createdAt: { seconds: 12, nanoseconds: 50 }, createdByUid: 'historic', custom: 'keep' });
});

after(async () => {
  for (const { app, db } of apps) { await terminate(db); await deleteApp(app); }
});

test('web SALE login preserves the exact existing role/active/profile; no profile write', async () => {
  const c = clients.sale;
  const before = (await getDoc(doc(c.db, 'users', c.uid))).data();
  await signOut(c.auth);
  const profile = await loginWithProfile(c.auth, c.db, '  SALE ', password);
  assert.equal(profile.role, 'SALE');
  assert.deepEqual((await getDoc(doc(c.db, 'users', c.uid))).data(), before);
});

test('web ADMIN and DESIGNER login use their provisioned roles', async () => {
  for (const name of ['admin', 'designer']) {
    const c = clients[name];
    assert.equal((await loginWithProfile(c.auth, c.db, name, password)).role, name.toUpperCase());
  }
});

test('disabled, missing and invalid-role profiles fail login and sign out', async () => {
  for (const name of ['disabled', 'disabledadmin', 'missing', 'unknown']) {
    const c = clients[name];
    await assert.rejects(loginWithProfile(c.auth, c.db, name, password), /chưa được cấp quyền/);
    assert.equal(c.auth.currentUser, null);
  }
});

test('wrong password fails Authentication', async () => {
  const c = clients.sale;
  await assert.rejects(loginWithProfile(c.auth, c.db, 'sale', 'wrong-password'), error => error.code.startsWith('auth/'));
});

test('SALE cannot rewrite role/active, self-create an admin, or change task ownership', async () => {
  const c = clients.sale;
  await denied(updateDoc(doc(c.db, 'users', c.uid), { role: 'DESIGNER', active: true }));
  await denied(setDoc(doc(c.db, 'users', 'self-admin'), { role: 'ADMIN', active: true }));
  await denied(updateDoc(doc(c.db, 'tasks', 'legacy'), { createdByUid: c.uid }));
  await updateDoc(doc(c.db, 'users', c.uid), { displayName: 'Sale renamed' });
});

test('disabled ADMIN cannot reactivate itself; disabled/anonymous task reads are denied', async () => {
  const c = clients.disabledadmin;
  await signInWithEmailAndPassword(c.auth, 'disabledadmin@task.local', password);
  await denied(updateDoc(doc(c.db, 'users', c.uid), { active: true }));
  assert.equal((await getDoc(doc(c.db, 'users', c.uid))).data().active, false);
  await denied(getDocs(collection(c.db, 'tasks')));
  await denied(getDocs(collection(clients.anonymous.db, 'tasks')));
});

test('all app roles can create web and extension tasks; non-admin cannot spoof creator or unknown origin', async () => {
  for (const name of ['sale', 'designer', 'admin']) {
    const c = clients[name], user = { uid: c.uid, role: name.toUpperCase(), active: true };
    for (const origin of ['WEB', 'EXTENSION']) {
      const payload = makeTask(name, url, user, serverTimestamp(), origin);
      await setDoc(doc(c.db, 'tasks', `created-${name}-${origin}`), payload);
      if (name !== 'admin') {
        await denied(setDoc(doc(c.db, 'tasks', 'spoofed'), { ...payload, createdByUid: 'someone-else' }));
        await denied(setDoc(doc(c.db, 'tasks', 'invalid-origin'), { ...payload, creationOrigin: 'UNKNOWN' }));
      }
    }
  }
});

test('disabled, missing, unknown and anonymous accounts cannot create extension tasks', async () => {
  for (const name of ['disabled', 'disabledadmin', 'missing', 'unknown', 'anonymous']) {
    const c = clients[name];
    if (name !== 'anonymous') await signInWithEmailAndPassword(c.auth, `${name}@task.local`, password);
    const payload = makeTask('Blocked task', url, { uid: c.uid || 'anonymous', role: 'SALE', active: true }, serverTimestamp(), 'EXTENSION');
    await denied(setDoc(doc(c.db, 'tasks', `blocked-${name}`), payload));
  }
});

test('legacy status changes stay compatible; SALE cannot delete tasks or normalize metadata', async () => {
  const c = clients.sale;
  await updateDoc(doc(c.db, 'tasks', 'legacy'), { status: 'SAPO_ORDERED', sapoOrderCode: 'SO123', updatedAt: serverTimestamp(), updatedByUid: c.uid });
  await denied(deleteDoc(doc(c.db, 'tasks', 'legacy')));
  await denied(updateDoc(doc(c.db, 'tasks', 'legacy'), { conversationKey: 'spoof' }));
  await denied(setDoc(doc(c.db, 'system', 'conversationIndexV1'), { complete: true }));
});

test('ADMIN normalizes 150 legacy tasks and checkpoint atomically, without changing business data', async () => {
  const c = clients.admin;
  const seedBatch = writeBatch(c.db);
  for (let i = 0; i < 150; i++) seedBatch.set(doc(c.db, 'tasks', `batch-${String(i).padStart(3, '0')}`), { name: `Old ${i}`, url, status: 'NO_ORDER', createdByUid: 'historic', createdAt: { seconds: 12, nanoseconds: 50 } });
  await seedBatch.commit();
  const rows = await getDocs(query(collection(c.db, 'tasks'), orderBy(documentId()), limit(150)));
  const batch = writeBatch(c.db);
  for (const d of rows.docs) batch.update(d.ref, conversationPatch(d.data()));
  batch.set(doc(c.db, 'system', 'conversationIndexV1'), { complete: false, cursor: rows.docs.at(-1).id, scanned: 150 });
  await batch.commit();
  const d = (await getDoc(rows.docs[0].ref)).data();
  assert.equal(d.status, 'NO_ORDER');
  assert.equal(d.createdByUid, 'historic');
  assert.equal(d.createdAt.seconds, 12);
  assert.equal(conversationPatch(d), null);
  const next = await getDocs(query(collection(c.db, 'tasks'), orderBy(documentId()), startAfter(rows.docs.at(-1)), limit(150)));
  assert.ok(next.docs.every(d => !rows.docs.some(previous => previous.id === d.id)));
});

test('history query returns stable 20-item pages with equal timestamps and no duplicates', async () => {
  const c = clients.admin;
  const key = conversationPatch({ url }).conversationKey;
  const base = [where('conversationKey', '==', key), where('status', 'in', ['SAPO_ORDERED', 'NO_ORDER']), orderBy('conversationSortMs', 'desc'), orderBy(documentId(), 'desc')];
  const first = await getDocs(query(collection(c.db, 'tasks'), ...base, limit(20)));
  assert.equal(first.size, 20);
  const last = first.docs.at(-1);
  const second = await getDocs(query(collection(c.db, 'tasks'), ...base, startAfter(last.data().conversationSortMs, last.id), limit(20)));
  assert.equal(second.size, 20);
  assert.equal(new Set([...first.docs, ...second.docs].map(d => d.id)).size, 40);
});

test('ADMIN restores historical ownership/status and native Timestamp with recomputed metadata', async () => {
  const c = clients.admin;
  const { id, data } = restoreTaskData({ id: 'restored', url, status: 'SAPO_ORDERED', name: 'Historical', createdByUid: 'old-owner', createdAt: { seconds: 0, nanoseconds: 123456789 }, custom: 'keep' });
  await setDoc(doc(c.db, 'tasks', id), data);
  const stored = (await getDoc(doc(c.db, 'tasks', id))).data();
  assert.ok(stored.createdAt instanceof Timestamp);
  // Firestore stores timestamps to microsecond precision (rounding down).
  assert.equal(stored.createdAt.nanoseconds, 123456000);
  assert.equal(stored.createdByUid, 'old-owner');
  assert.equal(stored.custom, 'keep');
});

test('DESIGNER inherits SALE handoffs including WAITING_ORDER without changing the design clock', async () => {
  for (const name of ['sale', 'designer', 'admin']) {
    const c = clients[name], user = { uid: c.uid, role: name.toUpperCase(), active: true };
    const ref = doc(c.db, 'tasks', `workflow-${name}`);
    await setDoc(ref, makeTask('Workflow', url, user, serverTimestamp(), 'EXTENSION'));
    for (const status of ['WAITING_DEPOSIT', 'WAITING_ORDER', 'WAITING_DEPOSIT', 'SAPO_ORDERED']) {
      await runTransaction(c.db, async tx => {
        const task = (await tx.get(ref)).data();
        tx.update(ref, statusPatch(task, status, 'SO-1', user, serverTimestamp()));
      });
      const task = (await getDoc(ref)).data();
      assert.equal(task.status, status, name);
      assert.equal(task.linkClickCount, 0);
      assert.equal(task.lastDesignOpenedAt, undefined);
      assert.ok(task.saleWaitingAt instanceof Timestamp);
    }
    if (name !== 'admin') {
      await denied(updateDoc(ref, { status: 'WAITING_ORDER', saleWaitingAt: Timestamp.fromMillis(1), updatedAt: serverTimestamp(), updatedByUid: c.uid }));
      await denied(updateDoc(ref, { lastDesignOpenedAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedByUid: c.uid }));
    }
  }
});

test('DESIGNER design-open transactions support missing/null legacy counters and validate timestamps', async () => {
  const c = clients.designer, user = { uid: c.uid, role: 'DESIGNER', active: true };
  for (const [id, extra] of [['missing-counter', {}], ['null-counter', { linkClickCount: null }], ['normal-counter', { linkClickCount: 3 }]]) {
    await seed(`tasks/${id}`, { name: id, url, status: 'DESIGNING', createdByUid: 'old-owner', ...extra });
    const ref = doc(c.db, 'tasks', id);
    await runTransaction(c.db, async tx => { await tx.get(ref); tx.update(ref, designOpenPatch(user, serverTimestamp(), increment)); });
    const task = (await getDoc(ref)).data();
    assert.equal(task.linkClickCount, id === 'normal-counter' ? 4 : 1);
    assert.ok(task.lastDesignOpenedAt instanceof Timestamp);
    assert.equal(task.updatedByUid, c.uid);
    await denied(updateDoc(ref, { ...designOpenPatch(user, serverTimestamp(), increment), lastDesignOpenedAt: Timestamp.fromMillis(1) }));
    await denied(updateDoc(ref, { ...designOpenPatch(user, serverTimestamp(), increment), linkClickCount: 100 }));
    await denied(updateDoc(doc(clients.sale.db, 'tasks', id), { ...designOpenPatch({ ...user, uid: clients.sale.uid }, serverTimestamp(), increment), updatedByUid: clients.sale.uid }));
  }
});

test('order leases allow active SALE support, with bounded expiry and no stealing or listing', async()=>{
  const sale=clients.sale, designer=clients.designer;
  await seed('tasks/lease-own',{name:'Order',url,status:'WAITING_ORDER',createdByUid:sale.uid});
  await seed('tasks/lease-other',{name:'Other',url,status:'WAITING_ORDER',createdByUid:'other'});
  const lease={uid:sale.uid,token:'sale-tab-1',expiresAt:Date.now()+300000};
  await setDoc(doc(sale.db,'orderClaims','lease-own'),lease);
  await setDoc(doc(sale.db,'orderClaims','lease-other'),lease);
  await denied(setDoc(doc(sale.db,'orderClaims','lease-own'),{...lease,token:'other-tab'}));
  await denied(setDoc(doc(designer.db,'orderClaims','lease-own'),{...lease,uid:designer.uid,token:'steal'}));
  await denied(deleteDoc(doc(designer.db,'orderClaims','lease-own')));
  await denied(getDocs(collection(sale.db,'orderClaims')));
  await denied(setDoc(doc(sale.db,'orderClaims','lease-own'),{...lease,expiresAt:Date.now()+3600000}));
  await denied(getDoc(doc(clients.anonymous.db,'orderClaims','lease-own')));
  await denied(setDoc(doc(designer.db,'orderClaims','lease-other'),{...lease,uid:designer.uid}));
  await deleteDoc(doc(sale.db,'orderClaims','lease-other'));
  await setDoc(doc(designer.db,'orderClaims','lease-other'),{...lease,uid:designer.uid});
  await deleteDoc(doc(sale.db,'orderClaims','lease-own'));
  await deleteDoc(doc(designer.db,'orderClaims','lease-other'));
});

test('competing order transactions yield exactly one lease winner; claimed order cannot be completed by another employee', async()=>{
  const sale=clients.sale, designer=clients.designer,id='lease-race';
  await seed('tasks/'+id,{name:'Race',url,status:'WAITING_ORDER',createdByUid:sale.uid,linkClickCount:4,lastDesignOpenedAt:12});
  const acquire=async(c,token)=>runTransaction(c.db,async tx=>{
    const ref=doc(c.db,'orderClaims',id),claim=(await tx.get(ref)).data();
    if(claim?.expiresAt>Date.now())return false;
    tx.set(ref,{uid:c.uid,token,expiresAt:Date.now()+300000});return true;
  });
  const attempts=await Promise.allSettled([acquire(sale,'sale'),acquire(designer,'designer')]);
  for(const result of attempts)if(result.status==='rejected')assert.equal(result.reason.code,'permission-denied');
  const won=attempts.map(result=>result.status==='fulfilled'&&result.value);
  assert.equal(won.filter(Boolean).length,1);
  const winner=won[0]?sale:designer,loser=won[0]?designer:sale;
  await denied(updateDoc(doc(loser.db,'tasks',id),{status:'SAPO_ORDERED',sapoOrderCode:'WRONG',updatedAt:serverTimestamp(),updatedByUid:loser.uid}));
  await runTransaction(winner.db,async tx=>{
    const ref=doc(winner.db,'tasks',id),task=(await tx.get(ref)).data();
    const lease=doc(winner.db,'orderClaims',id),claim=(await tx.get(lease)).data();
    assert.equal(claim.uid,winner.uid);
    tx.update(ref,statusPatch(task,'SAPO_ORDERED','SO-RACE',{uid:winner.uid,active:true,role:won[0]?'SALE':'DESIGNER'},serverTimestamp()));
    tx.delete(lease);
  });
  const task=(await getDoc(doc(sale.db,'tasks',id))).data();
  assert.equal(task.sapoOrderCode,'SO-RACE');assert.equal(task.linkClickCount,4);assert.equal(task.lastDesignOpenedAt,12);
  assert.equal((await getDoc(doc(sale.db,'orderClaims',id))).exists(),false);
});

test('expired lease may be reclaimed by DESIGNER or ADMIN; terminal tasks cannot be leased', async()=>{
  const sale=clients.sale;
  for(const name of ['designer','admin']){
    const c=clients[name],id='expired-'+name;
    await seed('tasks/'+id,{name:'Expired',url,status:'WAITING_ORDER',createdByUid:sale.uid});
    await seed('orderClaims/'+id,{uid:'old-user',token:'old-token',expiresAt:0});
    await setDoc(doc(c.db,'orderClaims',id),{uid:c.uid,token:name,expiresAt:Date.now()+300000});
    await deleteDoc(doc(c.db,'orderClaims',id));
  }
  await seed('tasks/not-order',{name:'Complete',url,status:'SAPO_ORDERED',createdByUid:sale.uid});
  await denied(setDoc(doc(sale.db,'orderClaims','not-order'),{uid:sale.uid,token:'wrong',expiresAt:Date.now()+300000}));
});

test('direct order leases allow active own tasks without premature status change',async()=>{
 const sale=clients.sale,designer=clients.designer;
 for(const status of ['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER']){
   const id='direct-'+status;
   await seed('tasks/'+id,{name:id,url,status,createdByUid:sale.uid});
   const lease={uid:sale.uid,token:'direct',expiresAt:Date.now()+300000};
   await setDoc(doc(sale.db,'orderClaims',id),lease);
   assert.equal((await getDoc(doc(sale.db,'tasks',id))).data().status,status);
   await denied(setDoc(doc(designer.db,'orderClaims',id),{...lease,uid:designer.uid,token:'other'}));
   await deleteDoc(doc(sale.db,'orderClaims',id));
 }
 await seed('tasks/direct-other',{name:'Other',url,status:'DESIGNING',createdByUid:designer.uid});
 await setDoc(doc(sale.db,'orderClaims','direct-other'),{uid:sale.uid,token:'other',expiresAt:Date.now()+300000});
 await deleteDoc(doc(sale.db,'orderClaims','direct-other'));
});

test('SALE can complete a reserved order of another creator while preserving creator and design data',async()=>{
 const c=clients.sale,owner=clients.designer;
 for(const status of ['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER']){
  const id='sale-support-'+status,ref=doc(c.db,'tasks',id),lease=doc(c.db,'orderClaims',id);
  await seed('tasks/'+id,{name:id,url,status,createdByUid:owner.uid,createdByName:'Original creator',linkClickCount:3,lastDesignOpenedAt:12});
  await setDoc(lease,{uid:c.uid,token:'support',expiresAt:Date.now()+300000});
  await denied(setDoc(doc(owner.db,'orderClaims',id),{uid:owner.uid,token:'rival',expiresAt:Date.now()+300000}));
  await runTransaction(c.db,async tx=>{
   const task=(await tx.get(ref)).data(),claim=(await tx.get(lease)).data();
   assert.equal(claim.uid,c.uid);
   tx.update(ref,statusPatch(task,'SAPO_ORDERED','SO-OTHER',{uid:c.uid,active:true,role:'SALE'},serverTimestamp()));
   tx.delete(lease);
  });
  const task=(await getDoc(ref)).data();assert.equal(task.createdByUid,owner.uid);assert.equal(task.createdByName,'Original creator');
  assert.equal(task.updatedByUid,c.uid);assert.equal(task.sapoOrderCode,'SO-OTHER');assert.equal(task.linkClickCount,3);assert.equal(task.lastDesignOpenedAt,12);
 }
 for(const name of ['anonymous','disabledadmin','unknown']){
  const x=clients[name];await denied(setDoc(doc(x.db,'orderClaims','lease-own'),{uid:x.uid||'unknown',token:'forbidden',expiresAt:Date.now()+300000}));
 }
});

test('realtime DESIGNER to SALE handoff broadcasts across tabs, uses recipient name and persists exact acknowledgements', {timeout:30000}, async()=>{
 const sale=clients.sale, designer=clients.designer;
 const previousChrome=globalThis.chrome, stored={}, ports=[], connect=[], changed=[];
 const wait=async predicate=>{const deadline=Date.now()+10000;while(Date.now()<deadline){if(predicate())return;await new Promise(r=>setTimeout(r,25));}assert.fail('Timed out waiting for realtime handoff');};
 const event=()=>{const handlers=[];return {addListener:f=>handlers.push(f),fire:m=>handlers.forEach(f=>f(m))};};
 const port=(focused=true)=>{const p={name:'khachoi-handoff',sender:{id:'test-extension',frameId:0,url},onMessage:event(),onDisconnect:event(),messages:[],postMessage(m){this.messages.push(m);}};ports.push(p);connect.forEach(f=>f(p));p.onMessage.fire({type:'ping',visible:true,focused});return p;};
 globalThis.chrome={runtime:{id:'test-extension',onConnect:{addListener:f=>connect.push(f)}},storage:{local:{get:async key=>({[key]:stored[key]}),set:async value=>Object.assign(stored,value)},onChanged:{addListener:f=>changed.push(f)}}};
 await updateDoc(doc(sale.db,'users',sale.uid),{displayName:'Nguyễn Thị Dung'});
 const id='realtime-handoff',other='realtime-other',ref=doc(designer.db,'tasks',id);
 await setDoc(doc(sale.db,'tasks',id),makeTask('Realtime only in emulator',url,{uid:sale.uid,displayName:'Nguyễn Thị Dung',active:true,role:'SALE'},serverTimestamp(),'EXTENSION'));
 await setDoc(doc(designer.db,'tasks',other),makeTask('Other creator',url,{uid:designer.uid,displayName:'Designer',active:true,role:'DESIGNER'},serverTimestamp(),'EXTENSION'));
 const install=()=>installHandoffWorker({app:sale.auth.app,auth:sale.auth,profile:async()=>sale.auth.currentUser?{uid:sale.uid,...(await getDoc(doc(sale.db,'users',sale.uid))).data()}:null,supportedPage:raw=>raw===url,allowed:()=>true,parseConversation:()=>({})});
 let service;
 try{
  service=install();const first=port(false),second=port(true);
  await wait(()=>first.messages.some(m=>m.summary));
  const baseline=first.messages.at(-1).summary;
  let task=(await getDoc(ref)).data();
  await updateDoc(ref,statusPatch(task,'WAITING_DEPOSIT','',{uid:designer.uid,active:true,role:'DESIGNER'},serverTimestamp()));
  await wait(()=>first.messages.at(-1)?.summary?.items.some(t=>t.id===id));
  const deposit=first.messages.at(-1).summary;
  const diagnostic=service.diagnostics();assert.equal(diagnostic.status,'ready');assert.equal(diagnostic.uidMatches,true);assert.equal(diagnostic.listenerUid,sale.uid);assert.ok(diagnostic.lastServerSnapshotAt>0);
  assert.equal(deposit.displayName,'Nguyễn Thị Dung');
  assert.equal(deposit.newDeposit,baseline.newDeposit+1);
  assert.ok(createMessagePicker(()=>0)(deposit,deposit.displayName).title.includes('Dung'));
  await wait(()=>second.messages.some(m=>m.animate));
  second.onMessage.fire({type:'shown',deliveryId:second.messages.find(m=>m.animate).deliveryId});
  assert.equal(first.messages.filter(m=>m.animate).length,0,'only the most recently focused tab animates');
  assert.deepEqual(second.messages.at(-1).summary,first.messages.at(-1).summary);
  const oldKey=deposit.items.find(t=>t.id===id).key;
  task=(await getDoc(ref)).data();
  await updateDoc(ref,statusPatch(task,'WAITING_ORDER','',{uid:designer.uid,active:true,role:'DESIGNER'},serverTimestamp()));
  await wait(()=>first.messages.at(-1)?.summary?.items.some(t=>t.id===id&&t.status==='WAITING_ORDER'));
  first.onMessage.fire({type:'seen',keys:[oldKey]});
  await wait(()=>stored['handoffSeenV1:'+sale.uid]?.known.includes(first.messages.at(-1).summary.items.find(t=>t.id===id).key));
  assert.ok(first.messages.at(-1).summary.items.some(t=>t.id===id),'stale acknowledgement cannot hide a newer handoff');
  const latestKey=first.messages.at(-1).summary.items.find(t=>t.id===id).key;
  first.onMessage.fire({type:'seen',keys:[latestKey]});
  await wait(()=>!first.messages.at(-1)?.summary?.items.some(t=>t.id===id));
  await updateDoc(doc(designer.db,'tasks',other),statusPatch((await getDoc(doc(designer.db,'tasks',other))).data(),'WAITING_ORDER','',{uid:designer.uid,active:true,role:'DESIGNER'},serverTimestamp()));
  const ownRef=doc(sale.db,'tasks',id);
  await updateDoc(ownRef,statusPatch((await getDoc(ownRef)).data(),'WAITING_DEPOSIT','',{uid:sale.uid,active:true,role:'SALE'},serverTimestamp()));
  await wait(()=>stored['handoffSeenV1:'+sale.uid]?.known.some(k=>JSON.parse(k)[0]===id&&JSON.parse(k)[1]==='WAITING_DEPOSIT'));
  assert.ok(!first.messages.at(-1).summary.items.some(t=>t.id===id||t.id===other),'self updates and other creators do not notify');
  first.onDisconnect.fire();second.onDisconnect.fire();service.stop();connect.length=0;changed.length=0;
  service=install();const restarted=port();
  await wait(()=>restarted.messages.some(m=>m.summary));
  assert.ok(!restarted.messages.at(-1).summary.items.some(t=>t.id===id),'seen revisions survive worker restart');
  await signOut(sale.auth);changed.forEach(f=>f({authRevision:{newValue:Date.now()}},'local'));
  await wait(()=>restarted.messages.at(-1)?.summary===null);
 }finally{service?.stop();globalThis.chrome=previousChrome;}
});
