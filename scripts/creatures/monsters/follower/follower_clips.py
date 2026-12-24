# blender -b --factory-startup -P follower_clips.py -- <in.blend> <out.blend> [out.glb] [clip,clip] : every move of the Follower, keyed by script.
# It is patient: nothing moves that does not have to. The head is held by the world, not by the neck; the arms hang dead; the feet land toe first.
# The body faces -Y, its left is +X. The ball of a planted foot is the anchor, so nothing slides.
import bpy, sys, os, json, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ.get('AI', '') + '/..']; from motion import *
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ms = [o for o in bpy.data.objects if o.type == 'MESH']; lod = next((o for o in ms if o.name.endswith('_lod')), ms[0]); near = next(o for o in ms if o is not lod or len(ms) == 1)
only = a[3].split(',') if len(a) > 3 else None
r = Rig(arm, lod); hd = r.head; S = {'l': 1, 'r': -1}; HIP = hd['thigh_l'][2]; LEG = np.linalg.norm(hd['calf_l'] - hd['thigh_l']) + np.linalg.norm(hd['foot_l'] - hd['calf_l'])
C = json.load(open(os.path.join(HERE, 'follower_motion.json')))   # what has to be fitted to the finished body: how far the arms come in, the way fingers curl
def ang(b, t): v = r.head[t] - r.head[b]; return np.degrees(np.arctan2(abs(v[0]), -v[2]))
def per(u, keys):
    """A periodic curve over the phase 0..1 from [(phase, value), ...]."""
    k = [(p + i, v) for i in range(3) for p, v in keys]; t = curve(901, k, fps=300); return np.interp(np.asarray(u) % 1 + 1, np.arange(901) / 300, t)
def lspring(x, *k): y = spring(x[:-1], *k, loop=True); return np.concatenate([y, y[:1]])
def hang(p, inw=None, sw=None, bend=None, wrist=0., curl=None, drop=3.):
    """Dead arms: they hang from the shoulders by the world's plumb line, whatever the chest does. sw: swing per side (degrees, + back)."""
    inw = C['arm_out'] if inw is None else inw; bend = C['elbow'] if bend is None else bend
    for s in 'lr': p.turn('clavicle_' + s, y=S[s] * drop, first=True)
    D, _ = p.world()
    for s in 'lr':
        k = lambda v: v[s] if isinstance(v, dict) else v
        up = ang('upperarm_' + s, 'lowerarm_' + s) - np.asarray(k(inw), float); w = 0 if sw is None else k(sw)
        p.d['upperarm_' + s] = mul(tr(D['clavicle_' + s]), rot('x', np.broadcast_to(w, p.n)), rot('y', np.broadcast_to(S[s] * up, p.n)))
        fo = ang('lowerarm_' + s, 'hand_' + s) - up - C['fore_out']; p.set('lowerarm_' + s, x=-np.asarray(k(bend), float), y=S[s] * fo); p.set('hand_' + s, x=np.asarray(k(wrist), float) + C['hand_x'], y=S[s] * C['hand_y'], z=S[s] * C['hand_z'])
        fingers(p, s, C['curl'] if curl is None else k(curl))
    return p
def fingers(p, s, deg): ax = C['curl_axis']; p.set('fingers_' + s, x=np.multiply(deg, ax[0]), y=np.multiply(deg, ax[1] * S[s]), z=np.multiply(deg, ax[2] * S[s])); return p
def gaze(p, x=0., y=0., z=0., neck=.45):
    """The head's own direction in the world: x down, y tilted to its left, z turned to its left. The neck takes its share."""
    p.d['neck_01'] = I3[None].repeat(p.n, 0); p.d['Head'] = I3[None].repeat(p.n, 0); D, _ = p.world(); want = np.broadcast_to(eul(np.add(x, C['chin']), y, z), (p.n, 3, 3)); P = D['spine_03']; half = slerp(P, want, neck); p.d['neck_01'] = mul(tr(P), half); p.d['Head'] = mul(tr(half), want); return p
