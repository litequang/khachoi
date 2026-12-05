import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';
import {authSessionAlias} from '../extension/buildConfig.mjs';
import {KHACHOI_EXTENSION_ID,WEB_SESSION_TYPE} from '../src/lib/extensionSessionConfig.mjs';

test('web session login: real MV3 external bridge, Firebase emulator validation, roles, persistence and no credential leaks',{timeout:150000},async()=>{
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9095');
 const project='demo-khachoi-review',origin=`https://${project}.web.app`,password='test-session-password-123',stamp=Date.now();
 const folder=await mkdtemp(join(resolve('node_modules'),'.khachoi-web-session-')),ext=join(folder,'extension'),web=join(folder,'web');
 let context;
 const seed=async(role,active=true)=>{
  const email=role.toLowerCase()+stamp+(active?'':'disabled')+'@task.local';
  const response=await fetch('http://127.0.0.1:9095/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.ok(response.ok);const {localId:uid}=await response.json();
  const profile=await fetch(`http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/users/${uid}`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{displayName:{stringValue:'Session '+role},role:{stringValue:role},active:{booleanValue:active}}})});assert.ok(profile.ok);
  return {email,uid,role};
 };
 try{
  const users=await Promise.all(['SALE','DESIGNER','ADMIN'].map(r=>seed(r))),disabled=await seed('SALE',false);
  await cp(resolve('extension-dist'),ext,{recursive:true});
  const manifest=JSON.parse(await readFile(join(ext,'manifest.json'),'utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*',origin+'/*');manifest.externally_connectable.matches=[origin+'/extension-login*'];
  await writeFile(join(ext,'manifest.json'),JSON.stringify(manifest));
  const workerSource=resolve('extension/worker.js');
  await build({configFile:false,root:resolve('extension'),envDir:false,publicDir:false,logLevel:'error',resolve:{alias:authSessionAlias},plugins:[{name:'session-local-firebase',transform(code,id){
   if(id.replaceAll('\\','/')!==workerSource.replaceAll('\\','/'))return;
   return `import {connectAuthEmulator} from 'firebase/auth/web-extension';\nimport {connectFirestoreEmulator as connectLite} from 'firebase/firestore/lite';\nimport {getFirestore as fullDb,connectFirestoreEmulator as connectFull} from 'firebase/firestore';\n`+code.replace(/const app = initializeApp\(\{[\s\S]*?\}\);/,`const app=initializeApp({apiKey:'demo-key',projectId:'${project}',appId:'demo-app'});`).replace('const db = getFirestore(app);',"const db = getFirestore(app);connectAuthEmulator(auth,'http://127.0.0.1:9095',{disableWarnings:true});connectLite(db,'127.0.0.1',8085);connectFull(fullDb(app),'127.0.0.1',8085);").replace('validateWebSession(app,session)',"validateWebSession(app,session,{configureAuth:a=>connectAuthEmulator(a,'http://127.0.0.1:9095',{disableWarnings:true}),configureDb:d=>connectLite(d,'127.0.0.1',8085)})");
  }}],build:{outDir:ext,emptyOutDir:false,target:'chrome120',lib:{entry:workerSource,name:'KhachOiSessionTest',formats:['iife'],fileName:()=> 'worker.js'},rollupOptions:{output:{inlineDynamicImports:true}}}});
  const entry=join(folder,'index.html');
  const component=resolve('src/pages/ExtensionLogin.tsx').replaceAll('\\','/'),firebase=resolve('src/lib/firebase.ts').replaceAll('\\','/');
  await writeFile(entry,`<div id="root"></div><script type="module">import {createRoot} from '${resolve('node_modules/react-dom/client.js').replaceAll('\\','/')}';import {createElement} from '${resolve('node_modules/react/index.js').replaceAll('\\','/')}';import {ExtensionLogin} from '${component}';import {auth} from '${firebase}';import {signInWithEmailAndPassword,signOut} from '${resolve('node_modules/firebase/auth/dist/esm/index.esm.js').replaceAll('\\','/')}';globalThis.__testWebAuth={login:(email,password)=>signInWithEmailAndPassword(auth,email,password).then(()=>{}),logout:()=>signOut(auth),session:()=>({uid:auth.currentUser.uid,refreshToken:auth.currentUser.refreshToken})};createRoot(document.getElementById('root')).render(createElement(ExtensionLogin));</script>`);
  await build({configFile:false,root:folder,envDir:false,publicDir:false,logLevel:'error',esbuild:{jsx:'automatic'},define:{'import.meta.env.VITE_FIREBASE_API_KEY':JSON.stringify('demo-key'),'import.meta.env.VITE_FIREBASE_PROJECT_ID':JSON.stringify(project),'import.meta.env.VITE_FIREBASE_APP_ID':JSON.stringify('demo-app')},plugins:[{name:'session-web-auth-emulator',transform(code,id){if(id.replaceAll('\\','/')!==firebase)return;return `import {connectAuthEmulator} from 'firebase/auth';\n`+code+`\nconnectAuthEmulator(auth,'${origin}',{disableWarnings:true});`;}}],build:{outDir:web,rollupOptions:{input:entry}}});
  const files=new Map();
  async function collect(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())await collect(p);else files.set('/'+relative(web,p).replaceAll('\\','/'),p);}}await collect(web);
  async function open(){
   context=await chromium.launchPersistentContext(join(folder,'profile'),{channel:'chromium',headless:true,args:[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`,'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
   await context.route(origin+'/**',async route=>{const url=new URL(route.request().url()),pathname=url.pathname;
    // Same-origin test proxy avoids public-origin -> loopback restrictions;
    // only the test process contacts the local Auth emulator, never production.
    if(/^\/(identitytoolkit|securetoken)\.googleapis\.com\//.test(pathname)){const response=await route.fetch({url:'http://127.0.0.1:9095'+pathname+url.search});return route.fulfill({response});}
    const path=pathname==='/extension-login'?files.get('/index.html'):files.get(pathname);if(!path)return route.fulfill({status:404,body:'Not found'});await route.fulfill({path});});
   const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');assert.equal(new URL(worker.url()).host,KHACHOI_EXTENSION_ID);
   const popup=await context.newPage();await popup.goto(`chrome-extension://${KHACHOI_EXTENSION_ID}/popup.html`);return {worker,popup};
  }
  let {worker,popup}=await open();
  // Existing first-party web sign-in is restored by a new bridge tab.
  for(const user of users){
   const webTab=await context.newPage();await webTab.goto(origin+'/extension-login');
   await webTab.waitForFunction(()=>globalThis.__testWebAuth);
   await webTab.evaluate(({email,password})=>__testWebAuth.login(email,password),{email:user.email,password});await webTab.close();
   if(user!==users[0]){await popup.locator('#logout').click();await popup.locator('#loginWeb').waitFor({state:'visible'});}
   const opened=context.waitForEvent('page');await popup.locator('#loginWeb').click();const bridge=await opened;
   await bridge.waitForURL(origin+'/extension-login#*');await bridge.getByText(user.email,{exact:true}).waitFor();
   assert.equal(await bridge.getByRole('button',{name:'Dùng tài khoản này'}).isEnabled(),true);
   const requestURL=bridge.url();
   await bridge.getByRole('button',{name:'Dùng tài khoản này'}).click();
   await bridge.getByText('Đã kết nối tài khoản.',{exact:false}).waitFor();
   assert.ok(!bridge.url().includes('#'));
   await popup.waitForFunction(()=>document.querySelector('#who').textContent.includes('Session'));
   const status=await popup.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}));assert.equal(status.user.uid,user.uid);assert.equal(status.user.role,user.role);
   const stored=await worker.evaluate(()=>chrome.storage.session.get(null));assert.ok(!JSON.stringify(stored).includes('refreshToken'));assert.equal(stored.webSessionRequestV1,undefined);
   // A successful request cannot be replayed, even from the same web page.
   const replay=await bridge.evaluate(({id,type,request,project,uid})=>new Promise(resolve=>chrome.runtime.sendMessage(id,{type,request,projectId:project,session:{uid,refreshToken:'never-a-real-token'}},resolve)),{id:KHACHOI_EXTENSION_ID,type:WEB_SESSION_TYPE,request:new URLSearchParams(new URL(requestURL).hash.slice(1)).get('request'),project,uid:user.uid});assert.equal(replay.ok,false);
   await bridge.close();
  }
  // Reject an inactive web account while preserving the extension's admin.
  const admin=users[2];await popup.evaluate(()=>chrome.runtime.sendMessage({type:'LOGIN_WEB'}));
  const bad=context.pages().find(p=>p.url().startsWith(origin+'/extension-login#'))||await context.waitForEvent('page');
  await bad.waitForFunction(()=>globalThis.__testWebAuth);
  await bad.getByText(admin.email,{exact:true}).waitFor();
  const forged=await bad.evaluate(({id,type,project})=>new Promise(resolve=>chrome.runtime.sendMessage(id,{type,projectId:project,request:new URLSearchParams(location.hash.slice(1)).get('request'),session:{...__testWebAuth.session(),uid:'forged-uid'}},resolve)),{id:KHACHOI_EXTENSION_ID,type:WEB_SESSION_TYPE,project});assert.equal(forged.ok,false);
  assert.equal((await popup.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}))).user.uid,admin.uid);
  await bad.evaluate(({email,password})=>__testWebAuth.login(email,password),{email:disabled.email,password});
  await bad.getByText(disabled.email,{exact:true}).waitFor();await bad.getByRole('button',{name:'Dùng tài khoản này'}).click();await bad.getByRole('alert').waitFor();
  assert.equal((await popup.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}))).user.uid,admin.uid);
  await bad.close();await context.close();
  ({worker,popup}=await open());
  await popup.waitForFunction(()=>document.querySelector('#who').textContent.includes('Session ADMIN'));
  assert.equal((await popup.evaluate(()=>chrome.runtime.sendMessage({type:'CONTEXT'}))).user.uid,admin.uid);
 }finally{if(context)await context.close();await rm(folder,{recursive:true,force:true});}
});
