"""What each person wears. Read this next to the approved sheets: every block is one item on them."""
import math
import numpy as np
from forge import *

cos, sin, pi = math.cos, math.sin, math.pi
ARM = lambda s: [f'armUp{s}', f'arm{s}', f'fore{s}', f'foreTw{s}']
LEG = lambda s: [f'legUp{s}', f'leg{s}', f'shin{s}']
TORSO = ['hips', 'spine', 'chest', 'clavL', 'clavR']
side = lambda s: 1 if s == 'L' else -1
rng = np.random.default_rng(7)


def folds(amp, k=5, tw=2.5, seed=0): return lambda a, t: amp * (np.sin(a * k + t * tw * 3 + seed) * .5 + np.sin(a * (k + 3) - t * tw * 7 + seed * 2) * .3 + np.sin(t * 17 + np.sin(a * 2 + seed) * 2) * .45)


def dome(b, s, a0, a1, q0, q1, off, mat, th=.006, nu=21, nv=9, w=.55, scale=1.7, cut=.0, flare=.0, bones=None):
    """A plate hammered over the shoulder. a runs from the neck side outward, q from back to front."""
    x = side(s); c = b.J[f'armUp{s}'] + V(-x * .02, -.012, -.006); bv = b.bvh(bones or [f'armUp{s}', f'arm{s}', f'clav{s}', 'chest'], .2); P = np.zeros((nu, nv, 3)); R = np.zeros((nu, nv)); D = np.zeros((nu, nv, 3))
    for i, u in enumerate(np.linspace(-1, 1, nu)):
        for j, t in enumerate(np.linspace(0, 1, nv)):
            q = (q0 + (q1 - q0) * (u + 1) / 2) * (1 - .10 * t); a = a0 + (a1 - a0) * t * (1 - cut * abs(u) ** 2.2); D[i, j] = V(x * sin(a) * cos(q), cos(a) * cos(q), sin(q)); h = bv.ray_cast(Vector(c + D[i, j] * .3), Vector(-D[i, j]), .3); R[i, j] = min(.135, .3 - h[3]) if h[0] else .1
    R = np.maximum(smooth(R, 10, False), .085); t = np.linspace(0, 1, nv)[None]
    P = c + D * (R + off + flare * t ** 2.5)[..., None]; P = P if x > 0 else P[::-1]
    W = np.zeros(len(b.names)); W[b.ix[f'clav{s}']] = w; W[b.ix[f'armUp{s}']] = 1 - w; g = grid(P, mat, None, False, th, scale); g.w = np.tile(W, (len(g.v), 1)); return g, P, W


def rim(P, W, mat, r=.0055, lift=.002, edges='uv', c=None):
    out = []; N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
    path = []; path += list(P[:, -1] + N[:, -1] * lift); 
    if 'v' in edges: path = list(P[0] + N[0] * lift)[:-1] + path[:-1] + list((P[-1] + N[-1] * lift)[::-1])
    t = tube(path, r, mat, 6, scale=.7, flat=.75); t.w = np.tile(W, (len(t.v), 1)); return t


def feathers(b, s, a0, L, n, mat, off, seed, w=.25, q=1.0):
    """Torn strips of old leather hanging under a plate."""
    out = []; r = np.random.default_rng(seed)
    for k in range(n):
        u = (k + .5) / n * 2 - 1; g, P, W = dome(b, s, a0, a0 + L * r.uniform(.75, 1.1) * (1 - .25 * u * u), (u - 1.25 / n) * q, (u + 1.25 / n) * q, off + .003 * (k % 2), mat, .003, 5, 6, w, 1.1, 0, .022); v = P.copy(); tip = np.array([.6, 0, .35, .05, .5])[r.permutation(5)]
        v[:, -1] = v[:, -1] * (1 - tip[:, None] * .8) + v[:, -2] * tip[:, None] * .8; g = grid(v, mat, None, False, .003, 1.1); g.w = np.tile(W, (len(g.v), 1)); out.append(g)
    return out


def bracer(b, s, mats=('bracer', 'trim'), t0=.1, t1=.86, off=.012, flare=.012):
    A, B = b.J[f'fore{s}'], b.J[f'hand{s}']; bv = b.bvh([f'fore{s}', f'foreTw{s}', f'arm{s}'], .3); h = V(side(s) * .6, .2, 1); bone = f'foreTw{s}'
    out = [wrap(bv, A, B, h, mats[0], lambda a, t: off + flare * (1 - t) ** 3 + .003 * t, t0, t1, 26, 10, .005, None, 6, bone, scale=1.8)]
    for t, e in ((t0, flare), (t1, .003), (t0 + (t1 - t0) * .22, .003)): out.append(wrap(bv, A, B, h, mats[1], off + e + .003, t - .018, t + .018, 26, 4, .006, lambda a, q: .003 * np.sin(q * pi), 6, bone, scale=.8))
    return out


def boot(b, s, mat='boot', sole='sole', band='bootband', cord='bootstrap', top=.455, toe=True):
    """A tall wrapped boot: lofted foot with sole and heel, slouched ankle, engraved cuff and crossing straps."""
    out = []; F, T = b.J[f'foot{s}'], b.J[f'toe{s}']; ids = [i for f in b.part([f'foot{s}', f'toe{s}'], .3) for i, _ in f]; fl = b.v[ids]
    d = unit((b.tail[f'toe{s}'] - F) * V(1, 0, 1)); r = V(d[2], 0, -d[0]); z = fl @ d; x = fl @ r; y = fl[:, 1]; z0, z1 = z.min() - .012, z.max() + .016; n = 20; S = np.linspace(0, 1, n); C = []
    for k in S:
        zz = z0 + (z1 - z0) * k; m = np.abs(z - np.clip(zz, z.min() + .02, z.max() - .025)) < .02; C.append([(x[m].max() + x[m].min()) / 2, (x[m].max() - x[m].min()) / 2 + .010, min(y[m].max(), .105) + .012])
    C = np.array(C)
    for _ in range(4): q = np.pad(C, ((1, 1), (0, 0)), 'edge'); C = C * .5 + (q[:-2] + q[2:]) * .25
    end = lambda k: min(1, math.sqrt(max(0, 1 - max(0, (k - .86) / .14) ** 2.4))) * min(1, math.sqrt(max(0, 1 - max(0, (.12 - k) / .12) ** 2.4)))
    A = np.linspace(0, 2 * pi, 25); P = np.zeros((25, n, 3)); base = .024
    for j, k in enumerate(S):
        cx, hw, ht = C[j]; e = max(.02, end(k)); zz = z0 + (z1 - z0) * k
        for i, a in enumerate(A): ca, sa = cos(a), sin(a); X = np.sign(sa) * abs(sa) ** .72 * hw * e; Yh = base + (ht - base) * (.42 + .58 * np.sign(ca) * abs(ca) ** .85 if ca > 0 else .42 * (1 - abs(ca) ** .6)) * (.55 + .45 * e); P[i, j] = r * (cx + X) + d * zz + V(0, Yh, 0)
    w = [f'foot{s}', f'toe{s}']; g = grid(P[::-1], mat, w, True, 0, 1.5); g.v[:, 1] += .0025 * np.sin(g.v @ d * 190) * np.exp(-((g.v @ d - T @ d + .03) / .035) ** 2) * (g.v[:, 1] > .05); out.append(g)
    ol = []  # sole follows the same outline
    for a in np.linspace(0, 2 * pi, 41):
        k = .5 - .5 * cos(a); j = k * (n - 1); hw = np.interp(j, range(n), C[:, 1]) * max(.0, end(k)); cx = np.interp(j, range(n), C[:, 0]); ol.append(r * (cx + (1 if a < pi else -1) * (hw + .004)) + d * (z0 - .004 + (z1 - z0 + .008) * k))
    ol = np.array(ol); ol[-1] = ol[0]; cen = ol[:-1].mean(0); SO = np.array([[cen * .0 + p * (1 - q) + cen * q + V(0, h, 0) for h, q in ((.026, .10), (.027, .0), (.014, -.01), (.0, .0), (.0, .5), (.0, .99))] for p in ol]); out.append(grid(SO, sole, w, True, 0, .6))
    A_, B_ = b.J[f'shin{s}'], F; bv = b.bvh([f'shin{s}', f'foot{s}'], .3); L = lambda y_: (A_[1] - y_) / (A_[1] - B_[1]); ws = [f'shin{s}', f'foot{s}']; h0 = V(d[0], 0, d[2])
    slouch = lambda a, t: .0045 * np.exp(-((t - .86) / .13) ** 2) * (1 + np.sin(t * 95 + 1.4 * np.sin(a))) + .0022 * np.sin(t * 34 + 2 * np.sin(a + 1)) + .005 * np.exp(-((t - 1.) / .10) ** 2)
    out.append(wrap(bv, A_, B_, h0, mat, .013, L(top - .005), L(.094), 30, 34, 0, slouch, 5, ws, scale=1.5))
    out.append(wrap(bv, A_, B_, h0, band, lambda a, t: .024 + .004 * np.sin(t * pi) + .004 * (1 - t), L(top + .022), L(top - .055), 32, 6, .006, None, 6, f'shin{s}', scale=1.6))
    for e in (top + .02, top - .053): out.append(wrap(bv, A_, B_, h0, 'trimd', .029, L(e + .006), L(e - .006), 32, 3, .005, None, 6, f'shin{s}', scale=.6))
    def cross(y0, y1, turns, dr, ph, wd, off, m, bn):
        q, sd = [], []
        for k in np.linspace(0, 1, int(30 * abs(turns)) + 12):
            t = L(y0 + (y1 - y0) * k); a = ph + dr * k * 2 * pi * turns; c = A_ + (B_ - A_) * t; X_, Y_, Z_ = frame(B_ - A_, h0); dd = Y_ * cos(a) + X_ * sin(a); h = bv.ray_cast(Vector(c + dd * .3), Vector(-dd), .3); q.append(c + dd * ((.3 - h[3] if h[0] else .05) + off + .012 * np.exp(-((t - 1.) / .10) ** 2)))
        q = np.array(q); q[1:-1] = q[1:-1] * .4 + (q[:-2] + q[2:]) * .3; T_ = unit(np.gradient(q, axis=0)); up = unit(A_ - B_); sd = unit(up - T_ * (T_ @ up)[:, None]); q, sd = (q, sd) if dr > 0 else (q[::-1], sd[::-1]); return ribbon(q, sd, wd, m, .0042, bn, scale=1.3)
    for dr in (1, -1): out.append(cross(top - .06, .15, 1.5, dr, 0, .036, .019, cord, f'shin{s}')); out.append(cross(top + .02, top - .05, .5, dr, .0, .016, .035, cord, f'shin{s}'))
    out.append(cross(.155, .125, 1.02, 1, pi, .03, .025, cord, ws))
    j0, j1 = 11, 15  # straps over the instep and a toe guard
    for j, wd in ((j0, .026), (j1, .022)):
        half = [i for i in range(25) if cos(A[i]) > -.25 ]; q = np.array([P[i, j] for i in sorted(half, key=lambda i: (A[i] + pi) % (2 * pi))]); q = q + unit(q - (q.mean(0) - V(0, .02, 0))) * .004; out.append(ribbon(q, np.tile(d, (len(q), 1)), wd, cord, .005, w, scale=1.1))
    return out


