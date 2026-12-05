function initFoodnatiCheckout(){
(() => {
  "use strict";

  const STORAGE_KEY = "foodnati_cart_quantities_v1";

  const screen = document.getElementById(
    "foodnatiCheckoutScreen"
  );

  const list = document.getElementById(
    "checkoutItemsList"
  );

  const checkoutButton = document.getElementById(
    "foodnatiCheckoutBtn"
  );

  if (!screen || !list) return;

  // Checkout-only, single-step edge swipe back.
  if (!screen.dataset.fcSwipeBackBound) {
    screen.dataset.fcSwipeBackBound = '1';
    let gesture = null;
    screen.addEventListener('touchstart', e => {
      gesture = null;
      if (!screen.classList.contains('is-open') || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (document.elementFromPoint(t.clientX, t.clientY)?.closest('#foodnatiCheckoutScreen') !== screen) return;
      if (e.target.closest('input,textarea,select,[contenteditable=true], [role=dialog]')) return;
      const side = t.clientX <= 24 ? 1 : t.clientX >= window.innerWidth - 24 ? -1 : 0;
      if (side) gesture = {x:t.clientX,y:t.clientY,id:t.identifier,side};
    }, {passive:true});
    screen.addEventListener('touchmove', e => {
      if (!gesture) return;
      const t = e.touches[0];
      if (e.touches.length !== 1 || t.identifier !== gesture.id) { gesture = null; return; }
      const dx = (t.clientX-gesture.x)*gesture.side, dy = Math.abs(t.clientY-gesture.y);
      if (dy > 18 && dy > Math.abs(dx)) { gesture = null; return; }
      if (dx > 16 && dx > dy*1.5 && e.cancelable) e.preventDefault();
    }, {passive:false});
    screen.addEventListener('touchcancel', () => { gesture = null; }, {passive:true});
    screen.addEventListener('touchend', e => {
      const g = gesture; gesture = null;
      if (!g || !screen.classList.contains('is-open') || e.touches.length) return;
      const t = Array.from(e.changedTouches).find(t => t.identifier === g.id);
      if (!t) return;
      const dx = (t.clientX-g.x)*g.side, dy = Math.abs(t.clientY-g.y);
      if (dx >= 70 && dx > dy*1.6 && dy < 65) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        window.closeFoodnatiCheckout?.();
      }
    }, {passive:false});
  }



  // Notification reminder directly below the bill card.
  (() => {
    const bill = document.getElementById('foodnatiBillCard');
    if (!bill || document.getElementById('fcNotificationRow')) return;
    bill.insertAdjacentHTML('afterend', `<div id="fcNotificationRow" hidden>
<style>
#fcNotificationRow[hidden]{display:none!important}
#fcNotificationRow{border-top:1px solid #e8e8e8;margin-top:14px;padding:14px 2px 4px;display:flex;align-items:center;gap:12px;font-family:'DM Sans',Arial,sans-serif}
#fcNotificationRow svg{width:36px;height:36px;flex:none;overflow:visible}
#fcNotificationRow .bell{transform-origin:32px 10px;animation:fcBellRing 2.5s infinite}
#fcNotificationRow .wave{animation:fcBellWave 2.5s infinite}
#fcNotificationRow .copy{flex:1;min-width:0}
#fcNotificationRow strong{display:block;font-size:15px;font-weight:700;color:#17243b}
#fcNotificationRow small{display:block;font-size:clamp(8px,2.5vw,11px);white-space:nowrap;color:#777;margin-top:4px}
#fcNotificationToggle{width:43px;height:25px;flex:none;border:0;border-radius:30px;background:#d1d1d6;padding:3px;display:flex;align-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
#fcNotificationToggle span{width:19px;height:19px;background:white;border-radius:50%;box-shadow:0 1px 4px #0002;transition:transform .2s}
#fcNotificationToggle[aria-checked=true]{background:#16a34a}
#fcNotificationToggle[aria-checked=true] span{transform:translateX(18px)}
@keyframes fcBellRing{0%,32%,100%{transform:rotate(0)}5%,15%,25%{transform:rotate(15deg)}10%,20%{transform:rotate(-15deg)}}
@keyframes fcBellWave{0%,32%,100%{opacity:0}10%{opacity:1}}
@media(prefers-reduced-motion:reduce){#fcNotificationRow .bell,#fcNotificationRow .wave{animation:none}}
</style>
<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="fcBellGreen" x2="1" y2="1"><stop stop-color="#8cf7a3"/><stop offset=".5" stop-color="#22c55e"/><stop offset="1" stop-color="#087c35"/></linearGradient></defs><g class="wave" fill="none" stroke="#22c55e" stroke-width="3" stroke-linecap="round"><path d="M12 15Q3 26 12 37M5 9Q-5 26 5 43M52 15Q61 26 52 37M59 9Q69 26 59 43"/></g><g class="bell"><circle cx="32" cy="10" r="4" fill="#138a42"/><path d="M14 43Q20 36 20 24C20 6 44 6 44 24Q44 36 50 43Q51 49 32 49Q13 49 14 43Z" fill="url(#fcBellGreen)"/><ellipse cx="32" cy="45" rx="17" ry="5" fill="#087c35"/><circle cx="32" cy="49" r="5" fill="#32d36b"/><path d="M25 18Q22 23 24 31" stroke="#d5ffe0" stroke-width="3" fill="none" stroke-linecap="round"/></g></svg>
<div class="copy"><strong>Notifications</strong><small>Enable notifications for order updates</small></div>
<button id="fcNotificationToggle" type="button" role="switch" aria-label="Enable notifications" aria-checked="false"><span></span></button>
</div>
`);
    const row = document.getElementById('fcNotificationRow');
    const toggle = document.getElementById('fcNotificationToggle');
    function sync() {
      const status = String(window.foodnatiNotificationStatus || '').toLowerCase();
      row.hidden = status !== 'off';
      toggle.setAttribute('aria-checked', String(status === 'on'));
    }
    let timer;
    function error() {
      if (!screen.classList.contains('is-open')) return;
      let toast = document.getElementById('fcNotificationToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'fcNotificationToast';
        toast.setAttribute('role', 'alert');
        toast.style.cssText = 'position:fixed;bottom:110px;left:50%;transform:translateX(-50%);max-width:85%;width:max-content;background:#333;color:white;padding:10px 16px;border-radius:22px;font:12px DM Sans,Arial,sans-serif;z-index:2147483647;text-align:center;pointer-events:none';
        screen.appendChild(toast);
      }
      toast.textContent = 'Unable to open notification settings. Try again.';
      clearTimeout(timer);
      timer = setTimeout(() => toast.remove(), 3000);
    }
    window.addEventListener('foodnatiDeviceStatus', sync);
    window.addEventListener('foodnatiNotificationSettingsResult', e => { if (e.detail?.success === false) error(); });
    window.addEventListener('pageshow', sync);
    toggle.addEventListener('click', () => {
      try {
        if (typeof window.FoodnatiAndroid?.openNotificationSettings === 'function') window.FoodnatiAndroid.openNotificationSettings();
        else if (window.webkit?.messageHandlers?.foodnatiOpenNotificationSettings) window.webkit.messageHandlers.foodnatiOpenNotificationSettings.postMessage('open');
        else error();
      } catch (_) { error(); }
    });
    sync();
  })();

  let productsCache = new Map();
  let restaurantCoords = new Map();
  let loadVersion = 0;

  /* ==========================================
     SHIMMER STYLES
  ========================================== */

  const shimmerStyle = document.createElement("style");

  shimmerStyle.textContent = `
    @keyframes foodnatiCheckoutShimmer {
      0% {
        background-position: 100% 0;
      }
      100% {
        background-position: -100% 0;
      }
    }

    #foodnatiCheckoutScreen .checkout-skeleton {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 16px 0;
      width: 100%;
    }

    #foodnatiCheckoutScreen .checkout-skeleton +
    .checkout-skeleton {
      border-top: 1px solid #f0f0f0;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-left {
      flex: 1;
      min-width: 0;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-line,
    #foodnatiCheckoutScreen .checkout-skeleton-qty,
    #foodnatiCheckoutScreen .checkout-skeleton-price {
      background: linear-gradient(
        90deg,
        #eeeeee 0%,
        #f8f8f8 45%,
        #eeeeee 85%
      );
      background-size: 200% 100%;
      animation: foodnatiCheckoutShimmer 1.3s
        ease-in-out infinite;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-line {
      height: 13px;
      width: 80%;
      border-radius: 5px;
      margin-bottom: 9px;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-line.small {
      width: 42%;
      height: 10px;
      margin-bottom: 0;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-qty {
      width: 85px;
      height: 32px;
      border-radius: 8px;
      flex-shrink: 0;
    }

    #foodnatiCheckoutScreen .checkout-skeleton-price {
      width: 60px;
      height: 15px;
      border-radius: 5px;
      flex-shrink: 0;
    }

    @media (max-width: 360px) {
      #foodnatiCheckoutScreen .checkout-skeleton {
        gap: 6px;
      }

      #foodnatiCheckoutScreen .checkout-skeleton-qty {
        width: 75px;
      }

      #foodnatiCheckoutScreen .checkout-skeleton-price {
        width: 52px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      #foodnatiCheckoutScreen .checkout-skeleton-line,
      #foodnatiCheckoutScreen .checkout-skeleton-qty,
      #foodnatiCheckoutScreen .checkout-skeleton-price {
        animation: none;
      }
    }
  `;

  document.head.appendChild(shimmerStyle);

  /* ==========================================
     SHOW LOADING SHIMMER
  ========================================== */

  function showCheckoutShimmer(count = 3) {
    list.replaceChildren();

    list.setAttribute("aria-busy", "true");
    showBillLoading();

    for (let i = 0; i < count; i++) {
      const row = document.createElement("div");
      row.className = "checkout-skeleton";
      row.setAttribute("aria-hidden", "true");

      row.innerHTML = `
        <div class="checkout-skeleton-left">
          <div class="checkout-skeleton-line"></div>
          <div class="checkout-skeleton-line small"></div>
        </div>

        <div class="checkout-skeleton-qty"></div>

        <div class="checkout-skeleton-price"></div>
      `;

      list.appendChild(row);
    }
  }

  /* ==========================================
     READ EXISTING CART
  ========================================== */

  function readCart() {
    if (window.foodnatiCart?.getAll) {
      return window.foodnatiCart.getAll();
    }

    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
      );

      return saved &&
        typeof saved === "object" &&
        !Array.isArray(saved)
          ? saved
          : {};
    } catch (error) {
      console.error("Cart read error:", error);
      return {};
    }
  }

  function getCartEntries() {
    return Object.entries(readCart())
      .filter(([key, qty]) =>
        /^\d+:\d+$/.test(key) &&
        Number(qty) > 0
      )
      .map(([key, qty]) => {
        const [restaurantId, productId] =
          key.split(":").map(Number);

        return {
          key,
          restaurantId,
          productId,
          quantity: Math.floor(Number(qty))
        };
      });
  }

  function setCurrencyText(el, value) {
    if (!el) return;
    const parts = String(value).split('₹');
    const nodes = [document.createTextNode(parts.shift())];
    for (const part of parts) {
      const symbol = document.createElement('span');
      symbol.className = 'fc-rupee-symbol';
      symbol.textContent = '₹';
      nodes.push(symbol, document.createTextNode(part));
    }
    el.replaceChildren(...nodes);
  }

  function formatPrice(value) {
    return "₹" + Number(value).toLocaleString(
      "en-IN",
      {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      }
    );
  }

  /* ==========================================
     MESSAGE
  ========================================== */

  function showMessage(message) {
    list.replaceChildren();
    list.setAttribute("aria-busy", "false");

    const text = document.createElement("p");

    text.textContent = message;
    text.style.cssText = `
      padding: 20px 5px;
      margin: 0;
      text-align: center;
      font-size: 13px;
      color: #888;
    `;

    list.appendChild(text);
    updateRealBill();
  }

  /* ==========================================
     FETCH ACTUAL PRODUCT DETAILS
  ========================================== */

  function restaurantImageURL(value) {
    if (value && typeof value === "object") {
      return typeof value.current === "string" ? value.current.trim() : "";
    }
    if (typeof value !== "string") return "";
    const url = value.trim();
    if (url.startsWith("{") || url.startsWith('"')) {
      try { return restaurantImageURL(JSON.parse(url)); } catch (_) { return ""; }
    }
    return url;
  }

  async function loadCartProducts(entries, version) {
    const db = window.mithaiSupabase;

    if (!db) {
      throw new Error("Supabase not connected");
    }

    const restaurantIds = [
      ...new Set(entries.map(x => x.restaurantId))
    ];

    const productIds = [
      ...new Set(entries.map(x => x.productId))
    ];

    const [restaurantResult, productResult] =
      await Promise.all([
        db
          .from("patnersfoodnati")
          .select(
            "restaurant_id,restaurant_name,restaurant_image,restaurant_address,products,restaurant_latitude,restaurant_longitude"
          )
          .in("restaurant_id", restaurantIds),

        db
          .from("foodnati")
.select("id,product_name,quantity,veg_or_nonveg,gst_percentage")
          .in("id", productIds)
      ]);

    if (restaurantResult.error) {
      throw restaurantResult.error;
    }

    if (productResult.error) {
      throw productResult.error;
    }

    if (version !== loadVersion) return new Map();
    const restaurant = (restaurantResult.data || []).find(r => Number(r.restaurant_id) === entries[0]?.restaurantId);
    const image = screen.querySelector('.foodnati-restaurant-image');
    const raw = restaurantImageURL(restaurant?.restaurant_image);
    let url = '';
    try { const parsed = new URL(raw, location.href); if (raw && ['http:', 'https:', 'mithai-local:'].includes(parsed.protocol)) url = parsed.href; } catch (_) {}
    if (image) {
      image.onerror = () => { image.hidden = true; };
      image.hidden = !url;
      if (url) { if (image.getAttribute('src') !== url) image.src = url; }
      else image.removeAttribute('src');
    }
    document.getElementById('checkoutRestaurantAddress').textContent = String(restaurant?.restaurant_address || '').trim().split(/\s+/).slice(0,2).join(' ');
    document.getElementById("checkoutRestaurantName").textContent = (restaurantResult.data || []).map(r => r.restaurant_name).filter(Boolean).join(", ");
    restaurantCoords = new Map((restaurantResult.data || []).map(r => [
      Number(r.restaurant_id), { lat: r.restaurant_latitude, lon: r.restaurant_longitude }
    ]));

    const productMap = new Map(
      (productResult.data || []).map(p => [
        Number(p.id),
        p
      ])
    );

    const result = new Map();

    for (const restaurant of restaurantResult.data || []) {
      let restaurantProducts = restaurant.products || [];

      if (typeof restaurantProducts === "string") {
        restaurantProducts = JSON.parse(
          restaurantProducts
        );
      }

      if (!Array.isArray(restaurantProducts)) continue;

      for (const item of restaurantProducts) {
        const productId = Number(item.product_id);
        const product = productMap.get(productId);

        if (!product) continue;

        const key =
          `${restaurant.restaurant_id}:${productId}`;

        const rawPrice = item.foodnati_price;

        if (
          rawPrice === null ||
          rawPrice === undefined ||
          rawPrice === "" ||
          !Number.isFinite(Number(rawPrice))
        ) {
          continue;
        }

        result.set(key, {
          key,
          productId,
          restaurantId: Number(
            restaurant.restaurant_id
          ),
name: product.product_name || "",
unit: product.quantity || "",
veg_or_nonveg: product.veg_or_nonveg,
price: Number(rawPrice),
          gst: Number(product.gst_percentage ?? 0)
        });
      }
    }

    return result;
  }

  /* ==========================================
     CREATE PRODUCT ROW
  ========================================== */

  const checkoutPreviousQty = new Map();
  function createItemRow(product, quantity) {
    const row = document.createElement("div");
    row.className = "checkout-item foodnati-checkout-item";

    const details = document.createElement("div");
    details.className = "checkout-item-details foodnati-checkout-item-details";

   
const name = document.createElement("div");
name.className = "checkout-item-name foodnati-checkout-item-name";

if (
  product.veg_or_nonveg === "Yes" ||
  product.veg_or_nonveg === "No"
) {
  const icon = document.createElement("span");

  icon.className =
    product.veg_or_nonveg === "Yes"
      ? "checkout-veg-icon"
      : "checkout-nonveg-icon";

  icon.setAttribute(
    "aria-label",
    product.veg_or_nonveg === "Yes"
      ? "Vegetarian"
      : "Non-Vegetarian"
  );

  name.appendChild(icon);
}

const productTitle = document.createElement("span");
productTitle.className = "checkout-product-title";
productTitle.textContent = product.name;

name.appendChild(productTitle);


    const unit = document.createElement("div");
    unit.className = "checkout-item-unit foodnati-checkout-item-unit";
    unit.textContent = product.unit;

    details.append(name, unit);

    const qtyBox = document.createElement("div");
    qtyBox.className = "checkout-qty foodnati-checkout-qty";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.innerHTML = '<i class="fa-solid fa-minus" aria-hidden="true"></i>';
    minus.setAttribute(
      "aria-label",
      "Decrease " + product.name
    );

    const count = document.createElement("span");
    count.className = 'fc-roll-window';
    count.setAttribute('aria-live','polite');
    const previous = checkoutPreviousQty.get(product.key);
    checkoutPreviousQty.set(product.key, quantity);
    const digit = document.createElement('span');
    digit.textContent = quantity;
    if (previous > 0 && previous !== quantity) {
      const old = document.createElement('span');
      old.textContent = previous;
      old.setAttribute('aria-hidden','true');
      const up = quantity > previous;
      old.className = up ? 'fc-out-up' : 'fc-out-down';
      digit.className = up ? 'fc-in-up' : 'fc-in-down';
      count.append(old);
      setTimeout(() => old.remove(), 200);
    }
    count.append(digit);

    const plus = document.createElement("button");
    plus.type = "button";
    plus.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i>';
    plus.setAttribute(
      "aria-label",
      "Increase " + product.name
    );

    function changeQuantity(delta) {
      const api = window.foodnatiCart;

      if (!api?.setQuantity || !api?.getQuantity) {
        console.error("Main cart is not ready");
        return;
      }

      const current = api.getQuantity(
        product.productId,
        product.restaurantId
      );

      const next = Math.max(0, current + delta);

      if (typeof window.mithaiHaptic === "function") {
        window.mithaiHaptic();
      }

      
api.setQuantity(
  product.productId,
  product.restaurantId,
  next
);

// Close checkout only after removing the last item
if (delta < 0 && next === 0) {

  const remainingItems = getCartEntries();

  if (remainingItems.length === 0) {
    window.closeFoodnatiCheckout?.();
  }

}

    }

    minus.addEventListener("click", () => {
      changeQuantity(-1);
    });

    plus.addEventListener("click", () => {
      changeQuantity(1);
    });

    qtyBox.append(minus, count, plus);

    const price = document.createElement("div");
    price.className = "checkout-item-price foodnati-checkout-item-price";

    setCurrencyText(price, formatPrice(
      product.price * quantity
    ));

    row.append(details, qtyBox, price);

    return row;
  }

  /* ==========================================
     RENDER CART ITEMS
  ========================================== */

  // Checkout bill uses existing cart, saved app location, and restaurant coordinates.
  const FREE_LIMIT = 250;
  function billText(id, value) {
    const el = document.getElementById(id);
    if (el) setCurrencyText(el, value);
  }
  const billStyle = document.createElement('style');
  billStyle.textContent = `
    #foodnatiBillCard .foodnati-bill-discount-row { display: none; }
    #foodnatiBillCard .foodnati-bill-discount-row.fc-has-coupon { display: flex !important; }
    #foodnatiBillCard .fc-coupon-note {
      display: flex !important;
      flex-direction: column !important;
      align-items: flex-start !important;
      justify-content: center !important;
      gap: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      line-height: 1.15 !important;
    }
    #foodnatiBillCard .fc-coupon-note > span,
    #foodnatiBillCard .fc-coupon-note > :not(.fc-remove-coupon) {
      display: block !important;
      margin: 0 !important;
      padding: 0 !important;
      line-height: 1.15 !important;
    }
    #foodnatiBillCard .fc-remove-coupon {
      display: block !important;
      margin: 1px 0 0 !important;
      padding: 0 !important;
      border: 0 !important;
      background: transparent !important;
      color: #888;
      font: 400 10px/1.1 Poppins, Arial, sans-serif !important;
      text-align: left;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    #foodnatiBillCard .fc-remove-coupon:active { opacity: .6; }
    #foodnatiBillCard .foodnati-bill-loading {
      display:inline-block; width:65px; height:14px; border-radius:5px;
      vertical-align:middle; color:transparent !important;
      background:linear-gradient(90deg,#eeeeee 0%,#f8f8f8 45%,#eeeeee 85%);
      background-size:200% 100%; animation:foodnatiCheckoutShimmer 1.3s ease-in-out infinite;
    }
    #foodnatiBillCard .foodnati-bill-loading.small {width:40px}
    @media(prefers-reduced-motion:reduce){#foodnatiBillCard .foodnati-bill-loading{animation:none}}
  `;
  document.head.appendChild(billStyle);
  function showBillLoading() {
    const ids = ['foodnatiBillItemTotal','foodnatiBillTax','foodnatiDeliveryKm',
      'foodnatiDeliveryFee','foodnatiBillFinalTotal','foodnatiHeaderTotal'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) {el.textContent = ''; el.classList.add('foodnati-bill-loading');}
    });
    ['foodnatiOriginalTotal','foodnatiDeliveryOldFee','foodnatiBillSavings'].forEach(id => billText(id,''));
    const note = document.querySelector('#foodnatiBillCard .foodnati-bill-delivery-note');
    if (note) note.textContent = 'Calculating delivery...';
  }
  function stopBillLoading() {
    document.querySelectorAll('#foodnatiBillCard .foodnati-bill-loading').forEach(el => el.classList.remove('foodnati-bill-loading'));
  }
  function haversineKm(a, b, c, d) {
    const rad = Math.PI / 180;
    const deltaLat = (c - a) * rad;
    const deltaLon = (d - b) * rad;
    const h = Math.sin(deltaLat / 2) ** 2 +
      Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Requested bands: 1m–1km ₹13; 1.1km ₹14; 1.2km ₹15, etc.
  function deliveryCharge(km) {
    if (!Number.isFinite(km) || km < 0) return null;
    if (km <= 1) return 13;
    return 13 + Math.ceil((km - 1) * 10 - 1e-9);
  }
  function syncCouponBillRow(isApplied, coupon) {
    const value = document.getElementById('foodnatiBillDiscount');
    if (!value) return;
    const row = value.closest('.foodnati-bill-discount-row') || value.parentElement?.parentElement;
    if (!row) return;
    row.classList.toggle('fc-has-coupon', isApplied);
    row.style.display = isApplied ? 'flex' : 'none';
    let note = row.querySelector('.fc-coupon-note');
    if (!note) {
      const label = [...row.querySelectorAll('*')].find(el =>
        el.children.length === 0 && /extra discount for you/i.test(el.textContent || '')
      );
      if (label) {
        note = document.createElement('div');
        note.className = 'fc-coupon-note';
        label.parentNode.insertBefore(note, label);
        note.appendChild(label);
      } else {
        note = document.createElement('div');
        note.className = 'fc-coupon-note';
        row.insertBefore(note, row.firstChild);
        const heading = document.createElement('span');
        heading.textContent = 'Extra discount for you';
        note.appendChild(heading);
      }
    }
    let remove = note.querySelector('.fc-remove-coupon');
    if (!remove) {
      remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'fc-remove-coupon';
      remove.textContent = 'Tap to remove';
      remove.addEventListener('click', () => {
        window.foodnatiAppliedCoupon = null;
        window.dispatchEvent(new Event('foodnati:coupon-cleared'));
        updateRealBill();
      });
      note.appendChild(remove);
    }
    remove.hidden = !isApplied;
    if (isApplied && coupon) remove.setAttribute('aria-label', 'Remove coupon ' + coupon.code);
  }

  function updateRealBill() {
    stopBillLoading();
    const entries = getCartEntries();
    const complete = entries.length > 0 && entries.every(e => productsCache.has(e.key));
    const subtotal = entries.reduce((sum, e) =>
      sum + (productsCache.get(e.key)?.price || 0) * e.quantity, 0);
    // Expose subtotal only when every cart item has a verified price.
    window.foodnatiCheckoutSubtotal = complete ? subtotal : null;
    window.dispatchEvent(new Event('foodnati:checkout-subtotal-changed'));
    // Promotional savings display only (demo values, not verified menu prices).
    // Stable per product; changing quantity adjusts savings proportionally.
    const savingsChoices = [10, 20, 30, 40];
    const menuSavings = complete ? entries.reduce((sum, e) => {
      const index = Math.abs((e.productId * 7 + e.restaurantId * 11) % savingsChoices.length);
      return sum + savingsChoices[index] * e.quantity;
    }, 0) : 0;
    const tax = entries.reduce((sum, e) => {
      const p = productsCache.get(e.key);
      return sum + (p ? p.price * e.quantity * (p.gst || 0) / 100 : 0);
    }, 0);
    const appLocation = window.APP_LOCATION || {};
    let latRaw = appLocation.latitude;
    let lonRaw = appLocation.longitude;
    if (latRaw == null || lonRaw == null || latRaw === '' || lonRaw === '') {
      try {
        latRaw = localStorage.getItem('mithaiUserLat');
        lonRaw = localStorage.getItem('mithaiUserLon');
      } catch (_) { latRaw = null; lonRaw = null; }
    }
    const userLat = latRaw == null || latRaw === '' ? NaN : Number(latRaw);
    const userLon = lonRaw == null || lonRaw === '' ? NaN : Number(lonRaw);
    const restaurants = [...new Set(entries.map(e => e.restaurantId))];
    let distanceKm = 0;
    let distanceReady = Number.isFinite(userLat) && Number.isFinite(userLon) &&
      Math.abs(userLat) <= 90 && Math.abs(userLon) <= 180 && restaurants.length === 1;
    if (distanceReady) {
      const coords = restaurantCoords.get(restaurants[0]);
      const lat = coords?.lat == null || coords.lat === '' ? NaN : Number(coords.lat);
      const lon = coords?.lon == null || coords.lon === '' ? NaN : Number(coords.lon);
      distanceReady = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
      if (distanceReady) distanceKm = haversineKm(userLat, userLon, lat, lon);
    }
    const free = complete && subtotal >= FREE_LIMIT;
    const normalFee = distanceReady ? deliveryCharge(distanceKm) : null;
    const canPay = complete && (free || distanceReady);
    const fee = free ? 0 : normalFee;
    // Only one eligible coupon; auto-remove if cart falls below threshold.
    let coupon = window.foodnatiAppliedCoupon;
    if (coupon && (!complete || subtotal < Number(coupon.minOrder))) {
      window.foodnatiAppliedCoupon = null;
      coupon = null;
      window.dispatchEvent(new Event('foodnati:coupon-cleared'));
    }
    const couponDiscount = coupon ? Math.min(subtotal, Number(coupon.discount) || 0) : 0;
    const totalDisplay = canPay ? formatPrice(Math.max(0, subtotal + tax + fee - couponDiscount)) : '—';
    billText('foodnatiBillItemTotal', complete ? formatPrice(subtotal) : '—');
    billText('foodnatiBillTax', complete ? formatPrice(tax) : '—');
    billText('foodnatiDeliveryKm', distanceReady ? distanceKm.toFixed(2) : '—');
    billText('foodnatiDeliveryFee', free ? 'FREE' : complete && distanceReady ? formatPrice(fee) : '—');
    const deliveryFeeEl = document.getElementById('foodnatiDeliveryFee');
    if (deliveryFeeEl) {
      if (free) deliveryFeeEl.style.setProperty('color', '#008B3E', 'important');
      else deliveryFeeEl.style.removeProperty('color');
    }
    billText('foodnatiDeliveryOldFee', free && normalFee !== null ? formatPrice(normalFee) : '');
    billText('foodnatiBillDiscount', couponDiscount ? '-'+formatPrice(couponDiscount) : '');
    syncCouponBillRow(couponDiscount > 0, coupon);
    billText('foodnatiBillFinalTotal', totalDisplay);
    billText('foodnatiHeaderTotal', totalDisplay);
    // Keep To Pay unchanged. Savings are an informational promo display.
    const deliverySavings = free && normalFee !== null ? normalFee : 0;
    const totalSavings = menuSavings + deliverySavings + couponDiscount;
    billText('foodnatiOriginalTotal', '');
    billText('foodnatiBillSavings', complete && totalSavings > 0
      ? formatPrice(totalSavings) + ' saved on the total!'
      : '');
    const note = document.querySelector('#foodnatiBillCard .foodnati-bill-delivery-note');
    if (note) setCurrencyText(note, free ? 'FREE Delivery unlocked!' :
      complete ? 'Shop for ' + formatPrice(Math.max(0, FREE_LIMIT - subtotal)) + ' more to unlock FREE delivery' :
      'Add items to unlock FREE delivery');
  }

  function renderCheckoutItems() {
    const entries = getCartEntries();
    document.getElementById("checkoutRestaurantItems").textContent = entries.reduce((n,e)=>n+e.quantity,0)+" items";
    for (const key of checkoutPreviousQty.keys()) {
      if (!entries.some(e => e.key === key)) checkoutPreviousQty.delete(key);
    }

    list.replaceChildren();
    list.setAttribute("aria-busy", "false");
    updateRealBill();

    if (!entries.length) {
      showMessage("Your cart is empty");
      return;
    }

    let missing = false;

    for (const entry of entries) {
      const product = productsCache.get(entry.key);

      if (!product) {
        missing = true;
        continue;
      }

      list.appendChild(
        createItemRow(product, entry.quantity)
      );
    }

    if (missing) {
      const note = document.createElement("p");

      note.textContent =
        "Some cart items could not be loaded.";

      note.style.cssText = `
        padding: 10px 0;
        font-size: 12px;
        color: #888;
      `;

      list.appendChild(note);
    }
  }

  /* ==========================================
     REFRESH CHECKOUT
  ========================================== */

  async function refreshCheckout(forceFetch = false) {
    const entries = getCartEntries();

    if (!entries.length) {
      ++loadVersion;
      productsCache.clear();
      renderCheckoutItems();
      return;
    }

    const missingProducts = entries.some(
      item => !productsCache.has(item.key)
    );

    if (!forceFetch && !missingProducts) {
      ++loadVersion;
      renderCheckoutItems();
      return;
    }

    const version = ++loadVersion;

    // Show shimmer immediately
    showCheckoutShimmer(
      Math.min(Math.max(entries.length, 2), 5)
    );

    try {
      const products = await loadCartProducts(entries, version);

      if (version !== loadVersion) return;

      productsCache = products;

      renderCheckoutItems();

    } catch (error) {
      if (version !== loadVersion) return;

      console.error(
        "Checkout loading failed:",
        error
      );

      showMessage(
        "Unable to load cart items. Please try again."
      );
      stopBillLoading();
      updateRealBill();
    }
  }

  /* ==========================================
     OPEN CHECKOUT
  ========================================== */

  function openCheckout() {
    const city = document.getElementById(
      "locationName"
    );

    const address = document.getElementById(
      "locationAddress"
    );

    const checkoutCity = document.getElementById(
      "foodnatiCheckoutCity"
    );

    const checkoutAddress = document.getElementById(
      "foodnatiCheckoutAddress"
    );

    if (checkoutCity) {
      checkoutCity.textContent =
        city?.textContent.trim() || "";
    }

    if (checkoutAddress) {
      checkoutAddress.textContent =
        address?.textContent.trim() || "";
    }

    screen.classList.add("is-open");
    document.documentElement.classList.add("fn-checkout-active");

    refreshCheckout(true);
  }

  /* ==========================================
     CLOSE CHECKOUT
  ========================================== */

  window.closeFoodnatiCheckout = function () {
    if (!screen.classList.contains("is-open")) return;
    ++loadVersion;
    if (screen.contains(document.activeElement)) document.activeElement.blur();
    screen.classList.remove("is-open");
    document.documentElement.classList.remove("fn-checkout-active");
  };

  /* ==========================================
     CHECKOUT BUTTON
  ========================================== */

  checkoutButton?.addEventListener(
    "click",
    openCheckout
  );

  /* ==========================================
     SYNC MAIN CART QUANTITY CHANGES
  ========================================== */

  document.addEventListener(
    "foodnati:cartchange",
    () => {
      if (!screen.classList.contains("is-open")) {
        return;
      }

      refreshCheckout(false);
    }
  );

  window.addEventListener('foodnati:coupon-selected', () => {
    if (screen.classList.contains('is-open')) updateRealBill();
  });

  function syncCheckoutLocation() {
    if (!screen.classList.contains("is-open")) return;
    for (const [target, source] of [["foodnatiCheckoutCity", "locationName"], ["foodnatiCheckoutAddress", "locationAddress"]]) {
      const el = document.getElementById(target);
      if (el) el.textContent = document.getElementById(source)?.textContent.trim() || "";
    }
    updateRealBill();
  }
  window.addEventListener("foodnati:location-updated", syncCheckoutLocation);
  if (/Android/i.test(navigator.userAgent)) {
    window.addEventListener("foodnatiLocationUpdated", syncCheckoutLocation);
    screen.addEventListener("click", event => {
      if (!event.target.closest(".foodnati-checkout-location")) return;
      const bridge = window.FoodnatiAndroid;
      if (typeof bridge?.openLocationPicker !== "function") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      bridge.openLocationPicker();
    }, true);
  }
  window.refreshFoodnatiCheckout = function () {
    return refreshCheckout(true);
  };

})();


