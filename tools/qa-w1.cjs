// Isolated Chromium smoke test with synthetic records, no production storage.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex'),date='2026-12-15T00:00:00.000Z',key='geography-collection-v1';
const fixture={schemaVersion:1,records:Object.fromEntries(['26101','26102','26100','26201','40130'].map((c,i)=>['geo:jp:'+c+':01',{firstDiscoveredAt:date,achievements:[],favorite:i===0||i===2}])),campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error('path');if(file===root)file=path.join(root,'index.html');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');// Test hooks exist only in this loopback response.
 const raw=await fs.readFile(file);
 res.end(file.endsWith('v078-app.js')?raw.toString().replace('progress();save();go(\'overview\');',`
 window.qa={D,state,levels,campaignKey,recordCampaignResult,openGame,frames,physGeom,physSettle,
   get bodies(){return physBodies},get moving(){return !!physRaf}};
 progress();save();go('overview');`):raw)}catch{res.statusCode=404;res.end('not found')}});
const wait=async(page,id)=>page.locator(id).waitFor({state:'visible',timeout:60000});

async function puzzles(page){
 const cases=await page.evaluate(()=>{
  const {D,state,levels,campaignKey,recordCampaignResult}=window.qa;
  state.campaign.unlocks=levels.map(l=>campaignKey(l,'easy'));
  for(const g of D.games)recordCampaignResult(state.campaign,g,'normal',1);
  return D.games.map(g=>[g.id,g.members.length,g.scopeEntityId.split(':')[2]]);
 });
 assert.equal(cases.length,67);
 const special=['01','13','28','30','46','47'],reports=[];
 let worst=0;
 for(const [id,n,code] of cases){
  const expert=special.includes(code),t=performance.now();
  await page.evaluate(({id,expert})=>qa.openGame(id,expert?'expert':'easy'),{id,expert});
  console.log('testing',id,n);
  await page.waitForFunction(id=>qa.frames.get(id)?.contentDocument?.querySelector('#tray .piece'),id,{timeout:6000}).catch(async e=>{
   console.log('FAIL',await page.evaluate(id=>{const f=qa.frames.get(id),d=f?.contentDocument;return [id,!!f,d?.readyState,d?.body?.innerText.slice(0,210),d?.scripts.length,d?.querySelectorAll('.piece').length,typeof f?.contentWindow?.reset]},id));throw e});
  const iframe=page.locator('#frames iframe:not([hidden])');
  const f=await (await iframe.elementHandle()).contentFrame();
  const tray=await f.evaluate(()=>{
   const seen=[],next=document.querySelector('#page-next');
   for(let i=0;i<30;i++){
    seen.push(...Array.from(document.querySelectorAll('#tray .piece'),b=>Number(b.dataset.piece)));
    if(!next||next.disabled)break;
    next.click();
   }
   for(let i=0;i<30&&next&&!document.querySelector('#page-prev').disabled;i++)document.querySelector('#page-prev').click();
   return seen.sort((a,b)=>a-b);
  });
  assert.deepEqual(tray,Array.from({length:n},(_,i)=>i),id);
  const ms=Math.round(performance.now()-t);worst=Math.max(worst,ms);
  if(expert){
   const result=await f.evaluate(()=>{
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
   });
   console.log('expert',id,ms,result);assert(result.ended&&result.groups===(code==='13'?10:1),id);reports.push(code);
  }else if(n>=50){
   const t0=performance.now();await f.locator('#tray .piece').first().click();await f.locator('#tray .piece.selected').waitFor();
   console.log('large select',id,ms,Math.round(performance.now()-t0));
  }
  // Keep this a per-game initialization test, not a 67-iframe memory stress test.
  await page.evaluate(id=>{qa.frames.get(id).remove();qa.frames.delete(id)},id);
 }
 assert.equal(reports.length,6);console.log('initialized 67; slowest ms',worst);
}

