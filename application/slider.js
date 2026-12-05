/* FOODNATI FCM RECEIVER — Android + iOS; display + order saving */
(function () {
  'use strict';
  const normalize = value => typeof value === 'string' ? value.trim() :
    (value && typeof value.token === 'string' ? value.token.trim() : '');

  function displayToken(token) {
    const div = document.getElementById('foodnatiFCMToken');
    if (div && token) div.textContent = 'FCM Token: ' + token;
  }

  function receive(value) {
    const token = normalize(value);
    if (!token) return;
    window.foodnatiFCMToken = token;
    window.foodnatiDeviceToken = token;
    displayToken(token);
    console.info('[Foodnati FCM] Device token received (length: ' + token.length + ')');
    window.dispatchEvent(new Event('foodnati:token-ready'));
  }

  // Original working website callbacks, now inside slider.js.
  window.foodnatiReceiveFCMToken = receive;
  window.onFoodnatiFCMToken = receive;
  window.onFoodnatiDeviceToken = receive;
  window.foodnatiGetFCMToken = () =>
    normalize(window.foodnatiFCMToken) || normalize(window.foodnatiDeviceToken) || null;

  window.addEventListener('foodnatiFCMToken', event => receive(event.detail));
  window.addEventListener('foodnati:fcm-token', event => receive(event.detail));

  // Native token may arrive before the HTML div is parsed.
  document.addEventListener('DOMContentLoaded', () => displayToken(window.foodnatiGetFCMToken()));
  window.addEventListener('load', () => displayToken(window.foodnatiGetFCMToken()));
  receive(window.foodnatiFCMToken || window.foodnatiDeviceToken);

  window.foodnatiFCMDebug = () => ({
    tokenReceived: !!window.foodnatiGetFCMToken(),
    tokenLength: window.foodnatiGetFCMToken()?.length || 0,
    nativeBridgeAvailable: !!(window.FoodnatiAndroid || window.Android),
    displayFound: !!document.getElementById('foodnatiFCMToken'),
    note: 'If tokenReceived is false, the native Android/iOS app must send the token into this page.'
  });
  console.info('[Foodnati FCM] Receiver ready');
})();

