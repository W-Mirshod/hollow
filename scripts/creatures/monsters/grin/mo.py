# mo.py: keyed motion for a biped rig with canonical bone names (pelvis, spine_01.. Head, clavicle_l ..) plus jaw, knives_l/r, rag.
# A pose is a flat dict of numbers (degrees, metres); keys are eased between, then solved: spine and head by turns, arms and
# legs by two-bone IK with the feet (or knees, hands) pinned to the floor. Everything is written as bone rotations at 30 fps.
# Armature space: Z up, the creature faces -Y, its left is +X. In poses: x = outwards (each side its own), y = forward, z = up.
import bpy, math, sys, os, numpy as np
from mathutils import Matrix, Vector, Quaternion, noise
FPS = 30
rad = math.radians
I3 = Matrix.Identity(3)

def E(p=0, y=0, r=0):
    """pitch (+ leans forward), yaw (+ turns to its left), roll (+ leans to its left)."""
    return Matrix.Rotation(rad(y), 3, 'Z') @ Matrix.Rotation(rad(p), 3, 'X') @ Matrix.Rotation(rad(r), 3, 'Y')

def slerp3(a, b, t):
    if t <= 0: return a
    if t >= 1: return b
    return a.to_quaternion().slerp(b.to_quaternion(), t).to_matrix()

def perp(v, axis):
    p = v - axis * v.dot(axis)
    return p.normalized() if p.length > 1e-6 else None

def frame(a, p):
    a = a.normalized(); q = perp(p, a) or perp(Vector((0, 0, 1)), a) or perp(Vector((1, 0, 0)), a)
    return Matrix((a, q, a.cross(q))).transposed()

# ---- pose channels and their rest values
BASE = dict(px=0, py=0, pz=0, pp=0, pyaw=0, pr=0, sp=0, sy=0, sr=0, np=0, ny=0, nr=0, hp=0, hy=0, hr=0, jaw=0, legik=1)
SIDE = dict(cu=0, cf=0, x=.10, y=.02, z=-.50, ex=.35, ey=-1, ez=-.1, hb=0, hs=0, ht=0, k=0, k2=0, W=0, X=0, Y=0, Z=0,
            fx=0, fy=0, fz=0, fp=0, fw=0, fr=0, toe=0, kn=0, tp=0, tr=0, tw=0, cp=0, ap=0)
DEF = dict(BASE); DEF.update({s + '_' + k: v for s in 'lr' for k, v in SIDE.items()})

def both(**k): return {s + '_' + n: v for s in 'lr' for n, v in k.items()}
def L(**k): return {'l_' + n: v for n, v in k.items()}
def Rt(**k): return {'r_' + n: v for n, v in k.items()}
def mix(*ds):
    o = {}
    for d in ds: o.update(d)
    return o

def pchip(ts, vs, t, loop=False):
    """Shape-preserving cubic: never overshoots a key."""
    n = len(ts)
    if n == 1: return vs[0]
    if loop:
        P = ts[-1] - ts[0]; ts = [x - P for x in ts[:-1]] + ts + [x + P for x in ts[1:]]; vs = vs[:-1] + vs + vs[1:]; n = len(ts)
    if t <= ts[0]: return vs[0]
    if t >= ts[-1]: return vs[-1]
    i = next(j for j in range(n - 1) if t < ts[j + 1])
    h = lambda j: ts[j + 1] - ts[j]
    d = lambda j: (vs[j + 1] - vs[j]) / h(j)
    def m(j):
        if j == 0 or j == n - 1: return 0.0
        a, b = d(j - 1), d(j)
        if a * b <= 0: return 0.0
        w1, w2 = 2 * h(j) + h(j - 1), h(j) + 2 * h(j - 1)
        return (w1 + w2) / (w1 / a + w2 / b)
    H = h(i); s = (t - ts[i]) / H; a, b = m(i), m(i + 1)
    return ((2 * s**3 - 3 * s**2 + 1) * vs[i] + (s**3 - 2 * s**2 + s) * H * a + (-2 * s**3 + 3 * s**2) * vs[i + 1] + (s**3 - s**2) * H * b)

