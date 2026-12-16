// Isolated white map hierarchy regression; no production storage or external services.
const {chromium,webkit}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex'),key='geography-collection-v1',date='2026-12-16T00:00:00Z';
const fixture={schemaVersion:1,records:Object.fromEntries(['26101','26102','26100','26201','40130'].map(c=>['geo:jp:'+c+':01',{firstDiscoveredAt:date,achievements:[],favorite:false}])),campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream'};
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(file!==root&&!file.startsWith(root+path.sep))throw Error('path');if(file===root)file=path.join(root,'index.html');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');const raw=await fs.readFile(file);res.end(process.env.BASELINE&&file.endsWith('index.html')?raw.toString().replace('./v082-app.js','./v078-app.js'):raw)}catch{res.statusCode=404;res.end('not found')}});
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port,engine=process.env.ENGINE||'chromium',browser=await ({chromium,webkit})[engine].launch();
 try{for(const mobile of [false,true]){
  const ctx=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:900}});
  await ctx.addInitScript(({key,fixture})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture))},{key,fixture});
  await ctx.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url);await page.locator('#overview').waitFor();const saved=await page.evaluate(k=>localStorage.getItem(k),key);
  await page.click('#menuDex');await page.click('#dexLayers [data-layer="white"]');
  const map=page.locator('.continuous-white-map');await map.locator(':scope > g:first-child > path').first().waitFor();
  assert.equal(await map.locator(':scope > g:first-child > path').count(),47);assert.equal(await map.locator('.white-boundary').count(),0);
  if(!process.env.BASELINE)assert.equal(await map.locator('.white-pref-fill').first().getAttribute('stroke-width'),'1.6');
  await map.locator('path[aria-label^="京都府"]').first().press('Enter');
  if(!process.env.BASELINE)await map.locator('.white-boundary-prefecture[data-code="26"]').waitFor();
  const city=map.locator(':scope > g:nth-child(2) path[aria-label="京都市"]'),north=map.locator(':scope > g:nth-child(3) path[aria-label="北区"]');
  await city.waitFor({state:'attached'});if(!await north.isVisible()&&await city.isVisible())await city.press('Enter');await north.waitFor();
  const metrics=process.env.BASELINE?{cities:0,prefs:0,municipal:await map.locator(':scope > g:nth-child(2) > path').count()}:await map.evaluate(svg=>{
   const groups=[...svg.children],city=groups[3],pref=groups[4],normal=groups[2].querySelector('path'),out=[...city.children,...pref.children];
   return {order:[city.getAttribute('class'),pref.getAttribute('class')],normal:normal.getAttribute('stroke-width'),cities:city.children.length,prefs:pref.children.length,municipal:groups[1].children.length,overlays:out.map(p=>({kind:p.getAttribute('class'),width:p.getAttribute('stroke-width'),fill:p.getAttribute('fill'),pointer:getComputedStyle(p).pointerEvents,tab:p.getAttribute('tabindex'),vector:p.getAttribute('vector-effect')}))};
  });
  if(!process.env.BASELINE){assert.deepEqual(metrics.order,['white-city-boundaries','white-pref-boundaries']);assert.equal(metrics.normal,'.75');assert(metrics.cities>0&&metrics.cities<=20&&metrics.prefs>0&&metrics.prefs<=47);assert(metrics.municipal<1741);
  for(const p of metrics.overlays){assert.equal(p.fill,'none');assert.equal(p.pointer,'none');assert.equal(p.tab,null);assert.equal(p.vector,'non-scaling-stroke');assert.equal(p.width,p.kind.includes('prefecture')?'1.6':'1.25')}
  const outline=map.locator('.white-boundary-city[data-code="26100"]');assert.equal(await outline.count(),1);}
  assert.equal(await north.getAttribute('fill'),'#b4cbb9');
  if(!process.env.BASELINE){
   const color=await map.locator('.white-ward-boundaries path').evaluateAll(a=>a.filter(p=>!p.matches(':focus-visible')).map(p=>getComputedStyle(p).stroke));
   assert(color.length>0&&color.every(c=>c==='rgb(132, 152, 169)'));
   assert.equal(await map.locator('.white-boundary-city[data-code="26100"]').evaluate(p=>getComputedStyle(p).stroke),'rgb(132, 152, 169)');
   assert.equal(await map.locator('.white-boundary-prefecture[data-code="26"]').evaluate(p=>getComputedStyle(p).stroke),'rgb(101, 114, 105)');
   const muni=await map.locator(':scope > g:nth-child(2) > path').first().evaluate(p=>getComputedStyle(p).stroke);
   assert.equal(muni,'rgb(115, 125, 115)');
  }
  // Find a real hit-test point in the region, then operate through the actual map handler.
  // Integer CSS-pixel point safely inside the actual hit region.
  const hit=await north.evaluate(p=>{const r=p.getBBox(),m=p.getScreenCTM();for(let y=1;y<30;y++)for(let x=1;x<30;x++){const q=new DOMPoint(r.x+r.width*x/30,r.y+r.height*y/30).matrixTransform(m),a=Math.round(q.x),b=Math.round(q.y);if([[-3,0],[3,0],[0,-3],[0,3],[0,0]].every(([dx,dy])=>document.elementFromPoint(a+dx,b+dy)===p))return {x:a,y:b}}return null});
  await page.evaluate(()=>{window.__tapLog=[];for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture','touchstart','touchend','click'])document.addEventListener(type,e=>__tapLog.push([type,e.target?.tagName,e.target?.getAttribute?.('aria-label'),e.clientX,e.clientY]),true)});
  assert(hit,'interactive ward hit target');if(mobile)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
  console.log('tap',engine,mobile,hit,JSON.stringify(await page.evaluate(()=>__tapLog)));await page.locator('#detail').waitFor({timeout:5000});assert((await page.locator('#detailBody').textContent()).includes('北区'));await page.click('#closeDetail');
  // Dark style, continuous wheel / frame sample, no added data fetch or save mutations.
  if(!process.env.BASELINE){await page.evaluate(()=>document.documentElement.dataset.theme='dark');assert.equal(await map.locator('.white-boundary-city[data-code="26100"]').evaluate(p=>getComputedStyle(p).stroke),'rgb(164, 183, 199)');
   assert.equal(await map.locator('.white-ward-boundaries path:not(:focus-visible)').first().evaluate(p=>getComputedStyle(p).stroke),'rgb(164, 183, 199)');assert.equal(await map.locator('.white-boundary-prefecture[data-code="26"]').evaluate(p=>getComputedStyle(p).stroke),'rgb(170, 181, 172)');await page.evaluate(()=>delete document.documentElement.dataset.theme);}
  const b=await map.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.evaluate(()=>{window.__frames=[];let prev;function f(t){if(prev!==undefined)__frames.push(t-prev);prev=t;if(__frames.length<60)requestAnimationFrame(f)}requestAnimationFrame(f)});
  if(mobile&&engine==='webkit'){
   const before=await map.getAttribute('viewBox');
   await page.getByRole('button',{name:'拡大',exact:true}).tap();
   await page.waitForFunction(v=>document.querySelector('.continuous-white-map').getAttribute('viewBox')!==v,before);
   for(let i=0;i<3;i++){await page.getByRole('button',{name:'縮小',exact:true}).tap();await page.waitForTimeout(60);await page.getByRole('button',{name:'拡大',exact:true}).tap();await page.waitForTimeout(60)}
  }else for(let i=0;i<12;i++){await page.mouse.wheel(0,i%2?60:-60);await page.waitForTimeout(60)}
  await page.waitForFunction(()=>window.__frames.length>=60);
  const times=await page.evaluate(()=>window.__frames.slice().sort((a,b)=>a-b));console.log(engine,mobile?'mobile':'desktop',JSON.stringify({cities:metrics.cities,prefs:metrics.prefs,municipal:metrics.municipal,frameP95:times[56],frameMax:times.at(-1)}));
  await page.getByRole('button',{name:'全国表示に戻す'}).click();await page.waitForFunction(()=>document.querySelectorAll('.white-boundary').length===0);assert.equal(await map.locator(':scope > g:first-child > path').count(),47);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),saved);assert.deepEqual(errors,[]);await ctx.close();
 }}finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
