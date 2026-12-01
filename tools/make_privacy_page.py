"""Φτιάχνει τη σελίδα /πολιτική-απορρήτου/ (ίδιο <head>, μενού, footer με το /ερωτηματολόγιο/) και βάζει
σύνδεσμο «Πολιτική απορρήτου» ΜΟΝΟ στο footer όλων των σελίδων. Ξανατρέχει με ασφάλεια.

  python tools/make_privacy_page.py
"""
import glob
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V = "20261201a"
URL = "/πολιτική-απορρήτου/"
LINK = f'<span class="tag"><a href="{URL}">Πολιτική απορρήτου</a></span>'
COOKIE = '<span class="tag"><button type="button" class="cc-footer-link" data-cc-open>Ρυθμίσεις cookies</button></span>'

# 1. σύνδεσμος στο footer κάθε σελίδας (πριν από «Ρυθμίσεις cookies»)
for f in [Path(p) for p in glob.glob(str(ROOT / "*" / "index.html"))] + [ROOT / "index.html"]:
    raw = f.read_bytes().decode("utf-8")
    if URL in raw or COOKIE not in raw:
        continue
    f.write_bytes(raw.replace(COOKIE, LINK + "\n      " + COOKIE, 1).encode("utf-8"))
    print("footer link:", f.relative_to(ROOT))

# 2. η σελίδα
src = (ROOT / "ερωτηματολόγιο/index.html").read_text(encoding="utf-8")
head = src[:src.index('<main id="main">')]
foot = src[src.index("</main>") + len("</main>"):]
head = head.replace("<!-- DRAFT: δεν συνδέεται από κανένα μενού/σελίδα και δεν μπαίνει στο sitemap μέχρι να εγκριθεί. -->\n",
                    "<!-- Πολιτική απορρήτου: σύνδεσμος μόνο στο footer, εκτός sitemap. -->\n")
head = head.replace('<meta name="robots" content="noindex,nofollow">', '<meta name="robots" content="noindex,follow">')
head = re.sub(r"<title>.*?</title>", "<title>Πολιτική απορρήτου | Aggelopoulos Carpentry</title>", head)
head = re.sub(r'<meta name="description" content="[^"]*">',
              '<meta name="description" content="Πώς η Aggelopoulos Carpentry χειρίζεται τα στοιχεία σας και τα cookies.">', head)
head = re.sub(r'<script src="/assets/js/questionnaire\.js\?v=\w+" defer></script>\s*', "", head)
head = head.replace("</head>", "<style>\n.pp{max-width:780px}\n.pp h2{margin:28px 0 8px;font-size:clamp(19px,3.2vw,22px);line-height:1.3;font-weight:700;color:var(--qz-ink)}\n"
                    ".pp h2:first-child{margin-top:0}\n.pp p,.pp li{color:#3b342b;line-height:1.65}\n.pp ul{padding-left:22px}\n.pp li{margin:4px 0}\n"
                    ".pp a{color:var(--qz-accent);font-weight:600;text-underline-offset:3px}\n.pp .pp-upd{color:var(--qz-muted);font-size:14px}\n</style>\n</head>", 1)
assert "questionnaire.js" not in head

