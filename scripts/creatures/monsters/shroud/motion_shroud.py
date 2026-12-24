# The Shroud's motion: every clip is a function of time, 30 a second; gown and hair are hung from the keyed body as damped chains.
#   blender -b <rigged.blend> -P motion_shroud.py -- out.blend [clip,clip]      (needs rig.py beside it)
# u runs 0..1 through a clip, t is seconds. P.turn(bone, x, y, z): degrees in the body's own axes on top of the parent's turn
# (x + leans/nods forward, a hanging arm swings back; y + tips the top to its left; z + looks to its left). It faces -Y, left is +X.
import bpy, sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig as G
from mathutils import Vector, Matrix, Quaternion
FPS = 30; SUB = 5; rad = math.radians
S = lambda x: math.sin(x * 2 * math.pi)
def ease(x, a=0, b=1): k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k)
def pulse(x, a, b, c=None, d=None):
    """0, up to 1 between a and b, held to c, back to 0 at d."""
    return ease(x, a, b) * (1 - ease(x, c if c is not None else b, d if d is not None else 2 * b - a))
def snap(x, a, k=14, w=2.6):
    """A sudden jump at a: overshoots, rings, settles at 1."""
    d = x - a; return 0 if d <= 0 else 1 - math.exp(-k * d) * math.cos(w * 2 * math.pi * d)
def noise(u, seed, top=5):
    """Smooth, about -1..1, repeats exactly after u = 1."""
    return sum(math.sin(2 * math.pi * (n * u + ((seed * 7.13 + n * 3.77) % 1))) / n ** .6 for n in range(1, top + 1)) / 1.9
SIDES = (('l', 1), ('r', -1))


class Pose:
    def __init__(s): s.q = {}; s.loc = Vector(); s.wind = Vector(); s.soft = 1; s.hair = 1; s.air = 1; s.pull = 1; s.solid = True; s.floor = None; s.flat = 1; s.gust = lambda c, i: Vector()
    def turn(s, bone, x=0, y=0, z=0):
        q = Quaternion((0, 0, 1), rad(z)) @ Quaternion((0, 1, 0), rad(y)) @ Quaternion((1, 0, 0), rad(x)); s.q[bone] = s.q[bone] @ q if bone in s.q else q
    def move(s, x=0, y=0, z=0): s.loc += Vector((x, y, z))
    def spine(s, x=0, y=0, z=0, share=(.25, .35, .4)):
        for n, k in zip(('spine_01', 'spine_02', 'spine_03'), share): s.turn(n, x * k, y * k, z * k)
    def head(s, x=0, y=0, z=0): s.turn('neck_01', x * .45, y * .45, z * .5); s.turn('Head', x * .55, y * .55, z * .5)
    def arm(s, d, fwd=0, out=0, elbow=0, wrist=0, curl=0, twist=0, shrug=0):
        """fwd: swings forward; out: away from the body; elbow, wrist: bend forward; curl: fingers shut (+) or spread wide (-)."""
        k = 1 if d == 'l' else -1; s.turn(f'clavicle_{d}', -.12 * max(0, fwd - 40), -shrug * k, 0); s.turn(f'upperarm_{d}', -fwd, -out * k, twist * k); s.turn(f'lowerarm_{d}', -elbow, 0, twist * .4 * k); s.turn(f'hand_{d}', -wrist, 0, 0)
        s.turn(f'fingers_{d}', *[a * curl * (1 if i == 0 else k) for i, a in enumerate(CURL)])
    def jaw(s, deg): s.turn('jaw', JAW * deg)          # 0: shut as far as it goes, 1: the open mouth of the picture, more: dropped further
CURL = (.25, 1, 0)   # the axis the fingers shut about, left hand (measured on the real hand by fit.py)
JAW = 1              # see jawdeg()
SHUT = 20            # degrees between the picture's open mouth and shut
def gape(P, k): P.turn('jaw', -SHUT * (1 - k))       # 0 shut, 1 the picture, 1.3 dropped