def level(p, k=1., kx=1.):
    """Hold the head bone still in space: the body moves under it."""
    _, H = p.world(); h = H['Head']; d = h - h.mean(0); p.move[:, 2] -= k * d[:, 2]; p.move[:, 0] -= kx * d[:, 0]; p.move[:, 1] -= kx * d[:, 1]; return p
def foot(p, s, ball, pitch=0., yaw=0., out=.12, toe=None):
    """Ankle from the ball of the foot; pitch: heel up; the toes stay flat while it is planted."""
    pitch = np.broadcast_to(np.asarray(pitch, float), p.n); T = mul(rot('z', np.broadcast_to(yaw, p.n)), rot('x', pitch)); an = np.broadcast_to(ball, (p.n, 3)) + app(T, hd['foot_' + s] - hd['ball_' + s]); p.leg(s, an, T, (S[s] * out, -1, 0)); p.set('ball_' + s, x=-pitch if toe is None else toe); return p
def stand(p, x=.15, yaw=6., split=.0, pitch=None):
    for s in 'lr': b = hd['ball_' + s].copy(); b[0] = S[s] * x; b[1] = hd['ball_' + s][1] + S[s] * split; foot(p, s, b, 0 if pitch is None else pitch[s], S[s] * yaw)
    return p
def coat(p, loop=False, air=0., follow=.75, freq=1.7, damp=.32, extra=None):
    """The skirts: each follows its thigh on a spring, blown back by the air it walks through."""
    D, _ = p.world()
    for s in 'lr':
        rel = mul(tr(D['pelvis']), D['thigh_' + s]); v = rel[:, :, 2]; px = np.degrees(np.arctan2(-v[:, 1], v[:, 2])); py = np.degrees(np.arctan2(v[:, 0], v[:, 2]))   # the thigh's pitch and spread inside the pelvis
        tilt = np.degrees(np.arctan2(-D['pelvis'][:, 1, 2], D['pelvis'][:, 2, 2])); t = follow * px + air - .35 * tilt
        q = (lspring if loop else spring)(t, freq, damp); q = np.minimum(q, px * .92 + 10) if follow else q    # a thigh that swings forward always lifts the front panel
        if extra is not None: q = q + extra
        p.set('coat_' + s, x=q, y=.5 * py + S[s] * -2.)
    return p
def report(name, p, V=0.):
    D, H = p.world(); h = H['Head']; z = p.skin(None, (D, H))[..., 2].min(1); o = f'[check] {name}: head height +-{100 * np.ptp(h[:, 2]):.1f} cm, side {100 * np.ptp(h[:, 0]):.1f}, skin low {100 * z.min():.1f}..{100 * z.max():.1f} cm'
    if V:
        for s in 'lr': b = H['ball_' + s]; g = b[:, 2] < b[:, 2].min() + .012; y = b[:, 1] - V * np.arange(p.n) / FPS; o += f' slide {s} {max([100 * np.ptp(y[i:i + L]) for i, L in ([(i, L) for i, L in spans(g[:-1]) if i + L < p.n])] or [0]):.2f} cm'
        for s in 'lr': k = np.linalg.norm(H['foot_' + s] - H['thigh_' + s], axis=1); o += f' reach {s} {k.max() / LEG:.3f}'
    print(o)
