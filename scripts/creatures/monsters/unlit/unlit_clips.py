# blender -b --factory-startup -P unlit_clips.py -- <in.blend: rig + mesh(es)> <out.blend> [out.glb] : every move of the Unlit, all keyed by script.
# It hangs more than it stands: on its toe tips, level, as if something held it by the crown. Two long arms trail late; the second pair lies folded
# over its heart until it strikes. Lengths are read from the rig. Blows land .5 s in (over by 1.1 s). Body faces -Y, its left is +X.
import bpy, sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.expanduser('~/mk'), os.environ.get('AI', '') + '/..']; from motion import *
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); bpy.context.scene.render.fps, bpy.context.scene.render.fps_base = 30, 1; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; lod = next((o for o in ms if o.name.endswith('_lod')), ms[0]); near = next(o for o in ms if o is not lod or len(ms) == 1)
for m in near.data.materials: m.name = 'unlit'
only = set(os.environ['ONLY'].split(',')) if os.environ.get('ONLY') else None
r = Rig(arm, near); hd, tl = r.head, r.tail; S = {'l': 1, 'r': -1}; ln = lambda x, y: float(np.linalg.norm(np.subtract(x, y))); H = r.V[:, 2].max()
ARM = ln(hd['upperarm_l'], hd['lowerarm_l']) + ln(hd['lowerarm_l'], hd['hand_l']); ARM2 = ln(hd['arm2_upper_l'], hd['arm2_lower_l']) + ln(hd['arm2_lower_l'], tl['arm2_lower_l'])
LEG = ln(hd['thigh_l'], hd['calf_l']) + ln(hd['calf_l'], hd['foot_l']); HIP = hd['thigh_l'][2]
TOE = {}
for s in 'lr':
    f = r.V[r.own == 'foot_' + s]; k = f[f[:, 1] < f[:, 1].min() + .02 * H]; TOE[s] = np.array([k[:, 0].mean(), f[:, 1].min() + .008 * H, 0])   # the toe tips: what it stands on
FRONT = r.V[np.array([o in ('spine_02', 'spine_03') for o in r.own])][:, 1].min()   # the breastbone's depth
_spring = spring
def spring(x, f, d, loop=False):   # in a loop the last frame is the first again: the spring must not live through it twice
    if not loop: return _spring(x, f, d)
    o = _spring(np.asarray(x, float)[:-1], f, d, True); return np.concatenate([o, o[:1]])
vec = lambda *k: [(t, np.array(v, float)) for t, v in k]
def ch(n, k, loop=False):
    """A channel: keys [(second, value)], an array over the frames, a constant, or a tuple of any of the last two."""
    if isinstance(k, list): return curve(n, k, loop)
    if isinstance(k, np.ndarray) and k.ndim and len(k) == n: return k
    if isinstance(k, tuple) and any(np.ndim(x) for x in k): return np.stack([np.broadcast_to(np.asarray(x, float), (n,)) for x in k], 1)
    return np.broadcast_to(np.asarray(k, float), (n,) + np.shape(k))
ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
def loopwave(n, cyc, ph=0.): return np.sin(2 * np.pi * (np.arange(n) / (n - 1) * cyc + ph))
def noise(n, seed, amp=1., low=1, high=5): return amp * murmur(n - 1, seed, 1., low, high)[np.arange(n) % (n - 1)]

# ---- the parts of a pose
def two(p, up, lo, end, target, pole, ref):
    """Two-bone limb to a point: end is the rest place of what must arrive (a bone's head or the lower one's tail)."""
    D, Q = p.world(); A = Q[up]; Dp = D[r.parent[up]]; n = p.n; u0, w0 = hd[lo] - hd[up], end - hd[lo]; la, lb = np.linalg.norm(u0), np.linalg.norm(w0); d = np.broadcast_to(target, (n, 3)) - A; L = np.linalg.norm(d, axis=1); m = la + lb; s = .97 * m; k = m * .9995 - s
    L2 = np.where(L > s, s + k * (1 - np.exp(-(L - s) / k)), L); L2 = np.maximum(L2, abs(la - lb) * 1.02 + 1e-5); e = norm(d); pole = np.broadcast_to(np.asarray(pole, float), (n, 3)); q = norm(pole - e * (pole * e).sum(1, keepdims=True)); c = np.clip((la * la + L2 * L2 - lb * lb) / (2 * la * L2), -1, 1)[:, None]
    u = e * c + q * np.sqrt(1 - c * c); mid = A + u * la; w = norm(A + e * L2[:, None] - mid)
    def fr(x, y): y = norm(y - x * (y * x).sum(-1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], -1)
    Du = mul(fr(u, q), tr(fr(norm(u0), np.array(ref, float)))); Dw = mul(fr(w, q), tr(fr(norm(w0), np.array(ref, float)))); p.d[up] = mul(tr(Dp), Du); p.d[lo] = mul(tr(Du), Dw); return p
def about(axis, deg):   # rotation matrices round any axis
    x = norm(np.asarray(axis, float)); d = np.radians(np.asarray(deg, float))[..., None, None]; K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); return I3 + np.sin(d) * K + (1 - np.cos(d)) * (K @ K)
def frame_of(p, ride, bone='spine_03'):   # 0 = the world's axes, 1 = the chest's
    D, _ = p.world(); return slerp(np.repeat(I3[None], p.n, 0), D[bone], ch(p.n, ride))
def upper(p, s, to, pole=(.35, 1, -.1), ride=0., late=None, loop=False, wrist=(0, 0, 0), twist=0.):
    """A long arm: wrist at `to`, in arm lengths from its shoulder (x outwards, y back, z up), hanging in the world (ride 0) or carried by the chest (1)."""
    n = p.n; F = frame_of(p, ride); k = np.array([S[s], 1, 1]); T = p.world()[1]['upperarm_' + s] + app(F, ch(n, to) * k * ARM)
    if late: T = spring(T, late[0], late[1], loop)
    two(p, 'upperarm_' + s, 'lowerarm_' + s, hd['hand_' + s], T, app(F, ch(n, pole) * k), (0, 1, 0)); w = ch(n, wrist) * np.array([1, S[s], S[s]]); p.d['hand_' + s] = eul(w[:, 0], w[:, 1], w[:, 2])
    p.d['lowerarm_' + s] = mul(p.d['lowerarm_' + s], about(hd['hand_' + s] - hd['lowerarm_' + s], ch(n, twist) * S[s])); return p
