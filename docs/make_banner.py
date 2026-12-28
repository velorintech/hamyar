#!/usr/bin/env python3
"""Generate docs/banner.png for the Hamyar README (1600x800)."""
import math
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1600, 800
FA_B = "/usr/share/fonts/truetype/noto/NotoSansArabic-ExtraBold.ttf"
FA_S = "/usr/share/fonts/truetype/noto/NotoSansArabic-SemiBold.ttf"
FA_R = "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf"
EN_B = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
EN_R = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"

# --- background gradient: deep violet -> ink, diagonal ---
top = (43, 16, 85)      # #2b1055
mid = (24, 18, 64)      # #181240
bot = (10, 15, 30)      # #0a0f1e
img = Image.new("RGB", (W, H))
px = img.load()
for y in range(H):
    for x in range(0, W, 4):
        t = (x / W * 0.45 + y / H * 0.55)
        if t < 0.5:
            k = t * 2
            c = tuple(int(top[i] + (mid[i] - top[i]) * k) for i in range(3))
        else:
            k = (t - 0.5) * 2
            c = tuple(int(mid[i] + (bot[i] - mid[i]) * k) for i in range(3))
        for dx in range(4):
            if x + dx < W:
                px[x + dx, y] = c

# --- glow orbs ---
glow = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([-260, -320, 620, 560], fill=(88, 28, 160))
gd.ellipse([1080, 320, 1860, 1100], fill=(14, 80, 140))
gd.ellipse([560, -420, 1240, 260], fill=(40, 30, 120))
glow = glow.filter(ImageFilter.GaussianBlur(160))
img = Image.blend(img, Image.blend(img, glow, 0.85), 0.55)

d = ImageDraw.Draw(img, "RGBA")

# --- dotted grid, fading to the left ---
random.seed(7)
for gy in range(60, H - 40, 46):
    for gx in range(60, W - 40, 46):
        a = int(26 * (gx / W))
        if a > 3:
            d.ellipse([gx, gy, gx + 3, gy + 3], fill=(190, 200, 255, a))

# --- soft rings behind logo (right side, RTL hero) ---
cx, cy = 1245, 330
for r, a in [(300, 26), (238, 40), (178, 60)]:
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(150, 140, 255, a), width=2)

# --- glass card + logo ---
icon = Image.open("docs/icon.png").convert("RGBA").resize((300, 300), Image.LANCZOS)
card = Image.new("RGBA", (380, 380), (0, 0, 0, 0))
cd = ImageDraw.Draw(card)
cd.rounded_rectangle([6, 6, 374, 374], radius=84, fill=(255, 255, 255, 22),
                     outline=(255, 255, 255, 70), width=2)
card.alpha_composite(icon, (40, 40))
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([cx - 190, cy - 168, cx + 190, cy + 212], radius=84, fill=(0, 0, 0, 150))
img.paste(Image.alpha_composite(img.convert("RGBA"),
                                shadow.filter(ImageFilter.GaussianBlur(36))).convert("RGB"), (0, 0))
img.paste(card, (cx - 190, cy - 190), card)
d = ImageDraw.Draw(img, "RGBA")

def fa(text, font_path, size, xy, fill, anchor="ra"):
    f = ImageFont.truetype(font_path, size)
    d.text(xy, text, font=f, fill=fill, anchor=anchor, direction="rtl", language="fa")
    return f

def en(text, font_path, size, xy, fill, anchor="la"):
    f = ImageFont.truetype(font_path, size)
    d.text(xy, text, font=f, fill=fill, anchor=anchor)
    return f

RX = 970  # right edge of text block
# eyebrow
fa("افزونه‌ی مرورگر ولورین", FA_S, 34, (RX, 138), (165, 180, 252, 255))
# title
fa("همیار", FA_B, 168, (RX + 6, 172), (255, 255, 255, 255))
# subtitle
fa("مرکز فرمان مرورگر", FA_B, 60, (RX, 408), (125, 211, 252, 255))
# tagline
fa("تب جدید فارسی با محیط کاری، بوکمارک و مرکز تب‌ها", FA_R, 36, (RX, 500), (203, 213, 225, 255))
fa("بدون حساب، بدون ردیابی، بدون اشتراک پولی", FA_R, 36, (RX, 554), (148, 163, 184, 255))

# --- pills (right-aligned row) ---
pills = ["تقویم شمسی", "محیط کاری", "مرکز تب‌ها", "ابزار سایت"]
f_pill = ImageFont.truetype(FA_S, 31)
x = RX
for p in pills:
    tw = d.textlength(p, font=f_pill, direction="rtl", language="fa")
    w = int(tw) + 44
    d.rounded_rectangle([x - w, 630, x, 686], radius=28,
                        fill=(255, 255, 255, 18), outline=(255, 255, 255, 55), width=1)
    d.text((x - 22, 640), p, font=f_pill, fill=(226, 232, 240, 255),
           anchor="ra", direction="rtl", language="fa")
    x -= w + 16

# --- version + platforms, bottom-left ---
en("v2.3.0", EN_B, 36, (70, 700), (125, 211, 252, 255))
en("Chromium  ·  Firefox", EN_R, 30, (70, 742), (148, 163, 184, 255))
en("HAMYAR", EN_B, 30, (W - 70, 742), (100, 116, 139, 255), anchor="ra")

img.save("docs/banner.png", optimize=True)
print("saved docs/banner.png", img.size)
