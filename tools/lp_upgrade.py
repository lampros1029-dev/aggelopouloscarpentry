"""Landing-page upgrade for every page of the static site (idempotent: safe to rerun).

  python tools/make_variants.py   # first: image variants
  python tools/lp_upgrade.py      # then: rewrite the pages

What it does per page
  1. Valid document shell: <!doctype html><html lang="el"><head>…</head><body>…</body></html>
     (the pages were fragments, so browsers rendered them in quirks mode), GTM <noscript> moved out of <style>.
  2. favicon-injector.js (render-blocking) -> static <link rel="manifest"> + <meta name="theme-color">.
  3. /assets/css/site.css after the page's own styles.
  4. Hero photo: CSS background -> <picture> (avif/webp, srcset, fetchpriority="high"), so the LCP image is
     discovered from the HTML and is 15-180 KB instead of up to 2 MB.
  5. Hero call button with the number + «Ζητήστε Δωρεάν Μέτρηση» + opening hours (existing site copy only).
  6. Call button in the mobile menu bar, next to the burger.
  7. «Δουλειές μας» strip right under the hero: 8 real project photos (thumbnails), opening the page's lightbox.
  8. Wardrobe tour video: preload="none" (it sits in a closed dialog).
"""
import json
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TEL = "tel:+306936815779"
NUM = "693 681 5779"
HOURS = "Δευτέρα–Παρασκευή 09:00–18:00 · Σάββατο 10:00–14:00"
V = "20261201a"
PHONE_SVG = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.6 10.8a15.1 '
             '15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 '
             '3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>')

PAGES = {
    "index.html": "home",
    "έπιπλα-κουζίνας/index.html": "kouzines",
    "έπιπλα-υπνοδωμάτιου/index.html": "ntoulapes",
    "έπιπλα-μπάνιου/index.html": "mpaniou",
    "πόρτες-και-κουφώματα/index.html": "portes",
    "ειδικές-κατασκευές/index.html": "kataskeues",
    "επικοινωνία/index.html": "contact",
}
SERVICE_URL = {
    "kouzines": "/έπιπλα-κουζίνας/", "ntoulapes": "/έπιπλα-υπνοδωμάτιου/", "mpaniou": "/έπιπλα-μπάνιου/",
    "portes": "/πόρτες-και-κουφώματα/", "kataskeues": "/ειδικές-κατασκευές/",
}
SERVICE_LABEL = {
    "kouzines": "Κουζίνες", "ntoulapes": "Ντουλάπες", "mpaniou": "Έπιπλα μπάνιου",
    "portes": "Πόρτες", "kataskeues": "Ειδικές κατασκευές",
}
# Αρχική: μία φωτογραφία ανά κατηγορία (η καλύτερη), με τη σειρά των πλακιδίων του ερωτηματολογίου.
# (κατηγορία, κομμάτι του ονόματος αρχείου στη gallery της σελίδας, σύντομη λεζάντα)
HOME_PICKS = [
    ("kouzines", "/prasini-kouzina-kentro-athinas/123730-", "Πράσινη κουζίνα Π με LED, Κέντρο Αθήνας"),
    ("ntoulapes", "/133506-", "Συρόμενη ντουλάπα με καθρέφτη"),
    ("mpaniou", "-mpaniou-4.", "Έπιπλο μπάνιου σε ξύλινη απόχρωση"),
    ("portes", "-portes-2.", "Εσωτερική πόρτα με κάσα"),
    ("kataskeues", "-kataskeues-4.", "Πάγκος με ανάγλυφο μασίφ ξύλο"),
]
# Κουζίνα / ντουλάπα: το νέο έργο φαίνεται ήδη στο showcase από κάτω, οπότε η λωρίδα δείχνει ΑΛΛΑ έργα, ένα το καθένα.
# Λεζάντα None = η λεζάντα της gallery.
STRIP_PICKS = {
    "home": HOME_PICKS,
    "kouzines": [("kouzines", m, None) for m in (
        "/prasini-kouzina-kentro-athinas/123730-", "-kouzinas-1.21.", "-kouzinas-1.32.", "-kouzinas-1.34.",
        "-kouzinas-1.5.", "-kouzinas-1.14.", "-kouzinas-1.7.", "-kouzinas-1.26.")],
    "ntoulapes": [("ntoulapes", m, None) for m in (
        "-upnodomatiou-1.", "-upnodomatiou-19.", "-upnodomatiou-17.", "-upnodomatiou-13.",
        "-upnodomatiou-5.", "-upnodomatiou-26.", "-upnodomatiou-22.", "-upnodomatiou-9.")],
}
STRIP_RE = re.compile(r"\n*  <!-- ===== ΔΟΥΛΕΙΕΣ ΜΑΣ.*?</section>", re.S)