def lower(p, s, to, pole=(1, .6, -.6), ride=1., late=None, loop=False, twist=0.):
    n = p.n; F = frame_of(p, ride, 'spine_02'); k = np.array([S[s], 1, 1]); T = p.world()[1]['arm2_upper_' + s] + app(F, ch(n, to) * k * ARM2)
    if late: T = spring(T, late[0], late[1], loop)
    lo = 'arm2_lower_' + s; two(p, 'arm2_upper_' + s, lo, tl[lo], T, app(F, ch(n, pole) * k), (0, 1, 0)); p.d[lo] = mul(p.d[lo], about(tl[lo] - hd[lo], ch(n, twist) * S[s])); return p
def foot(p, s, tip, pitch, yaw=0., knee=(.12, -1, 0)):
    """A foot by its toe tip [n,3] (offset from its rest place) and how high its heel hangs (degrees)."""
    R_ = mul(rot('z', np.broadcast_to(np.asarray(yaw, float), (p.n,))), rot('x', np.broadcast_to(np.asarray(pitch, float), (p.n,)))); an = TOE[s] + np.broadcast_to(tip, (p.n, 3)) + app(R_, hd['foot_' + s] - TOE[s]); k = np.broadcast_to(np.asarray(knee, float), (p.n, 3)) * np.array([S[s], 1, 1])
    r_ = p.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, an, app(rot('z', np.broadcast_to(np.asarray(yaw, float) * .5, (p.n,))), k), R_, .995); return r_
