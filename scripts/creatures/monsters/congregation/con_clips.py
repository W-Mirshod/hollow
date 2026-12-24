# blender -b --factory-startup -P con_clips.py -- <in: x_clips.blend> <out.blend> [out.glb] : every move of the Congregation, 8.5 m of dead people
# Weight first: slow, late, everything arrives with a thud and rings on. Attack lands .85 s in (the game strikes 1 s in, played at .85).
import bpy, sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ.get('AI', '') + '/..']; from motion import *
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; lod = next((o for o in ms if o.name.endswith('_lod')), ms[0]); near = next(o for o in ms if o is not lod or len(ms) == 1)
r = Rig(arm, lod); hd = r.head; H = r.V[:, 2].max(); has = lambda b: b in r.names; SH = hd['upperarm_l'][2]; LEG = hd['thigh_l'][2]; X = hd['upperarm_l'][0]; ARM = np.linalg.norm(hd['lowerarm_l'] - hd['upperarm_l']) + np.linalg.norm(hd['hand_l'] - hd['lowerarm_l'])
SPARE = [b for b in r.names if b.startswith('spare')]; S = {'l': 1, 'r': -1}
def ks(*k): return [(t, np.array(v, float)) for t, v in k]
def limp(p, seed, amp=1.0, loop=True, kick=None):
    """The dead arms grown into it: they grope and twitch on their own, and swing when the body jolts."""
    n = p.n; rr = np.random.default_rng(seed); D, Q = p.world()
    for i, b in enumerate(SPARE):
        jolt = 0 if kick is None else spring(kick, 1.6 + .3 * (i % 3), .16, loop)
        at = np.sort(rr.uniform(.05, .85, max(1, n // 55))) * n / FPS; tw = twitch(n, at, 9 * amp * rr.choice([-1, 1], len(at)))
        p.turn(b, x=murmur(n, seed * 9 + i, 11 * amp) + tw - jolt * 1.1, y=murmur(n, seed * 9 + 50 + i, 8 * amp), z=murmur(n, seed * 9 + 90 + i, 10 * amp) + tw * .6)
    return p
def mouth(p, deg):
    if has('jaw'): p.turn('jaw', x=(np.asarray(deg, float) - 24) * .8)   # its mouth hangs open as modelled (24); less closes it, more tears it wider
    return p
def grip(p, l, r_=None):
    for s, v in (('l', l), ('r', l if r_ is None else r_)):
        if has('fingers_' + s): p.turn('fingers_' + s, y=np.multiply(v, S[s]))
    return p
def stance(n, sink=.028, hunch=14):
    """How it stands: bent under its own load, knees giving, arms hanging forward of it."""
    p = r.still(n); p.move[:, 2] -= sink * H; p.move[:, 1] += .012 * H; p.spine(x=hunch); p.turn('neck_01', x=-hunch * .35); p.turn('Head', x=-hunch * .35)
    for s in 'lr': p.turn('upperarm_' + s, x=-hunch * .8, y=S[s] * 9, first=True); p.turn('lowerarm_' + s, x=-16)
    return p
def strikes(p):
    """When each foot of a walk comes down (frames)."""
    o = {}
    for s in 'lr': z = p.skin(('foot_' + s, 'ball_' + s))[:-1, :, 2].min(1); g = z < .02 * H; o[s] = max((L, i) for i, L in spans(g))[1] if g.any() else 0
    return o
def thud(n, at, freq=1.7, damp=.22):
    """1 at a footfall, ringing down, round the loop."""
    t = ((np.arange(n) - at) % (n - 1)) / FPS; w = 2 * np.pi * freq; return np.exp(-damp * w * t) * np.sin(w * t)
GAITS = __import__('json').loads(arm['hollow'])['speeds']   # what each borrowed walk covers, metres a second at file size
def gait(name, src, speed, hunch, amp, arms=1.0, sink=.02):
    p = r.take(src, speed=speed); n = p.n; st = strikes(p); L, R_ = thud(n, st['l']), thud(n, st['r']); hit = L + R_
    p.spine(x=hunch + 3.2 * amp * hit, y=2.2 * amp * (L - R_)); p.turn('neck_01', x=-hunch * .4 - 2 * amp * np.roll(hit[:-1], 2).take(range(n), mode='wrap')); p.turn('Head', x=-hunch * .4 + 4 * amp * np.roll(hit[:-1], 4).take(range(n), mode='wrap'), y=2.5 * murmur(n - 1, 5).take(range(n), mode='wrap'))
    p.move[:, 2] -= (sink + .010 * amp * np.maximum(hit, -.3)) * H; p.move[:, 0] += .010 * H * amp * (L - R_) * .6
    for s in 'lr': p.turn('upperarm_' + s, x=-hunch * .7 * arms + 5 * amp * np.roll(hit[:-1], 3).take(range(n), mode='wrap'), y=S[s] * 7, first=True); p.turn('lowerarm_' + s, x=-10 * arms)
    D, Q = r.take(src, speed=speed).world()
    for s in 'lr': p.leg(s, Q['foot_' + s], D['foot_' + s], knee(D, Q, s))
    v = p.lock_steps(GAITS[src] * speed); limp(p, len(name) * 7 + 3, .8, True, 14 * hit); mouth(p, 10 + 6 * murmur(n, 4)); grip(p, 10 + 5 * murmur(n, 8)); p.close(5); p.write(name, v); return p
# ---- standing
def idle(name, n, seed, look):
    p = stance(n); b = wave(n, 2); b2 = wave(n, 2, -.12); p.spine(x=2.6 * b); p.move[:, 2] += .004 * H * b2; p.move[:, 0] += .014 * H * wave(n, 1); p.move[:, 1] += .005 * H * wave(n, 1, .3); p.turn('pelvis', y=1.6 * wave(n, 1), z=1.2 * wave(n, 1, .2))
    for s in 'lr': p.turn('clavicle_' + s, y=-S[s] * (2.4 * b2), first=True); p.turn('upperarm_' + s, x=3 * wave(n, 1, .25 if s == 'l' else .4), y=S[s] * 1.5 * wave(n, 2, -.2), first=True); p.turn('lowerarm_' + s, x=-4 - 4 * wave(n, 1, .1 if s == 'l' else .55))
    look(p, n); p.hold_feet(); mouth(p, 9 + 6 * b2); grip(p, 12 + 9 * murmur(n, seed)); limp(p, seed); p.close(6); p.write(name)
def look1(p, n): t = curve(n, [(0, 0), (1.3, 0), (1.9, 15), (3.0, 13), (3.5, -9), (4.3, -10), (n / FPS - .05, 0)]); p.turn('neck_01', z=t * .5); p.turn('Head', z=spring(t, 1.1, .4) * .6, y=5 * murmur(n, 3) + twitch(n, [2.6], 7))
def look2(p, n): p.spine(z=curve(n, [(0, 0), (1.6, 12), (3.2, 10), (4.6, -5), (n / FPS - .05, 0)]), x=curve(n, [(0, 0), (2, 6), (3.4, 5), (n / FPS - .05, 0)])); p.turn('Head', y=curve(n, [(0, 0), (1.2, 14), (2.9, 15), (3.1, -12), (4.4, -10), (n / FPS - .05, 0)]), x=twitch(n, [3.1, 3.4], 9))
idle('idle', 151, 2, look1); idle('idle2', 166, 6, look2)
# ---- walking
gait('walk', 'm_walk', 1, 6, 1.0); gait('walk2', 'm_walk2', 1, 4, 1.15, 1.2); gait('run', 'm_run', 1, 12, 1.1, 1.3); gait('sprint', 'm_sprint', 1, 18, 1.1, 1.5)
# ---- striking
def reach(p, s, path, pole): p.arm(s, curve(p.n, ks(*[(t, (S[s] * x * H, y * H, z * H)) for t, (x, y, z) in path])), np.multiply(pole, (S[s], 1, 1)))
def slam():
    """Both arms go up over its head, hang there, and the whole grave comes down on you."""
    n = 57; p = stance(n); T = [0, .52, .70, .85, 1.12, 1.9]; xs = X / H
    p.spine(x=curve(n, list(zip(T, (0, -27, -30, 50, 53, 0)))), y=curve(n, [(0, 0), (.4, 4), (.85, -3), (1.9, 0)])); p.turn('pelvis', x=curve(n, list(zip(T, (0, -6, -7, 17, 18, 0))))); p.move[:, 2] += H * curve(n, list(zip(T, (0, .02, .024, -.085, -.09, 0)))) ; p.move[:, 1] += H * curve(n, list(zip(T, (0, .035, .04, -.05, -.045, 0))))
    p.turn('Head', x=curve(n, [(0, 0), (.5, 8), (.8, -14), (.92, 16), (1.2, -12), (1.9, 0)])); p.hold_feet(); D, Q = stance(n).world(); h0 = {s: Q['hand_' + s][0] / H for s in 'lr'}
    for s in 'lr': k = h0[s]; reach(p, s, [(0, (S[s] * k[0], k[1], k[2])), (.26, (xs * 1.5, -.20, .72)), (.52, (xs * .75, .0, 1.12)), (.70, (xs * .7, .03, 1.14)), (.77, (xs * .8, -.42, 1.0)), (.81, (xs * .8, -.62, .56)), (.86, (xs * .7, -.46, .03 if s == 'l' else .09)), (1.12, (xs * .7, -.44, .02 if s == 'l' else .08)), (1.45, (xs * 1.3, -.22, .28)), (1.9, (S[s] * k[0], k[1], k[2]))], (.9, .5, -.2))
    j = curve(n, [(0, 0), (.45, 0), (.85, 26), (1.0, 5), (1.3, 0)]); mouth(p, curve(n, [(0, 9), (.5, 34), (.85, 30), (1.3, 10), (1.9, 9)])); grip(p, curve(n, [(0, 12), (.4, 45), (1.1, 40), (1.9, 12)])); limp(p, 12, 1.2, False, j); p.write('attack')
def sweep():
    """One long arm dragged round through everything in front of it, the body turning after it."""
    n = 57; p = stance(n); T = [0, .55, .70, .85, 1.02, 1.9]; p.turn('pelvis', z=curve(n, list(zip(T, (0, -14, -15, 8, 20, 0))))); p.spine(z=curve(n, list(zip(T, (0, -36, -39, 18, 44, 0)))), x=curve(n, list(zip(T, (0, 4, 8, 32, 26, 0)))), y=curve(n, list(zip(T, (0, -10, -12, 4, 8, 0)))))
    p.move[:, 2] += H * curve(n, list(zip(T, (0, -.02, -.03, -.06, -.05, 0)))); p.move[:, 0] += H * curve(n, list(zip(T, (0, -.035, -.04, .0, .03, 0)))); p.turn('Head', z=curve(n, [(0, 0), (.5, 30), (.8, 4), (1.1, -18), (1.9, 0)]), y=curve(n, [(0, 0), (.5, 12), (1.0, -8), (1.9, 0)])); p.hold_feet(); D, Q = stance(n).world(); k = Q['hand_r'][0] / H; xs = X / H; reach(p, 'r', [(0, (-k[0], k[1], k[2])), (.3, (xs * 2.3, .02, .42)), (.55, (xs * 2.9, .19, .60)), (.70, (xs * 2.9, .18, .60)), (.78, (xs * 2.6, -.16, .40)), (.85, (xs * 1.2, -.40, .27)), (.93, (-xs * .5, -.42, .27)), (1.02, (-xs * 1.7, -.26, .36)), (1.4, (xs * .2, -.26, .34)), (1.9, (-k[0], k[1], k[2]))], (.7, .7, .1))
    p.turn('upperarm_l', x=curve(n, [(0, 0), (.55, -34), (.9, 26), (1.9, 0)]), y=curve(n, [(0, 0), (.55, -12), (.9, -22), (1.9, 0)]), first=True); p.turn('lowerarm_l', x=curve(n, [(0, 0), (.55, -30), (.95, -8), (1.9, 0)])); mouth(p, curve(n, [(0, 9), (.6, 22), (.9, 34), (1.9, 9)])); grip(p, 12, curve(n, [(0, 12), (.5, -8), (.9, 30), (1.9, 12)])); limp(p, 17, 1.2, False, curve(n, [(0, 0), (.6, -8), (.85, 24), (1.1, 0)])); p.write('attack2')
slam(); sweep()
def flinch():
    n = 28; p = stance(n); k = curve(n, [(0, 0), (.1, 1), (.32, .55), (.9, 0)]); q = spring(k, 2, .3); p.spine(x=-15 * k, z=16 * k, y=-5 * k); p.turn('Head', x=-18 * q, z=-14 * q); p.move[:, 1] += .030 * H * k; p.move[:, 2] -= .015 * H * q; p.hold_feet()
    for s in 'lr': p.turn('upperarm_' + s, x=-20 * q, y=-S[s] * 16 * q, first=True); p.turn('lowerarm_' + s, x=-18 * q)
    mouth(p, 9 + 24 * k); limp(p, 21, 1.3, False, 26 * k); p.write('hit')
flinch()
def fall():
    """Its knees go, it kneels swaying while the dead in it let go one by one, then it falls on its face."""
    n = 109; p = stance(n); hip, kn, an = hd['thigh_l'], hd['calf_l'], hd['foot_l']; th, shn = np.linalg.norm(kn - hip), np.linalg.norm(an - kn); body = r.V[[o.startswith(('spine', 'pelvis')) for o in r.own]]; belly = -(body[:, 1].min() - hip[1]); low = np.percentile(-r.V[[o.startswith('calf') for o in r.own]][:, 1], 90) + kn[1]
    T = [0, .35, 1.0, 1.12, 1.9, 2.55, 2.68, 3.6]; hz = hip[2]; y1 = an[1] - shn * .96 - hip[1]; y2 = an[1] - (shn + th) * .985 - hip[1]; kz = th + low * .8
    p.move[:, 1] = curve(n, [(0, .012 * H), (.35, .03 * H), (1.0, y1), (1.9, y1 * 1.02), (2.55, y2), (3.6, y2)]); p.move[:, 2] = curve(n, [(0, -.028 * H), (.35, -.02 * H), (1.0, kz - hz), (1.12, kz - hz - .01 * H), (1.9, kz - hz), (2.25, kz * .80 - hz), (2.55, belly * .92 - hz), (3.6, belly * .92 - hz)])
    pit = curve(n, [(0, 0), (.35, -8), (1.0, 6), (1.3, 14), (1.75, -3), (1.95, 0), (2.3, 42), (2.55, 90), (3.6, 90)]); p.set('pelvis', x=pit); p.spine(x=curve(n, [(0, 0), (.3, -14), (1.0, 14), (1.25, 24), (1.8, -14), (2.3, 2), (2.55, -14), (2.75, -12), (3.6, -13)]), y=curve(n, [(0, 0), (1.0, 6), (1.8, -9), (2.55, 0)]))
    hx = curve(n, [(0, 0), (.3, -14), (1.05, 26), (1.8, -24), (2.5, -10), (2.62, 14), (3.0, 2), (3.6, 2)]); p.turn('Head', x=hx, z=curve(n, [(0, 0), (1.8, 14), (2.5, 20), (3.6, 34)])); p.turn('neck_01', x=hx * .4)
    ft = curve(n, [(0, 0), (.4, 22), (1.0, 128), (1.15, 146), (3.6, 158)])   # the toes fold back under it as the knees come down
    for s in 'lr': tgt = np.repeat(hd['foot_' + s][None], n, 0); tgt[:, 2] += curve(n, [(0, 0), (.6, .01 * H), (1.0, .012 * H), (3.6, .008 * H)]); p.leg(s, tgt, rot('x', ft), (S[s] * .15, -1, -.35)); dig = np.maximum(0, -p.skin(('foot_' + s, 'ball_' + s))[..., 2].min(1)); dig = np.where(np.arange(n) / FPS > 1.05, -np.percentile(p.skin(('foot_' + s, 'ball_' + s))[..., 2], 4, axis=1), dig); tgt[:, 2] += np.convolve(np.pad(dig, 1, mode='edge'), np.ones(3) / 3, 'valid'); p.leg(s, tgt, rot('x', ft), (S[s] * .15, -1, -.35))
    for s in 'lr': o = .06 * (s == 'l'); p.turn('upperarm_' + s, x=curve(n, [(0, 0), (.3, -26), (1.05 + o, 22), (1.4, 4), (1.85, 24), (2.35, -36), (2.6, -58), (3.6, -58)]), y=-S[s] * curve(n, [(0, 0), (.35, 12), (1.0, 4), (1.8, 10), (2.6, 36), (3.6, 38)]), first=True); p.turn('lowerarm_' + s, x=curve(n, [(0, 0), (1.05, 6), (1.9, 0), (2.6, -12), (3.6, -8)]))
    mouth(p, curve(n, [(0, 9), (.3, 32), (1.0, 12), (1.8, 30), (2.6, 8), (3.6, 18)])); jolt = curve(n, [(0, 0), (.97, 0), (1.05, 34), (1.25, 0), (2.5, 0), (2.6, 44), (2.8, 0)]); w = np.clip(1.25 - np.arange(n) / FPS / 3.2, 0, 1); limp(p, 23, 1.3, False, jolt)
    D, Q = p.world(); lie = curve(n, [(0, 0), (2.2, 0), (2.6, 1), (3.6, 1)]); side = {'l': (1.7, -.34), 'r': (2.0, .10)}   # arms: thrown out, then flat on the ground beside it
    for s in 'lr':
        c = Q['upperarm_' + s][-1]; w = np.array([S[s] * (X + ARM * .62), c[1] + side[s][1] * H, 0]); w[2] = .035 * H; free = Q['hand_' + s]; q = p.copy(); q.arm(s, np.repeat(w[None], n, 0), (S[s] * .3, .2, 1), rot('x', 80)); p.mix(q, lie, ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s])
    z = np.percentile(p.skin(('spine', 'pelvis', 'thigh', 'calf', 'neck'))[..., 2], 2.5, axis=1); up = np.maximum(0, -z); k = np.arange(n) / FPS > 1.0; up = np.where(k, -z, up); up = np.convolve(np.pad(up, 2, mode='edge'), np.ones(5) / 5, 'valid'); p.move[:, 2] += up
    p.hands_up()   # hands stay on top of the ground while it falls
    p.write('death'); return p
fall()
def rise():
    """Up out of a grave: a hand, another hand, then all of it, heaving."""
    n = 97; p = stance(n); top = np.array([0, -.03, 0]); p.move[:, 2] = H * curve(n, [(0, -1.02), (.35, -.95), (.75, -.80), (.95, -.79), (1.35, -.50), (1.55, -.52), (2.0, -.20), (2.5, -.075), (3.2, -.028)]); p.move[:, 1] += H * curve(n, [(0, .05), (1.0, .05), (1.5, .09), (2.1, .06), (3.2, 0)]); p.move[:, 0] += H * curve(n, [(0, 0), (.9, .02), (1.5, -.03), (2.1, .025), (3.2, 0)])
    p.spine(x=curve(n, [(0, -8), (.7, 0), (1.35, 34), (2.0, 42), (2.6, 16), (3.2, 0)]), y=curve(n, [(0, 0), (.9, 8), (1.5, -9), (2.1, 6), (3.2, 0)])); p.turn('pelvis', x=curve(n, [(0, 0), (1.3, 10), (2.0, 20), (3.2, 0)])); p.turn('Head', x=curve(n, [(0, -24), (.9, -22), (1.4, 4), (2.0, -26), (2.6, -16), (3.2, 0)]), y=curve(n, [(0, 0), (1.0, 16), (1.6, -14), (2.3, 6), (3.2, 0)]))
    D, Q = p.world(); G, st = {}, stance(n).world()[1]
    for s, t0, x in (('r', 0, 1.35), ('l', .30, 1.5)):   # hands: burst up, slam down, push
        xs = X / H * x; k = st['hand_' + s][0] / H; path = [(0, (xs * .7, -.05, -.25)), (.12 + t0, (xs * .7, -.05, -.16)), (.38 + t0, (xs * .8, -.12, .28)), (.58 + t0, (xs, -.24, .035)), (2.0, (xs, -.24, .035)), (2.45, (xs, -.2, .22)), (3.2, (S[s] * k[0], k[1], k[2]))]; reach(p, s, path, (1, .55, .55))
    for s, t0, f in (('l', 1.45, -.13), ('r', 1.95, .02)):   # feet: hang under it, step out one after the other
        q = hd['foot_' + s] / H; hang = Q['thigh_' + s] + np.array([0, .10 * H, -.93 * (LEG - hd['foot_l'][2])]); out = curve(n, ks((0, (S[s] * q[0], q[1] + f, .02)), (t0, (S[s] * q[0], q[1] + .12, .04)), (t0 + .22, (S[s] * q[0], q[1] + f * .5, .11)), (t0 + .42, (S[s] * q[0], q[1] + f, q[2])), (2.62, (S[s] * q[0], q[1] + f, q[2])), (2.85, (S[s] * q[0], q[1] + f * .4, q[2] + (.03 if s == 'l' else 0))), (3.1, (S[s] * q[0], q[1], q[2])), (3.2, (S[s] * q[0], q[1], q[2])))) * H * np.array([S[s], 1, 1]); w = curve(n, [(0, 0), (t0 - .15, 0), (t0 + .2, 1), (3.2, 1)])[:, None]; p.leg(s, hang * (1 - w) + out * w, rot('x', curve(n, [(0, 40), (t0, 30), (t0 + .42, 0), (3.2, 0)])), (S[s] * .25, -1, .1))
    mouth(p, curve(n, [(0, 30), (1.3, 14), (2.0, 34), (2.7, 30), (3.2, 9)])); grip(p, curve(n, [(0, -10), (.6, 30), (2.0, 40), (3.2, 12)])); limp(p, 31, 1.5, False, curve(n, [(0, 0), (.6, 14), (.8, 0), (1.35, 16), (1.6, 0), (2.4, 14), (3.2, 0)])); p.write('rise')
rise()
def scream():
    n = 76; p = stance(n); k = curve(n, [(0, 0), (.35, -.35), (.7, 1), (1.8, .95), (2.5, 0)]); sh = np.where(k > .8, 1, 0) * np.sin(np.arange(n) * 2.6) ; p.spine(x=-26 * k + .8 * sh, z=5 * murmur(n, 4) * k); p.turn('neck_01', x=-10 * k); p.turn('Head', x=-20 * k + 1.5 * sh, y=6 * murmur(n, 9, low=2, high=6) * k); p.move[:, 2] += .018 * H * k; p.move[:, 1] -= .02 * H * k; p.hold_feet()
    for s in 'lr': p.turn('upperarm_' + s, x=-16 * k, y=-S[s] * 40 * k, first=True); p.turn('lowerarm_' + s, x=-26 * k + sh)
    mouth(p, 9 + 33 * np.maximum(k, 0) + 2 * sh); grip(p, 12 - 26 * k); limp(p, 41, 2.4, False, 18 * k); p.close(6); p.write('scream')
scream()
ORDER = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
if len(a) > 2: finish(r, ORDER, a[2], [near] + ([lod] if lod is not near else []), 'congregation', 8.5, a[1])
else:
    for x in list(bpy.data.actions):
        if x.name not in ORDER: bpy.data.actions.remove(x)
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
