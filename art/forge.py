"""Mesh, material and baking toolkit behind every character. numpy for shapes, Blender for UVs, baking and GLB export."""
import math, os, sys
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
import mh, ornaments

TEX = os.environ.get('POLYHAVEN', os.path.expanduser('~/art/tex'))
V = lambda *a: np.array(a, float)
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)


# ---- Skeleton -----------------------------------------------------------------------------------------------
# game bone: (parent, MakeHuman joint, MakeHuman weight groups folded into it)
def bone_table():
    T = {'hips': (None, 'root', ['root', 'pelvis.L', 'pelvis.R']), 'spine': ('hips', 'spine04', ['spine05', 'spine04']), 'chest': ('spine', 'spine02', ['spine03', 'spine02', 'spine01', 'breast.L', 'breast.R']),
         'neck': ('chest', 'neck01', ['neck01', 'neck02', 'neck03']), 'head': ('neck', 'head', ['head', 'jaw', 'eye', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'temporalis', 'tongue', 'special'])}
    for s in 'LR':
        T |= {f'clav{s}': ('chest', f'clavicle.{s}', [f'clavicle.{s}', f'shoulder01.{s}']), f'armUp{s}': (f'clav{s}', f'upperarm01.{s}', [f'upperarm01.{s}']), f'arm{s}': (f'armUp{s}', f'upperarm02.{s}', [f'upperarm02.{s}']),
              f'fore{s}': (f'arm{s}', f'lowerarm01.{s}', [f'lowerarm01.{s}']), f'foreTw{s}': (f'fore{s}', f'lowerarm02.{s}', [f'lowerarm02.{s}']), f'hand{s}': (f'foreTw{s}', f'wrist.{s}', [f'wrist.{s}'] + [f'metacarpal{i}.{s}' for i in range(1, 5)])}
        for f in range(1, 6):
            for j in range(1, 4): T[f'finger{f}{"abc"[j-1]}{s}'] = (f'hand{s}' if j == 1 else f'finger{f}{"abc"[j-2]}{s}', f'finger{f}-{j}.{s}', [f'finger{f}-{j}.{s}'])
        T |= {f'legUp{s}': ('hips', f'upperleg01.{s}', [f'upperleg01.{s}']), f'leg{s}': (f'legUp{s}', f'upperleg02.{s}', [f'upperleg02.{s}']), f'shin{s}': (f'leg{s}', f'lowerleg01.{s}', [f'lowerleg01.{s}', f'lowerleg02.{s}']),
              f'foot{s}': (f'shin{s}', f'foot.{s}', [f'foot.{s}']), f'toe{s}': (f'foot{s}', f'toe3-1.{s}', [f'toe{i}-{j}.{s}' for i in range(1, 6) for j in range(1, 4)])}
    return T


