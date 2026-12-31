"""Height and mask art for engraving and embroidery, drawn as vector strokes from the motifs on the approved sheets."""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = '/tmp/koa-orn'; os.makedirs(OUT, exist_ok=True)
S = 2  # supersampling


class Art:
    def __init__(s, w, h, bg=0): s.w, s.h = w, h; s.im = Image.new('L', (w * S, h * S), bg); s.d = ImageDraw.Draw(s.im)
    def p(s, pts): return [(x * s.w * S, y * s.h * S) for x, y in pts]
    def line(s, pts, w=8, v=255, mirror=False):
        for q in ([pts, [(1 - x, y) for x, y in pts]] if mirror else [pts]):
            q = s.p(q); s.d.line(q, fill=v, width=int(w * S), joint='curve')
            for x, y in (q[0], q[-1]): r = w * S / 2; s.d.ellipse((x - r, y - r, x + r, y + r), fill=v)
    def poly(s, pts, v=255, mirror=False):
        for q in ([pts, [(1 - x, y) for x, y in pts]] if mirror else [pts]): s.d.polygon(s.p(q), fill=v)
    def ring(s, x, y, r, w=8, v=255):
        x *= s.w * S; y *= s.h * S; r *= S; s.d.ellipse((x - r, y - r, x + r, y + r), outline=v, width=int(w * S))
    def dot(s, x, y, r, v=255): x *= s.w * S; y *= s.h * S; r *= S; s.d.ellipse((x - r, y - r, x + r, y + r), fill=v)
    def save(s, name, blur=1.2):
        im = s.im.resize((s.w, s.h), 3).filter(ImageFilter.GaussianBlur(blur)); f = f'{OUT}/{name}.png'; im.save(f); return f


def crest(a, cx=.5, cy=.5, k=1.0, w=9, v=255, asp=None):
    """The Aderin sigil on the production sheets: a spear rising through two pairs of flame-like barbs."""
    asp = asp or a.w / a.h; T = lambda pts: [(cx + x * k, cy + y * k * asp) for x, y in pts]
    a.poly(T([(0, -.5), (.085, -.33), (.03, -.35), (.03, .2), (0, .5), (-.03, .2), (-.03, -.35), (-.085, -.33)]), v)
    for m in (1, -1):
        a.poly(T([(m * .02, .02), (m * .13, -.10), (m * .10, -.20), (m * .24, -.27), (m * .19, -.14), (m * .27, -.09), (m * .12, .06), (m * .03, .14)]), v)
        a.poly(T([(m * .03, .2), (m * .16, .10), (m * .20, .0), (m * .29, .06), (m * .20, .16), (m * .17, .27), (m * .12, .19), (m * .03, .3)]), v)


def diamond(a, cx, cy, rx, ry, w=8, v=255): a.line([(cx, cy - ry), (cx + rx, cy), (cx, cy + ry), (cx - rx, cy), (cx, cy - ry)], w, v)


def shards(a, seed, n, w=5, box=(.05, .05, .95, .95)):
    """Broken angular engraving, the way the sheets cut lines into bronze."""
    r = random.Random(seed)
    for _ in range(n):
        x, y = r.uniform(box[0], box[2]), r.uniform(box[1], box[3]); p = [(x, y)]; t = r.uniform(0, 6.28)
        for _ in range(r.randint(1, 3)): l = r.uniform(.05, .16); x += math.cos(t) * l; y += math.sin(t) * l * a.w / a.h; p.append((min(.97, max(.03, x)), min(.97, max(.03, y)))); t += r.choice((-1, 1)) * r.uniform(.9, 2.2)
        a.line(p, r.choice((w, w * .6)))


