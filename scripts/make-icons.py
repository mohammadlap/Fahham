#!/usr/bin/env python3
"""توليد أيقونات الفحام للنقل الجامعي: حافلة على خط طريق متقطع بليون—إدلب، كحلي وأزرق سماوي وكهرماني."""
from PIL import Image, ImageDraw
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
PINE, EMERALD, MINT, SAND, CORAL, WHITE = "#0A1730", "#1D6FE0", "#BAE6FD", "#F8FAFE", "#F59E0B", "#FFFFFF"


def draw(size, maskable=False):
    s = size * 4  # رسم بمقياس أكبر ثم تصغير لحواف ناعمة
    img = Image.new("RGB", (s, s), PINE)
    d = ImageDraw.Draw(img, "RGBA")
    pad = s * (0.20 if maskable else 0.10)
    # هالة كهرمانية
    d.ellipse([s * 0.55, -s * 0.35, s * 1.25, s * 0.35], fill=(56, 189, 248, 80))
    # خط الطريق المتقطع
    import math
    pts = []
    for i in range(101):
        t = i / 100
        x = pad + (s - 2 * pad) * t
        y = s * 0.80 - math.sin(t * math.pi) * s * 0.10
        pts.append((x, y))
    for i in range(0, 100, 6):
        d.line([pts[i], pts[min(i + 3, 100)]], fill=CORAL, width=int(s * 0.022))
    for (x, y), c in [(pts[0], MINT), (pts[-1], CORAL)]:
        r = s * 0.045
        d.ellipse([x - r, y - r, x + r, y + r], fill=c)
        r2 = s * 0.020
        d.ellipse([x - r2, y - r2, x + r2, y + r2], fill=PINE if c == MINT else WHITE)
    # جسم الحافلة
    bx0, by0, bx1, by1 = s * 0.22, s * 0.24, s * 0.78, s * 0.66
    d.rounded_rectangle([bx0, by0, bx1, by1], radius=s * 0.09, fill=SAND)
    d.rounded_rectangle([bx0, by0, bx1, by0 + s * 0.10], radius=s * 0.045, fill=EMERALD)
    # نوافذ
    for i in range(3):
        wx0 = bx0 + s * 0.045 + i * s * 0.165
        d.rounded_rectangle([wx0, by0 + s * 0.145, wx0 + s * 0.125, by0 + s * 0.27],
                            radius=s * 0.025, fill=PINE)
    # أضواء
    for fx in (0.28, 0.72):
        cx, cy, r = s * fx, by1 - s * 0.055, s * 0.032
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CORAL)
    # عجلات
    for fx in (0.32, 0.68):
        cx, cy, r = s * fx, by1 + s * 0.012, s * 0.055
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill="#060D1F")
        r2 = s * 0.024
        d.ellipse([cx - r2, cy - r2, cx + r2, cy + r2], fill=MINT)
    return img.resize((size, size), Image.LANCZOS)


def main():
    out = os.path.join(ROOT, "assets", "icons")
    os.makedirs(out, exist_ok=True)
    draw(192).save(os.path.join(out, "icon-192.png"))
    draw(512).save(os.path.join(out, "icon-512.png"))
    draw(512, maskable=True).save(os.path.join(out, "icon-maskable-512.png"))
    draw(180).save(os.path.join(out, "apple-touch-icon.png"))
    draw(64).save(os.path.join(out, "favicon.png"))
    # أيقونات أندرويد (mipmap) إن وُجد مشروع Capacitor
    densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for name, px in densities.items():
        folder = os.path.join(ROOT, "android/app/src/main/res", f"mipmap-{name}")
        if os.path.isdir(folder):
            draw(px).save(os.path.join(folder, "ic_launcher.png"))
            draw(px).save(os.path.join(folder, "ic_launcher_round.png"))
            draw(px, maskable=True).save(os.path.join(folder, "ic_launcher_foreground.png"))
    print("icons done")


if __name__ == "__main__":
    main()
