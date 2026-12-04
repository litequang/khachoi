import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import * as conversation from '../src/lib/conversation.mjs';
import * as workQueue from '../src/lib/workQueue.mjs';

const url = 'https://tui-giay-banh-mi-ha-noi.mysapo.net/admin/apps/social-channel/social/all?conversationId=A';
const c = conversation.parseConversation(url);
const source = (await readFile(new URL('./worker.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\r?\n/gm, '').replaceAll('import.meta.env', 'env');

function fixture(shared = {}) {
  const state = Object.assign({ time: 1000, auth: { currentUser: { uid: 'sale' }, authStateReady: async () => {} }, storage: {}, reads: [], writes: [], tabUrl: url, failCache: false, role: 'SALE', active: true, ready: true }, shared);
  let listener;
  const sender = { id: 'ext', url, frameId: 0, tab: { id: 1 } };
  const storage = {
    async get(key) { if (state.failCache) throw new Error('cache unavailable'); return key === null ? {...state.storage} : {[key]: state.storage[key]}; },
    async set(value) { if (state.failCache) throw new Error('cache unavailable'); Object.assign(state.storage, value); },
    async remove(keys) { for (const key of keys) delete state.storage[key]; }
  };
  vm.runInNewContext(source, {
    ...conversation, ...workQueue, URL, env: {}, Date: class extends Date { static now() { return state.time; } },
    initializeApp: () => ({}), initializeAuth: () => state.auth, indexedDBLocalPersistence: {}, getFirestore: () => ({}),
    doc: (_, collection, id) => ({ collection, id }), collection: (_, name) => name,
    where: (...args) => ({ type: 'where', args }), orderBy: (...args) => ({ type: 'order', args }),
    documentId: () => '__name__', limit: n => ({ type: 'limit', n }), startAfter: (...args) => ({ type: 'cursor', args }),
    query: (collection, ...clauses) => ({ collection, clauses }), serverTimestamp: () => 'server-time',
    async getDoc(ref) { state.reads.push(ref); return { data: () => ref.collection === 'users' ? { role: state.role, active: state.active, displayName: 'Sale' } : { complete: state.ready } }; },
    async getDocs(q) {
      state.reads.push(q);
      assert.ok(q.clauses.some(x => x.type === 'where' && (x.args[0] === 'conversationKey' || (x.args[0] === 'status' && x.args[1] === 'in' && x.args[2].every(s=>workQueue.ACTIVE_STATUSES.includes(s)))),'Every query must scope conversation or active workflow');
      if (state.delay) await state.delay;
      const rows = state.rows || [{ id: 'old', url:state.tabUrl, name: 'In tem', status: 'DESIGNING', conversationSortMs: 10 }];
      const docs = rows.map(row => ({ id: row.id, data: () => row }));
      return { docs, size: docs.length };
    },
    async addDoc(_, data) { state.writes.push(data); return { id: 'new' }; },
    async signInWithEmailAndPassword(_, email, password) { if (password === 'wrong') throw new Error('wrong password'); state.auth.currentUser = { uid: email.split('@')[0] }; },
    async signOut() { state.auth.currentUser = null; },
    chrome: {
      runtime: { id: 'ext', getURL: path => 'chrome-extension://ext/' + path, onMessage: { addListener: fn => { listener = fn; } } },
      storage: { session: storage, local: { set: async () => {} } },
      tabs: { get: async () => ({ id: 1, url: state.tabUrl }), query: async () => [{ id: 1, url: state.tabUrl }], create: async () => {} }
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
