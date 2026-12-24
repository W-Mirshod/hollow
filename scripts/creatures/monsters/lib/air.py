# Motion for bodies that fly: every clip is worked out as a function of time, no mocap.
#   HOLLOW_WORK=~/work AI3D=<kit>/repo-scripts/ai3d blender -b --factory-startup -P air.py -- <name> [clip,clip]
# Opens $HOLLOW_WORK/work/<name>_rig.blend (autorig.py makes it; list the bones in joints.json under _opt.bones), adds
# the far mesh, keys the clips and exports $HOLLOW_WORK/build/<name>.glb, like ai3d/build.py does for bodies on foot.
#
# <name>.json (beside this file, or in the folder you run from) says what the body has and how each clip goes:
#   height, lo (far triangles), lo_tex (its texture), root (the bone that carries the body), head
#   wings   [["wing1","wing2","wing3"], ...]  one list a pair, from the body outwards; each bone exists as _l and _r
#   jaws    {"jaw": [1, 0, 0]}                bones that open, and the axis they turn about for +degrees (default: nods down)
#   arms    ["upperarm", "lowerarm", "hand"]  optional, _l and _r; they reach out in the dive
#   chains  [{"bones": [...], "stiff": 0..1, "drag": 0..1, "gravity": m/s2, "limit": degrees a joint}]  spine, gown,
#           sinews: not keyed but hung from their first bone and simulated, so they swing late, whip and settle
#   clips   {"idle": {"frames": 72, "beats": 12, ...}, ...}  30 a second; anything left out comes from DEFAULT below
# A body that needs moves of its own adds motion_<name>.py with CLIPS = {clip: function(t, u, P)}; those replace the
# ones here. t is seconds, u 0..1 through the clip. P.turn(bone, x, y, z): degrees about the body's axes on top of its
# parent's turn (x + nods down, y + rolls to its right, z + looks to its left; it faces -Y, its left is +X, up is +Z).
# P.wing(joint, side, up, back, twist): the same, mirrored. P.move(x, y, z): the root, in metres. P.wind: m/s of air
# streaming past, for the chains. P.floor: a height the
# chains cannot sink under; P.damp: 0..1, how fast they come to rest.
import bpy, sys, os, json, math, random, importlib.util
HERE = os.path.dirname(os.path.abspath(__file__)); AI = os.environ['AI3D']
sys.path[:0] = [AI, os.path.dirname(AI)]
import hollow_rig as R
from mathutils import Matrix, Vector, Quaternion
W = os.environ['HOLLOW_WORK'] + '/'; FPS = R.FPS; SUB = 6
rad = math.radians


class Pose:
    def __init__(s): s.q = {}; s.loc = Vector(); s.wind = 0; s.floor = None; s.damp = 0
    def turn(s, bone, x=0, y=0, z=0):
        q = Quaternion((0, 0, 1), rad(z)) @ Quaternion((0, 1, 0), rad(y)) @ Quaternion((1, 0, 0), rad(x)); s.q[bone] = s.q[bone] @ q if bone in s.q else q
    def wing(s, bone, side, up, back=0, twist=0): k = 1 if side == 'l' else -1; s.turn(f'{bone}_{side}', twist, -up * k, back * k)
    def move(s, x=0, y=0, z=0): s.loc += Vector((x, y, z))


class Body:
    """The rest pose, and forward kinematics on it."""
    def __init__(s, arm, root):
        s.rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}; s.up = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
        s.len = {b.name: b.length for b in arm.data.bones}; s.root = root; s.order = []
        def walk(b): s.order.append(b.name); [walk(c) for c in b.children]
        [walk(b) for b in arm.data.bones if not b.parent]
    def base(s, n, M): return (M[s.up[n]] @ s.rest[s.up[n]].inverted() if s.up[n] else Matrix()) @ s.rest[n]   # where n lies if it does not turn
    def fk(s, P, names=None, M=None):
        M = M if M is not None else {}
        for n in names or s.order:
            A = s.base(n, M); r = s.rest[n].to_quaternion(); q = P.q.get(n)
            B = (r.inverted() @ q @ r).to_matrix().to_4x4() if q else Matrix()
            if n == s.root: B = Matrix.Translation(r.inverted() @ P.loc) @ B
            M[n] = A @ B
        return M


