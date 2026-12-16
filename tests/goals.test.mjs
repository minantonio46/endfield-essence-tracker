import assert from 'node:assert/strict';
import {calc,weaponEssenceCoverage,sortWeaponRows,matchesEssenceStatus} from '../docs/logic.mjs';
import {defaultGoals,makeGoal,readGoals} from '../docs/goals.mjs';
import {rankFarms} from '../docs/farm.mjs';

const settings={base:1,actual:true,grades:{...defaultGoals().grades,6:3,4:1},offsets:{'~힘,강공':2,'힘,냉기,강공':-1}};
const weapons=[
 {name:'A',a:'힘',b:'물리',c:'강공',grade:4,count:4},
 {name:'B',a:'힘',b:'물리',c:'강공',grade:6,count:0},
 {name:'C',a:'힘',b:'',c:'강공',grade:4,count:1},
 {name:'Invalid',a:'힘',b:'물리',c:'강공',grade:1,count:99},
];
const goal=makeGoal(settings,weapons,x=>x.count);
const exact=goal('힘,물리,강공','힘','물리','강공');
assert.equal(exact.goal,8);
assert.deepEqual(exact.perWeapon.map(x=>x.quantity),[4,3]);
assert.equal(exact.poolGoal,3);
assert.equal(goal('힘,냉기,강공','힘','냉기','강공').goal,0);
assert.equal(makeGoal({...settings,actual:false},weapons,w=>w.count)('힘,물리,강공','힘','물리','강공').goal,5);

const rows=[['힘','물리','강공','OOOOOOO',1],['힘','냉기','강공','OO',1]];
let calculated=calc({rows,notes:{},weapons:[],goal});
assert.deepEqual([calculated.goalTotal,calculated.goalFilled,calculated.goalRows,calculated.done],[11,9,2,0]);
assert.deepEqual(calculated.rows.map(x=>x.deficit),[2,1]);
assert.equal(calculated.rows[0].pool,calculated.rows[1].pool);
calculated=calc({rows,notes:{'힘,물리,강공':'OOOOOOOOO'},weapons:[],goal});
assert.deepEqual([calculated.goalTotal,calculated.goalFilled,calculated.goalRows,calculated.done],[11,11,2,2]);

assert.deepEqual(weaponEssenceCoverage(calculated.rows)(weapons[0]),{ess:9,essGoal:8});
assert.deepEqual(weaponEssenceCoverage(calculated.rows)(weapons[2]),{ess:3,essGoal:3});
assert.deepEqual(readGoals({...settings,grades:{1:9,2:7,...settings.grades}},()=>true),settings);

const twoGoals=calc({rows:[['힘','물리','강공','OOOOO',1],['힘','냉기','강공','O',1]],notes:{},weapons:[],goal:k=>({goal:k.includes('물리')?2:4})});
assert.deepEqual([twoGoals.goalFilled,twoGoals.goalTotal],[3,6]);
const noGoals=calc({rows,notes:{},weapons:[],goal:()=>({goal:0,poolGoal:0})});
assert.deepEqual([noGoals.goalFilled,noGoals.goalTotal,noGoals.goalRows,noGoals.done],[0,0,0,0]);
assert.deepEqual(readGoals(JSON.parse(JSON.stringify(settings)),()=>true),settings);
assert.throws(()=>readGoals({...settings,base:-1},()=>true));

const farmRows=['힘','지능','의지'].flatMap(a=>['물리','냉기'].map(b=>({a,b,c:'강공',w:'',note:'',mask:1,goal:0,detail:{poolWeapons:[]},deficit:a==='힘'?1:0})));
assert.equal(rankFarms({rows:farmRows,areas:['테스트'],areaZone:()=>'',owned:()=>0,target:()=>0})[0].hits,1);
console.log('Per-weapon max, shared 1·3 pools, no double credit, capped progress, zero goals, JSON and farm recomputation pass');

const sorting=[
 {name:'Zulu',star:false,ess:0,qty:0,mask:7},
 {name:'Bravo',star:true,ess:9,qty:4,mask:1},
 {name:'Alpha',star:false,ess:2,qty:2,mask:1},
];
assert.deepEqual(sortWeaponRows([...sorting],{key:'name',direction:1}).map(x=>x.name),['Bravo','Alpha','Zulu']);
assert.deepEqual(sortWeaponRows([...sorting],{key:'name',direction:-1}).map(x=>x.name),['Bravo','Zulu','Alpha']);
assert.deepEqual(sortWeaponRows([...sorting],{key:'essence',direction:-1}).map(x=>x.name),['Bravo','Alpha','Zulu']);
assert.deepEqual(sortWeaponRows([...sorting],{key:'regions',direction:-1}).map(x=>x.name),['Bravo','Zulu','Alpha']);
assert.deepEqual(sortWeaponRows([...sorting],{key:'owned',direction:-1}).map(x=>x.name),['Bravo','Alpha','Zulu']);
const sharedRows=[['힘','냉기','강공','OOO',1],['힘','물리','강공','OOO',1],['힘','전기','강공','O',1]];
const sharedGoal=()=>({goal:1,poolGoal:7,pairKey:'힘,강공'});
const group=(notes={},goal=sharedGoal)=>calc({rows:sharedRows,notes,weapons:[],goal});
const before=group();
assert.equal(before.rows[0].pool.surplus,4);
assert.deepEqual(before.rows.map(x=>[x.status,x.excess,x.sharedExcess]),[['O(공통)',0,0],['O(공통)',0,0],['O',0,0]]);
assert.equal(matchesEssenceStatus(before.rows[0],'extra'),false);
assert.equal(matchesEssenceStatus(before.rows[0],'done'),true);
assert.equal(matchesEssenceStatus(before.rows[2],'exact'),true);
const full=group({'힘,냉기,강공':'OOOOOO'});
assert.equal(full.rows[0].pool.surplus,7);
assert.equal(full.rows[0].sharedExcess,0);
const over=group({'힘,냉기,강공':'OOOOOOOO'});
assert.equal(over.rows[0].pool.surplus,9);
assert.deepEqual(over.rows.map(x=>[x.status,x.sharedExcess]),[['O(공통후보)',2],['O(공통후보)',2],['O',0]]);
assert.equal(matchesEssenceStatus(over.rows[1],'extra'),true);
assert.equal(matchesEssenceStatus(over.rows[2],'extra'),false);
assert.equal(group({},()=>({goal:1})).rows[0].excess,2);
assert.equal(group({},()=>({goal:0,poolGoal:7,pairKey:'힘,강공'})).rows[0].status,'O(공통)');
