
(function () {
  "use strict";

  const SHEET_ID = "foodnatiOrderSheet";
  const STYLE_ID = "foodnatiOrderSheetStyles";

  const AUTO_SLIDE_MS = 5000;
  const ANIMATION_MS = 450;
  const REFRESH_MS = 10000;

  // Uses the same client as Your Orders.
  // IMPORTANT: Supabase RLS must restrict reads to the
  // signed-in customer, not all customers.

  const terminalStatuses = new Set([
    "delivered", "order_delivered",
    "cancelled", "canceled",
    "order_cancelled", "order_canceled",
    "rejected", "declined"
  ]);

  const normalize = value =>
    String(value || "").trim().toLowerCase()
      .replace(/[\s-]+/g, "_");

  function isActive(order) {
    const status = normalize(order.order_status || order.status);
    const restaurant = normalize(order.restaurant_accept_status);

    return (
      !terminalStatuses.has(status) &&
      !["rejected", "declined", "cancelled"].includes(restaurant)
    );
  }

  function getStatus(order) {
    const status = normalize(order.order_status || order.status);
    const restaurant = normalize(order.restaurant_accept_status);

    if (["out_for_delivery", "on_the_way",
         "on_the_way_to_customer"].includes(status)) {
      return "Out for Delivery";
    }

    if (["picked_up", "pickedup", "pickup"].includes(status)) {
      return "Order Picked Up";
    }

    if (
      ["preparing", "accepted", "confirmed",
       "restaurant_accepted", "preparation"].includes(status) ||
      restaurant === "accepted"
    ) {
      return "Preparing Your Order";
    }

    return "Order Placed";
  }

  let orders = [];
  let currentIndex = 0;
  let isAnimating = false;
  let autoSlideTimer = null;
  let animationTimer = null;
  let loading = false;
  let initialized = false;
  let requestVersion = 0;

  function initialize() {
    if (initialized) return;

    let sheet = document.getElementById(SHEET_ID);

    if (!sheet) {
      sheet = document.createElement("div");
      sheet.id = SHEET_ID;
      document.body.appendChild(sheet);
    }

    initialized = true;

    // Hide immediately. Never show a loading sheet.
    sheet.style.setProperty("display", "none", "important");

    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;

      style.textContent = `
        #${SHEET_ID} {
          position: fixed;
          bottom: 0;
          left: 0;
          width: 100%;
          height: 79px;
          background: #ffffff;
          border-radius: 20px 20px 0 0;
          box-shadow: 0 -4px 20px rgba(0,0,0,0.08);
          z-index: 9999;
          overflow: hidden;
          box-sizing: border-box;
          font-family: Arial, sans-serif;
        }

        #${SHEET_ID} * {
          box-sizing: border-box;
        }

        #${SHEET_ID} .fn-order-slider {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          touch-action: pan-x;
        }

        #${SHEET_ID} .fn-order-slide {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 0 25px 12px;
          background: #ffffff;
          transform: translateY(100%);
          transition: transform 0.45s ease;
          visibility: hidden;
        }

        #${SHEET_ID} .fn-order-slide.active {
          transform: translateY(0);
          visibility: visible;
        }

        #${SHEET_ID} .fn-order-slide.slide-up {
          transform: translateY(-100%);
          visibility: visible;
        }

        #${SHEET_ID} .fn-order-slide.slide-down {
          transform: translateY(100%);
          visibility: visible;
        }

        #${SHEET_ID} .fn-image-wrap {
          position: relative;
          width: 62px;
          height: 62px;
          flex-shrink: 0;
          transform: translateY(2px);
        }

        #${SHEET_ID} .sheet-image {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
        }

        #${SHEET_ID} .fn-image-wrap::after {
          content: "";
          position: absolute;
          bottom: -2px;
          left: 50%;
          transform: translateX(-50%);
          width: 30px;
          height: 2px;
          border-radius: 10px;
          background: #dedede;
        }

        #${SHEET_ID} .order-info {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 5px;
          min-width: 0;
          flex: 1;
          transform: translateY(2px);
        }

        #${SHEET_ID} .customer-name {
          font-size: 14px;
          font-weight: 600;
          color: #222222;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        #${SHEET_ID} .order-status {
          font-size: 12px;
          font-weight: 400;
          color: #777777;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        #${SHEET_ID} .track-btn {
          border: 1.5px solid #008c4a;
          outline: none;
          background: transparent;
          color: #008c4a;
          font-family: Arial, sans-serif;
          font-size: 13px;
          font-weight: 600;
          padding: 6px 17px;
          border-radius: 10px;
          cursor: pointer;
          flex-shrink: 0;
          transform: translateY(4px);
        }

        #${SHEET_ID} .track-btn:active {
          transform: translateY(4px) scale(0.97);
        }

        @media (max-width: 480px) {
          #${SHEET_ID} {
            height: 74px;
          }

          #${SHEET_ID} .fn-order-slide {
            padding: 0 20px 12px;
            gap: 8px;
          }

          #${SHEET_ID} .fn-image-wrap {
            width: 58px;
            height: 58px;
          }

          #${SHEET_ID} .fn-image-wrap::after {
            width: 27px;
          }

          #${SHEET_ID} .customer-name {
            font-size: 13px;
          }

          #${SHEET_ID} .order-status {
            font-size: 11px;
          }

          #${SHEET_ID} .track-btn {
            font-size: 12px;
            padding: 5px 13px;
            border-radius: 9px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          #${SHEET_ID} .fn-order-slide {
            transition: none;
          }
        }
      `;

      document.head.appendChild(style);
    }

    const slider = document.createElement("div");
    slider.className = "fn-order-slider";
    sheet.replaceChildren(slider);

    function hideSheet() {
      clearInterval(autoSlideTimer);
      autoSlideTimer = null;
      clearTimeout(animationTimer);
      isAnimating = false;
      sheet.style.setProperty("display", "none", "important");
    }

    function showSheet() {
      if (!orders.length) return;
      sheet.style.setProperty("display", "block", "important");
    }

    function createSlide(order, index) {
      const slide = document.createElement("div");
      slide.className = "fn-order-slide";
      slide.dataset.index = index;

      const imageWrap = document.createElement("div");
      imageWrap.className = "fn-image-wrap";

      const image = document.createElement("img");
      image.src = "mithai-local://images/orderhis.webp";
      image.className = "sheet-image";
      image.alt = "Order";

      imageWrap.appendChild(image);

      const info = document.createElement("div");
      info.className = "order-info";

      const name = document.createElement("div");
      name.className = "customer-name";
      name.textContent = order.customerName;

      const status = document.createElement("div");
      status.className = "order-status";
      status.textContent = order.status;

      const button = document.createElement("button");
      button.className = "track-btn";
      button.type = "button";
      button.textContent = "Track";
      button.dataset.orderId = order.id;

      info.append(name, status);
      slide.append(imageWrap, info, button);

      return slide;
    }

    function getSlides() {
      return Array.from(
        slider.querySelectorAll(".fn-order-slide")
      );
    }

    function renderOrders(newOrders) {
      const previousId = orders[currentIndex]?.id;
      const previousIds = orders.map(o => o.id).join("|");
      const nextIds = newOrders.map(o => o.id).join("|");

      orders = newOrders;

      if (!orders.length) {
        slider.replaceChildren();
        currentIndex = 0;
        hideSheet();
        return;
      }

      // Status changes without blinking or rebuilding.
      if (
        previousIds === nextIds &&
        getSlides().length === orders.length
      ) {
        getSlides().forEach((slide, index) => {
          slide.querySelector(".customer-name").textContent =
            orders[index].customerName;

          slide.querySelector(".order-status").textContent =
            orders[index].status;
        });

        showSheet();
        return;
      }

      clearTimeout(animationTimer);
      isAnimating = false;

      currentIndex = Math.max(
        0,
        orders.findIndex(o => o.id === previousId)
      );

      const slides = orders.map(createSlide);
      slider.replaceChildren(...slides);
      slides[currentIndex].classList.add("active");

      showSheet();
      startAutoSlide();
    }

    function changeOrder(direction = 1) {
      if (orders.length <= 1 || isAnimating) return;

      const slides = getSlides();
      if (slides.length !== orders.length) return;

      isAnimating = true;

      const oldIndex = currentIndex;
      const nextIndex =
        (currentIndex + direction + orders.length) %
        orders.length;

      const oldSlide = slides[oldIndex];
      const nextSlide = slides[nextIndex];

      nextSlide.classList.remove(
        "active", "slide-up", "slide-down"
      );

      nextSlide.classList.add(
        direction > 0 ? "slide-down" : "slide-up"
      );

      void nextSlide.offsetHeight;

      requestAnimationFrame(() => {
        oldSlide.classList.remove("active");
        oldSlide.classList.add(
          direction > 0 ? "slide-up" : "slide-down"
        );

        nextSlide.classList.remove("slide-up", "slide-down");
        nextSlide.classList.add("active");
      });

      currentIndex = nextIndex;

      clearTimeout(animationTimer);

      animationTimer = setTimeout(() => {
        oldSlide.classList.remove("slide-up", "slide-down");
        isAnimating = false;
      }, ANIMATION_MS);
    }

    function startAutoSlide() {
      clearInterval(autoSlideTimer);

      if (orders.length > 1) {
        autoSlideTimer = setInterval(() => {
          if (!document.hidden) {
            changeOrder(1);
          }
        }, AUTO_SLIDE_MS);
      }
    }

    async function fetchOrders() {
      const user = typeof window.mithaiGetLoggedInUser === "function"
        ? window.mithaiGetLoggedInUser() : null;
      const mobile = String(user?.mobile_number || "").replace(/\D/g, "");

      // Never retain another customer's orders after logout/account switch.
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        requestVersion++;
        displayedMobile = "";
        orders = [];
        currentIndex = 0;
        slider.replaceChildren();
        hideSheet();
        return;
      }
      if (mobile !== displayedMobile) {
        requestVersion++;
        displayedMobile = mobile;
        orders = [];
        currentIndex = 0;
        slider.replaceChildren();
        hideSheet();
      }
      if (loading) return;

      const client = window.mithaiSupabase;

      if (!client || typeof client.from !== "function") {
        hideSheet();
        return;
      }

      loading = true;
      const version = requestVersion;

      try {
        // Show only orders matching the currently logged-in mobile number.
        // Server-side authentication/RLS is still required for data security.
        const { data, error } = await client
          .from("foodnati_orders")
          .select("*")
          .eq("mobile_number", mobile)
          .order("id", { ascending: false });

        if (error) throw error;
        if (version !== requestVersion || mobile !== displayedMobile) return;

        const activeOrders = (data || [])
          .filter(isActive)
          .map(order => ({
            id: String(order.id),
            customerName: String(
              order.customer_name ||
              order.name ||
              "Your Order"
            ),
            status: getStatus(order),
            raw: order
          }))
          .filter(order => order.id !== "undefined");

        renderOrders(activeOrders);

      } catch (error) {
        console.error("Foodnati active orders:", error);
        // Do not display stale orders on an error.
        orders = [];
        slider.replaceChildren();
        hideSheet();
      } finally {
        loading = false;
        // If the account changed while a request was in flight, load its orders.
        if (version !== requestVersion) queueMicrotask(fetchOrders);
      }
    }

    let touchStartY = 0;
    let touchStartX = 0;

    slider.addEventListener("touchstart", event => {
      touchStartY = event.touches[0].clientY;
      touchStartX = event.touches[0].clientX;
    }, { passive: true });

    slider.addEventListener("touchend", event => {
      const deltaY =
        event.changedTouches[0].clientY - touchStartY;

      const deltaX =
        event.changedTouches[0].clientX - touchStartX;

      if (
        Math.abs(deltaY) > 25 &&
        Math.abs(deltaY) > Math.abs(deltaX)
      ) {
        changeOrder(deltaY < 0 ? 1 : -1);
        startAutoSlide();
      }
    }, { passive: true });

    slider.addEventListener("wheel", event => {
      if (orders.length <= 1) return;

      event.preventDefault();

      if (!isAnimating) {
        changeOrder(event.deltaY > 0 ? 1 : -1);
        startAutoSlide();
      }
    }, { passive: false });

    window.updateFoodnatiOrderStatus = function (
      orderId,
      newStatus
    ) {
      const index = orders.findIndex(
        order => order.id === String(orderId)
      );

      if (index === -1) {
        fetchOrders();
        return;
      }

      if (terminalStatuses.has(normalize(newStatus))) {
        renderOrders(
          orders.filter(
            order => order.id !== String(orderId)
          )
        );
      } else {
        orders[index].status = newStatus;

        const slide = getSlides()[index];

        if (slide) {
          slide.querySelector(".order-status").textContent =
            newStatus;
        }
      }

      fetchOrders();
    };

    slider.addEventListener("click", event => {
      const button = event.target.closest(".track-btn");
      if (!button) return;

      const order = orders.find(
        o => o.id === button.dataset.orderId
      );

      if (!order) return;

      if (
        typeof window.openFoodnatiOrderDetails === "function"
      ) {
        window.openFoodnatiOrderDetails(order.raw);
      }
    });

    window.refreshFoodnatiHomeOrders = fetchOrders;

    // No visible loader.
    fetchOrders();

    setInterval(() => {
      if (!document.hidden) fetchOrders();
    }, REFRESH_MS);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) fetchOrders();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }
})();
