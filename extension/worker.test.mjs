import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import * as conversation from '../src/lib/conversation.mjs';
import * as workQueue from '../src/lib/workQueue.mjs';
import * as depositQueue from './depositQueue.mjs';

const url = 'https://tui-giay-banh-mi-ha-noi.mysapo.net/admin/apps/social-channel/social/all?conversationId=A';
const c = conversation.parseConversation(url);
const source = (await readFile(new URL('./worker.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '').replaceAll('import.meta.env', 'env');

function fixture(shared = {}) {
  const state = Object.assign({ time: 1000, auth: { currentUser: { uid: 'sale' }, authStateReady: async () => {} }, storage: {}, reads: [], writes: [], updates: [], navigations: [], tabUrl: url, failCache: false, role: 'SALE', active: true, ready: true }, shared);
  state.claims ||= {};state.depositLocal ||= {};
  let listener;
  const sender = { id: 'ext', url, frameId: 0, tab: { id: 1 } };
  const storage = {
    async get(key) { if (state.failCache) throw new Error('cache unavailable'); return key === null ? {...state.storage} : {[key]: state.storage[key]}; },
    async set(value) { if (state.failCache) throw new Error('cache unavailable'); if(state.beforeCacheSet) await state.beforeCacheSet(value); Object.assign(state.storage, value); },
    async remove(keys) { for (const key of keys) delete state.storage[key]; }
  };
  vm.runInNewContext(source, {
    ...conversation, ...workQueue, ...depositQueue, URL, crypto:webcrypto, env: {}, Date: class extends Date { static now() { return state.time; } },
    initializeApp: () => ({}), initializeAuth: () => state.auth, indexedDBLocalPersistence: {}, getFirestore: () => ({}),
    doc: (_, collection, id) => ({ collection, id }), collection: (_, name) => name,
    where: (...args) => ({ type: 'where', args }), orderBy: (...args) => ({ type: 'order', args }),
    documentId: () => '__name__', limit: n => ({ type: 'limit', n }), startAfter: (...args) => ({ type: 'cursor', args }),
    query: (collection, ...clauses) => ({ collection, clauses }), serverTimestamp: () => state.serverTime??state.time,
    increment: n => ({ __increment: n }),
    async runTransaction(_, action) {
      const updates = [];
      await action({
        async get(ref) { state.reads.push(ref); if (state.onTxGet) await state.onTxGet(ref); const row = ref.collection==='orderClaims'?state.claims[ref.id]:state.rows?.find(t => t.id === ref.id); return { data: () => row && { ...row } }; },
        update(ref, patch) { updates.push({ ref, patch }); },
        set(ref, patch) { updates.push({ref,patch,create:true}); },
        delete(ref) { updates.push({ref,remove:true}); }
      });
      for (const { ref, patch, remove } of updates) {
        if (state.failWrite) throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
        if(ref.collection==='orderClaims'){if(remove)delete state.claims[ref.id];else state.claims[ref.id]={...patch};continue;}
        const row = state.rows.find(t => t.id === ref.id);
        for (const [key, value] of Object.entries(patch)) row[key] = value?.__increment ? (typeof row[key] === 'number' ? row[key] : 0) + value.__increment : value;
        state.updates.push({ id: ref.id, patch });
      }
    },
    async getDoc(ref) { state.reads.push(ref); return { data: () => ref.collection === 'users' ? { role: state.role, active: state.active, displayName: 'Sale' } : ref.collection === 'tasks' ? state.rows?.find(t => t.id === ref.id) : { complete: state.ready } }; },
    async getDocs(q) {
      state.reads.push(q);
      const scoped = q.clauses.some(x => x.type === 'where' && (x.args[0] === 'conversationKey' || (x.args[0] === 'status' && x.args[1] === 'in' && x.args[2].every(s => workQueue.ACTIVE_STATUSES.includes(s)))));
      assert.ok(scoped, 'Every query must scope conversation or active workflow');
      if (state.delay) await state.delay;
      const rows = state.rows || [{ id: 'old', url:state.tabUrl, name: 'In tem', status: 'DESIGNING', conversationSortMs: 10 }];
      const filtered = rows.filter(row => q.clauses.filter(c => c.type === 'where').every(c => c.args[1] === 'in' ? c.args[2].includes(row[c.args[0]]) : (row[c.args[0]] ?? (c.args[0] === 'conversationKey' ? conversation.parseConversation(row.url)?.conversationKey : undefined)) === c.args[2]));
      const docs = filtered.map(row => ({ id: row.id, data: () => ({ ...row }) }));
      return { docs, size: docs.length };
    },
    async addDoc(_, data) { state.writes.push(data); return { id: 'new' }; },
    async signInWithEmailAndPassword(_, email, password) { if (password === 'wrong') throw new Error('wrong password'); state.auth.currentUser = { uid: email.split('@')[0] }; },
    async signOut() { state.auth.currentUser = null; },
    chrome: {
      runtime: { id: 'ext', getURL: path => 'chrome-extension://ext/' + path, onMessage: { addListener: fn => { listener = fn; } } },
      storage: { session: storage, local: { get:async key=>({[key]:state.depositLocal[key]}),set:async value=>Object.assign(state.depositLocal,value) } },
      tabs: { get: async id => {if(state.closedTabs?.includes(id))throw Error('Tab closed');return { id, url: state.tabUrls?.[id]||state.tabUrl };}, query: async () => [{ id: 1, url: state.tabUrl }], create: async ({ url }) => { state.navigations.push(url);if(state.onCreateTab)await state.onCreateTab();return {id:2}; }, update: async (id, { url }) => { state.navigations.push(url); state.tabUrl = url;if(state.tabUrls)state.tabUrls[id]=url; } }
    }
  });
  const send = (message, from = sender) => new Promise(resolve => listener(message, from, resolve));
  return { state, send, popup: { id: 'ext', url: 'chrome-extension://ext/popup.html' }, taskReads: () => state.reads.filter(x => x.collection === 'tasks') };
}

test('navigation badge uses session cache only; popup cache survives worker restart and expires after 60s', async () => {
  const f = fixture();
  assert.equal((await f.send({ type: 'BADGE' })).count, null);
  assert.equal(f.state.reads.length, 0);
  assert.equal((await f.send({ type: 'CONTEXT' })).rows.length, 1);
  assert.equal((await f.send({ type: 'CONTEXT' })).ok, true);
  assert.equal(f.taskReads().length, 1);
  const restarted = fixture(f.state);
  assert.equal((await restarted.send({ type: 'CONTEXT' })).rows.length, 1);
  assert.equal(restarted.taskReads().length, 1);
  const badge = await restarted.send({ type: 'BADGE' });
  assert.equal(badge.expiresAt, 61000);
  restarted.state.time = 61001;
  assert.equal((await restarted.send({ type: 'BADGE' })).count, null);
  await restarted.send({ type: 'CONTEXT' });
  assert.equal(restarted.taskReads().length, 2);
  await restarted.send({ type: 'CONTEXT', refresh: true });
  assert.equal(restarted.taskReads().length, 3);
});

test('actual In Dong Duong shop is allowed without extra queries or cross-tenant matches',async()=>{
 const actual='https://in-dong-duong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=A&tenant=in-dong-duong.mysapogo.com';
 const f=fixture({tabUrl:actual,rows:[
  {id:'actual',url:actual,name:'Actual shop',status:'DESIGNING'},
  {id:'legacy',url:actual.replaceAll('in-dong-duong','in-dongduong'),name:'Legacy shop',status:'DESIGNING'}
 ]});
 const result=await f.send({type:'CONTEXT'},f.popup);
 assert.equal(result.ok,true);
 assert.equal(result.conversation.tenant,'in-dong-duong.mysapogo.com');
 assert.deepEqual(result.rows.map(t=>t.id),['actual']);
 assert.equal(f.taskReads().length,1);
 await f.send({type:'CONTEXT'},f.popup);
 assert.equal(f.taskReads().length,1);
 const rejected=fixture({tabUrl:actual.replaceAll('mysapogo.com','mysapogo.com.evil.test')});
 assert.equal((await rejected.send({type:'CONTEXT'},rejected.popup)).conversation,null);
 assert.equal(rejected.taskReads().length,0);
});

test('handoff diagnostics require the trusted popup and do not query tasks',async()=>{
 const f=fixture();assert.equal((await f.send({type:'HANDOFF_DIAGNOSTICS'})).ok,false);
 const result=await f.send({type:'HANDOFF_DIAGNOSTICS'},f.popup);
 assert.equal(result.ok,true);assert.equal(result.diagnostics.status,'unavailable');assert.equal(f.state.reads.length,0);
});

test('any Sapo shop is accepted; spoofed hosts, wrong tenants and unrelated routes are rejected',async()=>{
 for(const host of ['new-shop.mysapogo.com','another-shop.mysapo.net']){
  const actual=`https://${host}/admin/apps/socials-channel/facebook/all?conversationId=A&tenant=${host}`;
  const f=fixture({tabUrl:actual});
  const result=await f.send({type:'CONTEXT'},f.popup);
  assert.equal(result.ok,true);
  assert.equal(result.conversation.tenant,host);
  assert.equal(f.taskReads().length,1);
  for(const invalid of [actual.replaceAll(host,host+'.evil.test'),actual.replace('/socials-channel/','/products/'),actual.replace('https:','http:'),actual.replace('tenant='+host,'tenant=other-shop.mysapo.net')]){
   const bad=fixture({tabUrl:invalid});
   assert.equal((await bad.send({type:'CONTEXT'},bad.popup)).conversation,null);
   assert.equal(bad.taskReads().length,0);
  }
 }
});

test('concurrent popup loads coalesce task queries', async () => {
  const f = fixture();
  const results = await Promise.all([f.send({ type: 'CONTEXT' }), f.send({ type: 'CONTEXT' })]);
  assert.ok(results.every(x => x.ok));
  assert.equal(f.taskReads().length, 1);
});

test('cache read/write failure cannot block a successful task query or create', async () => {
  const f = fixture({ failCache: true });
  assert.equal((await f.send({ type: 'CONTEXT' })).ok, true);
  const created = await f.send({ type: 'CREATE', key: c.conversationKey, name: 'New task' });
  assert.equal(created.created, true);
  assert.equal(f.state.writes.length, 1);
  assert.equal(f.state.writes[0].createdByUid, 'sale');
  assert.equal(f.state.writes[0].creationOrigin, 'EXTENSION');
});

test('history is lazy, limited to 20 and uses a stable cursor with document ID', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: 'id' + i, url, status: 'SAPO_ORDERED', conversationSortMs: 50 }));
  const f = fixture({ rows });
  const result = await f.send({ type: 'HISTORY', key: c.conversationKey });
  assert.equal(result.next.id, 'id19');
  assert.equal(f.taskReads()[0].clauses.find(x => x.type === 'limit').n, 20);
  const cursor = result.next;
  await f.send({ type: 'HISTORY', key: c.conversationKey, cursor });
  assert.equal(f.taskReads()[1].clauses.find(x => x.type === 'cursor').args.join(','), '50,id19');
  assert.ok(f.taskReads()[0].clauses.some(x => x.type === 'order' && x.args.join(',') === '__name__,desc'));
});

