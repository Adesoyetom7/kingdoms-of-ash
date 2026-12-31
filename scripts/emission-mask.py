"""Finds the golden engravings in Oathkeeper's own colour texture and writes them alone as an emission map.
emission-mask.py <base colour image> <blade triangles.json> <out.png>
Only thin, bright, golden lines on the blade's dark panel and on the two guard emblems are kept. Steel, grip and gold fittings stay unlit.
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter as F

src, tris, out = sys.argv[1:4]
im = Image.open(src).convert('RGB'); W, H = im.size; a = np.asarray(im, np.float32) / 255
geo = json.load(open(tris))
def region(ts):
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for t in ts: d.polygon([(u * W, v * H) for u, v in t], fill=255)
    return np.asarray(m.filter(F.MinFilter(7)), np.float32) / 255
half = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BILINEAR)
full = lambda i: np.asarray(i.resize((W, H), Image.BILINEAR), np.float32) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]; lum = a @ np.array([.3, .59, .11], np.float32)
gold = np.clip((r - b - .16) / .2, 0, 1) * np.clip((r - .42) / .25, 0, 1)
small = half(lum)
hat = full(small) - full(small.filter(F.MinFilter(17)).filter(F.MaxFilter(17)))
thin = np.clip((hat - .1) / .22, 0, 1)
# The panel is the dark ground the lines are cut into. A line counts only with that ground on both sides.
dark = full(small.point(lambda v: 255 if v < 77 else 0).filter(F.BoxBlur(12)))
ground = np.clip((dark - .3) / .25, 0, 1)
blade = region(geo['blade'])
guard = region(geo['emblem'])
# The glowing veins are painted so bright that colour alone gives them away.
hot = np.clip((r - .74) / .18, 0, 1) * np.clip((r - b - .2) / .2, 0, 1)
m = np.maximum(gold * thin * ground, hot * blade) * (blade + guard * .6)
m = np.asarray(Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(F.GaussianBlur(1.1)), np.float32) / 255; m = np.clip(m * 1.15, 0, 1)
e = a / np.maximum(a.max(-1, keepdims=True), .3) * np.array([1, .86, .6], np.float32) * m[..., None]
Image.fromarray((np.clip(e, 0, 1) * 255).astype(np.uint8)).save(out)
print(f'{(m > .2).mean() * 100:.2f}% of the texture glows')