def spiral(a, cx, cy, r, w=8, v=255, turns=3, flip=1):
    """Square meander, the kingdom's fabric motif."""
    pts, x, y, d = [(cx - flip * r, cy + r)], cx - flip * r, cy + r, 0
    step, dirs = r * 2, [(0, -1), (flip, 0), (0, 1), (-flip, 0)]
    for i in range(turns * 4 - 1):
        dx, dy = dirs[i % 4]; x += dx * step; y += dy * step; pts.append((x, y))
        if i % 2: step -= 2 * r / (turns + .3)
    a.line(pts, w, v)


def rune(a, cx, cy, h, kind, w=7):
    asp = a.w / a.h; X = lambda x: cx + x * h; Y = lambda y: cy + y * h * asp; L = lambda *p: a.line([(X(x), Y(y)) for x, y in p], w)
    if kind == 0: L((0, -.5), (0, .5)); L((0, -.45), (.22, -.2), (0, .05), (-.22, -.2), (0, -.45)); L((-.2, .3), (0, .1), (.2, .3))
    if kind == 1: L((-.02, .5), (0, .1), (.2, -.2), (0, -.5), (-.2, -.2), (0, .1)); L((-.1, -.15), (.12, -.3))
    if kind == 2: L((0, -.5), (0, .5)); L((-.24, -.1), (0, .1), (.24, -.35)); L((-.2, .34), (0, .12), (.18, .3))
    if kind == 3: L((-.2, -.4), (.2, -.4), (-.2, .4), (.2, .4)); L((0, -.12), (0, .12))
    if kind == 4: L((-.22, .4), (0, -.4), (.22, .4)); L((-.1, .1), (.1, .1))