class Body:
    def __init__(s, arm):
        s.rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}; s.up = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}; s.len = {b.name: b.length for b in arm.data.bones}; s.order = []
        def walk(b): s.order.append(b.name); [walk(c) for c in b.children]
        [walk(b) for b in arm.data.bones if not b.parent]
        s.root = s.order[0]; s.inv = {n: m.inverted() for n, m in s.rest.items()}; s.rq = {n: m.to_quaternion() for n, m in s.rest.items()}
    def base(s, n, M): return (M[s.up[n]] @ s.inv[s.up[n]] if s.up[n] else Matrix()) @ s.rest[n]
    def fk(s, P, names):
        M = {}
        for n in names:
            A = s.base(n, M); r = s.rq[n]; q = P.q.get(n); B = (r.inverted() @ q @ r).to_matrix().to_4x4() if q else Matrix()
            if n == s.root: B = Matrix.Translation(r.inverted() @ P.loc) @ B
            M[n] = A @ B
        return M


# stiff: pull towards the rest shape, first joint -> last; drag: how hard the air takes it; grav: m/s2; limit: degrees a joint; hit: bones it cannot pass through (radius)
CH = {'gown': dict(stiff=(.16, .014), drag=2.6, grav=7, limit=(22, 13, 34, 20, 34), hit=[], thick=(.11, .08, .06, .06, .04)),
      'hair_l': dict(stiff=(.09, .03), drag=3.4, grav=7, limit=(180, 110), hit=[('spine_03', .095), ('neck_01', .055), ('Head', .07), ('upperarm_l', .05), ('upperarm_r', .05)], thick=(.13, .17))}
CH['hair_r'] = CH['hair_l']


def close(p, a, b): d = b - a; k = max(0, min(1, (p - a).dot(d) / max(1e-9, d.length_squared))); return a + d * k


def simulate(body, frames, loop, poses):
    held = {n for c in G.CHAINS.values() for n in c}; keyed = [n for n in body.order if n not in held]; Ms = [body.fk(p, keyed) for p in poses]; dt = 1 / FPS / SUB; seam = {}
    for cn, B in G.CHAINS.items():
        c = CH[cn]; L = [body.len[n] for n in B]; k = len(B); par = body.up[B[0]]; rest = [body.rest[n].translation.copy() for n in B] + [body.rest[B[-1]] @ Vector((0, L[-1], 0))]; pts = None; laps = 5 if loop else 1; got = []
        caps = []   # a capsule never reaches past where the chain lies at rest
        for n, r in c['hit']:
            a = body.rest[n].translation; b = body.rest[n] @ Vector((0, body.len[n], 0)); caps.append((n, body.len[n], [min(r, (p - close(p, a, b)).length * .97) for p in rest]))
        pre = 0 if loop else 40; first = None
        for step in range(-pre, laps * frames if loop else frames + 1):
            f = step % frames if loop else max(0, step); g1 = (f + 1) % frames if loop else min(max(0, step + 1), frames); now, nx = Ms[f], Ms[g1]; P = poses[f]; grav = Vector((0, 0, -c['grav']))
            for sb in range(SUB):
                w = sb / SUB; A0, A1 = now[par] @ body.inv[par], nx[par] @ body.inv[par]; T = Matrix.LocRotScale(A0.translation.lerp(A1.translation, w), A0.to_quaternion().slerp(A1.to_quaternion(), w), None); goal = [T @ r for r in rest]
                if pts is None: pts = [g.copy() for g in goal]; old = [g.copy() for g in goal]
                for i in range(1, k + 1):
                    v = (pts[i] - old[i]) / dt; v += ((P.wind + P.gust(cn, i / k) - v) * min(.9, c['drag'] * P.air * dt) + grav * P.pull * dt); old[i] = pts[i].copy(); pts[i] = pts[i] + v * dt
                    st = (c['stiff'][0] + (c['stiff'][1] - c['stiff'][0]) * (i - 1) / max(1, k - 1)) * (P.soft if cn == 'gown' else P.hair); pts[i] = pts[i].lerp(goal[i], 1 - (1 - st) ** (2 / SUB))
                    for n, ln, rr in caps if P.solid else ():
                        m = now[n]; a = m.translation; q = close(pts[i], a, m @ Vector((0, ln, 0))); d = pts[i] - q
                        if d.length < rr[i] and d.length > 1e-6: pts[i] = q + d.normalized() * rr[i]
                    if P.floor is not None:   # it lies on the ground: cloth and hair come to rest there, and stop sliding
                        low = P.floor + c['thick'][i - 1]
                        if pts[i].z < low: pts[i].z = low; old[i] = old[i].lerp(pts[i], .55); old[i].z = low
                pts[0] = goal[0]; q = Quaternion()
                for i in range(1, k + 1):
                    d = (pts[i] - pts[i - 1]).normalized(); r = q @ (goal[i] - goal[i - 1]).normalized(); a = r.angle(d, 0); lim = rad(c['limit'][i - 1] if isinstance(c['limit'], tuple) else c['limit'])
                    if a > lim: d = Quaternion(r.cross(d).normalized(), lim) @ r
                    q = r.rotation_difference(d) @ q; pts[i] = pts[i - 1] + d * L[i - 1]
                if sb == 0 and step >= 0 and (not loop or step >= (laps - 1) * frames): got.append([p.copy() for p in pts])
        if loop:   # what gap is left at the seam is spread over the clip
            gap = [(a - b) for a, b in zip(pts, got[0])]; seam[cn] = max(g.length for g in gap)
            for f in range(frames): got[f] = [p - g * (f / frames) for p, g in zip(got[f], gap)]
        for f, p in enumerate(got):
            M = Ms[f]
            for i, n in enumerate(B):
                A = body.base(n, M); aq = A.to_quaternion(); q = (aq @ Vector((0, 1, 0))).rotation_difference((p[i + 1] - p[i]).normalized()); M[n] = Matrix.LocRotScale(A.translation, q @ aq, None)
    return Ms, seam