SIZED = re.compile(r"-(?:1024|1600)\.(?:webp|jpg)$", re.I)
ANY = re.compile(r"\.(?:jpe?g|png|webp)$", re.I)


def thumb_of(u: str) -> str:  # same rule as assets/js/gallery.js
    return SIZED.sub("-640.webp", u) if SIZED.search(u) else ANY.sub("-t480.webp", u)


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;").replace(">", "&gt;")


def gallery_items(html: str):
    """[(url, caption, lightbox_index)] in the order gallery.js builds them (AGGLO_EXTRA, then AGGLO_ORDER)."""
    base = re.search(r"window\.AGGLO_IMG_BASE\s*=\s*'([^']+)'", html)
    if not base:
        return [], 0
    ext = re.search(r"window\.AGGLO_IMG_EXT\s*=\s*'([^']+)'", html).group(1)
    pre = re.search(r"return '([^']+)' \+ i \+ '\.' \+ ext", html).group(1)
    extra = re.search(r"window\.AGGLO_EXTRA\s*=\s*(\[.*?\]);", html)
    order = re.search(r"window\.AGGLO_ORDER\s*=\s*(\[.*?\]);", html)
    extra = json.loads(extra.group(1)) if extra else []
    order = json.loads(order.group(1)) if order else []
    items = [(o["u"], o["cap"]) for o in extra]
    items += [(f"{base.group(1).rstrip('/')}/{pre}{o['n']}.{ext}", o["cap"]) for o in order]
    return [(u, c, i) for i, (u, c) in enumerate(items)], len(extra)


def check_file(url: str) -> None:
    p = ROOT / url.lstrip("/")
    if not p.exists():
        raise SystemExit(f"missing image variant: {url} (run tools/make_variants.py)")


def hero_picture(src: str) -> str:
    stem = re.sub(r"\.\w+$", "", src)
    sets = {}
    first = None
    for label in (640, 1024, 1600):
        for fmt in ("avif", "webp"):
            u = f"{stem}-h{label}.{fmt}"
            p = ROOT / u.lstrip("/")
            if p.exists():
                w, h = Image.open(p).size
                sets.setdefault(fmt, []).append(f"{u} {w}w")
                if fmt == "webp" and (first is None or label == 1024):
                    first = (u, w, h)
    if not first:
        raise SystemExit(f"no hero variants for {src} (run tools/make_variants.py)")
    u, w, h = first
    return ('<picture class="hero__bg">'
            f'<source type="image/avif" srcset="{", ".join(sets["avif"])}" sizes="100vw">'
            f'<source type="image/webp" srcset="{", ".join(sets["webp"])}" sizes="100vw">'
            f'<img src="{u}" alt="" width="{w}" height="{h}" fetchpriority="high"></picture>')


def hero_cta() -> str:
    return ('\n        <div class="hero-cta">'
            f'<a class="hcta hcta--call" href="{TEL}">{PHONE_SVG}<span>Καλέστε {NUM}</span></a>'
            '<a class="hcta hcta--ghost" href="/επικοινωνία/">Ζητήστε Δωρεάν Μέτρηση</a></div>'
            f'\n        <p class="hero-hours">{HOURS}</p>')


