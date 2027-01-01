"""
Writes the game's own music: public/audio/music/*.mp3 and src/config/musicBank.ts.

    v/bin/python art/audio/score.py <VCSL checkout> <VSCO-2-CE checkout> [piece ...]

Every note is a recording, played by this script from a written score; no synthesiser is used. The instruments are from the Versilian
Community Sample Library (github.com/sgossner/VCSL) and VSCO 2 Community Edition (github.com/sgossner/VSCO-2-CE), both CC0, and the
men's chant, throat singer and bowls are the CC0 Freesound takes already in sounds.mp3. Nothing here is copied from, or made out of,
any other game's music: the tunes, patterns and arrangements below are this game's.

There is no free recording of a real kora, so a folk harp plays the kora's part, in the kora's way: a thumb ostinato under
interlocking fingers (kumbengo) and quick falling runs (birimintingo). The talking drum is a hide frame drum whose pitch is bent.
"""
import glob, os, re, subprocess, sys, tempfile
from fractions import Fraction
import numpy as np, soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

R = 44100; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); VCSL, VSCO = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3:]
NAMES = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}; rng = np.random.default_rng(7)
band = lambda x, kind, f: sosfilt(butter(2, f, kind, fs=R, output='sos'), x, axis=0)
def read(p):
    x, r = sf.read(p, always_2d=True); x = x.mean(1)
    if r != R: f = Fraction(R, r); x = resample_poly(x, f.numerator, f.denominator)
    i = np.argmax(np.abs(x) > np.abs(x).max() * .03); return x[max(0, i - 90):]
def pitch(x, pc, only=None):
    """Which octave of the written note this really is, and how many cents out. Makers number octaves differently, so the sound decides."""
    a = x[int(.06 * R):int(.06 * R) + 32768]; a = np.pad(a, (0, max(0, 32768 - len(a)))) * np.hanning(32768); S = np.abs(np.fft.rfft(a, 1 << 18)); hz = R / (1 << 18); best = (0, 60, 0)
    def at(f): i = int(f / hz); w = max(2, int(i * .012)); j = i - w + int(np.argmax(S[i - w:i + w])) if i + w < len(S) else 0; return (S[j] if j else 0), j * hz
    for o in [only] if only is not None else range(1, 8):
        m = 12 * (o + 1) + pc; f = 440 * 2 ** ((m - 69) / 12)
        if only is None and (f < 30 or f > 4500): continue
        h = [at(f * k)[0] for k in (1, 2, 3, 4, 5)]; odd = [at(f * k)[0] for k in (.5, 1.5)]; score = h[0] * 1.2 + h[1] * .7 + h[2] * .6 + h[3] * .3 + h[4] * .3 - 1.1 * sum(odd)
        if score > best[0] or only is not None: best = (score, m, 1200 * np.log2(max(1, at(f)[1]) / f))
    return best[1], float(np.clip(best[2], -45, 45))