def make():
    a = Art(1024, 640)  # pauldron plate: double rim, broken engraving, barbed centre mark
    for m, w in ((22, 12), (62, 5)): a.line([(m / 1024, m / 640), (1 - m / 1024, m / 640), (1 - m / 1024, 1 - m / 640), (m / 1024, 1 - m / 640), (m / 1024, m / 640)], w)
    a.line([(.36, .16), (.47, .30), (.43, .52), (.5, .84), (.57, .52), (.53, .30), (.64, .16)], 11); a.line([(.40, .40), (.5, .56), (.60, .40)], 8); diamond(a, .5, .34, .035, .10, 7)
    for x in (.13, .27): a.line([(x, .14), (x + .09, .44), (x + .02, .86)], 8, mirror=True)
    a.line([(.08, .5), (.2, .62), (.3, .5), (.4, .68)], 6, mirror=True); shards(a, 4, 12); a.save('pauldron')

    a = Art(1024, 512)  # bracer: barbed arches round the arm, dark leather between
    for y in (.03, .97): a.line([(0, y), (1, y)], 14)
    for i in range(3):
        x = i / 3 + 1 / 6
        for m in (1, -1): a.line([(x + m * .115, .08), (x + m * .075, .36), (x + m * .10, .52), (x + m * .045, .74), (x + m * .06, .94)], 11); a.line([(x + m * .012, .16), (x + m * .05, .30), (x + m * .015, .46), (x, .60)], 8)
        a.line([(x, .60), (x, .88)], 8); diamond(a, x, .28, .016, .06, 6); a.line([(x + .125, .3), (x + .165, .42), (x + .205, .3)], 6); a.line([(x + .13, .62), (x + .165, .72), (x + .2, .62)], 6)
    shards(a, 9, 10, 4); a.save('bracer')

    a = Art(1024, 128)  # harness strap: runes in panels between two gold lines
    for y in (.09, .91): a.line([(0, y), (1, y)], 8)
    for i in range(10): rune(a, .05 + i * .1, .5, .066, (0, 3, 4, 2, 1)[i % 5], 8); a.line([(i * .1, .2), (i * .1 + .012, .5), (i * .1, .8)], 5)
    a.save('strap')

    a = Art(1024, 160)  # belt: tooled leather, light engraving
    for y in (.08, .5, .92): a.line([(0, y), (1, y)], 7 if y != .5 else 4)
    shards(a, 2, 26, 5); a.save('belt')

    a = Art(1024, 128)  # collar band
    for y in (.08, .92): a.line([(0, y), (1, y)], 12)
    a.line([(i / 24, .72 if i % 2 else .28) for i in range(25)], 9); a.save('band')

    for name, r0 in (('buckle', 1), ('medallion', 0)):  # four-point star inside a ring
        a = Art(512, 512); a.ring(.5, .5, 250, 26); a.ring(.5, .5, 206, 7); a.ring(.5, .5, 58, 12); a.dot(.5, .5, 30)
        for i in range(8):
            t = i * math.pi / 4; big = i % 2 == 0; r = .40 if big else .28; q = .22 if big else .14
            a.poly([(.5 + r * math.cos(t), .5 + r * math.sin(t)), (.5 + .13 * math.cos(t + q), .5 + .13 * math.sin(t + q)), (.5 + .13 * math.cos(t - q), .5 + .13 * math.sin(t - q))])
        a.save(name)

    # Oathkeeper
    a = Art(256, 2048)  # dark centre panel: framed in gold, runes near the guard
    a.line([(.07, 0), (.07, .80), (.5, .995), (.93, .80), (.93, 0)], 12)
    for i, k in enumerate((0, 1, 2)): rune(a, .5, .075 + i * .052, .30, k, 8)
    shards(a, 5, 26, 3, (.15, .02, .85, .9)); a.save('blade', 1.)
    a = Art(256, 2048)  # the ancestral vein, which glows
    r = random.Random(11); trunk = [(.5, .20), (.5, .30), (.47, .38), (.52, .47), (.44, .56), (.50, .66), (.46, .76), (.52, .86), (.5, .955)]; a.line(trunk, 8)
    for (x, y), m, l in zip(trunk[1:-1], (1, -1, 1, -1, 1, -1, 1), (.09, .07, .10, .08, .09, .06, .05)):
        a.line([(x, y), (x + m * .16, y - l * .35), (x + m * .20, y - l * .75), (x + m * .34, y - l)], 5); a.line([(x + m * .18, y - l * .5), (x + m * .30, y - l * .45), (x + m * .33, y - l * .2)], 3)
        a.line([(x, y + .02), (x - m * .15, y - l * .1), (x - m * .20, y - l * .6)], 4)
    a.save('vein', 1.6)
    a = Art(512, 512); crest(a, .5, .5, .62, asp=1.); a.save('sigil')
    a = Art(512, 512); diamond(a, .5, .5, .42, .42, 30); crest(a, .5, .5, .50, asp=1.); a.save('sigilframe')
    a = Art(512, 512)
    for d in ((.36, .5), (.64, .5), (.5, .36), (.5, .64)): diamond(a, *d, .17, .17, 26)
    a.save('knot')

    a = Art(512, 768)  # shield / breastplate relief
    for m in (.04, .1): a.line([(.5, m), (1 - m, .16 + m * .4), (1 - m, .62), (.5, 1 - m), (m, .62), (m, .16 + m * .4), (.5, m)], 16 if m == .04 else 7)
    diamond(a, .5, .47, .26, .26, 9); crest(a, .5, .47, .36); shards(a, 21, 16, 5, (.12, .14, .88, .86)); a.save('shield')


