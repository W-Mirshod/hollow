# crawl.py : the Drowned's body as a crawling thing. Poses are thought out on the STANDING skeleton (joints.json; faces -Y, Z up, its left is +X) and
# handed over to the skeleton the game gets, whose rest pose is the crawl itself (repose.py), so that skin is bound where it is used.
import os, sys, json, numpy as np
sys.path[:0] = [os.path.expanduser('~/lib/motion-kit'), os.path.dirname(os.path.abspath(__file__))]
import motion as M
from motion import rot, eul, mul, tr, norm, app, curve, murmur, twitch, spring, slerp, wave
HERE = os.path.dirname(os.path.abspath(__file__)); CFG = json.load(open(HERE + '/drowned_cfg.json')); C = CFG['stance']; J_ = json.load(open(HERE + '/joints.json'))
class Standing:
    def __init__(s):
        B = J_['_opt']['bones']; s.names = []; kids = {}
        for a, h, t, p in B: kids.setdefault(p, []).append(a)
        def walk(b): s.names.append(b); [walk(c) for c in kids.get(b, [])]
        walk(kids[None][0]); s.parent = {a: p for a, h, t, p in B}; s.head = {a: np.array(J_[h]) for a, h, t, p in B}; s.tail = {a: np.array(J_[t]) for a, h, t, p in B}; s.root = s.names[0]
    def still(s, n): return M.Pose(s, n)
r = Standing(); H0 = r.head; has = lambda b: b in r.parent
SK = {}   # the skeleton the skin hangs on: rig (motion.Rig), D0, S0 (turn and place of every bone in its rest pose)
STILL = {}   # each upper limb inside its parent in the crawl: (the bone, its twist bone)
def wear(rig, D0=None, S0=None):
    SK.update(rig=rig, D0=D0 or {b: np.eye(3) for b in r.names}, S0=S0 or r.head)
    if D0:
        for a, t in TW.items():
            for s in 'lr': u = a + '_' + s; p = D0[r.parent[u]]; STILL[u] = (p.T @ D0[u], p.T @ D0[t + '_' + s])
def conv(P):
    """The same pose on the skeleton whose rest is the crawl."""
    D, H = P.world(); q = M.Pose(SK['rig'], P.n); W = {b: mul(D[b], SK['D0'][b].T) for b in r.names}
    for b in r.names: p = r.parent[b]; q.d[b] = W[b] if p is None else mul(tr(W[p]), W[b])
    q.move = H[r.root] - SK['S0'][r.root]; return q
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
    nr = np.cross(e, p); Du = mul(frame(u, np.cross(nr, u)), tr(frame(u0, ref))); Dw = mul(frame(w, np.cross(nr, w)), tr(frame(w0, ref)))   # the plane's own side: p itself turns round once a joint folds past a right angle
    if has(tw):
        # measured from the crawl itself (once it is known), where the roll is already shared: only what a clip adds to it is shared out here
        rh, ru = STILL.get(up, (np.eye(3), np.eye(3))); b0 = app(mul(Dp, ru), u0); ax = np.cross(b0, u); sn = np.linalg.norm(ax, axis=1); an = np.arctan2(sn, (b0 * u).sum(1)); arc = about(np.where(sn[:, None] > 1e-6, ax / np.maximum(sn, 1e-9)[:, None], X), an); base = mul(arc, Dp, rh)
        q = mul(Du, tr(mul(arc, Dp, ru))); fi = np.arctan2(((q[:, 2, 1] - q[:, 1, 2]) * u[:, 0] + (q[:, 0, 2] - q[:, 2, 0]) * u[:, 1] + (q[:, 1, 0] - q[:, 0, 1]) * u[:, 2]) / 2, (np.trace(q, axis1=1, axis2=2) - 1) / 2); fi = np.unwrap(fi)
        Dh = mul(about(u, fi * share), base); P.d[up] = mul(tr(Dp), Dh); P.d[tw] = mul(tr(Dh), Du)
    else: P.d[up] = mul(tr(Dp), Du)
    P.d[lo] = mul(tr(Du), Dw); P.d[end] = mul(tr(Dw), np.broadcast_to(turn, (P.n, 3, 3))); return P

def yaw(v): return rot('z', v)
HAND0 = {s: frame(norm(r.tail['hand_' + s] - H0['hand_' + s]), np.array(CFG['palm']) * [SGN[s], 1, 1]) for s in 'lr'}   # fingers, palm side in the bind pose
FOOT0 = {s: frame(norm((r.tail['foot_' + s] - H0['foot_' + s]) * [1, 1, 0]), -Z) for s in 'lr'}
def flat(kind, s, deg, pitch=0.0):
    """A hand or foot laid flat, its fingers or toes pointing `deg` outwards from straight ahead; pitch lifts the heel (+) or the tips (-)."""
    d = np.radians(np.asarray(deg, float)); n = np.broadcast(d, np.asarray(pitch, float)).shape; d = np.broadcast_to(d, n); pt = np.radians(np.broadcast_to(np.asarray(pitch, float), n))
    f = np.stack([np.sin(d) * SGN[s] * np.cos(pt), -np.cos(d) * np.cos(pt), -np.sin(pt)], -1); dn = np.broadcast_to(-Z, f.shape); return mul(frame(f, dn), tr((HAND0 if kind == 'arm' else FOOT0)[s]))
