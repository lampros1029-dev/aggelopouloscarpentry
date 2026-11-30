// POST /api/feedback — η φόρμα της σελίδας /αξιολόγηση/ όταν ο πελάτης βάζει 1–3 αστέρια.
// Στέλνει email στο εργαστήριο μέσω του ίδιου Worker με τη φόρμα επικοινωνίας (service binding MAILER).
// Το θέμα γίνεται «Νέο αίτημα (φόρμα επικοινωνίας) – Αξιολόγηση 2★ – Όνομα», ώστε να ξεχωρίζει χωρίς αλλαγή στον Worker.
// ΔΕΝ είναι μετατροπή Google Ads (η σελίδα στέλνει μόνο review_* events στο dataLayer).

const TOPICS = new Set(['Ποιότητα κατασκευής', 'Τοποθέτηση', 'Χρόνος παράδοσης', 'Επικοινωνία', 'Τιμή ή προσφορά', 'Καθαριότητα στον χώρο', 'Κάτι άλλο']);

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const clean = (v, max) => String(v ?? '').replace(/\r/g, '').slice(0, max).trim();
const oneLine = (v, max) => clean(v, max).replace(/\n+/g, ' ');

export async function onRequestPost({ request, env }) {
  let fd;
  try { fd = await request.formData(); } catch { return json({ success: false, message: 'Μη έγκυρη υποβολή.' }, 400); }

  if (clean(fd.get('_gotcha'), 200)) return json({ success: true }); // honeypot: σιωπηλή απόρριψη
  const started = Number(fd.get('_started') || 0);
  if (!started || Date.now() - started < 2500) return json({ success: false, message: 'Πολύ γρήγορη υποβολή.' }, 400);

  const rating = Number(fd.get('rating'));
  const name = oneLine(fd.get('name'), 120);
  const email = oneLine(fd.get('email'), 200);
  const phone = oneLine(fd.get('phone'), 40);
  const bad = clean(fd.get('bad'), 4000);
  const want = clean(fd.get('want'), 2000);
  const callback = fd.get('callback') === 'yes';
  const topics = clean(fd.get('topics'), 400).split('|').map((s) => s.trim()).filter((s) => TOPICS.has(s));

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ success: false, message: 'Επιλέξτε αστέρια.' }, 400);
  if (name.length < 2) return json({ success: false, message: 'Συμπληρώστε το όνομά σας.' }, 400);
  if (!/^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(email)) return json({ success: false, message: 'Μη έγκυρο email.' }, 400);
  if (phone && !/^[0-9+ ()-]{8,}$/.test(phone)) return json({ success: false, message: 'Μη έγκυρο τηλέφωνο.' }, 400);
  if (bad.length < 10) return json({ success: false, message: 'Γράψτε λίγα λόγια για το τι δεν πήγε καλά.' }, 400);

  const message = [
    `ΑΞΙΟΛΟΓΗΣΗ ΑΠΟ ΤΗΝ ΙΣΤΟΣΕΛΙΔΑ (/αξιολόγηση/): ${rating}/5 αστέρια`,
    '(Ιδιωτικό μήνυμα προς το εργαστήριο, δεν δημοσιεύτηκε πουθενά.)',
    '',
    `Αφορά: ${topics.length ? topics.join(', ') : '-'}`,
    `Θέλει να τον/την καλέσετε: ${callback ? 'ΝΑΙ' : 'όχι'}`,
    '',
    'Τι δεν του/της άρεσε:',
    bad,
    '',
    'Τι θα τον/την ικανοποιούσε:',
    want || '-',
  ].join('\n');

  try {
    const resp = await env.MAILER.fetch('https://mailer/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: `Αξιολόγηση ${rating}★ – ${name}`, phone: phone || '—', email, message, attachments: [] }),
    });
    if (!resp.ok) {
      console.error('mailer failed', resp.status, await resp.text());
      return json({ success: false, message: 'Η αποστολή απέτυχε.' }, 502);
    }
    return json({ success: true, message: 'Ελήφθη!' });
  } catch (err) {
    console.error('feedback error', err && err.stack || err);
    return json({ success: false, message: 'Η αποστολή απέτυχε.' }, 500);
  }
}

export const onRequest = () => json({ success: false, message: 'Method not allowed' }, 405);