def works_strip(cards, title_note, all_link, mod=""):
    lis = []
    for c in cards:
        check_file(c["thumb"])
        label = f'<small>{esc(c["label"])} →</small>' if "label" in c else ""
        inner = (f'<img src="{c["thumb"]}" alt="{esc(c["alt"])}" width="480" height="360" loading="lazy" decoding="async">'
                 f'<span class="works__cap" aria-hidden="true">{label}<span>{esc(c["cap"])}</span></span>')
        if "href" in c:
            lis.append(f'<li class="works__item"><a href="{c["href"]}">{inner}</a></li>')
        else:
            lis.append(f'<li class="works__item"><button type="button" data-g-open="{c["idx"]}" '
                       f'aria-label="Μεγέθυνση: {esc(c["alt"])}">{inner}</button></li>')
    # data-slow-scroll: αργή κύλιση ως τη gallery (assets/js/gallery.js), ώστε να φαίνονται όσα υπάρχουν ενδιάμεσα
    link = f'<a class="works__all" href="{all_link[0]}" data-slow-scroll>{all_link[1]}</a>' if all_link else ""
    cls = f"works {mod}".strip()
    return ('\n\n  <!-- ===== ΔΟΥΛΕΙΕΣ ΜΑΣ (tools/lp_upgrade.py): πραγματικές φωτογραφίες αμέσως κάτω από το hero ===== -->\n'
            f'  <section class="{cls}" aria-labelledby="works-title">\n'
            f'    <div class="works__head"><div><h2 id="works-title">Δουλειές μας</h2><p>{title_note}</p></div>{link}</div>\n'
            '    <ul class="works__list">\n      ' + "\n      ".join(lis) + '\n    </ul>\n  </section>')


