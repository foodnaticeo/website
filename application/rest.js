
(function () {
  "use strict";

  /* Village city_id -> restaurant mapping (editable) */
  const RESTAURANT_CITY_MAP = { 1: 1, 2: 2 };
  const VILLAGE_CITY_IDS = {
    tanuku: 1, attili: 2
  };
  const RESTAURANT_IDS = Object.keys(RESTAURANT_CITY_MAP).map(Number);
  function activeCityId() {
    const village = String(document.body.dataset.village || '').toLowerCase();
    return VILLAGE_CITY_IDS[village] || null;
  }
  function visibleRestaurantIds() {
    const cityId = activeCityId();
    return cityId == null ? [] : RESTAURANT_IDS.filter(id => RESTAURANT_CITY_MAP[id] === cityId);
  }
  const STAMP_IMAGE = "mithai-local://images/settu.png";

  const root = document.getElementById("restaurants");
  if (!root) return;

  // There are two village containers in index.html with the same
  // restaurants ID. Keep ONE live root so its event listeners, styles,
  // restaurant details, and cart controls continue working in every village.
  const VILLAGE_CONTAINER_IDS = {
    tanuku: "foodnatiTanukuContent",
    attili: "foodnatiAttiliContent"
  };
  function placeRestaurantsInSelectedVillage() {
    const village = String(document.body.dataset.village || "").trim().toLowerCase();
    const destination = document.getElementById(VILLAGE_CONTAINER_IDS[village] || "foodnatiTanukuContent");
    if (!destination) return;
    const placeholder = Array.from(destination.querySelectorAll(".mithai-restaurants-section"))
      .find(el => el !== root);
    if (placeholder) {
      // Remove duplicate ID before moving the live restaurant root.
      placeholder.remove();
    }
    if (!destination.contains(root)) {
      const heading = destination.querySelector(".mithai-restaurants-title-wrap");
      if (heading) heading.insertAdjacentElement("afterend", root);
      else destination.appendChild(root);
    }
    // Ensure no other village section has a duplicate restaurants ID.
    document.querySelectorAll('[id="restaurants"]').forEach(el => {
      if (el !== root) el.removeAttribute("id");
    });
  }
  placeRestaurantsInSelectedVillage();

  /* Compact yellow price tags: restaurant cards and detail cards only. */
  if (!document.getElementById("fn-restaurant-price-tag-style")) {
    const priceStyle = document.createElement("style");
    priceStyle.id = "fn-restaurant-price-tag-style";
    priceStyle.textContent = `
      #restaurants .foodnati-item-price,
      #mr-detail-screen .foodnati-item-price {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: fit-content !important;
        min-width: 0 !important;
        height: auto !important;
        min-height: 0 !important;
        max-width: 100% !important;
        background: #FFE500 !important;
        background-color: #FFE500 !important;
        background-image: none !important;
        color: #111111 !important;
        font-family: Arial, sans-serif !important;
        font-size: 10px !important;
        font-weight: 600 !important;
        line-height: 1.1 !important;
        padding: 3px 6px !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        white-space: nowrap !important;
        clip-path: polygon(0% 0%,100% 0%,96% 10%,100% 20%,96% 30%,100% 40%,96% 50%,100% 60%,96% 70%,100% 80%,96% 90%,100% 100%,0% 100%) !important;
        transform: none !important;
        -webkit-clip-path: polygon(0% 0%,100% 0%,96% 10%,100% 20%,96% 30%,100% 40%,96% 50%,100% 60%,96% 70%,100% 80%,96% 90%,100% 100%,0% 100%) !important;
        -webkit-text-fill-color: #111111 !important;
        box-sizing: border-box !important;
      }
      #restaurants .foodnati-item-card .foodnati-item-bottom,
      #mr-detail-screen .foodnati-item-card .foodnati-item-bottom {
        order: 1 !important;
        margin: 0 0 5px !important;
      }
      #restaurants .foodnati-item-price *,
      #mr-detail-screen .foodnati-item-price * {
        color: inherit !important;
        font: inherit !important;
      }
    `;
    document.head.appendChild(priceStyle);
  }

  function formatFoodnatiPrice(value) {
    const price = Number(value);
    return Number.isFinite(price) ? String(Number(price.toFixed(2))) : "0";
  }

  /* ==========================================
     FOODNATI HAPTICS — Android / iOS / Browser
     One vibration per real user interaction.
  ========================================== */
  function foodnatiRestaurantHaptic() {
    try {
      if (typeof window.mithaiHaptic === "function") {
        window.mithaiHaptic();
        return;
      }
      const ios = window.webkit?.messageHandlers?.haptic;
      if (ios && typeof ios.postMessage === "function") {
        ios.postMessage("light");
        return;
      }
      for (const name of ["Android", "MithaiAndroid", "AndroidBridge"]) {
        const bridge = window[name];
        if (!bridge) continue;
        if (typeof bridge.haptic === "function") {
          bridge.haptic("light");
          return;
        }
        if (typeof bridge.vibrate === "function") {
          bridge.vibrate(15);
          return;
        }
      }
      if (typeof navigator.vibrate === "function") navigator.vibrate(15);
    } catch (error) {
      console.warn("Restaurant haptic unavailable:", error);
    }
  }

  // Capture handles dynamically created restaurant cards and detail screens.
  // Do not listen to touchstart too: that would vibrate twice per tap.
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    if (event.target.closest(".fn-rest-btn")) return;
    const target = event.target.closest(
      "#restaurants .foodnati-item-card, " +
      "#restaurants .mr-restaurant-box:not(.mr-loading-card), " +
      "#mr-detail-screen .mr-detail-back, " +
      "#mr-detail-screen .mr-detail-share, " +
      "#mr-detail-screen .mr-filter-btn, " +
      "#mr-detail-screen .mr-detail-product-card, " +
      "#restaurants .spotlight-sound-btn"
    );
    if (!target || target.closest("button:disabled")) return;
    foodnatiRestaurantHaptic();
  }, { capture: true });

  for (const type of ["pointerdown", "mousedown"]) {
    document.addEventListener(type, event => {
      if (event.target instanceof Element && event.target.closest(".fn-rest-btn")) event.preventDefault();
    }, {capture:true, passive:false});
  }
  const productCache = new Map();
  const restaurantCache = new Map();

  /* ==============================
     HELPERS
  ============================== */

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[ch]);
  }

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

  function safeURL(value) {
  if (!value) return "";

  try {
    const url = new URL(String(value), location.href);

    if (!["http:", "https:", "mithai-local:"].includes(url.protocol)) {
      return "";
    }

    return esc(url.href);
  } catch {
    return "";
  }
}

  /* Use the location already selected by the MITHAI app. No new GPS prompt. */
  function selectedUserCoordinates() {
    const app = window.APP_LOCATION || {};
    let lat = Number(app.latitude);
    let lon = Number(app.longitude);
    if (app.latitude == null || app.longitude == null || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      try {
        const savedLat = localStorage.getItem("mithaiUserLat");
        const savedLon = localStorage.getItem("mithaiUserLon");
        if (savedLat == null || savedLon == null) return null;
        lat = Number(savedLat);
        lon = Number(savedLon);
      } catch (_) { return null; }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat, lon };
  }

  function restaurantDistance(restaurant) {
    const user = selectedUserCoordinates();
    if (!user) return "";
    const rawLat = restaurant.restaurant_latitude;
    const rawLon = restaurant.restaurant_longitude;
    if (rawLat == null || rawLon == null || rawLat === "" || rawLon === "") return "";
    const lat = Number(rawLat), lon = Number(rawLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return "";
    const rad = n => n * Math.PI / 180;
    const a = Math.sin(rad(lat - user.lat) / 2) ** 2 +
      Math.cos(rad(user.lat)) * Math.cos(rad(lat)) * Math.sin(rad(lon - user.lon) / 2) ** 2;
    const meters = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return meters < 1000 ? `${Math.max(1, Math.round(meters))} m` : `${(meters / 1000).toFixed(1)} km`;
  }

  function refreshRestaurantDistances() {
    root.querySelectorAll(".mr-restaurant-box[data-restaurant-id]").forEach(card => {
      const restaurant = restaurantCache.get(Number(card.dataset.restaurantId));
      const label = card.querySelector(".mr-restaurant-distance-wrap");
      if (!restaurant || !label) return;
      const distance = restaurantDistance(restaurant);
      label.textContent = distance ? ` | ${distance}` : "";
    });
  }

  function itemKey(rid, pid) {
    return `${rid}:${pid}`;
  }

  function isAvailable(item) {
    return (
      String(item.store_status || "").toLowerCase() === "open" &&
      String(item.stock_status || "").toLowerCase() === "on"
    );
  }

  function getQuantity(item) {
    try {
      return Number(
        window.foodnatiCart?.getQuantity?.(
          Number(item.id),
          Number(item.restaurant_id)
        ) || 0
      );
    } catch {
      return 0;
    }
  }

  /* ==============================
     RESTAURANT SHIMMER
  ============================== */

  function shimmerHTML() {
    return visibleRestaurantIds().map(() => `
      <div class="mr-restaurant-box mr-loading-card"
           aria-hidden="true">

        <div class="mr-loading-shimmer mr-loading-stamp"></div>

        <div class="mr-loading-shimmer mr-loading-name"></div>
        <div class="mr-loading-shimmer mr-loading-meta"></div>
        <div class="mr-loading-shimmer mr-loading-price"></div>

        <div class="mr-loading-products">
          ${Array.from({ length: 4 }, () => `
            <div class="mr-loading-product">
              <div class="mr-loading-shimmer mr-loading-image"></div>
              <div class="mr-loading-shimmer mr-loading-line"></div>
              <div class="mr-loading-shimmer mr-loading-line short"></div>
              <div class="mr-loading-shimmer mr-loading-line"></div>
            </div>
          `).join("")}
        </div>

      </div>
    `).join("");
  }

  /* ==============================
     CART CONTROLS
  ============================== */

  if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add("fn-rest-android");

  function controlsHTML(item) {
    const rid = Number(item.restaurant_id);
    const pid = Number(item.id);
    const count = getQuantity(item);
    if (!isAvailable(item)) {
      return `<button class="foodnati-add-btn mr-unavailable" type="button" disabled>Unavailable</button>`;
    }
    const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.8" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
    return `<div class="fn-rest-anchor" data-display-qty="${count}">
      <div class="fn-rest-shell ${count ? 'expanded' : ''}">
        <button type="button" class="fn-rest-btn fn-rest-minus" data-qty-action="minus" aria-label="Decrease quantity" ${count ? '' : 'disabled'}>${icon('M4 12H20')}</button>
        <div class="fn-rest-number" aria-live="polite"><span>${count}</span></div>
        <button type="button" class="fn-rest-btn fn-rest-plus" data-qty-action="plus" aria-label="Add item">${icon('M12 4V20M4 12H20')}</button>
      </div>
    </div>`;
  }

  function syncCardControl(card, item) {
    const container = card.querySelector(".mr-card-controls");
    if (!container) return;
    const unavailable = !isAvailable(item);
    const existing = container.querySelector(".fn-rest-shell");
    if (unavailable || !existing) {
      const desired = controlsHTML(item);
      if (container.innerHTML !== desired) container.innerHTML = desired;
      return;
    }
    const anchor = existing.parentElement;
    const qty = getQuantity(item);
    const old = Number(anchor.dataset.displayQty) || 0;
    if (old === qty) return;
    anchor.dataset.displayQty = String(qty);
    existing.classList.toggle("expanded", qty > 0);
    existing.querySelector(".fn-rest-minus").disabled = qty === 0;
    const number = existing.querySelector(".fn-rest-number");
    clearTimeout(number.fnTimer);
    const a = document.createElement("span"), b = document.createElement("span");
    a.textContent = old; b.textContent = qty;
    a.setAttribute("aria-hidden", "true");
    a.className = qty > old ? "fn-rest-out-up" : "fn-rest-out-down";
    b.className = qty > old ? "fn-rest-in-up" : "fn-rest-in-down";
    number.replaceChildren(a,b);
    number.fnTimer = setTimeout(() => { b.className = ""; number.replaceChildren(b); },180);
  }

  /* ==============================
     PRODUCT CARD
  ============================== */

  function productHTML(item) {
    const rid = Number(item.restaurant_id);
    const pid = Number(item.id);
    const price = Number(item.foodnati_price) || 0;

    const veg = String(item.veg_or_nonveg || "").toLowerCase();

    const vegIcon =
      ["yes", "veg", "vegetarian"].includes(veg)
        ? `<span class="foodnati-veg-icon"></span>`
        : ["no", "nonveg", "non-veg"].includes(veg)
          ? `<span class="foodnati-nonveg-icon"></span>`
          : "";

    const otherPrice = Number(
      item.other_app_price ??
      item.original_price ??
      item.mrp ??
      0
    );

    const hasComparison =
      Number.isFinite(otherPrice) &&
      otherPrice > price &&
      price > 0;

const lowerPercent = hasComparison
  ? Math.round((otherPrice - price) / otherPrice * 100)
  : 10;

const higherPercent = hasComparison
  ? Math.round((otherPrice - price) / price * 100)
  : 10;

    return `
      <article
        class="foodnati-item-card"
        data-rid="${rid}"
        data-pid="${pid}"
        role="button"
        tabindex="0"
        aria-label="View ${esc(item.product_name)}"
      >

        <div class="foodnati-image-wrap">

          <img
            class="foodnati-item-image"
            src="${safeURL(item.image1)}"
            alt="${esc(item.product_name)}"
            loading="lazy"
          >

          <div class="mr-card-controls">
            ${controlsHTML(item)}
          </div>

        </div>

        <div class="foodnati-item-content">

          <p class="foodnati-item-restaurant">
            ${esc(item.restaurant_name)}
          </p>

          <div class="foodnati-item-bottom">
            <span class="foodnati-item-price">
  ₹${formatFoodnatiPrice(price)}
</span>
          </div>

          <h3 class="foodnati-item-name">
            ${vegIcon}
            <span class="foodnati-product-title">
              ${esc(item.product_name)}
            </span>
          </h3>

          <div class="foodnati-item-quantity">
            ${esc(item.quantity || "")}
          </div>


          ${`
  <div class="foodnati-price-comparison">
              <div class="foodnati-price-ours">
                <span class="foodnati-eyes" aria-hidden="true">
                  <span class="foodnati-eye"></span>
                  <span class="foodnati-eye"></span>
                </span>

                <span class="foodnati-comparison-label">
                  Our App ${lowerPercent}% Lower
                </span>
              </div>

              <div class="foodnati-price-others">
                <span class="foodnati-eyes" aria-hidden="true">
                  <span class="foodnati-eye"></span>
                  <span class="foodnati-eye"></span>
                </span>

                <span class="foodnati-comparison-label">
                  Other Apps ${higherPercent}% Higher
                </span>
              </div>

            </div>
`}

        </div>
      </article>
    `;
  }

  /* ==============================
     RESTAURANT CARD
  ============================== */

  function restaurantHTML(restaurant, products) {
    const rid = Number(restaurant.restaurant_id);
    const meta = [];

    const rating = restaurant.restaurant_rating;

    if (
      rating !== null &&
      rating !== undefined &&
      rating !== "" &&
      Number.isFinite(Number(rating))
    ) {
      meta.push(`
        <span class="mr-rating-group">
          <span class="mr-rating-star"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 L14.9 8.4 L21.4 9.3 L16.7 13.9 L17.8 20.4 L12 17.3 L6.2 20.4 L7.3 13.9 L2.6 9.3 L9.1 8.4 Z"/></svg></span>
          <span>${Number(rating).toFixed(1)}</span>
        </span>
      `);
    }

    if (restaurant.delivery_time) {
      meta.push(`<span>${esc(restaurant.delivery_time)}</span>`);
    }

    if (restaurant.cuisines) {
      meta.push(`
        <span class="mr-cuisines">
          ${esc(restaurant.cuisines)}
        </span>
      `);
    }

 const prices = products
  .map(p => Number(p.foodnati_price))
  .filter(p => Number.isFinite(p) && p > 0);

    const lowest = prices.length
      ? Math.min(...prices)
      : null;

   
return `
  <article
    class="mr-restaurant-box"
    data-restaurant-id="${rid}"
  >

    <div class="mr-low-price-ribbon">
      Most Popular
    </div>

    <img
      class="mr-lowest-stamp"

          src="${safeURL(STAMP_IMAGE)}"
          alt="Everyday Lowest Price"
        >

        <div class="mr-restaurant-header">

          <h3 class="mr-restaurant-name">
            ${esc(restaurant.restaurant_name)}<span class="mr-restaurant-distance-wrap" style="font-size:13px;font-weight:500;color:#666;white-space:nowrap">${restaurantDistance(restaurant) ? ` | ${restaurantDistance(restaurant)}` : ""}</span>
          </h3>

          <div class="mr-restaurant-meta">
            ${meta.join(
              `<span class="mr-meta-separator">•</span>`
            )}
          </div>

        </div>

        ${lowest !== null ? `
          <div class="mr-header-divider" aria-hidden="true"></div>
          <div class="mr-lowest-price">
            <span class="mr-percent-icon">%</span>
          <span>Items at <span style="font-family:Arial,sans-serif;font-weight:600">₹</span>${Math.round(lowest)}</span>
          </div>
        ` : ""}

        <div class="mr-products-scroll">
          ${products.length
            ? products.map(productHTML).join("")
            : `<div class="mr-message">No products available</div>`
          }
        </div>

      </article>
    `;
  }

  /* ==============================
     CART REFRESH
  ============================== */

  function refreshControls() {
    document.querySelectorAll("#restaurants .foodnati-item-card, #mr-detail-screen .mr-detail-product-card").forEach(card => {
      const item = productCache.get(itemKey(Number(card.dataset.rid), Number(card.dataset.pid)));
      if (item) syncCardControl(card, item);
    });
  }

  function getCardItem(card) {
    return productCache.get(
      itemKey(
        Number(card.dataset.rid),
        Number(card.dataset.pid)
      )
    );
  }

  function openProduct(item) {
    const bridge = window.mithaiRestaurantBridge;

    if (typeof bridge?.openProduct === "function") {
      bridge.openProduct(item);
    } else {
      console.warn("Restaurant product sheet bridge unavailable");
    }
  }

  /* ==============================
     PRODUCT EVENTS
  ============================== */

  root.addEventListener("click", event => {
    const card = event.target.closest(".foodnati-item-card");

    if (!card || !root.contains(card)) return;

    const item = getCardItem(card);
    if (!item) return;

    const button = event.target.closest(
      ".foodnati-add-btn, [data-qty-action]"
    );

    if (button) {
      event.preventDefault();
      event.stopPropagation();

      if (button.disabled || !isAvailable(item)) return;

      const cart = window.foodnatiCart;

      if (typeof cart?.setQuantity !== "function") {
        console.warn("foodnatiCart unavailable");
        return;
      }

      const current = getQuantity(item);
      const action = button.dataset.qtyAction;

      const next = action === "minus"
        ? Math.max(0, current - 1)
        : current + 1;

      if (event.isTrusted) foodnatiRestaurantHaptic();
      try {
        cart.setQuantity(
          Number(item.id),
          Number(item.restaurant_id),
          next
        );

      } catch (error) {
        console.error("Cart update failed:", error);
      }

      return;
    }

    openProduct(item);
  });

  root.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target.closest("button")) return;

    const card = event.target.closest(".foodnati-item-card");

    if (!card || event.target !== card) return;

    event.preventDefault();

    const item = getCardItem(card);

    if (item) openProduct(item);
  });

  document.addEventListener(
    "foodnati:cartchange",
    refreshControls
  );

  /* ==============================
     RESTAURANT DETAILS SCREEN
     Mini-menu loader -> details
  ============================== */
  // Font Awesome icons; existing app stylesheet is reused when present.
  if (!document.querySelector('link[href*="font-awesome"], link[href*="fontawesome"]')) {
    const faLink = document.createElement("link");
    faLink.rel = "stylesheet";
    faLink.href = "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css";
    document.head.appendChild(faLink);
  }

  const detailScreen = document.createElement("section");
  detailScreen.id = "mr-detail-screen";
  detailScreen.setAttribute("aria-label", "Restaurant details");
  document.body.appendChild(detailScreen);

  // Restaurant details only: single-step back from either screen edge.
  let detailBackGesture = null;
  detailScreen.addEventListener("touchstart", e => {
    detailBackGesture = null;
    if (!detailScreen.classList.contains("mr-visible") || e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!detailScreen.contains(document.elementFromPoint(t.clientX, t.clientY))) return;
    if (e.target.closest("input, textarea, select, [contenteditable=true], [role=dialog], .fn-explore-popup")) return;
    const side = t.clientX <= 24 ? 1 : t.clientX >= window.innerWidth - 24 ? -1 : 0;
    if (side) detailBackGesture = { x: t.clientX, y: t.clientY, id: t.identifier, side };
  }, { passive: true, capture: true });
  detailScreen.addEventListener("touchmove", e => {
    const g = detailBackGesture;
    if (!g) return;
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.identifier !== g.id) { detailBackGesture = null; return; }
    const dx = (t.clientX - g.x) * g.side, dy = Math.abs(t.clientY - g.y);
    if (dy > 18 && dy > Math.abs(dx)) { detailBackGesture = null; return; }
    if (dx > 16 && dx > dy * 1.5 && e.cancelable) e.preventDefault();
  }, { passive: false, capture: true });
  detailScreen.addEventListener("touchcancel", () => { detailBackGesture = null; }, { passive: true });
  detailScreen.addEventListener("touchend", e => {
    const g = detailBackGesture;
    detailBackGesture = null;
    if (!g || !detailScreen.classList.contains("mr-visible") || e.touches.length) return;
    const t = Array.from(e.changedTouches).find(t => t.identifier === g.id);
    if (!t) return;
    const dx = (t.clientX - g.x) * g.side, dy = Math.abs(t.clientY - g.y);
    if (dx >= 70 && dx > dy * 1.6 && dy < 65) {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const menu = detailScreen.querySelector(".fn-explore-popup.fn-open");
      if (menu) { menu.querySelector(".fn-explore-close")?.click(); return; }
      foodnatiRestaurantHaptic();
      closeRestaurantDetails();
    }
  }, { passive: false, capture: true });


  /* FOODNATI EXPLORE MENU: scoped to restaurant detail only */
  const floatingMenuStyle = document.createElement("style");
  floatingMenuStyle.textContent = `
    #mr-detail-screen .fn-explore-trigger{position:fixed;right:18px;bottom:calc(95px + env(safe-area-inset-bottom,0px));z-index:1205;width:45px;height:45px;border:0;background:transparent;padding:0;cursor:pointer;display:grid;place-items:center}
    #mr-detail-screen .fn-explore-trigger img{width:100%;height:100%;object-fit:contain}
    #mr-detail-screen .fn-explore-popup{position:fixed;right:18px;bottom:calc(152px + env(safe-area-inset-bottom,0px));z-index:1206;width:180px;max-width:calc(100vw - 36px);max-height:min(270px,55dvh);display:flex;flex-direction:column;background:#fff;border-radius:19px 19px 16px 16px;box-shadow:0 5px 24px rgba(0,0,0,.14);opacity:0;visibility:hidden;pointer-events:none;transform:translateY(12px) scale(.94);transform-origin:bottom right;transition:opacity .25s,transform .25s,visibility .25s}
    #mr-detail-screen .fn-explore-popup.fn-open{opacity:1;visibility:visible;pointer-events:auto;transform:translateY(0) scale(1)}
    #mr-detail-screen .fn-explore-popup::before{content:"";position:absolute;left:-6px;top:52px;width:12px;height:40px;background:#fff;border-radius:12px 0 0 12px;box-shadow:-3px 2px 7px rgba(0,0,0,.035);pointer-events:none}
    #mr-detail-screen .fn-explore-head{position:relative;flex-shrink:0;height:38px;display:flex;align-items:center;justify-content:center;padding:5px 30px;border-radius:19px 19px 0 0;overflow:hidden;background-color:#005b35;background-image:conic-gradient(#087345 25%,#005b35 0 50%,#087345 0 75%,#005b35 0);background-size:26px 26px}
    #mr-detail-screen .fn-explore-title{font-family:Poppins,Arial,sans-serif;font-size:clamp(10px,3vw,13px);font-weight:800;letter-spacing:.2px;color:#fff;text-align:center;white-space:nowrap;max-width:100%}
    #mr-detail-screen .fn-explore-close{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:20px;height:20px;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;font:16px Arial;cursor:pointer}
    #mr-detail-screen .fn-explore-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;border-radius:0 0 16px 16px;scrollbar-width:none;-ms-overflow-style:none}
    #mr-detail-screen .fn-explore-list::-webkit-scrollbar{display:none}
    #mr-detail-screen .fn-explore-item{display:flex;width:100%;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;border:0;border-bottom:1px solid #f4f4f4;background:#fff;text-align:left;cursor:pointer}
    #mr-detail-screen .fn-explore-item:last-child{border-bottom:0}
    #mr-detail-screen .fn-explore-name{font:600 11px Poppins,Arial,sans-serif;color:#333}
    #mr-detail-screen .fn-explore-price{font:500 12px Arial,sans-serif;color:#087345;white-space:nowrap}
    #mr-detail-screen .fn-explore-empty{padding:12px;font:12px Arial,sans-serif;color:#666}
    #mr-detail-screen.mr-loading .fn-explore-trigger, #mr-detail-screen.mr-loading .fn-explore-popup{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
    @media(max-width:380px){#mr-detail-screen .fn-explore-trigger{right:12px;bottom:calc(90px + env(safe-area-inset-bottom,0px));width:40px;height:40px}#mr-detail-screen .fn-explore-popup{right:12px;bottom:calc(142px + env(safe-area-inset-bottom,0px));width:175px;max-height:min(260px,55dvh)}}
  `;
  document.head.appendChild(floatingMenuStyle);

 let detailTimer = null;