def simulate(body, frames, loop, poses, chains):
    """Hang each chain from its parent and let it swing through the clip (a loop runs on until it repeats itself)."""
    held = {n for c in chains for n in c['bones']}; keyed = [n for n in body.order if n not in held]
    Ms = [body.fk(p, keyed) for p in poses]; dt = 1 / FPS / SUB
    for c in chains:
        B = c['bones']; L = [body.len[n] for n in B]; pts = None; laps = 5 if loop else 1
        for lap in range(laps):
            for f in range(frames + (0 if loop else 1)):
                nx = Ms[(f + 1) % frames] if loop else Ms[min(f + 1, frames)]; now = Ms[f % frames if loop else f]; par = body.up[B[0]]
                for k in range(SUB if f or lap else 1):
                    w = k / SUB; A0, A1 = (body.base(B[0], m) for m in (now, nx)); A = Matrix.LocRotScale(A0.translation.lerp(A1.translation, w), A0.to_quaternion().slerp(A1.to_quaternion(), w), None)
                    # the chain's own rest shape, carried by its parent: what it is pulled towards
                    T = A @ body.rest[B[0]].inverted(); goal = [T @ body.rest[n].translation for n in B] + [T @ (body.rest[B[-1]] @ Vector((0, L[-1], 0)))]
                    if pts is None: pts = [g.copy() for g in goal]; old = [g.copy() for g in goal]
                    P = poses[f % frames if loop else f]; g = Vector((0, 0, -c.get('gravity', 9.8)))
                    for i in range(1, len(pts)):
                        air = Vector((0, P.wind, 0)); v = (pts[i] - old[i]) / dt; v += (air - v) * min(1, c.get('drag', .3) * dt * 10) + g * dt; v *= 1 - P.damp
                        old[i] = pts[i].copy(); pts[i] = pts[i] + v * dt; pts[i] = pts[i].lerp(goal[i], c.get('stiff', .05) * (1 - .6 * i / len(pts)) * dt * 60 * .2)
                    pts[0] = goal[0]
                    q = Quaternion()   # no joint bends past `limit` degrees from the one before it
                    for i in range(1, len(pts)):
                        d = (pts[i] - pts[i - 1]).normalized(); r = q @ (goal[i] - goal[i - 1]).normalized(); a = r.angle(d, 0); lim = rad(c.get('limit', 32))
                        if a > lim: d = Quaternion(r.cross(d).normalized(), lim) @ r
                        q = r.rotation_difference(d) @ q; pts[i] = pts[i - 1] + d * L[i - 1]
                        if P.floor is not None and pts[i].z < P.floor:
                            pts[i].z = P.floor; old[i] = pts[i].lerp(old[i], .5); e = pts[i] - pts[i - 1]; pts[i] = pts[i - 1] + e.normalized() * L[i - 1]
                if lap == laps - 1:
                    M = Ms[f]
                    for i, n in enumerate(B):
                        A = body.base(n, M); a = (A.to_quaternion() @ Vector((0, 1, 0))); q = a.rotation_difference((pts[i + 1] - pts[i]).normalized())
                        M[n] = Matrix.LocRotScale(pts[i], q @ A.to_quaternion(), None)
    return Ms


def bake(arm, body, name, frames, loop, fn, chains):
    n = frames if loop else frames + 1; poses = []
    for f in range(n): p = Pose(); random.seed(f); fn(f / FPS, f / frames, p); poses.append(p)
    Ms = simulate(body, frames, loop, poses, chains)
    act = bpy.data.actions.new(name); act.use_fake_user = True; ad = arm.animation_data or arm.animation_data_create(); ad.action = act
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
    last = {}
    for f in range(frames + 1):
        M = Ms[f % frames if loop else f]
        for b in body.order:
            loc, q, _ = (body.base(b, M).inverted() @ M[b]).decompose(); pb = arm.pose.bones[b]
            if b in last and q.dot(last[b]) < 0: q.negate()
            last[b] = q; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f)
            if b == body.root: pb.location = loc; pb.keyframe_insert('location', frame=f)
    for fc in act.fcurves:
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    ad.action = None; return act


