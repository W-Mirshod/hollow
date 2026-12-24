# blender -b --factory-startup -P but_clips.py -- <in: x_clips.blend> <out.blend> [out.glb] : every move of the Butcher, 2.9 m
# A dead weight of a man who limps, leans on nothing, and lets the blade scrape. Two-stage chop: hack at .45 s, the big one at 1.10 s.
import bpy, sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ.get('AI', '') + '/..']; from motion import *
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; lod = next((o for o in ms if o.name.endswith('_lod')), ms[0]); near = next(o for o in ms if o is not lod or len(ms) == 1)
C = os.environ.get('CLEAVER', 'r'); F = 'l' if C == 'r' else 'r'; S = {'l': 1, 'r': -1}; sc, sf = S[C], S[F]                                  # the arm with the cleaver, the free one
r = Rig(arm, lod); hd = r.head; H = r.V[:, 2].max(); has = lambda b: b in r.names; X = abs(hd['upperarm_l'][0]); HC, HF = 'hand_' + C, 'hand_' + F
U0 = r.tail[HC] - hd[HC]; BL = np.linalg.norm(U0); E0 = np.array(eval(os.environ.get('EDGE', '(0,-1,0)')), float) * [sc if C == 'l' else 1, 1, 1]   # along the blade; where its edge looks at rest
def loose(p, kick=0.0, side=0.0, loop=True):
    """Belly, apron, chains: late and heavy."""
    k, sd = np.broadcast_to(kick, (p.n,)), np.broadcast_to(side, (p.n,))
    if has('belly'): p.turn('belly', x=spring(k, 2.2, .22, loop) * .55, y=spring(sd, 2.0, .25, loop) * .4)
    if has('apron'):   # leather over the thighs: pushed out by the leg in front, swinging late
        D, Q = p.world(); up = [app(tr(D['pelvis']), Q['calf_' + s] - Q['thigh_' + s]) for s in 'lr']; r0 = [hd['calf_' + s] - hd['thigh_' + s] for s in 'lr']; ang = lambda v: np.degrees(np.arctan2(-v[..., 1], -v[..., 2])); lift = np.maximum(ang(up[0]) - ang(r0[0]), ang(up[1]) - ang(r0[1])); p.turn('apron', x=-spring(np.clip(lift, -8, 95) * .72, 3, .7, loop) - spring(k, 1.5, .3, loop) * .4, y=spring(sd, 1.4, .3, loop) * .5)
    for i, b in enumerate(x for x in r.names if x.startswith('chain')): p.turn(b, x=spring(k, 1.3 + .2 * i, .1, loop) * 1.4, y=spring(sd, 1.2 + .2 * i, .1, loop) * 1.3)
    return p
def mouth(p, deg): return p.turn('jaw', x=(np.asarray(deg, float) - 7) * .32) if has('jaw') else p
def grip(p, v): return p.turn('fingers_' + F, y=np.multiply(v, sf)) if has('fingers_' + F) else p
def blade(p, W, U, E, pole=(.7, .7, -.1)):
    """Wrist, blade and edge along paths; x counts outwards from the body on the cleaver's side; places are shares of its height."""
    f = np.array([sc, 1, 1.0]); u, e = curve(p.n, ks(*U)) * f, curve(p.n, ks(*E)) * f; return p.arm(C, curve(p.n, ks(*W)) * f * H, np.multiply(pole, f), calm(aim(U0, E0, u, e)))
def hang(p, scrape=1.0, back=.10, out=1.55, z=None):
    """The cleaver arm hangs, the tip of the blade just on the ground beside and behind it."""
    D, Q = p.world(); sh = Q['upperarm_' + C]; L = np.linalg.norm(hd['lowerarm_l'] - hd['upperarm_l']) + np.linalg.norm(hd['hand_l'] - hd['lowerarm_l']); w = np.stack([np.full(p.n, sc * X * out), sh[:, 1] + back * H, sh[:, 2] - L * .965], 1) if z is None else z
    tipz = (1 - np.asarray(scrape)) * .06 * H + .004 * H; dz = np.clip((w[:, 2] - tipz) / BL, -.2, .97); u = np.stack([np.full(p.n, sc * .16), np.sqrt(np.maximum(1 - dz**2 - .16**2, .01)), -dz], 1); return p.arm(C, w, (sc * .4, .9, 0), aim(U0, E0, u, np.array([-sc * .85, -.6, -.3])))
