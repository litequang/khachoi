import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';
import {authSessionAlias} from '../extension/buildConfig.mjs';

// Three disposable Chrome profiles and local Firebase only. Never load the user's
// Chrome profile, production credentials or production task data.
test('one SALE and two DESIGNER MV3 sessions: shared new tasks, direct open and unchanged sale handoffs (emulator)', {timeout:90000},async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9095');
 const project='demo-khachoi-review',password='emulator-password-123',stamp=Date.now();
 const folder=await mkdtemp(join(tmpdir(),'khachoi-realtime-')),ext=join(folder,'extension');
 const browsers=[];
 const profile=async(role,displayName,suffix='')=>{
  const username=role.toLowerCase()+stamp+suffix;
  const response=await fetch('http://127.0.0.1:9095/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:username+'@task.local',password,returnSecureToken:true})});
  assert.equal(response.ok,true);const {localId:uid}=await response.json();
  const seeded=await fetch(`http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/users/${uid}`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{username:{stringValue:username},displayName:{stringValue:displayName},role:{stringValue:role},active:{booleanValue:true}}})});
  assert.equal(seeded.ok,true);return {uid,username,role,displayName};
 };
 try{
  const sale=await profile('SALE','Nguyễn Thị Dung'),designer=await profile('DESIGNER','Trần Văn Hùng'),designer2=await profile('DESIGNER','Nguyễn Văn Minh','2');
  const seeded=await fetch(`http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/system/conversationIndexV1`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{complete:{booleanValue:true}}})});assert.equal(seeded.ok,true);
  await cp(resolve('extension-dist'),ext,{recursive:true});
  const manifest=JSON.parse(await readFile(join(ext,'manifest.json'),'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');
  await writeFile(join(ext,'manifest.json'),JSON.stringify(manifest));
  // Headless Chrome keeps tabs visible. Drive visibility events explicitly in
  // this test-only copy; physical-browser focus remains a separate acceptance check.
  const content=(await readFile(join(ext,'content.js'),'utf8')).replace('mode:"closed"','mode:"open"');
  assert.ok(content.includes('document.visibilityState'));
  await writeFile(join(ext,'content.js'),content.replaceAll('document.visibilityState','(document.documentElement.dataset.testVisibility||document.visibilityState)'));
  const source=resolve('extension/worker.js');
  await build({configFile:false,root:resolve('extension'),envDir:false,publicDir:false,resolve:{alias:authSessionAlias},logLevel:'error',plugins:[{name:'local-firebase-only',transform(code,id){
   if(id.replaceAll('\\','/')!==source.replaceAll('\\','/'))return;
   return `import {connectAuthEmulator} from 'firebase/auth/web-extension';\nimport {connectFirestoreEmulator as connectLite} from 'firebase/firestore/lite';\nimport {getFirestore as fullDb,connectFirestoreEmulator as connectFull} from 'firebase/firestore';\n`+code.replace(/const app = initializeApp\(\{[\s\S]*?\}\);/,`const app=initializeApp({apiKey:'demo-key',projectId:'${project}',appId:'demo-app'});`).replace('const db = getFirestore(app);',"const db = getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:9095',{disableWarnings:true});connectLite(db,'127.0.0.1',8085);connectFull(fullDb(app),'127.0.0.1',8085);");
  }}],build:{outDir:ext,emptyOutDir:false,target:'chrome120',lib:{entry:source,name:'KhachOiTestWorker',formats:['iife'],fileName:()=> 'worker.js'},rollupOptions:{output:{inlineDynamicImports:true}}}});
  const session=async(user,host)=>{
   const context=await chromium.launchPersistentContext(join(folder,user.username),{channel:'chromium',headless:true,args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`,'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});browsers.push(context);
   const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
   const errors=[];worker.on('console',m=>{if(m.type()==='warning'||m.type()==='error')errors.push(m.text());});
   const extensionId=new URL(worker.url()).host,popup=await context.newPage();
   await popup.goto(`chrome-extension://${extensionId}/popup.html`);
   await popup.locator('#username').fill(user.username);await popup.locator('#password').fill(password);await popup.locator('#login button').click();
   await popup.waitForFunction(name=>document.querySelector('#who').textContent.includes(name),user.displayName);
   await popup.locator('details summary').click();await popup.locator('#handoffPreview').click();
   await popup.locator('#handoffPreviewPanel').waitFor({state:'visible'});
   assert.ok((await popup.locator('#handoffPreviewPanel .handoff-copy strong').textContent()).includes(user.displayName.split(' ').at(-1)));
   await popup.locator('#handoffPreviewPanel .handoff-close').click();
   await popup.locator('details summary').click();
   for(const tenant of ['in-dongduong.mysapogo.com','tui-giay-banh-mi-ha-noi.mysapo.net'])await context.route('https://'+tenant+'/**',r=>r.fulfill({contentType:'text/html',body:'<html><body>Isolated Sapo fixture</body></html>'}));
   const sapo=await context.newPage(),url=`https://${host}/admin/apps/${host.endsWith('.mysapo.net')?'social-channel/social':'socials-channel/facebook'}/all?conversationId=realtime-${stamp}`;
   await sapo.goto(url);
   await sapo.locator('#toggle').waitFor();
   const tabId=await worker.evaluate(async url=>(await chrome.tabs.query({url}))[0].id,url);
   return {context,worker,popup,sapo,url,errors,send:m=>popup.evaluate(m=>chrome.runtime.sendMessage(m),{...m,tabId})};
  };
  const s=await session(sale,'in-dongduong.mysapogo.com'),d=await session(designer,'tui-giay-banh-mi-ha-noi.mysapo.net'),d2=await session(designer2,'tui-giay-banh-mi-ha-noi.mysapo.net');
  // Wait for the server-confirmed initial baseline, not a sleep-based guess.
  await s.popup.waitForFunction(async uid=>(await chrome.storage.local.get('handoffSeenV1:'+uid))['handoffSeenV1:'+uid],sale.uid);
  for(const [session,user] of [[d,designer],[d2,designer2]])await session.popup.waitForFunction(async uid=>(await chrome.storage.local.get('designSeenV1:'+uid))['designSeenV1:'+uid],user.uid);
  const diagnostic=await s.send({type:'HANDOFF_DIAGNOSTICS'});assert.equal(diagnostic.diagnostics.status,'ready');assert.equal(diagnostic.diagnostics.accountUid,sale.uid);assert.equal(diagnostic.diagnostics.listenerUid,sale.uid);assert.equal(diagnostic.diagnostics.uidMatches,true);assert.ok(diagnostic.diagnostics.lastServerSnapshotAt>0);
  await s.popup.locator('details summary').click();await s.popup.locator('#handoffDiagnostics').click();
  assert.ok((await s.popup.locator('#handoffDiagnosticsResult').textContent()).includes('Snapshot server:'));
  assert.ok((await s.popup.locator('#handoffDiagnosticsResult').textContent()).includes(sale.uid));
  await s.popup.locator('details summary').click();
  await s.sapo.bringToFront();
  const current=await s.send({type:'CONTEXT'});assert.equal(current.ok,true,current.error);
  const created=await s.send({type:'CREATE',key:current.conversation.conversationKey,name:'Realtime emulator task'});assert.equal(created.created,true,created.error);
  const id=created.rows[0].id,key=current.conversation.conversationKey;
  await d.sapo.bringToFront();
  await d.sapo.locator('.handoff-badge.design').waitFor();
  await d2.sapo.locator('.handoff-badge.design').waitFor({state:'attached'});
  await d.sapo.locator('#handoff-notice').waitFor({state:'visible'});
  assert.ok((await d.sapo.locator('.handoff-copy strong').textContent()).includes('Hùng'));
  await d2.sapo.locator('#handoff-notice').waitFor({state:'visible'});
  assert.ok((await d2.sapo.locator('.handoff-copy strong').textContent()).includes('Minh'));
  for(const session of [d,d2]){
   assert.equal(await session.sapo.locator('.handoff-badge.design').textContent(),'1');
   const {diagnostics}=await session.send({type:'HANDOFF_DIAGNOSTICS'});
   assert.equal(diagnostics.listenerRole,'DESIGNER');assert.equal(diagnostics.status,'ready');assert.ok(diagnostics.lastServerSnapshotAt>0);assert.equal(diagnostics.unread,1);
  }
  const openedPage=d.context.waitForEvent('page');
  await d.sapo.locator('.handoff-design-next').click();
  const opened=await openedPage;await opened.waitForURL(s.url);await opened.locator('#toggle').waitFor();
  await d.sapo.locator('.handoff-badge.design').waitFor({state:'hidden'});
  await d2.sapo.locator('.handoff-badge.design').waitFor({state:'detached'});
  for(const session of [d,d2])assert.equal((await session.send({type:'HANDOFF_DIAGNOSTICS'})).diagnostics.unread,0);
  const openedTask=await fetch(`http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/tasks/${id}`,{headers:{Authorization:'Bearer owner'}});
  assert.equal(openedTask.ok,true);const {fields}=await openedTask.json();
  assert.equal(fields.linkClickCount.integerValue,'1');assert.equal(fields.updatedByUid.stringValue,designer.uid);assert.equal(fields.createdByUid.stringValue,sale.uid);assert.equal(fields.status.stringValue,'DESIGNING');assert.ok(fields.lastDesignOpenedAt.timestampValue);
  await s.sapo.bringToFront();
  let receive=s.sapo;
  for(const [status,group,previous,mode] of [['WAITING_DEPOSIT','deposit','DESIGNING','closed'],['WAITING_ORDER','order','WAITING_DEPOSIT','open'],['WAITING_DEPOSIT','deposit','WAITING_ORDER','hidden'],['WAITING_ORDER','order','WAITING_DEPOSIT','switch']]){
   let background;
   if(mode==='hidden'||mode==='switch'){
    background=await s.context.newPage();await background.goto('about:blank');await background.bringToFront();
    await receive.evaluate(()=>{document.documentElement.dataset.testVisibility='hidden';document.dispatchEvent(new Event('visibilitychange'));});
   }
   const result=await d.send({type:'SET_STATUS',id,expectedStatus:previous,status});assert.equal(result.changed,true,result.error);
   await receive.locator('.handoff-badge.'+group).waitFor();
   if(background){
    assert.equal(await receive.locator('#handoff-notice').isVisible(),false,'do not consume animation while the tab is hidden');
    if(mode==='switch'){
     receive=await s.context.newPage();await receive.goto(s.url+'-second-tab');await receive.locator('#toggle').waitFor();
    }else {await receive.bringToFront();await receive.evaluate(()=>{delete document.documentElement.dataset.testVisibility;document.dispatchEvent(new Event('visibilitychange'));});}
   }
   const notice=receive.locator('#handoff-notice');await notice.waitFor({state:'visible'});
   assert.ok((await notice.locator('.handoff-copy strong').textContent()).includes('Dung'));
   assert.ok(!(await notice.textContent()).includes('Hùng'));
   await notice.locator('.handoff-item.'+group).click();
   await receive.locator('#work-side .work-row').filter({hasText:'Realtime emulator task'}).waitFor();
   await receive.locator('.handoff-badge.'+group).waitFor({state:'hidden'});
   if(mode!=='closed')await receive.locator('#close').click();
   if(background)await background.close();
  }
  await s.sapo.reload();
  await s.sapo.locator('#toggle').waitFor();
  assert.equal(await s.sapo.locator('.handoff-badge').count(),0,'acknowledged notifications stay cleared on reload');
  assert.equal(await d.sapo.locator('.handoff-badge').count(),0,'DESIGNER does not receive SALE notifications');
  for(const session of [s,d,d2])assert.ok(!session.errors.some(e=>/permission|index|WebChannel|transport errored/i.test(e)),session.errors.join('\n'));
 }finally{
  for(const context of browsers)await context.close();
  assert.ok(folder.startsWith(join(tmpdir(),'khachoi-realtime-')));
  await rm(folder,{recursive:true,force:true});
 }
});