def rest_on(p, bone, w=1., clear=.003):
    """Tilt a bone up about its own head until its skin lies on the floor instead of in it (hands, feet, forearms of the fallen)."""
    D, Q = p.world(); V = r.V[r.own == bone] - hd[bone]; n = p.n; d = norm(app(D[bone], tl[bone] - hd[bone])); ax = np.cross(d, np.array([0, 0, 1.])); ax = np.where(np.linalg.norm(ax, axis=1, keepdims=True) < .05, np.array([1., 0, 0]), ax); ax = norm(ax); P = app(D[bone][:, None], V[None]); lo, hi = np.zeros(n), np.full(n, 150.)
    K = np.zeros((n, 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -ax[:, 2], ax[:, 1], ax[:, 2], -ax[:, 0], -ax[:, 1], ax[:, 0]; G = lambda t: I3 + np.sin(np.radians(t))[:, None, None] * K + (1 - np.cos(np.radians(t)))[:, None, None] * (K @ K)
    low = lambda t: (Q[bone][:, 2:] + app(G(t)[:, None], P)[..., 2]).min(1) - clear * H; bad = low(lo) < 0
    for _ in range(12): m = (lo + hi) / 2; ok = low(m) >= 0; hi = np.where(ok, m, hi); lo = np.where(ok, lo, m)
    t = np.where(bad, np.where(hi > 149, 0, hi), 0) * ch(n, w); p.d[bone] = mul(tr(D[r.parent[bone]]), G(t), D[bone]); return p
def look(p, x=0, y=0, z=0, w=1., neck=.4):
    """Turn the face to these world angles whatever the body does; w 0 leaves it to the body."""
    n = p.n; D, _ = p.world(); T = np.array(np.broadcast_to(eul(x, y, z), (n, 3, 3))); need = mul(tr(D['spine_03']), T); need = slerp(np.repeat(I3[None], n, 0), need, ch(n, w)); part = slerp(np.repeat(I3[None], n, 0), need, np.full(n, neck)); p.d['neck_01'] = part; p.d['Head'] = mul(tr(part), need); return p
def lips(p, deg, seed=1, quiver=1.):
    """The two halves of the face: 0 as painted (ajar), + apart, - shut. They never move quite together."""
    n = p.n; d = np.array(ch(n, deg), float); d = np.where(d > 20, 20 + .55 * (d - 20), d); soft = lambda x: np.maximum(x, -10); p.set('lip_l', z=soft(d + noise(n, seed, 1.6 * quiver, 3, 9)), x=noise(n, seed + 1, 1.2 * quiver, 2, 7)); p.set('lip_r', z=-soft(d + noise(n, seed + 2, 1.6 * quiver, 3, 9)), x=noise(n, seed + 3, 1.2 * quiver, 2, 7)); return p
FOLD = (-.16, (FRONT - .008 * H - hd['arm2_upper_l'][1]) / ARM2, .15); FPOLE = (.55, .2, -1); FTW = -58.   # crossed like a dead king's, each hand on the other collarbone
HANG = (.17, -.06, -.97); HTW = 55.   # palms turned back, claws hanging open
def fold(p, seed=3, pluck=1., loop=True, x=0., y=0., z=0.):
    """The second pair crossed over the heart, picking at it."""
    n = p.n; t = np.arange(n) / FPS
    for i, s in enumerate('lr'):
        g = noise(n, seed + i, 1, 2, 4); burst = np.clip(noise(n, seed + 7 + i, 1.6, 1, 3), 0, 1); pk = pluck * burst * np.sin(2 * np.pi * np.round(3.2 * (n - 1) / FPS) * np.arange(n) / (n - 1) + i * 2)
        c = np.stack([FOLD[0] + .06 * i + .02 * g + x, FOLD[1] - .055 * (i == 0) - .02 * pk + y, FOLD[2] + .05 * (i == 0) + .025 * pk + .02 * g + z], 1); lower(p, s, c, FPOLE, twist=FTW + 9 * pk)
    return p
def hang(p, seed=5, late=(.7, .3), loop=True, back=0., out=0., amp=1.):
    for i, s in enumerate('lr'):
        c = np.stack([HANG[0] + out + .025 * amp * noise(p.n, seed + i, 1, 1, 2), HANG[1] + back + .05 * amp * noise(p.n, seed + 5 + i, 1, 1, 2), np.full(p.n, HANG[2])], 1); upper(p, s, c, (.45, 1, 0), 0., late, loop, (noise(p.n, seed + 9 + i, 7 * amp, 1, 3) - 8, 0, 0), HTW)
    return p
TIP = 34.; UP = (hd['foot_l'][1] - TOE['l'][1]) * np.sin(np.radians(TIP)) + (hd['foot_l'][2]) * (np.cos(np.radians(TIP)) - 1) - .016 * H   # how high it hangs on its toe tips, knees just soft
def calm(n): p = r.still(n); p.move[:, 2] += UP; p.move[:, 1] += TOE['l'][1] * .45; return p
def tiptoe(p, pitch=TIP, dx=0., dy=0.):
    for s in 'lr': foot(p, s, np.array([-S[s] * .035 * H + dx, dy + (.018 * H if s == 'r' else -.008 * H), 0]), pitch if np.ndim(pitch) else pitch + (4 if s == 'r' else 0), S[s] * 4)
    return p
def done(p, name, v=0.):
    z = p.skin()[..., 2]; f, i = np.unravel_index(z.argmin(), z.shape); print(f'[unlit] {name}: lowest {z.min():.3f} ({r.own[i]}, {f / FPS:.2f} s) highest {z.max():.2f}')
    if v:   # how fast the skin that touches the floor really slides, against the speed the clip is noted with
        e = []
        for s in 'lr':
            k = p.skin(('foot_' + s,)); lo_ = k[..., 2] < .004 * H; dn = lo_[1:] & lo_[:-1]; w_ = np.diff(k, axis=0) * FPS; e += list(np.hypot(w_[..., 1][dn] - v, w_[..., 0][dn]))
        air = np.mean(p.skin(('foot',))[..., 2].min(1) > .012 * H); print(f'[unlit]   {name}: soles slide {np.mean(e):.3f} m/s on average, {np.percentile(e, 90):.3f} at worst, at {v}; off the ground {air:.2f} of the time')
    p.write(name, v)
want = lambda n: only is None or n in only

# ---- hanging still
def idle():
    n = 151; p = calm(n); w1, w2 = loopwave(n, 1), loopwave(n, 1, -.12); p.move[:, 0] += .016 * H * w1; p.move[:, 1] += .009 * H * loopwave(n, 1, .25); p.move[:, 2] += .004 * H * loopwave(n, 2, .1); p.turn('pelvis', y=1.8 * w1, z=3 * loopwave(n, 1, .3)); p.spine(y=-4.2 * w2, x=3 + 1.6 * loopwave(n, 2), z=-3.5 * loopwave(n, 1, .2))
    k = curve(n, [(0, 0), (1.3, 0), (2.5, 1), (3.55, 1.04), (3.66, .82), (4.75, 0), (5, 0)]); q = spring(k, 1.2, .5); tiptoe(p); hang(p); fold(p, 3); look(p, 7 + 3 * q, 31 * q + 1.5 * w2, 9 * q); lips(p, -5.5 + 2.5 * loopwave(n, 3) + 7 * k, 11, 1); done(p, 'idle')
def idle2():
    """The second pair comes loose, feels the air in front of it like the blind, and folds away again; the face parts to smell."""
    n = 151; p = calm(n); w1 = loopwave(n, 1); k = curve(n, [(0, 0), (.7, 0), (1.5, 1), (3.5, 1), (3.95, 0), (5, 0)]); p.move[:, 0] += .010 * H * w1; p.move[:, 1] += -.012 * H * k; p.turn('pelvis', y=1.2 * w1, x=2 * k); p.spine(x=3 + 9 * k, y=-2.4 * loopwave(n, 1, -.1), z=8 * loopwave(n, 2) * k); tiptoe(p, TIP + 5 * k); hang(p, 21, back=.12 * k)
    for i, s in enumerate('lr'):
        o = .16 * i; f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)]); path = curve(n, vec((0, f), (.75 + o, f), (1.15 + o, (.30, -.62, .20)), (1.6 + o, (.22, -.93, .06)), (2.0 + o, (.48, -.80, .28)), (2.45 + o, (.02, -.95, -.10)), (2.9 + o, (.40, -.86, .22)), (3.3 + o * .5, (.16, -.92, .02)), (3.75 + o * .4, f), (5, f))); pk = np.sin(np.arange(n) * 1.4 + i) * k * .025
        lower(p, s, path + np.stack([pk, 0 * pk, -pk], 1), curve(n, vec((0, FPOLE), (1.1, (1, .5, -.4)), (3.4, (1, .4, -.5)), (3.8, FPOLE), (5, FPOLE))), twist=FTW * (1 - k) + 10 * np.sin(np.arange(n) * .7 + 2 * i) * k)
    look(p, 5 - 9 * k, 6 * loopwave(n, 1, .4) - 11 * k * loopwave(n, 2, .2), 13 * k * loopwave(n, 2, -.05)); lips(p, -5.5 + 2 * loopwave(n, 3) + 18 * k, 31, 1 + 1.3 * k); done(p, 'idle2')

# ---- moving: feet drawn along the ground at exactly the noted speed
def steps(p, v, T, duty, lift, off, pitch, toeoff, land=0., width=-.022, yaw=4., kn=(.12, -1, 0), phase=0.):
    """Both feet of a gait (m/s, seconds a stride, share of it on the ground, lift in heights). pitch: heel while it bears; toeoff: as it leaves; land: as it comes down."""
    n = p.n; cyc_ = (n - 1) / FPS / T; Lh = v * T * duty; info = {}
    for s in 'lr':
        u = (np.arange(n) / (n - 1) * cyc_ + (.5 if s == 'r' else 0) + phase) % 1; st = u < duty; a_ = u / duty; b = np.clip((u - duty) / (1 - duty), 0, 1); m = v * T * (1 - duty) * .8   # leaves and lands moving with the ground
        h00, h10, h01, h11 = 2 * b**3 - 3 * b**2 + 1, b**3 - 2 * b**2 + b, -2 * b**3 + 3 * b**2, b**3 - b**2; y = np.where(st, Lh * (a_ - .5), h00 * Lh / 2 + h10 * m - h01 * Lh / 2 + h11 * m); z = np.where(st, 0, lift * H * np.sin(np.pi * b**.8) ** 1.5); g = ease((a_ - .55) / .45)
        ang = np.where(st, land + (pitch - land) * ease(a_ / .25) + (toeoff - pitch) * g, toeoff + (land - toeoff) * ease(b / .85)); foot(p, s, np.stack([np.full(n, S[s] * width * H), y + off * H, z], 1), ang, S[s] * yaw, kn); info[s] = u
    return info