class Body:
    """The sculpted human: vertices, joints and skin weights on the game's bones."""
    def __init__(s, look, scale=1.0):
        v = mh.shape(look); _, s.vt, s.F = mh.load_base()
        s.used = np.unique([i for f in s.F['body'] for i, _ in f]); lo = v[s.used][:, 1].min()
        s.rest = mh.joint(v, 'upperleg01.L')[2]
        s.v = v - [0, lo, s.rest]; s.T = bone_table(); s.names = list(s.T); s.ix = {n: i for i, n in enumerate(s.names)}
        s.J = {n: mh.joint(s.v, j) for n, (_, j, _) in s.T.items()}
        s.J['hips'] = (s.J['legUpL'] + s.J['legUpR']) / 2 + [0, .02, 0]
        s.tail = {n: mh.joint(s.v, j, 'tail') for n, (_, j, _) in s.T.items()}
        _, w = mh.skeleton(); s.W = np.zeros((len(v), len(s.names)))
        for g, rows in w.items():
            hit = next((n for n, (_, _, gs) in s.T.items() if g in gs), None) or next((n for n, (_, _, gs) in s.T.items() if any(g.startswith(p) for p in gs)), None)
            for i, x in rows: s.W[i, s.ix[hit or 'head']] += x
        s.W /= s.W.sum(1, keepdims=True) + 1e-9
        me = [[i for i, _ in f] for f in s.F['body']]; s.quads = np.array([q if len(q) == 4 else q + [q[-1]] for q in me])
        fn = unit(np.cross(s.v[s.quads[:, 2]] - s.v[s.quads[:, 0]], s.v[s.quads[:, 3]] - s.v[s.quads[:, 1]])); s.n = np.zeros_like(s.v)
        for k in range(4): np.add.at(s.n, s.quads[:, k], fn)
        s.n = unit(s.n); e = s.v[sorted({i for f in s.F['helper-l-eye'] for i, _ in f})]; s.eye = e.mean(0); s.lip = mh.joint(s.v, 'oris05')[1] if 'oris05' in mh.skeleton()[0]['bones'] else s.eye[1] - .062; s.brow = lambda ax: s.eye[1] + .0195 + .0075 * np.clip((ax - .012) / .03, 0, 1) - .012 * np.clip((ax - .042) / .014, 0, 1); s.tree = cKDTree(s.v[s.used]); s.cache = {}
    def near(s, p, allow=None):
        """Skin weights borrowed from the closest skin."""
        idx, tree = s.used, s.tree
        if allow:
            key = tuple(allow)
            if key not in s.cache: k = s.used[s.W[s.used][:, [s.ix[a] for a in allow]].sum(1) > .5]; s.cache[key] = (k, cKDTree(s.v[k]))
            idx, tree = s.cache[key]
        d, i = tree.query(p, k=6); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True)
        return (s.W[idx[i]] * w[..., None]).sum(1)
    def part(s, bones, lim=.5):
        """Faces that mostly follow the given bones."""
        m = s.W[:, [s.ix[b] for b in bones]].sum(1) > lim
        return [f for f in s.F['body'] if all(m[i] for i, _ in f)]
    def bvh(s, bones, lim=.35):
        fs = s.part(bones, lim); return BVHTree.FromPolygons([tuple(p) for p in s.v], [[i for i, _ in f] for f in fs])


# ---- Shapes: every part is vertices, quads, per-vertex UV, a material and weights ------------------------------
class Part:
    def __init__(s, v, f, uv, mat, w=None, luv=None, scale=1.0, smooth=True): s.v, s.f, s.uv, s.mat, s.w, s.luv, s.scale, s.smooth = np.asarray(v, float), f, uv, mat, w, luv, scale, smooth


