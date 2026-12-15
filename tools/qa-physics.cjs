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

if(process.argv.includes('--stress')){
 // Simulate two minutes, shaking every two seconds, with no real player data.
 const bags=[make().slice(0,6),make().slice(0,6)];
 const steps=versions.map((engine,i)=>engine(bags[i]));
 for(let cycle=0;cycle<60;cycle++){
  for(const bag of bags)for(const [i,b] of bag.entries()){
   b.vx+=(cycle%2?1:-1)*(20+i*3);b.vy-=55;b.w+=.5-i*.2;
  }
  for(let j=0;j<240;j++){steps[0]();steps[1]()}
  assert.deepEqual(bags[0],bags[1]);
  assert(bags[1].every(b=>[b.x,b.y,b.a,b.vx,b.vy,b.w].every(Number.isFinite)));
 }
 console.log('14400 steps x 2 versions, 60 shakes: identical finite states');
}
