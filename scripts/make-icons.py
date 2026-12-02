"""生成 PWA 图标：蓝底圆角 + 四条时间块。用 Pillow，先画大图再缩小。"""

import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "icons")
os.makedirs(OUT, exist_ok=True)

S = 1024
TOP = (47, 111, 237)
BOTTOM = (107, 156, 255)

# 竖向渐变
grad = Image.new("RGB", (S, S))
px = grad.load()
for y in range(S):
    t = y / (S - 1)
    px_row = (
        round(TOP[0] + (BOTTOM[0] - TOP[0]) * t),
        round(TOP[1] + (BOTTOM[1] - TOP[1]) * t),
        round(TOP[2] + (BOTTOM[2] - TOP[2]) * t),
    )
    for x in range(S):
        px[x, y] = px_row

# 圆角遮罩
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.225), fill=255)

icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
icon.paste(grad, (0, 0), mask)

bars = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(bars)
h = int(S * 0.075)
gap = int(S * 0.085)
widths = [0.58, 0.40, 0.66, 0.30]
alphas = [235, 150, 205, 115]
total = 4 * h + 3 * gap
y = (S - total) // 2
x0 = int(S * 0.20)
for w, a in zip(widths, alphas):
    d.rounded_rectangle(
        [x0, y, x0 + int(S * w), y + h],
        radius=h // 2,
        fill=(255, 255, 255, a),
    )
    y += h + gap

icon = Image.alpha_composite(icon, Image.composite(bars, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))

for size, name in [(512, "icon-512.png"), (192, "icon-192.png"), (180, "apple-touch-icon.png")]:
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print("wrote", name, size)

# Android 打包用的 1024 主图
APP_DIR = os.path.join(HERE, "..", "mobile", "assets")
os.makedirs(APP_DIR, exist_ok=True)
icon.resize((1024, 1024), Image.LANCZOS).save(os.path.join(APP_DIR, "icon.png"), optimize=True)
print("wrote mobile/assets/icon.png 1024")

# Android 自适应图标：满幅渐变当背景，白条单独当前景（系统自己裁形状）
grad.convert("RGBA").save(os.path.join(APP_DIR, "icon-background.png"), optimize=True)

bbox = bars.getbbox()
crop = bars.crop(bbox)
target = int(S * 0.52)
scale = min(target / crop.width, target / crop.height)
scaled = crop.resize((max(1, int(crop.width * scale)), max(1, int(crop.height * scale))), Image.LANCZOS)
fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
fg.alpha_composite(scaled, ((S - scaled.width) // 2, (S - scaled.height) // 2))
fg.save(os.path.join(APP_DIR, "icon-foreground.png"), optimize=True)
print("wrote mobile/assets/icon-background.png + icon-foreground.png")
