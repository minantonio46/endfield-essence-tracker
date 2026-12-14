import snapshot from './catalog-snapshot.mjs';
import optionKeys from './option-keys.mjs';
import {readCatalog,toGame} from './catalog.mjs';
import {fetchSheetTables} from './sheets.mjs';

export const catalogKey='endfield-essence-tracker:catalog:v1';
const fallbackCatalog=readCatalog(snapshot);
// Legacy keys are only option labels, in the original published ID order.
// Deliberately never carry a source site's player records into the default.
const base={
 rows:optionKeys[0].flatMap(a=>optionKeys[1].flatMap(b=>optionKeys[2].map(c=>[a,b,c,'',0]))),
 summary13Original:[],
};
export const legacyKeys=new Set(base.rows.map(r=>r.slice(0,3).join(',')));
const headers=Object.fromEntries(Object.entries(snapshot).map(([tab,rows])=>[tab,rows[0]]));
function normalizedTables(tables){
 return Object.fromEntries(Object.entries(headers).map(([tab,columns])=>{
  const table=tables?.[tab];
  if(!Array.isArray(table)||!Array.isArray(table[0])||table.length>1000)throw Error(tab+': 탭을 확인하세요.');
  const picked=columns.map(c=>table[0].indexOf(c));
  if(picked.some((p,i)=>p<0||table[0].lastIndexOf(columns[i])!==p))throw Error(tab+': 열 제목을 확인하세요.');
  return [tab,[columns,...table.slice(1).map(r=>{
   if(!Array.isArray(r))throw Error(tab+': 표 형식을 확인하세요.');
   return picked.map(i=>String(r[i]??'').trim());
  }).filter(r=>r.some(Boolean))]];
 }));
}
function counts(c){return [0,1,2].map(i=>c.opts.filter(([,v])=>v.k===i).length).concat(c.individualWeapons.length,c.areas.length);}
function accepted(current,next){
 const old=counts(current), fresh=counts(next);
 // A response can be a syntactically valid CSV while publishing only part of a tab.
 if(fresh.some((n,i)=>n<Math.max(1,Math.ceil(old[i]*0.8))))
  throw Error('게시본 데이터가 일부만 들어왔어요. 기존 게임 데이터는 그대로입니다.');
}
function state(tables,catalog,checkedAt=null){
 return {tables,catalog,checkedAt,game:toGame(base,catalog)};
}
export function loadCatalog(storage){
 try{
  const raw=JSON.parse(storage?.getItem(catalogKey)??'null');
  if(!raw||!Number.isFinite(Date.parse(raw.checkedAt)))throw Error();
  const tables=normalizedTables(raw.tables), catalog=readCatalog(tables);
  accepted(fallbackCatalog,catalog);
  return state(tables,catalog,raw.checkedAt);
 }catch{return state(snapshot,fallbackCatalog);}
}
export async function reloadCatalog(current,storage,request=fetch){
 const tables=normalizedTables(await fetchSheetTables(request));
 const catalog=readCatalog(tables);
 accepted(current.catalog,catalog);
 const checkedAt=new Date().toISOString(), next=state(tables,catalog,checkedAt);
 let cached=false;
 try{if(storage){storage.setItem(catalogKey,JSON.stringify({tables,checkedAt}));cached=true}}catch{}
 return {state:next,cached,changed:JSON.stringify(current.catalog)!==JSON.stringify(catalog)};
}
