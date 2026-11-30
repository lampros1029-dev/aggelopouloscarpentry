/* Αξιολογήσεις Google (δικό μας widget, αντί για Elfsight).
   Δεδομένα: <script type="application/json" id="rv-data"> μέσα στη σελίδα (το βάζει το tools/lp_upgrade.py από το
   /assets/data/reviews.json), άρα οι κάρτες εμφανίζονται αμέσως, χωρίς εξωτερικό script.
   Live: όταν η ενότητα πλησιάσει στην οθόνη ζητάμε το /api/reviews (Pages Function → Google Places API, cache 6 ώρες).
   Αν ήρθε νέα 5/5 αξιολόγηση ή άλλαξε βαθμός/πλήθος, ξανασχεδιάζεται. Εμφανίζονται ΜΟΝΟ αξιολογήσεις 5/5. */
(function () {
  'use strict';
  var root = document.getElementById('reviews');
  var dataEl = document.getElementById('rv-data');
  if (!root || !dataEl) return;
  var data;
  try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }

  var track = root.querySelector('.rv__track');
  var G = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  var STAR = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>';
  var stars5 = STAR + STAR + STAR + STAR + STAR;

  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function img(src, size) { return src ? src.replace(/=[^/]*$/, '') + '=' + size : ''; } // googleusercontent: αλλάζουμε μόνο το μέγεθος
  function fmtRating(r) { return (Math.round(r * 10) / 10).toFixed(1).replace('.', ','); }
  function ago(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    var m = Math.round((Date.now() - d.getTime()) / (30.44 * 864e5));
    if (m < 1) { var days = Math.max(1, Math.round((Date.now() - d.getTime()) / 864e5)); return days < 7 ? 'πριν από ' + days + (days === 1 ? ' ημέρα' : ' ημέρες') : 'πριν από ' + Math.round(days / 7) + (Math.round(days / 7) === 1 ? ' εβδομάδα' : ' εβδομάδες'); }
    if (m < 12) return 'πριν από ' + (m === 1 ? 'έναν μήνα' : m + ' μήνες');
    var y = Math.round(m / 12); return 'πριν από ' + (y === 1 ? 'έναν χρόνο' : y + ' χρόνια');
  }
  function list(d) {
    return (d.reviews || []).filter(function (r) { return r && r.rating === 5 && r.name; })
      .sort(function (a, b) {
        var ea = a.text ? 0 : 1, eb = b.text ? 0 : 1; // χωρίς κείμενο στο τέλος
        return ea - eb || String(b.date || '').localeCompare(String(a.date || ''));
      });
  }

  function card(r, i) {
    var c = el('article', 'rv-card'); c.setAttribute('role', 'listitem');
    var top = el('header', 'rv-card__top');
    var av = el('span', 'rv-card__av');
    var ini = el('span', 'rv-card__ini'); ini.textContent = (r.name.trim()[0] || '?').toUpperCase(); av.appendChild(ini);
    if (r.avatar) { // η εικόνα μπαίνει στο DOM αμέσως (lazy σε αποσυνδεδεμένο <img> δεν φορτώνει ποτέ)· αν αποτύχει μένει το αρχικό
      var a = new Image(); a.alt = ''; a.width = 44; a.height = 44; a.loading = 'lazy'; a.decoding = 'async';
      a.referrerPolicy = 'no-referrer';
      a.onload = function () { av.classList.add('has-img'); };
      a.onerror = function () { a.remove(); };
      a.src = img(r.avatar, 's88-c-rp-mo-br100');
      av.appendChild(a);
    }
    var who = el('div', 'rv-card__who');
    var name = el(r.profile ? 'a' : 'span', 'rv-card__name'); name.textContent = r.name;
    if (r.profile) { name.href = r.profile; name.target = '_blank'; name.rel = 'noopener nofollow'; }
    var meta = el('span', 'rv-card__meta'); meta.textContent = [r.localGuide ? 'Τοπικός οδηγός' : '', ago(r.date)].filter(Boolean).join(' · ');
    who.appendChild(name); who.appendChild(meta);
    top.appendChild(av); top.appendChild(who); top.appendChild(el('span', 'rv-card__g', G));
    c.appendChild(top);
    var st = el('div', 'rv-card__stars', stars5); st.setAttribute('role', 'img'); st.setAttribute('aria-label', '5 στα 5 αστέρια');
    c.appendChild(st);
    if (r.text) {
      var p = el('p', 'rv-card__text'); p.textContent = r.text; c.appendChild(p);
      var more = el('button', 'rv-card__more'); more.type = 'button'; more.textContent = 'Περισσότερα'; more.hidden = true;
      more.addEventListener('click', function () { var open = c.classList.toggle('is-open'); more.textContent = open ? 'Λιγότερα' : 'Περισσότερα'; more.setAttribute('aria-expanded', open); });
      c.appendChild(more);
    } else {
      c.appendChild(el('p', 'rv-card__text rv-card__text--none', 'Βαθμολογία 5/5 χωρίς σχόλιο.'));
    }
    if (r.photos && r.photos.length) {
      var ul = el('ul', 'rv-card__photos');
      r.photos.slice(0, 4).forEach(function (src, j) {
        var li = el('li'), b = el('button'); b.type = 'button'; b.setAttribute('data-rv-photo', i + ':' + j);
        b.setAttribute('aria-label', 'Φωτογραφία ' + (j + 1) + ' από την αξιολόγηση του/της ' + r.name);
        var t = new Image(); t.alt = ''; t.width = 96; t.height = 96; t.loading = 'lazy'; t.decoding = 'async'; t.referrerPolicy = 'no-referrer';
        t.onerror = function () { li.remove(); };
        t.src = img(src, 'w192-h192-p-k-no');
        b.appendChild(t); li.appendChild(b); ul.appendChild(li);
      });
      c.appendChild(ul);
    }
    return c;
  }

  var shown = [];
  function render(d) {
    shown = list(d);
    var place = d.place || {};
    root.querySelectorAll('[data-rv-rating]').forEach(function (n) { if (place.rating) n.textContent = fmtRating(place.rating); });
    document.querySelectorAll('[data-rv-rating-ext]').forEach(function (n) { if (place.rating) n.textContent = fmtRating(place.rating); });
    root.querySelectorAll('[data-rv-count]').forEach(function (n) { if (place.count) n.textContent = place.count; });
    track.textContent = '';
    shown.forEach(function (r, i) { track.appendChild(card(r, i)); });
    requestAnimationFrame(function () {
      track.querySelectorAll('.rv-card__text').forEach(function (p) {
        var b = p.nextElementSibling; if (b && b.classList.contains('rv-card__more')) b.hidden = p.scrollHeight <= p.clientHeight + 2;
      });
      arrows();
    });
  }
  render(data);

  // --- βέλη (desktop) ---
  var prev = root.querySelector('.rv__arrow--prev'), next = root.querySelector('.rv__arrow--next');
  function stepW() { var c = track.querySelector('.rv-card'); return c ? c.getBoundingClientRect().width + 16 : track.clientWidth; }
  function arrows() {
    if (!prev || !next) return;
    var max = track.scrollWidth - track.clientWidth - 2;
    prev.disabled = track.scrollLeft <= 2; next.disabled = track.scrollLeft >= max;
    root.classList.toggle('rv--fits', max <= 0);
  }
  if (prev && next) {
    prev.addEventListener('click', function () { track.scrollBy({ left: -stepW(), behavior: 'smooth' }); });
    next.addEventListener('click', function () { track.scrollBy({ left: stepW(), behavior: 'smooth' }); });
    track.addEventListener('scroll', function () { window.requestAnimationFrame(arrows); }, { passive: true });
    window.addEventListener('resize', arrows, { passive: true });
  }

  // --- φωτογραφίες σε μεγέθυνση (<dialog>) ---
  var dlg = root.querySelector('.rv-dlg'), big = dlg && dlg.querySelector('img'), cap = dlg && dlg.querySelector('.rv-dlg__cap');
  var cur = null;
  function show(i, j) {
    var r = shown[i]; if (!r || !r.photos || !r.photos.length) return;
    j = (j + r.photos.length) % r.photos.length; cur = [i, j];
    big.src = img(r.photos[j], 's1600-k-no');
    cap.textContent = r.name + (r.photos.length > 1 ? ' · ' + (j + 1) + '/' + r.photos.length : '');
    dlg.classList.toggle('is-single', r.photos.length < 2);
  }
  if (dlg && typeof dlg.showModal === 'function') {
    track.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rv-photo]'); if (!b) return;
      var p = b.getAttribute('data-rv-photo').split(':'); show(+p[0], +p[1]);
      dlg.showModal(); document.body.classList.add('aggl-modal-open');
    });
    dlg.addEventListener('close', function () { document.body.classList.remove('aggl-modal-open'); big.removeAttribute('src'); });
    dlg.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-rv-nav]');
      if (nav && cur) { show(cur[0], cur[1] + (+nav.getAttribute('data-rv-nav'))); return; }
      if (e.target === dlg || e.target.closest('.rv-dlg__close')) dlg.close();
    });
    dlg.addEventListener('keydown', function (e) {
      if (!cur) return;
      if (e.key === 'ArrowRight') show(cur[0], cur[1] + 1); else if (e.key === 'ArrowLeft') show(cur[0], cur[1] - 1);
    });
  }

  // --- live ανανέωση από το /api/reviews (μόνο όταν η ενότητα πλησιάσει) ---
  function sig(d) { return list(d).map(function (r) { return r.id; }).join('|') + '#' + (d.place && d.place.rating) + '#' + (d.place && d.place.count); }
  function live() {
    if (!window.fetch) return;
    fetch('/api/reviews', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.reviews && d.reviews.length && sig(d) !== sig(data)) { data = d; render(d); } })
      .catch(function () {});
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); live(); } }, { rootMargin: '600px 0px' });
    io.observe(root);
  } else { setTimeout(live, 3000); }
})();
