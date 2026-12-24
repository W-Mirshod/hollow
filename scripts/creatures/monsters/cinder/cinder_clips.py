# blender -b --factory-startup -P cinder_clips.py -- <in: work/<x>_clips.blend> <out.blend> : the Cinder's moves. Burnt alive and not finished:
# it holds its raw arms off its body, shakes, gasps, and runs with them flung out behind it.
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.expanduser('~/kit/repo-scripts')]
import motion as M; from motion import curve, wave, murmur, twitch, spring; from body import Body, plant
src, out = sys.argv[sys.argv.index('--') + 1 :][:2]; bpy.ops.wm.open_mainfile(filepath=src); bpy.context.scene.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; far = next((o for o in ms if o.name.endswith('_lod')), ms[0]); rig = M.Rig(arm, far); B = Body(rig); done = []
def jaw(p, x): B.bone(p, 'jaw', np.interp(x, [-8, 4, 24, 30], [-30, -13, 5, 9]))   # it was sculpted screaming: 20 is that, 4 slack, -6 a bite
def shiver(p, seed, k=1.0):
    """Every raw nerve: a fast fine tremble in the arms and head that comes and goes."""
    n = p.n; g = .45 + .55 * np.clip(murmur(n, seed, 1, 1, 3) + .3, 0, 1)
    for i, b in enumerate(('lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r')): c = max(2, round(n / 30 * (9 + i))); p.turn(b, wave(n, c, i * .3) * 1.7 * k * g, 0, wave(n, c + 1, i * .17) * 1.4 * k * g)
    p.turn('Head', wave(n, max(2, round(n / 30 * 8)), .2) * .9 * k * g, wave(n, max(2, round(n / 30 * 7)), .6) * .9 * k * g, 0); return p
def save(p, name, speed=0.0): p.write(name, speed); done.append(name)
off = lambda *a: [(t, v) for t, v in a]

# ---- idle: stooped, arms held off the body, heaving for air; now and then the whole back seizes
def idle():
    p = B.new(4); n = p.n; br = wave(n, 3); B.shift(p, np.stack([.018 * wave(n, 1), -.02 + .008 * wave(n, 2, .2), -.045 + .008 * br], 1)); sz = twitch(n, [2.55, 2.78], [9, 5], .22)
    p.turn('pelvis', 4, 2.2 * wave(n, 1), 3 * wave(n, 1, .1)); p.spine(24 + 4 * br - sz, 4 * wave(n, 1, .05), 0); p.turn('neck_01', -10 - 2 * br); p.turn('Head', -12 + 3 * wave(n, 1, .3) - sz * 1.6, 9 + 5 * wave(n, 1, .55), 5 * wave(n, 1, .2)); B.feet(p, r=(-.03, .07, 0), tr=(0, 0, -14), tl=(0, 0, 8))
    for s, d in (('l', 0), ('r', .13)): u = murmur(n, 5 + ord(s), .03); B.hand(p, s, np.stack([.52 + u, -.12 - .05 * br + u - .012 * sz, -.70 + .03 * br + .012 * sz], 1), pole=(.8, .7, .1), turn=(-14, 0, 0))
    jaw(p, 4 + 4 * wave(n, 3, .2) + sz * .8); shiver(p, 3); p.close(); save(p, 'idle')
def idle2():
    p = B.new(5); n = p.n; br = wave(n, 5); up = curve(n, off((0, 0), (1.7, 0), (2.0, 1), (3.5, 1), (4.4, 0), (5, 0))); w = up
    B.shift(p, np.stack([.02 * wave(n, 1), .03 - .05 * w, -.13 + .09 * w + .006 * br], 1)); p.turn('pelvis', 14 - 10 * w, 3 * wave(n, 1), 0); p.spine(46 - 40 * w + 3 * br, -6 + 4 * w, -7 + 7 * w); p.turn('neck_01', 6 - 18 * w); p.turn('Head', 10 - 34 * w + twitch(n, 2.05, 6), 12 - 26 * w, 0); B.feet(p, l=(.04, 0, 0), r=(-.05, .1, 0), tr=(0, 0, -16), tl=(0, 0, 10))
    for s in 'lr': B.hand(p, s, np.stack([.22 + .5 * w, -.42 + .5 * w, -.62 + .0 * w + .02 * br], 1), pole=(1, .5, .2 * 1), turn=(-20, 0, 0))
    jaw(p, 2 + 3 * br + 15 * w); shiver(p, 8, 1.3); p.close(); save(p, 'idle2')