let oldBodyOverflow = "";
let detailProductsAbort = new AbortController();

  window.foodnatiCartMenu = {
    open(id) { openRestaurantDetails(restaurantCache.get(Number(id))); },
    item(key) { return productCache.get(key); },
    restaurant(id) { return restaurantCache.get(Number(id)); }
  };
  function syncRestaurantCartVisibility(open) {
    document.body.classList.toggle("foodnati-restaurant-detail-open", Boolean(open));
    document.dispatchEvent(new CustomEvent("foodnati:restaurant-detail-visibility", {
      detail: { open: Boolean(open) }
    }));
  }

  function closeRestaurantDetails() {
  clearTimeout(detailTimer);

  detailProductsAbort.abort();

  detailScreen.classList.remove("mr-visible", "mr-loading");
   syncRestaurantCartVisibility(false);
  detailScreen.fnJumpToMenuProduct = null;
  detailScreen.innerHTML = "";

  document.body.style.overflow = oldBodyOverflow;
}
  function initDetailProducts(restaurant) {
  const rid = Number(restaurant.restaurant_id);
  const grid = detailScreen.querySelector(".mr-detail-products-grid");
  const sentinel = detailScreen.querySelector(".mr-detail-products-sentinel");

  if (!grid || !sentinel) return;

  const allProducts = [...productCache.values()]
    .filter(p => Number(p.restaurant_id) === rid);

  const BATCH_SIZE = 6;
  let visibleCount = 0;
  let loading = false;
  let observer = null;
  let token = 0;

  const vegBtn = detailScreen.querySelector(".mr-veg-filter");
  const nonvegBtn = detailScreen.querySelector(".mr-nonveg-filter");
  const priceBtn = detailScreen.querySelector(".mr-price-filter");

  function active(btn) {
    return btn?.getAttribute("aria-pressed") === "true";
  }

  function filteredProducts() {
    let products = [...allProducts];

    const vegOn = active(vegBtn);
    const nonvegOn = active(nonvegBtn);

    if (vegOn !== nonvegOn) {
      products = products.filter(item => {
        const type = String(item.veg_or_nonveg || "")
          .trim().toLowerCase();

        const isVeg = ["yes", "veg", "vegetarian"].includes(type);
        const isNonveg = ["no", "nonveg", "non-veg", "non vegetarian"].includes(type);

        return vegOn ? isVeg : isNonveg;
      });
    }

    if (active(priceBtn)) {
      products.sort((a, b) =>
        (Number(a.foodnati_price) || 0) -
        (Number(b.foodnati_price) || 0)
      );
    }

    return products;
  }

  // Scoped skeleton colors: animated shimmer, not white blinking blocks.
  if (!document.getElementById("mr-filter-shimmer-style")) {
    const style = document.createElement("style");
    style.id = "mr-filter-shimmer-style";
    style.textContent = `
      #mr-detail-screen .mr-detail-shimmer-grid {
        width: 100%;
      }
      #mr-detail-screen .mr-detail-product-shimmer {
        overflow: hidden;
      }
      #mr-detail-screen .mr-dp-shimmer-image,
      #mr-detail-screen .mr-dp-shimmer-line {
        background: linear-gradient(100deg, #e8e8e8 8%, #f5f5f5 24%, #e8e8e8 42%) !important;
        background-size: 220% 100% !important;
        animation: mrFilterSkeletonWave 1.35s linear infinite !important;
      }
      @keyframes mrFilterSkeletonWave {
        from { background-position: 110% 0; }
        to { background-position: -110% 0; }
      }
    `;
    document.head.appendChild(style);
  }

  function shimmerHTML() {
    return Array.from({ length: BATCH_SIZE }, () => `
      <div class="mr-detail-product-shimmer" aria-hidden="true">
        <div class="mr-dp-shimmer-image"></div>
        <div class="mr-dp-shimmer-line"></div>
        <div class="mr-dp-shimmer-line short"></div>
      </div>
    `).join("");
  }

  function cardHTML(item) {
  return productHTML(item).replace(
    'class="foodnati-item-card"',
    'class="foodnati-item-card mr-detail-product-card"'
  );
}
  function loadMore() {
    if (loading || !detailScreen.isConnected ||
        !detailScreen.classList.contains("mr-visible")) return;

    const products = filteredProducts();

    if (visibleCount >= products.length) {
      sentinel.style.display = "none";
      return;
    }

    loading = true;
    const currentToken = token;
    const batch = products.slice(visibleCount, visibleCount + BATCH_SIZE);

    const shimmer = document.createElement("div");
    shimmer.className = "mr-detail-shimmer-grid";
    shimmer.innerHTML = shimmerHTML();
    grid.appendChild(shimmer);

  setTimeout(() => {
  if (currentToken !== token ||
      !detailScreen.classList.contains("mr-visible")) {
    shimmer.remove();
    return;
  }

  shimmer.remove();

      grid.insertAdjacentHTML(
        "beforeend",
        batch.map(cardHTML).join("")
      );

      grid.style.minHeight = "";
      visibleCount += batch.length;
      loading = false;

      sentinel.style.display =
        visibleCount < products.length ? "block" : "none";

      if (visibleCount < products.length) {
        requestAnimationFrame(() => observer?.observe(sentinel));
      }
    }, 450);
  }

  function resetProducts() {
    token++;
    loading = false;
    visibleCount = 0;
    // Replace content with shimmer in the same frame, avoiding a blank flash.
    const products = filteredProducts();

    if (!products.length) {
      grid.style.minHeight = "";
      grid.innerHTML = `<p class="mr-dp-empty">No dishes found</p>`;
      sentinel.style.display = "none";
      return;
    }

    observer?.disconnect();
    // Maintain the grid height while the shimmer is visible.
    const previousHeight = grid.getBoundingClientRect().height;
    grid.style.minHeight = `${Math.max(160, previousHeight)}px`;
    grid.replaceChildren();
    sentinel.style.display = "none";
    loadMore();
  }

  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.unobserve(sentinel);
      loadMore();
    }
  }, {
    root: detailScreen,
    rootMargin: "0px 0px 250px 0px"
  });

  [vegBtn, nonvegBtn, priceBtn].forEach(btn => {
    btn?.addEventListener("click", () => {
      // Existing toggle listener updates aria-pressed first.
      resetProducts(); // Smooth shimmer on filter changes; no white flash.
    });
  });

  grid.addEventListener("click", event => {
    const card = event.target.closest(".mr-detail-product-card");
    if (!card) return;

    const item = productCache.get(
      itemKey(Number(card.dataset.rid), Number(card.dataset.pid))
    );
    if (!item) return;

    const button = event.target.closest(
      ".foodnati-add-btn, [data-qty-action]"
    );

    if (button) {
      event.stopPropagation();
      if (button.disabled || !isAvailable(item)) return;

      const cart = window.foodnatiCart;
      if (typeof cart?.setQuantity !== "function") return;

      const current = getQuantity(item);
      const next = button.dataset.qtyAction === "minus"
        ? Math.max(0, current - 1)
        : current + 1;

      if (event.isTrusted) foodnatiRestaurantHaptic();
      cart.setQuantity(Number(item.id), Number(item.restaurant_id), next);
      refreshControls();

      grid.querySelectorAll(".mr-detail-product-card").forEach(el => {
        const p = productCache.get(
          itemKey(Number(el.dataset.rid), Number(el.dataset.pid))
        );
        if (p) {
          syncCardControl(el, p);
        }
      });

      return;
    }

    openProduct(item);
  });
