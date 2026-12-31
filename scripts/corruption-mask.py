"""Finds the painted ember fractures in an Ashbound texture and writes them alone as an emission map.
corruption-mask.py <base colour image> <eye triangles.json or -> <out.png> <size>
Only hot, saturated red is kept. The royal cloth is red too but far darker, so it stays cloth. Eyes are kept at full strength, fractures lower.
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter as F
src, tris, out, size = sys.argv[1:5]
im = Image.open(src).convert('RGB'); W, H = im.size; a = np.asarray(im, np.float32) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
hot = np.clip((r - .5) / .28, 0, 1) * np.clip((r - np.maximum(g, b) - .3) / .22, 0, 1)
# Gold trim is bright red-and-green; the light heart of a fracture is orange. Blue tells them apart.
hot = np.maximum(hot, np.clip((r - .85) / .12, 0, 1) * np.clip((r - b - .55) / .2, 0, 1) * np.clip((r - g - .22) / .15, 0, 1))
eyes = np.zeros((H, W), np.float32)
if tris != '-':
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for t in json.load(open(tris)): d.polygon([(u * W, v * H) for u, v in t], fill=255)
    eyes = np.asarray(m.filter(F.MaxFilter(3)), np.float32) / 255
k = hot * (.5 + .5 * eyes)
k = np.asarray(Image.fromarray((k * 255).astype(np.uint8)).filter(F.GaussianBlur(1)), np.float32) / 255
e = np.stack([k, k * (.12 + .3 * g), k * .05], -1)
Image.fromarray((np.clip(e, 0, 1) * 255).astype(np.uint8)).resize((int(size),) * 2, Image.LANCZOS).save(out)
print(f'{(k > .12).mean() * 100:.2f}% of the texture glows')