def ground_gap(P, kind, s):
    """How far the lowest skin of a hand or foot is from the floor, each frame."""
    return conv(P).skin((('hand_' if kind == 'arm' else 'foot_') + s,))[..., 2].min(1)
class Beast:
    """One clip: channels for the body, then hands and feet (points on the floor, lifts, turns), then solve()."""
    def __init__(b, n, loop=False):
        b.n, b.loop = n, loop; b.P = r.still(n); o = np.zeros(n); b.x, b.y, b.z = o.copy(), o.copy(), o + C['hip']; b.pitch, b.roll, b.yaw = o + C['pitch'], o.copy(), o.copy()
        b.arch, b.side, b.wring = o + C['arch'], o.copy(), o.copy(); b.look = [o + C['look'], o.copy(), o.copy()]; b.neckup = o + C.get('neckup', 0); b.jaw = o + C['jaw']; b.level = o + 1
        b.at = {(k, s): np.repeat(np.array([[C[k][0] * SGN[s], C[k][1] + C['back'], 0.0]]), n, 0) for k in ('arm', 'leg') for s in 'lr'}; b.turn = {(k, s): o + C[k + '_turn'] for k in ('arm', 'leg') for s in 'lr'}; b.curl = {k: o + C['heel' if k[0] == 'leg' else 'palm_lift'] for k in b.at}
        b.pole = {(k, s): np.repeat(np.array([np.array(C[k + '_pole']) * [SGN[s], 1, 1]], float), n, 0) for k in ('arm', 'leg') for s in 'lr'}; b.free = {k: o.copy() for k in b.at}; b.wild = {}
    def solve(b, passes=2, clear=True):
        """The pose, with the body raised wherever its skin would go through the floor (hands and feet stay where they stand)."""
        for i in range(3 if clear else 0):
            P = b.solve(1, False); q = conv(P); low = np.minimum.reduce([q.skin((k,))[..., 2].min(1) for k in ('pelvis', 'spine', 'neck', 'clavicle', 'Head', 'jaw', 'upperarm', 'lowerarm', 'thigh', 'calf')]); up = np.maximum(0, .004 - low)
            if up.max() < .002: break
            w = 2; pad = np.concatenate([up[-w - 1:-1], up, up[1:w + 1]]) if b.loop else np.pad(up, w, mode='edge'); mx = np.array([pad[j:j + 2 * w + 1].max() for j in range(b.n)]); pad = np.concatenate([mx[-w - 1:-1], mx, mx[1:w + 1]]) if b.loop else np.pad(mx, w, mode='edge'); lift = np.convolve(pad, np.ones(2 * w + 1) / (2 * w + 1), 'valid'); b.z += lift if b.loop else np.maximum(lift * np.minimum(1, np.arange(b.n) / 3), up)   # a blow or a lunge starts from the stance itself
        P = b.P; n = b.n; P.move = np.stack([b.x, b.y + C['back'], b.z], 1) - r.head['pelvis']; P.d['pelvis'] = mul(yaw(b.yaw), rot('x', b.pitch), rot('z', b.roll))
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
        y = np.where(st, -span / 2 + span * u / duty, 0); w_ = np.clip(w / .88, 0, 1); e = w_ * w_ * (3 - 2 * w_); e = e * .8 + (1 - (1 - w_) ** 3) * .2
        y = np.where(st, y, span / 2 - span * e); up_ = np.clip(w / .5, 0, 1); up_ = up_ * up_ * (3 - 2 * up_); dn_ = np.clip((w - .5) / .5, 0, 1); h = lift[k] * up_ * (1 - dn_ ** 2.6) * (1 + v1[:, 2]); mixv = np.where(st[:, None], v0, v0 * (1 - e[:, None]) + v1 * e[:, None])
        at[:, 1] += y + mixv[:, 1]; at[:, 0] += mixv[:, 0] * SGN[s] - np.where(st, 0, np.sin(np.pi * w) * -.04 * SGN[s]); at[:, 2] += np.where(st, 0, h); b.curl[k, s] += np.where(st, np.clip((u / duty - .75) * 4, 0, 1) * C.get('peel', 18), C.get('peel', 18) * (1 - w) - np.sin(np.pi * w) * 14)
    return b
