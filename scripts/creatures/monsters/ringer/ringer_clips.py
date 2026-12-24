# blender -b --factory-startup -P ringer_clips.py -- <ringer_clips.blend> <out.blend> <out.glb|-> [clip,clip]
# The Bellringer: a starved body under a bell that weighs more than it does. Borrowed limps (stage.py put them on the rig) get
# the bell's swing laid over them; the blows, the tolling, the fall and the climb out of the ground are keyed here.
import bpy, sys, os, json, math, numpy as np
A = os.environ['AI']; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.expanduser('~/lib/motion-kit'), HERE, A, os.path.dirname(A)]
import motion as M
from motion import rot, eul, mul, tr, norm, app, curve, murmur, twitch, spring, slerp, wave
a = sys.argv[sys.argv.index('--') + 1 :]; only = set(a[3].split(',')) if len(a) > 3 else None
bpy.ops.wm.open_mainfile(filepath=a[0]); bpy.context.scene.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; near = [m for m in ms if not m.name.endswith('_lod')] or ms
far = [m for m in ms if m.name.endswith('_lod')] or near; r = M.Rig(arm, far[0]); H0 = r.head; has = lambda b: b in r.parent; CFG = json.load(open(HERE + '/ringer_cfg.json')); S = r.head['thigh_l'][2] / .94; SGN = {'l': 1, 'r': -1}
ROPE = [b for b in ('rope_1', 'rope_2', 'rope_3', 'rope_4') if has(b)]; CLOAK = [b for b in ('cloak_1', 'cloak_2') if has(b)]
SRC = {n: r.take(n) for n in ('idle', 'idle2', 'walk', 'walk2', 'run', 'sprint') if n in bpy.data.actions}
def stand(n):
    """n frames of the still standing pose everything keyed starts from: the borrowed idle's first frame, feet where they are."""
    P = r.still(n); s = SRC['idle']
    for b in P.d: P.d[b] = np.repeat(s.d[b][:1], n, 0)
    P.move = np.repeat(s.move[:1], n, 0); return P
def bell(P, side, nod, turn=0, late=1.25, damp=.28, loop=False, body=.35):
    """The bell swings: side (+ its left) and nod (+ forward) in degrees. The back leans first and the other way, the neck
    follows, the bell comes last and overshoots."""
    n = P.n; side, nod, turn = (np.broadcast_to(np.asarray(v, float), (n,)) for v in (side, nod, turn)); ls, ln, lt = (spring(v, late, damp, loop) for v in (side, nod, turn))
    P.spine(ln * body * .6, ls * body - side * .12, lt * .25); P.turn('neck_01', ln * .45, ls * .45, lt * .35, first=True); P.turn('Head', ln * .55, ls * .55, lt * .4, first=True); return P
def toes(P, W=None): D, H = W or P.world(); return {s: (H['foot_' + s].copy(), D['foot_' + s].copy()) for s in 'lr'}
def knees(P, feet, lift=None):
    """Put the feet back where they were after the hips have moved."""
    for s, (p, d) in feet.items():
        D, H = P.world(); P.leg(s, p, d, pole=np.array([SGN[s] * .22, -1, 0]))
    return P
def wrists(P): D, H = P.world(); return {s: H['hand_' + s].copy() for s in 'lr'}
def rim(P, s, W=None):
    """A point on the bell's rim on one side, riding on the head."""
    q = np.array(CFG['rim']) * [SGN[s], 1, 1]; return P.at('Head', H0['Head'] + q, W)