def walk():
    """The glide: small quick steps on its toes, everything above the hips as still as a hung coat."""
    T, c = .5, 4; n = int(round(T * c * FPS)) + 1; v = 1.5; p = calm(n); p.move[:, 2] -= .012 * H; w = loopwave(n, c, .1); p.move[:, 0] += .005 * H * w; p.turn('pelvis', z=5 * loopwave(n, c, .3), y=1.5 * w, x=3); p.spine(z=-5 * loopwave(n, c, .3), y=-1.5 * w - 3 * loopwave(n, 1), x=2); steps(p, v, T, .62, .017, .012, TIP - 6, TIP + 14, TIP - 10)
    hang(p, 41, (.8, .25), True, .34, .02, 1.); fold(p, 43, .8); t = twitch(n, [1.15], 9)[:n]; look(p, 5, 4 * loopwave(n, 1, .2) + t, 0); lips(p, -5 + 3 * loopwave(n, 2), 45); done(p, 'walk', v)
def walk2():
    """Bent low, long slow steps, four hands reading the dark in front of it."""
    T, c = 1.1, 2; n = int(round(T * c * FPS)) + 1; v = 1.2; p = r.still(n); w = loopwave(n, c, .02); p.move[:, 2] -= .115 * H + .012 * H * loopwave(n, 2 * c, .2); p.move[:, 1] += .06 * H; p.move[:, 0] += .018 * H * w; p.turn('pelvis', x=24, z=9 * loopwave(n, c, .28), y=4 * w); p.spine(x=33 + 3 * loopwave(n, 2 * c, .1), z=-11 * loopwave(n, c, .28), y=-6 * w)
    steps(p, v, T, .60, .045, -.01, 8, 44, 14, -.008, 8, (.35, -1, 0))
    for i, s in enumerate('lr'):
        f = i * .5; a1 = loopwave(n, c, f + .1); a2 = loopwave(n, 1, f * .5); a3 = loopwave(n, 2 * c, f + .3)
        upper(p, s, np.stack([.38 + .16 * a2, -.70 - .20 * a1, -.42 + .16 * loopwave(n, c, f + .32)], 1), (1, .7, .55), 0., (1.7, .4), True, np.stack([-28 + 16 * loopwave(n, c, f + .5), 6 * a3, 12 * a2], 1)); lower(p, s, np.stack([.20 + .22 * loopwave(n, c, f + .4), -.88 + .08 * a3, -.20 - .22 * loopwave(n, c, f + .62)], 1), (1, .3, .2), 0., (2., .4), True, 14 * a3)
    look(p, 14, 9 * loopwave(n, 1, .1), 15 * loopwave(n, 1, .3), 1., .5); lips(p, 1 + 6 * loopwave(n, 3), 55, 1.6); done(p, 'walk2', v)
def run():
    T, c = .6, 2; n = int(round(T * c * FPS)) + 1; v = 3.; p = calm(n); b = loopwave(n, 2 * c, .15); w = loopwave(n, c, .1); p.move[:, 2] -= .034 * H - .004 * H * b; p.move[:, 0] += .006 * H * w; p.turn('pelvis', x=11, z=8 * loopwave(n, c, .3), y=2 * w); p.spine(x=8, z=-8 * loopwave(n, c, .3), y=-2 * w); steps(p, v, T, .42, .035, .02, TIP - 12, TIP + 26, TIP - 18, -.02)
    for i, s in enumerate('lr'):
        f = i * .5; upper(p, s, np.stack([.26 + .04 * loopwave(n, c, f), .52 + .10 * loopwave(n, c, f + .2), -.78 + .05 * loopwave(n, 2 * c, f + .2)], 1), (.6, .5, .9), 0., (1.5, .25), True, (18 + 9 * loopwave(n, c, f + .45), 0, 0)); lower(p, s, np.stack([.06 + .05 * loopwave(n, c, f), -.66 + .05 * loopwave(n, 2 * c, f), .02 + .10 * loopwave(n, c, f + .3)], 1), (1, .4, -.5), 1., (2.2, .4), True, 0)
    look(p, 4, 2 * loopwave(n, 1), 0); lips(p, -2 + 4 * loopwave(n, 2 * c, .3), 65, 1.5); done(p, 'run', v)
def sprint():
    """The hunt: the head comes at you on a rail; behind it the long arms stream, in front the small ones are already reaching."""
    T, c = .5333, 2; n = int(round(T * c * FPS)) + 1; v = 5.1; p = calm(n); b = loopwave(n, 2 * c, .2); w = loopwave(n, c, .1); p.move[:, 2] -= .062 * H - .005 * H * b; p.turn('pelvis', x=24, z=11 * loopwave(n, c, .3), y=3 * w); p.spine(x=17 - 1.5 * b, z=-11 * loopwave(n, c, .3), y=-3 * w); steps(p, v, T, .34, .085, .035, 18, 62, 12, -.024, 4, (.15, -1, 0))
    for i, s in enumerate('lr'):
        f = i * .5; upper(p, s, np.stack([.40 + .07 * loopwave(n, c, f), .86 + .05 * loopwave(n, c, f + .15), -.16 + .13 * loopwave(n, c, f + .2)], 1), (.5, .1, 1), 0., (2.2, .22), True, np.stack([26 + 16 * loopwave(n, c, f + .5), 0 * b, 10 * loopwave(n, c, f + .6)], 1)); g = loopwave(n, 2 * c, f * .7 + .1); lower(p, s, np.stack([.10 + .05 * g, -.93 + .05 * loopwave(n, c, f), .16 + .10 * loopwave(n, c, f + .3)], 1), (1, .2, -.6), 0., (3., .4), True, 8 * g)
    look(p, 3, 1.5 * loopwave(n, 1), 0); lips(p, 13 + 5 * loopwave(n, 2 * c, .3), 75, 2.2); done(p, 'sprint', v)