def keyed(keys, loop=False, start=None):
    """keys: [(seconds, {channel: value})]; a channel not named keeps its last value. Returns f(t) -> full pose."""
    cur = dict(DEF); cur.update(start or {}); ch = {k: [] for k in cur}; tt = []
    for t, d in keys:
        bad = [k for k in d if k not in cur]
        assert not bad, bad
        cur.update(d); tt.append(t)
        for k in cur: ch[k].append(cur[k])
    live = {k: v for k, v in ch.items() if max(v) - min(v) > 1e-9}
    def f(t):
        o = {k: v[0] for k, v in ch.items()}
        for k, v in live.items(): o[k] = pchip(tt, v, t, loop)
        return o
    return f

class Rig:
    def __init__(s, arm):
        s.arm = arm; B = arm.data.bones; s.R = {b.name: b.matrix_local.to_3x3() for b in B}
        s.H = {b.name: b.head_local.copy() for b in B}; s.T = {b.name: b.tail_local.copy() for b in B}
        s.par = {b.name: b.parent.name if b.parent else None for b in B}
        def order(b): return [b.name] + [x for c in b.children for x in order(c)]
        s.order = [x for b in B if not b.parent for x in order(b)]
        s.sole = {}
        for sd in 'lr':
            h = s.H['ball_' + sd]; s.sole[sd] = h.z          # height of the ball joint over the floor at rest
        s.legL = {sd: ((s.H['calf_' + sd] - s.H['thigh_' + sd]).length, (s.H['foot_' + sd] - s.H['calf_' + sd]).length) for sd in 'lr'}
        s.armL = {sd: ((s.H['lowerarm_' + sd] - s.H['upperarm_' + sd]).length, (s.H['hand_' + sd] - s.H['lowerarm_' + sd]).length) for sd in 'lr'}

    def place(s, D, loc):
        """Joint positions for turns D (armature-space change from rest, per bone) and the pelvis moved by loc."""
        P = {}
        for n in s.order:
            p = s.par[n]
            if n not in D: D[n] = D[p].copy() if p else I3.copy()
            P[n] = s.H[n] + loc if p is None else P[p] + D[p] @ (s.H[n] - s.H[p])
        return P

    def two_bone(s, A, B, C, S, W, pole, mind=.0):
        """rest joints A,B,C; the chain starts at S and reaches for W, bending towards pole. Returns turns of both bones."""
        l1, l2 = (B - A).length, (C - B).length
        d = W - S; r = max(min(d.length, (l1 + l2) * .9985), max(abs(l1 - l2) * 1.02, mind)); u = d.normalized() if d.length > 1e-6 else Vector((0, 0, -1))
        a = (l1 * l1 + r * r - l2 * l2) / (2 * r); h = math.sqrt(max(0, l1 * l1 - a * a)); q = perp(pole, u) or perp(Vector((0, 1, 0)), u)
        M = S + u * a + q * h; W2 = S + u * r
        ru = (B - A).normalized(); rw = (C - B).normalized(); bend = (B - A) - (C - A) * ((B - A).dot(C - A) / (C - A).length_squared)
        if bend.length < .004: bend = pole
        F1 = frame((M - S), q) @ frame(ru, bend).transposed(); F2 = frame((W2 - M), q) @ frame(rw, bend).transposed()
        return F1, F2, (W2 - M).normalized(), q

    def solve(s, p):
        """pose dict -> (pelvis offset, turns per bone)"""
        D = {}; loc = Vector((p['px'], -p['py'], p['pz'])); D['pelvis'] = E(p['pp'], p['pyaw'], p['pr'])
        acc = D['pelvis']
        for n, k in (('spine_01', .26), ('spine_02', .36), ('spine_03', .38)):
            acc = acc @ E(p['sp'] * k, p['sy'] * k, p['sr'] * k); D[n] = acc
        D['neck_01'] = acc @ E(p['np'], p['ny'], p['nr']); D['Head'] = D['neck_01'] @ E(p['hp'], p['hy'], p['hr'])
        if 'jaw' in s.R: D['jaw'] = D['Head'] @ E(p['jaw'])
        chest = acc
        for sd, m in (('l', 1), ('r', -1)):
            g = lambda k: p[sd + '_' + k]
            D['clavicle_' + sd] = chest @ E(0, -m * g('cf'), -m * g('cu'))
        P = s.place(dict(D), loc)
        for sd, m in (('l', 1), ('r', -1)):
            g = lambda k: p[sd + '_' + k]
            S = P['upperarm_' + sd]; W = S + chest @ Vector((m * g('x'), -g('y'), g('z')))
            if g('W') > 0: W = W.lerp(Vector((m * g('X'), -g('Y'), g('Z'))), min(1, g('W')))
            pole = chest @ Vector((m * g('ex'), -g('ey'), g('ez')))
            D['upperarm_' + sd], D['lowerarm_' + sd], u, q = s.two_bone(s.H['upperarm_' + sd], s.H['lowerarm_' + sd], s.H['hand_' + sd], S, W, pole)
            s.hand(D, sd, u, q, g('hb'), g('hs'), g('ht'), g('k'), g('k2'))
            # legs: pinned by the ball of the foot; the heel lifts round it
            yaw = Matrix.Rotation(rad(m * g('fw')), 3, 'Z'); hp = g('fp'); F = yaw @ Matrix.Rotation(rad(hp), 3, 'X') @ Matrix.Rotation(rad(-m * g('fr')), 3, 'Y')
            ball0 = s.H['ball_' + sd]; ank0 = s.H['foot_' + sd]; ball = ball0 + Vector((m * g('fx'), -g('fy'), g('fz')))
            if hp < 0: ball = ball + Vector((0, 0, math.sin(rad(-hp)) * abs(ank0.y - ball0.y) * 1.35))
            A = ball + F @ (ank0 - ball0); hip = P['thigh_' + sd]
            kp = yaw @ Matrix.Rotation(rad(m * g('kn')), 3, 'Z') @ Vector((0, -1, 0)); kp = D['pelvis'].to_quaternion().slerp(Quaternion(), .75).to_matrix() @ kp
            T, C, _, _ = s.two_bone(s.H['thigh_' + sd], s.H['calf_' + sd], ank0, hip, A, kp)
            k = p['legik']
            if k < 1:      # limp legs, turned from the pelvis instead
                T2 = D['pelvis'] @ E(g('tp'), m * g('tw'), -m * g('tr')); C2 = T2 @ E(g('cp')); T = slerp3(T2, T, k); C = slerp3(C2, C, k); F = slerp3(C2 @ E(g('ap')), F, k)
            D['thigh_' + sd], D['calf_' + sd], D['foot_' + sd] = T, C, F
            D['ball_' + sd] = F @ E(-max(0, hp) * k * .92 + g('toe'))
        return loc, D

    def hand(s, D, sd, u, q, hb=0, hs=0, ht=0, k=0, k2=0):
        """The hand on its forearm: hb curls it on from the elbow's bend, hs sideways, ht twists; k flexes the knives."""
        m = 1 if sd == 'l' else -1; c = u.cross(q)
        H = Matrix.Rotation(rad(m * ht), 3, u) @ Matrix.Rotation(rad(-hb), 3, c) @ Matrix.Rotation(rad(m * hs), 3, q)
        D['hand_' + sd] = H @ D['lowerarm_' + sd]
        if 'knives_' + sd in s.R:
            h = (s.T['hand_' + sd] - s.H['hand_' + sd]).normalized(); ax = D['hand_' + sd] @ perp(Vector((1, 0, 0)), h)
            c2 = (D['hand_' + sd] @ h).cross(ax)
            D['knives_' + sd] = Matrix.Rotation(rad(k), 3, ax) @ Matrix.Rotation(rad(m * k2), 3, c2) @ D['hand_' + sd]

    def read(s, action, f):
        """pelvis offset and turns of a pose that is already in an action (a retargeted take), at frame f"""
        ad = s.arm.animation_data; ad.action = action; ad.action_slot = action.slots[0]
        bpy.context.scene.frame_set(int(f), subframe=f - int(f)); D = {}
        for pb in s.arm.pose.bones: D[pb.name] = pb.matrix.to_3x3().normalized() @ s.R[pb.name].transposed()
        return s.arm.pose.bones['pelvis'].head - s.H['pelvis'], D

    def reach(s, D, loc, sd, W, pole, **h):
        """re-aim an arm of a pose: wrist to W (armature space)"""
        P = s.place(dict(D), loc)
        D['upperarm_' + sd], D['lowerarm_' + sd], u, q = s.two_bone(s.H['upperarm_' + sd], s.H['lowerarm_' + sd], s.H['hand_' + sd], P['upperarm_' + sd], W, pole)
        s.hand(D, sd, u, q, **h)

    def step(s, D, loc, sd, A, F=None):
        """re-plant a leg of a pose: ankle to A"""
        P = s.place(dict(D), loc); pole = P['calf_' + sd] - (P['thigh_' + sd] + P['foot_' + sd]) / 2
        if pole.length < .02: pole = D['pelvis'] @ Vector((0, -1, 0))
        D['thigh_' + sd], D['calf_' + sd], _, _ = s.two_bone(s.H['thigh_' + sd], s.H['calf_' + sd], s.H['foot_' + sd], P['thigh_' + sd], A, pole)
        if F is not None: D['foot_' + sd] = F

    def write(s, name, frames, loop=False):
        """frames: [(loc, D)] -> an action of that name"""
        if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
        act = bpy.data.actions.new(name); ad = s.arm.animation_data or s.arm.animation_data_create(); ad.action = act
        last = {}
        for pb in s.arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.matrix_basis = Matrix.Identity(4)
        for i, (loc, D) in enumerate(frames):
            D = dict(D); s.place(D, loc)
            for n in s.order:
                p = s.par[n]; Dp = D[p] if p else I3; q = (s.R[n].transposed() @ Dp.transposed() @ D[n] @ s.R[n]).to_quaternion()
                if n in last and q.dot(last[n]) < 0: q.negate()
                last[n] = q; pb = s.arm.pose.bones[n]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=i, group=n)
                if p is None: pb.location = s.R[n].transposed() @ loc; pb.keyframe_insert('location', frame=i, group=n)
        act.use_fake_user = True; ad.action = None
        for fc in act.fcurves:
            for k in fc.keyframe_points: k.interpolation = 'LINEAR'
        return act

    def swing(s, frames, bone, k=60, c=6, grav=.6, wind=(0, 0, 0), loop=False, limit=60, sink=None):
        """A bone that hangs and lags behind (rag, loose knives): a damped point at its tip, drawn to where it is fixed and down."""
        dt = 1 / FPS / 4; L_ = (s.T[bone] - s.H[bone]).length; par = s.par[bone]; r0 = (s.T[bone] - s.H[bone]).normalized(); w = Vector(wind)
        base = []
        for loc, D in frames: P = s.place(dict(D), loc); base.append((P[bone].copy(), D[par].copy()))
        n = len(base); x = v = None; out = [None] * n
        for rep in range(4 if loop else 1):
            for i in range(n):
                b0 = base[i - 1] if i or loop else base[0]; b1 = base[i]
                for j in range(4):
                    t = (j + 1) / 4; o = b0[0].lerp(b1[0], t); fix = slerp3(b0[1], b1[1], t) @ r0
                    aim = (fix * (1 - grav) + Vector((0, 0, -1)) * grav + w * .1).normalized() if grav else fix; tgt = o + aim * L_
                    if x is None: x = tgt.copy(); v = Vector((0, 0, 0))
                    v += ((tgt - x) * k - v * c) * dt; x += v * dt; x = o + (x - o).normalized() * L_
                d = (x - b1[0]).normalized(); f = b1[1] @ r0; q = f.rotation_difference(d)
                if q.angle > rad(limit): q = Quaternion(q.axis, rad(limit))
                out[i] = q.to_matrix() @ b1[1]
        for i in range(n): frames[i][1][bone] = out[i]

def wob(t, seed, f=1.0):
    """smooth noise -1..1"""
    return noise.noise(Vector((t * f, seed * 7.3, 1.7)))