def stance(n, sink=.022, hunch=10, blade_down=True):
    """Weight on the good leg, the shoulder of the cleaver arm pulled down by it, the pig's head pushed forward."""
    p = r.still(n); p.move[:, 2] -= sink * H; p.move[:, 0] += -sc * .012 * H; p.spine(x=hunch, y=sc * 5); p.turn('neck_01', x=hunch * .5); p.turn('Head', x=-hunch * 1.2, y=-sc * 4)
    p.turn('upperarm_' + F, x=-6, y=sf * 6, first=True); p.turn('lowerarm_' + F, x=-20); p.turn('clavicle_' + C, y=sc * 5, first=True)
    return hang(p) if blade_down else p
REST = stance(2).world(); W0 = REST[1][HC][0] / H * [sc, 1, 1]; UU = app(REST[0][HC][0], U0 / BL) * [sc, 1, 1]; EE = app(REST[0][HC][0], E0) * [sc, 1, 1]
def sniff(n, at): return sum(twitch(n, [t, t + .16, t + .32], 5, .06) for t in at)
def idle(name, n, extra):
    p = stance(n, blade_down=False); b, b2 = wave(n, 2), wave(n, 2, -.1); p.spine(x=2.2 * b, y=1.5 * wave(n, 1)); p.move[:, 0] += .010 * H * wave(n, 1); p.move[:, 2] += .003 * H * b2
    for s in 'lr': p.turn('clavicle_' + s, y=-S[s] * 3 * b2, first=True)
    p.turn('upperarm_' + F, x=3 * wave(n, 1, .3), first=True); extra(p, n); p.hold_feet(); mouth(p, 7 + 5 * b2); grip(p, 14 + 10 * murmur(n, 3)); loose(p, 7 * b, 5 * wave(n, 1)); p.close(6); p.write(name)
def sniffing(p, n):
    t = curve(n, [(0, 0), (1.0, 0), (1.5, 1), (2.9, 1), (3.3, 0), (n / FPS - .05, 0)]); p.turn('neck_01', x=-8 * t, z=sc * -14 * t); p.turn('Head', x=-10 * t + sniff(n, [1.7, 2.4]), z=-sc * 12 * t, y=sc * 9 * t); hang(p, back=.10 + .015 * wave(n, 1, .4))
def whet(p, n):
    """Lifts the blade across itself, turns its one eye down to it, wipes it twice on the apron."""
    T = n / FPS; hang(p); D, Q = p.world(); w0, u0, e0 = tuple(W0), tuple(UU), tuple(EE); q = p.copy(); xs = X / H
    blade(q, [(0, w0), (.7, w0), (1.5, (xs * .75, -.24, .50)), (2.0, (xs * .95, -.23, .53)), (2.4, (xs * .45, -.24, .48)), (2.8, (xs * .95, -.23, .53)), (3.2, (xs * .5, -.24, .49)), (4.1, w0), (T, w0)], [(0, u0), (.7, u0), (1.5, (-1, -.25, .25)), (2.0, (-1, -.2, .2)), (2.4, (-1, -.2, .3)), (3.2, (-1, -.2, .3)), (4.1, u0), (T, u0)], [(0, e0), (.7, e0), (1.5, (0, -1, .3)), (3.2, (0, -1, .3)), (4.1, e0), (T, e0)], (.8, .6, -.3)); p.mix(q, curve(n, [(0, 0), (.7, 0), (.9, 1), (3.9, 1), (4.2, 0), (T, 0)]), ['upperarm_' + C, 'lowerarm_' + C, HC])
    t = curve(n, [(0, 0), (.8, 0), (1.5, 1), (3.2, 1), (3.9, 0), (T, 0)]); p.turn('Head', x=20 * t, z=sc * 10 * t, y=sc * 11 * t); p.spine(x=5 * t, z=-sc * 5 * t * wave(n, 5))