# ---- striking: .5 s, over by 1.1
def attack():
    """Everything unfolds at once: the small pair shoots out and holds, the long pair comes down through what it holds."""
    n = 36; p = calm(n); T = [0, .24, .34, .5, .60, .78, 1.1]; g = lambda *v: curve(n, list(zip(T, v))); p.move[:, 2] += H * g(0, .035, .036, -.075, -.085, -.055, 0); p.move[:, 1] += H * g(0, .045, .048, -.13, -.145, -.09, 0); p.turn('pelvis', x=g(2, -7, -8, 21, 24, 14, 2), z=g(0, -7, -8, 6, 8, 3, 0)); p.spine(x=g(3, -21, -23, 25, 31, 17, 3), z=g(0, -7, -7, 7, 9, 3, 0))
    st = g(0, 0, 0, 1, 1, .55, 0); foot(p, 'l', np.stack([0 * st - .03 * H, -.17 * H * st - .008 * H, .02 * H * twitch(n, [.38], 1, .08).clip(0)], 1), TIP - (TIP - 3) * st, 4); foot(p, 'r', np.stack([0 * st + .03 * H, .05 * H * st + .018 * H, 0 * st], 1), TIP + 4 + 14 * st, -4)
    for i, s in enumerate('lr'):
        o = .03 * i; k = S[s]
        upper(p, s, curve(n, vec((0, (.17, .1, -.95)), (.10, (.45, .22, -.70)), (.22 + o, (.62, .16, .52)), (.34 + o * .5, (.34, .20, .86)), (.42, (.30, -.55, .72)), (.5 + o * .6, (.02, -.88, -.10)), (.60 + o, (-.06, -.62, -.62)), (.78, (.06, -.42, -.80)), (1.1, (.17, -.06, -.95)))), curve(n, vec((0, (.45, 1, 0)), (.2, (1, .3, .1)), (.36, (1, .2, -.1)), (.5, (1, .5, .4)), (.7, (.8, .8, .3)), (1.1, (.45, 1, 0)))), 0., wrist=curve(n, vec((0, (-8, 0, 0)), (.25, (30, 0, 0)), (.38, (38, 0, 0)), (.5, (-34, 0, 0)), (.62, (-46, 0, 0)), (1.1, (-8, 0, 0)))), twist=curve(n, [(0, HTW), (.2, 0), (.75, 0), (1.1, HTW)]))
        f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)]); lower(p, s, curve(n, vec((0, f), (.09, f), (.19, (.66, -.55, .30)), (.30, (.70, -.62, .34)), (.41 + o * .5, (.24, -.97, .10)), (.5, (.10, -.86, -.02)), (.62, (.02, -.60, -.06)), (.80, (.06, -.55, .02)), (1.05, f), (1.2, f))), curve(n, vec((0, FPOLE), (.19, (1, .5, -.2)), (.45, (1, .3, -.3)), (.8, (1, .3, -.6)), (1.1, FPOLE))), curve(n, [(0, 1), (.15, .4), (.6, .4), (1.0, 1)]), twist=curve(n, [(0, FTW), (.2, 0), (.8, 0), (1.05, FTW)]))
    look(p, g(5, -14, -16, 10, 14, 8, 5), g(0, 0, 0, -5, 8, -6, 0), 0, 1); lips(p, curve(n, [(0, 0), (.2, 24), (.34, 30), (.47, 33), (.55, 4), (.64, 20), (.8, 2), (1.1, -8)]), 85, 2); done(p, 'attack')
def attack2():
    """It leans away, opens like a flower, and shuts on you: the face first, four arms round behind you."""
    n = 36; p = calm(n); T = [0, .22, .33, .5, .58, .80, 1.1]; g = lambda *v: curve(n, list(zip(T, v))); p.move[:, 2] += H * g(0, .02, .022, -.062, -.070, -.045, 0); p.move[:, 1] += H * g(0, .06, .065, -.15, -.165, -.09, 0); jerk = twitch(n, [.62, .74], [8, -7], .07); p.turn('pelvis', x=g(2, -10, -11, 25, 27, 16, 2)); p.spine(x=g(3, -27, -30, 27, 31, 19, 3), y=jerk, z=jerk * 1.4)
    st = g(0, 0, 0, 1, 1, .5, 0); foot(p, 'r', np.stack([0 * st + .03 * H, -.17 * H * st + .018 * H, .02 * H * twitch(n, [.38], 1, .08).clip(0)], 1), TIP - (TIP - 3) * st, -4); foot(p, 'l', np.stack([0 * st - .03 * H, .06 * H * st - .008 * H, 0 * st], 1), TIP + 16 * st, 4)
    for i, s in enumerate('lr'):
        o = .025 * (1 - i); upper(p, s, curve(n, vec((0, (.17, .1, -.95)), (.22, (.90, .16, -.05)), (.33, (.93, .22, .22)), (.42, (.84, -.50, .16)), (.5 + o, (.42, -.90, -.02)), (.58 + o, (-.02, -.95, -.10)), (.68, (-.10, -.80, -.22)), (.84, (-.02, -.55, -.60)), (1.1, (.17, -.06, -.95)))), curve(n, vec((0, (.45, 1, 0)), (.25, (.3, 1, -.2)), (.5, (1, .1, .35)), (.8, (1, .3, .4)), (1.1, (.45, 1, 0)))), 0., wrist=curve(n, vec((0, (-8, 0, 0)), (.28, (26, 0, 0)), (.5, (-14, 0, -26)), (.6, (-20, 0, -52)), (.8, (-24, 0, -20)), (1.1, (-8, 0, 0)))), twist=curve(n, [(0, HTW), (.2, 0), (.8, 0), (1.1, HTW)]))
        f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)]); lower(p, s, curve(n, vec((0, f), (.08, f), (.2, (.86, -.28, -.20)), (.33, (.90, -.25, -.10)), (.42, (.80, -.58, .05)), (.5, (.46, -.88, .12)), (.58, (.02, -.96, .10)), (.72, (-.08, -.80, .02)), (.86, (0, -.6, 0)), (1.06, f), (1.2, f))), curve(n, vec((0, FPOLE), (.2, (.3, 1, -.3)), (.5, (1, .2, .1)), (.8, (1, .3, -.4)), (1.1, FPOLE))), curve(n, [(0, 1), (.15, .4), (.7, .4), (1.0, 1)]), twist=curve(n, [(0, FTW), (.2, 0), (.8, 0), (1.05, FTW)]))
    look(p, g(5, -34, -38, -14, -4, 4, 5), 2.4 * jerk, 2.4 * jerk); lips(p, curve(n, [(0, 0), (.2, 30), (.42, 40), (.49, 38), (.545, -13), (.62, 8), (.70, -11), (.78, 6), (.9, -9), (1.1, -8)]), 95, 1.4); done(p, 'attack2')