def cloth(name, w, h, ground, gold, tears, seed, motif=True, border=True, grime=(90, 78, 66)):
    """A torn, embroidered panel with alpha. Drawn at rest; the game simulates how it hangs."""
    r = random.Random(seed); g = np.random.default_rng(seed)
    a = Art(w, h)
    if border:
        a.line([(.05, 0), (.05, .97), (.95, .97), (.95, 0)], 9); a.line([(.1, 0), (.1, .945), (.9, .945), (.9, 0)], 3)
    if motif:
        cx = .5; asp = w / h; rr = .30; diamond(a, cx, .78, rr, rr * asp * 1.45, 9); diamond(a, cx, .78, rr * .84, rr * asp * 1.2, 4); crest(a, cx, .78, .40, asp=asp * 1.35)
        for x in (.2, .8): diamond(a, x, .915, .06, .06 * asp, 5)
        for y in (.44, .53): diamond(a, .72 if y < .5 else .3, y, .07, .10 * asp, 5); a.line([(.72 if y < .5 else .3, y - .05), (.72 if y < .5 else .3, y + .05)], 4)
        if motif == 2: a.line([(.5, .06), (.44, .14), (.55, .2), (.46, .28), (.54, .34), (.5, .42), (.42, .5), (.5, .6), (.58, .5), (.5, .42)], 7)
    m = np.asarray(a.im.resize((w, h), 3), float) / 255
    yy, xx = np.mgrid[0:h, 0:w]
    noise = np.asarray(Image.fromarray((g.random((h // 24, w // 24)) * 255).astype('uint8')).resize((w, h), 3), float) / 255
    fine = np.asarray(Image.fromarray((g.random((h // 5, w // 5)) * 255).astype('uint8')).resize((w, h), 2), float) / 255
    weave = .88 + .12 * (((xx // 2 + yy // 2) % 2) * .6 + g.random((h, w)) * .4)
    folds = .9 + .1 * np.sin(xx / w * 23 + np.sin(yy / h * 5 + seed) * 1.6)
    base = np.array(ground, float)[None, None] * (folds * weave * (.82 + .3 * noise))[..., None]
    wear = np.clip(1.25 - fine * .9 - noise * .5, 0, 1)
    k = (m * wear)[..., None] * .92
    img = base * (1 - k) + np.array(gold, float)[None, None] * (.75 + .5 * fine)[..., None] * k
    dirt = np.clip((yy / h - .62) * 1.7 + (noise - .5) * .7, 0, .72)[..., None]
    img = img * (1 - dirt) + np.array(grime, float)[None, None] * (.55 + .5 * fine)[..., None] * dirt
    al = Image.new('L', (w, h), 255); d = ImageDraw.Draw(al); pts = [(0, h)]; x = 0
    while x < w:
        dep = tears * h * (r.random() ** 2.2) * (1 if r.random() < .4 else .35); pts += [(x, h - 3 - dep * .3), (x + r.uniform(3, 9), h - 4 - dep)]; x += r.uniform(8, 26)
    d.polygon(pts + [(w, h)], fill=0)
    for _ in range(int(tears * 26)):
        x, y, l = r.uniform(.08, .92) * w, r.uniform(.4, .95) * h, r.uniform(.04, .16) * h; d.polygon([(x, y), (x + r.uniform(4, 12), y + l * .5), (x + r.uniform(-6, 6), y + l), (x - r.uniform(2, 7), y + l * .4)], fill=0)
    for side in (0, w):
        y = h * .35
        while y < h: s_ = r.uniform(2, 14) * tears * 4; d.polygon([(side, y), (side + (s_ if side == 0 else -s_), y + 12), (side, y + 26)], fill=0); y += r.uniform(14, 60)
    out = np.dstack([np.clip(img, 0, 255), np.asarray(al.filter(ImageFilter.GaussianBlur(.8)), float)]).astype('uint8')
    return Image.fromarray(out, 'RGBA')


if __name__ == '__main__':
    make()
    import sys
    t = [Image.open(f'{OUT}/{n}.png').convert('RGB').resize((300, 300)) for n in ('pauldron', 'bracer', 'strap', 'buckle', 'sigilframe', 'vein', 'blade', 'shield')]
    c = [cloth('x', 384, 768, (92, 22, 26), (190, 138, 62), .1, 3), cloth('y', 384, 768, (74, 66, 58), (150, 110, 60), .32, 5, False, False)]
    g = Image.new('RGB', (1500, 1220), (60, 70, 90))
    for i, x in enumerate(t): g.paste(x, (i % 5 * 300, i // 5 * 300))
    for i, x in enumerate(c): g.paste(x.resize((300, 600)), (i * 310, 615), x.resize((300, 600)))
    g.save('/tmp/g.png')
