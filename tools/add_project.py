"""Add a new project's photos to a page gallery (idempotent).

  python tools/add_project.py <source_dir> <assets_subdir> <page/index.html> <picks.json>

picks.json: [{"src": "20261112_123730.jpg", "key": "123730", "cap": "Λεζάντα"}, ...] in gallery order.
For each pick it writes <assets_subdir>/<key>-{640,1024,1600}.webp (EXIF-rotated, never upscaled) and puts the
project at the top of the page's window.AGGLO_EXTRA (badge «ΝΕΟ»), replacing an earlier run of the same project.
gallery.js derives the thumbnail (-640) and lightbox (-1600) from the -1024 url.
"""
import json
import re
import sys
from pathlib import Path
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None  # phone originals are ~108 MP
ROOT = Path(__file__).resolve().parent.parent


def variants(src: Path, out_dir: Path, key: str) -> None:
    im = Image.open(src)
    im.draft("RGB", (1600, 1600))  # fast JPEG downscale on load (keeps >= 1600 px)
    im = ImageOps.exif_transpose(im).convert("RGB")
    for w, q in ((640, 74), (1024, 78), (1600, 80)):
        out = out_dir / f"{key}-{w}.webp"
        if out.exists():
            continue
        r = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(out, "WEBP", quality=q, method=6)
        print(f"  {out.relative_to(ROOT)}  {r.size[0]}x{r.size[1]}  {out.stat().st_size // 1024} KB")


def main() -> None:
    src_dir, sub, page, picks_file = Path(sys.argv[1]), sys.argv[2].strip("/"), ROOT / sys.argv[3], Path(sys.argv[4])
    picks = json.loads(picks_file.read_text(encoding="utf-8"))
    out_dir = ROOT / sub
    out_dir.mkdir(parents=True, exist_ok=True)
    for p in picks:
        variants(src_dir / p["src"], out_dir, p["key"])

    html = page.read_text(encoding="utf-8")
    m = re.search(r"(window\.AGGLO_EXTRA\s*=\s*)(\[.*?\])(;)", html)
    extra = json.loads(m.group(2)) if m else []
    prefix = f"/{sub}/"
    extra = [e for e in extra if not e["u"].startswith(prefix)]  # drop a previous run of this project
    new = [{"u": f"/{sub}/{p['key']}-1024.webp", "cap": p["cap"]} for p in picks]
    block = json.dumps(new + extra, ensure_ascii=False)
    if m:
        html = html[:m.start(2)] + block + html[m.end(2):]
    else:
        html = html.replace("window.AGGLO_ORDER", f"window.AGGLO_EXTRA = {block};\n  window.AGGLO_ORDER", 1)
    page.write_text(html, encoding="utf-8", newline="\r\n")
    print(f"{page.relative_to(ROOT)}: {len(new)} new + {len(extra)} existing «ΝΕΟ» items")


if __name__ == "__main__":
    main()
