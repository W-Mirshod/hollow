# Key a biped creature by script: a pose is a handful of numbers (pelvis, spine bends, where the wrists and ankles are),
# legs and arms are solved from them, so planted feet stay planted. Curves between keys never overshoot a hold (PCHIP).
#   K = Keyer(arm); K.clip('attack', 45, {'pel': [(0,(0,0,0)), (12,(0,.1,-.2))], 'spine': [...], ...}, loop=False)
# Everything is in armature space: Z up, the creature faces -Y, its left is +X, metres at the size of the file.
# Tracks (missing = rest pose), each a list of (frame, value) or (frame, value, 'hold'|'lin'|'fast'|'slow'):
#   pel (x,y,z) metres off rest      pelr (pitch forward, roll to its left, yaw to its left) degrees
#   sp1 sp2 sp3 neck head            the same three angles, each on top of its parent
#   spine                            shared over sp1..sp3 (30/35/35 %), on top of their own
#   foot_l/_r (x,y,z) off rest       foot_yaw_l, heel_l (degrees up on the ball), toe_l (toe up), foot_p_l (pitch of a foot off the ground)
#   knee_l (x,y) extra pole lean     hand_l/_r (x,y,z) wrist, in rest coordinates that ride on the chest; hand_w_l 0..1 = in the world instead
#   elbow_l (x,y,z) pole direction   wrist_l (pitch,roll,yaw) of the hand on top of the forearm; clav_l the same for the collar
#   b:<bone> (pitch,roll,yaw)        any other bone; t:<bone> (x,y,z) moves it; s:<bone> scale
import bpy, math, numpy as np
from mathutils import Matrix, Vector, Euler, Quaternion

def rot(a): return Matrix.Rotation(math.radians(a[2]), 3, 'Z') @ Matrix.Rotation(math.radians(a[1]), 3, 'Y') @ Matrix.Rotation(math.radians(a[0]), 3, 'X')
def _perp(v, a):
    p = v - a * v.dot(a); return p.normalized() if p.length > 1e-6 else None
def _frame(a, p):
    p = _perp(p, a) or _perp(Vector((0, 0, 1)), a) or _perp(Vector((1, 0, 0)), a); return Matrix((a, p, a.cross(p))).transposed()

class Track:
    """One curve: monotone cubic between keys; with loop the curve is periodic (last key = first key)."""
    def __init__(s, keys, n, loop):
        ks = [(k[0], np.atleast_1d(np.array(k[1], float)), k[2] if len(k) > 2 else '') for k in keys]
        ks.sort(key=lambda k: k[0])
        if loop and ks[0][0] == 0 and ks[-1][0] != n: ks.append((n, ks[0][1], ''))
        s.x = np.array([k[0] for k in ks], float); s.y = np.array([k[1] for k in ks]); s.e = [k[2] for k in ks]; m = len(ks); d = np.zeros_like(s.y)
        if m > 1:
            h = np.diff(s.x)[:, None]; g = np.diff(s.y, axis=0) / h
            def mid(g0, g1, h0, h1):
                w0, w1 = 2 * h1 + h0, h1 + 2 * h0
                with np.errstate(all='ignore'): r = (w0 + w1) / (w0 / g0 + w1 / g1)
                return np.where(g0 * g1 > 0, np.nan_to_num(r), 0)
            for i in range(1, m - 1): d[i] = mid(g[i - 1], g[i], h[i - 1], h[i])
            if loop: d[0] = d[-1] = mid(g[-1], g[0], h[-1], h[0])
        s.d = d
    def __call__(s, f):
        x = s.x
        if len(x) == 1 or f <= x[0]: return s.y[0]
        if f >= x[-1]: return s.y[-1]
        i = int(np.searchsorted(x, f, 'right') - 1); h = x[i + 1] - x[i]; t = (f - x[i]) / h; e = s.e[i + 1]   # the easing belongs to the key it arrives at
        a, b = s.y[i], s.y[i + 1]
        if e == 'hold': return a
        if e == 'lin': return a + (b - a) * t
        if e == 'fast': return a + (b - a) * (t ** 2.6)            # starts slow, slams in
        if e == 'slow': return a + (b - a) * (1 - (1 - t) ** 2.6)  # bursts out, settles
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * s.d[i] + (-2 * t3 + 3 * t2) * b + (t3 - t2) * h * s.d[i + 1]

