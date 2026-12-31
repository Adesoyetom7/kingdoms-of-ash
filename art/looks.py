"""Body and face recipes. Each value is how far to push one MakeHuman target. Matched by eye to the approved sheets."""
M = 'macrodetails/'
U = M + 'universal-male-young-'
LOOKS = {
  'ade': {
    M + 'african-male-young': 1.0, U + 'maxmuscle-averageweight': .5, U + 'averagemuscle-averageweight': .5,
    'torso/torso-vshape-incr': .5, 'torso/torso-muscle-pectoral-incr': .4, 'torso/torso-muscle-dorsi-incr': .35,
    'lr:armslegs/upperarm-shoulder-muscle-incr': .4, 'lr:armslegs/upperarm-muscle-incr': .3,
    'neck/neck-scale-horiz-incr': .25,
    'head/head-square': .12, 'head/head-scale-horiz-decr': .35, 'head/head-oval': .15, 'head/head-rectangular': .2, 'chin/chin-width-incr': .3, 'chin/chin-bones-incr': .35, 'chin/chin-prominent-incr': .25,
    'lr:cheek/cheek-bones-incr': .45, 'lr:cheek/cheek-volume-decr': .3, 'eyebrows/eyebrows-trans-down': .8, 'eyebrows/eyebrows-angle-down': .25, 'eyebrows/eyebrows-trans-forward': .35,
    'lr:eyes/eye-scale-incr': .35, 'lr:eyes/eye-height2-incr': .35, 'forehead/forehead-scale-vert-decr': .35,
    'nose/nose-width1-decr': .35, 'nose/nose-width2-decr': .4, 'nose/nose-width3-decr': .25, 'nose/nose-nostrils-width-decr': .25, 'nose/nose-hump-incr': .1,
    'mouth/mouth-scale-horiz-decr': .15, 'mouth/mouth-cupidsbow-incr': .3, 'mouth/mouth-lowerlip-volume-incr': .25,
    'nose/nose-point-up': .1, 'nose/nose-scale-vert-incr': .1,
  },
  'soldier': {
    M + 'african-male-young': 1.0, U + 'averagemuscle-averageweight': .75, U + 'maxmuscle-averageweight': .25, 'torso/torso-vshape-incr': .2, 'lr:cheek/cheek-volume-decr': .8, 'lr:cheek/cheek-bones-incr': .6, 'head/head-oval': .3, 'eyebrows/eyebrows-trans-down': .6,
  },
  'brute': {
    M + 'african-male-young': 1.0, U + 'maxmuscle-maxweight': .75, U + 'maxmuscle-averageweight': .25, 'torso/torso-vshape-incr': .9, 'torso/torso-muscle-pectoral-incr': .9, 'torso/torso-muscle-dorsi-incr': 1., 'torso/torso-scale-horiz-incr': .55, 'torso/torso-scale-depth-incr': .5,
    'lr:armslegs/upperarm-shoulder-muscle-incr': 1., 'lr:armslegs/upperarm-muscle-incr': 1., 'lr:armslegs/lowerarm-muscle-incr': 1., 'lr:armslegs/upperarm-fat-incr': .4, 'lr:armslegs/lowerarm-fat-incr': .7, 'lr:armslegs/hand-scale-incr': .9, 'lr:armslegs/upperleg-muscle-incr': .7, 'lr:armslegs/lowerleg-muscle-incr': .7, 'neck/neck-scale-horiz-incr': 1., 'neck/neck-scale-depth-incr': .8, 'neck/neck-scale-vert-decr': .8,
    'head/head-square': .6, 'chin/chin-prominent-incr': .5, 'chin/chin-width-incr': .7, 'eyebrows/eyebrows-trans-down': 1., 'eyebrows/eyebrows-trans-forward': 1., 'nose/nose-width1-incr': .4,
  },
  'guardian': {
    M + 'african-male-young': 1.0, U + 'averagemuscle-averageweight': .45, U + 'maxmuscle-averageweight': .55, 'torso/torso-vshape-incr': .5, 'lr:cheek/cheek-bones-incr': .7, 'lr:cheek/cheek-volume-decr': .5, 'head/head-rectangular': .4, 'eyebrows/eyebrows-trans-down': .6, 'chin/chin-bones-incr': .5,
  },
}