def bake(arm, body, name, frames, loop, fn):
    n = frames if loop else frames + 1; poses = []
    for f in range(n): p = Pose(); fn(f / FPS, f / frames, p); poses.append(p)
    Ms, seam = simulate(body, frames, loop, poses); old = bpy.data.actions.get(name)
    if old: bpy.data.actions.remove(old)
    act = bpy.data.actions.new(name); act.use_fake_user = True; ad = arm.animation_data or arm.animation_data_create(); ad.action = act; last = {}
    flat = {}   # cloth and hair that lie on the ground sink together: one bone of each chain is pressed flat, across the way that points up at the end
    if any(p.flat < 1 for p in poses):
        for b in ('gown_02', 'hair_l1', 'hair_r1'): R3 = Ms[-1][b].to_3x3(); flat[b] = 0 if abs(R3.col[0].normalized().z) > abs(R3.col[2].normalized().z) else 2
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    for f in range(frames + 1):
        M = Ms[f % frames if loop else f]
        for b in body.order:
            loc, q, _ = (body.base(b, M).inverted() @ M[b]).decompose(); pb = arm.pose.bones[b]
            if b in last and q.dot(last[b]) < 0: q.negate()
            last[b] = q; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f)
            if b in flat:
                sc = [1., 1., 1.]; sc[flat[b]] = poses[f].flat; pb.scale = sc; pb.keyframe_insert('scale', frame=f)
            if b == body.root: pb.location = loc; pb.keyframe_insert('location', frame=f)
    for fc in act.fcurves:
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    ad.action = None
    for b in flat: arm.pose.bones[b].scale = (1, 1, 1)
    print('CLIP', name, frames, 'frames', 'loop, seam ' + ' '.join(f'{k} {v * 1000:.1f}mm' for k, v in seam.items()) if loop else 'once'); return act


# ------------------------------------------------------------------------------------------------ the clips
def flutter(P, u, beats, side, up, lift=0):
    """Cloth in wind: a wave that runs down the chain and grows, plus unsteadiness; repeats with the clip."""
    ph = {'gown': 0, 'hair_l': .37, 'hair_r': .81}
    P.gust = lambda c, i: Vector((side * i * (S(beats * u - .75 * i + ph[c]) + .6 * noise(u, 3 + ph[c] * 9)), 0, lift + up * i * (S(beats * u - .75 * i + .22 + ph[c]) * .8 + .7 * noise(u, 8 + ph[c] * 9))))


