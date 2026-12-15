// Node 22+. Rebuild lossless delivery copy from the unchanged v027 files.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dex');
const original=Array.from({length:14},(_,i)=>fs.readFileSync(path.join(root,'v027-data/part-'+String(i).padStart(2,'0')+'.txt'),'utf8')).join('');
const data=JSON.parse(original);
for(const g of data.games){
 assert(!g.html.includes('@@PATH:'));
 for(const [i,p] of g.pieces.entries()){
  assert(g.html.includes(p.d),g.id);
  g.html=g.html.replaceAll(p.d,'@@PATH:'+i+'@@');
 }
}
const bytes=zlib.gzipSync(JSON.stringify(data),{level:9});
const target=path.join(root,'v078-base.bin');
if(process.argv.includes('--write')) fs.writeFileSync(target,bytes);
const copy=JSON.parse(zlib.gunzipSync(fs.readFileSync(target)));
for(const g of copy.games)g.html=g.html.replace(/@@PATH:(\d+)@@/g,(_,i)=>g.pieces[i].d);
assert.deepEqual(copy,JSON.parse(original));
console.log('Base round trip OK',copy.games.length,Buffer.byteLength(original),fs.statSync(target).size);
