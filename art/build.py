"""Builds one rigged, textured GLB:  python art/build.py ade [--fast]"""
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from forge import *
import skinpaint
from looks import LOOKS, META
from people import PEOPLE

kind = sys.argv[1]; fast = '--fast' in sys.argv; M = META[kind]; t0 = time.time()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = f'/tmp/koa-{kind}'; os.makedirs(TMP, exist_ok=True); os.makedirs(f'{ROOT}/public/models', exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); ornaments.make()
b = Body(LOOKS[kind]); D = PEOPLE[kind](b)
hair_names = list(D.get('bones', {}))
if hair_names: b.names += hair_names; [b.ix.setdefault(n, len(b.ix)) for n in hair_names]; b.W = np.hstack([b.W, np.zeros((len(b.W), len(hair_names)))])
for g in ('skin', 'hair', 'outfit'):
    for p in D[g]:
        if isinstance(p.w, tuple): w = np.zeros((len(p.v), len(b.names))); w[:, -len(hair_names):] = p.w[1]; p.w = w / w.sum(1, keepdims=True)
        elif isinstance(p.w, np.ndarray) and p.w.shape[1] < len(b.names): p.w = np.hstack([p.w, np.zeros((len(p.w), len(b.names) - p.w.shape[1]))])
fns = dict(D['mats']); mats = {}
def mat(k):
    m = bpy.data.materials.new(k); m.use_nodes = True; m['kind'] = k; return m
ims = {}; objs = []
def hush(o):
    """Thousands of tiny whiskers share one dark patch of the hair, so they cost no texture and never pick up a neighbour's colour."""
    me = o.data; k = [m['kind'] for m in me.materials]
    if 'beard' not in k or 'hair' not in k: return
    L = me.uv_layers['atlas'].data; big = max((p for p in me.polygons if p.material_index == k.index('hair')), key=lambda p: p.area); c = sum((L[i].uv for i in big.loop_indices), L[big.loop_indices[0]].uv * 0) / len(big.loop_indices)
    for p in me.polygons:
        if p.material_index == k.index('beard'):
            for i in p.loop_indices: L[i].uv = c
size = lambda n: n // 2 if fast else n

# Skin, eyes, locs and beard share one atlas so close-ups stay sharp
eyes = []
for s in ('l', 'r'):
    F = b.F[f'helper-{s}-eye']; ids = sorted({i for f in F for i, _ in f}); m = {a: k for k, a in enumerate(ids)}
    eyes.append(Part(b.v[ids], [[m[i] for i, _ in f] for f in F], None, 'eye', 'head', [b.vt[t] for f in F for _, t in f], 1.2))
nskin = sum(len(p.v) for p in D['skin']); ids = np.concatenate([sorted({i for f in F for i, _ in f}) for F, _ in D.get('skinfaces', [])]) if D.get('skinfaces') else None
parts = D['skin'] + eyes + D['hair']; fns |= skinpaint.nodes(D, b, M)
for k in {p.mat for p in parts}: mats[k] = mat(k)
skin = to_object('body', parts, mats, b)
# Expressions for close-ups and combat strain
if M.get('face', True):
    U = 'expression/units/african/'; n = len(b.v)
    keys = {'blink': {U + 'eye-left-closure': 1, U + 'eye-right-closure': 1}, 'fierce': {U + 'eyebrows-left-down': .9, U + 'eyebrows-right-down': .9, U + 'nose-compression': .6, U + 'mouth-upward-retraction': .5, U + 'eye-left-slit': .25, U + 'eye-right-slit': .25}, 'shout': {U + 'mouth-open': .8, U + 'mouth-upward-retraction': .7, U + 'mouth-depression-retraction': .5}}
    skin.shape_key_add(name='Basis', from_mix=False); tree = b.tree
    base = np.vstack([p.v for p in parts]); d, near = b.tree.query(base); near = b.used[near]; soft = np.concatenate([np.full(len(p.v), 1. if p.mat in ('skin', 'beard') else 0.) for p in parts])
    for k, mix in keys.items():
        delta = mh.morph_delta(mix, n)[near] * soft[:, None]; sk = skin.shape_key_add(name=k, from_mix=False); sk.value = 0; sk.data.foreach_set('co', B2(base + delta).ravel())
pack(skin, .002); hush(skin); ims = bake(skin, size(M['skinTex']), f'{kind}_body', fns, 4 if fast else 10)
skinpaint.paint(skin, ims, b, D, M, size(M['skinTex'])); print('skin', round(time.time() - t0)); final_material(skin, f'{kind}_body', ims, TMP)

fit_mats = {k: mat(k) for k in {p.mat for p in D['outfit']}}; fit = to_object('outfit', D['outfit'], fit_mats, b); pack(fit, .0022)
ims = bake(fit, size(M['fitTex']), f'{kind}_outfit', fns, 4 if fast else 12)
if 'post' in D: D['post'](fit, ims, b)
final_material(fit, f'{kind}_outfit', ims, TMP); print('outfit', round(time.time() - t0))
objs = [skin, fit]
for name, prt in D.get('props', {}).items():  # held items keep their own origin and are attached by the game
    ms = {k: mat(k) for k in {p.mat for p in prt}}; o = to_object(name, prt, ms, type('n', (), {'names': [], 'ix': {}})); o.vertex_groups.clear(); pack(o, .003); ii = bake(o, size(M.get('propTex', 1024)), f'{kind}_{name}', fns, 8, name in M.get('glowProps', ())); final_material(o, f'{kind}_{name}', ii, TMP); objs.append(o)
rig = armature(b, D.get('bones')); rig['kind'] = kind; rig['height'] = float(b.v[b.used][:, 1].max())
props = [o for o in objs if o.name in D.get('props', {})]
export(f'{ROOT}/public/models/{kind}.glb', rig, [o for o in objs if o not in props])
for o in props: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.export_scene.gltf(filepath=f'{ROOT}/public/models/{kind}-{o.name}.glb', export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_animations=False)
tri = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs}; print(kind, tri, round(os.path.getsize(f'{ROOT}/public/models/{kind}.glb') / 1e6, 2), 'MB', round(time.time() - t0), 's')
for n, a in M.get('cloth', {}).items(): ornaments.cloth(n, *a).save(f'{ROOT}/public/models/{kind}-cloth-{n}.webp', quality=88)
bpy.ops.wm.save_as_mainfile(filepath=f'{TMP}/{kind}.blend')
