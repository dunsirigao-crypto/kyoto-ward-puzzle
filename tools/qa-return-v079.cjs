// Isolated Chromium smoke test with synthetic records, no production storage.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','dex'),date='2026-12-15T00:00:00.000Z',key='geography-collection-v1';
const fixture={schemaVersion:1,records:Object.fromEntries(['26101','26102','26100','26201','40130'].map((c,i)=>['geo:jp:'+c+':01',{firstDiscoveredAt:date,achievements:[],favorite:i===0||i===2}])),campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.bin':'application/octet-stream','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!file.startsWith(root+path.sep)&&file!==root)throw Error('path');if(file===root)file=path.join(root,'index.html');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');// Test hooks exist only in this loopback response.
 const raw=await fs.readFile(file.endsWith('v079-app.js')&&process.env.BACK_JS?process.env.BACK_JS:file);
 res.end(file.endsWith('v079-app.js')?raw.toString().replace('progress();save();go(\'overview\');',`
 window.qa={D,state,levels,campaignKey,recordCampaignResult,openGame,frames,physGeom,physSettle,
   get bodies(){return physBodies},get moving(){return !!physRaf},get gameId(){return gameId},games,campaignNext};
 progress();save();go('overview');`):raw)}catch{res.statusCode=404;res.end('not found')}});
const wait=async(page,id)=>page.locator(id).waitFor({state:'visible',timeout:60000});


