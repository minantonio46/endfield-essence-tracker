export const weaponGrades=Object.freeze([3,4,5,6]);
export function defaultGoals(){
 return {base:1,actual:false,grades:{3:1,4:3,5:3,6:1},offsets:{}};
}
const isObject=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const inRange=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function readGoals(raw,keyOK){
 if(raw===undefined)return defaultGoals();
 if(!isObject(raw)||!inRange(raw.base,0,9999)||typeof raw.actual!=='boolean'||!isObject(raw.grades)||!isObject(raw.offsets))throw Error('기질 목표 설정을 확인하세요.');
 const grades=Object.fromEntries(weaponGrades.map(g=>{
  const n=raw.grades[g];if(!inRange(n,0,9999))throw Error('성급별 목표는 0~9999 사이의 정수여야 해요.');
  return [g,n];
 }));
 const entries=Object.entries(raw.offsets);
 if(entries.length>50000||entries.some(([k,n])=>!keyOK(k)||!inRange(n,-9999,9999)))throw Error('조합별 예외 설정을 확인하세요.');
 return {base:raw.base,actual:raw.actual,grades,offsets:Object.fromEntries(entries)};
}
export const pairGoalKey=(_key,a,c)=>'~'+a+','+c;
export function makeGoal(settings,weapons,quantity){
 const exact=new Map(),shared=new Map();
 for(const w of weapons){
  if(!weaponGrades.includes(Number(w.grade)))continue;
  const n=Math.max(settings.actual?quantity(w):0,settings.grades[w.grade]??0);
  if(n<=0)continue;
  const dest=w.b?exact:shared;
  const k=w.b?[w.a,w.b,w.c].join(','):pairGoalKey('',w.a,w.c);
  if(!dest.has(k))dest.set(k,[]);
  dest.get(k).push({name:w.name,quantity:n});
 }
 const sum=x=>x.reduce((n,w)=>n+w.quantity,0);
 return (k,a,b,c)=>{
  const perWeapon=exact.get([a,b,c].join(','))??[],weapons=sum(perWeapon);
  const pairKey=pairGoalKey(k,a,c),adjustment=settings.offsets[k]??0,pairAdjustment=settings.offsets[pairKey]??0;
  const poolWeapons=shared.get(pairKey)??[],poolWeaponCount=sum(poolWeapons);
  return {base:settings.base,weapons,perWeapon,adjustment,pairAdjustment,pairKey,poolWeapons,poolWeaponCount,
   goal:Math.max(0,settings.base+weapons+adjustment),poolGoal:Math.max(0,poolWeaponCount+pairAdjustment)};
 };
}
