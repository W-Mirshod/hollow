# blender -b --factory-startup -P ashen_clips.py -- <in: work/<x>_clips.blend> <out.blend> : the Ashen's moves. Dry as a stick: it holds still,
# then clicks into the next pose. It carries its arm blades like a mantis and stabs with them.
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.expanduser('~/kit/repo-scripts')]
import motion as M; from motion import curve, wave, murmur, twitch, spring; from body import Body, snaps
src, out = sys.argv[sys.argv.index('--') + 1 :][:2]; bpy.ops.wm.open_mainfile(filepath=src); bpy.context.scene.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; far = next((o for o in ms if o.name.endswith('_lod')), ms[0]); rig = M.Rig(arm, far); B = Body(rig); done = []; X = B.body
if 'jaw_l' not in rig.names and not bpy.data.objects.get('blades'):   # a stand-in body: draw the blades it has not got
    me = bpy.data.meshes.new('blades'); V, F, G = [], [], []
    for s in 'lr':
        a, b = rig.head['lowerarm_' + s], rig.head['hand_' + s]; d = (b - a) / np.linalg.norm(b - a); i = len(V); V += [tuple(b + np.array(q)) for q in ((.022, 0, 0), (0, .022, 0), (-.022, 0, 0), (0, -.022, 0))] + [tuple(b + d * .42)]; F += [(i, i + 1, i + 4), (i + 1, i + 2, i + 4), (i + 2, i + 3, i + 4), (i + 3, i, i + 4)]; G.append((s, range(i, i + 5)))
    me.from_pydata(V, [], F); o = bpy.data.objects.new('blades', me); bpy.context.scene.collection.objects.link(o); o.parent = arm
    for s, q in G: o.vertex_groups.new(name='lowerarm_' + s).add(list(q), 1, 'REPLACE')
    o.modifiers.new('a', 'ARMATURE').object = arm
SHUT = (72, 24)      # how far a half swings down to its rest beside the chin, and how far forward under it (degrees)
def jaws(p, x, drop=0):
    """Both halves of the jaw swing out sideways: 0 = folded down beside the chin, 40 = spread wide as they were sculpted, more = past that."""
    u = np.maximum(1 - np.asarray(x, float) / 40, -.3); a, f = SHUT[0] * u, SHUT[1] * np.maximum(u, 0); B.bone(p, 'jaw_l', .4 * drop, a, -f); B.bone(p, 'jaw_r', .4 * drop, -a, f); return p
