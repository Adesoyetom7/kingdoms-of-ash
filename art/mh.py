"""Shapes the public-domain (CC0) MakeHuman base mesh into a character, and poses it on the game's own skeleton.

Space everywhere: metres, +Y up, +Z forward, +X the character's left. Blender's Z-up is applied only on export.
"""
import json, os, re
import numpy as np

MH = os.environ.get('MAKEHUMAN', '/home/user/makehumancommunity/makehuman/makehuman/data')
_cache = {}


def load_base():
    if 'base' in _cache: return _cache['base']
    v, vt, faces, group = [], [], {}, 'body'
    for line in open(f'{MH}/3dobjs/base.obj'):
        t = line.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': group = t[1]
        elif t[0] == 'f': faces.setdefault(group, []).append([tuple(int(i) - 1 for i in p.split('/')[:2]) for p in t[1:]])
    _cache['base'] = (np.array(v), np.array(vt), faces)
    return _cache['base']


def target(name):
    if name not in _cache:
        rows = [l.split() for l in open(f'{MH}/targets/{name}.target') if l.strip() and l[0] != '#']
        _cache[name] = (np.array([int(r[0]) for r in rows], int), np.array([[float(x) for x in r[1:4]] for r in rows]).reshape(-1, 3))
    return _cache[name]


def shape(mix):
    """mix: {target name: weight}. A name starting 'lr:' is applied to both sides."""
    v = load_base()[0].copy()
    for name, w in mix.items():
        names = [name]
        if name.startswith('lr:'):
            d, f = name[3:].split('/')
            names = [f'{d}/l-{f}', f'{d}/r-{f}']
        for n in names:
            i, d = target(n); v[i] += d * w
    return v * 0.1  # decimetres to metres


def morph_delta(names, n):
    d = np.zeros((n, 3))
    for name, w in names.items():
        i, t = target(name); d[i] += t * w * 0.1
    return d


def skeleton():
    if 'skel' not in _cache:
        _cache['skel'] = json.load(open(f'{MH}/rigs/default.mhskel'))
        _cache['w'] = json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']
    return _cache['skel'], _cache['w']


def joint(v, name, end='head'):
    s, _ = skeleton()
    return v[s['joints'][s['bones'][name][end]]].mean(0)
