"""
TEMPORARY narration for the opening, so its timing can be judged before a person records it.

    python -m venv v && v/bin/pip install kokoro-onnx numpy scipy soundfile
    v/bin/python art/audio/narration.py <folder holding model.onnx and the voice .bin files>

The voices are synthetic: Kokoro-82M (Apache 2.0, huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), run on this machine.
A finished recording replaces a line by taking its file name, public/audio/voice/<line>.mp3. Then set TEMPORARY_VOICE to false in src/config/voice.ts.
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from kokoro_onnx import Kokoro

D = sys.argv[1]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); OUT = f'{ROOT}/public/audio/voice'; os.makedirs(OUT, exist_ok=True)
names = [f[:-4] for f in sorted(os.listdir(D)) if f.endswith('.bin')]; pack = os.path.join(tempfile.mkdtemp(), 'voices.npz')
np.savez(pack, **{n: np.fromfile(f'{D}/{n}.bin', np.float32).reshape(-1, 1, 256) for n in names}); k = Kokoro(f'{D}/model.onnx', pack)
V = lambda n: k.get_voice_style(n)
# Who speaks with which voice, how fast, and how far the pitch is lowered.
CAST = {'NARRATOR': (V('am_onyx') * .5 + V('bm_george') * .25 + V('am_fenrir') * .25, .84, .93), 'ADE': (V('am_fenrir') * .5 + V('am_michael') * .5, .88, .96)}
# The voices themselves are British and American, so every line is spelled out by sound, the way educated West African English says it: pure
# vowels (e, o) instead of glides, full vowels where British English swallows them, no r after a vowel, d for the soft th, and even stress.
# It is an approximation. A Nigerian speaker, or a voice model trained on Nigerian speakers, is the real answer.
SOUNDS = {
    'opening1': ['bifˈɔː di ˈaʃɛs, dˈɛː wɔz a kˈiŋdˌɔm.'],
    'opening2': ['a kˈiŋdˌɔm bˈilt nˈɔt ɔpˈɔn fˈiːa, bɔt ɔpˈɔn an ˈoːθ.'],
    'opening3': ['an ˈoːθ dˌat nˈoː kɹˈWn wɔz ɡɹˈeːta dˌan its pˈiːpul.'],
    'opening4': ['bɔt ˈiːvɛn di stɹˈɔŋɡɛst kˈiŋdˌɔmz kan fˈɔːl fɹɔm wiðˈin.'],
    'opening5': ['di θɹˈoːn wɔz tˈeːkɛn.'],
    'opening6': ['di ɹˈYal blˈɔdlˌIn wɔz hˈʌntɛd.'],
    'opening7': ['and its ɹˈItful ˈɛːa wɔz iɹˈeːzd fɹɔm hˈɪstəɹi.'],
    'opening8': ['dˈeː tˈuk mI hˈoːm.', 'mI fˈamilˌi.', 'mI nˈeːm.'],
    'opening9': ['deː ʃˈud hav tˈeːkɛn mI lˈIf, wɛn deː hˈad di ʧˈaːns.'],
    'opening10': ['sˈɔm kˈiŋdˌɔmz aː ɹimˈɛmbad fɔ dɛː ɡlˈɔːɹi.'],
    'opening11': ['ˈɔdaz, fɔ dɛː distɹˈɔkʃˌɔn.'],
    'opening12': ['hˈɪz wud biː ɹimˈɛmbad, fɔ wˈɔt ɹˈoːz fɹɔm di ˈaʃɪz.'],
}
lines = re.findall(r"^  (opening\d+): \[\{ who: '(\w+)', text: '([^']+)'", open(f'{ROOT}/src/config/story.ts').read(), re.M); R = 44100; table = {}
def band(x, kind, f): return sosfilt(butter(2, f, kind, fs=R, output='sos'), x)
for key, who, text in lines:
    style, speed, pitch = CAST[who]; ys = []
    for p in SOUNDS[key]: y, r = k.create(p, voice=style, speed=speed / pitch, is_phonemes=True); ys += [y, np.zeros(int(r * .5))]
    x = np.concatenate(ys[:-1]); x = resample_poly(x, R // 300, r // 300); q = int(round(1000 * pitch)); x = resample_poly(x, 1000, q)
    a = np.abs(x) > .01; i = np.flatnonzero(a); x = x[max(0, i[0] - 1500):i[-1] + 6000]; x = band(x, 'high', 65); x = x + .35 * band(x, 'low', 240)
    x = np.tanh(x / np.abs(x).max() * 1.7); x *= .7 / np.abs(x).max(); n = 1200; x[:n] *= np.linspace(0, 1, n); x[-5000:] *= np.linspace(1, 0, 5000)
    w = f'{D}/{key}.wav'; sf.write(w, x, R); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', '1', '-b:a', '96k', '-map_metadata', '-1', f'{OUT}/{key}.mp3'], check=True); table[key] = round(len(x) / R, 2)
open(f'{ROOT}/src/config/voice.ts', 'w').write("/** True while the spoken lines are stand-ins. The opening then says so on screen. */\nexport const TEMPORARY_VOICE = true;\n/** Lines with a recording in public/audio/voice/, and how long each lasts in seconds. */\nexport const VOICE: Record<string, number> = " + json.dumps(table) + ';\n')
print(table)
