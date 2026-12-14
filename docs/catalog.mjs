const list = {
 '기질 옵션':['옵션 ID','슬롯','표시 이름'],
 '무기':['무기 이름','무기 ID','성급','무기 종류','1옵션 ID','2옵션 ID','3옵션 ID'],
 '파밍 지역':['지역 ID','표시 이름','권역','2옵션 ID 목록','3옵션 ID 목록']
};
export const catalogTabs=Object.keys(list);
const clean=v=>String(v??'').trim();
const key=(...p)=>p.join(',');
const fail=(tab,i,reason)=>{throw new Error(`${tab} ${i+2}행: ${reason}`)};
const idOK=v=>/^[A-Za-z][\w-]{0,63}$/.test(v);
export function readCatalog(tables){
 const rows={};
 for(const [tab,columns] of Object.entries(list)){
  const raw=tables?.[tab];
  if(!Array.isArray(raw)||raw.length>1000||!Array.isArray(raw[0]))throw new Error(`${tab}: 탭 또는 열 제목을 확인하세요.`);
  const importColumns=columns.map(label=>raw[0].indexOf(label));
  if(importColumns.some((j,i)=>j<0||raw[0].lastIndexOf(columns[i])!==j))throw new Error(`${tab}: 누락되거나 중복된 열 제목이 있습니다.`);
  rows[tab]=raw.slice(1).map((r,i)=>{
   if(!Array.isArray(r)||importColumns.some(j=>r[j]!=null&&!['string','number'].includes(typeof r[j])))fail(tab,i,'지원하지 않는 셀 값');
   return [i,importColumns.map(j=>clean(r[j]))];
  }).filter(([,r])=>r.some(Boolean));
 }
 const opts=new Map(),labels=[new Set(),new Set(),new Set()],areas=new Map(),weapons=new Map(),pairs=new Map(),weaponNames=new Set(),rules=new Map();
 for(const [i,[id,slot,name]] of rows['기질 옵션']){
  const k=Number(slot)-1;
  if(!idOK(id)||opts.has(id)||!['1','2','3'].includes(slot)||!name||name.length>50||/[,|]/.test(name)||labels[k].has(name))fail('기질 옵션',i,'ID·슬롯·이름이 잘못되었거나 중복됨');
  labels[k].add(name);opts.set(id,{k,name});
 }
 if(labels.some(s=>!s.size)||labels.reduce((n,s)=>n*s.size,1)>25000)throw new Error('기질 옵션: 슬롯별 옵션 수를 확인하세요.');
 const valid=(id,k)=>opts.get(id)?.k===k;
 const tokens=s=>s?s.split(',').map(clean):[];
 for(const [i,[id,name,zone,slot2,slot3]] of rows['파밍 지역']){
  if(!idOK(id)||areas.has(id)||!name||name.length>65||[...areas.values()].includes(name))fail('파밍 지역',i,'ID 또는 이름이 잘못되었거나 중복됨');
  const b=new Set(tokens(slot2)),c=new Set(tokens(slot3));
  if(!zone||zone.length>80||[...b].some(x=>!valid(x,1))||[...c].some(x=>!valid(x,2)))fail('파밍 지역',i,'권역·옵션 ID를 확인하세요.');
  areas.set(id,name);
  rules.set(id,{zone,b,c});
 }
 if(!areas.size||areas.size>29)throw new Error('파밍 지역: 지역은 1~29개까지 지원합니다.');
 const location=(b,c)=>[...rules].filter(([,r])=>r.c.has(c)&&(!b||r.b.has(b))).map(([id])=>id);
 const individualWeapons=[],comboGroups=new Map();
 for(const [i,[name,weaponID,grade,type,a,b,c]] of rows['무기']){
  if(!/^W_[3-6][1-9]\d{9}$/.test(weaponID)||weaponID.length>150||weapons.has(weaponID)||!valid(a,0)||(b&&!valid(b,1))||!valid(c,2)||!name||name.length>180||/[\[\]]/.test(name)||weaponNames.has(name)||!/^[3-6]$/.test(grade)||weaponID[2]!==grade||!type||/[\[\],]/.test(type))fail('무기',i,'ID·이름·성급·종류·옵션을 확인하세요. 성급은 3~6성이며 ID의 첫 숫자와 같아야 합니다. 무기 이름당 한 행입니다.');
  weaponNames.add(name);weapons.set(weaponID,true);
  const group=key(a,b,c), label=`[${grade},${type}]${name}`, ids=location(b,c);
  individualWeapons.push([weaponID,a,b,c,label,ids]);
  if(comboGroups.has(group))comboGroups.get(group)[3]+=', '+label;
  else comboGroups.set(group,[a,b,c,label,ids]);
 }
 if(!weapons.size)throw new Error('무기 탭에 데이터가 없습니다.');
 for(const [c,o3] of opts)if(o3.k===2)for(const [b,o2] of opts)if(o2.k===1)pairs.set(key(b,c),location(b,c));
 return {opts:[...opts],areas:[...areas],areaZones:[...rules].map(([id,r])=>[id,r.zone]),weapons:[...comboGroups],individualWeapons,pairs:[...pairs]};
}
// Keep baseline keys for existing player records and use immutable IDs for newly introduced combinations.
export function toGame(base,catalog){
 const pad=n=>String(n).padStart(3,'0');
 const originalLabels=[0,1,2].map(i=>[...new Set(base.rows.map(x=>x[i]))]);
 const oldById=new Map(originalLabels.flatMap((names,i)=>names.map((n,j)=>[`o${i+1}_${pad(j+1)}`,n])));
 const oldNotes=new Map(base.rows.map(([a,b,c,n])=>[key(a,b,c),n]));
 const names=new Map(catalog.opts.map(([id,{name}])=>[id,name]));
 const newByOriginal=new Map([...oldById].filter(([id])=>names.has(id)).map(([id,n])=>[n,names.get(id)]));
 const slots=[0,1,2].map(k=>catalog.opts.filter(([,o])=>o.k===k).map(([id])=>id));
 const areas=catalog.areas.map(([,n])=>n),bits=new Map(catalog.areas.map(([id],i)=>[id,2**i]));
 const mask=ids=>ids.reduce((m,id)=>m|bits.get(id),0);
 const pair=new Map(catalog.pairs.map(([k,ids])=>[k,mask(ids)]));
 const legacy=k=>k.split(',').map(n=>newByOriginal.get(n)).every(Boolean)?k.split(',').map(n=>newByOriginal.get(n)).join(','):null;
 const rows=slots[0].flatMap(a=>slots[1].flatMap(b=>slots[2].map(c=>{
  const old=[a,b,c].map(id=>oldById.get(id)),saved=old.every(Boolean)?key(...old):'@'+key(a,b,c);
  return [names.get(a),names.get(b),names.get(c),oldNotes.get(saved)||'',pair.get(key(b,c))||0,saved];
 })));
 const currentOrder=[...pair.keys()].map(k=>k.split(',').map(id=>names.get(id)).join(','));
 const missingPairs=slots[2].flatMap(c=>slots[1].map(b=>key(b,c))).filter(k=>!pair.has(k)).map(k=>k.split(',').map(id=>names.get(id)).join(','));
 return {...base,areas,rows,areaZones:catalog.areas.map(([id])=>new Map(catalog.areaZones).get(id)||''),
  weapons:catalog.weapons.map(([, [a,b,c,n,ids]])=>[names.get(a),b?names.get(b):'',names.get(c),n,mask(ids)]),
  individualWeapons:catalog.individualWeapons.map(([id,a,b,c,label,ids])=>[id,names.get(a),b?names.get(b):'',names.get(c),label,mask(ids)]),
  summaryOrder:[1,2].map(i=>slots[i].map(id=>names.get(id))),
  pairOrder:[...currentOrder,...missingPairs],
  summary13Original:base.summary13Original.map(legacy).filter(Boolean)
 };
}