test('duplicate warning and stale conversation cannot create tasks', async () => {
  const f = fixture();
  assert.equal((await f.send({ type: 'CREATE', key: c.conversationKey, name: '  IN   TEM ' })).duplicate, true);
  assert.equal(f.state.writes.length, 0);
  f.state.tabUrl = url.replace('conversationId=A', 'conversationId=B');
  assert.equal((await f.send({ type: 'CREATE', key: c.conversationKey, name: 'New task' })).ok, false);
  assert.equal(f.state.writes.length, 0);
});

test('migration marker is mandatory; no fallback task scan', async () => {
  const f = fixture({ ready: false });
  assert.equal((await f.send({ type: 'CONTEXT' })).ok, false);
  assert.equal(f.taskReads().length, 0);
});

test('logout clears all account caches; failed or forbidden login leaves no previous session', async () => {
  const f = fixture();
  await f.send({ type: 'CONTEXT' });
  assert.ok(Object.keys(f.state.storage).length);
  await f.send({ type: 'LOGOUT' }, f.popup);
  assert.equal(Object.keys(f.state.storage).length, 0);
  assert.equal((await f.send({ type: 'BADGE' })).count, null);
  f.state.auth.currentUser = { uid: 'previous' };
  assert.equal((await f.send({ type: 'LOGIN', username: 'sale', password: 'wrong' }, f.popup)).ok, false);
  assert.equal(f.state.auth.currentUser, null);
  f.state.role = 'UNKNOWN';
  assert.equal((await f.send({ type: 'LOGIN', username: 'unknown', password: 'pass' }, f.popup)).ok, false);
  assert.equal(f.state.auth.currentUser, null);
});

