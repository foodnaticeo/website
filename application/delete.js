
/* ==========================================
   FOODNATI - DELETE ACCOUNT BOTTOM SHEET
   Slide to delete + loader + logout
========================================== */

(function () {
  "use strict";

  function initDeleteAccountSheet() {
    const deleteBtn = document.getElementById("mithaiDeleteAccountBtn");

    if (!deleteBtn || deleteBtn.dataset.deleteSheetReady === "true") {
      return;
    }

    deleteBtn.dataset.deleteSheetReady = "true";

    /* DEVELOPMENT ONLY: demo OTP does not verify phone ownership.
       Do not use this direct delete flow in a public production app.
       Supabase RLS may reject this request. Never expose service_role keys. */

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

        navigator.vibrate?.(15);
      } catch (_) {}
    }

    /* CSS */
    if (!document.getElementById("foodnatiDeleteSheetStyles")) {
      const style = document.createElement("style");
      style.id = "foodnatiDeleteSheetStyles";

      style.textContent = `
        .foodnati-delete-overlay {
          position: fixed;
          inset: 0;
          z-index: 2147483005;
          background: rgba(12, 19, 32, .45);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          opacity: 0;
          visibility: hidden;
          transition: opacity .25s ease, visibility .25s ease;
        }

        .foodnati-delete-overlay.active {
          opacity: 1;
          visibility: visible;
        }

        .foodnati-delete-sheet {
          width: 100%;
          max-width: 520px;
          background: #fff;
          border-radius: 25px 25px 0 0;
          padding: 12px 22px
            calc(30px + env(safe-area-inset-bottom, 0px));
          transform: translateY(105%);
          transition: transform .32s ease;
          font-family: 'Fredoka', sans-serif;
          box-sizing: border-box;
        }

        .foodnati-delete-overlay.active .foodnati-delete-sheet {
          transform: translateY(0);
        }

        .foodnati-delete-handle {
          width: 38px;
          height: 4px;
          background: #dddddd;
          border-radius: 10px;
          margin: 0 auto 26px;
        }

        .foodnati-delete-title {
          font-size: 22px;
          font-weight: 600;
          color: #17243B;
          margin: 0 0 10px;
        }

        .foodnati-delete-desc {
          font-size: 14px;
          font-weight: 400;
          line-height: 1.7;
          color: #77808d;
          margin: 0 0 25px;
        }

        .foodnati-delete-slider {
          position: relative;
          height: 60px;
          width: 100%;
          border-radius: 50px;
          background: #fff0f5;
          overflow: hidden;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
        }

        .foodnati-delete-progress {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 0;
          width: 0;
          background: #E82B65;
          border-radius: 50px;
          transition: width .2s ease;
        }

        .foodnati-delete-slide-text {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          padding-left: 32px;
          color: #E82B65;
          font-size: 15px;
          font-weight: 600;
          pointer-events: none;
          transition: opacity .2s ease;
        }

        .foodnati-delete-thumb {
          position: absolute;
          top: 5px;
          left: 5px;
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: #E82B65;
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 19px;
          cursor: grab;
          touch-action: none;
          z-index: 2;
          transition: left .2s ease;
        }

        .foodnati-delete-thumb.dragging {
          transition: none;
          cursor: grabbing;
        }

        .foodnati-delete-thumb.loading {
          cursor: default;
        }

        .foodnati-delete-spinner {
          width: 20px;
          height: 20px;
          border: 2.5px solid rgba(255,255,255,.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: foodnatiDeleteSpin .7s linear infinite;
        }

        @keyframes foodnatiDeleteSpin {
          to { transform: rotate(360deg); }
        }

        .foodnati-delete-cancel {
          display: block;
          width: 100%;
          margin-top: 18px;
          padding: 13px;
          background: transparent;
          border: none;
          color: #77808d;
          font-family: 'Fredoka', sans-serif;
          font-size: 15px;
          font-weight: 500;
          cursor: pointer;
        }

        .foodnati-delete-error {
          min-height: 18px;
          margin-top: 12px;
          color: #d32f2f;
          font-size: 12px;
          line-height: 1.5;
          text-align: center;
        }
      `;

      document.head.appendChild(style);
    }

    /* HTML */
    const existingOverlay = document.getElementById("foodnatiDeleteOverlay");
    if (existingOverlay) existingOverlay.remove();

    const overlay = document.createElement("div");
    overlay.id = "foodnatiDeleteOverlay";
    overlay.className = "foodnati-delete-overlay";

    overlay.innerHTML = `
      <div class="foodnati-delete-sheet"
           role="dialog"
           aria-modal="true"
           aria-labelledby="foodnatiDeleteTitle">

        <div class="foodnati-delete-handle"></div>

        <h2 class="foodnati-delete-title"
            id="foodnatiDeleteTitle">
          Delete account?
        </h2>

        <p class="foodnati-delete-desc">
          Your data in Foodnati will be deleted and
          you will be logged out. This action cannot
          be undone.
        </p>

        <div class="foodnati-delete-slider"
             id="foodnatiDeleteSlider">

          <div class="foodnati-delete-progress"
               id="foodnatiDeleteProgress"></div>

          <span class="foodnati-delete-slide-text"
                id="foodnatiDeleteText">
            Slide to delete
          </span>

          <div class="foodnati-delete-thumb"
               id="foodnatiDeleteThumb"
               role="slider"
               tabindex="0"
               aria-label="Slide to delete data"
               aria-valuemin="0"
               aria-valuemax="100"
               aria-valuenow="0">
            <i class="fa-solid fa-angles-right"></i>
          </div>
        </div>

        <div class="foodnati-delete-error"
             id="foodnatiDeleteError"
             role="alert"></div>

        <button type="button"
                class="foodnati-delete-cancel"
                id="foodnatiDeleteCancel">
          Cancel
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const slider = document.getElementById("foodnatiDeleteSlider");
    const thumb = document.getElementById("foodnatiDeleteThumb");
    const progress = document.getElementById("foodnatiDeleteProgress");
    const slideText = document.getElementById("foodnatiDeleteText");
    const cancelBtn = document.getElementById("foodnatiDeleteCancel");
    const errorBox = document.getElementById("foodnatiDeleteError");

    let dragging = false;
    let loading = false;
    let completed = false;
    let currentX = 0;

    const THUMB_OFFSET = 5;
    const THUMB_WIDTH = 50;

    function maxTravel() {
      return Math.max(0, slider.clientWidth - THUMB_WIDTH - 10);
    }

    function setPosition(value, instant = false) {
      currentX = Math.max(0, Math.min(value, maxTravel()));

      thumb.style.transition = instant ? "none" : "left .2s ease";
      progress.style.transition = instant ? "none" : "width .2s ease";

      thumb.style.left = (THUMB_OFFSET + currentX) + "px";
      progress.style.width =
        (currentX + THUMB_WIDTH + THUMB_OFFSET) + "px";

      const percent = maxTravel()
        ? Math.round((currentX / maxTravel()) * 100)
        : 0;

      thumb.setAttribute("aria-valuenow", String(percent));
      slideText.style.opacity = String(Math.max(0, 1 - percent / 65));
    }

    function resetSlider() {
      if (loading) return;

      completed = false;
      dragging = false;
      thumb.classList.remove("dragging", "loading");
      thumb.innerHTML = '<i class="fa-solid fa-angles-right"></i>';
      slideText.textContent = "Slide to delete";
      errorBox.textContent = "";
      setPosition(0);
    }

    function openSheet() {
      haptic();
      resetSlider();
      overlay.classList.add("active");
    }

    function closeSheet() {
      if (loading) return;
      haptic();
      overlay.classList.remove("active");
      resetSlider();
    }

    /* DELETE CURRENT USER PROFILE ONLY */
    async function deleteCurrentProfile() {
      if (loading || completed) return;

      loading = true;
      completed = true;
      dragging = false;

      haptic();

      setPosition(maxTravel());

      thumb.classList.add("loading");
      thumb.innerHTML = '<span class="foodnati-delete-spinner"></span>';
      slideText.textContent = "Deleting...";
      slideText.style.opacity = "0";
      cancelBtn.disabled = true;
      errorBox.textContent = "";

      try {
        const user = typeof window.mithaiGetLoggedInUser === "function"
          ? window.mithaiGetLoggedInUser()
          : JSON.parse(localStorage.getItem("mithai_demo_session") || "null");
        const phone = user?.mobile_number;
        if (!/^[6-9]\d{9}$/.test(phone || "")) {
          throw new Error("Please log in again to delete your profile.");
        }
        const client = window.mithaiSupabase || window.supabaseClient;
        if (!client || typeof client.from !== "function") {
          throw new Error("Supabase client is not initialized.");
        }
        // Delete only the profile matching the locally saved demo mobile.
        // .select() confirms that Supabase actually deleted a visible row.
        const { data: deletedRows, error: deleteError } = await client
          .from("mithai_profiles")
          .delete()
          .eq("mobile_number", phone)
          .select("mobile_number");
        if (deleteError) throw deleteError;
        if (!deletedRows?.length) {
          throw new Error("No profile deleted. Check Supabase RLS DELETE/SELECT policies.");
        }
        if (typeof window.mithaiLogout === "function") {
          window.mithaiLogout();
        } else {
          localStorage.removeItem("mithai_demo_session");
        }

        slideText.textContent = "Account deleted";
        thumb.innerHTML = '<i class="fa-solid fa-check"></i>';

        /* Redirect to your login / welcome page */
        window.location.reload();

      } catch (error) {
        console.error("Foodnati profile deletion:", error);

        loading = false;
        completed = false;
        cancelBtn.disabled = false;

        resetSlider();
        errorBox.textContent =
          error?.message || "Unable to delete profile. Please try again.";
      }
    }

    /* POINTER / TOUCH DRAG */
    thumb.addEventListener("pointerdown", function (event) {
      if (loading) return;

      event.preventDefault();
      dragging = true;
      thumb.classList.add("dragging");

      thumb.setPointerCapture?.(event.pointerId);
    });

    thumb.addEventListener("pointermove", function (event) {
      if (!dragging || loading) return;

      const rect = slider.getBoundingClientRect();
      const nextX =
        event.clientX - rect.left - THUMB_OFFSET - THUMB_WIDTH / 2;

      setPosition(nextX, true);
    });

    function finishDrag() {
      if (!dragging || loading) return;

      dragging = false;
      thumb.classList.remove("dragging");

      if (currentX >= maxTravel() * 0.93) {
        deleteCurrentProfile();
      } else {
        setPosition(0);
      }
    }

    thumb.addEventListener("pointerup", finishDrag);
    thumb.addEventListener("pointercancel", function () {
      dragging = false;
      thumb.classList.remove("dragging");
      if (!loading) setPosition(0);
    });

    /* Keyboard accessibility */
    thumb.addEventListener("keydown", function (event) {
      if (loading) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setPosition(currentX + maxTravel() / 10);
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPosition(currentX - maxTravel() / 10);
      }

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();

        if (currentX >= maxTravel() * 0.93) {
          deleteCurrentProfile();
        } else {
          setPosition(maxTravel());
        }
      }
    });

    deleteBtn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      openSheet();
    });

    cancelBtn.addEventListener("click", closeSheet);

    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) {
        closeSheet();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDeleteAccountSheet);
  } else {
    initDeleteAccountSheet();
  }
})();
