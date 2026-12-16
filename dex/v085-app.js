'use strict';(async()=>{async function loadBase(){
 const response=await fetch('./v078-base.bin');
 if(!response.ok)throw Error('base '+response.status);
 if(typeof DecompressionStream!=='function')throw Error('gzip unsupported');
 const base=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
 if(base.games.length!==22)throw Error('base schema');
 for(const g of base.games){
  const compact=g.html;
  Object.defineProperty(g,'html',{configurable:true,enumerable:true,get(){
   return compact.replace(/@@PATH:(\d+)@@/g,(_,i)=>g.pieces[i].d);
  }});
 }
 return base;
}
function unpackGeometry(p,template,decode=atob){
 if(p.encoding!=='delta5')return p;
 function path(s){const bytes=decode(s);let i=0,x=0,y=0,open=false;const out=[];function num(){let v=0,m=1,n=0;while(i<bytes.length){const b=bytes.charCodeAt(i++);v+=(b&127)*m;if(!(b&128))return v%2?-(v+1)/2:v/2;m*=128;if(++n>6)throw Error('coordinate overflow')}throw Error('coordinate truncated')}while(i<bytes.length){const op=bytes.charCodeAt(i++);if(op===0){if(!open)throw Error('ring close');out.push('Z');open=false;continue}if(op===1){if(open)throw Error('ring start');open=true}else if(op!==2||!open)throw Error('path opcode');x+=num();y+=num();out.push((op===1?'M':'L')+(x/100000).toFixed(5)+','+(y/100000).toFixed(5))}if(open)throw Error('ring open');return out.join('')}
 const canonical=p.region,r=p.playRegion||canonical,g=p.game,pref=p.report.prefecture,n=g.members.length,label=pref+'市町村',blocked=p.report.components.length!==1,box=r.viewBox.join(' '),inset=!!r.inset;
 if(n!==canonical.pieces.length||n!==r.pieces.length||n!==g.pieces.length)throw Error('geometry count '+g.id);
 // The home screen only needs bounding boxes. Share one decode between the frame and collection.
 function lazyPath(target,key,mirror){
  let packed=target[key],decoded;
  const descriptor={enumerable:true,configurable:true,get(){
   if(decoded===undefined){decoded=path(packed);packed=null}
   return decoded;
  }};
  Object.defineProperty(target,key,descriptor);
  if(mirror)Object.defineProperty(mirror,key,descriptor);
 }
 lazyPath(canonical,'outline');for(let i=0;i<n;i++){const a=canonical.pieces[i],b=g.pieces[i];if(g.members[i]!==b.id||b.id!=='geo:jp:'+a.code+':01')throw Error('piece ID '+g.id);lazyPath(a,'d',b)}
 if(inset){lazyPath(r,'outline');g.previewViewBox=box;g.previewPieces=r.pieces.map((a,i)=>{if(g.members[i]!=='geo:jp:'+a.code+':01')throw Error('inset ID '+g.id);a.d=path(a.d);return {...g.pieces[i],d:a.d,b:a.b}})}
 function buildFrame(){let t=template.replace(/(<script[^>]+id="ward-data"[^>]*>)[\s\S]*?(<\/script>)/,'$1__MUNICIPAL_DATA__$2');
 t=t.replaceAll('滋賀県19市町に集約し、投影・簡略化（65m）・表示座標変換を実施。',pref+n+'市町村に集約し、投影・簡略化（65m）・表示座標変換を実施。'+(p.report.excludedUnassigned.length?' 所属未定地は対象外。':''));
 t=t.replaceAll('滋賀県19市町',pref+n+'市町村').replaceAll('19市町が一つにつながれば',n+'市町村が一つにつながれば').replaceAll('滋賀県市町',label).replaceAll('滋賀県',pref).replaceAll('Shiga Prefecture',g.id.split('-')[0].replace(/^./,c=>c.toUpperCase())+' Prefecture').replaceAll('SHIGA PREF.',g.id.split('-')[0].toUpperCase()+' PREF.').replaceAll('0 0 411.15 650',box).replaceAll('0 / 19','0 / '+n).replace('w:411.15,h:650','w:'+r.viewBox[2]+',h:'+r.viewBox[3]);
 t=t.replace(/const collectionIds=\[[^\]]*\], collectionSet="[^"]+";/,'const collectionIds='+JSON.stringify(g.members)+', collectionSet="'+g.id+'";');
 const palette=['#67A9B3','#B77B99','#E5B849','#3F817C','#A64E59','#7479A2','#C6AA77','#5278A5','#CC664F','#91AB73','#E09260'];
 t=t.replace(/const colorIndex=\[[^\]]*\];/,'const colorIndex='+JSON.stringify(g.pieces.map((q,i)=>{const k=palette.indexOf(q.color);return k<0?i%palette.length:k}))+ ';');

 if(blocked){
  const index=new Map(r.pieces.map((p,i)=>[p.code,i])),seen=new Set();
  const components=p.report.components.map(c=>c.map(code=>{const i=index.get(code);if(i===undefined||seen.has(i))throw Error('expert component '+g.id);seen.add(i);return i}));
  if(seen.size!==n||components.some(c=>!c.length))throw Error('expert coverage '+g.id);
  const byPiece=new Map(components.flatMap((c,k)=>c.map(i=>[i,k])));
  for(const key of Object.keys(r.seams)){const [i,j]=key.split(':').map(Number);if(!byPiece.has(i)||!byPiece.has(j)||byPiece.get(i)!==byPiece.get(j))throw Error('expert seam '+g.id)}
  const helper="\nconst expertComponents=__COMPONENTS__;\nconst expertComponentByPiece=new Map(expertComponents.flatMap((ids,k)=>ids.map(i=>[i,k])));\nfunction expertCompleteComponents(g){\n const counts=new Map();\n for(const i of g.ids){const k=expertComponentByPiece.get(i);if(k===undefined)return null;counts.set(k,(counts.get(k)||0)+1)}\n for(const [k,n] of counts)if(n!==expertComponents[k].length)return null;\n return counts.size?counts:null;\n}\nfunction expertIslandCost(g,h,tol,ad){\n if(expertComponents.length<2||ad>9)return null;\n const a=expertCompleteComponents(g),b=expertCompleteComponents(h);\n if(!a||!b||[...a.keys()].some(k=>b.has(k)))return null;\n const anchors=[center(g.ids),center(h.ids)];\n const d=Math.max(...anchors.map(p=>{const u=world(g,p.x,p.y),v=world(h,p.x,p.y);return Math.hypot(u.x-v.x,u.y-v.y)}));\n return d<=tol?d+ad*.5:null;\n}\n".replace('__COMPONENTS__',JSON.stringify(components));
  const insert='const expertSeams=region.seams;';
  const snapLoop='if(d<=tol&&(!best||d+ad*.5<best.cost))best={h,cost:d+ad*.5}}}';
  const oldInfo=n+'市町村が一つにつながれば完成。';
  if(!t.includes(insert)||!t.includes(snapLoop)||!t.includes(oldInfo))throw Error('expert template '+g.id);
  t=t.replace(insert,()=>insert+helper)
   .replace(snapLoop,()=>snapLoop.slice(0,-1)+'const islandCost=expertIslandCost(g,h,tol,ad);if(islandCost!==null&&(!best||islandCost<best.cost))best={h,cost:islandCost,island:true}}')
   .replace("let merged=false;for(;;)","let merged=false,aligned=false;for(;;)")
   .replace("if(!best)break;const h=best.h;","if(!best)break;if(best.island)aligned=true;const h=best.h;")
   .replace("if(merged)$('status').textContent=g.ids.length+'市町村 結合';","if(merged)$('status').textContent=g.ids.length+'市町村 '+(aligned?'位置合わせ成功':'結合');")
   .replace(oldInfo,'陸続きの部分をそれぞれ完成させ、離島・飛び地を本来の位置・向きに合わせれば完成。')
   .replace("free?'最大結合':'配置'","free?'最大結合・整列':'配置'")
   .replace("expertMap.setAttribute('aria-label',free?'自由配置の作業台'", "expertMap.setAttribute('aria-label',free?'自由配置・離島と飛び地の位置合わせの作業台'")
   .replace('</nav><div class="layout">','</nav><p id="expert-island-help" class="subtitle" hidden style="font-size:11px;margin:4px 0 8px">陸続きの地域を組み立て、離島・飛び地を正しい位置と向きに合わせよう。</p><div class="layout">')
   .replace("const free=mode==='expert';document.querySelector('.layout')","const free=mode==='expert';$('expert-island-help').hidden=!free;document.querySelector('.layout')");
 }
 if(inset){
  t=t.replace('if(expertComponents.length<2||ad>9)return null;','return null;')
    .replace('function expertProgress(){return Math.max(0,...groups.map(g=>g.ids.length))}','function expertProgress(){const sizes=new Map();for(const group of groups){const k=expertComponentByPiece.get(group.ids[0]);sizes.set(k,Math.max(sizes.get(k)||0,group.ids.length))}return [...sizes.values()].reduce((a,b)=>a+b,0)}')
    .replace('if(merged)collectionDiscover(g.ids);','if(merged||expertCompleteComponents(g))collectionDiscover(g.ids);')
    .replaceAll('陸続きの地域を組み立て、離島・飛び地を正しい位置と向きに合わせよう。','本土を組み立て、島しょ9町村は独立したピースとして置こう。位置合わせは不要。')
    .replaceAll('陸続きの部分をそれぞれ完成させ、離島・飛び地を本来の位置・向きに合わせれば完成。','本土を組み立て、島しょ9町村は独立して配置すれば完成。')
    .replace('</nav><p id="expert-island-help"','</nav><p class="subtitle" style="font-size:11px;margin:4px 0 8px">島しょ部は別枠表示（位置・縮尺を調整、小笠原村の島々も再配置）。図鑑・統計は元の地理データを使用。</p><p id="expert-island-help"');
 }
 if(/滋賀県|SHIGA PREF\.|shiga-prefecture|411\.15/.test(t))throw Error('template reference '+g.id);
 return t.replace('__MUNICIPAL_DATA__',()=>JSON.stringify(r).replaceAll('</','<\\/'));
 }
 g.expertAvailable=true;Object.defineProperty(g,'html',{configurable:true,get:buildFrame});return p
}
function appendExpansion(merged,p,{entities,sourceIds,parents}){
 for(const e of p.entities){const old=entities.get(e.id);if(!old){merged.entities.push(e);entities.set(e.id,e);continue}
 const sameType=old.localType===e.localType||(/^geo:jp:\d{2}:01$/.test(e.id)&&e.localType==='都道府県'&&['都','道','府','県'].includes(old.localType));
 if(p.encoding!=='delta5'||old.kind!==e.kind||!sameType||old.names[0].text!==e.names[0].text)throw Error('duplicate entity '+e.id);
 const promoted=e.collectible&&!old.collectible;old.collectible=old.collectible||e.collectible;old.sourceIds=[...new Set([...old.sourceIds,...e.sourceIds])];if(promoted){merged.entities.splice(merged.entities.indexOf(old),1);merged.entities.push(old)}}
 for(const s of p.sources){if(sourceIds.has(s.id))throw Error('duplicate source '+s.id);sourceIds.add(s.id);merged.sources.push(s)}
 if(merged.games.some(g=>g.id===p.game.id))throw Error('duplicate game '+p.game.id);
 for(const r of p.relationships){if(!entities.has(r.from)||!entities.has(r.to)||!sourceIds.has(r.sourceId))throw Error('relationship '+r.from);if(r.type==='administrative_parent'&&parents.has(r.from)){if(parents.get(r.from)!==r.to)throw Error('parent conflict '+r.from);continue}if(r.type==='administrative_parent')parents.set(r.from,r.to);merged.relationships.push(r)}
 for(const s of p.statistics){if(!entities.has(s.entityId)||!sourceIds.has(s.sourceId))throw Error('stat '+s.entityId);merged.statistics.push(s)}merged.games.push(p.game)
}
function joinExpansionStatistics(merged,pack,expected){
 const entries=new Map(merged.entities.map(e=>[e.id,e])),seen=new Set(),sourceIds=new Set(merged.sources.map(s=>s.id));
 if(pack.version!==1||pack.rows.length!==expected.size||pack.sources.length!==3)throw Error('statistics pack');
 for(const s of pack.sources){if(sourceIds.has(s.id))throw Error('duplicate statistics source');merged.sources.push(s);sourceIds.add(s.id)}
 const [areaSource,popSource,readingSource]=pack.sources.map(s=>s.id);
 const date='2025-10-01',boundaryReference={date,basis:'公表統計の市区町村区分'};
 const revisions=new Map();for(const s of merged.statistics){const key=[s.entityId,s.metric,s.referenceDate].join('|');revisions.set(key,Math.max(revisions.get(key)||0,s.revision||0))}
 function add(entityId,metric,value,unit,sourceId,referenceDate,definition,extra={}){const key=[entityId,metric,referenceDate].join('|');merged.statistics.push({entityId,metric,value,unit,sourceId,status:'observed',definition,referenceDate,geometryVersion:null,boundaryReference,revision:(revisions.get(key)||0)+1,...extra})}
 for(const [code,pop,old,area,ref,reading] of pack.rows){
  const id='geo:jp:'+code+':01',e=entries.get(id);
  if(!expected.has(id)||seen.has(id)||!e||!/^\d{5}$/.test(code)||!Number.isSafeInteger(pop)||pop<0||!Number.isSafeInteger(old)||old<0||!Number.isFinite(area)||area<=0||![0,1].includes(ref)||typeof reading!=='string'||!reading)throw Error('invalid statistics '+id);
  seen.add(id);const ja=e.names.find(n=>n.language==='ja');if(ja&&!ja.reading)ja.reading=reading;e.sourceIds=[...new Set([...e.sourceIds,areaSource,popSource,readingSource])];
  add(id,'official_area',area,'km2',areaSource,date,'公表面積',{referenceArea:!!ref,areaNote:ref?'境界未定部を有するため参考値':''});
  add(id,'population_census',pop,'person',popSource,date,'国勢調査・総人口（男女総数）');
  add(id,'population_census_2020_adjusted',old,'person',popSource,'2020-10-01','2025年10月1日境域への組替人口');
  if(old>0)add(id,'population_change_5y',100*(pop-old)/old,'%',popSource,date,'2020年組替人口から算出',{status:'derived'});
 }
 if(seen.size!==expected.size)throw Error('statistics coverage');
 return seen;
}
async function loadNationalPack(){
 const hashes=[2739574820,3871339689,554769252,2199294908,3138177589,2461931196,3504719311,2746621657,3754131414];
 const chunks=await Promise.all(hashes.map(async(hash,i)=>{const response=await fetch('./expansion-data/national-v060-part-'+String(i).padStart(2,'0')+'.bin');if(!response.ok)throw Error('national data '+i+': '+response.status);const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length!==(i===8?581052:700000))throw Error('national length '+i);let h=2166136261;for(const v of bytes)h=Math.imul(h^v,16777619)>>>0;if(h!==hash)throw Error('national checksum '+i);return bytes}));
 if(typeof DecompressionStream!=='function')throw Error('このブラウザでは全国データの展開に対応していません。ブラウザを更新してください。');
 const pack=await new Response(new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 if(pack.version!==1||pack.packs.length!==25||pack.statistics.version!==1||pack.statistics.rows.length!==902)throw Error('national pack schema');
 return pack;
}

const expansionPaths=["./expansion-data/shiga-pack.json","./expansion-data/osaka-geometry.json","./expansion-data/hyogo-geometry.json","./expansion-data/nara-geometry.json","./expansion-data/wakayama-geometry.json","./expansion-data/gifu-geometry.json","./expansion-data/mie-geometry.json","./expansion-data/shizuoka-geometry.json","./expansion-data/tochigi-geometry.json","./expansion-data/yamagata-geometry.json","./expansion-data/aomori-geometry.json","./expansion-data/iwate-geometry.json","./expansion-data/ibaraki-geometry.json","./expansion-data/gunma-geometry.json","./expansion-data/saitama-geometry.json","./expansion-data/chiba-geometry.json","./expansion-data/kanagawa-geometry.json","./expansion-data/miyagi-geometry.json","./expansion-data/akita-geometry.json","./expansion-data/fukushima-geometry.json"];
const [merged,national,expansions,[stats,east,east2,east3]]=await Promise.all([
 loadBase(),loadNationalPack(),
 Promise.all(expansionPaths.map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('expansion '+path+': '+r.status);return r.json()})),
 Promise.all(['seven','east','east2','east3'].map(async suffix=>{const r=await fetch('./expansion-data/statistics-2025-'+suffix+'.json');if(!r.ok)throw Error(suffix+' statistics '+r.status);return r.json()}))
]);
expansions.push(...national.packs);
const template=expansions[0].game.html;
const indexes={
 entities:new Map(merged.entities.map(e=>[e.id,e])),
 sourceIds:new Set(merged.sources.map(s=>s.id)),
 parents:new Map(merged.relationships.filter(r=>r.type==='administrative_parent').map(r=>[r.from,r.to]))
};
for(const p of expansions)appendExpansion(merged,unpackGeometry(p,template),indexes);
const geometryOnlyIds=new Set(expansions.filter(p=>p.encoding==='delta5').flatMap(p=>p.game.members));
for(const [suffix,p] of [['east',east],['east2',east2],['east3',east3]])if(p.version!==stats.version||JSON.stringify(p.columns)!==JSON.stringify(stats.columns))throw Error(suffix+' statistics schema');if(JSON.stringify(national.statistics.columns)!==JSON.stringify(stats.columns))throw Error('national statistics schema');const joined=joinExpansionStatistics(merged,{...stats,rows:[...stats.rows,...east.rows,...east2.rows,...east3.rows,...national.statistics.rows]},geometryOnlyIds);for(const id of joined)geometryOnlyIds.delete(id);const correction=national.readingCorrection;merged.sources.push(correction);for(const code of correction.codes){const e=merged.entities.find(x=>x.id==='geo:jp:'+code+':01');if(!e)throw Error('reading correction '+code);e.sourceIds=[...new Set([...e.sourceIds.filter(s=>s!=='abr-town-readings'),correction.id])]}if(merged.games.length!==67||merged.entities.filter(e=>e.collectible).length!==1912)throw Error('national final count');
'use strict';
const $=id=>document.getElementById(id), D=merged, modes=['easy','normal','hard','expert'], key='geography-collection-v1';
const entities=new Map(D.entities.map(e=>[e.id,e])), games=new Map(D.games.map(g=>[g.id,g])), memberGame=new Map(D.games.flatMap(g=>g.members.map(id=>[id,g]))), pieces=new Map(D.games.flatMap(g=>g.pieces.map(p=>[p.id,p]))), parent=new Map(D.relationships.filter(r=>r.type==='administrative_parent').map(r=>[r.from,r.to])), statRows=D.statistics;
const name=id=>entities.get(id)?.names.find(n=>n.language==='ja')?.text||id, reading=id=>entities.get(id)?.names.find(n=>n.language==='ja')?.reading||'', ids=D.entities.filter(e=>e.collectible).map(e=>e.id), known=new Set(ids), blank=()=>({schemaVersion:1,records:{},campaign:{revision:2,clears:{},unlocks:[],perfects:{}}}), el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}, svg=(tag,a)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(a).forEach(([k,v])=>n.setAttribute(k,v));return n};
let state=blank(), persist=true, storageWarning='', current='overview', gameId=[...D.games].sort((a,b)=>a.members.length-b.members.length)[0].id, scopeId='all', view='list', noticeTimer, frames=new Map(), activeDetail=null;
function validDate(x){return typeof x==='string'&&/^\d{4}-\d\d-\d\dT/.test(x)&&Number.isFinite(Date.parse(x))}
function achKey(a){return [a.gameSetId,a.geometryVersion,a.difficulty].join('|')}

function clearKey(g,m){return [g.id,g.geometryVersion,m].join('|')}
function cleanCampaign(raw,records){
 const c={revision:2,clears:{},unlocks:[],perfects:{}};
 if(raw&&typeof raw==='object'){
  for(const g of D.games)for(const m of modes){const k=clearKey(g,m);if(['clear','restored'].includes(raw.clears?.[k]))c.clears[k]=raw.clears[k];if(m!=='expert'&&c.clears[k]==='clear'&&raw.perfects?.[k]===true)c.perfects[k]=true}
  // v0.40/0.41 unlocks may originate from piece-level legacy records.
  // Only v0.42+ independently earned unlocks are trusted on import/load.
  if(raw.revision===2&&Array.isArray(raw.unlocks))c.unlocks=[...new Set(raw.unlocks.filter(k=>typeof k==='string'&&/^(?:[1-6]\|(easy|normal|hard|expert)|(?:city-[1-4]|pref-[1-5])\|easy)$/.test(k)))];
 }
 return c;
}
function combineCampaign(a,b){const clears={...a.clears};for(const [k,v] of Object.entries(b.clears))if(!clears[k]||v==='clear')clears[k]=v;return {revision:2,clears,unlocks:[...new Set([...a.unlocks,...b.unlocks])],perfects:{...a.perfects,...b.perfects}}}

