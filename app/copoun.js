(function () {
  'use strict';
  if (window.__foodnatiCouponsV4) return;
  window.__foodnatiCouponsV4 = true;

  const coupons = [
    { code: 'FOOD20', title: 'SAVE', discount: 20, minOrder: 200, description: '₹20 OFF on orders ₹200 & above' },
    { code: 'FOOD50', title: 'SAVE', discount: 50, minOrder: 300, description: '₹50 OFF on orders ₹300 & above' }
  ];
  let appliedCode = null;
  let busy = false;
  let previousOverflow = '';
  let timer = null;

  // Light haptic for taps; stronger double pulse when coupon blast starts.
  // Supports the app's existing haptic helper, iOS WKWebView, Android WebView,
  // and navigator.vibrate as a last fallback.
  function haptic(kind = 'light') {
    try {
      if (typeof window.mithaiHaptic === 'function') {
        window.mithaiHaptic(kind);
        return;
      }
      const ios = window.webkit?.messageHandlers?.haptic;
      if (ios && typeof ios.postMessage === 'function') {
        ios.postMessage(kind === 'success' ? 'success' : 'light');
        return;
      }
      const android = window.Android;
      if (android && typeof android.haptic === 'function') {
        android.haptic(kind === 'success' ? 'success' : 'light');
        return;
      }
      if (android && typeof android.vibrate === 'function') {
        android.vibrate(kind === 'success' ? 45 : 20);
        return;
      }
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(kind === 'success' ? [35, 45, 55] : 15);
      }
    } catch (error) {
      console.warn('Coupon haptic unavailable:', error);
    }
  }

  const page = document.createElement('div');
  page.id = 'foodnatiCouponsPage';
  page.setAttribute('aria-hidden', 'true');
  page.innerHTML = `<div class="fc-safe"></div><header class="fc-header"><button type="button" class="fc-back" aria-label="Back"><i class="fa-solid fa-arrow-left"></i></button><h2>Coupons</h2></header><main class="fc-body"></main>`;
  const confetti = document.createElement('div');
  confetti.id = 'foodnatiCouponConfetti';
  const style = document.createElement('style');
  style.textContent = `
    #foodnatiCouponsPage{position:fixed;inset:0;z-index:2147483647;display:none;flex-direction:column;height:100dvh;background:#fff;color:#17243B;font-family:Poppins,Arial,sans-serif;box-sizing:border-box}
    #foodnatiCouponsPage.is-open{display:flex}
    #foodnatiCouponsPage .fc-safe{height:max(38px,env(safe-area-inset-top,0px));flex-shrink:0}
    #foodnatiCouponsPage .fc-header{display:flex;align-items:center;gap:12px;padding:10px 16px 15px;border-bottom:1px solid #eee}
    #foodnatiCouponsPage .fc-back{width:30px;height:34px;border:0;background:none;color:#17243B;font-size:19px}
    #foodnatiCouponsPage .fc-header h2{margin:0;font-size:17px;font-weight:600}
    #foodnatiCouponsPage .fc-body{flex:1;min-height:0;overflow:auto;padding:18px 14px;-webkit-overflow-scrolling:touch}
    #foodnatiCouponsPage .fc-ticket{position:relative;min-height:92px;margin-bottom:12px;padding:10px 13px;background:#E82B65;border-radius:9px;color:white;box-shadow:0 4px 13px rgba(232,43,101,.14);overflow:hidden;box-sizing:border-box}
    #foodnatiCouponsPage .fc-ticket:before,#foodnatiCouponsPage .fc-ticket:after{content:"";position:absolute;left:0;width:100%;height:7px;z-index:2;pointer-events:none;background:radial-gradient(circle at 5px 0,#fff 3.5px,transparent 4px) repeat-x;background-size:14px 7px}
    #foodnatiCouponsPage .fc-ticket:before{top:-1px}
    #foodnatiCouponsPage .fc-ticket:after{bottom:-1px;transform:rotate(180deg)}
    #foodnatiCouponsPage .fc-top,#foodnatiCouponsPage .fc-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px}
    #foodnatiCouponsPage .fc-label{font-size:11px;font-weight:700;letter-spacing:.9px}
    #foodnatiCouponsPage .fc-apply{padding:6px 11px;border:0;border-radius:6px;background:white;color:#E82B65;font:700 10px Poppins,Arial,sans-serif;flex-shrink:0}
    #foodnatiCouponsPage .fc-apply:disabled{opacity:.58;color:#777;cursor:not-allowed}
    #foodnatiCouponsPage .fc-apply.is-applied:disabled{opacity:1;color:#008535}
    #foodnatiCouponsPage .fc-offer{display:flex;align-items:center;gap:6px;margin-top:3px}
    #foodnatiCouponsPage .fc-save{font-size:20px;font-weight:800;line-height:1.1}
    #foodnatiCouponsPage .fc-discount{padding:2px 6px;border:1.5px solid white;border-radius:5px;font-size:18px;font-weight:800;line-height:1.1}
    #foodnatiCouponsPage .fc-bottom{margin-top:7px}
    #foodnatiCouponsPage .fc-rupee{font-family:Arial,sans-serif!important;font-weight:400!important}
    #foodnatiCouponsPage .fc-description{margin:0;font-size:9px;line-height:1.4}
    #foodnatiCouponsPage .fc-code{flex-shrink:0;padding:4px 7px;border:1px dashed #fff;border-radius:5px;font-size:9px;font-weight:700;letter-spacing:.4px}
    #foodnatiCouponsPage .fc-status{margin:6px 0 0;font-size:10px;opacity:.95}
    #foodnatiCouponsPage .fc-empty{text-align:center;margin-top:30vh;color:#999;font-size:13px}
    #foodnatiCouponConfetti{position:fixed;inset:0;z-index:2147483647;display:none;pointer-events:none;overflow:hidden}
    #foodnatiCouponConfetti.is-active{display:block}
    #foodnatiCouponConfetti .fc-ribbon{position:absolute;left:var(--sx);top:var(--sy);width:var(--w);height:var(--h);background:var(--color);border-radius:2px;opacity:0;animation:fcRibbonBlast var(--duration) cubic-bezier(.16,.7,.35,1) var(--delay) forwards}
    @keyframes fcRibbonBlast{0%{opacity:1;transform:translate3d(0,0,0) rotate(0)}35%{opacity:1}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(var(--rotate))}}
    @media(prefers-reduced-motion:reduce){#foodnatiCouponConfetti .fc-ribbon{display:none}}
    @media(max-width:360px){#foodnatiCouponsPage .fc-ticket{min-height:88px;padding:9px 11px}#foodnatiCouponsPage .fc-save{font-size:18px}#foodnatiCouponsPage .fc-discount{font-size:17px}}
  `;
  document.head.appendChild(style);

  function subtotal() {
    const value = window.foodnatiCheckoutSubtotal;
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  function syncApplied() {
    const selected = window.foodnatiAppliedCoupon;
    appliedCode = selected && coupons.some(c => c.code === selected.code) ? selected.code : null;
  }
  function render() {
    syncApplied();
    const body = page.querySelector('.fc-body');
    const total = subtotal();
    body.innerHTML = coupons.length ? coupons.map((c, i) => {
      const active = appliedCode === c.code;
      const eligible = total !== null && total >= c.minOrder;
      const shortfall = total === null ? 'Waiting for cart total' : `Add <span class="fc-rupee">₹</span>${Math.max(0,c.minOrder-total).toFixed(2).replace(/\.00$/,'')} more to unlock`;
      return `<article class="fc-ticket"><div class="fc-top"><span class="fc-label">COUPON</span><button type="button" class="fc-apply ${active?'is-applied':''}" data-index="${i}" ${active||!eligible?'disabled':''}>${active?'APPLIED':'APPLY'}</button></div><div class="fc-offer"><span class="fc-save">SAVE</span><span class="fc-discount"><span class="fc-rupee">₹</span>${c.discount}</span></div><div class="fc-bottom"><p class="fc-description">${String(c.description ?? '').replace(/₹/g, '<span class="fc-rupee">₹</span>')}</p><span class="fc-code">${c.code}</span></div>${!active&&!eligible?`<p class="fc-status">${shortfall}</p>`:''}</article>`;
    }).join('') : '<div class="fc-empty">No coupons available</div>';
  }
  function open() {
    if (page.classList.contains('is-open')) return;
    haptic('light');
    previousOverflow = document.body.style.overflow;
    render();
    page.classList.add('is-open');
    page.setAttribute('aria-hidden','false');
    document.body.style.overflow = 'hidden';
  }
  function close() {
    if (busy || !page.classList.contains('is-open')) return;
    haptic('light');
    page.classList.remove('is-open');
    page.setAttribute('aria-hidden','true');
    document.body.style.overflow = previousOverflow;
  }
  function blast() {
    confetti.replaceChildren();
    const colors = ['#E82B65','#FFD700','#00C853','#29B6F6','#AB47BC','#FF7043','#FFEB3B'];
    const w = window.innerWidth, h = window.innerHeight;
    for(let i=0;i<120;i++){
      const el=document.createElement('span');el.className='fc-ribbon';
      const left=i<60, travel=w*(.3+Math.random()*.8);
      const vars={'--sx':(left?-10:w+10)+'px','--sy':h*(.15+Math.random()*.7)+'px','--dx':(left?travel:-travel)+'px','--dy':(-200+Math.random()*400)+'px','--rotate':(360+Math.random()*1080)+'deg','--color':colors[i%colors.length],'--duration':(1.1+Math.random()*1.1)+'s','--delay':Math.random()*.25+'s','--w':(5+Math.random()*5)+'px','--h':(9+Math.random()*12)+'px'};
      Object.entries(vars).forEach(([k,v])=>el.style.setProperty(k,v));
      confetti.appendChild(el);
    }
    confetti.classList.add('is-active');
  }
  function apply(c) {
    if(busy || appliedCode===c.code) return;
    const total=subtotal();
    if(total===null || total<c.minOrder){render();return;}
    busy=true;
    haptic('success'); // One success vibration as the ribbons blast.
    window.foodnatiAppliedCoupon = {code:c.code,discount:c.discount,minOrder:c.minOrder};
    appliedCode=c.code;
    window.dispatchEvent(new CustomEvent('foodnati:coupon-selected',{detail:{...window.foodnatiAppliedCoupon}}));
    render();blast();
    clearTimeout(timer);
    timer=setTimeout(()=>{
      confetti.classList.remove('is-active');
      confetti.replaceChildren();
      busy=false;
      page.classList.remove('is-open');
      page.setAttribute('aria-hidden','true');
      document.body.style.overflow = previousOverflow;
    },2000);
  }
  function init(){
    document.body.append(page,confetti);
    page.querySelector('.fc-back').addEventListener('click',close);
    page.querySelector('.fc-body').addEventListener('click',e=>{
      const btn=e.target.closest('.fc-apply');if(!btn || btn.disabled)return;
      const c=coupons[Number(btn.dataset.index)];if(c)apply(c);
    });
    document.addEventListener('click',e=>{if(e.target.closest('#foodnatiCouponsBtn')){e.preventDefault();open();}});
    window.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
    window.addEventListener('foodnati:checkout-subtotal-changed',render);
    window.addEventListener('foodnati:coupon-cleared',render);
    window.foodnatiCoupons={open,close,refresh:render,setCoupons(items){coupons.splice(0,coupons.length,...(Array.isArray(items)?items.filter(x=>x&&x.code):[]));render();}};
    render();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
