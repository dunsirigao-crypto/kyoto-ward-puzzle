// Compare every generated game and all merged data, without accessing player storage.
const fs=require('node:fs/promises'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../dex');
async function boot(version){
 const js=await fs.readFile(path.join(root,version+'-app.js'),'utf8');
 const start=js.indexOf(version==='v077'?'const parts=':'async function loadBase()'),end=js.indexOf('const $=id=>document');
 assert(start>=0&&end>start);
 let count=0,bytes=0;
 const read=async p=>{const buf=await fs.readFile(path.join(root,p));bytes+=buf.length;count++;return new Response(buf)};
 const time=performance.now();
 const data=await new Function('fetch','return (async()=>{'+js.slice(start,end)+'\nreturn merged})()')(read);
 console.log(version,{count,bytes,localBootMs:Math.round(performance.now()-time)});
 return data;
}
(async()=>{
 const data=await boot('v078');
 const js=await fs.readFile(path.join(root,'v078-app.js'),'utf8');
 const frame=new Function(js.slice(js.indexOf('function instrumentPerfect'),js.indexOf('window.__geoCampaignInfo='))+'\nreturn campaignFrameHTML')();
 for(const g of data.games){
  const h=frame(g,'expert');
  const raw=h.match(/<script[^>]+id="ward-data"[^>]*>([\s\S]+?)<\/script>/)[1];
  const region=JSON.parse(raw);
  const logic=h.slice(h.indexOf('const expertSeams='),h.indexOf('function expertPlace('));
  const run=new Function('region',`let pieces=region.pieces,started=0,ended=0,placed=new Set(),mode='expert';
    const $=()=>({getScreenCTM:()=>({a:1})}),collectionDiscover=()=>{},finishGame=()=>ended++;
    ${logic}
    
    if(mode!=='expert')throw Error('not expert');
    const make=(ids,x=0,a=0)=>({id:++groupSerial,ids,x,y:0,a});
    const all=pieces.map((_,i)=>i),pair=Object.keys(expertSeams)[0].split(':').map(Number);
    const first=make([pair[0]]),rest=make([pair[1]],10000);
    started=Date.now();groups=[first,rest];
    if(expertSnap(first)||ended)throw Error('distant groups snapped');
    rest.x=0;rest.a=30;
    if(expertSnap(first)||ended)throw Error('wrong angle snapped');
    // Build from unmerged singles; a disconnected island may attach only after its component is complete.
    groups=all.map(i=>make([i]));placed=new Set(all);
    const t=performance.now();
    for(const g of [...groups])if(groups.includes(g))expertSnap(g);
    return {pieces:pieces.length,groups:groups.length,ended:!!ended,snapMs:Math.round(performance.now()-t)};
   
  `);
  const result=run(region);assert(result.ended&&result.groups===(g.id==='tokyo-prefecture'?10:1),g.id);
 }
 console.log('67 EXPERT engines: distant and wrong-angle negatives, exact assembly positive');
})().catch(e=>{console.error(e);process.exitCode=1});
