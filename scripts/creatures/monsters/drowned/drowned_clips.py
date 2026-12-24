# blender -b --factory-startup -P drowned_clips.py -- <far.blend> <out.blend> <out.glb> [clip,clip]
# The Drowned: a body bound standing in a wide squat, thrown on its belly and carried on bent-back limbs like a spider.
# Every clip is keyed here: hands and feet are planted by IK and slide back at exactly the clip's speed; the head stays level.
import bpy, sys, os, json, math, numpy as np
A = os.environ['AI']; sys.path[:0] = [os.path.expanduser('~/lib/motion-kit'), os.path.dirname(os.path.abspath(__file__)), A, os.path.dirname(A)]
import motion as M
a = sys.argv[sys.argv.index('--') + 1 :]; only = set(a[3].split(',')) if len(a) > 3 else None
bpy.ops.wm.open_mainfile(filepath=a[0]); bpy.context.scene.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; near = [m for m in ms if not m.name.endswith('_lod')] or ms; far = [m for m in ms if m.name.endswith('_lod')] or near
import crawl; from crawl import *
rig = M.Rig(arm, near[0]); Q0 = np.load(os.path.dirname(os.path.abspath(__file__)) + '/stance.npz'); crawl.wear(rig, {b: Q0['D'][i] for i, b in enumerate(r.names)}, {b: Q0['H'][i] for i, b in enumerate(r.names)})
T = lambda n: np.arange(n) / 30.0
CLIPS = {}
def clip(name, speed=0.0, loop=False):
    def d(f):
        CLIPS[name] = (f, speed, loop); return f
    return d
S0 = C.get('scale', 1.0)

@clip('idle', loop=True)
def idle():
    """Dead still, belly on the floor's breath; the head cranks over until the neck should break, listens, snaps back; one hand lifts and slaps down; fingers try the floor."""
    n = 121; b = Beast(n, True); b.z += .010 * wave(n, 2) + murmur(n, 3, .003); b.pitch += 1.5 * wave(n, 2, .1); b.side += murmur(n, 5, 1.2); b.arch += 3 * wave(n, 2, .2)
    b.look[2] += curve(n, [(0, 0), (.9, 0), (.98, 24), (1.3, 27), (1.38, 52), (2.42, 56), (2.5, -20), (2.7, -15), (3.4, -14), (3.48, 0)], True) + murmur(n, 1, 1.2); b.look[1] += curve(n, [(0, 0), (.92, 0), (1.0, 8), (1.38, 16), (2.42, 18), (2.52, -20), (3.4, -18), (3.5, 0)], True); b.look[0] += curve(n, [(0, 0), (1.36, 0), (1.46, -6), (2.42, -6), (2.52, 4), (3.4, 4), (3.5, 0)], True)
    b.jaw += 4 * wave(n, 2, .3) + twitch(n, [.98, 1.4, 2.5, 3.46], [7, 14, 12, 9]) + curve(n, [(0, 0), (1.4, 0), (1.6, 11), (2.4, 13), (2.5, 0)], True); b.roll += twitch(n, [1.0, 1.4, 2.5], [2, 3, -3]); b.y += twitch(n, [1.4, 2.5], .012)
    k = ('arm', 'r'); l = curve(n, [(0, 0), (1.62, 0), (1.72, .10), (1.95, .115), (2.02, 0)], True); b.at[k][:, 2] += l; b.at[k][:, 1] -= curve(n, [(0, 0), (1.62, 0), (1.72, .05), (2.02, 0)], True); b.curl[k] -= l * 260
    for a_ in (2.86, 3.0, 3.14): b.curl['arm', 'l'] -= curve(n, [(0, 0), (a_ - .08, 0), (a_, 13), (a_ + .05, 0)], True)
    return b
