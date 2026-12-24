# body.py : shorthand over motion.py for a two-legged creature. Hands are placed from the shoulder in the chest's own axes, in arm lengths
# (out to its side, back, up), feet from where they stand, so a pose reads like a drawing.
import numpy as np, motion as M
from motion import curve, wave, murmur, twitch, spring, eul, mul, app, rot
def snaps(n, keys, d=.075, over=.14, loop=False):
    """Holds each value, then jumps to the next in d seconds, a little too far, and settles: something dry that moves by clicks."""
    t = np.arange(n) / M.FPS; v = np.array([k[1] for k in keys], float); flat = v.ndim == 1; v = v.reshape(len(keys), -1); o = np.repeat(v[:1], n, 0)
    for i in range(1, len(keys)):
        u = np.clip((t - keys[i][0]) / d, 0, None); e = np.where(u < 1, u * u * (3 - 2 * u), 1) + np.where(u >= 1, over * np.exp(-(u - 1) * 1.1) * np.sin(np.minimum(u - 1, 6) * 2.4), 0); o = o + (v[i] - v[i - 1]) * e[:, None]
    return o[:, 0] if flat else o
def keyed(n, v, loop=False): return curve(n, v, loop) if isinstance(v, list) else v
def blend(a, b, w):
    """M.slerp over time without changing its mind half way about which way round to go (that shows as a flip in one frame)."""
    qa, qb = M.same_side(M.m2q(a)), M.same_side(M.m2q(b)); w = np.asarray(w, float).reshape(-1, 1) * np.ones((len(qa), 1)); d = (qa * qb).sum(-1, keepdims=True)
    if (d * (w * (1 - w) + 1e-6)).sum() < 0: qb, d = -qb, -d
    d = np.clip(d, -.9999, 1); th = np.arccos(d); s = np.sin(th); near = s < 1e-4; s = np.where(near, 1, s); q = np.where(near, (1 - w) * qa + w * qb, (np.sin((1 - w) * th) * qa + np.sin(w * th) * qb) / s); return M.q2m(q / np.linalg.norm(q, axis=-1, keepdims=True))