class Pitched:
    def __init__(s, pattern, root=VCSL, gain=1, note=r'_([A-G]#?)-?\d', keep=None):
        s.takes = []; s.cache = {}
        for p in sorted(glob.glob(os.path.join(root, pattern))):
            if keep and not re.search(keep, p): continue
            g = re.search(note, os.path.basename(p)); pc = NAMES[g.group(1)]; s.takes.append((pc, int(re.match(r'-?\d', os.path.basename(p)[g.end(1):]).group(0)), read(p)))
        by = [pitch(x, pc)[0] // 12 - 1 - o for pc, o, x in s.takes]; by = max(set(by), key=by.count)  # one maker, one numbering: the commonest answer holds for all
        for i, (pc, o, x) in enumerate(s.takes): m = 12 * (o + by + 1) + pc; s.takes[i] = (m + pitch(x, pc, o + by)[1] / 100, x / (np.sqrt(np.mean(x[:int(.35 * R)] ** 2)) + 1e-9) * .09 * gain)
        assert s.takes, pattern
    def note(s, m, dur, attack=.002, release=.25):
        k = (m, round(dur, 2), attack, release)
        if k not in s.cache:
            near = sorted(s.takes, key=lambda t: abs(t[0] - m)); t = near[0] if len(near) < 2 or abs(near[1][0] - m) > 2.2 else near[int(rng.integers(2))]; f = Fraction(2 ** ((t[0] - m) / 12)).limit_denominator(160); need = int((dur + release) * R * f.denominator / f.numerator) + 2000
            y = resample_poly(t[1][:need], f.numerator, f.denominator)[:int((dur + release) * R)].copy(); a = max(1, int(attack * R)); y[:a] *= np.linspace(0, 1, a)[:len(y)]; r = min(len(y), int(release * R)); y[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2; s.cache[k] = y
        return s.cache[k]
class Hits:
    def __init__(s, pattern, root=VCSL, gain=1, rate=1, dur=1.2, keep=None, lp=0, hp=0):
        s.takes = []; s.last = -1
        for p in sorted(glob.glob(os.path.join(root, pattern))):
            if keep and not re.search(keep, p): continue
            x = read(p)[:int(dur * R * 1.6)]
            if rate != 1: f = Fraction(1 / rate).limit_denominator(80); x = resample_poly(x, f.numerator, f.denominator)
            x = x[:int(dur * R)].copy(); x = band(x, 'low', lp) if lp else x; x = band(x, 'high', hp) if hp else x; r = int(len(x) * .4); x[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)); s.takes.append(x / (np.abs(x).max() + 1e-9) * .5 * gain)
        assert s.takes, pattern
    def hit(s): i = int(rng.integers(len(s.takes))); i = (i + 1) % len(s.takes) if i == s.last else i; s.last = i; return s.takes[i]
def bent(x, a, b, over=.16):
    """The talking drum: the strings are squeezed after the stroke, so the note slides from `a` to `b` semitones."""
    n = len(x); t = np.arange(n) / R; r = 2 ** ((a + (b - a) * np.clip((t - .02) / over, 0, 1) ** .8) / 12); return np.interp(np.cumsum(r), np.arange(n), x, right=0)

S = '/Strings/'; KB = 'Chordophones/Composite Chordophones/Folk Harp/*.wav'; BAL = 'Idiophones/Struck Idiophones/Balafon/'; M = 'Membranophones/Struck Membranophones/'; I = 'Idiophones/Struck Idiophones/'
MAKE = {
  'kora': lambda: Pitched(KB, keep='_v3_'), 'koraSoft': lambda: Pitched(KB, keep='_v2_'),
  'balafon': lambda: Pitched(BAL + 'Traditional Mallet/*.wav', keep='_vl3_', note=r'M_([A-G]#?)\d'), 'balaSoft': lambda: Pitched(BAL + 'Soft Mallet/*.wav', keep='_vl2_', note=r'M_([A-G]#?)\d'),
  'kalimba': lambda: Pitched('Idiophones/Plucked Idiophones/Kalimba, Kenya/*.wav', keep='(?<!A4)_k', note=r'Spirit_([A-G]#?)\d'), 'mbira': lambda: Pitched('Idiophones/Plucked Idiophones/Mbira dza*/*.wav', note=r'Main_([A-G]#?)\d'),
  'cello': lambda: Pitched('Strings/Cello Section/susvib/*.wav', VSCO, keep='_v1_'), 'celloLoud': lambda: Pitched('Strings/Cello Section/susvib/*.wav', VSCO, keep='_v3_'), 'celloShort': lambda: Pitched('Strings/Cello Section/spic/*.wav', VSCO, keep='_v2_'), 'celloShake': lambda: Pitched('Strings/Cello Section/trem/*.wav', VSCO, keep=r'(?<!B2)_v2_'),
  'viola': lambda: Pitched('Strings/Viola Section/susvib/*.wav', VSCO, keep='_v1_'), 'violin': lambda: Pitched('Strings/Violin Section/susVib/*.wav', VSCO, keep='_v1'), 'violinLoud': lambda: Pitched('Strings/Violin Section/susVib/*.wav', VSCO, keep='_v2'), 'violinShort': lambda: Pitched('Strings/Violin Section/Spic/*.wav', VSCO, keep='_v2_'), 'violinShake': lambda: Pitched('Strings/Violin Section/Trem/*.wav', VSCO, keep='_v1'),
  'bass': lambda: Pitched('Strings/Solo Contrabass/SusVib/*.wav', VSCO, keep='_v3_'), 'horn': lambda: Pitched('Brass/F Horn/sus/*.wav', VSCO, keep='_v[23]_'), 'trombone': lambda: Pitched('Brass/Tenor Trombone/sus/*.wav', VSCO, keep='_v[23]_'), 'flute': lambda: Pitched('Woodwinds/Flute/susvib/*.wav', VSCO),
  'djBass': lambda: Hits(M + 'Conga/Tumba_HitN_v4*.wav', rate=.72, dur=.9), 'djTone': lambda: Hits(M + 'Conga/Conga_HitN_v3*.wav', rate=1.02, dur=.5), 'djSlap': lambda: Hits(M + 'Darbuka/Darbuka_[45]_hit_vl2*.wav', rate=.86, dur=.3, lp=8500), 'djGhost': lambda: Hits(M + 'Conga/Quinto_HitN_v1*.wav', dur=.25),
  'dundun': lambda: Hits(M + 'Frame Drum/HDrumL_Hit_v3*.wav', rate=.62, dur=1.3, lp=1800), 'sangban': lambda: Hits(M + 'Frame Drum/HDrumL_Hit_v2*.wav', rate=.9, dur=.9), 'talk': lambda: Hits(M + 'Frame Drum/HDrumS_Hit_v3*.wav', rate=1.05, dur=.8), 'great': lambda: Hits(M + 'Bass Drum 2/bassdrum_hit_ff.wav', dur=2.6, rate=.94), 'far': lambda: Hits(M + 'Bass Drum 2/bassdrum_hit_m*.wav', dur=2.6, rate=.9, lp=500), 'roll': lambda: Hits(M + 'Bass Drum 2/bassdrum_cresc_med.wav', dur=3.2),
  'bell': lambda: Hits(I + 'Agogo Bells/Agogo_Low_v1*.wav', dur=.5, rate=.9, lp=6500), 'bellHigh': lambda: Hits(I + 'Agogo Bells/Agogo_High_v1*.wav', dur=.4, rate=.9, lp=6500), 'shekere': lambda: Hits(I + 'Cabasa/Cabasa1_Hit*.wav', dur=.3, rate=.72, lp=8000), 'shekereUp': lambda: Hits(I + 'Cabasa/Cabasa1_Rub_v1*.wav', dur=.22, rate=.8, lp=7000), 'seed': lambda: Hits(I + 'Shaker, Large/LShaker_Shake1*.wav', dur=.22, lp=8000), 'log': lambda: Hits(I + 'Slit Drum/LogDrumLo_MedM_v3*.wav', dur=.8, rate=.9), 'clap': lambda: Hits(I + 'Claps/Clap_rr*.wav', dur=.35, lp=6500), 'gong': lambda: Hits(I + 'Gong 1/gong_mf.wav', dur=6),
}
made = {}
def ins(n): made[n] = made.get(n) or MAKE[n](); return made[n]
bank = None
def take(name, n=0):
    """A take from the game's own sound bank: the chant, the throat singer, the bowls."""
    global bank
    if bank is None:
        bank = {}; p = os.path.join(tempfile.mkdtemp(), 'b.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{ROOT}/public/audio/sounds.mp3', '-ac', '1', '-ar', str(R), p], check=True); bank['x'] = sf.read(p)[0]; t = open(f'{ROOT}/src/config/soundBank.ts').read()
        for k in ('voice', 'throat', 'bowl'): bank[k] = [tuple(map(float, c.split(','))) for c in re.findall(r'\[([\d.]+, [\d.]+)\]', re.search(rf'  {k}: (.*),\n', t).group(1))]
    a, d = bank[name][n % len(bank[name])]; x = bank['x'][int(a * R):int((a + d) * R)]; return x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * .08

