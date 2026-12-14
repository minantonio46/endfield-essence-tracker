import {defaultGoals,makeGoal,pairGoalKey,readGoals,weaponGrades} from './goals.mjs';
import {rankFarms,farmOptionLists,quickFarmLists} from './farm.mjs';
import {loadCatalog,reloadCatalog,legacyKeys} from './catalog-state.mjs';
import {sheetUrl} from './sheets.mjs';
import {calc,id,maskAreas,owned,starts,target,weaponEssenceCoverage,sortWeaponRows,quickBatch,quickReview,undoQuickBatch,quickLevels,quickLimit,quickDefaultRows,quickUnstarted,summarizeOptions} from './logic.mjs';
const $=s=>document.querySelector(s),stKey='endfield-essence-tracker:player:v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let storage=null;
try{storage=window.localStorage}catch{}
let catalog=loadCatalog(storage),base=catalog.game,slot,validKeys,pairKeys;
function setGame(state){
 catalog=state;base=state.game;
 slot=[0,1,2].map(i=>[...new Set(base.rows.map(r=>r[i]))]);
 validKeys=new Set(base.rows.map(r=>r[5]||id(...r.slice(0,3))));
 pairKeys=new Set(base.rows.map(([a,b,c,n,m,k])=>pairGoalKey(k||id(a,b,c),a,c)));
}
setGame(catalog);
const legacyNoteKey=k=>legacyKeys.has(k)||/^@[a-z][\w-]*,[a-z][\w-]*,[a-z][\w-]*$/i.test(k);
const goalKeyOK=k=>legacyNoteKey(k)||validKeys.has(k)||pairKeys.has(k)||/^~(?:[a-z][\w-]*,[a-z][\w-]*|[^,~@]{1,50},[^,~@]{1,50})$/iu.test(k);
let patch={notes:{},weaponOwned:{},favorites:{},goals:defaultGoals()};
function safeGoals(raw){try{return readGoals(raw,goalKeyOK)}catch{return defaultGoals()}}
function validWeaponOwnership(k,v){return (/^W_[1-6][1-9][0-9]{9}$/.test(k)||(k.startsWith('name:')&&k.length>5&&k.length<=185))&&Number.isInteger(v)&&v>=0&&v<=9999}
function readWeaponOwned(raw){
 if(raw==null)return {};
 if(typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>3000||Object.entries(raw).some(([k,v])=>!validWeaponOwnership(k,v)))throw new Error('올바르지 않은 무기 소유 기록이 있어요.');
 return raw;
}
function readFavorites(raw){
 if(raw==null)return {};
 if(typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>3000||Object.entries(raw).some(([k,v])=>!validWeaponOwnership(k,0)||typeof v!=='boolean'))throw new Error('올바르지 않은 무기 즐겨찾기 기록이 있어요.');
 return raw;
}
try{const saved=localStorage.getItem(stKey);if(saved)patch=playerImport(JSON.parse(saved))}catch{}
let tab=location.hash==='#manage'?'manage':'ess',page=0,sort='base',areaList,res,toastTimeout;
let farmWeaponsOnly=false,weaponSort='sheet',weaponHeader=null;
const emptyFilters=()=>({q:'',a:'',b:'',c:'',status:'',area:'',zone:'',grade:'',type:'',weaponStatus:'',essenceStatus:''});
let filter=emptyFilters();
function say(t){$('#toast').textContent=t;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('#toast').textContent='',3300)}
function persist(){try{localStorage.setItem(stKey,JSON.stringify(patch));return true}catch{say('이 브라우저에서 정보를 저장하지 못했어요. 데이터 관리에서 백업해 주세요.');return false}}
const weaponRows=()=>base.individualWeapons.map(([id,a,b,c,label,mask])=>{
 const m=/^\[([3-6]),([^\]]+)\](.+)$/.exec(label);
 if(!m)return null;
 const name=m[3].trim();
 return {key:id||'name:'+name,name,a,b,c,grade:m[1],type:m[2],mask};
}).filter(Boolean);
const isFavorite=x=>patch.favorites[x.key]??patch.favorites['name:'+x.name]??false;
const weaponQty=x=>patch.weaponOwned[x.key]??patch.weaponOwned['name:'+x.name]??0;
function editWeaponQty(key,count){
 if(!validWeaponOwnership(key,count))return;
 const prev=patch.weaponOwned;
 patch.weaponOwned={...prev,[key]:count};
 if(!persist()){patch.weaponOwned=prev}
 refresh();drawView();
}
function refresh(){areaList=base.areas;res=calc({rows:base.rows,notes:patch.notes,weapons:base.weapons,goal:makeGoal(patch.goals,weaponRows(),weaponQty)})}
const progress=([a,b])=>a+'/'+b;
const chips=(...v)=>'<span class="options">'+v.map((x,i)=>x?'<span class="chip '+['a','b','c'][i]+'">'+esc(x)+'</span>':'').join('')+'</span>';
const regionNames=mask=>maskAreas(mask,areaList.length).flatMap((on,i)=>on?[areaList[i]]:[]);
const regions=mask=>{
 const n=regionNames(mask).length;
 return n?'<button type="button" class="region-trigger" data-regions="'+mask+'" aria-label="파밍 지역 '+n+'곳" aria-expanded="false" aria-controls="region-card">'+n+'곳</button>':'<span class="ghost">없음</span>';
};
let regionAnchor=null,regionPinned=false,regionCloseTimer;
const regionCard=$('#region-card');
function closeRegion(){
 clearTimeout(regionCloseTimer);
 regionAnchor?.setAttribute('aria-expanded','false');
 regionAnchor=null;regionPinned=false;regionCard.hidden=true;
}
function placeRegion(){
 if(!regionAnchor?.isConnected){closeRegion();return}
 const padding=8,gap=6,a=regionAnchor.getBoundingClientRect();
 if(a.bottom<=0||a.top>=innerHeight||a.right<=0||a.left>=innerWidth){closeRegion();return}
 const w=regionCard.offsetWidth,h=regionCard.offsetHeight;
 const y=innerHeight-a.bottom>=h+gap+padding||a.top<h+gap+padding?a.bottom+gap:a.top-h-gap;
 regionCard.style.left=Math.max(padding,Math.min(a.left,innerWidth-w-padding))+'px';
 regionCard.style.top=Math.max(padding,Math.min(y,innerHeight-h-padding))+'px';
}
function showRegion(button,pin=false){
 if(regionAnchor!==button){
  closeRegion();
  regionCard.innerHTML='<strong>파밍 지역</strong><ul>'+regionNames(Number(button.dataset.regions)).map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>';
  regionAnchor=button;button.setAttribute('aria-expanded','true');regionCard.hidden=false;
 }
 clearTimeout(regionCloseTimer);regionPinned=pin;placeRegion();
}
function queueRegionClose(){if(!regionPinned){clearTimeout(regionCloseTimer);regionCloseTimer=setTimeout(closeRegion,160)}}
document.addEventListener('pointerover',e=>{
 if(e.pointerType!=='mouse')return;
 const target=e.target.closest('[data-regions]');
 if(target&&(!regionPinned||target===regionAnchor))showRegion(target,regionPinned);
 else if(regionCard.contains(e.target))clearTimeout(regionCloseTimer);
});
document.addEventListener('pointerout',e=>{
 if(e.pointerType!=='mouse'||!regionAnchor)return;
 if((regionAnchor.contains(e.target)||regionCard.contains(e.target))&&
    !regionAnchor.contains(e.relatedTarget)&&!regionCard.contains(e.relatedTarget))queueRegionClose();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRegion()});
