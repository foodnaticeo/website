/* FOODNATI — YOUR ORDERS: FULL JS, ISOLATED LOADER */
(function () {
 'use strict';
 function init() {
  const trigger=document.getElementById('mithaiPastOrdersBtn');
  if(!trigger || trigger.dataset.fpoReady==='1')return;
  trigger.dataset.fpoReady='1';
  const style=document.createElement('style');
  style.textContent=`
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;900&display=swap');
#foodnatiYourOrdersPage{position:fixed;inset:0;z-index:2147483000;background:#fff;color:#17243b;display:none;flex-direction:column;font-family:'DM Sans',Arial,sans-serif;overflow:hidden}
#foodnatiYourOrdersPage.is-open{display:flex}#foodnatiYourOrdersPage *{box-sizing:border-box}
.fpo-topspace{height:calc(44px + env(safe-area-inset-top,0px));flex-shrink:0}
${/Android/i.test(navigator.userAgent) ? "#foodnatiYourOrdersPage .fpo-topspace{height:15px!important;}#foodnatiYourOrdersPage .fpo-header{padding-top:16px!important;padding-bottom:14px!important;}" : ""}
.fpo-header{display:flex;align-items:center;gap:14px;padding:12px 18px 18px;border-bottom:1px solid #f0f0f2;flex-shrink:0}
.fpo-back{border:0;background:transparent;color:#17243b;font-size:20px;width:36px;height:38px;display:grid;place-items:center;cursor:pointer}
.fpo-heading{font-size:18px;font-weight:600;margin:0}.fpo-body{flex:1;min-height:0;overflow:auto;padding:14px;background:#fff}
.fpo-order-card{border:1px solid #e9eaf0;border-radius:15px;margin-bottom:12px;overflow:hidden;background:#fff;font-size:12px}
.fpo-restaurant{display:flex;gap:11px;align-items:center;padding:14px}.fpo-restaurant-image{width:49px;height:49px;border-radius:9px;object-fit:cover;flex-shrink:0;background:#f5f5f5}
.fpo-image-fallback{display:grid;place-items:center;color:#c0c4cc;font-size:18px}.fpo-restaurant-info{flex:1;min-width:0}
.fpo-restaurant-name{font-size:14px;font-weight:500;line-height:1.4}.fpo-restaurant-location{font-size:11px;color:#858b98;margin-top:3px}
.fpo-items{padding:12px 14px;border-top:1px solid #f0f0f2}.fpo-item{display:flex;align-items:flex-start;gap:8px;font-size:12px;font-weight:600;line-height:1.7;margin-bottom:4px}
.fpo-veg-icon{width:13px;height:13px;border:1.5px solid #35ae59;border-radius:3px;display:inline-grid;place-items:center;flex-shrink:0;margin-top:4px}
.fpo-veg-icon:after{content:'';width:6px;height:6px;border-radius:50%;background:#35ae59}.fpo-veg-icon.nonveg{border-color:#d84c46}.fpo-veg-icon.nonveg:after{background:#d84c46}
.fpo-veg-icon.unknown{border-color:#b7bac0}.fpo-veg-icon.unknown:after{background:#b7bac0}
.fpo-order-summary{margin:0 14px;padding:11px 0 13px;border-top:1px dashed #e6e7eb;display:flex;align-items:center;justify-content:space-between;gap:10px}
.fpo-order-date{font-size:10px;color:#858b98;line-height:1.7}.fpo-order-status{font-size:11px;color:#6d7583;text-transform:capitalize}.fpo-order-total{display:inline-flex;align-items:center;flex-shrink:0;width:fit-content;background:#FFE500;color:#000;font-family:'DM Sans',Arial,sans-serif;font-size:14px;font-weight:700;line-height:1.2;padding:3px 10px 3px 6px;border-radius:3px 0 0 3px;white-space:nowrap;clip-path:polygon(0 0,100% 0,calc(100% - 5px) 12.5%,100% 25%,calc(100% - 5px) 37.5%,100% 50%,calc(100% - 5px) 62.5%,100% 75%,calc(100% - 5px) 87.5%,100% 100%,0 100%)}.fpo-order-currency{font-family:Arial,sans-serif;font-size:inherit;font-weight:inherit;margin-right:2px}
.fpo-rating{border-top:1px solid #f0f0f2;padding:11px 14px;display:flex;align-items:center;gap:11px}.fpo-rate-label{font-size:12px;font-weight:500}.fpo-stars{display:flex;gap:12px}.fpo-star{border:0;background:transparent;padding:0;font-size:18px;color:#a0a5b1;cursor:pointer}.fpo-star.selected{color:#f04489}
.fpo-empty{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:translateY(-18px);gap:12px;text-align:center;color:#9198a4;font-size:14px;font-weight:500}.fpo-empty-image{width:180px;max-width:65vw;height:180px;object-fit:contain;display:block}.fpo-empty-image-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center}.fpo-empty-image-wrap::after{content:"";position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:112px;border-bottom:2px dashed #dedee3;pointer-events:none}.fpo-error{text-align:center;padding:35px 12px;font-size:12px;color:#d92d45}
/* Unique loader classes: never conflict with app menu styles */
.fpo-menu-loading-overlay{position:absolute;inset:0;background:#fff;z-index:30;display:flex;align-items:center;justify-content:center}
.fpo-menu-loading-overlay[hidden]{display:none!important}.fpo-menu-loading-wrapper{position:relative;width:85px;height:110px;transform:rotate(-12deg);flex-shrink:0}
.fpo-menu-loading-paper{position:absolute;inset:0;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.12)}
.fpo-menu-loading-heading{height:24px;background:#f2f2f2;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1px}
.fpo-menu-loading-heading strong{font-size:7px;font-weight:900;color:#111}.fpo-menu-loading-heading small{font-size:4px;color:#777;letter-spacing:.5px}
.fpo-menu-loading-row{height:28px;padding:2px 4px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #eee}
.fpo-menu-loading-row h4{font-size:5px;color:#222;margin:0 0 3px}.fpo-menu-loading-line{width:25px;height:2px;background:#e5e5e5;border-radius:3px;margin-bottom:2px}.fpo-menu-loading-line.short{width:16px}
.fpo-menu-loading-food{width:21px;height:21px;border-radius:50%;object-fit:cover;display:block}
.fpo-menu-loading-border{position:absolute;inset:-3px;width:calc(100% + 6px);height:calc(100% + 6px);pointer-events:none;z-index:5;overflow:visible}
.fpo-menu-loading-border rect{fill:none;stroke:#f52c9a;stroke-width:3.5;stroke-linecap:round;stroke-dasharray:40 150 40 150;animation:fpoMenuBorderTravel .7s linear infinite}
@keyframes fpoMenuBorderTravel{from{stroke-dashoffset:0}to{stroke-dashoffset:-380}}
@media(prefers-reduced-motion:reduce){.fpo-menu-loading-border rect{animation:none}}
/* Image on the top-right corner of each order card */
#foodnatiYourOrdersPage .fpo-order-card{position:relative}
#foodnatiYourOrdersPage .fpo-order-corner-image{position:absolute;top:-4px;right:-4px;width:52px;height:52px;object-fit:contain;display:block;pointer-events:none;z-index:1}
#foodnatiYourOrdersPage .fpo-restaurant{padding-right:60px}
`;
  document.head.appendChild(style);
  const page=document.createElement('section');page.id='foodnatiYourOrdersPage';page.setAttribute('aria-label','Your Orders');
  page.innerHTML=`<div class="fpo-topspace"></div><header class="fpo-header"><button class="fpo-back" id="fpoBack" type="button" aria-label="Back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button><h1 class="fpo-heading">Your Orders</h1></header><main class="fpo-body"></main><div class="fpo-menu-loading-overlay" id="fpoMenuLoadingOverlay" hidden aria-label="Loading orders" role="status"><div class="fpo-menu-loading-wrapper"><div class="fpo-menu-loading-paper"><div class="fpo-menu-loading-heading"><strong>RESTAURANT</strong><small>MENU</small></div>${['Breakfast','Main','Salads'].map((label,i)=>`<div class="fpo-menu-loading-row"><div><h4>${label}</h4><div class="fpo-menu-loading-line"></div><div class="fpo-menu-loading-line short"></div><div class="fpo-menu-loading-line"></div></div><img class="fpo-menu-loading-food" alt="" src="${['https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=100','https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=100','https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=100'][i]}"></div>`).join('')}</div><svg class="fpo-menu-loading-border" viewBox="0 0 91 116" preserveAspectRatio="none" aria-hidden="true"><rect x="2" y="2" width="87" height="112" rx="10" pathLength="380"/></svg></div></div>`;
  document.body.appendChild(page);
  const body=page.querySelector('.fpo-body'),overlay=page.querySelector('#fpoMenuLoadingOverlay');
  let oldOverflow='',requestToken=0,openState=false;
  const cache=new Map();
  const cards=new Map(); let poll=null,loading=false,queued=false;
  const keyOf=o=>String(o.order_id??o.id);
  const statusOf=o=>String(o.order_status||o.status||'Placed');
  const restaurantImages=new Map();
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const parse=(v,f)=>{if(v&&typeof v==='object')return v;try{return JSON.parse(v)}catch{return f}};
  const itemsOf=o=>{const x=parse(o.items,[]);return Array.isArray(x)?x:[]};
  const haptic=()=>{try{window.webkit?.messageHandlers?.haptic?.postMessage('light')}catch(_){}};
  function showLoading(yes){overlay.hidden=!yes;body.style.visibility=yes?'hidden':'visible';}
  function cityOf(o){const loc=parse(o.delivery_location,{});let city=loc.city||o.city||'';if(!city&&loc.address){const parts=String(loc.address).split(',').map(x=>x.trim()).filter(Boolean);city=parts.length>1?parts[parts.length-2]:'';}return String(city).trim().split(/\s+/).slice(0,2).join(' ');}
  function vegState(v){const s=String(v??'').trim().toLowerCase();if(['no','false','0','nonveg','non-veg','non vegetarian','non-vegetarian'].includes(s))return 'nonveg';if(['yes','true','1','veg','vegetarian'].includes(s))return 'veg';return 'unknown'}
function fodHistoryTime(order,stage){
  let history=order?.order_status_history;
  if(typeof history==='string'){try{history=JSON.parse(history)}catch{history=[]}}
  if(!Array.isArray(history))return undefined;
  const aliases={placed:['placed','order_placed'],delivered:['delivered','order_delivered'],cancelled:['cancelled','canceled','order_cancelled','order_canceled']};
  let latest=-Infinity,result;
  for(const entry of history){const status=String(entry?.status||'').trim().toLowerCase().replace(/[\s-]+/g,'_');const t=entry?.time;const ms=t?Date.parse(t):NaN;if(aliases[stage]?.includes(status)&&Number.isFinite(ms)&&ms>=latest){latest=ms;result=t;}}
  return result;
}
  function dateOf(v){if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'})}
  function orderDateLabel(o){
    const status=statusOf(o).trim().toLowerCase().replace(/[\s-]+/g,'_');
    const delivered=['delivered','order_delivered'].includes(status);
    const cancelled=['cancelled','canceled','order_cancelled','order_canceled'].includes(status)||String(o.restaurant_accept_status||'').toLowerCase()==='declined';
    const label=delivered?'Delivered':cancelled?'Cancelled':'Order placed';
    const date=dateOf(delivered?(fodHistoryTime(o,"delivered")??o.delivered_at):cancelled?(fodHistoryTime(o,"cancelled")??o.cancelled_at??o.canceled_at):(fodHistoryTime(o,"placed")??o.created_at??o.placed_at??o.order_date));
    return date?label+' on '+date:label+(delivered||cancelled?' · Time unavailable':'');
  }

  function imageUrl(value,depth=0){
    if(!value||depth>8)return '';
    if(typeof value==='string'){
      const s=value.trim();
      if(/^https?:\/\//i.test(s))return s;
      if(s.startsWith('//'))return 'https:'+s;
      try{return imageUrl(JSON.parse(s),depth+1)}catch{return ''}
    }
    if(Array.isArray(value)){for(const v of value){const url=imageUrl(v,depth+1);if(url)return url;}return '';}
    if(typeof value==='object'){
      for(const key of ['url','image_url','publicUrl','public_url','src','restaurant_image','image','image1','images','logo','path']){const url=imageUrl(value[key],depth+1);if(url)return url;}
      for(const [key,v] of Object.entries(value)){if(!/image|photo|logo|url|src/i.test(key))continue;const url=imageUrl(v,depth+1);if(url)return url;}
    }
    return '';
  }
  const restaurantIdOf=o=>String(parse(o.restaurant_details,{})?.restaurant_id??o.restaurant_id??itemsOf(o)[0]?.restaurant_id??'').trim();
  const restaurantNameOf=o=>String(parse(o.restaurant_details,{})?.restaurant_name||o.restaurant_name||itemsOf(o)[0]?.restaurant_name||'').trim();
  async function loadProducts(orders,client){cache.clear();const ids=[...new Set(orders.flatMap(o=>itemsOf(o).map(i=>i.product_id).filter(x=>x!==null&&x!==undefined&&String(x).trim()!=='')))];if(!ids.length)return;
    for(let i=0;i<ids.length;i+=150){const {data,error}=await client.from('foodnati').select('id,image1,veg_or_nonveg').in('id',ids.slice(i,i+150));if(error){console.warn('Foodnati product images:',error.message);return;}for(const p of data||[])cache.set(String(p.id),p)}
  }
  // Restaurant thumbnails from patnersfoodnati.restaurant_image.
  async function loadRestaurantImages(orders,client){
    restaurantImages.clear();
    const ids=[...new Set(orders.map(restaurantIdOf).filter(Boolean))];
    const names=[...new Set(orders.map(restaurantNameOf).filter(Boolean))];
    function store(rows){for(const r of rows||[]){const url=imageUrl(r.restaurant_image);if(!url)continue;if(r.restaurant_id!=null)restaurantImages.set('id:'+String(r.restaurant_id),url);if(r.restaurant_name)restaurantImages.set('name:'+String(r.restaurant_name).trim().toLowerCase(),url);}}
    for(const [column,values] of [['restaurant_id',ids],['restaurant_name',names]]){
      for(let i=0;i<values.length;i+=100){try{const {data,error}=await client.from('patnersfoodnati').select('restaurant_id,restaurant_name,restaurant_image').in(column,values.slice(i,i+100));if(error)throw error;store(data);}catch(error){console.warn('Foodnati restaurant images:',error.message);}}
    }
  }
  // Restaurant-only rating; uses the same rating.restaurant JSONB object as Order Details.
  const restaurantStars=o=>{const r=parse(o.rating,{});const n=Number(r?.restaurant?.stars??0);return Number.isInteger(n)&&n>=1&&n<=5?n:0};
  function paintRestaurantStars(card,value,locked){
    const rateLabel=card.querySelector('.fpo-rate-label');
    if(rateLabel)rateLabel.hidden=!!value;
    card.querySelectorAll('.fpo-star').forEach(b=>{
      const selected=Number(b.dataset.rating)<=value;
      b.classList.toggle('selected',selected);
      if(b.classList.contains('selected')!==selected || !b.querySelector('i') || b.querySelector('i').classList.contains('fa-solid')!==selected)b.innerHTML=selected?'<i class="fa-solid fa-star"></i>':'<i class="fa-regular fa-star"></i>';
      b.disabled=locked;
      b.setAttribute('aria-pressed',String(Number(b.dataset.rating)===value));
    });
  }
  async function saveRestaurantRating(order,card,value){
    if(card.dataset.ratingSaving==='1'||restaurantStars(order))return;
    const client=window.mithaiSupabase;
    if(!client||order.id==null){console.warn('Foodnati restaurant rating: client or order ID missing');return;}
    card.dataset.ratingSaving='1';haptic();paintRestaurantStars(card,value,true);
    try{
      const {data:latest,error:readError}=await client.from('foodnati_orders').select('id,order_status,rating').eq('id',order.id).maybeSingle();
      if(readError||!latest)throw readError||Error('Order unavailable');
      if(!['delivered','order_delivered'].includes(String(latest.order_status||'').trim().toLowerCase()))throw Error('Order not delivered');
      if(restaurantStars(latest)){
        order.rating=latest.rating;
        paintRestaurantStars(card,restaurantStars(order),true);
        return;
      }
      const rating={...parse(latest.rating,{})};
      rating.restaurant={name:String(parse(order.restaurant_details,{}).restaurant_name||order.restaurant_name||itemsOf(order)[0]?.restaurant_name||'Restaurant'),stars:value};
      rating.rated_at=new Date().toISOString();
      const {data:saved,error:writeError}=await client.from('foodnati_orders').update({rating}).eq('id',order.id).in('order_status',['delivered','order_delivered']).select('rating');
      if(writeError||!saved?.length)throw writeError||Error('Could not save rating');
      order.rating=saved[0].rating;
      paintRestaurantStars(card,restaurantStars(order),true);
    }catch(err){console.warn('Foodnati restaurant rating:',err);paintRestaurantStars(card,restaurantStars(order),!!restaurantStars(order));}
    finally{delete card.dataset.ratingSaving;}
  }
  function render(orders){if(!orders.length){cards.clear();if(body.querySelector('.fpo-empty'))return;body.innerHTML='<div class="fpo-empty"><div class="fpo-empty-image-wrap"><img class="fpo-empty-image" src="mithai-local://images/noorders.webp" alt=""></div><div>No orders</div></div>';return}
    body.querySelectorAll('.fpo-empty,.fpo-error').forEach(n=>n.remove());
    const wanted=new Set(orders.map(keyOf));
    for(const [key,entry] of cards){if(!wanted.has(key)&&entry.card.dataset.ratingSaving!=='1'){entry.card.remove();cards.delete(key);}}
    let position=body.firstElementChild;
    for(const incoming of orders){const key=keyOf(incoming),entry=cards.get(key);const o=entry?entry.order:incoming;
      if(entry){const previous=statusOf(o);const savedRating=o.rating;Object.assign(o,incoming);if(entry.card.dataset.ratingSaving==='1')o.rating=savedRating;
        const node=entry.card.querySelector('.fpo-order-status');const status=statusOf(o);node.textContent=status;
        const dateNode=entry.card.querySelector('.fpo-order-date');const dateLabel=orderDateLabel(o);if(dateNode.textContent!==dateLabel)dateNode.textContent=dateLabel;
        if(previous!==status&&!matchMedia('(prefers-reduced-motion: reduce)').matches)node.animate([{transform:'translateY(4px)',opacity:.65},{transform:'translateY(0)',opacity:1}],{duration:220,easing:'ease-out'});
        const delivered=/^(delivered|order_delivered)$/i.test(status.trim());let area=entry.card.querySelector('.fpo-rating');
        if(delivered&&!area){area=document.createElement('div');area.className='fpo-rating';area.innerHTML=`<span class="fpo-rate-label">Rate</span><div class="fpo-stars">${[1,2,3,4,5].map(n=>`<button type="button" class="fpo-star" data-rating="${n}" aria-label="Rate ${n} stars"><i class="fa-regular fa-star"></i></button>`).join('')}</div>`;entry.card.append(area);area.querySelectorAll('.fpo-star').forEach(btn=>btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();saveRestaurantRating(o,entry.card,Number(btn.dataset.rating));}));area.addEventListener('click',e=>e.stopPropagation());area.addEventListener('keydown',e=>e.stopPropagation());}
        if(!delivered&&area)area.remove();if(entry.card.dataset.ratingSaving!=='1')paintRestaurantStars(entry.card,restaurantStars(o),!!restaurantStars(o));
        const amount=Number(parse(o.bill_details,{}).final_total??o.total_amount??0);const total=entry.card.querySelector('.fpo-order-total');const formatted=(Number.isFinite(amount)?amount:0).toFixed(0);if(total.lastChild?.nodeValue!==formatted)total.lastChild.nodeValue=formatted;
        if(entry.card!==position)body.insertBefore(entry.card,position);position=entry.card.nextElementSibling;continue;
      }
      const rest=parse(o.restaurant_details,{}),items=itemsOf(o),bill=parse(o.bill_details,{});const name=rest.restaurant_name||o.restaurant_name||items[0]?.restaurant_name||'Restaurant';
      const img=restaurantImages.get('id:'+restaurantIdOf(o))||restaurantImages.get('name:'+String(name).trim().toLowerCase())||imageUrl(rest.restaurant_image)||imageUrl(rest.restaurant_logo)||imageUrl(o.restaurant_image)||'';
      const amount=Number(bill.final_total??o.total_amount??0),total=Number.isFinite(amount)?amount:0;
      const status=String(o.order_status||o.status||'Placed'),delivered=/^(delivered|order_delivered)$/i.test(status.trim());
      const itemHtml=items.map(it=>{const p=cache.get(String(it.product_id))||{};const veg=vegState(p.veg_or_nonveg??it.veg_or_nonveg);return `<div class="fpo-item"><span class="fpo-veg-icon ${veg==='nonveg'?'nonveg':veg==='unknown'?'unknown':''}"></span><span>${safe(it.quantity??1)} x ${safe(it.product_name||it.food_name||it.name||'Food item')}</span></div>`}).join('')||'<div class="fpo-item">Order items</div>';
      const card=document.createElement('article');card.className='fpo-order-card';
      card.innerHTML=`<div class="fpo-restaurant">${img?`<img class="fpo-restaurant-image" src="${safe(img)}" alt="Restaurant image" loading="lazy" referrerpolicy="no-referrer">`:'<div class="fpo-restaurant-image fpo-image-fallback"><i class="fa-regular fa-image"></i></div>'}<div class="fpo-restaurant-info"><div class="fpo-restaurant-name">${safe(name)}</div>${cityOf(o)?`<div class="fpo-restaurant-location">${safe(cityOf(o))}</div>`:''}</div><img class="fpo-order-corner-image" src="mithai-local://images/orderfine.png" alt="" onerror="this.style.display='none'"></div><div class="fpo-items">${itemHtml}</div><div class="fpo-order-summary"><div><div class="fpo-order-date">${safe(orderDateLabel(o))}</div><div class="fpo-order-status">${safe(status)}</div></div><div class="fpo-order-total"><span class="fpo-order-currency">₹</span>${total.toFixed(0)}</div></div>${delivered?`<div class="fpo-rating"><span class="fpo-rate-label">Rate</span><div class="fpo-stars">${[1,2,3,4,5].map(n=>`<button type="button" class="fpo-star" data-rating="${n}" aria-label="Rate ${n} stars"><i class="fa-regular fa-star"></i></button>`).join('')}</div></div>`:''}`;
      const im=card.querySelector('img.fpo-restaurant-image');if(im)im.addEventListener('error',()=>{const fallback=document.createElement('div');fallback.className='fpo-restaurant-image fpo-image-fallback';fallback.innerHTML='<i class="fa-regular fa-image"></i>';im.replaceWith(fallback)});
      paintRestaurantStars(card,restaurantStars(o),!!restaurantStars(o));
      card.querySelectorAll('.fpo-star').forEach(btn=>btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();saveRestaurantRating(o,card,Number(btn.dataset.rating));}));
      // Tapping any part of the rating area must never open Order Details.
      const ratingArea=card.querySelector('.fpo-rating');
      if(ratingArea){ratingArea.addEventListener('click',e=>e.stopPropagation());ratingArea.addEventListener('keydown',e=>e.stopPropagation());}
      // Open clicked order in the separate Order Details script.
      card.style.cursor='pointer';
      card.setAttribute('role','button');
      card.setAttribute('tabindex','0');
      card.setAttribute('aria-label','View order details');
      const openDetails=()=>{
        if(typeof window.openFoodnatiOrderDetails==='function')window.openFoodnatiOrderDetails(o);
        else console.warn('Load order-details.js after orders.js');
      };
      card.addEventListener('click',e=>{if(e.target.closest('.fpo-rating'))return;openDetails()});
      card.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!e.target.closest('.fpo-rating')){e.preventDefault();openDetails()}});
      cards.set(key,{card,order:o});body.insertBefore(card,position);position=card.nextElementSibling;
    }
  }
  async function load(initial=false){if(!openState)return;if(loading){queued=true;return;}loading=true;const token=++requestToken;if(initial)showLoading(true);try{const client=window.mithaiSupabase;if(!client)throw new Error('Supabase client not initialized');
      // Display only the currently logged-in customer's orders.
      const user = typeof window.mithaiGetLoggedInUser === 'function'
        ? window.mithaiGetLoggedInUser() : null;
      const mobile = String(user?.mobile_number ?? '').replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        throw new Error('Please log in to view your orders');
      }
      const {data,error}=await client.from('foodnati_orders')
        .select('*').eq('mobile_number',mobile).order('id',{ascending:false});
      if(error)throw error;
      if(token!==requestToken||!openState)return;
      if(initial||(data||[]).some(o=>!cards.has(keyOf(o)))){await loadProducts(data||[],client);if(token!==requestToken||!openState)return;await loadRestaurantImages(data||[],client);}if(token!==requestToken||!openState)return;render(data||[]);
    }catch(err){if(initial&&token===requestToken&&openState){cards.clear();body.replaceChildren();const box=document.createElement('div');box.className='fpo-error';box.textContent='Orders could not be loaded: '+(err?.message||String(err));body.appendChild(box)}console.error('Foodnati orders:',err)}finally{if(token===requestToken){showLoading(false)}loading=false;if(queued&&openState){queued=false;load(!cards.size&&!body.querySelector('.fpo-empty'));}}
  }
  function open(){if(openState)return;haptic();openState=true;oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';page.classList.add('is-open');cards.clear();body.replaceChildren();load(true);poll=setInterval(()=>load(),2000)}
  function close(){haptic();openState=false;clearInterval(poll);poll=null;queued=false;requestToken++;showLoading(false);page.classList.remove('is-open');document.body.style.overflow=oldOverflow}
  // Edge swipe: same single-step action as the existing Back button.
  let fpoSwipe=null;
  page.addEventListener('touchstart',e=>{
    fpoSwipe=null;
    if(!openState||e.touches.length!==1)return;
    const t=e.touches[0],w=window.innerWidth;
    const direction=t.clientX<=24?1:t.clientX>=w-24?-1:0;
    if(!direction)return;
    fpoSwipe={x:t.clientX,y:t.clientY,id:t.identifier,direction,time:Date.now()};
  },{passive:true});
  page.addEventListener('touchmove',e=>{
    if(!fpoSwipe)return;
    if(e.touches.length!==1){fpoSwipe=null;return;}
    const t=e.touches[0],dx=(t.clientX-fpoSwipe.x)*fpoSwipe.direction,dy=Math.abs(t.clientY-fpoSwipe.y);
    if(t.identifier!==fpoSwipe.id||dy>Math.max(20,dx*.6)||dx< -12){fpoSwipe=null;return;}
    if(dx>12&&e.cancelable)e.preventDefault();
  },{passive:false});
  page.addEventListener('touchcancel',()=>{fpoSwipe=null;},{passive:true});
  page.addEventListener('touchend',e=>{
    const g=fpoSwipe;fpoSwipe=null;
    if(!g||!openState||e.touches.length)return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===g.id);
    if(!t)return;
    const dx=(t.clientX-g.x)*g.direction,dy=Math.abs(t.clientY-g.y);
    if(dx>=65&&dy<=dx*.5&&Date.now()-g.time<900){
      if(e.cancelable)e.preventDefault();
      close();
    }
  },{passive:false});
  window.addEventListener('foodnati:order-updated',()=>{if(openState)load();});
  document.addEventListener('visibilitychange',()=>{if(openState&&!document.hidden)load();});
  trigger.addEventListener('click',e=>{e.preventDefault();open()});page.querySelector('#fpoBack').addEventListener('click',close);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&openState){e.preventDefault();close()}});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
