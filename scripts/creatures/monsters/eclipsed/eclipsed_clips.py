# blender -b --factory-startup -P eclipsed_clips.py -- <in: eclipsed_clips.blend> <out.blend> [out.glb] [only,these] : every move of the Eclipsed
# A procession of one. Level, slow, ceremonial; then terrible speed. All lengths are read off the rig. The game floats it .45 m up in idle2, attack and attack2.
import bpy, sys, os, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ.get('AI', '') + '/..']; from motion import *
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; lod = next((o for o in ms if o.name.endswith('_lod')), ms[0]); near = next(o for o in ms if o is not lod or len(ms) == 1)
ONLY = a[3].split(',') if len(a) > 3 else None
r = Rig(arm, lod); hd, tl = r.head, r.tail; S = {'l': 1, 'r': -1}; LEN = lambda x, y: float(np.linalg.norm(hd[y] - hd[x])); ARM = LEN('upperarm_l', 'lowerarm_l') + LEN('lowerarm_l', 'hand_l'); TH, SH = LEN('thigh_l', 'calf_l'), LEN('calf_l', 'foot_l'); HIP = hd['thigh_l'][2]; TOP = tl['Head'][2]
def want(n): return ONLY is None or n in ONLY
def ks(*k): return [(t, np.array(v, float)) for t, v in k]
def smooth(u): u = np.clip(u, 0, 1); return u * u * (3 - 2 * u)
# ---------------------------------------------------------------- hands: point the fingers along d with the palm facing n (world directions)
REST = {}
for s in 'lr':
    d = norm(tl['hand_' + s] - hd['hand_' + s]); n = np.array([0, .8, -.45]); n = norm(n - d * (n @ d)); REST[s] = np.stack([d, n, np.cross(d, n)], -1)
def hand(s, d, n):
    d = norm(np.asarray(d, float)); n = np.asarray(n, float); n = np.broadcast_to(n, d.shape) if n.ndim < d.ndim else n; d = np.broadcast_to(d, n.shape); n = norm(n - d * (n * d).sum(-1, keepdims=True)); return mul(np.stack([d, n, np.cross(d, n)], -1), REST[s].T)
def out(s, v):
    v = np.array(v, float); v[..., 0] *= S[s]; return v
def reach(p, s, path, pole, fing=None, palm=None, space='spine_03'):
    """Wrist along path [(t, (out, forward, up) from the shoulder, in arm lengths)], riding on the chest (or in the world, space None)."""
    q = out(s, curve(p.n, ks(*path))); q = np.stack([q[:, 0], -q[:, 1], q[:, 2]], 1) * ARM + hd['upperarm_' + s]; po = out(s, pole) if not isinstance(pole, list) else out(s, curve(p.n, ks(*pole))); po = po * [1, -1, 1]; D, Q = p.world()
    if space: q = Q[space] + app(D[space], q - hd[space]); po = app(D[space], np.broadcast_to(po, (p.n, 3)))
    t = None
    if fing is not None:
        f = (out(s, curve(p.n, ks(*fing))) if isinstance(fing, list) else np.repeat(out(s, fing)[None], p.n, 0)) * [1, -1, 1]; m = (out(s, curve(p.n, ks(*palm))) if isinstance(palm, list) else np.repeat(out(s, palm)[None], p.n, 0)) * [1, -1, 1]; f, m = (app(D[space], f), app(D[space], m)) if space else (f, m); t = hand(s, f, m)
    return p.arm(s, q, po, t)
def grip(p, l, r_=None):
    """Fingers: + closes them into the palm, - stretches them open."""
    for s, v in (('l', l), ('r', l if r_ is None else r_)): ax = REST[s][:, 2]; p.d['fingers_' + s] = about(ax, -np.broadcast_to(np.asarray(v, float), (p.n,)))
    return p
def about(ax, deg):
    d = np.radians(deg); k = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(d)[..., None, None] * k + (1 - np.cos(d))[..., None, None] * (k @ k)
