// Read-only public Pages verification. Synthetic storage in isolated browser only.
const {chromium}=require('playwright'),fs=require('node:fs/promises'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const url='https://dunsirigao-crypto.github.io/kyoto-ward-puzzle/dex/',key='geography-collection-v1';
async function main(){
 const data=JSON.parse(await fs.readFile('dex/m03/regions.json','utf8')),manifest=JSON.parse(await fs.readFile('dex/m03/release_manifest.json','utf8'));
 const get=async p=>{const r=await fetch(new URL(p,url),{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(p+' '+r.status);return Buffer.from(await r.arrayBuffer())};
 let ready=false;for(let i=0;i<8;i++){try{const html=(await get('?v=084')).toString();if(html.includes('試作 v0.84')&&html.includes('v084-app.js')){ready=true;break}}catch(e){console.log(String(e))}await new Promise(r=>setTimeout(r,5000))}assert(ready,'public HTML v0.84 unavailable');
 const live=JSON.parse((await get('m03/regions.json')).toString());assert.deepEqual(live,data);
 for(const i of manifest.images){const b=await get('m03/'+i.local_file);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),i.sha256)}
 console.log('Live HTTP: HTML v0.84, all 36 links and 9 photo hashes matched.');
 const browser=await chromium.launch();try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const fixture={schemaVersion:1,records:{'geo:jp:24341:01':{firstDiscoveredAt:'2026-12-16T00:00:00Z',achievements:[],favorite:true}},campaign:{revision:2,clears:{},unlocks:['6|easy'],perfects:{}}};
 await ctx.addInitScript(({key,fixture})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture))},{key,fixture});
 await ctx.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());const page=await ctx.newPage(),req=[],errors=[];page.on('request',r=>req.push(r.url()));page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'?v=084');await page.locator('#overview').waitFor({timeout:60000});assert(!req.some(u=>u.includes('/m03/assets/')));
 await page.click('#menuPuzzle');await page.locator('.game-card:not(.campaign-locked) .campaign-card-main').first().click();await page.locator('#puzzleBack').click();await page.locator('#home').waitFor();
 await page.click('#dexBtn');await page.locator('#filter').selectOption('favorite');await page.locator('.tile').first().click();const wrap=page.locator('.m03-detail');await wrap.locator('img:not([hidden])').waitFor();assert.equal(await wrap.locator('a').first().getAttribute('href'),data.regions['geo:jp:24341:01'].official_url);await wrap.getByRole('button',{name:'次の写真'}).click();await wrap.locator('img:not([hidden])').waitFor();assert((await wrap.innerText()).includes(data.regions['geo:jp:24341:01'].images[1].attribution));await page.click('#closeDetail');
 await page.click('#dexLayers [data-layer="white"]');await page.locator('.continuous-white-map path').first().waitFor();await page.click('#homeBtn');await page.click('#menuGacha');await page.click('#capsuleDraw');assert((await page.locator('#capsuleResult').innerText()).trim());await page.click('#homeBtn');await page.click('#menuMarket');await page.locator('#bagCanvas').waitFor();assert.deepEqual(errors,[]);console.log('Live browser: startup zero photo requests, region detail and 2 photos/credits/official link, puzzle, white map, gacha, packing entry PASS.');await ctx.close();
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