idle('idle', 141, sniffing); idle('idle2', 151, whet)
GAITS = __import__('json').loads(arm['hollow'])['speeds']   # what each borrowed walk covers, metres a second at file size
LONGER = {'walk': 1.15, 'walk2': 1.25, 'run': 1.3, 'sprint': 1.6}   # a giant takes longer steps, not quicker ones
def gait(name, src, hunch, amp, limp, drag=True, sink=.018):
    p = r.take(src); n = p.n; st = strikes(p, H); G, B = thud(n, st[F], 2.0), thud(n, st[C], 2.0); hit = G + B; D, Q = p.world()       # the bad leg is under the cleaver
    dip = later(np.maximum(0, thud(n, st[C], .9, .5)), 1); p.spine(x=hunch + 3 * amp * hit + limp * 5 * dip, y=sc * (4 + limp * 11 * dip) + 2 * amp * sc * (B - G)); p.turn('neck_01', x=hunch * .3 - 9); p.turn('Head', x=-hunch * 1.0 - 15 + 4 * amp * later(hit, 3), y=-sc * limp * 8 * later(dip, 3))
    p.move[:, 2] -= (sink + .009 * amp * np.maximum(hit, -.3) + limp * .016 * dip) * H; p.move[:, 0] += sc * .016 * H * limp * dip; p.turn('pelvis', y=sc * limp * 4 * dip)
    for s in 'lr': p.leg(s, Q['foot_' + s], D['foot_' + s], knee(D, Q, s))
    v = p.lock_steps(GAITS[src] * LONGER[name]); p.turn('upperarm_' + F, x=-10 + 5 * later(hit, 3), y=sf * 7, first=True); p.turn('lowerarm_' + F, x=-14)
    if drag: hang(p, scrape=1 - .5 * np.maximum(0, later(G, 2)), back=.13 + .02 * later(hit, 2))
    else: q = p.copy(); j = later(hit, 2)[:, None]; q.arm(C, (np.array([sc * X * 1.75, .10 * H, .60 * H]) + p.move * [1, 1, 1] + np.array([0, 0, -.02 * H]) * j), (sc * .5, .8, .3), aim(U0, E0, np.broadcast_to(np.array([sc * .25, .55, .75]), (n, 3)), np.array([0, -1.0, .4]))); p = q
    mouth(p, 9 + 9 * np.maximum(0, later(hit, 2))); grip(p, 16 + 6 * murmur(n, 8)); loose(p, 12 * hit, 9 * sc * (B - G)); p.close(4); p.write(name, v)
