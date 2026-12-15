// Reproduce a crowded bag, with identical point clouds and fixed timesteps.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function engine(version){
 const s=fs.readFileSync(path.join(__dirname,'../dex/'+version+'-app.js'),'utf8');
 function section(a,b){const i=s.indexOf('function '+a+'('),j=s.indexOf('function '+b+'(',i);assert(i>=0&&j>i);return s.slice(i,j)}
 return new Function('physBodies',`const PL=14,PR=306,PT=43,PB=326,RR=3.6,GRID=5.5;
 ${section('physGeom','physEligible')}
 ${section('physContacts','physDrawBody')}
 return ()=>physStep(1/120)`);
}
const versions=['v077','v078'].map(engine);
const make=()=>Array.from({length:18},(_,i)=>{
 const points=[];
 for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)if(x*x+y*y<=13)points.push({x:x*5.5,y:y*5.5});
 return {x:85+i%5*37,y:300-Math.floor(i/5)*37,a:i/10,vx:0,vy:0,w:0,im:.4,ii:.002,g:{points}};
});
const times=[[],[]];
for(let pass=0;pass<6;pass++){
 const bags=[make(),make()];
 for(const i of pass%2?[1,0]:[0,1]){
  const step=versions[i](bags[i]),t=performance.now();
  for(let j=0;j<120;j++)step();
  if(pass)times[i].push(Math.round(performance.now()-t));
 }
 assert.deepEqual(bags[1],bags[0]);assert(bags[1].every(b=>[b.x,b.y,b.a,b.vx,b.vy,b.w].every(Number.isFinite)));
}
console.log('18 bodies, 120 steps, ms (v077/v078)',times,'median',times.map(x=>[...x].sort((a,b)=>a-b)[2]));
