#!/usr/bin/env python3
"""Regenerate every favicon / app icon from the SVG sources.

Sources (edit these, not the PNGs):
  public/favicon.svg              rounded tile, full detail (32 px and up)
  public/icons/icon-small.svg     simplified mark for 16 px
  public/icons/icon-fullbleed.svg square background, mark inside safe zone
                                  (maskable and Apple touch icons)

Requires: rsvg-convert (librsvg) and ImageMagick (`convert`) for the .ico.
Run from the frontend/ directory:  python3 scripts/generate-icons.py
"""

from pathlib import Path
import subprocess

FRONTEND = Path(__file__).resolve().parent.parent
PUBLIC = FRONTEND / "public"
ICONS = PUBLIC / "icons"

MASTER = PUBLIC / "favicon.svg"
SMALL = ICONS / "icon-small.svg"
FULLBLEED = ICONS / "icon-fullbleed.svg"


def render(source: Path, size: int, target: Path) -> None:
    subprocess.run(
        ["rsvg-convert", "-w", str(size), "-h", str(size), str(source), "-o", str(target)],
        check=True,
    )
    print(f"  {target.relative_to(PUBLIC)}  ({size}x{size})")


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)

    print("Rendering PNG icons:")
    for size in (32, 48):
        render(MASTER, size, ICONS / f"icon-{size}.png")
    for size in (192, 512):
        render(MASTER, size, ICONS / f"icon-{size}.png")
    render(SMALL, 16, ICONS / "icon-16.png")
    for size in (192, 512):
        render(FULLBLEED, size, ICONS / f"icon-maskable-{size}.png")
    render(FULLBLEED, 180, ICONS / "apple-touch-icon.png")

    print("Building favicon.ico:")
    subprocess.run(
        [
            "convert",
            str(ICONS / "icon-16.png"),
            str(ICONS / "icon-32.png"),
            str(ICONS / "icon-48.png"),
            str(PUBLIC / "favicon.ico"),
        ],
        check=True,
    )
    print("  favicon.ico  (16, 32, 48)")


if __name__ == "__main__":
    main()
