# quad.py : four-legged motion keyed by script (Blender 4.5), shared by fetch and sewer.
# A pose is a dict: pos (pelvis offset, m), rot (pelvis pitch, yaw, roll), <bone>: (pitch, yaw, roll) in the body's own
# axes on top of its parent, abs: {bone: (pitch, yaw, roll[, share])} held against the world, and one entry per leg:
# {ball: (x, y, z) of the knuckles, heel, yaw, roll, curl, swivel, toe (the last bone's own pitch: + = finger tips hang), rel + at + hang + up (carried by the body; up is world metres), loose + flop (limp wrist)}. Degrees; the body faces -Y, its left is +X.
# pitch + = nose down, yaw + = towards its left, roll + = left side down, heel + = palm peels off the ground.
import bpy, math, numpy as np
FPS = 30
def Rx(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def Ry(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def Rz(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def euler(p, y=0, r=0): return Rz(y) @ Rx(p) @ Ry(r)
def axis(a, d):
    a = np.asarray(a, float); a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); t = math.radians(d)
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
def unit(v): return v / max(1e-9, np.linalg.norm(v))
def part(R, w):
    """The share w of the turn R."""
    c = max(-1, min(1, (np.trace(R) - 1) / 2)); a = math.acos(c)
    if a < 1e-5: return np.eye(3)
    v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]); return axis(v, math.degrees(a) * w) if np.linalg.norm(v) > 1e-8 else R