gait('walk', 'm_walk', 7, 1.0, 1.0); gait('walk2', 'm_walk2', 6, 1.0, .55); gait('run', 'm_run', 13, 1.1, .8); gait('sprint', 'm_sprint', 17, 1.2, .5, False)
xs = X / H; w0, u0, e0 = tuple(W0), tuple(UU), tuple(EE)
def chop():
    n = 61; p = stance(n, blade_down=False); T = lambda *v: list(zip((0, .24, .45, .56, .83, .94, 1.10, 1.42, 2.0), v))
    p.spine(x=curve(n, T(0, -13, 25, 22, -26, -30, 44, 46, 0)), z=curve(n, T(0, -sc * 22, sc * 20, sc * 16, -sc * 10, -sc * 12, sc * 9, sc * 8, 0)), y=curve(n, T(0, -sc * 5, sc * 6, sc * 4, -sc * 6, -sc * 7, sc * 3, sc * 3, 0))); p.turn('pelvis', x=curve(n, T(0, -3, 6, 5, -6, -7, 14, 14, 0)), z=curve(n, T(0, -sc * 8, sc * 7, sc * 5, -sc * 4, -sc * 5, sc * 3, sc * 3, 0)))
    p.move[:, 2] += H * curve(n, T(0, .006, -.022, -.018, .016, .02, -.075, -.078, 0)); p.move[:, 1] += H * curve(n, T(0, .015, -.045, -.04, .02, .03, -.06, -.06, 0)); p.turn('Head', x=curve(n, T(0, 8, -14, -10, 12, 16, -20, -24, 0)))
    p.hold_feet()
    blade(p, sorted(T(w0, (xs * 1.45, .02, .80), (xs * .45, -.40, .47), (xs * .4, -.37, .45), (xs * .9, -.02, 1.02), (xs * .85, .03, 1.04), (xs * .3, -.46, .27), (xs * .3, -.46, .26), w0) + [(.35, (xs * 1.35, -.40, .74)), (1.02, (xs * .9, -.46, .80))], key=lambda k: k[0]), T(u0, (.15, .55, .8), (-.35, -.85, -.35), (-.35, -.8, -.45), (.0, .75, .65), (0, .9, .4), (-.05, -.78, -.62), (-.05, -.76, -.64), u0), T(e0, (0, -.8, .6), (-.35, -.2, -1), (-.3, -.3, -1), (0, -.6, .8), (0, -.4, .9), (0, -.55, -.85), (0, -.55, -.85), e0), (.9, .35, -.1))
    k = curve(n, T(0, .1, .3, .3, 1, 1, .9, .7, 0)); q = p.copy(); W = curve(n, ks(*T((xs * .9, -.24, .52), (xs * .9, -.26, .55), (xs * .7, -.32, .50), (xs * .6, -.32, .55), (xs * 1.0, -.34, .76), (xs * .95, -.36, .77), (xs * .8, -.42, .40), (xs * .8, -.40, .38), (xs * .9, -.24, .5)))) * H * [sf, 1, 1]; q.arm(F, W, (sf * .9, .3, -.2)); p.mix(q, k, ['upperarm_' + F, 'lowerarm_' + F, HF])
    mouth(p, curve(n, T(7, 20, 30, 16, 34, 36, 26, 10, 7))); grip(p, curve(n, T(14, 0, 30, 30, 55, 55, 50, 40, 14))); loose(p, curve(n, T(0, -6, 16, 4, -8, -8, 30, 0, 0)), curve(n, T(0, -8, 8, 0, 0, 0, 0, 0, 0)), False); p.write('attack')
