/* Blacksmith & Witches — basket (One Store build, Dec 6, 2026).
   The basket holds product ids only, in this browser (localStorage).
   Prices are never trusted from the browser at checkout: basket.html
   sends only the ids to the house payment service, which reads each
   product's real price and title from the store database server-side
   and creates one Stripe Checkout session for the whole basket. */
(function () {
  'use strict';
  var KEY = 'bw_basket_v1';
  function get() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(v) ? v.filter(function (n) { return Number.isInteger(n) && n > 0; }) : [];
    } catch (e) { return []; }
  }
  function set(ids) {
    try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) { /* private mode */ }
    renderCounts();
  }
  function renderCounts() {
    var n = get().length;
    document.querySelectorAll('[data-bw-basket-count]').forEach(function (el) {
      el.textContent = n ? ' (' + n + ')' : '';
    });
  }
  function add(id, btn) {
    id = Number(id);
    if (!Number.isInteger(id) || id <= 0) return;
    var ids = get();
    if (ids.indexOf(id) === -1) { ids.push(id); set(ids); }
    if (btn) {
      var old = btn.textContent;
      btn.textContent = 'In your basket ✓';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    renderCounts();
  }
  function remove(id) {
    set(get().filter(function (n) { return n !== Number(id); }));
  }
  function clear() { set([]); }
  window.bwBasket = { get: get, set: set, add: add, remove: remove, clear: clear, renderCounts: renderCounts };
  window.bwBasketAdd = function (id, btn) { add(id, btn); };
  document.addEventListener('DOMContentLoaded', renderCounts);
  if (document.readyState !== 'loading') renderCounts();
})();