E3 = 52
MODES = {'bright': [0, 2, 4, 5, 7, 9, 10], 'sun': [0, 2, 4, 6, 7, 9, 11], 'major': [0, 2, 4, 5, 7, 9, 11], 'dusk': [0, 2, 3, 5, 7, 9, 10], 'night': [0, 2, 3, 5, 7, 8, 10], 'dread': [0, 1, 3, 5, 7, 8, 10], 'ash': [0, 1, 4, 5, 7, 8, 10]}
class Piece:
    """A loop `bars` long. `grid` is the steps in a bar: 12 for 12/8, 16 for 4/4. `beat` is beats a minute, of 3 or 4 steps."""
    def __init__(s, bars, beat, grid=12, mode='dusk', level=-19, swing=.0, once=False, tail=0.):
        s.step = 60 / beat / (3 if grid == 12 else 4); s.grid, s.bars, s.mode, s.level, s.swing, s.once = grid, bars, MODES[mode], level, swing, once; s.len = bars * grid * s.step + tail; n = int((s.len + 9) * R); s.dry = np.zeros((n, 2)); s.wet = np.zeros((n, 2))
    def t(s, bar, step): return (bar * s.grid + step + (s.swing if step % 2 == 1 and s.grid == 16 else 0)) * s.step
    def put(s, x, t, gain=1, pan=0, wet=.25, loose=.007):
        i = max(0, int((t + rng.normal(0, loose)) * R)); x = x[:len(s.dry) - i]; a = (pan + 1) * np.pi / 4; st = np.outer(x * gain, [np.cos(a) * 1.41, np.sin(a) * 1.41]); s.dry[i:i + len(x)] += st; s.wet[i:i + len(x)] += st * wet
    def deg(s, d): return E3 + 12 * (d // 7) + s.mode[d % 7]
    def play(s, who, bar, step, d, dur=1, gain=1, pan=0, wet=.3, attack=.002, release=.25, raw=False): s.put(ins(who).note(d if raw else s.deg(d), dur * s.step, attack, release), s.t(bar, step), gain * rng.uniform(.88, 1.08), pan, wet)
    def line(s, who, bar, notes, gain=1, pan=0, wet=.35, attack=.05, release=.35, up=0):
        """notes: (step, degree, steps long), steps counted from the start of `bar`."""
        for st, d, n in notes: s.play(who, bar, st, d + up, n, gain, pan, wet, attack, release)
    def drum(s, who, bar, pattern, gain=1, pan=0, wet=.16):
        """One letter a step: X loud, x ordinary, o soft, . nothing."""
        for i, c in enumerate(pattern.replace(' ', '').replace('|', '')):
            if c != '.': s.put(ins(who).hit(), s.t(bar, i), gain * {'X': 1.15, 'x': .8, 'o': .42}[c] * rng.uniform(.86, 1.1), pan, wet, .005)
    def say(s, bar, words, gain=1, pan=.25):
        """The talking drum: (step, from, to) in semitones."""
        for st, a, b in words: s.put(bent(ins('talk').hit(), a, b), s.t(bar, st), gain * rng.uniform(.85, 1.1), pan, .25, .004)
    def chord(s, bar, ds, steps, who=('bass', 'cello', 'viola', 'violin'), gain=1, attack=.5, release=.9, low=True):
        for i, d in enumerate(ds): w = who[min(i, len(who) - 1)]; s.play(w, bar, 0, d, steps, gain * (.8 if i == 0 else .55), (-.1, -.35, .3, .45)[min(i, 3)], .5, attack, release)
    def voice(s, t, n=0, gain=1, rate=1, who='voice', pan=0, lp=0):
        x = take(who, n)
        if rate != 1: f = Fraction(1 / rate).limit_denominator(60); x = resample_poly(x, f.numerator, f.denominator)
        x = band(x, 'low', lp) if lp else x; s.put(x, t, gain, pan, .6, 0)
    def kumbengo(s, bar, root, gain=1, who='kora', dense=True, pan=-.18):
        """The kora's ground: thumbs walk below, fingers answer between them."""
        if s.grid == 12: low = [(0, 0), (6, 4), (9, 2)]; high = [(2, 7), (3, 9), (5, 11), (7, 9), (8, 7), (10, 11), (11, 9)] if dense else [(3, 7), (5, 9), (8, 11), (11, 9)]
        else: low = [(0, 0), (6, 4), (8, 0), (11, 2)]; high = [(2, 7), (3, 9), (5, 11), (7, 9), (10, 7), (12, 11), (13, 9), (15, 7)] if dense else [(3, 7), (5, 9), (10, 11), (13, 9)]
        for st, d in low: s.play(who, bar, st, root + d - 7, 8, gain * .95, pan - .08, .3)
        for st, d in high: s.play(who, bar, st, root + d, 5, gain * rng.uniform(.5, .72), pan + .16, .35)
    def run(s, bar, step, top, n=9, gain=.7, every=.5, who='kora', pan=.1):
        """Birimintingo: a quick run falling through the mode, leaning back up at the end."""
        for i in range(n): d = top - i + (2 if i % 4 == 3 else 0); s.play(who, bar, step + i * every, d, 4, gain * (1 - i * .03), pan, .4)
    def finish(s, name):
        ir_n = int(2.4 * R); k = np.linspace(0, 1, ir_n); ir = np.stack([band(rng.normal(size=ir_n), 'low', 4200) * np.exp(-k * 6.2) * (k > .008) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0)); w = band(s.wet, 'high', 160)
        x = s.dry + np.stack([fftconvolve(w[:, c], ir[:, c])[:len(w)] for c in (0, 1)], 1) * .8; n = int(round(s.len * R))
        if not s.once: y = x[:n].copy(); y[:len(x) - n] += x[n:][:n]; x = y  # the ring of the last bar sounds over the first
        x = band(x, 'high', 34); q = np.abs(x).max(1); w_ = int(.2 * R); env = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(w_) / w_, 'same')); ref = np.percentile(env, 70); g = np.where(env > ref, (ref / np.maximum(env, 1e-9)) ** .45, 1); x = x * g[:, None]
        f = band(band(x, 'high', 100), 'low', 9000); x *= 10 ** (s.level / 20) / (np.sqrt(np.mean(f ** 2)) + 1e-9); x = np.tanh(x * 1.15) / 1.15; x *= min(1, .92 / np.abs(x).max())
        pad = int(.12 * R); out = x if s.once else np.concatenate([x[-pad:], x, x[:pad]]); d = os.path.join(ROOT, 'public/audio/music'); os.makedirs(d, exist_ok=True); p = os.path.join(tempfile.mkdtemp(), 'm.wav'); sf.write(p, out, R); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-c:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', f'{d}/{name}.mp3'], check=True)
        print(f'{name}: {s.len:.2f}s  {os.path.getsize(f"{d}/{name}.mp3") // 1024} KB', flush=True); return [round(s.len, 4), not s.once]