# ---- on its feet
def arms_off(p, w=.75, seed=1, back=.05, out_=.5, up=-.68, loop=True):
    n = p.n
    for s in 'lr': u = murmur(n, seed + ord(s), .07, 1, 2); B.hand(p, s, np.stack([out_ + u, back + u * 1.5, up + .4 * u], 1), pole=(.8, .7, .1), turn=(-12, 0, 0), w=w)
def walk(name, base, seed, n=None, lean=10, **k):
    p = rig.take(base, n); p.spine(lean, 0, 0); p.turn('neck_01', -lean * .5); p.turn('Head', -lean * .4 + murmur(p.n, seed, 5, 1, 2), murmur(p.n, seed + 1, 9, 1, 2), 0); arms_off(p, seed=seed, **k); jaw(p, 5 + murmur(p.n, seed, 4, 1, 3)); shiver(p, seed); v = p.lock_steps(); p.close(3); plant(B, p, v); p.floor('lift', loop=True); save(p, name, v)
def sprint(v=5.4, T=20):
    """Bent double and thrown forward, arms flung out behind it like burning rags; every second stride the right leg nearly gives."""
    N = 2 * T + 1; p = B.r.still(N); f = wave(N, 4, .1); t = np.arange(N) / (N - 1); give = np.exp(-(((t - .60 + .5) % 1 - .5) / .075) ** 2)
    p.move = np.stack([.025 * wave(N, 2, .1), 0 * t - .02, -.085 + .035 * f - .075 * give], 1); p.turn('pelvis', 17 + 5 * give, 4 * wave(N, 2, .05), 9 * wave(N, 2, .0))
    p.spine(27 + 4 * f + 9 * give, -5 * wave(N, 2), -15 * wave(N, 2, .0)); p.turn('neck_01', -20 - 4 * give); p.turn('Head', -20 + 4 * wave(N, 4, .4) - 10 * give, 9 * wave(N, 1) + 4 * wave(N, 2, .2), 5 * wave(N, 2, .5)); B.stride(p, v, 2)
    for s, ph in (('l', 0), ('r', .37)): a, b = wave(N, 2, ph), wave(N, 4, ph + .2); B.hand(p, s, np.stack([.46 + .10 * a + .06 * b, .70 + .08 * b - .22 * give * (s == 'r'), -.18 + .20 * a + .06 * b], 1), pole=(.6, -.1, 1), turn=np.stack([22 + 16 * b, 0 * b, 10 * a], 1))
    jaw(p, 12 + 5 * f + 4 * give); shiver(p, 4, .8); p.close(2); p.floor('lift', loop=True, smooth=1); save(p, 'sprint', v)
def run(v=3.1, T=21):
    """The same thing with less left in it: a lurching, broken run, one arm out in front feeling for you."""
    N = 2 * T + 1; p = B.r.still(N); f = wave(N, 4, .1); t = np.arange(N) / (N - 1); give = np.exp(-(((t - .35 + .5) % 1 - .5) / .08) ** 2)
    p.move = np.stack([.04 * wave(N, 2, .1), 0 * t, -.09 + .025 * f - .05 * give], 1); p.turn('pelvis', 10, 6 * wave(N, 2, .05), 8 * wave(N, 2)); p.spine(24 + 4 * f + 8 * give, 5 * wave(N, 1) - 5 * wave(N, 2), 10 - 12 * wave(N, 2))
    p.turn('neck_01', -14); p.turn('Head', -16 + 4 * f, 12 + 6 * wave(N, 1), -8); B.stride(p, v, 2, front=.30, back=.40, lift=.26, x=.6)
    a, b = wave(N, 2), wave(N, 4, .2); B.hand(p, 'l', np.stack([.20 + .08 * a, -.78 + .08 * b, .02 + .10 * a], 1), pole=(.8, .3, -.6), turn=np.stack([-24 + 10 * b, 0 * a, 8 * a], 1)); B.hand(p, 'r', np.stack([.52 + .06 * b, .34 + .16 * a, -.55 + .08 * b], 1), pole=(.8, .3, .3), turn=(10, 0, 0))
    jaw(p, 9 + 5 * f); shiver(p, 6); p.close(2); p.floor('lift', loop=True, smooth=1); save(p, 'run', v)
