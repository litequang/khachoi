import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { preview } from 'vite';

test('production web bundle loads login and protects admin routes without a session', { timeout: 30000 }, async () => {
  const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0, open: false } });
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => route.abort());
    const { port } = server.httpServer.address();
    await page.goto(`http://127.0.0.1:${port}/users`);
    await page.waitForURL('**/login');
    await page.getByLabel('Tài khoản', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Mật khẩu', { exact: true }).getAttribute('type'), 'password');
    assert.equal(await page.getByRole('button', { name: 'Đăng nhập', exact: true }).count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.httpServer.close(resolve));
  }
});

test('built MV3 worker starts, authenticates, queries exact conversation and creates via popup', { timeout: 45000 }, async () => {
  const extensionPath = resolve('extension-dist');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`,
      // No external network in this smoke test, even if a mock is missing.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).hostname;
    await worker.evaluate(() => {
      globalThis.__calls = [];
      globalThis.__role = 'SALE';
      const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
      const jwt = () => {
        const encode = x => btoa(JSON.stringify(x)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
        return encode({ alg: 'none' }) + '.' + encode({ sub: 'demo-sale', user_id: 'demo-sale', aud: 'demo', iss: 'demo', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }) + '.fake';
      };
      globalThis.fetch = async (input, options) => {
        const requestUrl = new URL(typeof input === 'string' ? input : input.url);
        const body = JSON.parse(options?.body || '{}');
        __calls.push({ path: requestUrl.pathname, body });
        if (!requestUrl.hostname.endsWith('.googleapis.com')) throw new Error('External fetch blocked');
        if (requestUrl.pathname.includes('accounts:signInWithPassword')) {
          return json({ localId: 'demo-sale', email: 'sale@task.local', idToken: jwt(), refreshToken: 'fake', expiresIn: '3600', registered: true });
        }
        if (requestUrl.pathname.includes('accounts:lookup')) return json({ users: [{ localId: 'demo-sale', email: 'sale@task.local', emailVerified: true, providerUserInfo: [] }] });
        if (requestUrl.pathname.endsWith(':batchGet')) {
          const name = body.documents[0];
          const fields = name.includes('/users/') ? { active: { booleanValue: true }, role: { stringValue: __role }, displayName: { stringValue: 'Smoke SALE' } } : { complete: { booleanValue: true } };
          return json([{ found: { name, fields, createTime: '2026-01-01T00:00:00Z', updateTime: '2026-01-01T00:00:00Z' }, readTime: '2026-01-01T00:00:00Z' }]);
        }
        if (requestUrl.pathname.endsWith(':runQuery')) return json([{ readTime: '2026-01-01T00:00:00Z' }]);
        if (requestUrl.pathname.endsWith(':commit')) return json({ writeResults: body.writes.map(() => ({ updateTime: '2026-01-01T00:00:00Z', transformResults: [{ timestampValue: '2026-01-01T00:00:00Z' }, { timestampValue: '2026-01-01T00:00:00Z' }] })), commitTime: '2026-01-01T00:00:00Z' });
        throw new Error('Unexpected Firebase request: ' + requestUrl.pathname);
      };
    });
    const popup = await context.newPage();
    const errors = [];
    popup.on('pageerror', error => errors.push(error.message));
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.locator('#username').fill('sale');
    await popup.locator('#password').fill('test-only-password');
    await popup.locator('#login button').click();
    await popup.waitForFunction(() => document.getElementById('who').textContent.includes('Smoke SALE'));
    assert.equal(await popup.locator('#password').inputValue(), '');

    await context.route('https://in-dongduong.mysapogo.com/**', route => route.fulfill({ contentType: 'text/html', body: '<html><body>Local Sapo fixture</body></html>' }));
    const sapo = await context.newPage();
    await sapo.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=smoke');
    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://in-dongduong.mysapogo.com/*' }))[0].id);
    const send = message => popup.evaluate(message => chrome.runtime.sendMessage(message), { ...message, tabId });
    const first = await send({ type: 'CONTEXT' });
    assert.equal(first.ok, true, first.error);
    assert.equal(first.user.role, 'SALE');
    assert.equal(first.conversation.conversationId, 'smoke');
    await send({ type: 'CONTEXT' });
    let calls = await worker.evaluate(() => __calls);
    assert.equal(calls.filter(x => x.path.endsWith(':runQuery')).length, 1, 'Repeated popup uses the session cache');
    const result = await send({ type: 'CREATE', key: first.conversation.conversationKey, name: 'Internal smoke task' });
    assert.equal(result.created, true, result.error);
    calls = await worker.evaluate(() => __calls);
    const write = calls.find(x => x.path.endsWith(':commit')).body.writes[0].update.fields;
    assert.equal(write.createdByUid.stringValue, 'demo-sale');
    assert.equal(write.creationOrigin.stringValue, 'EXTENSION');
    assert.equal(write.status.stringValue, 'DESIGNING');
    assert.equal(write.conversationKey.stringValue, first.conversation.conversationKey);
    assert.equal((await send({ type: 'BADGE' })).count, 1);
    await send({ type: 'LOGOUT' });
    assert.equal((await send({ type: 'BADGE' })).count, null);
    assert.deepEqual(errors, []);
    console.log('Chromium MV3: popup login, IndexedDB auth, cache, query, create and logout passed with mocked Firebase; external DNS blocked.');
  } finally { await context.close(); }
});