# ---------------------------------------------------------------- the clips, for any winged body
S = lambda x: math.sin(x * 2 * math.pi)
ease = lambda x: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, x)))
def pulse(x, a, b):
    """0, up to 1 halfway from a to b, and back to 0."""
    return ease((x - a) / (b - a) * 2) * (1 - ease((x - a) / (b - a) * 2 - 1)) if a < x < b else 0
# frames; beats a clip; amp: degrees of the innermost joint; up, back: where the wing rests; late: how many beats each
# joint outwards trails; bob: metres the body rides on a beat; pitch: nose down; sway: unsteadiness; jaw: [shut, open];
# falter: how badly it loses the rhythm now and then; fold: degrees swept back in the dive; reach: the arms, 0..1.
DEFAULT = {
    'idle': dict(frames=60, beats=6, amp=34, up=8, back=0, late=.12, bob=.04, pitch=0, sway=1, jaw=[6, 16], falter=0, wind=.4, reach=0),
    'fly': dict(frames=30, beats=4, amp=38, up=4, back=12, late=.12, bob=.03, pitch=14, sway=.5, jaw=[8, 20], falter=0, wind=7, reach=.2),
    'glide': dict(frames=60, up=12, back=6, shiver=5, pitch=5, sway=1, jaw=[8, 12], wind=6, reach=.1),
    'dive': dict(frames=30, up=-6, fold=56, shiver=3, pitch=30, jaw=[34, 42], wind=13, reach=1),
    'attack2': dict(frames=26, beats=6, up=40, pitch=-20, shake=6, jaw=[6, 42], wind=.4, reach=.5),
    'hit': dict(frames=18, throw=30, jaw=[6, 30], wind=.4),
    'death': dict(frames=45, jaw=[6, 38], crumple=55, wind=0)}
LOOPS = {'idle', 'fly', 'glide', 'dive'}