def maw(p, deg): return p.set('jaw', x=np.maximum(deg, 0))
def halo(p, deg, tilt=0): p.d['halo'] = np.broadcast_to(mul(rot('x', tilt), rot('y', deg)), (p.n, 3, 3)).copy(); return p
def head(p, x=0, y=0, z=0, neck=.4): p.turn('neck_01', np.multiply(x, neck), np.multiply(y, neck), np.multiply(z, neck)); return p.turn('Head', np.multiply(x, 1 - neck), np.multiply(y, 1 - neck), np.multiply(z, 1 - neck))
# ---------------------------------------------------------------- cloth: each loose panel is a heavy stick on a hinge, pulled down, dragged by the air, stopped by the legs and the ground
LOOSE = {'skirt_f': (.62, .34, .55), 'skirt_b': (.55, .30, .45), 'skirt_l': (.60, .34, .55), 'skirt_r': (.60, .34, .55), 'sleeve_l': (.80, .20, .08), 'sleeve_r': (.76, .20, .08)}   # Hz, damping, how much it keeps its shape
def cloth(p, loop=False, speed=0.0, wind=0.0, seed=1, lift=None, stiff=None, start=None):
    n = p.n; D, H = p.world(); F = n - 1 if loop else n; dt = 1 / FPS / 8; leg = {}
    Dp, Hp = D['pelvis'], H['pelvis']
    for s in 'lr':
        k, f, h = [app(tr(Dp), H[b + s] - Hp) for b in ('calf_', 'foot_', 'thigh_')]; k0, f0, h0 = hd['calf_' + s], hd['foot_' + s], hd['thigh_' + s]; toe = app(tr(Dp), p.tip('foot_' + s, (D, H)) - Hp)
        pit = lambda v: np.degrees(np.arctan2(-v[..., 1], -v[..., 2])); yaw = lambda v: np.degrees(np.arctan2(v[..., 0] * S[s], -v[..., 2])); leg[s] = [(pit(k - h) - pit(k0 - h0)), np.minimum(pit(f - h) - pit(f0 - h0), pit(toe - h) - pit(tl['foot_' + s] - h0)), (yaw(k - h) - yaw(k0 - h0)), (yaw(f - h) - yaw(f0 - h0))]
    for b, (hz, dam, keep) in LOOSE.items():
        P = r.parent[b]; r0 = tl[b] - hd[b]; L = np.linalg.norm(r0); h = H[P] + app(D[P], hd[b] - hd[P]); c = app(D[P], r0); w = 2 * np.pi * hz; k_ = keep if stiff is None else stiff.get(b, keep) if isinstance(stiff, dict) else stiff
        sk = b.startswith('skirt'); up = app(D['pelvis'], np.array([0, 0, 1.0])); flat = np.clip(up[:, 2:3], 0, 1)   # lying down there is no "as it hung": it follows the body
        yaw_ = np.arctan2(D['pelvis'][:, 1, 0], D['pelvis'][:, 0, 0]); g = app(rot('z', np.degrees(yaw_)), r0) if sk else np.repeat(np.array([[0, 0, -L]]) * .97 + r0 * .03, n, 0); k_ = (1 - (1 - k_) * flat) if sk else np.full((n, 1), k_); e = norm(g * (1 - k_) + c * k_) * L; lies = smooth((.55 - up[:, 2:3]) / .5) if sk else 0; e = norm(e * (1 - lies) + norm(app(D['pelvis'], np.array([r0[0] * .5, r0[1] * .1, r0[2]])) + np.array([0, 0, -.32 * L])) * L * lies) * L if sk else e; low = {'skirt_f': .02, 'skirt_b': .08}.get(b, .05) if sk else .02; low = .02 + (low - .02) * (lies[:, 0] if sk else np.zeros(n))
        air = np.zeros((n, 3)); air[:, 1] = speed; rs = hash(b) % 97 if False else sum(map(ord, b)) + seed
        for i, (lo, hi) in enumerate(((1, 4), (1, 4), (2, 5))): air[:, i] += wind * murmur(F, rs * 3 + i, 1, lo, hi)[np.arange(n) % F] * (1.0, 1.0, .4)[i]
        if lift is not None: air[:, 2] += lift
        x = h[0] + (e[0] if start is None else app(D[P][0], app(start.d[b][-1], r0))); v = np.zeros(3); o = np.zeros((n, 3))
        for turn_ in range(4 if loop else 1):
            for i in range(F):
                j = i - 1 if i else (F - 1 if loop else 0)
                for q in range(8):
                    u = (q + 1) / 8; hh = h[j] + (h[i] - h[j]) * u; ee = e[j] + (e[i] - e[j]) * u; ac = w * w * (hh + ee - x) - 2 * dam * w * (v - air[i]); v = v + ac * dt; x = x + v * dt; d = x - hh; l = np.linalg.norm(d); d /= l; d = within(d, D[P][i], b) if sk else d; x = hh + d * L; v = v - d * (v @ d) * .9
                    if x[2] < low[i]: x[2] = low[i]; v[2] = max(v[2], 0); v *= .97
                o[i] = x - h[i]
        if loop: o[-1] = o[0]
        elif True: o[0] = o[0]
        u = app(tr(D[P]), norm(o))   # in the parent's own axes
        if sk:
            z0 = norm(r0)
            if b in ('skirt_f', 'skirt_b'):
                f = b == 'skirt_f'; A = np.degrees(np.arctan2(-u[:, 1], -u[:, 2])); A = np.where(A < -120, A + 360, A); a0 = np.degrees(np.arctan2(-z0[1], -z0[2])); lim = [leg[s][i] for s in 'lr' for i in (0, 1)]; lim = (np.max(lim, 0) * .97 + 3.5 if f else np.min(lim, 0) - 3.0) + a0; B = soft_max(A, lim, 4) if f else -soft_max(-A, -lim, 4); t = np.radians(B); m = np.hypot(u[:, 1], u[:, 2]); u = np.stack([u[:, 0], -np.sin(t) * m, -np.cos(t) * m], 1)
            else:
                s = b[-1]; A = np.degrees(np.arctan2(u[:, 0] * S[s], -u[:, 2])); a0 = np.degrees(np.arctan2(z0[0] * S[s], -z0[2])); lim = np.max(leg[s][2:], 0) * 1.0 + 2.5 + a0; t = np.radians(soft_max(A, lim, 4)); m = np.hypot(u[:, 0], u[:, 2]); u = np.stack([np.sin(t) * m * S[s], u[:, 1], -np.cos(t) * m], 1)
        p.d[b] = between(norm(r0), norm(u))
    return p
RANGE = {'skirt_f': (1, -1, -30, 72), 'skirt_b': (1, 1, -30, 72), 'skirt_l': (0, 1, -25, 60), 'skirt_r': (0, -1, -25, 60)}   # axis, which way is out, how far in and out a panel may swing from the body's own line
def within(d, D, b):
    ax, sg, lo, hi = RANGE[b]; u = D.T @ d; A = np.degrees(np.arctan2(u[ax] * sg, -u[2]))
    if lo <= A <= hi: return d
    t = np.radians(np.clip(A, lo, hi) if abs(A) < 160 else hi); m = np.hypot(u[ax], u[2]); u[ax], u[2] = np.sin(t) * m * sg, -np.cos(t) * m; return D @ u
def soft_max(a, b, k): d = a - b; return b + (d + np.sqrt(d * d + k * k)) / 2 - k / 2 * 0
def between(a, b):
    """Smallest turns taking direction a to each of b."""
    a = np.broadcast_to(a, b.shape); v = np.cross(a, b); c = (a * b).sum(-1); k = 1 / np.maximum(1 + c, 1e-3); K = np.zeros(b.shape[:-1] + (3, 3)); K[..., 0, 1], K[..., 0, 2], K[..., 1, 0], K[..., 1, 2], K[..., 2, 0], K[..., 2, 1] = -v[..., 2], v[..., 1], v[..., 2], -v[..., 0], -v[..., 1], v[..., 0]; return np.eye(3) + K + mul(K, K) * k[..., None, None]