async function drag(m,engine){
 const piece=m.frameLocator('#frames iframe:not([hidden])').locator('#tray .piece').first();
 await piece.tap();
 const b=await piece.boundingBox(),y=await m.evaluate(()=>scrollY);
 const x=b.x+b.width/2,top=b.y+b.height/2;
 if(engine==='chromium'){
  const c=await m.context().newCDPSession(m);
  const input=(type,dy)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:top-dy}]});
  await input('touchStart',0);
  for(let i=1;i<=8;i++)await input('touchMove',i*12);
  await input('touchEnd',0);await c.detach();
 }else{
  // Playwright WebKit has tap but no trusted touchMove API.
  await m.mouse.move(x,top);await m.mouse.down();await m.mouse.move(x,top-96,{steps:8});await m.mouse.up();
 }
 assert.equal(await m.evaluate(()=>scrollY),y);
}
async function play(m){
 await m.tap('#menuPuzzle');await wait(m,'#home');
 await m.locator('.game-card:not(.campaign-locked) .campaign-card-main').first().tap();
 await wait(m,'#puzzleBack');
 await m.evaluate(()=>{
  window.backEvents={ends:0,clicks:0,returns:0};
  document.addEventListener('touchend',e=>{if(e.target.id==='puzzleBack')backEvents.ends++},true);
  document.addEventListener('click',()=>backEvents.clicks++,true);
  new MutationObserver(records=>{backEvents.returns+=records.length}).observe(document.querySelector('#play'),{attributes:true,attributeFilter:['hidden']});
 });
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

 const results=[];
 for(const delay of [0,100,450])for(let i=0;i<3;i++){
  const m=await open(true);await play(m);
  const b=await m.locator('#puzzleBack').boundingBox();
  await drag(m,engine);
  if(delay)await m.waitForTimeout(delay);
  await m.tap('#puzzleBack');
  if(!process.env.BACK_JS){
   // A late compatibility click must not reach a different control at these coordinates.
   await m.waitForTimeout(110);
   await m.evaluate(({x,y})=>{
    document.elementFromPoint(x,y).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:x,clientY:y}));
   },{x:b.x+b.width/2,y:b.y+b.height/2});
  }
  await m.waitForTimeout(470);
  const state=await m.evaluate(()=>({...backEvents,home:!document.querySelector('#home').hidden}));
  results.push([delay,state.home]);console.log('BACK',engine,delay,state);
  if(!process.env.BACK_JS)assert.deepEqual(state,{ends:1,clicks:0,returns:1,home:true});
  await m.context().close();
 }
 console.log('RESULT',engine,JSON.stringify(results));assert.deepEqual(errors,[]);
 if(process.env.BACK_JS)return;
 const m=await open(true);await play(m);
 const back=m.locator('#puzzleBack');
 // Cancelled tap, moved finger and pinch must not navigate.
 await m.evaluate(()=>{
  const b=document.querySelector('#puzzleBack'),r=b.getBoundingClientRect();
  const p={clientX:r.x+5,clientY:r.y+5,identifier:9};
  function emit(type,touches){const e=new Event(type,{bubbles:true,cancelable:true});Object.assign(e,{touches,changedTouches:[p]});b.dispatchEvent(e)}
  for(const [type,ts] of [['touchcancel',[]],['touchmove',[{...p,clientX:p.clientX+20}]],['touchstart',[p,{...p,identifier:10}]]]){
   emit('touchstart',[p]);emit(type,ts);emit('touchend',[]);
   if(document.querySelector('#play').hidden)throw Error(type);
  }
 });
 await back.tap();await wait(m,'#home');
 if(!await m.isVisible('#gameSort'))await m.click('#homeFilterToggle');
 await m.selectOption('#gameSort','added');await m.fill('#homeQuery','市');
 if(await m.isVisible('#homeFilterToggle'))await m.click('#homeFilterToggle');
 const card=m.locator('.game-card:not(.campaign-locked) .campaign-card-main:visible').last();
 await card.evaluate(b=>b.scrollIntoView({block:'center'}));
 const snapshot=()=>m.evaluate(()=>[scrollY,...['homeQuery','gameSort','homeRegion','homeLevel'].map(i=>document.getElementById(i).value)]);
 const start=await snapshot();assert(start[0]>0,'scroll setup');
 const id=await card.evaluate(b=>b.closest('[data-game]').dataset.game);
 const center=async(page,id)=>{const v=await page.evaluate(id=>{const e=[...document.querySelectorAll('#games [data-game]')].find(e=>e.dataset.game===id);const r=e.getBoundingClientRect();const max=Math.max(0,document.scrollingElement.scrollHeight-innerHeight);return {height:r.height,error:Math.abs(scrollY-Math.max(0,Math.min(max,scrollY+r.top+r.height/2-innerHeight/2)))}},id);assert(v.height>0&&v.error<=2,JSON.stringify({id,...v}))};
 await card.click();await wait(m,'#play');
 const f=m.frameLocator('#frames iframe:not([hidden])'),piece=f.locator('#tray .piece').first();
 await piece.click();await f.locator('#tray .piece.selected').waitFor();
 const saved=await m.evaluate(k=>localStorage.getItem(k),key);
 for(const method of ['Enter','Space','mouse','tap']){
  if(method==='mouse')await back.click();else if(method==='tap')await back.tap();else await back.press(method);
  await wait(m,'#home');await center(m,id);assert.deepEqual((await snapshot()).slice(1),start.slice(1));
  await card.click();await wait(m,'#play');assert.equal(await f.locator('#tray .piece.selected').count(),1);
  assert.equal(await m.evaluate(k=>localStorage.getItem(k),key),saved);
 }
 await back.click();
 // Desktop and mobile: center current game after region switch, real next bridge, clear-result list and header navigation.
 for(const mobile of [false,true]){
  const p=await open(mobile);await p.click('#menuPuzzle');
  await p.evaluate(()=>{const {state,levels,campaignKey}=qa;state.campaign.unlocks=levels.map(l=>campaignKey(l,'easy'));document.querySelector('#homeQuery').value='';document.querySelector('#homeQuery').dispatchEvent(new Event('input'));});
  const ids=await p.locator('#games .game-card:visible').evaluateAll(a=>a.map(x=>x.dataset.game));
  assert(ids.length>5);
  const openId=async id=>{await p.evaluate(id=>qa.openGame(id),id);await wait(p,'#play')};
  await openId(ids[1]);await p.selectOption('#gameSelect',ids[Math.floor(ids.length/2)]);await p.click('#puzzleBack');await center(p,ids[Math.floor(ids.length/2)]);
  await openId(ids[1]);const next=await p.evaluate(()=>{const id=qa.gameId,n=qa.campaignNext(qa.games.get(id),'easy');window.__geoCampaignNext(qa.frames.get(id).contentWindow,id,'easy');return n.id});await p.click('#puzzleBack');await center(p,next);
  await openId(ids[0]);await p.click('#playBtn');await center(p,ids[0]);
  await openId(ids.at(-1));await p.evaluate(()=>{const id=qa.gameId;window.__geoCampaignList(qa.frames.get(id).contentWindow,id)});await center(p,ids.at(-1));
  // Filter excludes the new active game. Preserve previous scroll, bounded by the current list.
  if(!await p.isVisible('#homeQuery'))await p.click('#homeFilterToggle');
  const chosen=await p.evaluate(id=>qa.games.get(id).scopeEntityId,ids[0]);
  await p.evaluate(()=>{const q=document.querySelector('#homeQuery');q.value='市';q.dispatchEvent(new Event('input'))});
  const before=await p.evaluate(()=>{scrollTo(0,260);return scrollY});
  const original=await p.evaluate(()=>[...document.querySelectorAll('#games [data-game]')].find(e=>!e.hidden&&e.getBoundingClientRect().height>0).dataset.game);
  await openId(original);await p.evaluate(()=>{const other=qa.D.games.find(g=>g.scopeEntityId.split(':')[2].length===2);qa.openGame(other.id)});
  await p.click('#puzzleBack');
  const fallback=await p.evaluate(()=>({y:scrollY,max:Math.max(0,document.scrollingElement.scrollHeight-innerHeight),query:document.querySelector('#homeQuery').value}));
  assert(Math.abs(fallback.y-Math.min(before,fallback.max))<=2,JSON.stringify({before,...fallback}));assert.equal(fallback.query,'市');
  await p.context().close();
 }
 console.log('centered return: desktop/mobile, changed region, next, list, header, hidden fallback, edges OK');
 await m.click('#homeBtn');await m.click('#menuGacha');
 await m.evaluate(()=>{const {D,state,levels,campaignKey}=qa;state.campaign.unlocks=levels.map(l=>campaignKey(l,'easy'))});
 await m.click('#capsuleDraw');const result=await m.textContent('#capsuleResult');
 await m.locator('#capsuleResult .capsule-actions button').first().click();await wait(m,'#play');
 await back.tap();await wait(m,'#gacha');assert.equal(await m.textContent('#capsuleResult'),result);
 console.log('gesture cancellation, scroll, input, state and gacha OK');
 const games=await m.evaluate(()=>qa.D.games.slice(0,10).map(g=>g.id).concat('hokkaido-prefecture'));
 for(const id of games){
  await m.evaluate(id=>qa.openGame(id),id);
  await m.waitForFunction(id=>qa.frames.get(id)?.contentDocument?.querySelector('#tray .piece'),id);
  await back.tap();await wait(m,'#gacha');
 }
 assert(await m.evaluate(()=>qa.frames.size>=11));assert.deepEqual(errors,[]);
 console.log('11 retained puzzles and Hokkaido OK');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