def idle(t, u, P):   # hangs as if held up by the nape; the head follows late, then snaps over and stays there, trembling
    late = lambda d: u - d; jerk = snap(u, .57, 30, 7) * (1 - ease(u, .84, 1)); tw = pulse(u, .56, .575, .60, .66)
    P.move(.045 * S(u), .02 * S(u + .3), .028 * S(u + .1) + .012 * S(2 * u) - .02 * tw)
    P.turn('pelvis', 5 + 2 * S(late(.1)), 3.4 * S(late(.06)), 4 * S(late(.2))); P.spine(9 + 2.5 * S(late(.18)) + 4 * tw, 3 * S(late(.14)) - 3 * jerk, 3 * S(late(.3)))
    trem = (noise(u * 1, 5, 31) * .8) * (.35 + .65 * pulse(u, .57, .6, .72, .82))
    P.head(6 + 3 * S(late(.33)) - 7 * jerk, 13 * (1 - jerk) + 3 * S(late(.3)) - 17 * jerk + trem, 5 * S(late(.42)) + 10 * jerk + trem)
    gape(P, .50 + .06 * S(2 * u + .1) + .05 * noise(u, 2, 36) * (.4 + pulse(u, .5, .57, .8, .95)) + .30 * jerk)
    st = lambda a, b: pulse(u, a, a + .03, b - .06, b)     # the fingers: long still, then one slow close or a flick
    P.arm('l', 3 + 3 * S(late(.22)), -7 + 2.5 * S(late(.18)), 13 + 4 * S(late(.33)) + 8 * tw, -9 + 4 * S(late(.42)), 14 + 26 * st(.12, .36) + 9 * noise(u, 4, 7) - 16 * tw)
    P.arm('r', 9 + 3 * S(late(.27)) + 7 * tw, -9 + 2.5 * S(late(.2)), 24 + 5 * S(late(.38)) - 10 * tw, -16 + 5 * S(late(.5)), 22 + 24 * st(.66, .95) + 8 * noise(u, 6, 7) - 20 * tw, shrug=5 * jerk)
    P.wind = Vector((.25 * S(u + .4), .15, 0)); flutter(P, u, 3, .9, .25)


def fly(t, u, P):   # face first, arms left behind; twice in the loop something shakes through it
    sh = pulse(u, .30, .33, .38, .44) + .7 * pulse(u, .74, .77, .80, .86); j = lambda s: sh * noise(u, s, 24)
    P.move(.02 * S(u), .06, -.20 + .035 * S(u + .2)); P.turn('pelvis', 64 + 3 * S(u + .1) + 2 * j(1), 7 * S(u) + 2 * j(2), 4 * S(u + .25)); P.spine(-14 + 5 * S(u - .08) + 6 * j(3), 6 * S(u - .1), 5 * S(u - .2) + 4 * j(4))
    P.head(-38 - 4 * S(u - .2) + 8 * j(5), 9 * S(u - .25) + 12 * j(6), 6 * S(u - .3)); gape(P, .72 + .10 * S(2 * u) + .14 * sh + .05 * noise(u, 9, 18))
    P.arm('l', -20 + 6 * S(u - .15) - 9 * sh, 2 + 5 * S(u + .1), 16 + 8 * S(u - .3) + 14 * sh, -14 + 7 * S(u - .42), 20 + 14 * noise(u, 11), shrug=-4)
    P.arm('r', -31 + 7 * S(u - .55), 8 + 5 * S(u + .45), 28 + 9 * S(u - .7) - 10 * sh, -20 + 7 * S(u - .8), 30 + 14 * noise(u, 12), shrug=-4)
    P.hair = .22; P.wind = Vector((0, 11, 1.6)); flutter(P, u, 3, 3.4, 3.8)


def glide(t, u, P):   # laid out flat on the air like something carried; only the cloth lives
    P.move(0, .05, -.24 + .02 * S(u)); P.turn('pelvis', 79 + 1.5 * S(u), 3 * S(u + .2), 0); P.spine(-9 + 1.2 * S(u - .1), 1.5 * S(u), 0); P.head(-46 + 1.5 * S(u - .3), 11 + 2 * S(u - .2), 4)
    gape(P, .60 + .02 * noise(u, 3, 9)); P.arm('l', -13 + 1.5 * S(u), 17, 7, -5, 8 + 3 * noise(u, 4, 3), shrug=-3); P.arm('r', -16 + 1.5 * S(u + .3), 13, 11, -9, 12 + 3 * noise(u, 5, 3), shrug=-3)
    P.hair = .25; P.wind = Vector((0, 8.5, 1.0)); flutter(P, u, 4, 2.6, 3.0)


