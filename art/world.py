"""Packs the scanned surfaces of the Fallen Homeland (Poly Haven, CC0) into two strips the game loads as texture arrays.
Colour is stored relative to its own average, so the level's palette decides the hue and the scan supplies the variation.
Normal strip: R,G tangent normal, B roughness x occlusion."""
import os, numpy as np
from PIL import Image
T = os.environ.get('TEX', os.path.expanduser('~/art/tex')); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/textures'); N = 1024
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, None) ** (1 / 2.4) - .055)
load = lambda n, k: np.asarray(Image.open(f'{T}/{n}_{k}_1k.jpg').convert('RGB').resize((N, N), 3), float) / 255


def scan(n, chroma=.55, contrast=1., bump=1.):
    c = lin(load(n, 'diff')); c = c / c.mean((0, 1)); g = c.mean(-1, keepdims=True); c = np.clip(g + (c - g) * chroma, 0, None) ** contrast; c /= c.mean((0, 1)); nr = load(n, 'nor_gl')[..., :2]; arm = load(n, 'arm')
    return c * (.35 + .65 * arm[..., :1]), np.dstack([(nr - .5) * bump + .5, arm[..., 1]])


def relief():
    """Carved panels: nested diamond spirals between plain borders, after the region sheet's wall reliefs."""
    y, x = np.mgrid[0:N, 0:N] / N; U, Vv = x * 3, y * 3; i, j = np.floor(U), np.floor(Vv); a, b = U % 1 - .5, Vv % 1 - .5; r = np.abs(a) + np.abs(b); th = np.arctan2(b, a) / (2 * np.pi) + .5
    arm = np.floor(th * 4) / 4; sgn = np.where((i + j) % 2 == 0, 1, -1); w = (r * 5.2 + sgn * arm) % 1; wire = np.abs(w - .5) * 2; s = lambda e0, e1, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - e0) / (e1 - e0), 0, 1))
    h = s(.36, .56, wire); h = np.where(r > .93, 1, h); h = np.where(r < .09, 1, h)
    v = (y * 3) % 1; edge = np.minimum(v, 1 - v); band = s(.055, .035, edge); groove = s(.012, .0, np.abs(edge - .06)); h = np.maximum(h * (1 - band), band) * (1 - .9 * groove)
    c, n = scan('rock_05', .4); g = c.mean(-1); from scipy.ndimage import gaussian_filter as G
    h = G(h, 1.8, mode='wrap'); wear = G(np.random.default_rng(4).random((N, N)), 26, mode='wrap'); wear = (wear - wear.min()) / np.ptp(wear); h = h * (.35 + .65 * s(.22, .5, wear)) + (g - 1) * .12
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * 5.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 5.5; q = 1 / np.sqrt(dx * dx + dy * dy + 1); cav = np.clip(.5 + (h - G(h, 14, mode='wrap')) * 1.1, .16, 1.25)
    return c * cav[..., None] * 1.5, np.dstack([dx * q * .5 + .5 + (n[..., 0] - .5) * .6, dy * q * .5 + .5 + (n[..., 1] - .5) * .6, n[..., 2]])


LAYERS = [scan('clay_plaster', .7, 1.5, 1.6), scan('large_sandstone_blocks_01', .3, 1.15, 1.35), scan('weathered_planks', .5), scan('metal_plate_02', .8, 1.2), scan('burned_ground_01', .5), relief(),
          scan('red_laterite_soil_stones', .8, 1.25, 1.2), scan('thatch_roof_angled', .6, 1.3, 1.2), scan('withered_grass', .7, 1.25, 1.1), scan('rock_face_03', .7, 1.4, 1.5), scan('monastery_stone_floor', .5, 1.1, 1.1), scan('rock_wall_08', .5, 1.1, 1.3)]
os.makedirs(OUT, exist_ok=True); u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('uint8')
Image.fromarray(np.vstack([u8(srgb(np.clip(c * .32, 0, 1))) for c, _ in LAYERS])).save(f'{OUT}/world-color.webp', quality=78, method=5)
Image.fromarray(np.vstack([u8(n) for _, n in LAYERS])).save(f'{OUT}/world-normal.webp', quality=80, method=5)
