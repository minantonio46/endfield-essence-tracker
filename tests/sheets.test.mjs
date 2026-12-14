import test from 'node:test';
import assert from 'node:assert/strict';
import snapshot from '../docs/catalog-snapshot.mjs';
import {catalogKey,loadCatalog,reloadCatalog} from '../docs/catalog-state.mjs';
import {calc} from '../docs/logic.mjs';
import {parsePublishedCsv,publishedTabGids} from '../docs/sheets.mjs';
const csv=rows=>rows.map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(',')).join('\r\n');
const response=rows=>new Response(csv(rows),{headers:{'content-type':'text/csv'}});
const tabFor=u=>Object.entries(publishedTabGids).find(([,g])=>g===u.searchParams.get('gid'))?.[0];
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
test('blank offline profile sees full public catalog; no holdings, notes or favorites are bundled',()=>{
 const {game,checkedAt}=loadCatalog();
 assert.equal(checkedAt,null);
 assert.equal(game.individualWeapons.length,87);
 assert.equal(game.areas.length,14);
 assert(game.areas.includes('옛 댐'));
 assert(game.rows.every(r=>r[3]===''));
 assert.equal(calc({rows:game.rows,notes:{},weapons:game.weapons}).num,0);
});
test('three CORS reads, no credentials; refresh adds a valid row and does not modify player storage',async()=>{
 const saved=memory();saved.setItem('player','synthetic record');
 const tabs=structuredClone(snapshot);tabs['무기'][1][0]+=' (테스트)';
 const seen=new Set();
 const next=await reloadCatalog(loadCatalog(),saved,async(url,init)=>{
  assert.equal(url.origin,'https://docs.google.com');assert.equal(init.credentials,'omit');assert.equal(init.mode,'cors');
  assert.equal(init.redirect,'follow');assert.equal(url.searchParams.get('single'),'true');assert.equal(url.searchParams.get('output'),'csv');
  const t=tabFor(url);assert(t);seen.add(t);return response(tabs[t]);
 });
 assert.equal(seen.size,3);assert(next.changed);assert(next.cached);
 assert.equal(loadCatalog(saved).game.individualWeapons[0][0],next.state.game.individualWeapons[0][0]);
 assert.match(loadCatalog(saved).game.individualWeapons[0][4],/테스트/);
 assert.equal(saved.getItem('player'),'synthetic record');
});
test('invalid, HTML, and truncated feeds do not replace an already valid cache',async()=>{
 const saved=memory();
 const current=await reloadCatalog(loadCatalog(),saved,async u=>response(snapshot[tabFor(u)]));
 const before=saved.getItem(catalogKey);
 assert(!current.changed);
 const bad=[()=>new Response('<html/>',{headers:{'content-type':'text/html'}}),
  ()=>response(snapshot['무기'].slice(0,6)),()=>new Response('missing',{status:404})];
 for(const f of bad){
  await assert.rejects(reloadCatalog(current.state,saved,async u=>tabFor(u)==='무기'?f():response(snapshot[tabFor(u)])));
  assert.equal(saved.getItem(catalogKey),before);
 }
 saved.setItem(catalogKey,'{bad');
 assert.equal(loadCatalog(saved).game.individualWeapons.length,87);
});
test('CSV parses BOM, embedded line breaks, escaped quotes and comma lists',()=>{
 assert.deepEqual(parsePublishedCsv('\ufeff"id","a,b","test""ok"\r\n2,,"line\nbreak"'),[['id','a,b','test"ok'],['2','','line\nbreak']]);
 assert.throws(()=>parsePublishedCsv('"never closed'));
});