def gait(name, n, V, duty, drop, lift, width, lean, twist, look, bob=.006, sway=.012, land=16., off=40., arms=None, air=3., yc=.02, bendk=None, headk=1., k0=.7, k1=.8, hips=2., armlead=0., split=1., curl=None, inw=None, headsway=0.):
    ph = np.arange(n) / (n - 1); T = (n - 1) / FPS; p = r.still(n); c = np.cos(2 * np.pi * ph); mid = np.cos(2 * np.pi * (ph - duty / 2))
    p.move[:, 2] = -drop - bob * np.cos(4 * np.pi * (ph - duty / 2 + .25)); p.move[:, 0] = sway * mid
    p.set('pelvis', x=lean * .35, y=-hips * mid, z=-twist * c); D, _ = p.world(); e = (lean * .65) / 3
    for b, w in (('spine_01', .3), ('spine_02', .35), ('spine_03', .35)): p.set(b, x=lean * .65 * w, y=hips * mid * w * 1.1, z=twist * c * w * 1.12)
    gaze(p, *look); level(p, headk)
    if headsway: p.move[:, 0] += headsway * mid
    steps = {}
    for s, o in (('l', 0.), ('r', .5)):
        u = (ph + o) % 1; w = np.clip((u - duty) / (1 - duty), 0, 1); Ts = T * (1 - duty); L = V * T * duty; h = w * w; q = h * w
        y = np.where(u < duty, V * T * (u - duty / 2), (2 * q - 3 * h + 1) * L / 2 + (q - 2 * h + w) * Ts * V * k0 - (3 * h - 2 * q) * L / 2 + (q - h) * Ts * V * k1) + yc
        pit = per(u, [(0, land), (.10 * duty / .6, land * .45), (.26 * duty / .6, 0), (.52 * duty, 0), (.8 * duty, off * .42), (duty, off), (duty + (1 - duty) * .16, off * 1.12), (duty + (1 - duty) * .62, 4), (duty + (1 - duty) * .85, land * .8)])
        z = lift * np.where(u < duty, 0, np.sin(np.pi * w ** .8) ** 1.25); b = np.stack([np.full(n, S[s] * width), hd['ball_' + s][1] + y, hd['ball_' + s][2] + z], 1)
        toe = np.where(u < duty, -pit, -pit * np.exp(-w * 7)); steps[s] = (b, pit, toe, u < duty)
    # low enough that no planted leg is pulled straight (it would drag its foot)
    for _ in range(60):
        _, H = p.world(); far = max(np.linalg.norm(b + app(mul(rot('z', np.full(n, S[s] * 4.)), rot('x', pit)), hd['foot_' + s] - hd['ball_' + s]) - H['thigh_' + s], axis=1)[st].max() for s, (b, pit, toe, st) in steps.items())
        if far < .982 * LEG: break
        p.move[:, 2] -= .004
    print('[check]', name, 'hips', round(float(-p.move[:, 2].mean()), 3), 'm under standing')
    for s, (b, pit, toe, st) in steps.items(): foot(p, s, b, pit, S[s] * 4., toe=toe)
    D, _ = p.world(); fwd = {s: np.degrees(np.arctan2(-D['thigh_' + s][:, 1, 2], D['thigh_' + s][:, 2, 2])) for s in 'lr'}
    al = arms or 0.; jig = {s: lspring(al * fwd['r' if s == 'l' else 'l'], .9, .3) - armlead for s in 'lr'}
    hang(p, sw=jig, bend=None if bendk is None else {s: bendk + .25 * (jig[s] - jig[s].mean()) for s in 'lr'}, curl=curl, inw=inw); coat(p, True, air)
    p.write(name, V); report(name, p, V); return p

# ---- standing. The feet are together, the arms hang, the smile waits.
def pose(n, look=(6, 5, 0), drop=.012, hunch=5., breath=0.): 
    p = r.still(n); t = np.arange(n) / max(1, n - 1); b = np.sin(2 * np.pi * t * max(1, round(n / FPS / 4))) * breath; p.move[:, 2] = -drop; p.set('pelvis', x=-1.); p.spine(x=hunch + b); gaze(p, *look); return p