# ---------------------------------------------------------------- the hover: everything it does in the game starts and ends in this
BLESS = dict(l=((.80, .20, .13), (.75, .42, .40), (.15, .55, -.85)), r=((.80, .22, .20), (.70, .50, .55), (.1, .75, -.55)))   # wrist, fingers, palm : (out, forward, up)
POLE = (.35, -.75, -.75)
def hover(n, live=1.0, dip=0.0):
    """Arms wide in blessing, crater turned down on whoever stands below, feet hanging."""
    p = r.still(n); m = n - 1; w = lambda c, ph=0.0: np.append(wave(m, c, ph), wave(m, c, ph)[0]) if live else np.zeros(n)
    p.move[:, 1] -= .02 * TOP; p.move[:, 2] += .010 * TOP * w(1, .1) * live; p.move[:, 0] += .012 * TOP * w(1, .35) * live; p.turn('pelvis', x=7 + 1.4 * w(1, .2), y=1.5 * w(1), z=2 * w(1, .3)); p.spine(x=-9 + 2.6 * w(2) * live, y=-1.5 * w(1, -.05), z=-1.5 * w(1, .25)); head(p, x=20 - 2 * w(2, -.1), y=3.5 * w(1, .1), z=3 * w(1, .55))
    for s in 'lr':
        c = .0 if s == 'l' else .37; p.turn('clavicle_' + s, y=-S[s] * (5 + 2.0 * w(2, -.06)), first=True); W, f, q = [np.array(v) for v in BLESS[s]]; k = np.stack([.012 * w(1, c), .02 * w(2, c), .035 * w(1, c + .2)], 1); q_ = out(s, W + k); q_ = np.stack([q_[:, 0], -q_[:, 1], q_[:, 2]], 1) * ARM + hd['upperarm_' + s]; D, Q = p.world(); q_ = Q['spine_03'] + app(D['spine_03'], q_ - hd['spine_03']); fl = np.repeat(f[None], n, 0); fl[:, 2] += .16 * w(1, c + .05); p.arm(s, q_, app(D['spine_03'], out(s, POLE) * [1, -1, 1]), hand(s, out(s, fl) * [1, -1, 1], out(s, q) * [1, -1, 1]))
    for s in 'lr':
        c = .1 if s == 'l' else .6; ph = {'l': 1, 'r': 0}[s]; p.turn('thigh_' + s, x=9 - 6 * ph + 2.5 * w(1, c), y=-S[s] * 1.0, first=True); p.turn('calf_' + s, x=15 + 10 * ph + 3 * w(1, c - .1), first=True); p.turn('foot_' + s, x=50 + 4 * w(1, c - .2), first=True)
    grip(p, 6 + 10 * w(2, .1), 2 + 11 * w(2, .45)); maw(p, 7 + 5 * w(2, -.05)); return p
def clear(p, z=0.0):
    """Raise the whole clip so that nothing goes under the ground."""
    p.move[:, 2] += z - p.skin()[..., 2].min(); return p
HOV = None
def base(n):
    """The hover's first frame, held."""
    p = r.still(n)
    for b in p.d: p.d[b] = np.repeat(HOV.d[b][:1], n, 0)
    p.move = np.repeat(HOV.move[:1], n, 0); return p
def ends(p, k0=3, k1=6):
    """First and last frame exactly the hover's first."""
    n = p.n; w = np.maximum(smooth(1 - np.arange(n) / k0), smooth(1 - (n - 1 - np.arange(n)) / k1)); return p.mix(base(n), w)
def idle2():
    n = 181; p = hover(n); m = n - 1; t = twitch(n, [3.35, 3.55], [7, -5]); head(p, y=curve(n, [(0, 0), (1.2, 0), (2.6, 11), (3.3, 12), (3.42, -5), (4.4, -6), (6, 0)]) + t * .5, z=t * .4, x=t * .3); maw(p, 7 + 5 * np.append(wave(m, 2, -.05), wave(m, 2, -.05)[0]) + curve(n, [(0, 0), (3.2, 0), (3.45, 14), (4.2, 4), (5, 0), (6, 0)])); halo(p, np.linspace(0, 360, n)); cloth(p, True, 1.15, .55, 3); p.close(5); clear(p); return p
HOV = idle2(); 
if want('idle2'): HOV.copy().write('idle2')
# ---------------------------------------------------------------- the blows: hit at .70 s of 1.6
def hammer():
    """Both arms rise over the halo and stay there. Then all of it comes down."""
    n = 49; p = base(n); T = [0, .34, .56, .70, .86, 1.6]; zz = lambda *v: curve(n, list(zip(T, v))); sh = np.where((np.arange(n) / FPS > .34) & (np.arange(n) / FPS < .58), np.sin(np.arange(n) * 2.4), 0)
    p.move += np.stack([0 * sh, -TOP * zz(0, -.045, -.055, .10, .11, 0), TOP * zz(0, .055, .07, -.075, -.085, 0)], 1); p.turn('pelvis', x=zz(0, -13, -16, 20, 24, 0), first=True); p.spine(x=zz(0, -20, -25, 42, 48, 0) + .5 * sh); head(p, x=curve(n, [(0, 0), (.34, -18), (.56, -22), (.70, -40), (.84, -46), (1.0, -40), (1.6, 0)]), y=curve(n, [(0, 0), (.4, 5), (.7, -3), (1.6, 0)]))
    for s in 'lr': p.turn('clavicle_' + s, y=-S[s] * zz(0, 18, 21, -4, -6, 0), first=True); p.turn('thigh_' + s, x=zz(0, 14, 20, -30 - 8 * (s == 'l'), -26, 0), first=True); p.turn('calf_' + s, x=zz(0, 16, 26, 26, 30, 0), first=True)
    b = {s: chest_of(p, s) for s in 'lr'}
    for s in 'lr':
        W, F_, P_ = b[s]; reach(p, s, [(0, W), (.17, (.72, .25, .62)), (.34, (.16, .10, .97)), (.56, (.12, -.02, .985)), (.635, (.10, .42, .88)), (.70, (.05, .86, .44)), (.77, (.02, .93, -.10)), (.86, (.0, .82, -.46)), (1.0, (.05, .80, -.46)), (1.28, (.55, .55, -.15)), (1.6, W)], [(0, (.35, -.75, -.75)), (.3, (.9, -.1, .3)), (.6, (.9, .3, .2)), (.75, (.75, -.2, -.4)), (1.6, (.35, -.75, -.75))],
            [(0, F_), (.34, (-.25, -.2, .95)), (.56, (-.2, -.55, .8)), (.64, (-.1, .1, .99)), (.71, (-.05, .95, .1)), (.80, (0, .7, -.7)), (.95, (0, .45, -.9)), (1.6, F_)], [(0, P_), (.34, (-.9, .35, 0)), (.56, (-.8, .55, .3)), (.72, (-.5, -.5, -.8)), (.95, (-.4, -.8, -.4)), (1.6, P_)])
    grip(p, zz(6, 34, 40, 14, 40, 6)); maw(p, curve(n, [(0, 7), (.3, 15), (.56, 22), (.68, 34), (.9, 26), (1.6, 7)]) + sh); halo(p, curve(n, [(0, 0), (.34, -20), (.56, -26), (.72, 120), (1.05, 330), (1.6, 360)])); cloth(p, False, 1.15, .3, 5); ends(p); p.write('attack')
