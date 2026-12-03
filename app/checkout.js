

document.addEventListener("DOMContentLoaded", function () {

  const checkoutBtn = document.getElementById("foodnatiCheckoutBtn");

  if (!checkoutBtn) {
    console.error("Checkout button not found");
    return;
  }

  checkoutBtn.addEventListener("click", function () {

    const screen = document.getElementById("foodnatiCheckoutScreen");

    if (!screen) {
      console.error("Checkout screen not found");
      return;
    }

    const city = document.getElementById("locationName");
    const address = document.getElementById("locationAddress");

    document.getElementById("foodnatiCheckoutCity").textContent =
      city?.textContent.trim() || "";

    document.getElementById("foodnatiCheckoutAddress").textContent =
      address?.textContent.trim() || "";

    screen.classList.add("is-open");
  });

});

function closeFoodnatiCheckout() {
  document.getElementById("foodnatiCheckoutScreen")
    ?.classList.remove("is-open");
}

/* ==========================================
   FOODNATI CHECKOUT
   REAL CART + LOADING SHIMMER
========================================== */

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

  async function loadCartProducts(entries) {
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
            "restaurant_id,restaurant_name,products,restaurant_latitude,restaurant_longitude"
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
    row.className = "checkout-item";

    const details = document.createElement("div");
    details.className = "checkout-item-details";

   
const name = document.createElement("div");
name.className = "checkout-item-name";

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
    unit.className = "checkout-item-unit";
    unit.textContent = product.unit;

    details.append(name, unit);

    const qtyBox = document.createElement("div");
    qtyBox.className = "checkout-qty";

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
    price.className = "checkout-item-price";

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
      const products = await loadCartProducts(entries);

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

    refreshCheckout(true);
  }

  /* ==========================================
     CLOSE CHECKOUT
  ========================================== */

  window.closeFoodnatiCheckout = function () {
    screen.classList.remove("is-open");
    ++loadVersion;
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

  window.refreshFoodnatiCheckout = function () {
    return refreshCheckout(true);
  };

})();

/* ==========================================
   FOODNATI CHECKOUT EXTRA ACTIONS
========================================== */

document.addEventListener("DOMContentLoaded", function () {

  const addItemsBtn = document.getElementById("foodnatiAddItems");

  const cookingBtn = document.getElementById("foodnatiCookingRequest");
  const overlay = document.getElementById("foodnatiCookingOverlay");
  const closeBtn = document.getElementById("foodnatiCookingClose");
  const doneBtn = document.getElementById("foodnatiCookingDone");
  const input = document.getElementById("foodnatiCookingInput");

  /* ADD ITEMS - CLOSE CHECKOUT */

  if (addItemsBtn) {
    addItemsBtn.addEventListener("click", function () {
      if (typeof window.closeFoodnatiCheckout === "function") {
        window.closeFoodnatiCheckout();
      } else {
        document.getElementById("foodnatiCheckoutScreen")
          ?.classList.remove("is-open");
      }
    });
  }

  if (!cookingBtn || !overlay || !closeBtn || !doneBtn || !input) return;

  let closeTimer = null;

  function closeCookingSheet() {
    clearTimeout(closeTimer);
    overlay.classList.remove("is-open");
    input.blur();
  }

  /* OPEN COOKING SHEET */

  cookingBtn.addEventListener("click", function () {
    clearTimeout(closeTimer);

    doneBtn.textContent = "Done";
    doneBtn.disabled = false;

    input.value =
      sessionStorage.getItem("foodnati_cooking_request") || "";

    overlay.classList.add("is-open");
  });

  /* DOWN ARROW CLOSE */

  closeBtn.addEventListener("click", closeCookingSheet);

  /* OUTSIDE CLICK CLOSE */

  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) {
      closeCookingSheet();
    }
  });

  /* DONE -> THANKS! -> CLOSE */

  doneBtn.addEventListener("click", function () {
    const request = input.value.trim();

    if (request) {
      sessionStorage.setItem("foodnati_cooking_request", request);
    } else {
      sessionStorage.removeItem("foodnati_cooking_request");
    }

    doneBtn.textContent = "Thanks!";
    doneBtn.disabled = true;
    input.blur();

    closeTimer = setTimeout(function () {
      closeCookingSheet();
    }, 800);
  });

});