def idle():
    n = 262; T = [0, 5.0, 6.5, 7.75, 8.2, 8.7]; k = curve(n, list(zip(T, (0, 0, 1, 1.03, .0, 0))))
    p = pose(n, (6 + 5 * k, 5 + 50 * k, 3 * k), breath=.35); p.spine(y=2.5 * k); stand(p); hang(p, sw=.4 * wave(n, 2), curl=C['curl'] + 4 * curve(n, [(0, 0), (5.6, 0), (6.6, -3), (8.4, 1), (8.7, 0)])); coat(p, True, 0, .75); p.close(3); p.write('idle'); report('idle', p)
def idle2():
    n = 196; k = curve(n, [(0, 0), (1.2, 0), (2.5, 1), (4.3, 1), (5.6, 0), (6.5, 0)]); f = curve(n, [(0, 0), (2.2, 0), (3.6, 1), (4.4, 1), (5.4, 0), (6.5, 0)]); late = curve(n, [(0, 0), (2.0, 0), (3.0, 1), (4.6, 1), (5.9, 0), (6.5, 0)])
    p = pose(n, (6 + 9 * late, 5 - 20 * late, -13 * late), breath=.3); p.spine(z=-3 * k); stand(p, split=.02); hang(p, sw={'l': 0., 'r': -13 * k}, bend={'l': C['elbow'], 'r': C['elbow'] + 62 * k}, wrist={'l': 0., 'r': -14 * f}, curl={'l': C['curl'], 'r': C['curl'] * (1 - f) + (-16 * f) + 9 * k * (1 - f)}); coat(p, True); p.close(3); p.write('idle2'); report('idle2', p)
def walk(): gait('walk', 34, 1.30, .60, .02, .050, .115, 4, 7, (7, 7, 0), arms=.09, air=2, land=12, off=52, yc=.05)
def walk2(): gait('walk2', 37, 1.70, .57, .10, .060, .11, 13, 10, (9, 24, 0), bob=.004, sway=.008, land=20, off=46, arms=.05, air=3, armlead=5, hips=3)
def run(): gait('run', 23, 4.30, .37, .11, .20, .105, 20, 14, (8, 9, 0), bob=.022, sway=.006, land=10, off=52, arms=.10, air=13, yc=.05, k0=.35, k1=.45, armlead=6, hips=2, headk=.9, bendk=14)
def sprint(): gait('sprint', 19, 6.00, .31, .13, .27, .10, 29, 16, (8, 14, 0), bob=.028, sway=.004, land=8, off=58, arms=.12, air=20, yc=.09, k0=.25, k1=.35, armlead=24, hips=2, headk=.9, bendk=22, curl=-6)

