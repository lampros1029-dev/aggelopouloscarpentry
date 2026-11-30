// GET /api/reviews — ζωντανές αξιολογήσεις Google για το widget της αρχικής (assets/js/reviews.js).
// Βάση: /assets/data/reviews.json (όλες οι 5/5 αξιολογήσεις με φωτογραφίες, χειροκίνητη αντιγραφή).
// Αν υπάρχει το secret GOOGLE_PLACES_API_KEY (Pages project → Settings → Variables and Secrets), ζητάμε από το
// Google Places API (New) βαθμό, πλήθος και τις πιο πρόσφατες αξιολογήσεις: νέες 5/5 προστίθενται αυτόματα
// (χωρίς φωτογραφίες: το API δεν τις δίνει), οι γνωστές παίρνουν ακριβή ημερομηνία. Cache 6 ώρες ανά data center,
// άρα λίγες δεκάδες κλήσεις τον μήνα (μέσα στο δωρεάν όριο του SKU). Χωρίς κλειδί επιστρέφεται το στατικό αρχείο.
// Rollback: διαγραφή του secret (ή αυτού του αρχείου): το widget δουλεύει με τα δεδομένα της σελίδας.

const PLACE_ID = 'ChIJB38y0E2joRQRynvneTCej_Y';
const TTL = 6 * 3600;
const CACHE_KEY = 'https://reviews-cache.internal/v1';

const json = (obj, maxAge = 1800) =>
  new Response(JSON.stringify(obj), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${maxAge}`,
      'x-content-type-options': 'nosniff',
    },
  });

const contribId = (u) => (String(u || '').match(/contrib\/(\d+)/) || [])[1] || '';

async function loadStatic(request, env) {
  const r = await env.ASSETS.fetch(new URL('/assets/data/reviews.json', request.url));
  return r.json();
}

async function loadGoogle(env) {
  const r = await fetch(`https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=el`, {
    headers: {
      'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask': 'rating,userRatingCount,reviews',
    },
  });
  if (!r.ok) throw new Error(`places ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

function merge(base, g) {
  const out = JSON.parse(JSON.stringify(base));
  delete out._note;
  if (typeof g.rating === 'number') out.place.rating = g.rating;
  if (typeof g.userRatingCount === 'number') out.place.count = g.userRatingCount;
  const byContrib = new Map(out.reviews.map((r) => [contribId(r.profile), r]));
  for (const gr of g.reviews || []) {
    const a = gr.authorAttribution || {};
    const known = byContrib.get(contribId(a.uri));
    if (known) {
      if (gr.publishTime) { known.date = gr.publishTime.slice(0, 10); known.approx = false; }
      continue;
    }
    if (gr.rating !== 5) continue; // δείχνουμε μόνο 5/5
    out.reviews.push({
      id: gr.name || a.uri || a.displayName,
      name: a.displayName || 'Πελάτης Google',
      avatar: a.photoUri || '',
      profile: a.uri || '',
      localGuide: false,
      rating: 5,
      date: (gr.publishTime || new Date().toISOString()).slice(0, 10),
      text: (gr.originalText && gr.originalText.text) || (gr.text && gr.text.text) || '',
      photos: [],
    });
  }
  out.source = 'google';
  out.updated = new Date().toISOString();
  return out;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit) return json(await hit.json());

  let base;
  try { base = await loadStatic(request, env); } catch (e) { return json({ reviews: [] }, 60); }
  if (!env.GOOGLE_PLACES_API_KEY) { delete base._note; base.source = 'static'; base.reason = 'no-key'; return json(base); }

  try {
    const data = merge(base, await loadGoogle(env));
    waitUntil(cache.put(CACHE_KEY, new Response(JSON.stringify(data), {
      headers: { 'content-type': 'application/json', 'cache-control': `public, s-maxage=${TTL}, max-age=${TTL}` },
    })));
    return json(data);
  } catch (err) {
    console.error('reviews', err && err.message);
    delete base._note; base.source = 'static';
    base.reason = 'google-error ' + String((err && err.message) || '').slice(0, 12); // π.χ. «places 403:», χωρίς λεπτομέρειες
    return json(base, 300);
  }
}

export const onRequest = () => new Response('Method not allowed', { status: 405 });
