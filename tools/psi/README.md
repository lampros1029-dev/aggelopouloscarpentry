# PSI τοπικά — PageSpeed Insights στον υπολογιστή σας

Εργαλείο που αναπαράγει τα αποτελέσματα του Google PageSpeed Insights (PSI) για το
https://aggelopouloscarpentry.com, χωρίς τον ιστότοπο του PSI και χωρίς όριο χρήσης (quota).
Ο φάκελος `tools/` δεν δημοσιεύεται στο site (η Pages Function επιστρέφει 404 για `/tools/*`).

## Τι ακριβώς τρέχει

| | PSI (Google) | Αυτό το εργαλείο |
|---|---|---|
| Lighthouse | 13.6.0 | **13.6.0** (ίδια έκδοση, `package.json`) |
| Κινητό | Emulated Moto G Power, 412×823 @1.75x, Slow 4G | ίδιο: `formFactor: mobile`, ίδιο screenEmulation & User-Agent |
| Δίκτυο / CPU κινητού | 150 ms RTT, 1.6 Mbps, CPU ×4, `throttlingMethod: simulate` | ίδιο (`throttling.mobileSlow4G` του Lighthouse) |
| Desktop | 1350×940 @1x, 40 ms RTT, 10 Mbps, CPU ×1 | ίδιο (`--desktop`) |
| Κατηγορίες | Performance, Accessibility, Best Practices, SEO | ίδιες |
| Browser | HeadlessChromium 157 (Linux, servers της Google) | Chrome που είναι εγκατεστημένος (headless) ή Edge |
| Field data | CrUX (Chrome UX Report), p75 28 ημερών, URL και origin | CrUX API `records:queryRecord` (αν υπάρχει `CRUX_API_KEY`) |

Κάθε σελίδα τρέχει N φορές (προεπιλογή 3) με **καινούργιο Chrome κάθε φορά** και κρατιέται η
**διάμεση** τιμή (median) με βάση το Performance score — όπως προτείνει η Google, γιατί ένα μεμονωμένο
τρέξιμο έχει διακύμανση. Πριν ξεκινήσει γίνεται ένα «ζέσταμα» που δεν μετράει.

Μπαίνει το cookie `internal=1` (πραγματικό cookie, ώστε να το βλέπει το `document.cookie`), για να
μη μετριούνται οι δοκιμές στο Analytics/Clarity ως πραγματικοί επισκέπτες.

## Τι ΔΕΝ μπορεί να αναπαράγει (αναμένετε ±5–10 μονάδες)

- **Τον επεξεργαστή της Google.** Το Lighthouse πολλαπλασιάζει τον χρόνο CPU που *μετρά* επί 4. Ο
  υπολογιστής σας είναι πιο γρήγορος από τους servers του PSI (το `benchmarkIndex` τυπώνεται σε κάθε
  run), οπότε TBT/LCP μπορεί να βγαίνουν διαφορετικά. Με `--compare-psi` το εργαλείο προτείνει τιμή
  για `--cpu` ώστε να «ευθυγραμμιστεί».
- **Τη θέση/δίκτυο της Google.** Ο PSI μετρά από datacenter της Google· εσείς από Αθήνα (Cloudflare ATH).
  Το TTFB και η απόσταση από τον server επηρεάζουν το αποτέλεσμα.
- **Θόρυβο του υπολογιστή.** Αν τρέχουν άλλα βαριά προγράμματα (browser με πολλές καρτέλες, builds,
  βίντεο), το TBT ανεβαίνει. Κλείστε τα ή τρέξτε `--runs 5`.
- **Windows GPU.** Σε Windows το headless Chrome ξεκινά τον GPU process και αυτό προσθέτει
  ~0.5–1 s «render delay» στο LCP σε μερικά runs. Δείτε την ενότητα «Γνωστές διαφορές» παρακάτω.
- Το field data (CrUX) είναι το ίδιο ακριβώς με του PSI, αλλά υπάρχει μόνο αν το site έχει αρκετή
  πραγματική κίνηση από Chrome· αλλιώς το API απαντά «no data» (όπως και ο PSI).

## Εγκατάσταση (μία φορά)

Χρειάζεται Node.js 20+ και Google Chrome (ή Microsoft Edge).

```powershell
cd C:\Users\lampr\Desktop\01_Projects\aggelopouloscarpentry\tools\psi
npm install
```

## Χρήση

```powershell
cd C:\Users\lampr\Desktop\01_Projects\aggelopouloscarpentry

# Κινητό, 3 runs, όλες οι σελίδες
node tools/psi/psi.mjs

# Κινητό, 5 runs, μόνο αρχική + κουζίνες
node tools/psi/psi.mjs --runs 5 --pages home,kitchen

# Desktop
node tools/psi/psi.mjs --desktop

# Σύγκριση με τον πραγματικό PSI (1 κλήση API ανά σελίδα, θέλει PSI_API_KEY)
node tools/psi/psi.mjs --pages kitchen --compare-psi
```

Σελίδες (`--pages`): `home` `/`, `kitchen` `/έπιπλα-κουζίνας/`, `wardrobe` `/έπιπλα-υπνοδωμάτιου/`,
`bath` `/έπιπλα-μπάνιου/`, `doors` `/πόρτες-και-κουφώματα/`, `special` `/ειδικές-κατασκευές/`,
`contact` `/επικοινωνία/`, ή `all`.