HEAD = ('neck_01', 'Head'); ARMS = tuple(b + s for b in ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_') for s in 'lr')
def dry(p, every=6, go=.45, bones=HEAD + ARMS):
    """These joints do not flow: they go in a rush for `go` of every step (frames), and wait out the rest. Loops stay loops."""
    n = p.n - 1; e = n / round(n / every); t = np.arange(p.n) / e; k = np.floor(t + 1e-6); u = np.clip((t - k) / go, 0, 1); q = np.clip((k + u * u * (3 - 2 * u)) * e, 0, n); i = np.minimum(q.astype(int), n - 1)
    for b in bones: d = p.d[b]; p.d[b] = M.slerp(d[i], d[i + 1], q - i)
    return p
def save(p, name, speed=0.0): p.write(name, speed); done.append(name)
off = lambda *a: [(t, v) for t, v in a]
HANG = (.40, .02, -.74); COCK = (.42, -.30, -.02)      # blades hanging / folded up ready
def elbows(p, l, r, wl=(-6, 0, 0), wr=(-6, 0, 0), pl=(.9, .8, .25), pr=(.9, .8, .25)): B.hand(p, 'l', l, pole=pl, turn=wl); B.hand(p, 'r', r, pole=pr, turn=wr); return p
def clicks(n, seed, every, amp, loop=True):
    """A held value that jumps now and then (three channels), back at the start at the end."""
    r = np.random.default_rng(seed); t, k = 0.0, [(0, (0, 0, 0))]
    while True:
        t += every * r.uniform(.6, 1.4)
        if t > n / 30 - .3: break
        k.append((t, tuple(r.uniform(-1, 1, 3) * amp)))
    return snaps(n, k + [(n / 30 - .2, (0, 0, 0))])

def stand(p, t0=(0, .10, 0)): return B.feet(p, l=(.0, -.05, 0), r=t0, tl=(0, 0, 14), tr=(0, 0, -20))
def idle():
    """Crooked and quite still. Then the head clicks over; clicks again; the jaw opens like a gate, and claps shut."""
    p = B.new(4.6); n = p.n; h = snaps(n, [(0, (0, 0, 0)), (1.2, (6, 26, -10)), (1.42, (-4, 34, -4)), (2.7, (-8, -22, 14)), (4.25, (0, 0, 0))]); b = snaps(n, [(0, (0, 0, 0)), (1.24, (2, 3, -4)), (2.74, (-3, -4, 6)), (4.28, (0, 0, 0))], .1)
    p.move = np.stack([.03 + .012 * b[:, 1] / 4, 0 * h[:, 0], -.03 + 0 * h[:, 0]], 1); p.turn('pelvis', 3, -4, 0); p.spine(20 + b[:, 0] + .6 * wave(n, 2), 8 + b[:, 1], b[:, 2]); p.turn('neck_01', -4 + .4 * h[:, 0], .35 * h[:, 1], .3 * h[:, 2]); p.turn('Head', -8 + .7 * h[:, 0], 8 + .65 * h[:, 1], .7 * h[:, 2]); stand(p)
    a = snaps(n, [(0, 0), (1.9, 1), (2.05, .4), (3.4, 0)]); elbows(p, np.stack([.42 + .05 * a, .02 - .10 * a, -.74 + .06 * a], 1), np.stack([.40 + 0 * a, .04 + 0 * a, -.76 + .01 * wave(n, 2)], 1)); g = curve(n, off((0, 2), (2.0, 4), (3.1, 30), (3.35, 32), (3.42, -3), (3.52, 5), (3.6, 1), (4.6, 2))); jaws(p, g, .3 * g); p.close(4); save(p, 'idle')
def idle2():
    """Whets one blade on the other, slowly, head on one side, listening; two strokes and a look."""
    p = B.new(5); n = p.n; w = curve(n, off((0, 0), (.6, 1), (3.5, 1), (4.3, 0), (5, 0))); s = curve(n, off((0, 0), (.8, 0), (1.5, 1), (1.65, 1), (1.95, 0), (2.7, 1), (2.85, 1), (3.2, 0), (5, 0))); h = snaps(n, [(0, (0, 0, 0)), (.7, (10, 16, 0)), (3.3, (-14, -10, 24)), (4.5, (0, 0, 0))])
    p.move = np.stack([0 * w, 0 * w, -.03 - .04 * w], 1); p.turn('pelvis', 3, -4, 0); p.spine(20 + 10 * w, 8 - 4 * w, 0); p.turn('neck_01', -4 + .3 * h[:, 0], .3 * h[:, 1], .3 * h[:, 2]); p.turn('Head', -8 + 6 * w + .7 * h[:, 0], 8 + .7 * h[:, 1], .7 * h[:, 2]); stand(p); W = w[:, None]
    L = np.array(HANG) * (1 - W) + W * np.stack([.30 + 0 * s, -.50 + 0 * s, -.12 + 0 * s], 1); R = np.array(HANG) * (1 - W) + W * np.stack([.34 - .10 * s, -.60 + .02 * s, -.02 - .26 * s], 1)
    elbows(p, L, R, pl=(1, .2, .35), pr=(1, .2, .6)); jaws(p, 3 + 8 * w * (.5 + .5 * wave(n, 5)), 2); p.close(4); save(p, 'idle2')
def walk():
    """Stalks on long stiff legs, the feet set down with care, the body following in clicks."""
    T = 33; N = 2 * T + 1; p = B.r.still(N); k = clicks(N, 5, .5, (3, 7, 5)); st = wave(N, 2, .06); p.move = np.stack([.035 * wave(N, 2, .02), 0 * st, -.055 + .018 * wave(N, 4, .12)], 1); p.turn('pelvis', 5, 3 * wave(N, 2, .05), 7 * wave(N, 2, .25)); p.spine(22 + 2 * wave(N, 4) + k[:, 0], 4 * wave(N, 2, .3), -8 * wave(N, 2, .25)); p.turn('neck_01', -6); p.turn('Head', -10 + k[:, 0], 6 + 1.6 * k[:, 1], 1.4 * k[:, 2])
    B.stride(p, 1.35, 2, front=.36, back=.42, lift=.13, x=.55, toe=30); a = wave(N, 2, .28); c = clicks(N, 9, .55, (.04, .05, .04)); elbows(p, np.array([.38, -.16, -.62]) + np.stack([0 * a, .12 * a, .03 * a], 1) + c, np.array([.38, -.16, -.62]) + np.stack([0 * a, -.12 * a, -.03 * a], 1) + c[:, [1, 2, 0]]); jaws(p, 5 + 4 * wave(N, 4), 1); dry(p, 6.6); p.close(2); p.floor('lift', loop=True, smooth=1, which=X); save(p, 'walk', 1.35)
def walk2():
    """One leg has gone stiff: it swings it round, dips, and drags the blade on that side."""
    T = 36; N = 2 * T + 1; p = B.r.still(N); k = clicks(N, 15, .6, (4, 8, 6)); d = np.maximum(0, wave(N, 2, .30)); p.move = np.stack([-.05 * wave(N, 2, .05), 0 * d, -.05 - .055 * d], 1); p.turn('pelvis', 6, -7 * wave(N, 2, .05), 9 * wave(N, 2, .25)); p.spine(27 + 6 * d + k[:, 0], 9 * wave(N, 2, .05), -7 * wave(N, 2, .25)); p.turn('neck_01', -10); p.turn('Head', -8 + k[:, 0], -14 + 1.2 * k[:, 1], 1.2 * k[:, 2])
    B.stride(p, 1.05, 2, front=.28, back=.38, lift=.09, x=.7, toe=22); a = wave(N, 2, .28); elbows(p, np.array([.36, -.42, -.30]) + np.stack([0 * a, .06 * a, .05 * a], 1), np.array([.44, .20, -.72]) + np.stack([0 * a, -.06 * a, 0 * a], 1)); jaws(p, 9 + 5 * wave(N, 2), 2); dry(p, 8, .4); p.close(2); p.floor('lift', loop=True, smooth=1, which=X); save(p, 'walk2', 1.05)
def chase(name, v, T, front, back, lift, pitch, seed, drop):
    """The blades come up over its shoulders and stab at you in turn, one with each stride, as if it could not wait."""
    N = 2 * T + 1; p = B.r.still(N); f = wave(N, 4, .1); k = clicks(N, seed, .35, (4, 9, 7)); p.move = np.stack([.02 * wave(N, 2, .1), 0 * f, -drop + .03 * f], 1); p.turn('pelvis', pitch * .4, 4 * wave(N, 2, .05), 10 * wave(N, 2)); p.spine(pitch * .75 + 4 * f, 5 * wave(N, 1), -16 * wave(N, 2)); p.turn('neck_01', -pitch * .42); p.turn('Head', -pitch * .42 + k[:, 0], 1.4 * k[:, 1], k[:, 2]); B.stride(p, v, 2, front=front, back=back, lift=lift, x=.5)
    for s, ph in (('l', .0), ('r', .5)):
        t = (np.arange(N) / (N - 1) * 2 + ph) % 1; st = M.np.interp(t, [0, .30, .44, .56, .9, 1], [0, 0, 1, 1, 0, 0]); st = st * st * (3 - 2 * st); c = st[:, None]; B.hand(p, s, np.array([.46, -.10, .30]) * (1 - c) + c * np.array([.20, -.80, .16]), pole=np.array([.9, .1, .9]) * (1 - c) + c * np.array([.9, .3, .4]), turn=np.stack([-10 + 0 * st, 0 * st, 0 * st], 1))
    jaws(p, 16 + 9 * wave(N, 4, .2), 4); dry(p, 5, .5, HEAD); p.close(2); p.floor('lift', loop=True, smooth=1, which=X); save(p, name, v)
# ---- blows: Heart creatures land theirs at .3 s and are cut at .9 s
def attack():
    """The right blade, straight down from over its head; it sticks, and is wrenched out."""
    p = B.new(1.15); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.15, -.8), (.30, 1), (.62, 1.1), (1.15, 0)); y = twitch(n, [.52, .63], 1, .1)
    p.move = curve(n, off((0, (0, 0, -.04)), (.15, (0, .06, .0)), (.30, (.02, -.28, -.13)), (.62, (.02, -.32, -.17)), (1.15, (0, 0, -.04)))); p.turn('pelvis', 5 + 8 * np.maximum(g, 0), 0, 12 * g); p.spine(18 + 22 * g - 5 * y, 0, 22 * g); p.turn('neck_01', -6 - 14 * np.maximum(g, 0)); p.turn('Head', -10 - 26 * np.maximum(g, 0) + 9 * y, 8 + 8 * g, -16 * g)
    B.hand(p, 'r', off((0, HANG), (.075, (.62, -.52, -.10)), (.16, (.34, -.02, .86)), (.21, (.30, -.20, .92)), (.30, (.08, -.74, .55)), (.40, (.06, -.80, .30)), (.62, (.06, -.76, .26)), (.74, (.32, -.44, .30)), (1.15, HANG)), pole=[(0, (.9, .8, .25)), (.16, (1, .2, .3)), (.3, (1, .5, .6)), (.62, (1, .5, .6)), (1.15, (.9, .8, .25))], turn=(-6, 0, 0)); B.hand(p, 'l', off((0, HANG), (.16, (.5, -.45, -.25)), (.32, (.62, .35, -.40)), (.7, (.60, .30, -.45)), (1.15, HANG)), pole=(.9, .8, .25), turn=(-6, 0, 0))
    B.feet(p, l=off((0, (0, -.05, 0)), (.12, (0, -.05, .02)), (.21, (0, -.28, .09)), (.30, (.02, -.46, 0)), (.78, (.02, -.46, 0)), (.96, (0, -.2, .06)), (1.15, (0, -.05, 0))), r=(0, .10, 0), tl=(0, 0, 14), tr=(0, 0, -20)); q = c((0, 2), (.16, 26), (.30, 34), (.44, 6), (.6, 20), (1.15, 2)); jaws(p, q, .2 * q); p.floor('lift', smooth=1, which=X); save(p, 'attack')
