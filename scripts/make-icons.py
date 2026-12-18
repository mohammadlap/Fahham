#!/usr/bin/env python3
"""أيقونات الفحام: شعار الباص بقبعة التخرج الذهبي على زمردي عميق (هوية مرجعية)."""
from PIL import Image, ImageDraw
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
FOREST = (9, 58, 39)
MID = (24, 111, 78)
LOGO = Image.open(os.path.join(ROOT, "assets", "logo-gold.png")).convert("RGBA")


def gradient(w, h, top=FOREST, bottom=MID):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(h - 1, 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return img


def draw(size, maskable=False):
    img = gradient(size, size).convert("RGBA")
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([size * 0.55, -size * 0.45, size * 1.3, size * 0.3], fill=(212, 175, 55, 42))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img, "RGBA")
    d.arc([-size * 0.3, size * 0.72, size * 1.3, size * 1.45], start=200, end=340,
          fill=(212, 175, 55, 220), width=max(2, int(size * 0.018)))
    frac = 0.62 if maskable else 0.76
    lw = int(size * frac)
    lh = int(LOGO.height * lw / LOGO.width)
    logo = LOGO.resize((lw, lh), Image.LANCZOS)
    img.alpha_composite(logo, ((size - lw) // 2, (size - lh) // 2 - int(size * 0.02)))
    return img.convert("RGB")


def splash(w, h):
    img = gradient(w, h).convert("RGBA")
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([w * 0.5, -h * 0.35, w * 1.35, h * 0.25], fill=(212, 175, 55, 36))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img, "RGBA")
    lw = int(min(w, h) * 0.52)
    lh = int(LOGO.height * lw / LOGO.width)
    logo = LOGO.resize((lw, lh), Image.LANCZOS)
    img.alpha_composite(logo, ((w - lw) // 2, (h - lh) // 2))
    y = (h + lh) // 2 + int(min(w, h) * 0.06)
    d.line([(w * 0.32, y), (w * 0.68, y)], fill=(212, 175, 55, 255), width=max(2, int(min(w, h) * 0.008)))
    return img.convert("RGB")


def main():
    out = os.path.join(ROOT, "assets", "icons")
    os.makedirs(out, exist_ok=True)
    draw(192).save(os.path.join(out, "icon-192.png"))
    draw(512).save(os.path.join(out, "icon-512.png"))
    draw(512, maskable=True).save(os.path.join(out, "icon-maskable-512.png"))
    draw(180).save(os.path.join(out, "apple-touch-icon.png"))
    draw(64).save(os.path.join(out, "favicon.png"))
    densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for name, px in densities.items():
        folder = os.path.join(ROOT, "android/app/src/main/res", f"mipmap-{name}")
        if os.path.isdir(folder):
            draw(px).save(os.path.join(folder, "ic_launcher.png"))
            draw(px).save(os.path.join(folder, "ic_launcher_round.png"))
            draw(px, maskable=True).save(os.path.join(folder, "ic_launcher_foreground.png"))
    res = os.path.join(ROOT, "android/app/src/main/res")
    for folder in os.listdir(res):
        path = os.path.join(res, folder, "splash.png")
        if os.path.isfile(path):
            with Image.open(path) as old:
                w, h = old.size
            splash(w, h).save(path)
    print("icons done")


if __name__ == "__main__":
    main()