def chain(P, bones, loop=False, stiff=.06, drag=.985, grav=9.8, vel=0.0, floor=.012, keep=0.0, limit=None):
    """Rope and cloak: point masses on strings behind the finished pose (four steps a frame; loops run in for two rounds)."""
    if not bones: return P
    n = P.n; D, H = P.world(); par = r.parent[bones[0]]; J = [r.head[b] for b in bones] + [r.tail[bones[-1]]]; L = [np.linalg.norm(J[i + 1] - J[i]) for i in range(len(bones))]
    T_ = np.stack([H[par] + app(D[par], j - r.head[par]) for j in J], 1); x = T_[0].copy(); o = x.copy(); dt = 1 / 120; out = np.zeros_like(T_); m = n - 1 if loop else n; dk = drag ** .25
    for rnd in range(3 if loop else 1):
        for f in range(m):
            p0 = T_[f - 1 if f else (m - 1 if loop else 0)]; p1 = T_[f]
            for s in range(4):
                g = p0 + (p1 - p0) * (s + 1) / 4; v = (x - o) * dk; o = x.copy(); x = x + v; x[:, 2] -= grav * dt * dt; x[:, 1] += vel * dt * dt; x += (g - x) * stiff * .25; x[0] = g[0]
                for _ in range(8):
                    for i in range(1, len(x)):
                        d = x[i] - x[i - 1]; l = np.linalg.norm(d) + 1e-9; c = d * (l - L[i - 1]) / l
                        if i == 1: x[i] -= c
                        else: x[i] -= c * .5; x[i - 1] += c * .5
                    for i in range(2, len(x)):   # rope does not fold flat on itself
                        d = x[i] - x[i - 2]; l = np.linalg.norm(d) + 1e-9; w = .84 * (L[i - 1] + L[i - 2])
                        if l < w: x[i] += d / l * (w - l) * .5
                    if limit is not None: limit(x, f)
                    x[1:, 2] = np.maximum(x[1:, 2], floor)
                    x[0] = g[0]
            out[f] = x
    if loop: out[-1] = out[0]
    for i, b in enumerate(bones):
        Dp = P.world()[0][r.parent[b]]; u0 = norm(J[i + 1] - J[i]); u = norm(out[:, i + 1] - out[:, i]); b0 = app(Dp, u0); ax = np.cross(b0, u); sn = np.linalg.norm(ax, axis=1, keepdims=True); c = (b0 * u).sum(1)[:, None, None]
        K = np.zeros((n, 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 2] = -ax[:, 2], ax[:, 1], -ax[:, 0]; K = K - tr(K); W = np.eye(3) + K + np.matmul(K, K) / np.maximum(1 + c, 1e-3); P.d[b] = mul(tr(Dp), W, Dp) if keep == 0 else slerp(np.repeat(np.eye(3)[None], n, 0), mul(tr(Dp), W, Dp), 1 - keep)
    return P
def body_limit(P):
    """Keeps the cloak's hem behind the hips, thighs and calves: round capsules it slides off, backwards."""
    D, H = P.world(); C = [(H['thigh_' + s], H['calf_' + s], .13 * S) for s in 'lr'] + [(H['calf_' + s], H['foot_' + s], .10 * S) for s in 'lr'] + [(H['pelvis'], H['spine_03'], .17 * S)]; back = app(D['pelvis'], np.array([0, 1.0, 0])); back[:, 2] = np.where(back[:, 2] > .8, back[:, 2], np.minimum(back[:, 2], .15)); back = norm(back + [0, .2, 0])
    def limit(x, f):
        for k in (1.0, .72, .45):
            for a, b, r_ in C:
                q = x[0] + (x[1] - x[0]) * k; ab = b[f] - a[f]; t = np.clip((q - a[f]) @ ab / (ab @ ab), 0, 1); d = q - (a[f] + ab * t); l = np.linalg.norm(d)
                if l < r_: d = d / (l + 1e-6) + back[f] * 1.2; x[1] += d / np.linalg.norm(d) * (r_ - l) / k
    return limit
def dress(P, loop=False, vel=0.0, rope=.0006, floor=.012): chain(P, ROPE, loop, rope, .93 if vel else .990, vel=vel * vel * 2.6, floor=floor); chain(P, CLOAK, loop, .012, .955, vel=vel * vel * 2.2, keep=.10, floor=floor + .04, limit=body_limit(P) if CLOAK else None); return P
T = lambda n: np.arange(n) / 30.0
CLIPS = {}
def clip(name, loop=False):
    def d(f): CLIPS[name] = (f, loop); return f
    return d
def gait(name, size, side, nod, extra=None, speed=None, phase=0.0, late=1.25):
    """A borrowed gait with the bell on it: retimed to the pace wanted, its planted feet locked to the ground's speed."""
    n0 = SRC[name].n; P = r.take(name, max(10, int(round((n0 - 1) / size)) + 1)); n = P.n; ph = 2 * np.pi * (np.arange(n) / (n - 1) + phase); f = toes(P)
    P.move[:, 0] += .022 * np.sin(ph + .5) * S; bell(P, side * np.sin(ph), nod[0] + nod[1] * np.sin(2 * ph + .9), 0, late, .3, True)
    if extra: extra(P, ph)
    knees(P, f); v = P.lock_steps(speed)
    for k in (2, 1, 1): P.floor('plant', k, True, ('foot', 'ball'))   # the rope hangs lower than the feet and must not count
    P.close(4); dress(P, True, v); return P, v

@clip('idle', True)
def idle():
    """It can never quite hold the bell still: a slow toll from side to side, knees giving under it."""
    n = 121; P = stand(n); f = toes(P); w = wave(n, 1); P.move[:, 0] += .05 * S * w; P.move[:, 2] -= .012 * S * (1 + wave(n, 2, .1)); bell(P, 13 * wave(n, 1, -.06), 8 + 3 * wave(n, 2, .2), murmur(n, 2, 5), .8, .3, True)
    for s in 'lr': P.turn('upperarm_' + s, 3 * wave(n, 1, .2), 0, 0, first=True); P.turn('lowerarm_' + s, murmur(n, 4 + (s == 'l'), 3))
    knees(P, f); return dress(P, True), 0
@clip('idle2', True)
def idle2():
    """Stands dead still; then its hands go up, take the rim and try to tear the bell off. It does not come."""
    n = 151; P = stand(n); f = toes(P); t = T(n); g = curve(n, [(0, 0), (.9, 0), (1.45, 1), (3.55, 1), (4.3, 0), (5, 0)]); pull = curve(n, [(0, 0), (1.6, 0), (1.9, 1), (2.15, .15), (2.35, .1), (2.65, 1.15), (3.25, 1.05), (3.42, 0), (5, 0)]); sh = pull * np.sin(t * 58)
    P.move[:, 2] -= .05 * S * pull * 1.0; P.move[:, 1] += .03 * S * pull; bell(P, 4 * wave(n, 1) + 5 * curve(n, [(0, 0), (3.4, 0), (3.6, 1), (4.2, -.4), (5, 0)]) , 8 - 24 * pull + 16 * curve(n, [(0, 0), (3.3, 0), (3.55, 1), (4.5, 0), (5, 0)]) + sh * 1.6, sh * 2.2, 2.2, .4, True); knees(P, f); w = wrists(P); D, H = P.world(); hd = {s: D['hand_' + s].copy() for s in 'lr'}
    for s in 'lr': P.arm(s, w[s] * (1 - g[:, None]) + rim(P, s) * g[:, None], np.array([SGN[s] * 1.0, .35, -.25]), slerp(hd[s], mul(D['Head'], eul(*(CFG['grip'] * np.array([1, SGN[s], SGN[s]])))), g))
    return dress(P, True), 0
@clip('walk', True)
def walk():
    """A limp under a dead weight: the bell falls to the side of each step and drags the body after it."""
    return gait('walk', CFG['pace']['walk'], 15, (14, 5), phase=CFG['phase']['walk'])
@clip('walk2', True)
def walk2():
    return gait('walk2', CFG['pace']['walk2'], 11, (20, 7), phase=CFG['phase']['walk2'])
def spline(t, x, y, v0, v1):
    """A smooth curve through points y at times x, with these speeds at its two ends."""
    x = np.asarray(x, float); y = np.asarray(y, float); n = len(x); h = np.diff(x); A = np.zeros((n, n)); B = np.zeros((n,) + y.shape[1:]); A[0, 0] = A[-1, -1] = 1; B[0], B[-1] = v0, v1
    for i in range(1, n - 1): A[i, i - 1 : i + 2] = 1 / h[i - 1], 2 * (1 / h[i - 1] + 1 / h[i]), 1 / h[i]; B[i] = 3 * ((y[i] - y[i - 1]) / h[i - 1] ** 2 + (y[i + 1] - y[i]) / h[i] ** 2)
    m = np.linalg.solve(A, B.reshape(n, -1)).reshape(B.shape); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, n - 2); u = (t - x[i]) / h[i]; H = h[i]
    if y.ndim > 1: u, H = u[:, None], H[:, None]
    return (2 * u**3 - 3 * u**2 + 1) * y[i] + (u**3 - 2 * u**2 + u) * H * m[i] + (-2 * u**3 + 3 * u**2) * y[i + 1] + (u**3 - u**2) * H * m[i + 1]