def attack2():
    """Both blades at once, in from the sides like shears, and the jaw opens for what they hold."""
    p = B.new(1.15); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.14, -.9), (.30, 1), (.60, 1), (1.15, 0)); y = twitch(n, [.46, .60], 1, .09)
    p.move = curve(n, off((0, (0, 0, -.04)), (.14, (0, .10, -.08)), (.30, (0, -.34, -.12)), (.60, (0, -.36, -.14)), (1.15, (0, 0, -.04)))); p.turn('pelvis', 5 + 8 * g, 0, 4 * y); p.spine(18 + 16 * g + 4 * y, 0, 8 * y); p.turn('neck_01', -4 - 12 * np.maximum(g, 0)); p.turn('Head', c((0, -10), (.14, -30), (.30, -44), (.42, -40), (.48, -14), (.56, -40), (.62, -16), (.75, -30), (1.15, -10)), 8 - 12 * g + 8 * y, 0)
    for s in 'lr': d = .02 * (s == 'r'); B.hand(p, s, off((0, HANG), (.14 + d, (.86, .12, .24)), (.22 + d, (.80, -.38, .46)), (.30 + d, (.20, -.70, .60 - .14 * (s == 'r'))), (.60, (.10, -.62, .50 - .14 * (s == 'r'))), (.80, (.5, -.4, -.3)), (1.15, HANG)), pole=[(0, (.9, .8, .25)), (.14, (.6, 1, .2)), (.3, (1, .55, .15)), (.6, (1, .55, .15)), (1.15, (.9, .8, .25))], turn=(-6, 0, 0))
    B.feet(p, l=(0, -.05, 0), r=off((0, (0, .10, 0)), (.12, (0, .10, .02)), (.21, (0, -.22, .10)), (.30, (-.02, -.46, 0)), (.78, (-.02, -.46, 0)), (.96, (0, -.14, .06)), (1.15, (0, .10, 0))), tl=[(0, (0, 0, 14)), (.2, (0, 0, 14)), (.34, (26, 0, 14)), (.8, (26, 0, 14)), (1.15, (0, 0, 14))], tr=(0, 0, -16)); q = c((0, 2), (.14, 18), (.32, 42), (.43, 42), (.48, -2), (.56, 16), (.62, -2), (1.15, 2)); jaws(p, q, .25 * q); p.floor('lift', smooth=1, which=X); save(p, 'attack2')
