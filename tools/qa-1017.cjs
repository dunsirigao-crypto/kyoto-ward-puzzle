// Isolated Chromium smoke test with synthetic records, no production storage.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex'),date='2026-12-15T00:00:00.000Z',key='geography-collection-v1';
const fixture={schemaVersion:1,records:Object.fromEntries(['26101','26102','26100','26201','40130'].map((c,i)=>['geo:jp:'+c+':01',{firstDiscoveredAt:date,achievements:[],favorite:i===0||i===2}])),campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error('path');if(file===root)file=path.join(root,'index.html');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');const buf=await fs.readFile(file);res.end(process.env.BASELINE==='1'&&file===path.join(root,'index.html')?buf.toString().replace('v078-app.js','v077-app.js'):buf)}catch{res.statusCode=404;res.end('not found')}});
const wait=async(page,id)=>page.locator(id).waitFor({state:'visible',timeout:60000});
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port, browser=await chromium.launch({headless:true});
 try{
 const errors=[],requests=[],metrics={startup:[],map:{},packing:{}};async function open(options){const ctx=await browser.newContext(options);await ctx.addInitScript(()=>{let seed=4711;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});await ctx.addInitScript(({key,fixture})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture))},{key,fixture});await ctx.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>requests.push(r.url()));const start=performance.now();await page.goto(url,{waitUntil:'domcontentloaded'});await wait(page,'#overview');metrics.startup.push({viewport:options.viewport,readyMs:Math.round(performance.now()-start),localRequests:await page.evaluate(()=>performance.getEntriesByType('resource').length),transferBytes:await page.evaluate(()=>performance.getEntriesByType('resource').reduce((a,r)=>a+r.transferSize,0))});return {ctx,page}}
 const {ctx,page}=await open({viewport:{width:1280,height:900}});
 assert.equal(await page.locator('#menuPuzzleCount').textContent(),'67');
 assert.equal(await page.locator('#menuFound').textContent(),'5/1912');
 const state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);assert(state.campaign.unlocks.includes('pref-5|easy')&&state.campaign.unlocks.includes('pref-4|easy'));
 await page.locator('#menuPuzzle').click();await wait(page,'#home');await page.locator('.game-card:not(.campaign-locked) .campaign-card-main').first().click();await wait(page,'#play');await page.locator('#frames iframe:not([hidden])').waitFor();await page.locator('#puzzleBack').click();await wait(page,'#home');
 const dexStart=performance.now();await page.locator('#dexBtn').click();await wait(page,'#dex');metrics.firstListMs=Math.round(performance.now()-dexStart);metrics.listPathsAtOpen=await page.locator('.tile svg path').count();await page.locator('#filter').selectOption('favorite');assert.equal(await page.locator('.tile').count(),2);
 await page.locator('[data-view="rank"]').click();await page.locator('.dex-rank-row').first().waitFor();assert.equal(await page.locator('.dex-ranking').count(),2);
 await page.locator('#rankMetric').selectOption('population');assert((await page.locator('.dex-rank-row').count())>0);
 await page.locator('.dex-stats summary').click();assert.equal(await page.locator('.dex-stats-group').count(),2);
 await page.locator('[data-view="list"]').click();await page.locator('.tile').first().click();await wait(page,'#detail');assert.equal(await page.locator('#detailBody ruby').count(),1);await page.locator('#detailBody .line-btn').filter({hasText:'お気に入り解除'}).click();await page.locator('#closeDetail').click();await page.waitForFunction(()=>document.querySelectorAll('.tile').length===1);
 const mapStart=performance.now();await page.locator('#dexLayers [data-layer="white"]').click();await page.locator('.continuous-white-map path').first().waitFor();metrics.map.nationalReadyMs=Math.round(performance.now()-mapStart);assert.equal(await page.locator('.continuous-white-map > g').first().locator('path').count(),47);
 const detailStart=performance.now();const kyoto=page.locator('.continuous-white-map path[aria-label^="京都府"]').first();await kyoto.focus();await kyoto.press('Enter');await page.waitForFunction(()=>document.querySelector('.continuous-white-map > g:nth-child(2)')?.getAttribute('display')==='inline',{},{timeout:60000});
 const city=page.locator('.continuous-white-map > g:nth-child(2) path[aria-label="京都市"]');const ward=page.locator('.continuous-white-map > g:nth-child(3) g path[aria-label="北区"][fill="#b4cbb9"]');if(!(await ward.isVisible())){await city.waitFor({state:'attached'});if(await city.isVisible()){await city.focus();await city.press('Enter')}}await ward.waitFor({state:'visible',timeout:60000});const pathCount=await page.locator('.continuous-white-map > g:nth-child(2) path').count();assert(pathCount>0&&pathCount<1741,'viewport culling');metrics.map.kyotoWardReadyMs=Math.round(performance.now()-detailStart);metrics.map.municipalPaths=pathCount;console.log('visible municipal DOM paths:',pathCount);
 assert(requests.some(u=>u.includes('white-wards-v075-26100-0.json')));assert(!requests.some(u=>u.includes('raw.githubusercontent.com/geolonia')));
 const svg=page.locator('.continuous-white-map'),box=await svg.boundingBox(),before=await svg.getAttribute('viewBox');await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.wheel(0,-150);await page.waitForFunction(old=>document.querySelector('.continuous-white-map')?.getAttribute('viewBox')!==old,before);
 // Capture requestAnimationFrame intervals during real wheel input; not a real-device FPS guarantee.
 await page.evaluate(()=>{window.__qaFrames=[];let prev;function sample(t){if(prev!==undefined)window.__qaFrames.push(t-prev);prev=t;if(window.__qaFrames.length<60)requestAnimationFrame(sample)}requestAnimationFrame(sample)});
 for(let i=0;i<12;i++){await page.mouse.wheel(0,i%2?-70:70);await page.waitForTimeout(55)}
 await page.waitForFunction(()=>window.__qaFrames.length>=60,{},{timeout:15000});
 const frames=await page.evaluate(()=>window.__qaFrames);const sorted=[...frames].sort((a,b)=>a-b);metrics.map.frameMedianMs=+sorted[Math.floor(sorted.length/2)].toFixed(2);metrics.map.frameP95Ms=+sorted[Math.ceil(sorted.length*.95)-1].toFixed(2);metrics.map.frameMaxMs=+sorted.at(-1).toFixed(2);
 const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');const perf=await cdp.send('Performance.getMetrics');metrics.map.heapUsedBytes=perf.metrics.find(m=>m.name==='JSHeapUsedSize')?.value??null;await cdp.detach();
 await page.locator('#dexLayers [data-layer="all"]').click();await page.locator('#backupFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...fixture,records:{'geo:jp:26103:01':{firstDiscoveredAt:date,achievements:[],favorite:true}}}))});await page.waitForFunction(k=>!!JSON.parse(localStorage.getItem(k)).records['geo:jp:26103:01'],key);
 await page.locator('#homeBtn').click();await page.locator('#menuGacha').click();await wait(page,'#gacha');await page.locator('#homeBtn').click();await page.locator('#menuMarket').click();await wait(page,'#market');assert(await page.locator('#bagCanvas').isVisible());
 // Actual free-placement, rotate, undo, checkout and reload; isolated storage only.
 const packKey='geography-packing-v1',readPack=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),packKey);
 const first=page.locator('#bagShelf .market-item:not([disabled])').first();await first.click();await page.locator('#bagRight').click();const bag=page.locator('#bagCanvas');const bb=await bag.boundingBox();await page.mouse.click(bb.x+bb.width*.5,bb.y+bb.height*161/300);
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.free?.placed?.length===1,packKey);
 const placed=(await readPack()).free.placed[0];assert.equal(placed.angle,15);
 await page.locator('#bagUndo').click();assert.equal((await readPack()).free.placed.length,0);
 await page.mouse.click(bb.x+bb.width*.5,bb.y+bb.height*161/300);
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.free?.placed?.length===1,packKey);
 await page.locator('#bagFinish').click();assert((await readPack()).free.finished);
 await page.reload({waitUntil:'domcontentloaded'});await wait(page,'#overview');await page.locator('#menuMarket').click();await wait(page,'#market');
 assert.equal(await page.locator('#bagCount').textContent(),'1 個');assert(await page.locator('#bagReceipt').isVisible());assert.equal((await readPack()).free.placed[0].id,placed.id);metrics.packing.freeRoundTrip=true;
 // Real physics input and settlement; first item always starts with an empty bag.
 await page.locator('#marketModePhysics').click();await page.locator('#physReset').click();await page.locator('#physShelf .market-item:not([disabled])').first().click();
 const dropStart=performance.now();await page.locator('#physDrop').click();await page.waitForFunction(k=>{const d=JSON.parse(localStorage.getItem(k));return d?.physics?.bodies?.length===1&&!d.physics.pending},packKey,{timeout:25000});
 metrics.packing.physicsSettleMs=Math.round(performance.now()-dropStart);assert.equal(await page.locator('#physCount').textContent(),'1 個');
 const body=(await readPack()).physics.bodies[0];assert(Number.isFinite(body.x)&&Number.isFinite(body.y)&&Number.isFinite(body.a));
 await page.locator('#physFinish').click();assert((await readPack()).physics.finished);
 await page.reload({waitUntil:'domcontentloaded'});await wait(page,'#overview');await page.locator('#menuMarket').click();await wait(page,'#market');
 assert.equal(await page.locator('#physCount').textContent(),'1 個');assert(await page.locator('#physReceipt').isVisible());assert.deepEqual((await readPack()).physics.bodies[0],body);metrics.packing.physicsRoundTrip=true;await ctx.close();
 // Inject a single 503 response for the first map fetch, then verify explicit retry.
 const retry=await open({viewport:{width:1024,height:768}});let attempts=0;await retry.ctx.route('**/national-white-v070.json',async route=>{attempts++;if(attempts===1)await route.fulfill({status:503,body:'QA injected failure'});else await route.continue()});
 await retry.page.locator('#menuDex').click();await retry.page.locator('#dexLayers [data-layer="white"]').click();await retry.page.getByText('全国地図を読み込めませんでした',{exact:true}).waitFor();await retry.page.getByRole('button',{name:'再読み込み',exact:true}).click();await retry.page.locator('.continuous-white-map path').first().waitFor();assert.equal(attempts,2);metrics.map.retryPassed=true;await retry.ctx.close();
 const mob=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});await mob.page.locator('#menuDex').click();await mob.page.locator('#dexLayers [data-layer="white"]').click();await mob.page.locator('.continuous-white-map path').first().waitFor();await mob.page.locator('.white-map-zoom-btn').first().tap();const overflow=await mob.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);await mob.ctx.close();
 assert.equal(overflow,false,'mobile horizontal overflow');assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,mobileOverflow:overflow,requests:requests.length,localWard:true,metrics},null,2));
 }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1});