def dive(t, u, P):   # thrown: arms and fingers at the prey's face, everything else trails in one line
    j = lambda s, a=1: a * noise(u, s, 15); cl = lambda a: pulse(u, a, a + .07, a + .12, a + .26)
    P.move(0, -.04, -.12 + .012 * j(1)); P.turn('pelvis', 63 + j(2, 1.5), 3 * S(u), 2 * S(u + .3)); P.spine(-8 + j(3, 2.5), 5 * S(u + .1), 6 * S(u) + j(4, 2)); P.head(-47 + j(5, 3), 6 * S(u + .2) + j(6, 3), j(7, 3)); gape(P, 1.26 + .05 * noise(u, 8, 18))
    P.arm('l', 116 + 8 * S(u) + j(9, 2), 1 + 3 * S(u + .3), 10 - 5 * S(u) + 16 * cl(.1), -14 - 12 * cl(.12), -26 + 50 * cl(.13), shrug=6); P.arm('r', 108 - 8 * S(u) + j(10, 2), 2 - 3 * S(u + .3), 15 + 5 * S(u) + 16 * cl(.55), -16 - 12 * cl(.57), -26 + 50 * cl(.58), shrug=6)
    P.hair = .22; P.wind = Vector((0, 12.5, 2.5)); flutter(P, u, 3, 4.2, 4.6)


def attack2(t, u, P):   # the warning: a held breath, bolt upright, arms jerked wide, head cranked back then thrown forward, a scream with no sound
    up = snap(t, .03, 13, 1.7); wide = snap(t, .13, 15, 2.2); back = ease(t, .10, .27) * (1 - ease(t, .37, .45)); fwd = snap(t, .37, 16, 2.4); vib = ease(t, .42, .52); r = lambda s, a: vib * a * (S(t * (9.7 + s * .9) + s * .37) * .6 + S(t * (13.1 - s * .7) + s * .71) * .5)
    P.move(r(1, .010), .05 * back - .10 * fwd + r(2, .008), .10 * up + r(3, .008)); P.turn('pelvis', 16 - 24 * up + 10 * fwd + r(4, 1.6), r(5, 1.6), r(6, 2)); P.spine(14 * (1 - up) - 20 * back + 9 * fwd + r(7, 4), r(8, 3), r(9, 4))
    P.head(12 * (1 - up) - 50 * back - 9 * fwd + r(10, 6), 9 * back + 5 * fwd + r(11, 6), -7 * back + r(12, 5)); gape(P, .45 - .35 * back * (1 - fwd) + 1.0 * fwd * (.92 + .08 * S(t * 11)) if fwd else .45 - .35 * back)
    P.arm('l', 6 + 20 * wide + r(13, 4), -6 + 60 * wide + r(14, 4), 12 + 34 * wide + r(15, 5), -10 - 34 * wide, 20 - 48 * wide + r(16, 6), shrug=14 * wide); P.arm('r', 9 + 12 * wide + r(17, 4), -8 + 52 * snap(t, .165, 15, 2.2) + r(18, 4), 20 + 42 * wide + r(19, 5), -12 - 26 * wide, 22 - 50 * wide + r(20, 6), shrug=14 * wide)
    P.wind = Vector((0, .6 * (1 - up), 0)); P.gust = lambda c, i: Vector((vib * 7 * i * S(t * 6.3 - .7 * i + (.3 if c == 'hair_l' else .8)), vib * 3 * S(t * 7.1 - i), 2.2 * vib + 3 * fwd * (1 - vib)))


def hit(t, u, P):   # folds round the blow, hangs there an instant, unfolds crooked
    k = ease(t, 0, .09) * (1 - ease(t, .22, .60)); w = snap(t, .02, 9, 2.4) * (1 - ease(t, .25, .60)); a = ease(t, .05, .16) * (1 - ease(t, .26, .60))
    P.move(.03 * k, .20 * k, -.06 * k); P.turn('pelvis', 5 - 20 * k, 6 * w, -9 * w); P.spine(9 + 62 * k, 9 * w, -16 * w); P.head(6 - 26 * k * (1 - a) + 30 * a, 6 - 15 * w, 12 * w); gape(P, .5 + .7 * k)
    P.arm('l', 3 + 58 * a, -7 + 12 * a, 13 + 30 * a, -9 + 30 * a, 14 - 30 * a); P.arm('r', 9 + 44 * a, -9 + 20 * a, 24 + 16 * a, -16 + 34 * a, 22 - 36 * a); P.wind = Vector((0, .3, 0)); P.hair = 1 - .88 * ease(t, 0, .06) * (1 - ease(t, .34, .6))