def chest_of(p, s):
    """Where the hover has this wrist, its fingers and palm, in chest terms (out, forward, up)."""
    D, Q = HOV.world(); i = tr(D['spine_03'][0]); W = app(i, Q['hand_' + s][0] - Q['spine_03'][0]) + hd['spine_03'] - hd['upperarm_' + s]; M = mul(D['hand_' + s][0], REST[s]); f = lambda v: np.array([v[0] * S[s], -v[1], v[2]]); return f(W) / ARM, f(app(i, M[:, 0])), f(app(i, M[:, 1]))
def rake():
    """The right hand goes to where its brow was, opens wide, and rakes across everything."""
    n = 49; p = base(n); T = [0, .30, .56, .70, .84, 1.6]; zz = lambda *v: curve(n, list(zip(T, v)))
    p.move += np.stack([TOP * zz(0, -.01, -.035, .02, .035, 0), -TOP * zz(0, -.02, -.035, .11, .12, 0), TOP * zz(0, .02, .03, -.05, -.06, 0)], 1); p.turn('pelvis', x=zz(0, -4, -5, 13, 14, 0), z=zz(0, -10, -20, 14, 26, 0), first=True); p.spine(x=zz(0, -3, -8, 22, 22, 0), y=zz(0, 3, -12, 8, 14, 0), z=zz(0, -8, -34, 24, 42, 0)); head(p, x=zz(0, 14, -8, -8, -6, 0), z=zz(0, 4, 34, -10, -26, 0), y=zz(0, 10, 16, -8, -12, 0))
    p.turn('clavicle_r', y=zz(0, 6, 14, 2, -4, 0), z=zz(0, 0, 14, -14, -22, 0), first=True)
    for s in 'lr': k = 1 if s == 'r' else -1; p.turn('thigh_' + s, x=zz(0, 3, 4 * k, -6 * k, -5 * k, 0), first=True); p.turn('calf_' + s, x=zz(0, 6, 12, 8, 14, 0), first=True)
    W, F_, P_ = chest_of(p, 'r'); reach(p, 'r', [(0, W), (.26, (-.26, .50, .50)), (.34, (-.24, .48, .48)), (.46, (.62, .02, .60)), (.57, (.86, -.38, .32)), (.635, (.88, .30, .22)), (.70, (.28, .95, .02)), (.76, (-.55, .72, -.16)), (.86, (-.80, .34, -.34)), (1.05, (-.72, .36, -.38)), (1.3, (.1, .7, -.1)), (1.6, W)], [(0, (.35, -.75, -.75)), (.3, (.9, .1, -.6)), (.56, (.2, -.6, .5)), (.72, (.8, -.3, .3)), (.9, (.4, .6, .5)), (1.6, (.35, -.75, -.75))],
        [(0, F_), (.28, (-.35, -.35, .85)), (.38, (-.2, -.2, .95)), (.56, (.8, -.4, .45)), (.66, (.85, .5, .1)), (.74, (.1, 1, -.1)), (.86, (-.8, .5, -.35)), (1.05, (-.7, .5, -.5)), (1.6, F_)], [(0, P_), (.28, (.3, -.95, -.2)), (.56, (-.2, .9, .3)), (.66, (-.6, .7, .1)), (.74, (-1, .1, .1)), (.86, (-.6, -.8, 0)), (1.6, P_)])
    W, F_, P_ = chest_of(p, 'l'); reach(p, 'l', [(0, W), (.4, (.72, .42, -.15)), (.58, (.62, .52, .05)), (.74, (.80, -.35, .10)), (.95, (.78, -.42, .16)), (1.6, W)], POLE, [(0, F_), (.58, (.3, .8, .4)), (.8, (.9, -.2, .3)), (1.6, F_)], [(0, P_), (.58, (-.4, .4, -.8)), (.8, (.1, .5, -.85)), (1.6, P_)])
    grip(p, 6, curve(n, [(0, 2), (.28, 30), (.5, -14), (.66, 4), (.78, 30), (1.1, 36), (1.6, 2)])); maw(p, curve(n, [(0, 7), (.4, 4), (.6, 14), (.7, 32), (.95, 22), (1.6, 7)])); halo(p, curve(n, [(0, 0), (.3, 10), (.56, 46), (.72, -60), (1.1, -320), (1.6, -360)])); cloth(p, False, 1.15, .3, 6); ends(p); p.write('attack2')