def charge(name, v, n, duty, centre, wide, kick, reach, sink, heave, pitch, neck, sway, upper, limp=.05):
    """A run keyed on exact feet: while a foot is down its ball slides back at v and nothing else, so it cannot skate. The rest is the bell:
    it falls towards the leg that has just landed, the body is dragged under it, and the right leg gives way more than the left."""
    P = stand(n); P.d = {b: np.repeat(np.eye(3)[None], n, 0) for b in P.d}; P.move = np.zeros((n, 3)); Tc = (n - 1) / 30; c = np.arange(n) / (n - 1); ph = 2 * np.pi * c; off = {'l': 0.0, 'r': .5 + limp}; du = {'l': duty, 'r': duty * .92}
    # hips: lowest just after each landing, deeper on the bad right leg; they roll and turn with the legs
    land = lambda s, late=0.0: np.exp(-((((c + off[s] - du[s] * (.45 + late)) + .5) % 1 - .5) / (duty * .62)) ** 2); lo_ = land('l') + 1.45 * land('r'); P.move[:, 2] = -S * (sink + heave * (lo_ - lo_.mean())); P.move[:, 0] = S * .035 * (land('l') - land('r')); P.move[:, 1] = S * .03 * np.sin(2 * ph)
    P.turn('pelvis', pitch * .30 + 4 * np.sin(2 * ph + .6), -6 * land('l') + 9 * land('r'), 11 * np.sin(ph + 2 * np.pi * (off['l'] - duty * .5) + np.pi / 2) * -1, first=True)
    fall = land('l', .5) - land('r', .5); P.spine(pitch * .70 + 5 * (lo_ - lo_.mean()), 7 * fall, 9 * np.sin(ph - duty * np.pi) ); nod = neck + 12 * (land('l', .4) + 1.3 * land('r', .4) - lo_.mean()); bell(P, sway * fall, nod, sway * .5 * fall, 2.6, .32, True, body=0)
    for s in 'lr':
        d = du[s]; u = (c + off[s]) % 1; X = SGN[s] * wide * S; b0, a0 = H0['ball_' + s], H0['foot_' + s]; L = v * d * Tc; y0 = centre * S - L / 2; k = np.clip(u / d, 0, 1); lifth = (lambda t: 52 * t * t * (3 - 2 * t))(np.clip((k - .50) / .50, 0, 1)); land_ = -9 * (1 - np.clip(k / .16, 0, 1)) ** 2; th = lifth + land_
        r_ = lambda deg: app(rot('x', deg), a0 - b0); st = np.stack([np.full(n, X), y0 + v * u * Tc, np.full(n, b0[2])], 1); st[:, 2] += .012 * S * (1 - np.clip(k / .16, 0, 1)) ** 2; ank = st + r_(th)
        # through the air: from where the toes leave to where the heel comes down again
        p1 = np.array([X, y0 + v * d * Tc, b0[2]]) + app(rot('x', 52.0), a0 - b0); p0 = np.array([X, y0, b0[2] + .012 * S]) + app(rot('x', -9.0), a0 - b0); w = np.clip((u - d) / (1 - d), 0, 1); g = 1.0 if s == 'l' else .78; hipz = H0['thigh_l'][2]
        keys = [p1, [X * .9, p1[1] + .10 * S, p1[2] + kick * .62 * g * S], [X * .8, centre * S + .16 * S, .14 * S + kick * g * S], [X * .9, y0 + .06 * S, .16 * S + kick * .55 * g * S], [X, y0 - reach * S, .16 * S + .06 * S], p0]; T_ = (1 - d) * Tc; sw = spline(w, [0, .20, .45, .72, .90, 1], keys, np.array([0, v * T_ * .8, .9 * T_]), np.array([0, v * T_ * .55, -.7 * T_])); ts = spline(w, [0, .2, .45, .75, .92, 1], np.array([52.0, 72, 48, 6, -12, -9]), 90.0, 30.0)
        down = u < d; A_ = np.where(down[:, None], ank, sw); tt = np.where(down, th, ts); D, H = P.world(); yawf = rot('z', np.full(n, SGN[s] * 4.0)); P.leg(s, A_, mul(yawf * 0 + np.eye(3), rot('x', tt)), pole=np.array([SGN[s] * .16, -1, .10])); P.d['ball_' + s] = rot('x', np.where(down, -np.maximum(th, 0) * .92, -np.interp(w, [0, .35, 1], [48, 10, 0])))
    upper(P, c, land); P.close(2); dress(P, True, v, .0009); return P, v
