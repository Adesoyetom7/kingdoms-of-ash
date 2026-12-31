"""Skin is painted by position on the head and body, so scars, beard shadow and lashes land where the sheets put them."""
import numpy as np, bpy
from PIL import Image
from forge import *
MHSKIN = os.environ.get('MHSKIN', os.path.expanduser('~/art/npm/makehuman-data/package/public/data/skins'))


def nodes(D, b, M):
    def skin(n):
        t = n.new('TexImage', {'Vector': n.new('UVMap', uv_map='part').outputs[0]}); t.interpolation = 'Cubic'; t.image = bpy.data.images.load(f'{MHSKIN}/{M.get("skin", "young_african_male/textures/young_darkskinned_male_diffuse.png")}', check_existing=True)
        g = n.noise(260., 5., .7); pores = n.new('TexVoronoi', {'Scale': 900.}).outputs[0]; big = n.noise(22., 4.)
        c = n.mix(n.math('MULTIPLY', n.ramp(big, .35, .75), .22), t.outputs[0], (.25, .11, .055), 'MIX'); r = n.math('ADD', .43, n.math('MULTIPLY', g, .2))
        return c, r, 0., n.math('ADD', n.math('MULTIPLY', g, .7), n.math('MULTIPLY', pores, .35)), .0006
    def tendril(n): v = n.new('SeparateXYZ', {0: n.new('UVMap', uv_map='part').outputs[0]}).outputs[1]; g = n.noise(70., 4.); return n.mix(n.ramp(v, .0, .5), (.05, .028, .026), n.mix(g, (.22, .018, .012), (.45, .05, .03))), .45, 0., g, .002
    return {'skin': skin, 'tendril': tendril, 'eye': lambda n: ((.62, .56, .5), .06, 0., 0., .0001)}


