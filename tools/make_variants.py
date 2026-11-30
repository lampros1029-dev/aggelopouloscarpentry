"""Generate lightweight image variants for the static site (idempotent, rerunnable).

  python tools/make_variants.py            # create missing variants
  python tools/make_variants.py --force    # rebuild all

Gallery photos  X.(jpg|png|webp) -> X-t480.webp (thumbnail, 480px wide)
                                 -> X-f1600.webp (lightbox, max 1600px wide, never upscaled)
Hero images     X.*              -> X-h{640,1024,1600}.{webp,avif} (never upscaled)
Originals are never modified. Pages reference the variants (see tools/lp_upgrade.py, assets/js/gallery.js).
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
A = ROOT / "assets"
FORCE = "--force" in sys.argv

GALLERY_GLOBS = [
    "kouzines/aggelopoulos-epipla-kouzinas-1.*.webp",
    "kouzines/aggelopoulos-epipla-kouzinas-before.webp",
    "kouzines/aggelopoulos-epipla-kouzinas-after.webp",
    "ntoulapes/aggelopoulos-epipla-upnodomatiou-[0-9]*.jpg",
    "epipla-mpaniou/aggelopoulos-epipla-mpaniou-[0-9]*.jpg",
    "portes/aggelopoulos-portes-[0-9]*.jpg",
    "kataskeues/aggelopoulos-eidikes-kataskeues-[0-9]*.webp",
]
HEROES = [
    "hero/aggelopoulos-carpentry-hero.webp",
    "kouzines/aggelopoulos-epipla-kouzinas-hero.webp",
    "ntoulapes/aggelopoulos-epipla-upnodomatiou-hero.png",
    "epipla-mpaniou/aggelopoulos-epipla-mpaniou-4.jpg",
    "portes/aggelopoulos-portes-1.jpg",
    "kataskeues/aggelopoulos-eidikes-kataskeues-16.webp",
]
SKIP_SUFFIX = ("-t480", "-f1600", "-h640", "-h1024", "-h1600")


def load(p: Path) -> Image.Image:
    im = Image.open(p)
    im.load()
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, (255, 255, 255))
        bg.paste(im.convert("RGBA"), mask=im.convert("RGBA").split()[-1])
        im = bg
    return im.convert("RGB")


def resized(im: Image.Image, width: int) -> Image.Image:
    if im.width <= width:
        return im
    h = round(im.height * width / im.width)
    return im.resize((width, h), Image.LANCZOS)


def save(im: Image.Image, out: Path, fmt: str, q: int) -> None:
    if out.exists() and not FORCE:
        return
    if fmt == "webp":
        im.save(out, "WEBP", quality=q, method=6)
    else:
        im.save(out, "AVIF", quality=q, speed=6)
    print(f"  {out.relative_to(ROOT)}  {out.stat().st_size // 1024} KB")


def main() -> None:
    total_in = total_out = 0
    for g in GALLERY_GLOBS:
        for src in sorted(A.glob(g)):
            if src.stem.endswith(SKIP_SUFFIX):
                continue
            im = load(src)
            t = src.with_name(src.stem + "-t480.webp")
            f = src.with_name(src.stem + "-f1600.webp")
            save(resized(im, 480), t, "webp", 72)
            save(resized(im, 1600), f, "webp", 80)
            total_in += src.stat().st_size
            total_out += f.stat().st_size
    for h in HEROES:
        src = A / h
        im = load(src)
        widths = [w for w in (640, 1024, 1600) if w < im.width] + [min(im.width, 1600)]
        for w in sorted(set(widths)):
            label = 640 if w <= 640 else 1024 if w <= 1024 else 1600
            for fmt, q in (("webp", 70), ("avif", 50)):
                save(resized(im, w), src.with_name(f"{src.stem}-h{label}.{fmt}"), fmt, q)
    if total_in:
        print(f"gallery originals {total_in // 1024} KB -> lightbox variants {total_out // 1024} KB")


if __name__ == "__main__":
    main()
