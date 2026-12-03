
(function () {
  "use strict";

  /* ==========================================
     RESTAURANT + PRODUCT IDS
  ========================================== */

  // Restaurant ID -> City ID mapping (restaurant IDs stay unchanged).
  const RESTAURANT_CITY_MAP = Object.freeze({
    1: 1,
    2: 2
  });

  // Match the village selected by the existing location/polygon logic.
  const VILLAGE_CITY_MAP = Object.freeze({
    tanuku: 1,
    attili: 2
  });

  const categoryProducts = {
    All: {
      1: [1, 2, 3, 10, 11, 18, 19],
      2: [3, 7, 11]
    },

    Idly: {
      1: [1, 6, 2]
    },

    Dosa: {
      1: [3]
    },

    Biryani: {
      1: [1]
    },

    "Ice Cream": {
      2: [8, 7]
    }
  };

  /* Yellow price tags on product cards and bottom sheet price only. */
  if (!document.getElementById("foodnati-yellow-price-tag-style")) {
    const priceStyle = document.createElement("style");
    priceStyle.id = "foodnati-yellow-price-tag-style";
    priceStyle.textContent = `
      html body #fooditems .foodnati-item-card .foodnati-item-bottom .foodnati-item-price.foodnati-yellow-price-tag {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        width: fit-content !important;
        min-width: 0 !important;
        height: auto !important;
        box-sizing: border-box !important;
        background: #FFE500 !important;
        background-color: #FFE500 !important;
        background-image: none !important;
        color: #111111 !important;
        -webkit-text-fill-color: #111111 !important;
        padding: 3px 6px !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        font-family: Arial, sans-serif !important;
        font-size: 10px !important;
        font-weight: 600 !important;
        line-height: 1.1 !important;
        white-space: nowrap !important;
        clip-path: polygon(0% 0%,100% 0%,96% 10%,100% 20%,96% 30%,100% 40%,96% 50%,100% 60%,96% 70%,100% 80%,96% 90%,100% 100%,0% 100%) !important;
        -webkit-clip-path: polygon(0% 0%,100% 0%,96% 10%,100% 20%,96% 30%,100% 40%,96% 50%,100% 60%,96% 70%,100% 80%,96% 90%,100% 100%,0% 100%) !important;
        transform: none !important;
      }
      html body #fooditems .foodnati-item-card .foodnati-item-bottom {
        order: 1 !important;
        margin: 0 0 5px !important;
      }
      html body #fooditems .foodnati-item-card .foodnati-item-restaurant {
        order: 0 !important;
      }
    `;
    document.head.appendChild(priceStyle);
  }

  const root = document.getElementById("fooditems");
  if (!root) return;

  let requestId = 0;
  let currentItems = [];
  let selectedItem = null;
  let previousFocus = null;
  let pointerStart = null;
  let suppressTapUntil = 0;

  /* PERSISTENT CART - restaurant + product unique key */
  const STORAGE_KEY = "foodnati_cart_quantities_v1";
  let cart = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) cart = saved;
  } catch (error) {
    console.warn("Unable to read saved cart", error);
  }

  function cartKey(productId, restaurantId) {
    return `${restaurantId}:${productId}`;
  }

  function getQuantity(productId, restaurantId) {
    return Math.max(0, Math.floor(Number(cart[cartKey(productId, restaurantId)]) || 0));
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
      console.warn("Unable to save cart", error);
    }
  }

  // Use the native-capable haptic bridge already defined in index.html.
  function foodnatiHaptic() {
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
        if (typeof bridge.haptic === "function") { bridge.haptic("light"); return; }
        if (typeof bridge.vibrate === "function") { bridge.vibrate(12); return; }
      }
      if (typeof navigator.vibrate === "function") navigator.vibrate(12);
    } catch (error) {
      console.warn("Haptic feedback unavailable", error);
    }
  }

  // Keep restaurant details available when switching categories.
  const restaurantDetails = new Map();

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



/* FREE DELIVERY - ₹250 AND ABOVE */
const FOODNATI_FREE_DELIVERY_LIMIT = 250;
const FOODNATI_UNLOCK_DURATION = 4000;

