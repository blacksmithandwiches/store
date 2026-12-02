/* Demo reader — reader settings (Dec 2, 2026).
   The Reading Shelf settings (bw-reading) carried to the main
   site's whole-book demo readers (read-oedipus.html,
   read-odyssey.html) at Dmitri's order ("implement it
   everywhere"). Same panel: page-colour presets (white, cream,
   beige, soft green, grey, night), a text-size stepper, font
   choice, page width, line spacing, a justify toggle and a Reset
   button. Changes apply instantly and persist between visits
   (localStorage, demo-only keys); the reader's place on the page
   is remembered and restored on return. The matching early-apply
   bootstrap sits in each page's <head> so saved settings are in
   force before the text paints. Defaults preserve the demo skin
   exactly as it stood: no stored settings -> no attributes, no
   variables, the standing styles alone. */
(function () {
  'use strict';

  var SETTINGS_KEY = 'bw-demo-settings';
  var POSITIONS_KEY = 'bw-demo-positions';

  var FONTS = {
    georgia: 'Georgia, "Times New Roman", serif',
    times: '"Times New Roman", Times, serif',
    sans: 'Verdana, Geneva, "Segoe UI", sans-serif',
    mono: '"Courier New", Courier, monospace'
  };
  var WIDTHS = { '70': '640px', '80': '740px', '90': '840px', '100': '980px' };
  var FS_MIN = 13, FS_MAX = 29, FS_STEP = 2, FS_DEFAULT = 17;
  var LH_DEFAULT = 1.8;
  var DEFAULT_THEME = 'cream';

  var DEFAULTS = { theme: DEFAULT_THEME, fs: FS_DEFAULT, font: 'georgia', width: '90', lh: null, align: null };

  function loadStored() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function merged(stored) {
    var out = {}, k;
    for (k in DEFAULTS) out[k] = (stored[k] === undefined ? DEFAULTS[k] : stored[k]);
    if (!FONTS[out.font]) out.font = DEFAULTS.font;
    if (!WIDTHS[out.width]) out.width = DEFAULTS.width;
    if (typeof out.fs !== 'number' || !isFinite(out.fs)) out.fs = FS_DEFAULT;
    out.fs = Math.max(FS_MIN, Math.min(FS_MAX, out.fs));
    return out;
  }
  function effJustified(s) { return s.align ? s.align === 'justify' : false; }

  var stored = loadStored();
  var settings = merged(stored);

  function apply() {
    var d = document.documentElement;
    var has = Object.keys(stored).length > 0;
    var st = d.style;
    if (settings.theme && settings.theme !== DEFAULT_THEME) d.setAttribute('data-bw-theme', settings.theme);
    else d.removeAttribute('data-bw-theme');
    if (has) {
      d.setAttribute('data-bw-custom', '1');
      st.setProperty('--bw-fs', settings.fs + 'px');
      st.setProperty('--bw-lh', String(settings.lh || LH_DEFAULT));
      st.setProperty('--bw-font', FONTS[settings.font]);
      st.setProperty('--bw-width', WIDTHS[settings.width]);
      st.setProperty('--bw-align', effJustified(settings) ? 'justify' : 'left');
    } else {
      d.removeAttribute('data-bw-custom');
      st.removeProperty('--bw-fs');
      st.removeProperty('--bw-lh');
      st.removeProperty('--bw-font');
      st.removeProperty('--bw-width');
      st.removeProperty('--bw-align');
    }
  }

  /* ---------- position memory (one page per book) ---------- */

  function pageId() {
    var m = window.location.pathname.match(/(read-[a-z-]+)\.html$/);
    return m ? m[1] : null;
  }
  function loadPositions() {
    try { return JSON.parse(localStorage.getItem(POSITIONS_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function scrollRatio() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return 0;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    return Math.max(0, Math.min(1, y / max));
  }
  function savePosition(bookmark) {
    var page = pageId();
    if (!page) return;
    var all = loadPositions();
    all[page] = { ratio: scrollRatio(), bookmark: !!bookmark, ts: Date.now() };
    try { localStorage.setItem(POSITIONS_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }

  /* ---------- settings panel ---------- */

  function optButton(group, value, label, swatch) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'bw-opt';
    b.setAttribute('data-group', group);
    b.setAttribute('data-value', value);
    if (swatch) {
      var sw = document.createElement('span');
      sw.className = 'bw-swatch';
      sw.style.background = swatch;
      b.appendChild(sw);
    }
    b.appendChild(document.createTextNode(label));
    return b;
  }

  var panel = null;
  function buildPanel() {
    var p = document.createElement('aside');
    p.id = 'bwSettingsPanel';
    p.className = 'bw-settings';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Reading settings');
    p.hidden = true;

    var head = document.createElement('div');
    head.className = 'bw-settings-head';
    var strong = document.createElement('strong');
    strong.textContent = 'Reading settings';
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'bw-settings-close';
    close.setAttribute('aria-label', 'Close settings');
    close.textContent = '×';
    close.addEventListener('click', function () { togglePanel(false); });
    head.appendChild(strong);
    head.appendChild(close);
    p.appendChild(head);

    function group(labelText) {
      var g = document.createElement('div');
      g.className = 'bw-group';
      var l = document.createElement('span');
      l.className = 'bw-group-label';
      l.textContent = labelText;
      g.appendChild(l);
      var opts = document.createElement('div');
      opts.className = 'bw-opts';
      g.appendChild(opts);
      p.appendChild(g);
      return opts;
    }

    var themes = group('Page colour');
    [
      ['white', 'White', '#ffffff'],
      ['cream', 'Cream', '#f2efe8'],
      ['beige', 'Beige', '#f5edd9'],
      ['green', 'Soft green', '#dce7d2'],
      ['grey', 'Grey', '#e8e8e8'],
      ['night', 'Night', '#1d2026']
    ].forEach(function (t) { themes.appendChild(optButton('theme', t[0], t[1], t[2])); });

    var sizeGroup = document.createElement('div');
    sizeGroup.className = 'bw-group';
    var sizeLabel = document.createElement('span');
    sizeLabel.className = 'bw-group-label';
    sizeLabel.textContent = 'Text size';
    sizeGroup.appendChild(sizeLabel);
    var stepper = document.createElement('div');
    stepper.className = 'bw-stepper';
    var down = document.createElement('button');
    down.type = 'button'; down.id = 'bwFsDown'; down.textContent = 'A−';
    down.setAttribute('aria-label', 'Smaller text');
    var val = document.createElement('span');
    val.id = 'bwFsVal'; val.className = 'bw-fs-val';
    var up = document.createElement('button');
    up.type = 'button'; up.id = 'bwFsUp'; up.textContent = 'A+';
    up.setAttribute('aria-label', 'Larger text');
    down.addEventListener('click', function () { stepFs(-FS_STEP); });
    up.addEventListener('click', function () { stepFs(FS_STEP); });
    stepper.appendChild(down); stepper.appendChild(val); stepper.appendChild(up);
    sizeGroup.appendChild(stepper);
    p.appendChild(sizeGroup);

    var fonts = group('Font');
    [
      ['georgia', 'Georgia'],
      ['times', 'Times'],
      ['sans', 'Sans'],
      ['mono', 'Mono']
    ].forEach(function (f) { fonts.appendChild(optButton('font', f[0], f[1])); });

    var widths = group('Page width');
    ['70', '80', '90', '100'].forEach(function (w) {
      widths.appendChild(optButton('width', w, w + '%'));
    });

    var spacing = group('Line spacing');
    ['1.4', '1.6', '1.8', '2.0'].forEach(function (v) {
      spacing.appendChild(optButton('lh', v, v));
    });

    var justifyGroup = document.createElement('div');
    justifyGroup.className = 'bw-group';
    var jLabel = document.createElement('span');
    jLabel.className = 'bw-group-label';
    jLabel.textContent = 'Justify text';
    justifyGroup.appendChild(jLabel);
    var jBtn = document.createElement('button');
    jBtn.type = 'button';
    jBtn.id = 'bwJustify';
    jBtn.className = 'bw-opt';
    jBtn.addEventListener('click', function () {
      settings.align = effJustified(settings) ? 'left' : 'justify';
      commit();
    });
    justifyGroup.appendChild(jBtn);
    p.appendChild(justifyGroup);

    var reset = document.createElement('button');
    reset.type = 'button';
    reset.id = 'bwReset';
    reset.className = 'bw-reset';
    reset.textContent = 'Reset to defaults';
    reset.addEventListener('click', function () {
      settings = merged({});
      stored = {};
      try { localStorage.removeItem(SETTINGS_KEY); } catch (e) { /* ignore */ }
      apply();
      refreshPanel();
    });
    p.appendChild(reset);

    p.addEventListener('click', function (ev) {
      var t = ev.target;
      while (t && t !== p && !(t.getAttribute && t.getAttribute('data-group'))) t = t.parentNode;
      if (!t || t === p || !t.getAttribute) return;
      var g = t.getAttribute('data-group'), v = t.getAttribute('data-value');
      if (g === 'theme') settings.theme = v;
      else if (g === 'font') settings.font = v;
      else if (g === 'width') settings.width = v;
      else if (g === 'lh') settings.lh = parseFloat(v);
      else return;
      commit();
    });

    return p;
  }

  function stepFs(delta) {
    settings.fs = Math.max(FS_MIN, Math.min(FS_MAX, settings.fs + delta));
    commit();
  }

  function commit() {
    stored = {
      theme: settings.theme, fs: settings.fs, font: settings.font,
      width: settings.width, lh: settings.lh, align: settings.align
    };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(stored)); } catch (e) { /* private mode */ }
    apply();
    refreshPanel();
  }

  function refreshPanel() {
    if (!panel) return;
    var btns = panel.querySelectorAll('[data-group]');
    for (var i = 0; i < btns.length; i++) {
      var g = btns[i].getAttribute('data-group'), v = btns[i].getAttribute('data-value');
      var active = false;
      if (g === 'theme') active = settings.theme === v;
      else if (g === 'font') active = settings.font === v;
      else if (g === 'width') active = settings.width === v;
      else if (g === 'lh') active = settings.lh !== null && parseFloat(v) === settings.lh;
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    var val = panel.querySelector('#bwFsVal');
    if (val) val.textContent = settings.fs + ' px';
    var down = panel.querySelector('#bwFsDown');
    var up = panel.querySelector('#bwFsUp');
    if (down) down.disabled = settings.fs <= FS_MIN;
    if (up) up.disabled = settings.fs >= FS_MAX;
    var j = panel.querySelector('#bwJustify');
    if (j) {
      var on = effJustified(settings);
      j.textContent = on ? 'On' : 'Off';
      j.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function togglePanel(open) {
    if (!panel) { panel = buildPanel(); document.body.appendChild(panel); refreshPanel(); }
    panel.hidden = !open;
    var opener = document.getElementById('bwSettingsOpen');
    if (opener) opener.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* ---------- wiring ---------- */

  function init() {
    apply();
    var main = document.querySelector('main#read');
    if (!main) return;

    var wrap = document.createElement('div');
    wrap.className = 'wrap readwrap';
    var tools = document.createElement('div');
    tools.className = 'bw-reader-tools';
    var opener = document.createElement('button');
    opener.type = 'button';
    opener.id = 'bwSettingsOpen';
    opener.className = 'bw-settings-open';
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-expanded', 'false');
    opener.innerHTML = '&#9881;&nbsp;Settings';
    opener.addEventListener('click', function () {
      togglePanel(!panel || panel.hidden);
    });
    var prog = document.createElement('button');
    prog.type = 'button';
    prog.id = 'bwProgress';
    prog.className = 'bw-progress';
    prog.title = 'Your place in this book — click to save a bookmark here';
    prog.hidden = true;
    prog.textContent = '0%';
    tools.appendChild(opener);
    tools.appendChild(prog);
    wrap.appendChild(tools);
    main.insertBefore(wrap, main.firstChild);

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && panel && !panel.hidden) togglePanel(false);
    });
    document.addEventListener('click', function (ev) {
      if (panel && !panel.hidden && !panel.contains(ev.target) &&
          ev.target.id !== 'bwSettingsOpen' && !ev.target.closest('#bwSettingsOpen')) {
        togglePanel(false);
      }
    });

    var page = pageId();
    if (!page) return;
    var pos = loadPositions()[page];

    if (pos && pos.ratio > 0.02) {
      var restore = function () {
        try {
          var max = document.documentElement.scrollHeight - window.innerHeight;
          if (max > 0) window.scrollTo(0, pos.ratio * max);
        } catch (e) { /* ignore */ }
      };
      restore();
      window.addEventListener('load', restore);
    }

    var updateProgress = function () {
      prog.hidden = false;
      prog.textContent = Math.round(scrollRatio() * 100) + '%';
    };
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      setTimeout(function () {
        ticking = false;
        updateProgress();
        savePosition(false);
      }, 250);
    }, { passive: true });
    window.addEventListener('pagehide', function () { savePosition(false); });
    updateProgress();
    prog.addEventListener('click', function () {
      savePosition(true);
      var old = prog.textContent;
      prog.textContent = 'Bookmarked';
      setTimeout(function () { prog.textContent = old; updateProgress(); }, 1400);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