def scream():
    n = 61; p = calm(n); k = curve(n, [(0, 0), (.26, -.32), (.46, 1.04), (.6, 1), (1.45, .97), (1.95, 0)]); on = np.clip(k * 1.6 - .5, 0, 1); sh = np.sin(np.arange(n) * 2.55) * on; p.move[:, 2] += H * (.030 * k + .002 * sh); p.move[:, 1] += -.018 * H * k; p.turn('pelvis', x=-7 * k); p.spine(x=3 - 25 * k + .9 * sh, y=4 * noise(n, 4, 1, 1, 3) * on); tiptoe(p, TIP + 9 * k)
    for i, s in enumerate('lr'):
        t2 = np.sin(np.arange(n) * 2.2 + 2 * i) * on; f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)])
        upper(p, s, curve(n, vec((0, (.17, -.06, -.97)), (.26, (.05, -.40, -.84)), (.46 + .03 * i, (.88, .20, .02 - .10 * i)), (.70, (.90, .26, .22 + .10 * i)), (1.10, (.80, .34, .46 - .16 * i)), (1.50, (.86, .24, .16 + .10 * i)), (1.95, (.17, -.06, -.97)))) + np.stack([0 * t2, .012 * t2, .016 * t2], 1), curve(n, vec((0, (.45, 1, 0)), (.3, (.8, 1, 0)), (.46, (.2, .8, -.8)), (1.45, (.2, .8, -.8)), (1.95, (.45, 1, 0)))), 0., wrist=np.stack([curve(n, [(0, -8), (.3, -34), (.5, 34), (1.45, 28), (1.95, -8)]) + 5 * t2, 0 * t2, 0 * t2], 1), twist=curve(n, [(0, HTW), (.42, 0), (1.45, 0), (1.95, HTW)]))
        lower(p, s, curve(n, vec((0, f), (.30, f + np.array([0, .03, -.05])), (.42 + .04 * i, (.78, -.36, -.40)), (.65, (.86, -.34, -.18 - .14 * i)), (1.05, (.78, -.52, -.34 + .22 * i)), (1.4, (.84, -.34, -.24 - .16 * i)), (1.8, f), (2, f))) + np.stack([0 * t2, .02 * t2, -.02 * t2], 1), curve(n, vec((0, FPOLE), (.42, (.2, 1, -.2)), (1.4, (.2, 1, -.2)), (1.8, FPOLE))), curve(n, [(0, 1), (.42, .5), (1.4, .5), (1.8, 1)]), twist=curve(n, [(0, FTW), (.4, 0), (1.4, 0), (1.8, FTW)]))
    look(p, 5 + curve(n, [(0, 0), (.26, 20), (.48, -40), (.70, -35), (.98, 7), (1.42, 11), (1.95, 0)]) + 1.6 * sh, 7 * noise(n, 9, 1, 2, 5) * on, 6 * noise(n, 19, 1, 2, 5) * on); lips(p, curve(n, [(0, -8), (.26, -15), (.46, 42), (.7, 38), (1.45, 40), (1.7, -4), (1.95, -8)]) + 2.5 * sh, 105, 2); done(p, 'scream')

# ---- hurt, dying, coming
def hit():
    """Light on it: it hides the face it has not got behind all four arms and tears about on the spot. Loops."""
    n = 31; p = calm(n); a1, a2 = loopwave(n, 1), loopwave(n, 2, .1); tr_ = np.sin(2 * np.pi * 9 * np.arange(n) / (n - 1)); p.move[:, 2] += H * (-.085 + .022 * a2); p.move[:, 1] += H * (.045 + .012 * loopwave(n, 2, .4)); p.move[:, 0] += .022 * H * a1; p.turn('pelvis', z=15 * loopwave(n, 1, .15), y=6 * a1, x=4 + 5 * a2); p.spine(x=17 + 13 * loopwave(n, 2, .3) + 1.2 * tr_, z=26 * loopwave(n, 1, .27), y=-13 * loopwave(n, 1, .08)); 
    for s in 'lr': foot(p, s, np.stack([np.full(n, S[s] * .02 * H), .03 * H * np.where(s == 'l', -1, 1) + 0 * a1, np.zeros(n)], 1), 20 + 14 * loopwave(n, 1, .5 if s == 'r' else 0), S[s] * 10, (.5, -1, 0))
    look(p, 26 + 14 * loopwave(n, 2, .45), 22 * loopwave(n, 1, .3) + 2 * tr_, 30 * loopwave(n, 1, .4), 1.); D, Q = p.world(); face = p.at('Head', (hd['lip_l'] + hd['lip_r']) / 2 + np.array([0, -.055 * H, 0]), (D, Q)); DH = D['Head']
    for i, s in enumerate('lr'):
        f = i * .5; sh = Q['upperarm_' + s]; T = face + app(DH, np.stack([S[s] * (.018 + .012 * loopwave(n, 2, f)) * H, np.full(n, -.004 * H - .018 * H * i), (.008 + .040 * i + .022 * loopwave(n, 2, f + .2)) * H], 1)); upper(p, s, (T - sh) / ARM * np.array([S[s], 1, 1]), (1, .1, -.55), 0., wrist=np.stack([-26 + 12 * a2, 0 * a2, -16 + 0 * a2], 1)); lower(p, s, np.stack([.30 + .30 * loopwave(n, 2, f), -.72 + .14 * loopwave(n, 1, f), .28 + .42 * loopwave(n, 2, f + .25)], 1), (1, .3, -.4), .6, (3.5, .4), True, 24 * loopwave(n, 3, f))
    lips(p, 17 + 11 * loopwave(n, 3), 115, 3); done(p, 'hit')
