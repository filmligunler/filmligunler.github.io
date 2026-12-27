"""Uygulama ikonlarını üretir: python tools/make_icons.py (Pillow gerekir)"""
from math import cos, sin, pi
from pathlib import Path
from PIL import Image, ImageDraw
N = 1024
im = Image.new("RGB", (N, N)); d = ImageDraw.Draw(im)
for x in range(N):  # perde kıvrımları
    t = (1 + cos(2 * pi * x / (N / 6))) / 2
    d.line([(x, 0), (x, N)], fill=tuple(round(a + (b - a) * t) for a, b in zip((112, 10, 33), (190, 26, 58))))
d.rounded_rectangle((200, 322, 824, 702), 44, fill=(255, 196, 46))  # bilet
for x in (200, 824):
    r = 52
    for y in range(512 - r, 512 + r):  # kenar oyukları: arkadaki perde görünsün
        w = int((r * r - (y - 512) ** 2) ** .5)
        for px in range(x - w, x + w):
            im.putpixel((px, y), im.getpixel((px, 10)))
pts = [(512 + (138 if i % 2 == 0 else 60) * sin(i * pi / 5), 520 - (138 if i % 2 == 0 else 60) * cos(i * pi / 5)) for i in range(10)]
d.polygon(pts, fill=(122, 11, 36))
out = Path(__file__).parent.parent / "icons"
for name, s in (("icon-512", 512), ("icon-192", 192), ("apple-touch-icon", 180)):
    im.resize((s, s), Image.LANCZOS).save(out / f"{name}.png")
