import test from 'node:test';
import assert from 'node:assert/strict';
import {parseConversation,taskMatches,isOpenTask,normalizedName,makeTask} from '../src/lib/conversation.mjs';
const a='https://tui-giay-banh-mi-ha-noi.mysapo.net/admin/apps/social-channel/social/all?conversationId=abc123&tenant=tui-giay-banh-mi-ha-noi.mysapo.net';
const b='https://in-dongduong.mysapogo.com/admin/apps/socials-channel/facebook/all?conversationId=abc123&tenant=in-dongduong.mysapogo.com';
test('both Sapo routes; separate tenants',()=>{assert.equal(parseConversation(a).conversationId,'abc123');assert.ok(parseConversation(b));assert.notEqual(parseConversation(a).conversationKey,parseConversation(b).conversationKey);});

test('actual In Dong Duong host retains its own identity and manifest coverage',async()=>{
 const actual=b.replaceAll('in-dongduong','in-dong-duong');
 const c=parseConversation(actual);
 assert.equal(c.tenant,'in-dong-duong.mysapogo.com');
 assert.notEqual(c.conversationKey,parseConversation(b).conversationKey,'Do not merge tenants or rewrite existing task keys');
 assert.ok(taskMatches({url:actual},c));
 assert.ok(!taskMatches({url:b},c));
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url),'utf8'));
 for(const domain of ['mysapogo.com','mysapo.net']){
  assert.ok(manifest.host_permissions.includes('https://*.'+domain+'/*'));
  assert.ok(manifest.content_scripts.some(s=>s.matches.includes('https://*.'+domain+'/admin/apps/*')));
 }
 assert.ok(!manifest.host_permissions.includes('https://*/*'));
});
test('legacy URLs and changed filters / query order',()=>{const other=new URL(a);other.pathname='/admin/apps/social-channel/facebook/unread';other.search='?tenant='+other.hostname+'&foo=1&conversationId=abc123';assert.ok(taskMatches({url:other.href},parseConversation(a)));assert.ok(!taskMatches({url:b},parseConversation(a)));});
test('list, unrelated site, misleading host, wrong tenant, duplicate id',()=>{for(const url of [a.split('?')[0],a.replace('mysapo.net','mysapo.net.evil.test'),a.replace('/social-channel/','/products/'),a.replace('https:','http:'),a+'&conversationId=other',a.replace(/tenant=.*/,'tenant=other.mysapo.net'),'not a link'])assert.equal(parseConversation(url),null,url);});
test('tenant can be inferred from trusted host',()=>assert.equal(parseConversation(a.replace(/&tenant=.*/, '')).tenant,'tui-giay-banh-mi-ha-noi.mysapo.net'));
test('new task compatible with legacy fields',()=>{const stamp={test:true};const t=makeTask('  In tem  ',a,{uid:'u',active:true,role:'SALE',displayName:'Sale'},stamp,'EXTENSION');assert.equal(t.name,'In tem');assert.equal(t.url,a);assert.equal(t.createdByUid,'u');assert.equal(t.createdAt,stamp);assert.equal(t.status,'DESIGNING');assert.equal(t.linkClickCount,0);assert.equal(t.conversationKey,parseConversation(a).conversationKey);assert.equal(t.creationOrigin,'EXTENSION');assert.ok(isOpenTask(t));});
test('invalid user and duplicate normalization',()=>{assert.throws(()=>makeTask('a',a,{uid:'u',active:false},0));assert.equal(normalizedName('  IN   Tem '),normalizedName('in tem'));assert.ok(!isOpenTask({status:'SAPO_ORDERED'}));});

import {historyTime,conversationMetadata} from '../src/lib/conversation.mjs';
test('legacy history metadata preserves timestamp and tenant',()=>{assert.equal(historyTime({seconds:12,nanoseconds:500000000}),12500);assert.equal(conversationMetadata({url:a,createdAt:{seconds:12}}).conversationSortMs,12000);assert.equal(conversationMetadata({url:b}).conversationSortMs,0);assert.equal(conversationMetadata({url:'https://example.com'}),null);});
