"""Build small, sharp thumbnails of the research paper preview pages.

The research folder shows each page at 56-128 CSS px. If the browser shrinks
the 1408 px master that far in one step, the page text turns soft. Build the
exact widths the layout needs from the master with a high-quality filter, and
let the HTML `srcset` pick one near the screen's device pixels (~1:1).
"""
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "images" / "paper-previews"
PAPERS = ["thesis", "hypergraph", "glossing", "heart-ai"]
WIDTHS = [96, 112, 128, 160, 192, 224, 256, 320]


def main():
    for name in PAPERS:
        master = Image.open(SRC / f"{name}.png").convert("L")
        aspect = master.height / master.width
        for w in WIDTHS:
            h = round(w * aspect)
            img = master.resize((w, h), Image.LANCZOS)
            # Small radius unsharp mask: keeps the tiny serif text crisp
            # without visible halos.
            img = img.filter(ImageFilter.UnsharpMask(radius=0.5, percent=45, threshold=2))
            out = SRC / f"{name}-{w}.png"
            img.save(out, optimize=True)
            print(out.relative_to(ROOT), img.size, out.stat().st_size)


if __name__ == "__main__":
    main()
