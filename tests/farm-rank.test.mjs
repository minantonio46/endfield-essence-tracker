import assert from 'node:assert/strict';
import {farmOptionLists,rankFarms} from '../docs/farm.mjs';

const firsts=['힘','민첩','의지'];
const areas=['지역 A','지역 B'];
const rows=firsts.flatMap((a,i)=>[
 {a,b:'공격',c:'강공',mask:1,deficit:i===0?1:0},
 {a,b:'충전',c:'방출',mask:2,deficit:i===0?1:0},
 {a,b:'치명',c:'기예',mask:2,deficit:0},
 {a,b:'충전',c:'절단',mask:0,deficit:i===0?1:0},
]);
const [b,a]=rankFarms({rows,areas,areaZone:()=>''});
assert.equal(b.name,areas[1]);
assert.equal(a.name,areas[0]);
assert.equal(b.slot,2);
assert.equal(b.locked,'충전');
assert(!farmOptionLists(rows,2)[2].includes('절단'));
assert.deepEqual(b.random,['강공','방출','기예','절단']);
assert.equal(b.hits/b.outcomes,2/12);
assert.equal(a.hits/a.outcomes,1/9);
// Reproduce the old candidate restriction to verify it put A ahead of B.
const oldBest=mask=>{
 const [,seconds,thirds]=farmOptionLists(rows,mask);
 return Math.max(...[...seconds.map(b=>[b,thirds,2]),...thirds.map(c=>[c,seconds,3])].map(([fixed,rolls,slot])=>{
  const hits=rows.filter(r=>r.deficit>0&&(slot===2?r.b===fixed&&rolls.includes(r.c):r.c===fixed&&rolls.includes(r.b))).length;
  return hits/(3*rolls.length);
 }));
};
assert.equal(oldBest(1),1/3);
assert.equal(oldBest(2),1/6);
const offFilterOnly=rows.map(r=>({...r,deficit:r.mask===0&&r.a==='힘'?1:0}));
assert.equal(rankFarms({rows:offFilterOnly,areas,areaZone:()=>''})[0].hits,1);
assert.deepEqual(rankFarms({rows:[],areas,areaZone:()=>''}),[]);