def creep(n, cyc_n, speed, duty, ph, lift, low, sway, seed, jit, lurch=0.0):
    """A gait under a body that never glides: it is dragged on in pulls, sags between them, and the back snakes under a still head."""
    b = Beast(n, True); cycle = (n - 1) / 30 / cyc_n; rng = np.random.default_rng(seed); vary = {k: rng.uniform(-1, 1, (cyc_n, 3)) * [jit, jit * .8, .35] for k in b.at}; gait(b, speed, cycle, duty, ph, lift, cyc_n, vary=vary)
    t = np.arange(n) / (n - 1) * cyc_n * 2 * np.pi; b.z += low + sway[3] * np.cos(2 * t + .6); b.side += sway[0] * np.sin(t + .4); b.yaw += -sway[0] * .45 * np.sin(t + .4); b.roll += sway[1] * np.sin(t + 1.2); b.x += sway[2] * np.sin(t + 1.2); b.pitch += sway[4] * np.sin(2 * t); b.wring += sway[1] * .8 * np.sin(t + 2.2)
    b.y += lurch * (np.sin(2 * t) + .32 * np.sin(4 * t)); b.arch += lurch * 60 * np.sin(2 * t + .8); return b, t
@clip('walk', CFG['walk'], True)
def walk():
    """A stalking spider: one limb at a time, long reaches, the back snaking under a head that never moves."""
    n = 49; b, t = creep(n, 2, CFG['walk'], .70, {('leg', 'l'): 0, ('arm', 'l'): .27, ('leg', 'r'): .5, ('arm', 'r'): .77}, {'arm': .24, 'leg': .17}, .0, (10, 6, .035, .012, 1.5), 3, .035, .035)
    b.look[2] += 6 * np.sin(t / 2 + .3) + twitch(n, [.62], 22, .12); b.look[1] += twitch(n, [.62], -9, .12); b.jaw += 4 * np.sin(t) + twitch(n, [.64, 1.2], 12, .1); return b
@clip('run', CFG['run'], True)
def run():
    """The scuttle: opposite limbs together, a blur of elbows, body pressed low, head locked on you."""
    n = 25; b, t = creep(n, 2, CFG['run'], .42, {('leg', 'l'): 0, ('arm', 'l'): .46, ('leg', 'r'): .5, ('arm', 'r'): .96}, {'arm': .20, 'leg': .16}, -.03, (13, 8, .035, .018, 3), 9, .05, .03)
    b.look[2] += 5 * np.sin(t / 2 + 1); b.jaw += 14 + 9 * np.sin(2 * t); b.neckup += 6; return b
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
    """Struck, it folds sideways like wet cloth, one arm torn off the floor, and jerks itself straight again."""
    n = 19; b = Beast(n); k = curve(n, [(0, 0), (.07, 1), (.17, .8), (.27, .88), (.36, .3), (.42, .38), (.6, 0)]); b.roll += k * 22; b.yaw += k * 18; b.z -= k * .06; b.y += k * .16; b.x -= k * .09; b.side -= k * 26; b.look[1] += k * -36; b.look[2] += k * 42; b.look[0] -= k * 12; b.jaw += twitch(n, [.08], 34, .2)
    q = ('arm', 'l'); l = curve(n, [(0, 0), (.09, 1), (.25, .7), (.40, 0)]); b.at[q] += l[:, None] * [-.20, .24, .38]; b.curl[q] -= l * 50; return b
@clip('scream')
def scream():
    """Rises on stiff limbs, the neck pays out, the jaw comes off its hinge, the head shakes too fast to see."""
    n = 67; b = Beast(n); k = curve(n, [(0, 0), (.32, 1.08), (.5, 1), (1.7, 1), (2.2, 0)]); q = curve(n, [(0, 0), (.4, 0), (.5, 1), (1.6, 1), (1.75, 0)]); t = T(n); b.z += k * .17; b.pitch -= k * 24; b.arch -= k * 14; b.neckup += k * 16; b.look[0] -= k * 14; b.jaw += k * 40 + q * 5 * np.sin(t * 61)
    b.look[2] += q * 17 * np.sin(t * 47) + q * 6 * np.sin(t * 13); b.look[1] += q * 11 * np.sin(t * 39 + 1); heave = np.maximum(0, np.sin(t * 13.5)) ** 2; b.arch += q * 7 * heave; b.pitch += q * 5 * heave; b.z -= q * .035 * heave; b.jaw += q * 6 * heave; b.x += q * .012 * np.sin(t * 52); b.side += q * 2.5 * np.sin(t * 44); return b
