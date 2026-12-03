/* FOODNATI — native saved addresses */
(function () {
  'use strict';
  function init() {
    const openBtn = document.getElementById('mithaiAddressesBtn');
    if (!openBtn || openBtn.dataset.addressPageReady === '1') return;
    openBtn.dataset.addressPageReady = '1';
    const css = document.createElement('style');
    css.textContent = `
      #foodnatiSavedAddressesPage{position:fixed;inset:0;z-index:2147483000;background:white;color:#17243B;display:none;flex-direction:column;font-family:'Poppins',Arial,sans-serif;overflow:hidden}
      #foodnatiSavedAddressesPage.is-open{display:flex}
      #foodnatiSavedAddressesPage *{box-sizing:border-box}
      .fsa-topspace{height:calc(44px + env(safe-area-inset-top,0px));flex-shrink:0}
      .fsa-header{display:flex;align-items:center;gap:14px;padding:12px 18px 18px;border-bottom:1px solid #f0f0f2;flex-shrink:0}
      .fsa-back{border:0;background:transparent;color:#17243B;font-size:20px;width:36px;height:38px;display:grid;place-items:center;cursor:pointer}
      .fsa-heading{font-size:18px;font-weight:600;margin:0}
      .fsa-body{position:relative;flex:1;min-height:0;overflow-y:auto;padding:20px 18px}
      .fsa-section{font-size:14px;font-weight:600;margin:0 0 14px}
      .fsa-card{display:flex;align-items:flex-start;gap:13px;padding:16px;margin:0 0 12px;border:1px solid #eceef2;border-radius:15px;background:#fff}
      .fsa-pin{width:39px;height:39px;flex-shrink:0;display:grid;place-items:center;border-radius:12px;background:#fff0f5;color:#E82B65;font-size:18px}
      .fsa-card-main{flex:1;min-width:0}
      .fsa-card-title{font-size:14px;font-weight:600;margin-bottom:6px}
      .fsa-card-address{font-size:12px;line-height:1.7;color:#7b8390;overflow-wrap:anywhere;white-space:pre-line}
      .fsa-empty{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:100%;padding:0 20px;text-align:center;font-size:14px;color:#9198A4}
      .fsa-spinner{position:absolute;top:50%;left:50%;width:27px;height:27px;margin:-13.5px;border:2.5px solid #ffe1eb;border-top-color:#E82B65;border-radius:50%;animation:fsaSpin .7s linear infinite}
      .fsa-swipe{position:relative;overflow:hidden;border-radius:15px;margin-bottom:12px;background:#e53935}.fsa-swipe .fsa-card{position:relative;margin:0;transition:transform .2s;touch-action:pan-y;cursor:pointer}.fsa-delete{position:absolute;right:0;top:0;bottom:0;width:84px;border:0;background:#e53935;color:white;font:600 12px Poppins,Arial;cursor:pointer}.fsa-swipe.revealed .fsa-card{transform:translateX(-84px)}
      @keyframes fsaSpin{to{transform:rotate(360deg)}}
    `;
    document.head.appendChild(css);
    const page = document.createElement('section');
    page.id = 'foodnatiSavedAddressesPage';
    page.setAttribute('aria-label','Saved addresses');
    page.innerHTML = `<div class="fsa-topspace"></div><header class="fsa-header"><button type="button" class="fsa-back" id="fsaBack" aria-label="Back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button><h1 class="fsa-heading">Saved addresses</h1></header><main class="fsa-body" id="fsaBody"><div id="fsaAddressList"></div></main>`;
    document.body.appendChild(page);
    const list = page.querySelector('#fsaAddressList');
    let previousOverflow = '', timer;
    const isOpen = () => page.classList.contains('is-open');
    function haptic(){try{window.webkit?.messageHandlers?.haptic?.postMessage('light')}catch(_) {}}
    function showMessage(text){list.replaceChildren();const el=document.createElement('div');el.className='fsa-empty';el.textContent=text;list.appendChild(el)}
    function render(addresses){
      list.replaceChildren();
      if(!addresses.length){showMessage('No saved addresses');return;}
      const heading=document.createElement('h2');heading.className='fsa-section';heading.textContent='Your saved addresses';list.appendChild(heading);
      addresses.forEach(item=>{
        const card=document.createElement('div');card.className='fsa-card';
        const pin=document.createElement('div');pin.className='fsa-pin';pin.innerHTML='<i class="fa-solid fa-'+({home:'house',office:'briefcase'}[String(item.recipientType||'').toLowerCase()]||'tag')+'" aria-hidden="true"></i>';
        const main=document.createElement('div');main.className='fsa-card-main';
        const title=document.createElement('div');title.className='fsa-card-title';
        const name=String(item.recipientName||'').trim(),type=String(item.recipientType||'').trim();
        title.textContent=[name,type?'('+type+')':''].filter(Boolean).join(' ')||'Saved address';
        const address=document.createElement('div');address.className='fsa-card-address';
        address.textContent=item.fullAddress||[item.doorNumber,item.buildingName,item.roomNumber?'Room '+item.roomNumber:'',item.street,item.city,item.mapAddress].filter(Boolean).join(', ');
        main.append(title,address);card.append(pin,main);
        const row=document.createElement('div');row.className='fsa-swipe';
        const del=document.createElement('button');del.type='button';del.className='fsa-delete';del.textContent='Delete';
        row.append(del,card);list.appendChild(row);
        let startX=0,startY=0,swiped=false;
        card.addEventListener('touchstart',e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY;swiped=false},{passive:true});
        card.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-startX,dy=e.changedTouches[0].clientY-startY;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)){swiped=true;list.querySelectorAll('.revealed').forEach(x=>x.classList.remove('revealed'));if(dx<0)row.classList.add('revealed');haptic();}},{passive:true});
        card.tabIndex=0;card.setAttribute('role','button');
        card.onclick=()=>{if(swiped){swiped=false;return}if(row.classList.contains('revealed')){row.classList.remove('revealed');return}haptic();sendAction('apply',item.id)};
        card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click()}else if(e.key==='Delete'){row.classList.add('revealed');del.focus()}};
        del.onclick=()=>{if(confirm('Delete this saved address?')){haptic();sendAction('delete',item.id)}};
      });
    }
    window.foodnatiReceiveSavedAddresses=function(items){
      if(!isOpen())return;
      clearTimeout(timer);
      try{if(typeof items==='string')items=JSON.parse(items);if(!Array.isArray(items))throw new Error('Invalid response');render(items.filter(x=>x&&typeof x==='object'));}catch(e){showMessage('Unable to load saved addresses');console.warn(e)}
    };
    function sendAction(action,id){
      clearTimeout(timer);
      try{if(!id)throw new Error('Missing address ID');window.webkit.messageHandlers.foodnatiSavedAddresses.postMessage({action,id});timer=setTimeout(()=>showMessage('Unable to update saved address'),5000)}catch(e){showMessage('Unable to update saved address');console.warn(e)}
    }
    window.foodnatiSavedAddressApplied=function(){close()};
    function open(){
      if(isOpen())return;haptic();previousOverflow=document.body.style.overflow;page.classList.add('is-open');document.body.style.overflow='hidden';
      list.innerHTML='<div class="fsa-spinner" role="status" aria-label="Loading"></div>';
      clearTimeout(timer);timer=setTimeout(()=>showMessage('Unable to load saved addresses'),5000);
      try{const bridge=window.webkit?.messageHandlers?.foodnatiSavedAddresses;if(!bridge)throw new Error('Native bridge missing');bridge.postMessage('get');}catch(e){clearTimeout(timer);showMessage('Unable to load saved addresses');console.warn(e)}
    }
    function close(){if(!isOpen())return;haptic();clearTimeout(timer);page.classList.remove('is-open');document.body.style.overflow=previousOverflow;}
    openBtn.addEventListener('click',e=>{e.preventDefault();open()});
    page.querySelector('#fsaBack').addEventListener('click',close);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()){e.preventDefault();close()}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