/* ==========================================
   FOODNATI CHECKOUT EXTRA ACTIONS
========================================== */

document.addEventListener("DOMContentLoaded", function () {

  const checkout = document.getElementById("foodnatiCheckoutScreen");
  const addItemsBtn = document.getElementById("foodnatiAddItems");
  const cookingBtn = document.getElementById("foodnatiCookingRequest");

  const overlay = document.getElementById("foodnatiCookingOverlay");
  const sheet = document.getElementById("foodnatiCookingSheet");
  const doneBtn = document.getElementById("foodnatiCookingDone");
  const input = document.getElementById("foodnatiCookingInput");

  /* ADD ITEMS -> CLOSE CHECKOUT */

  addItemsBtn?.addEventListener("click", function () {
    if (typeof window.closeFoodnatiCheckout === "function") {
      window.closeFoodnatiCheckout();
    } else {
      checkout?.classList.remove("is-open");
    }
  });

  if (!cookingBtn || !overlay || !sheet || !doneBtn || !input) return;

  let closeTimer = null;
  let startY = null;
  let startX = null;
  let dragDistance = 0;
  let dragging = false;

  /* OPEN */

  function openCookingSheet() {
    clearTimeout(closeTimer);

    doneBtn.textContent = "Done";
    doneBtn.disabled = false;

    input.value =
      sessionStorage.getItem("foodnati_cooking_request") || "";

    sheet.style.transform = "";
    overlay.classList.add("is-open");
  }

  /* CLOSE */

  function closeCookingSheet() {
    clearTimeout(closeTimer);

    input.blur();
    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";

    overlay.classList.remove("is-open");

    startY = null;
    startX = null;
    dragDistance = 0;
    dragging = false;
  }

  cookingBtn.addEventListener("click", openCookingSheet);

  /* OUTSIDE CLICK CLOSE */

  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) {
      closeCookingSheet();
    }
  });

  /* DONE -> THANKS! -> CLOSE */

  doneBtn.addEventListener("click", function () {
    const request = input.value.trim();

    if (request) {
      sessionStorage.setItem("foodnati_cooking_request", request);
    } else {
      sessionStorage.removeItem("foodnati_cooking_request");
    }

    doneBtn.textContent = "Thanks!";
    doneBtn.disabled = true;
    input.blur();

    closeTimer = setTimeout(closeCookingSheet, 800);
  });

  /* SWIPE DOWN TO CLOSE */

  sheet.addEventListener("touchstart", function (e) {
    if (!overlay.classList.contains("is-open")) return;
    if (e.touches.length !== 1) return;

    // Keep textarea and Done button working normally.
    if (e.target.closest("textarea, button")) return;

    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    dragDistance = 0;
    dragging = false;
  }, { passive: true });

  sheet.addEventListener("touchmove", function (e) {
    if (startY === null || e.touches.length !== 1) return;

    const dy = e.touches[0].clientY - startY;
    const dx = e.touches[0].clientX - startX;

    if (Math.abs(dx) > Math.abs(dy)) return;
    if (dy <= 0) return;

    dragDistance = dy;
    dragging = true;

    if (e.cancelable) e.preventDefault();

    sheet.classList.add("is-dragging");
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: false });

  sheet.addEventListener("touchend", function () {
    if (startY === null) return;

    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";

    if (dragging && dragDistance > 80) {
      closeCookingSheet();
    }

    startY = null;
    startX = null;
    dragDistance = 0;
    dragging = false;
  }, { passive: true });

  sheet.addEventListener("touchcancel", function () {
    sheet.classList.remove("is-dragging");
    sheet.style.transform = "";

    startY = null;
    startX = null;
    dragDistance = 0;
    dragging = false;
  }, { passive: true });

});