@clip('death')
def death():
    """The limbs fold, it throws itself over on its back like a poisoned spider, curls, and goes slack."""
    n = 58; b = Beast(n); w = curve(n, [(0, 0), (.12, -14), (.3, 10), (.72, 176), (.82, 184), (.95, 180), (1.9, 180)]); b.roll += w; b.z += curve(n, [(0, 0), (.14, .16), (.3, .02), (.52, .20), (.74, C['dead_z'] - C['hip'] + .02), (.82, C['dead_z'] - C['hip']), (1.9, C['dead_z'] - C['hip'])]); b.x += curve(n, [(0, 0), (.3, .05), (.74, -.42), (1.9, -.42)]) * 1.0
    b.pitch += curve(n, [(0, 0), (.14, -16), (.4, 0), (.74, C['dead_pitch'] - C['pitch']), (1.9, C['dead_pitch'] - C['pitch'])]); b.arch += curve(n, [(0, 0), (.14, -18), (.74, 16), (1.0, 22), (1.4, 2 - C['arch']), (1.9, -C['arch'])]); lk = curve(n, [(0, 0), (.4, 0), (.74, 1), (1.9, 1)])
    b.jaw += curve(n, [(0, 0), (.12, 34), (.5, 20), (1.0, 30), (1.9, 16)]); b.deadlook = lk; b.jerk = twitch(n, [1.02, 1.2, 1.33], [14, -10, 6], .1); b.dead = curve(n, [(0, 0), (.22, .1), (.62, 1), (1.9, 1)]); b.slack = curve(n, [(0, 0), (1.05, 0), (1.62, 1), (1.9, 1)]); return b
@clip('rise')
def rise():
    """Out of the ground or the water: one hand, then the other, flat on the edge; the elbows fold up over it and haul the body after them, the legs come last, one by one."""
    n = 91; b = Beast(n); b.z += curve(n, [(0, -1.72), (.45, -1.62), (.95, -1.34), (1.2, -1.20), (1.32, -1.20), (1.62, -.62), (1.8, -.56), (1.95, -.58), (2.3, -.04), (2.45, .03), (2.7, -.02), (3.0, 0)]); b.pitch += curve(n, [(0, -66), (1.3, -60), (1.75, -34), (2.3, -6), (2.5, 3), (3, 0)]); b.y += curve(n, [(0, .16), (1.2, .16), (1.75, .02), (2.3, -.02), (3, 0)]); b.side += curve(n, [(0, 0), (.8, 8), (1.25, -12), (1.7, 14), (2.1, -8), (2.6, 0)]); b.roll += curve(n, [(0, 0), (.9, 8), (1.4, -10), (1.9, 7), (2.5, 0)]); b.arch += curve(n, [(0, 12), (1.3, 14), (1.8, -8), (2.4, 0)])
    b.look[0] += curve(n, [(0, 34), (1.25, 26), (1.5, -14), (2.3, 0)]); b.look[2] += curve(n, [(0, 0), (1.4, 0), (1.5, 44), (2.05, 40), (2.13, -14), (2.6, -8), (2.7, 0)]); b.look[1] += curve(n, [(0, 0), (1.4, 0), (1.5, 14), (2.05, 12), (2.13, -8), (2.7, 0)]); b.jaw += curve(n, [(0, -8), (1.3, -4), (1.55, 38), (2.2, 26), (2.6, 4), (3, 0)])
    for s, d in (('l', 0), ('r', .36)):
        k = ('arm', s); b.at[k] += curve(n, [(0, [-.42 * SGN[s], .36, -.62]), (.12 + d, [-.42 * SGN[s], .34, -.50]), (.38 + d, [-.34 * SGN[s], .14, .40]), (.52 + d, [-.16 * SGN[s], -.02, .44]), (.62 + d, [0, 0, 0]), (3, [0, 0, 0])]); b.free[k] = curve(n, [(0, 1), (.48 + d, 1), (.62 + d, 0)]); b.wild[k] = flat('arm', s, np.full(n, 10.0), np.full(n, -80.0))
        k = ('leg', s); d2 = 1.72 + d * .95; b.at[k] += curve(n, [(0, [-.34 * SGN[s], -.02, -2.0]), (1.2, [-.34 * SGN[s], -.02, -1.75]), (d2 - .12, [-.30 * SGN[s], .02, -1.0]), (d2 + .14, [-.02 * SGN[s], -.02, .22]), (d2 + .26, [0, 0, 0]), (3, [0, 0, 0])]); b.free[k] = curve(n, [(0, 1), (d2 + .12, 1), (d2 + .26, 0)]); b.wild[k] = flat('leg', s, np.full(n, 40.0), np.full(n, 40.0))
    return b