class Flight:
    def __init__(s, cfg): s.cfg = cfg; s.root = cfg['root']; s.head = cfg.get('head', 'Head'); s.pairs = cfg.get('wings', []); s.c = {k: dict(DEFAULT[k], **cfg.get('clips', {}).get(k, {})) for k in DEFAULT}
    def jaw(s, P, deg):
        for b, ax in (s.cfg.get('jaws') or {}).items(): P.turn(b, *[deg * a for a in ax])
    def reach(s, P, k, shake=0):
        for n, x in zip(s.cfg.get('arms') or [], (-48, -22, 16)):
            for d in 'lr': P.turn(f'{n}_{d}', x * k + (shake if d == 'l' else -shake))
    def look(s, P, x=0, y=0, z=0):   # shared between the head and the root, so a neck does not do it all
        P.turn(s.head, x, y, z) if s.head == s.root else (P.turn(s.head, x * .6, y * .6, z * .7), P.turn(s.root, x * .4, y * .4, z * .3))
    def beat(s, P, ph, amp, up, back, late):
        """ph in beats. Down hard, up slow; outer joints trail, so the skin cups and then snaps flat; a second pair
        follows a third of a beat behind, and the two sides are never quite together."""
        f = lambda p: S(p + .07 * S(p))
        for j, pair in enumerate(s.pairs):
            for d, o in (('l', 0), ('r', .06)):
                p = ph + o - .33 * j
                for i, n in enumerate(pair): P.wing(n, d, (up if not i else -3) + amp * (1 if not i else .7 + .06 * i) * f(p - late * i), (back if not i else 0) + amp * .18 * S(p + (.25 if not i else -late * i)), amp * .36 * S(p + .25) if not i else 0)
    def hold(s, P, up, back, shiver, u, twist=0):
        for j, pair in enumerate(s.pairs):
            for d, o in (('l', 0), ('r', .37)):
                for i, n in enumerate(pair): P.wing(n, d, (up if not i else up * .3) - 4 * j + shiver * (.4 + .5 * i) * S((3 + i + j) * u + o), back if not i else back * .5, twist if not i else 0)

    def idle(s, t, u, P):
        c = s.c['idle']; k = c['falter']; w = c['sway']; sag = k * (pulse(u, .16, .42) + .7 * pulse(u, .62, .84))
        a = c['amp'] * (1 + k * (.22 * pulse(u, .28, .46) - .55 * pulse(u, .14, .30) - .4 * pulse(u, .60, .74))); s.beat(P, u * c['beats'], a, c['up'], c['back'], c['late'])
        P.move(w * .035 * S(u), w * .02 * S(2 * u + .2), -.10 * sag - c['bob'] * a / c['amp'] * S(u * c['beats'] - .22)); s.look(P, c['pitch'] + 6 * w * S(u + .3) + 11 * sag, w * (7 * S(u) + 4 * S(3 * u)), 10 * w * S(u + .1))
        a, b = c['jaw']; s.jaw(P, a + (b - a) * (.3 + .3 * S(4 * u) + 1.5 * k * (pulse(u, .44, .54) + pulse(u, .55, .62)))); s.reach(P, c['reach']); P.wind = c['wind']
    def fly(s, t, u, P):
        c = s.c['fly']; w = c['sway']; s.beat(P, u * c['beats'], c['amp'], c['up'], c['back'], c['late']); P.move(0, 0, -c['bob'] * S(u * c['beats'] - .22)); s.look(P, c['pitch'] + 5 * w * S(u), 10 * w * S(u), 8 * w * S(u + .25))
        a, b = c['jaw']; s.jaw(P, a + (b - a) * max(0, S(2 * u + .1))); s.reach(P, c['reach']); P.wind = c['wind']
    def glide(s, t, u, P):
        c = s.c['glide']; w = c['sway']; s.hold(P, c['up'] + 2 * S(u), c['back'], c['shiver'], u); s.look(P, c['pitch'] + 3 * w * S(u), 7 * w * S(u + .2), 9 * w * S(u + .5)); a, b = c['jaw']; s.jaw(P, a + (b - a) * (.5 + .5 * S(2 * u))); s.reach(P, c['reach']); P.wind = c['wind']
    def dive(s, t, u, P):
        c = s.c['dive']; s.hold(P, c['up'], c['fold'], c['shiver'], u); s.look(P, c['pitch'] + 2 * S(3 * u), 4 * S(u), 3 * S(2 * u)); a, b = c['jaw']; s.jaw(P, a + (b - a) * (.5 + .5 * S(4 * u))); s.reach(P, c['reach'], 2 * S(5 * u)); P.wind = c['wind']
    def attack2(s, t, u, P):   # the warning: rears up, wings flung high, dead still for a moment, then shudders and screams
        c = s.c['attack2']; up = ease(u / .28); q = ease((u - .34) / .1) * (1 - ease((u - .86) / .14)); i = s.c['idle']; k = c['shake'] * q
        s.beat(P, u * c['beats'], i['amp'] * (.5 * (1 - up) + .45 * q), i['up'] + (c['up'] - i['up']) * up, -10 * up, i['late']); s.look(P, c['pitch'] * up + .6 * k * S(u * 13), k * S(u * 11), k * S(u * 9.3)); P.move(0, .06 * up, .08 * up)
        a, b = c['jaw']; s.jaw(P, a + (b - a) * ease((u - .26) / .12)); s.reach(P, c['reach'] * up, k * S(u * 12)); P.wind = c['wind']
    def hit(s, t, u, P):
        c = s.c['hit']; i = s.c['idle']; k = ease(u / .14) * (1 - ease((u - .3) / .7)); d = c['throw'] * k; s.beat(P, u * 3, i['amp'] * (1 - .8 * k), i['up'], i['back'], i['late'])
        for p in s.pairs: P.wing(p[0], 'l', d * .85, d * 1.1); P.wing(p[0], 'r', -d, d * .4); P.wing(p[-1], 'l', -d * 1.1)
        s.look(P, -d, d * 1.1, -d * .9); P.move(.03 * k, .10 * k, -.07 * k); a, b = c['jaw']; s.jaw(P, a + (b - a) * k); s.reach(P, -.4 * k); P.wind = c['wind']
    def death(s, t, u, P):   # one spasm, then the wings lose their hold and wrap round it, one side after the other
        c = s.c['death']; m = c['crumple']; sp = pulse(u, 0, .26); q = ease((u - .3) / .7)
        for j, pair in enumerate(s.pairs):
            for d, o in (('l', .05 * j), ('r', .09 + .05 * j)):
                k = ease((u - .14 - o) / .5)
                for i, n in enumerate(pair): P.wing(n, d, sp * (44 if not i else 22) + (8 if not i else 0) - m * (k if i < 2 else q) * (.95 + .2 * i) + (7 * (1 - q) * S(t * 9 + o) if i == len(pair) - 1 else 0), -m * .36 * (k if not i else q), m * .4 * k if not i else 0)
        k = ease((u - .14) / .5); s.look(P, -26 * sp + 18 * q, 24 * k, 12 * k); P.move(0, 0, .05 * sp - .06 * q); a, b = c['jaw']; s.jaw(P, a + (b - a) * max(sp, .5 * q)); s.reach(P, .5 * sp - .5 * q); P.wind = c['wind']