SP = {'spine_01': ('sp1', .30), 'spine_02': ('sp2', .35), 'spine_03': ('sp3', .35), 'neck_01': ('neck', 0), 'Head': ('head', 0)}
class Keyer:
    def __init__(s, arm):
        s.arm = arm; b = arm.data.bones; s.rest = {x.name: x.matrix_local.copy() for x in b}; s.par = {x.name: x.parent.name if x.parent else None for x in b}
        s.order = [x.name for x in sorted(b, key=lambda x: len(x.parent_recursive))]; s.over = 0
    def solve(s, g, base=None):
        """g(track, default) -> value. Returns bone -> posed 4x4 (armature space). base: {bone: basis} of another clip's
        frame: bones without a track keep it, spine, collar and spare bones turn on top of it, limbs with a hand or foot track leave it."""
        R, P, D = s.rest, {}, {}; pos = lambda n: R[n].translation
        def put(n, d, head=None):
            p = s.par[n]; h = head if head is not None else P[p] @ R[p].inverted() @ pos(n)
            D[n] = d; m = (d @ R[n].to_3x3()).to_4x4(); m.translation = h; P[n] = m
        under = base
        def own(n):   # what the clip underneath turns this bone by, against its parent
            if under is None: return Matrix.Identity(3)
            r = R[n].to_3x3(); return r @ under[n].to_3x3() @ r.inverted()
        def keep(n):
            p = s.par[n]; P[n] = (P[p] @ R[p].inverted() @ R[n] if p else R[n]) @ under[n]; D[n] = P[n].to_3x3() @ R[n].to_3x3().inverted()
        for n in s.order:
            if n in P: continue
            base = n[:-2] if n[-2:] in ('_l', '_r') else n; sd = n[-2:] if base != n else ''; p = s.par[n]
            if n == 'pelvis':
                d0 = own(n); h0 = (R[n] @ under[n]).translation if under else pos(n); put(n, rot(g('pelr', (0, 0, 0))) @ d0, h0 + Vector(g('pel', (0, 0, 0)))); continue
            if n in SP:
                t, k = SP[n]; a = np.array(g(t, (0, 0, 0))) + k * np.array(g('spine', (0, 0, 0))); put(n, D[p] @ rot(a) @ own(n)); continue
            if base == 'clavicle': put(n, D[p] @ rot(g('clav' + sd, (0, 0, 0))) @ own(n)); continue
            if under is not None and (base in ('upperarm', 'lowerarm', 'hand') and g('hand' + sd, None) is None or base in ('thigh', 'calf', 'foot', 'ball') and g('foot' + sd, None) is None): keep(n); continue
            if base in ('upperarm', 'thigh') and ('hand' if base == 'upperarm' else 'foot') + sd in R:
                a = base == 'upperarm'; lo, en = ('lowerarm' if a else 'calf') + sd, ('hand' if a else 'foot') + sd
                h = P[p] @ R[p].inverted() @ pos(n); L1, L2 = (pos(lo) - pos(n)).length, (pos(en) - pos(lo)).length
                u0, w0 = (pos(lo) - pos(n)).normalized(), (pos(en) - pos(lo)).normalized(); side = 1 if sd == '_l' else -1
                if a:
                    T = g('hand' + sd, None); C = s.over_chest(P); w = float(np.ravel(g('hand_w' + sd, 0))[0])
                    if T is None: # no target: hangs from the chest as at rest
                        put(n, D[p]); put(lo, D[p] @ rot(g('b:' + lo, (0, 0, 0)))); put(en, D[lo] @ rot(g('wrist' + sd, (0, 0, 0)))); continue
                    T = Vector(T); T = (C @ T).lerp(T, w); el = Vector(g('elbow' + sd, (.35 * side, 1, -.15))); pole = (C.to_3x3() @ el).lerp(el, w)
                else:
                    f = Vector(g('foot' + sd, (0, 0, 0))); yaw = float(np.ravel(g('foot_yaw' + sd, 0))[0]); heel = float(np.ravel(g('heel' + sd, 0))[0]); fp = float(np.ravel(g('foot_p' + sd, 0))[0])
                    Fy = rot((0, 0, yaw)); Fr = Fy @ rot((heel + fp, 0, 0)); ball = pos('ball' + sd); an = pos(en); T = ball + f + Fr @ (an - ball) if heel else an + f
                    k = g('knee' + sd, (0, 0)); pole = Fy @ Vector((side * .12 + k[0], -1, 0)); 
                    if len(k) > 2: pole = pole + Vector((0, 0, k[2])); 
                    if len(k) > 1: pole.y -= k[1]
                d = T - h; dist = d.length; mx = (L1 + L2) * .9985
                if dist > mx: s.over = max(s.over, dist - mx); d = d * (mx / dist); dist = mx
                dist = max(dist, abs(L1 - L2) * 1.02 + 1e-4); x = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); y = math.sqrt(max(0, L1 * L1 - x * x)); u = d.normalized(); q = _perp(pole, u) or Vector((0, 1 if a else -1, 0)); e = h + u * dist
                bend = lambda r, mm, ee: _perp(mm - r, (ee - r).normalized())
                # a limb that is nearly straight at rest keeps its own small bend until it folds further; then the elbow or knee takes the pole
                r0 = bend(pos(n), pos(lo), pos(en)); rb = Vector((.35 * side, 1, -.15)) if a else Vector((.12 * side, -1, 0)); y0 = ((pos(lo) - pos(n)) - (pos(en) - pos(n)).normalized() * (pos(lo) - pos(n)).dot((pos(en) - pos(n)).normalized())).length
                t = min(1, max(0, (y - y0) / (.3 * L1))); qp = q
                if r0: r1 = _perp((D[p] if a else Fy) @ r0, u); qp = (_perp(r1.lerp(q, t), u) or q) if r1 else q
                m = h + u * x + qp * y
                put(n, _frame((m - h).normalized(), q) @ _frame(u0, rb).inverted(), h); put(lo, _frame((e - m).normalized(), q) @ _frame(w0, rb).inverted(), m)
                if a: put(en, D[lo] @ rot(g('wrist' + sd, (0, 0, 0))), e)
                else:
                    put(en, Fr, e); 
                    if 'ball' + sd in R: put('ball' + sd, Fy @ rot((fp - float(np.ravel(g('toe' + sd, 0))[0]), 0, 0)))
                continue
            t = g('t:' + n, None); d = D[p] @ rot(g('b:' + n, (0, 0, 0))) @ own(n); h = P[p] @ R[p].inverted() @ pos(n)
            if t is not None: h = h + D[p] @ Vector(t)
            put(n, d, h)
        return P
    def over_chest(s, P): return P['spine_03'] @ s.rest['spine_03'].inverted()
    def basis(s, P):
        o = {}
        for n in s.order:
            p = s.par[n]; o[n] = (s.rest[n].inverted() @ P[n]) if p is None else ((P[p] @ s.rest[p].inverted() @ s.rest[n]).inverted() @ P[n])
        return o
    def clip(s, name, n, tracks, loop=False, extra=None, over=None):
        """n frames long (0..n). over: an action to lay the tracks on (its own length counts then). extra(frame, get) may return {track: value to add}."""
        if over: n = int(round(over.frame_range[1] - over.frame_range[0]))
        T = {k: Track(v, n, loop) if isinstance(v, list) else Track([(0, v)], n, False) for k, v in tracks.items()}; T['n'] = n; s.over = 0; out = []; under = read(s.arm, over) if over else None
        for f in range(n + 1):
            add = extra(f, T) if extra else {}
            def g(k, d):
                v = T[k](f) if k in T else None
                if k in add: v = (v if v is not None else np.zeros(np.size(add[k])) if d is None else np.array(d, float)) + np.array(add[k], float)
                return d if v is None else v
            out.append(s.basis(s.solve(g, under[f] if under else None)))
        if s.over > .01: print(f'[keyer] {name}: a limb is {s.over:.2f} m short of its target')
        return write(s.arm, name, out, loop)