async function checks(page){
 await page.click('#menuDex');
 const last=page.locator('.tile').last();
 await last.scrollIntoViewIfNeeded();
 await last.locator('svg path').waitFor({state:'attached'});
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.fill('#dexQuery','カミギョウク');
 assert.equal(await page.locator('.tile').count(),1,'ward reading');
 await page.locator('.tile').press('Enter');await wait(page,'#detailTitle');
 await page.keyboard.press('Escape');
 await page.fill('#dexQuery','左京区');assert.equal(await page.locator('.tile').count(),0,'hidden name');
 await page.fill('#dexQuery','京都府');
 await page.click('[data-view="map"]');assert(await page.locator('.map-panel path[role=button]').count()>0);
 await page.click('[data-view="list"]');
 const saved=await page.evaluate(k=>localStorage.getItem(k),key);
 for(const input of ['{','{"schemaVersion":999,"records":{}}']){
  await page.evaluate(()=>document.querySelector('#backupStatus').textContent='');
  await page.locator('#backupFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(input)});
  await page.waitForFunction(()=>document.querySelector('#backupStatus').textContent.includes('失敗'));
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),saved);
 }
 await page.click('#dexLayers [data-layer="white"]');
 const map=page.locator('.continuous-white-map');
 await map.locator('path[aria-label^="京都府"]').first().press('Enter');
 const kyoto=map.locator('g:nth-child(2) path[aria-label="京都市"]').first();
 const north=map.locator('g:nth-child(3) path[aria-label="北区"]').first();
 await kyoto.waitFor({state:'attached'});
 if(!await north.isVisible()&&await kyoto.isVisible())await kyoto.press('Enter');
 await north.press('Enter');
 await page.locator('#detailBody button').filter({hasText:'京都市の詳細'}).click();
 assert((await page.textContent('#detailTitle')).includes('京都市'));
 await page.click('#closeDetail');
 await page.click('#homeBtn');await page.click('#menuMarket');
 const pk='geography-packing-v1',read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),pk);
 const free=async(x,y)=>{const b=await page.locator('#bagCanvas').boundingBox();await page.mouse.click(b.x+x*b.width/320,b.y+y*b.height/300)};
 const pick=async s=>page.locator(s+' .market-item:enabled').first().click();
 await pick('#bagShelf');await free(2,2);assert.equal((await read()).free.placed.length,0);
 await free(90,155);await pick('#bagShelf');await free(230,155);
 assert.equal((await read()).free.placed.length,2);
 await page.click('#bagUndo');assert.equal((await read()).free.placed.length,1);
 await page.click('#marketModePhysics');
 const drop=async x=>{
  await pick('#physShelf');await page.click('#physRight');
  await page.locator('#physAim').evaluate((el,x)=>{el.value=x;el.dispatchEvent(new Event('input'))},x);
  assert.equal((await read()).physics.angle,15);
  await page.click('#physDrop');
  await page.waitForFunction(()=>!qa.moving,null,{timeout:20000});
 };
 await drop(100);await drop(100);
 assert.equal((await read()).physics.bodies.length,2);
 await page.click('#physShake');await page.waitForFunction(()=>!qa.moving);
 assert.equal((await read()).physics.shakes,1);
 await page.click('#physUndo');await page.waitForFunction(()=>!qa.moving);
 assert.equal((await read()).physics.bodies.length,1);
 await drop(220);
 const before=(await read()).physics.bodies;assert.equal(before.length,2);
 for(let i=0;i<3;i++){
  await page.reload();await wait(page,'#overview');await page.click('#menuMarket');
  assert.deepEqual((await read()).physics.bodies,before);
 }
 await pick('#physShelf');await page.click('#physDrop');
 await page.evaluate(()=>{qa.bodies.at(-1).y=-40;qa.physSettle()});
 assert.deepEqual((await read()).physics.bodies,before);
 await page.click('#physFinish');assert((await read()).physics.finished);
 await page.click('#physReset');assert.equal((await read()).physics.shakes,0);
 console.log('search, invalid backups, multi-piece, overflow, shake, undo, three reloads OK');
}
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const engine=process.env.ENGINE||'chromium';
 const browser=await require('playwright')[engine].launch();
 try{
 const errors=[];
 async function open(mobile=false){
  const ctx=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:900}});
  await ctx.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
  await ctx.addInitScript(({key,fixture})=>{
   let seed=4711;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   if(window===top&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  },{key,fixture});
  const page=await ctx.newPage();page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  await page.goto(url);await wait(page,'#overview');return page;
 }
 const page=await open();await checks(page);await puzzles(page);await page.context().close();
 const lab=await browser.newPage();
 lab.on('pageerror',e=>errors.push(e.message));
 await lab.setContent(await require('./outline-lab.cjs')());
 assert.equal(await lab.locator('select#a option').count(),1741);
 const labShape=lab.locator('svg path').last(),start=await labShape.boundingBox();
 assert(start.width>0&&start.height>0);await lab.locator('svg').press('ArrowRight');
 assert((await labShape.boundingBox()).x>start.x);await lab.click('#reset');
 assert(Math.abs((await labShape.boundingBox()).x-start.x)<0.1);
 await lab.click('#pick');await lab.close();console.log('outline lab OK');
 const m=await open(true);await m.tap('#menuPuzzle');await wait(m,'#home');
 await m.locator('.game-card:not(.campaign-locked) .campaign-card-main').first().tap();
 await m.frameLocator('#frames iframe:not([hidden])').locator('#tray .piece').first().tap();
 if(engine==='chromium'){
  const client=await m.context().newCDPSession(m),piece=m.frameLocator('#frames iframe:not([hidden])').locator('#tray .piece').first();
  const b=await piece.boundingBox(),y=await m.evaluate(()=>scrollY);
  const touch=(type,offset)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+b.width/2,y:b.y+b.height/2-offset}]});
  await touch('touchStart',0);for(let i=1;i<=8;i++)await touch('touchMove',i*12);await touch('touchEnd',0);
  assert.equal(await m.evaluate(()=>scrollY),y,'drag scrolled host');await client.detach();
  // Wait beyond the tray's 350 ms post-drag click suppression window before the next independent tap.
  await m.waitForTimeout(450);
 }
 await m.tap('#puzzleBack');await m.locator('#home').waitFor({state:'visible',timeout:4000}).catch(async e=>{
  console.error('Return after drag',await m.evaluate(()=>[scrollY,document.activeElement?.id,document.querySelector('main:not([hidden])')?.id]));throw e});
 assert(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await m.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')}});
 await m.reload();await wait(m,'#overview');await m.tap('#menuMarket');await wait(m,'#packingWarning');
 assert((await m.textContent('#storageStatus')).includes('保存できません'));
 await m.route('**/v078-base.bin',r=>r.fulfill({status:503,body:''}),{times:1});
 await m.reload();await m.getByRole('button',{name:'再読み込み',exact:true}).click();await wait(m,'#overview');
 assert.deepEqual(errors,[]);console.log(engine,'mobile, quota and 503 recovery OK');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