BELL = 'x.x.xx.x.x.x'
OATH = [(0, 7, 5), (5, 11, 4), (9, 10, 3), (12, 9, 5), (17, 8, 1), (18, 7, 6), (24, 6, 3), (27, 7, 3), (30, 9, 3), (33, 10, 3), (36, 11, 12)]            # Ade: a rise of a fifth, and the walk home
OATH2 = [(0, 14, 5), (5, 13, 1), (6, 11, 6), (12, 10, 3), (15, 9, 3), (18, 10, 6), (24, 9, 3), (27, 8, 3), (30, 6, 3), (33, 8, 3), (36, 7, 12)]
HEARTH = [(0, 9, 3), (3, 11, 3), (6, 12, 5), (11, 14, 7), (18, 12, 3), (21, 11, 3), (24, 9, 8), (33, 8, 3), (36, 9, 11)]                               # three steps up, held, and back
HEARTH2 = [(0, 14, 5), (5, 13, 1), (6, 12, 3), (9, 11, 3), (12, 12, 6), (18, 9, 5), (24, 8, 3), (27, 9, 3), (30, 11, 3), (33, 8, 3), (36, 7, 12)]
ROAD_TUNE = [(0, 4, 3), (3, 7, 3), (6, 8, 3), (9, 9, 3), (12, 11, 6), (18, 10, 3), (21, 8, 3), (24, 9, 6), (30, 7, 3), (33, 8, 3), (36, 7, 12)]           # a walking tune for two
CROWN = [(0, 0, 9), (9, 1, 3), (12, 0, 9), (21, -3, 3), (24, 0, 6), (30, 3, 3), (33, 1, 3), (36, 0, 12)]                                                 # Obarun: a low circle round one note