def grid(P, mat, w=None, close=False, th=0, scale=1.0, cap=False):
    """P[nu, nv, 3] becomes a sheet. close joins u. th gives it thickness along its normal."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    def sheet(Q, off, flip):
        q = np.arange(nu * nv).reshape(nu, nv) + off
        a, b, c, d = q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]; f = np.stack([a, b, c, d], -1).reshape(-1, 4); return f[:, ::-1] if flip else f
    u, t = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij'); uv = np.stack([u, t], -1).reshape(-1, 2)
    if not th: return Part(P.reshape(-1, 3), sheet(P, 0, False).tolist(), uv, mat, w, scale=scale)
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    if close: du[0] = du[-1] = P[1] - P[-2]
    N = unit(np.cross(du, dv)); I = P - N * th; n = nu * nv
    f = sheet(P, 0, False).tolist() + sheet(I, n, True).tolist(); q = np.arange(n).reshape(nu, nv)
    edges = [q[:, 0][::-1], q[:, -1]] + ([] if close else [q[0], q[-1][::-1]])
    for e in edges: f += [[int(e[i]), int(e[i + 1]), int(e[i + 1] + n), int(e[i] + n)][::-1] for i in range(len(e) - 1)]
    return Part(np.vstack([P.reshape(-1, 3), I.reshape(-1, 3)]), f, np.vstack([uv, uv]), mat, w, scale=scale)


def frame(axis, hint):
    z = unit(axis); x = unit(np.cross(hint, z)); return x, np.cross(z, x), z


def smooth(R, k, wrap=True):
    for _ in range(k):
        a = (np.roll(R, 1, 0) + np.roll(R, -1, 0)) / 2 if wrap else R
        p = np.pad(R, ((0, 0), (1, 1)), 'edge'); R = R * .4 + a * .3 + (p[:, :-2] + p[:, 2:]) / 2 * .3
    return R


def wrap(bvh, A, B, hint, mat, off=.01, t0=0., t1=1., nu=28, nv=12, th=.004, bag=None, rounds=3, w=None, arc=(0, 2 * math.pi), scale=1., far=.45):
    """A sleeve around a limb or the waist: measures the body by ray casting, then adds cloth or plate on top.
    off and bag may be functions of (angle, t). Angle 0 faces `hint`."""
    A, B = np.asarray(A, float), np.asarray(B, float); x, y, z = frame(B - A, hint); closed = arc[1] - arc[0] > 6.28
    th_ = np.linspace(*arc, nu); ts = np.linspace(t0, t1, nv); R = np.zeros((nu, nv))
    for j, t in enumerate(ts):
        c = A + (B - A) * t
        for i, a in enumerate(th_):
            d = y * math.cos(a) + x * math.sin(a); h = bvh.ray_cast(Vector(c + d * far), Vector(-d), far)
            R[i, j] = far - h[3] if h[0] is not None else np.nan
    if np.isnan(R).any(): R = np.where(np.isnan(R), np.nanmedian(R, axis=0, keepdims=True), R)
    if closed: R[-1] = R[0]; S = smooth(R[:-1], rounds); R = np.vstack([S, S[:1]])
    else: R = smooth(R, rounds, False)
    TH, TT = np.meshgrid(th_, (ts - t0) / (t1 - t0 or 1), indexing='ij'); ev = lambda f: f(TH, TT) if callable(f) else f
    R = R + ev(off) + (ev(bag) if bag else 0); D = y * np.cos(TH)[..., None] + x * np.sin(TH)[..., None]
    return grid((A + (B - A) * ts[:, None])[None] + D * R[..., None], mat, w, closed, th, scale)


def ribbon(path, side, width, mat, th=.004, w=None, closed=False, scale=1., arch=.0):
    """A flat strap along a path. side[i] is the width direction."""
    p = np.asarray(path, float); s_ = unit(np.asarray(side, float)); k = np.array([-.5, -.46, 0, .46, .5]); t = unit(np.gradient(p, axis=0)); n = unit(np.cross(s_, t))
    P = p[:, None] + s_[:, None] * (k * width)[None, :, None] + n[:, None] * (np.array([-.6, 0, .1, 0, -.6]) * th + np.array([0, 0, arch, 0, 0]))[None, :, None]
    return grid(P[:, ::-1], mat, w, closed, th, scale)


def strap(bvh, c, normal, start, width, mat, off=.012, n=56, th=.005, arc=(0, 2 * math.pi), w=None, scale=1., rounds=3):
    """A belt around the body in the plane through c, laid on the skin by ray casting."""
    nrm = unit(np.asarray(normal, float)); x = unit(start - nrm * np.dot(start, nrm)); y = np.cross(nrm, x); a = np.linspace(*arc, n); R = []
    for t in a:
        d = x * math.cos(t) + y * math.sin(t); h = bvh.ray_cast(Vector(np.asarray(c) + d * .5), Vector(-d), .5); R.append(.5 - h[3] if h[0] is not None else np.nan)
    R = np.array(R); ok = ~np.isnan(R); R = np.interp(np.arange(n), np.arange(n)[ok], R[ok])
    for _ in range(rounds): q = np.pad(R, 1, 'wrap' if arc[1] - arc[0] > 6.28 else 'edge'); R = np.maximum(R, (q[:-2] + q[2:]) / 2 * .7 + R * .3)
    D = np.outer(np.cos(a), x) + np.outer(np.sin(a), y); return ribbon(np.asarray(c) + D * (R + off)[:, None], np.tile(nrm, (n, 1)), width, mat, th, w, arc[1] - arc[0] > 6.28, scale)


def tube(path, r, mat, sides=7, w=None, scale=1., flat=1., seed=0, taper=None, twist=0.):
    p = np.asarray(path, float); n = len(p); t = unit(np.gradient(p, axis=0)); h = V(0, 0, 1) if abs(t[0][2]) < .9 else V(1, 0, 0); r = np.broadcast_to(r, (n,)) * (taper if taper is not None else 1)
    P = np.zeros((sides + 1, n, 3)); x = unit(np.cross(h, t[0]))
    for i in range(n):
        x = unit(x - t[i] * np.dot(x, t[i])); y = np.cross(t[i], x)
        for k in range(sides + 1): a = 2 * math.pi * k / sides + twist * i; P[k, i] = p[i] + (x * math.cos(a) + y * math.sin(a) * flat) * r[i]
    return grid(P, mat, w, False, 0, scale)


def shell(body, bones, mat, off=.008, lim=.5, keep=None, w=None, scale=1.):
    """Cloth cut from the skin itself, pushed outward."""
    fs = [f for f in body.part(bones, lim) if keep is None or keep(body.v[[i for i, _ in f]].mean(0))]
    ids = sorted({i for f in fs for i, _ in f}); m = {a: b for b, a in enumerate(ids)}; v = body.v[ids]; o = np.array([off(p, n) for p, n in zip(v, body.n[ids])]) if callable(off) else off
    return Part(v + body.n[ids] * np.reshape(o, (-1, 1)), [[m[i] for i, _ in f] for f in fs], None, mat, w if w is not None else body.W[ids], [body.vt[t] for f in fs for _, t in f], scale)


def lathe(prof, mat, c=(0, 0, 0), axis=(0, 1, 0), sides=20, w=None, scale=1., sq=(1, 1), hint=(0, 0, 1)):
    x, y, z = frame(V(*axis), V(*hint)); prof = np.array(prof, float); a = np.linspace(0, 2 * math.pi, sides + 1)
    P = np.array([[np.array(c) + (x * math.sin(t) * sq[0] + y * math.cos(t) * sq[1]) * r + z * h for r, h in prof] for t in a]); return grid(P, mat, w, True, 0, scale)


def disc(c, nrm, up, r, th, mat, w=None, shape='round', scale=1.):
    """A cast medallion whose face carries the full ornament image."""
    n = unit(np.asarray(nrm, float)); u = unit(up - n * np.dot(up, n)); r_ = np.cross(u, n); r = np.broadcast_to(r, (2,)); k = 24 if shape == 'round' else 4
    v, uv, f = [], [], []
    for ring, (s_, h) in enumerate(((0, 1.25), (.5, 1.2), (.9, 1.), (1., .55), (1., -.3))):
        for i in range(k): a = 2 * math.pi * i / k; q = V(math.sin(a), math.cos(a)); v.append(np.asarray(c) + (r_ * q[0] * r[0] + u * q[1] * r[1]) * s_ + n * th * h); uv.append([.5 + q[0] * .5 * s_, .5 + q[1] * .5 * s_])
        if ring: b = (ring - 1) * k; f += [[b + i, b + k + i, b + k + (i + 1) % k, b + (i + 1) % k][::-1] for i in range(k)]
    return Part(v, f, np.array(uv), mat, w, scale=scale, smooth=shape == 'round')


def extrude(poly, depth, mat, face=None, bevel=.004, w=None, scale=1., pt=lambda x, y, z: V(x, y, z), crown=0.):
    """A flat silhouette cast in metal: bevelled rim, both faces, UVs across the outline's bounding box. pt maps (x, y, depth) to space."""
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(poly, float); area = (p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum(); p = p if area > 0 else p[::-1]; n = len(p); lo, hi = p.min(0), p.max(0)
    e = unit(np.roll(p, -1, 0) - p); nr = np.stack([e[:, 1], -e[:, 0]], 1); m = unit(nr + np.roll(nr, 1, 0)); inn = p - m * bevel; tri = [list(t) for t in tessellate_polygon([[Vector((*q, 0)) for q in inn]])]; out = []
    for s_ in (1, -1):
        d = depth / 2 * s_; a = np.vstack([p, inn]); v = [pt(q[0], q[1], d * (.45 if i < n else 1)) for i, q in enumerate(a)]; uv = (a - lo) / (hi - lo); rim = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        f1 = [[n + i for i in t] for t in tri]
        for fs, mm in ((rim, mat), (f1, face or mat)):
            q = []
            for t in fs:
                A, B_, C = (a[t[k]] for k in range(3)); ccw = (B_[0] - A[0]) * (C[1] - A[1]) - (B_[1] - A[1]) * (C[0] - A[0]) > 0; q.append(t if ccw == (s_ > 0) else t[::-1])
            out.append(Part(v, q, uv, mm, w, scale=scale, smooth=False))
    a = [pt(*q, depth * .225) for q in p]; b = [pt(*q, -depth * .225) for q in p]; out.append(Part(a + b, [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)], np.zeros((2 * n, 2)), mat, w, scale=scale * .4, smooth=False)); return out