/* FOODNATI SLIDE TO ORDER — DIRECT SUPABASE (PILOT) */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const slider = document.getElementById('foodnatiPaySlider');
  const handle = document.getElementById('foodnatiPayHandle');
  const progress = document.getElementById('foodnatiPayProgress');
  const label = document.getElementById('foodnatiPayText');
  if (!slider || !handle || !progress || !label) return;
  if (slider.dataset.fnSliderInitialized) return;
  slider.dataset.fnSliderInitialized = '1';
  const gateStyle = document.createElement('style');
  gateStyle.textContent = '#foodnatiPaySlider[hidden], #foodnatiPayAction[hidden] { display:none !important; }';
  document.head.appendChild(gateStyle);
  const getFoodnatiFCMToken = () => window.foodnatiGetFCMToken();
  const waitForFCMToken = (timeoutMs = 2500) => new Promise(resolve => {
    const existing = getFoodnatiFCMToken();
    if (existing) return resolve(existing);
    let finished = false;
    const done = token => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.removeEventListener('foodnati:token-ready', onToken);
      resolve(token || null);
    };
    const onToken = () => done(getFoodnatiFCMToken());
    window.addEventListener('foodnati:token-ready', onToken);
    const timer = setTimeout(() => done(getFoodnatiFCMToken()), timeoutMs);
  });

  // FCM diagnostics: visible directly above the Slide to Order control.
  // Does not interrupt or falsely mark the order as failed.
  const fcmNotice = document.createElement('div');
  fcmNotice.id = 'foodnatiFCMSlideStatus';
  fcmNotice.setAttribute('role', 'status');
  fcmNotice.setAttribute('aria-live', 'polite');
  fcmNotice.style.cssText = 'display:none;box-sizing:border-box;width:100%;margin:0 0 10px;padding:10px 12px;border-radius:10px;font:500 13px/1.45 system-ui,sans-serif;overflow-wrap:anywhere;white-space:pre-wrap;';
  slider.parentNode.insertBefore(fcmNotice, slider);
  let noticeTimer;
  function showFCMStatus(message, isError = true) {
    clearTimeout(noticeTimer);
    fcmNotice.textContent = message;
    fcmNotice.style.display = 'block';
    fcmNotice.style.background = isError ? '#fff1f0' : '#eaf8ef';
    fcmNotice.style.color = isError ? '#a61b1b' : '#176b37';
    fcmNotice.style.border = '1px solid ' + (isError ? '#f5b8b4' : '#b3e0c1');
    (isError ? console.error : console.info)('[Foodnati FCM Slide]', message);
    // Leave error visible for inspection; success clears after 8 seconds.
    if (!isError) noticeTimer = setTimeout(() => { fcmNotice.style.display = 'none'; }, 8000);
  }
  window.foodnatiShowFCMStatus = showFCMStatus;
  const originalHandle = handle.innerHTML;
  const originalLabel = label.textContent;
  let dragging = false, busy = false, completed = false, currentX = 0;
  let startX = 0, startLeft = 0, resetTimer;
  const css = document.createElement('style');
   css.textContent = `
   @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600&display=swap');
   /* Keep the full pink ring visible independently of progress width. */
   #foodnatiPaySlider #foodnatiPayHandle{box-shadow:0 0 0 4px #ff007f!important;border-radius:50%!important;}
   @keyframes fnScreenExitUp{from{transform:translateY(0)}to{transform:translateY(-105%)}}
   @keyframes fnOrderDetailsEnterUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
   #foodnatiOrderDetailsPage.fn-from-success-slide{animation:fnOrderDetailsEnterUp .7s cubic-bezier(.22,1,.36,1) both!important;will-change:transform}
   body > .fn-success.fn-exit-up{animation:fnScreenExitUp .65s cubic-bezier(.65,0,.3,1) forwards!important;pointer-events:none!important}
   body > .fn-success{position:fixed!important;inset:0!important;z-index:2147483647!important;background:#fff!important;display:grid!important;place-items:center;overflow:hidden;padding:20px;font-family:'Fredoka',sans-serif;isolation:isolate}
   body:has(> .fn-success) #foodnatiCheckoutScreen{z-index:1!important}
   .fn-success-box{display:flex;flex-direction:column;align-items:center;gap:15px}
   .fn-animation-box{position:relative;width:270px;height:120px;display:grid;place-items:center;isolation:isolate}
   .fn-blast{position:absolute;inset:0;z-index:0;pointer-events:none}
   .fn-celebration-particle{position:absolute;left:50%;top:50%;opacity:0;animation:fnExplode 3s ease-in-out infinite}
   .fn-coin{width:22px;height:22px;background:#ffd24d;border:3px solid #e6a923;border-radius:50%}
   .fn-coin::after{content:'★';display:grid;place-items:center;height:100%;font-size:10px;color:#aa760d}
   .fn-confetti{width:8px;height:14px;border-radius:2px;background:var(--color)}
   .fn-star{width:18px;height:18px;background:#ffc83d;clip-path:polygon(50% 0%,62% 35%,100% 50%,62% 65%,50% 100%,38% 65%,0% 50%,38% 35%)}
   .fn-dot{width:8px;height:8px;border-radius:50%;background:var(--color)}
   .fn-ripple{position:absolute;width:105px;height:105px;border:3px solid #008C4A;border-radius:50%;z-index:1;opacity:0;animation:fnRippleLoop 3s ease-out infinite}
   .fn-ripple.second{animation-delay:1.5s}
   .fn-circle{width:105px;height:105px;border-radius:50%;background:#008C4A;display:grid;place-items:center;position:relative;z-index:3;transform:scale(0);animation:fnCirclePop .7s cubic-bezier(.2,1.5,.4,1) .2s forwards;box-shadow:0 8px 25px rgba(0,140,74,.18)}
   .fn-tick-svg{width:72px;height:72px;display:block}
   .fn-tick{fill:none;stroke:#fff;stroke-width:10;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:100;stroke-dashoffset:100;animation:fnDrawTick .55s ease .8s forwards}
   .fn-status{font-size:25px;font-weight:500;line-height:1.2;color:#222;opacity:0;transform:translateY(12px);animation:fnTextShow .5s ease 1.15s forwards}
   .fn-offers-image{position:fixed;bottom:-10px;left:calc(50% + 15px);transform:translateX(-50%);width:220px;max-width:85vw;height:auto;object-fit:contain;border:none;border-radius:0;box-shadow:none;background:transparent}
   @keyframes fnCirclePop{0%{transform:scale(0)}70%{transform:scale(1.12)}100%{transform:scale(1)}}
   @keyframes fnDrawTick{to{stroke-dashoffset:0}}
   @keyframes fnRippleLoop{0%{transform:scale(.85);opacity:.65}70%,100%{transform:scale(2);opacity:0}}
   @keyframes fnExplode{0%,12%{opacity:0;transform:translate(-50%,-50%) scale(.1)}25%{opacity:1}55%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(.7) rotate(260deg)}56%,100%{opacity:0}}
   @keyframes fnTextShow{to{opacity:1;transform:translateY(0)}}
   @media(max-width:480px){.fn-animation-box{width:250px;height:115px}.fn-circle,.fn-ripple{width:100px;height:100px}.fn-tick-svg{width:68px;height:68px}.fn-status{font-size:23px}}
   @media(prefers-reduced-motion:reduce){.fn-circle{animation:none;transform:scale(1)}.fn-tick{animation:none;stroke-dashoffset:0}.fn-status{animation:none;opacity:1;transform:none}.fn-celebration-particle,.fn-ripple{display:none}}
   .fn-success[data-state="error"] .fn-circle{background:#e74c3c}.fn-success[data-state="error"] .fn-blast,.fn-success[data-state="error"] .fn-ripple,.fn-success[data-state="error"] .fn-offers-image{display:none}.fn-success[data-state="error"] .fn-status{opacity:1;animation:none;transform:none}
  `;
  document.head.appendChild(css);
  const haptic = () => { try { window.mithaiHaptic?.(); } catch (_) {} };
  const maxX = () => Math.max(0, slider.clientWidth - handle.offsetWidth - 8);
  const stopHint = () => handle.classList.remove('is-hinting');
  const startHint = () => { if (!dragging && !busy && !completed && currentX === 0) handle.classList.add('is-hinting'); };
  function moveTo(value) {
    currentX = Math.max(0, Math.min(value, maxX()));
    handle.style.left = (currentX + 4) + 'px';
    progress.style.width = (currentX + handle.offsetWidth + 8) + 'px';
    label.style.color = currentX > maxX()*.5 ? '#fff' : '#ff007f';
    handle.setAttribute('aria-valuenow', String(maxX() ? Math.round(currentX / maxX() * 100) : 0));
  }
  function reset() {
    clearTimeout(resetTimer); busy = false; completed = false; dragging = false;
    handle.innerHTML = originalHandle; label.textContent = originalLabel;
    handle.style.transition = 'left .3s ease'; progress.style.transition = 'width .3s ease';
    moveTo(0);
    resetTimer = setTimeout(() => { handle.style.transition = ''; progress.style.transition = ''; startHint(); }, 320);
  }
  function fail(message) {
    reset(); label.textContent = message || 'Order failed. Try again.'; haptic();
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => { label.textContent = originalLabel; startHint(); }, 3500);
  }
  function cart() {
    if (typeof window.foodnatiCart?.getAll === 'function') return window.foodnatiCart.getAll();
    try { return JSON.parse(localStorage.getItem('foodnati_cart_quantities_v1') || '{}'); }
    catch { return {}; }
  }
  function itemsFromCart() {
    return Object.entries(cart()).filter(([key,qty]) => /^\d+:\d+$/.test(key) && Number.isInteger(Number(qty)) && Number(qty) > 0)
      .map(([key,qty]) => { const [restaurant_id,product_id] = key.split(':').map(Number); return {restaurant_id,product_id,quantity:Number(qty)}; });
  }
  const textOf = id => document.getElementById(id)?.textContent?.trim() || '';
  const money = id => { const m = textOf(id).replace(/,/g,'').match(/-?\d+(?:\.\d+)?/); return m ? Number(m[0]) : null; };
  function locationDetails(user) {
    const loc = window.APP_LOCATION || {};
    const form = loc.addressForm || loc.formDetails || {};
    const lat = loc.latitude ?? localStorage.getItem('mithaiUserLat');
    const lon = loc.longitude ?? localStorage.getItem('mithaiUserLon');
    const first = (...values) => values.find(v => typeof v === 'string' && v.trim())?.trim() || '';

    // User-provided recipient details take priority; otherwise use login details.
    const result = {
      latitude: lat == null || lat === '' ? null : Number(lat),
      longitude: lon == null || lon === '' ? null : Number(lon),
      address: first(textOf('foodnatiOrderingAddress'), loc.fullAddress, loc.address,
        form.fullAddress, form.address, [loc.doorNumber || loc.door_number || form.doorNumber || form.door_number, loc.buildingName || loc.building_name || form.buildingName || form.building_name, loc.streetName || form.streetName, loc.city || form.city].filter(Boolean).join(', '), localStorage.getItem('mithaiUserAddress')),
      recipient_name: first(loc.recipientName, loc.customerName, form.recipientName,
        form.customerName, textOf('foodnatiOrderingName'), user?.name),
      recipient_phone: first(loc.mobileNumber, loc.phoneNumber, loc.mobile, loc.phone,
        form.mobileNumber, form.phoneNumber, textOf('foodnatiOrderingPhone'),
        String(user?.mobile_number || ''))
    };
    const city = first(loc.city, loc.cityName);
    const door = first(loc.doorNumber, loc.door_number, form.doorNumber, form.door_number);
    const building = first(loc.buildingName, loc.building_name,
      form.buildingName, form.building_name);
    if (city) result.city = city;
    if (door) result.door_number = door;
    if (building) result.building_name = building;
    return result;
  }
  function cutleryNeeded() {
    const el = document.querySelector('#foodnatiCutlery, #foodnatiCutleryNeeded, #foodnatiCutleryToggle, input[name="cutlery_needed"]');
    if (!el) return null; // Update selector to actual cutlery control if different.
    if (el.matches('input[type="checkbox"],input[type="radio"]')) return el.checked;
    if (el.hasAttribute('aria-pressed')) return el.getAttribute('aria-pressed') === 'true';
    if (el.hasAttribute('aria-checked')) return el.getAttribute('aria-checked') === 'true';
    return null;
  }
  function deliveryFeeAmount() {
    const shown = textOf('foodnatiDeliveryFee').replace(/\s+/g, ' ').trim();
    if (/\bfree\b/i.test(shown) || /^(?:₹|rs\.?\s*)?0(?:\.00?)?$/i.test(shown)) return 0;
    const amount = money('foodnatiDeliveryFee');
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }
  function billDetails() {
    const coupon = window.foodnatiAppliedCoupon || null;
    const charged = deliveryFeeAmount();
    // Checkout shows the original delivery charge struck through when delivery is FREE.
    // Preserve both the amount payable (0) and the original fee (e.g. 13).
    const oldFee = money('foodnatiDeliveryOldFee');
    const originalFee = Number.isFinite(oldFee) && oldFee >= 0 ? oldFee : charged;
    const bill = {
      subtotal: window.foodnatiCheckoutSubtotal == null ? null : Number(window.foodnatiCheckoutSubtotal),
      gst: money('foodnatiBillTax'),
      delivery_charge: charged,
      delivery_distance: textOf('foodnatiDeliveryKm'),
      coupon: coupon ? {code:coupon.code || '',discount:Number(coupon.discount)||0} : null,
      displayed_discount: money('foodnatiBillDiscount'),
      final_total: money('foodnatiBillFinalTotal')
    };
    if (Number.isFinite(originalFee)) {
      bill.delivery_original_charge = originalFee;
      bill.delivery_discount = Math.max(0, originalFee - charged);
    }
    return bill;
  }
  function clearCart() {
    const existing = cart();
    if (typeof window.foodnatiCart?.setQuantity === 'function') {
      for (const key of Object.keys(existing)) {
        const [rid,pid] = key.split(':').map(Number);
        if (Number.isFinite(rid) && Number.isFinite(pid)) window.foodnatiCart.setQuantity(pid,rid,0);
      }
    } else {
      localStorage.removeItem('foodnati_cart_quantities_v1');
      document.dispatchEvent(new CustomEvent('foodnati:cartchange'));
    }
    sessionStorage.removeItem('foodnati_cooking_request');
    sessionStorage.removeItem('foodnati_delivery_instruction');
    window.foodnatiAppliedCoupon = null;
  }
  let overlayUI = null;
  let overlayStart = 0;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
   function showOrderOverlay(address) {
     overlayStart = Date.now();
     const overlay = document.createElement('div');
     overlay.className = 'fn-success';
     overlay.dataset.state = 'pending';
     overlay.setAttribute('role','status');
     overlay.setAttribute('aria-live','polite');
     overlay.setAttribute('aria-label','Order confirmation, saving order');
     const particles = [
       ['coin',-112,-75],['coin',115,-65],['coin',-115,55],['coin',110,70],['coin',10,-112],
       ['confetti',-70,-108,'#31c77b'],['confetti',75,-110,'#ffca3a'],['confetti',-128,-15,'#4ab8ff'],['confetti',130,5,'#ff9944'],['confetti',-75,100,'#ffd23d'],['confetti',75,105,'#42c985'],
       ['star',-105,-105],['star',105,-100],['star',-105,95],['star',105,95],
       ['dot',-130,-65,'#008C4A'],['dot',135,-40,'#ffc83d'],['dot',-125,80,'#4ab8ff'],['dot',125,90,'#ff9944']
     ];
     const blast = particles.map(([type,x,y,color]) => `<span class="fn-celebration-particle fn-${type}" style="--x:${x}px;--y:${y}px;${color?'--color:'+color:''}"></span>`).join('');
     overlay.innerHTML = `<div class="fn-success-box"><div class="fn-animation-box"><div class="fn-blast">${blast}</div><div class="fn-ripple"></div><div class="fn-ripple second"></div><div class="fn-circle"><svg class="fn-tick-svg" viewBox="0 0 100 100"><path class="fn-tick" d="M22 52 L42 70 L78 32"/></svg></div></div><div class="fn-status">Order Placed</div></div><img src="mithai-local://images/offerss.webp" class="fn-offers-image" alt="Offers" onerror="if(!this.dataset.fallback){this.dataset.fallback='1';this.src='offerss.webp';}else{console.warn('Foodnati: offerss.webp not found in app images or webpage folder');}">`;
     document.body.appendChild(overlay);
     overlay.style.setProperty('z-index','2147483647','important');
     overlayUI = {overlay,scene:overlay.querySelector('.fn-circle'),title:overlay.querySelector('.fn-status')};
   }

     async function success(orderId, submittedPayload) {
     busy = true; completed = true;
     handle.innerHTML = '<i class="fa-solid fa-check"></i>';
     label.textContent = ''; haptic();
     if (overlayUI) {
       overlayUI.overlay.dataset.state = 'success';
       overlayUI.overlay.setAttribute('aria-label', 'Order placed successfully');
       overlayUI.title.textContent = 'Order Placed';
     }
      // Use the EXACT same list query as the working Profile > Your Orders.
      // Only open the actual saved database row, never a fabricated order.
      const readSavedOrder = async () => {
        const client = window.mithaiSupabase;
        const {data,error} = await client.from('foodnati_orders')
          .select('*').order('id',{ascending:false});
        if (error) throw error;
        const rows = data || [];
        return rows.find(row =>
          String(row.id) === String(orderId) ||
          (row.order_id != null && String(row.order_id) === String(orderId))
        ) || null;
      };

      // Fetch in parallel with animation; continue trying while awaiting DB visibility.
      const realOrderPromise = (async () => {
        let lastError = null;
        for (let attempt=0;attempt<30;attempt++) {
          try {
            const row = await readSavedOrder();
            if (row) return row;
          } catch (error) {
            lastError = error;
            console.warn('Foodnati Your Orders lookup:', error);
          }
          if (attempt<29) await delay(700);
        }
        throw lastError || new Error('Placed order not visible in Your Orders yet');
      })().then(order=>({order,error:null}),error=>({order:null,error}));

      await delay(3000);
      const {order,error:readError} = await realOrderPromise;
      if (!order) {
        console.error('Foodnati: unable to locate newly placed order in Your Orders:', orderId, readError);
        // Do not silently navigate to the wrong order or invent order data.
        if (overlayUI?.title) overlayUI.title.textContent='Order saved. Please check Your Orders';
        await delay(2200);
        overlayUI?.overlay?.remove(); overlayUI=null;
        clearCart();
        try { window.closeFoodnatiCheckout?.(); } catch(e) { console.warn(e); }
        window.dispatchEvent(new CustomEvent('foodnati:order-placed',
          {detail:{order_id:orderId,order_details_opened:false}}));
        reset();
        return;
      }
      // This is the authoritative row, same as Profile > Your Orders.
clearCart();
      try { window.closeFoodnatiCheckout?.(); }
      catch (e) { console.warn('Foodnati checkout close:', e); }
// Open details behind the success overlay, without the menu loader.
     // Then slide the success screen UP while the details page slides UP from below.
     let detailsOpened = false;
     if (typeof window.openFoodnatiOrderDetails === 'function') {
       try {
         window.openFoodnatiOrderDetails(order, {skipMenuLoader:true});
         detailsOpened = true;
       } catch (e) { console.warn('Foodnati order details open:', e); }
     } else {
       console.warn('Foodnati: order details script has not loaded');
     }
     const detailsPage = detailsOpened ? document.getElementById('foodnatiOrderDetailsPage') : null;
     if (detailsPage) {
       detailsPage.classList.remove('fn-from-success-slide');
       void detailsPage.offsetWidth;
       detailsPage.classList.add('fn-from-success-slide');
     }
     if (overlayUI?.overlay) overlayUI.overlay.classList.add('fn-exit-up');
     await delay(700);
     detailsPage?.classList.remove('fn-from-success-slide');
     overlayUI?.overlay.remove(); overlayUI = null;
     window.dispatchEvent(new CustomEvent('foodnati:order-placed',
       {detail:{order_id:orderId, order_details_opened:detailsOpened}}));
     reset();
   }