test('all active app roles can log in and create extension tasks; disabled profiles stay blocked', async () => {
  for (const role of ['ADMIN', 'SALE', 'DESIGNER']) {
    const f = fixture({ role });
    const username = role.toLowerCase();
    const login = await f.send({ type: 'LOGIN', username, password: 'pass' }, f.popup);
    assert.equal(login.ok, true, role);
    assert.equal(login.user.role, role);
    const created = await f.send({ type: 'CREATE', key: c.conversationKey, name: 'Task from ' + role });
    assert.equal(created.created, true, role);
    assert.equal(f.state.writes[0].createdByUid, username);
    assert.equal(f.state.writes[0].creationOrigin, 'EXTENSION');
    await f.send({ type: 'LOGOUT' }, f.popup);
    f.state.active = false;
    assert.equal((await f.send({ type: 'LOGIN', username, password: 'pass' }, f.popup)).ok, false, role);
    assert.equal(f.state.auth.currentUser, null);
  }
});

test('untrusted senders cannot log in or use another tenant', async () => {
  const f = fixture();
  assert.equal((await f.send({ type: 'LOGIN', username: 'sale', password: 'pass' })).ok, false);
  assert.equal((await f.send({ type: 'LOGIN_WEB' })).ok, false);
  assert.equal((await f.send({ type: 'CONTEXT' }, { id: 'other', url })).ok, false);
  f.state.tabUrl = url.replace('tui-giay-banh-mi-ha-noi.mysapo.net', 'other.mysapo.net');
  assert.equal((await f.send({ type: 'CONTEXT' })).ok, false);
  assert.equal(f.state.reads.length, 0);
});

test('cache retains at most 50 conversations and removes expired entries', async () => {
  const storage = Object.fromEntries(Array.from({ length: 55 }, (_, i) => [`quickTask:sale:old-${i}`, { time: i < 5 ? -70000 : 500 + i, rows: [] }]));
  const f = fixture({ storage });
  await f.send({ type: 'CONTEXT' });
  assert.equal(Object.keys(f.state.storage).length, 50);
  assert.ok(Object.values(f.state.storage).every(row => f.state.time - row.time < 60000));
});

test('switching conversation during a create query prevents the write', async () => {
  let release;
  const f = fixture({ delay: new Promise(resolve => { release = resolve; }) });
  const pending = f.send({ type: 'CREATE', key: c.conversationKey, name: 'New task' });
  await new Promise(setImmediate);
  assert.equal(f.taskReads().length, 1);
  f.state.tabUrl = url.replace('conversationId=A', 'conversationId=B');
  release();
  assert.equal((await pending).ok, false);
  assert.equal(f.state.writes.length, 0);
});