def hang(P, s, lag, out, drop=.50, fwd=0.0, amp=1.0):
    """An arm that nobody holds: it hangs from the shoulder by its own weight and comes after it, late."""
    D, H = P.world(); sh = H['upperarm_' + s]; m = sh - sh[:-1].mean(0); l = spring(m, lag, .22, True); q = sh + (l - m) * amp + np.array([SGN[s] * out, fwd, -drop]) * S; P.arm(s, q, np.array([SGN[s] * .5, 1, .1])); return P
@clip('run', True)
def run():
    """Falling forward and never landing: the bell goes first, the legs catch up, the arms are only carried along."""
    def upper(P, c, land):
        P.move[:, 0] += .02 * S * np.sin(2 * np.pi * c + .8)
        for s, l, o in (('l', 1.5, .10), ('r', 1.2, .13)): hang(P, s, l, o, .505, -.03, 2.4)
    g = CFG['run']; return charge('run', g['speed'], g['frames'], .42, -.02, .10, .20, .08, .10, .045, 30, 6, 15, upper, .06)
@clip('sprint', True)
def sprint():
    """The bell lowered like a ram, one hand clamped on its rim to keep it on; the other arm and its rope fly behind."""
    def upper(P, c, land):
        D, H = P.world(); hd = mul(D['Head'], eul(*(CFG['grip'] * np.array([1, 1, 1])))); P.arm('l', rim(P, 'l'), np.array([1.0, .45, .1]), hd); D, H = P.world(); sh = H['upperarm_r']; q = sh + np.stack([-.20 + .05 * np.sin(2 * np.pi * c), .40 + .06 * np.sin(4 * np.pi * c + 1), -.20 + .11 * np.sin(4 * np.pi * c)], 1) * S; P.arm('r', q, np.array([-.7, .2, .7]))
    g = CFG['sprint']; return charge('sprint', g['speed'], g['frames'], .31, -.04, .09, .34, .10, .115, .05, 42, -4, 13, upper, .05)
