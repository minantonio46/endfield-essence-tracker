import assert from 'node:assert/strict';
import {quickBatch, undoQuickBatch, quickLevels, quickLimit, quickDefaultRows, quickUnstarted, owned} from '../docs/logic.mjs';
const a=['힘','궁충','방출'],b=['민첩','물리','강공'];
const rows=[{k:'a',a:a[0],b:a[1],c:a[2],note:'O113'},{k:'b',a:b[0],b:b[1],c:b[2],note:''}];
const entry=(options=a,levels=[6,6,3])=>({options,levels});
const original={b:'O111',other:'메모'};
const {next,changes}=quickBatch(rows,[...Array(5).fill(entry()),entry(b)],original);
assert.deepEqual(quickLevels,[6,6,3]);
assert.equal(owned(next.a),6);
assert.equal(next.a,'O113, '+Array(5).fill('O663').join(', '));
assert.equal(next.b,'O111, O663');
assert.deepEqual(undoQuickBatch(next,changes),original);
assert.equal(undoQuickBatch({...next,a:'edited'},changes),null);
assert.equal(quickLimit,10);
assert.equal(quickDefaultRows,3);
const blank={...entry(['','','']),blank:quickUnstarted(['','',''],[1,1,1])};
const onlyLocked={...entry(['',a[1],''],[1,1,1]),blank:quickUnstarted(['',a[1],''],[1,1,1],1)};
assert.equal(blank.blank,true);
assert.equal(onlyLocked.blank,true);
assert.equal(quickUnstarted([a[0],a[1],''],[1,1,1],1),false);
assert.equal(quickUnstarted(['',a[1],''],[2,1,1],1),false);
assert.deepEqual(quickBatch(rows,[blank,entry(),onlyLocked],original),quickBatch(rows,[entry()],original));
assert.throws(()=>quickBatch(rows,[blank,onlyLocked,blank],original),/한 행 이상/);
assert.throws(()=>quickBatch(rows,[blank,blank,entry([a[0],'',a[2]])],original),/3번째 기질의 옵션/);
const ten=quickBatch(rows,Array(10).fill(entry()),original);
assert.equal(owned(ten.next.a),11);
assert.deepEqual(undoQuickBatch(ten.next,ten.changes),original);
assert.throws(()=>quickBatch(rows,Array(11).fill(entry()),original),/1~10/);
assert.throws(()=>quickBatch(rows,[entry(a,[6,6,4])],original),/레벨/);
assert.throws(()=>quickBatch(rows,[entry(a,[7,6,3])],original),/레벨/);
assert.throws(()=>quickBatch(rows,[entry(a,[6,7,3])],original),/레벨/);
assert.throws(()=>quickBatch(rows,[entry([a[0],'',a[2]])],original),/옵션/);
assert.throws(()=>quickBatch(rows,[entry()],{a:'X'.repeat(150)}),/150자/);
assert.deepEqual(original,{b:'O111',other:'메모'});
console.log('Ten-entry limit, 6/6/3, duplicates, legacy note, atomic validation, and undo verified');

const {farmOptionLists,quickFarmLists,rankFarms}=await import('../docs/farm.mjs');
const allFirsts=['힘','민첩','지능','의지'];
const combos=allFirsts.flatMap(a=>[
 {a,b:'공격',c:'강공',mask:1,deficit:1},
 {a,b:'충전',c:'방출',mask:1,deficit:2},
 {a,b:'치명',c:'기예',mask:2,deficit:1},
 {a,b:'',c:'강공',mask:1,deficit:0}
]);
const pool=farmOptionLists(combos,1);
assert.deepEqual(pool,[allFirsts,['공격','충전'],['강공','방출']]);
assert.deepEqual(farmOptionLists(combos,2),[allFirsts,['치명'],['기예']]);
assert.equal(farmOptionLists(combos)[1].length,3);
const full=farmOptionLists(combos);
assert.deepEqual(quickFarmLists(pool,['힘','민첩'],null,full),full);
assert.deepEqual(quickFarmLists(pool,['힘','힘','지능'],null,full),full);
assert.deepEqual(quickFarmLists(pool,['힘','민첩','의지'],{slot:2,value:'공격'},full),[['힘','민첩','의지'],['공격'],['강공','방출','기예']]);
assert.deepEqual(quickFarmLists(pool,[],{slot:3,value:'방출'},full),[allFirsts,['공격','충전','치명'],['방출']]);
assert.deepEqual(quickFarmLists(pool,[],{slot:3,value:'기예'},full),full);
const ranked=rankFarms({rows:combos,areas:['A','B'],areaZone:()=>''});
assert.equal(ranked.length,2);
for(const preset of ranked){
 const options=quickFarmLists(farmOptionLists(combos,preset.name==='A'?1:2),preset.firsts,{slot:preset.slot,value:preset.locked},full);
 assert.deepEqual(options[0],preset.firsts);
 assert.deepEqual(options[preset.slot-1],[preset.locked]);
 assert.deepEqual(options[preset.slot===2?2:1],full[preset.slot===2?2:1]);
 assert.deepEqual(preset.random,options[preset.slot===2?2:1]);
 assert.equal(preset.outcomes,3*preset.random.length);
}
console.log('Regional lock choices, exact three first-options, and unrestricted rolled slots verified');