def trousers(b, mat='trouser', bag=.035, cuff=.44, tight=.0, fold=.0065):
    out = []
    for s in 'LR':
        A, B = b.J[f'legUp{s}'] + V(0, .05, 0), b.J[f'shin{s}'] + V(0, -.088, 0); bv = b.bvh([*LEG(s), 'hips'], .15); T = lambda y: (A[1] - y) / (A[1] - B[1])
        loose = lambda a, t: bag * np.exp(-((t - .85) / .11) ** 2) * (.75 + .25 * np.cos(a)) + bag * .45 * np.sin(np.clip(t * 1.1, 0, 1) * pi) + folds(fold, 4, 3, side(s))(a, t) * np.clip(t * 5, 0, 1); lo_ = loose; loose = lambda a, t: lo_(a, t) * np.clip((1 - t) / .10, 0, 1) - .004 * np.clip((t - .9) / .1, 0, 1)
        out.append(wrap(bv, A, B, V(0, 0, 1), mat, .012, T(1.0), 1, 34, 32, 0, loose, 5, ['hips', f'legUp{s}', f'leg{s}', f'shin{s}'], scale=.9, far=.24))
    out.append(shell(b, ['hips', 'legUpL', 'legUpR'], mat, .016, .3, lambda p: p[1] < 1.1 and p[1] > .78, scale=.8))
    return out


def girdle(b, mats=('belt', 'trim'), y=1.045, h=.075, off=.026, tilt=0.):
    bv = b.bvh(TORSO + ['legUpL', 'legUpR'], .3); A, B = V(0, y + h / 2, .0), V(0, y - h / 2, .0)
    return [wrap(bv, A, B, V(0, 0, 1), mats[0], off, 0, 1, 48, 5, .007, lambda a, t: .004 * np.sin(t * pi), 8, ['hips', 'spine'], scale=1.8)] + [wrap(bv, A, B, V(0, 0, 1), mats[1], off + .003, t - .07, t + .07, 48, 3, .005, None, 8, ['hips', 'spine'], scale=.7) for t in (.07, .93)]


def front(b, y, x=0., bones=TORSO):
    h = b.bvh(bones, .3).ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)), 1.); return V(*h[0]), V(*h[1])


def cowl(b, mat='scarf', loops=4, r=.118, y=1.515, fat=.026, drop=.06):
    """The maroon scarf: heavy folds that sit low in front and high behind the neck."""
    out = []
    for l in range(loops):
        k = l / max(1, loops - 1); P = []
        for a in np.linspace(0, 2 * pi, 49):
            f = cos(a); rr = r + .030 * k + .006 * sin(a * 3 + l * 2); P.append(V(sin(a) * rr * 1.02, y - .030 * k - drop * (.35 + .8 * k) * max(0, f) ** 1.6 + .022 * max(0, -f) + .005 * sin(a * 5 + l), .012 + f * rr * .92 + .01 * k))
        rad = fat * (1 + .16 * np.sin(np.linspace(0, 2 * pi, 49) * 4 + l * 1.7)); rad[-1] = rad[0]
        out.append(tube(P, rad, mat, 10, ['chest', 'neck', 'clavL', 'clavR'], 1.2, 1.25))
    return out


