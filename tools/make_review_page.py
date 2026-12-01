"""Φτιάχνει τη σελίδα /αξιολόγηση/ με το ίδιο <head>, μενού και footer με το /ερωτηματολόγιο/ (ξανατρέχει με ασφάλεια).

  python tools/make_review_page.py

4–5 ★ → Google (assets/js/review.js) · 1–3 ★ → ιδιωτική φόρμα (POST /api/feedback, functions/api/feedback.js).
Ο σύνδεσμος για το Google μένει ορατός και στα 1–3 ★ (αλλιώς «review gating», που το Google απαγορεύει).
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V = "20261201a"
GOOGLE = "https://search.google.com/local/writereview?placeid=ChIJB38y0E2joRQRynvneTCej_Y"
src = (ROOT / "ερωτηματολόγιο/index.html").read_text(encoding="utf-8")

head = src[:src.index('<main id="main">')]
foot = src[src.index("</main>") + len("</main>"):]

head = head.replace("<!-- DRAFT: δεν συνδέεται από κανένα μενού/σελίδα και δεν μπαίνει στο sitemap μέχρι να εγκριθεί. -->\n",
                    "<!-- Βοηθητική σελίδα (κουμπί «Γράψτε αξιολόγηση» της αρχικής): εκτός sitemap. -->\n")
head = head.replace('<meta name="robots" content="noindex,nofollow">', '<meta name="robots" content="noindex,follow">')
head = re.sub(r"<title>.*?</title>", "<title>Αξιολογήστε τη συνεργασία μας | Aggelopoulos Carpentry</title>", head)
head = re.sub(r'<meta name="description" content="[^"]*">',
              '<meta name="description" content="Πώς ήταν η συνεργασία σας με την Aggelopoulos Carpentry; Πείτε μας με ένα κλικ.">', head)
head = re.sub(r'<link rel="stylesheet" href="/assets/css/questionnaire\.css\?v=\w+">\s*<script src="/assets/js/questionnaire\.js\?v=\w+" defer></script>',
              '<link rel="stylesheet" href="/assets/css/questionnaire.css?v=20261129b">\n'
              f'<link rel="stylesheet" href="/assets/css/review.css?v={V}">\n'
              f'<script src="/assets/js/review.js?v={V}" defer></script>', head)
head = head.replace('<body class="qz-page" data-no-callbar>', '<body class="qz-page rw-page" data-no-callbar>')
assert "review.js" in head and "questionnaire.js" not in head, "head patch failed"

STAR = ('<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path fill="currentColor" '
        'd="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>')
G = ('<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>'
     '<path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>'
     '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>'
     '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>')
CHECK = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" '
         'stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>')
PHONE = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 '
         '11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>')
WORDS = ["Πολύ κακή", "Κακή", "Μέτρια", "Καλή", "Εξαιρετική"]
TOPICS = ["Ποιότητα κατασκευής", "Τοποθέτηση", "Χρόνος παράδοσης", "Επικοινωνία", "Τιμή ή προσφορά", "Καθαριότητα στον χώρο", "Κάτι άλλο"]
OPT = '<span class="qz-help" style="display:inline;margin:0">(προαιρετικό)</span>'
REQ = '<span class="qz-req" aria-hidden="true">*</span>'

stars = "\n".join(
    f'          <label class="rw-star"><input type="radio" name="rw-rating" value="{i}" aria-label="{i} από 5: {w}">'
    f'<span class="rw-star__ico">{STAR}</span></label>' for i, w in enumerate(WORDS, 1))
chips = "\n".join(
    f'            <div class="qz-optw"><label class="qz-opt" for="rw-t{i}"><input class="qz-in" type="checkbox" id="rw-t{i}" name="rw-topic" value="{t}">'
    f'<span class="qz-opt__box"><span class="qz-opt__tick is-box">{CHECK}</span><span class="qz-opt__txt"><span class="qz-opt__l">{t}</span></span>'
    f'</span></label></div>' for i, t in enumerate(TOPICS, 1))


def field(fid, label, typ="text", req=True, auto="", area=False, help_=""):
    mark = " " + (REQ if req else OPT)
    attrs = (f' autocomplete="{auto}"' if auto else "") + (" required" if req else "")
    ctl = (f'<textarea class="qz-text qz-text--area" id="{fid}" rows="4"{attrs}></textarea>' if area
           else f'<input class="qz-text" type="{typ}" id="{fid}"{attrs}>')
    h = f'<p class="qz-help">{help_}</p>' if help_ else ""
    return f'<div class="qz-q qz-q--text"><label class="qz-legend" for="{fid}">{label}{mark}</label>{h}{ctl}</div>'


main = f'''<main id="main">
  <section class="qz-hero" aria-labelledby="rw-title">
    <div class="qz-wrap">
      <p class="qz-hero__eyebrow">Η γνώμη σας μετράει</p>
      <h1 id="rw-title">Πώς ήταν η συνεργασία μας;</h1>
      <p class="qz-hero__lead">Διαλέξτε αστέρια. Αν κάτι δεν πήγε όπως το θέλατε, πείτε μας το για να το διορθώσουμε.</p>
    </div>
  </section>

  <div class="qz-wrap qz-layout">
    <div class="qz-card rw-card" id="rw">
      <noscript><div class="qz-nojs"><p>Γράψτε μας στο <a href="mailto:info@aggelopouloscarpentry.com">info@aggelopouloscarpentry.com</a>
        ή αφήστε κριτική απευθείας στο <a href="{GOOGLE}">Google</a>.</p></div></noscript>

      <fieldset class="rw-rate">
        <legend>Βαθμολογήστε μας</legend>
        <p class="rw-rate__help">1 αστέρι = πολύ κακή, 5 αστέρια = εξαιρετική.</p>
        <div class="rw-stars">
{stars}
        </div>
        <p class="rw-word" id="rw-word" aria-live="polite"></p>
      </fieldset>

      <!-- 4–5 ★ -->
      <section class="rw-panel" id="rw-good" hidden aria-labelledby="rw-good-t">
        <h2 id="rw-good-t">Ευχαριστούμε πολύ!</h2>
        <p>Θα μας βοηθούσε πολύ να το γράψετε και στο Google. Έτσι μας βρίσκουν κι άλλοι στην περιοχή. Παίρνει ένα λεπτό.</p>
        <ul class="rw-tips">
          <li>Τι σας φτιάξαμε (κουζίνα, ντουλάπα, πόρτες…)</li>
          <li>Πώς ήταν η μέτρηση, η κατασκευή και η τοποθέτηση</li>
          <li>Αν θέλετε, ανεβάστε και μια φωτογραφία</li>
        </ul>
        <div class="rw-actions">
          <a class="qz-btn qz-btn--primary rw-google" data-review-google href="{GOOGLE}" target="_blank" rel="noopener">{G}<span>Γράψτε κριτική στο Google</span></a>
        </div>
        <p class="rw-note">Αν δεν άνοιξε νέα καρτέλα, πατήστε το κουμπί.</p>
        <p class="rw-change"><button type="button" class="qz-linkbtn" data-rw-change>Αλλαγή αστεριών</button></p>
      </section>

      <!-- 1–3 ★ : ιδιωτικό μήνυμα προς το εργαστήριο. <div>, όχι <form>: καμία native υποβολή. -->
      <section class="rw-panel" id="rw-bad" hidden aria-labelledby="rw-bad-h">
        <h2 id="rw-bad-h">Λυπούμαστε που δεν μείνατε ικανοποιημένοι</h2>
        <p>Πείτε μας τι δεν πήγε καλά. Το μήνυμα πηγαίνει απευθείας στο εργαστήριο και δεν δημοσιεύεται πουθενά.</p>
        <input type="text" id="rw-hp" class="qz-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <fieldset class="qz-q">
          <legend class="qz-legend">Τι αφορά; {OPT}</legend>
          <div class="qz-opts qz-opts--chips">
{chips}
          </div>
        </fieldset>
        {field("rw-bad-t", "Τι δεν σας άρεσε;", area=True)}
        {field("rw-want", "Τι θα σας ικανοποιούσε;", req=False, area=True, help_="Π.χ. μια επισκευή, μια αλλαγή ή μια συζήτηση.")}
        <div class="rw-grid">
          {field("rw-name", "Ονοματεπώνυμο", auto="name")}
          {field("rw-email", "Email", typ="email", auto="email")}
          {field("rw-phone", "Τηλέφωνο", typ="tel", req=False, auto="tel")}
        </div>
        <div class="qz-q qz-q--consent qz-q--consent-opt"><label class="qz-consent" for="rw-call"><input type="checkbox" id="rw-call"><span>Θέλω να με καλέσετε για να το συζητήσουμε</span></label></div>
        <p class="qz-err" id="rw-err" role="alert" hidden></p>
        <div class="rw-actions"><button type="button" class="qz-btn qz-btn--primary" id="rw-send">Αποστολή στο εργαστήριο</button></div>
        <p class="rw-alt">Αν προτιμάτε, μπορείτε να γράψετε και δημόσια κριτική στο <a data-review-google href="{GOOGLE}" target="_blank" rel="noopener">Google</a>.</p>
        <p class="rw-change"><button type="button" class="qz-linkbtn" data-rw-change>Αλλαγή αστεριών</button></p>
      </section>

      <div class="qz-sent" id="rw-sent" role="status" tabindex="-1" hidden>
        <div class="qz-sent__ico" aria-hidden="true">{CHECK}</div>
        <h2>Ευχαριστούμε που μας το είπατε.</h2>
        <p>Λάβαμε το μήνυμά σας και θα επικοινωνήσουμε μαζί σας. Για κάτι επείγον, καλέστε μας στο <a href="tel:+306936815779">693 681 5779</a>.</p>
      </div>
    </div>

    <aside class="qz-aside" aria-label="Στοιχεία επικοινωνίας">
      <div class="qz-acard">
        <p class="qz-acard__t">Προτιμάτε τηλέφωνο;</p>
        <a class="qz-acard__tel" href="tel:+306936815779">{PHONE}693 681 5779</a>
        <dl class="qz-acard__info">
          <dt>Ωράριο</dt><dd>Δευτέρα–Παρασκευή 09:00–18:00<br>Σάββατο 10:00–14:00</dd>
          <dt>Εργαστήριο</dt><dd>Χρυσάνθου 58, Περιστέρι 12136</dd>
        </dl>
      </div>
    </aside>
  </div>
</main>'''

out = ROOT / "αξιολόγηση" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(head + main + foot, encoding="utf-8", newline="\r\n")
print("wrote", out.relative_to(ROOT))