/* ==========================================
   FOODNATI DELIVERY INSTRUCTIONS
   ANDROID + IOS HAPTIC SUPPORT
========================================== */

document.addEventListener("DOMContentLoaded", function () {

  const toggle = document.getElementById("foodnatiDeliveryToggle");
  const content = document.getElementById("foodnatiDeliveryContent");
  const box = document.querySelector(".foodnati-delivery-box");

  if (!toggle || !content || !box) return;

  const options = box.querySelectorAll(".foodnati-delivery-option");
  const STORAGE_KEY = "foodnati_delivery_instruction";

  /* ========================================
     NATIVE HAPTIC BRIDGE
  ======================================== */

  function foodnatiHaptic() {

    try {
      // iOS WKWebView bridge
      const ios =
        window.webkit?.messageHandlers?.haptic;

      if (ios && typeof ios.postMessage === "function") {
        ios.postMessage("light");
        return;
      }

      // Android WebView bridge
      if (
        window.Android &&
        typeof window.Android.vibrate === "function"
      ) {
        window.Android.vibrate(20);
        return;
      }

      // Android alternative bridge
      if (
        window.Android &&
        typeof window.Android.haptic === "function"
      ) {
        window.Android.haptic("light");
        return;
      }

      // Supported browser fallback
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(15);
      }

    } catch (error) {
      console.warn("Haptic unavailable:", error);
    }

  }

  /* ========================================
     OPEN BY DEFAULT
  ======================================== */


/* CLOSED BY DEFAULT */

content.hidden = true;
box.classList.remove("is-open");
toggle.setAttribute("aria-expanded", "false");

  /* ========================================
     DROPDOWN + HAPTIC
  ======================================== */

  toggle.addEventListener("click", function () {

    foodnatiHaptic();

    const opening = content.hidden;

    content.hidden = !opening;
    box.classList.toggle("is-open", opening);
    toggle.setAttribute("aria-expanded", String(opening));

  });

  /* ========================================
     RESTORE SAVED SELECTION
  ======================================== */

  let selected =
    sessionStorage.getItem(STORAGE_KEY) || "";

  function updateSelection() {

    options.forEach(function (option) {

      const active =
        option.dataset.instruction === selected;

      option.classList.toggle("is-selected", active);
      option.setAttribute("aria-pressed", String(active));

    });

  }

  updateSelection();

  /* ========================================
     CARD SELECTION + HAPTIC
  ======================================== */

  options.forEach(function (option) {

    option.addEventListener("click", function () {

      foodnatiHaptic();

      const value = option.dataset.instruction;

      // Tap again to deselect
      selected = selected === value ? "" : value;

      if (selected) {
        sessionStorage.setItem(STORAGE_KEY, selected);
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }

      updateSelection();

    });

  });

});