def reap():
    """A flat cut across at the waist, then the same arm backhands it home from the other side."""
    n = 58; p = stance(n, blade_down=False); T = lambda *v: list(zip((0, .24, .45, .60, .82, 1.10, 1.32, 1.92), v))
    p.spine(z=curve(n, T(0, -sc * 38, sc * 24, sc * 46, sc * 50, -sc * 22, -sc * 36, 0)), x=curve(n, T(0, 2, 16, 14, 8, 18, 12, 0)), y=curve(n, T(0, -sc * 6, sc * 6, sc * 8, sc * 5, -sc * 6, -sc * 6, 0))); p.turn('pelvis', z=curve(n, T(0, -sc * 14, sc * 10, sc * 18, sc * 20, -sc * 8, -sc * 12, 0))); p.move[:, 2] += H * curve(n, T(0, -.012, -.035, -.03, -.02, -.04, -.025, 0)); p.move[:, 0] += sc * H * curve(n, T(0, .025, -.01, -.03, -.03, .015, .03, 0)); p.turn('Head', z=curve(n, T(0, sc * 26, -sc * 12, -sc * 30, -sc * 34, sc * 14, sc * 22, 0)))
    p.hold_feet(); blade(p, sorted(T(w0, (xs * 2.5, .10, .62), (xs * .95, -.42, .50), (-xs * 1.1, -.30, .52), (-xs * 1.2, -.22, .56), (xs * .9, -.42, .52), (xs * 2.4, -.05, .56), w0) + [(.35, (xs * 2.2, -.24, .55)), (.96, (-xs * .2, -.38, .55))], key=lambda k: k[0]), T(u0, (.55, .8, .25), (.1, -1, -.05), (-.95, -.35, 0), (-.95, .1, .25), (.0, -1, .0), (.95, -.3, -.1), u0), T(e0, (.8, -.6, 0), (-1, -.1, -.1), (-.3, .95, -.1), (.2, -1, .1), (1, 0, .05), (.3, .95, 0), e0), (.7, .5, -.3))
    p.turn('upperarm_' + F, x=curve(n, T(0, -30, 18, 30, 26, -22, -20, 0)), y=sf * curve(n, T(0, -14, -20, -26, -20, -18, -10, 0)), first=True); mouth(p, curve(n, T(7, 16, 32, 18, 14, 34, 16, 7))); grip(p, curve(n, T(14, 40, 0, 10, 20, 45, 30, 14))); loose(p, curve(n, T(0, 0, 10, 4, 0, 12, 4, 0)), sc * curve(n, T(0, -14, 18, 10, 0, -18, -8, 0)), False); p.write('attack2')
chop(); reap()
def flinch():
    n = 26; p = stance(n, blade_down=False); k = curve(n, [(0, 0), (.09, 1), (.30, .5), (.83, 0)]); q = spring(k, 2.4, .3); p.spine(x=-13 * k, z=-sc * 24 * k, y=-sc * 7 * k); p.turn('Head', x=-16 * q, z=sc * 20 * q, y=sc * 10 * q); p.move[:, 1] += .028 * H * k; p.move[:, 2] -= .014 * H * q; hang(p, scrape=1 - np.clip(k, 0, 1), back=.10 + .05 * q); p.hold_feet(); p.turn('upperarm_' + F, x=-34 * q, y=-sf * 14 * q, first=True); p.turn('lowerarm_' + F, x=-30 * q); mouth(p, 7 + 26 * k); grip(p, 14 + 30 * k); loose(p, 18 * k, 12 * k, False); p.write('hit')
flinch()
def fallen(n, back):
    """Flat on its back: the pose a fall ends in and a rise begins from."""
    p = r.still(n); p.set('pelvis', x=-90); p.move[:, 2] = back - hd['pelvis'][2]; p.spine(x=2); p.turn('Head', x=6, z=sc * 24, y=sc * 6); p.turn('upperarm_' + F, y=-sf * 34, x=4, first=True); p.turn('lowerarm_' + F, x=-6); p.turn('upperarm_' + C, y=-sc * 48, x=3, first=True); p.turn('lowerarm_' + C, z=sc * 12); p.turn('thigh_l', y=-7, x=-2); p.turn('thigh_r', y=7); p.turn('calf_l', x=6); p.turn('foot_l', x=26, z=16); p.turn('foot_r', x=28, z=-14); return p
def settle(p, which=('spine', 'pelvis', 'thigh', 'calf', 'Head', 'neck', 'foot'), smooth=1, until=None):
    z = np.percentile(p.skin(which)[..., 2], 2.0, axis=1); u = -z if until is None else np.where(np.arange(p.n) / FPS >= until, -z, np.maximum(0, -z)); u = np.convolve(np.pad(u, smooth, mode='edge'), np.ones(2 * smooth + 1) / (2 * smooth + 1), 'valid'); p.move[:, 2] += u; return p