test('logout during a query cannot repopulate another session cache', async () => {
  let release;
  const f = fixture({ delay: new Promise(resolve => { release = resolve; }) });
  const pending = f.send({ type: 'CONTEXT' });
  await new Promise(setImmediate);
  await f.send({ type: 'LOGOUT' }, f.popup);
  release();
  assert.equal((await pending).ok, false);
  assert.equal(Object.keys(f.state.storage).length, 0);
});

test('SPA change reads new conversation despite original sender URL; stale key rejected',async()=>{const f=fixture();f.state.tabUrl=url.replace('conversationId=A','conversationId=B');const b=conversation.parseConversation(f.state.tabUrl);assert.equal((await f.send({type:'CONTEXT',key:b.conversationKey})).conversation.conversationKey,b.conversationKey);assert.equal((await f.send({type:'CREATE',key:b.conversationKey,name:'B task'})).created,true);assert.equal(f.state.writes[0].url,f.state.tabUrl);assert.equal((await f.send({type:'CREATE',key:c.conversationKey,name:'stale'})).ok,false);});
test('work queue reads only active status scope and shares TTL',async()=>{const f=fixture({role:'SALE',rows:[{id:'a',url,status:'WAITING_ORDER'}]});assert.equal((await f.send({type:'WORK'})).rows.length,1);assert.equal((await f.send({type:'WORK'})).ok,true);assert.equal(f.taskReads().length,1);assert.equal(f.taskReads()[0].clauses[0].args[2].join(','),'DESIGNING,WAITING_DEPOSIT,WAITING_ORDER');});

test('DESIGNER inherits SALE workspace/status actions; only explicit DESIGNER opens write design clock', async () => {
  for (const role of ['SALE', 'DESIGNER', 'ADMIN']) {
    const row = { id: 'queue-task', url, name: 'Queue task', status: 'DESIGNING', linkClickCount: 0, createdAt: 1 };
    const f = fixture({ role, rows: [row] });
    await f.send({ type: 'WORK' });
    assert.equal(f.state.updates.length, 0, 'Viewing a queue never increments clicks');
    const opened = await f.send({ type: 'OPEN_TASK', id: row.id, expectedStatus: 'DESIGNING' });
    assert.equal(opened.opened, true, role + ': ' + opened.error);
    assert.equal(row.linkClickCount, role === 'DESIGNER' ? 1 : 0);
    assert.equal(row.lastDesignOpenedAt, role === 'DESIGNER' ? f.state.time : undefined);
    const designClock = row.lastDesignOpenedAt;
    for (const status of ['WAITING_DEPOSIT', 'WAITING_ORDER', 'SAPO_ORDERED']) {
      const result = await f.send({ type: 'SET_STATUS', id: row.id, expectedStatus: row.status, status, code: 'SO123' });
      assert.equal(result.changed, true, role + ': ' + result.error);
      assert.equal(row.lastDesignOpenedAt, designClock);
    }
  }
});

test('next task prioritizes unopened oldest then oldest design open and skips current conversation', async () => {
  const u = id => url.replace('conversationId=A', 'conversationId=' + id);
  const rows = [
    { id: 'seen-new', url: u('seen-new'), status: 'DESIGNING', linkClickCount: 2, createdAt: 1, lastDesignOpenedAt: 200 },
    { id: 'fresh-new', url: u('fresh-new'), status: 'DESIGNING', linkClickCount: 0, createdAt: 30 },
    { id: 'seen-old', url: u('seen-old'), status: 'DESIGNING', linkClickCount: 1, createdAt: 1, lastDesignOpenedAt: 10 },
    { id: 'fresh-old', url: u('fresh-old'), status: 'DESIGNING', linkClickCount: 0, createdAt: 20 },
    { id: 'waiting', url: u('waiting'), status: 'WAITING_ORDER', linkClickCount: 0, createdAt: 0 }
  ];
  const f = fixture({ role: 'DESIGNER', rows });
  for (const expected of ['fresh-old', 'fresh-new', 'seen-old', 'seen-new']) {
    const result = await f.send({ type: 'NEXT_TASK' });
    assert.equal(result.opened, true, result.error);
    assert.equal(f.state.navigations.at(-1), u(expected));
  }
  assert.equal(f.state.updates.length, 4);
  assert.equal(rows.find(t => t.id === 'waiting').linkClickCount, 0);
  const sale = fixture({ role: 'SALE', rows });
  assert.equal((await sale.send({ type: 'NEXT_TASK' })).ok, false);
  assert.equal(sale.state.navigations.length, 0);
});

test('stale next-task candidate and permission failures cannot navigate or report success', async () => {
  const target = { id: 'target', url: url.replace('conversationId=A','conversationId=B'), status: 'DESIGNING', linkClickCount: 0, createdAt: 1 };
  const f = fixture({ role: 'DESIGNER', rows: [target], onTxGet: () => { target.status = 'WAITING_ORDER'; } });
  assert.equal((await f.send({ type: 'NEXT_TASK' })).ok, false);
  assert.equal(f.state.updates.length, 0);
  assert.equal(f.state.navigations.length, 0);
  const forbidden = fixture({ role: 'DESIGNER', rows: [{ ...target, status: 'DESIGNING' }], failWrite: true });
  const failure = await forbidden.send({ type: 'NEXT_TASK' });
  assert.equal(failure.operation, 'NEXT_TASK');
  assert.equal(failure.code, 'permission-denied');
  assert.match(failure.error, /mở task tiếp theo/);
  assert.equal(forbidden.state.navigations.length, 0);
});

