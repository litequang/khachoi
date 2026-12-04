import test from 'node:test';
import assert from 'node:assert/strict';
import {mountHandoffNotice} from './handoffNotice.js';
function element(){
 const classes=new Set();
 return {hidden:true,children:[],classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k);},remove(k){classes.delete(k);},contains(k){return classes.has(k);}},replaceChildren(){this.children=[];},append(...children){this.children.push(...children);},setAttribute(){}};
}
test('notice stays visible after 5 seconds, updates counts and dismisses explicitly',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const previous=globalThis.document;
 globalThis.document={createElement:element};
 t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 const el=element(),badges=element();
 let opened=null;
 const notice=mountHandoffNotice(el,badges,{onOpen:g=>{opened=g;notice.dismiss();},motion:()=>true});
 const data={displayName:'Nguyễn Thị Dung',deposit:2,order:0,newDeposit:2,newOrder:0};
 assert.equal(notice.update(data,true),true);
 assert.equal(el.hidden,false);
 assert.equal(el.classList.contains('handoff-animate'),true);
 t.mock.timers.tick(15000);
 assert.equal(el.hidden,false);
 assert.equal(el.classList.contains('handoff-animate'),false);
 notice.update({...data,deposit:3,newDeposit:3},true);
 assert.equal(badges.children[0].textContent,'3');
 t.mock.timers.tick(15000);
 assert.equal(el.hidden,false);
 el.children.find(c=>c.className==='handoff-later').onclick();
 assert.equal(el.hidden,true);
 assert.equal(badges.hidden,false);
 notice.update({...data,order:1,newOrder:1},true);
 el.children.find(c=>c.className==='handoff-item order').onclick();
 assert.equal(opened,'order');
 assert.equal(el.hidden,true);
 notice.update(data,true);
 notice.update({...data,newDeposit:0},false);
 assert.equal(el.hidden,true);
 assert.equal(badges.hidden,true);
});
