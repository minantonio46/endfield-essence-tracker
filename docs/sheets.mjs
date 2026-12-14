const publishedTabGids=Object.freeze({'기질 옵션':'936894931','무기':'1171976482','파밍 지역':'1241711797'});
const csvByteLimit=250000;
function publishedSheetId(value){
 const id=typeof value==='string'?value.trim():'';
 return /^2PACX-[A-Za-z0-9_-]{20,200}$/.test(id)?id:null;
}
function parsePublishedCsv(text){
 const rows=[];let row=[],field='',state='start';
 const push=()=>{row.push(field);field='';state='start';if(row.length>26)throw Error('Too many columns');};
 const finish=()=>{push();if(row.some(c=>c.trim()))rows.push(row);row=[];if(rows.length>1000)throw Error('Too many rows');};
 for(let i=text.charCodeAt(0)===0xfeff?1:0;i<text.length;i++){
  const c=text[i];
  if(state==='quoted'){
   if(c==='"'){
    if(text[i+1]==='"'){field+='"';i++;}else state='closed';
   }else field+=c;
  }else if(c===',')push();
  else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;finish();}
  else if(c==='"'&&state==='start')state='quoted';
  else if(state==='closed'||c==='"')throw Error('Invalid CSV quote');
  else{field+=c;state='plain';}
 }
 if(state==='quoted')throw Error('Unclosed CSV quote');
 if(row.length||field||state==='closed')finish();
 if(!rows.length)throw Error('Empty CSV');
 return rows;
}
async function readPublishedCsv(response){
 const type=response.headers.get('content-type')?.toLowerCase()??'';
 if(!type.startsWith('text/csv')&&!type.startsWith('application/csv')&&!type.startsWith('application/octet-stream'))throw Error('Not CSV');
 if(!response.body||Number(response.headers.get('content-length'))>csvByteLimit)throw Error('CSV unavailable or too large');
 const decoder=new TextDecoder('utf-8',{fatal:true}), reader=response.body.getReader();
 let size=0,text='';
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>csvByteLimit)throw Error('CSV too large');
   text+=decoder.decode(value,{stream:true});
  }
  return parsePublishedCsv(text+decoder.decode());
 }finally{await reader.cancel().catch(()=>{});}
}

const publishedId='2PACX-1vRn4el7NXeFZHfuyYfswKS0ojr6l0qkqPhYcsp0xlZg94csmLmBJwU-mWrUulxe02bfyjAh9y1Kifsm';
const originalHost='https://docs.google.com';
const allowedHost=host=>host==='docs.google.com'||host==='sheets.googleusercontent.com'||/^[a-z0-9-]+-sheets\.googleusercontent\.com$/.test(host);
export function sheetUrl(tab,format='csv'){
 if(!Object.hasOwn(publishedTabGids,tab)||!['csv','html'].includes(format))throw Error('게시된 탭만 읽을 수 있어요.');
 const url=new URL('/spreadsheets/d/e/'+publishedId+'/pub',originalHost);
 url.search=new URLSearchParams({gid:publishedTabGids[tab],single:'true',output:format});
 return url;
}
export async function fetchSheetTables(request=fetch){
 return Object.fromEntries(await Promise.all(Object.keys(publishedTabGids).map(async tab=>{
  try{
   const res=await request(sheetUrl(tab),{mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
   const url=new URL(res.url||sheetUrl(tab));
   if(!res.ok||url.protocol!=='https:'||url.port||!allowedHost(url.hostname))throw Error('CSV unavailable');
   return [tab,await readPublishedCsv(res)];
  }catch{throw Error(tab+' 탭을 읽지 못했어요. 기존 게임 데이터는 그대로입니다.');}
 })));
}
export {parsePublishedCsv,publishedTabGids};