def hit():
    p = B.new(.55); n = p.n; j = snaps(n, [(0, 0), (.02, 1), (.30, .35), (.42, 0)], .07); p.move = np.stack([.05 * j, .09 * j, -.04 - .05 * j], 1); p.turn('pelvis', 4 - 8 * j, 5 * j, 16 * j); p.spine(18 - 26 * j, 14 * j, 22 * j); p.turn('neck_01', -6, 10 * j); p.turn('Head', -10 - 14 * j, 8 + 26 * j, -20 * j)
    elbows(p, np.stack([.40 + .3 * j, .02 - .5 * j, -.74 + .55 * j], 1), np.stack([.40 + .35 * j, .02 + .3 * j, -.74 + .4 * j], 1)); stand(p, np.stack([0 * j, .10 + .1 * j, 0 * j], 1)); jaws(p, 4 + 30 * j, 6 * j); p.floor('lift', smooth=1, which=X); save(p, 'hit')
# ---- its end, its start, its voice
def death():
    """Its strings are cut one by one: the knees, then it catches itself on both blades and hangs there; an arm clicks out; the rest folds up on the floor."""
    p = B.new(2.9); n = p.n; c = lambda *k: curve(n, list(k)); P = rig.head['pelvis'][2]
    p.move = curve(n, off((0, (0, 0, -.04)), (.12, (.02, .08, -.06)), (.40, (.02, .02, -P + .52)), (.55, (.02, -.02, -P + .47)), (1.25, (.02, -.03, -P + .46)), (1.42, (.0, -.10, -P + .34)), (1.62, (-.03, -.16, -P + .16)), (2.9, (-.04, -.17, -P + .12))))
    p.turn('pelvis', c((0, 4), (.12, -8), (.40, 22), (.6, 30), (1.25, 32), (1.65, 86), (2.9, 84)), c((0, 0), (1.25, 0), (1.62, -10), (2.9, -12)), c((0, 0), (.5, -6), (1.3, -4), (1.7, 14), (2.9, 16))); p.spine(c((0, 18), (.12, -10), (.40, 40), (.6, 34), (1.25, 38), (1.5, 24), (1.75, 4), (2.9, 2)), 0, c((0, 0), (1.3, 0), (1.6, -12), (2.9, -12)))
    h = snaps(n, [(0, (-10, 8, 0)), (.05, (-32, 14, 0)), (.42, (26, 4, 0)), (.86, (6, -26, 10)), (1.02, (10, -34, 6)), (1.45, (-22, 10, -30)), (2.25, (-40, 10, -20))], .09); p.turn('neck_01', .4 * h[:, 0], .3 * h[:, 1], .35 * h[:, 2]); p.turn('Head', .6 * h[:, 0], .7 * h[:, 1], .65 * h[:, 2])
    B.hand(p, 'l', off((0, HANG), (.14, (.7, -.4, -.2)), (.40, (.42, -.52, -.62)), (1.3, (.42, -.54, -.60)), (1.5, (.62, -.55, -.10)), (1.75, (.60, -.40, .62)), (2.9, (.60, -.38, .64))), pole=[(0, (.9, .8, .25)), (.4, (.9, .6, .4)), (1.7, (1, .4, .2)), (2.9, (1, .4, .2))], turn=(-6, 0, 0)); B.hand(p, 'r', off((0, HANG), (.14, (.7, -.2, -.3)), (.42, (.42, -.52, -.62)), (1.12, (.42, -.54, -.60)), (1.24, (.74, -.05, -.40)), (1.6, (.70, .10, -.50)), (2.9, (.72, .06, -.52))), pole=[(0, (.9, .8, .25)), (.4, (.9, .6, .4)), (2.9, (.8, .9, .5))], turn=(-6, 0, 0))
    B.feet(p, l=off((0, (0, -.05, 0)), (.40, (.02, .22, .03)), (1.25, (.02, .24, .02)), (1.65, (.05, .52, .0)), (2.9, (.06, .60, .0))), r=off((0, (0, .10, 0)), (.40, (-.02, .34, .03)), (1.25, (-.02, .36, .02)), (1.65, (-.14, .54, .02)), (2.9, (-.18, .62, .0))), tl=[(0, (0, 0, 14)), (.40, (70, 0, 8)), (1.3, (76, 0, 8)), (1.7, (92, 0, 20)), (2.9, (94, 0, 24))], tr=[(0, (0, 0, -20)), (.40, (70, 0, -8)), (1.3, (76, 0, -8)), (1.7, (88, 0, -36)), (2.9, (90, 0, -44))], pole=(.35, -1, -.6))
    q = c((0, 2), (.1, 34), (.4, 8), (.9, 24), (1.3, 6), (1.6, 30), (2.3, 38), (2.9, 40)); jaws(p, q, .2 * q); B.settle(p, 1.5, which=X)
    H = p.world()[1]; t = np.arange(n) / M.FPS   # both arms end flat on the floor, the blades with them
    for sd, t0, T, k in (('l', 1.24, (.60, -.62), .24), ('r', 1.50, (-.78, .10), .16)):
        w = np.clip((t - t0) / k, 0, 1); w = w * w * (3 - 2 * w); sh = H['upperarm_' + sd][-1]; B.reach(p, sd, (sh[0] + T[0] * B.L, sh[1] + T[1] * B.L, .115), w=w, pole=(1, .45, -1.1), turn=(-38, -10, 0))
    save(p, 'death')
