// Isolated experiment. Usage: node tools/outline-lab.cjs /tmp/outline.html
// Only local files are used; no production storage, network or menu integration.
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
async function build(){
 const root=path.join(__dirname,'../dex'),read=p=>fs.readFile(path.join(root,p));
 const js=String(await read('v078-app.js'));
 const code=js.slice(js.indexOf('async function loadBase()'),js.indexOf('const $=id=>document'));
 const data=await new Function('fetch','return (async()=>{'+code+'\nreturn merged})()')(async p=>new Response(await read(p)));
 const names=new Map(data.entities.map(e=>[e.id.split(':')[2],e.names[0].text]));
 const rows=[];
 for(let i=0;i<5;i++)for(const {code,d,b} of JSON.parse(await read('expansion-data/white-municipal-v072-'+i+'.json')).rows){
  assert(names.has(code)&&names.has(code.slice(0,2)));
  rows.push({code,d,b,name:names.get(code.slice(0,2))+' '+names.get(code)});
 }
 assert.equal(rows.length,1741);
 return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>輪郭を重ねる｜地理遊び・実験</title>
<style>
body{background:#f6f2e8;color:#273934;font:16px/1.65 "Murecho",sans-serif;margin:4vh auto;max-width:850px;padding:0 5%}
h1{font-weight:500;letter-spacing:.12em;margin:.15em 0 .6em}small{letter-spacing:.1em}
section{display:flex;gap:.6em;flex-wrap:wrap}label{flex:1;min-width:14em;font-weight:bold}label:first-child{color:#146562}label+label{color:#9b4328}
select,button{font:inherit;background:transparent;border:1px solid #78867b;color:inherit;border-radius:8px;padding:.4em}select{width:100%}
svg{width:100%;background:#fffdf7;border-radius:18px;margin:1em 0;touch-action:none;cursor:grab;display:block}
path{fill-opacity:.42;stroke-width:1.5;vector-effect:non-scaling-stroke;fill-rule:evenodd}
footer{margin-top:1.2em;font-size:13px}a{color:inherit}
</style><small>地理遊び　／　独立試作</small><h1>輪郭を重ねる</h1>
<section><label>青緑　基準<select id="a"></select></label><label>朱色　動かす土地<select id="b"></select></label></section>
<svg tabindex="0" aria-label="朱色の土地をドラッグまたは矢印キーで移動" viewBox="0 0 720 450"><path fill="#298984" stroke="#15645f"/><path fill="#e07b50" stroke="#a94926"/></svg>
<section><button id="pick">ふたつの土地を引く</button><button id="reset">中央に戻す</button></section>
<p>朱色の土地はドラッグや矢印キーで動かせます。両方の輪郭に同じ縮尺を使い、元の図の向きを保って重ねます。</p>
<footer>2026年版の市区町村白地図を加工。球面ランベルト正積方位図法。簡略化した輪郭のため、厳密な距離や面積の計測には使えません。<br>出典　<a href="https://github.com/ricewin/simplify-japan-geojson/tree/58c561b557eab3a08ee7aa17b6837bcd789cdf43">ricewin / simplify-japan-geojson</a>（<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>）</footer>
<script>
const rows=${JSON.stringify(rows).replaceAll('<','\\\\u003c')};
const [a,b]=document.querySelectorAll('select'),svg=document.querySelector('svg'),paths=svg.querySelectorAll('path');
for(const el of [a,b])for(const row of rows)el.add(new Option(row.name,row.code));
a.value='26100';b.value='23100';
let x=0,y=0,drag;
function move(){paths[1].style.transform='translate('+x+'px,'+y+'px) '+paths[1].dataset.base}
function draw(){
 const pair=[rows[a.selectedIndex],rows[b.selectedIndex]];
 const scale=Math.min(...pair.map(({b})=>Math.min(640/(b[2]-b[0]),384/(b[3]-b[1]))));
 pair.forEach(({d,b},i)=>{
  const p=paths[i];p.setAttribute('d',d);
  p.dataset.base='translate(360px,225px) scale('+scale+') translate('+(-(b[0]+b[2])/2)+'px,'+(-(b[1]+b[3])/2)+'px)';
  p.style.transform=p.dataset.base;
 });
 x=y=0;drag=null;
}
const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
svg.onpointerdown=e=>{if(!e.isPrimary)return;svg.setPointerCapture(e.pointerId);drag=point(e)};
svg.onpointermove=e=>{if(!drag||!e.isPrimary)return;const p=point(e);x+=p.x-drag.x;y+=p.y-drag.y;drag=p;move()};
svg.onlostpointercapture=()=>drag=null;
svg.onkeydown=e=>{const d={ArrowUp:[0,-5],ArrowDown:[0,5],ArrowLeft:[-5,0],ArrowRight:[5,0]}[e.key];if(d){e.preventDefault();x+=d[0];y+=d[1];move()}};
document.querySelector('#pick').onclick=()=>{a.selectedIndex=Math.floor(Math.random()*rows.length);b.selectedIndex=(a.selectedIndex+1+Math.floor(Math.random()*(rows.length-1)))%rows.length;draw()};
a.onchange=b.onchange=document.querySelector('#reset').onclick=draw;draw();
</script></html>`;
}
module.exports=build;
if(require.main===module)build().then(s=>fs.writeFile(process.argv[2],s,{flag:'wx'}));
