# The Fetch's clips: a dead man rebuilt to run on four hands. Fast slapping hands, a head that hangs like a dead weight, sudden
# snaps out of stillness. See quad.py for the pose's fields and build4.py for what this file must give.
import math, numpy as np
from quad import curve as K, spring, noise, ss
import moves
from moves import add, stand
NAME, HEIGHT, LO = 'fetch', 1.9, 3000
SP = ('spine_01', 'spine_02', 'spine_03'); TAIL = ('tail_01', 'tail_02')
LEGS = {**{f'f{s}': dict(chain=[f'clavicle_{s}', f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}', f'fing_{s}'], blade=.35) for s in 'lr'},
        **{f'h{s}': dict(chain=[None, f'thigh_{s}', f'calf_{s}', f'foot_{s}', None]) for s in 'lr'}}
REST = {'neck_01': (0, -3, 0), 'Head': (0, -2, 0)}
def trim(m):
    """Three scraps of the generator pressed back into the head: the hide's spike above the skull, a plate behind the cheekbone, a slab under the chin."""
    n = [0, 0, 0]
    for v in m.data.vertices:
        c = v.co
        if .045 < c.x < .2 and -.95 < c.y < -.78 and c.z > 1.595: c.z = 1.595 + .15 * (c.z - 1.595); n[0] += 1
        if c.x > .168 and -1.1 < c.y < -.84 and 1.33 < c.z < 1.47: c.x = .168 + .15 * (c.x - .168); n[1] += 1
        if abs(c.x) < .09 and -1.27 < c.y < -1.08 and c.z < 1.116: c.z = 1.116 + .1 * (c.z - 1.116); n[2] += 1
    print('trimmed', n)
def fix(m, arm):
    """The skull rigid, the jaw cut free of it along the line between the teeth (automatic weights glue them together)."""
    import weights as w
    N = [b.name for b in arm.data.bones]; W, P = w.read(m, N); x, y, z = P.T; s = w.smooth; H, J = N.index('Head'), N.index('jaw')
    W[:, H] += W[:, J]; W[:, J] = 0; hw = (s(.80, .89, -y) * (z > 1.08))[:, None]; E = np.eye(len(N)); W = W * (1 - hw) + E[H] * hw
    line = np.interp(y, [-1.30, -1.23, -1.05, -1.02, -.92], [1.13, 1.165, 1.26, 1.345, 1.36]); j = (s(-.009, .009, line - z) * s(.905, .935, -y) * (z > 1.02))[:, None]
    # teeth cross that line: each goes with the jaw it grows out of
    teeth = (y < -1.045) & (z > 1.0); low = w.split(m, P, teeth & (z > line + .045), teeth & (z < line - .045), teeth); j = np.where(teeth[:, None], low[:, None] * 1., j)
    W = W * (1 - j) + E[J] * j; w.write(m, N, W, (y < -.75) & (z > 1.0))
    # bridges between the upper and the lower teeth would stretch like gum when it bites: cut them
    import bmesh; b = bmesh.new(); b.from_mesh(m.data); jw = j[:, 0]; cut = [f for f in b.faces if f.calc_center_median().y < -1.06 and max(jw[v.index] for v in f.verts) - min(jw[v.index] for v in f.verts) > .5]
    bmesh.ops.delete(b, geom=cut, context='FACES'); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(m.data); b.free(); print('[fix] bridges cut', len(cut))
SIDE = {'l': 1, 'r': -1}
def clips(rig):
    home = {k: tuple(rig.ball[k][:2]) for k in rig.legs}; Z = {k: rig.ball[k][2] for k in rig.legs}
    def foot(k, dx=0, dy=0, dz=0, **q): x, y = home[k]; return dict(ball=(x + dx * SIDE[k[1]], y + dy, Z[k] + dz), **q)
    base = {'pos': (0, 0, -.05)}; HP = 16
    legs = lambda t, tr: {k: foot(k, *(tr[k](t)[:3] if k in tr else (0, 0, 0)), heel=float(tr[k](t)[3]) if k in tr else 0) for k in home}
    # --- idle: dead still but for the breath; the head hangs and sways, then snaps to one side and stays there
    n = 126; T = n / 30; w = 2 * math.pi / T
    hy = K((0, 0), (1.9, 0), (1.98, -20), (2.9, -20), (3.6, 0), (T, 0)); hr = K((0, 0), (1.9, 0), (2.0, 32), (2.95, 30), (3.7, 0), (T, 0)); hp = K((0, 0), (1.9, 3), (1.98, -9), (2.9, -7), (3.6, 0), (T, 0))
    tap = K((0, (0, 0, 0, 0)), (.7, (0, 0, 0, 0)), (.85, (0, -.01, .07, 26)), (1.05, (.01, -.03, .06, 12)), (1.13, (.01, -.04, 0, 0)), (3.3, (.01, -.04, 0, 0)), (3.45, (0, -.02, .035, 20)), (3.58, (0, 0, 0, 0)), (T, (0, 0, 0, 0)))
    def idle(i):
        t = i / 30; b = math.sin(3 * w * t); s = math.sin(w * t)
        return add(base, legs(t, {'fl': tap}), {'pos': (.018 * s, .006 * b, .008 * b), 'rot': (0, 1.2 * s, 1.5 * s), 'spine_01': (.6 * b, 0, 0), 'spine_02': (-1.6 * b, 0, -.6 * s), 'spine_03': (.8 * b, 0, -.8 * s),
            'neck_01': (5 + 1.2 * b, 2 * s, 0), 'abs': {'Head': (HP + hp(t) + 2 * math.sin(w * t + 1), hy(t) + 4 * s, hr(t) + 5 * math.sin(w * t + .6), .9)}, 'jaw': (6 + 2.5 * b + 1.2 * math.sin(9 * w * t) + 9 * ss(1.95, 2.05, t) * (1 - ss(2.9, 3.5, t)), 0, 0),
            'tail_01': (2 * b, 6 * math.sin(w * t - .5), 0), 'tail_02': (2 * b, 8 * math.sin(w * t - 1.1), 0)})
    yield (('idle', n, idle, dict(loop=True)))
    # --- walk: a hurried prowl, hands slapping down flat; run: a gallop that folds and throws the whole spine
    yield (moves.gait(rig, 'walk', .77, 2.2, dict(hl=0, fl=.22, hr=.5, fr=.72), (.57, .6), (.17, .13), home, peel=(38, 40), hang=(78, 66), slap=22, peak=.55, spine=SP, tail=TAIL, base={'pos': (0, 0, -.11)}, twist=(22, 18), drop=(55, 45), sway=.22,
        bob=(.02, .08), pitch=(1.6, .1), look=(HP + 4, 0, 0), headbob=5, jaw=(9, 5, .2), splay=(.25, .2), extra=dict(bob2=1)))
    yield (moves.gait(rig, 'run', .5, 5.0, dict(hl=0, hr=.11, fl=.44, fr=.56), (.27, .27), (.24, .2), home, peel=(45, 45), hang=(85, 70), slap=24, peak=.5, spine=SP, tail=TAIL, base={'pos': (0, 0, -.13)}, twist=(10, 8), drop=(18, 16), sway=.1,
        bob=(.045, .2), flex=(24, .92), pitch=(7, .32), look=(4, 0, 0), headbob=5, jaw=(20, 10, .1), splay=(.2, .15), extra=dict(pose=lambda c: {k: {} for k in ()})))
    # --- attack: sinks back on its hind arms, is suddenly there, mouth first; worries what it has bitten
    n = 34; body = K((0, (0, 0, 0, 0)), (.27, (.17, -.15, -5, 0)), (.33, (.17, -.15, -5, 0)), (.47, (-.40, .03, -9, 0)), (.56, (-.46, -.05, 6, 0)), (.85, (-.36, -.08, 4, 0)), (n / 30, (0, 0, 0, 0)))
    neck = K((0, 0), (.27, 14), (.45, -20), (.56, 12), (.9, 6), (n / 30, 0)); hd = K((0, HP), (.27, 26), (.45, -16), (.55, 24), (.9, 18), (n / 30, HP)); jw = K((0, 6), (.25, 12), (.44, 46), (.50, 46), (.55, 0), (.85, 2), (n / 30, 6))
    fr = {f'f{s}': K((0, (0, 0, 0, 0)), (.30, (0, .02, 0, 12)), (.42, (.06, -.42, .34, 40)), (.53 + d, (.07, -.52, .06, -20)), (.58 + d, (.07, -.52, 0, 0)), (.85, (.07, -.52, 0, 0)), (.98, (.03, -.2, .09, 40)), (1.09, (0, 0, 0, 0)), (n / 30, (0, 0, 0, 0))) for s, d in (('l', 0), ('r', .035))}
    hd2 = {f'h{s}': K((0, (0, 0, 0, 0)), (.33, (0, 0, 0, 4)), (.47, (0, 0, 0, 58)), (.85, (0, 0, 0, 50)), (1.05, (0, 0, 0, 0)), (n / 30, (0, 0, 0, 0))) for s in 'lr'}
    def attack(i):
        t = i / 30; y, z, p, _ = body(t); sh = ss(.55, .6, t) * (1 - ss(.8, .92, t)) * math.sin((t - .55) * 2 * math.pi * 6.5)
        return add(base, legs(t, {**fr, **hd2}), {'pos': (0, y, z), 'rot': (p, 0, 0), 'spine_01': (-p * .4, 0, 0), 'spine_03': (-p * .4, sh * 4, sh * 5), 'neck_01': (neck(t), sh * 12, 0), 'abs': {'Head': (hd(t), sh * 20, sh * 26, .9)}, 'jaw': (jw(t), 0, 0), 'tail_01': (-p * 1.5, 0, 0), 'tail_02': (-p, sh * 10, 0)})
    yield (('attack', n, attack, {}))
    # --- attack2: rears up like the man it was, both hands over its head, and brings them down
    # (the blow has to land at half a second, so the first .80 s of these keys play in .51)
    n = 42; m2 = 36; warp = K((0, 0), (.13, .19), (.32, .52), (.51, .80), (m2 / 30, n / 30)); body = K((0, (0, 0, 0)), (.18, (.05, -.13, 5)), (.52, (.16, .10, -46)), (.62, (.13, .10, -50)), (.78, (-.22, -.10, 6)), (.84, (-.24, -.14, 9)), (1.08, (-.18, -.09, 5)), (n / 30, (0, 0, 0)))
    sp = K((0, 0), (.2, 6), (.55, -12), (.65, -13), (.78, 14), (1.1, 6), (n / 30, 0)); hd = K((0, HP), (.2, 24), (.55, 6), (.66, -4), (.8, 30), (1.1, 20), (n / 30, HP)); jw = K((0, 6), (.4, 14), (.62, 44), (.8, 38), (.95, 8), (n / 30, 6))
    fr = {f'f{s}': K((0, (0, 0, 0, 0)), (.18, (0, 0, 0, 10)), (.40, (.10, -.02, 1.25, 60)), (.62, (.14, .10, 2.25, 20)), (.77 + d, (.08, -.36, .10, -30)), (.80 + d, (.08, -.36, 0, 0)), (1.08, (.08, -.36, 0, 0)), (1.20, (.04, -.15, .08, 40)), (1.31, (0, 0, 0, 0)), (n / 30, (0, 0, 0, 0))) for s, d in (('l', 0), ('r', .03))}
    hd2 = {f'h{s}': K((0, (0, 0, 0, 0)), (.55, (0, 0, 0, 0)), (.78, (0, 0, 0, 34)), (1.1, (0, 0, 0, 24)), (1.3, (0, 0, 0, 0)), (n / 30, (0, 0, 0, 0))) for s in 'lr'}
    def attack2(i):
        t = warp(i / 30); y, z, p = body(t); q = sp(t)
        return add(base, legs(t, {**fr, **hd2}), {'pos': (0, y, z), 'rot': (p, 0, 0), **{b: (q / 2, 0, 0) for b in SP}, 'neck_01': (-q * .6, 0, 0), 'abs': {'Head': (hd(t), 6 * math.sin(t * 30) * ss(.4, .6, t) * (1 - ss(.7, .8, t)), 0, .9)}, 'jaw': (jw(t), 0, 0), 'tail_01': (p * .6, 0, 0), 'tail_02': (p * .4, 0, 0)})
    yield (('attack2', m2, attack2, {}))
    # --- hit: knocked sideways and back, the head thrown round
    n = 16; k = K((0, 0), (.09, 1), (.2, .75), (n / 30, 0)); fr = {'fl': K((0, (0, 0, 0, 0)), (.1, (.05, .05, .05, 25)), (.2, (.08, .10, 0, 0)), (.38, (.03, .04, .04, 20)), (n / 30, (0, 0, 0, 0)))}
    def hit(i):
        t = i / 30; q = k(t); r = K((0, 0), (.07, 1), (.17, -.45), (.3, .25), (n / 30, 0))(t)
        return add(base, legs(t, fr), {'pos': (.09 * q, .13 * q, -.10 * q), 'rot': (-3 * q, 6 * q, -9 * q), 'spine_02': (5 * q, 6 * q, -6 * q), 'spine_03': (4 * q, 7 * q, -6 * q), 'neck_01': (-8 * q, 14 * r, 0), 'abs': {'Head': (HP - 16 * r, 34 * r, -36 * r, .9)}, 'jaw': (6 + 26 * q, 0, 0), 'tail_01': (0, -14 * r, 0), 'tail_02': (0, -18 * r, 0)})
    yield (('hit', n, hit, {}))
    # --- death: the front arms fold, the jaw ploughs the floor, then it keels over on its side, legs out stiff, and one hand keeps opening
    n = 57; e = n / 30
    bz = K((0, 0), (.12, .03), (.42, -.42), (.80, -1.00), (.88, -.96), (1.0, -1.02), (e, -1.02)); pt = K((0, 0), (.12, -6), (.38, 20), (.80, 0), (e, 0)); rl = K((0, 0), (.3, 4), (.55, 30), (.80, 88), (.92, 80), (1.05, 85), (e, 85)); by = K((0, 0), (.15, .05), (.6, -.14), (.9, -.20), (e, -.20)); bx = K((0, 0), (.4, .02), (.85, .42), (e, .44))
    fl = {'fl': K((0, (0, 0, 0, 0)), (.2, (.02, .05, 0, 30)), (.5, (.10, .02, .03, 60)), (e, (.10, .02, .03, 60))), 'fr': K((0, (0, 0, 0, 0)), (.16, (0, .02, .06, 40)), (.45, (.02, .12, .10, 70)), (e, (.02, .12, .10, 70)))}
    def death(i):
        t = i / 30; g = ss(.45, .85, t); c = ss(.85, 1.35, t); tw = math.sin((t - 1.1) * 2 * math.pi * 6) * ss(1.1, 1.2, t) * (1 - ss(1.35, 1.6, t)); L = legs(t, fl)
        for k_, d, at, h in (('fl', 0, (-.16, -.12, .10), 40), ('fr', .05, (.24, .10, .22), 70), ('hl', .03, (-.16, .02, .06), 40), ('hr', .06, (.26, .16, .14), 65)):
            L[k_].update(rel=ss(.42 + d, .78 + d, t), at=(at[0] * g, at[1] * g + (.05 * tw if k_ == 'hr' else 0), at[2] * g), hang=h, curl=(24 * c + 14 * tw) if k_ == 'fr' else 18 * c)
        return add(L, {'pos': (bx(t), by(t), bz(t) + base['pos'][2] * (1 - g)), 'rot': (pt(t), 6 * g, rl(t)), 'spine_01': (-pt(t) * .3 - 4 * g, 0, 0), 'spine_02': (-pt(t) * .3 - 3 * g, 0, -3 * g), 'spine_03': (-pt(t) * .2 - 2 * g, 0, -4 * g),
            'neck_01': (-10 * g, -6 * g, 0), 'abs': {'Head': (HP * (1 - g) - 14 * g, 4 * tw, 92 * g, .95)}, 'jaw': (6 + 30 * ss(.2, .5, t) * (1 - ss(.75, .82, t)) + 22 * c + 4 * tw, 0, 0), 'tail_01': (-20 * g, -14 * g, 0), 'tail_02': (0, -20 * g, 0)})
    yield (('death', n, death, dict(floor='rests on its trunk', land=25, rest={'trunk': 6, 'chest': 3, 'pelvis': 3, 'Head': 4, 'tail_02': 2, 'hand_l': 2, 'foot_l': 2, 'lowerarm_l': 1, 'calf_l': 1})))
    # --- rise: two hands out of the ground first; they find the edge, and it hauls itself up out of the dirt after them
    n = 84; e = n / 30; DN = -1.45
    bd = K((0, (.34, DN - 1.38, -62)), (.28, (.34, DN - 1.0, -62)), (.62, (.34, DN - .12, -62)), (.95, (.28, DN + .30, -58)), (1.15, (.26, DN + .34, -56)), (1.55, (.10, -.62, -34)), (1.75, (.08, -.58, -30)), (2.2, (0, -.20, -6)), (2.45, (0, -.13, 3)), (e, (0, 0, 0)))
    up = {}
    for s, d in (('l', 0), ('r', .22)):
        up['f' + s] = K((0, (-.02, .10, -.55, 85)), (.12 + d, (-.02, .10, -.45, 85)), (.38 + d, (0, .06, .34, 70)), (.55 + d, (.03, -.06, .22, -25)), (.64 + d, (.04, -.10, 0, 0)), (1.95 + d, (.04, -.10, 0, 0)), (2.12 + d, (.02, -.05, .10, 40)), (2.26 + d, (0, 0, 0, 0)), (e, (0, 0, 0, 0)))
        up['h' + s] = K((0, (0, .0, -1.3, 60)), (1.25 + d, (0, -.05, -.9, 60)), (1.62 + d, (.10, -.10, .24, 70)), (1.80 + d, (.08, -.06, 0, -5)), (2.3 + d * .5, (.08, -.06, 0, 0)), (2.45 + d * .5, (.04, -.03, .07, 30)), (2.58 + d * .5, (0, 0, 0, 0)), (e, (0, 0, 0, 0)))
    hh = K((0, -10), (1.0, -34), (1.5, -20), (1.75, 30), (2.2, 22), (e, HP)); jr = K((0, 4), (1.0, 6), (1.45, 34), (1.8, 20), (2.3, 10), (e, 6))
    def rise(i):
        t = i / 30; y, z, p = bd(t); g = ss(1.55, 1.65, t) * (1 - ss(2.0, 2.3, t)); sh = g * math.sin((t - 1.55) * 2 * math.pi * 5.5); st = noise(t, 3) * (1 - ss(1.6, 2.2, t))
        L = {k: dict(foot(k, *up[k](t)[:3], heel=float(up[k](t)[3]))) for k in home}
        for k in ('hl', 'hr'): L[k].update(rel=1 - ss(1.25, 1.6, t) if k == 'hl' else 1 - ss(1.45, 1.8, t), hang=60)
        return add({'pos': (.02 * st, y, z + base['pos'][2]), 'rot': (p, 4 * st, 5 * st)}, L, {'spine_01': (-p * .10, 0, 0), 'spine_02': (-p * .12, 5 * st, 0), 'spine_03': (-p * .12, 0, 4 * st), 'neck_01': (-p * .2, sh * 10, 0), 'abs': {'Head': (hh(t), sh * 24, sh * 28 + 8 * st, .85)}, 'jaw': (jr(t), 0, 0), 'tail_01': (-p * .3, 0, 0), 'tail_02': (-p * .3, sh * 12, 0)})
    yield (('rise', n, rise, dict(deep=True)))
    # --- scream: braces low on spread hands, throws the head up and shakes with it
    n = 60; e = n / 30; q = K((0, 0), (.35, -.5), (.55, 1), (1.45, 1), (e, 0)); j = K((0, 6), (.35, 2), (.55, 48), (1.4, 44), (1.6, 14), (e, 6))
    fr = {f'f{s}': K((0, (0, 0, 0, 0)), (.18 + d, (.05, -.04, .06, 30)), (.32 + d, (.10, -.09, 0, 0)), (1.55 + d, (.10, -.09, 0, 0)), (1.7 + d, (.05, -.04, .05, 30)), (1.84 + d, (0, 0, 0, 0)), (e, (0, 0, 0, 0))) for s, d in (('l', 0), ('r', .08))}
    def scream(i):
        t = i / 30; v = q(t); u = max(0, v); s1 = math.sin(t * 2 * math.pi * 9) * u; s2 = math.sin(t * 2 * math.pi * 3.2) * u
        return add(base, legs(t, fr), {'pos': (.006 * s1, .06 * u + .03 * min(0, v), -.12 * u + .06 * min(0, v)), 'rot': (4 * u, 0, 1.2 * s1), 'spine_02': (4 * u, 1.5 * s2, 0), 'spine_03': (3 * u, 1.5 * s2, 0), 'neck_01': (-26 * v + 1.5 * s1, 5 * s2, 0), 'abs': {'Head': (HP - 56 * v + 2.5 * s1, 9 * s2, 7 * s2, .9)}, 'jaw': (j(t) + 2.5 * s1, 0, 0), 'tail_01': (-14 * u, 4 * s2, 0), 'tail_02': (-12 * u, 7 * s2, 0)})
    yield (('scream', n, scream, {}))
