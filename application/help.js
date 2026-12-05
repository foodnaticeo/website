(function () {
  "use strict";
  function initHelpPage() {
    const helpBtn = document.getElementById("mithaiHelpBtn");
    if (!helpBtn || document.getElementById("mithaiHelpPage")) return;
    const isAndroid = /Android/i.test(navigator.userAgent);
    const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const style = document.createElement("style");
    style.textContent = `
      #mithaiHelpPage {position:fixed;inset:0;z-index:2147483001;background:#fff;color:#17243b;display:none;flex-direction:column;font-family:Poppins,Arial,sans-serif;overflow:hidden;margin:0;padding:0;overscroll-behavior:none;}
      #mithaiHelpPage.is-open {display:flex;}
      #mithaiHelpPage * {box-sizing:border-box;}
      .mhelp-topspace {height:${isAndroid ? '15px' : 'calc(44px + env(safe-area-inset-top, 0px))'};flex-shrink:0;}
      .mhelp-header {display:flex;align-items:center;gap:14px;padding:12px 18px 18px;border-bottom:1px solid #f0f0f2;background:#fff;flex-shrink:0;}
      .mhelp-back {border:0;background:transparent;color:#17243b;font-size:20px;width:36px;height:38px;display:grid;place-items:center;cursor:pointer;padding:0;}
      .mhelp-heading {font-size:18px;font-weight:600;margin:0;}
      ${isAndroid ? '#mithaiHelpPage .mhelp-back,#mithaiHelpPage .mhelp-heading {transform:translateY(4px);}' : ''}
      .mhelp-body {flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;background:#fff;padding:16px;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch;}
      .mhelp-message {max-width:82%;padding:10px 13px;border-radius:14px;font-size:13px;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap;flex-shrink:0;}
      .mhelp-message.customer {align-self:flex-end;background:#ffe7f0;color:#17243b;border-bottom-right-radius:4px;}
      .mhelp-message.support {align-self:flex-start;background:#f2f3f6;color:#17243b;border-bottom-left-radius:4px;}
      .mhelp-composer {display:flex;align-items:flex-end;gap:10px;padding:8px 14px;padding-bottom:28px;margin:0;background:#fff;border-top:1px solid #f0f0f2;flex-shrink:0;width:100%;}
      .mhelp-input {flex:1;min-width:0;width:100%;height:44px;min-height:44px;max-height:110px;padding:11px 14px;border:1px solid #e8e8ed;border-radius:22px;background:#f7f7f9;color:#17243b;font:14px Poppins,Arial,sans-serif;line-height:20px;resize:none;outline:none;overflow-y:auto;margin:0;-webkit-appearance:none;appearance:none;}
      .mhelp-input:focus {border-color:#f3aac4;}
      .mhelp-input::placeholder {color:#999da7;}
      .mhelp-send {width:44px;height:44px;min-width:44px;border:0;border-radius:50%;background:#e82b65;color:#fff;display:grid;place-items:center;font-size:17px;flex-shrink:0;cursor:pointer;padding:0;margin:0;}
      .mhelp-send:disabled {opacity:.45;cursor:default;}
      .mhelp-send i {transform:translateX(-1px);}
      #mithaiHelpPage.keyboard-open .mhelp-composer {padding-bottom:16px;}
      html.mhelp-active,body.mhelp-active {overflow:hidden!important;overscroll-behavior:none;}
      #mithaiHelpPage .mhelp-header,#mithaiHelpPage .mhelp-topspace {touch-action:none;}
      ${isIOS ? `
      html.mhelp-active, html.mhelp-active body {height:100% !important;min-height:0 !important;padding:0 !important;margin:0 !important;overflow:hidden !important;background:#fff !important;}
      html.mhelp-active body {position:relative;}
      html.mhelp-active body::after {content:"";position:fixed;inset:-100vh 0;background:#fff;z-index:2147483000;pointer-events:none;}
      html.mhelp-active #mithaiHelpPage.is-open {position:absolute !important;left:0;right:0;bottom:auto;}
      #mithaiHelpPage .mhelp-input {font-size:16px !important;}
      #mithaiHelpPage .mhelp-body {touch-action:pan-y;overflow-x:hidden;}
      ` : ''}
    `;
    document.head.appendChild(style);
    const page = document.createElement("section");
    page.id = "mithaiHelpPage";
    page.setAttribute("aria-label", "Help & Support");
    page.innerHTML = `
      <div class="mhelp-topspace"></div>
      <header class="mhelp-header">
        <button class="mhelp-back" id="mithaiHelpBack" type="button" aria-label="Back"><i class="fa-solid fa-arrow-left"></i></button>
        <h1 class="mhelp-heading">Help & Support</h1>
      </header>
      <main class="mhelp-body" id="mhelpMessages"></main>
      <form class="mhelp-composer" id="mhelpForm">
        <textarea class="mhelp-input" id="mhelpInput" rows="1" placeholder="Type a message..." aria-label="Type a message"></textarea>
        <button class="mhelp-send" id="mhelpSend" type="submit" aria-label="Send message" disabled><i class="fa-solid fa-paper-plane"></i></button>
      </form>`;
    document.body.appendChild(page);
    const messages = page.querySelector("#mhelpMessages");
    const input = page.querySelector("#mhelpInput");
    const sendBtn = page.querySelector("#mhelpSend");
    const form = page.querySelector("#mhelpForm");
    let previousOverflow = "", isOpen = false, keyboardBaseHeight = 0, frame = 0;
    function scrollToBottom() { messages.scrollTop = messages.scrollHeight; }
    function resizeInput() {
      input.style.height = "44px";
      const height = Math.max(44, Math.min(input.scrollHeight, 110));
      input.style.height = height + "px";
      sendBtn.disabled = !input.value.trim();
    }
    function addMessage(text, sender = "customer") {
      const bubble = document.createElement("div");
      bubble.className = "mhelp-message " + sender;
      bubble.textContent = text;
      messages.appendChild(bubble);
      requestAnimationFrame(scrollToBottom);
    }
    function openHelp() {
      if (isOpen) return;
      isOpen = true;
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.classList.add("mhelp-active");
      document.body.classList.add("mhelp-active");
      page.classList.add("is-open");
      keyboardBaseHeight = window.visualViewport?.height || window.innerHeight;
      updateKeyboard();
      requestAnimationFrame(scrollToBottom);
    }
    function closeHelp() {
      if (!isOpen) return;
      isOpen = false;
      input.blur();
      cancelAnimationFrame(frame);
      frame = 0;
      page.classList.remove("is-open", "keyboard-open");
      page.style.top = "";
      page.style.height = "";
      page.style.bottom = "";
      document.documentElement.classList.remove("mhelp-active");
      document.body.classList.remove("mhelp-active");
      document.body.style.overflow = previousOverflow;
    }
    function updateKeyboard() {
      if (!isOpen) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!isOpen) return;
        const viewport = window.visualViewport;
        const height = isIOS ? (viewport?.height || window.innerHeight) : Math.min(window.innerHeight, viewport?.height || window.innerHeight);
        if (isIOS || document.activeElement !== input) keyboardBaseHeight = Math.max(keyboardBaseHeight, height);
        const keyboardOpen = keyboardBaseHeight - height > (isIOS ? 80 : 120);
        const nearBottom = messages.scrollHeight - messages.clientHeight - messages.scrollTop < 40;
        page.classList.toggle("keyboard-open", keyboardOpen);
        page.style.bottom = "auto";
        page.style.top = (isIOS ? Math.max(0, viewport?.pageTop ?? window.scrollY) : (viewport?.offsetTop || 0)) + "px";
        page.style.height = height + "px";
        if (nearBottom) requestAnimationFrame(scrollToBottom);
      });
    }
    input.addEventListener("input", resizeInput);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      addMessage(text, "customer");
      input.value = "";
      resizeInput();
      input.focus({ preventScroll: true });
    });
    helpBtn.addEventListener("click", openHelp);
    page.querySelector("#mithaiHelpBack").addEventListener("click", closeHelp);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && isOpen) closeHelp();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", updateKeyboard);
      window.visualViewport.addEventListener("scroll", updateKeyboard);
    }
    input.addEventListener("focus", function () { requestAnimationFrame(updateKeyboard); });
    input.addEventListener("blur", function () { setTimeout(updateKeyboard, 100); });
    window.addEventListener("resize", updateKeyboard);
    if (isIOS) {
      window.addEventListener("scroll", updateKeyboard, {passive:true});
      window.addEventListener("orientationchange", () => { keyboardBaseHeight = 0; updateKeyboard(); });
    }
    resizeInput();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHelpPage, { once: true });
  } else { initHelpPage(); }
})();