def positions(o, size):
    """Bake where every texel sits on the character."""
    im = bpy.data.images.new('pos', size, size, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; keep = []
    for m in o.data.materials:
        n = N(m); g = n.new('NewGeometry').outputs['Position']; out = n.new('OutputMaterial', {0: n.new('Emission', {0: n.new('VectorMath', {0: g, 1: (2., 2., .5)}, operation='ADD').outputs[0]}).outputs[0]}); t = n.new('TexImage'); t.image = im; n.nt.nodes.active = t
    bpy.context.scene.cycles.samples = 1; bpy.ops.object.bake(type='EMIT'); p = pixels(im)[..., :3] - np.array([2., 2., .5]); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def tags(o, size, names):
    im = bpy.data.images.new('tag', size, size, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in o.data.materials: n = N(m); v = (names.index(m['kind']) + 1) / 16 if m['kind'] in names else 0.; n.new('OutputMaterial', {0: n.new('Emission', {0: (v, v, v)}).outputs[0]}); t = n.new('TexImage'); t.image = im; n.nt.nodes.active = t
    bpy.ops.object.bake(type='EMIT'); return np.rint(pixels(im)[..., 0] * 16).astype(int)


def seg(P, pts, w):
    """Soft distance to a polyline in space."""
    d = np.full(P.shape[:2], 9.)
    for a, c in zip(pts[:-1], pts[1:]):
        a, c = np.array(a), np.array(c); ab = c - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)[..., None]; d = np.minimum(d, np.linalg.norm(P - a - ab * t, axis=-1))
    return np.clip(1 - d / w, 0, 1)


def paint(o, ims, b, D, M, size):
    kinds = ['skin', 'eye', 'tendril']; P = positions(o, size); T = tags(o, size, kinds); rgb = pixels(ims['color']); orm = pixels(ims['orm']); nor = pixels(ims['normal']); sk = T == 1
    r = np.random.default_rng(3); fine = r.random((size, size)); fib = np.asarray(Image.fromarray((r.random((size // 2, size // 2)) * 255).astype('uint8')).resize((size, size), 2), float) / 255
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(x); eye = b.v[sorted({i for f in b.F['helper-l-eye'] for i, _ in f})]; ec = eye.mean(0); er = (eye[:, 1].max() - eye[:, 1].min()) / 2; surf = lambda px, py: front_pt(b, px, py)
    tint = np.array(M.get('tint', (1, 1, 1)))
    if 'grey' in M: g_ = rgb[..., :3].mean(-1, keepdims=True); rgb[sk, :3] = (rgb[..., :3] * (1 - M['grey']) + g_ * M['grey'])[sk]
    rgb[sk, :3] = np.clip(rgb[sk, :3] ** M.get('gamma', 1.) * tint, 0, 1)
    orm[..., 1] = np.where(sk, np.clip(orm[..., 1] + M.get('rough', 0), 0, 1), orm[..., 1])
    if 'grey' in M: stain = np.clip(np.sin(P[..., 0] * 31 + 3 * np.sin(P[..., 1] * 13)) * np.sin(P[..., 1] * 27 + 2 * np.sin(P[..., 2] * 19)) * .5 + .5, 0, 1); rgb[sk, :3] *= (.62 + .5 * stain * fib + .12 * fib)[sk][:, None]
    def blend(mask, col, k=1.): m = (np.clip(mask, 0, 1) * k * sk)[..., None]; rgb[..., :3] = rgb[..., :3] * (1 - m) + np.array(col) * m
    if M.get('face', True):
        lip = D.get('lip', ec[1] - .062); H = z > .05
        # brows: thick, straight, low toward the nose
        bx = (ax - .012) / .042; brow_y = b.brow(ax); br = np.clip(1.25 - np.abs(y - brow_y) / (.0062 - .003 * np.clip(bx, 0, 1)), 0, 1) * np.clip(bx * 6, 0, 1) * np.clip((1.05 - bx) * 5, 0, 1) * H
        blend(br * (.55 + .6 * fib), M.get('brow', (.012, .008, .006)), .93)
        # lash line and socket shade
        ring = np.linalg.norm(np.stack([ax - ec[0], (y - ec[1]) * 1.0], -1), axis=-1); blend(np.exp(-((ring / .021) ** 4)) * (z > ec[2] - .012) * H, (.02, .009, .006), .34)
        if M.get('beard', True):
            c = M.get('beardcol', (.010, .007, .006)); full = M.get('fullbeard', 0.)
            mo = np.clip(1.15 - np.abs(y - (lip + .0155 - 9. * ax ** 2)) / .0045, 0, 1) * np.clip((.033 - ax) / .005, 0, 1) * (ax > .0025) * H; go = np.clip((.031 + .04 * full - ax) / .006, 0, 1) * np.clip((lip - .009 - y) / .004, 0, 1) * (y > lip - .075) * (z > .045)
            side_ = np.clip(1.2 - np.abs(ax - .0325 - .2 * (lip + .006 - y)) / .0035, 0, 1) * np.clip((lip + .010 - y) / .004, 0, 1) * np.clip((y - lip + .022) / .012, 0, 1) * H * .45; stub = np.clip((lip + .005 + .45 * np.clip(.09 - z, 0, .1) - y) / .02, 0, 1) * (y > lip - .085) * (z > -.01)
            blend(stub * (.3 + .7 * fib), c, .30 + .55 * full); blend(np.maximum(np.maximum(mo, side_), go) * (.55 + .55 * fib), c, .88)
        if 'fade' in M:  # shaved sides with a soft edge under the locs
            hl = np.clip((y - (ec[1] + .058 - .55 * np.clip(.085 - z, 0, .2))) / .012, 0, 1) * (z < .108); sideb = np.clip((.030 - z) / .012, 0, 1) * np.clip((y - ec[1] + .028) / .012, 0, 1) * (ax > .055) * (z > -.12); back = (z < -.005) * np.clip((y - ec[1] + .055) / .02, 0, 1)
            rgb_f = np.maximum(np.maximum(hl, sideb), back); ear = (ax > .073) & (y < ec[1] + .025) & (y > ec[1] - .05) & (z > -.035) & (z < .035); rgb_f = rgb_f * ~ear; blend(rgb_f * (.5 + .55 * fib), (.012, .009, .008), M['fade'])
        for pts, w in M.get('scars', []):
            q = [surf(px, ec[1] + py) for px, py in pts]; s = seg(P, q, w); blend(s ** .6, (.05, .012, .008), .85); blend(np.clip(seg(P, q, w * 2.4) - s, 0, 1), (.42, .20, .12), .28); orm[..., 1] = orm[..., 1] * (1 - .35 * s)
        lips = np.exp(-(((y - lip - .001) / .0095) ** 4)) * np.exp(-((ax / .025) ** 4)) * (z > .088); blend(lips, M.get('lips', (.14, .045, .035)), .4); orm[..., 1] -= lips * .1 * sk
        hot = np.exp(-(((y - ec[1] + .022) / .024) ** 2)) * (z > .08); orm[..., 1] = np.where(sk, orm[..., 1] - .05 * hot, orm[..., 1])
        # eyes: warm dark iris, wet, a little tired
        e = T == 2; rr = np.linalg.norm(np.stack([ax - ec[0], y - ec[1]], -1), axis=-1); f = z > ec[2]; col = np.array([.50, .44, .39]) * (1 - .35 * np.clip((rr - .006) / .008, 0, 1))[..., None]; ir = np.clip((.0061 - rr) / .0006, 0, 1) * f; pu = np.clip((.0025 - rr) / .0004, 0, 1) * f
        g = M.get('iris', (.075, .028, .012)); col = col * (1 - ir[..., None]) + np.array(g) * (.6 + .9 * fib)[..., None] * (.5 + .5 * np.clip((.0061 - rr) / .002, 0, 1))[..., None] * ir[..., None]; col = col * (1 - pu[..., None]) + .003 * pu[..., None]; rgb[e, :3] = col[e] * M.get('eyedim', 1.); orm[e, 1] = .08; orm[e, 2] = 0; nor[e, :3] = (.5, .5, 1)
    if 'extra' in M: M['extra'](P, sk, rgb, orm, nor, b, fib)
    put(ims['color'], np.clip(rgb, 0, 1)); put(ims['orm'], np.clip(orm, 0, 1)); put(ims['normal'], nor)
    if 'glow' in M:
        gl = bpy.data.images.new('glow', size, size); a = np.ones((size, size, 4), np.float32); a[..., :3] = np.clip(M['glow'](P, T, b, fib, rgb), 0, 1); put(ims['color'], np.clip(rgb, 0, 1)); put(gl, a); ims['glow'] = gl


_fb = {}
def front_pt(b, x, y):
    if id(b) not in _fb: _fb[id(b)] = b.bvh(['head'], .4)
    h = _fb[id(b)].ray_cast(Vector((x, y, .5)), Vector((0, 0, -1)), 1.); return tuple(h[0]) if h[0] else (x, y, .1)


def veins(P, scale, width, seed=0):
    """Branching cracks: distance to the borders of a warped cell pattern in space."""
    from scipy.spatial import cKDTree
    g = np.random.default_rng(seed); lo, hi = np.array([-1.1, -.1, -.6]), np.array([1.1, 2.1, .6]); n = int(np.prod((hi - lo) * scale)); pts = lo + g.random((n, 3)) * (hi - lo); w = P + .35 / scale * np.stack([np.sin(P[..., 1] * scale * 2.1 + 1), np.sin(P[..., 2] * scale * 2.3), np.sin(P[..., 0] * scale * 1.9 + 2)], -1)
    d, _ = cKDTree(pts).query(w.reshape(-1, 3), k=2, workers=-1); return np.clip(1 - (d[:, 1] - d[:, 0]) / width, 0, 1).reshape(P.shape[:2])
