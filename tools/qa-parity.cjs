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
 const a=await boot('v077'),b=await boot('v078');
 assert.equal(a.games.length,67);
 for(const [i,g] of a.games.entries())assert(g.html===b.games[i].html,g.id);
 assert.deepEqual(b,a);
 console.log('67 frames and merged data identical');
})().catch(e=>{console.error(e);process.exitCode=1});
