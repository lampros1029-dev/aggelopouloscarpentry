/* Σελίδα /αξιολόγηση/: ο πελάτης διαλέγει αστέρια.
   4–5 ★ → ανοίγει η φόρμα κριτικής του Google (σε νέα καρτέλα, μόνο με κλικ ποντικιού/αφής, όχι με τα βελάκια)
           και μένει ορατό κουμπί για όποιον το μπλόκαρε ο browser.
   1–3 ★ → φόρμα «τι δεν πήγε καλά» προς το εργαστήριο (POST /api/feedback, χωρίς native submit).
           Ο σύνδεσμος για το Google ΜΕΝΕΙ ορατός και εδώ: αν κρυβόταν, θα ήταν «review gating», που το Google
           απαγορεύει (μπορεί να αφαιρέσει κριτικές ή να περιορίσει το προφίλ).
   dataLayer: review_rating, review_google_click, review_feedback_submit. Κανένα δεν είναι μετατροπή Google Ads. */
(function () {
  'use strict';
  var GOOGLE = 'https://search.google.com/local/writereview?placeid=ChIJB38y0E2joRQRynvneTCej_Y';
  var WORDS = ['', 'Πολύ κακή', 'Κακή', 'Μέτρια', 'Καλή', 'Εξαιρετική'];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  window.dataLayer = window.dataLayer || [];
  function dl(o) { try { window.dataLayer.push(o); } catch (e) {} }

  var root = $('#rw'); if (!root) return;
  var stars = $$('.rw-star', root), word = $('#rw-word'), good = $('#rw-good'), bad = $('#rw-bad'), sent = $('#rw-sent');
  var started = Date.now(), rating = 0;
  $$('[data-review-google]').forEach(function (a) { a.href = GOOGLE; });

  function paint(n) { stars.forEach(function (s, i) { s.classList.toggle('is-on', i < n); }); word.textContent = n ? WORDS[n] : ''; }
  function openGoogle(auto) {
    dl({ event: 'review_google_click', rating: rating, auto: !!auto });
    window.open(GOOGLE, '_blank', 'noopener');
  }
  function choose(n, pointer) {
    rating = n; paint(n);
    dl({ event: 'review_rating', rating: n });
    var happy = n >= 4;
    good.hidden = !happy; bad.hidden = happy; sent.hidden = true;
    var panel = happy ? good : bad;
    if (happy && pointer) openGoogle(true);
    { // πάντα: στο κινητό το κουμπί Google / η φόρμα πρέπει να φαίνονται αμέσως (QA)
      var h = $('h2', panel); if (h) { h.setAttribute('tabindex', '-1'); }
      setTimeout(function () { panel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }, 60);
    }
  }
  stars.forEach(function (s) {
    var inp = $('input', s), n = +inp.value;
    // e.detail > 0 = πραγματικό κλικ (τα βελάκια του πληκτρολογίου δίνουν detail 0 → δεν ανοίγει καρτέλα μόνο του)
    inp.addEventListener('click', function (e) { choose(n, e.detail > 0); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); choose(n, false); } });
    s.addEventListener('mouseenter', function () { word.textContent = WORDS[n]; });
    s.addEventListener('mouseleave', function () { word.textContent = rating ? WORDS[rating] : ''; });
  });
  $$('[data-review-google]').forEach(function (a) {
    a.addEventListener('click', function () { dl({ event: 'review_google_click', rating: rating, auto: false }); });
  });
  $$('[data-rw-change]').forEach(function (b) {
    b.addEventListener('click', function () { $('.rw-rate').scrollIntoView({ behavior: 'smooth', block: 'center' }); var i = $('.rw-star input:checked'); (i || $('.rw-star input')).focus({ preventScroll: true }); });
  });

  // --- φόρμα 1–3 ★ ---
  var errBox = $('#rw-err');
  function val(id) { var el = $('#' + id); return el ? el.value.trim() : ''; }
  function mark(id, bad) { var el = $('#' + id); if (el) el.setAttribute('aria-invalid', bad ? 'true' : 'false'); return bad; }
  $('#rw-send').addEventListener('click', function () {
    var btn = this, errs = [];
    if (mark('rw-bad-t', val('rw-bad-t').length < 10)) errs.push('Γράψτε λίγα λόγια για το τι δεν πήγε καλά (τουλάχιστον 10 χαρακτήρες).');
    if (mark('rw-name', val('rw-name').length < 2)) errs.push('Συμπληρώστε το όνομά σας.');
    if (mark('rw-email', !/^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(val('rw-email')))) errs.push('Συμπληρώστε ένα έγκυρο email για να σας απαντήσουμε.');
    if (mark('rw-phone', !!val('rw-phone') && !/^[0-9+ ()-]{8,}$/.test(val('rw-phone')))) errs.push('Το τηλέφωνο δεν φαίνεται σωστό.');
    if (errs.length) {
      errBox.hidden = false; errBox.textContent = errs.join(' ');
      var first = $('[aria-invalid="true"]', bad); if (first) first.focus();
      return;
    }
    errBox.hidden = true;
    var fd = new FormData();
    fd.append('_gotcha', val('rw-hp')); fd.append('_started', String(started));
    fd.append('rating', String(rating)); fd.append('name', val('rw-name')); fd.append('email', val('rw-email'));
    fd.append('phone', val('rw-phone')); fd.append('bad', val('rw-bad-t')); fd.append('want', val('rw-want'));
    fd.append('callback', $('#rw-call').checked ? 'yes' : 'no');
    fd.append('topics', $$('input[name="rw-topic"]:checked').map(function (i) { return i.value; }).join('|'));
    btn.disabled = true; var label = btn.textContent; btn.textContent = 'Αποστολή…';
    var wait = Math.max(0, 2600 - (Date.now() - started));
    new Promise(function (r) { setTimeout(r, wait); })
      .then(function () { return fetch('/api/feedback', { method: 'POST', body: fd, headers: { Accept: 'application/json' } }); })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok && d.success !== false, d: d, s: r.status }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.s < 500 && res.d && res.d.message) || '');
        dl({ event: 'review_feedback_submit', rating: rating });
        bad.hidden = true; sent.hidden = false; sent.focus({ preventScroll: true });
        sent.scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
      .catch(function (e) {
        errBox.hidden = false;
        errBox.textContent = (e && e.message ? e.message + ' ' : '') + 'Η αποστολή δεν ολοκληρώθηκε. Δοκιμάστε ξανά ή καλέστε μας στο 693 681 5779.';
      })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  });
})();