def step(P, f, s, y, t0, t1, back=None, h=.10):
    """One foot steps forward by y metres between two seconds (and back later)."""
    n = P.n; k = curve(n, [(0, 0), (t0, 0), (t1, 1)] + ([(back[0], 1), (back[1], 0)] if back else [])); p, d = f[s]; u = np.clip((T(n) - t0) / (t1 - t0), 0, 1); up = np.sin(np.pi * u); q = p.copy(); q[:, 1] -= k * y * S; q[:, 2] += up * h * S
    if back: u = np.clip((T(n) - back[0]) / (back[1] - back[0]), 0, 1); q[:, 2] += np.sin(np.pi * u) * h * .6 * S
    f[s] = (q, d)
@clip('attack')
def attack():
    """The headbutt: thrown back an instant, then sixty kilos of bronze come down. Contact at .3 s; it can hardly lift it again."""
    n = 31; P = stand(n); f = toes(P); step(P, f, 'l', .42, .10, .28, (.66, .9)); c = curve(n, [(0, 0), (.13, -1), (.3, 1.0), (.4, 1.08), (.55, .9), (.9, 0)]); fw = np.maximum(c, 0); bk = np.maximum(-c, 0)
    P.move[:, 1] -= S * (fw * .34 - bk * .07); P.move[:, 2] -= S * (fw * .20 + bk * .03); P.turn('pelvis', fw * 26 - bk * 8, first=True); P.spine(fw * 44 - bk * 24); k = curve(n, [(0, 0), (.15, -26), (.3, 26), (.36, 34), (.5, 12), (.62, 20), (.9, 0)]); P.turn('neck_01', k * .5, twitch(n, [.32], 5, .16), first=True); P.turn('Head', k * .5, twitch(n, [.33], 9, .2), first=True); knees(P, f)
    for s in 'lr': P.turn('upperarm_' + s, fw * 30 - bk * 34, SGN[s] * -(fw * 26 + bk * 22), 0, first=True); P.turn('lowerarm_' + s, -bk * 40 - fw * 14)
    return dress(P), 0