# ---- blows (the hit lands at .5 s of the clip; the game cuts them at 1.2 s)
def attack():
    """Throws the right claw over the top and rakes it down through you, the whole body after it."""
    p = B.new(1.4); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.30, -1), (.50, 1), (.72, 1.12), (1.4, 0))
    p.move = curve(n, off((0, (0, 0, -.05)), (.28, (-.03, .12, -.03)), (.50, (.02, -.30, -.17)), (.75, (.03, -.36, -.22)), (1.4, (0, 0, -.05)))); p.turn('pelvis', 6 + 9 * np.maximum(g, 0), 0, 14 * g); p.spine(16 + 24 * g, -8 * np.minimum(g, 0) * -1, 26 * g); p.turn('neck_01', -8 - 6 * g - 8 * np.maximum(g, 0)); p.turn('Head', -10 - 22 * np.maximum(g, 0), 10 * g, -22 * g)
    B.hand(p, 'r', off((0, (.45, .0, -.68)), (.16, (.62, .25, .1)), (.33, (.42, .22, .72)), (.43, (.25, -.45, .66)), (.50, (.05, -.92, .02)), (.60, (-.25, -.66, -.60)), (.80, (-.28, -.42, -.74)), (1.4, (.45, .0, -.68))), pole=[(0, (.8, .7, .1)), (.33, (1, .3, .2)), (.5, (.7, .3, .3)), (1.4, (.8, .7, .1))], turn=[(0, (-12, 0, 0)), (.33, (34, 0, 0)), (.47, (-38, 0, 0)), (.8, (-30, 0, 0)), (1.4, (-12, 0, 0))])
    B.hand(p, 'l', off((0, (.52, -.05, -.68)), (.33, (.5, -.62, -.1)), (.52, (.7, .45, -.3)), (.8, (.72, .35, -.45)), (1.4, (.52, -.05, -.68))), pole=(.8, .7, .1), turn=(-12, 0, 0))
    B.feet(p, l=off((0, (0, 0, 0)), (.24, (0, .02, 0)), (.38, (0, -.26, .10)), (.50, (.02, -.46, 0)), (.98, (.02, -.46, 0)), (1.18, (0, -.2, .07)), (1.4, (0, 0, 0))), r=[(0, (0, .06, 0)), (.36, (0, .06, 0)), (.55, (0, .12, .07)), (.95, (0, .12, .07)), (1.4, (0, .06, 0))], tr=[(0, (0, 0, -12)), (.36, (0, 0, -12)), (.55, (30, 0, -12)), (.95, (30, 0, -12)), (1.4, (0, 0, -12))])
    jaw(p, c((0, 4), (.3, 16), (.5, 20), (.8, 12), (1.4, 4))); shiver(p, 21, .6); p.floor('lift', smooth=1); save(p, 'attack')