const foodnatiPriceCache = new Map();
const FOODNATI_UNLOCK_STORAGE_KEY = "foodnati_free_delivery_unlocked_v1";
let foodnatiWasUnlocked = false;
try {
  foodnatiWasUnlocked = localStorage.getItem(FOODNATI_UNLOCK_STORAGE_KEY) === "true";
} catch (error) {
  console.warn("Unable to read free delivery unlock status", error);
}
function saveFoodnatiUnlockStatus(value) {
  foodnatiWasUnlocked = Boolean(value);
  try {
    localStorage.setItem(FOODNATI_UNLOCK_STORAGE_KEY, String(foodnatiWasUnlocked));
  } catch (error) {
    console.warn("Unable to save free delivery unlock status", error);
  }
}
let foodnatiUnlockTimer = null;

function checkFoodnatiFreeDelivery(total) {
  const layer = document.getElementById("foodnatiFreeUnlock");
  if (!layer) return;

  if (total < FOODNATI_FREE_DELIVERY_LIMIT) {
    saveFoodnatiUnlockStatus(false);
    clearTimeout(foodnatiUnlockTimer);
    layer.classList.remove("play");
    return;
  }

  if (foodnatiWasUnlocked) return;

  saveFoodnatiUnlockStatus(true);
  clearTimeout(foodnatiUnlockTimer);

  layer.classList.remove("play");
  void layer.offsetWidth;
  layer.classList.add("play");

  foodnatiUnlockTimer = setTimeout(() => {
    layer.classList.remove("play");
  }, FOODNATI_UNLOCK_DURATION);
}

  function showRestaurantSwitch(oldId, newId, onAdd) {
    document.getElementById("foodnatiSwitchOverlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "foodnatiSwitchOverlay";
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483000",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "22px", background: "rgba(0,0,0,.45)"
    });
    const popup = document.createElement("div");
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-modal", "true");
    popup.setAttribute("aria-labelledby", "foodnatiSwitchMessage");
    Object.assign(popup.style, {
      width: "100%", maxWidth: "340px", padding: "25px 20px 20px",
      boxSizing: "border-box", background: "#fff", borderRadius: "18px",
      textAlign: "center", boxShadow: "0 10px 35px rgba(0,0,0,.15)"
    });
    const message = document.createElement("p");
    message.id = "foodnatiSwitchMessage";
    const oldName = restaurantDetails.get(oldId)?.name || "another restaurant";
    const newName = restaurantDetails.get(newId)?.name || "this restaurant";
    message.textContent = `Your cart contains items from ${oldName}. Switch to ${newName}?`;
    Object.assign(message.style, {
      color: "#17243B", fontSize: "15px", fontWeight: "600",
      lineHeight: "1.6", margin: "0 0 24px"
    });
    const actions = document.createElement("div");
    Object.assign(actions.style, {display: "flex", gap: "10px"});
    function makeButton(label, background, color) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      Object.assign(button.style, {
        flex: "1", height: "42px", border: "0", borderRadius: "10px",
        fontSize: "13px", fontWeight: "600", fontFamily: "inherit",
        cursor: "pointer", background, color
      });
      return button;
    }
    const cancel = makeButton("Don't Add", "#f1f2f4", "#17243B");
    const add = makeButton("Add", "#E82B65", "#fff");
    const dismiss = () => overlay.remove();
    cancel.addEventListener("click", () => { foodnatiHaptic(); dismiss(); });
    add.addEventListener("click", () => { foodnatiHaptic(); dismiss(); onAdd(); });
    actions.append(cancel, add);
    popup.append(message, actions);
    overlay.appendChild(popup);
    document.body.appendChild(overlay);
    cancel.focus();
  }

  function setQuantity(productId, restaurantId, quantity) {
    const key = cartKey(productId, restaurantId);
    const qty = Math.max(0, Math.floor(Number(quantity) || 0));
    const newId = Number(restaurantId);
    const oldKey = Object.keys(cart).find(k => Number(cart[k]) > 0);
    const oldId = oldKey ? Number(oldKey.split(":")[0]) : null;

    const item = currentItems.find(p => Number(p.restaurant_id) === newId)
      || (selectedItem && Number(selectedItem.restaurant_id) === newId ? selectedItem : null);
    if (item) restaurantDetails.set(newId, {
      name: item.restaurant_name, image: restaurantImageURL(item.restaurant_image)
    });

    function apply(clearOld = false) {
        if (clearOld) {
  saveFoodnatiUnlockStatus(false);
  clearTimeout(foodnatiUnlockTimer);
  document.getElementById("foodnatiFreeUnlock")
    ?.classList.remove("play");
}
      if (clearOld) cart = {};
      if (qty) cart[key] = qty;
      else delete cart[key];
      saveCart();
      refreshQuantityControls();
      document.dispatchEvent(new CustomEvent("foodnati:cartchange", {
        detail: {productId, restaurantId, quantity: qty, cart: {...cart}}
      }));
    }

    if (qty > 0 && oldId !== null && oldId !== newId) {
      showRestaurantSwitch(oldId, newId, () => apply(true));
      return;
    }
    apply();
  }

  function quantityMarkup(item, inSheet = false) {
    const baseClass = inSheet ? "foodnati-sheet-add-btn" : "foodnati-add-btn";
    const qtyClass = inSheet ? "foodnati-sheet-qty-control" : "foodnati-card-qty-control";
    const id = Number(item.id);
    const restaurantId = Number(item.restaurant_id);
    const attributes = `data-product-id="${id}" data-restaurant-id="${restaurantId}"`;

    if (!isAvailable(item)) {
      return `<button type="button" class="${baseClass}${inSheet ? '' : ' foodnati-unavailable'}" ${attributes} disabled>Unavailable</button>`;
    }

    const qty = getQuantity(id, restaurantId);
    // Keep the original bottom-sheet ADD / quantity design unchanged.
    if (inSheet) {
      if (!qty) return `<button type="button" class="${baseClass}" ${attributes}>ADD</button>`;
      return `<div class="${qtyClass}" ${attributes} role="group" aria-label="Quantity controls">
        <button type="button" data-qty-action="minus" aria-label="Decrease quantity"><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
        <span class="foodnati-qty-number-window" aria-live="polite"><span class="foodnati-qty-number">${qty}</span></span>
        <button type="button" data-qty-action="plus" aria-label="Increase quantity"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
      </div>`;
    }
    const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.8" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>`;
    return `<div class="fn-main-anchor" ${attributes} data-display-qty="${qty}">
      <div class="fn-main-shell ${qty ? 'expanded' : ''}">
        <button type="button" class="fn-main-btn fn-main-minus" ${attributes} data-qty-action="minus" aria-label="Decrease quantity" ${qty ? '' : 'disabled'}>${icon('M4 12H20')}</button>
        <div class="fn-main-number" aria-live="polite"><span>${qty}</span></div>
      </div>
        <button type="button" class="fn-main-btn fn-main-plus" ${attributes} data-qty-action="plus" aria-label="Add item">${icon('M12 4V20M4 12H20')}</button>
    </div>`;
  }

  function refreshQuantityControls() {
    // Original bottom sheet: switch ADD / quantity without changing its styling.
    document.querySelectorAll('.foodnati-bottom-sheet .foodnati-sheet-add-btn, .foodnati-bottom-sheet .foodnati-sheet-qty-control').forEach(control => {
      const productId = Number(control.dataset.productId);
      const restaurantId = Number(control.dataset.restaurantId);
      const item = currentItems.find(p => Number(p.id) === productId && Number(p.restaurant_id) === restaurantId)
        || (selectedItem && Number(selectedItem.id) === productId && Number(selectedItem.restaurant_id) === restaurantId ? selectedItem : null);
      if (!item) return;
      const qty = getQuantity(productId, restaurantId);
      const number = control.querySelector('.foodnati-qty-number');
      if (number && qty > 0 && isAvailable(item)) {
        const old = Number(number.textContent);
        if (old !== qty) {
          const window = number.parentElement;
          const outgoing = document.createElement('span');
          const incoming = document.createElement('span');
          outgoing.textContent = old;
          outgoing.setAttribute('aria-hidden', 'true');
          outgoing.className = 'fn-popup-roll ' + (qty > old ? 'fn-popup-out-up' : 'fn-popup-out-down');
          incoming.textContent = qty;
          incoming.className = 'foodnati-qty-number fn-popup-roll ' + (qty > old ? 'fn-popup-in-up' : 'fn-popup-in-down');
          window.replaceChildren(outgoing, incoming);
          setTimeout(() => {
            if (incoming.parentNode === window) {
              incoming.className = 'foodnati-qty-number';
              window.replaceChildren(incoming);
            }
          }, 180);
        }
      } else {
        const desired = quantityMarkup(item, true);
        if ((qty > 0 && !number) || (qty === 0 && number) || !isAvailable(item)) control.outerHTML = desired;
      }
    });
    root.querySelectorAll('.fn-main-anchor').forEach(anchor => {
      const qty = getQuantity(Number(anchor.dataset.productId), Number(anchor.dataset.restaurantId));
      const old = Number(anchor.dataset.displayQty);
      if (qty === old) return;
      anchor.dataset.displayQty = String(qty);
      const shell = anchor.querySelector('.fn-main-shell');
      shell.classList.toggle('expanded', qty > 0);
      shell.querySelector('.fn-main-minus').disabled = qty === 0;
      const number = shell.querySelector('.fn-main-number');
      const a = document.createElement('span'), b = document.createElement('span');
      a.textContent = old; b.textContent = qty; a.setAttribute('aria-hidden','true');
      a.className = qty > old ? 'fn-main-out-up' : 'fn-main-out-down';
      b.className = qty > old ? 'fn-main-in-up' : 'fn-main-in-down';
      number.replaceChildren(a,b);
      setTimeout(() => { if (b.parentNode === number) { b.className = ''; number.replaceChildren(b); } },180);
    });
  }

  window.foodnatiCart = {
    getQuantity,
    setQuantity,
    getAll: () => ({ ...cart })
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]
    );
  }

  /* ==========================================
     BOTTOM SHEET ELEMENTS
  ========================================== */

  const overlay = document.createElement("div");
  overlay.className = "foodnati-sheet-overlay";

  const sheet = document.createElement("div");
  sheet.className = "foodnati-bottom-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-label", "Product details");
  sheet.setAttribute("aria-hidden", "true");
  sheet.setAttribute("tabindex", "-1");

  sheet.innerHTML = `
    <div class="foodnati-sheet-scroll">
      <div id="foodnati-sheet-body"></div>
    </div>
  `;

  document.body.appendChild(overlay);
  document.body.appendChild(sheet);

  const sheetBody =
    sheet.querySelector("#foodnati-sheet-body");

  const sheetScroll =
    sheet.querySelector(".foodnati-sheet-scroll");

  function isAvailable(item) {
    return !!item &&
      item.stock_status === "on" &&
      item.store_status === "open";
  }

  /* ==========================================
     OPEN PRODUCT SHEET
  ========================================== */

  function openProductSheet(item) {
    if (!item) return;

    selectedItem = item;
    previousFocus = document.activeElement;

    const price = Number(item.foodnati_price || 0);
    const description = item.description ||
      "Delicious food made to satisfy your cravings.";
    const available = isAvailable(item);

    sheetBody.innerHTML = `
      <div class="foodnati-sheet-image-wrap">
        <img class="foodnati-sheet-image" src="${escapeHTML(item.image1 || "")}" alt="${escapeHTML(item.product_name || "")}">
        <button type="button" class="foodnati-sheet-close" aria-label="Close product details"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="foodnati-sheet-content">
        <h2 class="foodnati-sheet-name">${escapeHTML(item.product_name || "")}</h2>
        <p class="foodnati-sheet-description">${escapeHTML(description)}</p>
      </div>
      <div class="foodnati-sheet-footer">
        <div class="foodnati-sheet-price-group">
          <span class="foodnati-sheet-price">₹${Number(price.toFixed(2)).toString()}</span>
          <span class="foodnati-sheet-saving">Our App 10% Lower</span>
        </div>
        <div class="foodnati-sheet-add-wrap">${quantityMarkup(item, true)}</div>
      </div>
    `;

    sheetBody.querySelector(".foodnati-sheet-content").scrollTop = 0;
    overlay.classList.add("active");
    sheet.classList.add("active");
    sheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("foodnati-sheet-open");

    sheet.querySelector(".foodnati-sheet-close")?.focus();
  }

  /* ==========================================
     CLOSE SHEET
  ========================================== */

  function closeProductSheet() {
    if (!sheet.classList.contains("active")) return;

    overlay.classList.remove("active");
    sheet.classList.remove("active");
    sheet.setAttribute("aria-hidden", "true");
    document.body.classList.remove("foodnati-sheet-open");

    selectedItem = null;

    if (
      previousFocus &&
      previousFocus.isConnected &&
      typeof previousFocus.focus === "function"
    ) {
      previousFocus.focus();
    }
  }

  overlay.addEventListener("click", closeProductSheet);

  sheet.addEventListener("click", event => {
    if (event.target.closest(".foodnati-sheet-close")) {
      foodnatiHaptic();
      closeProductSheet();
      return;
    }
    handleQuantityClick(event, sheet);
  });

  function handleQuantityClick(event, container) {
    const control = event.target.closest(
      ".foodnati-sheet-add-btn, .foodnati-sheet-qty-control, .foodnati-add-btn, .foodnati-card-qty-control, .fn-main-btn"
    );
    if (!control || !container.contains(control) || control.matches(":disabled")) return false;
    const productId = Number(control.dataset.productId);
    const restaurantId = Number(control.dataset.restaurantId);
    const item = currentItems.find(p =>
      Number(p.id) === productId && Number(p.restaurant_id) === restaurantId
    ) || (selectedItem && Number(selectedItem.id) === productId &&
      Number(selectedItem.restaurant_id) === restaurantId ? selectedItem : null);
    if (!isAvailable(item)) return true;

    event.preventDefault();
    event.stopPropagation();
    foodnatiHaptic();
    const action = event.target.closest("[data-qty-action]")?.dataset.qtyAction;
    const current = getQuantity(productId, restaurantId);
    if (action === "minus") setQuantity(productId, restaurantId, current - 1);
    else if (action === "plus" || control.matches(".foodnati-add-btn, .foodnati-sheet-add-btn")) {
      setQuantity(productId, restaurantId, current + 1);
    }
    return true;
  }

  /* ==========================================
     KEYBOARD SUPPORT
  ========================================== */

  document.addEventListener("keydown", event => {
    if (!sheet.classList.contains("active")) return;

    if (event.key === "Escape") {
      closeProductSheet();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = [
      ...sheet.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ].filter(el => el.getClientRects().length);

    if (!focusable.length) {
      event.preventDefault();
      sheet.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey &&
        document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey &&
               document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  /* ==========================================
     SHIMMER LOADING
  ========================================== */

  function showShimmer() {
    root.innerHTML = `
      <div
        class="foodnati-items-grid"
        aria-busy="true"
        aria-label="Loading food items"
      >
        ${Array.from({ length: 6 }, () => `
          <div class="foodnati-skeleton-card" aria-hidden="true">
            <div class="foodnati-skeleton-image-wrap">
              <div class="foodnati-skeleton-image foodnati-shimmer"></div>
              <div class="foodnati-skeleton-add foodnati-shimmer"></div>
            </div>

            <div class="foodnati-skeleton-content">
              <div class="foodnati-skeleton-restaurant foodnati-shimmer"></div>
              <div class="foodnati-skeleton-name foodnati-shimmer"></div>
              <div class="foodnati-skeleton-name-short foodnati-shimmer"></div>
              <div class="foodnati-skeleton-quantity foodnati-shimmer"></div>
              <div class="foodnati-skeleton-price foodnati-shimmer"></div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function showMessage(text) {
    root.innerHTML = `
      <div class="foodnati-items-grid">
        <p class="foodnati-items-message">
          ${escapeHTML(text)}
        </p>
      </div>
    `;
  }

  /* ==========================================
     LOAD FOODNATI CATEGORY
  ========================================== */

  let activeCategory = "All";

  async function loadFoodnatiCategory(category) {
    activeCategory = category;
    const currentRequest = ++requestId;

    closeProductSheet();
    currentItems = [];

    const config = categoryProducts[category] || {};
    const village = String(document.body.dataset.village || "").trim().toLowerCase();
    const activeCityId = VILLAGE_CITY_MAP[village] ?? null;
    const restaurantIds = Object.keys(config).map(Number).filter(id =>
      activeCityId !== null && RESTAURANT_CITY_MAP[id] === activeCityId
    );

    showShimmer();

    if (!restaurantIds.length) {
      showMessage(activeCityId === null ? "Select a delivery location to view food items." : "No food items available.");
      return;
    }

    const db = window.mithaiSupabase;

    if (!db) {
      showMessage("Unable to connect. Please try again.");
      return;
    }

    try {
      const {
        data: restaurants,
        error: restaurantError
      } = await db
        .from("patnersfoodnati")
        .select(
  "restaurant_id,city_id,restaurant_name,restaurant_image,store_status,products"
)
        .in("restaurant_id", restaurantIds);

      if (restaurantError) throw restaurantError;
      if (currentRequest !== requestId) return;

      for (const restaurant of restaurants || []) {
        restaurantDetails.set(Number(restaurant.restaurant_id), {
          name: restaurant.restaurant_name,
          image: restaurantImageURL(restaurant.restaurant_image)
        });
      }

      const matches = [];

      for (const restaurant of restaurants || []) {
        // Prefer the saved Supabase city_id; fall back to the known mapping.
        const cityId = Number(restaurant.city_id) || RESTAURANT_CITY_MAP[Number(restaurant.restaurant_id)];
        if (activeCityId !== null && cityId !== activeCityId) continue;
        const allowedIds = config[restaurant.restaurant_id];

        const restaurantProducts =
          typeof restaurant.products === "string"
            ? JSON.parse(restaurant.products)
            : restaurant.products;

        for (const item of restaurantProducts || []) {
          if (allowedIds === null || (Array.isArray(allowedIds) && allowedIds.includes(Number(item.product_id)))) {
matches.push({
  ...item,
  restaurant_id: restaurant.restaurant_id,
  restaurant_name: restaurant.restaurant_name,
  restaurant_image: restaurantImageURL(restaurant.restaurant_image),
  store_status: restaurant.store_status,
  city_id: cityId
});
          }
        }
      }

      const productIds = [
        ...new Set(matches.map(p => Number(p.product_id)))
      ];

      if (!productIds.length) {
        showMessage("No food items available.");
        return;
      }

      const {
        data: products,
        error: productError
      } = await db
        .from("foodnati")
        .select("id,product_name,image1,quantity,category,veg_or_nonveg")
        .in("id", productIds);

      if (productError) throw productError;
      if (currentRequest !== requestId) return;

      const productMap = new Map(
        (products || []).map(p => [Number(p.id), p])
      );

      const items = matches
        .filter(item => productMap.has(Number(item.product_id)))
        .map(item => ({
          ...productMap.get(Number(item.product_id)),
          ...item
        }));
items.forEach(item => {
  const key = cartKey(item.id, item.restaurant_id);
  foodnatiPriceCache.set(
    key,
    Number(item.foodnati_price) || 0
  );
});
currentItems = items;
renderFoodItems(items);
updateFoodnatiFloatingCart();

    } catch (error) {
      console.error("Foodnati loading error:", error);

      if (currentRequest === requestId) {
        showMessage("Unable to load food items.");
      }
    }
  }

  /* ==========================================
     PRODUCT CARDS - SAME DESIGN
  ========================================== */

  function renderFoodItems(items) {
    if (!items.length) {
      showMessage("No food items available.");
      return;
    }

    root.innerHTML = `
      <div class="foodnati-items-grid">

        ${items.map((item, index) => {
          const available = isAvailable(item);
          const price = Number(item.foodnati_price || 0);

          return `
            <article
              class="foodnati-item-card"
              data-item-index="${index}"
              tabindex="0"
              role="button"
              aria-label="View ${escapeHTML(item.product_name)} details"
            >

              <div class="foodnati-image-wrap">

                <img
                  class="foodnati-item-image"
                  src="${escapeHTML(item.image1 || "")}"
                  alt="${escapeHTML(item.product_name)}"
                  loading="lazy"
                >

                ${quantityMarkup(item)}

              </div>

              <div class="foodnati-item-content">

                <p class="foodnati-item-restaurant">
                  ${escapeHTML(item.restaurant_name)}
                </p>

               
<h3 class="foodnati-item-name">

  ${item.veg_or_nonveg === "Yes"
    ? `<span class="foodnati-veg-icon"
             title="Vegetarian"
             aria-label="Vegetarian"></span>`
    : item.veg_or_nonveg === "No"
    ? `<span class="foodnati-nonveg-icon"
             title="Non-Vegetarian"
             aria-label="Non-Vegetarian"></span>`
    : ""
  }

  <span class="foodnati-product-title">
    ${escapeHTML(item.product_name)}
  </span>

</h3>

                <div class="foodnati-item-quantity">
                  ${escapeHTML(item.quantity || "")}
                </div>

                <div class="foodnati-item-bottom">
                  <span class="foodnati-item-price foodnati-yellow-price-tag">
                    ₹${Number(price.toFixed(2)).toString()}
                  </span>
                </div>

                <div class="foodnati-price-comparison">

                  <div class="foodnati-price-ours">
                    <span class="foodnati-eyes" aria-hidden="true">
                      <span class="foodnati-eye"></span>
                      <span class="foodnati-eye"></span>
                    </span>
                    <span class="foodnati-comparison-label">
                      Our App 10% Lower
                    </span>
                  </div>

                  <div class="foodnati-price-others">
                    <span class="foodnati-eyes" aria-hidden="true">
                      <span class="foodnati-eye"></span>
                      <span class="foodnati-eye"></span>
                    </span>
                    <span class="foodnati-comparison-label">
                      Other Apps 10% Higher
                    </span>
                  </div>

                </div>

              </div>
            </article>
          `;
        }).join("")}

      </div>
    `;
  }

  /* ==========================================
     PREVENT ACCIDENTAL OPEN AFTER SWIPE
  ========================================== */

  // Avoid native focus scrolling when tapping the fixed quantity buttons.
  root.addEventListener("pointerdown", event => {
    if (event.target.closest(".fn-main-btn")) event.preventDefault();
  }, {capture:true, passive:false});
  // Older WebViews may still use mouse focus after touch input.
  root.addEventListener("mousedown", event => {
    if (event.target.closest(".fn-main-btn")) event.preventDefault();
  }, {capture:true, passive:false});
  root.addEventListener("pointerdown", event => {
    if (event.target.closest(".fn-main-btn")) { pointerStart = null; return; }
    pointerStart = {
      x: event.clientX,
      y: event.clientY
    };
  }, { passive: true });

  root.addEventListener("pointermove", event => {
    if (!pointerStart) return;

    if (
      Math.abs(event.clientX - pointerStart.x) > 10 ||
      Math.abs(event.clientY - pointerStart.y) > 10
    ) {
      suppressTapUntil = Date.now() + 350;
    }
  }, { passive: true });

  root.addEventListener("pointerup", () => {
    pointerStart = null;
  });

  root.addEventListener("pointercancel", () => {
    pointerStart = null;
  });

  /* ==========================================
     PRODUCT TAP
  ========================================== */

  root.addEventListener("click", event => {
    if (handleQuantityClick(event, root)) return;
    if (Date.now() < suppressTapUntil) return;

    const card = event.target.closest(".foodnati-item-card");
    if (!card || !root.contains(card)) return;

    foodnatiHaptic();
    openProductSheet(
      currentItems[Number(card.dataset.itemIndex)]
    );
  });

  root.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target.closest(".foodnati-add-btn, .foodnati-card-qty-control, .fn-main-btn")) return;

    const card = event.target.closest(".foodnati-item-card");
    if (!card || event.target !== card) return;

    event.preventDefault();

    openProductSheet(
      currentItems[Number(card.dataset.itemIndex)]
    );
  });

  /* ==========================================
     CATEGORY CLICK
  ========================================== */

  document.querySelectorAll(
    ".mithai-category-card"
  ).forEach(card => {
    card.addEventListener("click", () => {
      const category = card.querySelector(
        ".mithai-category-name"
      )?.textContent.trim();

      if (!category) return;

      document.querySelectorAll(
        ".mithai-category-card"
      ).forEach(c => c.classList.remove("foodnati-active"));

      foodnatiHaptic();
      card.classList.add("foodnati-active");
      window.loadFoodnatiCategory(category);
    });
  });


/* ==========================================
   FOODNATI FLOATING RESTAURANT CART
========================================== */

function updateFoodnatiFloatingCart() {

  const bar = document.getElementById(
    "foodnatiFloatingCart"
  );

  if (!bar) return;
  // Hide only while restaurant menu is loading or product sheet is open.
  const menuLoading = Boolean(document.querySelector("#mr-detail-screen.mr-visible.mr-loading"));
  const productOpen = Boolean(document.querySelector(".foodnati-bottom-sheet.active"));
  if (menuLoading || productOpen) {
    bar.style.setProperty("display", "none", "important");
  } else {
    bar.style.removeProperty("display");
  }

  const cartItems = Object.entries(cart).filter(
    ([key, qty]) => Number(qty) > 0
  );

 if (cartItems.length === 0) {
  checkFoodnatiFreeDelivery(0);
  bar.classList.remove("active");
  return;
}

  // First restaurant in cart
  const firstKey = cartItems[0][0];
  const restaurantId = Number(firstKey.split(":")[0]);

  // Count total quantity for that restaurant
  const totalItems = cartItems.reduce((total, [key, qty]) => {
    const id = Number(key.split(":")[0]);

    return id === restaurantId
      ? total + Number(qty)
      : total;
  }, 0);

  const restaurant = currentItems.find(
    item => Number(item.restaurant_id) === restaurantId
  );
  const savedRestaurant = restaurantDetails.get(restaurantId);

  const nameEl = document.getElementById(
    "foodnatiCartRestaurantName"
  );

  const countEl = document.getElementById(
    "foodnatiCartItemCount"
  );

  const imageEl = document.getElementById(
    "foodnatiCartRestaurantImage"
  );

  // Restaurant name
  nameEl.textContent =
    restaurant?.restaurant_name || savedRestaurant?.name || "Restaurant";

  // 1 item / 2 items / 3 items
  countEl.textContent =
    totalItems === 1
      ? "1 item"
      : `${totalItems} items`;

  // Restaurant image
  const restaurantImage =
    restaurantImageURL(restaurant?.restaurant_image) || restaurantImageURL(savedRestaurant?.image);

  if (restaurantImage) {
    imageEl.src = restaurantImage;
    imageEl.style.display = "block";
  } else {
    imageEl.removeAttribute("src");
    imageEl.style.display = "none";
  }

  bar.classList.add("active");
  // Calculate total using restaurant-specific product prices
let cartTotal = 0;
let pricesReady = true;

cartItems.forEach(([key, qty]) => {
  if (!foodnatiPriceCache.has(key)) {
    pricesReady = false;
    return;
  }

  cartTotal += foodnatiPriceCache.get(key) * Number(qty);
});

// Don't guess totals when saved product prices are not loaded
if (pricesReady) {
  checkFoodnatiFreeDelivery(cartTotal);
}
}

// Update when + / - / ADD clicked
document.addEventListener(
  "foodnati:cartchange",
  updateFoodnatiFloatingCart
);

// Existing category loader
window.loadFoodnatiCategory = loadFoodnatiCategory;

  document.getElementById("foodnatiCheckoutBtn")?.addEventListener("click", foodnatiHaptic);

// Initial floating cart check
updateFoodnatiFloatingCart();

// Reload as soon as the delivery location becomes available or changes.
// Location selection can finish AFTER this script first runs.
let lastVillage = String(document.body.dataset.village || "").trim().toLowerCase();
function refreshFoodItemsForLocation() {
  const nextVillage = String(document.body.dataset.village || "").trim().toLowerCase();
  if (nextVillage === lastVillage) return;
  lastVillage = nextVillage;
  loadFoodnatiCategory(activeCategory);
}

// Immediate updates when the location script sets body.dataset.village.
new MutationObserver(refreshFoodItemsForLocation).observe(document.body, {
  attributes: true,
  attributeFilter: ["data-village"]
});

// Also handle location scripts that announce completion with an event.
["foodnati:locationchange", "mithai:locationchange", "locationchange",
 "foodnati:villagechange", "mithai:villagechange"].forEach(name => {
  document.addEventListener(name, () => setTimeout(refreshFoodItemsForLocation, 0));
  window.addEventListener(name, () => setTimeout(refreshFoodItemsForLocation, 0));
});

// Some location implementations update state asynchronously without an event.
// Lightweight fallback checks only for a village change; it does NOT refetch repeatedly.
setInterval(refreshFoodItemsForLocation, 500);

// Initial load; the observer automatically retries once a village is selected.
loadFoodnatiCategory("All");
window.mithaiRestaurantBridge = {
  openProduct(item) {
    openProductSheet(item);
  }
};
})();





// Keep floating cart synchronized with restaurant loader and product sheet.
const syncFoodnatiCartLayers = () => {
  if (typeof window.updateFoodnatiFloatingCart === "function") {
    window.updateFoodnatiFloatingCart();
  } else {
    const bar = document.getElementById("foodnatiFloatingCart");
    if (!bar) return;
    const hidden = Boolean(document.querySelector("#mr-detail-screen.mr-visible.mr-loading, .foodnati-bottom-sheet.active"));
    if (hidden) bar.style.setProperty("display", "none", "important");
    else bar.style.removeProperty("display");
  }
};
document.addEventListener("foodnati:restaurant-detail-visibility", syncFoodnatiCartLayers);
document.addEventListener("foodnati:restaurant-menu-ready", syncFoodnatiCartLayers);
 