async function submit() {
    if (busy || completed || slider.hidden || !document.getElementById('foodnatiCheckoutScreen')?.classList.contains('is-open')) return;
    if (authChecking) return;
    const user = verifiedUser() || await restoreCheckoutUser();
    if (busy || completed || slider.hidden || !document.getElementById('foodnatiCheckoutScreen')?.classList.contains('is-open')) return;
    if (!user) {
      reset(); haptic(); window.foodnatiLoginFromCheckout = true;
      if (typeof window.openMithaiLogin === 'function') window.openMithaiLogin();
      else { window.foodnatiLoginFromCheckout = false; fail('Login unavailable'); }
      return;
    }
    if (!hasHouseAddress()) { reset(); syncCheckoutLogin(); return; }
    // Never ask again for name/mobile: use existing login only.
    if (!user.name || !/^[6-9]\d{9}$/.test(String(user.mobile_number || ''))) {
      fail('Login session invalid. Please log in again.'); return;
    }
    const db = window.mithaiSupabase;
    if (!db) { fail('Supabase connection unavailable'); return; }
    const items = itemsFromCart();
    if (!items.length) { fail('Your cart is empty'); return; }
    if (new Set(items.map(x => x.restaurant_id)).size !== 1) { fail('Only one restaurant per order'); return; }
    const loc = locationDetails(user), bill = billDetails();
    if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude) || !loc.address) { fail('Select delivery location'); return; }
    if (!Number.isFinite(bill.subtotal) || bill.subtotal <= 0 || !Number.isFinite(bill.final_total) || bill.final_total <= 0) { fail('Bill is not ready'); return; }
    if (!Number.isFinite(bill.delivery_charge)) { fail('Delivery charge is not ready'); return; }
    busy = true; dragging = false; stopHint(); moveTo(maxX());
    handle.innerHTML = '<i class="fa-solid fa-check"></i>'; label.textContent = ''; haptic();
    showOrderOverlay(loc.address);
    try {
      const restaurantId = items[0].restaurant_id;
      const {data:restaurants,error:re} = await db.from('patnersfoodnati').select('restaurant_id,restaurant_name,products').eq('restaurant_id',restaurantId);
      if (re) throw re;
      const restaurant = (restaurants || [])[0];
      if (!restaurant) throw new Error('Restaurant unavailable');
      const ids = [...new Set(items.map(x => x.product_id))];
      const {data:products,error:pe} = await db.from('foodnati').select('id,product_name,quantity,veg_or_nonveg,gst_percentage').in('id',ids);
      if (pe) throw pe;
      const productMap = new Map((products || []).map(p => [Number(p.id),p]));
      const menu = typeof restaurant.products === 'string' ? JSON.parse(restaurant.products) : restaurant.products;
      const menuItems = Array.isArray(menu) ? menu : [];
      const detailedItems = items.map(item => {
        const product = productMap.get(item.product_id);
        const menuItem = menuItems.find(p => Number(p.product_id) === item.product_id);
        if (!product || !menuItem) throw new Error('Cart item unavailable');
        const price = Number(menuItem.foodnati_price);
        if (!Number.isFinite(price) || price < 0) throw new Error('Invalid product price');
        return {restaurant_id:item.restaurant_id,restaurant_name:restaurant.restaurant_name,
          product_id:item.product_id,product_name:product.product_name,unit:product.quantity || '',
          veg_or_nonveg:product.veg_or_nonveg || '',gst_percentage:Number(product.gst_percentage)||0,
          unit_price:price,quantity:item.quantity,line_total:Number((price*item.quantity).toFixed(2))};
      });
      // Allow the native WebView bridge a short time to deliver the token.
      const orderFCMToken = await waitForFCMToken(5000);
      if (!orderFCMToken) {
        showFCMStatus('FCM ERROR: Device token not received from Android/iOS app after 5 seconds. Order can still be placed. Check native Firebase bridge.');
      }
      const payload = {
        customer_name:user.name, mobile_number:String(user.mobile_number), delivery_location:loc,
        restaurant_details:{restaurant_id:restaurantId,restaurant_name:restaurant.restaurant_name},
        items:detailedItems,
        customer_preferences:{
          cooking_request:window.foodnatiCookingRequest || '',
          cutlery_needed:cutleryNeeded(),
          delivery_instruction:(window.foodnatiDeliveryRequests || []).join(', ')
        },
        bill_details:bill, payment_details:{method:'cash_on_delivery',status:'pending'},
        total_quantity:items.reduce((sum,i) => sum+i.quantity,0), total_amount:bill.final_total,
        fcm_token:orderFCMToken
      };
      const {data:orderId,error} = await db.rpc('foodnati_submit_order',{p_order:payload});
      if (error) throw error;
      if (!/^\d+$/.test(String(orderId || ''))) throw new Error('Invalid order confirmation');
      // The submit RPC can ignore p_order.fcm_token. Save the real column,
      // checking both possible identifiers and verifying the persisted value.
      const saveOrderToken = async token => {
        if (!token) {
          showFCMStatus('FCM NOT RECEIVED: Native app has not sent a device token. Order ID: ' + orderId);
          return false;
        }
        const filters = [ ['id', orderId], ['order_id', orderId] ];
        const failures = [];
        for (const [column, value] of filters) {
          try {
            const {data, error: updateError} = await db.from('foodnati_orders')
              .update({fcm_token:token}).eq(column,value).select('id,fcm_token');
            if (updateError) {
              failures.push(column + ': ' + updateError.message + ' (' + (updateError.code || 'no code') + ')');
              continue;
            }
            if (Array.isArray(data) && data.some(row => row.fcm_token === token)) {
              showFCMStatus('FCM saved in foodnati_orders for order ' + orderId + ' (matched ' + column + ').', false);
              return true;
            }
            failures.push(column + ': 0 rows updated (possible RLS restriction or unmatched order ID)');
          } catch (e) { failures.push(column + ': ' + (e?.message || String(e))); }
        }
        showFCMStatus('FCM DATABASE SAVE FAILED for order ' + orderId + '. ' + failures.join(' | '));
        return false;
      };
      let tokenSaved = await saveOrderToken(orderFCMToken || getFoodnatiFCMToken());
      if (!tokenSaved) {
        // If native WebView delivers the token after order creation, retry once.
        window.addEventListener('foodnati:token-ready', async function retryLateToken() {
          window.removeEventListener('foodnati:token-ready', retryLateToken);
          await saveOrderToken(getFoodnatiFCMToken());
        }, {once:true});
      }
      await success(String(orderId), payload);
    } catch(err) {
      console.error('Foodnati order submission failed:',err);
      if (overlayUI) {
        overlayUI.overlay.dataset.state = 'error';
        overlayUI.scene.innerHTML = '<svg class="fn-tick-svg" viewBox="0 0 100 100"><path d="M30 30 L70 70 M70 30 L30 70" fill="none" stroke="white" stroke-width="10" stroke-linecap="round"/></svg>';
        overlayUI.title.textContent = 'Order not placed';
        await delay(2200);
        overlayUI.overlay.remove(); overlayUI = null;
      }
      fail(err.message || 'Order failed. Please retry.');
    }
  }
  handle.addEventListener('pointerdown', e => {
    if (busy || completed || slider.hidden || e.button !== 0) return;
    clearTimeout(resetTimer); stopHint(); dragging = true; startX = e.clientX; startLeft = currentX;
    handle.style.transition = 'none'; progress.style.transition = 'none'; handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', e => { if (dragging && !busy && !completed) moveTo(startLeft + e.clientX - startX); });
  handle.addEventListener('pointerup', () => {
    if (!dragging || busy || completed) return;
    dragging = false;
    if (maxX() > 0 && currentX >= maxX()*.85) submit(); else reset();
  });
  handle.addEventListener('pointercancel', () => { if (!busy && !completed) reset(); });
  handle.addEventListener('keydown', e => {
    if (busy || completed) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); stopHint(); moveTo(currentX+20); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); stopHint(); moveTo(currentX-20); }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); if (maxX() > 0 && currentX >= maxX()*.85) submit(); else reset();
    }
  });
  // Show a login button instead of the slider until a session exists.
  const loginButton = document.getElementById('foodnatiPayAction');
  if (!loginButton) return;
  function hasHouseAddress() {
    const loc = window.APP_LOCATION || {};
    const form = loc.addressForm || loc.formDetails || {};
    const present = (...values) => values.some(v => typeof v === 'string' && v.trim());
    return present(loc.doorNumber, loc.door_number, form.doorNumber, form.door_number) &&
      present(loc.buildingName, loc.building_name, form.buildingName, form.building_name);
  }
  function openHouseAddress() {
    const handlers = window.webkit?.messageHandlers;
    try {
      if (typeof handlers?.foodnatiOpenHouseAddress?.postMessage === 'function') {
        handlers.foodnatiOpenHouseAddress.postMessage('open');
        return;
      }
      if (typeof handlers?.changeMithaiLocation?.postMessage === 'function') {
        handlers.changeMithaiLocation.postMessage('open');
        return;
      }
    } catch (error) { console.warn('iOS address bridge:', error); }
    for (const bridge of [window.FoodnatiAndroid, window.Android, window.MithaiAndroid, window.AndroidBridge]) {
      if (!bridge) continue;
      try {
        if (typeof bridge.addNewAddress === 'function') { bridge.addNewAddress(); return; }
        if (typeof bridge.openLocationPicker === 'function') { bridge.openLocationPicker(); return; }
      } catch (error) { console.warn('Android address bridge:', error); }
    }
    loginButton.textContent = 'Address form unavailable';
    setTimeout(() => { lastLoginState = undefined; syncCheckoutLogin(); }, 2000);
  }
  let lastLoginState;
  let authChecking = true, authPromise = null, authFailed = false;
  function verifiedUser() {
    try { return window.mithaiGetLoggedInUser?.() || null; } catch (_) { return null; }
  }
  function restoreCheckoutUser() {
    if (authPromise) return authPromise;
    authChecking = true; authFailed = false; syncCheckoutLogin();
    authPromise = Promise.resolve().then(() => {
      if (typeof window.foodnatiAuthReady !== 'function') throw new Error('Login API unavailable');
      return window.foodnatiAuthReady();
    }).catch(error => { authFailed = true; console.warn('Checkout session restore:', error); return null; })
      .finally(() => { authChecking = false; authPromise = null; syncCheckoutLogin(); });
    return authPromise;
  }
  function syncCheckoutLogin() {
    const loggedIn = !!verifiedUser();
    const state = loggedIn ? (hasHouseAddress() ? 'ready' : 'address') : authChecking ? 'checking' : authFailed ? 'retry' : 'login';
    if (busy || completed) return;
    if (state === lastLoginState && slider.hidden === (state !== 'ready') && loginButton.hidden === (state === 'ready')) return;
    lastLoginState = state;
    loginButton.disabled = state === 'checking';
    if (state === 'ready') {
      loginButton.hidden = true;
      slider.hidden = false;
      if (!busy && !completed) reset();
    } else {
      slider.hidden = true;
      loginButton.textContent = state === 'checking' ? 'Checking login…' : state === 'retry' ? 'Retry connection' : state === 'login' ? 'Login to Continue' : 'Add Address';
      loginButton.hidden = false;
      if (!busy && !completed) reset();
    }
  }
  loginButton.addEventListener('click', async event => {
    event.preventDefault();
    event.stopPropagation();
    haptic();
    if (authChecking) return;
    const user = verifiedUser() || await restoreCheckoutUser();
    if (user) { syncCheckoutLogin(); if (!hasHouseAddress()) openHouseAddress(); return; }
    if (authFailed) return;
    if (typeof window.openMithaiLogin === 'function') {
      window.foodnatiLoginFromCheckout = true;
      window.openMithaiLogin();
    } else {
      loginButton.textContent = 'Login unavailable. Try again';
      setTimeout(() => { loginButton.textContent = 'Login to Continue'; }, 2000);
    }
  });
  syncCheckoutLogin();
  restoreCheckoutUser();
  window.addEventListener('focus', syncCheckoutLogin);
  window.addEventListener('storage', syncCheckoutLogin);
  for (const event of ['mithaiDemoLoginSuccess','mithaiDemoLogout','foodnati:location-updated','foodnatiLocationUpdated','pageshow']) window.addEventListener(event,syncCheckoutLogin);
  handle.addEventListener('lostpointercapture',()=>{if(dragging&&!busy&&!completed) reset();});
  document.addEventListener('visibilitychange', syncCheckoutLogin);
  // Same-page native login may not dispatch a storage event.
  setInterval(syncCheckoutLogin, 400);
  startHint();
});