const {quickReview}=await import('../docs/logic.mjs');
const detail={pairKey:'shared'};
const sharedPool={goal:1,surplus:0};
const pooledRows=[
 {...rows[0],goal:2,note:'O113, O, 비고',mask:1,pool:sharedPool,detail},
 {...rows[0],k:'other',b:'강타',goal:1,note:'O333',mask:2,pool:sharedPool,detail}
];
const alt=['힘','강타','방출'];
const replace={kind:'replace',index:0,note:pooledRows[0].note};
assert.equal(quickReview(pooledRows,[entry()]).groups[0].review,false);
const review=quickReview(pooledRows,[entry(),entry(alt),entry(['','',''])]);
assert.equal(review.groups.length,2);
assert.equal(review.groups[0].review,true);
assert.equal(review.groups[0].pool.after,2);
assert.deepEqual(review.groups[0].bag.map(x=>x.code),['O113','O']);
assert.match(review.groups[0].incoming[0].hint,/교체 후보/);
const choices=[{...entry(),choice:replace},{...entry(),choice:{kind:'skip'}},entry(alt)];
const applied=quickBatch(pooledRows,choices,{});
assert.equal(applied.next.a,'O663, O, 비고');
assert.equal(applied.next.other,'O333, O663');
assert.deepEqual(applied.counts,{added:1,replaced:1,skipped:1});
assert.deepEqual(undoQuickBatch(applied.next,applied.changes),{});
assert.equal(quickReview(pooledRows,choices).groups[0].pool.after,1);
assert.throws(()=>quickBatch(pooledRows,[{...entry(),choice:replace},{...entry(),choice:replace}],{}),/중복/);
assert.throws(()=>quickBatch(pooledRows,[{...entry(),choice:replace}],{a:'O222, O'}),/바뀌었거나/);
assert.throws(()=>quickBatch(pooledRows,[entry(alt)],{},1),/옵션 조합/);
assert.deepEqual(quickBatch(pooledRows,[{...entry(),choice:{kind:'skip'}}],{}),{next:{},changes:[],counts:{added:0,replaced:0,skipped:1}});
assert.equal(quickBatch(pooledRows,[{...entry(),choice:{kind:'replace',index:1,note:pooledRows[0].note}}],{}).next.a,'O113, O663, 비고');
console.log('Quick review: shared targets, excess, comparison, explicit skip and swap, stale/duplicate swaps, mixed legacy notes, and undo verified');

const {loadCatalog}=await import('../docs/catalog-state.mjs');
const catalogSnapshot=loadCatalog().game;
const stock=catalogSnapshot.rows.map(([a,b,c,n,mask])=>({a,b,c,mask}));
const baseMask=2**catalogSnapshot.areas.indexOf('거점 지역');
const viableMask=2**catalogSnapshot.areas.indexOf('오리지늄 연구구역');
assert.deepEqual(farmOptionLists(stock,baseMask)[1],['공증','궁충','냉기','아강','아피','열기','자연','전기']);
const regional=farmOptionLists(stock,baseMask), global=farmOptionLists(stock);
assert(!regional[1].includes('물리'));
assert(farmOptionLists(stock,viableMask)[1].includes('물리'));
const physical=stock.find(r=>r.b==='물리'&&r.mask&viableMask&&regional[2].includes(r.c));
assert(physical);
assert(!(physical.mask&baseMask));
const resultLists=quickFarmLists(regional,[],{slot:3,value:physical.c},global);
assert(resultLists[1].includes('물리'));
assert.deepEqual(resultLists[2],[physical.c]);
const item=entry([physical.a,physical.b,physical.c]), physicalRows=[{...physical,k:'physical',note:''}];
assert.equal(quickReview(physicalRows,[item]).groups[0].row.k,'physical');
assert.equal(quickBatch(physicalRows,[item],{}).next.physical,'O663');
console.log('Real catalog: physical roll outside regional filter appears, reviews and registers');
