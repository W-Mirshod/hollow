# The Sewer Hound's clips: a man gone long and low. It pours along the floor like a lizard, belly almost on it; the split head hangs
# half shut, tasting the air, and opens all at once. See quad.py for the pose's fields and build4.py for what this file must give.
import math, numpy as np
from quad import curve as K, spring, noise, ss
import moves
from moves import add
NAME, HEIGHT, LO = 'sewer', 1.4, 3000
SP = ('spine_01', 'spine_02', 'spine_03'); TAIL = ('tail_01', 'tail_02')
LEGS = {**{f'f{s}': dict(chain=[f'clavicle_{s}', f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}', None], blade=.3) for s in 'lr'},
        **{f'h{s}': dict(chain=[None, f'thigh_{s}', f'calf_{s}', f'foot_{s}', None]) for s in 'lr'}}
REST = {'neck_01': (0, -7, 0), 'Head': (0, -8, 0)}   # the picture's head looks a little to its left
def fix(m, arm):
    """The mouth by hand: skull rigid, and four jaws round one hole (upper and lower teeth, a cheek corner either side)."""
    import weights as w
    N = [b.name for b in arm.data.bones]; W, P = w.read(m, N); a = math.radians(14); x, y, z = P.T; f = (x + .02) * math.sin(a) - (y + .98) * math.cos(a); u = (x + .02) * math.cos(a) + (y + .98) * math.sin(a)
    head = (((x + .02) / .24) ** 2 + ((y + 1.0) / .23) ** 2 + ((z - .99) / .21) ** 2 < 1) | ((y < -1.04) & (z > .55)); s = w.smooth
    dn = s(-.05, .05, .865 - .08 * np.clip(f, 0, .5) - z) * s(-.02, .09, f); up = s(.92, .99, z) * s(.10, .30, f) * (1 - dn); sd = (1 - dn) * (1 - s(.92, .99, z)) * s(.14, .30, f)
    H = np.zeros_like(W)
    for n, v in (('jaw_u', up), ('jaw_d', dn), ('jaw_l', sd * s(-.03, .03, u)), ('jaw_r', sd * s(-.03, .03, -u)), ('Head', 1 - up - dn - sd)): H[:, N.index(n)] = v
    J = [N.index(n) for n in PET]; W[:, N.index('Head')] += W[:, J].sum(1); W[:, J] = 0   # nothing outside the head hangs on a jaw
    W[head] = H[head]; near = (y < -.72) & (y > -1.16) & (z > .5); W = w.ease(m, P, W, near, 6); W = w.ease(m, P, W, head, 2); w.write(m, N, W, (y < -.6) & (z > .3))
SIDE = {'l': 1, 'r': -1}
# The four jaws: each turns about its own hinge. petal(+) opens, (-) shuts. (up, down, left, right)
PET = {'jaw_u': (-1, 0), 'jaw_d': (1, 0), 'jaw_l': (0, 1), 'jaw_r': (0, -1)}
def jaws(o, lag=(0, 0, 0, 0)): return {b: (p * (o + lag[i]), y * (o + lag[i]), 0) for i, (b, (p, y)) in enumerate(PET.items())}
SHUT = -10
def clips(rig):
    home = {k: tuple(rig.ball[k][:2]) for k in rig.legs}; Z = {k: rig.ball[k][2] for k in rig.legs}
    def foot(k, dx=0, dy=0, dz=0, **q): x, y = home[k]; return dict(ball=(x + dx * SIDE[k[1]], y + dy, Z[k] + dz), **q)
    legs = lambda t, tr: {k: foot(k, *(tr[k](t)[:3] if k in tr else (0, 0, 0)), heel=float(tr[k](t)[3]) if k in tr else 0) for k in home}
    base = {'pos': (0, 0, -.13), 'spine_02': (-3, 0, 0), 'fl': dict(swivel=30), 'fr': dict(swivel=-30), 'hl': dict(swivel=-14), 'hr': dict(swivel=14)}; HP = 0   # low, elbows and knees out
    go = lambda a, b: {k: (x, y + (a if k[0] == 'f' else b)) for k, (x, y) in home.items()}   # on the move the hands come back under the shoulders
    # --- idle: the belly breathes against the floor, the four jaws ease open and shut out of step, the head searches by smell
    n = 120; T = n / 30; w = 2 * math.pi / T
    hy = K((0, 0), (.7, 0), (.95, 24), (1.6, 26), (1.85, -4), (2.0, -22), (2.9, -24), (3.4, 0), (T, 0)); hp = K((0, 0), (.95, -8), (1.6, 6), (2.0, 8), (2.4, -6), (2.9, 2), (3.4, 0), (T, 0))
    flare = K((0, 0), (1.62, 0), (1.72, 16), (1.95, 2), (2.05, 12), (2.3, 0), (T, 0))
    def idle(i):
        t = i / 30; b = math.sin(2 * w * t); s = math.sin(w * t)
        return add(base, legs(t, {}), {'pos': (.012 * s, 0, .010 * b), 'rot': (0, 3 * s, 1.5 * s), 'spine_01': (1 * b, -3 * s, 0), 'spine_02': (-2.2 * b, -3 * s, 0), 'spine_03': (1.4 * b, 2 * s, 0), 'neck_01': (hp(t) * .5, hy(t) * .45, 0),
            'Head': (hp(t) * .5, hy(t) * .55, 6 * math.sin(w * t + 1)), 'tail_01': (0, 12 * math.sin(w * t - .6), 0), 'tail_02': (0, 18 * math.sin(w * t - 1.5), 0)},
            jaws(SHUT + 5 * math.sin(2 * w * t) + flare(t), [3 * math.sin(3 * w * t + a) for a in (0, 1.6, 3.1, 4.7)]))
    yield ('idle', n, idle, dict(loop=True))
    # --- walk and run: a slither. The body waves from head to tail, each arm reaching as its side of the wave opens
    yield moves.gait(rig, 'walk', .80, 1.7, dict(hl=0, fl=.44, hr=.5, fr=.94), (.62, .62), (.12, .10), go(.22, .06), peel=(34, 40), hang=(62, 60), slap=16, spine=SP, tail=TAIL, base=base, twist=(34, 26), drop=(40, 40), sway=.12,
        bob=(.012, .1), look=(HP, 0, 0), headbob=2, splay=(.7, .7), wave=(12, .9), wag=8, extra=dict(bob2=1, pose=lambda c: jaws(SHUT + 5 * math.sin(4 * math.pi * c), [3 * math.sin(2 * math.pi * c + a) for a in (0, 1.6, 3.1, 4.7)])))
    yield moves.gait(rig, 'run', .467, 5.4, dict(hl=0, fl=.40, hr=.5, fr=.90), (.36, .36), (.17, .14), go(.24, .04), peel=(45, 48), hang=(80, 70), slap=20, spine=SP, tail=TAIL, base=base, twist=(24, 20), drop=(30, 30), sway=.10,
        bob=(.02, .15), pitch=(2.5, .3), look=(HP - 4, 0, 0), headbob=3, splay=(.6, .6), wave=(14, .85), wag=10, extra=dict(bob2=1, pose=lambda c: jaws(0 + 6 * math.sin(4 * math.pi * c), [3 * math.sin(2 * math.pi * c + a) for a in (0, 1.6, 3.1, 4.7)])))
    # --- attack: it flattens, and the head is simply there, wide open; the jaws close one after another (lands at .30 s)
    n = 27; e = n / 30; body = K((0, (0, 0, 0)), (.13, (.12, -.05, 5)), (.30, (-.34, .07, -9)), (.40, (-.38, .02, -3)), (.62, (-.26, -.02, 2)), (e, (0, 0, 0)))
    nk = K((0, 0), (.13, 12), (.29, -14), (.42, 6), (e, 0)); op = [K((0, SHUT), (.12, SHUT - 4), (.25, 17), (.31, 18), (.36 + d, SHUT - 6), (.7, SHUT - 6), (e, SHUT)) for d in (0, .03, .06, .045)]
    fr = {f'f{s}': K((0, (0, 0, 0, 0)), (.12, (0, 0, 0, 14)), (.24, (.05, -.26, .20, 40)), (.33 + d, (.06, -.36, 0, 0)), (.60 + d, (.06, -.36, 0, 0)), (.74 + d, (.03, -.15, .08, 40)), (.84 + d, (0, 0, 0, 0)), (e, (0, 0, 0, 0))) for s, d in (('l', 0), ('r', .03))}
    hd = {f'h{s}': K((0, (0, 0, 0, 0)), (.14, (0, 0, 0, 4)), (.30, (0, 0, 0, 55)), (.6, (0, 0, 0, 44)), (.8, (0, 0, 0, 0)), (e, (0, 0, 0, 0))) for s in 'lr'}
    def attack(i):
        t = i / 30; y, z, p = body(t); sh = ss(.36, .42, t) * (1 - ss(.62, .78, t)) * math.sin((t - .36) * 2 * math.pi * 6)
        return add(base, legs(t, {**fr, **hd}), {'pos': (0, y, z), 'rot': (p, sh * 3, 0), 'spine_02': (-p * .5, sh * 5, 0), 'spine_03': (-p * .3, sh * 7, sh * 6), 'neck_01': (nk(t) * .5, sh * 9, 0), 'Head': (nk(t) * .5, sh * 9, sh * 24), 'tail_01': (-p, -sh * 9, 0), 'tail_02': (-p, -sh * 14, 0)}, {b: (q * op[k](t), y * op[k](t), 0) for k, (b, (q, y)) in enumerate(PET.items())})
    yield ('attack', n, attack, {})
    # --- attack2: whips round from the side, one arm raking across, the head following it open (lands at .30 s)
    yw = K((0, 0), (.14, -26), (.31, 24), (.45, 20), (e, 0)); fw = K((0, 0), (.14, .08), (.31, -.24), (.5, -.20), (e, 0)); o2 = K((0, SHUT), (.16, 10), (.27, 17), (.34, 15), (.42, SHUT - 6), (.7, SHUT), (e, SHUT))
    fr2 = {'fl': K((0, (0, 0, 0, 0)), (.14, (.16, .10, .34, 60)), (.24, (.22, -.36, .36, 10)), (.32, (-.12, -.50, .10, -25)), (.37, (-.22, -.46, 0, 0)), (.58, (-.22, -.46, 0, 0)), (.70, (-.08, -.2, .08, 40)), (.82, (0, 0, 0, 0)), (e, (0, 0, 0, 0)))}
    def attack2(i):
        t = i / 30; q = yw(t)
        return add(base, legs(t, {**fr2, **hd}), {'pos': (0, fw(t), .05 * ss(.1, .3, t) * (1 - ss(.35, .6, t))), 'rot': (-4 * ss(.1, .25, t) * (1 - ss(.35, .6, t)), q * .35, q * .3), 'spine_01': (0, q * .3, 0), 'spine_02': (0, q * .35, q * .2), 'spine_03': (0, q * .35, q * .2), 'neck_01': (0, q * .4, 0), 'Head': (4, q * .4, q * .8), 'tail_01': (0, -q * .7, 0), 'tail_02': (0, -q, 0)}, jaws(o2(t)))
    yield ('attack2', n, attack2, {})
    # --- hit: it folds sideways round the wound, jaws clapping open
    n = 15; e = n / 30; k = K((0, 0), (.09, 1), (.2, .7), (e, 0)); r = K((0, 0), (.08, 1), (.2, -.4), (.32, .2), (e, 0))
    fr = {'fr': K((0, (0, 0, 0, 0)), (.1, (-.02, .08, .07, 40)), (.22, (.06, .08, 0, 0)), (.38, (.03, .04, .04, 20)), (e, (0, 0, 0, 0)))}
    def hit(i):
        t = i / 30; q = k(t); s = r(t)
        return add(base, legs(t, fr), {'pos': (.05 * q, .10 * q, .02 * q), 'rot': (0, -10 * q, 8 * q), 'spine_01': (0, 9 * q, 0), 'spine_02': (-4 * q, 14 * q, 6 * q), 'spine_03': (0, 12 * q, 8 * q), 'neck_01': (-10 * s, 14 * s, 0), 'Head': (-12 * s, 18 * s, 26 * s), 'tail_01': (0, -24 * s, 0), 'tail_02': (0, -34 * s, 0)}, jaws(SHUT + 24 * q, (0, 6 * s, -8 * s, 9 * s)))
    yield ('hit', n, hit, {})
    # --- death: it rears, rolls over on its back and draws its limbs in like a dead insect; the jaws fall open one by one
    n = 57; e = n / 30; rl = K((0, 0), (.16, -8), (.5, 60), (.78, 158), (.92, 172), (1.1, 164), (e, 166)); bz = K((0, 0), (.16, .10), (.45, .12), (.80, 0), (e, 0)); by = K((0, 0), (.2, .06), (.8, .10), (e, .10)); bx = K((0, 0), (.2, -.03), (.85, .34), (e, .36))
    def death(i):
        t = i / 30; g = ss(.28, .70, t); c = ss(.8, 1.35, t); tw = math.sin(t * 2 * math.pi * 7) * ss(.85, .95, t) * (1 - ss(1.1, 1.5, t)); L = {}
        for k_, d in (('fl', 0), ('fr', .05), ('hl', .06), ('hr', .02)):
            f = k_[0] == 'f'; L[k_] = foot(k_, 0, -.03 * ss(0, .2, t), .10 * ss(.1, .3, t), heel=30 * ss(.05, .3, t)); L[k_].update(rel=ss(.18 + d, .48 + d, t), at=(-SIDE[k_[1]] * .10 * c, (.16 if f else -.14) * c, .06 + (.20 if f else .17) * c + .015 * tw), hang=60 + 45 * c)
        return add({k: base[k] for k in home}, {'pos': (bx(t), by(t), bz(t) - .13 * (1 - g)), 'rot': (-14 * ss(.02, .18, t) * (1 - ss(.35, .7, t)) - 9 * ss(.6, .9, t), 5 * g, rl(t))}, L, {'spine_01': (6 * c, 6 * g, -6 * g * (1 - c)), 'spine_02': (9 * c, 6 * g, -10 * g * (1 - c)), 'spine_03': (6 * c, 5 * g, -8 * g * (1 - c)), 'neck_01': (-16 * ss(.05, .2, t) * (1 - g) + 10 * ss(.5, .9, t), 10 * g + 3 * tw, 0), 'Head': (-8 * c, 12 * g + 3 * tw, 0),
            'tail_01': (40 * ss(.55, .95, t), 22 * g + 6 * tw, 0), 'tail_02': (-26 * ss(.6, 1.0, t), 36 * g + 9 * tw, 0)}, {b: (p * o, y * o, 0) for k2, (b, (p, y)) in enumerate(PET.items()) for o in [SHUT + 26 * ss(.02, .14, t) * (1 - ss(.45, .7, t)) + 22 * ss(.95 + .13 * k2, 1.15 + .13 * k2, t)]})
    yield ('death', n, death, dict(floor='rests on its trunk', land=24, rest={'trunk': 6, 'chest': 3, 'pelvis': 3, 'Head': 4, 'tail_02': 2}))
    # --- rise: the head comes up first and opens; then the arms hook over the edge and the long body is drawn up after it
    n = 75; e = n / 30; DN = -1.05
    bd = K((0, (.30, DN - 1.10, -56)), (.18, (.30, DN - .85, -56)), (.50, (.30, DN - .06, -52)), (.80, (.30, DN + .02, -54)), (1.3, (.16, -.52, -30)), (1.45, (.14, -.50, -28)), (1.95, (.02, -.06, -4)), (2.15, (0, -.03, 2)), (e, (0, 0, 0))); up = {}
    for s, d in (('l', 0), ('r', .18)):
        up['f' + s] = K((0, (-.03, .10, -.8, 80)), (.40 + d, (-.03, .08, -.40, 80)), (.66 + d, (0, .02, .26, 60)), (.80 + d, (.03, -.08, 0, 0)), (1.85 + d, (.03, -.08, 0, 0)), (1.98 + d, (.01, -.04, .06, 30)), (2.08 + d, (0, 0, 0, 0)), (e, (0, 0, 0, 0)))
        up['h' + s] = K((0, (0, 0, -1.1, 60)), (1.10 + d, (0, 0, -.7, 60)), (1.45 + d, (.08, -.06, .07, 60)), (1.60 + d, (.06, -.04, 0, 0)), (2.12 + d, (.06, -.04, 0, 0)), (2.22 + d, (.03, -.02, .04, 25)), (2.31 + d, (0, 0, 0, 0)), (e, (0, 0, 0, 0)))
    ne = K((0, 10), (.35, -8), (.8, 4), (1.3, 14), (2.0, 4), (e, 0)); oj = K((0, SHUT - 6), (.44, SHUT - 6), (.60, 17), (.92, 14), (1.08, SHUT), (e, SHUT))
    def rise(i):
        t = i / 30; y, z, p = bd(t); wv = (1 - ss(1.7, 2.3, t)); s = math.sin(t * 2 * math.pi * 1.1) * wv; L = {k: foot(k, *up[k](t)[:3], heel=float(up[k](t)[3])) for k in home}
        for k in ('hl', 'hr'): L[k].update(rel=1 - ss(1.05, 1.42, t) if k == 'hl' else 1 - ss(1.22, 1.6, t), hang=50)
        return add({**base, 'pos': (0, 0, -.13 * ss(1.4, 2.0, t)), 'spine_02': (0, 0, 0)}, {'pos': (.03 * s, y, z), 'rot': (p, 9 * s, 0)}, L, {'spine_01': (-p * .12, -10 * s, 0), 'spine_02': (-p * .14, 10 * s, 0), 'spine_03': (-p * .16, -9 * s, 0), 'neck_01': (-p * .2 + ne(t), 10 * s, 0), 'Head': (-p * .2 + ne(t) * .5, 14 * math.sin(t * 2 * math.pi * 1.1 + 1) * wv, 0), 'tail_01': (-p * .3, 12 * s, 0), 'tail_02': (-p * .3, 16 * s, 0)}, jaws(oj(t), (0, 3 * s, -3 * s, 2 * s)))
    yield ('rise', n, rise, dict(deep=True))
    # --- scream: props itself up on its arms, every jaw peeled right back
    n = 54; e = n / 30; q = K((0, 0), (.28, -.5), (.46, 1), (1.3, 1), (e, 0)); oj = K((0, SHUT), (.28, SHUT - 6), (.44, 20), (1.25, 17), (1.5, SHUT + 8), (e, SHUT))
    def scream(i):
        t = i / 30; v = q(t); u = max(0, v); s1 = math.sin(t * 2 * math.pi * 10) * u; s2 = math.sin(t * 2 * math.pi * 2.6) * u
        return add(base, legs(t, {}), {'pos': (.004 * s1, .05 * u, .02 * u + .04 * min(0, v)), 'rot': (-7 * u, 0, 1.2 * s1), 'spine_02': (-3 * u, 2 * s2, 0), 'spine_03': (-5 * u, 3 * s2, 0), 'neck_01': (-10 * v + 1.5 * s1, 6 * s2, 0), 'Head': (6 * v + 2 * s1, 7 * s2, 8 * s2), 'tail_01': (8 * u, -9 * s2, 0), 'tail_02': (-10 * u, -14 * s2, 0)}, jaws(oj(t) + 3 * s1, (0, 2 * s2, -2 * s2, 3 * s1)))
    yield ('scream', n, scream, {})