function normalize(x){if(!x||x.schemaVersion!==1||!x.records||typeof x.records!=='object'||Array.isArray(x.records))throw Error('対応していない記録形式です');const out=blank();for(const [id,r] of Object.entries(x.records)){if(!/^geo:[a-z0-9:-]{1,100}$/.test(id)||!r||!validDate(r.firstDiscoveredAt)||!Array.isArray(r.achievements))throw Error('記録の形式が正しくありません');const a=new Map();for(const v of r.achievements){if(!v||typeof v.gameSetId!=='string'||!/^[a-z0-9-]{1,100}$/.test(v.gameSetId)||!/^\d{4}-\d\d-\d\d$/.test(v.geometryVersion)||!modes.includes(v.difficulty)||!validDate(v.firstAt)||!Number.isSafeInteger(v.count)||v.count<1)throw Error('達成記録の形式が正しくありません');const k=achKey(v),old=a.get(k);a.set(k,{gameSetId:v.gameSetId,geometryVersion:v.geometryVersion,difficulty:v.difficulty,firstAt:old&&Date.parse(old.firstAt)<Date.parse(v.firstAt)?old.firstAt:v.firstAt,count:Math.max(old?.count||0,v.count)})}out.records[id]={firstDiscoveredAt:r.firstDiscoveredAt,achievements:[...a.values()],favorite:r.favorite===true}}if(x.unfoundFavorites!==undefined){if(!Array.isArray(x.unfoundFavorites))throw Error('お気に入りの形式が正しくありません');for(const id of new Set(x.unfoundFavorites)){if(typeof id!=='string'||!known.has(id))continue;if(Object.hasOwn(out.records,id))out.records[id].favorite=true;else (out.unfoundFavorites??=[]).push(id)}}out.campaign=cleanCampaign(x.campaign,out.records);return out}
try{const raw=localStorage.getItem(key);if(raw)state=normalize(JSON.parse(raw));const probe=key+'-probe';localStorage.setItem(probe,'1');localStorage.removeItem(probe)}catch(e){persist=false;storageWarning='この環境では記録を自動保存できません。書き出しで保管してください。'}
function save(){if(!persist)return;try{localStorage.setItem(key,JSON.stringify(state))}catch{persist=false;storageWarning='自動保存に失敗しました。記録を書き出してください。';$('storageStatus').textContent=storageWarning}}
function merge(a,b){const out=normalize(a);for(const [id,r] of Object.entries(b.records)){const old=out.records[id];if(!old){out.records[id]=r;continue}const map=new Map(old.achievements.map(v=>[achKey(v),v]));for(const v of r.achievements){const k=achKey(v),prev=map.get(k);map.set(k,prev?{...prev,firstAt:Date.parse(prev.firstAt)<=Date.parse(v.firstAt)?prev.firstAt:v.firstAt,count:Math.max(prev.count,v.count)}:v)}out.records[id]={firstDiscoveredAt:Date.parse(old.firstDiscoveredAt)<=Date.parse(r.firstDiscoveredAt)?old.firstDiscoveredAt:r.firstDiscoveredAt,achievements:[...map.values()],favorite:old.favorite||r.favorite}}const pending=new Set([...(out.unfoundFavorites||[]),...(b.unfoundFavorites||[])]);delete out.unfoundFavorites;for(const id of pending){if(Object.hasOwn(out.records,id))out.records[id].favorite=true;else (out.unfoundFavorites??=[]).push(id)}out.campaign=combineCampaign(out.campaign,b.campaign);return out}
function found(id){return Object.hasOwn(state.records,id)}
// Optional schema-v1 extension: favorite-only IDs are never discovery records.
function removeUnfoundFavorite(id){if(!state.unfoundFavorites)return;state.unfoundFavorites=state.unfoundFavorites.filter(x=>x!==id);if(!state.unfoundFavorites.length)delete state.unfoundFavorites}
function setDexFavorite(id,value){if(!known.has(id))return;if(found(id)){state.records[id].favorite=value;removeUnfoundFavorite(id)}else if(value){if(!state.unfoundFavorites?.includes(id))(state.unfoundFavorites??=[]).push(id)}else removeUnfoundFavorite(id);save()}
function toast(t,l){const node=setLevelColor($('notice'),l);node.textContent=t;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{node.textContent='';setLevelColor(node,null)},3000)}
function progress(){$('menuPuzzleCount').textContent=String(D.games.length);const n=ids.filter(found).length;$('totalCount').textContent=n+'/'+ids.length;$('menuFound').textContent=n+'/'+ids.length;const g=games.get(gameId);setLevelTag($('playLevel'),levelOf(g));$('gameFound').textContent='図鑑 '+g.members.filter(found).length+'/'+g.members.length;$('storageStatus').textContent=storageWarning||'発見記録はこのブラウザに保存されます。端末間の自動同期はありません。';updateCampaignUI()}
window.addEventListener('message',e=>{const g=D.games.find(g=>frames.get(g.id)?.contentWindow===e.source),v=e.data;if(g&&v?.type==='geography-clear-v1'&&v.gameSetId===g.id){window.__geoCampaignClear(e.source,g.id,v.difficulty,v.misses);return}if(!g||!v||v.type!=='geography-discovery-v1'||v.gameSetId!==g.id||!modes.includes(v.difficulty)||!Array.isArray(v.ids)||v.ids.some(id=>!g.members.includes(id)))return;let fresh=0;const now=new Date().toISOString();for(const id of new Set(v.ids)){if(!found(id)){state.records[id]={firstDiscoveredAt:now,achievements:[],favorite:dexFavorite(id)};removeUnfoundFavorite(id);fresh++}const r=state.records[id],a={gameSetId:g.id,geometryVersion:g.geometryVersion,difficulty:v.difficulty,firstAt:now,count:1},old=r.achievements.find(x=>achKey(x)===achKey(a));if(old)old.count=Math.min(Number.MAX_SAFE_INTEGER,old.count+1);else r.achievements.push(a)}save();progress();if(fresh&&!campaignCleared(g,v.difficulty))toast('新規発見 +'+fresh);if(current==='dex')renderDex()});
const statIndex=new Map();for(const r of statRows){const k=r.entityId+'|'+r.metric;if(!statIndex.has(k))statIndex.set(k,[]);statIndex.get(k).push(r)}for(const rs of statIndex.values())rs.sort((a,b)=>b.referenceDate.localeCompare(a.referenceDate)||b.revision-a.revision);function latest(id,metric){return statIndex.get(id+'|'+metric)?.[0]}function atDate(id,metric,date){return statIndex.get(id+'|'+metric)?.find(r=>r.referenceDate===date)}
function area(id){return atDate(id,'official_area','2025-10-01')||latest(id,'official_area')||latest(id,'geometry_area')}
function population(id){return latest(id,'population_census')||latest(id,'population_resident_register')||latest(id,'population_estimate')}function density(id){const a=area(id),p=population(id);return a&&p&&a.metric==='official_area'&&a.value>0&&p.value!==null&&a.referenceDate===p.referenceDate&&a.boundaryReference.date===p.boundaryReference.date&&a.unit==='km2'&&p.unit==='person'?p.value/a.value:null}
function sourceName(r){return D.sources.find(s=>s.id===r.sourceId)?.title||r.sourceId}
function statNote(r){return r.referenceDate+' · '+sourceName(r)+' · '+r.definition}
function shape(id,defer=false){const p=pieces.get(id),b=p.b,pad=8;const s=svg('svg',{viewBox:`${b[0]-pad} ${b[1]-pad} ${b[2]-b[0]+2*pad} ${b[3]-b[1]+2*pad}`,'aria-hidden':'true',class:'shape'});if(defer){s.dataset.region=id;tileObserver.observe(s);return s}
 paintShape(s,p,id);return s}
function paintShape(s,p,id){s.append(svg('path',{d:p.d,fill:found(id)?p.color:'#d2cfc6','fill-rule':'evenodd',stroke:'#f2f0e9','stroke-width':'.6','vector-effect':'non-scaling-stroke'}));}
const tileObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries){
  const target=entry.target,id=target.dataset.region;
  if(!entry.isIntersecting||!id||!target.isConnected)continue;
  tileObserver.unobserve(target);
  delete target.dataset.region;
  paintShape(target,pieces.get(id),id);
 }
},{rootMargin:'480px 0px'}):null;
function mapSvg(g,preview=false,results=null){const s=svg('svg',{viewBox:g.previewViewBox||g.viewBox,role:preview?'img':'group','aria-label':name(g.scopeEntityId)+'の発見地図'+(g.previewViewBox?'（島しょ部は別枠表示）':'')});for(const p of g.previewPieces||g.pieces){const f=found(p.id),visible=preview||(!results||results.has(p.id))&&dexFilterMatches(p.id,$('filter').value);const a=svg('path',{d:p.d,fill:preview||f?p.color:'#d2cfc6',opacity:visible?1:.18,stroke:'#f2f0e9','stroke-width':'.75','vector-effect':'non-scaling-stroke','fill-rule':'evenodd'});if(!preview&&visible){a.setAttribute('tabindex','0');a.setAttribute('role','button');a.setAttribute('aria-label',name(p.id));a.dataset.id=p.id;a.onclick=()=>showDetail(p.id);a.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showDetail(p.id)}}}s.append(a)}return s}
// Keep the selection page and its scroll position for this play session.
let puzzleReturn=null;
function capturePuzzleReturn(){
 if(current==='play')return;
 const page=current==='gacha'?'gacha':'home';
 puzzleReturn={page,y:current===page?window.scrollY:0};
 $('puzzleBack').textContent=page==='gacha'?'← 土地ガチャ':'← パズル一覧';
}
// Restore the list only after synchronous progress/card updates and layout.
// Use the active game, not the game at the start of the play session.
function returnToPuzzleList(id=gameId){
 const fallback=puzzleReturn?.page==='home'?puzzleReturn.y:0;
 return go('home',()=>{
  const card=homeCards.get(id),r=card?.isConnected?card.getBoundingClientRect():null;
  const target=r&&r.width>0&&r.height>0?window.scrollY+r.top+r.height/2-window.innerHeight/2:fallback;
  const max=Math.max(0,document.scrollingElement.scrollHeight-window.innerHeight);
  window.scrollTo(0,Math.min(max,Math.max(0,target)));
 });
}
function returnFromPuzzle(){
 if(current!=='play')return;
 const target=puzzleReturn||{page:'home',y:0};
 if(target.page==='home')returnToPuzzleList();
 else if(go(target.page))window.scrollTo(0,target.y);
}
function openGame(id,preferred){const g=games.get(id);if(!g)return;if(!campaignCan(g)){toast(campaignLockText(levelOf(g)));$('gameSelect').value=gameId;return}if(preferred&&!campaignCan(g,preferred))return;capturePuzzleReturn();gameId=id;$('gameSelect').value=id;go('play');if(!frames.has(id)){const f=document.createElement('iframe');f.title=name(g.scopeEntityId)+'パズル';frames.set(id,f);f.srcdoc=campaignFrameHTML(g,preferred);$('frames').append(f)}else if(preferred){const f=frames.get(id);try{if(f.contentWindow.__geoGoMode)f.contentWindow.__geoGoMode(preferred);else f.srcdoc=campaignFrameHTML(g,preferred)}catch{f.srcdoc=campaignFrameHTML(g,preferred)}}for(const [k,f] of frames)f.hidden=k!==id;progress()}
function go(page,afterLayout=null){if($(page)?.hasAttribute('data-release-hidden'))return false;if(current==='market'&&page!=='market'){packingSave();physStop()}current=page;for(const p of ['overview','home','play','dex','compare','market','gacha','merger'])$(p).hidden=p!==page;$('homeBtn').classList.toggle('active',page==='overview'||page==='market'||page==='gacha'||page==='merger');$('playBtn').classList.toggle('active',page==='play'||page==='home');$('dexBtn').classList.toggle('active',page==='dex');$('compareBtn').classList.toggle('active',page==='compare');if(!afterLayout)window.scrollTo(0,0);if(page==='dex')renderDex();progress();if(afterLayout)afterLayout();return true}

const regions=[['北海道',['01']],['東北',['02','03','04','05','06','07']],['関東',['08','09','10','11','12','13','14']],['中部',['15','16','17','18','19','20','21','22','23']],['近畿',['24','25','26','27','28','29','30']],['中国',['31','32','33','34','35']],['四国',['36','37','38','39']],['九州・沖縄',['40','41','42','43','44','45','46','47']]];
const prefectureId=g=>'geo:jp:'+g.scopeEntityId.split(':')[2].slice(0,2)+':01';
const regionOf=g=>regions.find(([,codes])=>codes.includes(g.scopeEntityId.split(':')[2].slice(0,2)))?.[0]||'';
function searchNorm(x){return x.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/\s+/g,'')}
// Separate the scope of a puzzle (municipalities or wards) from its difficulty.
const layers=[{id:'city',label:'政令指定都市'},{id:'pref',label:'都道府県'}];
const layerOf=g=>g.scopeEntityId.split(':')[2].length===2?'pref':'city';
const dexLayerLabel=id=>id==='city'?'行政区':id==='pref'?'市町村':'すべて';
const uniqueMembers=list=>new Set(list.flatMap(g=>g.members));
const dexScopeUnit=()=>layerState.dex==='city'?'都市':layerState.dex==='pref'?'都道府県':'地域';
const layerState={home:'city',dex:'all'};
let dexWhiteMode=false,nationalWhiteData=null,nationalWhiteLoading=null,nationalWhiteError='';
const layerGames=prefix=>D.games.filter(g=>layerState[prefix]==='all'||layerOf(g)===layerState[prefix]);
function updateHomeLevels(){const select=$('homeLevel'),old=select.value;select.replaceChildren();const all=el('option','','すべて');all.value='';select.append(all);for(const l of levels){if(!layerGames('home').some(g=>levelOf(g)===l))continue;const o=el('option','',levelLabel(l)+'（'+l.range+'）');o.value=l.id;select.append(o)}select.value=[...select.options].some(o=>o.value===old)?old:''}
function setupLayers(){for(const prefix of ['home','dex']){const root=$(prefix+'Layers'),items=prefix==='dex'?[{id:'all',label:'すべて'},...layers]:layers;for(const l of items){const b=el('button','');b.type='button';b.dataset.layer=l.id;const subset=D.games.filter(g=>l.id==='all'||layerOf(g)===l.id);b.append(document.createTextNode(prefix==='dex'?dexLayerLabel(l.id):l.label),el('span','layer-count',String(prefix==='dex'?uniqueMembers(subset).size:subset.length)));b.onclick=()=>{if(prefix==='dex')dexWhiteMode=false;layerState[prefix]=l.id;refreshLayerTabs(prefix);if(prefix==='home'){updateHomeLevels();sortGames()}else{scopeId='all';resetDexScroll()}};root.append(b)}if(prefix==='dex'){const b=el('button','','白地図');b.type='button';b.dataset.layer='white';b.onclick=()=>{if(!dexWhiteMode){dexWhiteMode=true;refreshLayerTabs('dex');resetDexScroll()}};root.append(b)}refreshLayerTabs(prefix)}}
function refreshLayerTabs(prefix){for(const b of $(prefix+'Layers').querySelectorAll('button')){const active=prefix==='dex'&&dexWhiteMode?b.dataset.layer==='white':b.dataset.layer===layerState[prefix];b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}}
// Scope hits keep the full puzzle. Member hits must never reveal undiscovered names.
function scopeHit(g,q){
 const pid=prefectureId(g);
 return !q||[name(g.scopeEntityId),reading(g.scopeEntityId),name(pid),reading(pid)].some(v=>searchNorm(v).includes(q));
}
function memberHit(id,q){
 return [name(id),reading(id)].some(v=>searchNorm(v).includes(q));
}
function eligibleGames(prefix){const q=searchNorm($(prefix+'Query').value),r=$(prefix+'Region').value;return layerGames(prefix).filter(g=>{return (!r||regionOf(g)===r)&&(scopeHit(g,q)||(prefix==='dex'&&g.members.some(id=>memberHit(id,q))))})}
// Independent city/prefecture campaigns; old numeric unlocks are migration-only.
const levels=[
 {id:'city-1',course:'city',number:1,max:5,range:'1–5 ピース',legacy:1},
 {id:'city-2',course:'city',number:2,max:10,range:'6–10 ピース',legacy:2},
 {id:'city-3',course:'city',number:3,max:20,range:'11–20 ピース',legacy:3},
 {id:'city-4',course:'city',number:4,max:35,range:'21–35 ピース',legacy:4},
 {id:'pref-1',course:'pref',number:1,max:20,range:'11–20 ピース',legacy:3},
 {id:'pref-2',course:'pref',number:2,max:35,range:'21–35 ピース',legacy:4},
 {id:'pref-3',course:'pref',number:3,max:60,range:'36–60 ピース',legacy:5},
 {id:'pref-4',course:'pref',number:4,max:100,range:'61–100 ピース',legacy:6},
 {id:'pref-5',course:'pref',number:5,max:Infinity,range:'101 ピース以上',legacy:6}
];
const levelOf=g=>levels.find(l=>l.course===layerOf(g)&&g.members.length<=l.max);
const levelLabel=l=>'LEVEL '+String(l.number).padStart(2,'0');
function setLevelColor(node,l){if(l)node.dataset.levelNumber=String(l.number);else delete node.dataset.levelNumber;return node}
function setLevelTag(node,l){setLevelColor(node,l);node.hidden=!l;node.textContent=l?levelLabel(l):'';return node}

const modeSupported=(g,m)=>m!=='expert'||g.expertAvailable!==false;
const campaignKey=(l,m)=>l.id+'|'+m;
const campaignCleared=(g,m,c=state.campaign)=>['clear','restored'].includes(c.clears[clearKey(g,m)]);

const campaignPerfect=(g,m,c=state.campaign)=>m!=='expert'&&c.perfects?.[clearKey(g,m)]===true&&c.clears[clearKey(g,m)]==='clear';
function recordCampaignResult(c,g,m,misses){
 const k=clearKey(g,m),was=c.clears[k]==='clear',had=campaignPerfect(g,m,c);
 c.clears[k]='clear';
 if(m!=='expert'&&misses===0){if(!c.perfects)c.perfects={};c.perfects[k]=true}
 return {changed:!was||(!had&&campaignPerfect(g,m,c)),newPerfect:!had&&campaignPerfect(g,m,c)};
}

const levelGames=(l,m)=>D.games.filter(g=>levelOf(g)===l&&modeSupported(g,m));
function campaignStats(l,m,c=state.campaign){const gs=levelGames(l,m),done=gs.filter(g=>campaignCleared(g,m,c)).length;return {done,total:gs.length,need:Math.ceil(gs.length*.8)}}
function campaignAdvance(c){
 const set=new Set(c.revision===2?c.unlocks:[]),grant=l=>set.add(campaignKey(l,'easy'));
 // Keep previously earned access, including both subdivisions of former LEVEL 06.
 // Retain legacy keys for backup compatibility, but never award new numeric keys.
 for(const l of levels)if(set.has(l.legacy+'|easy'))grant(l);
 for(const g of D.games)if(modes.some(m=>campaignCleared(g,m,c)))grant(levelOf(g));
 for(const {id:course} of layers){
  const populated=levels.filter(l=>l.course===course&&levelGames(l,'easy').length);
  if(populated.length)grant(populated[0]);
  for(let i=1;i<populated.length;i++){
   const l=populated[i],prev=populated[i-1];
   if(set.has(campaignKey(prev,'easy'))){const s=campaignStats(prev,'easy',c);if(s.total&&s.done>=s.need)grant(l)}
  }
 }
 const next=[...set].sort();const changed=next.join(',')!==[...c.unlocks].sort().join(',');c.unlocks=next;return changed;
}
// v0.53: retained legacy difficulty unlock keys are inert; LEVEL easy keys remain permanent.
function campaignCan(g,m='easy',c=state.campaign){
 if(!g||!modes.includes(m)||!modeSupported(g,m)||!c.unlocks.includes(campaignKey(levelOf(g),'easy')))return false;
 return m==='easy'||m==='normal'||campaignCleared(g,m,c)||campaignCleared(g,'normal',c)||(m==='hard'&&campaignCleared(g,'easy',c));
}
function campaignModeReason(g,m,c=state.campaign){
 if(!modeSupported(g,m))return '準備中';
 if(!c.unlocks.includes(campaignKey(levelOf(g),'easy')))return campaignLockText(levelOf(g));
 if(campaignCan(g,m,c))return '解放済み';
 return (m==='hard'?'EASY または NORMAL':'NORMAL')+' をクリアすると '+m.toUpperCase()+' 解放';
}
function campaignLockIcon(){
 const i=svg('svg',{class:'campaign-lock-icon',viewBox:'0 0 24 24','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round',preserveAspectRatio:'xMidYMid meet'});
 i.append(svg('path',{d:'M7 11V8a5 5 0 0 1 10 0v3'}),svg('rect',{x:4,y:11,width:16,height:10,rx:2}),svg('circle',{cx:12,cy:16,r:1,fill:'currentColor',stroke:'none'}));return i;
}

function recoverable(g,m,records=state.records,c=state.campaign){
 return modeSupported(g,m)&&!campaignCleared(g,m,c)&&g.members.length>0&&g.members.every(id=>records[id]?.achievements.some(a=>a.gameSetId===g.id&&a.geometryVersion===g.geometryVersion&&a.difficulty===m&&a.count>0));
}
function recoveryCandidates(l,m){return levelGames(l,m).filter(g=>recoverable(g,m))}
function restoreCampaign(g,m){
 if(!recoverable(g,m))return false;
 state.campaign.clears[clearKey(g,m)]='restored';campaignAdvance(state.campaign);save();return true;
}
function recoveryPanel(l,m){
 const list=recoveryCandidates(l,m);if(!list.length)return null;
 const details=el('details','campaign-recovery'),summary=el('summary','','過去のクリア記録を復元（'+list.length+'作品）');
 details.append(summary,el('p','','全ピース達成済みの候補です。実際にクリアした作品だけ選んでください。'));
 const selected=new Set(),actions=el('div','campaign-recovery-actions'),all=el('button','line-btn','すべて選択'),apply=el('button','line-btn','選択したクリアを復元');
 all.type=apply.type='button';apply.disabled=true;const checks=[];
 for(const g of list){const label=el('label','campaign-recovery-row'),check=el('input');check.type='checkbox';check.onchange=()=>{if(check.checked)selected.add(g.id);else selected.delete(g.id);apply.disabled=!selected.size};checks.push([check,g]);label.append(check,el('span','',name(g.scopeEntityId)+' / '+m.toUpperCase()));details.append(label)}
 all.onclick=()=>{for(const [check,g] of checks){check.checked=true;selected.add(g.id)}apply.disabled=!selected.size};
 apply.onclick=()=>{if(!selected.size)return;const n=list.filter(g=>selected.has(g.id)&&restoreCampaign(g,m)).length;progress();toast(n+'作品のクリア記録を復元しました')};
 actions.append(all,apply);details.append(actions);return details;
}

function campaignRequirementLabel(l,s){return levelLabel(l)+' EASY '+s.need+'/'+s.total+' で解放 →'}
function campaignFraction(s){return s.done+'/'+s.total+' クリア済み ／ 解放条件 '+s.need+'/'+s.total}
function campaignLockText(l){
 const prev=campaignPreviousLevel(l);
 if(!prev)return '未解放';return levelLabel(prev)+' EASY '+campaignFraction(campaignStats(prev,'easy'));
}
function campaignNext(g,m){
 const l=levelOf(g),all=orderedGames(D.games.filter(x=>layerOf(x)===layerOf(g))),same=all.filter(x=>x!==g&&campaignCan(x,m)&&!campaignCleared(x,m));
 const other=all.filter(x=>x!==g&&campaignCan(x,'easy')&&!campaignCleared(x,'easy'));
 const target=same.find(x=>levelOf(x)===l)||same.find(x=>levelOf(x).number>l.number)||same[0];
 if(target)return {id:target.id,mode:m};
 const easy=other.find(x=>levelOf(x).number>l.number)||other[0];if(easy)return {id:easy.id,mode:'easy'};
 for(const d of modes){const x=all.find(x=>x!==g&&campaignCan(x,d)&&!campaignCleared(x,d));if(x)return {id:x.id,mode:d}}
 return null;
}


function campaignSilhouette(g){const s=svg('svg',{viewBox:g.previewViewBox||g.viewBox,role:'img','aria-label':'未解放の地域の輪郭'});for(const p of g.previewPieces||g.pieces)s.append(svg('path',{d:p.d,fill:'currentColor','fill-rule':'evenodd'}));return s}
function campaignCardStatus(g){
 const supported=modes.filter(m=>modeSupported(g,m)),done=supported.filter(m=>campaignCleared(g,m)),perfect=supported.filter(m=>campaignPerfect(g,m));
 return {perfect:perfect.length,count:done.length,total:supported.length,kind:done.length===0?'new':done.length===supported.length?'complete':'cleared',label:done.length===0?'未クリア':done.length===supported.length?'ALL CLEAR':done.at(-1).toUpperCase()+(campaignPerfect(g,done.at(-1))?' PERFECT':' CLEAR')};
}

function campaignPreviousLevel(l){return [...levels].reverse().find(p=>p.course===l.course&&p.number<l.number&&levelGames(p,'easy').length)}
function campaignNextLevel(l){return levels.find(p=>p.course===l.course&&p.number>l.number&&levelGames(p,'easy').length)}
function campaignLevelTarget(l){
 const next=campaignNextLevel(l);if(!next)return null;
 const stats=campaignStats(l,'easy');
 const open=state.campaign.unlocks.includes(campaignKey(next,'easy'));
 return {next,open,label:levelLabel(next)+(open?' 解放済み':' 解放条件 '+stats.need+'/'+stats.total)};
}
function campaignJumpPlan(l,visible,layer){
 if(visible)return {keep:true,layer};
 return {keep:false,layer:l.course};
}
function jumpToCampaignLevel(l){
 const find=()=>$('games').querySelector('.level-section[data-level="'+l.id+'"]');
 let section=find();const plan=campaignJumpPlan(l,!!section&&!section.hidden,layerState.home);
 if(!plan.keep){
  layerState.home=plan.layer;refreshLayerTabs('home');updateHomeLevels();
  $('homeQuery').value='';$('homeRegion').value='';$('homeLevel').value=String(l.id);sortGames();section=find();
 }
 if(section){const heading=section.querySelector('h2');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});const top=$('homeSticky').getBoundingClientRect().height+($('homeSticky').getBoundingClientRect().top>0?$('homeSticky').getBoundingClientRect().top:0)+12;window.scrollTo(0,Math.max(0,window.scrollY+section.getBoundingClientRect().top-top))}
}