(() => {
    const check = document.getElementById('foodnatiCooking');
    const panel = document.getElementById('foodnatiCookingPanel');
    const input = document.getElementById('foodnatiCookingText');
    const save = document.getElementById('foodnatiCookingSave');
    const checkout = document.getElementById('foodnatiCheckoutScreen');
    const scroller = checkout.querySelector('.foodnati-checkout-content');
    const viewport = window.visualViewport;
    let normalHeight = 0, frame = 0, wasOpen = false;
    function adjustKeyboard() {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            const open = checkout.classList.contains('is-open');
            document.documentElement.classList.toggle('fn-checkout-active', open);
            if (!open) {
                normalHeight = 0;
                checkout.classList.remove('fn-keyboard-open');
                checkout.style.removeProperty('--fn-viewport-height');
                checkout.style.removeProperty('--fn-viewport-top');
                return;
            }
            const height = viewport?.height || window.innerHeight;
            const top = Math.max(0, (viewport?.pageTop ?? window.scrollY));
            const focused = document.activeElement === input;
            normalHeight = Math.max(normalHeight, height);
            const keyboard = (focused || checkout.classList.contains('fn-keyboard-open')) && normalHeight - height > 80;
            checkout.classList.toggle('fn-keyboard-open', keyboard);
            checkout.style.setProperty('--fn-viewport-height', height + 'px');
            checkout.style.setProperty('--fn-viewport-top', top + 'px');
            if (focused && keyboard) {
                const bounds = scroller.getBoundingClientRect();
                const target = input.getBoundingClientRect();
                if (target.bottom > bounds.bottom - 16) scroller.scrollTop += target.bottom - bounds.bottom + 16;
                else if (target.top < bounds.top + 12) scroller.scrollTop -= bounds.top + 12 - target.top;
            }
        });
    }
    input.addEventListener('focus', adjustKeyboard);
    input.addEventListener('blur', adjustKeyboard);
    viewport?.addEventListener('resize', adjustKeyboard);
    viewport?.addEventListener('scroll', adjustKeyboard);
    window.addEventListener('resize', adjustKeyboard);
    window.addEventListener('scroll', adjustKeyboard, {passive:true});
    window.addEventListener('orientationchange', () => { normalHeight = 0; adjustKeyboard(); });
    new MutationObserver(() => {
        const open = checkout.classList.contains('is-open');
        if (open !== wasOpen) { wasOpen = open; adjustKeyboard(); }
    }).observe(checkout, {attributes:true, attributeFilter:['class']});
    adjustKeyboard();

    let saved = '';
    let editing = true;
    let saving = false;
    function sync() {
        panel.hidden = !check.checked;
        window.foodnatiCookingRequest = check.checked ? saved : '';
        input.readOnly = saving || !editing;
        save.disabled = saving || (editing && !input.value.trim());
        save.setAttribute('aria-busy', String(saving));
        save.setAttribute('aria-label', saving ? 'Saving request' : editing ? 'Save request' : 'Edit request');
        if (saving) {
            save.innerHTML = '<span class="foodnati-cooking-spinner" aria-hidden="true"></span>';
        } else {
            save.textContent = editing ? 'Save' : 'Edit';
        }
    }
    check.addEventListener('change', sync);
    input.addEventListener('input', sync);
    save.addEventListener('click', () => {
        if (saving) return;
        if (!editing) {
            editing = true;
            sync();
            input.focus();
            return;
        }
        const value = input.value.trim();
        if (!value) return;
        saving = true;
        input.blur();
        sync();
        setTimeout(() => {
            saved = value;
            input.value = value;
            saving = false;
            editing = false;
            sync();
        }, 650);
    });
    sync();
})();