class Body:
    def __init__(s, rig):
        s.r = rig; h = rig.head; s.L = np.linalg.norm(h['lowerarm_l'] - h['upperarm_l']) + np.linalg.norm(h['hand_l'] - h['lowerarm_l']); s.leg = h['thigh_l'][2] - h['foot_l'][2]; s.H = rig.V[:, 2].max(); s.body = tuple(b for b in rig.names if not b.startswith(('lowerarm', 'hand')))   # what may not sink: blades may
    def new(s, sec): return s.r.still(int(round(sec * M.FPS)) + 1)
    def hand(s, p, sd, off, pole=(.35, 1, -.25), turn=None, w=1.0, loop=False):
        """Wrist at `off` (arm lengths, from the shoulder, chest axes; x is outwards on either side), blended over what is there by w."""
        k = np.array([1 if sd == 'l' else -1, 1, 1]); D, H = p.world(); C = D['spine_03']; o = np.broadcast_to(keyed(p.n, off, loop), (p.n, 3)) * k * s.L; q = np.broadcast_to(keyed(p.n, pole, loop), (p.n, 3)) * k
        old = {b: p.d[b + sd].copy() for b in ('upperarm_', 'lowerarm_', 'hand_')}; t = H['upperarm_' + sd] + app(C, o); p.arm(sd, t, app(C, q))
        p.d['hand_' + sd] = np.repeat(M.I3[None], p.n, 0)
        if turn is not None: a = np.broadcast_to(keyed(p.n, turn, loop), (p.n, 3)) * np.array([1, k[0], k[0]]); p.turn('hand_' + sd, a[:, 0], a[:, 1], a[:, 2])
        if np.ndim(w) or w < 1:
            for b, v in old.items(): p.d[b + sd] = blend(v, p.d[b + sd], np.broadcast_to(np.asarray(w, float), (p.n,)))
        return p
    def feet(s, p, l=(0, 0, 0), r=(0, 0, 0), tl=(0, 0, 0), tr=(0, 0, 0), loop=False, pole=(.15, -1, 0)):
        """Ankles moved from where they stand (metres; x to its left, y back, z up), feet turned (degrees; +x toes down)."""
        for sd, o, t in (('l', l, tl), ('r', r, tr)):
            o, t = np.broadcast_to(keyed(p.n, o, loop), (p.n, 3)), np.broadcast_to(keyed(p.n, t, loop), (p.n, 3)); p.leg(sd, s.r.head['foot_' + sd] + o, eul(t[:, 0], t[:, 1], t[:, 2]), pole=(pole[0] * (1 if sd == 'l' else -1), pole[1], pole[2]))
        return p
    def shift(s, p, keys, loop=False): p.move = p.move + np.broadcast_to(keyed(p.n, keys, loop), (p.n, 3)); return p
    def bone(s, p, b, x=0, y=0, z=0):
        if b in s.r.names: p.turn(b, x, y, z)   # a bone this rig may not have (jaws on a stand-in)
        return p
    def stride(s, p, v, cycles=1, front=.40, back=.52, lift=.42, x=.45, sides='lr', ph=0.0, toe=48, late=None):
        """Running legs, drawn from the ground up: the planted foot goes back at exactly v (m/s) from `front` metres ahead of the hip to `back`
        behind, then heel up, knee through, down again. p is a loop (last frame = first); x: how far in under the body the feet come (1 = as they stand)."""
        n = p.n - 1; T = n / cycles / M.FPS; d = (front + back) / (v * T); h = s.r.head; W = p.world()[1]
        for sd in sides:
            u = (np.arange(p.n) / n * cycles + (0 if sd == 'l' else .5) + ph) % 1; st = u < d; w = np.clip((u - d) / (1 - d), 0, 1); g = v * T * (1 - d)
            H0, H1, H2, H3 = 2 * w**3 - 3 * w**2 + 1, w**3 - 2 * w**2 + w, -2 * w**3 + 3 * w**2, w**3 - w**2
            y = np.where(st, -front + v * T * u, H0 * back + H1 * g * .8 + H2 * -front + H3 * g * .55); e = np.clip(u / d, 0, 1)
            key = lambda ks, q: np.interp(q, *zip(*ks)) if len(ks) < 3 else pch(ks, q)
            a = np.where(st, -6 + 6 * np.clip(e / .25, 0, 1) + toe * np.clip((e - .5) / .5, 0, 1) ** 1.5, key([(0, toe), (.25, toe + 34), (.5, toe - 4), (.8, -4), (1, -6)], w))
            # The heel comes up over the ball of the foot, which stays exactly where it is on the ground (that is what stops the sliding).
            r = h['ball_' + sd] - h['foot_' + sd]; over = (r - app(eul(np.maximum(a, 0), 0, 0), r)) * (1 - np.where(st, 0, np.clip(w / .3, 0, 1) ** 2 * (3 - 2 * np.clip(w / .3, 0, 1))))[:, None]
            z = np.where(st, 0, key([(0, 0), (.22, .10 + lift * .8), (.42, .09 + lift), (.72, .03 + lift * .5), (1, 0)], w)) + over[:, 2]; y = y + over[:, 1]
            if late is not None: z = z * late; 
            k = 1 if sd == 'l' else -1; f = h['foot_' + sd]; hip = h['thigh_' + sd]; t = np.stack([hip[0] + (f[0] - hip[0]) * x * np.ones(p.n) + 0 * y, hip[1] + y, f[2] + z], 1); p.leg(sd, t, eul(a, 0, 0), pole=(.10 * k, -1, .15))
        return d
    def settle(s, p, t0, ease=.35, smooth=2, which=None):
        """The skin never goes under the floor, and from t0 seconds on it lies on it."""
        z = p.skin(which)[..., 2].min(1); t = np.arange(p.n) / M.FPS; w = np.clip((t - t0) / ease, 0, 1); off = np.maximum(0, -z) * (1 - w) - z * w
        q = np.pad(off, smooth, mode='edge'); p.move[:, 2] += np.convolve(q, np.ones(2 * smooth + 1) / (2 * smooth + 1), 'valid'); return p
    def reach(s, p, sd, at, w=1.0, pole=(.6, 1, .2), turn=None):
        """A wrist held to a place in the world (metres), by w; for hands on the ground."""
        k = 1 if sd == 'l' else -1; old = {b: p.d[b + sd].copy() for b in ('upperarm_', 'lowerarm_', 'hand_')}
        p.arm(sd, np.broadcast_to(keyed(p.n, at), (p.n, 3)), np.broadcast_to(keyed(p.n, pole), (p.n, 3)) * np.array([k, 1, 1]), turn=None if turn is None else eul(*[np.broadcast_to(keyed(p.n, turn), (p.n, 3))[:, i] for i in range(3)]))
        for b, v in old.items(): p.d[b + sd] = blend(v, p.d[b + sd], np.broadcast_to(np.asarray(w, float), (p.n,)))
        return p
def plant(B, p, V, low=.022, rounds=2):
    """After lock_steps: the ankle keeps pace, but the heel rolls up over the ball of the foot, so it is the ball that must stay put. Moves each
    ankle so that its ball goes back at exactly V while it is down, and eases that through the swing. p is a loop (last frame = first)."""
    n = p.n - 1
    for _ in range(rounds):
        for sd in 'lr':
            D, H = p.world(); b = H['ball_' + sd][:n]; g = b[:, 2] < b[:, 2].min() + low; vy = (np.roll(b[:, 1], -1) - np.roll(b[:, 1], 1)) * M.FPS / 2; g &= vy > .35 * V; g = ~M.cyc(~M.cyc(g, 1, True), 1, True); fix = np.zeros((n, 3)); has = g.copy()
            for a, L in M.spans(g):
                if L < 4: has[np.arange(a, a + L) % n] = False; continue
                i = np.arange(a, a + L) % n; t = np.arange(L) - (L - 1) / 2; fix[i, 0] = b[i, 0].mean() - b[i, 0]; fix[i, 1] = b[i, 1].mean() + V * t / M.FPS - b[i, 1]
            for a, L in M.spans(~has):
                if L >= n: continue
                i0, i1 = (a - 1) % n, (a + L) % n
                for k in range(L): u = (k + 1) / (L + 1); u = u * u * (3 - 2 * u); fix[(a + k) % n] = fix[i0] * (1 - u) + fix[i1] * u
            q = H['foot_' + sd][:n] + fix; q = np.concatenate([q, q[:1]]); p.leg(sd, q, D['foot_' + sd], pole=M.knee(D, H, sd))
    return p
def pch(ks, q):
    """Smooth through (place, value) keys, no overshoot."""
    x = np.array([k[0] for k in ks], float); n = 201; g = curve(n, [(a * (n - 1) / M.FPS, b) for a, b in ks]); return np.interp(q, np.linspace(0, 1, n), g)