# ---- striking: the game stretches either into .9 s and lands the blow at a third of it
def wrists(p, s, keys, pole): p.arm(s, curve(p.n, [(t, np.array([S[s] * x, y, z])) for t, (x, y, z) in keys]), np.multiply(pole, (S[s], 1, 1))); return p
def rest_wrist(s): q = pose(1); stand(q); hang(q); _, H = q.world(); h = H['hand_' + s][0]; return (S[s] * h[0], h[1], h[2])
def attack():
    """One long arm: nothing, then it is at your throat, and closes."""
    n = 28; T = [0, .13, .30, .42, .60, .90]; k = curve(n, list(zip(T, (0, -.18, 1, 1.03, .7, 0)))); g = curve(n, [(0, 0), (.13, -.5), (.24, .2), (.31, 1), (.6, 1), (.9, 0)])
    p = pose(n, (6 + 7 * k, 5 + 22 * np.maximum(k, 0), 0)); p.move[:, 2] -= .13 * np.maximum(k, 0); p.move[:, 1] -= .20 * k; p.turn('pelvis', x=8 * k, z=14 * k); p.spine(x=17 * k, z=20 * k); gaze(p, 6 + 7 * k, 5 + 24 * np.maximum(k, 0), 0)
    st = curve(n, [(0, 0), (.10, 0), (.28, 1), (.55, 1), (.80, 0), (.9, 0)]); up = curve(n, [(0, 0), (.10, 0), (.19, 1), (.28, 0), (.55, 0), (.68, .5), (.80, 0), (.9, 0)])
    for s in 'lr': b = hd['ball_' + s][None].repeat(n, 0); b[:, 0] = S[s] * .13; f = s == 'r'; b[:, 1] += (-.40 * st if f else 0); b[:, 2] += .06 * up * f; foot(p, s, b, 12 * up if f else curve(n, [(0, 0), (.15, 0), (.32, 30), (.55, 28), (.85, 0), (.9, 0)]), S[s] * 6)
    hang(p, sw={'l': 9 * k, 'r': 0.}, curl={'l': C['curl'], 'r': 0.}); q = p.copy(); w0 = rest_wrist('r')
    wrists(q, 'r', [(0, w0), (.13, (w0[0] + .05, w0[1] + .16, w0[2] + .10)), (.21, (w0[0] + .02, -.42, 1.52)), (.30, (.06, -1.02, 1.64)), (.42, (.03, -1.00, 1.62)), (.60, (.10, -.62, 1.60)), (.90, w0)], (.9, .35, -.55)); m = curve(n, [(0, 0), (.08, 1), (.72, 1), (.9, 0)]); p.mix(q, m, ['upperarm_r', 'lowerarm_r'])
    p.set('hand_r', x=curve(n, [(0, C['hand_x']), (.13, 14), (.27, -30), (.34, 4), (.6, 8), (.9, C['hand_x'])]), y=-C['hand_y'], z=-C['hand_z']); fingers(p, 'r', curve(n, [(0, C['curl']), (.13, 2), (.25, -24), (.32, 52), (.6, 58), (.9, C['curl'])])); coat(p, False, extra=None); p.write('attack'); report('attack', p)
def attack2():
    """Both hands take the head, gently, from the sides; its own comes down to look."""
    n = 28; k = curve(n, [(0, 0), (.12, -.15), (.30, 1), (.60, 1.0), (.90, 0)]); d = curve(n, [(0, 0), (.24, 0), (.46, 1), (.62, 1), (.90, 0)])
    p = pose(n); p.move[:, 2] -= .15 * np.maximum(k, 0) + .05 * d; p.move[:, 1] -= .16 * k; p.turn('pelvis', x=9 * k); p.spine(x=21 * k + 9 * d); gaze(p, 6 + 12 * k + 6 * d, 5 - 34 * d, 0)
    for s in 'lr': b = hd['ball_' + s][None].repeat(n, 0); b[:, 0] = S[s] * .15; b[:, 1] += -.16 * S[s] * curve(n, [(0, 0), (.1, 0), (.28, 1), (.62, 1), (.84, 0), (.9, 0)]); b[:, 2] += .05 * curve(n, [(0, 0), (.1, 0), (.19, 1), (.28, 0), (.62, 0), (.73, .8), (.84, 0), (.9, 0)]); foot(p, s, b, 0 if s == 'l' else curve(n, [(0, 0), (.3, 22), (.6, 22), (.85, 0), (.9, 0)]), S[s] * 6)
    hang(p); q = p.copy(); o = .012
    for s in 'lr':
        w0 = rest_wrist(s); wrists(q, s, [(0, w0), (.12, (w0[0] + .10, w0[1] + .06, w0[2] + .08)), (.21, (.62, -.46, 1.60)), (.30, (.155, -.78, 1.70)), (.46, (.135, -.74, 1.71)), (.62, (.14, -.68, 1.72)), (.90, w0)], (1, .3, -.25))
    p.mix(q, curve(n, [(0, 0), (.08, 1), (.72, 1), (.9, 0)]), [b + s for b in ('upperarm_', 'lowerarm_') for s in 'lr'])
    for s in 'lr': p.set('hand_' + s, x=curve(n, [(0, C['hand_x']), (.2, -28), (.32, -10), (.6, -10), (.9, C['hand_x'])]), y=S[s] * curve(n, [(0, C['hand_y']), (.2, -14), (.31, 16), (.6, 16), (.9, C['hand_y'])]), z=S[s] * C['hand_z']); fingers(p, s, curve(n, [(0, C['curl']), (.2, -24), (.31, 34), (.6, 40), (.9, C['curl'])]))
    coat(p); p.write('attack2'); report('attack2', p)