(function () {
    const byId = id => document.getElementById(id);
    const row = byId('foodnatiContactRow'), divider = byId('foodnatiContactDivider');
    const name = byId('foodnatiContactName'), phone = byId('foodnatiContactPhone');
    // Temporary preview contact; replace with authenticated user data before production.
    function syncContact(){let u=null;try{u=window.mithaiGetLoggedInUser?.()||null}catch(_){} const mobile=String(u?.mobile||u?.phone||u?.phone_number||u?.mobile_number||'').trim(); const customer=String(u?.name||'').trim(); row.hidden=divider.hidden=!mobile; name.textContent=customer?customer+',':''; phone.textContent=mobile; window.foodnatiDeliveryContact=mobile?{name:customer,mobile}:null;} syncContact(); for(const e of ['pageshow','storage','mithaiDemoLoginSuccess','mithaiDemoLogout'])window.addEventListener(e,syncContact);
    const check = byId('foodnatiDeliveryRequest'), options = byId('foodnatiDeliveryOptions');
    const chips = [...options.querySelectorAll('button')];
    function syncOptions() {
        options.hidden = !check.checked;
        window.foodnatiDeliveryRequests = check.checked ? chips.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim()) : [];
    }
    check.addEventListener('change', syncOptions);
    chips.forEach(b => b.addEventListener('click', () => { b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); syncOptions(); }));
    syncOptions();

    // Decorative image below the entire delivery request box.
    const deliveryBox = check.closest('.foodnati-delivery-box');
    if (deliveryBox && !byId('foodnatiCheckoutVeggies')) {
        const image = document.createElement('img');
        image.id = 'foodnatiCheckoutVeggies';
        image.src = 'mithai-local://images/vegies.png';
        image.alt = '';
        image.style.cssText = 'display:block;width:180px;max-width:70%;height:auto;object-fit:contain;margin:18px auto 20px;pointer-events:none;';
        image.addEventListener('error', () => { image.style.display = 'none'; });
        deliveryBox.insertAdjacentElement('afterend', image);
    }
})();


(() => {
 const footer=document.querySelector('.foodnati-pay-bottom'), content=document.querySelector('.foodnati-checkout-content');
 if (!footer || !content) return;
 const resize=()=>{if(footer.offsetHeight) content.style.bottom=footer.offsetHeight+'px';};
 if(window.ResizeObserver) new ResizeObserver(resize).observe(footer);
 window.addEventListener('resize',resize); resize();
})();


}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initFoodnatiCheckout,{once:true});else initFoodnatiCheckout();