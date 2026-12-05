
/* ============================================
   Foodnati - App settings & legal pages
   Neutral navigation + Poppins font
   Full navigation + haptic feedback
============================================ */

(function () {
  "use strict";

  const PINK = "#E82B65";
  const NAVY = "#17243B";

  /* Haptic feedback */
  function haptic() {
    try {
      if (window.webkit?.messageHandlers?.haptic) {
        window.webkit.messageHandlers.haptic.postMessage("light");
        return;
      }

      if (window.Android?.vibrate) {
        window.Android.vibrate(20);
        return;
      }

      if (navigator.vibrate) {
        navigator.vibrate(15);
      }
    } catch (_) {}
  }

  function initFoodnatiSettings() {
    const openBtn = document.getElementById("mithaiAppSettingsBtn");
    const settingsPage = document.getElementById("mithaiAppSettingsPage");
    const settingsBack = document.getElementById("mithaiSettingsBack");
    const termsBtn = document.getElementById("mithaiTermsBtn");
    const privacyBtn = document.getElementById("mithaiPrivacyBtn");
    const deleteBtn = document.getElementById("mithaiDeleteAccountBtn");

    if (!openBtn || !settingsPage || !settingsBack) {
      console.warn("Foodnati settings elements missing");
      return;
    }

    if (openBtn.dataset.foodnatiReady === "true") return;
    openBtn.dataset.foodnatiReady = "true";

    let previousOverflow = "";
    let currentScreen = "profile";
    let legalClosingTimer = 0;

    /* ============================================
       Font and page styles
    ============================================ */

    if (!document.getElementById("foodnatiSettingsStyles")) {
      const style = document.createElement("style");
      style.id = "foodnatiSettingsStyles";

      style.textContent = `
        /* App settings navigation matching Your Orders */

        #mithaiAppSettingsPage {
          background: #ffffff !important;
          font-family: Poppins, Arial, sans-serif !important;
        }

        #mithaiAppSettingsPage .mithai-settings-header {
          display: flex !important;
          align-items: center !important;
          gap: 14px !important;
          padding: ${/Android/i.test(navigator.userAgent) ? "27px" : "calc(44px + env(safe-area-inset-top, 0px) + 12px)"} 18px 18px !important;
          background: #ffffff !important;
          border-bottom: 1px solid #f0f0f2 !important;
        }

        #mithaiAppSettingsPage .mithai-settings-header h2 {
          font-family: Poppins, Arial, sans-serif !important;
          font-size: 18px !important;
          font-weight: 600 !important;
          color: ${NAVY} !important;
          margin: 0 !important;
          text-transform: none !important;
        }

        #mithaiSettingsBack {
          color: ${NAVY} !important;
          background: transparent !important;
          border: 0 !important;
          width: 36px !important;
          height: 38px !important;
          padding: 0 !important;
          display: grid !important;
          place-items: center !important;
          font-size: 20px !important;
          flex-shrink: 0 !important;
        }

        #mithaiAppSettingsPage .mithai-settings-item {
          font-family: Poppins, Arial, sans-serif !important;
          font-size: 15px !important;
          font-weight: 500 !important;
          color: ${NAVY} !important;
          text-transform: none !important;
        }

        #mithaiAppSettingsPage .mithai-settings-item i {
          color: ${NAVY} !important;
        }

        #mithaiAppSettingsPage .mithai-settings-delete,
        #mithaiAppSettingsPage .mithai-settings-delete i {
          color: #e53935 !important;
        }

        ${/Android/i.test(navigator.userAgent) ? `
        #mithaiAppSettingsPage .mithai-settings-header #mithaiSettingsBack,
        #mithaiAppSettingsPage .mithai-settings-header h2,
        #foodnatiLegalPage .foodnati-legal-back,
        #foodnatiLegalPage .foodnati-legal-header h2 {
          transform: translateY(4px) !important;
        }
        ` : ''}

        /* Terms and privacy pages */

        .foodnati-legal-page {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100dvh;
          z-index: 2147483001;
          background: #ffffff;
          overflow-y: auto;
          overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch;
          font-family: Poppins, Arial, sans-serif;
          color: ${NAVY};
        }

        .foodnati-legal-page {
          transform: translate3d(100%, 0, 0);
          transition: transform 320ms cubic-bezier(.22,.61,.36,1);
        }
        .foodnati-legal-page.is-visible {
          transform: translate3d(0, 0, 0);
        }
        @media (prefers-reduced-motion: reduce) {
          .foodnati-legal-page { transition: none; }
        }

        .foodnati-legal-page[hidden] {
          display: none !important;
        }

        .foodnati-legal-header {
          position: sticky;
          top: 0;
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 14px;
          padding: ${/Android/i.test(navigator.userAgent) ? "27px" : "calc(44px + env(safe-area-inset-top, 0px) + 12px)"} 18px 18px;
          background: #ffffff;
          border-bottom: 1px solid #f0f0f2;
        }

        .foodnati-legal-back {
          width: 36px;
          height: 38px;
          padding: 0;
          border: none;
          background: transparent;
          color: ${NAVY};
          font-size: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
        }

        .foodnati-legal-back:active {
          opacity: .65;
        }

        .foodnati-legal-header h2 {
          margin: 0;
          font-family: Poppins, Arial, sans-serif;
          font-size: 18px;
          font-weight: 600;
          line-height: 1.4;
          color: ${NAVY};
          text-transform: none;
        }

        .foodnati-legal-content {
          padding:
            24px
            20px
            calc(55px + env(safe-area-inset-bottom, 0px));
          font-family: Poppins, Arial, sans-serif;
          font-size: 14px;
          font-weight: 400;
          line-height: 1.85;
          color: #626b79;
          -webkit-user-select: text !important;
          user-select: text !important;
          -webkit-touch-callout: default !important;
        }

        .foodnati-legal-content * {
          -webkit-user-select: text !important;
          user-select: text !important;
          -webkit-touch-callout: default !important;
        }

        .foodnati-legal-intro {
          margin-bottom: 25px;
        }

        .foodnati-legal-content h3 {
          margin: 26px 0 10px;
          font-family: Poppins, Arial, sans-serif;
          font-size: 16px;
          font-weight: 600;
          line-height: 1.5;
          color: ${NAVY};
          text-transform: none;
        }

        .foodnati-legal-content h3:first-child {
          margin-top: 0;
        }

        .foodnati-legal-content p {
          margin: 0 0 15px;
        }

        .foodnati-legal-content ul {
          margin: 8px 0 20px;
          padding-left: 22px;
        }

        .foodnati-legal-content li {
          padding-left: 3px;
          margin-bottom: 9px;
        }

        .foodnati-legal-content li::marker {
          color: ${NAVY};
        }

        .foodnati-legal-content strong {
          font-weight: 600;
          color: ${NAVY};
        }

        .foodnati-legal-footer {
          margin-top: 38px;
          padding-top: 24px;
          border-top: 1px solid #eeeeee;
        }

        .foodnati-footer-brand {
          font-family: Poppins, Arial, sans-serif;
          font-size: 22px;
          font-weight: 600;
          color: ${NAVY};
          margin-bottom: 14px;
        }

        .foodnati-footer-address {
          font-size: 13px;
          line-height: 1.9;
          color: #626b79;
          margin-bottom: 14px;
        }

        .foodnati-footer-fssai {
          font-size: 13px;
          font-weight: 500;
          color: ${NAVY};
          margin: 14px 0;
        }

        .foodnati-footer-copyright {
          margin-top: 22px;
          padding-top: 18px;
          border-top: 1px solid #f0f0f0;
          font-size: 12px;
          color: #9299a3;
          text-align: center;
        }

        @media (max-width: 380px) {
          .foodnati-legal-header {
            padding-left: 15px;
            padding-right: 15px;
          }

          .foodnati-legal-content {
            padding-left: 16px;
            padding-right: 16px;
          }
        }
      `;

      document.head.appendChild(style);
    }

    /* Update existing App settings labels */
    const settingsTitle =
      settingsPage.querySelector(".mithai-settings-header h2");

    if (settingsTitle) {
      settingsTitle.textContent = "App settings";
    }

    if (termsBtn) {
      const label = termsBtn.querySelector("span");
      if (label) label.textContent = "Terms & conditions";
    }

    if (privacyBtn) {
      const label = privacyBtn.querySelector("span");
      if (label) label.textContent = "Privacy policy";
    }

    if (deleteBtn) {
      const label = deleteBtn.querySelector("span");
      if (label) label.textContent = "Delete account";
    }

    /* ============================================
       Create legal page
    ============================================ */

    let legalPage = document.getElementById("foodnatiLegalPage");

    if (!legalPage) {
      legalPage = document.createElement("section");
      legalPage.id = "foodnatiLegalPage";
      legalPage.className = "foodnati-legal-page";
      clearTimeout(legalClosingTimer);
      legalPage.classList.remove("is-visible");
      legalPage.hidden = true;

      legalPage.innerHTML = `
        <header class="foodnati-legal-header">
          <button
            id="foodnatiLegalBack"
            class="foodnati-legal-back"
            type="button"
            aria-label="Back to app settings">
            <i class="fa-solid fa-arrow-left"></i>
          </button>

          <h2 id="foodnatiLegalTitle"></h2>
        </header>

        <div
          id="foodnatiLegalContent"
          class="foodnati-legal-content">
        </div>
      `;

      document.body.appendChild(legalPage);
    }

    const legalTitle =
      document.getElementById("foodnatiLegalTitle");

    const legalContent =
      document.getElementById("foodnatiLegalContent");

    const legalBack =
      document.getElementById("foodnatiLegalBack");

    /* ============================================
       Shared footer
    ============================================ */

    const footerHTML = `
      <footer class="foodnati-legal-footer">

        <div class="foodnati-footer-brand">
          Foodnati
        </div>

        <p class="foodnati-footer-address">
          <strong>Business address</strong><br>
          Opposite VMAX,<br>
          2nd floor,<br>
          Tanuku, Andhra Pradesh, India.
        </p>

        <p class="foodnati-footer-fssai">
          FSSAI number: 20126102001096
        </p>

        <div class="foodnati-footer-copyright">
          © ${new Date().getFullYear()} Foodnati.
          All rights reserved.
        </div>

      </footer>
    `;

    /* ============================================
       Terms & conditions
    ============================================ */

    const termsHTML = `
      <div class="foodnati-legal-intro">
        <p>
          Welcome to <strong>Foodnati</strong>, a food
          ordering and delivery platform designed to
          connect customers with participating restaurants.
          Our aim is to make discovering and ordering food
          convenient and accessible.
        </p>

        <p>
          By accessing or using the Foodnati application,
          you agree to these terms and conditions.
          Please read the following information carefully
          before placing an order.
        </p>
      </div>

      <h3>1. Acceptance of terms</h3>
      <p>
        When you register, browse restaurants, or place an
        order through Foodnati, you agree to follow these
        terms and all applicable laws.
      </p>
      <ul>
        <li>Provide accurate personal and contact details.</li>
        <li>Use the application only for lawful activities.</li>
        <li>Avoid fraudulent orders or misuse of the platform.</li>
        <li>Follow applicable ordering and delivery policies.</li>
      </ul>

      <h3>2. Food ordering services</h3>
      <p>
        Foodnati allows customers to browse restaurant
        menus, choose food items, and submit orders.
        Restaurant participation, menu details, prices,
        and availability may change from time to time.
      </p>
      <ul>
        <li>Orders are subject to restaurant acceptance.</li>
        <li>Menu items may be unavailable at certain times.</li>
        <li>Restaurants prepare the food they offer.</li>
        <li>Delivery is available only in supported areas.</li>
      </ul>

      <h3>3. Pricing and payment</h3>
      <p>
        Customers should review the final order total
        before confirming a purchase. The checkout
        amount may include food prices, delivery fees,
        applicable taxes, and other clearly disclosed
        charges.
      </p>
      <ul>
        <li>Prices are displayed in Indian rupees.</li>
        <li>Available payment options appear at checkout.</li>
        <li>Applicable charges are included in the order summary.</li>
        <li>Customers should verify the amount before ordering.</li>
      </ul>

      <h3>4. Delivery services</h3>
      <p>
        Foodnati works to coordinate deliveries as
        efficiently as possible. Estimated delivery
        times may vary based on restaurant preparation,
        traffic, weather, distance, and partner availability.
      </p>
      <ul>
        <li>Delivery depends on the selected service area.</li>
        <li>Preparation times differ between restaurants.</li>
        <li>Customers must provide accurate addresses.</li>
        <li>Delivery estimates are not guaranteed arrival times.</li>
      </ul>

      <h3>5. Cancellations and refunds</h3>
      <p>
        Cancellation and refund eligibility depends on
        the order status, payment method, restaurant
        preparation, applicable policies, and legal
        requirements. Customers should report any
        order-related concerns promptly.
      </p>
      <ul>
        <li>Cancellation may be restricted after food preparation starts.</li>
        <li>Missing or incorrect items should be reported to support.</li>
        <li>Refund requests are assessed based on the circumstances.</li>
        <li>Approved refunds follow the applicable payment process.</li>
      </ul>

      <h3>6. Customer responsibilities</h3>
      <p>
        Customers are responsible for maintaining
        accurate account information and cooperating
        with restaurant and delivery personnel during
        the ordering process.
      </p>
      <ul>
        <li>Provide a valid delivery address.</li>
        <li>Keep a reachable contact number.</li>
        <li>Be available to receive the order.</li>
        <li>Treat delivery partners and restaurant staff respectfully.</li>
      </ul>

      <h3>7. Food quality and safety</h3>
      <p>
        Participating restaurants are responsible for
        preparing food in accordance with applicable
        food safety requirements. Customers with
        allergies or dietary restrictions should
        confirm relevant ingredient information
        before ordering.
      </p>

      <h3>8. Account security</h3>
      <p>
        Users should protect their account access
        information and report suspected unauthorized
        activity through the Help & support section.
      </p>

      <h3>9. Service availability</h3>
      <p>
        Foodnati may modify, maintain, or temporarily
        suspend certain services when necessary for
        operational, technical, or security reasons.
      </p>

      <h3>10. Updates to these terms</h3>
      <p>
        These terms may be revised to reflect changes
        in services or legal requirements. Important
        updates will be communicated when required.
      </p>

      <h3>11. Contact and support</h3>
      <p>
        For questions, complaints, or assistance
        relating to an order, please contact
        Foodnati through the Help & support
        section in the application.
      </p>

      ${footerHTML}
    `;

    /* ============================================
       Privacy policy
    ============================================ */

    const privacyHTML = `
      <div class="foodnati-legal-intro">
        <p>
          At <strong>Foodnati</strong>, we recognize
          the importance of protecting customer
          information. This privacy policy explains
          the types of information that may be
          collected and how it may be used to
          support our food ordering and delivery services.
        </p>

        <p>
          Please review the following sections
          to understand our intended information
          handling practices and available choices.
        </p>
      </div>

      <h3>1. Information we collect</h3>
      <p>
        Foodnati may collect information required
        to create accounts, process orders, and
        provide delivery services.
      </p>
      <ul>
        <li>Customer name and mobile number.</li>
        <li>Email address when provided.</li>
        <li>Delivery addresses and selected locations.</li>
        <li>Food orders and transaction history.</li>
        <li>Customer support requests.</li>
        <li>Device and application technical information.</li>
      </ul>

      <h3>2. How we use information</h3>
      <p>
        Customer information may be used for
        account management, order processing,
        delivery coordination, support,
        service improvements, and security.
      </p>
      <ul>
        <li>Creating and managing customer accounts.</li>
        <li>Processing food orders and delivery requests.</li>
        <li>Providing order status notifications.</li>
        <li>Resolving customer support issues.</li>
        <li>Maintaining the safety and reliability of the platform.</li>
      </ul>

      <h3>3. Location information</h3>
      <p>
        Location information may help Foodnati
        determine delivery coverage, display
        restaurants relevant to the selected area,
        and support successful order fulfillment.
      </p>
      <ul>
        <li>Checking whether delivery is available.</li>
        <li>Displaying restaurants in supported areas.</li>
        <li>Helping delivery partners find delivery addresses.</li>
        <li>Supporting location-based application features.</li>
      </ul>
      <p>
        Device location permissions can be
        managed through the phone's settings.
      </p>

      <h3>4. Sharing of information</h3>
      <p>
        Necessary order and delivery information
        may be shared with participating restaurants,
        delivery partners, and authorized service
        providers to operate the platform.
      </p>
      <ul>
        <li>Restaurants may receive relevant order details.</li>
        <li>Delivery partners may receive delivery information.</li>
        <li>Technology providers may support app operations.</li>
        <li>Information may be disclosed when legally required.</li>
      </ul>

      <h3>5. Payment information</h3>
      <p>
        Payment-related information may be
        processed according to the payment
        methods available within the application.
        Where external payment services are used,
        their applicable privacy and security
        practices may also apply.
      </p>

      <h3>6. Data security</h3>
      <p>
        Appropriate technical and organizational
        measures should be maintained to protect
        personal information against unauthorized
        access, misuse, or disclosure. No online
        system can guarantee absolute security.
      </p>

      <h3>7. Data retention</h3>
      <p>
        Information should be retained only for
        legitimate service purposes and as required
        by applicable laws or recordkeeping obligations.
      </p>

      <h3>8. Customer rights and choices</h3>
      <p>
        Subject to applicable law, customers may
        request assistance with personal information
        and available account management options.
      </p>
      <ul>
        <li>Request corrections to account details.</li>
        <li>Manage location and notification permissions.</li>
        <li>Contact support about privacy concerns.</li>
        <li>Request account deletion through available channels.</li>
      </ul>

      <h3>9. Account deletion</h3>
      <p>
        Customers may request deletion of their
        accounts using the available account
        deletion process. Certain information
        may need to be retained for legal,
        regulatory, or dispute-resolution purposes.
      </p>

      <h3>10. Changes to this policy</h3>
      <p>
        This privacy policy may be updated
        periodically. Material changes will
        be communicated when required by law.
      </p>

      <h3>11. Contact us</h3>
      <p>
        For questions about privacy or
        personal information, please contact
        Foodnati through the Help & support
        section of the application.
      </p>

      ${footerHTML}
    `;

    /* ============================================
       Navigation
    ============================================ */

    function openSettings() {
      haptic();

      if (currentScreen === "profile") {
        previousOverflow = document.body.style.overflow;
      }

      settingsPage.hidden = false;
      clearTimeout(legalClosingTimer);
      legalPage.classList.remove("is-visible");
      legalPage.hidden = true;
      document.body.style.overflow = "hidden";
      settingsPage.scrollTop = 0;

      currentScreen = "settings";
    }

    function closeSettings() {
      haptic();

      clearTimeout(legalClosingTimer);
      legalPage.classList.remove("is-visible");
      legalPage.hidden = true;
      settingsPage.hidden = true;
      document.body.style.overflow = previousOverflow;

      currentScreen = "profile";
    }

    function openLegal(type) {
      haptic();

      if (type === "terms") {
        legalTitle.textContent = "Terms & conditions";
        legalContent.innerHTML = termsHTML;
      } else if (type === "privacy") {
        legalTitle.textContent = "Privacy policy";
        legalContent.innerHTML = privacyHTML;
      } else {
        return;
      }

      settingsPage.hidden = false;
      clearTimeout(legalClosingTimer);
      legalPage.classList.remove("is-visible");
      legalPage.hidden = false;
      legalPage.scrollTop = 0;
      void legalPage.offsetWidth;
      legalPage.classList.add("is-visible");
      document.body.style.overflow = "hidden";

      currentScreen = type;
    }

    function backToSettings() {
      if (currentScreen !== "terms" && currentScreen !== "privacy") return;
      haptic();
      clearTimeout(legalClosingTimer);
      legalPage.classList.remove("is-visible");
      settingsPage.hidden = false;
      currentScreen = "settings";
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320;
      legalClosingTimer = setTimeout(() => {
        if (currentScreen === "settings") legalPage.hidden = true;
      }, duration);
    }

    /* ============================================
       Click events
    ============================================ */

    // Single-step swipe back from either screen edge.
    function bindEdgeBack(page, active, back) {
      let gesture = null;
      page.addEventListener('touchstart', e => {
        gesture = null;
        if (!active() || e.touches.length !== 1) return;
        const t = e.touches[0];
        if (!page.contains(document.elementFromPoint(t.clientX, t.clientY))) return;
        if (e.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]')) return;
        const side = t.clientX <= 24 ? 1 : t.clientX >= window.innerWidth - 24 ? -1 : 0;
        if (side) gesture = {x:t.clientX,y:t.clientY,id:t.identifier,side};
      }, {passive:true});
      page.addEventListener('touchmove', e => {
        if (!gesture) return;
        const t = e.touches[0];
        if (e.touches.length !== 1 || t.identifier !== gesture.id || !active()) { gesture = null; return; }
        const dx = (t.clientX-gesture.x)*gesture.side, dy = Math.abs(t.clientY-gesture.y);
        if (dy > 18 && dy > Math.abs(dx)) { gesture = null; return; }
        if (dx > 16 && dx > dy*1.5 && e.cancelable) e.preventDefault();
      }, {passive:false});
      page.addEventListener('touchcancel', () => { gesture = null; }, {passive:true});
      page.addEventListener('touchend', e => {
        const g = gesture; gesture = null;
        if (!g || !active() || e.touches.length) return;
        const t = Array.from(e.changedTouches).find(t => t.identifier === g.id);
        if (!t) return;
        const dx = (t.clientX-g.x)*g.side, dy = Math.abs(t.clientY-g.y);
        if (dx >= 70 && dx > dy*1.6 && dy < 65) {
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          back();
        }
      }, {passive:false});
    }
    bindEdgeBack(settingsPage, () => currentScreen === 'settings' && !settingsPage.hidden && legalPage.hidden, closeSettings);
    bindEdgeBack(legalPage, () => (currentScreen === 'terms' || currentScreen === 'privacy') && !legalPage.hidden && legalPage.classList.contains('is-visible'), backToSettings);

    openBtn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      openSettings();
    });

    settingsBack.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      closeSettings();
    });

    termsBtn?.addEventListener("click", function (event) {
      event.preventDefault();
      openLegal("terms");
    });

    privacyBtn?.addEventListener("click", function (event) {
      event.preventDefault();
      openLegal("privacy");
    });

    legalBack?.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      backToSettings();
    });

    deleteBtn?.addEventListener("click", function (event) {
      event.preventDefault();
      haptic();

      // Delete account page will be added next.
    });
  }

  /* Initialize */
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initFoodnatiSettings
    );
  } else {
    initFoodnatiSettings();
  }
})();