def lying(k, s):
    """A hand on its back, palm and claws up; a foot rolled out, its sole away."""
    o = SGN[s]; f, q = (np.array([-.75 * o, -.62, .10]), np.array([0, .15, 1.0])) if k == 'arm' else (np.array([-.80 * o, .50, .30]), np.array([.25 * o, .85, -.45])); return mul(frame(f, q), tr((HAND0 if k == 'arm' else FOOT0)[s]))
def die(b, P):
    """On its back the limbs answer to the body, not the floor: curled over the belly, then fallen open and lying on the ground."""
    n = b.n; J = C['curl']; body = lambda: conv(P).skin(('pelvis', 'spine', 'neck', 'clavicle', 'Head', 'jaw'))[..., 2].min(1)
    # the trunk comes down onto the floor and stays on it
    low = body(); w = curve(n, [(0, 0), (.45, 0), (.72, 1), (1.9, 1)]); up = np.maximum(0, .003 - low); P.move[:, 2] += up * (1 - w) - (low - .002) * w; D, H = P.world(); fix = {k: np.zeros(n) for k in b.at}; T = {}
    for (k, s), t in b.at.items():
        base = D['spine_03' if k == 'arm' else 'pelvis']; root = H[('upperarm_' if k == 'arm' else 'thigh_') + s]; q = np.array(J[k]) * [SGN[s], 1, 1]; lag = {('arm', 'l'): 0, ('leg', 'r'): 2, ('arm', 'r'): 4, ('leg', 'l'): 5}[k, s]; late = lambda c_: np.concatenate([np.repeat(c_[:1], lag), c_[:n - lag]])
        inn = root + app(base, q) + np.stack([b.jerk * .004, 0 * b.jerk, b.jerk * .003], 1); out = np.array(C['slack'][k]) * [-SGN[s], 1]; o = np.stack([np.full(n, H['pelvis'][-1, 0] + out[0]), np.full(n, H['pelvis'][-1, 1] + out[1]), np.zeros(n)], 1)
        w = late(b.dead)[:, None]; e = late(b.slack)[:, None]; arcz = np.sin(np.pi * e) * [0, 0, .10]; b.at[k, s] = t * (1 - w) + (inn * (1 - e) + o * e + arcz) * w
        pin = app(base, np.array(J[k + '_pole']) * [SGN[s], 1, 1]); pout = np.array([-SGN[s] * .55, .9, -.25]) if k == 'arm' else np.array([-SGN[s] * 1.0, -.45, .12]); b.pole[k, s] = norm(b.pole[k, s] * (1 - w) + (norm(pin) * (1 - e) + norm(pout) * e) * w)
        W1 = mul(base, eul(J[k + '_turn'][0], J[k + '_turn'][1] * SGN[s], J[k + '_turn'][2] * SGN[s])); T[k, s] = slerp(slerp(flat(k, s, b.turn[k, s], b.curl[k, s]), W1, late(b.dead)), np.repeat(lying(k, s)[None], n, 0), late(b.slack))
        for _ in range(3):   # a hand or foot never under the floor, and on it once it has fallen
            limb(P, k, s, b.at[k, s] + np.stack([0 * fix[k, s], 0 * fix[k, s], fix[k, s]], 1), b.pole[k, s], T[k, s]); g = ground_gap(P, k, s) - .002; hold = np.maximum(late(b.slack) ** 6, (1 - late(b.dead)) ** 6); fix[k, s] += np.where(g < 0, -g, -g * hold)
        # the elbow or knee swings round the limb's own line only as far as it must to stay above the floor
        up_, lo = ('upperarm', 'lowerarm') if k == 'arm' else ('thigh', 'calf'); own = (up_ + '_' + s, up_ + '_tw_' + s, lo + '_' + s); tgt = b.at[k, s] + np.stack([0 * fix[k, s], 0 * fix[k, s], fix[k, s]], 1); e_ = norm(tgt - P.world()[1][up_ + '_' + s]); A = np.arange(-160, 161, 10.0); cost = np.zeros((n, len(A)))
        for i, a_ in enumerate(A): limb(P, k, s, tgt, app(about(e_, np.full(n, np.radians(a_))), b.pole[k, s]), T[k, s]); z_ = conv(P).skin(own)[..., 2].min(1); cost[:, i] = np.maximum(0, .004 - z_) * 400 + (a_ / 60) ** 2
        best = cost[0].copy(); back = []
        for f in range(1, n): m_ = best[None] + ((A[:, None] - A[None]) / 14) ** 2; back.append(m_.argmin(1)); best = m_.min(1) + cost[f]
        i = int(best.argmin()); path = [i]
        for q_ in back[::-1]: i = q_[i]; path.append(i)
        a_ = A[path[::-1]]; pad = np.pad(a_, 3, mode='edge'); a_ = np.convolve(pad, np.ones(7) / 7, 'valid'); limb(P, k, s, tgt, app(about(e_, np.radians(a_)), b.pole[k, s]), T[k, s]); print('[drowned] death', k, s, 'swung by', int(a_.min()), int(a_.max()), 'left under', round(float(conv(P).skin(own)[..., 2].min()), 3))