@clip('attack2')
def attack2():
    """The rope: the right arm cocks behind the bell, the body unwinds, the rope cracks across at .3 s."""
    n = 31; P = stand(n); f = toes(P); step(P, f, 'r', .30, .12, .28, (.66, .9), .07); w = curve(n, [(0, 0), (.14, -1), (.3, 1), (.42, 1.15), (.9, 0)]); P.move[:, 1] -= S * .16 * np.maximum(w, 0); P.move[:, 2] -= S * .07 * np.abs(w); P.turn('pelvis', 0, 0, w * 24, first=True); P.spine(np.maximum(w, 0) * 20 - np.maximum(-w, 0) * 6, np.minimum(w, 0) * -8, w * 42)
    P.turn('neck_01', 0, 0, -w * 26 + 0 * w, first=True); P.turn('Head', np.maximum(w, 0) * 10, w * 10, -w * 22, first=True); knees(P, f); w0 = wrists(P); D, H = P.world(); sh = H['upperarm_r']; L = np.linalg.norm(H0['lowerarm_r'] - H0['upperarm_r']) + np.linalg.norm(H0['hand_r'] - H0['lowerarm_r'])
    q = curve(n, [(0, [-.30, -.05, -.88]), (.08, [-.75, .35, .05]), (.15, [-.42, .62, .62]), (.21, [-.70, -.25, .62]), (.27, [-.12, -.88, .22]), (.33, [.52, -.72, -.22]), (.42, [.72, -.30, -.52]), (.62, [.2, -.35, -.85]), (.9, [-.30, -.05, -.88])]); b = curve(n, [(0, 0), (.06, 1), (.7, 1), (.9, 0)])[:, None]
    P.arm('r', w0['r'] * (1 - b) + (sh + norm(q) * L * .94) * b, np.array([-.8, .5, -.3])); P.turn('upperarm_l', 18 * np.maximum(w, 0), -20 * np.abs(w), 0, first=True); return dress(P), 0
@clip('hit')
def hit():
    """Struck, the bell rings: the head snaps aside and shivers; the body staggers under it."""
    n = 22; P = stand(n); f = toes(P); t = T(n); k = curve(n, [(0, 0), (.07, 1), (.22, .7), (.72, 0)]); ring = np.exp(-t / .22) * np.sin(t * 75) * np.minimum(1, t / .03); step(P, f, 'r', -.16, .06, .22, (.48, .7), .05); P.move[:, 1] += k * .13 * S; P.move[:, 2] -= k * .06 * S; P.spine(-k * 16, k * 13, k * 10)
    P.turn('neck_01', -k * 12, k * 14 + ring * 2, ring * 3, first=True); P.turn('Head', -k * 10 + ring * 2, k * 16 + ring * 3, ring * 5, first=True); knees(P, f)
    for s in 'lr': P.turn('upperarm_' + s, -k * 26, -SGN[s] * k * 20, 0, first=True); P.turn('lowerarm_' + s, -k * 28)
    return dress(P), 0
@clip('scream')
def scream():
    """It tolls: both hands on the rim, the whole body thrown from side to side three times."""
    n = 85; P = stand(n); f = toes(P); t = T(n); e = curve(n, [(0, 0), (.4, 1), (2.3, 1), (2.8, 0)]); s_ = e * np.sin((t - .4) * 2 * np.pi / .8) * (t > .4); snap = np.sign(s_) * np.abs(s_) ** .7; P.move[:, 0] += snap * .11 * S; P.move[:, 2] -= e * .07 * S + np.abs(snap) * .03 * S; P.turn('pelvis', 0, snap * 6, 0, first=True); bell(P, snap * 36, -10 * e, snap * 9, 2.6, .35, body=.6); knees(P, f); w = wrists(P); g = curve(n, [(0, 0), (.38, 1), (2.35, 1), (2.8, 0)]); D, H = P.world(); hd = {s: D['hand_' + s].copy() for s in 'lr'}
    for s in 'lr': P.arm(s, w[s] * (1 - g[:, None]) + rim(P, s) * g[:, None], np.array([SGN[s] * 1.0, .35, -.25]), slerp(hd[s], mul(D['Head'], eul(*(CFG['grip'] * np.array([1, SGN[s], SGN[s]])))), g))
    return dress(P), 0