function updateCampaignUI(){
 if(campaignAdvance(state.campaign))save();
 for(const [id,card] of homeCards){
  const g=games.get(id),locked=!campaignCan(g),was=card.classList.contains('campaign-locked');
  if(locked!==was||!card.querySelector('.campaign-card-status')){
   const main=el('button','campaign-card-main');main.type='button';main.onclick=()=>{if(campaignCan(g))openGame(g.id)};
   main.append(el('span','campaign-card-status'),locked?campaignSilhouette(g):mapSvg(g,true),el('strong','',locked?'未解放':name(g.scopeEntityId)),el('span','piece-count',locked?'':g.members.length+' PIECES'),el('small','',''),el('span','muted',locked?'':'パズルで遊ぶ →'));
   card.replaceChildren(main,el('div','campaign-modes'));
  }
  card.classList.toggle('campaign-locked',locked);const main=card.querySelector('.campaign-card-main');main.disabled=locked;const status=campaignCardStatus(g),statusRow=card.querySelector('.campaign-card-status');card.classList.toggle('campaign-card-cleared',!locked&&status.count>0);card.classList.toggle('campaign-card-complete',!locked&&status.kind==='complete');card.classList.toggle('campaign-card-perfect',!locked&&status.perfect>0);statusRow.hidden=locked;statusRow.className='campaign-card-status '+status.kind;statusRow.replaceChildren(el('span','campaign-status-label',(status.count?'✓ ':'')+status.label),el('span','campaign-status-count',status.count+'/'+status.total));main.setAttribute('aria-label',locked?'未解放の地域':name(g.scopeEntityId)+' '+status.label+' '+status.count+'/'+status.total+' 難易度クリア');
  card.querySelector('small').textContent=locked?'':g.members.filter(found).length+' / '+g.members.length+' 発見済み';
  const row=card.querySelector('.campaign-modes');row.replaceChildren();
  if(!locked)for(const m of modes){const done=campaignCleared(g,m),available=campaignCan(g,m),supported=modeSupported(g,m),perfect=campaignPerfect(g,m),kind=!supported?'unavailable':perfect?'done perfect':done?'done':available?'available':'locked',b=el('button','campaign-chip '+kind,m.toUpperCase()+(perfect?' ★':done?' ✓':''));b.type='button';b.disabled=!available;b.onclick=()=>{if(campaignCan(g,m))openGame(g.id,m)};b.setAttribute('aria-label',m.toUpperCase()+' '+(!supported?'準備中':perfect?'PERFECT':done?'クリア済み':available?'解放済み':'未解放'));if(kind==='locked'){b.append(campaignLockIcon());b.title=campaignModeReason(g,m)}row.append(b)}
 }
 for(const section of $('games').querySelectorAll('.level-section')){
  const l=levels.find(l=>l.id===section.dataset.level);const locked=!state.campaign.unlocks.includes(campaignKey(l,'easy'));
  section.classList.toggle('campaign-level-locked',locked);
  let panel=section.querySelector('.campaign-progress');if(!panel){panel=el('div','campaign-progress');section.querySelector('.level-head').after(panel)}
  panel.replaceChildren();
  if(locked){const prev=campaignPreviousLevel(l);if(prev){const s=campaignStats(prev,'easy'),link=setLevelColor(el('button','campaign-source-link',campaignRequirementLabel(prev,s)),prev);link.setAttribute('aria-label',levelLabel(prev)+' EASY '+s.need+'/'+s.total+' で解放。現在 '+s.done+'/'+s.total+' クリア済み。攻略へ移動');link.type='button';link.onclick=()=>jumpToCampaignLevel(prev);panel.append(link)}else panel.append(el('p','','未解放'));continue}
  for(const m of modes){const s=campaignStats(l,m),item=el('div','campaign-meter'),label=el('span','campaign-chip available',m.toUpperCase()+' '+s.done+'/'+s.total),track=el('div','campaign-track'),fill=el('i');fill.style.width=(s.total?100*s.done/s.total:0)+'%';track.append(fill);item.append(label,track);if(m==='easy'){const target=campaignLevelTarget(l);if(target){const note=setLevelColor(el('span','campaign-next-condition'+(target.open?' is-open':''),'→ '+target.label),target.next);item.append(note);if(!target.open&&s.total){const mark=el('b','campaign-threshold');mark.style.left=(100*s.need/s.total)+'%';track.append(mark);track.setAttribute('aria-label',campaignFraction(s))}}}panel.append(item)}
  panel.append(el('p','campaign-mode-rule','作品ごとに EASYクリア → HARD解放 ／ NORMALクリア → 全難易度解放'));
  for(const m of modes){const recovery=recoveryPanel(l,m);if(recovery)panel.append(recovery)}
 }
 const select=$('gameSelect');for(const o of select.options){const g=games.get(o.value);if(!g)continue;const locked=!campaignCan(g);o.disabled=locked;o.textContent=locked?'未解放（'+g.members.length+'）':name(g.scopeEntityId)+'（'+g.members.length+'）'}
 for(const f of frames.values())try{f.contentWindow.__geoSync?.()}catch{}
}
function instrumentPerfect(h){
 const edits=[
 ["let mode='easy',","let roundMisses=0;let mode='easy',"],
 ["function reset(){collectedThisRound.clear();","function reset(){roundMisses=0;collectedThisRound.clear();"],
 ["if(i!==chosen){$('status').textContent='もう一度';return}","if(i!==chosen){roundMisses++;$('status').textContent='もう一度';return}"],
 ["if(angles[chosen]!==0){$('status').textContent='向きを合わせる';return}","if(angles[chosen]!==0){roundMisses++;$('status').textContent='向きを合わせる';return}"],
 ["function showResult(){if(!ended)return;","function showResult(){if(!ended)return;const perfect=mode!=='expert'&&roundMisses===0;$('clear-title').textContent=perfect?'PERFECT!!':'CLEAR';$('clear-title').classList.toggle('perfect-result',perfect);$('result-celebration').classList.toggle('is-perfect',perfect);"],
 ["+' CLEAR\\nタイム '","+(mode!=='expert'&&roundMisses===0?' PERFECT!!':' CLEAR')+'\\nタイム '"]
 ];
 for(const [a,b] of edits){if(!h.includes(a))throw Error('perfect template '+a);h=h.replace(a,()=>b)}
 return h;
}

function campaignFrameHTML(g,preferred){
 let h=instrumentPerfect(g.html);const gate="function changeMode(next){";
 if(!h.includes(gate)||!h.includes("function finishGame(){if(ended)return;ended=Date.now();")||!h.includes('id="result-copy"'))throw Error('campaign adapter '+g.id);
 h=h.replace(gate,gate+"if(window.__geoCanMode&&!window.__geoCanMode(next))return;");
 h=h.replace("function finishGame(){if(ended)return;ended=Date.now();","function finishGame(){if(ended)return;ended=Date.now();parent.postMessage({type:'geography-clear-v1',gameSetId:"+JSON.stringify(g.id)+",difficulty:mode,misses:roundMisses},'*');try{parent.__geoCampaignClear?.(window,"+JSON.stringify(g.id)+",mode,roundMisses)}catch(e){console.error(e)}");
 const adapter="\n;(function(){\nconst gid=__GID__,initial=__INITIAL__;\nconst by=id=>document.getElementById(id);\nconst bridge=()=>parent.__geoCampaignInfo?.(window,gid,mode);\nconst dialog=by('clear-result'),share=by('result-share'),copy=by('result-copy');\nconst title=by('clear-title'),celebration=document.createElement('div');\ncelebration.id='result-celebration';\ntitle.before(celebration);celebration.append(title);\nconst next=document.createElement('button');next.type='button';next.className='result-share';next.id='result-next';next.textContent='次の地域へ →';\nshare.before(next);share.classList.remove('result-share');copy.replaceWith(share);\nconst list=document.createElement('button');list.type='button';list.id='result-list';list.textContent='パズル一覧に戻る';share.parentElement.after(list);\nconst accuracy=document.createElement('p');accuracy.id='result-accuracy';accuracy.className='result-seconds';by('result-seconds').after(accuracy);\nconst hint=document.createElement('p');hint.className='result-feedback';hint.style.margin='0';next.after(hint);\nconst style=document.createElement('style');style.textContent='.modebar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;align-items:stretch;padding-bottom:4px}.modebar .mode{display:flex;align-items:center;justify-content:center;gap:4px;box-sizing:border-box;width:100%;min-width:0;height:32px;min-height:32px;padding:0 2px;font-size:clamp(9px,2.65vw,11px);letter-spacing:.07em;line-height:1;border:1px solid transparent;border-radius:4px;margin:0}.mode .campaign-lock-icon{display:none}.modebar .mode[data-campaign-lock]{opacity:1!important;background:#deddd4;color:#626963;border-color:transparent;box-shadow:none;cursor:not-allowed}.modebar .mode[data-campaign-lock] .campaign-lock-icon{display:block;width:12px;height:12px;min-width:12px;min-height:12px;max-width:12px;max-height:12px;flex:0 0 12px;margin:0;overflow:hidden}.modebar .mode[data-campaign-lock]:hover{color:#626963}:root[data-theme=\"dark\"] .modebar .mode[data-campaign-lock]{background:#3d4242;color:#bdc1bb}:root[data-theme=\"dark\"] .modebar .mode[data-campaign-lock]:hover{color:#bdc1bb}@media(max-width:340px){.modebar{gap:3px}.modebar .mode{gap:2px;font-size:9px;letter-spacing:.02em;padding:0 1px}.modebar .mode[data-campaign-lock] .campaign-lock-icon{width:10px;height:10px;min-width:10px;min-height:10px;max-width:10px;max-height:10px;flex-basis:10px}}#result-next{width:100%;margin:0}#result-next+p{font-size:12px;min-height:0;margin:0;text-align:center}.result-actions{gap:7px;margin-top:12px}#result-list{min-height:40px;border:1px solid var(--line);background:transparent;color:var(--ink)}#result-next[hidden],#result-next+p[hidden]{display:none}#result-accuracy{font-size:12px;min-height:0;margin:3px 0 0}#result-celebration{display:contents}#result-celebration.is-perfect{display:block;--perfect-gold:#8d651c;--perfect-edge:#bc9751;position:relative;border:1px solid var(--perfect-edge);padding:12px 3px;margin:3px 0 0;border-radius:3px;background:linear-gradient(135deg,rgba(191,154,81,.11),transparent 55%,rgba(191,154,81,.08))}:root[data-theme=\"dark\"] #result-celebration.is-perfect{--perfect-gold:#edc778;--perfect-edge:#b99451}.perfect-result{color:var(--perfect-gold)!important;letter-spacing:.035em!important;padding-left:0!important;font-size:clamp(26px,8.2vw,34px)!important;transform:scaleX(.82);transform-origin:center;font-weight:700!important;line-height:1.12!important;white-space:nowrap;text-shadow:0 0 9px rgba(191,154,81,.18)}.perfect-result::before,.perfect-result::after{content:\"★\";display:inline-block;font-size:.37em;vertical-align:.48em;font-weight:400;color:var(--perfect-gold)}.perfect-result::before{margin-right:.38em}.perfect-result::after{margin-left:.38em}@media(max-width:340px){.perfect-result{font-size:24px!important}}';document.head.append(style);\nconst note=document.createElement('p');note.style.cssText='font-size:11px;margin:4px 0 8px;opacity:.75;text-align:right';document.querySelector('.modebar').after(note);\nwindow.__geoCanMode=m=>{const info=bridge();return !!info?.allowed.includes(m)};\nwindow.__geoSync=()=>{const info=bridge();if(!info)return;for(const b of document.querySelectorAll('[data-mode]')){const m=b.dataset.mode,available=info.allowed.includes(m),supported=info.supported.includes(m);b.disabled=!available;b.setAttribute('aria-disabled',String(!available));b.toggleAttribute('data-campaign-lock',!available&&supported);if(!available)b.title=supported?info.reasons[m]:'準備中';else b.title=b.dataset.originalTitle||''}\n const locked=info.supported.filter(m=>!info.allowed.includes(m));note.textContent=locked.length?locked.map(m=>info.reasons[m]).join(' ／ '):'全対応難易度解放済み';\n next.hidden=!info.next;hint.hidden=!info.next;next.textContent='次の地域へ →';hint.textContent=info.next?info.next.name+' / '+info.next.mode.toUpperCase():'';accuracy.hidden=mode==='expert';accuracy.textContent=mode==='expert'?'':'ミス '+roundMisses+' 回';\n};\nfor(const b of document.querySelectorAll('[data-mode]')){\n b.dataset.originalTitle=b.title;\n const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg');\n icon.setAttribute('class','campaign-lock-icon');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('focusable','false');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.8');icon.setAttribute('preserveAspectRatio','xMidYMid meet');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');\n const shackle=document.createElementNS(ns,'path');shackle.setAttribute('d','M7 11V8a5 5 0 0 1 10 0v3');\n const body=document.createElementNS(ns,'rect');body.setAttribute('x','4');body.setAttribute('y','11');body.setAttribute('width','16');body.setAttribute('height','10');body.setAttribute('rx','2');\n const keyhole=document.createElementNS(ns,'circle');keyhole.setAttribute('cx','12');keyhole.setAttribute('cy','16');keyhole.setAttribute('r','1');keyhole.setAttribute('fill','currentColor');keyhole.setAttribute('stroke','none');\n icon.append(shackle,body,keyhole);b.append(icon);\n}\nwindow.__geoGoMode=m=>{if(m&&m!==mode&&window.__geoCanMode(m)){reset();changeMode(m)}window.__geoSync()};\nnext.onclick=()=>{dialog.close();parent.__geoCampaignNext?.(window,gid,mode)};\nlist.onclick=()=>{dialog.close();parent.__geoCampaignList?.(window,gid)};\nnew MutationObserver(()=>{if(dialog.open)window.__geoSync()}).observe(dialog,{attributes:true,attributeFilter:['open']});\nwindow.__geoSync();if(initial)window.__geoGoMode(initial);\n})();\n".replace('__GID__',JSON.stringify(g.id)).replace('__INITIAL__',JSON.stringify(preferred||'easy'));
 const end=h.lastIndexOf('</script>');if(end<0)throw Error('campaign script '+g.id);return h.slice(0,end)+adapter+h.slice(end);
}
window.__geoCampaignInfo=(source,id,m)=>{
 const g=games.get(id);if(!g||frames.get(id)?.contentWindow!==source)return null;
 const l=levelOf(g),next=campaignNext(g,m);
 return {allowed:modes.filter(d=>campaignCan(g,d)),supported:modes.filter(d=>modeSupported(g,d)),reasons:Object.fromEntries(modes.map(d=>[d,campaignModeReason(g,d)])),next:next?{...next,name:name(games.get(next.id).scopeEntityId)}:null};
};
window.__geoCampaignClear=(source,id,m,misses)=>{
 const g=games.get(id);if(!g||frames.get(id)?.contentWindow!==source||!campaignCan(g,m))return;
 const c=state.campaign,before=new Set(c.unlocks),beforeModes=new Set(modes.filter(d=>campaignCan(g,d))),result=recordCampaignResult(c,g,m,misses);if(!result.changed)return;campaignAdvance(c);save();progress();
 const added=c.unlocks.filter(k=>!before.has(k)),newModes=modes.filter(d=>campaignCan(g,d)&&!beforeModes.has(d));const unlockedLevels=added.map(k=>levels.find(l=>campaignKey(l,'easy')===k)).filter(Boolean),notices=[...unlockedLevels.map(l=>levelLabel(l)),...newModes.map(d=>d.toUpperCase())];if(notices.length)toast(notices.join('・')+' 解放！',unlockedLevels.length===1?unlockedLevels[0]:undefined);
};
window.__geoCampaignList=(source,id)=>{const g=games.get(id);if(!g||frames.get(id)?.contentWindow!==source)return;returnToPuzzleList(gameId)};
window.__geoCampaignNext=(source,id,m)=>{
 const g=games.get(id);if(!g||frames.get(id)?.contentWindow!==source)return;
 const next=campaignNext(g,m);if(next)openGame(next.id,next.mode);else returnToPuzzleList(gameId)
};

const orderedGames=(list,byPieces=true)=>[...list].sort((a,b)=>levels.indexOf(levelOf(a))-levels.indexOf(levelOf(b))||(byPieces?a.members.length-b.members.length:0));
function filteredDexGames(){const eligible=eligibleGames('dex');return scopeId==='all'?eligible:eligible.filter(g=>g.id===scopeId)}
function updateScope(){const available=eligibleGames('dex'),sel=$('scopeSelect');if(scopeId!=='all'&&!available.some(g=>g.id===scopeId))scopeId='all';sel.replaceChildren();const all=el('option','','すべて（'+available.length+dexScopeUnit()+'）');all.value='all';sel.append(all);for(const layer of layers){for(const l of levels){const subset=orderedGames(available.filter(g=>layerOf(g)===layer.id&&levelOf(g)===l));if(!subset.length)continue;const group=el('optgroup');group.label=(layerState.dex==='all'?dexLayerLabel(layer.id)+' · ':'')+levelLabel(l)+' · '+l.range;setLevelColor(group,l);for(const g of subset){const o=el('option','',name(g.scopeEntityId)+'（'+g.members.filter(found).length+'/'+g.members.length+'）');o.value=g.id;group.append(o)}sel.append(group)}}sel.value=scopeId;sel.disabled=!available.length;setLevelTag($('scopeLevel'),scopeId==='all'?null:levelOf(games.get(scopeId)));$('dexResults').textContent=uniqueMembers(available).size+' / '+uniqueMembers(layerGames('dex')).size+' 区域'}
function filterHome(){const chosen=$('homeLevel').value;const available=new Set(eligibleGames('home').filter(g=>!chosen||String(levelOf(g).id)===chosen).map(g=>g.id));for(const card of $('games').querySelectorAll('[data-game]'))card.hidden=!available.has(card.dataset.game);for(const section of $('games').querySelectorAll('.level-section')){const cards=[...section.querySelectorAll('[data-game]')],n=cards.filter(c=>!c.hidden).length;section.hidden=n===0;section.querySelector('.level-count').textContent=n+' / '+cards.length+' 作品'}$('homeResults').textContent=available.size+' / '+layerGames('home').length+' 地域';$('homeCompactResults').textContent=$('homeResults').textContent;$('homeEmpty').hidden=available.size!==0}
function setupRegionTools(){for(const prefix of ['home','dex']){const select=$(prefix+'Region'),all=el('option','','すべての地方');all.value='';select.append(all);for(const [r] of regions){const opt=el('option','',r);opt.value=r;select.append(opt)}const refresh=prefix==='home'?filterHome:()=>{scopeId='all';resetDexScroll()};$(prefix+'Query').addEventListener('input',refresh);select.addEventListener('change',refresh);$(prefix+'Clear').onclick=()=>{$(prefix+'Query').value='';select.value='';if(prefix==='home')$('homeLevel').value='';refresh()}}$('scopeSelect').onchange=e=>{scopeId=e.target.value;resetDexScroll()}}
function scopeMembers(){
 const q=searchNorm($('dexQuery').value);
 const selected=filteredDexGames().flatMap(g=>scopeHit(g,q)?g.members:g.members.filter(id=>memberHit(id,q)));
 if(scopeId!=='all')return selected;
 const members=new Set(selected);
 return ids.filter(id=>members.has(id));
}
// M02-01: a collection map, independent of list/map filters and save format.
function whiteMapSvg(g){
 const inset=!!(g.previewViewBox&&g.previewPieces),s=svg('svg',{viewBox:inset?g.previewViewBox:g.viewBox,role:'group','aria-label':name(g.scopeEntityId)+'の白地図'+(inset?'（島しょ部は別枠表示）':''),class:'white-map-svg'});
 for(const p of inset?g.previewPieces:g.pieces){
  const f=found(p.id),a=svg('path',{d:p.d,class:f?'white-region is-found':'white-region is-unknown',fill:f?'#b4cbb9':'#faf8f2',stroke:'#737d73','stroke-width':'.8','vector-effect':'non-scaling-stroke','fill-rule':'evenodd'});
  if(known.has(p.id)){a.setAttribute('tabindex','0');a.setAttribute('role','button');a.setAttribute('aria-label',name(p.id));a.onclick=()=>showDetail(p.id);a.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showDetail(p.id)}}}
  s.append(a);
 }
 return s;
}

