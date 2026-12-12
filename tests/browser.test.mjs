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

for (const host of ['in-dongduong.mysapogo.com','in-dong-duong.mysapogo.com','tui-giay-banh-mi-ha-noi.mysapo.net','new-shop.mysapogo.com','another-shop.mysapo.net'])
for (const role of ['SALE', 'ADMIN', 'DESIGNER']) test(`built MV3 ${host} ${role}: login, design and order workflow`, { timeout: 45000 }, async () => {
  const sapoPath=host.endsWith('.mysapo.net')?'/admin/apps/social-channel/social/all':'/admin/apps/socials-channel/facebook/all';
  const sapoUrl='https://'+host+sapoPath;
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
          if (name.includes('/tasks/')||name.includes('/orderClaims/')) return json(__taskDocs[name] ? [{ found: __taskDocs[name], readTime: '2026-01-01T00:00:00Z' }] : [{ missing: name, readTime: '2026-01-01T00:00:00Z' }]);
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
          if(write.verify)return {};
          if(write.delete){delete __taskDocs[write.delete];return {};}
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

    await context.route('https://'+host+'/**', route => route.fulfill({ contentType: 'text/html', body: '<html><body>Local Sapo fixture</body></html>' }));
    const sapo = await context.newPage();
    await sapo.goto(sapoUrl+'?conversationId=smoke');
    const tabId = await worker.evaluate(async host => (await chrome.tabs.query({ url: 'https://'+host+'/*' }))[0].id,host);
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
    await worker.evaluate(sapoUrl => {
      const created = Object.values(__taskDocs)[0];
      const name = created.name.replace(/\/tasks\/[^/]+$/, '/tasks/priority-target');
      __taskDocs[name] = { ...created, name, fields: { ...created.fields, name: { stringValue: 'Priority target' }, url: { stringValue:sapoUrl+'?conversationId=next' }, conversationKey: { stringValue:new URL(sapoUrl).hostname+':next' }, linkClickCount: { integerValue: '0' }, createdAt: { timestampValue: '2020-01-01T00:00:00Z' } } };
    },sapoUrl);
    await send({type:'WORK',refresh:true}); // emulate another employee's new task
    const next = await send({ type: 'NEXT_TASK' });
    assert.equal(next.opened === true, role !== 'SALE', next.error);
    if (role !== 'SALE') await sapo.waitForURL('**/all?conversationId=next');
    const id = role === 'SALE' ? createdId : 'priority-target';
    const key = role === 'SALE' ? first.conversation.conversationKey : host+':next';
    const beforeStatus = await worker.evaluate(id => Object.values(__taskDocs).find(d => d.name.endsWith('/tasks/' + id)).fields, id);
    assert.equal(Number(beforeStatus.linkClickCount.integerValue), role === 'DESIGNER' ? 1 : 0);
    let expectedStatus = 'DESIGNING';
    for (const status of ['WAITING_DEPOSIT', 'WAITING_ORDER']) {
      const changed = await send({ type: 'SET_STATUS', id, expectedStatus, status, key, code: 'SO123' });
      assert.equal(changed.changed, true, role + ' '+expectedStatus+' -> '+status+': ' + changed.error+' '+JSON.stringify(await worker.evaluate(id=>Object.values(__taskDocs).find(d=>d.name.endsWith('/tasks/'+id)).fields,id)));
      expectedStatus = status;
    }
    const navigation=sapo.waitForEvent('framenavigated',frame=>frame===sapo.mainFrame());
    assert.equal((await send({type:'NEXT_ORDER',scope:role==='SALE'?'mine':'all'})).opened,true);
    await navigation;
    await sapo.waitForURL(sapoUrl+'?conversationId='+(role==='SALE'?'smoke':'next'));
    await sapo.waitForLoadState();
    await sapo.reload();
    assert.equal((await send({type:'RESUME_FLOW'})).resume,true,'flow survives Sapo reload');
    assert.equal((await send({type:'RENEW_ORDER',id})).renewed,true,'explicit lease renewal preserves flow');
    assert.equal((await send({type:'FINISH_ORDER',id,key:host+':wrong',code:'WRONG'})).ok,false);
    assert.equal((await send({type:'FINISH_ORDER',id,key,code:'SO123'})).changed,true);
    const afterStatus = await worker.evaluate(id => Object.values(__taskDocs).find(d => d.name.endsWith('/tasks/' + id)).fields, id);
    assert.deepEqual(afterStatus.linkClickCount, beforeStatus.linkClickCount);
    assert.deepEqual(afterStatus.lastDesignOpenedAt, beforeStatus.lastDesignOpenedAt);
    assert.ok(afterStatus.saleWaitingAt.timestampValue);
    const direct=await send({type:'CREATE',key,name:'Direct quick order smoke'});
    assert.equal(direct.created,true,direct.error);
    const directId=direct.rows[0].id;
    if(role==='SALE'){
      await worker.evaluate(id=>{Object.values(__taskDocs).find(d=>d.name.endsWith('/tasks/'+id)).fields.createdByUid={stringValue:'other-sale'};},directId);
      assert.equal((await send({type:'START_CURRENT_ORDER',id:directId,key,expectedStatus:'DESIGNING',scope:'mine'})).ok,false);
    }
    assert.equal((await send({type:'START_CURRENT_ORDER',id:directId,key,expectedStatus:'DESIGNING',scope:'all'})).opened,true);
    assert.equal((await send({type:'RENEW_ORDER',id:directId})).renewed,true);
    assert.equal((await send({type:'FINISH_ORDER',id:directId,key,code:'SO-DIRECT-134'})).changed,true);
    const directData=await worker.evaluate(id=>Object.values(__taskDocs).find(d=>d.name.endsWith('/tasks/'+id)).fields,directId);
    assert.equal(directData.sapoOrderCode.stringValue,'SO-DIRECT-134');
    assert.equal(Number(directData.linkClickCount.integerValue),0,'direct order does not record a design open');
    await send({ type: 'LOGOUT' });
    assert.equal((await send({ type: 'BADGE' })).count, null);
    assert.deepEqual(errors, []);
    console.log(`Chromium MV3 ${role}: login, cache, create and logout passed with mocked Firebase; external DNS blocked.`);
  } finally { await context.close(); }
});