def rise():
    """Two blades come up out of the ground, bend over like a spider's legs, stab down, and lift the rest of it out between them."""
    p = B.new(2.5); n = p.n; c = lambda *k: curve(n, list(k))
    p.move = curve(n, off((0, (0, .06, -2.10)), (.42, (0, .06, -1.95)), (.80, (0, .02, -1.42)), (1.0, (0, .0, -1.30)), (1.30, (0, -.05, -.78)), (1.48, (0, -.05, -.70)), (1.85, (0, -.06, -.34)), (2.1, (0, -.02, -.28)), (2.5, (0, 0, -.04)))); p.turn('pelvis', c((0, 0), (.8, 10), (1.3, 36), (1.85, 26), (2.5, 4))); p.spine(c((0, 0), (.7, 6), (1.0, 30), (1.4, 40), (1.9, 34), (2.5, 18)), 0, 0)
    h = snaps(n, [(0, (0, 0, 0)), (.74, (-34, 0, 0)), (.92, (-30, 30, 0)), (1.12, (-30, -26, 16)), (1.62, (-14, 20, -14)), (2.2, (-10, 8, 0))], .08); p.turn('neck_01', .5 * h[:, 0], .3 * h[:, 1], .4 * h[:, 2]); p.turn('Head', .6 * h[:, 0], .7 * h[:, 1], .6 * h[:, 2])
    for s_, k, d in (('r', -1, 0), ('l', 1, .16)):
        B.hand(p, s_, (.40, .02, -.74), pole=(.9, .8, .25), turn=(-6, 0, 0)); w = c((0, 1), (1.85 + d * .5, 1), (2.25 + d * .5, 0), (2.5, 0)); g = (.62 * k, -.30, .36)   # wrists stay a blade's length up; the points are in the ground
        B.reach(p, s_, [(0, (.16 * k, -.02, -.44)), (.12 + d, (.16 * k, -.02, -.20)), (.30 + d, (.18 * k, -.03, .12)), (.50 + d, (.52 * k, -.14, .52)), (.66 + d, g), (1.9, g), (2.5, g)], w, pole=[(0, (.5, 1, -.2)), (.5, (.6, .4, 1)), (1.3, (.5, .5, 1)), (2.5, (.9, .8, .4))], turn=None)
    u = p.move - np.array([0, 0, -.04]); L0 = np.concatenate([u[:, :2] + np.array([0, .12]), u[:, 2:]], 1); wl = c((0, 0), (1.05, 0), (1.46, 1), (2.5, 1))[:, None]; wr = c((0, 0), (1.42, 0), (1.86, 1), (2.5, 1))[:, None]
    Gl = curve(n, off((0, (0, -.2, .3)), (1.2, (.04, -.12, .28)), (1.48, (.02, -.14, 0)), (2.5, (0, -.05, 0)))); Gr = curve(n, off((0, (0, .1, .3)), (1.6, (-.04, .06, .24)), (1.88, (-.02, .10, 0)), (2.5, (0, .10, 0)))); B.feet(p, l=L0 * (1 - wl) + Gl * wl, r=L0 * (1 - wr) + Gr * wr, tl=[(0, (50, 0, 8)), (1.1, (46, 0, 8)), (1.5, (0, 0, 14)), (2.5, (0, 0, 14))], tr=[(0, (50, 0, -8)), (1.5, (46, 0, -8)), (1.9, (0, 0, -20)), (2.5, (0, 0, -20))])
    q = c((0, 0), (.9, 6), (1.2, 30), (1.4, 0), (1.7, 24), (2.1, 4), (2.5, 2)); jaws(p, q, .2 * q); save(p, 'rise')