test('logout waits for pending queue cache writes and leaves no previous account cache', async () => {
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const writing = new Promise(resolve => { entered = resolve; });
  const f = fixture({ role: 'DESIGNER', beforeCacheSet: async () => { entered(); await gate; } });
  const work = f.send({ type: 'WORK' });
  await writing;
  const logout = f.send({ type: 'LOGOUT' }, f.popup);
  release();
  await logout;
  assert.equal((await work).ok, false);
  assert.equal(Object.keys(f.state.storage).length, 0);
});

test('order workflow selects own oldest handoff, survives restart, confirms code and patches shared cache', async () => {
  const rows=[{id:'other',url,status:'WAITING_ORDER',createdByUid:'other',saleWaitingAt:1},
    {id:'newer',url:url.replace('=A','=B'),name:'Newer',status:'WAITING_ORDER',createdByUid:'sale',saleWaitingAt:30},
    {id:'oldest',url,name:'Oldest',status:'WAITING_ORDER',createdByUid:'sale',saleWaitingAt:10,linkClickCount:7,lastDesignOpenedAt:5}];
  const f=fixture({rows});
  await f.send({type:'WORK'});
  assert.equal((await f.send({type:'NEXT_ORDER'})).opened,true);
  const work=await f.send({type:'WORK'});
  assert.equal(work.flow.id,'oldest');
  assert.equal((await f.send({type:'RESUME_FLOW'})).resume,true);
  const restarted=fixture(f.state);
  assert.equal((await restarted.send({type:'RESUME_FLOW'})).flow.id,'oldest');
  assert.equal((await restarted.send({type:'FINISH_ORDER',id:'oldest',key:c.conversationKey,code:'  SO-13  '})).changed,true);
  assert.equal(rows[2].sapoOrderCode,'SO-13');
  assert.equal(rows[2].linkClickCount,7);assert.equal(rows[2].lastDesignOpenedAt,5);
  assert.equal(f.state.claims.oldest,undefined);
  assert.equal((await restarted.send({type:'WORK'})).rows.some(t=>t.id==='oldest'),false);
  assert.equal(f.taskReads().filter(r=>r.clauses).length,1,'successful writes do not reload active queue');
  assert.equal((await restarted.send({type:'NEXT_ORDER'})).opened,true);
  assert.equal((await restarted.send({type:'WORK'})).flow.id,'newer');
});

test('skip releases lease without task writes; reject requires matching task/key and a valid code is required to finish', async()=>{
  const f=fixture({rows:[{id:'order',url,status:'WAITING_ORDER',createdByUid:'sale'}]});
  await f.send({type:'NEXT_ORDER'});
  assert.equal((await f.send({type:'FINISH_ORDER',id:'order',key:c.conversationKey,code:''})).ok,false);
  f.state.tabUrl=url.replace('=A','=B');
  assert.equal((await f.send({type:'REJECT_ORDER',id:'order',key:c.conversationKey})).ok,false);
  assert.equal((await f.send({type:'SKIP_ORDER',id:'order'})).skipped,true);
  assert.equal(f.state.rows[0].status,'WAITING_ORDER');assert.equal(f.state.updates.length,0);
  assert.equal((await f.send({type:'NEXT_ORDER'})).empty,true);
  await f.send({type:'RESET_ORDER'});await f.send({type:'NEXT_ORDER'});
  assert.equal((await f.send({type:'REJECT_ORDER',id:'order',key:c.conversationKey})).changed,true);
  assert.equal(f.state.rows[0].status,'NO_ORDER');
});

test('lease excludes other PCs and tabs including same UID; expiry takeover blocks old confirmation', async()=>{
  const rows=[{id:'one',url,status:'WAITING_ORDER',createdByUid:'sale'}];
  const f=fixture({rows});await f.send({type:'NEXT_ORDER'});
  const other=fixture({...f.state,storage:{}});
  assert.equal((await other.send({type:'NEXT_ORDER'})).empty,true);
  assert.equal((await f.send({type:'NEXT_ORDER',tabId:2},f.popup)).empty,true);
  other.state.time+=5*60000+1;
  assert.equal((await other.send({type:'NEXT_ORDER'})).opened,true);
  assert.equal((await f.send({type:'FINISH_ORDER',id:'one',key:c.conversationKey,code:'WRONG'})).ok,false);
  assert.equal(rows[0].status,'WAITING_ORDER');
});

test('DESIGNER support order mode inherits SALE without design statistics or forced own scope',async()=>{
  const f=fixture({role:'DESIGNER',rows:[{id:'support',url,status:'WAITING_ORDER',createdByUid:'other',linkClickCount:3,lastDesignOpenedAt:2}]});
  assert.equal((await f.send({type:'NEXT_ORDER',scope:'mine'})).empty,true);
  assert.equal((await f.send({type:'NEXT_ORDER',scope:'all'})).opened,true);
  assert.equal((await f.send({type:'SET_STATUS',id:'support',expectedStatus:'WAITING_ORDER',status:'NO_ORDER'})).ok,false,'generic changes cannot bypass lease');
  assert.equal((await f.send({type:'FINISH_ORDER',id:'support',key:c.conversationKey,code:'SUPPORT'})).changed,true);
  assert.equal(f.state.rows[0].linkClickCount,3);assert.equal(f.state.rows[0].lastDesignOpenedAt,2);
  const d=fixture({role:'DESIGNER',rows:[{id:'design',url,status:'DESIGNING',linkClickCount:0}]});
  assert.equal((await d.send({type:'OPEN_TASK',id:'design',expectedStatus:'DESIGNING',purpose:'order'})).opened,true);
  assert.equal(d.state.updates.length,0);
});