@clip('death')
def death():
    """The bell wins. The knees go, it pitches over the bell, which strikes the ground first; the body comes down behind it and lies flat."""
    C = CFG['death']; n = 58; P = stand(n); f = toes(P); hip0 = H0['pelvis'][2]; k = curve(n, [(0, 0), (.16, .1), (.5, .55), (.66, .60), (.98, 1), (1.9, 1)]); P.move[:, 1] -= S * curve(n, [(0, 0), (.5, .16), (.95, C['forward']), (1.9, C['forward'])]); z = curve(n, [(0, 0), (.14, .02), (.46, -.44 * hip0), (.60, -.46 * hip0), (.92, C['z'] - hip0), (1.02, C['z'] - hip0 + .025), (1.12, C['z'] - hip0), (1.9, C['z'] - hip0)]); base = P.move[:, 2].copy(); P.move[:, 2] = base * (1 - k) + z
    P.turn('pelvis', curve(n, [(0, 0), (.14, -7), (.46, 18), (.62, 48), (.92, 90 + C['pitch']), (1.9, 90 + C['pitch'])]), curve(n, [(0, 0), (.4, 5), (.9, -4), (1.9, -4)]), curve(n, [(0, 0), (.9, 9), (1.9, 9)]), first=True)
    if1 = curve(n, [(0, 0), (.13, -14), (.44, 34), (.62, 44), (.92, C['spine']), (1.9, C['spine'])]); P.spine(if1, curve(n, [(0, 0), (.45, -9), (.95, 5), (1.9, 5)])); h = curve(n, [(0, 0), (.13, -22), (.42, 26), (.62, 30), (.70, 22), (.95, C['head']), (1.9, C['head'])]); P.turn('neck_01', h * .5, curve(n, [(0, 0), (.6, 6), (1, C['tilt']), (1.9, C['tilt'])]) * .5, first=True); P.turn('Head', h * .5, curve(n, [(0, 0), (.6, 6), (.72, 16), (1, C['tilt']), (1.9, C['tilt'])]) * .5 + twitch(n, [.63], 7, .18), 0, first=True)
    # how it comes to rest: flat on its belly, the back arched up to a bell that lies on its side, the head wrung round so that the face
    # looks out along the ground. C['lie']: pelvis, three spine bones, neck, head, degrees forward from upright.
    e = curve(n, [(0, 0), (.52, 0), (.98, 1), (1.9, 1)]); up = np.eye(3)
    for b, a_ in zip(('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'), C['lie']):
        A_ = mul(rot('z', C['yaw']), rot('y', -4.0), rot('x', float(a_))) if b != 'Head' else mul(rot('z', C['yaw'] + 6.0), rot('x', float(a_)), rot('z', float(C['twist'])))
        P.d[b] = slerp(P.d[b], np.repeat((up.T @ A_)[None], n, 0), e); up = A_
    # the legs: kneel where they stand, then slide out behind, tops of the feet on the ground
    D, H = P.world(); q = curve(n, [(0, 0), (.44, 0), (.95, 1), (1.9, 1)]); Lg = np.linalg.norm(H0['calf_l'] - H0['thigh_l']) + np.linalg.norm(H0['foot_l'] - H0['calf_l'])
    for s, o in (('l', 0), ('r', .06)):
        p, d = f[s]; hp = H['thigh_' + s]; e = curve(n, [(0, 0), (.30, 0), (.62, .35), (.98 + o, 1), (1.9, 1)])[:, None]; end = np.stack([hp[:, 0] + SGN[s] * .10 * S, hp[:, 1] + Lg * (.96 - o), np.full(n, C['ankle']), ], 1); P.leg(s, p * (1 - e) + end * e, slerp(d, mul(rot('z', SGN[s] * 14.0), rot('x', np.full(n, C['foot']))), e[:, 0]), pole=norm(np.array([SGN[s] * .25, -1, -.05]) * (1 - e) + np.array([SGN[s] * .95, 0, C['knee']]) * e))
    D, H = P.world()
    for s, o in (('l', 0.0), ('r', .05)):
        w = wrists(P)[s]; sh = H['upperarm_' + s]; e = curve(n, [(0, 0), (.25, .15), (.60 + o, .9), (.95, 1), (1.9, 1)])[:, None]; tgt = np.stack([sh[:, 0] + SGN[s] * (.40 if s == 'l' else .30) * S, sh[:, 1] + (-.34 if s == 'l' else .42) * S, np.maximum(C['wrist'], sh[:, 2] * .3 * (1 - q))], 1); P.arm(s, w * (1 - e) + tgt * e, norm(np.array([SGN[s] * .6, .5, .5])), slerp(D['hand_' + s], mul(rot('z', SGN[s] * (150 if s == 'r' else 25)), rot('x', -90.0 + np.zeros(n))), e[:, 0]))
    P.floor('lift', 2, which=('Head', 'neck', 'pelvis', 'spine_01', 'spine_02', 'calf', 'foot', 'ball', 'hand', 'lowerarm')); return dress(P), 0