def fall():
    """The bad leg gives, it sits down hard, and goes over on its back like a dropped side of beef."""
    n = 79; p = stance(n, blade_down=False); L = settle(fallen(1, 0), smooth=0); yb = .30 * H; T = [0, .22, .75, .86, 1.3, 1.42, 2.6]; seat = -r.V[[o.startswith(('pelvis', 'thigh')) for o in r.own]][:, 2].min() + 0 if 0 else .115 * H
    p.move[:, 1] = curve(n, [(0, p.move[0, 1]), (.25, .02 * H), (.75, yb), (2.6, yb * 1.08)]); p.move[:, 2] = curve(n, [(0, p.move[0, 2]), (.25, -.02 * H), (.75, seat - hd['pelvis'][2]), (.83, seat - .006 * H - hd['pelvis'][2]), (1.35, L.move[0, 2]), (2.6, L.move[0, 2])]); p.turn('pelvis', x=curve(n, [(0, 0), (.25, 4), (.75, -16), (.9, -22), (1.35, -90), (2.6, -90)]))
    p.spine(x=curve(n, [(0, 0), (.2, 14), (.75, 26), (.9, 34), (1.33, -6), (1.42, -4), (2.6, -8)]), y=curve(n, [(0, 0), (.3, sc * 12), (.8, sc * 6), (1.35, -sc * 5), (2.6, -sc * 5)])); p.turn('Head', x=curve(n, [(0, 0), (.25, -16), (.8, 24), (1.05, 12), (1.36, 22), (1.46, 2), (2.6, 10)]), z=curve(n, [(0, 0), (1.35, sc * 4), (2.0, sc * 24), (2.6, sc * 25)]))
    D0, Q0 = L.world(); w = curve(n, [(0, 0), (.9, 0), (1.45, 1), (2.6, 1)]); w2 = curve(n, [(0, 0), (.25, .1), (.9, .55), (1.42, 1), (2.6, 1)])
    for s in 'lr': tgt = np.repeat(hd['foot_' + s][None], n, 0); tgt[:, 1] -= curve(n, [(0, 0), (.3, 0), (.75, (.05 if s == C else .16) * H), (1.4, (Q0['foot_' + s][0, 1] - 0 + 0) * -1 * 0 + .20 * H), (2.6, .20 * H)]); tgt[:, 2] += curve(n, [(0, 0), (.45, .02 * H), (.75, 0), (1.05, .05 * H), (1.42, 0), (2.6, 0)]); p.leg(s, tgt, rot('x', curve(n, [(0, 0), (.6, -10), (1.42, -62), (2.6, -64)])), (S[s] * .5, -.7, .7))
    p.mix(L, w, ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']); hang(p, z=None); p.turn('upperarm_' + F, x=curve(n, [(0, 0), (.3, -55), (.8, 20), (1.2, -60), (1.42, 0), (2.6, 0)]), y=-sf * curve(n, [(0, 0), (.4, 30), (1.2, 40), (1.5, 0), (2.6, 0)]), first=True); p.mix(L, w2, [x + s for x in ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_') for s in 'lr'])
    settle(p, until=.7); mouth(p, curve(n, [(0, 7), (.25, 30), (.75, 14), (1.35, 34), (2.6, 20)])); grip(p, curve(n, [(0, 14), (.4, 40), (1.5, 4), (2.6, 20)])); loose(p, curve(n, [(0, 0), (.7, 0), (.78, 26), (1.3, 0), (1.38, -26), (1.5, 0), (2.6, 0)]), 0, False); p.hands_up(); p.write('death'); return p