def hit():
    """The body hardly cares. The head is knocked round, stays there, and comes back smiling."""
    n = 31; k = curve(n, [(0, 0), (.08, 1), (.22, .55), (1.0, 0)]); h = curve(n, [(0, 0), (.09, 1), (.15, 1.0), (.42, .93), (.90, 0), (1.0, 0)]); p = pose(n); p.move[:, 1] += .035 * k; p.spine(x=-7 * k, z=9 * k); gaze(p, 6 - 10 * h, 5 - 26 * h, -58 * h, neck=.3)
    stand(p); sw = spring(-9 * k, 1.5, .25); hang(p, sw={'l': sw, 'r': sw * .6}); coat(p, extra=spring(5 * k, 2., .3)); p.write('hit'); report('hit', p)
def lying(p, k, y0):
    """Turn the whole body about its heels, k 0 (upright) .. 1 (flat on its back)."""
    R = rot('x', -90. * k); piv = np.array([0, y0, 0.]); D = p.d['pelvis']; h = r.head['pelvis'] + p.move; p.d['pelvis'] = mul(R, D); p.move = piv + app(R, h - piv) - r.head['pelvis']; return p
def on_floor(p, w, parts=('spine', 'pelvis', 'thigh', 'calf', 'foot', 'neck', 'Head')):
    z = p.skin(parts)[..., 2].min(1); up = np.where(w > .999, -z, np.maximum(0, -z)); up = np.convolve(np.pad(up, 2, mode='edge'), np.ones(5) / 5, 'valid'); p.move[:, 2] += up; return p
def arms_down(p, w, x=.50, out=(.80, .74)):
    """Arms that have fallen lie on the ground beside the body: wrist, hand and fingers each just clear of it."""
    D, H = p.world(); w = np.broadcast_to(np.asarray(w, float), p.n)
    for i, s in enumerate('lr'):
        sh = H['upperarm_' + s]; reach = np.linalg.norm(hd['lowerarm_' + s] - hd['upperarm_' + s]) + np.linalg.norm(hd['hand_' + s] - hd['lowerarm_' + s]); t = sh.copy(); t[:, 0] = S[s] * (abs(hd['upperarm_' + s][0]) + reach * [.42, .30][i]); t[:, 1] = sh[:, 1] - reach * [.86, .92][i]; t[:, 2] = C['wrist_floor']
        q = p.copy(); q.arm(s, t, (S[s] * .6, .1, .12)); p.mix(q, w, ['upperarm_' + s, 'lowerarm_' + s]); D, _ = p.world()
        # the hand goes on the way the arm points, laid level with the floor
        a = norm(app(D['lowerarm_' + s], hd['hand_' + s] - hd['lowerarm_' + s])); a[:, 2] = np.maximum(a[:, 2], -.02); a = norm(a); b = norm(hd['fingers_' + s] - hd['hand_' + s]); up = np.broadcast_to(np.array([0, -1., 0]), a.shape)   # at rest the back of the hand looks forward (-Y); lying, it looks up
        def fr(u, k): k = norm(k - u * (k * u).sum(-1, keepdims=True)); return np.stack([u, k, np.cross(u, k)], -1)
        R = mul(fr(a, np.broadcast_to(np.array([0, 0, 1.]), a.shape)), tr(fr(np.broadcast_to(b, a.shape), up))); flat = mul(tr(D['lowerarm_' + s]), R); p.d['hand_' + s] = slerp(p.d['hand_' + s], flat, w)
    return p
