"""
Builds public/audio/sounds.mp3 and src/config/soundBank.ts from field recordings.

    python -m venv v && v/bin/pip install numpy scipy soundfile
    v/bin/python art/audio/bake.py <folder for the downloaded recordings>

Every sound in the game is cut from real recordings and layered here: nothing is generated. All sources are CC0 (public domain)
clips from freesound.org, taken from the FSD50K collection. docs/AUDIO.md lists each one; this script writes that list too.
"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from fractions import Fraction

R = 44100; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); RAW = sys.argv[1]; os.makedirs(RAW, exist_ok=True)
SITE = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main'
used, cache, info = set(), {}, {}
def load(i):
    i = str(i); used.add(i)
    if i in cache: return cache[i]
    if not info:
        for s in ('dev', 'eval'):
            p = f'{RAW}/{s}.json'
            if not os.path.exists(p): subprocess.run(['curl', '-sL', '--fail', '-o', p, f'{SITE}/metadata/{s}_clips_info_FSD50K.json'], check=True)
            for k, v in json.load(open(p)).items(): info[k] = {**v, 'set': s}
    assert 'publicdomain/zero' in info[i]['license'], f'{i} is not CC0'
    p = f'{RAW}/{i}.wav'
    if not os.path.exists(p): subprocess.run(['curl', '-sL', '--fail', '--retry', '6', '--retry-delay', '10', '-o', p, f"{SITE}/clips/{info[i]['set']}/{i}.wav"], check=True)
    x, r = sf.read(p); x = x if x.ndim == 1 else x.mean(1); assert r == R; cache[i] = x - x.mean(); return cache[i]
def band(x, kind, f): return sosfilt(butter(2, f, kind, fs=R, output='sos'), x)
def peaks(x, gap=0.12):
    """The separate events in a recording, loudest instant of each, in order."""
    w = 64; e = np.array([np.abs(c).max() for c in np.array_split(x, len(x) // w)]); out = []; e0 = e.copy(); g = int(gap * R / w)
    while e0.max() > e.max() * 0.22: i = int(e0.argmax()); out.append(i); e0[max(0, i - g):i + g] = 0
    return [i * w for i in sorted(out)]
def cut(i, n=0, pre=.012, dur=.5, db=0, rate=1, hp=0, lp=0, at=0, fade=.6, rise=.002, start=None, back=False):
    """One layer: event `n` of recording `i`, from `pre` seconds before its peak. `rate` below 1 is slower and deeper. `at` delays it."""
    x = load(i); a = int(start * R) if start is not None else max(0, (lambda p: p[n % len(p)])(peaks(x)) - int(pre * R)); y = x[a:a + int((dur * rate + .02) * R)].copy()
    if back: y = y[::-1]
    if rate != 1: f = Fraction(1 / rate).limit_denominator(60); y = resample_poly(y, f.numerator, f.denominator)
    y = y[:int(dur * R)]; 
    if hp: y = band(y, 'high', hp)
    if lp: y = band(y, 'low', lp)
    y = y / (np.abs(y).max() + 1e-9); k = int(rise * R); y[:k] *= np.linspace(0, 1, k); m = max(1, int(len(y) * fade)); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 1.6
    return np.concatenate([np.zeros(int(at * R)), y * 10 ** (db / 20)])
def loud(x):
    """Loudest 60 ms after rolling off what the ear hears least."""
    y = band(band(x, 'high', 110), 'low', 9000); w = int(.06 * R); p = np.convolve(y * y, np.ones(w) / w, 'same'); return 10 * np.log10(p.max() + 1e-12)
def mix(level, *layers, drive=1.25, soft=9500):
    x = np.zeros(max(map(len, layers)))
    for l in layers: x[:len(l)] += l
    x = band(x, 'high', 32); x = .7 * x + .3 * band(x, 'low', soft); x = np.tanh(x / np.abs(x).max() * drive) / np.tanh(drive)  # rounds the top off, like tape
    x *= 10 ** ((level - loud(x)) / 20); p = np.abs(x).max(); return x * min(1, .93 / p)
def loop(i, start, dur, level, hp=0, lp=0, x=1.2):
    s = load(i)[int(start * R):int((start + dur + x) * R)].copy(); s = band(s, 'high', hp) if hp else s; s = band(s, 'low', lp) if lp else s; n = int(x * R); d = int(dur * R); k = np.linspace(0, np.pi / 2, n)
    y = s[:d].copy(); y[:n] = y[:n] * np.sin(k) + s[d:d + n] * np.cos(k); return y / np.sqrt((y * y).mean()) * 10 ** (level / 20)

SWISH = [59992, 59995, 60009, 60005, 60007, 59994]; AIR = [395264, 395265, 395266]
CLASH = [326800, 326838, 326795, 326841, 326851, 326782]; FALL = [346695, 346692, 346693, 346694]
B = {
  # A blade through air. The crest sits 60 ms in, so it passes as the steel arrives.
  'swing': [mix(-27, cut(s, pre=.06, dur=.3, rate=r), cut(AIR[k % 3], pre=.05, dur=.3, db=-7, hp=900), soft=6500) for k, (s, r) in enumerate(zip(SWISH, [.95, .9, 1, .88, .96, .92]))],
  'swingHeavy': [mix(-23, cut(s, n=n, pre=.1, dur=.5, rate=.68), cut(60003, pre=.09, dur=.45, rate=.55, db=-3, lp=1400), cut(AIR[k], pre=.07, dur=.4, rate=.8, db=-8), soft=5000) for k, (s, n) in enumerate([(60002, 0), (60023, 0), (60022, -1)])],
  # Edge into a body: the cut itself is bright and very short, the body under it is dull and heavy, and cloth and leather give last.
  'hitLight': [mix(-18, cut(259559, n=n, pre=.003, dur=.09, rate=.82, hp=900, lp=9000, db=1), cut(411743, n=m, pre=.004, dur=.17, hp=260, lp=7000, db=2), cut(321810, pre=.02, dur=.24, rate=.8, hp=130, lp=2400, db=0), cut(348244, pre=.006, dur=.14, rate=1.1, lp=300, db=-11), cut(97167, n=0, pre=.02, dur=.22, hp=500, lp=4200, db=-16, at=.03), soft=7000) for n, m in [(0, 0), (1, 1), (2, 2), (3, 3), (4, 4)]],
  'hitHeavy': [mix(-15, cut(259559, n=n, pre=.003, dur=.12, rate=.66, hp=700, lp=8000, db=1), cut(269484, n=n, pre=.004, dur=.22, hp=240, db=2), cut(395361, pre=.02, dur=.3, rate=.8, hp=120, lp=3600, db=1), cut(348244, pre=.006, dur=.26, rate=.85, lp=260, db=-7), cut(127555, n=n, pre=.03, dur=.3, hp=300, lp=3800, db=-15, at=.04), soft=6000) for n in range(4)],
  'hitGreat': [mix(-13, cut(269483, n=0, pre=.004, dur=.3, hp=160, db=2), cut(259559, n=k, pre=.003, dur=.14, rate=.6, hp=700, db=0), cut(395361, pre=.02, dur=.4, rate=.7, hp=110, lp=3200, db=1), cut(234235, n=k, pre=.004, dur=.2, db=-10, hp=500, at=.014), cut(348244, pre=.006, dur=.45, rate=.7, lp=240, db=-5), soft=5500) for k in range(2)],
  # Bare hands: knuckles on leather and bone, no edge anywhere.
  'punch': [mix(-20, cut(i, n=n, pre=.008, dur=.17, rate=r, hp=170, lp=4200), cut(348243, pre=.006, dur=.14, rate=1.15, hp=90, lp=700, db=-7), cut(395357 if k % 2 else 395356, pre=.012, dur=.1, hp=700, lp=5000, db=-5), cut(97167, n=k % 2, pre=.02, dur=.16, hp=600, lp=4000, db=-17, at=.02), soft=5000) for k, (i, n, r) in enumerate([(395357, 0, .86), (395356, 0, .84), (413292, 1, .74), (413292, 4, .7), (321810, 0, .88)])],
  'kick': [mix(-17, cut(395361, pre=.015, dur=.28, rate=r, hp=150, lp=3400, db=2), cut(395356, pre=.012, dur=.12, hp=600, lp=4200, db=-5), cut(348244, pre=.006, dur=.3, rate=.85, lp=340, db=-5), cut(FALL[k], pre=.01, dur=.25, lp=1400, db=-6, at=.01), soft=4500) for k, r in enumerate((.74, .8))],
  'fistAir': [mix(-31, cut(i, pre=.06, dur=.24, rate=r, lp=3800), soft=4200) for i, r in [(395342, 1), (395353, .9), (395336, 1.25)]],
  # The bow: yew and sinew taking the strain, the string let go, the shaft passing.
  'draw': [mix(-33, cut(127555, start=s, dur=.62, rate=.8, hp=180, lp=3200, rise=.16, fade=.3), cut(95264, n=n, pre=.1, dur=.6, rate=1.5, hp=400, lp=3800, db=-5, rise=.1, fade=.4)) for s, n in [(1.1, 0), (4.2, 1)]],
  'loose': [mix(-19, cut(i, pre=.006, dur=.34, rate=r), cut(394180, start=.05, dur=.45, rate=1.05, db=-6, at=.02, hp=250), cut(394181, pre=.06, dur=.25, db=-9, at=.06)) for i, r in [(394178, .94), (394185, .9), (394178, 1.02)]],
  'arrowBody': [mix(-17, cut(411743, n=n, pre=.004, dur=.14, rate=.9, hp=300), cut(196562 if n % 2 else 196563, pre=.004, dur=.16, rate=.8, lp=2600, db=-5), cut(321810, pre=.02, dur=.22, rate=.7, lp=1200, db=-1)) for n in range(3)],
  'arrowHard': [mix(-20, cut(i, pre=.004, dur=.24, rate=r, hp=150, lp=7000), cut(249160, n=-1, pre=.006, dur=.25, db=-5, lp=4500)) for i, r in [(196563, .92), (196562, .88), (196563, 1.05)]],
  # Small things: a weapon taken up, cloth as he drops low, a man taken from behind.
  'take': [mix(-25, cut(396429, start=.3, dur=.7, lp=5500, rise=.05), cut(245204, n=0, pre=.05, dur=.5, rate=.85, db=-9, lp=6000, at=.16))],
  'takeSoft': [mix(-30, cut(396429, start=.3, dur=.35, rate=1.1, lp=4500, rise=.03))],
  'cloth': [mix(-35, cut(97167, n=n, pre=.14, dur=.42, lp=4200, rise=.06), cut(127555, n=n, pre=.06, dur=.3, lp=2400, db=-10)) for n in range(3)],
  'grab': [mix(-26, cut(97167, n=0, pre=.05, dur=.35, lp=4500), cut(321810, pre=.02, dur=.22, rate=.8, lp=1500, db=-2), cut(344415, n=0, pre=.05, dur=.34, rate=.9, lp=2400, db=-5, at=.05))],
  'silence': [mix(-22, cut(411743, n=2, pre=.004, dur=.22, rate=.75, lp=3600), cut(321810, pre=.02, dur=.3, rate=.65, lp=900, db=-1), cut(340985, start=0, dur=.6, rate=.85, lp=2200, db=-9, at=.14, rise=.05))],
  # Worn plate and mail: short, dull and loose, never a bell.
  'armour': [mix(-24, cut(a, n=n, pre=.004, dur=.22, rate=r, db=0, lp=6500), cut(b, n=m, pre=.02, dur=.26, db=-6, hp=500, lp=8000, at=.008), soft=5000) for a, n, r, b, m in [(164220, 0, .9, 386213, 0), (164219, 0, .84, 336580, 0), (363181, 0, .95, 386218, 0), (164220, 0, 1.06, 336576, 0), (363186, 0, .9, 386213, 0)]],
  # Steel on steel, damped by two hands.
  'clash': [mix(-19, cut(c, pre=.003, dur=.42, rate=r, lp=9500, fade=.85), cut(164585, pre=.004, dur=.2, db=-4, lp=900), cut(CLASH[(k + 2) % 6], pre=.003, dur=.16, rate=.8, db=-9, at=.018), soft=6500) for k, (c, r) in enumerate(zip(CLASH, [.88, .94, .84, .9, .86, .96]))],
  # A big wooden-backed shield faced in metal.
  'shield': [mix(-17, cut(363186 if k % 2 else 363181, pre=.004, dur=.3, rate=.78, lp=4200), cut(164581, pre=.004, dur=.25, rate=.55, db=-5, lp=3000), cut(401041, n=k % 2, pre=.015, dur=.32, lp=420, db=-1), cut(391493, start=0, dur=.45, rate=.72, db=-13, lp=1800, fade=.95), soft=4500) for k in range(4)],
  # The one that has to be known at once: hard contact, then an anvil's long clear ring.
  'parry': [mix(-15, cut(c, pre=.003, dur=.7, rate=.97, fade=.9), cut(a, pre=.003, dur=1.7, rate=r, db=-2, hp=500, fade=.96), cut(348243, pre=.01, dur=.2, lp=420, db=-11), cut(326802, n=1, pre=.003, dur=.2, db=-10, at=.03)) for c, a, r in [(326848, 386108, .8), (326850, 386129, .77), (326782, 386105, .84)]],
  'break': [mix(-14, cut(326802, n=k, pre=.003, dur=.8, rate=.8, fade=.8), cut(386218, pre=.02, dur=.6, rate=.75, db=-3), cut(400997, n=k, pre=.02, dur=.7, lp=350), cut(269483, n=0, pre=.004, dur=.25, db=-4)) for k in range(2)],
  'execute': [mix(-14, cut(411743, n=0, pre=.004, dur=.3, rate=.8), cut(269483, n=0, pre=.004, dur=.35, rate=.85), cut(234235, n=0, pre=.004, dur=.3, db=-8, at=.03), cut(401126, n=1, pre=.015, dur=.6, lp=350), soft=5500)],
  'executeFinal': [mix(-12, cut(269483, n=0, pre=.004, dur=.4, rate=.75), cut(369981, n=0, pre=.004, dur=1.4, rate=.7, db=-2), cut(157432, pre=.004, dur=3.2, rate=.62, db=-6, fade=.95), cut(149966, pre=.01, dur=2, db=-3))],
  'hurt': [mix(-17, cut(395361, pre=.02, dur=.3, lp=4000), cut(FALL[k], pre=.01, dur=.3, lp=1100), cut(218894, n=k, pre=.03, dur=.34, db=-7, lp=5000, at=.03), soft=5000) for k in range(3)],
  # Ash letting go of a shape: a last breath and embers.
  'death': [mix(-25, cut(334672, start=s, dur=1.6, rise=.5, fade=.6, db=-6, hp=500, lp=7000), cut(398944, start=.2, dur=1.5, rate=.62, rise=.2, lp=2600)) for s in (.4, 3)],
  'bodyfall': [mix(-19, cut(f, pre=.03, dur=.7, rate=.9), cut(m, pre=.03, dur=.5, db=-8, lp=6000, at=.03), soft=5000) for f, m in zip(FALL, [386218, 336576, 386213, 336580])],
  'dodge': [mix(-27, cut(395265 if k % 2 else 395266, pre=.05, dur=.36, rate=.62, lp=3200), cut(422751, pre=.04, dur=.3, rate=r, db=-5, at=.09, lp=3000)) for k, r in enumerate([.9, 1, 1.1])],
  'land': [mix(-23, cut(422751, pre=.03, dur=.35, rate=.85), cut(FALL[k], pre=.01, dur=.3, db=-5, lp=800)) for k in range(2)],
  'stepEarth': [mix(-33, cut(353799, n=n, pre=.02, dur=.26, rate=.95, lp=5500), cut(422854, n=1, pre=.01, dur=.12, db=-6, lp=900)) for n in range(5)],
  'runEarth': [mix(-29, cut(401346, n=n, pre=.03, dur=.24, rate=.92, lp=6000), cut(FALL[n % 4], pre=.006, dur=.12, rate=1.3, db=-7, lp=600)) for n in (1, 2, 4, 5, 7, 8)],
  'stepStone': [mix(-33, cut(422756, n=n, pre=.012, dur=.2, rate=r, lp=5000)) for n, r in [(0, 1), (1, 1), (0, .92), (1, 1.06)]],
  'runStone': [mix(-29, cut(273112, n=n, pre=.02, dur=.22, lp=6000), cut(422756, n=n % 2, pre=.008, dur=.14, db=-6, lp=900)) for n in (1, 2, 3, 4, 5)],
  'stepBrute': [mix(-20, cut(401126, n=n, pre=.015, dur=.45, rate=.8, lp=500), cut(353799, n=n, pre=.02, dur=.3, rate=.7, db=-9, lp=2500)) for n in range(3)],
  'mail': [mix(-37, cut(137252, start=s, dur=.2, lp=7000, rise=.03, fade=.7)) for s in (1.25, 7.1, 9.3)],
  # A blade drawn back, and the low struck warning for a blow that cannot be blocked.
  'glint': [mix(-32, cut(37596, start=.02, dur=.3, rate=1.1, hp=1500, lp=8000, rise=.03, fade=.8))],
  'peril': [mix(-19, cut(391492, start=0, dur=1.1, rate=.6, lp=2600, rise=.02, fade=.9), cut(157432, start=0, dur=1, rate=.8, db=-3, lp=1200, fade=.9))],
  'wonder': [mix(-27, cut(396048, start=.35, dur=.9, rate=.8, rise=.15, lp=2600))],
  'alert': [mix(-22, cut(166124, n=0, pre=.12, dur=.8, rate=.72, lp=2600), cut(396048, start=.5, dur=.8, rate=.68, db=-5, rise=.08, lp=3000)), mix(-22, cut(166124, n=0, pre=.12, dur=.7, rate=.66, lp=2400), cut(326838, pre=.003, dur=.3, db=-18, at=.2))],
  'roar': [mix(-15, cut(410343, start=1.2, dur=2.2, rate=.72, rise=.12, lp=5000), cut(185069, start=4, dur=2, rate=.7, db=-5, rise=.1, lp=4000))],
  # Ancestral power: a bowl and gong rung by hand, thunder under them.
  'awakenRise': [mix(-22, cut(431390, start=0, dur=1.2, rise=.7, fade=.12, lp=900), cut(411370, start=0, dur=1.2, back=True, rise=.8, fade=.08, db=-4, lp=3000))],
  'awaken': [mix(-14, cut(149966, pre=.01, dur=2, lp=700), cut(157432, pre=.004, dur=3.4, rate=.75, db=-3, fade=.95), cut(415136, start=0, dur=3.6, db=-5, fade=.95), cut(253953, start=2.6, dur=2.4, db=-8, lp=500, rise=.1))],
  'perfect': [mix(-22, cut(415137, start=0, dur=1.6, rate=1.5, db=-3, fade=.95), cut(60022, n=-1, pre=.12, dur=.5, rate=.5, db=0, lp=2500))],
  'bend': [mix(-18, cut(411370, start=0, dur=1.3, rate=.55, lp=700, rise=.03, fade=.9), cut(400997, n=1, pre=.02, dur=.9, rate=.8, lp=220, db=-2))],
  'shock': [mix(-13, cut(400997, n=1, pre=.02, dur=1, lp=600), cut(149966, pre=.01, dur=1.4, lp=900, db=-2), cut(132929, start=2.6, dur=1.6, db=-9, rise=.1, hp=300, lp=6000))],
  'heal': [mix(-24, cut(434143, n=0, pre=.004, dur=.25, db=-3), cut(398944, start=.2, dur=1.2, rate=.95, db=-7, rise=.15, at=.55, lp=4000), cut(411481, start=0, dur=2, rate=1.2, db=-9, at=.6, fade=.95))],
  'shrine': [mix(-18, cut(386379, pre=.03, dur=.5, rate=.7, db=0, lp=4000), cut(415138, start=0, dur=4, db=-4, at=.1, fade=.95), cut(157432, start=0, dur=3, rate=.7, db=-9, at=.1, lp=900, fade=.95))],
  'lore': [mix(-24, cut(415137, start=0, dur=2.6, rate=1.12, fade=.95))],
  'ui': [mix(-31, cut(405701, n=1, pre=.004, dur=.14, lp=3500))],
  'gateMove': [mix(-17, cut(399453, start=.2, dur=4.5, rate=.55, lp=1600, rise=.25, fade=.15), cut(253953, start=2.8, dur=4.5, lp=300, db=-3, rise=.4, fade=.2), *[cut(386173, n=k % 4, pre=.01, dur=.24, rate=.8, db=-5, at=.27 * k) for k in range(16)])],
  'gateShut': [mix(-13, cut(401041, n=0, pre=.02, dur=1, rate=.8), cut(400997, n=0, pre=.02, dur=1.1, rate=.8, lp=500), cut(132929, start=3, dur=1.8, db=-11, rise=.2, lp=5000), cut(386218, pre=.02, dur=.6, rate=.6, db=-9))],
  'fall': [mix(-19, cut(60002, pre=.2, dur=.6, rate=.4, lp=2200), cut(346692, pre=.02, dur=.7, at=.38))],
  'died': [mix(-17, cut(157432, pre=.004, dur=4.5, rate=.5, lp=1500, fade=.95), cut(99742, start=0, dur=.8, rate=.7, db=-2))],
  'victory': [mix(-17, cut(415136, start=0, dur=5.5, db=-1, fade=.9), cut(415137, start=0, dur=5, rate=1.2, db=-4, at=.5, fade=.9), cut(415138, start=0, dur=4.6, rate=1.5, db=-7, at=1, fade=.9), cut(157432, pre=.004, dur=4, rate=.75, db=-5, fade=.95))],
  # Hand drums for the fight. Played, tuned and varied by the game.
  'drumLow': [mix(-20, cut(99742, start=0, dur=.6, rate=.85, lp=1500), cut(171505, start=0, dur=.4, db=-6, lp=900)), mix(-20, cut(99747, start=0, dur=.55, rate=.9, lp=1500), cut(73010, pre=.004, dur=.4, db=-6))],
  'drumTom': [mix(-23, cut(422315, start=0, dur=.6, rate=r)) for r in (.8, .9)],
  'drumMid': [mix(-25, cut(i, start=0, dur=.3, rate=r)) for i, r in [(422330, .8), (422332, .85), (422325, .8)]],
  'drumSlap': [mix(-28, cut(i, start=0, dur=.18, rate=.9, lp=6500)) for i in (422343, 422316)],
  'shaker': [mix(-36, cut(388692, n=n, pre=.03, dur=.11, lp=7000, rise=.015)) for n in (1, 2)] + [mix(-36, cut(99843, pre=.03, dur=.13, lp=7000))],
}
# ---- more ground, more gear, more country ----
SHAKE = [1.25, 7.1, 9.3, 3.4]
B['stepGrass'] = [mix(-34, cut(319206, n=n, pre=.05, dur=.3, rate=.9, lp=5200), cut(422854, n=1, pre=.01, dur=.12, db=-9, lp=800)) for n in range(5)]
B['runGrass'] = [mix(-30, cut(411148, n=n, pre=.05, dur=.28, rate=.92, lp=5600), cut(FALL[n % 4], pre=.006, dur=.12, rate=1.3, db=-9, lp=600)) for n in (1, 2, 3, 4, 5)]
B['stepWood'] = [mix(-32, cut(405112, n=n, pre=.015, dur=.26, rate=.86, lp=3600)) for n in (1, 2, 3, 4, 5)]
B['runWood'] = [mix(-28, cut(389658, n=n, pre=.015, dur=.24, rate=.84, lp=3800), cut(401126, n=n % 3, pre=.01, dur=.2, db=-10, lp=300)) for n in (1, 2, 3, 4, 5)]
# What Ade wears: straps and a buckle, never a bell.
B['gear'] = [mix(-40, cut(127555, n=n, pre=.06, dur=.22, hp=250, lp=3200, rise=.03), cut(137252, start=s, dur=.1, db=-15, lp=4200, rise=.02)) for n, s in enumerate(SHAKE)]
B['roll'] = [mix(-25, cut(FALL[k], pre=.015, dur=.34, rate=.95, lp=1500), cut(97167, n=k, pre=.1, dur=.42, db=-5, lp=3800, rise=.05), cut(422751, pre=.04, dur=.34, rate=r, db=-6, at=.12, lp=3200), cut(127555, n=k, pre=.04, dur=.25, db=-11, at=.2)) for k, r in enumerate((.84, .92, 1))]
# Loose masonry giving way somewhere, a pop from a brazier, the wind finding a hole in a wall, a drum nobody living is beating.
B['crumble'] = [mix(-31, cut(132929, start=a, dur=1.7, rate=r, rise=.12, fade=.75, hp=120, lp=3400), *[cut(422756, n=i % 2, pre=.006, dur=.14, rate=.7 + .09 * i, db=-7 - i * 1.5, at=.35 + .9 * (i / 6) ** .7, lp=3000) for i in range(6)]) for a, r in ((2.6, .8), (3.4, .7), (2.2, .92))]
B['ember'] = [mix(-37, cut(186924, n=n, pre=.003, dur=.12, hp=500, lp=7000)) for n in (0, 1, 2, 3, 4)]
B['gust'] = [mix(-35, cut(i, start=a, dur=4.6, rate=r, rise=1.5, fade=.45, lp=1500)) for i, a, r in ((422863, 1, .8), (422864, 1, .72), (256862, 3, .7))]
B['farDrum'] = [mix(-36, *[cut(99742 if k % 2 else 99747, start=0, dur=.9, rate=.62, db=-2 * k, at=t, lp=340) for k, t in enumerate(ts)], soft=700) for ts in ((0, .62), (0, .5, .74), (0,))]
B['farSteel'] = [mix(-39, cut(CLASH[k], pre=.003, dur=.6, rate=.66, lp=1500, fade=.9), cut(CLASH[k + 1], pre=.003, dur=.5, rate=.7, db=-5, at=.42, lp=1200, fade=.9)) for k in (0, 3)]
# The ancestors near a shrine: the chant drawn out until no voice can be told from another.
B['elders'] = [mix(-36, cut(i, start=a, dur=5.5, rate=r, rise=1.8, fade=.5, lp=900), cut(i, start=a + .9, dur=5.2, rate=r * 1.005, rise=1.5, fade=.5, db=-4, lp=1300, back=True), soft=1200) for i, a, r in ((401003, 2.4, .5 * 2 ** (26 / 1200)), (401002, 2.6, .5 * 2 ** (4 / 1200)))]
# A second and third warning, so that none wears out. The pitch of each stays close: it has to be known at once.
B['glint'] += [mix(-32, cut(37596, start=.02, dur=.32, rate=r, hp=1500, lp=8000, rise=.03, fade=.8)) for r in (1.06, 1.14)]
B['peril'] += [mix(-19, cut(391492, start=0, dur=1.1, rate=.62, lp=2500, rise=.02, fade=.9), cut(157432, start=0, dur=1, rate=.8, db=-4, lp=1200, fade=.9), cut(99742, start=0, dur=.5, rate=.7, db=-9, lp=500))]
B['swingHeavy'] += [mix(-23, cut(60002, n=0, pre=.1, dur=.5, rate=.62), cut(60003, pre=.09, dur=.45, rate=.6, db=-4, lp=1400), cut(AIR[1], pre=.07, dur=.4, rate=.74, db=-7), soft=5000)]
B['hitGreat'] += [mix(-13, cut(269483, n=0, pre=.004, dur=.3, rate=.9, hp=160, db=2), cut(269484, n=1, pre=.004, dur=.24, rate=.8, hp=300, db=-3), cut(395361, pre=.02, dur=.4, rate=.64, hp=110, lp=3000, db=1), cut(348244, pre=.006, dur=.45, rate=.74, lp=240, db=-5), soft=5500)]
B['kick'] += [mix(-17, cut(395361, pre=.015, dur=.28, rate=.87, hp=150, lp=3400, db=2), cut(395357, pre=.012, dur=.12, hp=600, lp=4200, db=-5), cut(348243, pre=.006, dur=.3, rate=.8, lp=340, db=-5), cut(FALL[2], pre=.01, dur=.25, lp=1400, db=-6, at=.01), soft=4500)]
B['execute'] += [mix(-14, cut(411743, n=1, pre=.004, dur=.3, rate=.76), cut(269483, n=0, pre=.004, dur=.35, rate=.8), cut(234235, n=1, pre=.004, dur=.3, db=-8, at=.04), cut(401126, n=0, pre=.015, dur=.6, lp=350), soft=5500)]
# The menus: a knuckle on a drum's rim to move, the drum itself to choose.
B['uiMove'] = [mix(-41, cut(405701, n=n, pre=.003, dur=.07, rate=r, lp=2600)) for n, r in ((1, 1.25), (1, 1.18))]
B['uiStart'] = [mix(-24, cut(422315, start=0, dur=.6, rate=.8), cut(388692, n=1, pre=.03, dur=.2, db=-9, lp=6000, at=.02), cut(415137, start=0, dur=2.2, rate=1, db=-10, fade=.95, at=.05))]
B['kept'] = [mix(-28, cut(415137, start=0, dur=1.8, rate=1.5, db=-2, fade=.95), cut(388692, n=1, pre=.03, dur=.14, db=-10, lp=6000))]
B['fellDone'] = [mix(-21, cut(99742, start=0, dur=.8, rate=.7), cut(415136, start=0, dur=3.4, db=-5, fade=.95, at=.04), cut(422315, start=0, dur=.5, rate=.9, db=-6, at=.24))]
# A dead man's armour filling again: iron dragged upright, and a breath that is not breath.
B['refill'] = [mix(-17, cut(431390, start=0, dur=2.6, rate=.7, rise=1.4, fade=.2, lp=800), cut(401003, start=2.4, dur=2.8, rate=.6, back=True, rise=1.6, fade=.15, db=-3, lp=1000), cut(399453, start=.6, dur=2.2, rate=.5, db=-9, lp=1300, rise=.6, fade=.3), *[cut(i, n=0, pre=.02, dur=.3, rate=.8, db=-8 + k * 1.5, at=.9 + .42 * k, lp=5000) for k, i in enumerate((386213, 336580, 386218, 336576))])]
# ---- weather and birds ----
B['thunder'] = [mix(l, cut(i, start=a, dur=d, rate=r, lp=f, rise=.25, fade=.7), soft=1500, drive=1.1) for i, a, d, r, f, l in [(394070, .9, 5.2, .7, 420, -25), (399326, 4.6, 6.5, .8, 380, -26), (434352, 7.4, 6, .8, 420, -26), (432163, .4, 5.5, .8, 340, -25)]]
B['crows'] = [mix(-41, cut(414320, start=a, dur=2.4, rate=.82, hp=350, lp=2300, rise=.3, fade=.6)) for a in (.8, 7, 14)]
B['creak'] = [mix(-39, cut(95264, n=n, pre=.3, dur=1.6, rate=.7, hp=120, lp=2200, rise=.2, fade=.6)) for n in (0, 2)]
# ---- music: a cello section, a men's chant, and bowls, all played by people and brought to one key (E) ----
NOTE = {40: (372860, 40), 45: (372842, 47), 47: (372842, 47), 48: (372858, 50), 50: (372858, 50), 52: (372849, 53), 53: (372849, 53), 55: (372853, 57), 57: (372853, 57), 59: (372857, 60), 60: (372857, 60), 64: (372857, 60)}
def warm(y, lp): return band(band(y, 'low', lp), 'low', lp * 1.6)
def note(m, dur, rise, lp, db=0, start=.25):
    i, was = NOTE[m]; r = 2 ** ((m - was) / 12); x = load(i); n = int((dur + 1.2) * R); src = x[int(start * R):int(5.6 * R)]; f = Fraction(1 / r).limit_denominator(90); y = resample_poly(src, f.numerator, f.denominator) if r != 1 else src.copy()
    while len(y) < n: k = int(.9 * R); w = np.linspace(0, np.pi / 2, k); y = np.concatenate([y[:-k], y[-k:] * np.cos(w) + y[:k] * np.sin(w), y[k:]])  # bow changes, crossfaded
    y = warm(y[:int(dur * R)], lp); y = y / np.sqrt((y * y).mean()); a = int(rise * R); b = int(min(dur - rise, 2.8) * R); y[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; y[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return y * 10 ** (db / 20)
def chord(level, notes, dur=8, rise=2.6, lp=900):
    y = sum(note(m, dur, rise, lp, db) for m, db in notes); return y / np.sqrt((y * y).mean()) * 10 ** (level / 20)
S = {'strHome': [(40, 0), (47, -3), (55, -6)], 'strLow': [(40, 0), (47, -4), (52, -5)], 'strDread': [(40, 0), (53, -5), (47, -6)], 'strLift': [(48, 0), (55, -4), (52, -5)], 'strFall': [(45, 0), (52, -4), (60, -8)], 'strOpen': [(50, 0), (57, -4), (45, -2)], 'strVow': [(40, 0), (47, -2), (52, -3), (59, -6), (64, -9)]}
for k, v in S.items(): B[k] = [chord(-27, v, 9 if k == 'strVow' else 8, lp=1500 if k == 'strVow' else 900)]
def sung(i, a, dur, cents, lp, level, rise=1.4):
    r = 2 ** (cents / 1200); y = cut(i, start=a, dur=dur, rate=r, hp=60, lp=lp, rise=rise, fade=.4); return y / np.sqrt((y * y).mean()) * 10 ** (level / 20)
B['voice'] = [sung(401003, 2.2, 6.4, 26, 1100, -29), sung(401002, 2.4, 6, 4, 1000, -29), sung(401007, 2.4, 6.2, -38, 1000, -29)]
B['throat'] = [sung(220058, 3, 6, 90, 1500, -33)]
B['bowl'] = [mix(-32, cut(415136, start=0, dur=6, rate=2 ** (-95 / 1200 * 0 - 67 / 1200), fade=.95, lp=3200)), mix(-32, cut(415138, start=0, dur=6, rate=2 ** (33 / 1200), fade=.95, lp=3000))]
def bed(dur, *layers):
    y = sum(l[:int(dur * R)] for l in layers); return y
def under(i, a, dur, r, lp, level): x = load(i); f = Fraction(1 / r).limit_denominator(90); y = resample_poly(x[int(a * R):int(a * R + (dur + 1.3) * r * R)], f.numerator, f.denominator); return ring(y, dur, lp, level)
def ring(y, dur, lp, level, x=1.2):
    y = warm(band(y, 'high', 45), lp); n = int(x * R); d = int(dur * R); k = np.linspace(0, np.pi / 2, n); z = y[:d].copy(); z[:n] = z[:n] * np.sin(k) + y[d:d + n] * np.cos(k); return z / np.sqrt((z * z).mean()) * 10 ** (level / 20)
LOOPS = {
  'wind': loop(256862, 7, 11, -31, lp=1400, hp=60), 'fire': loop(186924, 1, 5, -31, hp=80, lp=6000, x=.8),
  'rain': np.tanh((loop(392830, 9, 12, -33, hp=260, lp=6500) + loop(398737, 3, 12, -40, hp=900, lp=7500)) * 14) / 14,
  # The held low E that everything else leans on: the chant slowed almost to stone.
  'hold': ring(np.concatenate([note(40, 15.6, .02, 420)]), 11, 420, -32) * .8 + under(401003, 2.4, 11, .5 * 2 ** (26 / 1200), 500, -36),
}

MARK = .1; out = [np.zeros(int(.2 * R))]; out[0][int(MARK * R):int(MARK * R) + 24] = .9; n = len(out[0]); table = {}
def put(x):
    global n; at = n / R; gap = np.zeros(int(.09 * R)); out.extend([x, gap]); n += len(x) + len(gap); return [round(at, 4), round(len(x) / R, 4)]
for k, v in B.items(): table[k] = [put(x) for x in v]
loops = {}
for k, x in LOOPS.items():
    p = int(.12 * R); a, d = put(np.concatenate([x[-p:], x, x[:p]])); loops[k] = [round(a + .12, 4), round(len(x) / R, 4)]
y = np.concatenate(out); wav = f'{RAW}/sounds.wav'; sf.write(wav, y, R, subtype='PCM_16')
os.makedirs(f'{ROOT}/public/audio', exist_ok=True); mp3 = f'{ROOT}/public/audio/sounds.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '112k', '-map_metadata', '-1', mp3], check=True)
with open(f'{ROOT}/src/config/soundBank.ts', 'w') as f:
    f.write('/** Written by art/audio/bake.py. Where each sound starts in sounds.mp3 and how long it lasts, in seconds. Several entries are takes of one sound. */\n')
    f.write(f'export const SOUND_MARK = {MARK};\nexport const SOUNDS = {{\n' + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in table.items()) + '} as const satisfies Record<string, readonly (readonly [number, number])[]>;\n')
    f.write('export const SOUND_LOOPS = ' + json.dumps(loops) + ' as const;\nexport type SoundId = keyof typeof SOUNDS;\n')
with open(f'{HERE}/sources.md', 'w') as f:
    f.write('| Freesound clip | Title | Recorded by |\n|---|---|---|\n' + ''.join(f"| [{i}](https://freesound.org/s/{i}/) | {info[i]['title'].replace('|', '/')} | {info[i]['uploader']} |\n" for i in sorted(used, key=int)))
print(len(used), 'recordings,', sum(len(v) for v in B.values()), 'takes,', round(len(y) / R), 's,', os.path.getsize(mp3) // 1024, 'KB')