def death():
    """Someone draws the bones out of it, crown to heel: the head drops, the arms go, the body runs down into itself and spreads."""
    n = 61; p = calm(n); T = [0, .16, .5, .82, 1.02, 1.2, 1.45, 2]; g = lambda *v: curve(n, list(zip(T, v))); low = .05 * H - hd['pelvis'][2]
    p.move[:, 2] = g(UP, UP + .012 * H, UP - .10 * H, -.36 * H, low + .02 * H, low, low, low); p.move[:, 1] += H * g(0, .015, .02, .06, .10, .10, .10, .10); p.move[:, 0] += H * g(0, 0, .015, .03, .02, .02, .02, .02); p.turn('pelvis', x=g(2, -4, 8, 26, 52, 80, 88, 87), z=g(0, 0, 8, 18, 22, 20, 20, 20), y=g(0, 0, 5, 9, 4, 0, 0, 0)); p.spine(x=g(3, -10, 30, 64, 62, 20, 1, 2), y=g(0, 0, -8, -16, -10, -5, -5, -5), z=g(0, 0, 6, 10, 10, 9, 8, 8))
    look(p, curve(n, [(0, 5), (.14, -16), (.36, 52), (.7, 62), (1.05, 70), (1.25, 80), (1.45, 75), (2, 77)]), curve(n, [(0, 0), (.35, 12), (.9, -22), (1.25, -20), (2, -22)]), curve(n, [(0, 0), (.9, 10), (1.25, 42), (1.45, 54), (2, 56)]), 1., .5)
    m = p.skin(('spine', 'pelvis', 'neck', 'Head', 'lip'))[..., 2].min(1); w = curve(n, [(0, 0), (1.0, 0), (1.25, 1), (2, 1)]); up = np.maximum(0, -m) * (1 - w) - m * w; p.move[:, 2] += np.convolve(np.pad(up, 1, mode='edge'), np.ones(3) / 3, 'valid')
    k = g(0, 0, .1, .5, .85, 1, 1, 1); thin = {s: r.V[r.own == 'foot_' + s] for s in 'lr'}
    for s in 'lr':
        o = 1 if s == 'l' else 0; pitch = TIP + (148 + 10 * o - TIP) * ease(k * 1.15 - .05); yaw = S[s] * (4 + (52 - 22 * o) * k); R_ = mul(rot('z', yaw), rot('x', pitch)); z = app(R_[:, None], (thin[s] - TOE[s])[None])[..., 2].min(1)   # the foot rolls over its toes and lies on its instep, touching all the way
        foot(p, s, np.stack([S[s] * H * (-.03 + (.24 + .05 * o) * k), H * (.30 - .10 * o) * k, -z], 1), pitch, yaw, np.stack([.12 + .7 * k, -np.ones(n), -.04 * k], 1))
    D, Q = p.world(); lay = {'l': (.52, -.76), 'r': (.95, .22)}; lay2 = {'l': (.95, .10), 'r': (.72, -.62)}   # where the hands end, on the ground
    for i, s in enumerate('lr'):
        sh = Q['upperarm_' + s]; k = np.array([S[s], 1, 1]); t0 = .05 * i; one = np.ones(n); end = np.stack([lay[s][0] * ARM * one, lay[s][1] * ARM * one, .016 * H - sh[:, 2]], 1); w = curve(n, [(0, 0), (.62 + t0, 0), (1.18 + t0, 1), (2, 1)])[:, None]; v = np.stack([.10 * ARM * one, -.05 * ARM * one, np.maximum(-.99 * ARM, .02 * H - sh[:, 2])], 1); tgt = (v * (1 - w) + end * w) / ARM
        tgt = spring(tgt, 2.6, .4); tgt[:, 2] = np.maximum(tgt[:, 2], (.016 * H - sh[:, 2]) / ARM); upper(p, s, tgt, curve(n, vec((0, (.45, 1, 0)), (.8, (1, .6, .3)), (1.2, (.4, .8, .35)), (2, (.4, .8, .3)))), 0., wrist=curve(n, vec((0, (-8, 0, 0)), (.8, (-10, 0, 0)), (1.2, (10, 0, 0)), (2, (14, 0, 0)))), twist=curve(n, [(0, HTW), (.9, 0), (2, 0)]))
        sh = Q['arm2_upper_' + s]; f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)]); a0 = app(frame_of(p, 1, 'spine_02'), f * k * ARM2) * k; en = np.stack([lay2[s][0] * ARM2 * one, lay2[s][1] * ARM2 * one, .014 * H - sh[:, 2]], 1); dn = np.stack([.12 * ARM2 * one, -.1 * ARM2 * one, np.maximum(-.95 * ARM2, .016 * H - sh[:, 2])], 1); w1 = curve(n, [(0, 0), (.2 + t0, 0), (.45 + t0, 1), (2, 1)])[:, None]; tgt = (a0 * (1 - w1) + dn * w1) * (1 - w) + en * w; tgt = spring(tgt / ARM2, 3, .4); tgt[:, 2] = np.maximum(tgt[:, 2], (.014 * H - sh[:, 2]) / ARM2); lower(p, s, tgt, curve(n, vec((0, FPOLE), (.5, (1, .5, 0)), (1.1, (.6, .8, .5)), (2, (.6, .8, .5)))), curve(n, [(0, 1), (.4, 0), (2, 0)]))
        rest_on(p, 'hand_' + s); rest_on(p, 'arm2_lower_' + s)
    lips(p, curve(n, [(0, -8), (.12, 26), (.5, 10), (1.0, 14), (1.2, 26), (1.5, 18), (2, 16)]), 125, 1.5)
    z = p.skin()[..., 2].min(1); up = np.maximum(0, -.003 - z); up = np.max([np.roll(up, k) * (1 - abs(k) / 4) for k in range(-3, 4)], 0); up[-4:] = up[-1]; p.move[:, 2] += up   # nothing sinks into the floor on the way down
    done(p, 'death')