def title():
    p = Piece(24, 84, mode='dusk', level=-19)
    roots = [0, 0, 6, 0, 0, 3, 6, 0]
    for b in range(24):
        r = roots[b % 8]; r = r - 7 if r > 4 else r
        if b >= 0: p.kumbengo(b, r, .62 if b < 8 else .5, dense=b >= 4)
        if b % 4 == 3: p.run(b, 6, 14, 11, .42, .5)
        if b >= 4: p.drum('seed', b, 'x.ox.ox.ox.o', .22, .35)
        if b >= 8: p.drum('dundun', b, 'X....o......' if b < 16 else 'X....xX....o', .7); p.drum('bell', b, BELL, .1, .45); p.drum('djTone', b, '..o..x..o.xx' if b % 2 else '..o..x......', .32, -.3)
        if b >= 16: p.drum('djBass', b, 'X..o..x..o..', .5, -.15); p.drum('great', b, 'X...........' if b % 2 == 0 else '......o.....', .6)
        if b % 2 == 0 and b >= 4: p.chord(b, [r - 14, r - 7, r - 3, r + 4], 24, gain=.55 if b < 16 else .8)
    p.line('flute', 4, OATH, .5, .1); p.line('violin', 8, OATH2, .5, .25); p.line('cello', 8, OATH2, .5, -.3, up=-7)
    p.line('horn', 16, OATH, .62, -.2, attack=.06); p.line('violinLoud', 16, OATH, .42, .3, up=7); p.line('horn', 20, OATH2, .62, -.2, up=-0); p.line('violinLoud', 20, OATH2, .45, .3, up=0)
    for b, n in ((8, 0), (12, 1), (16, 2), (20, 0)): p.voice(p.t(b, 0), n, .55)
    p.say(15, [(6, -5, -5), (8, 2, 2), (9, -2, 3), (11, 3, -4)], .6); p.say(23, [(4, -5, 0), (6, 3, 3), (8, 3, -3), (10, -6, -6)], .6); return p
def opening():
    p = Piece(20, 66, mode='night', level=-23)
    roots = [0, 0, 5, 6, 0, 3, 5, 4, 0, 0]
    for b in range(20):
        r = roots[b % 10]; r = r - 7 if r > 3 else r; p.kumbengo(b, r, .42, 'koraSoft', dense=False)
        if b % 2 == 0: p.chord(b, [r - 14, r - 7, r - 3, r + 2], 24, gain=.6, attack=.9, release=1.4)
        if b % 5 == 4: p.drum('far', b, 'o.....x.....', .5)
    p.line('cello', 4, HEARTH2, .45, -.25, attack=.12, up=-7); p.line('viola', 10, OATH, .42, .2, attack=.12); p.line('cello', 14, OATH2, .45, -.2, attack=.12, up=-7)
    p.voice(p.t(0, 6), 0, .4); p.voice(p.t(9, 0), 1, .42); p.voice(p.t(16, 0), 2, .4); p.put(take('bowl', 0), p.t(0, 0), .5, 0, .5); p.put(take('bowl', 1), p.t(10, 0), .5, 0, .5); return p
def explore():
    p = Piece(24, 76, mode='bright', level=-23)
    roots = [0, 0, 6, 3, 0, 4, 3, 0]
    for b in range(24):
        r = roots[b % 8]; r = r - 7 if r > 4 else r; quiet = b in (6, 7, 14, 15); p.kumbengo(b, r, .5 if not quiet else .38, dense=not quiet)
        if 8 <= b < 22:
            for st, d in ((1, 7), (4, 9), (6, 11), (10, 9)): p.play('kalimba', b, st, r + d, 5, .3, .4, .45)
        if b >= 8: p.drum('seed', b, 'x..o..x..o..', .14, .4)
        if b % 8 == 7: p.run(b, 2, 15, 13, .4, .6)
        if b % 2 == 0 and b % 8 < 6: p.chord(b, [r - 14, r - 7, r - 3], 24, ('bass', 'cello', 'viola'), .36, 1.1, 1.4)
        if b >= 16: p.drum('djBass', b, 'x.....o.....', .2); p.drum('djGhost', b, '..o..o..o.o.', .2, -.3)
    p.line('flute', 2, HEARTH, .34, .15, attack=.08); p.line('flute', 16, [(s, d, n) for s, d, n in OATH2], .32, .15, attack=.08); p.voice(p.t(12, 0), 0, .26); return p
def danger():
    p = Piece(16, 60, mode='dread', level=-24)
    for b in range(16):
        r = [0, 0, 1, 0, 0, 0, -2, 0][b % 8]; p.play('bass', b, 0, -14 + r, 13, .55, 0, .5, .4, .8)
        if b % 2 == 0: p.play('celloShake', b, 0, r - 3, 24, .22, -.4, .6, .9, 1.2); p.play('violinShake', b, 6, r + 8, 18, .1, .5, .7, 1.2, 1.4)
        for st, d in ((0, 0), (5, 1), (8, 4)) if b % 2 else ((3, 3), (7, 1)): p.play('mbira', b, st, d + r, 9, .34, .3 if st % 2 else -.3, .6)
        p.drum('far', b, 'o..o........', .5); 
        if b % 4 == 3: p.drum('shekereUp', b, '....o.x.....', .25, .4); p.say(b, [(7, -6, -9), (9, -3, -8)], .3, -.3)
        if b % 4 == 1: p.drum('log', b, '........o.x.', .3, .35)
    p.line('cello', 6, [(0, 4, 8), (8, 5, 4), (12, 4, 11), (24, 1, 9), (33, 0, 14)], .32, -.2, attack=.25); p.voice(p.t(3, 0), 0, .5, who='throat'); p.voice(p.t(11, 0), 0, .5, who='throat'); p.put(take('bowl', 1), p.t(8, 0), .35, 0, .6); return p