function whiteGames(layer){return D.games.filter(g=>layerOf(g)===layer)}
function whiteProgress(gs){const members=[...uniqueMembers(gs)],n=members.filter(found).length;return {n,total:members.length}}
function setWhiteHeader(n,total){$('foundNum').textContent=n;$('denom').textContent=' / '+total;$('meterFill').style.width=(total?100*n/total:0)+'%'}
function nationalWhiteFill(n,total){if(!n||!total)return '#faf8f2';const t=.22+.78*n/total,a=[250,248,242],b=[98,151,128];return '#'+a.map((x,i)=>Math.round(x+(b[i]-x)*t).toString(16).padStart(2,'0')).join('')}
function nationalWhiteMatches(data,gs){if(data?.version!==1||data.prefectures?.length!==47||typeof data.viewBox!=='string')return false;const by=new Map(gs.map(g=>[g.scopeEntityId.split(':')[2],g]));const seen=new Set();return data.prefectures.every(p=>{const g=by.get(p.code);if(!g||seen.has(p.code)||typeof p.d!=='string'||!p.d||!Array.isArray(p.codes))return false;seen.add(p.code);const codes=new Set(p.codes);return codes.size===g.members.length&&g.members.every(id=>codes.has(id.split(':')[2]))})}
function whiteProject(lon,lat,precision=10){const rad=Math.PI/180,lon0=137*rad,lat0=35*rad;lon*=rad;lat*=rad;const d=lon-lon0,k=Math.sqrt(2/(1+Math.sin(lat0)*Math.sin(lat)+Math.cos(lat0)*Math.cos(lat)*Math.cos(d)));return [Math.round(3200*k*Math.cos(lat)*Math.sin(d)*precision)/precision,Math.round(-3200*k*(Math.cos(lat0)*Math.sin(lat)-Math.sin(lat0)*Math.cos(lat)*Math.cos(d))*precision)/precision]}
function whiteWardGeometry(data,code){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length)throw Error('行政区形状 '+code);
 const bounds=[Infinity,Infinity,-Infinity,-Infinity],paths=[];
 for(const f of data.features){const g=f.geometry;if(g?.type!=='Polygon'&&g?.type!=='MultiPolygon')throw Error('行政区形式 '+code);
 for(const ring of g.type==='Polygon'?g.coordinates:g.coordinates.flat()){if(ring.length<4)continue;const points=[];for(const p of ring){if(!Number.isFinite(p[0])||!Number.isFinite(p[1]))throw Error('座標 '+code);const q=whiteProject(p[0],p[1],100);if(!points.length||q[0]!==points.at(-1)[0]||q[1]!==points.at(-1)[1])points.push(q);bounds[0]=Math.min(bounds[0],q[0]);bounds[1]=Math.min(bounds[1],q[1]);bounds[2]=Math.max(bounds[2],q[0]);bounds[3]=Math.max(bounds[3],q[1])}if(points.length>=4)paths.push('M'+points.map(q=>q.join(',')).join('L')+'Z')}}
 if(!paths.length)throw Error('行政区形状なし '+code);return {code,d:paths.join(''),b:bounds}
}
const whiteCityCode=id=>id.split(':')[2],whiteId=code=>'geo:jp:'+code+':01';
const whiteMapState={z:1,cx:null,cy:null},whiteWardCache=new Map(),whiteWardPending=new Map(),whiteWardErrors=new Set();
let whiteMunicipal=null,whiteMunicipalPending=null,whiteMunicipalError='',whiteMapRefresh=null;
function notifyWhiteMap(){if(current==='dex'&&dexWhiteMode&&whiteMapRefresh)whiteMapRefresh()}
function loadNationalWhite(){if(nationalWhiteLoading)return;nationalWhiteError='';nationalWhiteLoading=fetch('./expansion-data/national-white-v070.json').then(r=>{if(!r.ok)throw Error('map '+r.status);return r.json()}).then(data=>{if(!nationalWhiteMatches(data,whiteGames('pref')))throw Error('地域コードの不一致');nationalWhiteData=data}).catch(e=>{nationalWhiteError=e.message}).finally(()=>{nationalWhiteLoading=null;if(current==='dex'&&dexWhiteMode)renderDex()})}
function validateWhiteMunicipal(packs,expected){
 const rows=packs.flatMap((p,i)=>{if(p.version!==1||p.part!==i||!Array.isArray(p.rows))throw Error('市町村データ形式');return p.rows}),seen=new Set();
 for(const p of rows){if(!expected.has(p.code)||seen.has(p.code)||typeof p.d!=='string'||!p.d||!Array.isArray(p.b)||p.b.length!==4||!p.b.every(Number.isFinite)||p.b[0]>p.b[2]||p.b[1]>p.b[3])throw Error('市町村コード '+p.code);seen.add(p.code)}
 if(seen.size!==expected.size)throw Error('市町村データ不足');return rows
}
function loadWhiteMunicipal(){if(whiteMunicipalPending||whiteMunicipal||whiteMunicipalError)return;whiteMunicipalPending=Promise.all(Array.from({length:5},(_,i)=>fetch('./expansion-data/white-municipal-v072-'+i+'.json').then(r=>{if(!r.ok)throw Error('map '+r.status);return r.json()}))).then(packs=>{whiteMunicipal=validateWhiteMunicipal(packs,new Set(nationalWhiteData.prefectures.flatMap(p=>p.codes)))}).catch(e=>{whiteMunicipalError=e.message}).finally(()=>{whiteMunicipalPending=null;notifyWhiteMap()})}
const whiteWardSource='1e7e3f4d9979894d4653357d6326f462beeb1d81';
const whiteWardParts=Object.freeze({'01100':1,'04100':1,'11100':1,'12100':1,'14100':2,'14130':1,'14150':1,'15100':1,'22100':1,'22130':1,'23100':1,'26100':1,'27100':2,'27140':1,'28100':1,'33100':1,'34100':1,'40100':1,'40130':1,'43100':1});
function validateWhiteWards(packs,g){
 const city=whiteCityCode(g.scopeEntityId),expected=new Set(g.members.map(whiteCityCode)),seen=new Set(),rows=[];
 if(packs.length!==whiteWardParts[city])throw Error('行政区ファイル数 '+city);
 for(const [i,p] of packs.entries()){if(p?.version!==1||p.city!==city||p.part!==i||p.source!==whiteWardSource||!Array.isArray(p.rows))throw Error('行政区データ形式 '+city);
 for(const row of p.rows){if(!expected.has(row.code)||seen.has(row.code)||typeof row.d!=='string'||!row.d.startsWith('M')||!row.d.endsWith('Z')||!Array.isArray(row.b)||row.b.length!==4||!row.b.every(Number.isFinite)||row.b[0]>row.b[2]||row.b[1]>row.b[3])throw Error('行政区コード '+row.code);seen.add(row.code);rows.push(row)}}
 if(seen.size!==expected.size)throw Error('行政区不足 '+city);return rows
}
function loadWhiteWards(g){if(whiteWardCache.has(g.id)||whiteWardPending.has(g.id)||whiteWardErrors.has(g.id)||whiteWardPending.size>=2)return;
 const city=whiteCityCode(g.scopeEntityId),parts=whiteWardParts[city];
 if(!parts){whiteWardErrors.add(g.id);notifyWhiteMap();return}
 const work=Promise.all(Array.from({length:parts},(_,i)=>fetch('./expansion-data/white-wards-v075-'+city+'-'+i+'.json').then(r=>{if(!r.ok)throw Error('行政区 '+r.status);return r.json()}))).then(packs=>whiteWardCache.set(g.id,validateWhiteWards(packs,g))).catch(()=>whiteWardErrors.add(g.id)).finally(()=>{whiteWardPending.delete(g.id);notifyWhiteMap()});
 whiteWardPending.set(g.id,work);return work
}
function whiteView(base,state){const [x,y,w,h]=base,z=Math.max(1,Math.min(100,state.z)),vw=w/z,vh=h/z,cx=Math.max(x+vw/2,Math.min(x+w-vw/2,state.cx??x+w/2)),cy=Math.max(y+vh/2,Math.min(y+h-vh/2,state.cy??y+h/2));return {z,cx,cy,box:[cx-vw/2,cy-vh/2,vw,vh]}}
function whiteZoom(base,state,factor,anchor,fx=.5,fy=.5){const old=whiteView(base,state),z=Math.max(1,Math.min(100,old.z*factor)),w=base[2]/z,h=base[3]/z;return whiteView(base,{z,cx:anchor[0]+(.5-fx)*w,cy:anchor[1]+(.5-fy)*h})}
function whiteFit(base,b,minimum=1){const w=Math.max(.01,b[2]-b[0]),h=Math.max(.01,b[3]-b[1]),z=Math.max(minimum,Math.min(base[2]/(w*1.45),base[3]/(h*1.45),100));return whiteView(base,{z,cx:(b[0]+b[2])/2,cy:(b[1]+b[3])/2})}
const whiteIntersects=(b,v)=>b[0]<=v[0]+v[2]&&b[2]>=v[0]&&b[1]<=v[1]+v[3]&&b[3]>=v[1];
function whiteBufferedView(box,padding=.15){const [x,y,w,h]=box;return [x-w*padding,y-h*padding,w*(1+2*padding),h*(1+2*padding)]}
function whiteVisibleCodes(rows,box){const b=whiteBufferedView(box);return new Set(rows.filter(p=>whiteIntersects(p.b,b)).map(p=>p.code))}
// Visual-only boundary overlays. Reuse the national/municipal geometry;
// never infer a city outline from individual ward strokes.
function whiteBoundaryPath(p,kind){
 return svg('path',{d:p.d,fill:'none',class:'white-boundary white-boundary-'+kind,'stroke-width':kind==='prefecture'?'1.6':'1.25','vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-linecap':'round','pointer-events':'none','aria-hidden':'true'});
}
function renderWhiteMap(root){
 const gs=whiteGames('pref'),{n,total}=whiteProgress(gs),wardProgress=whiteProgress(whiteGames('city'));setWhiteHeader(n,total);whiteMapRefresh=null;
 if(!nationalWhiteData){const hint=el('div','white-map-guide');hint.append(el('p','white-map-guide-title',nationalWhiteError?'全国地図を読み込めませんでした':'全国地図を読み込み中…'));if(nationalWhiteError){const retry=el('button','line-btn','再読み込み');retry.onclick=()=>{nationalWhiteError='';loadNationalWhite();renderDex()};hint.append(retry)}else loadNationalWhite();root.append(hint);return}
 const cityDetail=el('button','line-btn','');cityDetail.type='button';cityDetail.hidden=true;
 const panel=el('section','map-panel white-map-panel continuous-white-panel'),head=el('div','white-map-head'),meta=el('div','white-map-meta'),status=el('span','','全国'),detail=el('p','white-map-note',''),wrap=el('div','white-map-canvas'),controls=el('div','white-map-zoom-controls');
 head.append(el('h2','','日本全国'));meta.append(el('span','','市区町村 '+n+'/'+total+' ／ 行政区 '+wardProgress.n+'/'+wardProgress.total),status);
 const base=nationalWhiteData.viewBox.split(' ').map(Number),map=svg('svg',{viewBox:base.join(' '),role:'group','aria-label':'拡大縮小できる全国収集地図',class:'white-map-svg national-white-map continuous-white-map',tabindex:'0'}),prefGroup=svg('g',{}),muniGroup=svg('g',{}),wardGroup=svg('g',{class:'white-ward-boundaries'}),cityBorderGroup=svg('g',{class:'white-city-boundaries','aria-hidden':'true','pointer-events':'none'}),prefBorderGroup=svg('g',{class:'white-pref-boundaries','aria-hidden':'true','pointer-events':'none'});map.append(prefGroup,muniGroup,wardGroup,cityBorderGroup,prefBorderGroup);wrap.append(map,controls);
 const byPref=new Map(gs.map(g=>[whiteCityCode(g.scopeEntityId),g])),cityByCode=new Map(whiteGames('city').map(g=>[whiteCityCode(g.scopeEntityId),g])),muniByCode=new Map(),wardNodes=new Map(),actions=new WeakMap(),visibleMunicipal=new Set(),prefBorderNodes=new Map(),cityBorderNodes=new Map(),prefGeometry=new Map(nationalWhiteData.prefectures.map(p=>[p.code,p]));
 let drawnMunicipal=null,frame=0,view=whiteView(base,whiteMapState),gesture=null,pointers=new Map(),dragged=false,wardTimer=0;
 function assign(v){if(document.activeElement===cityDetail)map.focus({preventScroll:true});cityDetail.hidden=true;Object.assign(whiteMapState,{z:v.z,cx:v.cx,cy:v.cy});view=v;map.setAttribute('viewBox',v.box.join(' '));schedule()}
 function zoom(f,anchor=[view.cx,view.cy],fx=.5,fy=.5){assign(whiteZoom(base,view,f,anchor,fx,fy))}
 function makePath(p,fill,label,action){const a=svg('path',{d:p.d,fill,stroke:'#737d73','stroke-width':'.75','vector-effect':'non-scaling-stroke','fill-rule':'evenodd'});if(action){a.setAttribute('tabindex','0');a.setAttribute('role','button');a.setAttribute('aria-label',label||'拡大');actions.set(a,action);a.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}}}if(label){const title=svg('title',{});title.textContent=label;a.append(title)}return a}
 for(const p of nationalWhiteData.prefectures){const g=byPref.get(p.code),count=g.members.filter(found).length;const a=makePath(p,nationalWhiteFill(count,g.members.length),name(g.scopeEntityId)+' '+count+'/'+g.members.length,()=>{const b=a.getBBox();assign(whiteFit(base,[b.x,b.y,b.x+b.width,b.y+b.height],2.5))});a.classList.add('white-pref-fill');a.setAttribute('stroke-width','1.6');prefGroup.append(a)}
 function populateMunicipal(){if(!whiteMunicipal||drawnMunicipal===whiteMunicipal)return;drawnMunicipal=whiteMunicipal;for(const p of whiteMunicipal)muniByCode.set(p.code,{p,a:null})}
 function drawVisibleMunicipal(ready){
  const wanted=ready?whiteVisibleCodes(whiteMunicipal,view.box):new Set();
  for(const code of visibleMunicipal)if(!wanted.has(code)){const item=muniByCode.get(code);item.a?.remove();item.a=null;visibleMunicipal.delete(code)}
  for(const code of wanted)if(!visibleMunicipal.has(code)){const item=muniByCode.get(code),p=item.p,id=whiteId(code),f=found(id),city=cityByCode.get(code);item.a=makePath(p,f?'#b4cbb9':'#faf8f2',name(id),city?()=>{
    assign(whiteFit(base,p.b,9));
    cityDetail.hidden=!known.has(id);
    if(known.has(id)){cityDetail.textContent=name(id)+'の詳細';cityDetail.onclick=()=>showDetail(id);cityDetail.focus({preventScroll:true})}
   }:known.has(id)?()=>showDetail(id):null);muniGroup.append(item.a);visibleMunicipal.add(code)}
 }
 // Keep the overlay DOM proportional to the visible municipal layer.
 function syncBoundaryNodes(group,nodes,desired,geometry,kind){
  for(const [code,node] of nodes)if(!desired.has(code)){node.remove();nodes.delete(code)}
  for(const code of desired)if(!nodes.has(code)){const p=geometry(code);if(p){const node=whiteBoundaryPath(p,kind);node.dataset.code=code;nodes.set(code,node);group.append(node)}}
 }
 function updateBoundaries(ready){
  const cities=new Set(),prefs=new Set();
  if(ready)for(const code of visibleMunicipal){prefs.add(code.slice(0,2));if(cityByCode.has(code))cities.add(code)}
  syncBoundaryNodes(cityBorderGroup,cityBorderNodes,cities,code=>muniByCode.get(code)?.p,'city');
  syncBoundaryNodes(prefBorderGroup,prefBorderNodes,prefs,code=>prefGeometry.get(code),'prefecture');
 }
 function showGroup(g,on){const value=on?'inline':'none';if(g.getAttribute('display')!==value)g.setAttribute('display',value)}
 function update(){
  const municipal=view.z>=2.5,wards=view.z>=8;if(municipal&&!whiteMunicipal&&!whiteMunicipalError)loadWhiteMunicipal();populateMunicipal();
  const ready=municipal&&!!whiteMunicipal;drawVisibleMunicipal(ready);showGroup(prefGroup,!ready);showGroup(muniGroup,ready);showGroup(wardGroup,ready&&wards);updateBoundaries(ready);
  status.textContent=(ready?(wards?'行政区・市区町村':'市区町村'):'都道府県')+' ／ '+view.z.toFixed(1)+'×';
  const active=new Set(),need=[];if(ready&&wards){const candidates=[...cityByCode].map(([code,g])=>({code,g,item:muniByCode.get(code)})).filter(x=>x.item&&whiteIntersects(x.item.p.b,view.box)).sort((a,b)=>{const dist=x=>Math.hypot((x.item.p.b[0]+x.item.p.b[2])/2-view.cx,(x.item.p.b[1]+x.item.p.b[3])/2-view.cy);return dist(a)-dist(b)}).slice(0,3);
   for(const {code,g} of candidates){active.add(g.id);if(!whiteWardCache.has(g.id)&&!whiteWardErrors.has(g.id)&&!whiteWardPending.has(g.id))need.push(g);
    if(whiteWardCache.has(g.id)&&!wardNodes.has(g.id)){const layer=svg('g',{});for(const p of whiteWardCache.get(g.id)){const id=whiteId(p.code),f=found(id);layer.append(makePath(p,f?'#b4cbb9':'#faf8f2',name(id),known.has(id)?()=>showDetail(id):null))}wardNodes.set(g.id,{layer,code});wardGroup.append(layer)}}}
  clearTimeout(wardTimer);if(need.length&&whiteWardPending.size<2)wardTimer=setTimeout(()=>{if(map.isConnected&&current==='dex'&&dexWhiteMode)for(const g of need)loadWhiteWards(g)},180);
  for(const [id,{layer,code}] of wardNodes){const visible=active.has(id);showGroup(layer,visible);const item=muniByCode.get(code);if(item?.a)showGroup(item.a,!visible)}
  const loading=need.length||[...active].some(id=>whiteWardPending.has(id)),failed=[...active].some(id=>whiteWardErrors.has(id));detail.textContent=whiteMunicipalError&&municipal?'市町村地図の読み込みに失敗しました。再試行できます。':municipal&&!ready?'市町村地図を読み込み中…':failed?'一部の行政区を読み込めませんでした。再試行できます。':loading?'行政区を読み込み中…':ready?(wards?'政令指定都市の行政区を表示。地域を選ぶと発見状態にかかわらず詳細が開きます。':'市区町村を選んで詳細を閲覧。さらに拡大すると行政区が現れます。'):'都道府県の発見率。拡大すると市区町村の境界が現れます。';
  retry.hidden=!(whiteMunicipalError&&municipal||failed);minus.disabled=view.z<=1;plus.disabled=view.z>=100;
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(map.isConnected)update()})}
 function button(t,label,fn){const b=el('button','white-map-zoom-btn',t);b.type='button';b.setAttribute('aria-label',label);b.onclick=fn;controls.append(b);return b}
 const plus=button('+','拡大',()=>zoom(1.6)),minus=button('−','縮小',()=>zoom(1/1.6)),reset=button('全体','全国表示に戻す',()=>assign(whiteView(base,{z:1,cx:null,cy:null}))),retry=button('再試行','地図データを再読み込み',()=>{whiteMunicipalError='';whiteWardErrors.clear();schedule()});retry.hidden=true;
 function point(x,y){const r=map.getBoundingClientRect(),s=Math.min(r.width/view.box[2],r.height/view.box[3])||1,ox=r.left+(r.width-view.box[2]*s)/2,oy=r.top+(r.height-view.box[3]*s)/2,fx=Math.max(0,Math.min(1,(x-ox)/(view.box[2]*s))),fy=Math.max(0,Math.min(1,(y-oy)/(view.box[3]*s)));return {s,fx,fy,anchor:[view.box[0]+view.box[2]*fx,view.box[1]+view.box[3]*fy]}}
 map.addEventListener('wheel',e=>{e.preventDefault();const p=point(e.clientX,e.clientY),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);zoom(Math.exp(-Math.max(-250,Math.min(250,delta))*.003),p.anchor,p.fx,p.fy)},{passive:false});
 function pair(){const [a,b]=[...pointers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}}
 map.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if(pointers.size>=2)return;e.preventDefault();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{map.setPointerCapture(e.pointerId)}catch{}if(pointers.size===1){dragged=false;gesture={x:e.clientX,y:e.clientY,action:actions.get(e.target.closest?.('path'))}}else{dragged=true;gesture=pair()}});
 map.addEventListener('pointermove',e=>{const old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const next=pair(),p=point(gesture.x,gesture.y),q=point(next.x,next.y);assign(whiteZoom(base,view,next.d/Math.max(1,gesture.d),p.anchor,q.fx,q.fy));gesture=next;return}
 if(!dragged&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>4)dragged=true;if(dragged){const p=point(e.clientX,e.clientY);assign(whiteView(base,{z:view.z,cx:view.cx-(e.clientX-old.x)/p.s,cy:view.cy-(e.clientY-old.y)/p.s}))}});
 function finish(e,cancel){if(!pointers.has(e.pointerId))return;const action=!cancel&&!dragged&&pointers.size===1?gesture?.action:null;pointers.delete(e.pointerId);if(pointers.size){const p=[...pointers.values()][0];gesture={x:p.x,y:p.y};dragged=true}else gesture=null;if(action)action()}
 map.addEventListener('pointerup',e=>finish(e,false));map.addEventListener('pointercancel',e=>finish(e,true));map.addEventListener('lostpointercapture',e=>finish(e,true));
 map.addEventListener('keydown',e=>{if(e.target!==map)return;const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(moves[e.key]){e.preventDefault();const [x,y]=moves[e.key];assign(whiteView(base,{z:view.z,cx:view.cx+x*view.box[2]*.12,cy:view.cy+y*view.box[3]*.12}))}else if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.6)}else if(e.key==='-'){e.preventDefault();zoom(1/1.6)}});
 const credit=el('p','white-map-attribution','地図：国土数値情報（行政区域2026年版）を加工。'),link=el('a','','全国・市町村：ricewin/simplify-japan-geojson');link.href='https://github.com/ricewin/simplify-japan-geojson/tree/58c561b557eab3a08ee7aa17b6837bcd789cdf43';link.target='_blank';link.rel='noopener';const wardLink=el('a','','行政区：Geolonia');wardLink.href='https://github.com/geolonia/japanese-admins/tree/1e7e3f4d9979894d4653357d6326f462beeb1d81';wardLink.target='_blank';wardLink.rel='noopener';credit.append(link,document.createTextNode(' ／ '),wardLink,document.createTextNode('（CC BY 4.0／互換）。球面正積方位図法。簡略度の違いにより境界に微小な差がある場合があります。'));
 panel.append(head,meta,wrap,cityDetail,detail,el('p','white-map-note','ホイール・ピンチで拡大縮小 ／ ドラッグで移動'),credit);root.append(panel);whiteMapRefresh=schedule;assign(view);update()
}
// Collection-only statistics retain their original eligibility rules.
let dexStatsOpen=false,dexFavoriteChanged=false;
const dexFavorite=id=>found(id)?state.records[id]?.favorite===true:state.unfoundFavorites?.includes(id)===true;
// Derived from approved M03 v0.17 release manifest; no extra startup fetch.
const dexPhotoIds=new Set(["geo:jp:01100:01","geo:jp:14103:01","geo:jp:22212:01","geo:jp:22213:01","geo:jp:24341:01","geo:jp:26365:01","geo:jp:47381:01"]);
function dexFilterMatches(id,filter){return filter==='all'||(filter==='found'&&found(id))||(filter==='unknown'&&!found(id))||(filter==='favorite'&&dexFavorite(id))||(filter==='photo'&&dexPhotoIds.has(id))}
const dexRankMetrics={area:{label:'面積',unit:'km²',digits:2},population:{label:'人口',unit:'人',digits:0},density:{label:'人口密度',unit:'人/km²',digits:1},change:{label:'人口増減率',unit:'%',digits:2}};
function dexComparable(id,metric){
 const date='2025-10-01',a=atDate(id,'official_area',date),p=atDate(id,'population_census',date),c=atDate(id,'population_change_5y',date);
 const av=a?.unit==='km2'&&Number.isFinite(a.value)&&a.value>0?a.value:null,pv=p?.unit==='person'&&Number.isFinite(p.value)&&p.value>=0?p.value:null;
 if(metric==='area')return {value:av,reference:!!a?.referenceArea};
 if(metric==='population')return {value:pv,reference:false};
 if(metric==='density')return {value:av!==null&&pv!==null&&a?.boundaryReference?.date&&a.boundaryReference.date===p?.boundaryReference?.date?pv/av:null,reference:!!a?.referenceArea};
 return {value:c?.unit==='%'&&Number.isFinite(c.value)?c.value:null,reference:false}
}
function dexMemberGroups(members){
 const groups=[{id:'pref',label:'市町村・特別区',ids:[]},{id:'city',label:'政令指定都市の行政区',ids:[]}];
 for(const id of new Set(members)){const g=memberGame.get(id);if(g)groups.find(x=>x.id===layerOf(g)).ids.push(id)}
 return groups.filter(g=>g.ids.length)
}
function dexRankRows(members,metric,asc=false,favoriteOnly=false){
 const list=members.filter(id=>found(id)&&(!favoriteOnly||dexFavorite(id))).map(id=>({id,...dexComparable(id,metric)})).filter(x=>Number.isFinite(x.value));
 list.sort((a,b)=>(asc?a.value-b.value:b.value-a.value)||a.id.localeCompare(b.id));
 let rank=0;for(let i=0;i<list.length;i++){if(!i||list[i-1].value!==list[i].value)rank=i+1;list[i].rank=rank}return list
}
function dexStatsSummary(members){
 return dexMemberGroups(members).map(g=>{const collected=g.ids.filter(found);let area=0,population=0,areaN=0,populationN=0;
 for(const id of collected){const a=dexComparable(id,'area'),p=dexComparable(id,'population');if(Number.isFinite(a.value)&&!a.reference){area+=a.value;areaN++}if(Number.isFinite(p.value)){population+=p.value;populationN++}}
 return {...g,total:g.ids.length,found:collected.length,favorites:collected.filter(dexFavorite).length,area,areaN,population,populationN}
 })
}
function renderDexStats(root,members){
 const detail=el('details','dex-stats');detail.open=dexStatsOpen;
 const n=members.filter(found).length,f=members.filter(id=>found(id)&&dexFavorite(id)).length;
 detail.append(el('summary','','収集統計　'+n+' / '+members.length+'　·　発見済みお気に入り '+f));
 const content=el('div','dex-stats-content');let built=false;function fill(){if(built)return;built=true;
 for(const s of dexStatsSummary(members)){const group=el('section','dex-stats-group'),head=el('div','dex-stats-head');head.append(el('h3','',s.label),el('span','',s.found+' / '+s.total+'　'+(s.total?Math.round(100*s.found/s.total):0)+'%'));const meter=el('div','dex-stats-meter'),bar=el('i');bar.style.width=(s.total?100*s.found/s.total:0)+'%';meter.append(bar);const facts=el('div','dex-stats-facts');
 for(const [title,val,coverage] of [['お気に入り',String(s.favorites),''],['収集面積',s.areaN?s.area.toLocaleString('ja-JP',{maximumFractionDigits:2})+' km²':'—',s.areaN+'/'+s.found+' 地域'],['収集人口',s.populationN?s.population.toLocaleString('ja-JP')+' 人':'—',s.populationN+'/'+s.found+' 地域']]){const cell=el('div');cell.append(el('small','',title),el('strong','',val),el('small','',coverage));facts.append(cell)}
 group.append(head,meter,facts);content.append(group)}
 content.append(el('p','muted','2025年10月1日の公表面積・国勢調査人口を集計。面積の参考値・未収録値は合計から除外。行政区と市町村は重複するため別集計です。'))}
 if(detail.open)fill();detail.addEventListener('toggle',()=>{dexStatsOpen=detail.open;if(detail.open)fill()});detail.append(content);root.append(detail)
}
function renderDexRanking(root,members){
 const metric=$('rankMetric').value,asc=$('rankDirection').value==='asc',favoriteOnly=$('rankTarget').value==='favorite',info=dexRankMetrics[metric];if(!info)return;
 const intro=el('p','muted','現在の検索・地方・所属の範囲内で、'+(favoriteOnly?'お気に入り':'発見済み')+'だけを比較。2025年10月1日の公表統計（増減率は2020→2025）。未収録の値は順位対象外。');root.append(intro);
 for(const g of dexMemberGroups(members)){const section=el('section','dex-ranking'),rows=dexRankRows(g.ids,metric,asc,favoriteOnly),heading=el('div','dex-rank-head'),eligible=g.ids.filter(id=>found(id)&&(!favoriteOnly||dexFavorite(id))).length;heading.append(el('h3','',g.label),el('span','muted',rows.length+' / '+eligible+' 地域'));section.append(heading);
 if(!rows.length){section.append(el('p','empty',favoriteOnly?'対象のお気に入り・統計がありません。':'対象の発見地域・統計がありません。'));root.append(section);continue}
 const list=el('div','dex-rank-list'),more=el('button','line-btn dex-rank-more',''),chunk=50;let shown=0;more.type='button';
 function append(){for(const p of rows.slice(shown,shown+chunk)){const b=el('button','dex-rank-row'),label=el('span','dex-rank-name'),value=el('span','dex-rank-value');b.type='button';b.dataset.id=p.id;const v=(metric==='change'&&p.value>0?'+':'')+p.value.toLocaleString('ja-JP',{maximumFractionDigits:info.digits})+(metric==='change'?'%':' '+info.unit);label.append(el('strong','',name(p.id)+(dexFavorite(p.id)?' ☆':'')),el('small','',name(parent.get(p.id))));value.append(el('span','',v));if(p.reference)value.append(el('small','','参考値'));b.append(el('span','dex-rank-number',String(p.rank)),shape(p.id),label,value);b.onclick=()=>showDetail(p.id);list.append(b)}shown=Math.min(rows.length,shown+chunk);more.hidden=shown>=rows.length;more.textContent='さらに '+Math.min(chunk,rows.length-shown)+' 件（'+shown+' / '+rows.length+'）'}
 more.onclick=()=>{const next=shown;append();list.children[next]?.focus()};section.append(list,more);append();root.append(section)
 }
}
function renderDex(){tileObserver?.disconnect();for(const id of ['dexTools','scope','dexListControls'])$(id).hidden=dexWhiteMode;if(dexWhiteMode){const root=$('collection');root.replaceChildren();renderWhiteMap(root);return}updateScope();const members=scopeMembers(),n=members.filter(found).length;$('foundNum').textContent=n;$('denom').textContent=' / '+members.length;$('meterFill').style.width=(members.length?100*n/members.length:0)+'%';for(const b of $('viewTabs').querySelectorAll('button')){b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-pressed',String(b.dataset.view===view))}$('sort').disabled=view!=='list';$('filter').disabled=view==='rank';$('dexFilterLabel').hidden=view==='rank';$('dexSortLabel').hidden=view==='rank';$('dexRankControls').hidden=view!=='rank';const root=$('collection');root.replaceChildren();if(!members.length){root.append(el('p','empty','該当する地域はありません。検索・地方の条件を変更してください。'));return}renderDexStats(root,members);if(view==='rank'){renderDexRanking(root,members);return}if(view==='map'){const results=new Set(members);for(const g of filteredDexGames()){const hits=g.members.filter(id=>results.has(id));const panel=el('div','map-panel');const heading=el('p','',name(g.scopeEntityId)+' · 発見済み '+hits.filter(found).length+'/'+hits.length);heading.append(setLevelTag(el('span','level-tag'),levelOf(g)));panel.append(heading,mapSvg(g,false,results));root.append(panel)}return}let shown=members.filter(id=>dexFilterMatches(id,$('filter').value));const sort=$('sort').value;if(sort==='reading')shown.sort((a,b)=>(reading(a)||name(a)).localeCompare(reading(b)||name(b),'ja'));if(sort==='area')shown.sort((a,b)=>(area(b)?.value??-1)-(area(a)?.value??-1));if(!shown.length){root.append(el('p','empty','該当する地域はありません。'));return}if(sort==='population'||sort==='density'){const val=id=>sort==='population'?population(id)?.value:density(id);shown.sort((a,b)=>(val(b)??-1)-(val(a)??-1))}const grid=el('div','tiles');let tileIndex=0;for(const id of shown){const p=el('button','tile'+(found(id)?' is-found':' is-unknown'));p.dataset.id=id;p.setAttribute('aria-label',name(id)+'・'+(found(id)?'発見済み':'未発見'));const label=el('span','tile-label');label.append(el('span','reading',reading(id)),el('span','name',name(id)));if(parent.has(id))label.append(el('span','tile-parent',name(parent.get(id))));const index=el('span','tile-index');index.append(el('span','id',String(ids.indexOf(id)+1).padStart(3,'0')));const marks=el('span','tile-marks');const status=el('span','tile-found-mark',found(id)?'✓':'○');status.title=found(id)?'発見済み':'未発見';marks.append(status);if(dexPhotoIds.has(id)){const photo=el('span','tile-photo-mark','▧');photo.title='写真あり';marks.append(photo)}if(dexFavorite(id)){const mark=el('span','tile-favorite','★');mark.title='お気に入り';marks.append(mark)}index.append(marks);p.append(index,shape(id,tileObserver&&tileIndex++>=24),label);p.onclick=()=>showDetail(id);grid.append(p)}root.append(grid)}
function fmtDate(s){return new Date(s).toLocaleDateString('ja-JP')}
// One ruby per complete place name, using the stored reading unchanged.
function detailRubyTitle(id){
 const h=el('h2','detail-ruby-title'),base=name(id),read=reading(id);
 h.id='detailTitle';if(!read){h.textContent=base;return h}
 const ruby=el('ruby'),rt=el('rt');
 for(const ch of Array.from(read))rt.append(el('span','',ch));
 ruby.append(el('span','ruby-base',base),rt);h.append(ruby);return h
}
function showDetail(id){if(!known.has(id))return;activeDetail=id;const r=state.records[id],g=memberGame.get(id),a=area(id),pop=population(id),e=entities.get(id),body=$('detailBody');$('detailPath').textContent=name(parent.get(id))+' / '+e.localType;body.replaceChildren(detailRubyTitle(id),el('p','detail-discovery '+(r?'is-found':'is-unknown'),r?'✓ 発見済み':'○ 未発見'),shape(id));const facts=el('div','facts');function fact(t,v){const f=el('div');f.append(el('small','',t),el('b','',v));facts.append(f)}fact(a?.metric==='official_area'?(a.referenceArea?'面積（参考値）':'面積（公表値）'):'面積（GIS算出）',a&&a.value!==null?a.value.toLocaleString('ja-JP',{maximumFractionDigits:2})+' km²':'未収録');fact(pop?.metric==='population_census'?'人口（国勢調査）':pop?'人口（推計）':'人口',pop&&pop.value!==null?pop.value.toLocaleString('ja-JP')+' 人':'未収録');const den=density(id);fact(a?.referenceArea?'人口密度（参考）':'人口密度',den!==null?den.toLocaleString('ja-JP',{maximumFractionDigits:1})+' 人/km²':'未収録');const change=latest(id,'population_change_5y');if(change)fact('人口増減（2020→2025）',(change.value>0?'+':'')+change.value.toLocaleString('ja-JP',{minimumFractionDigits:1,maximumFractionDigits:2})+'%');fact('行政区分',e.localType);body.append(facts,el('p','muted',a?(a.metric==='geometry_area'?'面積：GIS算出値（公表面積ではありません）。 ':'面積：')+statNote(a):'面積未収録'),el('h3','','発見記録'),el('p','muted',r?'初回発見 '+fmtDate(r.firstDiscoveredAt):'まだ発見していません。図鑑閲覧では発見記録は変わりません。'));const ach=el('div','achievements');for(const mode of modes){const count=(r?.achievements||[]).filter(x=>x.gameSetId===g.id&&x.difficulty===mode&&x.geometryVersion===g.geometryVersion).reduce((n,x)=>n+x.count,0),cell=el('div','achievement'+(count?' done':''));cell.append(el('b','',count?'✓':'—'),el('span','',mode.toUpperCase()),el('div','',count?count+'回':'未達成'));ach.append(cell)}if(pop)body.insertBefore(el('p','muted','人口：'+statNote(pop)),body.querySelector('h3'));if(change)body.insertBefore(el('p','muted','人口増減：2020年人口を2025年の地域区分に組み替えた値との比較。'),body.querySelector('h3'));const jan=atDate(id,'official_area','2026-01-01'),est=latest(id,'population_estimate');if(jan||est){const more=el('details','muted');more.append(el('summary','','別時点の統計'));if(jan)more.append(el('p','','面積 '+jan.value.toLocaleString('ja-JP',{maximumFractionDigits:2})+' km² · '+statNote(jan)));if(est)more.append(el('p','','推計人口 '+est.value.toLocaleString('ja-JP')+' 人 · '+statNote(est)));body.insertBefore(more,body.querySelector('h3'))}for(const r of [a,pop]){const src=D.sources.find(x=>x.id===r?.sourceId);if(!src?.url)continue;const link=el('a','muted',r===a?'面積の出典 ↗':'人口の出典 ↗');link.href=src.url;link.target='_blank';link.rel='noopener';const line=el('p');line.append(link);body.insertBefore(line,body.querySelector('h3'))}body.append(ach,el('p','muted','達成はピース単位。EXPERTは正しい結合で登録。'));const fav=el('button','line-btn',dexFavorite(id)?'★ お気に入り解除':'☆ お気に入り');fav.type='button';fav.setAttribute('aria-pressed',String(dexFavorite(id)));fav.onclick=()=>{setDexFavorite(id,!dexFavorite(id));dexFavoriteChanged=true;fav.textContent=dexFavorite(id)?'★ お気に入り解除':'☆ お気に入り';fav.setAttribute('aria-pressed',String(dexFavorite(id)))};body.append(fav);
 const play=el('button','line-btn detail-puzzle-link',name(g.scopeEntityId)+'のパズルへ');play.type='button';play.disabled=!campaignCan(g,'easy');play.onclick=()=>{if(!campaignCan(g,'easy'))return;$('detail').close();openGame(g.id,'easy')};body.append(play);if(play.disabled)body.append(el('p','muted',campaignModeReason(g,'easy')));
 const cityId=parent.get(id);
 if(dexWhiteMode&&known.has(cityId)){
  const up=el('button','line-btn',name(cityId)+'の詳細');
  up.type='button';up.onclick=()=>{
   showDetail(cityId);$('detail').scrollTop=0;$('closeDetail').focus({preventScroll:true});
  };
  body.insertBefore(up,facts);
 }
 if(!$('detail').open)$('detail').showModal();
 // M03 public integration: no changes to collection/save state.
 window.M03Detail?.mount(id,body).catch(e=>console.warn('M03 detail',e))
}
$('closeDetail').onclick=()=>$('detail').close();$('detail').addEventListener('close',()=>{const id=activeDetail;activeDetail=null;$('detailBody').querySelector(':scope > .m03-detail')?.remove();
 if(dexFavoriteChanged){
  dexFavoriteChanged=false;
  if(current==='dex'&&!dexWhiteMode){
   renderDex();
   const target=[...$('collection').querySelectorAll('[data-id]')].find(b=>b.dataset.id===id);
   (target||$(view==='rank'?'rankTarget':'filter')).focus({preventScroll:true});
  }
 }});$('homeBtn').onclick=()=>go('overview');$('playBtn').onclick=$('menuPuzzle').onclick=()=>current==='play'?returnToPuzzleList():go('home');$('dexBtn').onclick=$('openDex').onclick=$('menuDex').onclick=()=>go('dex');$('gameSelect').onchange=e=>openGame(e.target.value);
// A drag in the child frame can suppress the next compatibility click.
// Only complete a stationary, single-finger tap that ends on this button.
function bindPuzzleBack(button){
 let finger=null, lastTap=null;
 function reset(){finger=null}
 function same(t){return finger&&t&&t.identifier===finger.identifier&&
  Math.hypot(t.clientX-finger.clientX,t.clientY-finger.clientY)<=10}
 button.onclick=returnFromPuzzle;
 document.addEventListener('touchstart',e=>{
  reset();lastTap=null;
  if(e.touches.length===1&&button.contains(e.target))finger=e.touches[0];
 },{capture:true,passive:true});
 button.addEventListener('touchmove',e=>{
  if(e.touches.length!==1||!same(e.touches[0]))reset();
 },{passive:true});
 button.addEventListener('touchcancel',reset,{passive:true});
 button.addEventListener('touchend',e=>{
  const t=e.changedTouches[0];
  const tap=!e.defaultPrevented&&!e.touches.length&&same(t);
  reset();
  if(!tap||current!=='play'||!button.contains(document.elementFromPoint(t.clientX,t.clientY)))return;
  if(e.cancelable)e.preventDefault();
  lastTap={x:t.clientX,y:t.clientY,until:performance.now()+650};
  returnFromPuzzle();
 },{passive:false});
 // Some engines retarget a delayed click to the page revealed underneath.
 // A new pointer sequence or keyboard activation is always independent.
 document.addEventListener('pointerdown',()=>{lastTap=null},true);
 document.addEventListener('click',e=>{
  if(!lastTap||!e.detail||performance.now()>lastTap.until)return;
  if(Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)>24)return;
  lastTap=null;e.preventDefault();e.stopImmediatePropagation();
 },true);
}
bindPuzzleBack($('puzzleBack'));
function resetDexScroll(){const anchor=$('dexAnchor');const y=anchor.getBoundingClientRect().top;const target=window.scrollY+y;renderDex();if(y<46)window.scrollTo(0,Math.max(0,target-46)) }$('filter').onchange=$('sort').onchange=$('rankMetric').onchange=$('rankDirection').onchange=$('rankTarget').onchange=resetDexScroll;
const homeCards=new Map();for(const g of D.games){const o=el('option','',name(g.scopeEntityId));o.value=g.id;$('gameSelect').append(o);const card=el('div','game-card');card.dataset.game=g.id;homeCards.set(g.id,card);$('games').append(card)}const homeEmpty=el('p','empty','該当する地域はありません。検索・地方・レベルの条件を変更してください。');homeEmpty.id='homeEmpty';homeEmpty.hidden=true;$('games').after(homeEmpty);setupRegionTools();for(const b of $('viewTabs').querySelectorAll('button'))b.onclick=()=>{view=b.dataset.view;resetDexScroll()};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='geography-collection-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);$('backupStatus').textContent='書き出しを開始しました。'};$('import').onclick=()=>$('backupFile').click();$('backupFile').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>5*1024*1024)throw Error('ファイルが大きすぎます');const incoming=normalize(JSON.parse(await f.text()));state=merge(state,incoming);save();progress();renderDex();$('backupStatus').textContent='記録を統合しました。重複する達成回数は多い方を採用します。'}catch(err){$('backupStatus').textContent='読み込み失敗：'+err.message}finally{e.target.value=''}};
// Prevent native page zoom (including iOS Safari gesture events).
for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{capture:true,passive:false});
for(const type of ['touchstart','touchmove'])document.addEventListener(type,e=>{if(e.touches.length>1&&e.cancelable)e.preventDefault()},{capture:true,passive:false});
function sortGames(){const root=$('games'),ordered=orderedGames(layerGames('home'),$('gameSort').value==='pieces');root.replaceChildren();for(const l of levels){const subset=ordered.filter(g=>levelOf(g)===l);if(!subset.length)continue;const section=el('section','level-section');section.dataset.level=l.id;setLevelColor(section,l);const header=el('div','level-head');const heading=el('h2','',levelLabel(l));heading.id='level-heading-'+l.id;section.setAttribute('aria-labelledby',heading.id);header.append(heading,el('span','level-range',l.range),el('span','level-count'));const grid=el('div','game-list');for(const g of subset)grid.append(homeCards.get(g.id));section.append(header,grid);root.append(section)}filterHome();updateCampaignUI()}
function setupGameSelect(){const sel=$('gameSelect');sel.replaceChildren();for(const layer of layers){for(const l of levels){const subset=orderedGames(D.games.filter(g=>layerOf(g)===layer.id&&levelOf(g)===l));if(!subset.length)continue;const group=el('optgroup');group.label=layer.label+' · '+levelLabel(l);setLevelColor(group,l);for(const g of subset){const o=el('option','',name(g.scopeEntityId)+'（'+g.members.length+'）');o.value=g.id;group.append(o)}sel.append(group)}}sel.value=gameId}
$('homeFilterToggle').onclick=()=>{const open=$('homeFilterToggle').getAttribute('aria-expanded')!=='true';$('homeFilterToggle').setAttribute('aria-expanded',String(open));$('homeFilterPanel').classList.toggle('expanded',open)};
setupLayers();updateHomeLevels();setupGameSelect();$('homeLevel').onchange=filterHome;$('gameSort').onchange=sortGames;sortGames();