def write(arm, name, frames, loop=False, locs=None):
    """frames: [{bone: basis 4x4}]. Only what moves is keyed."""
    if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
    act = bpy.data.actions.new(name); ad = arm.animation_data or arm.animation_data_create(); ad.action = act; n = len(frames)
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.matrix_basis = Matrix.Identity(4)
    pb0 = arm.pose.bones[0]; pb0.keyframe_insert('location', frame=0); act.fcurves.remove(act.fcurves[0]) if False else None
    for fc in list(act.fcurves): act.fcurves.remove(fc)
    for b in frames[0]:
        q = [f[b].to_quaternion() for f in frames]
        for i in range(1, n):
            if q[i].dot(q[i - 1]) < 0: q[i].negate()
        L = np.array([f[b].to_translation()[:] for f in frames]); Q = np.array([x[:] for x in q]); Sc = np.array([f[b].to_scale()[:] for f in frames])
        def fc(path, V):
            for i in range(V.shape[1]):
                c = act.fcurves.new(f'pose.bones["{b}"].{path}', index=i, action_group=b); c.keyframe_points.add(n); c.keyframe_points.foreach_set('co', np.stack([np.arange(n), V[:, i]], 1).astype(np.float32).ravel())
                c.keyframe_points.foreach_set('interpolation', [1] * n); c.update()
        fc('rotation_quaternion', Q)
        if b == 'pelvis' or np.abs(L).max() > 1e-5: fc('location', L)
        if np.abs(Sc - 1).max() > 1e-4: fc('scale', Sc)
    act.use_fake_user = True; ad.action = None
    return act

