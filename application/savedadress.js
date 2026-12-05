/* FOODNATI — Saved addresses: both-edge, single-step back */
(function () {
  'use strict';
  let gesture = null;
  const getPage = () => document.getElementById('foodnatiSavedAddressesPage');
  document.addEventListener('touchstart', e => {
    gesture = null;
    const page = getPage();
    if (!page?.classList.contains('is-open') || !page.contains(e.target) || e.touches.length !== 1) return;
    if (e.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]')) return;
    const t = e.touches[0];
    const side = t.clientX <= 24 ? 1 : t.clientX >= window.innerWidth - 24 ? -1 : 0;
    if (!side) return;
    gesture = {page, x:t.clientX, y:t.clientY, id:t.identifier, side};
    // Reserve edge gestures for navigation, not address-card deletion.
    e.stopPropagation();
  }, {capture:true, passive:true});
  document.addEventListener('touchmove', e => {
    if (!gesture) return;
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.identifier !== gesture.id) { gesture.cancelled = true; return; }
    const dx = (t.clientX - gesture.x) * gesture.side;
    const dy = Math.abs(t.clientY - gesture.y);
    if (dy > 18 && dy > Math.abs(dx)) gesture.cancelled = true;
    if (!gesture.cancelled && dx > 16 && dx > dy * 1.5 && e.cancelable) e.preventDefault();
    e.stopPropagation();
  }, {capture:true, passive:false});
  document.addEventListener('touchcancel', () => { gesture = null; }, {capture:true, passive:true});
  document.addEventListener('touchend', e => {
    const g = gesture; gesture = null;
    if (!g) return;
    e.stopPropagation();
    if (g.cancelled || !g.page.classList.contains('is-open') || e.touches.length) return;
    const t = Array.from(e.changedTouches).find(t => t.identifier === g.id);
    if (!t) return;
    const dx = (t.clientX - g.x) * g.side;
    const dy = Math.abs(t.clientY - g.y);
    if (dx >= 70 && dx > dy * 1.6 && dy < 65) {
      if (e.cancelable) e.preventDefault();
      g.page.querySelector('#fsaBack')?.click();
    }
  }, {capture:true, passive:false});
})();
