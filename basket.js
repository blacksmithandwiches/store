/* Blacksmith & Witches — cart (One Store build, Dec 6, 2026; Amazon-pattern
   redo, Dec 6, 2026). Internals keep the original names: the cart holds
   product ids only, in this browser (localStorage, key bw_basket_v1).
   Prices are never trusted from the browser at checkout: basket.html
   sends only the ids to the house payment service, which reads each
   product's real price and title from the store database server-side
   and creates one Stripe Checkout session for the whole cart. The
   subtotal shown in the confirmation panel is display only, computed
   from the store's own catalogue data (doors.json). */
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
  /* Full-cart icon state (Dmitri, Dec 6, 2026): when the cart holds one or
     more items, each cart door's Lucide cart glyph renders FILLED (solid,
     in the icon's own colour) instead of the empty outline. renderCounts
     toggles .bw-cart-full on the door anchor; CSS does the filling, so the
     state holds whenever Lucide swaps the door's <i> for its <svg> —
     before or after this script runs — and every door on the page switches
     together on add, delete and empty. Size and layout never change. */
  var ICON_CSS = 'a.bw-cart-full svg.lucide-shopping-cart{fill:currentColor}';
  function ensureIconCss() {
    if (!document.head || document.getElementById('bwCartIconCss')) return;
    var s = document.createElement('style');
    s.id = 'bwCartIconCss';
    s.textContent = ICON_CSS;
    document.head.appendChild(s);
  }
  function renderCounts() {
    ensureIconCss();
    var n = get().length;
    document.querySelectorAll('[data-bw-basket-count]').forEach(function (el) {
      el.textContent = n ? ' (' + n + ')' : '';
      var door = el.closest ? el.closest('a') : null;
      if (door && door.classList) door.classList.toggle('bw-cart-full', n > 0);
    });
  }
  function remove(id) {
    set(get().filter(function (n) { return n !== Number(id); }));
  }
  function clear() { set([]); }

  /* ---- Amazon-pattern confirmation panel (slide-over) ---- */
  var catalogue = null;      // doors.json items, once loaded
  var catalogueWaiters = [];
  function loadCatalogue(cb) {
    if (catalogue) { cb(catalogue); return; }
    catalogueWaiters.push(cb);
    if (catalogueWaiters.length > 1) return;
    function done(d) {
      catalogue = Array.isArray(d) ? d : [];
      var w = catalogueWaiters; catalogueWaiters = [];
      w.forEach(function (f) { f(catalogue); });
    }
    fetch('/doors.json').then(function (r) { return r.json(); }).then(done).catch(function () {
      fetch('/doors.json').then(function (r) { return r.json(); }).then(done).catch(function () { done([]); });
    });
  }
  function money(n) { return '$' + Number(n).toFixed(2); }
  var PANEL_CSS = [
    '#bwCartOverlay{position:fixed;inset:0;background:rgba(10,36,88,.45);z-index:9998;opacity:0;transition:opacity .25s ease}',
    '#bwCartPanel{position:fixed;top:0;right:0;height:100%;width:420px;max-width:100vw;background:#fff;z-index:9999;box-shadow:-8px 0 32px rgba(10,36,88,.25);transform:translateX(105%);transition:transform .3s ease;display:flex;flex-direction:column;font-family:inherit;color:#14202e}',
    '#bwCartPanel.bw-open{transform:translateX(0)}',
    '@media (max-width:480px){#bwCartPanel{width:100vw}}',
    '.bwCartHead{display:flex;align-items:center;gap:10px;padding:20px 20px 6px}',
    '.bwCartCheck{flex:none;width:30px;height:30px;border-radius:50%;background:#067D62;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:900}',
    '.bwCartHead h2{font-size:22px;margin:0;color:#0A2458}',
    '.bwCartClose{margin-left:auto;background:none;border:none;font-size:26px;line-height:1;cursor:pointer;color:#5b6b7c;padding:4px 8px}',
    '.bwCartItem{display:flex;gap:14px;padding:16px 20px;align-items:flex-start}',
    '.bwCartItem img{width:64px;height:96px;object-fit:cover;border-radius:8px;border:1px solid #dbe4ee}',
    '.bwCartItem .bwT{font-weight:900;color:#0A2458;font-size:17px;line-height:1.3}',
    '.bwCartItem .bwP{font-weight:900;color:#0A2458;margin-top:4px}',
    '.bwCartSub{border-top:1px solid #dbe4ee;margin:4px 20px 0;padding:14px 0 4px;font-size:17px}',
    '.bwCartSub strong{color:#0A2458}',
    '.bwCartBtns{display:flex;flex-direction:column;gap:10px;padding:16px 20px 24px}',
    '.bwCartGo{display:block;text-align:center;background:#FFD500;color:#0A2458;font-weight:900;font-size:17px;border:none;border-radius:999px;padding:14px;cursor:pointer;text-decoration:none}',
    '.bwCartStay{display:block;text-align:center;background:#fff;color:#005BBB;font-weight:800;font-size:16px;border:2px solid #dbe4ee;border-radius:999px;padding:12px;cursor:pointer}',
    '.bwCartNote{padding:0 20px;font-size:14px;color:#5b6b7c}'
  ].join('\n');
  var overlayEl = null, panelEl = null;
  function ensurePanel() {
    if (panelEl) return;
    var style = document.createElement('style');
    style.textContent = PANEL_CSS;
    document.head.appendChild(style);
    overlayEl = document.createElement('div');
    overlayEl.id = 'bwCartOverlay';
    overlayEl.style.display = 'none';
    overlayEl.addEventListener('click', closePanel);
    panelEl = document.createElement('aside');
    panelEl.id = 'bwCartPanel';
    panelEl.setAttribute('aria-label', 'Cart confirmation');
    document.body.appendChild(overlayEl);
    document.body.appendChild(panelEl);
  }
  function closePanel() {
    if (!panelEl) return;
    panelEl.classList.remove('bw-open');
    if (overlayEl) {
      overlayEl.style.opacity = '0';
      setTimeout(function () { overlayEl.style.display = 'none'; }, 260);
    }
  }
  function showPanel(item, already) {
    ensurePanel();
    var ids = get();
    loadCatalogue(function (items) {
      var byId = {};
      items.forEach(function (p) { byId[p.id] = p; });
      var prod = item || null;
      var total = 0, priced = 0;
      ids.forEach(function (id) { var p = byId[id]; if (p && isFinite(Number(p.price))) { total += Number(p.price); priced++; } });
      panelEl.innerHTML = '';
      var head = document.createElement('div'); head.className = 'bwCartHead';
      var check = document.createElement('span'); check.className = 'bwCartCheck'; check.textContent = '✓';
      var h = document.createElement('h2'); h.textContent = already ? 'Already in your cart' : 'Added to Cart';
      var x = document.createElement('button'); x.className = 'bwCartClose'; x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
      x.addEventListener('click', closePanel);
      head.appendChild(check); head.appendChild(h); head.appendChild(x);
      panelEl.appendChild(head);
      if (prod) {
        var row = document.createElement('div'); row.className = 'bwCartItem';
        if (prod.cover) { var img = document.createElement('img'); img.src = prod.cover; img.alt = ''; row.appendChild(img); }
        var info = document.createElement('div');
        var t = document.createElement('div'); t.className = 'bwT'; t.textContent = prod.title || 'Item';
        info.appendChild(t);
        if (isFinite(Number(prod.price))) { var pr = document.createElement('div'); pr.className = 'bwP'; pr.textContent = money(prod.price) + ' CAD'; info.appendChild(pr); }
        row.appendChild(info);
        panelEl.appendChild(row);
      }
      var sub = document.createElement('div'); sub.className = 'bwCartSub';
      var n = ids.length;
      sub.innerHTML = 'Cart subtotal (' + n + (n === 1 ? ' item' : ' items') + ')' + (priced ? ': <strong>' + money(total) + ' CAD</strong>' : '');
      panelEl.appendChild(sub);
      var note = document.createElement('p'); note.className = 'bwCartNote';
      note.textContent = 'Promotion codes, including WINTER20, apply to the whole cart at checkout.';
      panelEl.appendChild(note);
      var btns = document.createElement('div'); btns.className = 'bwCartBtns';
      var go = document.createElement('a'); go.className = 'bwCartGo'; go.href = '/basket.html'; go.textContent = 'Proceed to checkout';
      var stay = document.createElement('button'); stay.className = 'bwCartStay'; stay.type = 'button'; stay.textContent = 'Continue shopping';
      stay.addEventListener('click', closePanel);
      btns.appendChild(go); btns.appendChild(stay);
      panelEl.appendChild(btns);
      overlayEl.style.display = 'block';
      requestAnimationFrame(function () {
        overlayEl.style.opacity = '1';
        panelEl.classList.add('bw-open');
      });
    });
  }
  function add(id, btn) {
    id = Number(id);
    if (!Number.isInteger(id) || id <= 0) return;
    var ids = get();
    var already = ids.indexOf(id) !== -1;
    if (!already) { ids.push(id); set(ids); }
    renderCounts();
    loadCatalogue(function (items) {
      var prod = null;
      items.forEach(function (p) { if (Number(p.id) === id) prod = p; });
      showPanel(prod, already);
    });
  }
  window.bwBasket = { get: get, set: set, add: add, remove: remove, clear: clear, renderCounts: renderCounts, closePanel: closePanel };
  window.bwBasketAdd = function (id, btn) { add(id, btn); };
  document.addEventListener('DOMContentLoaded', renderCounts);
  if (document.readyState !== 'loading') renderCounts();
})();