def read(arm, act):
    """An action back as [{bone: posed 4x4}], to layer on."""
    ad = arm.animation_data or arm.animation_data_create(); ad.action = act
    if act.slots: ad.action_slot = act.slots[0]
    a, b = [int(round(x)) for x in act.frame_range]; out = []
    for f in range(a, b + 1): bpy.context.scene.frame_set(f); out.append({p.name: p.matrix_basis.copy() for p in arm.pose.bones})
    ad.action = None; return out

def layer(arm, act, fn, loop=False):
    """fn(frame, count) -> {bone: (pitch, roll, yaw)} turned on top of what the clip does (in the bone's parent's turning frame)."""
    fr = read(arm, act); n = len(fr); name = act.name; B = arm.data.bones
    for i, f in enumerate(fr):
        for b, a in fn(i, n).items():
            r = B[b].matrix_local.to_3x3(); f[b] = f[b] @ (r.inverted() @ rot(a) @ r).to_4x4()
    return write(arm, name, fr, loop)

def lock_steps(K, name, mesh, low=.02, stride=1., drop=0.):
    """A borrowed gait on the spot whose planted feet slide back at exactly one speed: finds when each foot is down (by the skin of
    the foot, `low` of the body's height off the floor), sets it on a straight line at the clip's own speed, eases the change through
    the swing and solves the legs again. stride: lengthens the steps about the hips (the speed grows with them), drop: metres the
    pelvis sinks so that the legs can reach. Returns the speed (m/s) and what the feet drifted before (cm a step)."""
    arm = K.arm; act = bpy.data.actions[name]; fr = read(arm, act); n = len(fr) - 1; R = K.rest; me = mesh.data; gn = [g.name for g in mesh.vertex_groups]; V = np.array([v.co[:] for v in me.vertices]); H = V[:, 2].max()
    own = np.array([gn[max(v.groups, key=lambda x: x.weight).group] for v in me.vertices]); Ps = []
    for f in fr:
        P = {}
        for b in K.order: p = K.par[b]; P[b] = (P[p] @ R[p].inverted() @ R[b] if p else R[b]) @ f[b]
        Ps.append(P)
    M = lambda m: np.array(m); feet = {}; speeds = []
    for s in 'lr':
        z = []; y = np.array([Ps[i]['foot_' + s].translation.y for i in range(n)])
        for i in range(n):
            lo = 9.
            for b in ('foot_' + s, 'ball_' + s):
                idx = own == b
                if idx.any(): m = M(Ps[i][b] @ R[b].inverted()); lo = min(lo, float((V[idx] @ m[2, :3] + m[2, 3]).min()))
            z.append(lo)
        z = np.array(z); vy = (np.roll(y, -1) - np.roll(y, 1)) * 15; g = (z < z.min() + low * H) & (vy > 0)
        g |= np.roll(g, 1) & np.roll(g, -1); g &= np.roll(g, 1) | np.roll(g, -1); feet[s] = (g, z); speeds += list(vy[g])
    v = float(np.median(speeds)) * stride; over = 0; drift = []; new = [dict(f) for f in fr]
    def spans(g):
        if g.all() or not g.any(): return []
        st = [i for i in range(n) if g[i] and not g[i - 1]]; o = []
        for a in st:
            L = 0
            while g[(a + L) % n]: L += 1
            o.append((a, L))
        return o
    for s in 'lr':
        g, z = feet[s]; A = np.array([Ps[i]['foot_' + s].translation[:] for i in range(n)]); A[:, 1] = A[:, 1].mean() + stride * (A[:, 1] - A[:, 1].mean()); fix = np.zeros((n, 3)); has = np.zeros(n, bool)
        for a, L in spans(g):
            if L < 3: continue
            i = np.arange(a, a + L) % n; t = np.arange(L) - (L - 1) / 2; line = A[i, 1].mean() + v * t / 30; drift.append(round(100 * float(np.ptp(line - A[i, 1])), 1)); fix[i, 1] = line - A[i, 1]; fix[i, 0] = A[i, 0].mean() - A[i, 0]; fix[i, 2] = -z[i]; has[i] = True
        for a, L in spans(~has):
            p, q = (a - 1) % n, (a + L) % n
            for k in range(L): u = (k + 1) / (L + 1); u = u * u * (3 - 2 * u); fix[(a + k) % n] = fix[p] * (1 - u) + fix[q] * u
        for i in range(n):
            P = Ps[i]; th, ca, fo = 'thigh_' + s, 'calf_' + s, 'foot_' + s; dz = Vector((0, 0, -drop)); h, k0, e0 = P[th].translation + dz, P[ca].translation + dz, P[fo].translation + dz; T = Vector(A[i] + fix[i]); L1, L2 = (k0 - h).length, (e0 - k0).length
            d = T - h; over = max(over, d.length - (L1 + L2) * .9985); dist = min(d.length, (L1 + L2) * .9985); u = d.normalized(); x = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); yy = math.sqrt(max(0, L1 * L1 - x * x))
            u0 = (e0 - h).normalized(); q0 = _perp(k0 - h, u0) or Vector((0, -1, 0)); q = _perp(u0.rotation_difference(u) @ q0, u); kn = h + u * x + q * yy; e = h + u * dist
            def turn(b, v0, v1): m = (v0.rotation_difference(v1).to_matrix() @ P[b].to_3x3()).to_4x4(); return m
            t1 = turn(th, (k0 - h).normalized(), (kn - h).normalized()); t1.translation = h; c1 = turn(ca, (e0 - k0).normalized(), (e - kn).normalized()); c1.translation = kn; f1 = P[fo].copy(); f1.translation = e
            pel = P[K.par[th]].copy(); pel.translation += dz; rel = lambda a, b: R[a].inverted() @ R[b]
            new[i][th] = (pel @ rel(K.par[th], th)).inverted() @ t1; new[i][ca] = (t1 @ rel(th, ca)).inverted() @ c1; new[i][fo] = (c1 @ rel(ca, fo)).inverted() @ f1
    if drop:
        for i in range(n): P = Ps[i]['pelvis'].copy(); P.translation.z -= drop; new[i]['pelvis'] = R['pelvis'].inverted() @ P
    new[n] = new[0]; write(arm, name, new, True); print(f'[keyer] {name}: steps locked at {v:.2f} m/s, legs {over:.3f} m short, drift before (cm)', drift); return v