def attack2():
    """Falls on you: both arms come up from behind it and round, and the teeth go in after them."""
    p = B.new(1.4); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.27, -1), (.50, 1), (.85, 1), (1.4, 0))
    p.move = curve(n, off((0, (0, 0, -.05)), (.27, (0, .14, -.12)), (.50, (0, -.38, -.10)), (.85, (0, -.42, -.16)), (1.4, (0, 0, -.05)))); p.turn('pelvis', 6 + 10 * g, 0, 0); p.spine(18 + 20 * g + 4 * twitch(n, [.62, .78], 1), 0, 4 * twitch(n, [.6, .74, .88], 1)); p.turn('neck_01', -2 - 3 * g); p.turn('Head', c((0, -14), (.27, -40), (.46, -44), (.56, -14), (.66, -32), (.76, -12), (1.4, -14)), 14 * twitch(n, [.6, .74, .88], 1), 0)
    for s in 'lr':
        d = .03 * (s == 'r'); B.hand(p, s, off((0, (.5, 0, -.68)), (.27 + d, (.72, .55, -.05)), (.40 + d, (.78, -.28, .34)), (.50 + d, (.18, -.82, .10)), (.62, (.02, -.62, -.04)), (.85, (.04, -.58, -.10)), (1.4, (.5, 0, -.68))), pole=[(0, (.8, .7, .1)), (.4, (.9, .5, .5)), (.6, (1, .1, .1)), (1.4, (.8, .7, .1))], turn=[(0, (-12, 0, 0)), (.27, (26, 0, 0)), (.5, (-20, 0, 0)), (.62, (-48, 0, 0)), (.85, (-48, 0, 0)), (1.4, (-12, 0, 0))])
    B.feet(p, r=off((0, (0, .06, 0)), (.24, (0, .06, 0)), (.38, (0, -.24, .11)), (.50, (-.02, -.44, 0)), (.98, (-.02, -.44, 0)), (1.18, (0, -.18, .07)), (1.4, (0, .06, 0))), l=[(0, (0, 0, 0)), (.38, (0, 0, 0)), (.55, (0, .05, .08)), (.95, (0, .05, .08)), (1.4, (0, 0, 0))], tl=[(0, (0, 0, 10)), (.38, (0, 0, 10)), (.55, (32, 0, 10)), (.95, (32, 0, 10)), (1.4, (0, 0, 10))], tr=(0, 0, -10))
    jaw(p, c((0, 4), (.27, 24), (.50, 24), (.56, -6), (.64, 14), (.75, -6), (.86, 10), (1.4, 4))); shiver(p, 22, .6); p.floor('lift', smooth=1); save(p, 'attack2')
def hit():
    p = B.new(.55); n = p.n; j = curve(n, off((0, 0), (.09, 1), (.20, .8), (.55, 0))); p.move = np.stack([-.05 * j, .10 * j, -.05 - .07 * j], 1); p.turn('pelvis', 6 - 10 * j, -6 * j, -14 * j); p.spine(18 - 30 * j, -10 * j, -20 * j); p.turn('neck_01', -8 - 12 * j); p.turn('Head', -12 - 26 * j, 16 * j, 18 * j)
    for s, k in (('l', 1), ('r', .7)): B.hand(p, s, np.stack([.5 + .3 * j, -.35 * j * k, -.68 + .55 * j * k], 1), pole=(.8, .7, .1), turn=np.stack([-12 - 40 * j, 0 * j, 0 * j], 1))
    B.feet(p, l=np.stack([0 * j, .0 * j, 0 * j], 1), r=np.stack([0 * j, .06 + .16 * j, 0 * j], 1), tr=(0, 0, -12)); jaw(p, 4 + 22 * j); shiver(p, 23); p.floor('lift', smooth=1); save(p, 'hit')