test('conversation changes during order transaction cannot save code on the old task',async()=>{
  const f=fixture({rows:[{id:'order',url,status:'WAITING_ORDER',createdByUid:'sale'}]});
  await f.send({type:'NEXT_ORDER'});
  f.state.onTxGet=async ref=>{if(ref.collection==='tasks')f.state.tabUrl=url.replace('=A','=B');};
  assert.equal((await f.send({type:'FINISH_ORDER',id:'order',key:c.conversationKey,code:'STALE'})).ok,false);
  assert.equal(f.state.rows[0].status,'WAITING_ORDER');assert.equal(f.state.rows[0].sapoOrderCode,undefined);
});

test('expired order reservation requires explicit renewal and does not clear entered order task',async()=>{
 const f=fixture({rows:[{id:'order',url,status:'WAITING_ORDER',createdByUid:'sale'}]});
 await f.send({type:'NEXT_ORDER'});f.state.time+=300001;
 assert.equal((await f.send({type:'FINISH_ORDER',id:'order',key:c.conversationKey,code:'SO-LATE'})).ok,false);
 assert.equal((await f.send({type:'RENEW_ORDER',id:'order'})).renewed,true);
 assert.equal((await f.send({type:'WORK'})).flow.id,'order');
 assert.equal((await f.send({type:'FINISH_ORDER',id:'order',key:c.conversationKey,code:'SO-LATE'})).changed,true);
});

test('patched queue uses authoritative server design clock rather than local clock approximation',async()=>{
 const f=fixture({role:'DESIGNER',serverTime:1234,rows:[{id:'design',url,status:'DESIGNING',createdAt:1,linkClickCount:0}]});
 await f.send({type:'WORK'});
 assert.equal((await f.send({type:'OPEN_TASK',id:'design',expectedStatus:'DESIGNING'})).opened,true);
 assert.equal((await f.send({type:'WORK'})).rows[0].lastDesignOpenedAt,1234);
 f.state.tabUrl=url.replace('=A','=B');
 assert.equal((await f.send({type:'NEXT_TASK'})).opened,true);
 assert.equal(f.state.rows[0].linkClickCount,2);
 assert.equal(f.taskReads().filter(r=>r.clauses).length,1);
});

test('direct order starts on current conversation without navigation or design click, for all active statuses',async()=>{
 for(const status of ['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER']){
  const row={id:'current',url,name:'Current',status,createdByUid:'sale',linkClickCount:2,lastDesignOpenedAt:5};
  const f=fixture({rows:[row,{id:'older',url:url.replace('=A','=B'),status:'WAITING_ORDER',createdByUid:'sale',saleWaitingAt:1}]});
  const started=await f.send({type:'START_CURRENT_ORDER',id:'current',key:c.conversationKey,expectedStatus:status});
  assert.equal(started.opened,true,started.error);assert.equal(f.state.navigations.length,0);
  assert.equal(f.state.updates.length,0);assert.ok(f.state.claims.current);
  assert.equal((await f.send({type:'WORK'})).flow.id,'current');
  assert.equal((await f.send({type:'FINISH_ORDER',id:'current',key:c.conversationKey,code:'SO-DIRECT'})).changed,true);
  assert.equal(row.sapoOrderCode,'SO-DIRECT');assert.equal(row.status,'SAPO_ORDERED');assert.equal(row.linkClickCount,2);assert.equal(row.lastDesignOpenedAt,5);
  assert.equal(f.state.claims.current,undefined);
 }
});
test('direct order rejects wrong key, stale status, other SALE owner and existing lease; DESIGNER can support',async()=>{
 const row={id:'one',url,name:'One',status:'WAITING_DEPOSIT',createdByUid:'other'};
 const f=fixture({rows:[row]});
 const msg={type:'START_CURRENT_ORDER',id:'one',key:c.conversationKey,expectedStatus:row.status};
 assert.equal((await f.send(msg)).ok,false);
 const d=fixture({role:'DESIGNER',rows:[row]});
 assert.equal((await d.send({...msg,key:'wrong'})).ok,false);
 assert.equal((await d.send({...msg,expectedStatus:'DESIGNING'})).ok,false);
 assert.equal((await d.send({...msg,scope:'all'})).opened,true);
 const rival=fixture({...d.state,storage:{}});
 assert.equal((await rival.send(msg)).ok,false);
 assert.equal((await d.send({type:'SKIP_ORDER',id:'one'})).skipped,true);
 assert.equal(row.status,'WAITING_DEPOSIT');assert.equal(d.state.claims.one,undefined);
});
test('direct order rechecks live conversation before acquiring lease',async()=>{
 const f=fixture({rows:[{id:'one',url,status:'DESIGNING',createdByUid:'sale'}]});
 f.state.onTxGet=async ref=>{if(ref.collection==='tasks')f.state.tabUrl=url.replace('=A','=B');};
 assert.equal((await f.send({type:'START_CURRENT_ORDER',id:'one',key:c.conversationKey,expectedStatus:'DESIGNING'})).ok,false);
 assert.equal(f.state.claims.one,undefined);
});