(() => {
  const screen = document.getElementById("foodnatiCheckoutScreen");
  if (!screen) return;

  const elements = [
    ".foodnati-checkout-safe",
    ".foodnati-checkout-header",
    ".foodnati-checkout-banner"
  ];

  elements.forEach(selector => {
    const el = screen.querySelector(selector);
    if (el) el.style.removeProperty("transform");
  });

  screen.classList.remove("foodnati-top-fixed");
})();
(function () {
  'use strict';

  function text(value) {
    return typeof value === 'string' || typeof value === 'number'
      ? String(value).trim()
      : '';
  }

  function first(...values) {
    return values.map(text).find(Boolean) || '';
  }

  function updateOrderingTo(location) {
    const box = document.getElementById('foodnatiOrderingTo');
    if (!box) return;

    const data = location && typeof location === 'object'
      ? location
      : {};

    const form = data.addressForm || data.formDetails || {};

    const name = first(
      data.recipientName, data.customerName,
      form.recipientName, form.customerName
    );

    const phone = first(
      data.mobileNumber, data.phoneNumber,
      data.mobile, data.phone,
      form.mobileNumber, form.phoneNumber
    );

    const address = first(
      data.fullAddress, data.address,
      form.fullAddress, form.address
    ) || [
      first(data.doorNumber, form.doorNumber),
      first(data.buildingName, form.buildingName),
      first(data.roomNumber, form.roomNumber),
      first(data.streetName, form.streetName),
      first(data.city, form.city)
    ].filter(Boolean).join(', ');

    const fields = [
      ['foodnatiOrderingName', name],
      ['foodnatiOrderingPhone', phone],
      ['foodnatiOrderingAddress', address]
    ];

    fields.forEach(([id, value]) => {
      const element = document.getElementById(id);
      if (!element) return;
      element.textContent = value;
      element.hidden = !value;
    });

    box.hidden = !(name || phone || address);
  }

  window.updateFoodnatiOrderingTo = updateOrderingTo;

  // Existing Xcode bridge data.
  function refresh() {
    updateOrderingTo(window.APP_LOCATION);
  }

  // Preserve existing location callback.
  const previousCallback = window.onAppLocationReceived;

  window.onAppLocationReceived = function (location) {
    if (typeof previousCallback === 'function') {
      previousCallback.apply(this, arguments);
    }

    updateOrderingTo(window.APP_LOCATION || location);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refresh);
  } else {
    refresh();
  }

  window.addEventListener('pageshow', refresh);
  window.addEventListener('foodnati:location-updated', refresh);
})();
/* ==========================================
   FOODNATI CHEF REQUEST
   DISPLAY + EDIT + DELETE
========================================== */

document.addEventListener("DOMContentLoaded", function () {

  const STORAGE_KEY = "foodnati_cooking_request";

  const chefBox = document.getElementById("foodnatiChefBox");
  const requestText = document.getElementById("foodnatiChefRequestText");

  const editBtn = document.getElementById("foodnatiChefEdit");
  const deleteBtn = document.getElementById("foodnatiChefDelete");

  const cookingBtn = document.getElementById("foodnatiCookingRequest");
  const cookingInput = document.getElementById("foodnatiCookingInput");
  const cookingDone = document.getElementById("foodnatiCookingDone");
  const checkoutBtn = document.getElementById("foodnatiCheckoutBtn");

  if (!chefBox || !requestText) return;

  /* DISPLAY SAVED REQUEST */

  function updateChefBox() {
    const request =
      sessionStorage.getItem(STORAGE_KEY)?.trim() || "";

    requestText.textContent = request;
    chefBox.hidden = !request;
  }

  /* EDIT - OPEN EXISTING COOKING POPUP */

  editBtn?.addEventListener("click", function () {
    if (!cookingBtn) return;

    cookingBtn.click();

    if (cookingInput) {
      cookingInput.value =
        sessionStorage.getItem(STORAGE_KEY) || "";
    }
  });

  /* DELETE - REMOVE REQUEST & HIDE BOX */

  deleteBtn?.addEventListener("click", function () {
    sessionStorage.removeItem(STORAGE_KEY);

    if (cookingInput) {
      cookingInput.value = "";
    }

    updateChefBox();
  });

  /* SAVE - REFRESH CHEF BOX */

  cookingDone?.addEventListener("click", function () {
    queueMicrotask(updateChefBox);
  });

  /* CHECKOUT OPEN */

  checkoutBtn?.addEventListener("click", function () {
    updateChefBox();
  });

  /* INITIAL DISPLAY */

  updateChefBox();

});
/* Keep the safe area, location and banner together while scrolling. */
(function () {
  function mountCheckoutStickyTop() {
    const screen = document.getElementById('foodnatiCheckoutScreen');
    if (!screen || screen.querySelector('.fc-sticky-top')) return;
    const safe = screen.querySelector('.foodnati-checkout-safe');
    const header = screen.querySelector('.foodnati-checkout-header');
    const banner = screen.querySelector('.foodnati-checkout-banner');
    if (!safe || !header || !banner || [safe,header,banner].some(el => el.parentElement !== screen)) return;
    const top = document.createElement('div');
    top.className = 'fc-sticky-top';
    safe.before(top);
    top.append(safe, header, banner);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCheckoutStickyTop, {once:true});
  else mountCheckoutStickyTop();
})();