def upgrade(rel: str, kind: str, html: str, galleries: dict) -> str:
    # 1. document shell
    if not html.lstrip().lower().startswith("<!doctype"):
        nos = re.search(r"\s*<!-- Google Tag Manager \(noscript\) -->.*?<!-- End Google Tag Manager \(noscript\) -->[ \t]*",
                        html, re.S)
        nos_block = nos.group(0).strip() if nos else ""
        if nos:
            html = html[:nos.start()] + "\n" + html[nos.end():]
        i = html.index('<header class="sn"')
        cut = html.rfind("<!-- ===== ΚΕΝΤΡΙΚΟ ΜΕΝΟΥ", 0, i)
        cut = cut if cut != -1 and i - cut < 400 else i
        html = ('<!doctype html>\n<html lang="el">\n<head>\n' + html[:cut].rstrip() + "\n</head>\n<body>\n"
                + (nos_block + "\n\n" if nos_block else "") + html[cut:].rstrip() + "\n</body>\n</html>\n")

    # charset as the first thing in <head> (3 pages never declared it; production relied on the HTTP header)
    head = html[:html.find("</head>")]
    if not re.search(r"<meta[^>]+charset", head, re.I):
        html = re.sub(r"<head>\s*", '<head>\n<meta charset="utf-8">\n', html, count=1)

    # 2. favicon injector -> static tags
    html = html.replace('<script src="/assets/js/favicon-injector.js"></script>',
                        '<link rel="manifest" href="/site.webmanifest">\n<meta name="theme-color" content="#5D4E37">')

    # 3. shared stylesheet, last in <head>
    if "/assets/css/site.css" not in html:
        html = html.replace("</head>", f'<link rel="stylesheet" href="/assets/css/site.css?v={V}">\n</head>', 1)

    # versions of the scripts this change touches
    html = re.sub(r"/assets/js/gallery\.js\?v=[\w]+", f"/assets/js/gallery.js?v={V}", html)
    html = re.sub(r"/assets/js/call-tracker\.js\?v=[\w]+", f"/assets/js/call-tracker.js?v={V}", html)
    # συμπεριφορά επισκεπτών → dataLayer/GA4 + Microsoft Clarity μετά από συναίνεση (assets/js/insights.js)
    if "/assets/js/insights.js" not in html:
        html = re.sub(r'(<script src="/assets/js/call-tracker\.js\?v=\w+" defer></script>)',
                      lambda m: m.group(1) + f'\n<script src="/assets/js/insights.js?v={V}" defer></script>', html, count=1)
    html = re.sub(r"/assets/js/insights\.js\?v=[\w]+", f"/assets/js/insights.js?v={V}", html)
    html = re.sub(r"/assets/js/consent\.js\?v=[\w]+", f"/assets/js/consent.js?v={V}", html)
    html = re.sub(r"/assets/css/site\.css\?v=[\w]+", f"/assets/css/site.css?v={V}", html)
    html = re.sub(r"/assets/js/kouzina-showcase\.js\?v=[\w]+", f"/assets/js/kouzina-showcase.js?v={V}", html)

    # 6. call button in the mobile menu bar
    if 'class="sn__tel"' not in html:
        html = html.replace('<button type="button" class="sn__burger"',
                            f'<a class="sn__tel" href="{TEL}" aria-label="Κλήση {NUM}">{PHONE_SVG}<span>Κλήση</span></a>\n      '
                            '<button type="button" class="sn__burger"', 1)

    # desktop menu pill: show the number (a tel: tap does nothing on most desktops)
    html = html.replace('<span>Κάλεσε τώρα</span></a>', f'<span>{NUM}</span></a>')

    # 8. tour video
    html = html.replace('<video muted playsinline preload="auto">', '<video muted playsinline preload="none">')

    # ενιαίο design (DESIGN_CONSISTENCY_AUDIT §d): μία μορφή τηλεφώνου, ώρες χωρίς σπάσιμο, GTM noscript έξω από <style>
    html = html.replace("(+30) 693 6815 779", NUM).replace("693 6815 779", NUM)
    # κάθε «μέρα + ώρες» μένει μαζί (QA: στο κινητό έμενε μόνο «10:00–14:00» σε δική του γραμμή)
    hours = '>Δευτέρα–Παρασκευή 09:00–18:00 · Σάββατο 10:00–14:00<'
    hours_nw = '>Δευτέρα–Παρασκευή <span class="nw">09:00–18:00</span> · Σάββατο <span class="nw">10:00–14:00</span><'
    hours_ok = '><span class="nw">Δευτέρα–Παρασκευή 09:00–18:00</span> · <span class="nw">Σάββατο 10:00–14:00</span><'
    html = html.replace(hours, hours_ok).replace(hours_nw, hours_ok)
    nos = re.search(r"[ \t]*<!-- Google Tag Manager \(noscript\) -->.*?<!-- End Google Tag Manager \(noscript\) -->[ \t]*\r?\n?", html, re.S)
    if nos and nos.start() < html.find("</head>"):
        block = nos.group(0).strip()
        html = html[:nos.start()] + html[nos.end():]
        html = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + block, html, count=1)
    if kind == "home":  # χρώμα του hero πριν φορτώσει η φωτογραφία: ίδιο με τις σελίδες υπηρεσιών
        html = html.replace(".hero{position:relative;width:100vw;left:50%;right:50%;margin-left:-50vw;margin-right:-50vw;background:var(--accent)}",
                            ".hero{position:relative;width:100vw;left:50%;right:50%;margin-left:-50vw;margin-right:-50vw;background:#1f1a12}")

    # Ταχύτητα (PSI 2026-12-01): τα CSS που αφορούν μόνο περιεχόμενο κάτω από την πρώτη οθόνη (γκαλερί, showcase,
    # 360°, FAQ) φορτώνουν χωρίς να μπλοκάρουν τη σχεδίαση (media=print → all). <noscript> για χωρίς JS.
    for css in ("gallery", "kouzina-showcase", "ntoulapa-tour", "faq"):
        m = re.search(r'<link rel="stylesheet" href="(/assets/css/' + css + r'\.css(?:\?v=\w+)?)">', html)
        if m:
            href = re.sub(r"\?v=\w+$", "", m.group(1)) + f"?v={V}"
            html = html.replace(m.group(0), f'<link rel="stylesheet" href="{href}" media="print" onload="this.media=\'all\'">'
                                f'<noscript><link rel="stylesheet" href="{href}"></noscript>', 1)
        html = re.sub(r'(/assets/css/' + css + r'\.css)\?v=\w+(" media="print")', lambda mm: f"{mm.group(1)}?v={V}{mm.group(2)}", html)

    if kind == "contact":
        # κύρια φόρμα: τα πλακίδια της αρχικής στέλνουν ?s=<υπηρεσία> → συμπληρώνεται η αρχή του μηνύματος
        if "CONTACT-PREFILL" not in html:
            call = '<p class="help" style="margin-top:6px">Ή καλέστε στο <a href="tel:+306936815779">693 681 5779</a>.</p>'
            html = html.replace(call, call + '\n        <p class="help">Θέλετε να μας τα πείτε πιο αναλυτικά; '
                                'Συμπληρώστε το <a href="/ερωτηματολόγιο/">ερωτηματολόγιο έργου</a>.</p>', 1)
            html = html.replace("</body>", CONTACT_PREFILL + "\n</body>", 1)
        return html

    # 4. hero picture
    m = re.search(r'<section class="hero" style="--hero-img:url\(([^)]+)\)">', html)
    if m:
        pic = hero_picture(m.group(1))
        html = html[:m.start()] + '<section class="hero has-img">\n    ' + pic + html[m.end():]
        # an existing preload of the old background (home page) would now be a wasted download: preload the AVIF set instead
        avif = re.search(r'<source type="image/avif" srcset="([^"]+)"', pic).group(1)
        html = re.sub(r'<link rel="preload" as="image" href="' + re.escape(m.group(1)) + r'"[^>]*>',
                      f'<link rel="preload" as="image" type="image/avif" imagesrcset="{avif}" imagesizes="100vw" fetchpriority="high">',
                      html)

    hs = html.index('<section class="hero')
    he = html.index("</section>", hs)
    hero = html[hs:he]

    # 5. hero buttons
    if "hero-cta" not in hero:
        if kind == "home":
            hero = re.sub(r'<div class="cta">.*?</div>',
                          hero_cta().strip().split("\n")[0].strip(), hero, count=1, flags=re.S)
            hero = hero.replace('<div class="badge">', f'<p class="hero-hours">{HOURS}</p>\n      <div class="badge">', 1)
        else:
            h1 = hero.index("<h1")
            p_end = hero.index("</p>", h1) + 4
            hero = hero[:p_end] + hero_cta() + hero[p_end:]
        html = html[:hs] + hero + html[he:]
        he = html.index("</section>", hs)

    # 7. «Δουλειές μας» — only where photos are not already right under the hero (home: none; kitchen/wardrobe: the
    #    new-project showcase comes first). Bathroom, doors and special builds open with their gallery already.
    #    Rebuilt on every run (old strip removed first), so changing the picks and rerunning updates the pages.
    if kind in STRIP_PICKS:
        html = STRIP_RE.sub("", html, count=1)
        he = html.index("</section>", html.index('<section class="hero'))
        cards = []
        for k, match, short in STRIP_PICKS[kind]:
            items, _ = galleries[k]
            hit = [(u, c, i) for u, c, i in items if match in u]
            if not hit:
                raise SystemExit(f"strip pick not in the {k} gallery: {match}")
            u, cap, i = hit[0]
            card = {"thumb": thumb_of(u), "alt": cap, "cap": short or cap, "idx": i}
            if kind == "home":
                card.update(href=SERVICE_URL[k], label=SERVICE_LABEL[k])
            cards.append(card)
        if kind == "home":
            strip = works_strip(cards, "Μία δουλειά από κάθε κατηγορία. Πατήστε για να δείτε όλα τα έργα της.", None,
                                "works--cats")
        else:
            n = len(galleries[kind][0])
            strip = works_strip(cards, "Πραγματικές φωτογραφίες από έργα που έχουμε παραδώσει, μία από κάθε έργο.",
                                ("#g-grid", f"Όλες οι φωτογραφίες ({n}) ↓"))
        end = he + len("</section>")
        html = html[:end] + strip + html[end:]

    # 9. Αρχική: αφετηρία του ερωτηματολογίου αμέσως μετά τις φωτογραφίες (μέσα στη ροή της σελίδας, όχι popup).
    #    Κάθε πλακίδιο ανοίγει το /ερωτηματολόγιο/ με την υπηρεσία ήδη επιλεγμένη (?s=…&from=home).
    if kind == "home":
        html = START_RE.sub("", html, count=1)
        w0 = html.index('<section class="works')
        w1 = html.index("</section>", w0) + len("</section>")
        html = html[:w1] + questionnaire_start(html) + html[w1:]
        html = reviews_upgrade(html)
    return html