Άλλες επιλογές: `--base <url>` (π.χ. preview deploy), `--cpu <n>` (αλλαγή CPU multiplier),
`--chrome <path>` (ή env `CHROME_PATH`), `--no-field`, `--no-save`, `--no-warmup`,
`--chrome-flags "--disable-gpu"`, `--reuse-chrome` (γρηγορότερο αλλά υπερβολικά αισιόδοξο LCP — όχι σαν PSI).

### Τι τυπώνει

Για κάθε σελίδα: Performance, Accessibility, Best Practices, SEO, FCP, LCP, TBT, CLS, Speed Index,
το στοιχείο LCP, την ανάλυση LCP (TTFB / load delay / load time / render delay) και τις 3 μεγαλύτερες
ευκαιρίες βελτίωσης. Επίσης την ώρα κάθε run και ένα hash της HTML (αν αλλάξει ανάμεσα στα runs,
έγινε deploy στη μέση).

### Πού σώζει

`tools/psi/reports/<ημερομηνία>/<σελίδα>-<mobile|desktop>.html` (ανοίγει στον browser, ίδια μορφή με
τον PSI), `.json` (πλήρες Lighthouse αποτέλεσμα) και `summary.md` (όλα τα runs της ημέρας).
Ο φάκελος `reports/` δεν μπαίνει στο git.

## Δωρεάν κλειδί API για field data (CrUX) και σύγκριση με PSI

Το κάνει ο ιδιοκτήτης μία φορά (δωρεάν, χωρίς χρέωση):

1. https://console.cloud.google.com → επιλέξτε το project **aggelopoulos-carpentry**.
2. **APIs & Services → Library**: ενεργοποιήστε **Chrome UX Report API** και **PageSpeed Insights API**.
3. **APIs & Services → Credentials → Create credentials → API key**.
4. Στο κλειδί: **Edit → API restrictions → Restrict key** → τσεκάρετε μόνο
   «Chrome UX Report API» και «PageSpeed Insights API» → Save.
5. Αποθηκεύστε το ως μεταβλητή χρήστη στα Windows (PowerShell):

```powershell
[Environment]::SetEnvironmentVariable('CRUX_API_KEY','ΤΟ_ΚΛΕΙΔΙ_ΣΑΣ','User')
[Environment]::SetEnvironmentVariable('PSI_API_KEY','ΤΟ_ΚΛΕΙΔΙ_ΣΑΣ','User')   # το ίδιο κλειδί κάνει
```

6. Κλείστε και ανοίξτε ξανά το τερματικό. Το εργαλείο διαβάζει τα κλειδιά μόνο από τις μεταβλητές
   περιβάλλοντος, τα στέλνει ως header (όχι στο URL) και δεν τα τυπώνει ούτε τα σώζει ποτέ.

Με `CRUX_API_KEY` τυπώνεται για το origin και κάθε σελίδα: p75 LCP / INP / CLS / FCP / TTFB και
ποσοστά good / needs improvement / poor — όπως η ενότητα «Discover what your real users are experiencing»
του PSI. Χωρίς κλειδί ο PSI API έχει πολύ μικρό κοινό όριο και συνήθως απαντά HTTP 429.

## Γνωστές διαφορές (μέτρηση 2026-12-01, κινητό, 3 runs, median)

| Σελίδα | PSI (site) | Τοπικά 17:28–17:29 | LCP PSI / τοπικά | TBT PSI / τοπικά |
|---|---|---|---|---|
| kitchen | 89 | 81 (77–87) | 3.8 s / 3.8 s | 20 ms / 334 ms |
| wardrobe | 75 | 79 (73–83) | 6.0 s / 4.2 s | 110 ms / 333 ms |
| home | 70 | 85 (78–93) | 5.3 s / 3.4 s | — / 307 ms |

- Οι μετρήσεις του PSI έγιναν νωρίτερα, πριν από deploys της ίδιας ημέρας (το hash της HTML άλλαξε
  ανάμεσα στα τοπικά τρεξίματα), άρα η σύγκριση δεν είναι 1-προς-1.
- **TBT:** τοπικά βγαίνει μεγαλύτερο και με διακύμανση (εργασίες «Unattributable» ~100–150 ms
  πραγματικού χρόνου ×4). Πιθανότατα οφείλονται στην εκκίνηση του GPU process του Chrome στα Windows.
  Με `--chrome-flags "--disable-gpu"` το TBT πέφτει κοντά στον PSI, αλλά το LCP γίνεται ~1.8 s (πολύ
  αισιόδοξο, γιατί χάνεται το «render delay» ~0.8–1 s που βλέπει και ο PSI). Γι' αυτό η προεπιλογή
  είναι ο Chrome χωρίς επιπλέον flags.
- **LCP:** κυριαρχεί το render delay (~0.8–1 s παρατηρούμενο) της εικόνας hero
  (`picture.hero__bg > img`)· ο PSI δίνει μεγαλύτερο LCP στις home/wardrobe (πιθανώς πιο αργή CPU
  και δίκτυο από datacenter εκτός Ελλάδας).
- Χρησιμοποιήστε το εργαλείο κυρίως για **σύγκριση πριν/μετά από μια αλλαγή** στο ίδιο μηχάνημα, με
  `--runs 5` και κλειστά βαριά προγράμματα. Για το «επίσημο» νούμερο, μία κλήση `--compare-psi`.
