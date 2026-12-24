# blender -b --factory-startup -P drowned_clips.py -- <far.blend> <out.blend> <out.glb> [clip,clip]
# The Drowned: a body bound standing in a wide squat, thrown on its belly and carried on bent-back limbs like a spider.
# Every clip is keyed here: hands and feet are planted by IK and slide back at exactly the clip's speed; the head stays level.
import bpy, sys, os, json, math, numpy as np
A = os.environ['AI']; sys.path[:0] = [os.path.expanduser('~/lib/motion-kit'), os.path.dirname(os.path.abspath(__file__)), A, os.path.dirname(A)]
import motion as M
from motion import rot, eul, mul, tr, norm, app, curve, murmur, twitch, spring, slerp, wave
a = sys.argv[sys.argv.index('--') + 1 :]; only = set(a[3].split(',')) if len(a) > 3 else None
bpy.ops.wm.open_mainfile(filepath=a[0]); bpy.context.scene.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; near = [m for m in ms if not m.name.endswith('_lod')] or ms
far = [m for m in ms if m.name.endswith('_lod')] or near; r = M.Rig(arm, far[0]); H0 = r.head; has = lambda b: b in r.parent
CFG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'drowned_cfg.json')))
SGN = {'l': 1, 'r': -1}; Z = np.array([0, 0, 1.0]); X = np.array([1.0, 0, 0]); Y = np.array([0, 1.0, 0])
TW = {'upperarm': 'upperarm_tw', 'thigh': 'thigh_tw'}
def frame(x, q): x = norm(x); q = norm(q - x * (q * x).sum(-1, keepdims=True)); return np.stack([x, q, np.cross(x, q)], -1)
def about(u, ang):
    """Rotation by angles (radians, [n]) about unit axes [n,3]."""
    c, s = np.cos(ang)[:, None, None], np.sin(ang)[:, None, None]; K = np.zeros((len(u), 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 2] = -u[:, 2], u[:, 1], -u[:, 0]; K -= tr(K); return np.eye(3) * c + s * K + (1 - c) * u[:, :, None] * u[:, None, :]
REF = {}
for s in 'lr':
    for up, lo, end in (('upperarm', 'lowerarm', 'hand'), ('thigh', 'calf', 'foot')):
        A0, B0, C0 = (H0[k + '_' + s] for k in (up, lo, end)); e = norm(C0 - A0); p = (B0 - A0) - e * ((B0 - A0) @ e); dflt = np.array(CFG['ref'][up]) * [SGN[s], 1, 1]
        # the way the joint bends in the bind pose, or the anatomical guess when it is nearly straight there
        REF[up + '_' + s] = norm(p) if CFG.get('use_bend', {}).get(up, True) and np.linalg.norm(p) > .035 * np.linalg.norm(C0 - A0) else norm(dflt)
def limb(P, kind, s, target, pole, turn, share=.45):
    """A two-bone limb to its target, the middle joint towards pole, the hand or foot turned to `turn`. The roll along the upper
    bone is shared with its twist bone, so the skin at hip and shoulder winds up half as much."""
    up, lo, end = ('upperarm', 'lowerarm', 'hand') if kind == 'arm' else ('thigh', 'calf', 'foot'); tw = TW[up] + '_' + s; up += '_' + s; lo += '_' + s; end += '_' + s
    D, H = P.world(); A_ = H[up]; Dp = D[r.parent[up]]; u0 = r.head[lo] - r.head[up]; w0 = r.head[end] - r.head[lo]; la, lb = np.linalg.norm(u0), np.linalg.norm(w0)
    T = np.broadcast_to(np.asarray(target, float), (P.n, 3)); d = T - A_; L = np.linalg.norm(d, axis=1); mx = (la + lb) * .995; soft = (la + lb) * .95; k = mx - soft
    L2 = np.where(L > soft, soft + k * (1 - np.exp(-(L - soft) / k)), L); L2 = np.maximum(L2, abs(la - lb) * 1.02 + 1e-5); e = norm(d); pole = np.broadcast_to(np.asarray(pole, float), (P.n, 3)); p = norm(pole - e * (pole * e).sum(1, keepdims=True))
    c = np.clip((la * la + L2 * L2 - lb * lb) / (2 * la * L2), -1, 1)[:, None]; u = e * c + p * np.sqrt(1 - c * c); w = norm(A_ + e * L2[:, None] - (A_ + u * la)); u0, w0 = norm(u0), norm(w0); ref = REF[up]
    # the bend's own side of each bone: straight limbs keep the pole
    Du = mul(frame(u, p), tr(frame(u0, ref))); Dw = mul(frame(w, p), tr(frame(w0, ref)))
    if has(tw):
        b0 = app(Dp, u0); ax = np.cross(b0, u); sn = np.linalg.norm(ax, axis=1); an = np.arctan2(sn, (b0 * u).sum(1)); base = mul(about(np.where(sn[:, None] > 1e-6, ax / np.maximum(sn, 1e-9)[:, None], X), an), Dp)
        q = mul(Du, tr(base)); fi = np.arctan2(((q[:, 2, 1] - q[:, 1, 2]) * u[:, 0] + (q[:, 0, 2] - q[:, 2, 0]) * u[:, 1] + (q[:, 1, 0] - q[:, 0, 1]) * u[:, 2]) / 2, (np.trace(q, axis1=1, axis2=2) - 1) / 2); fi = np.unwrap(fi)
        Dh = mul(about(u, fi * share), base); P.d[up] = mul(tr(Dp), Dh); P.d[tw] = mul(tr(Dh), Du)
    else: P.d[up] = mul(tr(Dp), Du)
    P.d[lo] = mul(tr(Du), Dw); P.d[end] = mul(tr(Dw), np.broadcast_to(turn, (P.n, 3, 3))); return P

# ---- how it stands: metres, over the ground, body facing -Y
C = CFG['stance']
def yaw(v): return rot('z', v)
HAND0 = {s: frame(norm(r.tail['hand_' + s] - H0['hand_' + s]), np.array(CFG['palm']) * [SGN[s], 1, 1]) for s in 'lr'}   # fingers, palm side in the bind pose
FOOT0 = {s: frame(norm((r.tail['foot_' + s] - H0['foot_' + s]) * [1, 1, 0]), -Z) for s in 'lr'}
def flat(kind, s, deg, pitch=0.0):
    """A hand or foot laid flat, its fingers or toes pointing `deg` outwards from straight ahead; pitch lifts the heel (+) or the tips (-)."""
    d = np.radians(np.asarray(deg, float)); n = np.broadcast(d, np.asarray(pitch, float)).shape; d = np.broadcast_to(d, n); pt = np.radians(np.broadcast_to(np.asarray(pitch, float), n))
    f = np.stack([np.sin(d) * SGN[s] * np.cos(pt), -np.cos(d) * np.cos(pt), -np.sin(pt)], -1); dn = np.broadcast_to(-Z, f.shape); return mul(frame(f, dn), tr((HAND0 if kind == 'arm' else FOOT0)[s]))
def ground_gap(P, kind, s):
    """How far the lowest skin of a hand or foot is from the floor, each frame."""
    return P.skin((('hand_' if kind == 'arm' else 'foot_') + s, 'ball_' + s) if kind == 'leg' else ('hand_' + s,))[..., 2].min(1)
class Beast:
    """One clip: channels for the body, then hands and feet (points on the floor, lifts, turns), then solve()."""
    def __init__(b, n, loop=False):
        b.n, b.loop = n, loop; b.P = r.still(n); o = np.zeros(n); b.x, b.y, b.z = o.copy(), o.copy(), o + C['hip']; b.pitch, b.roll, b.yaw = o + C['pitch'], o.copy(), o.copy()
        b.arch, b.side, b.wring = o + C['arch'], o.copy(), o.copy(); b.look = [o + C['look'], o.copy(), o.copy()]; b.neckup = o + C.get('neckup', 0); b.jaw = o + C['jaw']; b.level = o + 1
        b.at = {(k, s): np.repeat(np.array([[C[k][0] * SGN[s], C[k][1], 0.0]]), n, 0) for k in ('arm', 'leg') for s in 'lr'}; b.turn = {(k, s): o + C[k + '_turn'] for k in ('arm', 'leg') for s in 'lr'}; b.curl = {k: o.copy() for k in b.at}
        b.pole = {(k, s): np.repeat(np.array([np.array(C[k + '_pole']) * [SGN[s], 1, 1]], float), n, 0) for k in ('arm', 'leg') for s in 'lr'}; b.free = {k: o.copy() for k in b.at}; b.wild = {}
    def solve(b, passes=2):
        P = b.P; n = b.n; P.move = np.stack([b.x, b.y, b.z], 1) - r.head['pelvis'] * [1, 1, 1]; P.d['pelvis'] = mul(yaw(b.yaw), rot('x', b.pitch), rot('z', b.roll))
        for q, k in (('spine_01', .3), ('spine_02', .35), ('spine_03', .35)): P.d[q] = eul(b.arch * k, b.side * k, b.wring * k)
        # the head: held level and looking ahead whatever the back does; the neck shares the way there
        D, H = P.world(); chest = D['spine_03']; want = mul(rot('z', b.look[1]), rot('x', b.look[0]), rot('y', b.look[2])); base = slerp(np.repeat(chest[:1], n, 0), chest, b.level) if False else chest
        necks = [q for q in ('neck_01', 'neck_02') if has(q)]; prev = base; upn = rot('x', -b.neckup)
        for i, q in enumerate(necks): k = (i + 1) / (len(necks) + .35); cur = mul(slerp(base, want, np.full(n, k)), upn if i == 0 else np.eye(3)); P.d[q] = mul(tr(prev), cur); prev = cur
        P.d['Head'] = mul(tr(prev), want)
        if has('jaw'): P.d['jaw'] = rot('x', b.jaw)
        fix = {k: np.zeros(n) for k in b.at}
        for _ in range(passes + 1):
            for (k, s), t in b.at.items():
                P2 = t.copy(); P2[:, 2] += (C['wrist'] if k == 'arm' else C['ankle']) + fix[k, s]; T = flat(k, s, b.turn[k, s], b.curl[k, s])
                if (k, s) in b.wild: T = slerp(T, b.wild[k, s], b.free[k, s])
                limb(P, k, s, P2, b.pole[k, s], T)
            for (k, s), t in b.at.items(): gap = ground_gap(P, k, s) - t[:, 2]; fix[k, s] -= gap * (1 - b.free[k, s])
        return P
def gait(b, speed, cycle, duty, phase, lift, cycles=1, reach=None, vary=None):
    """Feet that stay where they are put while the ground goes by at `speed`; phase: when each limb lands, 0..1."""
    t = np.arange(b.n) / 30 / cycle; span = speed * cycle * duty
    for (k, s), at in b.at.items():
        u = (t - phase[k, s]); step = np.floor(u + 1e-9).astype(int); u = u - step; st = u < duty; w = np.clip((u - duty) / (1 - duty), 0, 1); v = np.zeros((cycles, 3)) if vary is None else vary[k, s]; v0, v1 = v[step % cycles], v[(step + 1) % cycles]
        y = np.where(st, -span / 2 + span * u / duty, 0); e = w * w * (3 - 2 * w); e = e * .8 + (1 - (1 - w) ** 3) * .2
        y = np.where(st, y, span / 2 - span * e); h = lift[k] * np.sin(np.pi * np.clip(w, 0, 1) ** .8) ** 1.2 * (1 + v1[:, 2]); mixv = np.where(st[:, None], v0, v0 * (1 - e[:, None]) + v1 * e[:, None])
        at[:, 1] += y + mixv[:, 1]; at[:, 0] += mixv[:, 0] * SGN[s] - np.where(st, 0, np.sin(np.pi * w) * -.04 * SGN[s]); at[:, 2] += np.where(st, 0, h); b.curl[k, s] = np.where(st, np.clip((u / duty - .75) * 4, 0, 1) * C.get('peel', 18), C.get('peel', 18) * (1 - w) - np.sin(np.pi * w) * 14)
    return b
T = lambda n: np.arange(n) / 30.0
CLIPS = {}
def clip(name, speed=0.0, loop=False):
    def d(f):
        CLIPS[name] = (f, speed, loop); return f
    return d
S0 = C.get('scale', 1.0)

@clip('idle', loop=True)
def idle():
    """Dead still, belly on the floor's breath; the head snaps over, listens, snaps back."""
    n = 121; b = Beast(n, True); b.z += .012 * wave(n, 2) + murmur(n, 3, .003); b.pitch += 1.5 * wave(n, 2, .1); b.side += murmur(n, 5, 1.2)
    b.look[2] += curve(n, [(0, 0), (1.1, 0), (1.2, 34), (2.45, 38), (2.53, -12), (2.7, -8), (3.4, -8), (3.5, 0)], True) + murmur(n, 1, 1.5); b.look[1] += curve(n, [(0, 0), (1.12, 0), (1.22, 14), (2.45, 16), (2.55, -18), (3.4, -16), (3.52, 0)], True)
    b.jaw += 5 * wave(n, 2, .3) + twitch(n, [1.18, 2.5, 3.46], 9); b.roll += twitch(n, [1.2, 2.52], 2.5)
    k = ('arm', 'r'); l = curve(n, [(0, 0), (1.7, 0), (1.78, .07), (1.9, .07), (1.98, 0)], True); b.at[k][:, 2] += l; b.curl[k] -= l * 300; return b
def crawl(n, cyc_n, speed, duty, ph, lift, low, sway, seed, jit):
    b = Beast(n, True); cycle = (n - 1) / 30 / cyc_n; rng = np.random.default_rng(seed); vary = {k: rng.uniform(-1, 1, (cyc_n, 3)) * [jit, jit * .8, .35] for k in b.at}; gait(b, speed, cycle, duty, ph, lift, cyc_n, vary=vary)
    # closing frame: the same step pattern, exactly one clip later
    t = np.arange(n) / (n - 1) * cyc_n * 2 * np.pi; b.z += low + sway[3] * np.cos(2 * t + .6); b.side += sway[0] * np.sin(t + .4); b.yaw += -sway[0] * .45 * np.sin(t + .4); b.roll += sway[1] * np.sin(t + 1.2); b.x += sway[2] * np.sin(t + 1.2); b.pitch += sway[4] * np.sin(2 * t); b.wring += sway[1] * .8 * np.sin(t + 2.2); return b, t
@clip('walk', CFG['walk'], True)
def walk():
    """A stalking spider: one limb at a time, long reaches, the back snaking under a head that never moves."""
    n = 41; b, t = crawl(n, 1, CFG['walk'], .70, {('leg', 'l'): 0, ('arm', 'l'): .27, ('leg', 'r'): .5, ('arm', 'r'): .77}, {'arm': .17, 'leg': .14}, 0, (9, 6, .035, .012, 1.5), 3, .02)
    b.look[2] += 5 * np.sin(t + .3) + twitch(n, [.5], 7, .1); b.jaw += 5 * np.sin(2 * t) + 3; return b
@clip('run', CFG['run'], True)
def run():
    """The scuttle: opposite limbs together, a blur of elbows, body pressed low, head locked on you."""
    n = 25; b, t = crawl(n, 2, CFG['run'], .42, {('leg', 'l'): 0, ('arm', 'l'): .46, ('leg', 'r'): .5, ('arm', 'r'): .96}, {'arm': .15, 'leg': .13}, -.04, (11, 7, .03, .014, 3), 9, .045)
    b.look[2] += 4 * np.sin(t / 2 + 1); b.jaw += 14 + 9 * np.sin(2 * t); b.neckup += 6; return b
@clip('attack')
def attack():
    """Snaps back a hand's width, then the whole body is thrown at you, hands closing, jaw wide: contact at .3 s."""
    n = 31; b = Beast(n); go = curve(n, [(0, 0), (.13, -.12), (.3, .42), (.45, .40), (.9, 0)]); b.y -= go * 1.0; b.z += curve(n, [(0, 0), (.13, -.09), (.3, .20), (.5, .06), (.9, 0)]); b.pitch += curve(n, [(0, 0), (.13, 5), (.3, -26), (.5, -12), (.9, 0)]); b.arch += curve(n, [(0, 0), (.13, 10), (.3, -16), (.9, 0)])
    b.jaw += curve(n, [(0, 0), (.12, 6), (.27, 38), (.36, 40), (.42, 4), (.9, 0)]); b.look[0] += curve(n, [(0, 0), (.13, 12), (.3, -10), (.9, 0)]); b.look[2] += curve(n, [(0, 0), (.3, 16), (.5, -14), (.9, 0)]); b.neckup += curve(n, [(0, 0), (.13, 14), (.3, -20), (.9, 0)])
    for s in 'lr':
        k = ('arm', s); g = curve(n, [(0, 0), (.1, 0), (.24, 1), (.5, 1), (.66, 0)]); q = curve(n, [(0, [0, 0, 0]), (.1, [0, 0, 0]), (.2, [.16 * SGN[s], -.32, .55]), (.3, [-.26 * SGN[s], -.62, .62]), (.42, [-.30 * SGN[s], -.50, .40]), (.66, [0, 0, 0]), (.9, [0, 0, 0])]); b.at[k] += q; b.curl[k] += curve(n, [(0, 0), (.12, 10), (.22, -60), (.3, 10), (.42, 45), (.62, 0)])
    return b
@clip('attack2')
def attack2():
    """Rears up on its hind limbs, arms thrown over its head, and comes down on you with both hands."""
    n = 31; b = Beast(n); up = curve(n, [(0, 0), (.17, 1), (.21, .95), (.31, .12), (.5, .04), (.9, 0)]); b.pitch -= up * 62; b.z += up * .24; b.y += up * .10 - curve(n, [(0, 0), (.18, 0), (.31, .30), (.5, .26), (.9, 0)]); b.arch -= up * 22; b.jaw += curve(n, [(0, 0), (.15, 36), (.3, 30), (.42, 8), (.9, 0)]); b.look[0] += up * 14; b.neckup += up * 12
    for s in 'lr':
        k = ('arm', s); b.at[k] += curve(n, [(0, [0, 0, 0]), (.16, [-.06 * SGN[s], -.04, 1.45]), (.21, [-.10 * SGN[s], -.16, 1.42]), (.31, [-.34 * SGN[s], -.55, .05]), (.5, [-.34 * SGN[s], -.52, 0]), (.68, [-.1 * SGN[s], -.1, .1]), (.8, [0, 0, 0]), (.9, [0, 0, 0])]); b.curl[k] += curve(n, [(0, 0), (.16, -75), (.22, -60), (.31, 0), (.9, 0)])
    return b
@clip('hit')
def hit():
    n = 19; b = Beast(n); k = curve(n, [(0, 0), (.09, 1), (.2, .75), (.6, 0)]); b.roll += k * 20; b.yaw += k * 16; b.z -= k * .13; b.y += k * .14; b.x -= k * .07; b.side -= k * 24; b.look[1] += k * -32; b.look[2] += k * 34; b.look[0] -= k * 10; b.jaw += twitch(n, [.08], 30, .2)
    q = ('arm', 'l'); l = curve(n, [(0, 0), (.1, 1), (.25, .6), (.42, 0)]); b.at[q] += l[:, None] * [-.18, .2, .3]; b.curl[q] -= l * 50; return b
@clip('scream')
def scream():
    """Rises on stiff limbs, the neck pays out, the jaw comes off its hinge, the head shakes too fast to see."""
    n = 67; b = Beast(n); k = curve(n, [(0, 0), (.32, 1.08), (.5, 1), (1.7, 1), (2.2, 0)]); q = curve(n, [(0, 0), (.4, 0), (.5, 1), (1.6, 1), (1.75, 0)]); t = T(n); b.z += k * .17; b.pitch -= k * 24; b.arch -= k * 14; b.neckup += k * 16; b.look[0] -= k * 14; b.jaw += k * 40 + q * 5 * np.sin(t * 61)
    b.look[2] += q * 17 * np.sin(t * 47) + q * 6 * np.sin(t * 13); b.look[1] += q * 11 * np.sin(t * 39 + 1); b.x += q * .012 * np.sin(t * 52); b.side += q * 2.5 * np.sin(t * 44); return b
@clip('death')
def death():
    """The limbs fold, it throws itself over on its back like a poisoned spider, curls, and goes slack."""
    n = 58; b = Beast(n); w = curve(n, [(0, 0), (.12, -14), (.3, 10), (.72, 176), (.82, 184), (.95, 180), (1.9, 180)]); b.roll += w; b.z += curve(n, [(0, 0), (.14, .16), (.3, .02), (.52, .20), (.74, C['dead_z'] - C['hip'] + .02), (.82, C['dead_z'] - C['hip']), (1.9, C['dead_z'] - C['hip'])]); b.x += curve(n, [(0, 0), (.3, .05), (.74, -.42), (1.9, -.42)]) * 1.0
    b.pitch += curve(n, [(0, 0), (.14, -16), (.4, 0), (.74, C['dead_pitch'] - C['pitch']), (1.9, C['dead_pitch'] - C['pitch'])]); b.arch += curve(n, [(0, 0), (.14, -18), (.74, 16), (1.0, 22), (1.4, 2 - C['arch']), (1.9, -C['arch'])]); lk = curve(n, [(0, 0), (.4, 0), (.74, 1), (1.9, 1)])
    b.jaw += curve(n, [(0, 0), (.12, 34), (.5, 20), (1.0, 30), (1.9, 16)]); b.deadlook = lk; b.jerk = twitch(n, [1.02, 1.2, 1.33], [14, -10, 6], .1); b.dead = curve(n, [(0, 0), (.22, .1), (.62, 1), (1.9, 1)]); b.slack = curve(n, [(0, 0), (1.05, 0), (1.62, 1), (1.9, 1)]); return b
@clip('rise')
def rise():
    """Out of the ground or the water: fingers first, then the elbows fold up over it and haul the body after them."""
    n = 91; b = Beast(n); t = T(n); b.z += curve(n, [(0, -1.15), (.75, -1.0), (1.05, -.62), (1.3, -.58), (1.75, -.16), (1.95, -.18), (2.4, .05), (3.0, 0)]); b.pitch += curve(n, [(0, -58), (1.05, -52), (1.75, -22), (2.4, -5), (3, 0)]); b.y += curve(n, [(0, .22), (1.05, .16), (1.75, -.04), (3, 0)]); b.side += curve(n, [(0, 0), (.9, 12), (1.4, -14), (1.9, 9), (2.6, 0)]); b.roll += curve(n, [(0, 0), (.95, 9), (1.45, -10), (2.0, 6), (2.6, 0)])
    b.look[0] += curve(n, [(0, 30), (1.0, 24), (1.5, -12), (2.3, 0)]); b.look[2] += curve(n, [(0, 0), (1.35, 0), (1.6, 40), (2.1, 34), (2.2, -10), (2.7, 0)]); b.jaw += curve(n, [(0, -10), (1.2, -6), (1.7, 34), (2.5, 6), (3, 0)])
    for s, d in (('l', 0), ('r', .34)):
        k = ('arm', s); b.at[k] += curve(n, [(0, [-.24 * SGN[s], .30, -.45]), (.12 + d, [-.24 * SGN[s], .28, -.40]), (.42 + d, [-.20 * SGN[s], .12, .42]), (.56 + d, [-.08 * SGN[s], -.02, .40]), (.68 + d, [0, 0, 0]), (3, [0, 0, 0])]); b.curl[k] += curve(n, [(0, -80), (.42 + d, -70), (.56 + d, -40), (.68 + d, 0)]); b.free[k] = curve(n, [(0, 1), (.5 + d, 1), (.68 + d, 0)]); b.wild[k] = flat('arm', s, np.full(n, 10.0), np.full(n, -75.0))
        k = ('leg', s); d2 = 1.35 + d * 1.2; b.at[k] += curve(n, [(0, [-.30 * SGN[s], -.05, -1.35]), (d2 - .1, [-.30 * SGN[s], -.05, -1.0]), (d2 + .22, [-.04 * SGN[s], -.10, .16]), (d2 + .36, [0, 0, 0]), (3, [0, 0, 0])]); b.free[k] = curve(n, [(0, 1), (d2 + .2, 1), (d2 + .36, 0)]); b.wild[k] = flat('leg', s, np.full(n, 40.0), np.full(n, 40.0))
    return b
def dead_limbs(b, P):
    """On its back the limbs answer to the body, not the floor: curled over the belly, then fallen open and lying on the ground."""
    D, H = P.world(); n = b.n; body = D['pelvis']; J = C['curl']
    for (k, s), t in list(b.at.items()):
        root = H[('upperarm_' if k == 'arm' else 'thigh_') + s]; q = np.array(J[k]) * [SGN[s], 1, 1]; inn = root + app(D['spine_03' if k == 'arm' else 'pelvis'], q + 0) + np.stack([b.jerk * .004, 0 * b.jerk, b.jerk * .003], 1)
        out = np.array(C['slack'][k]) * [-SGN[s], 1]; o = np.stack([H['pelvis'][:, 0] + out[0], np.full(n, out[1]) + H['pelvis'][:, 1], np.full(n, .03)], 1)
        w = b.dead[:, None]; e = b.slack[:, None]; tgt = t * (1 - w) + (inn * (1 - e) + o * e) * w; tgt[:, 2] = np.maximum(tgt[:, 2], .02); b.at[k, s] = tgt
        pl = b.pole[k, s]; pin = app(D['spine_03' if k == 'arm' else 'pelvis'], np.array(J[k + '_pole']) * [SGN[s], 1, 1]); pout = np.array([-SGN[s] * 1.0, .25 if k == 'arm' else -.25, .35]); b.pole[k, s] = norm(pl * (1 - w) + (pin * (1 - e) + pout * e) * w)
        b.free[k, s] = b.dead.copy(); b.wild[k, s] = mul(D['spine_03' if k == 'arm' else 'pelvis'], eul(*(J[k + '_turn'][0], J[k + '_turn'][1] * SGN[s], J[k + '_turn'][2] * SGN[s])))
speeds = {}; made = []
for name, (f, speed, loop) in CLIPS.items():
    if only and name not in only: continue
    b = f(); P = b.solve(1 if name == 'death' else 2)
    if name == 'death':
        # the head goes with the neck once it is over on its back
        D, _ = P.world(); q = mul(D['spine_03'], eul(-18, 14, 10)); D2 = {k: slerp(D[k], q, b.deadlook) for k in ('neck_01', 'neck_02', 'Head') if has(k)}; prev = D['spine_03']
        for k in ('neck_01', 'neck_02', 'Head'):
            if has(k): P.d[k] = mul(tr(prev), D2[k]); prev = D2[k]
        dead_limbs(b, P); b2 = b
        for (k, s), t in b.at.items(): limb(P, k, s, t + [0, 0, 0], b.pole[k, s], slerp(flat(k, s, b.turn[k, s], b.curl[k, s]), b.wild[k, s], b.free[k, s]))
        P.floor('lift', 2)
    if has('jaw') and not loop: pass
    if loop: P.close(3) if name == 'idle' else None
    P.write(name, speed); speeds[name] = speed; made.append(name); z = P.skin()[..., 2].min(1); print('[drowned]', name, 'lowest', round(float(z.min()), 3), 'to', round(float(z.max()), 3), 'gap at the join', round(max(float(np.abs(P.d[k][0] - P.d[k][-1]).max()) for k in P.d), 3) if loop else '')
import hollow_rig as R
if len(a) > 2 and a[2] != '-':
    R.stretch_report(arm, near, [bpy.data.actions[n] for n in made]); M.finish(r, made, a[2], ms, 'drowned', CFG['height'], a[1])
else: bpy.ops.wm.save_as_mainfile(filepath=a[1])