def rise():
    """Out of its own shadow: claws, then arms as long as reeds, then the rest of it unfolding from between them, straight up."""
    n = 55; p = r.still(n); crouch = -HIP; P0 = -1.02 * H; T = [0, .22, .52, .80, 1.05, 1.32, 1.56, 1.8]; g = lambda *v: curve(n, list(zip(T, v))); calm_y = TOE['l'][1] * .45
    p.move[:, 2] = g(P0, P0 + .06 * H, -.70 * H, -.44 * H, -.29 * H, -.09 * H, UP + .008 * H, UP); p.move[:, 1] += calm_y + H * g(.02, .02, .02, .03, .045, .02, 0, 0); p.turn('pelvis', x=g(20, 20, 24, 34, 38, 16, -2, 2)); p.spine(x=g(60, 58, 52, 60, 62, 28, -3, 3), y=g(0, 4, -8, 7, -5, 3, 0, 0)); sink = np.minimum(0, p.move[:, 2] - (-.44 * H)); stand = curve(n, [(0, 0), (.80, 0), (1.05, .25), (1.6, 1), (1.8, 1)])
    for s in 'lr': foot(p, s, np.stack([S[s] * (.05 - .085 * stand) * H, (.018 if s == 'r' else -.008) * H + 0 * sink, np.minimum(0, sink * 1.0 - .10 * H * (sink < -1e-6) * np.clip(-sink / (.1 * H), 0, 1))], 1), 20 + (TIP - 20) * stand + (4 if s == 'r' else 0) * stand, S[s] * (18 - 14 * stand), np.stack([.75 - .63 * stand, -np.ones(n), .1 * (1 - stand)], 1))
    D, Q = p.world(); X = hd['upperarm_l'][0]
    for i, s in enumerate('lr'):
        o = .10 * i; k = np.array([S[s], 1, 1]); shx = Q['upperarm_' + s]
        W = curve(n, vec((0, (X * .7, -.05 * H, -.30 * H)), (.05 + o, (X * .7, -.05 * H, -.27 * H)), (.28 + o, (X * (.8 + .2 * i), -.06 * H, (.21 - .05 * i) * H)), (.42 + o, (X * 1.3, -.10 * H, .19 * H)), (.56 + o, (X * (1.9 + .4 * i), -.15 * H, .035 * H)), (1.12, (X * (1.9 + .4 * i), -.15 * H, .035 * H)))) * k; w = curve(n, [(0, 0), (1.05 + o * .5, 0), (1.55, 1), (1.8, 1)])[:, None]; H_ = shx + np.array(HANG) * k * ARM; upper(p, s, (W * (1 - w) + H_ * w - shx) / ARM * k, curve(n, vec((0, (1, .3, -.3)), (.5, (1, .8, .5)), (1.1, (1, .8, .7)), (1.5, (.45, 1, 0)), (1.8, (.45, 1, 0)))), 0., wrist=curve(n, vec((0, (20, 0, 0)), (.3 + o, (24, 0, 0)), (.54 + o, (-62, 0, 0)), (1.1, (-62, 0, 0)), (1.5, (10, 0, 0)), (1.8, (-8, 0, 0)))), twist=curve(n, [(0, 0), (1.1, 0), (1.6, HTW), (1.8, HTW)]))
        rest_on(p, 'hand_' + s, curve(n, [(0, 0), (.46 + o, 0), (.56 + o, 1), (1.8, 1)]))
        f = np.array([FOLD[0] + .06 * i, FOLD[1] - .055 * (i == 0), FOLD[2] + .05 * (i == 0)]); lower(p, s, curve(n, vec((0, f), (.45 + o, f), (.72 + o, (.75, -.55, .25)), (1.0, (.70, -.70, .10)), (1.2, (.62, -.60, .20)), (1.5 + o, f), (1.8, f))), curve(n, vec((0, FPOLE), (.7, (1, .5, -.2)), (1.2, (1, .5, -.3)), (1.5, FPOLE), (1.8, FPOLE))), 1., twist=curve(n, [(0, FTW), (.6, 0), (1.2, 0), (1.5, FTW), (1.8, FTW)]))
    look(p, curve(n, [(0, 60), (.6, 62), (.95, 66), (1.3, 40), (1.52, -9), (1.8, 5)]), curve(n, [(0, 0), (.9, -8), (1.3, 14), (1.5, 24), (1.63, -5), (1.8, 0)]), curve(n, [(0, 0), (1.2, 10), (1.8, 0)]), 1., .5); lips(p, curve(n, [(0, -16), (1.0, -16), (1.4, 6), (1.54, 27), (1.8, -8)]), 135, 1.2); z = p.skin()[0, :, 2].max(); print('[unlit] rise starts with its highest point at', z.round(3)); done(p, 'rise')

ALL = dict(idle=idle, idle2=idle2, walk=walk, walk2=walk2, run=run, sprint=sprint, attack=attack, attack2=attack2, hit=hit, death=death, rise=rise, scream=scream); ORDER = list(ALL)
if __name__ == '__main__':
    for k, f in ALL.items():
        if want(k): f()
    if len(a) > 2: finish(r, ORDER, a[2], [near] + ([lod] if lod is not near else []), 'unlit', 2.2, a[1])
    else:
        for x in list(bpy.data.actions):
            if x.name not in ORDER: bpy.data.actions.remove(x)
        bpy.ops.wm.save_as_mainfile(filepath=a[1])
