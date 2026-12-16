export const id=(...parts)=>parts.join(',');
export const owned=s=>(s.match(/O/g)||[]).length;
export const starts=s=>/^o/i.test(s);
export function target(s){return 1+(s.match(/\b[63],/g)||[]).length+3*(s.match(/\b[54],/g)||[]).length}
export function indexWeapons(w){const m=new Map;for(const r of w){const k=id(...r.slice(0,3));if(!m.has(k))m.set(k,r[3]);}return m}
export function rowStatus(possession,weapon,t=target(weapon)){const n=owned(possession);return !t?'none':n<t?'X':n>t?'O(초과)':'O'}
export const maskAreas=(mask,n)=>Array.from({length:n},(_,i)=>Boolean(mask & 2**i));
export function calc(data){
 const wi=indexWeapons(data.weapons);
 const matchOwned=new Set;
 const counts=[new Map,new Map,new Map,new Map];const masks=new Map;
 const rows=data.rows.map(([a,b,c,initial,mask,saved],i)=>{
  const combo=id(a,b,c), k=saved||combo, note=Object.hasOwn(data.notes,k)?data.notes[k]:initial, w=wi.get(combo)||'', detail=data.goal?.(k,a,b,c), goal=detail?.goal??target(w), status=rowStatus(note,w,goal);
  if(note&&w)matchOwned.add(w);
  const pair=id(b,c);masks.set(pair,(masks.get(pair)||0)|mask);
  [b,c,pair,id(a,c)].forEach((label,j)=>{const x=counts[j].get(label)||[0,0];if(j<2&&goal===0)return;x[1]++;if(j<2?status.startsWith('O'):starts(note))x[0]++;counts[j].set(label,x)});
  return {a,b,c,k,note,w,status,goal,detail,mask,i};
 });
 const den=rows.length+data.weapons.reduce((a,r)=>a+(/[6],/i.test(r[3])?1:0)+(/[5],/i.test(r[3])?3:0)+(/[4],/i.test(r[3])?4:0),0);
 const pools=new Map();
 for(const r of rows){
  const d=r.detail;if(!d?.poolGoal)continue;
  if(!pools.has(d.pairKey))pools.set(d.pairKey,{goal:d.poolGoal,surplus:0});
  pools.get(d.pairKey).surplus+=Math.max(0,owned(r.note)-r.goal);
 }
 for(const r of rows){
  r.pool=pools.get(r.detail?.pairKey);
  const exactExtra=Math.max(0,owned(r.note)-r.goal);
  r.excess=r.pool?0:exactExtra;
  r.sharedExcess=r.pool&&exactExtra?Math.max(0,r.pool.surplus-r.pool.goal):0;
  if(r.pool&&exactExtra)r.status=r.sharedExcess?'O(공통후보)':'O(공통)';
  r.deficit=Math.max(0,r.goal-owned(r.note))+(r.pool?Math.max(0,r.pool.goal-r.pool.surplus):0);
 }
 const desired=rows.filter(r=>r.goal>0),shared=[...pools.values()];
 return {rows,counts,masks,matchOwned,den,
  goalTotal:desired.reduce((s,r)=>s+r.goal,0)+shared.reduce((s,p)=>s+p.goal,0),
  goalFilled:desired.reduce((s,r)=>s+Math.min(r.goal,owned(r.note)),0)+shared.reduce((s,p)=>s+Math.min(p.goal,p.surplus),0),
  goalRows:desired.length+shared.length,num:rows.reduce((s,r)=>s+owned(r.note),0),
  done:desired.filter(r=>r.status.startsWith('O')).length+shared.filter(p=>p.surplus>=p.goal).length};
}

export function matchesEssenceStatus(x,filter){
 return !filter||{done:x.status.startsWith('O'),exact:x.status==='O',extra:x.excess>0||x.sharedExcess>0,undone:x.deficit>0,none:x.status==='none',owned:!!x.note,blank:!x.note}[filter];
}

export function weaponEssenceCoverage(rows){
 const exact=new Map(),shared=new Map();
 for(const r of rows){
  const n=owned(r.note);
  exact.set(id(r.a,r.b,r.c),{ess:n,essGoal:r.goal});
  const k=id(r.a,r.c), p=shared.get(k)??{ess:0,essGoal:r.detail?.poolGoal??0};
  p.ess+=Math.max(0,n-r.goal);
  shared.set(k,p);
 }
 return w=>(w.b?exact.get(id(w.a,w.b,w.c)):shared.get(id(w.a,w.c)))??{ess:0,essGoal:0};
}