@clip('rise')
def rise():
    """Out of the ground: the bell comes up first, slowly, tolling; then hands, then it heaves itself onto its feet."""
    n = 91; P = stand(n); f = toes(P); H_ = CFG['height']; hip0 = H0['pelvis'][2]; up = curve(n, [(0, -H_ * 1.04), (.9, -H_ * .66), (1.05, -H_ * .67), (1.7, -H_ * .30), (1.85, -H_ * .31), (2.45, -.02), (3, 0)]); fold = curve(n, [(0, 0), (.8, .1), (1.7, 1), (1.95, 1), (2.6, .15), (3, 0)]); P.move[:, 2] += up; P.move[:, 1] += fold * .10 * S; P.turn('pelvis', fold * 34, 0, 0, first=True); P.spine(fold * 34); bell(P, curve(n, [(0, 0), (.5, 16), (1.0, -18), (1.5, 14), (2.1, -12), (2.7, 4), (3, 0)]), curve(n, [(0, 0), (1.0, -6), (1.7, -20), (2.2, 16), (3, 0)]), 0, 1.6, .3, body=.2)
    e = curve(n, [(0, 0), (1.25, 0), (2.2, 1), (3, 1)])
    for s, o in (('l', 0), ('r', .22)):
        p, d = f[s]; D, H = P.world(); k = curve(n, [(0, 0), (1.35 + o, 0), (1.85 + o, 1), (3, 1)])[:, None]; low = np.stack([H['thigh_' + s][:, 0] + SGN[s] * .05, H['thigh_' + s][:, 1] + .06, H['thigh_' + s][:, 2] - .8 * S], 1); lift = np.sin(np.pi * k[:, 0]) * .12; q = low * (1 - k) + p * k; q[:, 2] = q[:, 2] + lift; q[:, 2] = np.where(k[:, 0] > .97, p[:, 2], q[:, 2]); P.leg(s, q, slerp(mul(D['pelvis'], np.eye(3)), d, k[:, 0]), pole=np.array([SGN[s] * .35, -1, .1]))
        w = wrists(P)[s]; sh = P.world()[1]['upperarm_' + s]; g = curve(n, [(0, 1), (2.25 + o * .5, 1), (2.75, 0), (3, 0)])[:, None]; pl = np.array([SGN[s] * .46, -.38, .05]) * S; c0 = curve(n, [(0, [SGN[s] * .12, -.10, .55]), (.75 + o, [SGN[s] * .14, -.14, .58]), (1.0 + o, [SGN[s] * .30, -.36, .40]), (3, [SGN[s] * .30, -.36, .3])]) * S; on = curve(n, [(0, 0), (.78 + o, 0), (1.08 + o, 1), (3, 1)])[:, None]; tgt = (sh + c0) * (1 - on) + pl * on; P.arm(s, w * (1 - g) + tgt * g, np.array([SGN[s] * 1.0, .5, .55]), slerp(P.world()[0]['hand_' + s], mul(rot('z', -SGN[s] * 20.0), rot('x', np.full(n, -88.0))), g[:, 0] * on[:, 0]))
    return dress(P, floor=-9.0), 0   # rope and cloak stay in the earth until the body pulls them out

made = []
for name, (f, loop) in CLIPS.items():
    if only and name not in only: continue
    P, v = f(); P.write(name, v); made.append(name); z = P.skin()[..., 2].min(1); print('[ringer]', name, P.n, 'frames, lowest', round(float(z.min()), 3), 'to', round(float(z.max()), 3), 'gap at the join', round(max(float(np.abs(P.d[k][0] - P.d[k][-1]).max()) for k in P.d), 3) if loop else '')
if len(a) > 2 and a[2] != '-':
    import hollow_rig as R
    R.stretch_report(arm, near, [bpy.data.actions[n] for n in made]); M.finish(r, made, a[2], ms, 'ringer', CFG['height'], a[1])
else:
    for x in list(bpy.data.actions):
        if x.name not in made: bpy.data.actions.remove(x)
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