# ---- its end, its start, its voice
def death():
    """The knees go, it sits down on its heels and over on its back; then, as burnt bodies do, the arms draw slowly up and curl like a boxer's."""
    p = B.new(2.9); n = p.n; c = lambda *k: curve(n, list(k)); h = rig.head; P = h['pelvis'][2]
    p.move = curve(n, off((0, (0, 0, -.05)), (.14, (-.03, .10, -.09)), (.42, (.02, .02, -.34)), (.70, (.03, .12, -P + .34)), (.86, (.04, .22, -P + .24)), (1.12, (.06, .42, -P + .15)), (2.9, (.06, .44, -P + .13))))
    p.turn('pelvis', c((0, 6), (.14, -8), (.42, 8), (.70, -14), (1.12, -84), (1.3, -80), (2.9, -82)), c((0, 0), (.42, 7), (1.12, 5), (2.9, 9)), c((0, 0), (.14, -12), (.7, 10), (1.2, 16), (2.9, 16)))
    p.spine(c((0, 18), (.14, -14), (.42, 34), (.70, 26), (.98, 30), (1.16, -10), (1.3, 0), (2.2, 5), (2.9, 6)), c((0, 0), (.4, -10), (1.1, 4), (2.9, 3)), 0); p.turn('neck_01', c((0, -8), (.14, -20), (.5, 24), (.95, 26), (1.18, -22), (1.34, -14), (1.75, -38), (2.9, -40)))
    p.turn('Head', c((0, -12), (.14, -30), (.5, 18), (.95, 20), (1.18, -30), (1.34, -16), (1.75, -42), (2.9, -44)), c((0, 0), (.5, 14), (1.2, -8), (2.9, 14)), c((0, 0), (1.2, 10), (2.9, 24)))
    for s_, d in (('l', 0), ('r', .06)): B.hand(p, s_, off((0, (.5, 0, -.68)), (.14, (.72, -.30, -.2)), (.45 + d, (.55, .1, -.70)), (.80, (.75, .15, -.45)), (1.12 + d, (.88, -.08, .05)), (1.32 + d, (.88, -.02, -.08)), (1.6 + d, (.80, -.08, -.12)), (2.35 + d, (.30, -.55, -.16)), (2.9, (.22, -.56, -.02))), pole=[(0, (.8, .7, .1)), (1.0, (.5, .1, -.9)), (1.7, (.6, .1, -.9)), (2.9, (1, .4, -.7))], turn=[(0, (-12, 0, 0)), (1.2, (10, 0, 0)), (1.7, (6, 0, 0)), (2.4, (-52, 0, 0)), (2.9, (-58, 0, 0))])
    B.feet(p, l=off((0, (0, 0, 0)), (.45, (0, 0, 0)), (.75, (.05, .02, 0)), (1.1, (.10, -.16, .02)), (1.5, (.13, -.30, 0)), (2.9, (.14, -.32, 0))), r=off((0, (0, .06, 0)), (.45, (0, .10, .02)), (.75, (-.03, .06, .02)), (1.1, (-.06, -.24, .04)), (1.45, (-.05, -.44, 0)), (2.9, (-.05, -.47, 0))), tl=[(0, (0, 0, 10)), (1, (0, 0, 14)), (1.6, (-10, 0, 40)), (2.9, (-10, 0, 46))], tr=[(0, (0, 0, -12)), (.6, (24, 0, -12)), (1.1, (0, 0, -14)), (1.6, (-14, 0, -34)), (2.9, (-14, 0, -38))], pole=(.75, -1, .5))
    jaw(p, c((0, 4), (.14, 24), (.5, 6), (1.1, 22), (1.5, 12), (2.3, 18), (2.9, 20))); q = B.r.still(n); shiver(p, 31, .5); B.settle(p, .85, which=B.body); save(p, 'death')
def rise():
    """Out of the ground: one hand breaks through, then the other; it hauls its chest up between them, gets a foot out, and stands up shaking."""
    p = B.new(2.6); n = p.n; c = lambda *k: curve(n, list(k)); S = rig.head['upperarm_l'][2]
    p.move = curve(n, off((0, (0, .10, -2.34)), (.34, (0, .10, -1.88)), (.62, (.02, .06, -1.60)), (.95, (.05, -.02, -1.22)), (1.28, (.05, -.06, -.86)), (1.55, (.06, -.10, -.62)), (1.85, (.02, -.12, -.44)), (2.2, (0, -.04, -.20)), (2.6, (0, 0, -.05))))
    p.turn('pelvis', c((0, 0), (.6, 8), (1.0, 30), (1.5, 44), (1.9, 30), (2.6, 6)), c((0, 0), (.95, 8), (1.4, -8), (2.6, 0)), c((0, 0), (.6, -12), (1.1, 12), (1.6, -6), (2.6, 0))); p.spine(c((0, 0), (.6, 10), (1.0, 40), (1.6, 44), (2.1, 34), (2.6, 18)), 0, c((0, 0), (.6, -10), (1.1, 10), (2.6, 0)))
    p.turn('neck_01', c((0, -20), (.7, -26), (1.1, -34), (1.8, -18), (2.6, -8))); p.turn('Head', c((0, -10), (.6, -30), (.85, -34), (1.2, -26), (1.8, -10), (2.6, -12)), c((0, 0), (.8, 10), (1.3, -10), (2.6, 0)) + 5 * twitch(n, [.78, 1.02, 2.1], 1), 0)
    gl, gr = np.array([.44, -.42, .05]), np.array([-.40, -.50, .05])
    for s_, g, t0, up in (('r', gr, .16, (-.24, -.12)), ('l', gl, .42, (.24, -.10))):
        B.hand(p, s_, [(0, (.14, -.1, .8)), (.5, (.14, -.2, .9)), (1.0, (.5, -.3, -.5)), (2.6, (.5, 0, -.68))], pole=(.8, .5, .1), turn=(-12, 0, 0))
        w = c((0, 0), (t0, 0), (t0 + .3, 1), (1.62 + .12 * (s_ == 'l'), 1), (2.05 + .1 * (s_ == 'l'), 0), (2.6, 0)); tr = [(0, (g[0] * .6, g[1] * .5, -.5)), (t0, (g[0] * .7, g[1] * .7, -.25)), (t0 + .13, (g[0] * .85, g[1] * .85, .34)), (t0 + .32, tuple(g)), (1.9, tuple(g)), (2.6, tuple(g))]
        B.reach(p, s_, tr, w, pole=(.9, .8, .5), turn=[(0, (-170, 0, 0)), (t0 + .13, (-150, 0, 0)), (t0 + .32, (-86, 0, 0)), (2.6, (-86, 0, 0))])
    under = p.move - np.array([0, 0, -.05]); z = lambda *k: curve(n, list(k))[:, None]
    L = np.concatenate([under[:, :2] + np.array([0, .15]), under[:, 2:]], 1); wl = z((0, 0), (1.40, 0), (1.95, 1), (2.6, 1)); wr = z((0, 0), (1.0, 0), (1.42, 1), (2.6, 1)); Gl = curve(n, off((0, (0, .1, 0)), (1.7, (.03, .15, .18)), (2.0, (0, .05, 0)), (2.6, (0, 0, 0)))); Gr = curve(n, off((0, (0, -.2, .2)), (1.15, (-.02, -.12, .24)), (1.44, (-.02, -.22, 0)), (2.15, (-.02, -.22, 0)), (2.38, (0, -.06, .06)), (2.6, (0, .06, 0))))
    B.feet(p, l=L * (1 - wl) + Gl * wl, r=L * (1 - wr) + Gr * wr, tl=[(0, (50, 0, 8)), (1.5, (46, 0, 8)), (2.0, (0, 0, 10)), (2.6, (0, 0, 10))], tr=[(0, (50, 0, -8)), (1.1, (40, 0, -8)), (1.44, (0, 0, -12)), (2.6, (0, 0, -12))])
    jaw(p, c((0, 0), (.6, 4), (.85, 20), (1.3, 10), (1.7, 18), (2.6, 4))); shiver(p, 41); save(p, 'rise')