grid.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest("button")) return;

  const card = event.target.closest(".mr-detail-product-card");
  if (!card || event.target !== card) return;

  event.preventDefault();

  const item = productCache.get(
    itemKey(
      Number(card.dataset.rid),
      Number(card.dataset.pid)
    )
  );

  if (item) openProduct(item);
});
  document.addEventListener("foodnati:cartchange", () => {
    if (!detailScreen.classList.contains("mr-visible")) return;
    grid.querySelectorAll(".mr-detail-product-card").forEach(el => {
      const item = productCache.get(
        itemKey(Number(el.dataset.rid), Number(el.dataset.pid))
      );
      if (item) {
        syncCardControl(el, item);
      }
    });
  }, { signal: detailProductsAbort.signal });

  // Navigate without rebuilding existing cards/images: prevents image blinking.
  let menuJumpSequence = 0;
  detailScreen.fnJumpToMenuProduct = function (pid) {
    const index = allProducts.findIndex(p => Number(p.id) === Number(pid));
    if (index < 0) return;
    const jumpSequence = ++menuJumpSequence;

    // Keep the existing grid untouched whenever possible.
    // If filters exclude the target, restore the full menu once.
    const hasFilters = [vegBtn, nonvegBtn, priceBtn].some(btn => active(btn));
    if (hasFilters) {
      [vegBtn, nonvegBtn, priceBtn].forEach(btn => {
        if (btn) btn.setAttribute("aria-pressed", "false");
      });
      token++;
      loading = false;
      observer?.disconnect();
      visibleCount = 0;
      grid.replaceChildren();
      grid.style.minHeight = "";
    }

    // Cancel any pending shimmer batch before appending new cards.
    // Already rendered cards stay in the DOM, so their images never reload.
    if (loading) {
      token++;
      loading = false;
      grid.querySelectorAll(".mr-detail-shimmer-grid").forEach(el => el.remove());
    }
    observer?.disconnect();
    const requiredCount = Math.min(allProducts.length, Math.max(BATCH_SIZE, index + 1));
    if (visibleCount < requiredCount) {
      grid.insertAdjacentHTML("beforeend", allProducts
        .slice(visibleCount, requiredCount).map(cardHTML).join(""));
      visibleCount = requiredCount;
    }
    sentinel.style.display = visibleCount < allProducts.length ? "block" : "none";
    if (visibleCount < allProducts.length) {
      requestAnimationFrame(() => observer?.observe(sentinel));
    }

    requestAnimationFrame(() => {
      if (jumpSequence !== menuJumpSequence || !detailScreen.classList.contains("mr-visible")) return;
      const card = Array.from(grid.querySelectorAll(".mr-detail-product-card"))
        .find(el => Number(el.dataset.pid) === Number(pid));
      if (!card) return;
      const sticky = detailScreen.querySelector(".mr-detail-sticky");
      const stickyHeight = sticky?.getBoundingClientRect().height || 0;
      const screenRect = detailScreen.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const top = detailScreen.scrollTop + cardRect.top - screenRect.top - stickyHeight - 14;
      detailScreen.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
  };

  resetProducts();
}

 function openRestaurantDetails(restaurant) {
  if (!restaurant) return;

  clearTimeout(detailTimer);

  detailProductsAbort.abort();
  detailProductsAbort = new AbortController();

  oldBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const rating = Number(restaurant.restaurant_rating);
    const hasRating = restaurant.restaurant_rating != null && restaurant.restaurant_rating !== "" && Number.isFinite(rating);
    const closed = String(restaurant.store_status || "").toLowerCase() !== "open";
    detailScreen.innerHTML = `
      <div class="mr-detail-hero">
        ${safeURL(restaurantImageURL(restaurant.restaurant_image)) ? `<img src="${safeURL(restaurantImageURL(restaurant.restaurant_image))}" alt="">` : ""}
        <div class="mr-detail-nav"><button type="button" class="mr-detail-back" aria-label="Back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button><button type="button" class="mr-detail-share" aria-label="Share"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i></button></div>
      </div>
      <div class="mr-detail-panel">
      <img
  class="mr-detail-corner-image"
  src="mithai-local://images/rescard.png"
  alt=""
>
        ${closed ? `<div class="mr-detail-alert">Uh-oh! Outlet is not accepting orders at the moment.</div>` : ""}
        <h1 class="mr-detail-name">${esc(restaurant.restaurant_name)}</h1>
        <div class="mr-detail-meta">
  ${hasRating ? `
    <span class="mr-detail-rating">★ ${rating.toFixed(1)}</span>
    <span>│</span>
  ` : ""}

  <span>${esc(restaurant.cuisines || "Restaurant")}</span>

  ${restaurant.restaurant_address ? `
    <span>│</span>
    <span>${esc(restaurant.restaurant_address)}</span>
  ` : ""}
</div>
        <div class="mr-detail-rule"></div>
       <div class="fn-price-deal">
  <span class="fn-deal-eyes" aria-hidden="true">
    <span class="fn-deal-eye">
      <svg viewBox="0 0 24 24">
        <path d="M12 21C10 19.5 2 14 2 8.5C2 5.5 4.3 3 7 3C9.2 3 11 4.2 12 6C13 4.2 14.8 3 17 3C19.7 3 22 5.5 22 8.5C22 14 14 19.5 12 21Z"/>
      </svg>
    </span>
    <span class="fn-deal-eye">
      <svg viewBox="0 0 24 24">
        <path d="M12 21C10 19.5 2 14 2 8.5C2 5.5 4.3 3 7 3C9.2 3 11 4.2 12 6C13 4.2 14.8 3 17 3C19.7 3 22 5.5 22 8.5C22 14 14 19.5 12 21Z"/>
      </svg>
    </span>
  </span>
  <span class="fn-deal-text">Lower prices vs other apps</span>
</div>
                <div class="mr-detail-sticky">

        <div class="mr-detail-search" role="searchbox" tabindex="0" aria-label="Search for dishes">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <span>Search for dishes</span>
        </div>
        <div class="mr-detail-filters">

  <button type="button"
          class="mr-filter-btn mr-veg-filter"
          aria-pressed="false">
    <span class="mr-veg-icon"></span>
    <span>Veg</span>
    <span class="mr-filter-switch"></span>
  </button>

  <button type="button"
          class="mr-filter-btn mr-nonveg-filter"
          aria-pressed="false">
    <span class="mr-nonveg-icon"></span>
    <span>Non-Veg</span>
    <span class="mr-filter-switch"></span>
  </button>

  <button type="button"
          class="mr-filter-btn mr-price-filter"
          aria-pressed="false">
    <i class="fa-solid fa-arrow-up-wide-short"></i>
    <span>Low to High</span>
  </button>

</div>
</div>
        <div class="mr-detail-bottom-image">
  <img src="mithai-local://images/free.jpg" alt="">
</div>

<div class="mr-detail-products-section">
  <h2 class="mr-detail-products-title">Explore Menu</h2>

  <div class="mr-detail-products-grid"></div>

  <div class="mr-detail-products-sentinel"></div>
</div>
      </div>
       <button class="fn-explore-trigger" type="button" aria-label="Open Explore Menu" aria-expanded="false">
         <img src="mithai-local://images/menu.png" alt="Menu">
       </button>
       <div class="fn-explore-popup" aria-label="Explore Menu" aria-hidden="true">
         <div class="fn-explore-head">
           <span class="fn-explore-title">Explore Menu</span>
           <button class="fn-explore-close" type="button" aria-label="Close menu">&times;</button>
         </div>
         <div class="fn-explore-list"></div>
       </div>
      <div class="mr-menu-loading" aria-label="Loading restaurant menu" role="status">
       
  <div class="mr-mini-wrap">

    <div class="mr-mini-menu">
      <div class="mr-mini-header">
        <strong>RESTAURANT</strong>
        <small>MENU</small>
      </div>

      ${[
        ["Breakfast", "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=100"],
        ["Main", "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=100"],
        ["Salads", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=100"]
      ].map(([name, img]) => `
        <div class="mr-mini-item">
          <div class="mr-mini-item-content">
            <h4>${name}</h4>
            <span class="mr-mini-line"></span>
            <span class="mr-mini-line short"></span>
            <span class="mr-mini-line"></span>
          </div>
          <img class="mr-mini-food" src="${img}" alt="">
        </div>
      `).join("")}
    </div>

    <svg class="mr-mini-border"
         viewBox="0 0 91 116"
         preserveAspectRatio="none"
         aria-hidden="true">
      <rect x="2" y="2" width="87" height="112"
            rx="10" pathLength="380"/>
    </svg>

  </div>
</div>
      </div>`;
    detailScreen.scrollTop = 0;
    detailScreen.classList.add("mr-visible", "mr-loading");
    
 // Populate floating menu from the same cached real Supabase products.
 const fnTrigger = detailScreen.querySelector(".fn-explore-trigger");
 const fnPopup = detailScreen.querySelector(".fn-explore-popup");
 const fnList = detailScreen.querySelector(".fn-explore-list");
 const fnClose = detailScreen.querySelector(".fn-explore-close");
 const fnProducts = [...productCache.values()].filter(p => Number(p.restaurant_id) === Number(restaurant.restaurant_id));
 fnList.innerHTML = fnProducts.length ? fnProducts.map(item => `
   <button type="button" class="fn-explore-item" data-menu-pid="${Number(item.id)}">
     <span class="fn-explore-name">${esc(item.product_name)}</span>
     <span class="fn-explore-price">₹${formatFoodnatiPrice(item.foodnati_price)}</span>
   </button>
 `).join("") : '<div class="fn-explore-empty">No menu items available</div>';
 function fnSetOpen(open) {
   fnPopup.classList.toggle("fn-open", open);
   fnPopup.setAttribute("aria-hidden", String(!open));
   fnTrigger.setAttribute("aria-expanded", String(open));
 }
 fnTrigger.addEventListener("click", () => fnSetOpen(!fnPopup.classList.contains("fn-open")));
 fnClose.addEventListener("click", () => fnSetOpen(false));
 fnList.addEventListener("click", event => {
   const item = event.target.closest("[data-menu-pid]");
   if (!item) return;
   fnSetOpen(false);
   detailScreen.fnJumpToMenuProduct?.(Number(item.dataset.menuPid));
 });
 detailScreen.addEventListener("click", event => {
   if (!fnPopup.contains(event.target) && !fnTrigger.contains(event.target)) fnSetOpen(false);
 });
 detailScreen.addEventListener("keydown", event => {
   if (event.key === "Escape") fnSetOpen(false);
 });

const stickyBar = detailScreen.querySelector(".mr-detail-sticky");

function updateStickyGap() {
  if (!stickyBar) return;

  const panel = detailScreen.querySelector(".mr-detail-panel");
  if (!panel) return;

  const panelTop = panel.getBoundingClientRect().top;
  const stickyTop = stickyBar.getBoundingClientRect().top;

 const isStuck =
  detailScreen.scrollTop > 0 &&
  stickyTop <= detailScreen.getBoundingClientRect().top + 2;

  stickyBar.classList.toggle("is-stuck", isStuck);
}

detailScreen.addEventListener("scroll", updateStickyGap, {
  passive: true
});

updateStickyGap();

    syncRestaurantCartVisibility(true);

detailScreen.querySelectorAll(".mr-filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const isOn = btn.getAttribute("aria-pressed") === "true";

    btn.setAttribute("aria-pressed", String(!isOn));
  });
});

