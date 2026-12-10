"""
Generates the native app icons and splash screens (Android + iOS) in the Neon style.
Overwrites every icon/splash PNG that Capacitor created, keeping each file's size.
Usage: python scripts/gen-native-assets.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

BG = (7, 7, 13)
CYAN = (46, 230, 255)
MAGENTA = (255, 61, 190)
ROOT = Path(__file__).resolve().parent.parent

# The glyph: a single stroke of light on a 4x4 grid (cyan, then magenta after a filter),
# ending on a white point of light. Coordinates in grid units.
STROKE_A = [(0.6, 1.0), (2.2, 1.0), (2.2, 2.0)]
STROKE_B = [(2.2, 2.0), (2.2, 3.0), (3.4, 3.0)]
HEAD = (3.4, 3.0)


def glyph(size: int, scale: float, bg: bool) -> Image.Image:
    """Neon glyph centred in a square image. `scale` = glyph width / image width."""
    S = size * 4  # supersample
    img = Image.new("RGBA", (S, S), BG + (255,) if bg else (0, 0, 0, 0))
    unit = S * scale / 2.8
    ox = S / 2 - 2.0 * unit
    oy = S / 2 - 2.0 * unit
    pts = lambda seq: [(ox + x * unit, oy + y * unit) for x, y in seq]
    w = max(2, int(unit * 0.16))

    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    for seq, col in ((STROKE_A, CYAN), (STROKE_B, MAGENTA)):
        g.line(pts(seq), fill=col + (255,), width=w * 4, joint="curve")
    glow = glow.filter(ImageFilter.GaussianBlur(w * 1.6))
    img = Image.alpha_composite(img, glow)

    d = ImageDraw.Draw(img)
    for seq, col in ((STROKE_A, CYAN), (STROKE_B, MAGENTA)):
        p = pts(seq)
        d.line(p, fill=col + (255,), width=w, joint="curve")
        for x, y in (p[0], p[-1]):
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=col + (255,))
        d.line(p, fill=(255, 255, 255, 230), width=max(1, w // 3), joint="curve")
    hx, hy = pts([HEAD])[0]
    halo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse([hx - w * 3, hy - w * 3, hx + w * 3, hy + w * 3], fill=MAGENTA + (200,))
    img = Image.alpha_composite(img, halo.filter(ImageFilter.GaussianBlur(w * 1.5)))
    ImageDraw.Draw(img).ellipse([hx - w * 1.1, hy - w * 1.1, hx + w * 1.1, hy + w * 1.1], fill=(255, 255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)


def cover(path: Path, w: int, h: int, scale_of_min: float) -> None:
    """Splash: dark background with a small centred glyph."""
    m = min(w, h)
    g = glyph(int(m * 0.9), scale_of_min / 0.9, bg=False)
    img = Image.new("RGBA", (w, h), BG + (255,))
    img.alpha_composite(g, ((w - g.width) // 2, (h - g.height) // 2))
    img.convert("RGB").save(path)


def main() -> None:
    res = ROOT / "android/app/src/main/res"
    n = 0
    for f in res.rglob("*.png"):
        w, h = Image.open(f).size
        if f.name.startswith("splash"):
            cover(f, w, h, 0.28)
        elif f.name == "ic_launcher_foreground.png":
            glyph(w, 0.42, bg=False).save(f)  # adaptive icon: keep inside the 66% safe zone
        elif f.name.startswith("ic_launcher"):
            icon = glyph(w, 0.62, bg=True)
            if "round" in f.name:
                mask = Image.new("L", (w, w), 0)
                ImageDraw.Draw(mask).ellipse([0, 0, w - 1, w - 1], fill=255)
                icon.putalpha(mask)
            icon.save(f)
        else:
            continue
        n += 1
    bgxml = res / "values/ic_launcher_background.xml"
    bgxml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#07070D</color>\n</resources>\n',
        encoding="utf-8",
    )

    xc = ROOT / "ios/App/App/Assets.xcassets"
    for f in (xc / "AppIcon.appiconset").glob("*.png"):
        w, _ = Image.open(f).size
        glyph(w, 0.62, bg=True).convert("RGB").save(f)  # iOS icons: no alpha
        n += 1
    for f in (xc / "Splash.imageset").glob("*.png"):
        w, h = Image.open(f).size
        cover(f, w, h, 0.16)
        n += 1
    preview = ROOT / "public/icon-512.png"
    glyph(512, 0.62, bg=True).save(preview)
    print(f"{n} native images written, plus {preview.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