def combat():
    p = Piece(24, 122, grid=16, mode='dusk', level=-19.5)
    for b in range(24):
        sec = b // 8; r = [0, 0, 0, 0, 3, 3, -1, 0][b % 8]
        p.drum('djBass', b, 'X..o..x...X.x...', .62, -.1); p.drum('djTone', b, '..x...ox..x...xx' if b % 2 else '..x...ox....x.ox', .42, -.3); p.drum('djSlap', b, '....X.......X..x' if b % 4 != 3 else '....X..xx.x.XxXx', .36, .2); p.drum('djGhost', b, '.o.o.o..o.o.o.o.', .22, .3)
        p.drum('dundun', b, 'X.....x...X.....' if sec else 'X.........x.....', .72); p.drum('shekere', b, 'x.o.X.o.x.o.X.o.', .2, .45); p.drum('bell', b, 'x..x..x...x.x...', .11 if sec else 0.07, -.5)
        pat = [(0, 0), (3, 2), (6, 4), (8, 3), (11, 4), (14, 2)] if b % 2 == 0 else [(0, 4), (2, 3), (5, 2), (8, 0), (10, 2), (13, -1)]
        for st, d in pat: p.play('balafon', b, st, d + r + 7, 3, .42, .3, .2)
        if sec: [p.play('balafon', b, st, d + r, 3, .3, -.35, .2) for st, d in ((2, 0), (4, 4), (7, 0), (10, 4), (12, 0), (15, 2))]
        if sec == 2 or b % 8 in (4, 5, 6): [p.play('celloShort', b, st, r - 7, 2, .4, -.25, .2) for st in (0, 3, 6, 8, 11, 14)]
        if b % 8 == 7: p.say(b, [(0, -4, -4), (2, 2, 2), (4, 2, -3), (7, -6, 1), (10, 3, 3), (12, 3, -6)], .62)
    p.chord(8, [-14, -7, -3], 60, ('bass', 'cello', 'viola'), .4); p.chord(12, [-11, -4, 0], 32, ('bass', 'cello', 'viola'), .4)
    for b, n in ((16, 1), (20, 2)): p.voice(p.t(b, 0), n, .5)
    p.line('horn', 16, [(0, 4, 10), (12, 6, 4), (16, 7, 14), (32, 6, 6), (40, 4, 6), (48, 3, 8), (56, 2, 7)], .42, -.2); return p
def boss(second=False):
    p = Piece(24, 148 if second else 136, mode='dread' if not second else 'ash', level=-18.2 if second else -19)
    for b in range(24):
        sec = b // 8; r = [0, 0, 1, 0, 0, 0, 3, 1][b % 8]; fill = b % 8 == 7
        p.drum('great', b, 'X.....x.....' if not second else 'X..x..X..x.o', .78); p.drum('dundun', b, 'X..X..x.X...' if not fill else 'X.X.X.XxXxXX', .7, .1); p.drum('djBass', b, 'X..o..X..x..', .5, -.15); p.drum('djSlap', b, '..x..X..x.xX' if b % 2 else '..x..X..x..X', .4, .3); p.drum('djTone', b, '.x..x..x.x..', .3, -.35); p.drum('shekere', b, 'X.oX.oX.oX.o', .2, .45)
        if sec or second: p.drum('bell', b, BELL, .1, -.45); p.drum('log', b, 'x..x.x..x.x.', .25, .4)
        cell = [0, 7, 1, 0, 7, 3] if not second else [0, 7, 8, 7, 1, 7]
        for i in range(12): p.play('celloShort', b, i, cell[i % 6] + r - 7, 1.2, .46 if i % 3 == 0 else .3, -.25, .2)
        if sec or second: [p.play('violinShort', b, i, cell[(i + 2) % 6] + r + 7, 1.2, .2, .35, .25) for i in (0, 2, 3, 5, 6, 8, 9, 11)]
        if b % 2 == 0: p.play('bass', b, 0, r - 14, 23, .6, 0, .3, .1, .5)
        if sec == 1 or second: [p.play('balafon', b, st, d + r + 7, 2, .32, .35, .2) for st, d in ((1, 0), (4, 3), (7, 4), (10, 1))]
        if fill: p.say(b, [(0, 3, 3), (3, -2, -2), (5, 4, -4), (8, -5, 2), (10, 3, -7)], .7)
    p.line('trombone', 4 if not second else 0, CROWN, .55, -.2, attack=.03); p.line('horn', 12, CROWN, .5, .2, up=7, attack=.03); p.line('trombone', 16, CROWN, .6, -.2, attack=.03); p.line('horn', 16, CROWN, .5, .25, up=4, attack=.03)
    if second: p.line('violinLoud', 8, [(0, 14, 11), (12, 15, 11), (24, 14, 8), (33, 11, 3), (36, 12, 12), (48, 11, 11), (60, 10, 11), (72, 8, 11), (84, 7, 12)], .42, .3); p.line('horn', 20, CROWN, .55, .1, up=7, attack=.03)
    for b, n in ((8, 0), (12, 1), (16, 2), (20, 0)) if not second else ((0, 2), (4, 0), (8, 1), (12, 2), (16, 0), (20, 1)): p.voice(p.t(b, 0), n, .62 if second else .5)
    for b in (0, 16): p.voice(p.t(b, 0), 0, .5, who='throat')
    return p