const areaScale={"geo:jp:26101:01":12.32396048,"geo:jp:26102:01":12.32352241,"geo:jp:26103:01":12.32377324,"geo:jp:26104:01":12.32525426,"geo:jp:26105:01":12.3238099,"geo:jp:26110:01":12.32382842,"geo:jp:26106:01":12.32478796,"geo:jp:26107:01":12.32339724,"geo:jp:26108:01":12.32358734,"geo:jp:26111:01":12.32337628,"geo:jp:26109:01":12.3233961,"geo:jp:26100:01":5.11220955,"geo:jp:26201:01":5.11196187,"geo:jp:26202:01":5.11078999,"geo:jp:26203:01":5.11173373,"geo:jp:26204:01":5.11126638,"geo:jp:26205:01":5.11373952,"geo:jp:26206:01":5.11215688,"geo:jp:26207:01":5.11075355,"geo:jp:26208:01":5.11396224,"geo:jp:26209:01":5.11515134,"geo:jp:26210:01":5.11071865,"geo:jp:26211:01":5.11324061,"geo:jp:26212:01":5.11118756,"geo:jp:26213:01":5.11162736,"geo:jp:26214:01":5.11487999,"geo:jp:26303:01":5.11096031,"geo:jp:26322:01":5.1063306,"geo:jp:26343:01":5.07533878,"geo:jp:26344:01":5.11255033,"geo:jp:26364:01":4.94645818,"geo:jp:26365:01":5.11303502,"geo:jp:26366:01":5.11162504,"geo:jp:26367:01":5.11139164,"geo:jp:26407:01":5.11217094,"geo:jp:26463:01":5.10776619,"geo:jp:26465:01":5.11137519,"geo:jp:23100:01":5.73788212,"geo:jp:23201:01":5.73743504,"geo:jp:23202:01":5.73817334,"geo:jp:23203:01":5.73739775,"geo:jp:23204:01":5.73850493,"geo:jp:23205:01":5.73938062,"geo:jp:23206:01":5.73650929,"geo:jp:23207:01":5.73758458,"geo:jp:23208:01":5.73767666,"geo:jp:23209:01":5.73791982,"geo:jp:23210:01":5.73790886,"geo:jp:23211:01":5.73798914,"geo:jp:23212:01":5.73763475,"geo:jp:23213:01":5.73471044,"geo:jp:23214:01":5.73551449,"geo:jp:23215:01":5.73872682,"geo:jp:23216:01":5.73401852,"geo:jp:23217:01":5.74093439,"geo:jp:23219:01":5.73786046,"geo:jp:23220:01":5.73809477,"geo:jp:23221:01":5.73816799,"geo:jp:23222:01":5.7393048,"geo:jp:23223:01":5.73831871,"geo:jp:23224:01":5.73624366,"geo:jp:23225:01":5.74187611,"geo:jp:23226:01":5.73891865,"geo:jp:23227:01":5.73658608,"geo:jp:23228:01":5.73911791,"geo:jp:23229:01":5.73927114,"geo:jp:23230:01":5.73619099,"geo:jp:23231:01":5.72438007,"geo:jp:23232:01":5.73889625,"geo:jp:23233:01":5.73740037,"geo:jp:23234:01":5.73732928,"geo:jp:23235:01":5.73965768,"geo:jp:23236:01":5.73884325,"geo:jp:23237:01":5.73533422,"geo:jp:23238:01":5.73924412,"geo:jp:23302:01":5.73984891,"geo:jp:23342:01":5.73680383,"geo:jp:23361:01":5.73949671,"geo:jp:23362:01":5.7404006,"geo:jp:23424:01":5.73387918,"geo:jp:23425:01":5.74412072,"geo:jp:23427:01":5.73485003,"geo:jp:23441:01":5.73737126,"geo:jp:23442:01":5.73741318,"geo:jp:23445:01":5.73012118,"geo:jp:23446:01":5.73904257,"geo:jp:23447:01":5.73754395,"geo:jp:23501:01":5.74106058,"geo:jp:23561:01":5.73843414,"geo:jp:23562:01":5.73818008,"geo:jp:23563:01":5.73870724,"geo:jp:23101:01":24.28731035,"geo:jp:23102:01":24.29142585,"geo:jp:23103:01":24.28573215,"geo:jp:23104:01":24.28692908,"geo:jp:23105:01":24.28654269,"geo:jp:23106:01":24.28553334,"geo:jp:23107:01":24.28893525,"geo:jp:23108:01":24.28556187,"geo:jp:23109:01":24.28688589,"geo:jp:23110:01":24.28534719,"geo:jp:23111:01":24.28315486,"geo:jp:23112:01":24.28664006,"geo:jp:23113:01":24.2862062,"geo:jp:23114:01":24.29005773,"geo:jp:23115:01":24.28878285,"geo:jp:23116:01":24.28597673,"geo:jp:40131:01":12.23503581,"geo:jp:40132:01":12.23695415,"geo:jp:40133:01":12.23507542,"geo:jp:40134:01":12.23789731,"geo:jp:40135:01":12.23441585,"geo:jp:40136:01":12.23669528,"geo:jp:40137:01":12.23712089,"geo:jp:40101:01":18.02962388,"geo:jp:40103:01":18.02607366,"geo:jp:40105:01":18.0284125,"geo:jp:40106:01":18.0246291,"geo:jp:40107:01":18.03022545,"geo:jp:40108:01":18.03137566,"geo:jp:40109:01":18.03028136,"geo:jp:04101:01":11.63359917,"geo:jp:04102:01":11.63344768,"geo:jp:04103:01":11.63401915,"geo:jp:04104:01":11.63444374,"geo:jp:04105:01":11.63434705,"geo:jp:33101:01":12.7712985,"geo:jp:33102:01":12.7700518,"geo:jp:33103:01":12.77076831,"geo:jp:33104:01":12.77117568,"geo:jp:43101:01":17.22028127,"geo:jp:43102:01":17.22005399,"geo:jp:43103:01":17.21997811,"geo:jp:43104:01":17.21976083,"geo:jp:43105:01":17.21944493,"geo:jp:22101:01":7.35584187,"geo:jp:22102:01":7.35608748,"geo:jp:22103:01":7.35575627,"geo:jp:22138:01":8.35292704,"geo:jp:22139:01":8.35278739,"geo:jp:22140:01":8.3528915,"geo:jp:14151:01":17.13467866,"geo:jp:14152:01":17.13459733,"geo:jp:14153:01":17.13452957,"geo:jp:12101:01":23.72762306,"geo:jp:12102:01":23.72871548,"geo:jp:12103:01":23.72670697,"geo:jp:12104:01":23.72835956,"geo:jp:12105:01":23.73005418,"geo:jp:12106:01":23.72209879,"geo:jp:14131:01":17.40564493,"geo:jp:14132:01":17.40894597,"geo:jp:14133:01":17.40711987,"geo:jp:14134:01":17.40836267,"geo:jp:14135:01":17.40629958,"geo:jp:14136:01":17.40655332,"geo:jp:14137:01":17.4059444,"geo:jp:27141:01":30.86588727,"geo:jp:27142:01":30.86472068,"geo:jp:27143:01":30.86754,"geo:jp:27144:01":30.86135429,"geo:jp:27145:01":30.86699905,"geo:jp:27146:01":30.86605137,"geo:jp:27147:01":30.86236147,"geo:jp:15101:01":14.3543203,"geo:jp:15102:01":14.35575113,"geo:jp:15103:01":14.35309157,"geo:jp:15104:01":14.35369708,"geo:jp:15105:01":14.35424033,"geo:jp:15106:01":14.35438918,"geo:jp:15107:01":14.35422707,"geo:jp:15108:01":14.35454299,"geo:jp:34101:01":12.83090884,"geo:jp:34102:01":12.83158174,"geo:jp:34103:01":12.83118744,"geo:jp:34104:01":12.83041495,"geo:jp:34105:01":12.83154231,"geo:jp:34106:01":12.83208703,"geo:jp:34107:01":12.83164128,"geo:jp:34108:01":12.8321936,"geo:jp:28101:01":16.89015,"geo:jp:28102:01":16.89125848,"geo:jp:28105:01":16.88920582,"geo:jp:28106:01":16.88764328,"geo:jp:28107:01":16.89003621,"geo:jp:28108:01":16.89048701,"geo:jp:28109:01":16.89083452,"geo:jp:28110:01":16.88745411,"geo:jp:28111:01":16.89054317,"geo:jp:01101:01":13.432576,"geo:jp:01102:01":13.43130738,"geo:jp:01103:01":13.43112902,"geo:jp:01104:01":13.43222705,"geo:jp:01105:01":13.43198543,"geo:jp:01106:01":13.43163439,"geo:jp:01107:01":13.43124056,"geo:jp:01108:01":13.43147776,"geo:jp:01109:01":13.43154811,"geo:jp:01110:01":13.43147904,"geo:jp:11101:01":31.19076971,"geo:jp:11102:01":31.19152689,"geo:jp:11103:01":31.18481053,"geo:jp:11104:01":31.19136354,"geo:jp:11105:01":31.20142366,"geo:jp:11106:01":31.190831,"geo:jp:11107:01":31.18981519,"geo:jp:11108:01":31.19392805,"geo:jp:11109:01":31.18763063,"geo:jp:11110:01":31.19252087,"geo:jp:14101:01":19.62144338,"geo:jp:14102:01":19.61985106,"geo:jp:14103:01":19.62694875,"geo:jp:14104:01":19.62135732,"geo:jp:14105:01":19.62473049,"geo:jp:14106:01":19.62412098,"geo:jp:14107:01":19.62316092,"geo:jp:14108:01":19.62137385,"geo:jp:14109:01":19.62537493,"geo:jp:14110:01":19.62458244,"geo:jp:14111:01":19.62011639,"geo:jp:14112:01":19.62361221,"geo:jp:14113:01":19.62535572,"geo:jp:14114:01":19.62763624,"geo:jp:14115:01":19.62769166,"geo:jp:14116:01":19.62147171,"geo:jp:14117:01":19.62424013,"geo:jp:14118:01":19.62360725,"geo:jp:27102:01":26.01525877,"geo:jp:27103:01":26.02029855,"geo:jp:27104:01":26.01081254,"geo:jp:27106:01":26.01377583,"geo:jp:27107:01":26.00957447,"geo:jp:27108:01":26.0092718,"geo:jp:27109:01":26.01583023,"geo:jp:27111:01":26.01359151,"geo:jp:27113:01":26.01252763,"geo:jp:27114:01":26.01538188,"geo:jp:27115:01":26.01734402,"geo:jp:27116:01":26.01413717,"geo:jp:27117:01":26.01612719,"geo:jp:27118:01":26.01449132,"geo:jp:27119:01":26.0136317,"geo:jp:27120:01":26.00881001,"geo:jp:27121:01":26.01570376,"geo:jp:27122:01":26.02120363,"geo:jp:27123:01":26.01389274,"geo:jp:27124:01":26.01265333,"geo:jp:27125:01":26.01455263,"geo:jp:27126:01":26.01288784,"geo:jp:27127:01":26.00641747,"geo:jp:27128:01":26.01123295};
for(const p of expansions)for(const [id,k] of Object.entries(p.areaScale)){if(Object.prototype.hasOwnProperty.call(areaScale,id)||!Number.isFinite(k)||k<=0)throw Error('invalid expansion scale '+id);areaScale[id]=k}
const quizAreas=new Map(ids.map(id=>[id,area(id)?.value]).filter(([,v])=>v>0));
const quizIds=ids.filter(id=>!geometryOnlyIds.has(id)&&quizAreas.has(id)&&areaScale[id]>0);
const quizPairs=[];