# How it lies at the end: flat on its back, turned a little on one hip, arms flung out on the ground, face up and to one side (lie.py finds the arms).
LIE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lie.json')))
def lie(P, k, ka, kh):
    """k: the trunk, ka: the arms, kh: the head, 0 hanging .. 1 lying."""
    P.turn('pelvis', 5 * (1 - k) + LIE['pelvis'][0] * k, LIE['pelvis'][1] * k, LIE['pelvis'][2] * k); P.spine(9 * (1 - k) + LIE['spine'][0] * k, LIE['spine'][1] * k, LIE['spine'][2] * k); P.head(6 * (1 - kh) + LIE['head'][0] * kh, LIE['head'][1] * kh, LIE['head'][2] * kh)
    for s, h in (('l', (3, -7, 13, -9, 14)), ('r', (9, -9, 24, -16, 22))): P.arm(s, *[a * (1 - ka) + b * ka for a, b in zip(h, LIE['arm_' + s])])
def death(t, u, P):   # one last arch, and whatever held it lets go: it goes over backwards as it drops (the game drops it to the ground in .6 s), lands flat, the arms and the head arrive after the back
    sp = ease(t, 0, .09) * (1 - ease(t, .14, .30)); go = lambda a, b: ease(t, a, b); fall = min(1, max(0, (t - .10) / .50)) ** 2; hit = lambda a, k, w: 0 if t < a else math.exp(-k * (t - a)) * math.sin(w * 2 * math.pi * (t - a))
    lie(P, .35 * go(.10, .40) + .65 * min(1, max(0, (t - .22) / .38)) ** 1.6, go(.42, .74), go(.40, .70))
    P.move(.05 * go(.2, .6), LIE['loc'][1] * go(.12, .6), .06 * sp + LIE['loc'][2] * fall + .055 * max(0, hit(.60, 9, 2.1))); P.spine(-26 * sp - 9 * max(0, hit(.60, 8, 2.4))); P.head(-30 * sp + 30 * hit(.70, 7, 2.0), 0, 10 * hit(.72, 5, 1.2)); gape(P, .5 + .75 * sp + .6 * go(.5, .75) - .25 * hit(.62, 6, 2.2))
    for s, d in SIDES: P.arm(s, 26 * go(.12, .36) * (1 - go(.42, .74)) - 14 * hit(.74 + .05 * (d < 0), 9, 2.3), 34 * sp + 44 * go(.10, .34) * (1 - go(.44, .74)), 18 * go(.15, .4) * (1 - go(.45, .7)), 0, -30 * sp + 9 * hit(.86, 5, 1.6))
    P.soft = 1 - .72 * go(.3, .6); P.hair = 1 - .97 * go(.08, .25); P.solid = t < .3; P.floor = 0 if t > .5 else None; P.flat = 1 - .62 * go(.46, .80); P.pull = 1 + .8 * go(.5, .7); P.wind = Vector((0, 0, 5.5 * go(.08, .25) * (1 - go(.5, .62)))); P.air = 1 + .5 * go(.7, 1.1)


CLIPS = {'idle': (120, True, idle), 'fly': (54, True, fly), 'glide': (72, True, glide), 'dive': (40, True, dive), 'attack2': (33, False, attack2), 'hit': (18, False, hit), 'death': (45, False, death)}


def all_clips(arm, only=None): body = Body(arm); return [bake(arm, body, n, f, l, fn) for n, (f, l, fn) in CLIPS.items() if not only or n in only]


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; bpy.context.scene.render.fps = FPS; all_clips(next(o for o in bpy.data.objects if o.type == 'ARMATURE'), set(a[1].split(',')) if len(a) > 1 else None); bpy.ops.wm.save_as_mainfile(filepath=a[0])