def wrath():
    p = Piece(8, 132, mode='bright', level=-17)
    for b in range(8):
        p.drum('great', b, 'X..x..X..xX.', .8); p.drum('dundun', b, 'X.xX.xX.xX.x', .7); p.drum('djSlap', b, 'x.Xx.Xx.XxXX', .42, .3); p.drum('djTone', b, '.x..x..x..x.', .36, -.3); p.drum('shekere', b, 'X.oX.oX.oX.o', .22, .45); p.drum('bellHigh', b, BELL, .12, -.4); p.drum('clap', b, '...X.....X..', .3, .1)
        r = [0, 0, 3, 3, -1, -1, 0, 0][b]; [p.play('kora', b, i, r + [0, 4, 7, 9, 11, 14][i % 6], 4, .5, -.2 + .08 * (i % 6), .3) for i in range(12)]; [p.play('balafon', b, i, r + 7 + [0, 2, 4][i % 3], 2, .32, .4, .2) for i in range(12)]
        if b % 2 == 0: p.chord(b, [r - 14, r - 7, r, r + 4], 24, ('bass', 'celloLoud', 'horn', 'violinLoud'), .8, .05)
    p.line('horn', 0, OATH, .7, -.15, attack=.03); p.line('violinLoud', 0, OATH, .5, .3, up=7, attack=.03); p.line('horn', 4, OATH2, .7, -.15, attack=.03); p.line('violinLoud', 4, OATH2, .5, .3, up=7, attack=.03)
    for b, n in ((0, 0), (2, 1), (4, 2), (6, 0)): p.voice(p.t(b, 0), n, .75)
    return p
def victory():
    p = Piece(10, 92, mode='bright', level=-18, once=True, tail=5)
    for b in range(9):
        r = [0, 3, -1, 0, 0, 3, 4, 0, 0][b]
        if b < 8: p.kumbengo(b, r, .62); p.drum('djBass', b, 'X..o..x..o..', .45); p.drum('djTone', b, '..x..x..x.xx', .36, -.3); p.drum('bell', b, BELL, .1, .4); p.drum('shekere', b, 'x.oX.ox.oX.o', .18, .45); p.drum('dundun', b, 'X....xX.....', .6)
        if b % 2 == 0: p.chord(b, [r - 14, r - 7, r, r + 4], 24, ('bass', 'celloLoud', 'horn', 'violinLoud'), .62, .15, 1.6)
    p.line('horn', 0, OATH, .55, -.2); p.line('violinLoud', 0, OATH, .42, .3, up=7); p.line('violinLoud', 4, OATH2, .5, .3); p.line('horn', 4, OATH2, .5, -.2); p.voice(p.t(0, 0), 0, .6); p.voice(p.t(4, 0), 2, .6); p.run(7, 0, 18, 14, .5, .8); p.drum('great', 8, 'X...........', .8); p.voice(p.t(8, 0), 1, .5); return p
def defeat():
    p = Piece(5, 52, mode='night', level=-22, once=True, tail=4)
    for b, r in enumerate([0, 5 - 7, 3 - 7, 0]): p.chord(b, [r - 14, r - 7, r - 3, r + 2], 13, gain=.7, attack=.4, release=1.6)
    for st, d in ((0, 11), (5, 10), (9, 8), (12, 9), (18, 7), (24, 8), (29, 6), (36, 7)): p.play('koraSoft', 0, st, d, 12, .6, -.1, .5)
    p.drum('far', 0, 'x....o......', .7); p.drum('far', 3, 'x...........', .7); p.voice(p.t(1, 6), 0, .5); return p
def sorrow():
    p = Piece(16, 58, mode='night', level=-24)
    for b in range(16):
        r = [0, 3, -2, 0, 5 - 7, 3, 4 - 7, 0][b % 8]
        for st, d in ((0, -7), (3, 4), (5, 7), (8, 9), (10, 7)): p.play('koraSoft', b, st, r + d, 9, .48 if st else .6, -.15, .45)
        p.chord(b, [r - 14, r - 7, r - 3, r + 2], 13, gain=.42, attack=.9, release=1.5)
    p.line('cello', 4, OATH2, .46, -.2, attack=.14, up=-7); p.line('viola', 8, HEARTH2, .4, .2, attack=.14); p.line('flute', 12, OATH, .3, .1, attack=.1); p.voice(p.t(10, 0), 1, .3); return p
def ancestors():
    p = Piece(16, 54, mode='bright', level=-22.5)
    for b in range(16):
        r = [0, 0, 4 - 7, 0, 3, 3, -1, 0][b % 8]
        for st, d in ((0, 0), (2, 7), (4, 4), (6, 9), (8, 7), (10, 11)): p.play('mbira' if b % 4 < 2 else 'kalimba', b, st, r + d, 9, .36, .3 if st % 4 else -.3, .6)
        p.play('bass', b, 0, r - 14, 13, .5, 0, .5, .6, 1); p.drum('far', b, 'x..o........', .45)
        if b % 2 == 0: p.chord(b, [r - 7, r - 3, r + 4], 25, ('cello', 'viola', 'violin'), .4, 1.3, 1.6)
        if b >= 8: p.drum('shekereUp', b, '......o..o..', .18, .4)
    for b, n in ((0, 0), (3, 1), (6, 2), (9, 0), (12, 1)): p.voice(p.t(b, 0), n, .66)
    p.voice(p.t(5, 0), 0, .3, who='throat'); p.put(take('bowl', 0), p.t(0, 0), .6, 0, .6); p.put(take('bowl', 1), p.t(8, 0), .6, 0, .6); p.say(7, [(6, -4, 1), (8, 1, -5)], .35); p.say(15, [(4, -4, 1), (6, 2, 2), (8, 1, -6)], .35); return p