def ss(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- curves
def curve(*keys):
    """Keys (t, value) with value a number or a tuple; a smooth curve through them that never overshoots."""
    T = np.array([k[0] for k in keys], float); V = np.array([np.atleast_1d(np.asarray(k[1], float)) for k in keys]); one = np.ndim(keys[0][1]) == 0
    h = np.diff(T)[:, None]; d = np.diff(V, axis=0) / h; M = np.zeros_like(V)
    if len(T) > 2:
        w1 = 2 * h[1:] + h[:-1]; w2 = h[1:] + 2 * h[:-1]; ok = d[:-1] * d[1:] > 0
        with np.errstate(divide='ignore', invalid='ignore'): M[1:-1] = np.where(ok, (w1 + w2) / (w1 / d[:-1] + w2 / d[1:]), 0)
    def f(t):
        t = min(T[-1], max(T[0], t)); i = min(len(T) - 2, max(0, int(np.searchsorted(T, t, 'right')) - 1)); s = (t - T[i]) / h[i, 0]
        v = (2 * s**3 - 3 * s**2 + 1) * V[i] + (s**3 - 2 * s**2 + s) * h[i] * M[i] + (3 * s**2 - 2 * s**3) * V[i + 1] + (s**3 - s**2) * h[i] * M[i + 1]
        return float(v[0]) if one else v
    return f
def spring(x, f=2.0, z=.5, r=0., loop=False):
    """Follow-through: the series x (per frame) as a weight on a spring would follow it. f: cycles a second, z: damping."""
    x = np.asarray(x, float); n = len(x); k1 = z / (math.pi * f); k2 = 1 / (2 * math.pi * f) ** 2; k3 = r * z / (2 * math.pi * f); sub = 8; dt = 1 / FPS / sub
    src = np.concatenate([x[:-1]] * 4 + [x]) if loop else x; y = src[0].copy() if x.ndim > 1 else float(src[0]); v = 0 * y; out = []
    for i in range(len(src)):
        a = src[max(0, i - 1)]; b = src[i]
        for s in range(sub):
            xi = a + (b - a) * (s + 1) / sub; xd = (b - a) * FPS; y = y + dt * v; v = v + dt * (xi + k3 * xd - y - k1 * v) / max(k2, 1.1 * (dt * dt / 4 + dt * k1 / 2))
        out.append(y)
    out = np.array(out[-n:])
    if loop: out[-1] = out[0]
    return out
def noise(t, seed=0, T=None):
    """Smooth -1..1 noise; with T it repeats every T seconds."""
    rng = np.random.default_rng(seed); a = rng.normal(size=6); p = rng.uniform(0, 6.283, 6); f = np.array([1, 2, 3, 5, 7, 9]) / (T or 6.0)
    return float(np.sum(a / np.sqrt(f * (T or 6.0)) * np.sin(6.2832 * f * t + p)) / 2.6)

# ---------------------------------------------------------------- gait
def step(u, duty, S, lift, peel=35, hang=70, slap=14, peak=.45):
    """One foot at phase u (0 = it lands): (fore-aft offset, height, heel, finger curl). S: how far it is carried on the ground."""
    if u < duty:
        k = u / duty; return -S / 2 + S * k, 0., peel * ss(.62, 1, k) , 0.
    s = (u - duty) / (1 - duty); m = S / duty * (1 - duty)
    y = (2 * s**3 - 3 * s**2 + 1) * S / 2 + (s**3 - 2 * s**2 + s) * m - (3 * s**2 - 2 * s**3) * S / 2 + (s**3 - s**2) * m
    q = s ** (math.log(.5) / math.log(peak)); z = lift * math.sin(math.pi * q) ** 1.15
    heel = peel + (hang - peel) * ss(0, .4, s) if s < .45 else hang + (-slap - hang) * ss(.45, .9, s) if s < .93 else -slap * (1 - (s - .93) / .07)
    return y, z, heel, math.sin(math.pi * min(1, s * 1.1)) if s < .9 else 0.

class Rig:
    def __init__(s, arm, legs, neutral=None, root='pelvis'):
        """legs: {'fl': dict(chain=[blade or None, upper, lower, hand, fingers or None], bend=(x, y, z), blade=.35)}"""
        s.arm, s.root, s.neutral = arm, root, neutral or {}
        B = arm.data.bones; s.names = [b.name for b in B]; s.par = {b.name: b.parent.name if b.parent else None for b in B}
        s.R = {b.name: np.array(b.matrix_local.to_3x3()) for b in B}; s.H = {b.name: np.array(b.head_local) for b in B}; s.E = {b.name: np.array(b.tail_local) for b in B}
        s.order = []; seen = set()
        def add(n):
            if n in seen: return
            if s.par[n]: add(s.par[n])
            seen.add(n); s.order.append(n)
        [add(n) for n in s.names]
        s.legs = {}; s.over = {}
        for k, L in legs.items():
            bl, up, lo, ha, fi = L['chain']; hd = s.H[ha]; ball = s.H[fi] if fi else s.E[ha]
            d = ball - hd; d = np.array([d[0], d[1], 0]); s.legs[k] = dict(L, blade_b=bl, up=up, lo=lo, ha=ha, fi=fi, ball0=ball.copy(), wrist0=hd, dir=unit(d), l1=np.linalg.norm(s.H[lo] - s.H[up]), l2=np.linalg.norm(hd - s.H[lo]))
        s.ball = {k: L['ball0'].copy() for k, L in s.legs.items()}
    def solve(s, P):
        """Every bone's turn from rest (world) and the pelvis' place."""
        D = {}; pos = {}; N = s.neutral; ab = P.get('abs', {}); leg_of = {}
        for k, L in s.legs.items():
            for n in (L['up'], L['lo'], L['ha'], L['fi']): leg_of[n] = k
            if L['blade_b']: leg_of[L['blade_b']] = k
        for n in s.order:
            if n in leg_of and leg_of[n] in P: continue
            p = s.par[n]
            if p and p not in D: continue
            dp = D[p] if p else np.eye(3)
            pos[n] = pos[p] + dp @ (s.H[n] - s.H[p]) if p else s.H[n] + np.asarray(P.get('pos', (0, 0, 0)), float)
            e = P.get('rot' if n == s.root else n, (0, 0, 0)); D[n] = dp @ euler(*e) @ (euler(*N[n]) if n in N else np.eye(3))
            if n in ab:
                q = ab[n]; w = q[3] if len(q) > 3 else 1; D[n] = part(euler(*q[:3]) @ (euler(*N[n]) if n in N else np.eye(3)) @ D[n].T, w) @ D[n]
        for k, L in s.legs.items():
            if k not in P: continue
            q = P[k]; bl, up, lo, ha, fi = L['blade_b'], L['up'], L['lo'], L['ha'], L['fi']; yaw = q.get('yaw', 0)
            Y = Rz(yaw); d = Y @ L['dir']; ax = np.cross([0, 0, 1.], d); H = axis(ax, q.get('heel', 0)) @ axis(d, q.get('roll', 0)) @ Y
            T = np.asarray(q['ball'], float) + H @ (L['wrist0'] - L['ball0'])
            p = s.par[bl or up]; dp = D[p]; rel = q.get('rel', 0)
            if rel:   # carried by the body: the knuckles' place beside it at rest, shifted by 'at', the paw turned with it
                b0 = L['ball0'] + np.asarray(q.get('at', (0, 0, 0)), float); Hb = dp @ axis(np.cross([0, 0, 1.], L['dir']), q.get('hang', 60))
                T = T * (1 - rel) + rel * (pos[p] + dp @ (b0 - s.H[p]) + Hb @ (L['wrist0'] - L['ball0'])); H = part(Hb @ H.T, rel) @ H; T = T + np.array([0, 0, rel * q.get('up', 0)])
            if bl:
                pos[bl] = pos[p] + dp @ (s.H[bl] - s.H[p]); w0 = dp @ (L['wrist0'] - s.H[bl]); w1 = T - pos[bl]; side = dp @ np.array([1., 0, 0])
                a0 = w0 - side * (w0 @ side); a1 = w1 - side * (w1 @ side); an = math.degrees(math.atan2(np.cross(a0, a1) @ side, a0 @ a1))
                e = P.get(bl, (0, 0, 0)); D[bl] = axis(side, max(-32, min(32, an * L.get('blade', .35)))) @ dp @ euler(*e); p, dp = bl, D[bl]
            S = pos[p] + dp @ (s.H[up] - s.H[p]); pos[up] = S; v = T - S; l = np.linalg.norm(v); l1, l2 = L['l1'], L['l2']; mx = (l1 + l2) * .9985
            if l > mx: s.over[k] = max(s.over.get(k, 0), l - mx); T = S + v / l * mx; l = mx
            l = max(l, abs(l1 - l2) * 1.05 + 1e-4); u = unit(T - S)
            # the elbow's side: its bend at rest carried by the body (or the leg's own bend), swung by swivel
            r0 = s.H[lo] - s.H[up]; w = L['wrist0'] - s.H[up]; uw = unit(w); pole = r0 - uw * (r0 @ uw); pole = unit(np.asarray(L['bend'], float) if 'bend' in L else pole)
            tw = dp if not bl else D[s.par[bl]]; pole = tw @ pole; pole = axis(u, q.get('swivel', 0)) @ unit(pole - u * (pole @ u))
            ca = (l1 * l1 + l * l - l2 * l2) / (2 * l1 * l); ca = max(-1, min(1, ca)); E = S + u * l1 * ca + pole * l1 * math.sqrt(1 - ca * ca)
            def fr(a, b): a = unit(a); b = unit(b - a * (b @ a)); return np.stack([a, b, np.cross(a, b)], 1)
            pr = r0 - uw * (r0 @ uw); pr = unit(pr) if np.linalg.norm(pr) > .02 * l1 else unit(np.asarray(L.get('bend', (0, 1, 0)), float))
            D[up] = fr(E - S, pole) @ fr(s.H[lo] - s.H[up], pr).T; D[lo] = fr(T - E, pole) @ fr(L['wrist0'] - s.H[lo], pr).T; pos[lo] = E
            loose = q.get('loose', 0); D[ha] = part(D[lo] @ axis(np.cross([0, 0, 1.], L['dir']), q.get('flop', 0)) @ H.T, loose) @ H if loose else H; pos[ha] = T
            if fi:
                pos[fi] = pos[ha] + D[ha] @ (s.H[fi] - s.H[ha]); flat = axis(ax, q.get('heel', 0) * q.get('follow', 0)) @ axis(d, q.get('roll', 0)) @ Y
                cu = axis(np.cross([0, 0, 1.], L['dir']), q.get('curl', 0)); planted = q.get('heel', 0) >= 0 and not loose
                own = D[ha] @ cu; gr = axis(ax, q['toe']) @ flat if 'toe' in q and not loose else flat @ cu if planted else own; D[fi] = part(own @ gr.T, rel) @ gr if rel else gr
        for n in s.order:   # bones hanging off a leg, if any
            if n not in D: p = s.par[n]; D[n] = D[p]; pos[n] = pos[p] + D[p] @ (s.H[n] - s.H[p])
        return D, pos
    def clip(s, name, frames, pose, loop=False):
        """pose(i) -> the pose at frame i, 0..frames. Bakes it to an action, every bone, 30 a second."""
        from mathutils import Matrix
        if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
        act = bpy.data.actions.new(name); ad = s.arm.animation_data or s.arm.animation_data_create(); ad.action = act; act.use_fake_user = True; s.over = {}; last = {}
        for i in range(frames + 1):
            D, pos = s.solve(pose(0 if loop and i == frames else i))
            for n in s.order:
                pb = s.arm.pose.bones[n]; pb.rotation_mode = 'QUATERNION'; p = s.par[n]; dp = D[p] if p else np.eye(3)
                q = Matrix((s.R[n].T @ dp.T @ D[n] @ s.R[n]).tolist()).to_quaternion()
                if n in last and q.dot(last[n]) < 0: q.negate()
                last[n] = q.copy(); pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=i, group=n)
                if n == s.root: pb.location = (s.R[n].T @ (pos[n] - s.H[n])).tolist(); pb.keyframe_insert('location', frame=i, group=n)
        ad.action = None; print('[quad]', name, frames, 'frames', 'OVERREACH ' + str({k: round(float(v), 3) for k, v in s.over.items() if v > .004}) if any(v > .004 for v in s.over.values()) else ''); return act