# 10. Αρχική: δικές μας αξιολογήσεις Google αντί για Elfsight (δεδομένα: assets/data/reviews.json, live: /api/reviews).
REVIEWS_RE = re.compile(r"  <!-- ===== (?:REVIEWS \(Google only\)|ΑΞΙΟΛΟΓΗΣΕΙΣ GOOGLE).*?</section>", re.S)
G_SVG = ('<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>'
         '<path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>'
         '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>'
         '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>')
STAR_SVG = ('<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path fill="currentColor" '
            'd="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z"/></svg>')
ELFSIGHT_CSS = [
    re.compile(r"\.reviews h2\{[^}]*\}\s*\.reviews \.gwrap\{[^}]*\}\s*"),
    re.compile(r"#elfsight-container\{max-width:920px.*?#elfsight-container \.eapps-widget\{max-height:380px !important\}\s*\}\s*", re.S),
    re.compile(r"\s*/\* === REVIEWS: ακόμη πιο «σφιχτό» στο κινητό === \*/\s*\.reviews \.gwrap\{[^}]*\}\s*#elfsight-container\{[^}]*\}\s*#elfsight-container \.eapps-widget\{[^}]*\}"),
]
ELFSIGHT_JS = re.compile(r"/\* ===== Lazy-load Elfsight ===== \*/.*?setTimeout\(load,1200\); \}\s*\}\)\(\);\s*", re.S)