END = fall()
def rise():
    """Sits bolt upright, leans on the cleaver, and it is standing again. Begins where the fall ended."""
    n = 84; p = r.still(n); g = stance(n); T = n / FPS - .04
    for b in p.d: p.d[b] = np.repeat(END.d[b][-1:], n, 0)
    p.move[:] = END.move[-1]; q = stance(n, blade_down=False); q.move[:, 1] += curve(n, [(0, .30 * H), (1.35, .24 * H), (2.0, .05 * H), (T, 0)]); q.move[:, 2] += H * curve(n, [(0, -.42), (.9, -.42), (1.4, -.26), (2.05, -.05), (T, 0)]); q.turn('pelvis', x=curve(n, [(0, -34), (.7, -26), (1.4, 24), (2.0, 14), (T, 0)])); q.spine(x=curve(n, [(0, 0), (.55, 44), (1.4, 36), (2.0, 22), (T, 0)]), z=curve(n, [(0, 0), (1.0, -sc * 14), (1.7, -sc * 10), (T, 0)])); q.turn('Head', x=curve(n, [(0, 0), (.6, -22), (1.5, -34), (2.1, -14), (T, 0)]), y=curve(n, [(0, 0), (.65, sc * 20), (1.6, sc * 6), (T, 0)]))
    for s, t0 in ((F, .75), (C, 1.45)): tgt = np.repeat(hd['foot_' + s][None], n, 0); tgt[:, 1] -= H * curve(n, [(0, .20), (t0, .18), (t0 + .4, -.02 if s == C else .02), (T, 0)]); tgt[:, 2] += H * curve(n, [(0, 0), (t0, 0), (t0 + .2, .05), (t0 + .4, 0), (T, 0)]); q.leg(s, tgt, rot('x', curve(n, [(0, -60), (t0, -40), (t0 + .4, 0), (T, 0)])), (S[s] * .5, -1, .5))
    blade(q, [(0, w0), (.8, (xs * 1.7, -.02, .20)), (1.0, (xs * 1.5, -.14, .22)), (1.7, (xs * 1.4, -.12, .30)), (T, w0)], [(0, u0), (.8, (.1, -.5, -.8)), (1.7, (.1, -.25, -.95)), (T, u0)], [(0, e0), (.8, (0, -.9, .4)), (1.7, (0, -.9, .3)), (T, e0)]); p.mix(q, curve(n, [(0, 0), (.12, 0), (.62, 1), (T, 1)])); settle(p, ('spine', 'pelvis', 'thigh', 'calf', 'foot', 'ball'), 2, 0); mouth(p, curve(n, [(0, 20), (.6, 34), (1.2, 10), (2.0, 28), (T, 7)])); loose(p, curve(n, [(0, 0), (.5, 18), (.8, 0), (1.8, 12), (T, 0)]), 0, False); p.hands_up(); p.write('rise')
rise()
def scream():
    n = 70; p = stance(n, blade_down=False); k = curve(n, [(0, 0), (.3, -.4), (.62, 1), (1.65, .95), (2.3, 0)]); sh = np.where(k > .8, 1, 0) * np.sin(np.arange(n) * 2.7); p.spine(x=-22 * k + sh, z=6 * murmur(n, 4) * k); p.turn('neck_01', x=-8 * k); p.turn('Head', x=-14 * k + 2 * sh, y=9 * murmur(n, 9, low=2, high=6) * k); p.move[:, 2] += .012 * H * k; p.hold_feet(); Z = [(0, w0), (.3, w0), (.62, (xs * 2.6, -.02, .74)), (1.65, (xs * 2.6, -.02, .73)), (2.3, w0)]
    blade(p, Z, [(0, u0), (.3, u0), (.62, (.65, -.1, .75)), (1.65, (.65, -.1, .75)), (2.3, u0)], [(0, e0), (.3, e0), (.62, (0, -1, 0)), (1.65, (0, -1, 0)), (2.3, e0)]); p.turn('upperarm_' + F, x=-14 * k, y=-sf * 42 * k, first=True); p.turn('lowerarm_' + F, x=-34 * k + sh); mouth(p, 7 + 34 * np.maximum(k, 0) + 2 * sh); grip(p, 14 + 30 * k); loose(p, 10 * k + 4 * sh, 0, False); p.close(6); p.write('scream')
scream()
ORDER = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
if len(a) > 2: finish(r, ORDER, a[2], [near] + ([lod] if lod is not near else []), 'butcher', 2.9, a[1])
else:
    for x in list(bpy.data.actions):
        if x.name not in ORDER: bpy.data.actions.remove(x)
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