# Paint and texture settings. Scar points are metres from the eye line: x (his left is +), y.
META = {
  'ade': {'skinTex': 2048, 'fitTex': 2048, 'tint': (1.0, .955, .90), 'gamma': .97, 'fade': .72, 'glowProps': ('oathkeeper',),
    'cloth': {'tabard': (320, 768, (88, 30, 40), (188, 134, 72), .10, 3, 1, True), 'tail': (320, 768, (88, 30, 40), (188, 134, 72), .12, 8, 2, True), 'strip': (200, 768, (82, 28, 37), (176, 124, 66), .2, 12, 1, True), 'side': (384, 640, (70, 60, 52), (132, 96, 58), .26, 5, False, False)},
    'scars': [([(-.026, .066), (-.029, .052), (-.024, .040), (-.027, .030)], .0016), ([(-.058, -.014), (-.050, -.028), (-.043, -.040), (-.040, -.047)], .0017), ([(-.063, -.022), (-.057, -.026)], .0012)]},
  'soldier': {'skinTex': 1024, 'fitTex': 2048, 'propTex': 512, 'grey': .92, 'tint': (.72, .65, .60), 'rough': .1, 'beard': False, 'eyedim': .1, 'glow': None, 'cloth': {'front': (256, 640, (58, 50, 44), (126, 98, 60), .22, 21, 1, True), 'side': (256, 640, (50, 45, 41), (110, 86, 56), .34, 25, False, False)}},
  'brute': {'skinTex': 2048, 'fitTex': 1024, 'propTex': 512, 'glowProps': ('claws',), 'grey': .8, 'tint': (1.0, .92, .86), 'rough': .16, 'beard': False, 'eyedim': .1, 'glow': None, 'cloth': {'front': (320, 640, (62, 54, 47), (140, 106, 62), .25, 31, 1, True), 'side': (256, 640, (54, 48, 43), (110, 86, 56), .38, 35, False, False)}},
  'guardian': {'skinTex': 1024, 'fitTex': 2048, 'propTex': 1024, 'grey': .75, 'tint': (.85, .76, .68), 'rough': .1, 'beard': True, 'beardcol': (.06, .055, .05), 'eyedim': .2, 'glow': None, 'cloth': {'front': (320, 768, (118, 104, 82), (196, 158, 92), .14, 41, 2, True), 'side': (320, 768, (96, 86, 70), (170, 136, 80), .28, 45, 1, False)}},
}


def _glow(kind):
    import numpy as np, skinpaint
    def f(P, T, b, fib, rgb):
        out = np.zeros(P.shape); x, y, z = P[..., 0], P[..., 1], P[..., 2]; sk = T == 1; red = np.array([1., .10, .025]); eye = T == 2
        out[eye] = np.array([1., .32, .05]) * .9
        head = b.eye
        if kind == 'brute':  # the corruption holds the forearms, one side of the head and half the chest
            R = np.zeros(P.shape[:2])
            for s in 'LR':
                a, h = b.J[f'fore{s}'], b.J[f'hand{s}']; d = (h - a) / np.linalg.norm(h - a); t = (P - a) @ d; near = np.linalg.norm(P - a - d * np.clip(t, -.1, .5)[..., None], axis=-1) < .16; R = np.maximum(R, near * np.clip((t - (-.02 if s == 'R' else .08)) / .16, 0, 1))
            R = np.maximum(R, np.clip((-x + .01) / .03, 0, 1) * np.clip((y - head[1] + .16) / .05, 0, 1) * np.clip((z + .06) / .08, 0, 1)); R = np.maximum(R, np.clip(1 - np.linalg.norm((P - np.array([-.13, b.J['neck'][1] - .13, .10])) / [1, 1.2, 1.2], axis=-1) / .20, 0, 1) * 1.3)
            R = np.clip(R, 0, 1); v = skinpaint.veins(P, 17, .010, 2); fine = skinpaint.veins(P, 42, .005, 5); m = (R * (.55 + .45 * fib) * sk)[..., None]
            rgb[..., :3] = rgb[..., :3] * (1 - m * .85) + np.array([.17, .018, .013]) * m * .85; spread = np.clip(R + .10, 0, 1)
            out += ((v ** 1.5 * np.clip(R * 1.4, 0, 1) + fine * R * .5 + v ** 3 * (spread > .1) * .10) * sk)[..., None] * red
            out += (R ** 2 * .05 * sk)[..., None] * red
            tn = T == 3; out[tn] = (red * (.18 + .55 * fib[..., None]))[tn]
        else:
            v = skinpaint.veins(P, 24, .006, 3); k = {'soldier': .75, 'guardian': .4}[kind]; mask = np.clip(np.sin(x * 23 + 1) * np.sin(y * 17) + .25, 0, 1); dk = (v * mask * sk)[..., None]; rgb[..., :3] *= 1 - .6 * dk; out += dk ** 2 * np.array([1., .24, .05]) * k
        return out
    return f


for _k in ('soldier', 'brute', 'guardian'): META[_k]['glow'] = _glow(_k)