def flinch():
    """Bent back, both hands to the crater: the light has found it (it plays round and round as it burns)."""
    n = 31; p = base(n); k = curve(n, [(0, 0), (.13, 1), (.30, .84), (.44, 1), (.62, .8), (1.0, 0)]); q = spring(k, 2.2, .3); sh = np.sin(np.arange(n) * 2.7) * k
    p.move += np.stack([.008 * TOP * sh, .05 * TOP * k, .012 * TOP * q], 1); p.turn('pelvis', x=-12 * k, first=True); p.spine(x=-30 * k + 1.5 * sh, y=7 * q, z=-9 * q); head(p, x=-20 * k + 3 * sh, y=-9 * q + 2 * sh, z=12 * q)
    for s in 'lr':
        W, F_, P_ = chest_of(p, s); x = .02 if s == 'l' else .0; reach(p, s, [(0, W), (.15, (-.16 + x, .50, .50)), (.30, (-.12 + x, .54, .44)), (.46, (-.18 + x, .49, .52)), (.62, (-.14 + x, .52, .47)), (1.0, W)], [(0, POLE), (.15, (.95, .1, -.5)), (.62, (.95, .1, -.5)), (1.0, POLE)], [(0, F_), (.15, (-.45, -.25, .8)), (.62, (-.45, -.25, .8)), (1.0, F_)], [(0, P_), (.15, (-.35, -.9, 0)), (.62, (-.35, -.9, 0)), (1.0, P_)]); p.turn('thigh_' + s, x=(-18 if s == 'l' else 10) * k, first=True); p.turn('calf_' + s, x=(26 if s == 'l' else 12) * k, first=True)
    grip(p, 6 + 34 * k + 6 * sh); maw(p, 7 + 24 * k + 3 * sh); halo(p, curve(n, [(0, 0), (.16, -32), (.34, 18), (.52, -20), (.72, 9), (1.0, 0)])); cloth(p, False, 1.15, .6, 7); ends(p, 2, 6); p.write('hit')
if want('attack'): hammer()
if want('attack2'): rake()
if want('hit'): flinch()
def scream():
    """Arms flung out, chest open, the crater to the sky, the ring racing round."""
    n = 76; p = base(n); k = curve(n, [(0, 0), (.38, -.42), (.52, -.40), (.72, 1), (1.85, .96), (2.5, 0)]); sh = np.where(np.arange(n) / FPS > .66, 1, 0) * np.where(np.arange(n) / FPS < 1.95, 1, 0) * np.sin(np.arange(n) * 2.6); up = np.maximum(k, 0)
    p.move += np.stack([.004 * TOP * sh, .045 * TOP * k, .05 * TOP * k], 1); p.turn('pelvis', x=-10 * k, first=True); p.spine(x=-34 * k + 1.0 * sh, y=3 * murmur(n, 4) * up); head(p, x=-40 * k + 2.2 * sh, y=7 * murmur(n, 9, low=3, high=7) * up)
    for s in 'lr':
        W, F_, P_ = chest_of(p, s); p.turn('clavicle_' + s, y=-S[s] * 10 * up, first=True); reach(p, s, [(0, W), (.42, (.30, .58, -.12)), (.72, (.93, -.12, .30)), (1.1, (.95, -.16, .34)), (1.85, (.94, -.12, .30)), (2.5, W)], [(0, POLE), (.42, (.8, -.2, -.6)), (.72, (.1, -.5, -.9)), (1.85, (.1, -.5, -.9)), (2.5, POLE)], [(0, F_), (.42, (-.2, .6, .6)), (.72, (.85, -.25, .55)), (1.85, (.85, -.25, .55)), (2.5, F_)], [(0, P_), (.42, (-.4, -.8, .2)), (.72, (-.35, .6, .75)), (1.85, (-.35, .6, .75)), (2.5, P_)])
        p.turn('thigh_' + s, x=(16 if s == 'l' else 6) * up, first=True); p.turn('calf_' + s, x=14 * up, first=True)
    grip(p, 6 - 26 * up + 34 * np.maximum(-k, 0) + 3 * sh); maw(p, 7 + 29 * up + 3 * sh); halo(p, curve(n, [(0, 0), (.42, -18), (.8, 60), (1.85, 680), (2.5, 720)])); cloth(p, False, .8, .5, 9, lift=.35 * up); ends(p, 3, 8); p.write('scream')
if want('scream'): scream()
# ---------------------------------------------------------------- on its feet
def low_arms(p, sway=0.0, lift=0.0, live=0.0):
    """The hands as they are in the picture: low, open, out in front, the claws hanging."""
    n = p.n
    for s in 'lr':
        w = hd['hand_' + s] - hd['upperarm_' + s]; W = np.array([w[0] * S[s], -w[1], w[2]]) / ARM; c = 0 if s == 'l' else .4; m = n - 1; k = lambda c_, ph: np.append(wave(m, c_, ph), wave(m, c_, ph)[0]); q = W + np.stack([.02 * live * k(1, c), .03 * live * k(1, c + .3) + (sway if s == 'l' else -sway), .025 * live * k(2, c) + lift], 1)
        q = np.stack([q[:, 0] * S[s], -q[:, 1], q[:, 2]], 1) * ARM + hd['upperarm_' + s]; D, Q = p.world(); q = Q['spine_03'] + app(D['spine_03'], q - hd['spine_03']); p.arm(s, q, app(D['spine_03'], np.array([.45 * S[s], .85, -.2])), mul(D['spine_03'], rot('x', -4 + 4 * live * k(1, c + .15))))
    return p
def idle():
    """Standing before you, hands open. It breathes through the hole. Its head goes over, slowly, further than a neck should."""
    n = 181; p = r.still(n); m = n - 1; w = lambda c, ph=0.0: np.append(wave(m, c, ph), wave(m, c, ph)[0]); tw = twitch(n, [3.72], 9); tip = curve(n, [(0, 0), (.9, 0), (3.6, 24), (3.75, 27), (4.9, 25), (5.15, -3), (5.5, 0), (6, 0)])
    p.move[:, 2] += -.012 * TOP + .003 * TOP * w(2, -.1); p.move[:, 0] += .008 * TOP * w(1); p.turn('pelvis', x=2, z=1.5 * w(1, .2)); p.spine(x=-2 + 2.6 * w(2)); head(p, x=9 - 2.2 * w(2, -.12), y=tip + tw, z=-tip * .25 + 2 * w(1, .3)); p.hold_feet()
    for s in 'lr': p.turn('clavicle_' + s, y=-S[s] * 2.2 * w(2, -.06), first=True)
    low_arms(p, live=1); grip(p, 4 + 9 * w(2, .1) + tw, 4 + 9 * w(1, .45) - tw); maw(p, 6 + 6 * w(2, -.05) + curve(n, [(0, 0), (3.0, 0), (4.6, 13), (5.2, 0), (6, 0)])); halo(p, 16 * w(1, .0)); cloth(p, True, 0, .22, 4); p.close(4); p.write('idle')