def scream():
    p = B.new(2.4); n = p.n; c = lambda *k: curve(n, list(k)); g = c((0, 0), (.32, -.7), (.52, 1), (1.65, .92), (2.4, 0)); sh = wave(n, 34) * np.maximum(g, 0)
    p.move = np.stack([0 * g, -.04 * g, -.05 - .10 * np.maximum(-g, 0) - .03 * np.maximum(g, 0)], 1); p.turn('pelvis', 6 - 10 * g, 0, 0); p.spine(18 - 34 * g + .8 * sh, 3 * wave(n, 2) * np.maximum(g, 0), 0); p.turn('neck_01', -8 - 6 * g); p.turn('Head', -12 - 16 * g + 1.6 * sh, 6 * wave(n, 3) * np.maximum(g, 0), 0)
    for s_ in 'lr': u = murmur(n, 50 + ord(s_), .05); q = np.maximum(g, 0); r = np.maximum(-g, 0); B.hand(p, s_, np.stack([.5 + .34 * q - .25 * r + u, .0 + .34 * q - .45 * r, -.68 + .46 * q + .15 * r + u], 1), pole=(.8, .7, .1), turn=np.stack([-12 + 34 * q - 30 * r + 3 * sh, 0 * q, 0 * q], 1))
    B.feet(p, r=(0, .06, 0), tr=(0, 0, -12), tl=(0, 0, 10)); jaw(p, 4 + 26 * np.maximum(g, 0) + 1.5 * sh); shiver(p, 51, 1.2); p.floor('lift', smooth=1); save(p, 'scream')
if __name__ == '__main__':
    idle(); idle2(); walk('walk', 'c_walk', 11); walk('walk2', 'a_limp', 12, lean=16); run(); sprint(); attack(); attack2(); hit(); death(); rise(); scream()
    path = sys.argv[-1]
    if path.endswith('.glb'): os.environ.setdefault('HOLLOW_WORK', os.path.expanduser('~/work')); M.finish(rig, done, path, ms, 'cinder', 2.0, out)
    else: bpy.ops.wm.save_as_mainfile(filepath=out)