test('quick status is bound to current conversation; SALE only rejects own task, DESIGNER can hand off',async()=>{
 const row={id:'a',url,status:'DESIGNING',createdByUid:'sale'};
 const f=fixture({rows:[row]});const msg={type:'SET_STATUS',id:'a',key:c.conversationKey,expectedStatus:'DESIGNING',quick:true};
 assert.equal((await f.send({...msg,status:'WAITING_DEPOSIT'})).ok,false);
 assert.equal((await f.send({...msg,key:undefined,status:'NO_ORDER'})).ok,false);
 assert.equal((await f.send({...msg,key:'wrong',status:'NO_ORDER'})).ok,false);
 assert.equal((await f.send({...msg,status:'NO_ORDER'})).changed,true);
 const d=fixture({role:'DESIGNER',rows:[{...row,status:'DESIGNING'}]});
 assert.equal((await d.send({...msg,status:'WAITING_DEPOSIT'})).changed,true);
 const other=fixture({rows:[{...row,status:'DESIGNING',createdByUid:'other'}]});
 assert.equal((await other.send({...msg,status:'NO_ORDER'})).ok,false);
 assert.equal((await other.send({...msg,status:'NO_ORDER',scope:'all'})).changed,true);
});

test('SALE all scope supports another creator without more queue reads; mine scope stays own-only',async()=>{
 const rows=[{id:'other',url,name:'Other sale',status:'WAITING_ORDER',createdByUid:'other',saleWaitingAt:1,linkClickCount:2,lastDesignOpenedAt:12},
 {id:'own',url,name:'Own sale',status:'WAITING_ORDER',createdByUid:'sale',saleWaitingAt:2}];
 const f=fixture({rows});
 await f.send({type:'WORK'});
 assert.equal((await f.send({type:'NEXT_ORDER',scope:'mine'})).opened,true);
 assert.equal((await f.send({type:'WORK'})).flow.id,'own');
 await f.send({type:'SKIP_ORDER',id:'own'});
 assert.equal((await f.send({type:'NEXT_ORDER',scope:'all'})).opened,true);
 assert.equal((await f.send({type:'WORK'})).flow.id,'other');
 assert.equal((await f.send({type:'RENEW_ORDER',id:'other'})).renewed,true);
 assert.equal((await f.send({type:'FINISH_ORDER',id:'other',key:c.conversationKey,code:'SO-SUPPORT'})).changed,true);
 assert.equal(rows[0].createdByUid,'other');assert.equal(rows[0].sapoOrderCode,'SO-SUPPORT');
 assert.equal(rows[0].linkClickCount,2);assert.equal(rows[0].lastDesignOpenedAt,12);
 assert.equal(f.taskReads().filter(q=>q.clauses).length,1,'mine/all filtering and support reuse same queue');
});

test('SALE direct support requires explicit all scope and keeps task/key/lease validation',async()=>{
 for(const status of ['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER']){
  const f=fixture({rows:[{id:'support',url,status,createdByUid:'other',linkClickCount:2,lastDesignOpenedAt:12}]});
  const start={type:'START_CURRENT_ORDER',id:'support',key:c.conversationKey,expectedStatus:status};
  assert.equal((await f.send({...start,scope:'mine'})).ok,false);
  assert.equal((await f.send({...start,scope:'all'})).opened,true);
  const rival=fixture({...f.state,storage:{}});
  assert.equal((await rival.send({...start,scope:'all'})).ok,false);
  assert.equal((await f.send({type:'FINISH_ORDER',id:'support',key:'wrong',code:'BAD'})).ok,false);
  assert.equal((await f.send({type:'FINISH_ORDER',id:'support',key:c.conversationKey,code:'SO-DIRECT-OTHER'})).changed,true);
  assert.equal(f.state.rows[0].createdByUid,'other');assert.equal(f.state.rows[0].linkClickCount,2);
 }
});

test('deposit checks advance without task writes and do not cycle before reset',async()=>{
 const rows=['a','b'].map((id,i)=>({id,url,name:id,status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:i+1}));
 const f=fixture({rows});
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).opened,true);
 assert.equal((await f.send({type:'WORK'})).flow.id,'a');
 assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'a',key:'wrong',received:false})).ok,false);
 assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'a',key:c.conversationKey,received:false})).opened,true);
 assert.equal((await f.send({type:'WORK'})).flow.id,'b');
 assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'b',key:c.conversationKey,received:false})).empty,true);
 assert.equal(f.state.updates.length,0);assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).empty,true);
 assert.equal((await f.send({type:'RESET_DEPOSIT',scope:'mine'})).reset,true);
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).opened,true);
});
test('deposit confirmation changes only the selected task to WAITING_ORDER',async()=>{
 const f=fixture({rows:[{id:'a',url,name:'a',status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:1},{id:'b',url,name:'b',status:'WAITING_DEPOSIT',createdByUid:'other',saleWaitingAt:2}]});
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).opened,true);
 assert.equal((await f.send({type:'NEXT_ORDER',scope:'mine'})).ok,false);
 assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'a',key:c.conversationKey,received:true})).changed,true);
 assert.equal(f.state.rows[0].status,'WAITING_ORDER');assert.equal(f.state.rows[1].status,'WAITING_DEPOSIT');
});