// LOAD RESTAURANT PRODUCTS
initDetailProducts(restaurant);
    detailScreen.querySelector(".mr-detail-back").addEventListener("click", closeRestaurantDetails);
    detailScreen.querySelector(".mr-detail-share").addEventListener("click", async () => {
      const IOS_APP_URL = "https://apps.apple.com/in/app/id6842359459";
      const ANDROID_APP_URL = ""; // Add Google Play Store link when available.
      const title = restaurant.restaurant_name || "Foodnati";
      const address = typeof restaurant.restaurant_address === "string" ? restaurant.restaurant_address.trim() : "";
      const text = `Check out this restaurant on Foodnati!\n\nRestaurant: ${title}${address ? "\nAddress: " + address : ""}\n\nDownload Foodnati:\n${IOS_APP_URL}${ANDROID_APP_URL ? "\n" + ANDROID_APP_URL : ""}`;
      if (/Android/i.test(navigator.userAgent)) {
        for (const name of ["FoodnatiAndroid", "Android", "MithaiAndroid", "AndroidBridge"]) {
          const bridge = window[name];
          if (bridge && typeof bridge.shareRestaurant === "function") {
            try { bridge.shareRestaurant(title, text); return; } catch (_) {}
          }
        }
      }
      if (typeof navigator.share === "function") {
        try { await navigator.share({ title, text }); return; }
        catch (error) { if (error.name === "AbortError") return; }
      }
      try {
        await navigator.clipboard.writeText(text);
        alert("Share link copied!");
      } catch (_) {
        window.prompt("Copy this message to share", text);
      }
    });
    detailTimer = setTimeout(() => {
      detailScreen.classList.remove("mr-loading");
      document.dispatchEvent(new Event("foodnati:restaurant-menu-ready"));
    }, 850);
    // DRAG WHITE PANEL DOWN + HERO IMAGE ZOOM
