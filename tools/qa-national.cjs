// Read-only regression check. Node.js 22+, no packages, no network.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex');
async function main(){
 const html=await fs.readFile(path.join(root,'index.html'),'utf8'),script=html.match(/<script src="\.\/(v\d+-app\.js)" defer>/)?.[1];assert(script,'script');
 const js=await fs.readFile(path.join(root,script),'utf8');new Function(js);
 const start=js.indexOf('async function loadBase()'),end=js.indexOf('const $=id=>document.getElementById');assert(start>=0&&end>start,'boot markers');
 const fetchLocal=async p=>new Response(await fs.readFile(path.join(root,p)));
 const D=await new Function('fetch','return (async()=>{'+js.slice(start,end)+'\nreturn merged})()')(fetchLocal);
 const ids=D.entities.filter(e=>e.collectible).map(e=>e.id),known=new Set(ids),members=D.games.flatMap(g=>g.members);
 assert.equal(D.games.length,67);assert.equal(ids.length,1912);assert.equal(known.size,1912);assert.equal(members.length,1912);assert.equal(new Set(members).size,1912);assert(members.every(id=>known.has(id)));
 const reports=[];
 for(const g of D.games){assert.equal(g.pieces.length,g.members.length,g.id);assert(g.pieces.every((p,i)=>p.id===g.members[i]&&p.d.startsWith('M')&&p.d.endsWith('Z')&&p.b.length===4&&p.b.every(Number.isFinite)),g.id);if(g.previewPieces)assert(g.previewPieces.every((p,i)=>p.id===g.members[i]),g.id);
 let n=0;for(const m of g.html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/type=["']application\/json|id=["']ward-data|src=/.test(m[1]))continue;new Function(m[2]);n++}assert(n>0,g.id);reports.push({id:g.id,pieces:g.members.length,scripts:n});}
 const wards=D.games.filter(g=>g.scopeEntityId.split(':')[2].length!==2),prefs=D.games.filter(g=>g.scopeEntityId.split(':')[2].length===2);assert.equal(wards.length,20);assert.equal(prefs.length,47);
 const read=async file=>JSON.parse(await fs.readFile(path.join(root,'expansion-data',file),'utf8')),national=await read('national-white-v070.json'),codes=new Set(prefs.flatMap(g=>g.members.map(id=>id.split(':')[2]))),rows=(await Promise.all(Array.from({length:5},(_,i)=>read('white-municipal-v072-'+i+'.json')))).flatMap(p=>p.rows);
 assert.equal(codes.size,1741);assert.equal(rows.length,1741);assert.equal(new Set(rows.map(p=>p.code)).size,1741);assert(rows.every(p=>codes.has(p.code)));
 assert.equal(national.prefectures.length,47);for(const p of national.prefectures){const g=prefs.find(x=>x.scopeEntityId.split(':')[2]===p.code);assert(g);assert.deepEqual([...p.codes].sort(),g.members.map(id=>id.split(':')[2]).sort())}
 const cityRows=new Map(rows.map(p=>[p.code,p])),files=await fs.readdir(path.join(root,'expansion-data'));let wardCount=0;
 for(const g of wards){const city=g.scopeEntityId.split(':')[2],names=files.filter(f=>f.startsWith('white-wards-v075-'+city+'-')&&f.endsWith('.json')).sort(),ps=await Promise.all(names.map(read)),ws=ps.flatMap(p=>p.rows);assert.deepEqual(ws.map(p=>p.code).sort(),g.members.map(id=>id.split(':')[2]).sort());const b=cityRows.get(city).b;for(const p of ws){assert(p.d.startsWith('M')&&p.d.endsWith('Z')&&p.b.every(Number.isFinite));assert(p.b[0]<=b[2]&&p.b[2]>=b[0]&&p.b[1]<=b[3]&&p.b[3]>=b[1],p.code)}wardCount+=ws.length}
 assert.equal(wardCount,171);
 const sourceIds=new Set(D.sources.map(s=>s.id)),entityIds=new Set(D.entities.map(e=>e.id)),statIndex=new Set(D.statistics.map(s=>s.entityId+'|'+s.metric));const dataNotes={missingReading:ids.filter(id=>!D.entities.find(e=>e.id===id)?.names?.find(n=>n.language==='ja')?.reading).length,missingOfficialArea:ids.filter(id=>!statIndex.has(id+'|official_area')).length,missingCensus:ids.filter(id=>!statIndex.has(id+'|population_census')).length,statReferences:D.statistics.filter(s=>!sourceIds.has(s.sourceId)||!entityIds.has(s.entityId)).length};
 console.log(JSON.stringify({script,games:reports.length,collectibles:ids.length,wards:wardCount,municipalities:rows.length,statistics:dataNotes,reports},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