test('deposit tabs select distinct tasks, reject reset while another tab is active and release closed tabs',async()=>{
 const rows=['a','b'].map((id,i)=>({id,url,name:id,status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:i+1}));
 const f=fixture({rows});
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'all',tabId:1},f.popup)).opened,true);
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'all',tabId:3},f.popup)).opened,true);
 assert.equal(f.state.storage['quickTask:flow:sale:1'].id,'a');
 assert.equal(f.state.storage['quickTask:flow:sale:3'].id,'b');
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'all',tabId:4},f.popup)).reserved,true);
 assert.equal((await f.send({type:'RESET_DEPOSIT',scope:'all',tabId:4},f.popup)).ok,false);
 f.state.closedTabs=[1];
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'all',tabId:4},f.popup)).opened,true);
 assert.equal(f.state.storage['quickTask:flow:sale:1'],undefined);
 assert.equal(f.state.storage['quickTask:flow:sale:4'].id,'a');
 assert.equal(f.state.updates.length,0);
});

test('deposit cross-shop navigation transfers flow and never confirms a different shop with the same conversation ID',async()=>{
 const other=url.replace('tui-giay-banh-mi-ha-noi.mysapo.net','another-shop.mysapo.net');
 const f=fixture({tabUrls:{1:url},rows:[{id:'a',url:other,status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:1}]});
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).opened,true);
 assert.equal(f.state.storage['quickTask:flow:sale:1'].id,null);
 assert.equal(f.state.storage['quickTask:flow:sale:2'].id,'a');
 const key=conversation.parseConversation(other).conversationKey;
 assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'a',key,received:true})).ok,false);
 f.state.tabUrls[2]=other;
 assert.equal((await f.send({type:'CHECK_DEPOSIT',tabId:2,id:'a',key,received:true},f.popup)).changed,true);
});

test('deposit history persists across worker restart and logout, isolated by UID with no extra queue queries',async()=>{
 const rows=[{id:'a',url,status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:1}];
 const f=fixture({rows});
 await f.send({type:'NEXT_DEPOSIT',scope:'all'});
 const restarted=fixture(f.state);
 assert.equal((await restarted.send({type:'WORK'})).flow.id,'a');
 assert.equal((await restarted.send({type:'CHECK_DEPOSIT',id:'a',key:c.conversationKey,received:false})).empty,true);
 const queries=restarted.state.reads.filter(r=>r.clauses).length;
 await restarted.send({type:'WORK'});
 assert.equal(restarted.state.reads.filter(r=>r.clauses).length,queries);
 await restarted.send({type:'LOGOUT'},restarted.popup);
 await restarted.send({type:'LOGIN',username:'other',password:'ok'},restarted.popup);
 assert.equal((await restarted.send({type:'WORK'})).depositChecks.length,0);
 assert.equal((await restarted.send({type:'NEXT_DEPOSIT',scope:'all',uid:'sale'})).ok,false);
 await restarted.send({type:'LOGOUT'},restarted.popup);
 await restarted.send({type:'LOGIN',username:'sale',password:'ok'},restarted.popup);
 assert.equal((await restarted.send({type:'NEXT_DEPOSIT',scope:'all'})).empty,true);
});

test('deposit revalidates waiting revision, conversation, account and order lease before writing',async()=>{
 for(const change of ['waiting','conversation','account','lease']){
  const f=fixture({rows:[{id:'a',url,status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:1}]});
  await f.send({type:'NEXT_DEPOSIT',scope:'mine'});
  f.state.onTxGet=async()=>{
   if(change==='waiting')f.state.rows[0].saleWaitingAt=2;
   if(change==='conversation')f.state.tabUrl=url.replace('conversationId=A','conversationId=B');
   if(change==='account')f.state.auth.currentUser={uid:'other'};
   if(change==='lease')f.state.claims.a={uid:'other',token:'held',expiresAt:999999};
  };
  assert.equal((await f.send({type:'CHECK_DEPOSIT',id:'a',key:c.conversationKey,received:true})).ok,false,change);
  assert.equal(f.state.updates.length,0,change);
 }
});

test('logging back into the same UID during cross-shop navigation cannot revive an old deposit flow',async()=>{
 const f=fixture({rows:[{id:'a',url:url.replace('tui-giay-banh-mi-ha-noi','other-shop'),status:'WAITING_DEPOSIT',createdByUid:'sale',saleWaitingAt:1}]});
 f.state.onCreateTab=async()=>{
  await f.send({type:'LOGOUT'},f.popup);
  await f.send({type:'LOGIN',username:'sale',password:'ok'},f.popup);
 };
 assert.equal((await f.send({type:'NEXT_DEPOSIT',scope:'mine'})).ok,false);
 assert.equal(f.state.storage['quickTask:flow:sale:2'],undefined);
 assert.deepEqual(f.state.navigations,['about:blank']);
});