def locs(b, hang=30):
    """Thick locs: laid back from the hairline over a faded undercut, bound at the crown, falling past the shoulders."""
    head = b.bvh(['head'], .4); out = []; c = V(0, 1.725, .0); ey = b.J['head'][1] * 0 + b.eye[1]
    def skin(d, lift): h = head.ray_cast(Vector(c + d * .3), Vector(-d), .3); p = V(*h[0]) if h[0] else c + d * .1; return p + d * lift
    pole = unit(V(0, .30, -1)); tie = skin(pole, .016)
    AZ, YY = (0, 40, 62, 78, 95, 115, 140, 162, 180), (.058, .060, .054, .046, .038, .022, -.012, -.05, -.06); starts = []
    for i, az in enumerate(np.r_[np.linspace(-108, 108, 21), np.linspace(120, 240, 7)]):
        A = abs((az + 180) % 360 - 180); y = ey + np.interp(A, AZ, YY) + rng.uniform(-.003, .003); a = math.radians(az); d = unit(V(sin(a), 0, cos(a))); o = V(0, y, 0); h = head.ray_cast(Vector(o + d * .3), Vector(-d), .3); starts.append((V(*h[0]) if h[0] else o + d * .09, A))
    for i, (p0, A) in enumerate(starts):
        d0 = unit(p0 - c); om = math.acos(np.clip(d0 @ pole, -1, 1)); n = max(6, int(om * 7)); path = []; r = rng.uniform(.0090, .0112); bend = rng.uniform(-.05, .05)
        for t in np.linspace(0, 1, n):
            q = (sin((1 - t) * om) * d0 + sin(t * om) * pole) / sin(om); q = unit(q + unit(np.cross(d0, pole)) * bend * sin(t * pi)); path.append(skin(q, .0055 + .006 * sin(t * pi) + .004 * (i % 2) * sin(t * pi) + .012 * t ** 4))
        path = np.array(path); path[0] -= d0 * .008; k = np.clip((np.linspace(0, 1, n) - .8) / .2, 0, 1)[:, None] ** 2; sp = (i % 7 - 3) / 3; path = path * (1 - k) + (tie + V(sp * .020, .010 * ((i // 7) - 1.5) * .7, -.004)) * k
        nz = r * (1 + .14 * np.sin(np.arange(n) * 2.1 + i * 1.7)); out.append(tube(path, nz, 'hair', 8, 'head', 1., .92, taper=np.r_[.5, 1., np.ones(n - 2)]))
        if i in (4, 7, 12, 16): m = n // 2 + (i % 3) - 1; out.append(tube([path[m], (path[m] + path[m + 1]) / 2], r * 1.22, 'gold', 9, 'head', .6))
    out.append(tube([tie + V(0, .002, .006), tie + V(0, -.001, -.012)], .037, 'gold', 14, 'head', .8, .82)); out.append(tube([tie + V(0, .001, .010), tie + V(0, -.002, -.018)], .0345, 'cord', 14, 'head', .6, .82))
    names = ['hair1', 'hair2', 'hair3', 'hair4']; ys = [tie[1] - .01, tie[1] - .11, tie[1] - .21, tie[1] - .31]
    for i in range(hang):
        a = i * 2.39996; r0 = .031 * math.sqrt((i + .5) / hang); short = i % 6 == 0; L = rng.uniform(.20, .27) if short else rng.uniform(.33, .45); n = 9 if short else 13; ox, oy = cos(a) * r0, sin(a) * r0 * .8; p = [tie + V(ox, oy, -.004)]; el = math.radians(22 + oy * 900 + (14 if short else 0)); st = L / (n - 1)
        for t in np.linspace(0, 1, n)[1:]:
            e = el - (el + math.radians(88 if not short else 66)) * min(1, t * 2.6) ** .75; yaw = ox * 15 * (1 - .75 * t) + sin(t * 6 + i) * .10; p.append(p[-1] + V(sin(yaw) * (.35 + abs(cos(e))) * .8, sin(e), -cos(e) * cos(yaw)) * st)
        rad = rng.uniform(.0086, .0112); q = tube(p, rad * (1 + .13 * np.sin(np.arange(n) * 2.3 + i * 2)), 'hair', 8, None, 1., taper=np.r_[np.ones(n - 2), .92, .5]); y = q.v[:, 1]; w = np.zeros((len(q.v), 4))
        for j in range(4):
            hi = ys[j - 1] if j else 9; lo = ys[j + 1] if j < 3 else -9; w[:, j] = np.where(y > ys[j], np.clip((hi - y) / (hi - ys[j]), 0, 1) if j else 1, np.clip((y - lo) / (ys[j] - lo), 0, 1) if j < 3 else 1)
        q.w = ('hair', w); out.append(q)
        if i % 4 == 1:
            for m in ((3 + i % 5,) if i % 8 == 1 else (2 + i % 4, 7 + i % 3)): m = min(m, n - 2); z = tube([p[m], p[m] * .45 + p[m + 1] * .55], rad * 1.25, 'gold', 9, None, .6); j = int(np.argmin(np.abs(np.array(ys) - p[m][1]))); ww = np.zeros((len(z.v), 4)); ww[:, j] = 1; z.w = ('hair', ww); out.append(z)
    return out, {names[j]: ('head' if j == 0 else names[j - 1], V(0, ys[j], tie[2] - .03), V(0, ys[j] - .10, tie[2] - .03)) for j in range(4)}


def whiskers(b, region, n, length, r, mat='beard', down=.6, seed=5, lift=.75, out_=.12):
    """Short curled hairs planted on the face where region(p) > 0."""
    g = np.random.default_rng(seed); F = [[i for i, _ in f] for f in b.part(['head'], .5)]; C = np.array([b.v[f].mean(0) for f in F]); k = np.array([region(p) for p in C]); ar = np.array([np.linalg.norm(np.cross(b.v[f[2]] - b.v[f[0]], b.v[f[-1]] - b.v[f[1]])) for f in F]) * k; ix = g.choice(len(F), n, p=ar / ar.sum()); out = []; vs, fs, uv = [], [], []
    for q in ix:
        f = F[q]; w = g.dirichlet(np.ones(len(f))); p = w @ b.v[f]; m = unit(w @ b.n[f]); k_ = region(p)
        if k_ <= 0: continue
        l = length * (.6 + .6 * g.random()) * (.5 + .5 * k_); t = unit(m * lift + V(g.normal(0, .35 * min(1, lift * 1.4)) + np.sign(p[0]) * out_, -down, g.normal(0, .25 * min(1, lift * 1.4)))); u = unit(np.cross(t, V(.3, .2, 1))); o = np.cross(t, u); bend = V(g.normal(0, .3), -.25, g.normal(0, .3)) * l * min(1, lift * 1.4); s0 = len(vs)
        for j, (h, rr) in enumerate(((-.12, 1.), (.55, .8), (1., .12))):
            for a in (0, 2.1, 4.2): vs.append(p + t * l * h + bend * h * h + (u * cos(a) + o * sin(a)) * r * rr); uv.append([a / 6.28, h * .4])
        fs += [[s0 + j * 3 + a, s0 + j * 3 + (a + 1) % 3, s0 + (j + 1) * 3 + (a + 1) % 3, s0 + (j + 1) * 3 + a] for j in (0, 1) for a in range(3)]
    return Part(vs, fs, np.array(uv), mat, 'head', scale=.5)


def scarf(b, mat='scarf', back=True, k=1.):
    """Gathered rolls of cloth, a deep front swag and a fold down the back."""
    out = []
    w = ['chest', 'neck', 'clavL', 'clavR']; Q = np.linspace(pi, 3 * pi, 57)
    for l, (r, y, drop, fat, bk) in enumerate(((.082, 1.590, .055, .017, .010), (.094, 1.572, .085, .021, .006), (.108, 1.548, .105, .023, .0), (.124, 1.520, .118, .023, -.008), (.136, 1.496, .122, .020, -.02))):
        path = [V(sin(a) * r * (1.12 + .10 * l / 4) + .004 * sin(a * 3 + l), y + .013 * sin(a + l * 2.4) + .006 * sin(2 * a + l * 1.9) - drop * max(0, cos(a)) ** 1.5 + bk * max(0, -cos(a)) + .004 * sin(a * 4 + l * 2), -.004 + cos(a) * r * (.92 if cos(a) > 0 else .86) + .012 * max(0, cos(a)) * l * .5) for a in Q]
        rad = fat * (1 + .26 * np.sin(Q * 2 + l * 2.3) + .14 * np.sin(Q * 5 + l * 1.7) + .08 * np.sin(Q * 9 + l)); rad[-1] = rad[0]; g = tube(path, rad, mat, 14, w, 1.5, 1.35); k = np.arctan2(g.v[:, 1] - np.repeat(np.array(path)[None], 15, 0).reshape(-1, 3)[:, 1], .01); g.v[:, 1] += .0028 * np.sin(np.arange(len(g.v)) % 57 * .9 + (np.arange(len(g.v)) // 57) * 2.1); out.append(g)
    G = np.zeros((15, 9, 3)); bk = b.bvh(['chest', 'spine', 'neck', 'clavL', 'clavR'], .3)
    for i, u in enumerate(np.linspace(-1, 1, 15)):
        for j, t in enumerate(np.linspace(0, 1, 9)):
            x = u * (.135 - .115 * t ** 1.2); y = 1.505 - .19 * t * (1 - .55 * abs(u) ** 1.5); h = bk.ray_cast(Vector((x, y, -.6)), Vector((0, 0, 1)), 1.); z = h[0][2] if h[0] else -.10; G[i, j] = V(x, y, z - .032 - .006 * sin(t * 13 + abs(u) * 3) - .006 * (1 - t))
    out.append(grid(G[::-1], mat, w, False, .005, 1.4))
    return out if back else out[:-1]


# ---- Ade ----------------------------------------------------------------------------------------------------
def ade(b):
    """Ade, stage one: The Exile. From the production turnaround."""
    J = b.J; P = []; tor = b.bvh(TORSO, .5); hipb = b.bvh(TORSO + ['legUpL', 'legUpR'], .3); BY = 1.095; HB = TORSO + ['legUpL', 'legUpR']
    P.append(shell(b, TORSO + ['armUpL', 'armUpR'], 'tunic', lambda p, n: .010 + .0025 * sin(p[1] * 60 + p[0] * 25) * cos(p[2] * 30), .5, lambda p: p[1] > .98, scale=1.))
    for s in 'LR':
        A, B = J[f'armUp{s}'], J[f'fore{s}']; bw = b.bvh([f'armUp{s}', f'arm{s}', f'clav{s}'], .3); h = V(side(s) * .5, .5, 1); w = [f'armUp{s}', f'arm{s}']
        P.append(wrap(bw, A, B, h, 'sleeve', .015, .04, .66, 28, 14, 0, folds(.0045, 4, 2, 3), 5, w, scale=1.2)); P.append(wrap(bw, A, B, h, 'sleeve', .021, .50, .67, 28, 5, .005, folds(.0025, 3, 1, 1), 5, w, scale=1.2))
    # Sash and belts
    for y, t, o_, m, wd in ((1.185, .05, .020, 'sashb', .05), (1.155, -.04, .023, 'sash', .055), (BY + .008, .0, .030, 'belt', .052), (BY - .012, -.02, .034, 'belt', .040), (BY - .045, .10, .036, 'belt', .036)): P.append(strap(hipb, V(0, y, 0), V(t, 1, .03), V(0, 0, 1), wd, m, o_, 60, .007, w=['spine', 'hips', 'chest'] if y > 1.12 else ['hips', 'spine'], scale=1.4, rounds=20))
    p, n = front(b, BY, 0, HB); P.append(disc(p + V(0, -.004, .050), V(0, 0, 1), V(0, 1, 0), .043, .012, 'buckle', ['hips', 'spine'], scale=2.6))
    # Crossed harness and crest
    for x, off_ in ((1, .021), (-1, .027)): P.append(strap(tor, V(0, 1.405, -.01), unit(V(x * .72, .69, .06)), V(0, 0, 1), .046, 'strap', off_, 72, .006, w=['chest', 'spine', 'clavL', 'clavR'], scale=3.2, rounds=14))
    p, n = front(b, 1.40); n = unit(n * V(.0, .4, 1)); mc = p + n * .052; P.append(disc(mc, n, V(0, 1, 0), .035, .008, 'medallion', 'chest', scale=2.4)); P.append(tube([mc + V(0, .034, -.002), mc + V(0, .046, -.002)], .007, 'gold', 8, 'chest', .5))
    # Tassets, pointed and overlapping
    for a, wd, L, o_ in ((.55, .62, .15, .040), (-.55, .62, .17, .040), (1.25, .70, .19, .034), (-1.25, .70, .20, .034), (2.05, .65, .16, .040), (-2.05, .65, .18, .040)):
        G = np.zeros((9, 6, 3)); c = V(0, BY - .03, -.0)
        for i, u in enumerate(np.linspace(-1, 1, 9)):
            q = a + u * wd / 2; d = V(sin(q), 0, cos(q)); r = .5 - hipb.ray_cast(Vector(c + d * .5), Vector(-d), .5)[3]; low = L * (1 - .55 * abs(u - .25 * np.sign(a)) ** 1.3)
            for j, t in enumerate(np.linspace(0, 1, 6)): G[i, j] = c + d * (r + o_ + .045 * t ** .8 + .006 * cos(u * 1.4)) - V(0, low * t, 0)
        s = 'L' if a > 0 else 'R'; g = grid(G, 'tasset', None, False, .005, 1.4); w = np.zeros((len(g.v), len(b.names))); k = np.clip((BY - .03 - g.v[:, 1]) / .2, 0, 1) * .55; w[:, b.ix['hips']] = 1 - k; w[:, b.ix[f'legUp{s}']] = k; g.w = w; P.append(g)
        for e in (G[:, -1],): t = tube(e, .0035, 'edge', 5, ['hips', f'legUp{s}'], .5); P.append(t); t.w = np.tile(w[5], (len(t.v), 1))
    P += trousers(b, bag=.062, fold=.0105); [P.extend(boot(b, s)) for s in 'LR']
    for s in 'LR':
        A, B = J[f'fore{s}'], J[f'hand{s}']; bw = b.bvh([f'fore{s}', f'foreTw{s}', f'arm{s}'], .3); h = V(side(s) * .8, .2, .6); q = [f'fore{s}', f'foreTw{s}']
        P.append(wrap(bw, A, B, h, 'bracer', lambda a, t: .012 + .014 * (1 - t) ** 2.5 + .002 * t, .14, .90, 30, 11, .005, None, 6, q, scale=2.2))
        for t0, o_, wd in ((.14, .030, .030), (.90, .017, .020), (.80, .017, .012)): P.append(wrap(bw, A, B, h, 'trim', lambda a, t, o_=o_: o_ + .003 * np.sin(t * pi), t0 - wd / 2, t0 + wd / 2, 30, 4, .006, None, 6, q, scale=.9))
    # Right shoulder: great bronze plate with standing guard, second lame, torn leather, fur at the neck
    g, G, W = dome(b, 'R', -.22, 1.12, -1.02, 1.02, .032, 'plate', .007, 25, 11, .5, 3.0, .10, .016); P += [g, rim(G, W, 'trim', .0068, .002, 'v')]
    ridge = G[:, 0]; Nn = unit(ridge - (J['armUpR'] + V(.02, -.08, 0))); up = unit(Nn * .7 + V(.5, .55, 0)); k = np.sin(np.linspace(.25, pi - .25, len(ridge)))[:, None]; gd = np.stack([ridge + up * h * k - V(.0, 0, 0) for h in (-.004, .018, .036)], 1); q = grid(gd, 'plate', None, False, .007, 1.4); q.w = np.tile(W, (len(q.v), 1)); P.append(q); t = tube(gd[:, -1], .0062, 'trim', 6, scale=.7); t.w = np.tile(W, (len(t.v), 1)); P.append(t)
    g, G2, W2 = dome(b, 'R', .85, 1.36, -.86, .86, .024, 'plate', .006, 21, 6, .3, 1.6, .06, .020); P += [g, rim(G2, W2, 'trim', .0055, .002, 'u')]
    P += feathers(b, 'R', 1.0, 1.0, 6, 'torn', .020, 3, .15, 1.0) + feathers(b, 'R', .95, .72, 5, 'torn', .028, 5, .2, .9)
    fur = np.random.default_rng(2)
    for i in range(230):
        j = fur.integers(1, len(ridge) - 1); o = ridge[j] + V(.014 + fur.uniform(-.008, .012), -.012 + fur.uniform(-.008, .008), fur.uniform(-.006, .006)); d = unit(V(fur.uniform(.5, 1.1), fur.uniform(-.35, .4), (ridge[j][2] - J['armUpR'][2]) * 4 + fur.uniform(-.4, .4))); l = fur.uniform(.022, .042); q = tube([o, o + d * l * .55, o + d * l + V(0, -.010, 0)], .0036, 'fur', 3, None, .35, .5, taper=np.array([1, .75, .05])); q.w = np.tile(W, (len(q.v), 1)); P.append(q)
    # Left shoulder: two worn leather caps
    for a0, a1, o_ in ((.50, 1.06, .018), (.02, .72, .026)): g, G, W = dome(b, 'L', a0, a1, -.80, .80, o_, 'cap', .005, 15, 6, .45, 1.5, .12, .008); P += [g, rim(G, W, 'edge', .0035, .001, 'u')]
    P += scarf(b)
    ey = b.eye; lip = b.lip; hair, bones = locs(b)
    go = lambda p: float(np.clip((.030 - abs(p[0])) / .008, 0, 1) * np.clip((lip - .012 - p[1]) / .006, 0, 1) * np.clip((p[1] - lip + .062) / .01, 0, 1) * (p[2] > .055)); mo = lambda p: float((abs(p[0]) < .032) * np.clip(1.3 - abs(p[1] - (lip + .0155 - 9. * p[0] ** 2)) / .0045, 0, 1) * (p[2] > .06))
    brow = lambda p: float((p[2] > .04) * (.011 < abs(p[0]) < .055) * np.clip(1.4 - abs(p[1] - b.brow(abs(p[0]))) / .0042, 0, 1))
    face = [whiskers(b, go, 760, .0125, .0007, down=.8), whiskers(b, mo, 340, .0058, .00045, down=.75, seed=6, lift=.32, out_=.5), whiskers(b, brow, 330, .0046, .00032, down=-.35, seed=7, lift=.2, out_=.8)]
    fns = {'tunic': tunic, 'sleeve': lambda n: m_cloth(n, 0x1d1a19, 0x3d3835, 'hessian_230', 6., .16), 'sash': lambda n: m_cloth(n, 0x1a1717, 0x37312e, sc=4., dust=.2), 'sashb': lambda n: m_leather(n, 0x2d1a10, 0x6b4327), 'strap': lambda n: m_leather(n, 0x2b1c12, 0x57402a, 'strap', (3, 1), 0xa97f45), 'edge': lambda n: m_leather(n, 0x4d331f, 0x8a6238),
      'tasset': lambda n: m_leather(n, 0x221a14, 0x54412f, 'belt', (1, 1), 0x8a6638), 'cap': lambda n: m_leather(n, 0x261b13, 0x5e4630), 'torn': lambda n: m_leather(n, 0x3a2a1c, 0x8a6a48), 'belt': lambda n: m_leather(n, 0x33200f, 0x70492a, 'belt', (3, 1), 0x9a7038), 'boot': lambda n: m_leather(n, 0x241a13, 0x5b4632), 'bootband': lambda n: m_leather(n, 0x2b1d12, 0x5e452c, 'band', (3, 1), 0xa57a42), 'bootstrap': lambda n: m_leather(n, 0x38261a, 0x80603c), 'sole': lambda n: m_flat(n, 0x1c140e, .9),
      'trouser': lambda n: m_cloth(n, 0x1c1917, 0x403934, 'hessian_230', 5., .22, .7), 'plate': lambda n: m_metal(n, 0x4e3c25, 0x96754a, 'pauldron', relief=1.2, rough=.42), 'trim': lambda n: m_metal(n, 0x7a5a30, 0xc79a58, rough=.33), 'trimd': lambda n: m_metal(n, 0x5e4526, 0x9c7743, rough=.42), 'gold': lambda n: m_metal(n, 0xa9772f, 0xe2b45f, rough=.28), 'bracer': lambda n: m_inlay(n, 0x2a1f16, 0x4d3a28, 0xb58a4c, 'bracer'),
      'buckle': lambda n: m_metal(n, 0x6e4f28, 0xcfa05a, 'buckle'), 'medallion': lambda n: m_metal(n, 0x7a5326, 0xe0b060, 'medallion'), 'scarf': lambda n: m_cloth(n, 0x3a1219, 0x7c303b, 'hessian_230', 7., .10, .7), 'fur': lambda n: m_flat(n, 0xa8967c, .95), 'cord': lambda n: m_leather(n, 0x3a0d12, 0x6b1f26),
      'hair': lambda n: m_hair(n, 0x070606, 0x2a211b), 'beard': lambda n: m_flat(n, 0x080605, .8)} | SWORD
    return {'skin': skin_parts(b), 'hair': hair + face, 'outfit': P, 'mats': fns, 'bones': bones, 'lip': lip, 'props': {'oathkeeper': oathkeeper()}}


def tunic(n):
    """Charcoal cloth with oxblood leather panels stitched over the ribs."""
    c, r, m, h, d = m_cloth(n, 0x1d1a19, 0x3d3835, 'hessian_230', 6., .14, .6); lc, lr, _, lh, _ = m_leather(n, 0x2c1511, 0x5e3024); s = n.new('SeparateXYZ', {0: n.new('NewGeometry').outputs['Position']}).outputs; ax = n.math('ABSOLUTE', s[0]); wob = n.math('MULTIPLY', n.noise(9.), .03)
    band = lambda v, a, b_, e=.004: n.math('MULTIPLY', n.ramp(v, a - e, a + e), n.ramp(v, b_ + e, b_ - e)); q = n.math('MULTIPLY', band(n.math('ADD', ax, n.math('MULTIPLY', s[2], -.16)), -.185, -.118), 1.); q = n.math('MULTIPLY', band(n.math('ADD', ax, n.math('MULTIPLY', n.math('SUBTRACT', s[2], 1.3), .12)), .045, .168), band(s[2], 1.225, 1.455))
    seam = n.math('SUBTRACT', 1., n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', q, .5)), .0, .5)); return n.mix(q, c, lc), n.math('ADD', n.math('MULTIPLY', q, -.25), .9), 0., n.math('ADD', n.math('ADD', h, n.math('MULTIPLY', lh, q)), n.math('MULTIPLY', q, .5)), .005


# ---- Oathkeeper: its own model, held by the grip. +Z runs to the tip, Y across the blade, X through it ------------
def oathkeeper():
    U = .00108; Pt = lambda x, y, z: V(z, -x, y); P = []; S = lambda y: (y - 165) * U  # sheet pixels to metres from the middle of the grip
    Y = [318, 372, 420, 500, 600, 700, 800, 860, 900, 950, 1000, 1035, 1060, 1071]; L = [100, 94, 97, 98, 97, 95, 94, 95, 98, 103, 110, 116, 122, 126]; R = [164, 170, 167, 166, 162, 158, 157, 155, 152, 147, 140, 133, 128, 126.5]; ys = np.linspace(318, 1071, 48); l, r = np.interp(ys, Y, L), np.interp(ys, Y, R)
    for a in (l, r): a[1:-1] = a[1:-1] * .5 + (a[:-2] + a[2:]) * .25
    mid, hw = (l + r) / 2 - 131, (r - l) / 2; chip = np.random.default_rng(4); nick = np.where(chip.random(48) < .16, chip.uniform(.5, 2.2, 48), 0)
    for s in (1, -1):
        def band(cols, mat, sc, uv=None):
            G = np.array([[Pt((mid[j] + f * hw[j] + (np.sign(f) * -nick[j] if abs(f) == 1 else 0)) * U, S(ys[j]), s * z * min(1, (1071 - ys[j]) / 90 + .05)) for j in range(48)] for f, z in cols]); g = grid(G if s < 0 else G[::-1], mat, None, False, 0, sc); g.uv = np.stack([g.uv[:, 0], 1 - g.uv[:, 1]], 1); return g
        P.append(band([(-1, .0004), (-.80, .0042), (-.60, .0066)], 'steel', 1.6)); P.append(band([(.60, .0066), (.80, .0042), (1, .0004)], 'steel', 1.6))
        P.append(band([(-.60, .0066), (-.54, .0078), (-.5, .0062), (0, .0072), (.5, .0062), (.54, .0078), (.60, .0066)], 'fuller', 2.4))
    hy = lambda y: S(241 + (y - 880) * .269)  # hilt drawing pixels
    half = [(80, 880), (105, 945), (180, 985), (280, 1003), (300, 985), (342, 1030), (385, 1130), (375, 1185), (335, 1135), (262, 1106), (195, 1113), (152, 1160), (146, 1235), (156, 1322), (118, 1285), (84, 1235), (62, 1170), (30, 1230), (0, 1300)]
    out = [(x * U * .269, hy(y)) for x, y in half] + [(-x * U * .269, hy(y)) for x, y in half[-2::-1]]; P += extrude(out, .034, 'gold2', 'guard', .0036, scale=2., pt=Pt)
    c = V(0, 0, hy(1040))
    for s in (1, -1): P.append(disc(c + V(s * .016, 0, 0), V(s, 0, 0), V(0, 0, -1), (.0335, .048), .007, 'sigilframe', None, 'square', 2.4)); P.append(disc(V(s * .0165, 0, S(152)), V(s, 0, 0), V(0, 0, -1), (.0125, .015), .003, 'knot', None, 'square', 3.))
    g0, g1 = S(92), S(214)  # grip: core, spiral wrap, collars
    P.append(lathe([(.0155, g0 - .004), (.0165, (g0 + g1) / 2), (.0155, g1 + .004)], 'grip', axis=(0, 0, 1), hint=(1, 0, 0), sides=16))
    for d, tw in ((1, 5.), (-1, 5.)):
        k = np.linspace(0, 1, 110); q = np.stack([np.cos(k * tw * 2 * pi * d) * .0168, np.sin(k * tw * 2 * pi * d) * .0168, g0 + (g1 - g0) * k], 1); P.append(ribbon(q, np.tile(V(0, 0, 1), (110, 1)), .019 if d > 0 else .006, 'gripwrap', .0028 if d > 0 else .0036, scale=1.))
    for a, e in ((g0, -1), (g1, 1)):
        z = lambda q: a + e * q; pr = [(.0165, z(-.004)), (.0215, z(-.002)), (.0215, z(.005)), (.0185, z(.007))]; pr2 = [(.0185, z(.007)), (.0185, z(.017))]; pr3 = [(.0185, z(.017)), (.0228, z(.019)), (.0228, z(.026)), (.017, z(.029))]
        for q, m in ((pr, 'gold2'), (pr2, 'band'), (pr3, 'gold2')): P.append(lathe(q if e > 0 else q[::-1], m, axis=(0, 0, 1), hint=(1, 0, 0), sides=20, scale=1.2))
    # Faceted pommel
    z0, z1, z2 = g0 - .026, g0 - .046, S(10); ring = lambda r, z: [V(r * .78, 0, z), V(0, r, z), V(-r * .78, 0, z), V(0, -r, z)]
    v = [q for rr, z in ((.0165, z0), (.029, z1), (.0015, z2)) for q in ring(rr, z)]
    f = [[j * 4 + i, j * 4 + (i + 1) % 4, j * 4 + 4 + (i + 1) % 4, j * 4 + 4 + i][::-1] for j in (0, 1) for i in range(4)]; P.append(Part([v[i] for q in f for i in q], [[k * 4 + i for i in range(4)] for k in range(len(f))], np.tile([[0, 0], [1, 0], [1, 1], [0, 1]], (len(f), 1)), 'gold2', None, scale=1.6, smooth=False))
    for sx in (1, -1):
        for sy in (1, -1): P.append(disc(V(sx * .0132, sy * .0145 * .55, (z1 * .8 + z2 * .2)), V(sx, sy * .78, -.25), V(0, 0, -1), (.0085, .017), .0022, 'sigil', None, 'square', 1.))
    for p in P: p.w = np.zeros((len(p.v), 1))
    return P


def _steel(n):
    c, r, m, h, d = m_metal(n, 0x6f6f6e, 0xb9b7b2, rough=.30, dirt=(.05, .035, .025)); pit = n.ramp(n.noise(70., 5.), .60, .72); return n.mix(n.math('MULTIPLY', pit, .75), c, (.10, .055, .03)), n.math('ADD', r, n.math('MULTIPLY', pit, .3)), n.math('SUBTRACT', 1., n.math('MULTIPLY', pit, .6)), n.math('SUBTRACT', h, pit), .0012
def _fuller(n):
    a, v = n.bw(n.art('blade')), n.bw(n.art('vein')); g = n.noise(60., 6.); c = n.mix(g, srgb(0x2c2621), srgb(0x5e5247)); c = n.mix(a, c, srgb(0xb98440)); c = n.mix(v, c, srgb(0xffb84a)); return c, n.math('SUBTRACT', .55, n.math('MULTIPLY', a, .2)), .85, n.math('ADD', n.math('MULTIPLY', g, .3), n.math('SUBTRACT', a, v)), .0014, n.mix(v, (0., 0., 0.), (1., .47, .09))
SWORD = {'steel': _steel, 'fuller': _fuller, 'gold2': lambda n: m_metal(n, 0x80592a, 0xd3a052, rough=.30), 'guard': lambda n: m_metal(n, 0x4a3920, 0xb08345, 'shield', rough=.36), 'sigilframe': lambda n: m_metal(n, 0x4a3a28, 0xd8a656, 'sigilframe', relief=1.6), 'sigil': lambda n: m_metal(n, 0x59431f, 0xd8a656, 'sigil', relief=1.4), 'knot': lambda n: m_metal(n, 0x59431f, 0xe0b060, 'knot', relief=1.4),
  'band': lambda n: m_metal(n, 0x4a3720, 0xc79a50, 'band', (2, 1)), 'grip': lambda n: m_leather(n, 0x2a0e12, 0x521f25), 'gripwrap': lambda n: m_leather(n, 0x30090f, 0x642029)}


def skin_parts(b, **k):
    out = []
    for F, sc in body_skin(b, **k): ids = sorted({i for f in F for i, _ in f}); m = {a: j for j, a in enumerate(ids)}; out.append(Part(b.v[ids], [[m[i] for i, _ in f] for f in F], None, 'skin', b.W[ids], [b.vt[t] for f in F for _, t in f], sc))
    return out


def body_skin(b, face=2.6, arms=('L', 'R'), show_top=.55):
    """Only skin that can be seen. Everything under cloth is dropped."""
    tag = lambda bones, lim=.5: b.part(bones, lim)
    head = [f for f in tag(['head', 'neck'], .4)]; out = [(head, face)]
    for s in arms:
        A, B = b.J[f'armUp{s}'], b.J[f'fore{s}']; d = unit(B - A); L = np.linalg.norm(B - A)
        out.append(([f for f in tag([f'armUp{s}', *ARM(s), f'hand{s}'] + [f'finger{k}{j}{s}' for k in range(1, 6) for j in 'abc'], .6) if np.dot(b.v[[i for i, _ in f]].mean(0) - A, d) > L * show_top], 1.))
    return out


# ---- The Fallen Homeland's dead ------------------------------------------------------------------------------
def hood(b, mat='hood', deep=.0, wide=1.):
    """A heavy hood that keeps the face in shadow and settles on the shoulders."""
    e = b.eye; c = V(0, e[1] + .012, 0); out = []; n, m = 33, 15; G = np.zeros((n, m, 3))
    for i, th in enumerate(np.linspace(-2.25, 2.25, n)):
        for j, v in enumerate(np.linspace(0, 1, m)):
            z = (.128 + deep) - .295 * v; s = (1. + .10 * sin(min(1, v * 1.7) * pi)) * (1 if v < .55 else math.sqrt(max(.0005, 1 - ((v - .55) / .4502) ** 2))); rx, ry = .106 * wide * s, (.142 + .010 * (1 - v)) * s
            q = V(sin(th) * rx, cos(th) * ry, z - .030 * (1 - v) * (1 - cos(th)) * .5 + (.024 + deep * .4) * (1 - v) ** 3 * max(0, cos(th)))
            if abs(th) > 1.5: q[1] -= (abs(th) - 1.5) * .11; q[0] *= 1 + (abs(th) - 1.5) * .30
            q += V(sin(th), cos(th), 0) * (.0035 * sin(th * 9 + v * 5) * min(1, v * 4) + .003 * sin(v * 16 + th * 2)); G[i, j] = c + q
    g = grid(G[::-1], mat, None, False, .007, 1.4); w = np.zeros((len(g.v), len(b.names))); k = np.clip((g.v[:, 1] - (e[1] - .14)) / .07, 0, 1); w[:, b.ix['head']] = k; w[:, b.ix['neck']] = (1 - k) * .6; w[:, b.ix['chest']] = (1 - k) * .4; g.w = w; out.append(g)
    t = tube(G[:, 0], .0062, mat, 6, 'head', .8); t.w = np.vstack([w[:n * m].reshape(n, m, -1)[::-1][:, 0]] * 7); out.append(t); return out


def cuirass(b, mat='plate2', y0=1.13, y1=1.46, off=.018, ribs=0.):
    return [shell(b, ['chest', 'spine'], mat, lambda p, n: off + ribs * abs(sin((p[1] - y0) * 58)), .45, lambda p: y0 < p[1] < y1 - .9 * max(0, abs(p[0]) - .13) and abs(p[0]) < .185, scale=1.6)]


def greave(b, s, mats=('plate2', 'trim2'), y0=.43, y1=.13):
    A, B = b.J[f'shin{s}'], b.J[f'foot{s}']; bv = b.bvh([f'shin{s}'], .3); L = lambda y: (A[1] - y) / (A[1] - B[1]); w = f'shin{s}'
    out = [wrap(bv, A, B, V(0, 0, 1), mats[0], lambda a, t: .024 + .010 * np.cos(a * .8) + .006 * (1 - t) ** 3, L(y0), L(y1), 19, 11, .006, None, 6, w, (-1.75, 1.75), 1.8)]
    for y in (y0, (y0 * .7 + y1 * .3), y1): out.append(wrap(bv, A, B, V(0, 0, 1), mats[1], lambda a, t: .030 + .010 * np.cos(a * .8), L(y + .007), L(y - .007), 19, 3, .005, None, 6, w, (-1.75, 1.75), .7))
    return out


def tassets(b, spec, BY=1.095, mat='tasset', edge='edge'):
    hipb = b.bvh(TORSO + ['legUpL', 'legUpR'], .3); out = []
    for a, wd, L, o_ in spec:
        G = np.zeros((9, 6, 3)); c = V(0, BY - .03, 0)
        for i, u in enumerate(np.linspace(-1, 1, 9)):
            q = a + u * wd / 2; d = V(sin(q), 0, cos(q)); r = .7 - hipb.ray_cast(Vector(c + d * .7), Vector(-d), .7)[3]; low = L * (1 - .55 * abs(u - .25 * np.sign(a)) ** 1.3)
            for j, t in enumerate(np.linspace(0, 1, 6)): G[i, j] = c + d * (r + o_ + .045 * t ** .8 + .006 * cos(u * 1.4)) - V(0, low * t, 0)
        s = 'L' if a > 0 else 'R'; g = grid(G, mat, None, False, .005, 1.4); w = np.zeros((len(g.v), len(b.names))); k = np.clip((BY - .03 - g.v[:, 1]) / .2, 0, 1) * .55; w[:, b.ix['hips']] = 1 - k; w[:, b.ix[f'legUp{s}']] = k; g.w = w; out.append(g); t = tube(G[:, -1], .0035, edge, 5, 'hips', .5); t.w = np.tile(w[5], (len(t.v), 1)); out.append(t)
    return out


def dress(b, BY=1.095, arms=.66):
    """The clothes every warrior of the kingdom wore under armour: tunic, sleeves, sash, belts, trousers."""
    P = []; hipb = b.bvh(TORSO + ['legUpL', 'legUpR'], .3); P.append(shell(b, TORSO + ['armUpL', 'armUpR'], 'tunic', .010, .5, lambda p: p[1] > .98, scale=.9))
    for s in 'LR':
        A, B = b.J[f'armUp{s}'], b.J[f'fore{s}']; bw = b.bvh([f'armUp{s}', f'arm{s}', f'clav{s}', f'fore{s}'], .3); h = V(side(s) * .5, .5, 1); P.append(wrap(bw, A, B, h, 'tunic', .015, .04, arms, 24, 12, 0, folds(.005, 4, 2, 3), 5, [f'armUp{s}', f'arm{s}', f'fore{s}'], scale=1.))
    for y, t, o_, m, wd in ((BY + .075, .05, .021, 'sash', .055), (BY + .008, .0, .030, 'belt', .056), (BY - .035, .08, .034, 'belt', .036)): P.append(strap(hipb, V(0, y, 0), V(t, 1, .03), V(0, 0, 1), wd, m, o_, 48, .007, w=['hips', 'spine'], scale=1.3, rounds=20))
    p, n = front(b, BY, 0, TORSO + ['legUpL', 'legUpR']); P.append(disc(p + V(0, 0, .048), V(0, 0, 1), V(0, 1, 0), .038, .011, 'buckle', ['hips', 'spine'], scale=2.)); return P + trousers(b, bag=.022, fold=.007)


BASE = {'tunic': lambda n: m_cloth(n, 0x1c1b1b, 0x3b3835, 'hessian_230', 6., .3), 'sash': lambda n: m_cloth(n, 0x2a211a, 0x54453a, sc=4., dust=.3), 'belt': lambda n: m_leather(n, 0x2a1c10, 0x5f4228, 'belt', (3, 1), 0x8a6638), 'trouser': lambda n: m_cloth(n, 0x211f1d, 0x47413a, 'hessian_230', 5., .4, .7), 'boot': lambda n: m_leather(n, 0x221a14, 0x55432f), 'bootband': lambda n: m_leather(n, 0x2b1d12, 0x5e452c, 'band', (3, 1), 0x8a6638), 'bootstrap': lambda n: m_leather(n, 0x33261b, 0x6e5438), 'sole': lambda n: m_flat(n, 0x1c140e, .9), 'trimd': lambda n: m_metal(n, 0x54401f, 0x8d6c3d, rough=.45), 'edge': lambda n: m_leather(n, 0x3d2b1b, 0x7a5a38), 'tasset': lambda n: m_leather(n, 0x221a14, 0x54412f, 'belt', (1, 1), 0x80603a), 'buckle': lambda n: m_metal(n, 0x5c4424, 0xb18a50, 'buckle'), 'strap': lambda n: m_leather(n, 0x2b1c12, 0x57402a, 'strap', (3, 1), 0x8f6c3c), 'cap': lambda n: m_leather(n, 0x261b13, 0x5e4630), 'torn': lambda n: m_leather(n, 0x3a2a1c, 0x7a5f42)}


def soldier(b):
    """Ashbound Soldier: hooded infantry in bronze and boiled leather, still carrying the spear he died with."""
    P = dress(b); tor = b.bvh(TORSO, .5); P += hood(b, deep=.012); P += scarf(b, 'hood', False); P += cuirass(b, 'jack', 1.15, 1.45, .017, .003)
    for s in 'LR':
        P += boot(b, s); P += greave(b, s); P += bracer(b, s, ('bracer', 'trim2'), .16, .88, .013, .010)
        for a0, a1, o_, q in ((-.15, .85, .032, .95), (.62, 1.18, .024, .85), (.98, 1.5, .018, .8)): g, G, W = dome(b, s, a0, a1, -q, q, o_, 'plate2', .006, 15, 7, .5 if a0 < 0 else .25, 1.7, .10, .012); P += [g, rim(G, W, 'trim2', .0048, .002, 'u')]
    P.append(strap(tor, V(0, 1.35, -.01), unit(V(.72, .69, .06)), V(0, 0, 1), .05, 'strap', .030, 60, .006, w=['chest', 'spine', 'clavL', 'clavR'], scale=1.6, rounds=14))
    P += tassets(b, ((.62, .60, .20, .036), (-.62, .60, .20, .036), (1.45, .7, .22, .034), (-1.45, .7, .22, .034), (2.3, .7, .2, .036), (-2.3, .7, .2, .036)))
    f = BASE | {'hood': lambda n: m_cloth(n, 0x2b241e, 0x5f5245, 'hessian_230', 6., .35, .8), 'jack': lambda n: m_leather(n, 0x2b2018, 0x66503a), 'plate2': lambda n: m_metal(n, 0x3f3324, 0x7d6646, 'pauldron', rough=.5, metal=.85), 'trim2': lambda n: m_metal(n, 0x5c4728, 0x9c7b4a, rough=.42), 'bracer': lambda n: m_inlay(n, 0x2a1f16, 0x4d3a28, 0x8f7042, 'bracer')} | SPEAR
    return {'skin': skin_parts(b), 'hair': [], 'outfit': P, 'mats': f, 'props': {'spear': spear()}}


def tendrils(b, seeds, mat='tendril', L=(.18, .34), r=.011, seed=3, bias=(0, 0, -.4)):
    """Living corruption: tapering red cords that grow out of the flesh."""
    g = np.random.default_rng(seed); out = []
    for p, n, bone, k in seeds:
        for _ in range(k):
            o = p + g.normal(0, .022, 3); d = unit(n + g.normal(0, .45, 3)); l = g.uniform(*L); path = [o - n * .02]; ph = g.uniform(0, 6)
            for t in np.linspace(.12, 1, 9): d = unit(d + np.array(bias) * .22 + V(sin(t * 7 + ph), cos(t * 6 + ph), sin(t * 5 + ph * 2)) * .30); path.append(path[-1] + d * l / 9)
            out.append(tube(path, r * g.uniform(.6, 1.15), mat, 6, bone, .8, taper=np.linspace(1, .06, 10) ** .8))
    return out


def brute(b):
    """Corrupted Brute: a mountain of ash-grey muscle, half eaten by the red corruption."""
    P = []; BY = b.J['hips'][1] + .10; hipb = b.bvh(TORSO + ['legUpL', 'legUpR'], .3)
    for y, t, o_, m, wd in ((BY + .02, .02, .016, 'sash', .09), (BY - .02, -.03, .026, 'belt', .062), (BY - .055, .07, .030, 'belt', .040)): P.append(strap(hipb, V(0, y, 0), V(t, 1, .03), V(0, 0, 1), wd, m, o_, 56, .008, w=['hips', 'spine'], scale=1.6, rounds=24))
    p, n = front(b, BY - .02, .02, TORSO + ['legUpL', 'legUpR']); P.append(disc(p + V(0, 0, .044), V(0, 0, 1), V(0, 1, 0), .055, .014, 'buckle', ['hips', 'spine'], scale=2.))
    P += tassets(b, ((.75, .7, .24, .030), (-.75, .7, .27, .030), (1.55, .8, .28, .028), (-1.55, .8, .25, .028), (2.4, .8, .26, .03), (-2.4, .8, .28, .03)), BY)
    P.append(shell(b, ['hips', 'legUpL', 'legUpR'], 'trouser', .012, .3, lambda p: b.J['hips'][1] - .24 < p[1] < BY + .02, scale=.8))
    for s in 'LR':
        A, B = b.J[f'shin{s}'], b.J[f'foot{s}']; bv = b.bvh([f'shin{s}', f'foot{s}'], .3)
        for k in range(4): P.append(wrap(bv, A, B, V(0, 0, 1), 'bootstrap', .010, .62 + k * .085, .70 + k * .085, 26, 3, .005, lambda a, t, k=k: .004 * np.sin(a * 2 + k), 4, f'shin{s}', scale=1.))
    A, B = b.J['foreL'], b.J['handL']; bv = b.bvh(['foreL', 'foreTwL', 'armL'], .3)
    J = b.J; F = lambda s: unit(J[f'hand{s}'] - J[f'fore{s}']); S = [(b.eye * V(-1, 1, 0) + V(-.045, .035, .02), unit(V(-1, .5, -.2)), 'head', 9), (b.eye * V(-1, 1, 0) + V(-.02, .07, -.05), unit(V(-.5, 1, -.8)), 'head', 5), (b.eye * V(-1, 1, 0) + V(-.03, -.07, .03), unit(V(-.8, -.6, .5)), 'head', 5), (J['clavR'] + V(-.11, .075, -.03), unit(V(-.4, 1, -.3)), 'clavR', 6)]
    for s in 'LR':
        x = side(s)
        for t in (.25, .5, .75, .95): S.append((J[f'fore{s}'] + (J[f'hand{s}'] - J[f'fore{s}']) * t + V(x * .035, .03, -.02), unit(V(x, .3, -.6) - F(s) * .5), f'foreTw{s}' if t > .4 else f'fore{s}', 4 if s == 'R' else 2))
    T = tendrils(b, S, L=(.13, .30))
    f = BASE | {'claw': lambda n: m_flat(n, 0x2a1512, .55, 0., .6)}
    allb = list(b.T); fs = [q for q in b.F['body'] if True]; ids = sorted({i for q in fs for i, _ in q}); m = {a: k for k, a in enumerate(ids)}
    skin = [Part(b.v[ids], [[m[i] for i, _ in q] for q in fs], None, 'skin', b.W[ids], [b.vt[t] for q in fs for _, t in q], 1.)]
    return {'skin': skin, 'hair': T, 'outfit': P, 'mats': f | {'claw': lambda n: _claw(n)}, 'props': {'claws': claws()}}


def claws():
    """The brute's right fist has overgrown into a cage of burning talons. Held like a weapon, by the grip."""
    g = np.random.default_rng(8); P = []
    for k in range(13):
        a = k * 2.4; r = .035 + .035 * (k % 3) / 2; o = V(cos(a) * r, sin(a) * r, -.03 + .04 * (k % 2)); L = g.uniform(.34, .66) if k < 8 else g.uniform(.16, .30); d = unit(V(cos(a) * .38, sin(a) * .38, 1)); path = [o]
        for t in np.linspace(0, 1, 9)[1:]: d = unit(d + V(-cos(a) * .10, -sin(a) * .10, 0) + g.normal(0, .06, 3)); path.append(path[-1] + d * L / 8)
        P.append(tube(path, .021 * g.uniform(.8, 1.25), 'claw', 7, None, 1., .7, taper=np.r_[.8, 1.15, 1.05, .95, .82, .66, .48, .28, .04]))
    for p in P: p.w = np.zeros((len(p.v), 1))
    return P


def _claw(n):
    v = n.new('SeparateXYZ', {0: n.new('UVMap', uv_map='part').outputs[0]}).outputs[1]; k = n.new('TexVoronoi', {'Scale': 42.}, feature='DISTANCE_TO_EDGE').outputs[0]; cr = n.ramp(k, .07, .01); hot = n.math('MULTIPLY', cr, n.ramp(v, 1.15, .1)); g = n.noise(60., 5.); c = n.mix(g, (.012, .009, .009), (.075, .03, .025)); c = n.mix(n.ramp(v, .5, 1.), c, (.20, .022, .012))
    return c, .5, 0., n.math('SUBTRACT', n.math('MULTIPLY', g, .4), cr), .003, n.mix(hot, n.mix(n.ramp(v, .55, 1.), (0., 0., 0.), (.32, .012, .004)), (1., .10, .02))


def guardian(b):
    """Exiled Guardian: the king's own guard, ivory and gold gone grey, behind a shield as tall as the oath he broke."""
    P = dress(b, arms=.95); P += hood(b, 'hood', .004, .96); P += scarf(b, 'hood', True); P += cuirass(b, 'plate2', 1.14, 1.46, .020); tor = b.bvh(TORSO, .5)
    for i, y in enumerate((1.26, 1.215, 1.17)): P.append(strap(tor, V(0, y, 0), V(0, 1, .05), V(0, 0, 1), .05, 'plate2', .026 + .003 * i, 48, .007, w=['chest', 'spine'], scale=1.6, rounds=18)); P.append(strap(tor, V(0, y - .023, 0), V(0, 1, .05), V(0, 0, 1), .008, 'trim2', .031 + .003 * i, 48, .005, w=['chest', 'spine'], scale=.6, rounds=18))
    p, n = front(b, 1.385); P.append(disc(p + n * .034, n, V(0, 1, 0), (.050, .062), .012, 'sigilframe', 'chest', 'square', 2.6))
    for s in 'LR':
        P += boot(b, s); P += greave(b, s); P += bracer(b, s, ('bracer', 'trim2'), .10, .92, .016, .016); big = s == 'R'; k = 1. if big else .8
        for a0, a1, o_, q in ((-.30, .80, .050 * k, 1.05 * k), (.42, 1.10, .036 * k, 1.0 * k), (.86, 1.46, .024 * k, .95 * k)): g, G, W = dome(b, s, a0, a1, -q, q, o_, 'plate2', .007, 19, 8, .5 if a0 < 0 else .25, 2.2, .08, .026 if big else .014); P += [g, rim(G, W, 'trim2', .0062, .002, 'u' if a0 > 0 else 'v')]
        if big:  # swept crest over the sword shoulder
            c = b.J['armUpR'] + V(.02, 0, 0)
            for q, h in ((-.6, .075), (-.2, .10), (.2, .10), (.6, .075)): o = c + V(-.01, .135, q * .14); P.append(tube([o, o + V(-.02, h * .5, q * .02), o + V(-.055, h, q * .05)], .013, 'trim2', 6, 'clavR', .8, .5, taper=np.array([1.2, .8, .08])))
    P += tassets(b, ((.55, .6, .24, .038), (-.55, .6, .24, .038), (1.35, .75, .26, .036), (-1.35, .75, .26, .036), (2.25, .75, .24, .038), (-2.25, .75, .24, .038)), mat='plate2', edge='trim2')
    f = BASE | {'hood': lambda n: m_cloth(n, 0x4a4238, 0x9a8d78, 'hessian_230', 6., .35, .8), 'tunic': lambda n: m_cloth(n, 0x2e2a26, 0x5c5347, 'hessian_230', 6., .3), 'plate2': lambda n: m_metal(n, 0x4c4233, 0xa08d68, 'pauldron', rough=.5), 'trim2': lambda n: m_metal(n, 0x93723a, 0xdcb870, rough=.32), 'bracer': lambda n: m_metal(n, 0x4a3f2f, 0xa08d68, 'bracer', rough=.5)} | SPEAR | SWORD
    return {'skin': skin_parts(b), 'hair': [], 'outfit': P, 'mats': f, 'props': {'spear': spear(1.02, True), 'shield': shield()}}


def spear(tip=1.12, royal=False):
    """Leaf-bladed spear with barbs at the neck and a spiked butt. Origin where the right hand holds it."""
    m = 'gold2' if royal else 'steel'; P = []; Pt = lambda x, y, z: V(z, x, y); z0 = tip - .34; butt = -.78
    P.append(lathe([(.0145, butt + .1), (.016, -.3), (.0165, 0), (.0155, .3), (.014, z0)], 'shaft', axis=(0, 0, 1), hint=(1, 0, 0), sides=10, scale=.7))
    leaf = [(0, tip), (.020, tip - .10), (.036, tip - .19), (.030, tip - .25), (.014, tip - .30), (.014, z0 - .02)]; leaf += [(-x, y) for x, y in leaf[:0:-1]]; P += extrude(leaf, .013, 'steel', 'steel', .008, scale=1.6, pt=Pt)
    for s in (1, -1): barb = [(s * .010, z0 + .01), (s * .035, z0 + .035), (s * .062, z0 + .085), (s * .050, z0 + .030), (s * .030, z0 - .015), (s * .010, z0 - .03)]; P += extrude(barb, .012, m, None, .003, scale=1.2, pt=Pt)
    P.append(lathe([(.0145, butt + .11), (.021, butt + .10), (.019, butt + .06), (.001, butt)], m, axis=(0, 0, 1), hint=(1, 0, 0), sides=8, scale=1.))
    for z, h in ((z0 - .05, .035), (.12, .02), (-.12, .02), (-.45, .03)): P.append(lathe([(.0155, z), (.021, z + .003), (.021, z + h), (.0155, z + h + .003)], 'gold2', axis=(0, 0, 1), hint=(1, 0, 0), sides=12, scale=.8))
    k = np.linspace(0, 1, 60); q = np.stack([np.cos(k * 40) * .0175, np.sin(k * 40) * .0175, -.10 + .20 * k], 1); P.append(ribbon(q, np.tile(V(0, 0, 1), (60, 1)), .026, 'gripwrap', .003, scale=.8))
    for p in P: p.w = np.zeros((len(p.v), 1))
    return P


def shield():
    """Tall hexagonal guard shield. Long axis along +Z (thumb side), face toward +X (back of the hand)."""
    Pt = lambda x, y, z: V(z + .085 - 1.1 * x * x - .10 * (y - .02) ** 2, x, y); w = .27; o = [(0, .66), (w * .62, .60), (w, .46), (w, -.34), (w * .55, -.60), (0, -.76), (-w * .55, -.60), (-w, -.34), (-w, .46), (-w * .62, .60)]; P = []
    nu, nv = 17, 31; f = lambda t: np.interp(t, [-.76, -.60, -.34, .46, .60, .66], [.0, w * .55, w, w, w * .62, 0]); G = np.array([[Pt(u * f(t), t, .010) for t in np.linspace(-.76, .66, nv)] for u in np.linspace(-1, 1, nu)]); g = grid(G, 'shieldface', None, False, .014, 2.6); uv = np.stack([.5 + (G[..., 1] / w) * .5, (G[..., 2] + .76) / 1.42], -1).reshape(-1, 2); g.uv = np.vstack([uv, uv]); P.append(g)
    edge = []; 
    for a, c in zip(o, o[1:] + o[:1]): edge += [np.array(a) * (1 - t) + np.array(c) * t for t in np.linspace(0, 1, 7)[:-1]]
    edge.append(np.array(o[0])); P.append(tube([Pt(x, y, .004) for x, y in edge], .013, 'gold2', 8, None, 1.)); P.append(disc(Pt(0, .02, .012), V(1, 0, 0), V(0, 0, 1), (.075, .105), .022, 'sigilframe', None, 'square', 2.4))
    P.append(tube([V(.06, 0, -.07), V(.0, 0, -.06), V(0, 0, .06), V(.06, 0, .07)], .011, 'gripwrap', 7, None, .5))
    for p in P: p.w = np.zeros((len(p.v), 1))
    return P


SPEAR = SWORD | {'shaft': lambda n: m_leather(n, 0x241811, 0x4f3826), 'shieldface': lambda n: m_metal(n, 0x5e4a2a, 0xc09a58, 'shield', rough=.38, relief=1.6)}
PEOPLE = {'ade': ade, 'soldier': soldier, 'brute': brute, 'guardian': guardian}
