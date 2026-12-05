import { build, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { rm, mkdir, copyFile } from 'node:fs/promises';
import {authSessionAlias} from './buildConfig.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const ext = resolve(root,'extension'), outDir = resolve(root,'extension-dist');
const env = {...loadEnv('production',root,'VITE_'),...process.env};
for(const key of ['VITE_FIREBASE_API_KEY','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID']) {
  if(!env[key]) throw new Error('Thiếu ' + key + ' trong .env.local hoặc biến môi trường.');
}
await rm(outDir,{recursive:true,force:true});
await mkdir(outDir,{recursive:true});
const common = {configFile:false,root:ext,envDir:root,base:'./',publicDir:false,resolve:{alias:authSessionAlias},build:{outDir,emptyOutDir:false,target:'chrome120'}};
await build({...common,build:{...common.build,rollupOptions:{input:resolve(ext,'popup.html')}}});
for(const name of ['worker','content']) {
  await build({...common,build:{...common.build,lib:{entry:resolve(ext,name+'.js'),name:'KhachOi'+name,formats:['iife'],fileName:()=>name+'.js'},rollupOptions:{output:{inlineDynamicImports:true}}}});
}
await copyFile(resolve(ext,'manifest.json'),resolve(outDir,'manifest.json'));
await copyFile(resolve(root,'public/icons/icon-128.png'),resolve(outDir,'icon-128.png'));
console.log('Extension: '+outDir);