def calm(p, k, bones=('spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'pelvis')):
    """Take most of a borrowed body's sway out: it carries itself level."""
    for b in bones: p.d[b] = slerp(p.d[b], np.repeat(np.eye(3)[None], p.n, 0), np.full(p.n, k if b != 'pelvis' else k * .8))
    return p
def steps(p, pace):
    """lock_steps, asking for less and less of a planted foot until each foot has had its time on the ground."""
    for low in (.018, .03, .045, .06):
        q = p.copy(); z = [q.skin(('foot_' + s,))[:-1, :, 2].min(1) for s in 'lr']; g = [(a < low * TOP).sum() for a in z]
        if min(g) >= max(4, .3 * (p.n - 1)): break
    v = q.lock_steps(pace, low * TOP); p.d, p.move = q.d, q.move; return v
def clear(p):
    """Long toes: where a foot's claws would go through the ground the whole foot is carried a little higher."""
    for _ in range(2):
        D, Q = p.world()
        for s in 'lr':
            z = p.skin(('foot_' + s,))[..., 2].min(1); up = np.maximum(0, -z); m = p.n - 1; up[:m] = np.convolve(np.r_[up[m - 2 : m], up[:m], up[:2]], [.1, .2, .4, .2, .1], 'valid'); up[-1] = up[0]; p.leg(s, Q['foot_' + s] + up[:, None] * np.array([0, 0, 1.0]), D['foot_' + s], knee(D, Q, s))
def gait(name, src, pace, lean, arms, wind=.25, bob=.45, level=.8, nod=8):
    v0 = json.loads(r.arm['hollow'])['speeds'][src]; p = r.take(src, speed=pace / v0); n = p.n; m = n - 1; D, Q = p.world(); feet = {s: (Q['foot_' + s].copy(), D['foot_' + s].copy(), knee(D, Q, s)) for s in 'lr'}; w = lambda c, ph=0.0: np.append(wave(m, c, ph), wave(m, c, ph)[0])
    calm(p, level); z = p.move[:, 2]; p.move[:, 2] = z.mean() + (z - z.mean()) * bob - .01 * TOP; p.move[:, 0] *= .5; p.move[:, 1] = p.move[:, 1] * .4 - lean / 90 * .10 * TOP; p.turn('pelvis', x=lean * .45, first=True); p.spine(x=lean * .55); head(p, x=-lean * .8 + nod + 1.5 * w(2, .1), y=2.0 * w(1, .3))
    for s in 'lr': p.leg(s, *feet[s])
    v = steps(p, pace); clear(p); arms(p, w); halo(p, 12 * w(1, .1)); cloth(p, True, pace * .62, wind, len(name)); p.close(3); p.write(name, v); return p
import json
def procession(p, w): low_arms(p, sway=.05 * w(1, .1), live=.6); grip(p, 5 + 6 * w(2)); maw(p, 6 + 4 * w(2, .1))
def raised(p, w):
    for s in 'lr': c = 0 if s == 'l' else .5; reach(p, s, [(0, (.42, .46, .66))], (.8, .1, -.7), (.10, .25, .95), (-.45, .8, -.25)); p.turn('upperarm_' + s, x=3 * w(1, c), first=True); p.turn('hand_' + s, x=5 * w(1, c + .2))
    grip(p, 2 + 8 * w(1), 2 + 8 * w(1, .4)); maw(p, 12 + 6 * w(2, .1))
def grasp(high):
    def f(p, w):
        for s in 'lr': c = 0 if s == 'l' else .5; reach(p, s, [(0, (.10 + .12 * high, .86, .02 + .12 * high))], (.9, -.1, -.45), (-.08, .95, .28), (0, .30, -.95)); p.turn('upperarm_' + s, x=3.5 * w(1, c), y=2 * w(1, c), first=True); p.turn('hand_' + s, x=6 * w(1, c + .2))
        grip(p, -8 + 14 * w(1), -8 + 14 * w(1, .5)); maw(p, 16 + 10 * high + 4 * w(2, .1))
    return f
if want('idle'): idle()
if want('walk'): gait('walk', 'm_walk', 1.2, 2, procession, .2)
if want('walk2'): gait('walk2', 'm_walk2', 1.15, -3, raised, .2, nod=2)
if want('run'): gait('run', 'm_run', 3.3, 14, grasp(0), .4, .5, .75, 6)
if want('sprint'): gait('sprint', 'm_sprint', 4.4, 26, grasp(1), .6, .4, .75, 4)
# ---------------------------------------------------------------- down, and up again
FLAT = {}
def fall():
    """The strings are cut: straight down into its own robe, on its knees, one last look up, then forward on its face, arms out, like the prostrate."""
    n = 106; p = base(n); t = np.arange(n) / FPS; an = hd['foot_l']; body = r.V[[o.startswith(('spine', 'pelvis')) for o in r.own]]; kz = TH + .10; hz = HIP
    for b in ('thigh', 'calf', 'foot'):
        for s in 'lr': p.set(f'{b}_{s}')
    p.move[:] = 0; T = [0, .22, .78, .90, 1.75, 2.10, 2.42, 2.55, 3.5]; zz = lambda *v: curve(n, list(zip(T, v))); L = TH + SH
    y0 = -.10 * TOP; y2 = -.36 * TOP
    p.move[:, 1] = zz(0, .03 * TOP, y0 * .4, y0 * .5, y0 * .6, y0 * 1.6, y2, y2, y2); p.move[:, 2] = zz(0, .012 * TOP, kz - hz, kz - hz - .015 * TOP, kz - hz, kz * .80 - hz, .27 - hz, .25 - hz, .25 - hz)
    p.set('pelvis', x=zz(7, -5, 4, 8, -7, 34, 86, 88, 88)); 
    for b in ('spine_01', 'spine_02', 'spine_03'): p.set(b)
    p.spine(x=curve(n, [(0, -9), (.18, -26), (.72, 6), (.92, 34), (1.25, 24), (1.7, -20), (2.1, 2), (2.42, -12), (2.55, -5), (3.5, -6)]), y=curve(n, [(0, 0), (.9, 7), (1.7, -4), (2.42, 3), (3.5, 3)]), z=curve(n, [(0, 0), (1.7, 5), (2.5, -3), (3.5, -3)]))
    p.set('neck_01'); p.set('Head'); head(p, x=curve(n, [(0, 20), (.2, -22), (.74, 0), (.95, 42), (1.3, 34), (1.75, -44), (2.1, -30), (2.42, -46), (2.52, -30), (2.7, -36), (3.5, -34)]), y=curve(n, [(0, 0), (.95, 12), (1.75, -8), (2.5, 8), (3.5, 16)]), z=curve(n, [(0, 0), (1.75, 6), (2.6, -14), (3.5, -20)]))
    ft = curve(n, [(0, 0), (.3, 6), (.78, 74), (2.0, 82), (2.42, 62), (3.5, 60)])
    for s in 'lr':
        d = .10 * TOP * (.35 if s == 'l' else .15); x = hd['foot_' + s][0]; kneel = np.array([x * .95, SH * .97 + y0 * .5, .085]); lie = np.array([x * .9, y2 + L * .985 + d * .1, .10]); g = curve(n, ks((0, hd['foot_' + s]), (.25, hd['foot_' + s]), (.80, kneel), (1.75, kneel), (2.42, lie), (3.5, lie))); p.leg(s, g, rot('x', ft), (S[s] * .30, -1, -.15))
    free = r.still(n)   # arms: flung, dropped, opened, thrown wide, flat on the ground
    for s in 'lr':
        W, F_, P_ = chest_of(p, s); o = .05 * (s == 'l'); path = [(0, W), (.18, (.66, .30, .52)), (.62 + o, (.62, .18, .20)), (.90 + o, (.34, .36, -.80)), (1.2 + o, (.40, .30, -.82)), (1.72, (.78, .38, -.30)), (2.15, (.85, .10, .10)), (2.42, (.86, .02, .42)), (3.5, (.86, .02, .42))]
        reach(p, s, path, [(0, POLE), (.9, (.6, -.8, 0)), (1.72, (.3, -.8, -.6)), (2.42, (.2, -.9, .3)), (3.5, (.2, -.9, .3))], [(0, F_), (.62, (.7, .2, .6)), (.95, (.1, .5, -.85)), (1.72, (.7, .7, 0)), (2.42, (.85, .1, .5)), (3.5, (.85, .1, .5))], [(0, P_), (.95, (-.3, -.9, -.4)), (1.72, (-.2, .4, .9)), (2.2, (0, .95, 0)), (2.42, (0, .95, -.2)), (3.5, (0, .95, -.2))])
    p.move[:, 2] += lift_of(p, t, .72)
    D, Q = p.world(); lie = smooth((t - 2.15) / .32)
    for s in 'lr':
        c = Q['upperarm_' + s][-1]; w = c + np.array([S[s] * ARM * (.84 if s == 'l' else .95), -ARM * (.46 if s == 'l' else .14), 0]); w[2] = .065; dn = np.array([S[s] * .75, -.62 if s == 'l' else -.35, -.06]); q = p.copy(); q.arm(s, np.repeat(w[None], n, 0), (S[s] * .2, .8, .6), np.repeat(hand(s, dn, np.array([0, 0, -1.0]))[None], n, 0)); p.mix(q, lie, ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s])
    grip(p, curve(n, [(0, 6), (.2, -20), (.95, 34), (1.72, -8), (2.45, 6), (2.95, 4), (3.05, 26), (3.5, 20)]), curve(n, [(0, 2), (.2, -20), (.95, 30), (1.72, -4), (2.45, 10), (3.5, 16)])); maw(p, curve(n, [(0, 7), (.2, 32), (.9, 6), (1.75, 30), (2.4, 24), (2.55, 8), (3.5, 14)])); halo(p, curve(n, [(0, 0), (.22, -30), (.9, 14), (1.75, 40), (2.42, 48), (2.55, 60), (3.5, 58)]), curve(n, [(0, 0), (2.42, 0), (2.6, 9), (3.5, 8)]))
    cloth(p, False, 0, .1, 11, stiff=None); p.write('death'); return p
def lowest(p, *which):
    """How low the body's own bulk comes (a loose lapel or the sash, squashed under it, does not hold it up)."""
    m = np.array([o.startswith(which) for o in r.own]); k = p.skin(which)[..., 2]; k = k[:, ~((r.V[m][:, 1] < -.235) & (r.V[m][:, 2] > .6) & (r.V[m][:, 2] < 2.5))]; return np.percentile(k, .4, axis=1) if k.shape[1] else np.full(p.n, 9.0)
def rest_of(p, e):
    if os.environ.get('DBG'): print('[rest]', [(b, round(float(lowest(p, b)[-1]), 3)) for b in ('spine_01', 'spine_02', 'spine_03', 'neck', 'Head', 'jaw', 'foot', 'pelvis', 'thigh', 'calf')], 'e', float(e[-1]))
    """e 1: it lies, and its weight presses the empty cloth in front of it flat (that part goes under the floor); e 0: it kneels or stands on it."""
    return np.minimum(np.minimum(lowest(p, 'spine_02', 'spine_03', 'neck', 'Head', 'jaw'), lowest(p, 'foot') + .40 * e), lowest(p, 'pelvis', 'spine_01', 'thigh', 'calf') + .17 * e)
def lift_of(p, t, t0):
    """How far to raise each frame so that the body rests on the ground from t0 on (before it: only if it sinks)."""
    e = smooth((t - 1.9) / .5); z = rest_of(p, e); up = np.where(t > t0, -z, np.maximum(0, -z)); return np.convolve(np.pad(up, 3, mode='edge'), np.ones(7) / 7, 'valid')
def lifted():
    """Not getting up: taken up. The ring rights itself, the head follows it, then the rest is hauled off the floor by the neck, arms trailing."""
    n = 76; t = np.arange(n) / FPS; d = DEAD; p = r.still(n)
    for b in p.d: p.d[b] = np.repeat(d.d[b][-1:], n, 0)
    p.move = np.repeat(d.move[-1:], n, 0); D0, Q0 = p.world(); L = np.linalg.norm(tl['foot_l'] - hd['pelvis']) * .97; ang = curve(n, [(0, 88), (.22, 87), (.52, 58), (.68, 55), (.98, 22), (1.12, 20), (1.48, -9), (1.75, -6), (2.5, 7)]); go = smooth(t / .5)
    z = np.maximum(d.move[-1, 2] + hd['pelvis'][2], L * np.cos(np.radians(ang)) * (1 - 0) + 0) ; z = d.move[-1, 2] + hd['pelvis'][2] + (z - d.move[-1, 2] - hd['pelvis'][2]) * smooth(t / .3); p.move[:, 2] = z - hd['pelvis'][2]; p.move[:, 1] = curve(n, [(0, d.move[-1, 1]), (.25, d.move[-1, 1]), (1.0, d.move[-1, 1] * .45), (1.55, .02 * TOP), (2.5, HOV.move[0, 1])]); p.move[:, 2] += curve(n, [(0, 0), (1.3, 0), (1.62, .055 * TOP), (2.5, HOV.move[0, 2])])
    p.set('pelvis', x=ang); 
    for b in ('spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'): p.set(b)
    sp = [(0, -6), (.25, -22), (.55, -34), (.98, -30), (1.3, -14), (1.48, 4), (1.75, 6), (2.5, -9)]; p.spine(x=curve(n, sp), y=curve(n, [(0, 3), (.6, -5), (1.2, 4), (2.5, 0)]), z=curve(n, [(0, -3), (.6, 6), (1.3, -5), (2.5, 0)])); head(p, x=curve(n, [(0, -34), (.18, -58), (.6, -52), (1.0, -34), (1.40, 34), (1.78, 38), (1.92, -10), (2.1, 16), (2.5, 20)]), y=curve(n, [(0, 16), (.2, 4), (1.0, -10), (1.7, 16), (1.92, -6), (2.5, 0)]), z=curve(n, [(0, -20), (.2, 0), (1.7, 8), (2.5, 0)]))
    for s in 'lr':   # legs: straight behind it, toes dragging, then hanging
        o = .05 if s == 'l' else 0
        for b in ('thigh_', 'calf_', 'foot_'): p.d[b + s] = np.repeat(d.d[b + s][-1:], n, 0)
        hang = r.still(n); [hang.d.__setitem__(b + s, np.repeat(HOV.d[b + s][:1], n, 0)) for b in ('thigh_', 'calf_', 'foot_')]; p.mix(hang, smooth((t - .25 - o) / 1.0), ['thigh_' + s, 'calf_' + s, 'foot_' + s])
    D, Q = p.world(); e = smooth((t - 1.70) / .72); limp = smooth(t / .42)
    for s in 'lr':
        sh = Q['upperarm_' + s]; w = sh + np.array([S[s] * .10 * ARM, .10 * ARM, -.975 * ARM]); w = np.stack([spring(w[:, i], 1.5, .24) for i in range(3)], 1); w[:, 2] = np.maximum(w[:, 2], .06 + .34 * limp); w = Q0['hand_' + s][:1] * (1 - limp[:, None]) + w * limp[:, None]; W, F_, P_ = chest_of(p, s); H_ = app(D['spine_03'], (out(s, W) * [1, -1, 1]) * ARM + hd['upperarm_' + s] - hd['spine_03']) + Q['spine_03']; w = w * (1 - e[:, None]) + H_ * e[:, None]; w[:, 2] += .10 * np.sin(np.pi * e)
        po = np.array([S[s] * .25, .9, .35]) * (1 - e[:, None]) + app(D['spine_03'], out(s, POLE) * [1, -1, 1]) * e[:, None]; dead = np.repeat(D0['hand_' + s][:1], n, 0); hg = np.repeat(hand(s, np.array([S[s] * .1, .12, -1.0]), np.array([-S[s] * .6, .6, 0]))[None], n, 0); f = slerp(slerp(dead, hg, limp), mul(D['spine_03'], tr(HOV.world()[0]['spine_03'][0]), HOV.world()[0]['hand_' + s][0]), e); p.arm(s, w, po, f)
        c = 'clavicle_' + s; p.d[c] = slerp(np.repeat(d.d[c][-1:], n, 0), np.repeat(HOV.d[c][:1], n, 0), e)
    grip(p, curve(n, [(0, 20), (.4, 12), (1.7, 16), (1.95, -18), (2.5, 6)]), curve(n, [(0, 16), (.4, 14), (1.7, 18), (1.95, -18), (2.5, 2)])); maw(p, curve(n, [(0, 14), (.25, 26), (1.3, 5), (1.8, 5), (1.95, 32), (2.5, 7)])); halo(p, curve(n, [(0, 58), (.14, 58), (.36, 20), (1.6, 0), (2.5, 0)]), curve(n, [(0, 8), (.16, -20), (.5, -16), (1.3, -10), (1.7, 0), (2.5, 0)]))
    z = rest_of(p, smooth(1 - (t - .3) / .7)); up = np.maximum(0, -z); p.move[:, 2] += np.convolve(np.pad(up, 2, mode='edge'), np.ones(5) / 5, 'valid') * smooth(t / .1)
    cloth(p, False, 0, .2, 12, start=d); w = smooth(1 - np.arange(n) / 4); still = r.still(n); [still.d.__setitem__(b, np.repeat(d.d[b][-1:], n, 0)) for b in d.d]; still.move = np.repeat(d.move[-1:], n, 0); p.mix(still, w); w = smooth(1 - (n - 1 - np.arange(n)) / 9); p.mix(base(n), w); p.write('rise')
if want('death') or want('rise'): DEAD = fall()
if want('rise'): lifted()
ORDER = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
if len(a) > 2 and a[2]: finish(r, ORDER, a[2], [near] + ([lod] if lod is not near else []), 'eclipsed', 3.5, a[1])
else:
    for x in list(bpy.data.actions):
        if x.name not in ORDER: bpy.data.actions.remove(x)
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
