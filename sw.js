/* Blacksmith & Witches PWA service worker — shell cache only.
   Cross-origin requests (Supabase, CDNs) are never intercepted. */
/* v10 (Dec 4, 2026): bw-i18n.js gained the navPublishing key (the slim
   Amazon-pattern header's departments row + apps grid) — bump per the
   v2 rule so returning visitors fetch the fresh dictionary. */
/* v9 (Dec 4, 2026): bw-site-style.css/js hardened (the Style panel's
   geometry is now also set inline by the JS) — the bump forces every
   returning browser to drop its cached subresources and fetch the
   fresh copies. */
/* v2 (Nov 28, 2026): bumped when bw-i18n.js (the shared dictionary)
   entered the shell — subresources are cache-first below, so any future
   dictionary update must bump this version again or returning visitors
   keep the old dictionary while pages stay fresh. */
/* v4 (Nov 29, 2026): bw-i18n.js grew from 5 to 30 language tables. */
/* v6 (Nov 30, 2026): bw-i18n.js gained the Help and Support page keys
   (__help) and the navHelp/footerTelegram labels became Help and Support. */
/* v7 (Nov 30, 2026): the Help page's rental-boards text no longer names
   childcare — the boards carry housing, jobs and internships only. */
/* v11 (Dec 4, 2026): latent defect repaired — navigation responses were
   cached under the single key '/' regardless of URL, so the offline
   fallback could answer a failed navigation to any page with whatever
   page was cached last. Navigations are now cached under their own
   request URL, and the fallback matches the requested page first. */
/* v12 (Dec 6, 2026): the Amazon-pattern cart redo renamed the dictionary's
   navBasket value "Basket" -> "Cart" in bw-i18n.js and rewrote basket.js
   (confirmation panel; the cart door's icon now fills when the cart holds
   items). Subresources are cache-first below, so without this bump a
   returning visitor's browser kept overwriting the fresh pages' "Cart"
   label with the stale cached dictionary's "Basket" — Dmitri saw exactly
   that on the front page. The bump drops the v11 cache on activate, so
   bw-i18n.js, basket.js and basket.html are fetched fresh. */
/* v13 (Dec 7, 2026): the catalogue fold merged the Bookstore and
   Catalogue nav doors into the single Store door and rewrote the
   dictionary's doorBookstore/doorCatalogue values to "Store" in
   all 30 languages — bump per the v2 rule so returning visitors
   fetch the fresh dictionary and shell. */
/* v14 (Dec 9, 2026): the cart machinery (basket.js, basket.html) and
   the data files that change with every new book (doors.json,
   search-catalogue.json) are now NETWORK-FIRST below — under the old
   cache-first rule a returning browser could keep serving a saved
   copy of them indefinitely, and a stale copy of the buying path is
   the one failure the store must never have. The bump also drops
   every v13 cache on activate, as usual. */
/* v15 (Dec 18, 2026): the smart store search landed — bw-smart-search.js
   (natural-language / topic / fuzzy matching on the catalogue's own data)
   joined the shell, and bw-i18n.js gained the smart-search placeholder
   wording. bw-smart-search.js is NETWORK-FIRST below with the cart
   machinery, so a future search update can never be stranded in a
   returning visitor's cache. */
/* v16 (Dec 18, 2026): stale-page repair on Dmitri's direct order.
   The front page's headings were recoloured (light blue #005BBB ->
   dark navy #0A2458, the basket/category treatment) and the served
   index.html carried the change, yet Dmitri's browser kept rendering
   the old light-blue headings through many refreshes. Navigations
   were already network-first (and had been since long before v15),
   so the stale layer is the cache-first subresource cache, which a
   returning browser holds indefinitely until the CACHE version
   moves. This bump makes the new worker purge every v15-and-older
   cache on activate, so the fresh page and fresh subresources are
   fetched. Fetch strategy is unchanged: navigations network-first
   (cache only as the offline fallback), cart machinery and
   bw-smart-search.js network-first, other subresources cache-first. */
const CACHE = 'bw-shell-v32'; /* v32 (Jan 2, 2027): header lockup hard-lock — the bump drops the v31 cache, whose cache-first subresources kept serving the pre-lockup kiwishelf-home.css / bw-site-style.css against the new header markup in returning browsers (mark at natural 167x234, plate invisible, strip SVGs unsized at 1331px). */ /* v31 (Dec 25, 2026): category type stepped down — front pills 14->12px, genre row 15->13px, shelf headings 20/24->18/20px, category page H1 28->24px. */ /* v30 (Dec 25, 2026): Colouring & Riddle Books category (new cat_colouring-riddle dictionary key) + the ordering pass — front pills and genre rows A-Z, services by price. */ /* v29 (Dec 25, 2026): December specials become the Season's Greetings / New Year event — #bwNewYear section + New Year banner in; Christmas decoration block and December offer banner out. */ /* v28 (Dec 23, 2026): Digital Catalogue & Menu card on the services page, headed by Dmitri's menu artwork (svc-icons/illo-menu.jpg). */ /* v27 (Dec 23, 2026): Dmitri's service icons — small icons above the service titles in the front-page services band, larger illustrations inside the services-page cards, and the Author's Start bundle card art in the band. */ /* v26 (Dec 21, 2026): services expansion round 2 — Custom Song (svc25/svc26) + Translation (svc27) pages live, 49 new bw-i18n keys in all 30 languages, services.html grpD + Translation column, store at 284 products. */ /* v25 (Dec 21, 2026): paperback-printing ad headline stepped down to the same 20/24px measure as every other section heading. */ /* v24 (Dec 21, 2026): category/section headings stepped down to the 20/24px measure (30px black was shouting over the smaller covers); category page H1 34→28px. */ /* v23 (Dec 21, 2026): unified cover sizes — listing cards 180x270 with light /thumbs/ derivatives, item page cover 300x450. */ /* v22 (Dec 21, 2026): book category menu on the front/search/category/item pages, genre category pages (categories.json), and search-within-category on search.html. categories.json joins the network-first set below. (v21, same day: Phase 1 item pages — shelf strip, bundle offers, free-sample reader, reader reviews; samples data files network-first.) */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['/'])).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request).then((hit) => hit || caches.match('/')))
    );
    return;
  }
  /* Network-first for the cart machinery and the live data files
     (v14): a stale copy of any of these breaks buying, which is the
     one thing the store must never do. The cache answers only when
     the network itself is down. */
  if (/\/(basket\.js|basket\.html|doors\.json|search-catalogue\.json|bw-smart-search\.js|samples-index\.json|categories\.json)$/.test(url.pathname) || url.pathname.indexOf('/samples/') === 0) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return res;
    }))
  );
});
