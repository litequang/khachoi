import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';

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

test('floating button has an icon, opens accessibly and stays inside the viewport after drag/resize', { timeout: 30000 }, async () => {
  const browser = await chromium.launch({ channel: 'chromium', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
    await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<html><head><style>body{margin:0;background:#f8fafc;font-family:Georgia,serif}</style></head><body></body></html>' }));
    await page.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=ui');
    await page.evaluate(() => {
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function(options) { const root = attach.call(this, options); globalThis.__floatingRoot = root; return root; };
      globalThis.__uiCalls = [];
      const listeners = [];
      let settings = { autoClose: false };
      globalThis.__uiMessages = [];
      globalThis.chrome = {
        storage: {
          local: { get: async () => ({ settings }), set: async value => { settings = value.settings; for (const fn of listeners) fn({ settings: { newValue: settings } }, 'local'); } },
          onChanged: { addListener: fn => listeners.push(fn) }
        },
        runtime: { sendMessage: async message => {
          __uiCalls.push(message.type);
          __uiMessages.push(message);
          const id = new URL(location.href).searchParams.get('conversationId');
          const conversation = id ? { conversationId: id, conversationKey: 'in-dongduong.mysapogo.com:' + id, tenant: 'in-dongduong.mysapogo.com' } : null;
          return { ok: true, created: message.type === 'CREATE', conversation, user: { uid: 'ui-user', name: 'Thiết kế', role: 'DESIGNER' }, count: 3, expiresAt: Date.now() + 60000,
            rows: Array.from({ length: 3 }, (_, i) => ({ id: id + '-' + i, name: 'Task ' + id + ' ' + i, url: location.href, status: 'DESIGNING' })) };
        } }
      };
    });
    await page.addScriptTag({ path: resolve('extension-dist/content.js') });
    await page.waitForFunction(() => __floatingRoot.getElementById('count').textContent === '3');
    const details = await page.evaluate(() => {
      const button = __floatingRoot.getElementById('toggle');
      const rect = button.getBoundingClientRect();
      return { icon: button.querySelectorAll('svg').length, font: getComputedStyle(button).fontFamily, background: getComputedStyle(button).backgroundImage, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    });
    assert.equal(details.icon, 1);
    assert.ok(details.font.includes('system-ui'));
    assert.ok(details.background.includes('linear-gradient'));
    if (process.env.KHACHOI_SCREENSHOT_DIR) {
      await mkdir(process.env.KHACHOI_SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: resolve(process.env.KHACHOI_SCREENSHOT_DIR, 'floating-button-v1.1.1.png'), clip: { x: details.x - 20, y: details.y - 20, width: details.width + 38, height: details.height + 40 }, scale: 'css' });
    }
    await page.mouse.click(details.x + details.width / 2, details.y + details.height / 2);
    await page.waitForFunction(() => !__floatingRoot.getElementById('panel').hidden);
    assert.equal(await page.evaluate(() => __floatingRoot.getElementById('toggle').getAttribute('aria-expanded')), 'true');
    for (const id of ['spa-b', 'spa-c', 'spa-d']) {
      await page.evaluate(id => history.pushState(null, '', '?conversationId=' + id), id);
      await page.waitForFunction(id => __floatingRoot.getElementById('rows').textContent.includes('Task ' + id), id);
      assert.equal(await page.evaluate(() => __floatingRoot.getElementById('form').hidden), false);
    }
    assert.equal(await page.evaluate(() => __uiCalls.filter(type => type === 'WORK').length), 1, 'SPA switching must not requery the global queue');
    await page.evaluate(() => {
      __floatingRoot.getElementById('name').value = 'Stale draft';
      history.pushState(null, '', '?conversationId=spa-final');
      __floatingRoot.getElementById('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.equal(await page.evaluate(() => __uiCalls.filter(type => type === 'CREATE').length), 0);
    await page.waitForFunction(() => __floatingRoot.getElementById('rows').textContent.includes('Task spa-final'));
    await page.evaluate(() => {
      __floatingRoot.getElementById('name').value = 'Fresh draft';
      __floatingRoot.getElementById('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => __floatingRoot.getElementById('msg').textContent.includes('Đã tạo task'));
    assert.equal(await page.evaluate(() => __uiMessages.findLast(m => m.type === 'CREATE').key), 'in-dongduong.mysapogo.com:spa-final');
    const readsBeforeDrag = await page.evaluate(() => __uiCalls.filter(type => type === 'CONTEXT').length);
    await page.evaluate(() => __floatingRoot.getElementById('close').click());
    assert.equal(await page.evaluate(() => __floatingRoot.getElementById('toggle').getAttribute('aria-expanded')), 'false');
    await page.mouse.move(details.x + 20, details.y + 20);
    await page.mouse.down();
    await page.mouse.move(639, 399, { steps: 8 });
    await page.mouse.up();
    await page.setViewportSize({ width: 320, height: 480 });
    await page.waitForFunction(() => { const r = __floatingRoot.getElementById('toggle').getBoundingClientRect(); return r.left >= 8 && r.right <= 312 && r.top >= 8 && r.bottom <= 472; });
    assert.equal(await page.evaluate(() => __uiCalls.filter(type => type === 'CONTEXT').length), readsBeforeDrag);
    assert.equal(await page.evaluate(() => __floatingRoot.getElementById('panel').hidden), true);
  } finally { await browser.close(); }
});

for (const role of ['SALE', 'ADMIN', 'DESIGNER']) test(`built MV3 allows ${role} login, conversation queries and task creation`, { timeout: 45000 }, async () => {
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
    await worker.evaluate(role => {
      globalThis.__calls = [];
      globalThis.__role = role;
      globalThis.__taskDocs = {};
      const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
      const jwt = () => {
        const encode = x => btoa(JSON.stringify(x)).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
        return encode({ alg: 'none' }) + '.' + encode({ sub: 'demo-user', user_id: 'demo-user', aud: 'demo', iss: 'demo', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }) + '.fake';
      };
      globalThis.fetch = async (input, options) => {
        const requestUrl = new URL(typeof input === 'string' ? input : input.url);
        const body = JSON.parse(options?.body || '{}');
        __calls.push({ path: requestUrl.pathname, body });
        if (!requestUrl.hostname.endsWith('.googleapis.com')) throw new Error('External fetch blocked');
        if (requestUrl.pathname.includes('accounts:signInWithPassword')) {
          return json({ localId: 'demo-user', email: __role.toLowerCase() + '@task.local', idToken: jwt(), refreshToken: 'fake', expiresIn: '3600', registered: true });
        }
        if (requestUrl.pathname.includes('accounts:lookup')) return json({ users: [{ localId: 'demo-user', email: __role.toLowerCase() + '@task.local', emailVerified: true, providerUserInfo: [] }] });
        if (requestUrl.pathname.endsWith(':batchGet')) {
          const name = body.documents[0];
          if (name.includes('/tasks/')) return json(__taskDocs[name] ? [{ found: __taskDocs[name], readTime: '2026-01-01T00:00:00Z' }] : [{ missing: name, readTime: '2026-01-01T00:00:00Z' }]);
          const fields = name.includes('/users/') ? { active: { booleanValue: true }, role: { stringValue: __role }, displayName: { stringValue: 'Smoke ' + __role } } : { complete: { booleanValue: true } };
          return json([{ found: { name, fields, createTime: '2026-01-01T00:00:00Z', updateTime: '2026-01-01T00:00:00Z' }, readTime: '2026-01-01T00:00:00Z' }]);
        }
        if (requestUrl.pathname.endsWith(':beginTransaction')) return json({ transaction: 'dGVzdA==' });
        if (requestUrl.pathname.endsWith(':runQuery')) {
          const matches = (document, where) => {
            if (where.compositeFilter) return where.compositeFilter.filters.every(f => matches(document, f));
            const f = where.fieldFilter, value = document.fields[f.field.fieldPath];
            if (f.op === 'EQUAL') return JSON.stringify(value) === JSON.stringify(f.value);
            if (f.op === 'IN') return f.value.arrayValue.values.some(v => JSON.stringify(v) === JSON.stringify(value));
            throw Error('Unexpected query filter');
          };
          if (!body.structuredQuery.where) throw Error('Unscoped task query forbidden');
          const rows = Object.values(__taskDocs).filter(d => matches(d, body.structuredQuery.where));
          return json(rows.length ? rows.map(document => ({ document, readTime: '2026-01-01T00:00:00Z' })) : [{ readTime: '2026-01-01T00:00:00Z' }]);
        }
        if (requestUrl.pathname.endsWith(':commit')) return json({ writeResults: body.writes.map(write => {
          const document = { name: write.update.name, fields: { ...__taskDocs[write.update.name]?.fields, ...write.update.fields }, createTime: '2026-01-01T00:00:00Z', updateTime: '2026-01-01T00:00:00Z' };
          const transformResults = (write.updateTransforms || []).map(transform => {
            const value = transform.increment ? { integerValue: String(Number(document.fields[transform.fieldPath]?.integerValue || 0) + Number(transform.increment.integerValue)) } : { timestampValue: '2026-01-01T00:00:00Z' };
            document.fields[transform.fieldPath] = value;
            return value;
          });
          __taskDocs[document.name] = document;
          return { updateTime: document.updateTime, transformResults };
        }), commitTime: '2026-01-01T00:00:00Z' });
        throw new Error('Unexpected Firebase request: ' + requestUrl.pathname);
      };
    }, role);
    const popup = await context.newPage();
    const errors = [];
    popup.on('pageerror', error => errors.push(error.message));
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await popup.locator('#username').fill(role.toLowerCase());
    await popup.locator('#password').fill('test-only-password');
    await popup.locator('#login button').click();
    await popup.waitForFunction(role => document.getElementById('who').textContent.includes('Smoke ' + role), role);
    assert.equal(await popup.locator('#password').inputValue(), '');

    await context.route('https://in-dongduong.mysapogo.com/**', route => route.fulfill({ contentType: 'text/html', body: '<html><body>Local Sapo fixture</body></html>' }));
    const sapo = await context.newPage();
    await sapo.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=smoke');
    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://in-dongduong.mysapogo.com/*' }))[0].id);
    const send = message => popup.evaluate(message => chrome.runtime.sendMessage(message), { ...message, tabId });
    const first = await send({ type: 'CONTEXT' });
    assert.equal(first.ok, true, first.error);
    assert.equal(first.user.role, role);
    assert.equal(first.conversation.conversationId, 'smoke');
    await send({ type: 'CONTEXT' });
    let calls = await worker.evaluate(() => __calls);
    assert.equal(calls.filter(x => x.path.endsWith(':runQuery') && JSON.stringify(x.body.structuredQuery.where).includes('conversationKey')).length, 1, 'Repeated conversation requests use the session cache');
    assert.equal(calls.filter(x => x.path.endsWith(':runQuery')).length, 2, 'One active workspace query plus one conversation query');
    const result = await send({ type: 'CREATE', key: first.conversation.conversationKey, name: 'Internal smoke task' });
    assert.equal(result.created, true, result.error);
    calls = await worker.evaluate(() => __calls);
    const write = calls.find(x => x.path.endsWith(':commit')).body.writes[0].update.fields;
    assert.equal(write.createdByUid.stringValue, 'demo-user');
    assert.equal(write.creationOrigin.stringValue, 'EXTENSION');
    assert.equal(write.status.stringValue, 'DESIGNING');
    assert.equal(write.conversationKey.stringValue, first.conversation.conversationKey);
    assert.equal((await send({ type: 'BADGE' })).count, 1);
    const createdId = result.rows[0].id;
    const opened = await send({ type: 'OPEN_TASK', id: createdId, expectedStatus: 'DESIGNING' });
    assert.equal(opened.opened, true, opened.error);
    await worker.evaluate(() => {
      const created = Object.values(__taskDocs)[0];
      const name = created.name.replace(/\/tasks\/[^/]+$/, '/tasks/priority-target');
      __taskDocs[name] = { ...created, name, fields: { ...created.fields, name: { stringValue: 'Priority target' }, url: { stringValue: 'https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=next' }, conversationKey: { stringValue: 'in-dongduong.mysapogo.com:next' }, linkClickCount: { integerValue: '0' }, createdAt: { timestampValue: '2020-01-01T00:00:00Z' } } };
    });
    const next = await send({ type: 'NEXT_TASK' });
    assert.equal(next.opened === true, role !== 'SALE', next.error);
    if (role !== 'SALE') await sapo.waitForURL('**/all?conversationId=next');
    const id = role === 'SALE' ? createdId : 'priority-target';
    const key = role === 'SALE' ? first.conversation.conversationKey : 'in-dongduong.mysapogo.com:next';
    const beforeStatus = await worker.evaluate(id => Object.values(__taskDocs).find(d => d.name.endsWith('/tasks/' + id)).fields, id);
    assert.equal(Number(beforeStatus.linkClickCount.integerValue), role === 'DESIGNER' ? 1 : 0);
    let expectedStatus = 'DESIGNING';
    for (const status of ['WAITING_DEPOSIT', 'WAITING_ORDER', 'SAPO_ORDERED']) {
      const changed = await send({ type: 'SET_STATUS', id, expectedStatus, status, key, code: 'SO123' });
      assert.equal(changed.changed, true, role + ': ' + changed.error);
      expectedStatus = status;
    }
    const afterStatus = await worker.evaluate(id => Object.values(__taskDocs).find(d => d.name.endsWith('/tasks/' + id)).fields, id);
    assert.deepEqual(afterStatus.linkClickCount, beforeStatus.linkClickCount);
    assert.deepEqual(afterStatus.lastDesignOpenedAt, beforeStatus.lastDesignOpenedAt);
    assert.ok(afterStatus.saleWaitingAt.timestampValue);
    await send({ type: 'LOGOUT' });
    assert.equal((await send({ type: 'BADGE' })).count, null);
    assert.deepEqual(errors, []);
    console.log(`Chromium MV3 ${role}: login, cache, create and logout passed with mocked Firebase; external DNS blocked.`);
  } finally { await context.close(); }
});