def hearth():
    """The warm theme. Nothing in Chapter I plays it in full."""
    p = Piece(16, 70, mode='major', level=-22.5)
    for b in range(16):
        r = [0, 5 - 7, 3, 4, 0, 5 - 7, 3, 0][b % 8]; r = r - 7 if r == 4 else r; p.kumbengo(b, r, .5, 'koraSoft', dense=b >= 8)
        if b % 2 == 0: p.chord(b, [r - 14, r - 7, r - 3], 24, ('bass', 'cello', 'viola'), .38, 1, 1.3)
        if b >= 8: p.drum('seed', b, 'x..o..x..o..', .12, .4)
    p.line('flute', 0, HEARTH, .4, .12, attack=.08); p.line('cello', 4, HEARTH2, .45, -.2, attack=.1, up=-7); p.line('flute', 8, HEARTH, .4, .25, attack=.08); p.line('cello', 8, HEARTH, .4, -.25, attack=.1, up=-9); p.line('violin', 12, HEARTH2, .36, .2, attack=.1); p.line('cello', 12, HEARTH2, .36, -.25, attack=.1, up=-7); return p
def road(dark=False):
    """The walking tune. `dark` is the slow setting of the same notes, an octave down."""
    p = Piece(16, 62 if dark else 96, mode='dread' if dark else 'bright', level=-22)
    for b in range(16):
        r = [0, 0, 3, 0, -1, 3, 4 - 7, 0][b % 8]
        if dark: p.chord(b, [r - 14, r - 7, r - 3], 13, ('bass', 'celloShake', 'viola'), .45, .5, 1); p.drum('far', b, 'x..o........', .55); p.play('mbira', b, 6, r + 7, 8, .3, .3, .6)
        else: p.kumbengo(b, r, .55); p.drum('seed', b, 'x.ox.ox.ox.o', .18, .4); p.drum('djBass', b, 'x..o..x.....', .34); p.drum('djTone', b, '..o..x..o.x.', .28, -.3); p.drum('bell', b, BELL, .07, .45)
    if dark: p.line('cello', 0, ROAD_TUNE, .5, -.2, attack=.15, up=-7); p.line('horn', 8, ROAD_TUNE, .45, .1, attack=.1, up=-7); p.voice(p.t(4, 0), 0, .5, who='throat'); p.voice(p.t(12, 0), 1, .35)
    else: [p.play('balaSoft', 4, st, d, 4, .5, .3, .3) for st, d, _ in ROAD_TUNE]; p.line('flute', 8, ROAD_TUNE, .42, .1, attack=.05); p.line('cello', 12, ROAD_TUNE, .45, -.2, attack=.08, up=-7); [p.play('balaSoft', 12, st, d, 4, .45, .3, .3) for st, d, _ in ROAD_TUNE]
    return p
def crown():
    p = Piece(16, 56, mode='ash', level=-22)
    for b in range(16):
        r = [0, 0, 1, 0, 0, 3, 1, 0][b % 8]; p.play('bass', b, 0, r - 14, 13, .7, 0, .5, .3, .9); p.play('celloShake', b, 0, r - 7, 13, .24, -.35, .5, .6, .9); p.drum('great', b, 'x...........' if b % 2 == 0 else '......o.....', .6); p.drum('dundun', b, '...o.x......', .4, .2)
        if b % 2: p.drum('bell', b, '........o...', .16, .4)
    p.line('trombone', 0, CROWN, .42, -.15, attack=.1); p.line('horn', 8, CROWN, .42, .15, attack=.1, up=7); p.line('trombone', 8, CROWN, .42, -.15, attack=.1); p.voice(p.t(4, 0), 0, .7, who='throat'); p.voice(p.t(12, 0), 0, .7, who='throat'); p.voice(p.t(8, 0), 2, .45, .84); p.put(ins('gong').hit(), p.t(0, 0), .35, 0, .5); return p
PIECES = {'oath': title, 'opening': opening, 'morning': explore, 'ashfall': danger, 'hunt': combat, 'warlord': boss, 'hollow': lambda: boss(True), 'wrath': wrath, 'dawn': victory, 'dust': defeat, 'sorrow': sorrow, 'ancestors': ancestors, 'hearth': hearth, 'road': brother, 'road-two': lambda: road(True), 'crown': crown}
if __name__ == '__main__':
    T = os.path.join(ROOT, 'src/config/musicBank.ts'); have = dict(re.findall(r"'([\w-]+)': (\[[^\]]+\])", open(T).read())) if os.path.exists(T) else {}
    for n in ONLY or PIECES: rng = np.random.default_rng(abs(hash(n)) % 1000 if False else sum(map(ord, n))); have[n] = str(PIECES[n]().finish(n)).replace('True', 'true').replace('False', 'false')
    open(T, 'w').write("/** Written by art/audio/score.py. Each piece in public/audio/music: how long one turn of it is, in seconds, and whether it goes round. */\nexport const MUSIC = {\n" + ''.join(f"  '{n}': {have[n]},\n" for n in PIECES if n in have) + "} as const satisfies Record<string, readonly [number, boolean]>;\nexport type MusicId = keyof typeof MUSIC;\n/** Silence kept before the start of a looping file, so it can begin anywhere in that stretch and still join itself. */\nexport const MUSIC_PAD = 0.12;\n")
