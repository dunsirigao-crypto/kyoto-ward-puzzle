/* M03 v0.17 — approved public trial assets only; presentation update. */
(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src || 'https://m03-preview.invalid/');
  let indexPromise;
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
  const safeLink=(text,href)=>{try{const u=new URL(href);if(!['http:','https:'].includes(u.protocol))return null;const a=node('a',text,'m03-link');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return null}};
  function load(){
    if(!indexPromise)indexPromise=fetch(new URL('regions.json',base),{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('index');return r.json()}).then(d=>{if(d.scope!=='public_trial'||d.publication_approved!==true||!d.regions)throw Error('scope');return d.regions}).catch(e=>{indexPromise=null;throw e});
    return indexPromise;
  }
  async function mount(id,body){
    if(!body||!/^geo:jp:\d{5}:01$/.test(id))return;
    body.querySelector(':scope > .m03-detail')?.remove();
    const wrap=node('section',null,'m03-detail');wrap.dataset.regionId=id;wrap.hidden=true;
    body.insertBefore(wrap,body.querySelector('h3')||null);
    let region;
    try{region=(await load())[id]}catch{wrap.remove();return}
    if(!wrap.isConnected||!region||wrap.closest('dialog')?.open===false){wrap.remove();return}
    const official=safeLink('自治体公式ホームページ ↗',region.official_url);
    if(official){const p=node('div',null,'m03-official');p.append(official);wrap.append(p)}
    const images=region.images.filter(p=>p.publication_approved===true&&/^assets\/[a-zA-Z0-9_-]+\.webp$/.test(p.file));
    if(images.length){
      wrap.append(node('h3','土地の風景','m03-heading'));
      const figure=node('figure',null,'m03-photo-card');const image=node('img');image.alt='';image.decoding='async';
      const frame=node('div',null,'m03-image-frame');const status=node('p','','m03-image-status');status.setAttribute('role','status');frame.append(image,status);
      const caption=node('figcaption');figure.append(frame);
      const controls=node('div',null,'m03-controls');const prev=node('button','前の写真');const next=node('button','次の写真');const count=node('span');count.setAttribute('aria-live','polite');
      prev.type=next.type='button';controls.append(prev,count,next);if(images.length>1)figure.append(controls);figure.append(caption);wrap.append(figure);
      let position=0,seq=0;
      function show(){
        const p=images[position];const token=++seq;image.hidden=true;image.alt=p.title;image.width=p.width;image.height=p.height;status.textContent='写真を読み込み中';status.hidden=false;caption.replaceChildren();
        caption.append(node('strong',p.title,'m03-photo-title'));
        const credit=[p.creator,p.provider,p.license].filter(Boolean).join(' · ');
        caption.append(node('p',credit,'m03-credit'));
        const details=node('details',null,'m03-photo-details');details.append(node('summary','写真の出典・利用条件'));
        const info=node('div',null,'m03-photo-info');info.append(node('p',[p.place,p.capture_date||'撮影日不詳'].filter(Boolean).join(' · ')));info.append(node('p',p.attribution));
        const links=node('div',null,'m03-links');for(const [label,url] of [['原典 ↗',p.source_url],['ライセンス ↗',p.license_url]]){const a=safeLink(label,url);if(a)links.append(a)}info.append(links);details.append(info);caption.append(details);
        count.textContent=`${position+1} / ${images.length}`;prev.disabled=position===0;next.disabled=position===images.length-1;
        image.onload=()=>{if(token!==seq||!wrap.isConnected)return;image.hidden=false;status.textContent='';status.hidden=true};
        image.onerror=()=>{if(token!==seq||!wrap.isConnected)return;image.hidden=true;status.hidden=false;status.textContent='写真を読み込めませんでした'};
        image.src=new URL(p.file,base).href;
      }
      prev.onclick=()=>{if(position>0){position--;show()}};next.onclick=()=>{if(position<images.length-1){position++;show()}};show();
    }
    wrap.hidden=false;
  }
  window.M03Detail=Object.freeze({mount});
})();