speeds = {}; made = []
for name, (f, speed, loop) in CLIPS.items():
    if only and name not in only: continue
    b = f(); P = b.solve(1 if name == 'death' else 2, name not in ('death', 'rise'))
    if name == 'death':
        # the head goes with the neck once it is over on its back
        D, _ = P.world(); q = mul(D['spine_03'], eul(*C['dead_head'])); D2 = {k: slerp(D[k], slerp(D['spine_03'], q, np.full(b.n, w_)), b.deadlook) for k, w_ in (('neck_01', .4), ('neck_02', .75), ('Head', 1.0))}; prev = D['spine_03']
        for k in ('neck_01', 'neck_02', 'Head'): P.d[k] = mul(tr(prev), D2[k]); prev = D2[k]
        die(b, P)
    q = conv(P)
    if name == 'death': q.floor('lift', 1)
    if loop: q.close(3) if name == 'idle' else None
    q.write(name, speed); speeds[name] = speed; made.append(name); z = q.skin()[..., 2]; print('[drowned]', name, 'lowest', round(float(z.min()), 3), 'to', round(float(z.min(1).max()), 3), 'top', round(float(z.max(1).mean()), 3), 'gap at the join', round(max(float(np.abs(q.d[k][0] - q.d[k][-1]).max()) for k in q.d), 3) if loop else '')
import hollow_rig as R
if len(a) > 2 and a[2] != '-':
    R.stretch_report(arm, near, [bpy.data.actions[n] for n in made]); M.finish(rig, made, a[2], ms, 'drowned', CFG['height'], a[1])
else: rig.arm['hollow'] = json.dumps({'speeds': {k: round(float(v), 3) for k, v in speeds.items()}}); bpy.ops.wm.save_as_mainfile(filepath=a[1])