const panel = detailScreen.querySelector(".mr-detail-panel");
const heroImage = detailScreen.querySelector(".mr-detail-hero img");

let startY = 0;
let dragY = 0;
let dragging = false;

panel.addEventListener("touchstart", e => {
  if (detailScreen.scrollTop > 0) return;
  if (detailBackGesture) return;
  if (e.target.closest("button, input, a")) return;

  startY = e.touches[0].clientY;
  dragging = true;

  panel.style.transition = "none";
  if (heroImage) heroImage.style.transition = "none";
}, { passive: true });

panel.addEventListener("touchmove", e => {
  if (!dragging) return;

  dragY = Math.max(0, e.touches[0].clientY - startY);

  panel.style.transform = `translateY(${Math.min(dragY, 45)}px)`;

  if (heroImage) {
    heroImage.style.transform =
      `scale(${1.08 + Math.min(dragY, 45) / 650})`;
  }

  if (dragY > 0 && e.cancelable) e.preventDefault();
}, { passive: false });

panel.addEventListener("touchend", () => {
  if (!dragging) return;
  dragging = false;

  panel.style.transition = "transform .3s ease";
  panel.style.transform = "translateY(0)";

  if (heroImage) {
    heroImage.style.transition = "transform .3s ease";
    heroImage.style.transform = "scale(1.08)";
  }

  dragY = 0;
});
  }

  root.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest(".foodnati-item-card, .foodnati-add-btn, [data-qty-action], .spotlight-banner, .spotlight-sound-btn")) return;
    const card = event.target.closest(".mr-restaurant-box:not(.mr-loading-card)");
    if (!card || !root.contains(card)) return;
    openRestaurantDetails(restaurantCache.get(Number(card.dataset.restaurantId)));
  });

  /* ==============================
     SUPABASE
  ============================== */

  async function loadRestaurants() {
    const requestedCity = activeCityId();
    const db = window.mithaiSupabase;

    if (!db || typeof db.from !== "function") {
      throw new Error("Supabase client unavailable");
    }

    
const { data: restaurants, error } = await db
  .from("patnersfoodnati")
  .select(`
    restaurant_id,
    restaurant_name,
    restaurant_image,
    restaurant_rating,
    restaurant_address,
    restaurant_latitude,
    restaurant_longitude,
    delivery_time,
    cuisines,
    store_status,
    products
  `)
  .in("restaurant_id", visibleRestaurantIds());

    if (error) throw error;
    if (requestedCity !== activeCityId()) return;

    const restaurantMap = new Map(
      (restaurants || []).map(r => [
        Number(r.restaurant_id),
        r
      ])
    );

    restaurantCache.clear();
    (restaurants || []).forEach(r => restaurantCache.set(Number(r.restaurant_id), r));

    const ordered = visibleRestaurantIds()
      .map(id => restaurantMap.get(Number(id)))
      .filter(Boolean);

    const prepared = [];
    const productIds = new Set();

    for (const restaurant of ordered) {
      let assigned = restaurant.products || [];

      if (typeof assigned === "string") {
        try {
          assigned = JSON.parse(assigned);
        } catch {
          assigned = [];
        }
      }

      if (!Array.isArray(assigned)) {
        assigned = [];
      }

      assigned = assigned.filter(
        p => p && typeof p === "object"
      );

      for (const p of assigned) {
        const id = Number(p.product_id);

        if (Number.isFinite(id) && id > 0) {
          productIds.add(id);
        }
      }

      prepared.push({ restaurant, assigned });
    }

    let catalog = [];

    if (productIds.size > 0) {
      const { data, error: productError } = await db
        .from("foodnati")
        .select(`
          id,
          product_name,
          image1,
          quantity,
          category,
          veg_or_nonveg
        `)
        .in("id", [...productIds]);

      if (productError) throw productError;

      catalog = data || [];
    }

    const catalogMap = new Map(
      catalog.map(p => [Number(p.id), p])
    );

    productCache.clear();

    const html = prepared.map(({ restaurant, assigned }) => {
      const products = assigned
        .filter(p => catalogMap.has(Number(p.product_id)))
        .map(p => ({
          ...catalogMap.get(Number(p.product_id)),
          ...p,
          restaurant_id: restaurant.restaurant_id,
          restaurant_name: restaurant.restaurant_name,
          restaurant_image: restaurantImageURL(restaurant.restaurant_image),
          store_status: restaurant.store_status
        }));

      for (const item of products) {
        productCache.set(
          itemKey(
            Number(item.restaurant_id),
            Number(item.id)
          ),
          item
        );
      }

return restaurantHTML(restaurant, products);
}).join("");


const bannerHTML = prepared.length >= 1
  ? `
    <!-- EXISTING 2 CARDS BANNER -->
    <div class="mr-after-two-cards">
      <img
        src="mithai-local://images/2cards.png"
        alt="METHAI banner"
        loading="lazy"
      >
    </div>

    <!-- SPOTLIGHT SECTION -->
    <section class="spotlight-banner">

      <!-- BACK WALL -->
      <div class="spotlight-back"></div>

      <!-- TOP CEILING -->
      <div class="spotlight-top"></div>

      <!-- LEFT AND RIGHT WALLS -->
      <div class="spotlight-left"></div>
      <div class="spotlight-right"></div>

      <!-- FLOOR -->
      <div class="spotlight-floor">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <line x1="8" y1="0" x2="0" y2="100"/>
          <line x1="29" y1="0" x2="25" y2="100"/>
          <line x1="50" y1="0" x2="50" y2="100"/>
          <line x1="71" y1="0" x2="75" y2="100"/>
          <line x1="92" y1="0" x2="100" y2="100"/>
          <line x1="5" y1="40" x2="95" y2="40"/>
          <line x1="2" y1="75" x2="98" y2="75"/>
        </svg>
      </div>

      <!-- HEADING -->
      <div class="spotlight-heading-wrap">
        <span class="spotlight-heading-line"></span>
        <h2 class="spotlight-title">IN THE SPOTLIGHT</h2>
        <span class="spotlight-heading-line"></span>
      </div>

      <!-- LOCAL VIDEO -->
      

<!-- LOCAL VIDEO -->
<div class="spotlight-video-frame" style="background-image:url('mithai-local://images/fellback.png');background-size:cover;background-position:center;background-repeat:no-repeat">

  <video
    class="spotlight-video"
    poster="mithai-local://images/fellback.png"
    style="opacity:0;pointer-events:none"
    autoplay
    muted
    loop
    playsinline
    preload="metadata"
  >
    <source
      src="mithai-local://videos/vidq.mp4"
      type="video/mp4"
    >
  </video>

  <!-- SMALL SOUND BUTTON -->
  <button
    type="button"
    class="spotlight-sound-btn"
    aria-label="Turn sound on"
    aria-pressed="false"
  >
    <svg class="spotlight-sound-icon"
         viewBox="0 0 24 24"
         fill="none"
         stroke="currentColor"
         stroke-width="2"
         stroke-linecap="round"
         stroke-linejoin="round">

      <path d="M11 5L6 9H3v6h3l5 4V5z"></path>
      <path class="spotlight-muted-mark"
            d="M17 9l5 6m0-6l-5 6"></path>
      <path class="spotlight-unmuted-mark"
            d="M15.5 8.5a5 5 0 010 7"
            style="display:none"></path>
      <path class="spotlight-unmuted-mark"
            d="M19 5a10 10 0 010 14"
            style="display:none"></path>

    </svg>
  </button>

</div>



      <!-- FOOD COURT BOARD -->
      <img
        src="mithai-local://images/board.png"
        class="spotlight-left-image"
        alt="Food Court"
      >

      <!-- RIGHT CHARACTER -->
      <img
        src="mithai-local://images/men.png"
        class="spotlight-side-image"
        alt="Spotlight Character"
      >

    </section>
  `
  : "";

root.innerHTML = html ? html + bannerHTML : `
  <div class="mr-message">
    No restaurants available.
  </div>
`;

refreshControls();

/* SPOTLIGHT VIDEO CONTROLS */
const spotlightVideo = root.querySelector(
  ".spotlight-video-frame video"
);

const spotlightSoundBtn = root.querySelector(
  ".spotlight-sound-btn"
);

if (spotlightVideo && spotlightSoundBtn) {

  spotlightVideo.muted = true;
  spotlightVideo.controls = false;
  const revealVideo = () => {
    if (!spotlightVideo.paused && spotlightVideo.readyState >= 2) {
      spotlightVideo.style.opacity = "1";
    }
  };
  const showFallback = () => { spotlightVideo.style.opacity = "0"; };
  spotlightVideo.addEventListener("playing", () => {
    if (typeof spotlightVideo.requestVideoFrameCallback === "function") {
      spotlightVideo.requestVideoFrameCallback(revealVideo);
    } else {
      requestAnimationFrame(() => requestAnimationFrame(revealVideo));
    }
  });
  spotlightVideo.addEventListener("error", showFallback);
  spotlightVideo.addEventListener("emptied", showFallback);
  spotlightVideo.querySelector("source")?.addEventListener("error", showFallback);
  if (!spotlightVideo.paused && spotlightVideo.readyState >= 2) {
    if (typeof spotlightVideo.requestVideoFrameCallback === "function") {
      spotlightVideo.requestVideoFrameCallback(revealVideo);
    } else {
      requestAnimationFrame(() => requestAnimationFrame(revealVideo));
    }
  }

  function updateSoundIcon() {
    const muted = spotlightVideo.muted;

    spotlightSoundBtn.setAttribute(
      "aria-label",
      muted ? "Turn sound on" : "Turn sound off"
    );

    spotlightSoundBtn.setAttribute(
      "aria-pressed",
      String(!muted)
    );

    spotlightSoundBtn
      .querySelectorAll(".spotlight-muted-mark")
      .forEach(el => {
        el.style.display = muted ? "" : "none";
      });

    spotlightSoundBtn
      .querySelectorAll(".spotlight-unmuted-mark")
      .forEach(el => {
        el.style.display = muted ? "none" : "";
      });
  }

  spotlightSoundBtn.addEventListener("click", () => {
    spotlightVideo.muted = !spotlightVideo.muted;
    updateSoundIcon();

    if (spotlightVideo.paused) {
      spotlightVideo.play().catch(() => {});
    }
  });

  updateSoundIcon();

  /* PAUSE WHEN OUTSIDE SCREEN */
  const spotlightObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {

        if (entry.isIntersecting) {
          spotlightVideo.play().catch(() => {});
        } else {
          spotlightVideo.pause();
        }

      });
    },
    {
      threshold: 0.2
    }
  );

  spotlightObserver.observe(spotlightVideo);

  /* PAUSE WHEN APP GOES BACKGROUND */
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      spotlightVideo.pause();
    } else {
      const rect = spotlightVideo.getBoundingClientRect();

      if (
        rect.bottom > 0 &&
        rect.top < window.innerHeight
      ) {
        spotlightVideo.play().catch(() => {});
      }
    }
  });
}

  }

  /* ==============================
     INIT - SHIMMER FIRST
  ============================== */

  async function init() {
    placeRestaurantsInSelectedVillage();
    root.setAttribute("aria-busy", "true");
    root.innerHTML = shimmerHTML();

    try {
      for (let i = 0; i < 40; i++) {
        if (
          window.mithaiSupabase &&
          typeof window.mithaiSupabase.from === "function"
        ) {
          await loadRestaurants();
          return;
        }

        await new Promise(resolve => setTimeout(resolve, 150));
      }

      throw new Error("Supabase initialization timed out");

    } catch (error) {
      console.error("Explore Restaurants:", error);

      root.innerHTML = `
        <div class="mr-message">
          Unable to load restaurants.
        </div>
      `;
    } finally {
      root.setAttribute("aria-busy", "false");
    }
  }

  init();

  // Refresh restaurant list when the selected delivery village changes.
  let previousVillage = document.body.dataset.village || "";
  const villageObserver = new MutationObserver(() => {
    const nextVillage = document.body.dataset.village || "";
    if (nextVillage === previousVillage) return;
    previousVillage = nextVillage;
    placeRestaurantsInSelectedVillage();
    restaurantCache.clear();
    productCache.clear();
    init();
  });
  villageObserver.observe(document.body, { attributes: true, attributeFilter: ["data-village"] });

  // Location is set by the existing app bridge, sometimes after restaurant cards render.
  // Read its shared location again without requesting location permissions.
  window.addEventListener("storage", refreshRestaurantDistances);
  window.addEventListener("focus", refreshRestaurantDistances);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshRestaurantDistances();
  });
  let distanceRefreshCount = 0;
  const distanceRefreshTimer = setInterval(() => {
    refreshRestaurantDistances();
    if (++distanceRefreshCount >= 30) clearInterval(distanceRefreshTimer);
  }, 1000);

})();
