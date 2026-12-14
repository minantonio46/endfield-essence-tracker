const key=(...args)=>args.join('\0');
const resultCmp=(x,y)=> y.hits*x.outcomes - x.hits*y.outcomes || y.shortage*x.outcomes - x.shortage*y.outcomes;
const ko=(a,b)=>a.localeCompare(b,'ko');
export function farmOptionLists(rows,mask=0){
 const available=mask?rows.filter(row=>row.mask&mask):rows;
 return [
  [...new Set(rows.map(row=>row.a).filter(Boolean))],
  [...new Set(available.map(row=>row.b).filter(Boolean))],
  [...new Set(available.map(row=>row.c).filter(Boolean))]
 ];
}
export function quickFarmLists(pools,firsts=[],lock=null,rollPools=pools){
 const chosen=[...new Set(firsts)].filter(value=>pools[0].includes(value));
 const fixed=lock&&[2,3].includes(lock.slot)&&pools[lock.slot-1].includes(lock.value)?lock:null;
 return [
  chosen.length===3?chosen:pools[0],
  fixed?.slot===2?[fixed.value]:rollPools[1],
  fixed?.slot===3?[fixed.value]:rollPools[2]
 ];
}
export function rankFarms({rows,areas,areaZone,owned,target,weaponsOnly=false}){
 const [first,allSeconds,allThirds]=farmOptionLists(rows);
 if(first.length<3)return [];
 const byKey=new Map(rows.map(x=>[key(x.a,x.b,x.c),weaponsOnly&&!x.w&&!x.detail?.poolWeapons.length?0:(x.deficit??Math.max(0,(x.goal??target(x.w))-owned(x.note)))]));
 return areas.flatMap((name,i)=>{
  const mask=2**i;
  const [,seconds,thirds]=farmOptionLists(rows,mask);
  // Regional lists constrain the selectable lock, not the opposite rolled slot.
  const candidates=[...seconds.map(x=>[2,x,allThirds]),...thirds.map(x=>[3,x,allSeconds])].filter(([, , random])=>random.length).map(([slot,locked,random])=>{
   const firsts=first.map(o=>{
    let hits=0,shortage=0;
    for(const rolled of random){
     const n=byKey.get(slot===2?key(o,locked,rolled):key(o,rolled,locked))||0;
     hits+=+(n>0);shortage+=n;
    }
    return {o,hits,shortage};
   }).sort((x,y)=>y.hits-x.hits||y.shortage-x.shortage||ko(x.o,y.o)).slice(0,3);
   return {slot,locked,random,firsts:firsts.map(x=>x.o),hits:firsts.reduce((n,x)=>n+x.hits,0),shortage:firsts.reduce((n,x)=>n+x.shortage,0),outcomes:3*random.length};
  }).sort((x,y)=>resultCmp(x,y)||x.slot-y.slot||ko(x.locked,y.locked));
  return candidates.length?[{name,zone:areaZone(i),...candidates[0]}]:[];
 }).sort((x,y)=>resultCmp(x,y)||ko(x.name,y.name));
}
