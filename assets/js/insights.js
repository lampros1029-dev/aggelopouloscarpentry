/* Visitor-behaviour events -> dataLayer (GTM-NQ462JWK sends them to GA4) + Microsoft Clarity after analytics consent.
   Events: section_view, scroll_depth, engaged_time, ui_click, ba_slider_use, rage_click, contact_form_start, page_summary.
   Never pushes form_submit_success / phone_click (other scripts own those). No form values, names, phones or emails. */
(function () {
  'use strict';
  var CLARITY_ID = 'zltv6vfzix'; // Clarity project ID (clarity.microsoft.com > Settings > Overview). Empty = Clarity stays off.
  var w = window, d = document, dl = w.dataLayer = w.dataLayer || [];
  function safe(f) { return function () { try { return f.apply(this, arguments); } catch (e) {} }; }
  function now() { return Date.now(); }
  function hidden() { return d.visibilityState === 'hidden'; }
  function idle(f) { (w.requestIdleCallback || function (g) { return setTimeout(g, 200); })(safe(f), { timeout: 3000 }); }
  function on(t, ev, f, cap) { t.addEventListener(ev, safe(f), { passive: true, capture: !!cap }); }
  function is(el, s) { var m = el && el.nodeType === 1 && (el.matches || el.msMatchesSelector || el.webkitMatchesSelector); return !!m && m.call(el, s); }
  function up(el) { return el.parentNode && el.parentNode.nodeType === 11 ? el.parentNode.host : el.parentNode; } // crosses shadow roots
  function find(el, s) { for (; el && el.nodeType === 1; el = up(el)) if (is(el, s)) return el; return null; }

  // page_type: same mapping as call-tracker.js
  var slug = '';
  try { slug = decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g, '').split('/')[0] || ''; } catch (e) {}
  var PT = { '': 'home', 'index.html': 'home' };
  PT['\u03ad\u03c0\u03b9\u03c0\u03bb\u03b1-\u03c5\u03c0\u03bd\u03bf\u03b4\u03c9\u03bc\u03ac\u03c4\u03b9\u03bf\u03c5'] = 'ntoulapes';
  PT['\u03ad\u03c0\u03b9\u03c0\u03bb\u03b1-\u03ba\u03bf\u03c5\u03b6\u03af\u03bd\u03b1\u03c2'] = 'kouzines';
  PT['\u03b1\u03be\u03b9\u03bf\u03bb\u03cc\u03b3\u03b7\u03c3\u03b7'] = 'review'; // not (yet) in call-tracker.js
  var pageType = PT.hasOwnProperty(slug) ? PT[slug] : slug;
  var internal = /(?:^|;\s*)internal=1(?:;|$)/.test(d.cookie);

  // GTM keeps every pushed key in its data model, so a later event would inherit a stale `section` or `step`.
  // Each push clears all known keys, and a second key-only push (no `event`) clears ours again for other scripts' events.
  var KEYS = ['section', 'target', 'label', 'link_domain', 'percent', 'seconds', 'max_scroll', 'engaged_seconds', 'sections_seen',
    'form_last_field', 'link_url', 'step', 'step_name', 'entry', 'form_name', 'services', 'marketing_consent', 'rating', 'auto'];
  function push(ev, p) {
    var o = { event: ev, page_type: pageType }, r = {}, i, k;
    for (i = 0; i < KEYS.length; i++) { o[KEYS[i]] = undefined; r[KEYS[i]] = undefined; }
    for (k in p) if (p.hasOwnProperty(k)) o[k] = p[k];
    dl.push(o); dl.push(r);
  }

  /* ---- Microsoft Clarity: loaded only after analytics consent (cc_consent.a === true, written by consent.js) ----
     Consent given later in this page view: consent.js pushes {event:'consent_update'} (and gtag 'consent','update') into
     the dataLayer. We wrap dataLayer.push and scan every new entry; no polling, no timers. GTM wraps push the same way
     and calls the previous push, so the chain works whichever script loads first. */
  var clLoaded = 0, clOn = 0, clWait = 0, clQ = [], formSent = 0;
  function readConsent() {
    try { var c = JSON.parse(localStorage.getItem('cc_consent') || 'null');
      if (c && c.v === 1 && typeof c.ts === 'number' && now() - c.ts < 182 * 864e5) return c; } catch (e) {}
    return null;
  }
  function clarity() { if (w.clarity) w.clarity.apply(w, arguments); }
  function clLoad() {
    clWait = 0;
    var c = readConsent();
    if (!CLARITY_ID || !c || c.a !== true) return;
    if (!clLoaded) {
      clLoaded = 1; mask();
      (function (c, l, a, r, i, t, y) { // official Clarity tag
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(w, d, 'clarity', 'script', CLARITY_ID);
    }
    clarity('consentv2', { ad_Storage: c.m ? 'granted' : 'denied', analytics_Storage: 'granted' });
    clarity('set', 'page_type', pageType);
    if (internal) clarity('set', 'traffic_type', 'internal');
    clOn = 1;
    while (clQ.length) clQ.shift()();
  }
  function consentCheck() {
    if (!CLARITY_ID) return;
    var c = readConsent();
    if (c && c.a === true) { if (!clOn && !clWait) { clWait = 1; idle(clLoad); } }
    else if (clOn) { clOn = 0; clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); clarity('consent', false); }
  }
  function cl(f) { if (clOn) f(); else if (clQ.length < 20) clQ.push(f); }
  var MIRROR = { phone_click: 1, questionnaire_submit: 1, form_submit_success: 1, ba_slider_use: 0, rage_click: 0, review_google_click: 0, review_feedback_submit: 0 }; // 1 = upgrade
  function onItem(it) {
    var ev = it.event;
    if (ev === 'consent_update' || (it[0] === 'consent' && it[1] === 'update')) return consentCheck();
    if (ev === 'form_submit_success') formSent = 1;
    if (ev === 'questionnaire_step' && it.step_name) cl(function () { clarity('set', 'q_step', String(it.step_name)); });
    if (MIRROR.hasOwnProperty(ev)) cl(function () { clarity('event', ev); if (MIRROR[ev]) clarity('upgrade', ev); });
  }
  var seen = 0;
  function scan() { for (; seen < dl.length; seen++) if (dl[seen]) onItem(dl[seen]); }
  var prevPush = dl.push;
  dl.push = function () { var r = prevPush.apply(dl, arguments); try { scan(); } catch (e) {} return r; };
  safe(scan)();

  // Recordings: never show what visitors type (Clarity masks inputs by default; this masks every form, the questionnaire and the review card).
  function mask() { [].forEach.call(d.querySelectorAll('form,#qz,#rw'), function (el) { el.setAttribute('data-clarity-mask', 'true'); }); }
  safe(mask)();

  /* ---- section_view: >=40% of the section visible, or it fills >=40% of the viewport, for 1 s (tab visible) ---- */
  var SEC = [['.hero,.qz-hero', 'hero'], ['.works', 'works'], ['.qstart', 'qstart'], ['#services', 'services'], ['#process', 'process'],
    ['.about', 'about'], ['.intro', 'intro'], ['.cs-intro', 'cs_intro'], ['.cs-ch', 'cs_story'], ['.cs-hs-wrap', 'cs_hotspots'],
    ['.cs-pair-wrap', 'cs_pair'], ['.cs-film-wrap', 'cs_film'], ['.tour', 'tour'], ['.cs-cta', 'cs_cta'], ['#before-after', 'before_after'],
    ['#gallery', 'gallery'], ['#reviews,#elfsight-container,.rv', 'reviews'], ['#faq,.faq-accordion', 'faq'], ['#shop', 'contact_info'],
    ['#contact', 'contact_form'], ['#qz', 'questionnaire'], ['#rw', 'review_card'], ['#rw-good', 'review_good'], ['#rw-bad', 'review_bad'], ['.aside,.qz-aside', 'contact_aside'], ['.related-links', 'related'], ['.footer', 'footer']];
  var CLICK_SEC = [['.sn', 'nav'], ['.m-callbar', 'callbar'], ['.viewer', 'lightbox'], ['.cs-lb', 'cs_lightbox'], ['.tour-ov,.tour-fz', 'tour'],
    ['.cs-story', 'cs_story'], ['.cs', 'cs']];
  var secEls = [], seenSec = [], io;
  function tag(el, name, base) {
    for (var p = up(el); p && p.nodeType === 1; p = up(p)) if (p._insBase === base) return; // e.g. #elfsight-container inside #reviews
    el._insSec = name; el._insBase = base; secEls.push(el);
  }
  function secOf(el) {
    for (; el && el.nodeType === 1; el = up(el)) {
      if (el._insSec) return el._insSec;
      for (var i = 0; i < CLICK_SEC.length; i++) if (is(el, CLICK_SEC[i][0])) return CLICK_SEC[i][1];
    }
    return '';
  }
  function setupSections() {
    var all = d.querySelectorAll('[data-track-section]'), i, j, n, g;
    for (i = 0; i < all.length; i++) tag(all[i], String(all[i].getAttribute('data-track-section')).toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 40), 'attr' + i);
    for (i = 0; i < SEC.length; i++) {
      all = d.querySelectorAll(SEC[i][0]); n = 0;
      for (j = 0; j < all.length; j++) if (!all[j]._insSec) { n++; tag(all[j], SEC[i][1] === 'cs_story' || n > 1 ? SEC[i][1] + '_' + n : SEC[i][1], SEC[i][1]); }
    }
    g = d.getElementById('g-grid'); g = g && find(g, 'section');
    if (g && !g._insSec) tag(g, 'gallery', 'gallery');
    if (!('IntersectionObserver' in w)) return;
    io = new IntersectionObserver(safe(function (es) {
      for (var k = 0; k < es.length; k++) {
        var e = es[k], vh = (e.rootBounds && e.rootBounds.height) || w.innerHeight;
        e.target._insOk = e.isIntersecting && (e.intersectionRatio >= 0.4 || e.intersectionRect.height >= 0.4 * vh);
        arm(e.target);
      }
    }), { threshold: [0, 0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8, 1] });
    for (i = 0; i < secEls.length; i++) io.observe(secEls[i]);
  }
  function arm(el) {
    if (el._insDone) return;
    if (el._insOk && !el._insT && !hidden()) {
      el._insT = setTimeout(safe(function () {
        el._insT = 0;
        if (!el._insOk || hidden() || el._insDone) return;
        el._insDone = 1; io.unobserve(el); seenSec.push(el._insSec);
        push('section_view', { section: el._insSec });
      }), 1000);
    } else if ((!el._insOk || hidden()) && el._insT) { clearTimeout(el._insT); el._insT = 0; }
  }

  /* ---- scroll_depth ---- */
  var maxPct = 0, MARKS = [25, 50, 75, 90, 100], mi = 0, raf = 0;
  function measure() {
    raf = 0;
    var de = d.documentElement, h = Math.max(de.scrollHeight, d.body ? d.body.scrollHeight : 0);
    var pct = h > 0 ? Math.min(100, Math.round(((w.pageYOffset || de.scrollTop || 0) + (w.innerHeight || de.clientHeight)) / h * 100)) : 100;
    if (pct > maxPct) maxPct = pct;
    while (mi < MARKS.length && maxPct >= MARKS[mi] - (MARKS[mi] === 100 ? 1 : 0)) push('scroll_depth', { percent: MARKS[mi++] });
  }

  /* ---- engaged_time: counts only while the tab is visible and there was input/scroll in the last 30 s.
     The 1 s ticker runs only while engaged and stops itself, so an idle tab costs nothing. Page load counts as input. ---- */
  var engMs = 0, lastIn = 0, lastTick = 0, ticker = 0, ENG = [15, 30, 60, 120, 300], ei = 0;
  function activity() {
    var t = now();
    if (ticker && t - lastIn < 1000) return;
    lastIn = t;
    if (!ticker && !hidden()) { lastTick = t; ticker = setInterval(safe(tick), 1000); }
  }
  function tick() {
    var t = now();
    engMs += Math.min(t - lastTick, 2000); lastTick = t;
    while (ei < ENG.length && engMs >= ENG[ei] * 1000) push('engaged_time', { seconds: ENG[ei++] });
    if (hidden() || t - lastIn > 30000) stopTick();
  }
  function stopTick() { if (ticker) { clearInterval(ticker); ticker = 0; } }

  /* ---- clicks: ui_click (one delegated capture listener) + rage_click ---- */
  var RULES = [['.hero-cta a,.hero-cta button', 'hero_cta'], ['.rv__write', 'review_write'], ['.sn__burger', 'nav_menu'], ['.sn a', 'nav_link'],
    ['.works__all', 'works_all'], ['.works__item a,.works__item button', 'works_tile'], ['.qstart__tile', 'qstart_tile'],
    ['[data-tour-start]', 'tour_start'], ['[data-tour-fs]', 'tour_fullscreen'], ['.tour__list [data-item]', 'tour_item'], ['.tour-mk__btn', 'tour_hotspot'],
    ['[data-g-open],.g-item', 'gallery_open'], ['.viewer .nav', 'lightbox_nav'], ['[data-lb],[data-stage]', 'cs_photo_open'], ['.cs-dot', 'cs_hotspot'],
    ['.cs-btn', 'cs_cta'], ['.cs-dots [data-go]', 'cs_chapter'], ['.faq-q,.acc-btn', 'faq_open'],
    ['.rv-card__more', 'review_more'], ['[data-rv-photo]', 'review_photo'], ['.rv__arrow,[data-rv-nav]', 'review_nav'],
    ['#reviews a,#reviews button,#elfsight-container a,.rv a,.rv button,.rv [role="button"]', 'review_link'],
    ['.related-links a', 'related_link'], ['#sendBtn', 'form_submit_click']];
  var INTER = 'a[href],button,[role="button"],[role="slider"],summary,[data-g-open],.g-item,[data-lb],[data-stage]';
  var NO_RAGE = 'input,select,textarea,label,#ba-wrap,.tour__stage,canvas,.viewer .nav,.cs-lb__btn,[data-film],[data-tour-zoom],[data-hs-step],[data-card-step],.rv__arrow,[data-rv-nav]';
  var HOST = /(^|\.)aggelopouloscarpentry\.com$/i, caps = {}, clicks = [], rages = 0;
  function clean(s) {
    return String(s || '').replace(/\s+/g, ' ').replace(/^[ \u2039\u203a+\u00d7]+|[ \u2039\u203a+\u00d7]+$/g, '').replace(/\S+@\S+/g, '[email]').replace(/\+?\d[\d ()-]{6,}\d/g, '[tel]').slice(0, 60);
  }
  function labelOf(el) {
    var img = el.querySelector && el.querySelector('img[alt]');
    return clean(clean(el.innerText || el.textContent) || el.getAttribute('aria-label') || el.getAttribute('title') || (img && img.getAttribute('alt')));
  }
  function desc(el) {
    for (var i = 0; el && el.nodeType === 1 && i < 4; i++, el = up(el)) {
      var c = typeof el.className === 'string' && el.className.split(/\s+/)[0];
      if (el.id || c) return (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '.' + c)).slice(0, 60);
    }
    return el && el.tagName ? el.tagName.toLowerCase() : '';
  }
  function linkKind(a) {
    var href = a.getAttribute('href') || '', h = '';
    if (/^mailto:/i.test(href)) return ['mailto'];
    if (/^viber:/i.test(href)) return ['viber'];
    if (/^whatsapp:|\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(href)) return ['whatsapp'];
    if (!/^https?:/i.test(a.href || '')) return null;
    h = a.hostname || '';
    if ((/(^|\.)google\.[a-z.]+$/i.test(h) || h === 'goo.gl') && /^\/maps/.test(a.pathname) || /^maps\.(google\.[a-z.]+|app\.goo\.gl)$/i.test(h)) return ['maps', h];
    if (h && h !== location.hostname && !HOST.test(h)) return ['outbound', h];
    return ['internal_link'];
  }
  function uiClick(t) {
    if (find(t, '.cc,#qz')) return;
    var el = find(t, INTER), tgt = '', ex = null, i, a;
    if (!el) return;
    a = find(el, 'a[href]');
    if (a && /^tel:/i.test(a.getAttribute('href'))) return; // phone_click (call-tracker.js) covers calls
    if (find(el, '[data-review-google]')) return; // review.js pushes review_google_click
    for (i = 0; i < RULES.length && !tgt; i++) if (is(el, RULES[i][0])) tgt = RULES[i][1];
    if (!tgt && find(el, 'form')) return; // inside forms only the listed buttons count
    if (a) { ex = linkKind(a); if (!tgt && ex) tgt = ex[0]; }
    if (!tgt) return;
    if (tgt === 'faq_open' && el.getAttribute('aria-expanded') === 'true') return; // closing, not opening
    caps[tgt] = (caps[tgt] || 0) + 1;
    if (caps[tgt] > 10) return;
    var p = { target: tgt, label: /^(mailto|review_more|review_photo|review_nav)$/.test(tgt) ? '' : labelOf(el), section: secOf(el) }; // no reviewer names
    if (tgt === 'mailto') p.label = 'email';
    if (ex && ex[1]) p.link_domain = ex[1];
    push('ui_click', p);
  }
  function rage(e, t) {
    if (!e.detail || find(t, NO_RAGE) || rages >= 3) return;
    var tm = now(), x = e.clientX, y = e.clientY, el = find(t, INTER), near = [], i, same = 1, non = 1;
    clicks.push({ tm: tm, x: x, y: y, el: el || t, i: !!el });
    while (clicks.length && tm - clicks[0].tm > 700) clicks.shift();
    for (i = 0; i < clicks.length; i++) if (Math.abs(clicks[i].x - x) <= 30 && Math.abs(clicks[i].y - y) <= 30) near.push(clicks[i]);
    if (near.length < 3) return;
    try { if (String(w.getSelection && w.getSelection()).length) return; } catch (er) {} // triple-click to select text
    for (i = 0; i < near.length; i++) { if (near[i].el !== near[0].el) same = 0; if (near[i].i) non = 0; }
    if (!same && !non) return;
    clicks = []; rages++;
    push('rage_click', { section: secOf(t), target: desc(t) });
  }
  on(d, 'click', function (e) {
    var t = (e.composedPath && e.composedPath()[0]) || e.target;
    if (!t || t.nodeType !== 1) t = t && t.parentNode;
    safe(uiClick)(t); safe(rage)(e, t);
  }, true);

  /* ---- contact form: start + last field touched (field name only) ---- */
  var formStarted = 0, lastField = '';
  function formTouch(e) {
    var t = e.target;
    if (!find(t, '#contact') || !is(t, 'input,textarea,select') || t.type === 'hidden' || t.name === '_gotcha') return;
    lastField = String(t.name || t.id || '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
    if (!formStarted) { formStarted = 1; push('contact_form_start', {}); }
  }
  on(d, 'focusin', formTouch); on(d, 'change', formTouch);

  /* ---- ba_slider_use (kitchen before/after) ---- */
  var ba = d.getElementById('ba-wrap'), baDone = 0;
  if (ba) ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach(function (t) {
    on(ba, t, function () { if (!baDone) { baDone = 1; push('ba_slider_use', {}); } });
  });

  /* ---- page_summary: once, on the first hide (tab switch / navigation / close) ---- */
  var summed = 0;
  function summary() {
    if (summed) return;
    summed = 1;
    if (ticker) { engMs += Math.min(now() - lastTick, 2000); stopTick(); }
    measure();
    var s = seenSec.join(',');
    if (s.length > 100) s = s.slice(0, 100).replace(/,[^,]*$/, '');
    var p = { max_scroll: maxPct, engaged_seconds: Math.round(engMs / 1000), sections_seen: s };
    if (formStarted && !formSent) p.form_last_field = lastField;
    push('page_summary', p);
  }

  on(w, 'scroll', function () { activity(); if (!raf) { raf = 1; (w.requestAnimationFrame || setTimeout)(safe(measure)); } });
  ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove'].forEach(function (t) { on(d, t, activity); });
  on(d, 'visibilitychange', function () {
    var i;
    for (i = 0; i < secEls.length; i++) if (io) arm(secEls[i]);
    if (hidden()) { if (ticker) { engMs += Math.min(now() - lastTick, 2000); stopTick(); } summary(); } else activity();
  });
  on(w, 'pagehide', summary);

  if (!hidden()) activity();
  function start() { setupSections(); measure(); }
  if (d.readyState === 'complete') idle(start); else on(w, 'load', function () { idle(start); });
})();