def plan(key):
    """The clips of <key>.json, with those of motion_<key>.py put over them: {name: (frames, loops, function)}."""
    find = lambda f: next((p for p in (os.path.join(d, f) for d in (os.getcwd(), HERE)) if os.path.exists(p)), None)
    cfg = json.load(open(find(key + '.json'))); fl = Flight(cfg); fn = {n: getattr(fl, n) for n in DEFAULT}; own = find(f'motion_{key}.py')
    if own: sp = importlib.util.spec_from_file_location('motion', own); mo = importlib.util.module_from_spec(sp); mo.S, mo.ease, mo.pulse, mo.cfg = S, ease, pulse, fl.c; sp.loader.exec_module(mo); fn.update(mo.CLIPS)
    return cfg, {n: (fl.c.get(n, cfg.get('clips', {}).get(n))['frames'], n in LOOPS, f) for n, f in fn.items()}


def main(key, only=None):
    import build
    cfg, clips = plan(key)
    bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); sc = bpy.context.scene; sc.render.fps = FPS; sc.render.fps_base = 1
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); R.flatten(arm, [m], [])
    p = R.head_of(arm, cfg['root']); low = min(v.co.z for v in m.data.vertices)   # origin under the root, at the lowest point
    for o in (arm, m): o.matrix_world = Matrix.Translation((-p.x, -p.y, -low)) @ o.matrix_world
    R.select_only([arm, m]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m.name = m.data.name = key; m.data.validate()
    lo = build.far_mesh(m, cfg['lo'], key + '_lod', cfg.get('lo_tex', 1024)); R.log('tris', R.tris([m]), 'lod', R.tris([lo]), 'bones', len(arm.data.bones))
    body = Body(arm, cfg['root']); acts = [bake(arm, body, n, f, l, fn, cfg.get('chains', [])) for n, (f, l, fn) in clips.items() if not only or n in only]
    R.stretch_report(arm, [m], acts, samples=9)
    R.tag(arm, creature=key, height=cfg['height'], speeds={a.name: 0 for a in acts})
    h = arm.data.bones[cfg.get('head', 'Head')]; R.log('HEAD', tuple(round(x, 4) for x in h.head_local))
    for o in list(bpy.data.objects):
        if o not in (arm, m, lo): bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{key}_built.blend'); R.export(W + f'build/{key}.glb', arm, [m, lo], acts)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; main(a[0], set(a[1].split(',')) if len(a) > 1 else None)
