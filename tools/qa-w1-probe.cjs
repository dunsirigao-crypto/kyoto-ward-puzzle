// Isolated Chromium smoke test with synthetic records, no production storage.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex'),date='2026-12-15T00:00:00.000Z',key='geography-collection-v1';
const fixture={schemaVersion:1,records:Object.fromEntries(['26101','26102','26100','26201','40130'].map((c,i)=>['geo:jp:'+c+':01',{firstDiscoveredAt:date,achievements:[],favorite:i===0||i===2}])),campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error('path');if(file===root)file=path.join(root,'index.html');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');// Test hooks exist only in this loopback response.
 if(file.endsWith('v078-app.js')){
  let js=await fs.readFile(path.join(root,version==='old'?'v077-app.js':'v078-app.js'),'utf8');
  if(version==='eager')js=js.replace("lazyPath(canonical,'outline');","canonical.outline=path(canonical.outline);").replace("lazyPath(a,'d',b)","a.d=path(a.d);b.d=a.d").replace("lazyPath(r,'outline');","r.outline=path(r.outline);");
  if(version==='tap')js=js.replace("$('puzzleBack').onclick=returnFromPuzzle;",`
   const back=$('puzzleBack');back.onclick=returnFromPuzzle;
   let finger;
   back.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.pointerType==='touch')finger=e.pointerId});
   back.addEventListener('pointercancel',()=>finger=null);
   back.addEventListener('pointerup',e=>{
    if(e.pointerId!==finger)return;finger=null;
    if(back.contains(document.elementFromPoint(e.clientX,e.clientY)))returnFromPuzzle();
   });`);
  res.end(js.replace("progress();save();go('overview');","window.qa={D,state,levels,campaignKey,recordCampaignResult,openGame,frames};progress();save();go('overview');"));
 }else res.end(await fs.readFile(file))}catch{res.statusCode=404;res.end('not found')}});
const wait=async(page,id)=>page.locator(id).waitFor({state:'visible',timeout:60000});


let version;
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch();
 try{
 async function open(mobile=false){
 const ctx=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}:{viewport:{width:1280,height:900}});
 await ctx.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
 await ctx.addInitScript(({key,fixture})=>{if(window===top)localStorage.setItem(key,JSON.stringify(fixture))},{key,fixture});
 const page=await ctx.newPage();page.on('pageerror',e=>console.error('pageerror',e.message));
 const c=await ctx.newCDPSession(page);await c.send('Performance.enable');
 const t=performance.now();page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,120))});await page.goto(url);await page.locator('#overview').waitFor({timeout:15000});
 const ready=Math.round(performance.now()-t);
 return {page,ctx,c,ready};
 }
 async function memory(v,i){
 version=v;const {page,ctx,c,ready}=await open();const log={version,i,ready};
 async function sample(k){
  await c.send('HeapProfiler.collectGarbage');
  const metrics=(await c.send('Performance.getMetrics')).metrics;
  const m=n=>metrics.find(x=>x.name===n)?.value;
  const h=await c.send('Runtime.getHeapUsage');
  log[k]=[m('JSHeapUsedSize'),h.backingStorageSize,m('Nodes'),m('Frames')];
 }
 await sample('start');
 if(process.argv[2]==='map'){
 await page.click('#menuDex');await page.click('#dexLayers [data-layer="white"]');
 const map=page.locator('.continuous-white-map');
 await map.locator('path[aria-label^="京都府"]').first().press('Enter');
 const city=map.locator('g:nth-child(2) path[aria-label="京都市"]').first();
 const north=map.locator('g:nth-child(3) path[aria-label="北区"]').first();
 await city.waitFor({state:'attached'});
 if(!await north.isVisible()&&await city.isVisible())await city.press('Enter');
 await north.waitFor({state:'visible'});
 await sample('map');console.log('MEASURE '+JSON.stringify(log));await ctx.close();return;
 }
 
 await page.evaluate(()=>{
 const {D,state,levels,campaignKey,recordCampaignResult}=qa;
 state.campaign.unlocks=levels.map(l=>campaignKey(l,'easy'));
 for(const g of D.games)recordCampaignResult(state.campaign,g,'normal',1);
 });
 const ids=await page.evaluate(()=>qa.D.games.slice(0,10).map(g=>g.id).concat('hokkaido-prefecture'));
 for(const [j,id] of ids.entries()){
 await page.evaluate(id=>qa.openGame(id,'easy'),id);
 await page.waitForFunction(id=>!!qa.frames.get(id)?.contentDocument?.querySelector('#tray .piece'),id,{timeout:9000});
 await page.click('#puzzleBack');
 if([0,4,9,10].includes(j))await sample('open'+(j+1));
 }
 await page.evaluate(()=>{for(const f of qa.frames.values())f.remove();qa.frames.clear()});
 await page.waitForTimeout(150);await sample('removed');
 console.log('MEASURE '+JSON.stringify(log));await ctx.close();
 }
 async function touch(v,delay){
 version=v;const {page:m,c:client,ctx}=await open(true);
 await m.tap('#menuPuzzle');await wait(m,'#home');
 await m.locator('.game-card:not(.campaign-locked) .campaign-card-main').first().tap();
 const piece=m.frameLocator('#frames iframe:not([hidden])').locator('#tray .piece').first();
 await piece.tap();
 await m.evaluate(()=>{window.ev=[];for(const type of ['pointerdown','pointerup','pointercancel','touchstart','touchend','click'])document.addEventListener(type,e=>ev.push([type,e.target.id,Math.round(performance.now())]),true)});
 const b=await piece.boundingBox();
 const input=(type,dy)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+b.width/2,y:b.y+b.height/2-dy}]});
 await input('touchStart',0);for(let i=1;i<=8;i++)await input('touchMove',i*12);await input('touchEnd',0);
 if(delay)await m.waitForTimeout(delay);
 await m.tap('#puzzleBack');await m.waitForTimeout(450);
 console.log('TOUCH '+JSON.stringify([v,delay,await m.evaluate(()=>[!document.querySelector('#home').hidden,ev])]));
 await ctx.close();
 }
 if(process.argv[2]==='touch'){for(const v of ['tap'])for(const delay of [0,100,450,0,0,450,450])await touch(v,delay)}
 else for(let i=0;i<5;i++)for(const v of (i%2?['eager','new','old']:['old','new','eager']))await memory(v,i);
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());