const similarPairs=[["geo:jp:26407:01","geo:jp:40101:01"],["geo:jp:23204:01","geo:jp:15102:01"],["geo:jp:23109:01","geo:jp:15102:01"],["geo:jp:23342:01","geo:jp:23109:01"],["geo:jp:14109:01","geo:jp:27119:01"],["geo:jp:26214:01","geo:jp:28108:01"],["geo:jp:23342:01","geo:jp:27103:01"],["geo:jp:23224:01","geo:jp:23105:01"],["geo:jp:23205:01","geo:jp:14117:01"],["geo:jp:23234:01","geo:jp:27115:01"],["geo:jp:23229:01","geo:jp:27107:01"],["geo:jp:23447:01","geo:jp:27122:01"],["geo:jp:23203:01","geo:jp:28108:01"],["geo:jp:26102:01","geo:jp:23234:01"],["geo:jp:23224:01","geo:jp:28108:01"],["geo:jp:26204:01","geo:jp:23226:01"],["geo:jp:26344:01","geo:jp:23207:01"],["geo:jp:23105:01","geo:jp:14153:01"],["geo:jp:26102:01","geo:jp:28108:01"],["geo:jp:26214:01","geo:jp:23203:01"],["geo:jp:26102:01","geo:jp:27115:01"],["geo:jp:23112:01","geo:jp:14116:01"],["geo:jp:14152:01","geo:jp:28108:01"],["geo:jp:26209:01","geo:jp:28108:01"],["geo:jp:23441:01","geo:jp:15102:01"],["geo:jp:23112:01","geo:jp:15102:01"],["geo:jp:23105:01","geo:jp:14152:01"],["geo:jp:26102:01","geo:jp:23108:01"],["geo:jp:14103:01","geo:jp:27103:01"],["geo:jp:12101:01","geo:jp:27120:01"],["geo:jp:23441:01","geo:jp:23109:01"],["geo:jp:23108:01","geo:jp:27115:01"],["geo:jp:23230:01","geo:jp:23105:01"],["geo:jp:14117:01","geo:jp:27123:01"],["geo:jp:23226:01","geo:jp:14118:01"],["geo:jp:23562:01","geo:jp:04103:01"],["geo:jp:23342:01","geo:jp:27120:01"],["geo:jp:23234:01","geo:jp:23108:01"],["geo:jp:23207:01","geo:jp:22138:01"],["geo:jp:11102:01","geo:jp:27120:01"],["geo:jp:14153:01","geo:jp:28108:01"],["geo:jp:23105:01","geo:jp:28108:01"],["geo:jp:23204:01","geo:jp:14118:01"],["geo:jp:40134:01","geo:jp:01109:01"],["geo:jp:23203:01","geo:jp:14152:01"],["geo:jp:14108:01","geo:jp:27108:01"],["geo:jp:26214:01","geo:jp:43101:01"],["geo:jp:23441:01","geo:jp:14103:01"],["geo:jp:26209:01","geo:jp:23203:01"],["geo:jp:26344:01","geo:jp:23234:01"],["geo:jp:23202:01","geo:jp:22138:01"],["geo:jp:14103:01","geo:jp:27128:01"],["geo:jp:23205:01","geo:jp:27123:01"],["geo:jp:23115:01","geo:jp:27145:01"],["geo:jp:23342:01","geo:jp:23112:01"],["geo:jp:23342:01","geo:jp:43101:01"],["geo:jp:23238:01","geo:jp:23108:01"],["geo:jp:23112:01","geo:jp:14103:01"],["geo:jp:23109:01","geo:jp:27103:01"],["geo:jp:04103:01","geo:jp:27145:01"],["geo:jp:23342:01","geo:jp:14118:01"],["geo:jp:26214:01","geo:jp:23230:01"],["geo:jp:23238:01","geo:jp:27115:01"],["geo:jp:23112:01","geo:jp:14118:01"],["geo:jp:12101:01","geo:jp:28108:01"],["geo:jp:23342:01","geo:jp:28108:01"],["geo:jp:23441:01","geo:jp:14112:01"],["geo:jp:14111:01","geo:jp:27122:01"],["geo:jp:27147:01","geo:jp:11106:01"],["geo:jp:26209:01","geo:jp:14153:01"],["geo:jp:23203:01","geo:jp:23116:01"],["geo:jp:26303:01","geo:jp:23234:01"],["geo:jp:23234:01","geo:jp:14132:01"],["geo:jp:23109:01","geo:jp:14118:01"],["geo:jp:34101:01","geo:jp:27108:01"],["geo:jp:26102:01","geo:jp:11103:01"],["geo:jp:26303:01","geo:jp:27103:01"],["geo:jp:23217:01","geo:jp:23115:01"],["geo:jp:26207:01","geo:jp:23238:01"],["geo:jp:23229:01","geo:jp:27113:01"],["geo:jp:26203:01","geo:jp:22102:01"],["geo:jp:23204:01","geo:jp:28108:01"],["geo:jp:26209:01","geo:jp:23108:01"],["geo:jp:26367:01","geo:jp:28106:01"],["geo:jp:23234:01","geo:jp:28108:01"],["geo:jp:43103:01","geo:jp:15102:01"],["geo:jp:26105:01","geo:jp:11107:01"],["geo:jp:23562:01","geo:jp:14112:01"],["geo:jp:23202:01","geo:jp:15108:01"],["geo:jp:15102:01","geo:jp:14103:01"],["geo:jp:15105:01","geo:jp:14116:01"],["geo:jp:23441:01","geo:jp:43103:01"],["geo:jp:26366:01","geo:jp:27119:01"],["geo:jp:28106:01","geo:jp:14114:01"],["geo:jp:11104:01","geo:jp:27120:01"],["geo:jp:23204:01","geo:jp:01109:01"],["geo:jp:23238:01","geo:jp:23107:01"],["geo:jp:26110:01","geo:jp:23362:01"],["geo:jp:12103:01","geo:jp:27107:01"],["geo:jp:23424:01","geo:jp:27103:01"],["geo:jp:14133:01","geo:jp:14112:01"],["geo:jp:26214:01","geo:jp:23100:01"],["geo:jp:26214:01","geo:jp:12101:01"],["geo:jp:15102:01","geo:jp:27122:01"],["geo:jp:23207:01","geo:jp:01107:01"],["geo:jp:23204:01","geo:jp:43101:01"],["geo:jp:23207:01","geo:jp:14117:01"],["geo:jp:23203:01","geo:jp:01109:01"],["geo:jp:26367:01","geo:jp:14114:01"],["geo:jp:26106:01","geo:jp:23108:01"],["geo:jp:15102:01","geo:jp:14116:01"],["geo:jp:23441:01","geo:jp:23112:01"],["geo:jp:26106:01","geo:jp:23230:01"],["geo:jp:11102:01","geo:jp:14112:01"],["geo:jp:23112:01","geo:jp:27122:01"],["geo:jp:26106:01","geo:jp:23101:01"],["geo:jp:15102:01","geo:jp:27116:01"],["geo:jp:23204:01","geo:jp:14152:01"],["geo:jp:23501:01","geo:jp:01104:01"],["geo:jp:26209:01","geo:jp:27115:01"],["geo:jp:43101:01","geo:jp:27115:01"],["geo:jp:14116:01","geo:jp:27122:01"],["geo:jp:23112:01","geo:jp:15105:01"],["geo:jp:43104:01","geo:jp:14115:01"],["geo:jp:23234:01","geo:jp:27111:01"],["geo:jp:26102:01","geo:jp:26209:01"],["geo:jp:23115:01","geo:jp:11101:01"],["geo:jp:23229:01","geo:jp:14117:01"],["geo:jp:11103:01","geo:jp:27115:01"],["geo:jp:43101:01","geo:jp:14152:01"],["geo:jp:26102:01","geo:jp:14152:01"],["geo:jp:26207:01","geo:jp:12104:01"],["geo:jp:28108:01","geo:jp:01109:01"],["geo:jp:23204:01","geo:jp:23116:01"],["geo:jp:26207:01","geo:jp:23234:01"],["geo:jp:23212:01","geo:jp:14108:01"],["geo:jp:23226:01","geo:jp:28108:01"],["geo:jp:23225:01","geo:jp:43101:01"],["geo:jp:26110:01","geo:jp:15105:01"],["geo:jp:23201:01","geo:jp:01103:01"],["geo:jp:26367:01","geo:jp:11104:01"],["geo:jp:23212:01","geo:jp:14118:01"],["geo:jp:23447:01","geo:jp:14111:01"],["geo:jp:23215:01","geo:jp:11102:01"],["geo:jp:23109:01","geo:jp:28108:01"],["geo:jp:23225:01","geo:jp:28108:01"],["geo:jp:23116:01","geo:jp:01109:01"],["geo:jp:23203:01","geo:jp:14153:01"],["geo:jp:01107:01","geo:jp:14117:01"],["geo:jp:23220:01","geo:jp:34106:01"],["geo:jp:22138:01","geo:jp:15108:01"],["geo:jp:23217:01","geo:jp:27145:01"],["geo:jp:26111:01","geo:jp:23224:01"],["geo:jp:23105:01","geo:jp:01109:01"],["geo:jp:26214:01","geo:jp:23224:01"],["geo:jp:23229:01","geo:jp:14108:01"],["geo:jp:26105:01","geo:jp:11101:01"],["geo:jp:23204:01","geo:jp:12101:01"],["geo:jp:23225:01","geo:jp:27115:01"],["geo:jp:15102:01","geo:jp:28108:01"],["geo:jp:26366:01","geo:jp:23501:01"],["geo:jp:22138:01","geo:jp:28111:01"],["geo:jp:23563:01","geo:jp:14112:01"],["geo:jp:23110:01","geo:jp:34105:01"],["geo:jp:26344:01","geo:jp:28108:01"],["geo:jp:40136:01","geo:jp:33102:01"],["geo:jp:23234:01","geo:jp:15102:01"],["geo:jp:14109:01","geo:jp:27122:01"],["geo:jp:23215:01","geo:jp:23116:01"],["geo:jp:14152:01","geo:jp:27122:01"],["geo:jp:26106:01","geo:jp:27114:01"],["geo:jp:23227:01","geo:jp:23106:01"],["geo:jp:23116:01","geo:jp:28108:01"],["geo:jp:23447:01","geo:jp:23115:01"]];

const compareData={
 area:{title:'面積くらべ',en:'AREA',question:'どちらの土地が広い？',winner:'広い方',unit:'km²',digits:2,values:quizAreas,random:quizPairs,contrast:similarPairs,modeLabel:'似た形',hint:'離れた土地に、そっくりな形。似た輪郭の中に、意外な面積差を見つけよう。'},
 population:{title:'人口くらべ',en:'POPULATION',question:'どちらの土地に多くの人が暮らしている？',winner:'人口が多い方',unit:'人',digits:0,values:new Map(quizIds.map(id=>[id,population(id)?.value]).filter(([,v])=>Number.isFinite(v)&&v>0)),random:[],contrast:[],modeLabel:'広さと人口の逆転',hint:'広い土地ほど人口が多いとは限らない。面積と人口の大小が逆転する組み合わせ。'},
 density:{title:'人口密度くらべ',en:'DENSITY',question:'1 km²あたりの人口が多いのはどちら？',winner:'人口密度が高い方',unit:'人/km²',digits:1,values:new Map(quizIds.map(id=>[id,density(id)]).filter(([,v])=>Number.isFinite(v)&&v>0)),random:[],contrast:[],modeLabel:'人口と密度の逆転',hint:'人口が多くても、人口密度が高いとは限らない。人口と人口密度の大小が逆転する組み合わせ。'}
};
function ancestor(a,b){let seen=new Set();for(let x=parent.get(b);x&&!seen.has(x);x=parent.get(x)){if(x===a)return true;seen.add(x)}return false}

// v0.33 population change comparison: signed percentage-point differences, not ratios.
compareData.change={title:'人口の増減くらべ',en:'CHANGE / 2020–2025',question:'2020年から2025年、人口増減率が高いのはどちら？',winner:'増減率が高い方',unit:'%',digits:2,values:new Map(quizIds.map(id=>[id,latest(id,'population_change_5y')?.value]).filter(([,v])=>Number.isFinite(v))),random:[],contrast:[],modeLabel:'人口は近いのに',hint:'2025年の人口が近くても、5年間の変化は違う。増え方・減り方を比べよう。'};
let comparePrepared=false;function prepareCompare(){if(comparePrepared)return;for(let i=0;i<quizIds.length;i++)for(let j=i+1;j<quizIds.length;j++){const a=quizIds[i],b=quizIds[j],ratio=Math.max(quizAreas.get(a),quizAreas.get(b))/Math.min(quizAreas.get(a),quizAreas.get(b));if(ratio>=1.25&&ratio<=6&&parent.get(a)!==parent.get(b))quizPairs.push([a,b])}
for(const metric of ['population','density']){const c=compareData[metric];for(let i=0;i<quizIds.length;i++)for(let k=i+1;k<quizIds.length;k++){const a=quizIds[i],b=quizIds[k],av=c.values.get(a),bv=c.values.get(b);if(!av||!bv||parent.get(a)===parent.get(b)||ancestor(a,b)||ancestor(b,a))continue;const ratio=Math.max(av,bv)/Math.min(av,bv);if(ratio<1.2||ratio>8)continue;c.random.push([a,b]);const other=metric==='population'?quizAreas:compareData.population.values;const x=other.get(a),y=other.get(b);if(x>0&&y>0&&(av-bv)*(x-y)<0&&Math.max(x,y)/Math.min(x,y)>=1.35)c.contrast.push([a,b])}}
for(let i=0;i<quizIds.length;i++)for(let j=i+1;j<quizIds.length;j++){const a=quizIds[i],b=quizIds[j],c=compareData.change,av=c.values.get(a),bv=c.values.get(b);if(!Number.isFinite(av)||!Number.isFinite(bv)||ancestor(a,b)||ancestor(b,a)||Math.abs(av-bv)<2)continue;c.random.push([a,b]);const x=compareData.population.values.get(a),y=compareData.population.values.get(b);if(x>0&&y>0&&Math.max(x,y)/Math.min(x,y)<=1.35)c.contrast.push([a,b])}
comparePrepared=true;}
function changeRate(v){return (v>0?'+':'')+v.toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2})+'%'}
function changeTrend(id){const old=latest(id,'population_census_2020_adjusted')?.value,now=population(id)?.value,max=Math.max(old,now),root=el('div','change-trend');if(!(max>0)||!Number.isFinite(old)||!Number.isFinite(now))return root;for(const [year,v] of [['2020',old],['2025',now]]){const row=el('div','change-trend-row'),track=el('div','change-track'),fill=el('div','change-fill');fill.style.width=(100*v/max)+'%';track.append(fill);row.append(el('span','',year),track);root.append(row,el('div','change-amount',v.toLocaleString('ja-JP')+' 人'))}return root}
let areaQuiz=null, areaMode='random', compareMetric='area';const compareSessions=new Map();
function quizShape(id,common){const p=pieces.get(id),b=p.b,cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2,scale=areaScale[id];const pad=common?0:Math.max(b[2]-b[0],b[3]-b[1])*.06;const size=common?common*scale:Math.max(b[2]-b[0],b[3]-b[1])+pad*2;const n=svg('svg',{viewBox:`${cx-size/2} ${cy-size/2} ${size} ${size}`,'aria-hidden':'true',preserveAspectRatio:'xMidYMid meet'});n.append(svg('path',{d:p.d,fill:'#659d98','fill-rule':'evenodd'}));return n}