HEEL = max(v[1] for v in r.V[[o.startswith(('foot', 'ball', 'calf')) for o in r.own]] if v[2] < .08)
def death():
    """It looks up, as if someone had called. Then it goes over backwards like a post, smiling, and the arms arrive late."""
    n = 85; t = np.arange(n) / FPS; look = curve(n, [(0, 0), (.45, 1), (2.8, 1)]); t0, t1 = .42, 1.30; u = np.clip((t - t0) / (t1 - t0), 0, 1); k = np.where(u < 1, .06 * u + .94 * (np.sinh(2.6 * u) / np.sinh(2.6)) ** 1.25, 1); bounce = np.where(t > t1, np.exp(-(t - t1) * 9) * np.abs(np.sin((t - t1) * 13)), 0)
    p = r.still(n); p.move[:, 2] = -.012 * (1 - u); p.set('pelvis', x=-1 * (1 - u)); buck = curve(n, [(0, 0), (.42, 0), (.75, 1), (1.2, .25), (1.34, 0), (2.8, 0)]); p.spine(x=5 - 8 * look + 9 * curve(n, [(0, 0), (.9, 0), (1.25, 1), (1.42, 0), (2.8, 0)]) + 2.5 * bounce); D, _ = p.world()
    hx = curve(n, [(0, 6 + C['chin']), (.45, -24), (.9, -10), (1.27, 14), (1.36, -16), (1.5, 5), (1.75, -3), (2.8, -2)]); hz = curve(n, [(0, 0), (1.5, 0), (2.25, 30), (2.8, 34)]); hy = curve(n, [(0, 5), (.45, 12), (1.4, 4), (2.3, 9), (2.8, 9)])
    p.set('neck_01', x=hx * .4, z=hz * .35); p.set('Head', x=hx * .6, y=hy, z=hz * .65)
    for s in 'lr': b = hd['ball_' + s][None].repeat(n, 0); b[:, 0] = S[s] * curve(n, [(0, .15), (1.0, .15), (1.5, .19), (2.8, .20)]); foot(p, s, b, 0, S[s] * curve(n, [(0, 6), (1.2, 6), (1.7, 26 if s == 'l' else 17), (2.8, 28 if s == 'l' else 18)]))
    hang(p); lying(p, k + .010 * bounce, HEEL); p.move[:, 2] += .02 * bounce
    late = curve(n, [(0, 0), (.45, 0), (1.0, .25), (1.30, .55), (1.52, 1), (2.8, 1)]); D, _ = p.world()
    for s in 'lr': p.set('foot_' + s, x=curve(n, [(0, 0), (.42, 0), (1.2, 20), (1.7, 34), (2.8, 36)]), z=0)
    on_floor(p, np.where(t > t1 + .03, 1., 0.) * (bounce < .02)); arms_down(p, np.clip(late * 1.02, 0, 1))
    for s in 'lr': fingers(p, s, curve(n, [(0, C['curl']), (1.1, C['curl']), (1.4, C['lie_curl']), (1.52, C['lie_curl'] - 8), (2.0, C['lie_curl'] + 5), (2.8, C['lie_curl'])]))
    coat(p, False, 0, .5, extra=curve(n, [(0, 0), (.6, 0), (1.15, -10), (1.4, 6), (1.8, 2), (2.8, 2)])); p.write('death'); report('death', p); return p