main = '''<main id="main">
  <section class="qz-hero" aria-labelledby="pp-title">
    <div class="qz-wrap">
      <p class="qz-hero__eyebrow">Απόρρητο</p>
      <h1 id="pp-title">Πολιτική απορρήτου</h1>
      <p class="qz-hero__lead">Ποια στοιχεία κρατάμε όταν επικοινωνείτε μαζί μας, γιατί, και τι δικαιώματα έχετε.</p>
    </div>
  </section>

  <div class="qz-wrap qz-layout">
    <article class="qz-card pp">
      <h2>Ποιοι είμαστε</h2>
      <p>Υπεύθυνος επεξεργασίας είναι η <strong>Aggelopoulos Carpentry</strong> (Aggelopoulos B. &amp; Co E.E.), Χρυσάνθου 58, Περιστέρι 12136.
        Επικοινωνία για θέματα προσωπικών δεδομένων: <a href="mailto:info@aggelopouloscarpentry.com">info@aggelopouloscarpentry.com</a>
        ή <a href="tel:+306936815779">693 681 5779</a>.</p>

      <h2>Τι στοιχεία συλλέγουμε</h2>
      <ul>
        <li><strong>Φόρμα επικοινωνίας:</strong> ονοματεπώνυμο, τηλέφωνο, email, το μήνυμά σας και όσες φωτογραφίες ανεβάσετε.</li>
        <li><strong>Ερωτηματολόγιο έργου:</strong> τα παραπάνω και τις απαντήσεις σας για το έργο (χώρος, διαστάσεις, υλικά, χρονοδιάγραμμα, προϋπολογισμός αν τον δώσετε).</li>
        <li><strong>Σελίδα αξιολόγησης:</strong> τη βαθμολογία σας και, αν μας γράψετε, το μήνυμα, το όνομα, το email και προαιρετικά το τηλέφωνό σας.</li>
        <li><strong>Στατιστικά επισκεψιμότητας:</strong> μόνο αν τα αποδεχτείτε στις <button type="button" class="qz-linkbtn" data-cc-open>ρυθμίσεις cookies</button> (δείτε παρακάτω).</li>
      </ul>

      <h2>Γιατί τα χρησιμοποιούμε</h2>
      <ul>
        <li>Για να σας απαντήσουμε, να κανονίσουμε τη μέτρηση και να σας δώσουμε προσφορά. Αυτό γίνεται επειδή το ζητάτε εσείς, πριν από μια πιθανή συνεργασία (άρθρο 6 παρ. 1 β΄ ΓΚΠΔ).</li>
        <li>Για να βελτιώνουμε τον ιστότοπο και να μετράμε τις διαφημίσεις μας, μόνο με τη συγκατάθεσή σας (άρθρο 6 παρ. 1 α΄ ΓΚΠΔ).</li>
        <li>Για να σας στέλνουμε ενημερωτικά email για το έργο σας, μόνο αν το τσεκάρετε στο ερωτηματολόγιο. Μπορείτε να σταματήσετε όποτε θέλετε, απαντώντας στο email ή γράφοντάς μας.</li>
      </ul>
      <p>Δεν πουλάμε και δεν δίνουμε τα στοιχεία σας σε τρίτους για δική τους διαφήμιση.</p>

      <h2>Πού αποθηκεύονται</h2>
      <ul>
        <li>Τα μηνύματα των φορμών φτάνουν στο email του εργαστηρίου (Google Gmail). Οι φωτογραφίες αποθηκεύονται προσωρινά μόνο για να σταλούν με το email και διαγράφονται από τον server αμέσως μετά.</li>
        <li>Ο ιστότοπος και οι φόρμες λειτουργούν μέσω της <strong>Cloudflare</strong>.</li>
      </ul>

      <h2>Cookies και εργαλεία μέτρησης</h2>
      <p>Τα απαραίτητα για τη λειτουργία του ιστότοπου είναι πάντα ενεργά. Όλα τα παρακάτω ενεργοποιούνται μόνο αν τα αποδεχτείτε στο μήνυμα cookies:</p>
      <ul>
        <li><strong>Google Analytics</strong> (μέσω Google Tag Manager): ανώνυμα στατιστικά για το ποιες σελίδες διαβάζονται και πόσο.</li>
        <li><strong>Microsoft Clarity</strong>: χάρτες κλικ και καταγραφές πλοήγησης, ώστε να βλέπουμε τι δυσκολεύει τους επισκέπτες. Ό,τι γράφετε στις φόρμες δεν καταγράφεται.</li>
        <li><strong>Google Ads</strong>: μέτρηση του αν μια διαφήμιση οδήγησε σε κλήση ή μήνυμα (στην κατηγορία «Διαφήμιση»).</li>
      </ul>
      <p>Αλλάζετε την επιλογή σας όποτε θέλετε από τις <button type="button" class="qz-linkbtn" data-cc-open>ρυθμίσεις cookies</button> ή από τον σύνδεσμο στο κάτω μέρος κάθε σελίδας.</p>
      <p>Οι αξιολογήσεις που βλέπετε στην αρχική σελίδα είναι δημόσιες αξιολογήσεις από το Google, με τα ονόματα όπως εμφανίζονται εκεί.</p>

      <h2>Διαβίβαση εκτός ΕΕ</h2>
      <p>Η Google, η Microsoft και η Cloudflare μπορεί να επεξεργάζονται δεδομένα και εκτός Ευρωπαϊκής Ένωσης, με τις εγγυήσεις που προβλέπει ο ΓΚΠΔ (Πλαίσιο Προστασίας Δεδομένων ΕΕ-ΗΠΑ ή τυποποιημένες συμβατικές ρήτρες).</p>

      <h2>Πόσο καιρό τα κρατάμε</h2>
      <p>Όσο χρειάζεται για την επικοινωνία, την προσφορά και τη συνεργασία. Αν δεν προχωρήσει συνεργασία, διαγράφουμε τα στοιχεία σας έως 12 μήνες μετά την τελευταία επικοινωνία.
        Για πελάτες κρατάμε όσα στοιχεία απαιτεί ο νόμος (π.χ. για τα τιμολόγια). Τα στατιστικά κρατούνται σύμφωνα με τις ρυθμίσεις της Google και της Microsoft.</p>

      <h2>Τα δικαιώματά σας</h2>
      <p>Μπορείτε να ζητήσετε πρόσβαση, διόρθωση ή διαγραφή των στοιχείων σας, περιορισμό ή εναντίωση στην επεξεργασία, φορητότητα, και να ανακαλέσετε όποτε θέλετε μια συγκατάθεση που δώσατε.
        Γράψτε μας στο <a href="mailto:info@aggelopouloscarpentry.com">info@aggelopouloscarpentry.com</a>. Αν θεωρείτε ότι δεν σεβαστήκαμε τα δικαιώματά σας, μπορείτε να απευθυνθείτε στην
        <a href="https://www.dpa.gr" target="_blank" rel="noopener">Αρχή Προστασίας Δεδομένων Προσωπικού Χαρακτήρα</a>.</p>

      <p class="pp-upd">Τελευταία ενημέρωση: 30 Νοεμβρίου 2026</p>
    </article>
  </div>
</main>'''

out = ROOT / "πολιτική-απορρήτου" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(head + main + foot, encoding="utf-8", newline="\r\n")
print("wrote", out.relative_to(ROOT))