function valueText(metric,id){const c=compareData[metric],v=c.values.get(id);if(!Number.isFinite(v))return '―';if(metric==='change')return changeRate(v);const reference=metric!=='population'&&area(id)?.referenceArea;return v.toLocaleString('ja-JP',{maximumFractionDigits:c.digits})+' '+c.unit+(reference?'（参考値）':'')}
function startAreaQuiz(){prepareCompare();const c=compareData[compareMetric],pool=areaMode==='similar'?c.contrast:c.random;let pairs=[],used=new Set();for(let i=0;i<5;i++){const possible=pool.filter(p=>p.every(id=>!used.has(id)));if(!possible.length)break;const p=[...possible[Math.floor(Math.random()*possible.length)]];if(Math.random()<.5)p.reverse();pairs.push(p);p.forEach(id=>used.add(id))}areaQuiz={pairs,index:0,score:0,answered:false,finished:!pairs.length};compareSessions.set(compareMetric,{mode:areaMode,quiz:areaQuiz});renderAreaQuiz()}
function renderAreaQuiz(){const c=compareData[compareMetric],q=areaQuiz,root=$('areaChoices'),final=$('areaFinal');
 for(const k of ['area','population','density','change'])$('metric'+k[0].toUpperCase()+k.slice(1)).setAttribute('aria-pressed',String(k===compareMetric));
 $('compareTitle').textContent=c.title;$('compareEyebrow').textContent='GEOGRAPHY / '+c.en;$('compareIntro').textContent=c.question+'　答え合わせで土地の特徴を見比べよう。';
 $('areaRandom').textContent=compareMetric==='area'?'いろいろな形':'いろいろな地域';$('areaSimilar').textContent=c.modeLabel;$('areaRandom').setAttribute('aria-pressed',String(areaMode==='random'));$('areaSimilar').setAttribute('aria-pressed',String(areaMode==='similar'));$('areaModeHint').textContent=areaMode==='similar'?c.hint:(compareMetric==='area'?'さまざまな土地の大きさを予想しよう。':c.question);
 $('compareNote').textContent='全'+quizIds.length+'地域が対象。発見記録とは独立した5問のゲームです。面積：国土地理院・面積調、人口：2025年国勢調査（2025年10月1日）。人口密度は総人口÷行政区域の公表面積（居住可能面積ではありません）。面積の参考値を含みます。輪郭は2026年版行政区域の簡略化形状で、共通縮尺は近似です。差が小さい組み合わせは出題しません。'+(compareMetric==='area'?'「似た形」は、北を上にした輪郭を大きさを揃えて比較し、重なりが大きい組み合わせを抽出しています。':'逆転モードは統計値の大小関係が反対になる組み合わせを抽出しています。');
 if(compareMetric==='change')$('compareNote').textContent='人口増減率を収録した'+compareData.change.values.size+'地域が対象。2020年人口を2025年の地域区分に組み替えた国勢調査人口と、2025年10月1日の人口を比較します。増減率の差が2ポイント以上の組み合わせを出題。「人口は近いのに」は2025年人口の比が1.35倍以内。棒の長さは各地域内の2020・2025年の比較用です。輪郭の共通縮尺は近似。図鑑の発見記録とは独立しています。';
 $('areaScaleLabel').hidden=q.finished;$('areaScaleLabel').textContent=q.answered?'答え合わせ：共通の縮尺（近似）':'問題：土地ごとに異なる縮尺';root.replaceChildren();$('areaScore').textContent='正解 '+q.score+' / '+q.pairs.length;$('areaRound').textContent=q.finished?'RESULT':'QUESTION '+(q.index+1)+' / '+q.pairs.length;final.hidden=!q.finished;root.hidden=q.finished;$('areaNext').hidden=q.finished;$('areaNext').disabled=!q.answered;$('areaFeedback').textContent='';if(q.finished){final.replaceChildren(el('b','',q.score+' / '+q.pairs.length),el('p','','おつかれさま。予想外の土地はあった？'));return}
 const pair=q.pairs[q.index];let extent=0;if(q.answered){for(const id of pair){const b=pieces.get(id).b;extent=Math.max(extent,(b[2]-b[0])/areaScale[id],(b[3]-b[1])/areaScale[id])}extent*=1.12}const winner=c.values.get(pair[0])>c.values.get(pair[1])?pair[0]:pair[1];
 for(const id of pair){const btn=el('button','area-choice');btn.type='button';btn.dataset.id=id;btn.setAttribute('aria-label',name(parent.get(id))+' '+name(id)+'を選ぶ');btn.append(quizShape(id,extent),el('small','',name(parent.get(id))),el('strong','',name(id)));if(q.answered){btn.disabled=true;btn.classList.toggle('correct',id===winner);btn.classList.toggle('incorrect',id===q.selected&&id!==winner);btn.append(el('span','area-value'+(compareMetric==='change'?' change-rate':''),valueText(compareMetric,id)));if(compareMetric==='change')btn.append(changeTrend(id));if(compareMetric!=='area'&&compareMetric!=='change'){const secondary=el('div','compare-secondary');for(const k of ['area','population','density'].filter(k=>k!==compareMetric)){secondary.append(el('span','',compareData[k].title.replace('くらべ','')+' '+valueText(k,id)))}btn.append(secondary)}if(area(id)?.areaNote&&!area(id)?.referenceArea)btn.append(el('small','',area(id).areaNote));if(id===winner)btn.append(el('small','answer-tag',c.winner));}else{btn.onclick=()=>{if(q.answered)return;q.answered=true;q.selected=id;if(id===winner)q.score++;renderAreaQuiz();$('areaNext').focus()}}root.append(btn)}
 if(q.answered){const other=pair.find(id=>id!==winner),ratio=compareMetric==='change'?0:c.values.get(winner)/c.values.get(other);let message='　'+name(parent.get(winner))+' '+name(winner)+'は、'+name(parent.get(other))+' '+name(other)+'の約'+ratio.toFixed(2)+'倍。';if(compareMetric==='change'){const a=c.values.get(winner),b=c.values.get(other);message='　増減率の差は '+(a-b).toFixed(2)+' ポイント。'+(a>0&&b<0?' 一方は増加、もう一方は減少。':a<0?' どちらも減少したが、減少率が小さい方が正解。':' 5年間の人口の変化を見比べよう。');}else if(compareMetric==='area')message+='共通の縮尺に揃えた輪郭（近似）を見比べよう。';else{const k=compareMetric==='population'?'area':'population',v=compareData[k].values;if(v.get(winner)<v.get(other))message+=compareMetric==='population'?' 面積は小さいのに、人口は多い。':' 人口は少ないのに、人口密度は高い。';else message+=' 面積・人口・人口密度も見比べよう。'}$('areaFeedback').append(el('strong','',q.selected===winner?'正解！':'今回は反対！'),document.createTextNode(message));$('areaNext').textContent=q.index===q.pairs.length-1?'結果を見る →':'次の問題 →'}else{$('areaFeedback').textContent='問題では、それぞれの輪郭が枠に収まるように拡大・縮小しています。'+c.question;$('areaNext').textContent='次の問題 →'}
}
function setCompareMetric(metric){if(!compareData[metric])return;compareMetric=metric;const old=compareSessions.get(metric);if(old){areaMode=old.mode;areaQuiz=old.quiz;renderAreaQuiz()}else{areaMode='random';startAreaQuiz()}}
function openAreaQuiz(){if(go('compare'))setCompareMetric(compareMetric)}
$('compareBtn').onclick=$('areaLaunch').onclick=openAreaQuiz;
for(const k of ['area','population','density','change']){const suffix=k[0].toUpperCase()+k.slice(1);$('metric'+suffix).onclick=()=>setCompareMetric(k);$('menu'+suffix).onclick=()=>{if(go('compare'))setCompareMetric(k)}}
function setAreaMode(mode){if(areaMode===mode)return;areaMode=mode;startAreaQuiz()}
$('areaRandom').onclick=()=>setAreaMode('random');$('areaSimilar').onclick=()=>setAreaMode('similar');
$('areaNext').onclick=()=>{if(!areaQuiz?.answered||areaQuiz.finished)return;if(areaQuiz.index===areaQuiz.pairs.length-1)areaQuiz.finished=true;else{areaQuiz.index++;areaQuiz.answered=false}renderAreaQuiz()};$('areaRestart').onclick=startAreaQuiz;

// v0.26 experimental market: collision tested in a 2-D pixel mask, using the same approximate scale across items.
const bagCanvas=$('bagCanvas'),bagCtx=bagCanvas.getContext('2d'),bagW=320,bagH=300,bagBounds={x:14,y:36,w:292,h:250},bagMaskCanvas=document.createElement('canvas');bagMaskCanvas.width=bagW;bagMaskCanvas.height=bagH;const bagMaskCtx=bagMaskCanvas.getContext('2d',{willReadFrequently:true});
const bagUnit=7,bagStockPool=ids.filter(id=>{if(geometryOnlyIds.has(id))return false;const p=pieces.get(id),b=p?.b,k=areaScale[id];return b&&k&&Math.max(b[2]-b[0],b[3]-b[1])/k*bagUnit<145&&Math.min(b[2]-b[0],b[3]-b[1])/k*bagUnit>13});
let bagStock=[],bagPlaced=[],bagSelected=null,bagAngle=0,bagGhost=null,bagFinished=false;const bagPaths=new Map();
function bagPath(id){if(!bagPaths.has(id))bagPaths.set(id,new Path2D(pieces.get(id).d));return bagPaths.get(id)}
function bagTransform(ctx,o){const p=pieces.get(o.id),b=p.b,k=bagUnit/areaScale[o.id];ctx.translate(o.x,o.y);ctx.rotate(o.angle*Math.PI/180);ctx.scale(k,k);ctx.translate(-(b[0]+b[2])/2,-(b[1]+b[3])/2)}
function bagPaint(ctx,o,color){ctx.save();bagTransform(ctx,o);ctx.fillStyle=color;ctx.fill(bagPath(o.id),'evenodd');ctx.restore()}
function bagPixels(o){bagMaskCtx.clearRect(0,0,bagW,bagH);bagPaint(bagMaskCtx,o,'#000');return bagMaskCtx.getImageData(0,0,bagW,bagH).data}
function bagValid(o){const p=pieces.get(o.id),b=p.b,k=bagUnit/areaScale[o.id],r=o.angle*Math.PI/180,hw=(b[2]-b[0])*k/2,hh=(b[3]-b[1])*k/2,ex=Math.abs(Math.cos(r))*hw+Math.abs(Math.sin(r))*hh,ey=Math.abs(Math.sin(r))*hw+Math.abs(Math.cos(r))*hh;if(o.x-ex<bagBounds.x||o.x+ex>bagBounds.x+bagBounds.w||o.y-ey<bagBounds.y||o.y+ey>bagBounds.y+bagBounds.h)return false;const mask=bagPixels(o);
 // Only pixels in the rotated bounding rectangle can overlap. Include a rasterization margin.
 const x0=Math.max(0,Math.floor(o.x-ex)-1),x1=Math.min(bagW,Math.ceil(o.x+ex)+1);
 const y0=Math.max(0,Math.floor(o.y-ey)-1),y1=Math.min(bagH,Math.ceil(o.y+ey)+1);
 for(const old of bagPlaced)for(let y=y0;y<y1;y++){
  const end=(y*bagW+x1)*4;
  for(let i=(y*bagW+x0)*4+3;i<end;i+=4)if(mask[i]>100&&old.mask[i]>100)return false;
 }
 o.mask=mask;return true}
function bagEligible(id){return !bagPlaced.some(p=>p.id===id||ancestor(p.id,id)||ancestor(id,p.id))}
function bagRestock(){const pool=bagStockPool.filter(bagEligible);bagStock=[];while(pool.length&&bagStock.length<8){bagStock.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])}bagSelected=null;bagGhost=null;bagRender();$('bagStatus').textContent='新しい土地が並びました。'}
function packingPoints(rows){const count=rows.length*100,space=Math.round(rows.reduce((s,o)=>s+area(o.id).value,0));return {count,space,total:count+space}}
function packingScore(prefix,rows){$(prefix+'Score').textContent=packingPoints(rows).total.toLocaleString('ja-JP')+' 点'}
function bagRender(){const c=bagCtx;c.clearRect(0,0,bagW,bagH);c.fillStyle='#eee7d3';c.fillRect(0,0,bagW,bagH);c.strokeStyle='#a69b82';c.lineWidth=1.5;c.strokeRect(bagBounds.x,bagBounds.y,bagBounds.w,bagBounds.h);c.beginPath();c.moveTo(111,36);c.bezierCurveTo(111,-5,209,-5,209,36);c.stroke();for(const o of bagPlaced)bagPaint(c,o,pieces.get(o.id).color);if(bagGhost&&!bagFinished&&bagSelected){c.globalAlpha=.62;bagPaint(c,bagGhost,bagValid(bagGhost)?pieces.get(bagGhost.id).color:'#b45349');c.globalAlpha=1}const root=$('bagShelf');root.replaceChildren();for(const id of bagStock){const p=pieces.get(id),b=p.b,btn=el('button','market-item');btn.dataset.id=id;btn.setAttribute('aria-pressed',String(id===bagSelected));btn.disabled=bagFinished||!bagEligible(id);const v=svg('svg',{viewBox:`${b[0]} ${b[1]} ${b[2]-b[0]} ${b[3]-b[1]}`,'aria-hidden':'true'});v.append(svg('path',{d:p.d,fill:p.color,'fill-rule':'evenodd'}));btn.append(v,el('small','',name(parent.get(id))),el('strong','',name(id)));btn.onclick=()=>{bagSelected=id;bagAngle=0;bagGhost=null;bagRender();$('bagStatus').textContent=name(id)+' を選択。袋の中に置いてね。'};root.append(btn)}const total=bagPlaced.reduce((s,o)=>s+area(o.id).value,0),pop=bagPlaced.reduce((s,o)=>s+population(o.id).value,0);packingScore('bag',bagPlaced);$('bagCount').textContent=bagPlaced.length+' 個';$('bagArea').textContent=total.toLocaleString('ja-JP',{maximumFractionDigits:2})+' km²';$('bagPopulation').textContent=pop.toLocaleString('ja-JP')+' 人';$('bagLeft').disabled=$('bagRight').disabled=bagFinished||!bagSelected;$('bagUndo').disabled=bagFinished||!bagPlaced.length;$('bagRestock').disabled=bagFinished;$('bagFinish').disabled=bagFinished||!bagPlaced.length;$('bagReceipt').hidden=!bagFinished;packingSave()}
function bagPosition(e){const r=bagCanvas.getBoundingClientRect();return {x:(e.clientX-r.left)*bagW/r.width,y:(e.clientY-r.top)*bagH/r.height}}
function bagPreview(e){if(!bagSelected||bagFinished)return;bagGhost={id:bagSelected,angle:bagAngle,...bagPosition(e)};const c=bagCtx;c.clearRect(0,0,bagW,bagH);c.fillStyle='#eee7d3';c.fillRect(0,0,bagW,bagH);c.strokeStyle='#a69b82';c.lineWidth=1.5;c.strokeRect(bagBounds.x,bagBounds.y,bagBounds.w,bagBounds.h);c.beginPath();c.moveTo(111,36);c.bezierCurveTo(111,-5,209,-5,209,36);c.stroke();for(const o of bagPlaced)bagPaint(c,o,pieces.get(o.id).color);c.globalAlpha=.62;bagPaint(c,bagGhost,bagValid(bagGhost)?pieces.get(bagSelected).color:'#b45349');c.globalAlpha=1}
bagCanvas.addEventListener('pointermove',bagPreview);bagCanvas.addEventListener('pointerleave',()=>{bagGhost=null;bagRender()});bagCanvas.addEventListener('pointerup',e=>{if(!bagSelected||bagFinished)return;const o={id:bagSelected,angle:bagAngle,...bagPosition(e)};if(!bagValid(o)){ $('bagStatus').textContent='袋からはみ出すか、ほかの土地と重なっています。';return}bagPlaced.push(o);bagSelected=null;bagGhost=null;bagRender();$('bagStatus').textContent=name(o.id)+' が入りました！'});
function bagRotate(n){if(!bagSelected)return;bagAngle=(bagAngle+n+360)%360;if(bagGhost)bagGhost.angle=bagAngle;bagRender();$('bagStatus').textContent=name(bagSelected)+' · '+bagAngle+'°'}
$('bagLeft').onclick=()=>bagRotate(-15);$('bagRight').onclick=()=>bagRotate(15);$('bagRestock').onclick=bagRestock;$('bagUndo').onclick=()=>{if(!bagPlaced.length||bagFinished)return;const o=bagPlaced.pop();if(!bagStock.includes(o.id))bagStock.push(o.id);bagSelected=o.id;bagAngle=o.angle;bagGhost=null;bagRender();$('bagStatus').textContent='一つ戻しました。'};$('bagReset').onclick=()=>{bagPlaced=[];bagFinished=false;bagSelected=null;bagGhost=null;bagAngle=0;bagRestock()};$('bagFinish').onclick=()=>{if(!bagPlaced.length||bagFinished)return;bagFinished=true;bagGhost=null;bagSelected=null;bagRender();packingReceipt('bag',bagPlaced,'bagPopulation');$('bagStatus').textContent='お買い上げありがとうございました。'};$('menuMarket').onclick=()=>{go('market');if(!bagStock.length)bagRestock();else bagRender()};



// v0.28: suppress native selection/context menus only within the packing game.
for(const event of ['selectstart','contextmenu']) $('market').addEventListener(event,e=>e.preventDefault());

// v0.29: self-contained experimental rigid-body packing. Circle-sampled contours;
// fixed time steps, translational/angular impulse, friction and positional correction.
const physCanvas=$('physCanvas'),pc=physCanvas.getContext('2d'),PW=320,PH=340,PL=14,PR=306,PT=43,PB=326,RR=3.6,GRID=5.5;
const physCache=new Map();let physMode='free',physStock=[],physBodies=[],physSelected=null,physAngle=0,physX=160,physFinished=false,physHistory=[],physRaf=0,physLast=0,physAcc=0,physQuiet=0,physShakes=0,physPending=false,physElapsed=0,physSample=0,physPose=[],physStable=0;
function physShape(id){if(physCache.has(id))return physCache.get(id);const p=pieces.get(id),b=p.b,k=bagUnit/areaScale[id],w=(b[2]-b[0])*k,h=(b[3]-b[1])*k,points=[];const c=document.createElement('canvas').getContext('2d');c.canvas.width=180;c.canvas.height=180;c.translate(90,90);c.scale(k,k);c.translate(-(b[0]+b[2])/2,-(b[1]+b[3])/2);for(let y=-h/2+GRID/2;y<h/2;y+=GRID)for(let x=-w/2+GRID/2;x<w/2;x+=GRID)if(c.isPointInPath(bagPath(id),90+x,90+y,'evenodd'))points.push({x,y});if(!points.length)points.push({x:0,y:0});const cx=points.reduce((s,p)=>s+p.x,0)/points.length,cy=points.reduce((s,p)=>s+p.y,0)/points.length;for(const p of points){p.x-=cx;p.y-=cy}const mass=Math.max(1,points.length/15),I=mass*Math.max(10,points.reduce((s,p)=>s+p.x*p.x+p.y*p.y+RR*RR/2,0)/points.length);const out={points,cx,cy,mass,I};physCache.set(id,out);return out}
function physBody(id,x,y,a){const g=physShape(id);return {id,x,y,a,vx:0,vy:0,w:0,im:1/g.mass,ii:1/g.I,g}}
function physGeom(b){const c=Math.cos(b.a),s=Math.sin(b.a),ps=b.g.points.map(p=>({x:b.x+c*p.x-s*p.y,y:b.y+s*p.x+c*p.y}));let l=Infinity,r=-Infinity,t=Infinity,d=-Infinity;for(const p of ps){l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.min(t,p.y);d=Math.max(d,p.y)}return {ps,l:l-RR,r:r+RR,t:t-RR,d:d+RR}}
function physEligible(id){return !physBodies.some(p=>p.id===id||ancestor(p.id,id)||ancestor(id,p.id))}
function physRestock(){const pool=bagStockPool.filter(physEligible);physStock=[];while(pool.length&&physStock.length<8)physStock.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);physSelected=null;physRenderUI();physDraw();$('physStatus').textContent='新しい土地が並びました。'}
function physSpawn(){if(!physSelected)return null;const b=physBody(physSelected,physX,0,physAngle*Math.PI/180);let g=physGeom(b);if(g.r>PR-1)b.x-=g.r-(PR-1);g=physGeom(b);if(g.l<PL+1)b.x+=PL+1-g.l;b.y=PT+2-g.t;return b}
function physContacts(a,b,ga,gb){if(ga.r<=gb.l||ga.l>=gb.r||ga.d<=gb.t||ga.t>=gb.d)return [];const cell=2*RR,hash=gb.cells??=new Map();if(!hash.size)for(const p of gb.ps){const k=Math.floor(p.x/cell)+','+Math.floor(p.y/cell);if(!hash.has(k))hash.set(k,[]);hash.get(k).push(p)}let candidates=[];for(const p of ga.ps){const ix=Math.floor(p.x/cell),iy=Math.floor(p.y/cell);for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)for(const q of hash.get((ix+i)+','+(iy+j))||[]){let dx=q.x-p.x,dy=q.y-p.y,d2=dx*dx+dy*dy;if(d2>=cell*cell)continue;let d=Math.sqrt(d2);if(d<.001){dx=b.x-a.x;dy=b.y-a.y;const len=Math.hypot(dx,dy)||1;dx=dx/len;dy=dy/len;d=0}else{dx/=d;dy/=d}candidates.push({a,b,nx:dx,ny:dy,x:(p.x+q.x)/2,y:(p.y+q.y)/2,depth:cell-d})}}candidates.sort((a,b)=>b.depth-a.depth);const out=[];for(const c of candidates){if(out.every(o=>Math.hypot(o.x-c.x,o.y-c.y)>11&&o.nx*c.nx+o.ny*c.ny>.1))out.push(c);if(out.length===2)break}return out}
function physWalls(a,g){const out=[];for(const [nx,ny,limit,axis] of [[-1,0,PL,'x'],[1,0,PR,'x'],[0,1,PB,'y']]){let hits=[];for(const p of g.ps){const v=p[axis],depth=nx+ny<0?limit-v+RR:v+RR-limit;if(depth>0)hits.push({a,b:null,nx,ny,x:p.x+nx*RR,y:p.y+ny*RR,depth})}hits.sort((a,b)=>b.depth-a.depth);if(hits.length){out.push(hits[0]);const other=hits.find(p=>Math.hypot(p.x-hits[0].x,p.y-hits[0].y)>10);if(other)out.push(other)}}return out}
function physSolve(c,dt){const {a,b,nx,ny,x,y,depth}=c,ax=x-a.x,ay=y-a.y,bx=b?x-b.x:0,by=b?y-b.y:0,im=a.im+(b?.im||0);let vx=(b?b.vx-b.w*by:0)-(a.vx-a.w*ay),vy=(b?b.vy+b.w*bx:0)-(a.vy+a.w*ax);const rnA=ax*ny-ay*nx,rnB=bx*ny-by*nx,den=im+rnA*rnA*a.ii+rnB*rnB*(b?.ii||0),vn=vx*nx+vy*ny;let j=Math.max(0,(-vn*(vn<-45?1.07:1)+Math.min(7,Math.max(0,depth-.65)*.018/dt))/den);function impulse(ix,iy){a.vx-=ix*a.im;a.vy-=iy*a.im;a.w-=(ax*iy-ay*ix)*a.ii;if(b){b.vx+=ix*b.im;b.vy+=iy*b.im;b.w+=(bx*iy-by*ix)*b.ii}}impulse(nx*j,ny*j);vx=(b?b.vx-b.w*by:0)-(a.vx-a.w*ay);vy=(b?b.vy+b.w*bx:0)-(a.vy+a.w*ax);const tx=-ny,ty=nx,rtA=ax*ty-ay*tx,rtB=bx*ty-by*tx,td=im+rtA*rtA*a.ii+rtB*rtB*(b?.ii||0),jt=Math.max(-j*.6,Math.min(j*.6,-(vx*tx+vy*ty)/td));impulse(tx*jt,ty*jt);const corr=Math.min(2,Math.max(0,depth-.45)*.25)/im;a.x-=nx*corr*a.im;a.y-=ny*corr*a.im;if(b){b.x+=nx*corr*b.im;b.y+=ny*corr*b.im}}
function physStep(dt){for(const b of physBodies){b.vy=Math.min(220,b.vy+340*dt);b.vx*=.985;b.w*=.965;b.w=Math.max(-5,Math.min(5,b.w));b.x+=b.vx*dt;b.y+=b.vy*dt;b.a+=b.w*dt}for(let iter=0;iter<3;iter++){const gs=physBodies.map(physGeom);let contacts=[];for(let i=0;i<physBodies.length;i++){contacts.push(...physWalls(physBodies[i],gs[i]));for(let j=i+1;j<physBodies.length;j++)contacts.push(...physContacts(physBodies[i],physBodies[j],gs[i],gs[j]))}for(const c of contacts)physSolve(c,dt)}for(const b of physBodies){const g=physGeom(b);if(g.l<PL-2){b.x+=PL-g.l;b.vx=Math.max(0,b.vx)}if(g.r>PR+2){b.x-=g.r-PR;b.vx=Math.min(0,b.vx)}if(g.d>PB+2){b.y-=g.d-PB;b.vy=Math.min(0,b.vy)}}}
function physDrawBody(b,alpha=1,color=null){const c=Math.cos(b.a),s=Math.sin(b.a);pc.globalAlpha=alpha;bagPaint(pc,{id:b.id,x:b.x-c*b.g.cx+s*b.g.cy,y:b.y-s*b.g.cx-c*b.g.cy,angle:b.a*180/Math.PI},color||pieces.get(b.id).color);pc.globalAlpha=1}
function physDraw(){pc.clearRect(0,0,PW,PH);pc.fillStyle='#eee7d3';pc.fillRect(0,0,PW,PH);pc.strokeStyle='#a69b82';pc.lineWidth=1.5;pc.beginPath();pc.moveTo(PL,PT);pc.lineTo(PL,PB);pc.lineTo(PR,PB);pc.lineTo(PR,PT);pc.stroke();pc.setLineDash([4,4]);pc.beginPath();pc.moveTo(PL,PT);pc.lineTo(PR,PT);pc.stroke();pc.setLineDash([]);pc.fillStyle='#817761';pc.font='10px sans-serif';pc.textAlign='center';pc.fillText('ここから落とす',PW/2,15);for(const b of physBodies)physDrawBody(b);if(physSelected&&!physFinished){const b=physSpawn();if(b)physDrawBody(b,.32,physCanDrop(b)?null:'#b45349')}}
function physCanDrop(b){const g=physGeom(b);return g.l>=PL-.1&&g.r<=PR+.1&&g.d-g.t<=PB-PT}
function physPrepareDrop(b){const g=physGeom(b);if(physBodies.some(o=>physContacts(b,o,g,physGeom(o)).length)){const top=Math.min(PT,...physBodies.map(o=>physGeom(o).t));b.y+=top-2-g.d}return b}
function physRestore(s){physBodies=s.bodies;physStock=s.stock;physSelected=s.selected;physAngle=s.angle;physX=s.x;$('physAim').value=physX;}
function physSettle(){physStop();for(const b of physBodies)b.vx=b.vy=b.w=0;if(physPending){physPending=false;const overflow=physBodies.some(b=>physGeom(b).t<PT-3);if(overflow&&physHistory.length){physRestore(physHistory.pop());for(const b of physBodies)b.vx=b.vy=b.w=0;$('physStatus').textContent='袋に収まりませんでした。位置や向きを変えてもう一度。'}else{$('physStatus').textContent='袋に入りました！'}physRenderUI()}physDraw();packingSave()}