def reviews_upgrade(html: str) -> str:
    data = json.loads((ROOT / "assets/data/reviews.json").read_text(encoding="utf-8"))
    data.pop("_note", None)
    p = data["place"]
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    rating = f'{p["rating"]:.1f}'.replace(".", ",")
    section = (
        "  <!-- ===== ΑΞΙΟΛΟΓΗΣΕΙΣ GOOGLE (tools/lp_upgrade.py + assets/js/reviews.js · δεδομένα: assets/data/reviews.json) ===== -->\n"
        '  <section class="rv" id="reviews" aria-labelledby="rv-title">\n'
        '    <div class="rv__box">\n'
        '      <div class="rv__head">\n'
        '        <div><p class="rv__kicker">Αξιολογήσεις Google</p><h2 id="rv-title">Αξιολογήσεις Πελατών</h2></div>\n'
        f'        <div class="rv__score"><span class="rv__g">{G_SVG}</span><span class="rv__num" data-rv-rating>{rating}</span>'
        f'<span class="rv__stars" role="img" aria-label="5 στα 5 αστέρια">{STAR_SVG * 5}</span>'
        f'<span class="rv__count"><a href="{p["reviewsUrl"]}" target="_blank" rel="noopener"><span data-rv-count>{p["count"]}</span> αξιολογήσεις</a></span></div>\n'
        '        <a class="rv__write" href="/αξιολόγηση/">Γράψτε αξιολόγηση</a>\n'  # δική μας σελίδα: 4–5★ → Google, 1–3★ → φόρμα
        '      </div>\n'
        '      <div class="rv__viewport"><div class="rv__track" role="list" aria-label="Αξιολογήσεις πελατών"></div></div>\n'
        '      <div class="rv__foot">'
        '<div class="rv__arrows"><button type="button" class="rv__arrow rv__arrow--prev" aria-label="Προηγούμενες αξιολογήσεις">←</button>'
        '<button type="button" class="rv__arrow rv__arrow--next" aria-label="Επόμενες αξιολογήσεις">→</button></div></div>\n'
        '    </div>\n'
        '    <dialog class="rv-dlg" aria-label="Φωτογραφία από αξιολόγηση"><img alt="Φωτογραφία πελάτη από αξιολόγηση Google">'
        '<div class="rv-dlg__bar"><button type="button" data-rv-nav="-1" aria-label="Προηγούμενη φωτογραφία">←</button>'
        '<span class="rv-dlg__cap"></span><button type="button" data-rv-nav="1" aria-label="Επόμενη φωτογραφία">→</button>'
        '<button type="button" class="rv-dlg__close" aria-label="Κλείσιμο">✕</button></div></dialog>\n'
        f'    <script type="application/json" id="rv-data">{blob}</script>\n'
        "  </section>")
    html, n = REVIEWS_RE.subn(lambda _: section, html, count=1)
    if not n:
        raise SystemExit("reviews section not found in index.html")
    for rx in ELFSIGHT_CSS:
        html = rx.sub("", html, count=1)
    html = ELFSIGHT_JS.sub("", html, count=1)
    # η κονκάρδα του hero έλεγε 4.9★· τώρα παίρνει τον βαθμό του Google (ενημερώνεται και live από το reviews.js)
    html = html.replace("4.9★ αξιολογήσεις", f"<span data-rv-rating-ext>{rating}</span>★ στο Google")
    if "/assets/js/reviews.js" not in html:
        html = html.replace("</body>", f'<script src="/assets/js/reviews.js?v={V}" defer></script>\n</body>', 1)
    html = re.sub(r"/assets/js/reviews\.js\?v=[\w]+", f"/assets/js/reviews.js?v={V}", html)
    return html