def scream():
    p = B.new(2.2); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.26, -.8), (.42, 1), (1.6, .95), (2.2, 0)); u = np.maximum(g, 0); d = np.maximum(-g, 0); sh = wave(n, 30) * u; h = clicks(n, 61, .3, (5, 12, 10)) * u[:, None]
    p.move = np.stack([0 * g, -.10 * u + .04 * d, -.04 - .10 * d - .08 * u], 1); p.turn('pelvis', 4 + 6 * u, 0, 0); p.spine(18 + 14 * d - 6 * u + sh, h[:, 1] * .3, 0); p.turn('neck_01', -6 + 12 * d - 4 * u); p.turn('Head', -10 + 14 * d - 14 * u + 1.4 * sh + .5 * h[:, 0], 8 * (1 - u) + h[:, 1], .8 * h[:, 2])
    for s_ in 'lr': B.hand(p, s_, np.stack([.40 + .42 * u - .2 * d, .02 + .10 * u - .5 * d, -.74 + .72 * u + .3 * d], 1), pole=np.stack([.9 - .1 * u, .8 - .5 * u, .25 + .9 * u], 1), turn=np.stack([-6 + 2 * sh, 0 * u, 0 * u], 1))
    stand(p); jaws(p, 2 + 46 * u + 2.5 * sh, 12 * u); p.floor('lift', smooth=1, which=X); save(p, 'scream')
if __name__ == '__main__':
    idle(); idle2(); walk(); walk2(); chase("run", 3.3, 21, .32, .40, .26, 30, 71, .085); chase("sprint", 6.0, 19, .42, .48, .42, 44, 72, .13); attack(); attack2(); hit(); death(); rise(); scream()
    path = sys.argv[-1]
    if path.endswith('.glb'): os.environ.setdefault('HOLLOW_WORK', os.path.expanduser('~/work')); M.finish(rig, done, path, ms, 'ashen', 1.85, out)
    else: bpy.ops.wm.save_as_mainfile(filepath=out)
