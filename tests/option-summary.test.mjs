import assert from 'node:assert/strict';
import {calc,summarizeOptions} from '../docs/logic.mjs';
const rows=[
 ['A','X','C','O,O,O',1],['A','Y','C','O',2],['B','X','D','O,O,O',4],['B','Y','D','',8]
];
const get=(slots,mode)=>summarizeOptions(res.rows,slots,mode);
const res=calc({rows,notes:{},weapons:[],goal:(k,a,b,c)=>({goal:b==='X'?2:1,pairKey:a+c,poolGoal:a==='A'?2:0})});
const totals=items=>items.reduce(([n,d],x)=>[n+x.filled,d+x.total],[0,0]);
for(const slots of [[1],[3],[1,3]]){
 assert.deepEqual(totals(get(slots,'quantity')),[res.goalFilled,res.goalTotal]);
 assert.deepEqual(totals(get(slots,'goals')),[res.done,res.goalRows]);
}
for(const slots of [[2],[1,2],[2,3]]){
 assert.deepEqual(totals(get(slots,'quantity')),[5,6]);
 assert.deepEqual(totals(get(slots,'goals')),[3,4]);
}
assert.deepEqual(get([1,3],'quantity').find(x=>x.labels.join('')==='AC'),{labels:['A','C'],filled:4,total:5,mask:3});
assert.deepEqual(get([1,3],'goals').find(x=>x.labels.join('')==='AC'),{labels:['A','C'],filled:2,total:3,mask:3});
assert.deepEqual(get([1,2],'quantity').find(x=>x.labels.join('')==='AX'),{labels:['A','X'],filled:2,total:2,mask:1});
assert.deepEqual(summarizeOptions([{a:'A',b:'X',c:'C',note:'O',goal:0,mask:1}],[1]),[{labels:['A'],filled:0,total:0,mask:1}]);
console.log('Option totals, all three pairs, goal modes, capped quantity, region union, and shared goals verified');