document.addEventListener('focusin',e=>{
 if(regionAnchor&&e.target!==regionAnchor&&!regionCard.contains(e.target))closeRegion();
});
window.addEventListener('resize',()=>{if(regionAnchor)placeRegion()});
window.addEventListener('scroll',()=>{if(regionAnchor)placeRegion()},true);
const options=(list,val,all='전체')=>(all!==null?'<option value="">'+esc(all)+'</option>':'')+list.map(i=>{let [k,t]=Array.isArray(i)?i:[i,i];return '<option value="'+esc(k)+'"'+(String(k)===val?' selected':'')+'>'+esc(t)+'</option>'}).join('');
const sel=(name,label,list,val,all)=>'<label>'+label+'<select name="'+name+'">'+options(list,val,all)+'</select></label>';
const table=(head,body,wide=false)=>'<div class="tablebox'+(wide?' wide':'')+'"><table><thead><tr>'+head.map(x=>{
 if(typeof x==='string')return '<th scope="col">'+esc(x)+'</th>';
 const sort=x.direction?' aria-sort="'+(x.direction===1?'ascending':'descending')+'"':'';
 return '<th scope="col"'+sort+'><button type="button" class="sort-heading" data-weapon-head="'+x.key+'">'+esc(x.label)+'<span aria-hidden="true">'+(x.direction===1?'▴':x.direction===-1?'▾':'↕')+'</span></button></th>';
}).join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
const tr=(...cells)=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const lower=s=>String(s).toLocaleLowerCase('ko').replace(/\s+/g,'');
const qMatch=(...s)=>!filter.q.trim()||filter.q.trim().split(/\s+/).every(t=>lower(s.join(' ')).includes(lower(t)));
const zoneAt=i=>base.areaZones[i]||'';
const zoneList=()=>[...new Set(areaList.map((_,i)=>zoneAt(i)).filter(Boolean))];
const hasArea=mask=>(filter.area===''||Boolean(mask & 2**Number(filter.area)))&&(!filter.zone||areaList.some((_,i)=>zoneAt(i)===filter.zone&&Boolean(mask & 2**i)));
const match=(val,token)=>!token||token.split('|').includes(val);
const statusHTML=(status)=>'<span class="status '+({O:'good',X:'miss','O(초과)':'extra',none:'ghost'}[status])+'">'+({O:'완료',X:'미완료','O(초과)':'초과',none:'목표 없음'}[status])+'</span>';
const goalCell=x=>statusHTML(x.status)+' <button type="button" class="goal-number" data-goal="'+esc(x.k)+'" aria-label="'+esc([x.a,x.b,x.c].join(' · '))+' 목표 상세">'+owned(x.note)+' / '+x.goal+'</button>'+(x.pool?'<div class="mini">공통 '+Math.min(x.pool.surplus,x.pool.goal)+' / '+x.pool.goal+'</div>':'');
const goalSummary=()=> '도감 기본 '+patch.goals.base+'개 · 실보유 반영 '+(patch.goals.actual?'켜짐':'꺼짐');
const goalButton=()=>'<button type="button" data-act="goal-settings">기질 목표 설정</button>';
const goalBar=()=>'<div class="goal-bar"><span>'+goalSummary()+'</span>'+goalButton()+'</div>';
const percent=(n,d)=>d?new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:1}).format(n/d):'0%';
function drawStats(){
 const names=weaponRows().length;
 $('#stats').innerHTML=
 '<div class="stat"><span>목표 충족 수량</span><strong>'+(res.goalTotal?res.goalFilled+' / '+res.goalTotal+' <small class="stat-percent">'+percent(res.goalFilled,res.goalTotal)+'</small>':'목표 없음')+'</strong><progress aria-label="기질 목표 충족 수량" value="'+res.goalFilled+'" max="'+Math.max(1,res.goalTotal)+'"></progress><small class="mini">현재 브라우저 보유 (기존 집계 기준): '+res.num+' / '+res.den+'</small></div>'+
 '<div class="stat"><span>달성한 기질 목표</span><strong>'+(res.goalRows?res.done+' / '+res.goalRows+' <small class="stat-percent">'+percent(res.done,res.goalRows)+'</small>':'목표 없음')+'</strong><small class="mini">달성 목표 / 전체 목표 (정확한 조합·공통 목표)</small></div>'+
 '<div class="stat"><span>등록된 무기</span><strong>'+names+'종</strong></div>';
}
let lastQuick=null, farmPresets=[];
const quickDraftKey=stKey+'-quick-draft';
function readQuickDraft(){
 try{
  const data=JSON.parse(localStorage.getItem(quickDraftKey));
  if(data?.version===1&&Array.isArray(data.firsts)&&Array.isArray(data.entries)&&data.entries.length>=1&&data.entries.length<=quickLimit)return data;
 }catch{}
 return null;
}
function quickBar(){
 return '<div class="quick-bar"><div class="quick-actions" role="group" aria-label="기질 관리"><button type="button" class="primary" data-act="quick-open">기질 빠른 입력</button>'+goalButton()+'</div>'+
 '<span class="mini">'+goalSummary()+' · 최대 '+quickLimit+'개씩 등록</span>'+
 (lastQuick?'<button type="button" data-act="quick-undo">마지막 '+lastQuick.count+'개 등록 취소</button>':'')+'</div>';
}
function onDialogBackdrop(dialog,onOutside){
 let startedOutside=false;
 const outside=e=>{
  const box=dialog.getBoundingClientRect();
  return e.target===dialog&&(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom);
 };
 const down=e=>{startedOutside=outside(e)};
 const click=e=>{if(startedOutside&&outside(e))onOutside();startedOutside=false};
 dialog.addEventListener('pointerdown',down);
 dialog.addEventListener('click',click);
 dialog.addEventListener('close',()=>{
  dialog.removeEventListener('pointerdown',down);
  dialog.removeEventListener('click',click);
 },{once:true});
}
function quickDialog(preset=null){
 const d=$('#editor'), draft=readQuickDraft();
 let inventoryAtOpen;
 try{inventoryAtOpen=localStorage.getItem(stKey)}catch{}
 const choices=new Map();
 let areaIndex=areaList.indexOf(draft?draft.area:preset?.name), mask=areaIndex>=0?2**areaIndex:0;
 let pools=farmOptionLists(res.rows,mask);
 let firsts=new Set((draft?draft.firsts:preset?.firsts??[]).filter(v=>pools[0].includes(v)).slice(0,3));
 let lock=draft?draft.lock:preset?{slot:preset.slot,value:preset.locked}:null;
 if(lock&&(![2,3].includes(lock.slot)||!pools[lock.slot-1].includes(lock.value)))lock=null;
 const allPools=farmOptionLists(res.rows);
 const gridHead='<div class="quick-head quick-grid" aria-hidden="true"><span>#</span>'+
  [1,2,3].map(i=>'<span>'+i+'옵션</span><span>레벨</span>').join('')+'<span></span></div>';
 d.innerHTML='<form id="quick-input"><header class="quick-toolbar"><h2>기질 빠른 입력</h2>'+
  '<div class="dialogActions"><button type="button" data-quick-save>임시저장</button><button type="button" data-quick-close title="임시 입력을 삭제하고 닫기">닫기</button><button type="button" data-quick-add>행 추가</button><button type="submit" class="primary">등록</button></div>'+
  '<p class="mini quick-alert" role="status"></p></header>'+
  '<section class="quick-farm" aria-label="파밍 조건"><div class="quick-farm-top"><strong>파밍 조건</strong><button type="button" class="tiny" data-qf-reset>조건 초기화</button></div>'+
  '<div class="quick-farm-picks"><label class="field">파밍 지역<select data-qf-area>'+
  options(areaList.map((name,i)=>[i,name]),areaIndex<0?'':String(areaIndex),'전체 지역')+'</select></label>'+
  '<label class="field">2·3옵션 중 하나 고정<select data-qf-lock></select></label></div>'+
  '<div class="quick-area-hint" hidden><span class="mini" data-qf-hint aria-live="polite"></span><button type="button" class="tiny" data-qf-all>조건 없이 입력</button></div>'+
  '<div class="quick-first-label"><span>1옵션 3개 선택</span> <output data-qf-count aria-live="polite"></output></div><div class="quick-first" role="group" aria-label="1옵션 후보"></div></section>'+
  '<div class="quick-list" tabindex="0" role="region" aria-label="기질 입력 목록">'+gridHead+'<div class="quick-rows"></div></div><section class="quick-review" aria-label="목표와 보유 비교" hidden></section></form>';
 const form=d.querySelector('form'), holder=form.querySelector('.quick-rows'), alert=form.querySelector('.quick-alert'), addButton=form.querySelector('[data-quick-add]');
 const area=form.querySelector('[data-qf-area]'), lockSelect=form.querySelector('[data-qf-lock]'), firstGroup=form.querySelector('.quick-first'), count=form.querySelector('[data-qf-count]');
 const areaHint=form.querySelector('.quick-area-hint'), hint=form.querySelector('[data-qf-hint]');
 function syncAreaHint(){
  areaHint.hidden=areaIndex<0;
  if(areaIndex<0){hint.textContent='';return}
  hint.textContent='지역 조건은 고정할 옵션에만 적용돼요. 고정하지 않은 2·3옵션은 전체 후보에서 입력할 수 있어요.';
 }
 syncAreaHint();
 const lockId=(i,v)=>i+':'+v;
 function syncLock(){
  if(lock&&!pools[lock.slot-1]?.includes(lock.value))lock=null;
  lockSelect.innerHTML='<option value="">고정 안 함</option>'+[2,3].map(i=>'<optgroup label="'+i+'옵션">'+
   options(pools[i-1].map(v=>[lockId(i,v),i+'옵션 · '+v]),lock?lockId(lock.slot,lock.value):'',null)+'</optgroup>').join('');
 }
 firstGroup.innerHTML=pools[0].map(v=>'<button type="button" class="tiny" data-qf-first="'+esc(v)+'" aria-pressed="false">'+esc(v)+'</button>').join('');
 function syncFirsts(){
  count.textContent=firsts.size+'/3'+(firsts.size===3?' · 적용 중':firsts.size?' · 3개를 고르면 적용':' · 제한 없음');
  for(const button of firstGroup.children){
   const on=firsts.has(button.dataset.qfFirst);
   button.setAttribute('aria-pressed',String(on));
   button.disabled=!on&&firsts.size===3;
  }
 }
 function syncRowOptions(previousLock=lock){
  const lists=quickFarmLists(pools,[...firsts],lock,allPools);
  for(const row of holder.children){
   [...row.querySelectorAll('[data-quick-option]')].forEach((select,j)=>{
    const locked=lock?.slot===j+1, prev=previousLock?.slot===j+1?null:select.value;
    select.innerHTML=options(lists[j],locked?lock.value:lists[j].includes(prev)?prev:'',locked?null:'선택');
    select.disabled=locked;
    select.title=locked?lock.value+' 고정':'';
   });
  }
 }
 function applyFilters(previousLock=lock){syncAreaHint();syncFirsts();syncLock();syncRowOptions(previousLock);renderReview();alert.textContent=''}
 function sync(){
  [...holder.children].forEach((row,i)=>{
   row.querySelector('.quick-index').textContent=i+1;
   row.setAttribute('aria-label',(i+1)+'번째 기질');
   const remove=row.querySelector('[data-quick-remove]');
   remove.hidden=holder.children.length===1;
   remove.setAttribute('aria-label',(i+1)+'번째 기질 제거');
  });
  addButton.disabled=holder.children.length>=quickLimit;
 }
 function add(focus=false,values=null){
  if(holder.children.length>=quickLimit)return;
  const row=document.createElement('div');row.className='quick-row quick-grid';row.setAttribute('role','group');
  row.innerHTML='<span class="quick-index" aria-hidden="true"></span>'+quickLevels.map((max,j)=>
   '<select data-quick-option aria-label="'+(j+1)+'옵션"></select>'+
   '<select data-quick-level aria-label="'+(j+1)+'옵션 레벨">'+options(Array.from({length:max},(_,n)=>n+1),'1',null)+'</select>'
  ).join('')+'<button type="button" class="tiny quick-remove" data-quick-remove title="이 행 빼기">×</button>';
  row.querySelector('[data-quick-remove]').onclick=()=>{choices.delete(row);row.remove();sync();renderReview();alert.textContent='';addButton.focus()};
  holder.append(row);sync();syncRowOptions();
  if(values){
   [...row.querySelectorAll('[data-quick-option]')].forEach((select,i)=>{
    const value=values.options?.[i];
    if(!select.disabled&&[...select.options].some(x=>x.value===value))select.value=value;
   });
   [...row.querySelectorAll('[data-quick-level]')].forEach((select,i)=>{
    const level=values.levels?.[i];
    if(Number.isInteger(level)&&level>=1&&level<=quickLevels[i])select.value=String(level);
   });
  }
  if(values?.choice)choices.set(row,{signature:JSON.stringify([values.options,values.levels]),choice:values.choice});
  if(focus){renderReview();row.querySelector('[data-quick-option]').focus()}
 }
 area.onchange=()=>{
  const previousLock=lock;
  areaIndex=area.value===''?-1:Number(area.value);mask=areaIndex<0?0:2**areaIndex;
  pools=farmOptionLists(res.rows,mask);
  applyFilters(previousLock);
 };
 lockSelect.onchange=()=>{
  const previousLock=lock, value=lockSelect.value;
  lock=value?{slot:Number(value[0]),value:value.slice(2)}:null;
  applyFilters(previousLock);
 };
 firstGroup.onclick=e=>{
  const value=e.target.closest('[data-qf-first]')?.dataset.qfFirst;
  if(!value)return;
  if(firsts.has(value))firsts.delete(value);else if(firsts.size<3)firsts.add(value);
  applyFilters();
 };
 function showAllOptions(){
  areaIndex=-1;mask=0;area.value='';firsts.clear();lock=null;
  pools=allPools;applyFilters(null);
 }
 form.querySelector('[data-qf-reset]').onclick=showAllOptions;
 form.querySelector('[data-qf-all]').onclick=()=>{showAllOptions();area.focus()};
 const review=form.querySelector('.quick-review');
 const getEntries=()=>[...holder.children].map(row=>{
  const options=[...row.querySelectorAll('[data-quick-option]')].map(x=>x.value);
  const levels=[...row.querySelectorAll('[data-quick-level]')].map(x=>Number(x.value));
  const signature=JSON.stringify([options,levels]), saved=choices.get(row);
  if(saved&&saved.signature!==signature)choices.delete(row);
  return {options,levels,blank:quickUnstarted(options,levels,(lock?.slot??0)-1),signature,choice:saved?.signature===signature?saved.choice:undefined};
 });
 function renderReview(focusIndex){
  const {groups,issues}=quickReview(res.rows,getEntries());
  review.hidden=!groups.length;
  review.innerHTML=groups.length?'<h3>목표와 보유 비교</h3><p class="mini">같은 옵션 조합의 입력을 합산해요. 선택은 등록을 눌렀을 때 사이트 기록에만 반영돼요. 게임 속 기질은 직접 정리해야 해요.</p>'+groups.map(g=>{
   const {row,have,after,bag,incoming,pool}=g, t=row.detail;
   const unknown=have-bag.length;
   const excess=Math.min(g.excess,pool?Math.max(0,pool.all-pool.goal):g.excess);
   const chosenExcess=Math.min(Math.max(0,after-row.goal),pool?Math.max(0,pool.after-pool.goal):Infinity);
   const weapons=t.perWeapon.map(y=>esc(y.name)+' '+y.quantity+'개').join(' · ');
   const signed=n=>n>=0?'+'+n:n;
   return '<article class="quick-comparison">'+chips(row.a,row.b,row.c)+
    '<div class="quick-counts"><strong>보유 '+have+' / 목표 '+row.goal+'개</strong><span>선택 반영 시 '+after+'개</span>'+
     (g.review?'<span class="quick-excess">전부 등록 시 '+(pool?'이 조합 최대 ':'')+excess+'개 초과'+(chosenExcess!==excess?' · 선택 반영 시 '+(pool?'최대 ':'')+chosenExcess+'개 초과':'')+'</span>':'')+'</div>'+
    '<p class="mini">도감 '+t.base+'개 · 무기 '+t.weapons+'개 · 예외 '+signed(t.adjustment)+'개'+(weapons?' ('+weapons+')':'')+'</p>'+
    (pool?'<p class="mini">2옵션 무관 공통 목표: '+Math.min(pool.have,pool.goal)+' / '+pool.goal+'개 · 선택 반영 시 '+Math.min(pool.after,pool.goal)+'개 충족'+
     (t.poolWeapons.length?' ('+t.poolWeapons.map(y=>esc(y.name)+' '+y.quantity+'개').join(' · ')+')':'')+'</p>':'')+
    '<div class="quick-bag"><span>기존 보유</span>'+
     (bag.length?bag.map((x,i)=>'<span class="quick-code">'+(i+1)+'. '+x.code+(x.levels?'':' (레벨 미기록)')+'</span>').join(''):'<span class="mini">'+(unknown?'개별 레벨 확인 불가':'없음')+'</span>')+
     (unknown?'<span class="mini">형식을 확인할 수 없는 기록 '+unknown+'개는 그대로 보존해요.</span>':'')+'</div>'+
    incoming.map(entry=>{
     const {i,code,choice,action,hint}=entry;
     if(!g.review&&!choice)return '<div class="quick-decision"><span>'+ (i+1)+'번 행 · '+code+'</span><span class="mini">등록 예정</span></div>';
     const used=new Set(incoming.filter(other=>other.i!==i&&other.action==='replace').map(other=>other.old.index));
     const existing=bag.filter(x=>!used.has(x.index)||choice?.index===x.index).map(x=>['replace:'+x.index,'기존 '+(bag.indexOf(x)+1)+'. '+x.code+' 교체']);
     const decision=action==='invalid'?'invalid':action==='replace'?'replace:'+entry.old.index:action==='skip'?'skip':'keep';
     const opts=[['keep','새 기질 등록'],['skip','새 기질 제외'],...existing];
     if(action==='invalid')opts.unshift(['invalid','교체 대상 다시 선택']);
     return '<div class="quick-decision"><span id="quick-item-'+i+'">'+(i+1)+'번 행 · '+code+'</span><select data-quick-choice="'+i+'" aria-labelledby="quick-item-'+i+'">'+options(opts,decision,null)+'</select><span class="mini">'+hint+'</span></div>';
    }).join('')+'</article>';
  }).join(''):'';
  if(issues.length)alert.textContent=issues[0].message;
  if(focusIndex!==undefined)review.querySelector('[data-quick-choice="'+focusIndex+'"]')?.focus({preventScroll:true});
 }
 form.addEventListener('change',e=>{
  if(e.target.matches('[data-quick-option],[data-quick-level]')){alert.textContent='';renderReview();return}
  if(!e.target.matches('[data-quick-choice]'))return;
  const i=Number(e.target.dataset.quickChoice), row=holder.children[i], entries=getEntries();
  const value=e.target.value;
  if(value==='invalid'||!row)return;
  const group=quickReview(res.rows,entries).groups.find(g=>g.incoming.some(x=>x.i===i));
  if(value==='keep')choices.delete(row);
  else choices.set(row,{signature:entries[i].signature,choice:value==='skip'?{kind:'skip'}:{kind:'replace',index:Number(value.slice(8)),note:group.row.note}});
  alert.textContent='';renderReview(i);
 });
 function saveDraft(){
  try{
   localStorage.setItem(quickDraftKey,JSON.stringify({version:1,area:areaList[areaIndex]??null,firsts:[...firsts],lock,entries:getEntries()}));
   return true;
  }catch{
   alert.textContent='임시저장하지 못했어요. 입력은 화면에 그대로 남아 있어요.';
   return false;
  }
 }
 function closeWithDraft(){if(saveDraft())d.close()}
 form.querySelector('[data-quick-save]').onclick=()=>{if(saveDraft())alert.textContent='임시저장했어요. 다음에 이 창을 열면 이어서 입력할 수 있어요.'};
 form.querySelector('[data-quick-close]').onclick=()=>{
  try{localStorage.removeItem(quickDraftKey);d.close()}
  catch{alert.textContent='임시 기록을 삭제하지 못했어요.'}
 };
 const cancel=e=>{e.preventDefault();closeWithDraft()};
 onDialogBackdrop(d,closeWithDraft);
 d.addEventListener('cancel',cancel);
 d.addEventListener('close',()=>d.removeEventListener('cancel',cancel),{once:true});
 addButton.onclick=()=>add(true);
 form.onsubmit=e=>{
  e.preventDefault(); alert.textContent='';
  const entries=getEntries();
  try{
   if(inventoryAtOpen!==undefined&&localStorage.getItem(stKey)!==inventoryAtOpen){
    alert.textContent='다른 탭에서 기록이 바뀌었어요. 임시저장한 뒤 페이지를 새로고침해 비교 내용을 다시 확인하세요.';return;
   }
   const {next,changes,counts}=quickBatch(res.rows,entries,patch.notes), previous=patch.notes;
   if(changes.length){
    patch.notes=next;if(!persist()){patch.notes=previous;alert.textContent='저장하지 못했어요. 입력은 그대로 남아 있어요.';return}
    try{inventoryAtOpen=localStorage.getItem(stKey)}catch{}
    lastQuick={count:counts.added+counts.replaced,changes};refresh();drawControls();drawView();
   }
   // Keep the input rows and farming locks ready for the next batch.
   choices.clear();
   for(const row of holder.children){
    for(const select of row.querySelectorAll('[data-quick-option]'))if(!select.disabled)select.value='';
    for(const select of row.querySelectorAll('[data-quick-level]'))select.value='1';
   }
   renderReview();
   holder.querySelector('[data-quick-option]:not(:disabled)')?.focus();
   const result=[counts.added?counts.added+'개 추가':'',counts.replaced?counts.replaced+'개 교체':'',counts.skipped?counts.skipped+'개 제외':''].filter(Boolean).join(' · ');
   alert.textContent=result+'했어요. 다음 기질을 이어서 입력할 수 있어요.';
   if(readQuickDraft()&&!saveDraft())alert.textContent=result+' · 이전 임시저장 기록을 갱신하지 못했어요.';
  }catch(error){alert.textContent=error.message}
 };
 if(draft)for(const entry of draft.entries)add(false,entry);
 else for(let i=0;i<quickDefaultRows;i++)add();
 applyFilters();
 if(draft)alert.textContent='임시저장한 입력을 불러왔어요.';
 d.showModal();
}
function undoQuick(){
 if(!lastQuick)return;
 const next=undoQuickBatch(patch.notes,lastQuick.changes);
 if(!next){say('등록 후 기록이 바뀌어 자동으로 되돌리지 않았어요.');return}
 const old=patch.notes;patch.notes=next;if(!persist()){patch.notes=old;return}
 lastQuick=null;refresh();drawControls();drawView();say('마지막 등록을 취소했어요.');
}
function drawControls(){
 if(!['ess','wp'].includes(tab)){$('#control').innerHTML=tab==='farm'?goalBar():'';return}
 $('#control').innerHTML=(tab==='ess'?quickBar():'')+'<div class="filters '+(tab==='ess'?'essence-filters':'weapon-filters')+'"><div class="filter-selects" role="group" aria-label="드롭다운 필터">'+
 '<div class="option-filters">'+sel('a','1옵션',[...slot[0],['민첩|주요|힘','민첩 · 주요 · 힘']],filter.a)+sel('b','2옵션',slot[1],filter.b)+sel('c','3옵션',slot[2],filter.c)+'</div>'+
 sel('zone','파밍 권역',zoneList(),filter.zone)+sel('area','파밍 지역',areaList.flatMap((x,i)=>!filter.zone||zoneAt(i)===filter.zone?[[i,x]]:[]),filter.area)+(tab==='ess'?sel('status','보유 상태',[['done','완료 전체'],['exact','정확히 완료'],['extra','초과'],['undone','미완료'],['none','목표 없음'],['owned','소지 기록 있음'],['blank','소지 기록 없음']],filter.status):
 sel('grade','성급',[...new Set(weaponRows().map(x=>x.grade))].sort().reverse(),filter.grade)+sel('type','무기 종류',[...new Set(weaponRows().map(x=>x.type))].sort(),filter.type)+sel('weaponStatus','무기 소유',[['owned','소유'],['none','미소유']],filter.weaponStatus)+sel('essenceStatus','기질 보유',[['owned','보유'],['none','미보유']],filter.essenceStatus)+sel('weaponSort','정렬',[['sheet','시트 순서'],...(weaponHeader?[['header','열 제목으로 정렬']]:[]),['name','이름순'],['grade','성급 높은순'],['count','소유 개수순'],['essence','기질 보유순']],weaponHeader?'header':weaponSort,null))+
 (tab==='ess'?sel('sort','정렬',[['base','기본'],['status','완료 우선'],['missing','미완료 우선'],['owned','보유 개수순']],sort,null):'')+
 '</div><div class="filter-search"><label class="grow">빠른 검색<input type="search" name="q" placeholder="기질 옵션, 무기 이름, 소지 기록" value="'+esc(filter.q)+'"></label><button data-act="clear">초기화</button></div></div>';
}
function paged(rows,caption,fn){
 const size=20, total=Math.max(1,Math.ceil(rows.length/size));page=Math.max(0,Math.min(page,total-1));
 const start=page*size, part=rows.slice(start,start+size);
 const pager='<div class="page"><span>'+caption+' · '+rows.length+'개'+(rows.length?' 중 '+(start+1)+'–'+(start+part.length):'')+'</span><div class="pager"><button data-page="-1"'+(!page?' disabled':'')+'>이전</button><span>'+ (page+1)+' / '+total+'</span><button data-page="1"'+(page===total-1?' disabled':'')+'>다음</button></div></div>';
 return pager+(part.length?fn(part):'<div class="panel empty">조건에 맞는 결과가 없습니다. 필터를 바꿔 보세요.</div>');
}
const optsPass=(a,b,c,mask)=>match(a,filter.a)&&match(b,filter.b)&&match(c,filter.c)&&hasArea(mask);
function essenceView(){
 let rows=res.rows.filter(x=>optsPass(x.a,x.b,x.c,x.mask)&&qMatch(x.a,x.b,x.c,x.w,x.note)&&(!filter.status||{done:x.status.startsWith('O'),exact:x.status==='O',extra:x.status==='O(초과)',undone:x.deficit>0,none:x.status==='none',owned:!!x.note,blank:!x.note}[filter.status]));
 if(sort!=='base')rows.sort((a,b)=>sort==='owned'?owned(b.note)-owned(a.note):sort==='status'?Number(a.status==='X')-Number(b.status==='X'):Number(b.status==='X')-Number(a.status==='X'));
 return paged(rows,'기질 목록',r=>table(['옵션 조합','소지 여부','완료 여부','유효 무기','파밍 지역'],r.map(x=>'<tr><td>'+chips(x.a,x.b,x.c)+'</td><td><div class="row-owned"><input class="owned" data-note="'+esc(x.k)+'" aria-label="'+esc(x.k)+' 소지 기록" maxlength="150" value="'+esc(x.note)+'" placeholder="예: O113"><button class="tiny" data-own="'+esc(x.k)+'" aria-label="'+esc(x.k)+' 소지 1개 추가">+O</button></div></td><td class="nowrap">'+goalCell(x)+'</td><td class="weaponText '+((x.w.match(/\[/g)||[]).length>1?'multi':'')+'">'+(esc(x.w)||'—')+'</td><td class="regions">'+regions(x.mask)+'</td></tr>').join(''),true));
}
function weaponView(){
 const coverage=weaponEssenceCoverage(res.rows);
 const rows=weaponRows().map(x=>({...x,star:isFavorite(x),qty:weaponQty(x),...coverage(x)})).filter(x=>
  optsPass(x.a,x.b,x.c,x.mask)&&qMatch(x.name,x.a,x.b,x.c,x.type,x.grade)&&match(x.grade,filter.grade)&&match(x.type,filter.type)&&
  (!filter.weaponStatus||(filter.weaponStatus==='owned')===(x.qty>0))&&(!filter.essenceStatus||(filter.essenceStatus==='owned')===(x.ess>0)));
 const active=weaponHeader??(weaponSort==='sheet'?null:{key:weaponSort,direction:weaponSort==='name'?1:-1});
 sortWeaponRows(rows,active);
 const columns=[['favorite','즐겨찾기'],['name','무기 이름'],['grade','성급 · 종류'],['options','옵션 조합'],['regions','파밍 지역'],['owned','무기 소유'],['count','소유 개수'],['essence','기질 보유']];
 const headings=columns.map(([key,label])=>key==='favorite'?label:{key,label,direction:active?.key===key?active.direction:0});

 return '<p class="notice">기질 보유는 보유 / 조합 목표입니다. 2옵션이 없는 무기는 정확한 조합 목표에 쓰고 남은 개수 / 1·3옵션 공통 목표를 표시합니다.</p>'+paged(rows,'무기 목록',r=>table(headings,r.map(x=>tr(
  '<button type="button" class="favorite'+(x.star?' marked':'')+'" data-favorite="'+esc(x.key)+'" aria-pressed="'+x.star+'" aria-label="'+esc(x.name)+' 즐겨찾기">'+(x.star?'★':'☆')+'</button>', '<strong>'+esc(x.name)+'</strong>',esc(x.grade)+'성 · '+esc(x.type),chips(x.a,x.b,x.c),regions(x.mask),
  '<input type="checkbox" data-weapon-check="'+esc(x.key)+'" aria-label="'+esc(x.name)+' 소유"'+(x.qty?' checked':'')+'>',
  '<input class="weapon-count" type="number" min="0" max="9999" inputmode="numeric" data-weapon-count="'+esc(x.key)+'" aria-label="'+esc(x.name)+' 소유 개수" value="'+x.qty+'">',
  '<span class="status nowrap '+(x.essGoal===0?'':x.ess>=x.essGoal?'good':'miss')+'">'+x.ess+'/'+x.essGoal+'개</span>')).join(''),true));
}
const summaryMetrics={quantity:'목표 충족 수량',goals:'달성한 기질 목표'};
let summaryMetric='quantity', summaryPair=[2,3];
function summaryView(){
 const fmt=(filled,total)=>total?'<span class="counter">'+filled+' / '+total+' <small class="mini">('+percent(filled,total)+')</small></span>':'<span class="mini">목표 없음</span>';
 const pairs=[...summaryPair].sort((a,b)=>a-b);
 const metric=summaryMetrics[summaryMetric];
 const sum=(label,slots,pair=false)=>{
  const items=summarizeOptions(res.rows,slots,summaryMetric);
  const filled=items.reduce((n,x)=>n+x.filled,0),total=items.reduce((n,x)=>n+x.total,0);
  return '<section class="panel"><h2>'+esc(label)+'</h2><p class="mini">총합 '+fmt(filled,total)+'</p>'+
   table(pair?['조합',metric,'파밍 지역']:['옵션',metric],items.map(x=>tr(esc(x.labels.join(' · ')),fmt(x.filled,x.total),...(pair?[regions(x.mask)]:[]))).join(''))+'</section>';
 };
 const pill=(attr,value,label,active)=>'<button type="button" data-'+attr+'="'+value+'" class="'+(active?'active':'')+'" aria-pressed="'+active+'">'+esc(label)+'</button>';
 return '<div class="summary-controls" role="group" aria-label="집계 기준">'+Object.entries(summaryMetrics).map(([k,label])=>pill('summary-metric',k,label,k===summaryMetric)).join('')+'</div>'+
  '<p class="notice">'+(summaryMetric==='quantity'?'보유 수량을 목표 수량까지만 집계해요.':'목표 수량을 모두 채운 기질 목표만 달성으로 세요.')+' 2옵션 무관 목표는 1옵션·3옵션과 1·3 조합에만 포함돼요.</p>'+
  '<div class="summary-singles">'+[1,2,3].map(i=>sum(i+'옵션 총합',[i])).join('')+'</div>'+
  '<div class="summary-controls summary-pick" role="group" aria-label="조합할 옵션 선택"><span>조합할 옵션 2개</span>'+[1,2,3].map(i=>pill('summary-slot',i,i+'옵션',summaryPair.includes(i))).join('')+'</div>'+
  (pairs.length===2?sum(pairs.join('·')+'옵션 조합 총합',pairs,true):'<p class="notice">옵션을 하나 더 선택하면 조합 총합을 볼 수 있어요.</p>');
}
function farmView(){
 const farms=rankFarms({rows:res.rows,areas:areaList,areaZone:zoneAt,owned,target,weaponsOnly:farmWeaponsOnly});
 farmPresets=farms;
 const cards=farms.map((r,i)=>tr(
  '<strong>'+(i+1)+'</strong>', '<strong>'+esc(r.name)+'</strong><div class="mini">'+esc(r.zone)+'</div>',
  '<span class="options">'+r.firsts.map(x=>'<span class="chip a">'+esc(x)+'</span>').join('')+'</span>',
  '<span class="chip '+(r.slot===2?'b':'c')+'">'+r.slot+'옵션 · '+esc(r.locked)+'</span>',
  '<strong>'+percent(r.hits,r.outcomes)+'</strong><div class="mini">'+r.hits+' / '+r.outcomes+'가지</div>',
  '<details><summary>'+r.random.length+'종</summary>'+r.random.map(esc).join(' · ')+'</details>',
  '<button type="button" data-quick-farm="'+i+'">이 조합으로 입력</button>'
 )).join('');
 return '<section class="panel farming"><h2>한 번 파밍할 때 부족한 기질을 얻을 확률</h2><p class="mini">지역별로 부족한 기질을 얻을 확률이 가장 높은 설정을 보여줍니다. 고정 옵션만 지역 필터를 따르고, 고정하지 않은 슬롯은 필터에 없는 옵션까지 포함해 전체 후보가 같은 확률로 나온다고 계산합니다. 확률이 같으면 부족 수량이 더 많은 조합을 우선합니다.</p><label class="farm-switch"><input type="checkbox" id="farm-weapons"'+(farmWeaponsOnly?' checked':'')+'> 무기에 쓰이는 기질만 추천</label>'+
 (farms.length?table(['순위','파밍 지역','선택할 1옵션 3개','고정할 옵션 1개','획득 확률','무작위 옵션 후보','빠른 입력'],cards,true):'<p>추천할 지역이 없습니다. 지역과 옵션 데이터를 확인하세요.</p>')+'</section>';
}
let refreshing=false;
async function refreshGameData(button){
 if(refreshing)return;
 refreshing=true;button.disabled=true;button.textContent='시트 읽는 중…';
 let message;
 try{
  const update=await reloadCatalog(catalog,storage);
  setGame(update.state);
  if(update.changed){filter.area='';filter.zone='';page=0;lastQuick=null;}
  message=update.changed?'시트의 새 게임 데이터를 반영했어요.':'시트 게시본을 확인했어요. 바뀐 게임 데이터가 없어요.';
  if(!update.cached)message+=' 브라우저에 게임 데이터를 저장하지 못해 새로 열면 기본 목록을 표시해요.';
 }catch(e){message=e.message||'시트를 읽지 못했어요. 기존 데이터는 그대로입니다.';}
 finally{
  refreshing=false;const shouldFocus=document.activeElement===button;
  draw();if(shouldFocus)$('#view [data-act=refresh-sheet]')?.focus();say(message);
 }
}
function manageView(){
 return '<div class="manage"><section class="panel"><h2>플레이어 데이터</h2><p>기질·무기 보유 기록과 목표 설정을 JSON으로 백업하거나 복구할 수 있어요. 이 브라우저의 기록만 바뀝니다.</p><div class="panel-actions"><button data-act="export">JSON 내보내기</button><button data-act="import">JSON 불러오기</button><input id="backup" type="file" accept=".json,application/json" hidden></div></section>'+
 '<section class="panel"><h2>게임 데이터</h2><p>게시된 무기·지역·기질 옵션을 브라우저에서 직접 읽어요. 시트를 수정한 뒤 게시본에 반영되기까지 몇 분 걸릴 수 있어요.</p><p><a href="'+esc(sheetUrl('무기','html'))+'" target="_blank" rel="noopener noreferrer">공개 게임 데이터 시트 보기</a></p><button data-act="refresh-sheet"'+(refreshing?' disabled>시트 읽는 중…':'>시트에서 새로고침')+'</button>'+(catalog.checkedAt?'<p class="mini">시트 데이터 마지막 확인: '+esc(new Date(catalog.checkedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}))+'</p>':'<p class="mini">기본 게임 데이터를 표시합니다. 새로고침하면 최신 게시본을 확인해요.</p>')+'</section></div>';
}
function drawView(){closeRegion();drawStats();$('#view').innerHTML=({ess:essenceView,wp:weaponView,stats:summaryView,manage:manageView,farm:farmView}[tab])();}
function draw(){refresh();document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});drawControls();drawView()}
function updateNote(k,value,rerender=true){
 if(!validKeys.has(k))return;
 const v=value.slice(0,150);if(Object.hasOwn(patch.notes,k)&&patch.notes[k]===v)return;
 patch.notes[k]=v;persist();if(rerender){refresh();drawView()}
}
function saveGoals(next){
 const prev=patch.goals;patch.goals=next;
 if(!persist()){patch.goals=prev;return false}
 $('#editor').close();draw();say('기질 목표를 저장했어요.');return true;
}
function goalSettings(){
 const d=$('#editor'),g=patch.goals;
 d.innerHTML='<form><h2>기질 목표 설정</h2><p>도감 기본 + 무기별 필요 수량의 합 + 조합별 예외. 무기별 필요 수량은 성급 목표와 실보유 개수 중 큰 값입니다. 실보유를 끄면 성급 목표만 씁니다.</p>'+
 '<label class="field">도감 기본 수량 (조합당)<input name="base" type="number" required min="0" max="9999" step="1" value="'+g.base+'"></label>'+
 '<label class="farm-switch"><input name="actual" type="checkbox"'+(g.actual?' checked':'')+'> 무기 실보유 개수 반영</label>'+
 '<fieldset class="goal-grades"><legend>성급별 보유 목표 (무기당)</legend>'+weaponGrades.map(n=>'<label class="field">'+n+'성 목표<input name="grade'+n+'" type="number" required min="0" max="9999" step="1" value="'+g.grades[n]+'"></label>').join('')+'</fieldset>'+
 '<p class="mini">기질 도감의 보유 / 목표 숫자를 누르면 조합별 예외를 설정할 수 있어요. 2옵션이 없는 무기는 1·3옵션이 같은 공통 목표에 한 번만 더합니다.</p>'+
 '<div class="dialogActions"><button type="button" data-act="close">취소</button><button type="submit" class="primary">저장</button></div></form>';
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);
  saveGoals(readGoals({base:Number(f.get('base')),actual:f.has('actual'),grades:Object.fromEntries(weaponGrades.map(n=>[n,Number(f.get('grade'+n))])),offsets:g.offsets},goalKeyOK));
 };
 onDialogBackdrop(d,()=>d.close());
 d.showModal();
}
function goalDetail(k){
 const x=res.rows.find(r=>r.k===k);if(!x)return;
 const d=$('#editor'),g=patch.goals,t=x.detail;
 const signed=n=>n>=0?'+'+n:String(n);
 d.innerHTML='<form><h2>조합별 목표</h2>'+chips(x.a,x.b,x.c)+'<p>보유 '+owned(x.note)+'개 / 목표 '+x.goal+'개</p>'+
 '<p>도감 '+t.base+' + 무기 '+t.weapons+' · 예외 '+signed(t.adjustment)+'</p>'+
 (t.perWeapon.length?'<ul>'+t.perWeapon.map(y=>'<li>'+esc(y.name)+' '+y.quantity+'개</li>').join('')+'</ul>':'')+
 '<label class="field">이 조합만 추가·차감<input name="exact" type="number" required min="-9999" max="9999" step="1" value="'+t.adjustment+'"></label>'+
 '<h3>2옵션 무관 공통 목표</h3><p>무기 '+t.poolWeaponCount+' · 예외 '+signed(t.pairAdjustment)+' · 충족 '+Math.min(x.pool?.surplus??0,t.poolGoal)+' / '+t.poolGoal+'</p>'+
 (t.poolWeapons.length?'<ul>'+t.poolWeapons.map(y=>'<li>'+esc(y.name)+' '+y.quantity+'개</li>').join('')+'</ul>':'')+
 '<label class="field">2옵션 무관 추가·차감 (선택)<input name="pair" type="number" min="-9999" max="9999" step="1" value="'+t.pairAdjustment+'"></label>'+
 '<p class="mini">1·3옵션이 같으면 2옵션 종류와 상관없이 공통 목표에 한 번만 더합니다. 정확한 조합의 목표를 채운 뒤 남는 수량만 공통 목표에 계산합니다. 각 목표는 최소 0개입니다.</p>'+
 '<div class="dialogActions"><button type="button" data-act="close">취소</button><button type="submit" class="primary">저장</button></div></form>';
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.currentTarget);const offsets={...g.offsets};
  for(const [key,field] of [[k,'exact'],[t.pairKey,'pair']]){
   const n=Number(f.get(field));if(n)offsets[key]=n;else delete offsets[key];
  }
  saveGoals(readGoals({...g,offsets},goalKeyOK));
 };
 d.showModal();
}
function playerBackup(){
 return {format:'endfield-player',version:1,exportedAt:new Date().toISOString(),notes:patch.notes,weaponOwned:patch.weaponOwned,favorites:patch.favorites,goals:patch.goals};
}
function playerImport(raw){
 const modern=Object.hasOwn(raw||{},'format');
 if(modern&&(raw.format!=='endfield-player'||raw.version!==1))throw new Error('지원하지 않는 백업 버전이에요.');
 const notes=raw?.notes;
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw new Error('보유 기록이 없는 파일이에요.');
 if(Object.entries(notes).some(([k,v])=>!legacyNoteKey(k)||typeof v!=='string'||v.length>150))throw new Error('올바르지 않은 기질 기록이 있어요.');
 return {notes,weaponOwned:Object.hasOwn(raw,'weaponOwned')?readWeaponOwned(raw.weaponOwned):patch.weaponOwned,favorites:Object.hasOwn(raw,'favorites')?readFavorites(raw.favorites):patch.favorites,goals:Object.hasOwn(raw,'goals')?safeGoals(raw.goals):patch.goals};
}
async function importFile(file){
 if(!file)return;try{if(file.size>3e6)throw new Error('백업 파일이 너무 커요.');
 const raw=JSON.parse(await file.text());const p=playerImport(raw);if(!confirm('이 브라우저의 보유 기록을 선택한 JSON으로 복구할까요?'))return;
 const prev=patch;patch=p;if(!persist()){patch=prev;return}lastQuick=null;draw();say('보유 기록을 복구했어요.');
 }catch(e){say('불러오지 못했어요: '+e.message)}
}
document.addEventListener('input',e=>{const t=e.target;if(t.name==='q'&&t.closest('#control')){filter.q=t.value;page=0;drawView()}if(t.matches('[data-note]')){updateNote(t.dataset.note,t.value,false);refresh();drawStats()}});
document.addEventListener('change',e=>{
 const t=e.target;if(t.id==='farm-weapons'){farmWeaponsOnly=t.checked;drawView();$('#farm-weapons')?.focus();return}if(t.id==='backup'){importFile(t.files[0]);return}
 if(t.matches('[data-weapon-check]')){const x=weaponRows().find(x=>x.key===t.dataset.weaponCheck);if(x)editWeaponQty(x.key,t.checked?Math.max(1,weaponQty(x)):0);return}
 if(t.matches('[data-weapon-count]')){const value=t.value===''?0:Number(t.value);if(validWeaponOwnership(t.dataset.weaponCount,value))editWeaponQty(t.dataset.weaponCount,value);else{say('소유 개수는 0~9999 사이의 정수로 입력하세요.');drawView()}return}
 if(t.matches('[data-note]')){const row=res.rows.find(r=>r.k===t.dataset.note);const cells=t.closest('tr').cells;cells[2].innerHTML=goalCell(row);return}
 if(t.closest('#control')&&t.tagName==='SELECT'){if(t.name==='sort')sort=t.value;else if(t.name==='weaponSort'){weaponSort=t.value;weaponHeader=null;drawControls();$('#control select[name=weaponSort]')?.focus();}else filter[t.name]=t.value;if(t.name==='zone'){if(filter.area!==''&&filter.zone&&zoneAt(Number(filter.area))!==filter.zone)filter.area='';drawControls();$('#control select[name=zone]')?.focus()}page=0;drawView()}
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(b?.matches('[data-regions]')){if(regionAnchor===b&&regionPinned)closeRegion();else showRegion(b,true);return}
 if(!regionCard.contains(e.target))closeRegion();
 if(!b)return;
 if(b.dataset.weaponHead){
  const key=b.dataset.weaponHead,current=weaponHeader??(weaponSort==='sheet'?null:{key:weaponSort,direction:weaponSort==='name'?1:-1});
  weaponHeader={key,direction:current?.key===key?-current.direction:['name','options'].includes(key)?1:-1};
  weaponSort='sheet';drawControls();page=0;drawView();
  $('#view [data-weapon-head="'+key+'"]')?.focus({preventScroll:true});
  return;
 }
 if(b.dataset.summaryMetric){
  summaryMetric=b.dataset.summaryMetric;drawView();
  $('#view [data-summary-metric="'+summaryMetric+'"]')?.focus({preventScroll:true});return;
 }
 if(b.dataset.summarySlot){
  const slot=Number(b.dataset.summarySlot);
  if(summaryPair.includes(slot)){if(summaryPair.length>1)summaryPair=summaryPair.filter(x=>x!==slot)}
  else summaryPair=[...summaryPair.slice(-1),slot];
  drawView();$('#view [data-summary-slot="'+slot+'"]')?.focus({preventScroll:true});return;
 }
 if(b.dataset.quickFarm!==undefined){const preset=farmPresets[Number(b.dataset.quickFarm)];if(preset){tab='ess';page=0;draw();quickDialog(preset)}return}
 if(b.dataset.tab){tab=b.dataset.tab;page=0;filter.status='';draw();return}
 if(b.dataset.page){page+=Number(b.dataset.page);drawView();return}
 if(b.dataset.favorite){
  const x=weaponRows().find(w=>w.key===b.dataset.favorite);if(!x)return;
  const prev=patch.favorites;patch.favorites={...prev,[x.key]:!isFavorite(x)};
  if(!persist())patch.favorites=prev;
  page=0;drawView();
  [...document.querySelectorAll('[data-favorite]')].find(btn=>btn.dataset.favorite===x.key)?.focus({preventScroll:true});
  return;
 }
 if(b.dataset.goal){goalDetail(b.dataset.goal);return}
 if(b.dataset.own){const x=res.rows.find(r=>r.k===b.dataset.own);updateNote(x.k,x.note?x.note+', O':'O');return}
 switch(b.dataset.act){
 case 'close':$('#editor').close();break;
 case 'clear':filter=emptyFilters();sort='base';weaponSort='sheet';weaponHeader=null;page=0;draw();break;
 case 'quick-open':quickDialog();break;
 case 'quick-undo':undoQuick();break;
 case 'goal-settings':goalSettings();break;
 case 'refresh-sheet':void refreshGameData(b);break;
 case 'import':$('#backup').click();break;
 case 'export':{const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(playerBackup(),null,2)],{type:'application/json'}));l.download='endfield-player-'+new Date().toISOString().slice(0,10)+'.json';l.click();setTimeout(()=>URL.revokeObjectURL(l.href),2000);break}
 }
});
draw();