# ---- Materials ----------------------------------------------------------------------------------------------
class N:
    """Small helper so node trees read like expressions."""
    def __init__(s, mat): s.nt = mat.node_tree; s.nt.nodes.clear()
    def new(s, t, ins=None, **kw):
        n = s.nt.nodes.new('ShaderNode' + t)
        for k, v in kw.items(): setattr(n, k, v)
        for k, v in (ins or {}).items(): s.set(n.inputs[k], v)
        return n
    def set(s, i, v):
        if hasattr(v, 'links'): s.nt.links.new(v, i)
        elif isinstance(v, tuple) and len(v) == 3 and i.type == 'RGBA': i.default_value = (*v, 1)
        else: i.default_value = v
    def math(s, op, a, b=0., clamp=False): return s.new('Math', {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        n = s.nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_factor = True; s.set(n.inputs[0], f); s.set(n.inputs[6], a); s.set(n.inputs[7], b); return n.outputs[2]
    def noise(s, scale, detail=4., rough=.55, vec=None): return s.new('TexNoise', {'Scale': scale, 'Detail': detail, 'Roughness': rough, **({'Vector': vec} if vec else {})}).outputs[0]
    def ramp(s, f, a, b): return s.new('MapRange', {'Value': f, 'From Min': a, 'From Max': b}, clamp=True).outputs[0]
    def pos(s, sc=1.):
        g = s.new('NewGeometry').outputs['Position']; return s.new('VectorMath', {0: g, 'Scale': sc}, operation='SCALE').outputs[0]
    def scan(s, name, sc, kind='diff'):
        n = s.new('TexImage', {'Vector': s.pos(sc)}, projection='BOX', projection_blend=.3); n.image = bpy.data.images.load(f'{TEX}/{name}_{kind}_1k.jpg', check_existing=True)
        if kind != 'diff': n.image.colorspace_settings.name = 'Non-Color'
        return n.outputs[0]
    def bw(s, c): return s.new('RGBToBW', {0: c}).outputs[0]
    def art(s, name, rep=(1, 1)):
        uv = s.new('UVMap', uv_map='part').outputs[0]; uv = s.new('Mapping', {'Vector': uv, 'Scale': (*rep, 1)}).outputs[0]
        n = s.new('TexImage', {'Vector': uv}); n.image = bpy.data.images.load(f'{ornaments.OUT}/{name}.png', check_existing=True); n.image.colorspace_settings.name = 'Non-Color'; return n.outputs[0]
    def ao(s, d=.03): return s.new('AmbientOcclusion', {'Distance': d}, samples=6).outputs['AO']
    def worn(s, d=.006):
        """Bright where an edge sticks out and hands would have polished it."""
        return s.math('SUBTRACT', 1., s.new('AmbientOcclusion', {'Distance': d}, samples=6, inside=True).outputs['AO'])


def srgb(h): c = [((h >> k) & 255) / 255 for k in (16, 8, 0)]; return tuple(x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def m_metal(n, lo, hi, art=None, rep=(1, 1), rough=.36, dirt=(.018, .013, .010), metal=1., relief=1.):
    g = n.noise(38., 6.); big = n.noise(9., 3.); a = n.bw(n.art(art, rep)) if art else 0.
    c = n.mix(n.ramp(big, .3, .7), srgb(lo), srgb(hi)); hgt = n.math('MULTIPLY', g, .12)
    if art: c = n.mix(n.math('MULTIPLY', a, .75), n.mix(.45, c, dirt), n.mix(.25, c, srgb(hi))); hgt = n.math('ADD', hgt, n.math('MULTIPLY', a, relief))
    grime = n.math('MULTIPLY', n.ramp(n.ao(.035), .92, .35), n.ramp(g, .2, .7)); c = n.mix(grime, c, dirt); c = n.mix(n.math('MULTIPLY', n.ramp(n.worn(), .25, .8), .6), c, srgb(0xf2d49a) if metal > .5 else srgb(hi))
    scr = n.ramp(n.noise(120., 2., vec=n.new('Mapping', {'Vector': n.pos(1.), 'Scale': (1., 8., 1.), 'Rotation': (.4, .7, .2)}).outputs[0]), .62, .74); hgt = n.math('SUBTRACT', hgt, n.math('MULTIPLY', scr, .15))
    r = n.math('ADD', n.math('ADD', rough - .08, n.math('MULTIPLY', g, .22)), n.math('MULTIPLY', grime, .35)); return c, r, n.math('SUBTRACT', metal, n.math('MULTIPLY', grime, .75), True), hgt, .0025


def m_leather(n, lo, hi, art=None, rep=(1, 1), gold=None, scan='brown_leather'):
    s = n.bw(n.scan(scan, 6.)); g = n.noise(14., 5.); c = n.mix(n.ramp(n.math('ADD', n.math('MULTIPLY', s, 1.3), n.math('MULTIPLY', g, .5)), .2, .75), srgb(lo), srgb(hi)); hgt = n.math('MULTIPLY', s, .7)
    if art: a = n.bw(n.art(art, rep)); c = n.mix(n.math('MULTIPLY', a, n.ramp(n.noise(30.), .22, .42)), c, srgb(gold or hi)); hgt = n.math('ADD', hgt, n.math('MULTIPLY', a, .6))
    c = n.mix(n.math('MULTIPLY', n.ramp(n.worn(.005), .2, .8), .55), c, n.mix(.5, srgb(hi), srgb(0xc09a70))); c = n.mix(n.ramp(n.ao(.03), .9, .3), c, (.008, .006, .005))
    return c, n.math('ADD', .5, n.math('MULTIPLY', g, .3)), 0., hgt, .002


def m_inlay(n, lo, hi, gold, art, rep=(1, 1)):
    """Hardened leather with raised metal lines riveted over it."""
    c, r, _, h, d = m_leather(n, lo, hi); a = n.bw(n.art(art, rep)); g = n.noise(60., 4.); c = n.mix(a, c, n.mix(g, srgb(gold), n.mix(.45, srgb(gold), (.03, .02, .01)))); return c, n.mix(a, r, (.36, .36, .36)), n.math('MULTIPLY', a, .9), n.math('ADD', n.math('MULTIPLY', h, .5), n.math('MULTIPLY', a, 1.3)), .0026


def m_cloth(n, lo, hi, scan='hessian_230', sc=5., dust=.35, wrinkle=1., stain=None):
    s = n.bw(n.scan(scan, sc)); g = n.noise(7., 5.); f = n.noise(5.5, 3., vec=n.new('Mapping', {'Vector': n.pos(1.), 'Scale': (1.4, 5., 1.4), 'Rotation': (.35, .2, 0)}).outputs[0])
    c = n.mix(n.ramp(n.math('ADD', n.math('MULTIPLY', s, .5), n.math('MULTIPLY', g, .7)), .3, .85), srgb(lo), srgb(hi)); c = n.mix(n.math('MULTIPLY', n.ramp(n.noise(4., 4.), .5, .75), dust), c, srgb(0x8b7a66))
    if stain: c = n.mix(n.ramp(n.noise(5., 2.), .45, .62), c, srgb(stain))
    c = n.mix(n.ramp(n.ao(.04), .85, .25), c, (.006, .005, .005)); return c, .9, 0., n.math('ADD', n.math('MULTIPLY', f, 2.6 * wrinkle), n.math('MULTIPLY', s, .22)), .006


def m_hair(n, lo, hi, freq=95., tip=0x2c1a10):
    uv = n.new('UVMap', uv_map='part').outputs[0]; w = n.new('TexWave', {'Vector': n.new('Mapping', {'Vector': uv, 'Scale': (1., 5., 1.)}).outputs[0], 'Scale': 3., 'Distortion': 5., 'Detail': 3., 'Detail Scale': 2.}, bands_direction='DIAGONAL').outputs[1]
    s = n.noise(freq, 3.); k = n.new('TexVoronoi', {'Scale': 190.}).outputs[0]; v = n.new('SeparateXYZ', {0: uv}).outputs[1]; c = n.mix(n.math('MULTIPLY', w, s), srgb(lo), srgb(hi)); c = n.mix(n.math('MULTIPLY', n.ramp(v, .55, 1.), n.ramp(k, .25, .6)), c, srgb(tip)); c = n.mix(n.ramp(n.ao(.02), .8, .2), c, (.002, .002, .002)); return c, .68, 0., n.math('ADD', n.math('MULTIPLY', w, .7), n.math('ADD', n.math('MULTIPLY', s, .5), n.math('MULTIPLY', k, -.9))), .005


def m_flat(n, col, rough=.5, metal=0., bump=.1): g = n.noise(40., 4.); return n.mix(g, srgb(col), n.mix(.4, srgb(col), (.01, .01, .01))), rough, metal, n.math('MULTIPLY', g, bump), .002


# ---- Assembly -----------------------------------------------------------------------------------------------
B2 = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)  # game space to Blender space


def to_object(name, parts, mats, body):
    vs, fs, mi, uv, W, sm, sc, off = [], [], [], [], [], [], [], 0
    order = sorted({p.mat for p in parts})
    for p in parts:
        vs.append(p.v); fs += [[int(i) + off for i in dict.fromkeys(f)] for f in p.f]; mi += [order.index(p.mat)] * len(p.f); sm += [p.smooth] * len(p.f); sc += [p.scale] * len(p.f)
        k = 0
        for f in p.f:
            for i in dict.fromkeys(f): uv.append(p.luv[k] if p.luv is not None else p.uv[i]); k += 1
        w = p.w
        if w is None: w = body.near(p.v)
        elif isinstance(w, (list, tuple)): w = body.near(p.v, w)
        elif isinstance(w, str): x = np.zeros((len(p.v), len(body.names))); x[:, body.ix[w]] = 1; w = x
        W.append(w); off += len(p.v)
    me = bpy.data.meshes.new(name); me.from_pydata(B2(np.vstack(vs)).tolist(), [], fs); me.update()
    me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', sm)
    u = me.uv_layers.new(name='part'); u.data.foreach_set('uv', np.array(uv, float).ravel()); a = me.uv_layers.new(name='atlas'); a.data.foreach_set('uv', np.array(uv, float).ravel())
    for m in order: me.materials.append(mats[m])
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); W = np.vstack(W)
    idx = np.argsort(-W, 1)[:, :4]
    for b, n in enumerate(body.names):
        hit = np.nonzero((idx == b).any(1) & (W[:, b] > .004))[0]
        if len(hit):
            g = o.vertex_groups.new(name=n)
            for i in hit: g.add([int(i)], float(W[i, b]), 'REPLACE')
    at = me.attributes.new('uvscale', 'FLOAT', 'FACE'); at.data.foreach_set('value', sc)
    return o


def select(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


def pack(o, margin=.003, merge=True):
    """One atlas for the object: islands sized by real area times each part's own importance."""
    select(o); me = o.data; me.uv_layers.active = me.uv_layers['atlas']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if merge: bpy.ops.mesh.remove_doubles(threshold=.00004)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.loops); uv = np.zeros(n * 2); L = me.uv_layers['atlas'].data; L.foreach_get('uv', uv); uv = uv.reshape(-1, 2); s = np.zeros(len(me.polygons)); me.attributes['uvscale'].data.foreach_get('value', s)
    tot = np.zeros(len(me.polygons), int); me.polygons.foreach_get('loop_total', tot); uv *= np.repeat(s, tot)[:, None]; L.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=margin, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    me.attributes.remove(me.attributes['uvscale'])


def bake(o, size, name, fns, samples=12, glow=False):
    """fns: {material name: node function}. Returns base colour, normal and packed occlusion/roughness/metal images."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.render.bake.use_clear = True; select(o); o.data.uv_layers.active = o.data.uv_layers['atlas']
    outs = {}; ims = {k: bpy.data.images.new(f'{name}_{k}', size, size, alpha=False, float_buffer=False) for k in ('color', 'orm', 'normal') + (('glow',) if glow else ())}
    for k in ('orm', 'normal'): ims[k].colorspace_settings.name = 'Non-Color'
    for m in o.data.materials:
        n = N(m); c, r, me, h, depth, *gl = fns[m['kind']](n); out = n.new('OutputMaterial'); e1 = n.new('Emission', {0: c}); orm = n.new('CombineColor', {0: n.ramp(n.ao(.12), .0, 1.), 1: r, 2: me}); e2 = n.new('Emission', {0: orm.outputs[0]})
        b = n.new('Bump', {'Height': h, 'Distance': depth, 'Strength': 1.}); p = n.new('BsdfDiffuse', {'Normal': b.outputs[0]}); t = n.new('TexImage'); outs[m] = (n, out, {'color': e1, 'orm': e2, 'normal': p, 'glow': n.new('Emission', {0: gl[0] if gl else (0., 0., 0.)})}, t)
    for k in ims:
        for m, (n, out, e, t) in outs.items(): n.nt.links.new(e[k].outputs[0], out.inputs[0]); t.image = ims[k]; n.nt.nodes.active = t
        sc.cycles.samples = 4 if k == 'normal' else samples
        bpy.ops.object.bake(type='NORMAL' if k == 'normal' else 'EMIT', use_clear=True)
    return ims


def pixels(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def put(im, a): im.pixels.foreach_set(a.astype(np.float32).ravel()); im.update()


def final_material(o, name, ims, dirn, alpha=False, emissive=None):
    """Swap the authoring materials for one plain glTF PBR material."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); T = {}
    for k, im in ims.items():
        im.filepath_raw = f'{dirn}/{name}_{k}.png'; im.file_format = 'PNG'; im.save(); T[k] = n.new('TexImage'); T[k].image = im
    b = n.new('BsdfPrincipled'); out = n.new('OutputMaterial'); L = n.nt.links; L.new(b.outputs[0], out.inputs[0]); L.new(T['color'].outputs[0], b.inputs['Base Color'])
    s = n.new('SeparateColor', {0: T['orm'].outputs[0]}); L.new(s.outputs[1], b.inputs['Roughness']); L.new(s.outputs[2], b.inputs['Metallic']); L.new(n.new('NormalMap', {'Color': T['normal'].outputs[0]}).outputs[0], b.inputs['Normal'])
    if 'glow' in T: L.new(T['glow'].outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.
    o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons)); o.data.uv_layers.remove(o.data.uv_layers['part']); return m


def armature(body, extra=None):
    a = bpy.data.armatures.new('rig'); o = bpy.data.objects.new('rig', a); bpy.context.collection.objects.link(o); select(o); bpy.ops.object.mode_set(mode='EDIT')
    T = {n: (p, body.J[n], body.tail[n]) for n, (p, _, _) in body.T.items()} | (extra or {})
    for n, (p, h, t) in T.items():
        b = a.edit_bones.new(n); b.head = B2(np.asarray(h)); b.tail = B2(np.asarray(t)); b.use_deform = True
        if (b.tail - b.head).length < .01: b.tail = b.head + Vector((0, 0, .03))
        if p: b.parent = a.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT'); return o


def export(path, rig, objs):
    for o in objs: o.parent = rig; m = o.modifiers.new('rig', 'ARMATURE'); m.object = rig
    bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in [rig, *objs]]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_animations=False, export_morph=True, export_morph_normal=False, export_tangents=False, export_attributes=False, export_extras=True)