def strider(n, v, duty=.42, lift=.16, drop=.10, bob=.035, sway=.03, lean=8, twist=8, waddle=5, narrow=.0, push=42, land=8, foot=.16, late=.12, scale=1.):
    """Tracks of a heavy run or walk made from nothing: n frames a cycle at v m/s, so nothing can slide. duty: the share of a cycle a
    foot is down (under .5 the body leaves the ground), lift: height of the ball in the swing, drop/bob: how far the pelvis sinks and
    pumps, sway/waddle: over the standing leg (metres, degrees), lean: forward, twist: hips against shoulders, narrow: feet towards the
    middle, push/land: degrees the foot rolls off its ball and lands toes up. Lay hands, neck and head on top. The left foot lands at 0."""
    T = n / 30; S = v * duty * T; pi2 = 2 * math.pi; o = {k: [] for k in ('pel', 'pelr', 'spine', 'foot_l', 'foot_r', 'heel_l', 'heel_r', 'toe_l', 'toe_r')}; ss = lambda t: t * t * (3 - 2 * t)
    for f in range(n):
        p = f / n; mid = p - duty / 2; c1, c2 = math.cos(pi2 * mid), math.cos(2 * pi2 * (mid - late * .25))
        o['pel'].append((f, (sway * c1, 0, -drop - bob * c2))); o['pelr'].append((f, (lean * .5 + 1.5 * math.cos(2 * pi2 * (mid - late)), -waddle * .4 * c1, -twist * math.cos(pi2 * p))))
        o['spine'].append((f, (lean * .5 + 2.5 * math.cos(2 * pi2 * (mid - late)), waddle * math.cos(pi2 * (mid - late * .5)), twist * 1.7 * math.cos(pi2 * (p - late * .5)))))
        for s, k, ph in (('l', 1, 0.), ('r', -1, .5)):
            q = (p - ph) % 1.
            if q < duty: t = q / duty; y = -S / 2 + S * t; z = 0; a = -land * (1 - ss(min(1, t / .18))) if t < .18 else push * ss(max(0, (t - .55) / .45)); toe = 0
            else:
                t = (q - duty) / (1 - duty); m = v * (1 - duty) * T; y = (2 * t**3 - 3 * t**2 + 1) * S / 2 + (t**3 - 2 * t**2 + t) * m + (-2 * t**3 + 3 * t**2) * -S / 2 + (t**3 - t**2) * m
                z = lift * math.sin(math.pi * t ** .8); a = push + 18 * math.sin(math.pi * min(1, t / .35)) if t < .35 else push + (-land - push) * ss((t - .35) / .65); toe = -a * min(1, t / .15) * min(1, (1 - t) / .15)
            if a < 0: z += foot * math.sin(math.radians(-a))
            o['foot_' + s].append((f, (-k * narrow, y, z))); o['heel_' + s].append((f, a if abs(a) > .01 else .01)); o['toe_' + s].append((f, toe))
    return o