export function sortWeaponRows(rows,sort){
 const compare=(a,b)=>String(a??'').localeCompare(String(b??''),'ko');
 const regionCount=mask=>{let n=0;for(let b=mask>>>0;b;b&=b-1)n++;return n};
 const cmp={
  name:(a,b)=>compare(a.name,b.name),
  grade:(a,b)=>Number(a.grade)-Number(b.grade)||compare(a.type,b.type),
  options:(a,b)=>compare(a.a,b.a)||compare(a.b,b.b)||compare(a.c,b.c),
  regions:(a,b)=>regionCount(a.mask)-regionCount(b.mask),
  owned:(a,b)=>Number(a.qty>0)-Number(b.qty>0),
  count:(a,b)=>a.qty-b.qty,
  essence:(a,b)=>a.ess-b.ess,
 };
 return rows.sort((a,b)=>Number(b.star)-Number(a.star)||(sort?(cmp[sort.key]?.(a,b)??0)*sort.direction||compare(a.name,b.name):0));
}

export const quickLevels=Object.freeze([6,6,3]);
export const quickLimit=10;
export const quickDefaultRows=3;
export const quickUnstarted=(options,levels,lockIndex=-1)=>!options.some((value,i)=>i!==lockIndex&&value)&&levels.every(n=>n===1);
export const noteLimit=150;
const quickCombo=options=>JSON.stringify(options);
const validQuickLevels=levels=>Array.isArray(levels)&&levels.length===3&&levels.every((n,j)=>Number.isInteger(n)&&n>=1&&n<=quickLevels[j]);
function bagItems(note){
 return note.split(',').flatMap((part,index)=>{
  const match=/^O([1-6][1-6][1-3])?$/.exec(part.trim());
  return match?[{index,code:match[0],levels:match[1]?[...match[1]].map(Number):null}]:[];
 });
}
const atLeast=(a,b)=>a.every((n,i)=>n>=b[i]);
export function quickReview(rows,entries,{mask=0,strict=false}={}){
 const byCombo=new Map(rows.map(row=>[quickCombo([row.a,row.b,row.c]),row]));
 const groups=new Map(), issues=[];
 entries.forEach(({options,levels,choice,blank},i)=>{
  if(blank===true)return;
  const row=byCombo.get(quickCombo(options));
  if(!row||(mask&&!(row.mask&mask))||!validQuickLevels(levels)){
   if(strict)throw new Error((i+1)+'번째 기질의 '+(!row||(mask&&!(row.mask&mask))?'옵션 조합':'레벨')+'을 확인해 주세요.');
   return;
  }
  if(!groups.has(row.k))groups.set(row.k,{row,have:owned(row.note),bag:bagItems(row.note),incoming:[]});
  groups.get(row.k).incoming.push({i,levels,choice,code:'O'+levels.join('')});
 });
 const poolProjection=new Map();
 for(const group of groups.values()){
  const {row,have,incoming,bag}=group, used=new Set();
  group.beforeOptions=have+incoming.length;
  group.after=have;
  for(const entry of incoming){
   if(entry.choice?.kind==='skip'){entry.action='skip';continue}
   if(entry.choice?.kind==='replace'){
    const old=bag.find(x=>x.index===entry.choice.index);
    if(!old||entry.choice.note!==row.note||used.has(old.index)){
     issues.push({i:entry.i,message:(entry.i+1)+'번 행의 교체 대상이 바뀌었거나 중복됐어요. 다시 골라 주세요.'});
     entry.action='invalid';continue;
    }
    used.add(old.index);entry.action='replace';entry.old=old;continue;
   }
   group.after++;entry.action='add';
  }
  if(row.pool){
   const k=row.detail.pairKey, p=poolProjection.get(k)??{goal:row.pool.goal,have:row.pool.surplus,all:row.pool.surplus,after:row.pool.surplus};
   const extra=n=>Math.max(0,n-row.goal);
   p.all+=extra(group.beforeOptions)-extra(have);
   p.after+=extra(group.after)-extra(have);
   poolProjection.set(k,p);
  }
 }
 for(const group of groups.values()){
  const {row,bag}=group, pool=poolProjection.get(row.detail?.pairKey)??null;
  group.pool=pool;
  group.excess=Math.max(0,group.beforeOptions-(row.goal??0));
  group.review=group.excess>0&&(!pool||pool.all>pool.goal);
  for(const entry of group.incoming){
   const better=bag.find(x=>x.levels&&atLeast(entry.levels,x.levels)&&!atLeast(x.levels,entry.levels));
   const equalOrBetter=bag.find(x=>x.levels&&atLeast(x.levels,entry.levels));
   const batchBetter=group.incoming.find(x=>x.i!==entry.i&&x.action!=='skip'&&atLeast(x.levels,entry.levels)&&!atLeast(entry.levels,x.levels));
   entry.hint=better?'교체 후보: 보유 '+better.code:equalOrBetter?'제외 후보: 보유 '+equalOrBetter.code+'의 레벨이 같거나 높아요.':
    batchBetter?'비교: '+(batchBetter.i+1)+'번 행의 레벨이 같거나 높아요.':'레벨을 비교해서 결정하세요.';
  }
 }
 if(strict&&issues.length)throw new Error(issues[0].message);
 return {groups:[...groups.values()],issues};
}
export function quickBatch(rows,entries,notes,mask=0){
 if(!Array.isArray(entries)||entries.length<1||entries.length>quickLimit)throw new Error('한 번에 기질 1~'+quickLimit+'개를 등록할 수 있어요.');
 if(entries.every(entry=>entry.blank===true))throw new Error('등록할 기질을 한 행 이상 입력해 주세요.');
 const effective=rows.map(row=>Object.hasOwn(notes,row.k)?{...row,note:notes[row.k]}:row);
 const {groups}=quickReview(effective,entries,{mask,strict:true});
 const next={...notes}, changes=[], counts={added:0,replaced:0,skipped:0};
 for(const {row,incoming} of groups){
  const parts=row.note.split(','), append=[];
  for(const entry of incoming){
   if(entry.action==='skip')counts.skipped++;
   else if(entry.action==='replace'){
    parts[entry.old.index]=parts[entry.old.index].replace(entry.old.code,entry.code);
    counts.replaced++;
   }else{append.push(entry.code);counts.added++}
  }
  const before=parts.join(','), value=[...(before?[before]:[]),...append].join(', ');
  if(value.length>noteLimit)throw new Error((incoming[0].i+1)+'번째 조합의 소지 기록이 '+noteLimit+'자를 넘어 등록하지 않았어요.');
  if(value===row.note)continue;
  next[row.k]=value;
  changes.push({key:row.k,previous:notes[row.k],had:Object.hasOwn(notes,row.k),saved:value});
 }
 return {next,changes,counts};
}
export function undoQuickBatch(notes,changes){
 if(changes.some(({key,saved})=>notes[key]!==saved))return null;
 const next={...notes};
 for(const {key,had,previous} of changes)if(had)next[key]=previous;else delete next[key];
 return next;
}

export function summarizeOptions(rows,slots,mode='quantity'){
 const summary=new Map(),pools=new Map();
 const add=(labels,have,goal,mask)=>{
  if(labels.some(x=>!x))return;
  const key=JSON.stringify(labels);
  const item=summary.get(key)??{labels,filled:0,total:0,mask:0};
  if(goal>0){
   item.filled+=mode==='goals'?Number(have>=goal):Math.min(have,goal);
   item.total+=mode==='goals'?1:goal;
  }
  item.mask|=mask;summary.set(key,item);
 };
 for(const r of rows){
  const values=[r.a,r.b,r.c];
  add(slots.map(i=>values[i-1]),owned(r.note),r.goal,r.mask);
  if(r.pool&&!slots.includes(2)){
   const key=r.detail.pairKey, item=pools.get(key)??{values,pool:r.pool,mask:0};
   item.mask|=r.mask;pools.set(key,item);
  }
 }
 for(const {values,pool,mask} of pools.values())add(slots.map(i=>values[i-1]),pool.surplus,pool.goal,mask);
 return [...summary.values()].sort((a,b)=>a.labels.join(' · ').localeCompare(b.labels.join(' · '),'ko'));
}