def rise(end):
    """From the ground: the feet draw in, the hips go up, the chest is pulled after them, and the head, hanging back, comes last."""
    n = 94; t = np.arange(n) / FPS; p = r.still(n); q0 = {b: end.d[b][-1:] for b in end.d}; T = [0, .55, 1.05, 1.55, 2.1, 2.6, 3.1]
    # the pelvis: from lying (turned back 90) up over the feet; its path in y runs from where the fall left it to the place above the feet
    _, E = end.world(); pe = E['pelvis'][-1]; pr = r.head['pelvis']; f0 = hd['ball_l'][1]
    y = curve(n, list(zip(T, (pe[1], pe[1] - .02, pe[1] - .28, .36 + pr[1], .10 + pr[1], pr[1], pr[1])))); z = curve(n, list(zip(T, (pe[2], pe[2], .52, .86, 1.16, pr[2] - .02, pr[2] - .012))))
    p.move[:, 1] = y - pr[1]; p.move[:, 2] = z - pr[2]; p.set('pelvis', x=curve(n, list(zip(T, (-90, -86, -58, -34, -14, -3, -1)))))
    p.spine(x=curve(n, [(0, 0), (.55, -4), (1.05, -52), (1.5, -78), (2.0, -66), (2.5, -14), (2.75, 6), (3.1, 5)]), y=curve(n, [(0, 0), (1.1, 5), (1.9, -6), (2.6, 0), (3.1, 0)]))
    hx = curve(n, [(0, -2), (.5, -4), (1.1, -34), (1.8, -56), (2.45, -62), (2.7, -50), (2.98, 3 + C['chin']), (3.1, 1 + C['chin'])]); hy = curve(n, [(0, 9), (1.0, 0), (2.2, 22), (2.75, 34), (3.1, 5)]); hz = curve(n, [(0, 34), (.5, 30), (1.1, 0), (3.1, 0)])
    p.set('neck_01', x=hx * .45, z=hz * .35); p.set('Head', x=hx * .55, y=hy, z=hz * .65)
    for s in 'lr':
        d = 0 if s == 'l' else .22; fe = E['ball_' + s][-1]; b0 = np.array([S[s] * .15, hd['ball_' + s][1], hd['ball_' + s][2]]); b = curve(n, [(0, fe), (.10 + d, fe), (.32 + d, (fe * .45 + b0 * .55) + np.array([0, 0, .10])), (.52 + d, b0 + np.array([0, 0, .0])), (3.1, b0)]); De, _ = end.world()
        w = curve(n, [(0, 0), (.08 + d, 0), (.50 + d, 1), (3.1, 1)]); flat = rot('z', np.full(n, S[s] * 6.)); T_ = slerp(np.repeat(De['foot_' + s][-1:], n, 0), flat, w); an = b + app(T_, hd['foot_' + s] - hd['ball_' + s]); p.leg(s, an, T_, (S[s] * curve(n, [(0, .3), (1.2, .55), (2.4, .12), (3.1, .12)])[:, None] * np.array([1, 0, 0]) + np.array([0, -1, .0]) + np.array([0, 0, 1.]) * curve(n, [(0, 1.5), (.8, 1.2), (1.6, .3), (2.2, 0), (3.1, 0)])[:, None])); p.set('ball_' + s)
    on_floor(p, np.zeros(n)); hang(p, inw=curve(n, [(0, 24), (1.6, 22), (2.7, C['arm_out']), (3.1, C['arm_out'])]), curl=curve(n, [(0, C['lie_curl']), (1.0, C['lie_curl']), (1.7, 26), (2.4, 30), (3.1, C['curl'])]))
    lie = curve(n, [(0, 1), (.9, 1), (1.75, 0), (3.1, 0)]); arms_down(p, lie); z_ = p.skin(('hand', 'fingers', 'lowerarm'))[..., 2].min(1); print('[check] rise hands low', round(float(z_.min()), 3))
    coat(p, False, 0, .8, extra=curve(n, [(0, 2), (3.1, 0)])); p.write('rise'); report('rise', p)
CL = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise']; W = only or CL
for c in CL[:-2]:
    if c in W: globals()[c]()
if 'death' in W or 'rise' in W:
    e = death()
    if 'rise' in W: rise(e)
ORDER = [c for c in CL if c in bpy.data.actions]
if len(a) > 2 and a[2] != '-': finish(r, ORDER, a[2], [near] + ([lod] if lod is not near else []), 'follower', 2.6, a[1])
else:
    for x in list(bpy.data.actions):
        if x.name not in ORDER: bpy.data.actions.remove(x)
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
