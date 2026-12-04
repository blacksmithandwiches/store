/* Site-wide visitor style switch (Dec 2, 2026).
   Modelled on the Reading Room reader settings Dmitri approved: a
   ⚙ Style control in the header opening a panel — page ground
   (the property's own standing look as Default, then Cream, Beige,
   Soft green, Grey, Night) and a text-size stepper — remembered per
   property in localStorage. The matching early-apply bootstrap is
   injected into each page's <head> (it sets window.BWS_CFG with the
   property's storage key and scale mode, and applies any saved choice
   before first paint). This script owns the control and the panel.
   With no saved choice, nothing is applied and the page renders
   exactly as shipped. */
(function () {
  'use strict';

  var CFG = window.BWS_CFG || { key: 'bw-style', mode: 'zoom' };
  var KEY = CFG.key || 'bw-style';
  var MODE = CFG.mode || 'zoom';
  var SCALES = [80, 90, 100, 110, 120, 130];
  var DEFAULTS = { ground: 'default', scale: 100 };

  function loadSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { s = {}; }
    var out = { ground: s.ground || DEFAULTS.ground, scale: s.scale || DEFAULTS.scale };
    if (['default', 'cream', 'beige', 'green', 'grey', 'night'].indexOf(out.ground) < 0) out.ground = 'default';
    if (SCALES.indexOf(out.scale) < 0) out.scale = 100;
    return out;
  }

  function saveSettings(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode: this visit only */ }
  }

  function apply(s) {
    var d = document.documentElement;
    if (s.ground && s.ground !== 'default') d.setAttribute('data-bws-ground', s.ground);
    else d.removeAttribute('data-bws-ground');
    if (s.scale && s.scale !== 100) d.setAttribute('data-bws-scale', String(s.scale));
    else d.removeAttribute('data-bws-scale');
    if (MODE === 'rem') {
      if (s.scale && s.scale !== 100) d.style.fontSize = s.scale + '%';
      else d.style.removeProperty('font-size');
    }
  }

  var settings = loadSettings();
  apply(settings);

  /* ---------- panel ---------- */

  function optButton(value, label, swatch) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'bws-opt';
    b.setAttribute('data-value', value);
    if (swatch) {
      var sw = document.createElement('span');
      sw.className = 'bws-swatch';
      sw.style.background = swatch;
      b.appendChild(sw);
    }
    b.appendChild(document.createTextNode(label));
    return b;
  }

  var panel = null;

  function buildPanel() {
    panel = document.createElement('aside');
    panel.id = 'bwsPanel';
    panel.className = 'bws-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Style settings');
    /* Critical geometry inline (Dec 4, 2026): the panel's placement must
       hold even if bw-site-style.css fails to load or is served stale —
       placement used to ride on the stylesheet alone, and a browser whose
       copy did not apply got the panel unstyled in the page flow at the
       left edge, unreadable. Inline styles outrank any stylesheet. */
    panel.style.cssText = 'position:fixed;top:64px;right:12px;left:auto;z-index:99999;width:284px;max-width:calc(100vw - 24px);max-height:calc(100vh - 76px);overflow-y:auto;';
    panel.hidden = true;

    var head = document.createElement('div');
    head.className = 'bws-panel-head';
    var strong = document.createElement('strong');
    strong.textContent = 'Style';
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'bws-close';
    close.setAttribute('aria-label', 'Close style settings');
    close.textContent = '×';
    close.addEventListener('click', function () { togglePanel(false); });
    head.appendChild(strong);
    head.appendChild(close);
    panel.appendChild(head);

    var gLabel = document.createElement('span');
    gLabel.className = 'bws-group-label';
    gLabel.textContent = 'Page ground';
    var grounds = document.createElement('div');
    grounds.className = 'bws-group';
    grounds.appendChild(gLabel);
    var opts = document.createElement('div');
    opts.className = 'bws-opts';
    [
      ['default', 'Default', null],
      ['cream', 'Cream', '#f7f3ea'],
      ['beige', 'Beige', '#f5edd9'],
      ['green', 'Soft green', '#dce7d2'],
      ['grey', 'Grey', '#e8e8e8'],
      ['night', 'Night', '#1d2026']
    ].forEach(function (t) { opts.appendChild(optButton(t[0], t[1], t[2])); });
    grounds.appendChild(opts);
    panel.appendChild(grounds);

    var sizeGroup = document.createElement('div');
    sizeGroup.className = 'bws-group';
    var sizeLabel = document.createElement('span');
    sizeLabel.className = 'bws-group-label';
    sizeLabel.textContent = 'Text size';
    sizeGroup.appendChild(sizeLabel);
    var stepper = document.createElement('div');
    stepper.className = 'bws-stepper';
    var down = document.createElement('button');
    down.type = 'button'; down.id = 'bwsFsDown'; down.textContent = 'A−';
    down.setAttribute('aria-label', 'Smaller text');
    var val = document.createElement('span');
    val.id = 'bwsFsVal'; val.className = 'bws-fs-val';
    var up = document.createElement('button');
    up.type = 'button'; up.id = 'bwsFsUp'; up.textContent = 'A+';
    up.setAttribute('aria-label', 'Larger text');
    down.addEventListener('click', function () { stepScale(-1); });
    up.addEventListener('click', function () { stepScale(1); });
    stepper.appendChild(down); stepper.appendChild(val); stepper.appendChild(up);
    sizeGroup.appendChild(stepper);
    panel.appendChild(sizeGroup);

    var reset = document.createElement('button');
    reset.type = 'button';
    reset.id = 'bwsReset';
    reset.className = 'bws-reset';
    reset.textContent = 'Reset to defaults';
    reset.addEventListener('click', function () {
      settings = { ground: 'default', scale: 100 };
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      apply(settings);
      refreshPanel();
    });
    panel.appendChild(reset);

    panel.addEventListener('click', function (ev) {
      var t = ev.target;
      while (t && t !== panel && !(t.getAttribute && t.getAttribute('data-value'))) t = t.parentNode;
      if (!t || t === panel || !t.getAttribute) return;
      settings.ground = t.getAttribute('data-value');
      commit();
    });

    return panel;
  }

  function stepScale(dir) {
    var i = SCALES.indexOf(settings.scale);
    if (i < 0) i = SCALES.indexOf(100);
    i = Math.max(0, Math.min(SCALES.length - 1, i + dir));
    settings.scale = SCALES[i];
    commit();
  }

  function commit() {
    saveSettings(settings);
    apply(settings);
    refreshPanel();
  }

  function refreshPanel() {
    if (!panel) return;
    var btns = panel.querySelectorAll('[data-value]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-value') === settings.ground ? 'true' : 'false');
    }
    var val = panel.querySelector('#bwsFsVal');
    if (val) val.textContent = settings.scale + '%';
    var down = panel.querySelector('#bwsFsDown');
    var up = panel.querySelector('#bwsFsUp');
    if (down) down.disabled = settings.scale <= SCALES[0];
    if (up) up.disabled = settings.scale >= SCALES[SCALES.length - 1];
  }

  function togglePanel(open) {
    if (!panel) { buildPanel(); document.body.appendChild(panel); refreshPanel(); }
    panel.hidden = !open;
    var opener = document.getElementById('bwsOpen');
    if (opener) opener.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* ---------- wiring ---------- */

  function init() {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'bwsOpen';
    btn.className = 'bws-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '⚙ Style';
    btn.addEventListener('click', function () { togglePanel(!panel || panel.hidden); });

    var mount = document.getElementById('bwStyleMount');
    if (mount) {
      mount.appendChild(btn);
    } else {
      var wrap = document.createElement('span');
      wrap.className = 'bws-mount';
      wrap.appendChild(btn);
      var header = document.querySelector('header');
      if (header) header.appendChild(wrap);
      else {
        wrap.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99998;';
        document.body.appendChild(wrap);
      }
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && panel && !panel.hidden) togglePanel(false);
    });
    document.addEventListener('click', function (ev) {
      if (panel && !panel.hidden && !panel.contains(ev.target) &&
          ev.target.id !== 'bwsOpen' && !ev.target.closest('#bwsOpen')) {
        togglePanel(false);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