test('fixed workspace keeps main geometry with empty/full independent left list and toast', {timeout:30000}, async()=>{
  const browser=await chromium.launch({channel:'chromium',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;background:#f1f5f9"></body></html>'}));
    await page.goto('https://tui-giay-banh-mi-ha-noi.mysapo.net/admin/apps/social-channel/social/all?conversationId=layout');
    await page.evaluate(()=>{
      const attach=Element.prototype.attachShadow;
      Element.prototype.attachShadow=function(o){return globalThis.__root=attach.call(this,o);};
      globalThis.__rows=Array.from({length:60},(_,i)=>({id:'t'+i,name:'Task thiết kế '+i,status:'DESIGNING',createdByUid:'designer',createdByName:'Thiết kế',url:location.href,linkClickCount:i%2,createdAt:i+1}));
      globalThis.__fail=false;globalThis.__flow=null;
      globalThis.chrome={storage:{local:{get:async()=>({settings:{autoClose:false}}),set:async()=>{}},onChanged:{addListener:()=>{}}},runtime:{sendMessage:async m=>{
        if(m.type==='WORK'&&__fail)return {ok:false,error:'Lỗi kiểm thử quyền'};
        const conversation={conversationKey:location.hostname+':'+new URL(location.href).searchParams.get('conversationId')};
        return {ok:true,user:{uid:'designer',name:'Thiết kế',role:'DESIGNER'},rows:__rows,conversation,count:0,flow:__flow};
      }}};
    });
    await page.addScriptTag({path:resolve('extension-dist/content.js')});
    const click=text=>page.evaluate(text=>Array.from(__root.querySelectorAll('.work-side .work-filter button')).find(b=>b.textContent.trim()===text).click(),text);
    await page.evaluate(()=>__root.getElementById('toggle').click());
    await page.waitForFunction(()=>__root.getElementById('workspace').textContent.includes('60'));
    const geometry=()=>page.evaluate(()=>{const r=__root.getElementById('panel').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
    const original=await geometry();assert.equal(original.width,320);assert.equal(original.height,520);
    await page.evaluate(()=>__root.querySelector('.work-tile.tasks').click());
    const side=await page.evaluate(()=>{const s=__root.getElementById('work-side'),r=s.getBoundingClientRect(),l=s.querySelector('.work-list');return {hidden:s.hidden,x:r.x,right:r.right,scroll:l.scrollHeight>l.clientHeight};});
    assert.equal(side.hidden,false);assert.ok(side.right<original.x);assert.equal(side.scroll,true);
    assert.deepEqual(await geometry(),original);
    await click('Mới tạo');
    assert.equal(await page.evaluate(()=>__root.querySelectorAll('.work-side .work-row').length),30);
    await click('Đang xử lý');
    assert.equal(await page.evaluate(()=>__root.querySelectorAll('.work-side .work-row').length),30);
    await page.evaluate(()=>{__rows=[];__root.querySelector('#workspace .work-header button').click();});
    await page.waitForFunction(()=>__root.getElementById('work-side').textContent.includes('Không có công việc.'));
    assert.deepEqual(await geometry(),original);
    await page.evaluate(()=>{__fail=true;__root.querySelector('#workspace .work-header button').click();});
    await page.waitForFunction(()=>__root.getElementById('msg').textContent==='Lỗi kiểm thử quyền');
    assert.equal(await page.evaluate(()=>getComputedStyle(__root.getElementById('msg')).position),'absolute');
    assert.deepEqual(await geometry(),original);
    await mkdir('E:/CODE/khachoi-review-tools/v1.3.4-screenshots',{recursive:true});
    await page.screenshot({path:'E:/CODE/khachoi-review-tools/v1.3.4-screenshots/empty-toast.png'});
    await page.evaluate(()=>{__fail=false;__rows=Array.from({length:60},(_,i)=>({id:'t'+i,name:'Task thiết kế '+i,status:'DESIGNING',createdByUid:'designer',createdByName:'Thiết kế',url:location.href,linkClickCount:i%2,createdAt:i+1}));__root.querySelector('#workspace .work-header button').click();});
    await page.waitForFunction(()=>__root.querySelectorAll('.work-side .work-row').length===30);
    await page.screenshot({path:'E:/CODE/khachoi-review-tools/v1.3.4-screenshots/full-workspace.png'});
    await page.evaluate(()=>{__flow={mode:'order',id:'t1',name:'Đơn đang xử lý',expectedStatus:'DESIGNING',key:'tui-giay-banh-mi-ha-noi.mysapo.net:layout',expiresAt:Date.now()+300000};__root.querySelector('#workspace .work-header button').click();});
    await page.waitForFunction(()=>__root.querySelector('.action-active'));
    await page.evaluate(()=>{__root.querySelector('.conversation-state[data-task-id="t1"]').click();__root.querySelector('.conversation-menu-item[data-state="SAPO_ORDERED"]').click();});
    assert.deepEqual(await geometry(),original);
    assert.equal(await page.evaluate(()=>{const i=__root.querySelector('input[aria-label="Mã đơn Sapo"]').getBoundingClientRect(),b=__root.querySelector('.conversation-menu-save').getBoundingClientRect();return i.top>=0&&b.bottom<=innerHeight;}),true,'order code and confirm remain in viewport');
    await page.screenshot({path:'E:/CODE/khachoi-review-tools/v1.3.4-screenshots/order-workspace.png'});
    await page.evaluate(()=>history.pushState(null,'','?conversationId=other'));
    await page.waitForFunction(()=>__root.querySelector('.conversation-menu').hidden);
    await page.setViewportSize({width:360,height:640});
    await page.waitForFunction(()=>{const r=__root.getElementById('panel').getBoundingClientRect();return r.x>=8&&r.right<=352&&r.top>=8&&r.bottom<=632;});
  }finally{await browser.close();}
});

for(const role of ['SALE','DESIGNER','ADMIN']) test(`compact desktop ${role}: no main scroll, colors, long names and order controls`,{timeout:45000},async()=>{
 const browser=await chromium.launch({channel:'chromium',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;background:#f1f5f9"></body></html>'}));
  await page.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=A');
  await page.evaluate(role=>{
   const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(o){return globalThis.__root=attach.call(this,o);};
   globalThis.__messages=[];globalThis.__flow=null;globalThis.__prefs={};
   globalThis.__rows=Array.from({length:90},(_,i)=>({id:'t'+i,name:('Tên task rất dài cần đọc đầy đủ trong tooltip '+i+' ').repeat(8).slice(0,300),status:['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'][i%3],createdByUid:'ui-user',createdByName:'Nhân viên',url:location.href.replace('=A',i%3===0?'=design':'=A'),linkClickCount:i%2,createdAt:i+1,saleWaitingAt:i+1}));
   const conversation=()=>({conversationKey:location.hostname+':'+new URL(location.href).searchParams.get('conversationId')});
   globalThis.chrome={storage:{local:{get:async key=>key==='settings'?{settings:{autoClose:false}}:__prefs,set:async values=>Object.assign(__prefs,values)},onChanged:{addListener:()=>{}}},runtime:{sendMessage:async m=>{
    __messages.push(m);
    if(m.type==='NEXT_ORDER'){const row=__rows.find(t=>t.status==='WAITING_ORDER'&&!__flow?.skip?.includes(t.id));__flow={mode:'order',id:row.id,name:row.name,key:location.hostname+':A',expiresAt:Date.now()+300000,all:role!=='SALE',started:true,skip:[]};return {ok:true,opened:true};}
    if(m.type==='RENEW_ORDER'){__flow.expiresAt=Date.now()+300000;return {ok:true,renewed:true};}
    if(m.type==='SKIP_ORDER'){__flow={...__flow,id:null,skip:[__flow.id]};return {ok:true,skipped:true};}
    if(m.type==='REJECT_ORDER'){if(m.key!==__flow.key||conversation().conversationKey!==__flow.key)return {ok:false,error:'Hội thoại đã thay đổi.'};__rows.find(t=>t.id===__flow.id).status='NO_ORDER';__flow={...__flow,id:null};return {ok:true,changed:true};}
    return {ok:true,user:{uid:'ui-user',name:'Tài khoản kiểm thử có tên hiển thị rất dài',role},rows:m.type==='WORK'?__rows:__rows.filter(t=>t.url===location.href&&['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)),conversation:conversation(),count:0,flow:__flow};
   }}};
  },role);
  await page.addScriptTag({path:resolve('extension-dist/content.js')});
  await page.evaluate(()=>__root.getElementById('toggle').click());
  await page.waitForFunction(()=>__root.querySelector('.fixed-action'));
  assert.equal(await page.evaluate(()=>__root.querySelectorAll('.brand-title svg').length),1);
  assert.equal(await page.evaluate(()=>__root.querySelectorAll('#who .role-badge svg').length),1);
  assert.equal(await page.evaluate(()=>__root.querySelector('#who .role-badge').getAttribute('role')),'img');
  assert.deepEqual(await page.evaluate(()=>Array.from(__root.querySelectorAll('.work-links button')).map(b=>[b.textContent.trim(),b.querySelectorAll('svg').length])),[['Danh sách Task',1],['Lịch sử',1]]);
  const click=text=>page.evaluate(text=>{const b=Array.from(__root.querySelectorAll('#workspace button')).find(b=>b.textContent.trim()===text);if(!b)throw Error('Missing button: '+text);b.click();},text);
  const check=async state=>{
   for(const viewport of [{width:1366,height:768},{width:1280,height:720},{width:1920,height:1080}]){
    await page.setViewportSize(viewport);
    await page.waitForFunction(()=>{const r=__root.getElementById('panel').getBoundingClientRect();return r.top>=8&&r.bottom<=innerHeight-8;});
    const result=await page.evaluate(()=>{
     const p=__root.getElementById('panel'),w=__root.getElementById('workspace'),a=w.querySelector('.fixed-action'),r=p.getBoundingClientRect();
     return {panel:p.scrollHeight<=p.clientHeight+1,workspace:w.scrollHeight<=w.clientHeight+1,action:a.scrollHeight<=a.clientHeight+1,horizontal:p.scrollWidth<=p.clientWidth+1,inside:r.top>=8&&r.bottom<=innerHeight-8,controls:Array.from(w.querySelectorAll('.fixed-action button,.fixed-action input,.work-links button')).every(b=>{const q=b.getBoundingClientRect();return q.top>=r.top&&q.bottom<=r.bottom&&q.left>=r.left&&q.right<=r.right;})};
    });
    if(!result.workspace)console.log('Workspace overflow',role,state,await page.evaluate(()=>{const w=__root.getElementById('workspace');return {client:w.clientHeight,scroll:w.scrollHeight,children:Array.from(w.children).map(n=>[n.className,n.getBoundingClientRect().height])};}));
    assert.deepEqual(result,{panel:true,workspace:true,action:true,horizontal:true,inside:true,controls:true},role+' '+state+' '+viewport.width+'x'+viewport.height);
   }
  };
  await check('initial');
  const name=await page.evaluate(()=>{const n=__root.querySelector('.work-name');return {title:n.title,text:n.textContent,ellipsis:getComputedStyle(n).textOverflow};});
  assert.equal(name.title,name.text);assert.equal(name.title.length,300);assert.equal(name.ellipsis,'ellipsis');
  if(role!=='SALE'){
   assert.equal(await page.evaluate(()=>getComputedStyle(__root.querySelector('.action-design .primary')).backgroundColor),'rgb(37, 99, 235)');
   await click('Lên đơn hàng');
  }
  assert.equal(await page.evaluate(()=>getComputedStyle(__root.querySelector('.action-order .primary')).backgroundColor),'rgb(21, 128, 61)');
  assert.equal(await page.evaluate(()=>getComputedStyle(__root.querySelector('.work-tile.deposit')).color),'rgb(180, 83, 9)');
  await page.evaluate(()=>__root.querySelector('.work-tile.tasks').click());
  assert.equal(await page.evaluate(()=>{const p=__root.getElementById('panel').getBoundingClientRect(),s=__root.getElementById('work-side'),r=s.getBoundingClientRect(),l=s.querySelector('.work-list');return !s.hidden&&r.right<p.left&&l.scrollHeight>l.clientHeight;}),true);
  await check('left list');
  assert.equal(await page.evaluate(()=>__root.querySelector('.fixed-action .primary').textContent),'Mở task tiếp theo →');
  if(role==='SALE')assert.equal(await page.evaluate(()=>__root.querySelector('.fixed-action .primary').disabled),true);
  await page.evaluate(()=>__root.querySelector('.work-tile.order').click());
  const openHeld=async()=>{await page.waitForFunction(()=>__flow?.id&&__root.querySelector('.action-active')&&__root.querySelector('.conversation-state[data-task-id="'+__flow.id+'"]'));await page.evaluate(()=>{const b=__root.querySelector('.conversation-state[data-task-id="'+__flow.id+'"]');b.scrollIntoView({block:'nearest'});b.click();});};
  const select=state=>page.evaluate(state=>__root.querySelector('.conversation-menu-item[data-state="'+state+'"]').click(),state);
  await click('Mở task lên đơn tiếp theo →');
  await openHeld();await select('SAPO_ORDERED');
  await check('order menu');
  assert.equal(await page.evaluate(()=>getComputedStyle(__root.querySelector('.conversation-menu-save')).backgroundColor),'rgb(21, 128, 61)');
  await page.evaluate(()=>{const i=__root.querySelector('.conversation-menu-order input');i.value='SO-UI-131';i.dispatchEvent(new Event('input'));});
  await page.evaluate(()=>__root.querySelector('.conversation-menu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,composed:true})));
  await click('Gia hạn 5 phút');
  await page.waitForFunction(()=>__messages.some(m=>m.type==='RENEW_ORDER')&&!__root.querySelector('.order-tools button').disabled);
  await check('renewal');
  await openHeld();await select('SAPO_ORDERED');
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu-order input').value),'');
  await page.evaluate(()=>history.pushState(null,'','?conversationId=B'));
  await page.waitForFunction(()=>__root.querySelector('.conversation-menu').hidden&&__root.querySelector('.conversation-task-row')===null);
  assert.equal(await page.evaluate(()=>Array.from(__root.querySelectorAll('button')).some(b=>b.textContent==='Mở lại hội thoại')),true);
  await check('other conversation');
  await page.evaluate(()=>history.pushState(null,'','?conversationId=A'));
  await openHeld();
  page.once('dialog',d=>d.dismiss());await select('NO_ORDER');
  assert.equal(await page.evaluate(()=>__messages.filter(m=>m.type==='REJECT_ORDER').length),0);
  await click('Bỏ qua');
  await page.waitForFunction(()=>!__flow?.id&&!__root.querySelector('.action-active'));
  assert.equal(await page.evaluate(()=>__rows.find(t=>t.id==='t2').status),'WAITING_ORDER');
  await check('skipped');
  await click('Mở task lên đơn tiếp theo →');
  await openHeld();
  page.once('dialog',d=>d.accept());await select('NO_ORDER');
  await page.waitForFunction(()=>__messages.some(m=>m.type==='REJECT_ORDER')&&!__root.querySelector('.action-active'));
  await check('rejected');
  await mkdir('E:/CODE/khachoi-review-tools/v1.3.4-screenshots',{recursive:true});
  await page.screenshot({path:'E:/CODE/khachoi-review-tools/v1.3.4-screenshots/compact-'+role+'.png'});
  assert.equal(await page.evaluate(()=>__messages.some(m=>m.type==='CREATE'||m.type==='SET_STATUS')),false,'presentation controls do not add workflow writes');
 }finally{await browser.close();}
});

for(const role of ['SALE','DESIGNER','ADMIN']) test(`status dropdown ${role}: geometry, exact target, cancel and stale context`,{timeout:30000},async()=>{
 const browser=await chromium.launch({channel:'chromium',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;background:#f1f5f9"></body></html>'}));
  await page.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=A');
  await page.evaluate(role=>{
   const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(o){return globalThis.__root=attach.call(this,o);};
   globalThis.__messages=[];globalThis.__rows=[];globalThis.__flow=null;globalThis.__prefs={};
   const key=()=>location.hostname+':'+new URL(location.href).searchParams.get('conversationId');
   globalThis.chrome={storage:{local:{get:async k=>k==='settings'?{settings:{autoClose:false}}:__prefs,set:async v=>Object.assign(__prefs,v)},onChanged:{addListener:()=>{}}},runtime:{sendMessage:async m=>{
    __messages.push(m);
    if(m.type==='START_CURRENT_ORDER'){
     const t=__rows.find(t=>t.id===m.id);if(m.key!==key()||t?.status!==m.expectedStatus)return {ok:false,error:'Task đã thay đổi.'};
     __flow={mode:'order',id:t.id,name:t.name,key:m.key,expectedStatus:t.status,expiresAt:Date.now()+300000};return {ok:true,opened:true};
    }
    if(m.type==='FINISH_ORDER'){
     const t=__rows.find(t=>t.id===m.id);if(__flow?.id!==m.id||m.key!==key()||!m.code.trim())return {ok:false,error:'Sai đơn hoặc hội thoại.'};
     t.status='SAPO_ORDERED';t.sapoOrderCode=m.code;__flow={...__flow,id:null};return {ok:true,changed:true};
    }
    if(m.type==='SET_STATUS'){
     const t=__rows.find(t=>t.id===m.id);if(m.key!==key()||t?.status!==m.expectedStatus)return {ok:false,error:'Task đã thay đổi.'};
     t.status=m.status;return {ok:true,changed:true};
    }
    const rows=key().endsWith(':A')?__rows.filter(t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)):[];
    return {ok:true,user:{uid:'quick-user',name:role,role},conversation:{conversationKey:key()},rows,count:rows.length,flow:__flow};
   }}};
  },role);
  await page.addScriptTag({path:resolve('extension-dist/content.js')});
  await page.evaluate(()=>__root.getElementById('toggle').click());
  await page.waitForFunction(()=>__root.querySelector('.quick-current'));
  const geometry=()=>page.evaluate(()=>{const p=__root.getElementById('panel').getBoundingClientRect();return {x:p.x,y:p.y,width:p.width,height:p.height,header:__root.querySelector('#workspace .work-header').getBoundingClientRect().top};});
  const writes=()=>page.evaluate(()=>__messages.filter(m=>['START_CURRENT_ORDER','FINISH_ORDER','SET_STATUS','REJECT_ORDER'].includes(m.type)));
  const setRows=async count=>{
   await page.evaluate(count=>{__flow=null;__rows=Array.from({length:count},(_,i)=>({id:'q'+i,name:('Task khách A '+i+' tên task dài ').repeat(8).slice(0,300),status:'DESIGNING',url:location.href,createdByUid:'quick-user',createdAt:i+1}));__root.getElementById('refresh').click();},count);
   await page.waitForFunction(count=>__root.querySelectorAll('.conversation-task-row').length===count,count);
  };
  const open=id=>page.evaluate(id=>{const b=__root.querySelector('.conversation-state[data-task-id="'+id+'"]');b.scrollIntoView({block:'nearest'});b.click();},id);
  const choose=status=>page.evaluate(status=>__root.querySelector('.conversation-menu-item[data-state="'+status+'"]').click(),status);
  const draft=async text=>{await choose('SAPO_ORDERED');await page.evaluate(text=>{const i=__root.querySelector('.conversation-menu-order input');i.value=text;i.dispatchEvent(new Event('input'));},text);};
  const confirm=()=>page.evaluate(()=>__root.querySelector('.conversation-menu-save').click());
  const hidden=()=>page.evaluate(()=>__root.querySelector('.conversation-menu').hidden);
  await setRows(2);const g=await geometry();const readBefore=await page.evaluate(()=>__messages.length);
  await open('q1');assert.deepEqual(await geometry(),g);
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu').parentNode===__root),true);
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu-title').textContent===__rows[1].name),true);
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu-item[data-state="WAITING_DEPOSIT"]').disabled),role==='SALE');
  await draft('CANCEL');await page.mouse.click(3,3);assert.equal(await hidden(),true);
  assert.equal((await writes()).length,0);
  assert.equal(await page.evaluate(()=>__messages.length),readBefore,'menu open/close uses no reads');
  await open('q1');
  const heading=await page.evaluate(()=>{const r=__root.querySelector('.head strong').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
  await page.mouse.click(heading.x,heading.y);assert.equal(await hidden(),true,'clicking elsewhere inside the closed shadow root closes the menu');
  await open('q1');await draft('ESC');await page.keyboard.press('Escape');assert.equal(await hidden(),true);
  await open('q1');await draft('SWITCH');await open('q0');
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu-order input')),null);
  await open('q0');assert.equal(await hidden(),true);
  await open('q1');await draft('SO-TWO');await confirm();
  await page.waitForFunction(()=>__rows[1].status==='SAPO_ORDERED'&&__root.querySelector('.conversation-task-row[data-task-id="q1"]')===null);
  assert.equal(await page.evaluate(()=>__rows[0].status),'DESIGNING');
  assert.deepEqual((await writes()).map(m=>[m.type,m.id]),[['START_CURRENT_ORDER','q1'],['FINISH_ORDER','q1']]);
  const kinds=role==='SALE'?['NO_ORDER']:['WAITING_DEPOSIT','WAITING_ORDER','NO_ORDER'];
  for(const kind of kinds){
   await setRows(2);await open('q1');const before=(await writes()).length;
   if(kind==='NO_ORDER')page.once('dialog',d=>d.accept());
   await choose(kind);await page.waitForFunction(kind=>__rows[1].status===kind,kind);
   assert.equal(await page.evaluate(()=>__rows[0].status),'DESIGNING');assert.equal((await writes()).slice(before)[0].id,'q1');
  }
  await setRows(2);
  await page.evaluate(()=>{__flow={mode:'order',id:'q0',key:location.hostname+':A',expectedStatus:'DESIGNING',expiresAt:Date.now()+300000};__root.getElementById('refresh').click();});
  await page.waitForFunction(()=>__root.querySelector('.action-active'));
  await open('q1');
  assert.equal(await page.evaluate(()=>Array.from(__root.querySelectorAll('.conversation-menu-item')).every(b=>b.disabled)),true,'a held order disables mutations on other rows');
  await open('q0');
  assert.equal(await page.evaluate(()=>__root.querySelector('.conversation-menu-item[data-state="WAITING_DEPOSIT"]').disabled),true,'holding an order prevents changing its stage');
  const heldBefore=(await writes()).length;
  await draft('SO-HELD');await confirm();
  await page.waitForFunction(()=>__rows[0].status==='SAPO_ORDERED');
  assert.deepEqual((await writes()).slice(heldBefore).map(m=>[m.type,m.id,m.code]),[['FINISH_ORDER','q0','SO-HELD']]);
  assert.equal(await page.evaluate(()=>__rows[1].status),'DESIGNING');
  await setRows(2);await open('q1');await draft('STALE');const before=(await writes()).length;
  await page.evaluate(()=>history.pushState(null,'','?conversationId=B'));
  await page.waitForFunction(()=>__root.querySelector('.conversation-menu').hidden&&__root.querySelectorAll('.conversation-task-row').length===0);
  assert.equal((await writes()).length,before);
  await page.evaluate(()=>history.pushState(null,'','?conversationId=A'));
  await page.waitForFunction(()=>__root.querySelectorAll('.conversation-task-row').length===2);
  await open('q1');await draft('STALE-STATUS');
  await page.evaluate(()=>{__rows[1].status='WAITING_ORDER';__root.getElementById('refresh').click();});
  await page.waitForFunction(()=>__root.querySelector('.conversation-menu').hidden);
  assert.equal((await writes()).length,before);
  await setRows(12);
  assert.equal(await page.evaluate(()=>{const l=__root.querySelector('.conversation-task-list');return l.scrollHeight>l.clientHeight&&l.clientHeight<=120;}),true);
  await open('q11');await choose('SAPO_ORDERED');
  assert.equal(await page.evaluate(()=>{const r=__root.querySelector('.conversation-menu').getBoundingClientRect();return r.left>=8&&r.right<=innerWidth-8&&r.top>=8&&r.bottom<=innerHeight-8;}),true);
 }finally{await browser.close();}
});

test('customer work stays active-only; footer lists share lazy 20-row history and reject late conversations',{timeout:45000},async()=>{
 const browser=await chromium.launch({channel:'chromium',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;background:#f1f5f9"></body></html>'}));
  await page.goto('https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=n0');
  await page.evaluate(()=>{
   const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(o){return globalThis.__root=attach.call(this,o);};
   globalThis.__messages=[];globalThis.__docs={};globalThis.__flow=null;globalThis.__defer=false;globalThis.__lastContext='';
   const current=()=>new URL(location.href).searchParams.get('conversationId');
   const key=()=>location.hostname+':'+current();
   const active=t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status);
   const copy=x=>structuredClone(x);
   globalThis.__seed=(id,count,history=0)=>{__docs[id]=[
    ...Array.from({length:count},(_,i)=>({id:id+'-'+i,name:('Tên task rất dài '+id+' '+i+' ').repeat(20).slice(0,300),status:['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'][i%3],createdByUid:'lists-user',createdAt:1000+i,linkClickCount:i%2,url:location.href})),
    ...Array.from({length:history},(_,i)=>({id:id+'-done-'+i,name:id+' completed '+i,status:i%2?'NO_ORDER':'SAPO_ORDERED',sapoOrderCode:'SO-'+id+i,createdByUid:'lists-user',createdAt:900-i}))
   ];};
   for(const n of [0,1,3,10,45])__seed('n'+n,n);
   __seed('A',3,25);__seed('B',1);__seed('C',1);
   globalThis.chrome={storage:{local:{get:async()=>({settings:{autoClose:false}}),set:async()=>{}},onChanged:{addListener:()=>{}}},runtime:{sendMessage:async m=>{
    __messages.push(copy(m));const rows=__docs[current()]||[];
    if(m.type==='HISTORY'){
     const done=rows.filter(t=>!active(t)).sort((a,b)=>b.createdAt-a.createdAt),start=m.cursor?done.findIndex(t=>t.id===m.cursor.id)+1:0;
     const items=done.slice(start,start+20),last=items.at(-1),answer={ok:true,rows:copy(items),next:start+20<done.length?{ms:last.createdAt,id:last.id}:null};
     if(__defer)return new Promise(resolve=>{globalThis.__releaseHistory=()=>resolve(answer);});
     return answer;
    }
    if(m.type==='START_CURRENT_ORDER'){const t=rows.find(t=>t.id===m.id);if(m.key!==key()||t?.status!==m.expectedStatus)return {ok:false,error:'Wrong target'};__flow={mode:'order',id:t.id,key:m.key,expectedStatus:t.status,expiresAt:Date.now()+300000};return {ok:true,opened:true};}
    if(m.type==='FINISH_ORDER'){const t=rows.find(t=>t.id===m.id);if(__flow?.id!==m.id||m.key!==key()||!m.code)return {ok:false,error:'Wrong claim'};t.status='SAPO_ORDERED';t.sapoOrderCode=m.code;__flow=null;return {ok:true,changed:true};}
    if(m.type==='SET_STATUS'){const t=rows.find(t=>t.id===m.id);if(m.key!==key()||t?.status!==m.expectedStatus)return {ok:false,error:'Wrong status target'};t.status=m.status;return {ok:true,changed:true};}
    if(m.type==='CONTEXT')__lastContext=current();
    return {ok:true,user:{uid:'lists-user',name:'Designer',role:'DESIGNER'},conversation:{conversationKey:key()},tabId:1,rows:copy(rows.filter(active)),flow:copy(__flow),count:rows.filter(active).length};
   }}};
  });
  await page.addScriptTag({path:resolve('extension-dist/content.js')});
  await page.evaluate(()=>__root.getElementById('toggle').click());
  const geometry=()=>page.evaluate(()=>{const r=__root.getElementById('panel').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
  const footer=text=>page.evaluate(text=>Array.from(__root.querySelectorAll('.work-links button')).find(b=>b.textContent.trim()===text).click(),text);
  const historyCalls=()=>page.evaluate(()=>__messages.filter(m=>m.type==='HISTORY'));
  const go=async id=>{await page.evaluate(id=>history.pushState(null,'','?conversationId='+id),id);await page.waitForFunction(id=>__lastContext===id&&__root.querySelector('.quick-heading small')?.textContent===__docs[id].filter(t=>['DESIGNING','WAITING_DEPOSIT','WAITING_ORDER'].includes(t.status)).length+' task',id);};
  await page.waitForFunction(()=>__root.querySelector('.quick-heading'));
  const original=await geometry();assert.equal(original.width,320);assert.equal(original.height,520);
  for(const count of [0,1,3,10,45]){
   await go('n'+count);assert.equal(await page.evaluate(()=>__root.querySelectorAll('.conversation-task-row').length),count);
   assert.equal(await page.evaluate(()=>__root.getElementById('work-side').hidden),true);assert.deepEqual(await geometry(),original);
  }
  assert.equal((await historyCalls()).length,0,'opening/switching conversations never fetches history');
  await footer('Danh sách Task');await page.waitForFunction(()=>__root.querySelectorAll('#work-side .task').length===45);
  assert.equal((await historyCalls()).length,1,'an empty history page must keep the active list intact');
  await footer('Lịch sử');assert.equal((await historyCalls()).length,1,'both footer views share the empty cached page');
  await go('A');assert.equal(await page.evaluate(()=>__root.getElementById('work-side').hidden),true);
  await footer('Danh sách Task');await page.waitForFunction(()=>__root.querySelectorAll('#work-side .task').length===23);
  assert.equal((await historyCalls()).length,2);assert.ok((await page.evaluate(()=>__root.getElementById('work-side').textContent)).includes('SO-A0'));
  await footer('Lịch sử');assert.equal(await page.evaluate(()=>__root.querySelectorAll('#work-side .task').length),20);assert.equal((await historyCalls()).length,2);
  await page.evaluate(()=>Array.from(__root.querySelectorAll('#work-side button')).find(b=>b.textContent==='Xem thêm 20 task').click());
  await page.waitForFunction(()=>__root.querySelectorAll('#work-side .task').length===25);
  assert.equal((await historyCalls()).length,3);assert.ok((await historyCalls())[2].cursor.id);
  await footer('Danh sách Task');assert.equal(await page.evaluate(()=>__root.querySelectorAll('#work-side .task').length),28);
  await page.evaluate(()=>{__root.querySelector('.conversation-state[data-task-id="A-0"]').click();__root.querySelector('.conversation-menu-item[data-state="SAPO_ORDERED"]').click();const input=__root.querySelector('.conversation-menu-order input');input.value='SO-EXACT-A0';input.dispatchEvent(new Event('input'));__root.querySelector('.conversation-menu-save').click();});
  await page.waitForFunction(()=>!__root.querySelector('.conversation-task-row[data-task-id="A-0"]')&&__root.querySelector('#work-side [data-task-id="A-0"]')?.textContent.includes('SO-EXACT-A0'));
  assert.equal((await historyCalls()).length,3,'a known completion patches cached history without refetching pages');
  assert.deepEqual(await geometry(),original);
  await footer('Danh sách Task');assert.equal(await page.evaluate(()=>__root.getElementById('work-side').hidden),true);
  await page.evaluate(()=>{__root.querySelector('.conversation-state[data-task-id="A-1"]').click();__root.querySelector('.conversation-menu-item[data-state="WAITING_ORDER"]').click();});
  await page.waitForFunction(()=>__docs.A.find(t=>t.id==='A-1').status==='WAITING_ORDER'&&__root.querySelector('.conversation-state[data-task-id="A-1"]').textContent.includes('Đợi lên đơn'));
  assert.equal(await page.evaluate(()=>__root.getElementById('work-side').hidden),true,'status updates do not open the side pane');
  assert.equal((await historyCalls()).length,3);await footer('Lịch sử');assert.equal((await historyCalls()).length,3,'active-stage changes preserve the shared cache');
  await go('B');await footer('Danh sách Task');await page.waitForFunction(()=>__root.getElementById('work-side').textContent.includes('Đã kết thúc (0)'));
  assert.equal(await page.evaluate(()=>__root.querySelectorAll('#work-side .task').length),1,'empty completed section cannot erase the active row');
  await go('A');await page.evaluate(()=>{__defer=true;});await footer('Danh sách Task');await page.waitForFunction(()=>typeof __releaseHistory==='function');
  const inFlight=(await historyCalls()).length;await footer('Lịch sử');assert.equal((await historyCalls()).length,inFlight,'switching views shares the pending request');
  await page.evaluate(()=>{history.pushState(null,'','?conversationId=C');__releaseHistory();});
  await page.waitForFunction(()=>__lastContext==='C'&&__root.getElementById('work-side').hidden);
  assert.ok(!(await page.evaluate(()=>__root.textContent)).includes('SO-EXACT-A0'),'late A history never renders in C');
  assert.equal((await historyCalls()).length,inFlight,'arriving in C does not fetch history');assert.deepEqual(await geometry(),original);
 }finally{await browser.close();}
});