START_RE = re.compile(r"\n*  <!-- ===== ΞΕΚΙΝΗΣΤΕ ΕΔΩ.*?</section>", re.S)
START_TILES = [  # (κλειδί του ερωτηματολογίου, ετικέτα, σελίδα υπηρεσίας για το εικονίδιο του μενού)
    ("kitchen", "Κουζίνα", "kouzines"),
    ("wardrobe", "Ντουλάπα", "ntoulapes"),
    ("bath", "Έπιπλο μπάνιου", "mpaniou"),
    ("doors", "Εσωτερικές πόρτες", "portes"),
    ("special", "Ειδική κατασκευή", "kataskeues"),
]


CONTACT_PREFILL = r"""<script>/* CONTACT-PREFILL (tools/lp_upgrade.py): ?s=kitchen κ.λπ. από τα πλακίδια της αρχικής */
(function(){var m={kitchen:'Κουζίνα',wardrobe:'Ντουλάπα',bath:'Έπιπλο μπάνιου',doors:'Εσωτερικές πόρτες',special:'Ειδική κατασκευή'};
var s=(new URLSearchParams(location.search)).get('s'),t=document.getElementById('message');
if(t&&m[s]&&!t.value){t.value='Ενδιαφέρομαι για: '+m[s]+'.\n';}})();</script>"""


def questionnaire_start(html: str) -> str:
    tiles = []
    for key, label, kind in START_TILES:
        m = re.search(r'<a href="' + re.escape(SERVICE_URL[kind]) + r'"><span class="sn__ico">(<svg.*?</svg>)</span>', html, re.S)
        icon = m.group(1) if m else ""
        tiles.append(f'<li><a class="qstart__tile" href="/επικοινωνία/?s={key}">'  # κύρια φόρμα = επικοινωνία (απόφαση 2026-11-30)
                     f'<span class="qstart__ico">{icon}</span><span class="qstart__lbl">{label}</span>'
                     '<span class="qstart__go" aria-hidden="true">→</span></a></li>')
    return ('\n\n  <!-- ===== ΞΕΚΙΝΗΣΤΕ ΕΔΩ (tools/lp_upgrade.py): αφετηρία του ερωτηματολογίου, χωρίς popup ===== -->\n'
            '  <section class="qstart" aria-labelledby="qstart-title">\n'
            '    <div class="qstart__card">\n'
            '      <div class="qstart__head">\n'
            '        <p class="qstart__kicker">Δωρεάν μέτρηση</p>\n'
            '        <h2 id="qstart-title">Τι θέλετε να φτιάξουμε;</h2>\n'
            '        <p>Διαλέξτε τι σας ενδιαφέρει και στείλτε μας δύο λόγια για τον χώρο σας. '
            'Θα σας καλέσουμε για να κανονίσουμε τη μέτρηση.</p>\n'
            '      </div>\n'
            '      <ul class="qstart__tiles">\n        ' + "\n        ".join(tiles) + '\n      </ul>\n'
            f'      <p class="qstart__alt">Προτιμάτε να μιλήσουμε; <a href="{TEL}">Καλέστε {NUM}</a></p>\n'
            '    </div>\n  </section>')


def main() -> None:
    raw = {rel: (ROOT / rel).read_text(encoding="utf-8") for rel in PAGES}
    galleries = {kind: gallery_items(raw[rel]) for rel, kind in PAGES.items() if kind in SERVICE_URL}
    for rel, kind in PAGES.items():
        new = upgrade(rel, kind, raw[rel], galleries)
        if new != raw[rel]:
            (ROOT / rel).write_text(new, encoding="utf-8", newline="\r\n")  # working tree is CRLF (core.autocrlf)
            print(f"updated {rel}")
        else:
            print(f"unchanged {rel}")


if __name__ == "__main__":
    main()