function physRenderUI(){const root=$('physShelf');root.replaceChildren();for(const id of physStock){const p=pieces.get(id),b=p.b,btn=el('button','market-item');btn.dataset.id=id;btn.setAttribute('aria-pressed',String(id===physSelected));btn.disabled=physFinished||physPending||!physEligible(id);const v=svg('svg',{viewBox:`${b[0]} ${b[1]} ${b[2]-b[0]} ${b[3]-b[1]}`,'aria-hidden':'true'});v.append(svg('path',{d:p.d,fill:p.color,'fill-rule':'evenodd'}));btn.append(v,el('small','',name(parent.get(id))),el('strong','',name(id)));btn.onclick=()=>{physSelected=id;physAngle=0;physRenderUI();physDraw();$('physStatus').textContent=name(id)+'：落とす位置を選んでね。'};root.append(btn)}const counted=physPending?physBodies.slice(0,-1):physBodies;packingScore('phys',counted);$('physCount').textContent=counted.length+' 個';$('physArea').textContent=counted.reduce((s,o)=>s+area(o.id).value,0).toLocaleString('ja-JP',{maximumFractionDigits:2})+' km²';$('physPop').textContent=counted.reduce((s,o)=>s+population(o.id).value,0).toLocaleString('ja-JP')+' 人';for(const id of ['physLeft','physRight','physDrop','physAim'])$(id).disabled=physFinished||physPending||!physSelected;for(const id of ['physShake','physFinish'])$(id).disabled=physFinished||physPending||!physBodies.length;$('physUndo').disabled=physFinished||!physHistory.length;$('physRestock').disabled=physFinished||physPending;$('physReceipt').hidden=!physFinished;packingSave()}
function physSnapshot(){return {bodies:physBodies.map(b=>({...b})),stock:[...physStock],selected:physSelected,angle:physAngle,x:physX}}
function physWake(){physQuiet=0;physLast=0;physAcc=0;physElapsed=0;physSample=0;physStable=0;physPose=physBodies.map(b=>[b.x,b.y,b.a]);if(!physRaf&&physMode==='physics'&&current==='market'&&!physFinished)physRaf=requestAnimationFrame(physFrame)}
function physStop(){if(physRaf)cancelAnimationFrame(physRaf);physRaf=0;physLast=0;physAcc=0}
function physFrame(t){physRaf=0;if(current!=='market'||physMode!=='physics'||physFinished)return;const delta=physLast?Math.min(.05,(t-physLast)/1000):1/60;physAcc+=delta;physElapsed+=delta;physSample+=delta;physLast=t;let steps=0;while(physAcc>=1/120&&steps++<6){physStep(1/120);physAcc-=1/120}physDraw();if(physSample>=.4){const still=physBodies.every((b,i)=>{const p=physPose[i];return p&&Math.hypot(b.x-p[0],b.y-p[1])<1.5&&Math.abs(b.a-p[2])<.045});physStable=still?physStable+1:0;physPose=physBodies.map(b=>[b.x,b.y,b.a]);physSample=0}if(physStable>=2||physElapsed>=5){physSettle();return}physRaf=requestAnimationFrame(physFrame);if(t-packingLastFrameSave>1200){packingLastFrameSave=t;packingSave()}}
function physDrop(){if(!physSelected||physFinished||physPending)return;const b=physSpawn();if(!physCanDrop(b)){$('physStatus').textContent='この向きでは袋に入りません。向きを変えてみよう。';return}physHistory.push(physSnapshot());physPrepareDrop(b);physBodies.push(b);physSelected=null;physPending=true;physRenderUI();physDraw();physWake();$('physStatus').textContent=name(b.id)+' を落としています…'}
function physSetX(x){physX=Math.max(PL,Math.min(PR,x));$('physAim').value=physX;physDraw();packingSave()}
physCanvas.addEventListener('pointermove',e=>{if(physSelected&&!physFinished){const r=physCanvas.getBoundingClientRect();physSetX((e.clientX-r.left)*PW/r.width)}});physCanvas.addEventListener('pointerup',e=>{if(!physSelected||physFinished)return;const r=physCanvas.getBoundingClientRect();physSetX((e.clientX-r.left)*PW/r.width);physDrop()});$('physAim').oninput=e=>physSetX(+e.target.value);$('physDrop').onclick=physDrop;for(const [id,delta] of [['physLeft',-15],['physRight',15]])$(id).onclick=()=>{physAngle=(physAngle+delta+360)%360;physDraw();packingSave()};$('physRestock').onclick=physRestock;
$('physShake').onclick=()=>{if(physFinished||physPending||!physBodies.length)return;physShakes++;for(const b of physBodies){b.vx+=(Math.random()-.5)*100+(physShakes%2?22:-22);b.vy-=45+Math.random()*35;b.w+=(Math.random()-.5)*2.5}physWake();$('physStatus').textContent='トントン！ 袋を揺らしました。'};
$('physUndo').onclick=()=>{if(!physHistory.length||physFinished)return;physStop();physPending=false;physRestore(physHistory.pop());physRenderUI();physDraw();physWake();$('physStatus').textContent='最後に落とす前の状態へ戻しました。'};
$('physReset').onclick=()=>{physStop();physPending=false;physShakes=0;physBodies=[];physHistory=[];physFinished=false;physSelected=null;physAngle=0;physX=160;$('physAim').value=160;physRestock()};$('physFinish').onclick=()=>{if(!physBodies.length||physFinished||physPending)return;physFinished=true;physSelected=null;physStop();physRenderUI();physDraw();packingReceipt('phys',physBodies,'physPop');$('physStatus').textContent='お買い上げありがとうございました。'};
function physSwitch(mode){physMode=mode;$('marketFree').hidden=mode!=='free';$('marketPhysics').hidden=mode!=='physics';$('marketModeFree').setAttribute('aria-pressed',String(mode==='free'));$('marketModePhysics').setAttribute('aria-pressed',String(mode==='physics'));if(mode==='physics'){if(!physStock.length)physRestock();else{physRenderUI();physDraw()}if(physPending||physBodies.some(b=>Math.abs(b.vx)+Math.abs(b.vy)+Math.abs(b.w)>.01))physWake()}else{physStop();if(!bagStock.length)bagRestock();else bagRender()}}
$('marketModeFree').onclick=()=>physSwitch('free');$('marketModePhysics').onclick=()=>physSwitch('physics');$('menuMarket').onclick=()=>{go('market');physSwitch(physMode)};

// v0.33: save both bags independently of the collection, including physical poses and undo.
const packingKey='geography-packing-v1';let packingLast='',packingLastFrameSave=0,packingRestoring=false;
function packingBody(b){const {id,x,y,a,vx,vy,w}=b;return {id,x,y,a,vx,vy,w}}
function packingSave(){if(packingRestoring)return;try{const raw=JSON.stringify({version:1,mode:physMode,free:{stock:bagStock,placed:bagPlaced.map(({id,x,y,angle})=>({id,x,y,angle})),selected:bagSelected,angle:bagAngle,finished:bagFinished},physics:{stock:physStock,bodies:physBodies.map(packingBody),selected:physSelected,angle:physAngle,x:physX,finished:physFinished,pending:physPending,shakes:physShakes,history:physHistory.map(s=>({...s,bodies:s.bodies.map(packingBody)}))}});if(raw!==packingLast){localStorage.setItem(packingKey,raw);packingLast=raw;$('packingWarning').hidden=true}}catch(e){$('packingWarning').hidden=false}}
function packingShareText(prefix,rows){const score=packingPoints(rows),totalArea=rows.reduce((s,o)=>s+area(o.id).value,0),pop=rows.reduce((s,o)=>s+population(o.id).value,0),fmt=(v,d=0)=>v.toLocaleString('ja-JP',{maximumFractionDigits:d});return ['地理遊び｜地形の詰め放題',prefix==='phys'?'物理演算モード':'自由配置モード','スコア：'+fmt(score.total)+' 点','個数：'+rows.length+' 個','合計面積：'+fmt(totalArea,2)+' km²','合計人口：'+fmt(pop)+' 人','得点内訳：個数 '+fmt(score.count)+' 点 ＋ 面積 '+fmt(score.space)+' 点','','詰めた土地：'+rows.map(o=>name(parent.get(o.id))+' '+name(o.id)).join('、'),'https://dunsirigao-crypto.github.io/kyoto-ward-puzzle/dex/'].join('\n')}
function packingManualCopy(text){const d=$('packingShareDialog'),field=$('packingShareText');field.value=text;$('packingShareDialogStatus').textContent='';if(!d.open)d.showModal();field.focus();field.select()}
async function packingCopy(text,status){try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');await navigator.clipboard.writeText(text);status.textContent='結果をコピーしました。'}catch(e){packingManualCopy(text)}}
async function packingShare(text,status){status.textContent='';if(typeof navigator.share==='function'){try{await navigator.share({title:'地理遊び｜地形の詰め放題',text});return}catch(e){if(e.name==='AbortError')return}}await packingCopy(text,status)}
$('packingShareClose').onclick=()=>$('packingShareDialog').close();$('packingShareCopy').onclick=async()=>{const field=$('packingShareText'),status=$('packingShareDialogStatus');try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(field.value);status.textContent='結果をコピーしました。'}catch(e){field.focus();field.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}status.textContent=ok?'結果をコピーしました。':'選択した文章を端末のコピー操作でコピーしてください。'}};
function packingReceipt(prefix,rows,popId){const score=packingPoints(rows),root=$(prefix+'Receipt'),actions=el('div','packing-share-actions'),share=el('button','line-btn','結果を共有'),copy=el('button','line-btn','結果をコピー'),status=el('p','packing-share-status');status.setAttribute('role','status');share.type=copy.type='button';share.onclick=()=>packingShare(packingShareText(prefix,rows),status);copy.onclick=()=>packingCopy(packingShareText(prefix,rows),status);actions.append(share,copy);root.replaceChildren(el('h2','market-title','お買い上げ明細'),el('p','packing-total','最終スコア '+score.total.toLocaleString('ja-JP')+' 点'),el('p','muted','個数点 '+score.count.toLocaleString('ja-JP')+' ＋ 面積点 '+score.space.toLocaleString('ja-JP')),el('p','','個数 '+rows.length+' 個'),...rows.map(o=>el('p','',name(parent.get(o.id))+' '+name(o.id)+'　'+area(o.id).value.toLocaleString('ja-JP')+' km²')),el('p','','合計 '+$(prefix+'Area').textContent+' · '+$(popId).textContent),actions,status)}
function packingLoad(){packingRestoring=true;try{const raw=localStorage.getItem(packingKey);if(!raw)return;const d=JSON.parse(raw);if(d.version!==1)return;const valid=id=>bagStockPool.includes(id),stock=s=>Array.isArray(s)?[...new Set(s.filter(valid))]:[],num=(v,f=0)=>Number.isFinite(v)?v:f,body=o=>{const b=physBody(o.id,o.x,o.y,o.a);b.vx=num(o.vx);b.vy=num(o.vy);b.w=num(o.w);return b},rows=(s,keys)=>Array.isArray(s)?s.filter(o=>o&&valid(o.id)&&keys.every(k=>Number.isFinite(o[k]))):[];const f=d.free||{},p=d.physics||{};
 bagPlaced=rows(f.placed,['x','y','angle']).map(o=>({...o,mask:bagPixels(o)}));bagStock=stock(f.stock);bagSelected=valid(f.selected)&&bagEligible(f.selected)?f.selected:null;bagAngle=num(f.angle);bagFinished=!!f.finished&&bagPlaced.length>0;bagGhost=null;
 physBodies=rows(p.bodies,['x','y','a']).map(body);physStock=stock(p.stock);physSelected=valid(p.selected)&&physEligible(p.selected)?p.selected:null;physAngle=num(p.angle);physX=Math.max(PL,Math.min(PR,num(p.x,160)));physFinished=!!p.finished&&physBodies.length>0;physShakes=num(p.shakes);physHistory=Array.isArray(p.history)?p.history.filter(s=>s&&Array.isArray(s.bodies)).map(s=>({bodies:rows(s.bodies,['x','y','a']).map(body),stock:stock(s.stock),selected:valid(s.selected)?s.selected:null,angle:num(s.angle),x:num(s.x,160)})):[];
 physPending=!!p.pending&&!physFinished&&physBodies.length>0&&physHistory.length>0;physMode=d.mode==='physics'?'physics':'free';$('physAim').value=physX;bagRender();physRenderUI();physDraw();if(bagFinished)packingReceipt('bag',bagPlaced,'bagPopulation');if(physFinished)packingReceipt('phys',physBodies,'physPop');packingLast=raw;
 }catch(e){console.warn('Packing save could not be restored',e)}finally{packingRestoring=false}}
packingLoad();window.addEventListener('pagehide',packingSave);document.addEventListener('visibilitychange',()=>{if(document.hidden){packingSave();physStop()}else if(current==='market'&&physMode==='physics'&&!physFinished&&(physPending||physBodies.some(b=>Math.abs(b.vx)+Math.abs(b.vy)+Math.abs(b.w)>.01)))physWake()});

// v0.27 capsule: uniform, independent draws with no collection or save mutations.
const capsulePool=ids.filter(id=>pieces.has(id)&&memberGame.has(id));
let capsuleId=null,capsuleTurns=0;
$('capsulePoolSize').textContent=String(capsulePool.length);
function capsuleFullName(id){const g=memberGame.get(id),pref=prefectureId(g),pid=parent.get(id);return [...new Set([pref,pid])].filter(x=>x&&entities.has(x)&&x!==id).map(name).join(' ')}
function capsuleFact(label,value,unit){const x=el('div');x.append(el('small','',label),el('b','',value),el('span','',unit));return x}
function capsuleNumber(v,d=0){return Number.isFinite(v)?v.toLocaleString('ja-JP',{maximumFractionDigits:d}):'―'}
function capsuleRender(){if(!capsuleId)return;const id=capsuleId,g=memberGame.get(id),p=pieces.get(id),root=$('capsuleResult'),a=area(id),pop=population(id),den=density(id);root.replaceChildren();const contour=el('div','capsule-shape'),drawing=quizShape(id,0);drawing.querySelector('path').setAttribute('fill',p.color);contour.append(drawing);const content=el('div','capsule-reveal');content.append(contour,el('div','muted',capsuleFullName(id)),el('div','capsule-reading',reading(id)),el('h2','',name(id)));const facts=el('div','capsule-facts');facts.append(capsuleFact(a?.metric==='geometry_area'?'面積（GIS算出）':a?.referenceArea?'面積（参考値）':'面積',capsuleNumber(a?.value,2),'km²'),capsuleFact('人口',capsuleNumber(pop?.value),'人'),capsuleFact(a?.referenceArea?'人口密度（参考）':'人口密度',capsuleNumber(den,1),'人/km²'));content.append(facts);if(a?.areaNote)content.append(el('p','muted',a.areaNote));if(geometryOnlyIds.has(id))content.append(el('p','muted','行政区域データから算出した面積です。公表面積・人口・読み仮名は順次収録予定。'));const actions=el('div','capsule-actions'),play=el('button','line-btn',name(g.scopeEntityId)+'のパズルへ →');play.onclick=()=>openGame(g.id);actions.append(play);if(found(id)){const detail=el('button','line-btn','図鑑で見る');detail.onclick=()=>showDetail(id);actions.append(detail)}else{content.append(el('p','muted','図鑑では未発見。パズルで見つけよう。'))}content.append(actions);root.append(content);$('capsuleBall').setAttribute('opacity','1');$('capsuleBallColor').setAttribute('fill',p.color)}
function capsuleDraw(){if(!capsulePool.length)return;capsuleId=capsulePool[Math.floor(Math.random()*capsulePool.length)];capsuleTurns++;$('capsuleHandle').style.transform=`rotate(${capsuleTurns*180}deg)`;capsuleRender();$('capsuleStatus').textContent=capsuleFullName(capsuleId)+' '+name(capsuleId)+' に出会いました。'}
$('capsuleDraw').onclick=capsuleDraw;$('menuGacha').onclick=()=>{go('gacha');capsuleRender()};


// v0.31: fictional municipal mergers using one prefecture-level dataset at a time.
const mergeStates=new Map();let mergeGame=null,mergeState=null,mergeSelected=[],mergeReport=false;
const mergePalette=['#81aaa0','#d7aa75','#b89bc5','#81a7c6','#b5bd81','#d29eaa','#92b5b9','#c5b4a0','#9da1c9','#d6c37e','#a2c1a4','#c49d84'];
function mergeColor(i){return i<mergePalette.length?mergePalette[i]:`hsl(${Math.round(i*137.508)%360} ${31+((i%3)*8)}% ${65+(i%2)*8}%)`}
function mergeInit(){const key=$('mergeRegion').value;mergeGame=games.get(key);if(!mergeStates.has(key)){mergeStates.set(key,{groups:mergeGame.members.map((id,i)=>({ids:[id],label:name(id),color:mergeColor(i)})),history:[]})}mergeState=mergeStates.get(key);mergeSelected=[];mergeReport=false;mergeRender('')}
function mergeNeighbors(a,b){const A=new Set(a.ids),B=new Set(b.ids);return D.relationships.some(r=>r.type==='game_edge_neighbor'&&r.scope===mergeGame.id&&((A.has(r.from)&&B.has(r.to))||(B.has(r.from)&&A.has(r.to))))}
function mergeTotals(g){return g.ids.reduce((t,id)=>{const a=area(id),p=population(id);return {a:t.a+(a?.value??0),p:t.p+(p?.value??0)}},{a:0,p:0})}
function mergeFmt(n,d=0){return n.toLocaleString('ja-JP',{maximumFractionDigits:d})}
function mergeTitle(g){return g.label+(g.ids.length>1?'（仮）':'')}
function mergePick(i){mergeReport=false;if(mergeSelected.includes(i)){mergeSelected=mergeSelected.filter(x=>x!==i);mergeRender('');return}if(mergeSelected.length===0||mergeSelected.length===2){mergeSelected=[i];mergeRender('隣り合う自治体を選んでください。');return}if(!mergeNeighbors(mergeState.groups[mergeSelected[0]],mergeState.groups[i])){mergeRender('この二つはゲーム上で隣接していません。');return}mergeSelected.push(i);mergeRender('合併の準備ができました。')}
function mergeTarget(){return $('mergeGoal').value==='half'?Math.ceil(mergeGame.members.length/2):null}
function mergeRender(message=''){const gs=mergeState.groups, target=mergeTarget(), count=gs.length;$('mergeCount').textContent=count+' / '+mergeGame.members.length;$('mergeTarget').textContent=target===null?'自由':target+' 個';$('mergeMoves').textContent=mergeState.history.length+' 回';$('mergeDo').disabled=mergeSelected.length!==2;$('mergeUndo').disabled=!mergeState.history.length;$('mergeStatus').textContent=message;const m=svg('svg',{viewBox:mergeGame.viewBox,role:'group','aria-label':name(mergeGame.scopeEntityId)+'の自治体地図'});const groupById=new Map(gs.flatMap((g,i)=>g.ids.map(id=>[id,i])));const active=mergeSelected[0];for(const p of mergeGame.pieces){const i=groupById.get(p.id),g=gs[i],sel=mergeSelected.includes(i),near=active!==undefined&&i!==active&&mergeNeighbors(gs[active],g);const path=svg('path',{d:p.d,fill:g.color,stroke:sel?'#303a38':near?'#3f817c':'#f2f0e9','stroke-width':sel?2.1:near?1.2:.65,'fill-rule':'evenodd',tabindex:0,role:'button','aria-label':mergeTitle(g)+' '+name(p.id),'aria-pressed':String(sel)});const title=svg('title',{});title.textContent=mergeTitle(g)+' / '+name(p.id);path.append(title);path.onclick=()=>mergePick(i);path.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mergePick(i)}};m.append(path)}$('mergeMap').replaceChildren(m);const list=$('mergeList');list.replaceChildren();for(const [i,g] of gs.entries()){const b=el('button',active!==undefined&&i!==active&&mergeNeighbors(gs[active],g)?'merge-neighbor':'');b.type='button';b.setAttribute('aria-pressed',String(mergeSelected.includes(i)));const sw=el('span','merge-swatch');sw.style.background=g.color;b.append(sw,el('span','',mergeTitle(g)+(g.ids.length>1?' · '+g.ids.length+' 地域':'')));b.onclick=()=>mergePick(i);list.append(b)}const detail=$('mergeDetail');detail.replaceChildren();if(!mergeSelected.length){detail.append(el('h3','','自治体を選ぼう'),el('p','','地図・一覧のどちらからでも選択できます。'))}else{const chosen=mergeSelected.map(i=>gs[i]);detail.append(el('h3','',chosen.map(mergeTitle).join(' ＋ ')));const totals=mergeTotals({ids:chosen.flatMap(g=>g.ids)});detail.append(el('p','','面積 '+mergeFmt(totals.a,2)+' km² ／ 人口 '+mergeFmt(totals.p)+' 人'),el('p','muted',chosen.flatMap(g=>g.ids).map(name).join('・')));if(chosen.length===2)detail.append(el('p','muted','合併後の仮名称は「'+chosen[0].label+'」を引き継ぎます。'))}const summary=$('mergeSummary');summary.hidden=!mergeReport;if(mergeReport){summary.replaceChildren(el('h3','',target!==null&&count<=target?'目標達成！ 再編案':'あなたの再編案'));const t=gs.map(g=>({g,...mergeTotals(g)})).sort((a,b)=>b.p-a.p),max=t[0],min=t[t.length-1];summary.append(el('p','',mergeGame.members.length+' → '+count+' 自治体'),el('p','','最大人口：'+mergeTitle(max.g)+' '+mergeFmt(max.p)+' 人'),el('p','','最小人口：'+mergeTitle(min.g)+' '+mergeFmt(min.p)+' 人'),el('p','muted','合併回数 '+mergeState.history.length+' 回。ここからさらに再編できます。'))}}
$('mergeDo').onclick=()=>{if(mergeSelected.length!==2)return;const [i,j]=mergeSelected,gs=mergeState.groups,a=gs[i],b=gs[j];if(!mergeNeighbors(a,b))return;mergeState.history.push(gs);const newGroup={ids:[...a.ids,...b.ids],label:a.label,color:a.color};mergeState.groups=gs.map((g,k)=>k===i?newGroup:g).filter((g,k)=>k!==j);mergeSelected=[];mergeReport=mergeTarget()!==null&&mergeState.groups.length<=mergeTarget();mergeRender('合併成立！ '+mergeTitle(newGroup)+' が誕生しました。')};
$('mergeCancel').onclick=()=>{mergeSelected=[];mergeReport=false;mergeRender('')};$('mergeUndo').onclick=()=>{if(!mergeState.history.length)return;mergeState.groups=mergeState.history.pop();mergeSelected=[];mergeReport=false;mergeRender('合併を一つ取り消しました。')};$('mergeReset').onclick=()=>{mergeStates.delete(mergeGame.id);mergeInit()};$('mergeFinish').onclick=()=>{mergeReport=true;mergeRender('')};$('mergeRegion').onchange=mergeInit;$('mergeGoal').onchange=()=>{mergeReport=false;mergeRender('')};$('menuMerger').onclick=()=>{if(go('merger'))mergeInit()};

progress();save();go('overview');
})().catch(e=>{console.error(e);const n=document.createElement('p');n.style.cssText='padding:24px;text-align:center';n.setAttribute('role','alert');n.textContent='地理データを読み込めませんでした。 ';const retry=document.createElement('button');retry.className='line-btn';retry.textContent='再読み込み';retry.onclick=()=>location.reload();n.append(retry);document.body.prepend(n)});