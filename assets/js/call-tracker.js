// Tel-click tracking -> dataLayer (GTM-NQ462JWK handles Google Ads / GA4 tags).
(function () {
  var slug = '';
  try { slug = decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g, '').split('/')[0] || ''; } catch (e) {}
  var map = { '': 'home', 'index.html': 'home', 'έπιπλα-υπνοδωμάτιου': 'ntoulapes', 'έπιπλα-κουζίνας': 'kouzines', 'αξιολόγηση': 'review' };
  var pageType = Object.prototype.hasOwnProperty.call(map, slug) ? map[slug] : slug;
  window.dataLayer = window.dataLayer || [];
  document.addEventListener('click', function (event) {
    var t = event.target;
    var link = t && t.closest ? t.closest('a[href^="tel:"]') : null;
    if (!link) return;
    window.dataLayer.push({ event: 'phone_click', page_type: pageType, link_url: link.getAttribute('href') });
  }, true);
})();

// Mobile-only sticky call bar (styles: /assets/css/site.css → .m-callbar). Shows the number, so the visitor
// knows a tap calls the workshop. Hidden while the wardrobe 360° tour is on screen / fullscreen or the lightbox is open.
// Pages can opt out with <body data-no-callbar> (the questionnaire: visitors are already filling in the form there).
(function () {
  if (document.body.hasAttribute('data-no-callbar')) return;
  var a = document.querySelector('.m-callbar');
  if (!a) {
    a = document.createElement('a');
    a.className = 'm-callbar'; a.href = 'tel:+306936815779';
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg><span>Καλέστε 693 681 5779</span>';
    document.body.appendChild(a);
  }
  document.body.classList.add('has-callbar');
  // While the hero's own call button is on screen the bar stays hidden (no duplicate button in the first view).
  var heroCall = document.querySelector('.hero-cta .hcta--call');
  if (heroCall && 'IntersectionObserver' in window) {
    a.classList.add('is-off');
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { a.classList.toggle('is-hero', e.isIntersecting); sync(); });
    }).observe(heroCall);
  }
  var tourOn = false;
  function sync() { a.classList.toggle('is-off', tourOn || a.classList.contains('is-hero')); }
  var tours = document.querySelectorAll('.tour, .tour__box');
  if (tours.length && 'IntersectionObserver' in window) {
    var vis = new Set();
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.isIntersecting ? vis.add(e.target) : vis.delete(e.target); });
      tourOn = vis.size > 0; sync();
    });
    tours.forEach(function (t) { io.observe(t); });
  }
})();
