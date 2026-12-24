# motion.py : key a creature's moves by script, over its rig's own axes, or lay changes over a borrowed take.
# The body faces -Y, Z up, its left is +X (as hollow_rig.py stands it). Every rotation is written in the BODY's rest axes, inside its
# parent: +x bends forward (an arm: back; -x lifts it forward), +y leans to its left, +z turns to its left. Whole clips are arrays.
import bpy, math, numpy as np
FPS = 30
I3 = np.eye(3)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def mul(*m):
    o = m[0]
    for x in m[1:]: o = np.matmul(o, x)
    return o
def app(R, v): return np.einsum('...ij,...j->...i', R, v)
def tr(R): return np.swapaxes(R, -1, -2)
def rot(axis, deg):
    """Rotation matrices about an axis by an array of degrees."""
    d = np.radians(np.asarray(deg, float)); c, s = np.cos(d), np.sin(d); o = np.zeros(d.shape + (3, 3)); i = 'xyz'.index(axis); j, k = (i + 1) % 3, (i + 2) % 3
    o[..., i, i] = 1; o[..., j, j] = c; o[..., k, k] = c; o[..., j, k] = -s; o[..., k, j] = s; return o
def eul(x=0, y=0, z=0): return mul(rot('z', z), rot('y', y), rot('x', x)) if any(np.ndim(v) for v in (x, y, z)) else mul(rot('z', z), rot('y', y), rot('x', x))
def q2m(q):
    q = norm(q); w, x, y, z = np.moveaxis(q, -1, 0)
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], -1).reshape(q.shape[:-1] + (3, 3))
def m2q(m):
    t = np.stack([1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2]], -1)
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]; d, e, f = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    q = np.stack([np.stack([t[..., 0], a, b, c], -1), np.stack([a, t[..., 1], d, e], -1), np.stack([b, d, t[..., 2], f], -1), np.stack([c, e, f, t[..., 3]], -1)], -2)
    return norm(np.take_along_axis(q, t.argmax(-1)[..., None, None], -2)[..., 0, :])
def same_side(q):
    q = q.copy()
    for i in range(1, len(q)): q[i] *= np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    return q
def slerp(a, b, w):
    """Between two sets of rotation matrices, w 0..1 (array over frames or a number)."""
    qa, qb = m2q(a), m2q(b); d = (qa * qb).sum(-1, keepdims=True); qb = np.where(d < 0, -qb, qb); d = np.clip(np.abs(d), 0, 1); th = np.arccos(d); w = np.asarray(w, float); w = w.reshape(w.shape + (1,) * (th.ndim - w.ndim))
    s = np.sin(th); near = s < 1e-4; s = np.where(near, 1, s); return q2m(np.where(near, (1 - w) * qa + w * qb, (np.sin((1 - w) * th) * qa + np.sin(w * th) * qb) / s))
def calm(R, cap=30, reach=3):
    """Spreads a turn that happens in one frame over its neighbours until no step is more than `cap` degrees. The ends stay."""
    q = same_side(m2q(np.asarray(R, float))); n = len(q)
    for _ in range(400):
        step = 2 * np.degrees(np.arccos(np.clip(np.abs((q[1:] * q[:-1]).sum(1)), 0, 1))); bad = np.nonzero(step > cap)[0]
        if not len(bad) or n < 4: break
        w = np.zeros(n)
        for i in bad: w[max(1, i + 1 - reach):min(n - 1, i + 1 + reach)] = 1
        w[0] = w[-1] = 0; m = q.copy(); m[1:-1] = q[:-2] + 2 * q[1:-1] + q[2:]; q = q + (m / np.linalg.norm(m, axis=1, keepdims=True) - q) * w[:, None]; q /= np.linalg.norm(q, axis=1, keepdims=True)
    return q2m(q)
def steady(e, p, sure, cap=22):
    """Which way an elbow or knee points (p) while the limb's line (e) swings close past that way: there p jumps to the other side in one frame.
    Measured as an angle in a frame that is carried along with the limb without rolling, the jump becomes a turn over several frames."""
    n = len(e); r = np.empty((n, 3)); r[0] = p[0]
    for i in range(1, n): v = r[i - 1] - e[i] * (r[i - 1] @ e[i]); r[i] = v / max(np.linalg.norm(v), 1e-9)
    s = np.cross(e, r); th = np.unwrap(np.arctan2((p * s).sum(1), (p * r).sum(1)))
    if n < 4 or np.degrees(np.abs(np.diff(th))).max() < cap: return p
    w = np.clip(sure, .02, 1)[:, None] ** 2; x = np.arange(n); K = np.exp(-.5 * ((x[:, None] - x) / 1.6) ** 2) * w[:, 0]; t2 = (K @ th) / K.sum(1); ends = np.minimum(1, np.minimum(x, n - 1 - x) / 4); th = th + (t2 - th) * ends
    for _ in range(600):
        bad = np.nonzero(np.degrees(np.abs(np.diff(th))) > cap)[0]
        if not len(bad): break
        k = np.zeros(n)
        for i in bad: k[max(1, i - 2):min(n - 1, i + 4)] = 1
        m = th.copy(); m[1:-1] = (th[:-2] + 2 * th[1:-1] + th[2:]) / 4; th = th + (m - th) * k
    return norm(r * np.cos(th)[:, None] + s * np.sin(th)[:, None])
def curve(n, keys, loop=False, fps=FPS):
    """A channel from [(second, value), ...]: smooth, no overshoot (monotone cubic); flat where it turns round. Values may be vectors."""
    t = np.arange(n) / fps; k = sorted(keys, key=lambda x: x[0]); x = np.array([a[0] for a in k], float); v = np.array([a[1] for a in k], float); flat = v.ndim == 1; v = v.reshape(len(x), -1)
    if loop: D = n / fps; x = np.concatenate([[x[-1] - D], x, [x[0] + D]]) if x[0] + D - x[-1] > 1e-6 else x; v = np.concatenate([v[-1:], v, v[:1]]) if len(x) > len(v) else v
    if len(x) == 1: o = np.repeat(v, n, 0); return o[:, 0] if flat else o
    h = np.diff(x)[:, None]; s = np.diff(v, axis=0) / h; m = np.zeros_like(v)
    if len(x) > 2:
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]; ok = s[:-1] * s[1:] > 0; a, b = np.where(ok, s[:-1], 1), np.where(ok, s[1:], 1); m[1:-1] = np.where(ok, (w1 + w2) / (w1 / a + w2 / b), 0)
    if loop and len(x) > 2: m[0], m[-1] = m[-2], m[1]
    i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, len(x) - 2); u = np.clip((t - x[i]) / (x[i + 1] - x[i]), 0, 1)[:, None]; H = (x[i + 1] - x[i])[:, None]
    o = (2 * u**3 - 3 * u**2 + 1) * v[i] + (u**3 - 2 * u**2 + u) * H * m[i] + (-2 * u**3 + 3 * u**2) * v[i + 1] + (u**3 - u**2) * H * m[i + 1]; return o[:, 0] if flat else o
def wave(n, cycles, phase=0.0): return np.sin(2 * math.pi * (np.arange(n) / n * cycles + phase))
def murmur(n, seed, amp=1.0, low=1, high=4):
    """Loopable noise: a few whole cycles at random phases."""
    r = np.random.default_rng(seed); c = np.arange(low, high + 1); a = r.uniform(.4, 1, len(c)) / c**.6; return amp * sum(k * wave(n, i, p) for k, i, p in zip(a, c, r.uniform(0, 1, len(c)))) / a.sum()
def twitch(n, at, amp, fall=.18, fps=FPS):
    """Sudden jerks: a list of seconds; up in two frames, ringing down."""
    t = np.arange(n) / fps; o = np.zeros(n)
    for i, a in enumerate(at if np.ndim(at) else [at]): d = t - a; o += np.where(d < 0, np.clip(1 + d / .07, 0, 1), np.exp(-np.maximum(d, 0) / fall) * np.cos(np.maximum(d, 0) * 17)) * (amp if np.ndim(amp) == 0 else amp[i])
    return o
def spring(target, freq=1.4, damp=.35, loop=False, fps=FPS):
    """The target followed by something loose on a spring (Hz, damping): hanging flesh, hooks, chains, a late head."""
    x = np.asarray(target, float); y = x[0].copy() if x.ndim > 1 else float(x[0]); v = y * 0; w = 2 * math.pi * freq; dt = 1 / fps / 8; o = np.empty_like(x)
    for _ in range(4 if loop else 1):
        for i in range(len(x)):
            p, c = x[i - 1] if (i or loop) else x[0], x[i]
            for s in range(8): v = v + (w * w * (p + (c - p) * (s + 1) / 8 - y) - 2 * damp * w * v) * dt; y = y + v * dt
            o[i] = y
    return o

class Rig:
    def __init__(self, arm, mesh):
        self.arm, self.mesh = arm, mesh; B = arm.data.bones; self.names = []
        def walk(b): self.names.append(b.name); [walk(c) for c in b.children]
        [walk(b) for b in B if not b.parent]
        self.parent = {n: B[n].parent.name if B[n].parent else None for n in self.names}
        self.R = {n: np.array(B[n].matrix_local.to_3x3()) for n in self.names}; self.head = {n: np.array(B[n].head_local) for n in self.names}; self.tail = {n: np.array(B[n].tail_local) for n in self.names}
        self.root = self.names[0]
        # the skin, for finding the floor: 4 weights a vertex
        me = mesh.data; g = [x.name for x in mesh.vertex_groups]; self.V = np.array([v.co for v in me.vertices]); self.gi = np.zeros((len(self.V), 4), int); self.gw = np.zeros((len(self.V), 4))
        for v in me.vertices:
            for k, x in enumerate(sorted(v.groups, key=lambda x: -x.weight)[:4]): self.gi[v.index, k] = self.names.index(g[x.group]); self.gw[v.index, k] = x.weight
        self.gw /= np.maximum(self.gw.sum(1, keepdims=True), 1e-6); self.own = np.array([self.names[i] for i in self.gi[:, 0]])
    def still(self, n): return Pose(self, n)
    def take(self, name, n=None, speed=None):
        """A clip already on the rig, as a Pose; n frames or a speed to retime it to (loops keep their join)."""
        act = bpy.data.actions[name]; a, b = [int(round(x)) for x in act.frame_range]; F = b - a + 1; fc = {}
        for c in act.fcurves: fc.setdefault(c.data_path, {})[c.array_index] = c
        n = n or (int(round((F - 1) / speed)) + 1 if speed else F); t = a + np.arange(n) * (F - 1) / max(1, n - 1); p = Pose(self, n)
        for b_ in self.names:
            c = fc.get(f'pose.bones["{b_}"].rotation_quaternion')
            if c: q = np.array([[c[i].evaluate(x) if i in c else float(i == 0) for i in range(4)] for x in t]); p.d[b_] = mul(self.R[b_], q2m(q), self.R[b_].T)
            c = fc.get(f'pose.bones["{b_}"].location')
            if c and b_ == self.root: p.move = app(self.R[b_], np.array([[c[i].evaluate(x) if i in c else 0 for i in range(3)] for x in t]))
        return p

class Pose:
    """n frames: d[bone] its rotation inside its parent (body axes), move the root's shift in metres."""
    def __init__(self, rig, n): self.rig, self.n = rig, n; self.d = {b: np.repeat(I3[None], n, 0) for b in rig.names}; self.move = np.zeros((n, 3))
    def copy(self): p = Pose(self.rig, self.n); p.d = {k: v.copy() for k, v in self.d.items()}; p.move = self.move.copy(); return p
    def turn(self, b, x=0, y=0, z=0, first=False):
        """Add a turn (degrees, numbers or channels) to a bone; first=True applies it in the parent's axes, before what is there."""
        e = np.broadcast_to(eul(x, y, z), (self.n, 3, 3)); self.d[b] = mul(e, self.d[b]) if first else mul(self.d[b], e); return self
    def set(self, b, x=0, y=0, z=0): self.d[b] = np.array(np.broadcast_to(eul(x, y, z), (self.n, 3, 3))); return self
    def spine(self, x=0, y=0, z=0, parts=(('spine_01', .3), ('spine_02', .35), ('spine_03', .35))):
        for b, k in parts: self.turn(b, np.multiply(x, k), np.multiply(y, k), np.multiply(z, k), first=True)
        return self
    def world(self):
        """Every bone's turn from rest and where its head is, all frames."""
        r = self.rig; D, H = {}, {}
        for b in r.names:
            p = r.parent[b]
            if p is None: D[b] = self.d[b]; H[b] = r.head[b] + self.move
            else: D[b] = mul(D[p], self.d[b]); H[b] = H[p] + app(D[p], r.head[b] - r.head[p])
        return D, H
    def tip(self, b, W=None): D, H = W or self.world(); return H[b] + app(D[b], self.rig.tail[b] - self.rig.head[b])
    def at(self, b, point, W=None): D, H = W or self.world(); return H[b] + app(D[b], np.asarray(point, float) - self.rig.head[b])   # a rest-pose point that rides on a bone
    def ik(self, up, lo, end, target, pole, turn=None, soft=.985):
        """Bend a two-bone limb so `end` lands on target [n,3]; pole: the way the knee or elbow points. turn: the end's own turn from rest (kept as it is if None)."""
        r = self.rig; D, H = self.world(); A = H[up]; Dp = D[r.parent[up]]; keep = D[end] if turn is None else np.broadcast_to(turn, (self.n, 3, 3)); u0 = r.head[lo] - r.head[up]; w0 = r.head[end] - r.head[lo]; a, b = np.linalg.norm(u0), np.linalg.norm(w0)
        T = np.broadcast_to(np.asarray(target, float), (self.n, 3)); d = T - A; L = np.linalg.norm(d, axis=1); m = (a + b); s = soft * m; k = m * .999 - s
        L2 = np.where(L > s, s + k * (1 - np.exp(-(L - s) / k)), L); L2 = np.maximum(L2, abs(a - b) * 1.02 + 1e-6); e = norm(d); pole = np.broadcast_to(np.asarray(pole, float), (self.n, 3)); p = norm(pole - e * (pole * e).sum(1, keepdims=True))
        p = steady(e, p, np.linalg.norm(pole - e * (pole * e).sum(1, keepdims=True), axis=1) / np.maximum(np.linalg.norm(pole, axis=1), 1e-9))
        c = np.clip((a * a + L2 * L2 - b * b) / (2 * a * L2), -1, 1)[:, None]; u = e * c + p * np.sqrt(1 - c * c); mid = A + u * a; w = norm(A + e * L2[:, None] - mid)
        ref = -np.eye(3)[1] if up.startswith('thigh') else np.eye(3)[1]
        def frame(x, q): q = norm(q - x * (q * x).sum(-1, keepdims=True)); return np.stack([x, q, np.cross(x, q)], -1)
        Fu = frame(u, p); hinge = Fu[..., 2]; Du = mul(Fu, tr(frame(norm(u0), ref))); Dw = mul(np.stack([w, np.cross(hinge, w), hinge], -1), tr(frame(norm(w0), ref)))   # both halves share the hinge: bent past a right angle, the lower one must not turn over
        self.d[up] = mul(tr(Dp), Du); self.d[lo] = mul(tr(Du), Dw); self.d[end] = mul(tr(Dw), keep); return self
    def leg(self, s, ankle, turn=None, pole=(0, -1, 0)): return self.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, ankle, pole, turn)
    def arm(self, s, wrist, pole=(0, 1, -.3), turn=None): return self.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, wrist, pole, turn)
    def skin(self, which=None, W=None):
        """Where the skin is, all frames [n, verts, 3] (which: regex-free tuple of bone name starts whose vertices to take)."""
        r = self.rig; D, H = W or self.world(); m = np.ones(len(r.V), bool) if which is None else np.array([o.startswith(which) for o in r.own]); o = np.zeros((self.n, m.sum(), 3))
        A = np.stack([D[b] for b in r.names], 1); T = np.stack([H[b] - app(D[b], r.head[b]) for b in r.names], 1); V = r.V[m]
        for k in range(4):
            gi, gw = r.gi[m, k], r.gw[m, k]
            for b in np.unique(gi[gw > 0]): i = np.where((gi == b) & (gw > 0))[0]; o[:, i] += gw[i][None, :, None] * (np.einsum('nij,vj->nvi', A[:, b], V[i]) + T[:, b][:, None])
        return o
    def floor(self, mode='plant', smooth=2, loop=False, which=None):
        """Raise or lower the body so its skin meets the ground: 'plant' always touching, 'lift' never sinking."""
        z = self.skin(which)[..., 2].min(1); off = -z if mode == 'plant' else np.maximum(0, -z)
        if mode == 'lift': off = np.array([off[max(0, i - smooth) : i + smooth + 1].max() for i in range(self.n)])
        if smooth: p = np.concatenate([off[-smooth - 1 : -1], off, off[1 : smooth + 1]]) if loop else np.pad(off, smooth, mode='edge'); off = np.convolve(p, np.ones(2 * smooth + 1) / (2 * smooth + 1), 'valid')
        self.move[:, 2] += off; return self
    def hold_feet(self, sides='lr', at=None):
        """Keep both feet where frame `at` (or their rest place) has them, whatever the body above does."""
        D, H = self.world()
        for s in sides: b = 'foot_' + s; self.leg(s, np.repeat(H[b][at][None], self.n, 0) if at is not None else np.repeat(self.rig.head[b][None], self.n, 0), np.repeat(D[b][at][None], self.n, 0) if at is not None else I3)
        return self
    def hands_up(self, sides='lr', times=2):
        """Hands, and what they hold, stay on top of the ground."""
        for _ in range(times):
            D, Q = self.world()
            for s in sides:
                dig = np.maximum(0, -self.skin(('hand_' + s, 'fingers_' + s, 'lowerarm_' + s))[..., 2].min(1))
                if dig.max() < 1e-4: continue
                w = Q['hand_' + s].copy(); w[:, 2] += np.convolve(np.pad(dig, 2, mode='edge'), np.ones(5) / 5, 'valid') + .3 * dig; self.arm(s, w, Q['lowerarm_' + s] - (Q['upperarm_' + s] + Q['hand_' + s]) / 2, D['hand_' + s])
        return self
    def lock_steps(self, speed=None, low=None, blend=4):
        """A walk on the spot whose planted feet slide back at exactly one speed. Finds each foot's time on the ground, straightens it, eases the
        change through the swing. Returns the speed (m/s). The clip's last frame is its first."""
        n = self.n - 1; size = max(self.rig.head[self.rig.names[-1]][2], self.rig.head['thigh_l'][2], self.rig.V[:, 2].max() * .5)
        def look():   # a foot is down while it goes back at the walk's pace (its height does not tell: a long toe that droops in the swing can hang lower)
            D, H = self.world(); feet = {}; V = []
            for s in 'lr': z = self.skin(('foot_' + s, 'ball_' + s), (D, H))[:n][..., 2].min(1); y = H['foot_' + s][:n, 1]; vy = (np.roll(y, -1) - np.roll(y, 1)) * FPS / 2; g = vy > .6 * np.percentile(vy, 88); feet[s] = (g, z); V += list(vy[g])
            return D, H, feet, V
        D, H, feet, V = look(); high = np.median(np.concatenate([z[g] for g, z in feet.values()]))
        self.move[:, 2] -= high; D, H, feet, V = look()   # so stand the body on the feet that carry it
        V = speed or float(np.median(V)); out = {}
        for s in 'lr':
            g, z = feet[s]; p = H['foot_' + s][:n].copy(); fix = np.zeros((n, 3)); g = ~cyc(~cyc(g, 2, True), 2, True); has = g.copy(); runs = spans(g)
            for a, L in runs:
                if L < 4: has[np.arange(a, a + L) % n] = False; continue
                i = np.arange(a, a + L) % n; t = np.arange(L) - (L - 1) / 2; fix[i, 0] = p[i, 0].mean() - p[i, 0]; fix[i, 1] = p[i, 1].mean() + V * t / FPS - p[i, 1]; fix[i, 2] = np.clip(-z[i], -.09 * size, .09 * size)
            for a, L in spans(~has):
                if L >= n: continue
                i0, i1 = (a - 1) % n, (a + L) % n
                for k in range(L): u = (k + 1) / (L + 1); u = u * u * (3 - 2 * u); fix[(a + k) % n] = fix[i0] * (1 - u) + fix[i1] * u
            u = np.zeros(n)   # through the air the sole clears the ground
            for a, L in spans(~has):
                if L < n: u[np.arange(a, a + L) % n] = np.minimum(1, np.minimum(np.arange(L) + 1, L - np.arange(L)) / 3)
            up = np.maximum(0, .012 * size * u - (z + fix[:, 2])) * (u > 0); up = np.max([np.roll(up, k) for k in (-1, 0, 1)], 0); up = sum(np.roll(up, k) * w for k, w in ((-2, .1), (-1, .2), (0, .4), (1, .2), (2, .1))); fix[:, 2] += up * (u > 0)
            q = p + fix; q = np.concatenate([q, q[:1]]); self.leg(s, q, D['foot_' + s], pole=knee(D, H, s)); out[s] = int(has.sum())
        print('[motion] steps locked at', round(V, 3), 'm/s, frames down', out, 'of', n, 'body lowered by', round(float(high), 3)); return V
    def close(self, k=None):
        """Make a loop's end meet its start: the gap is spread over its last k frames."""
        k = k or max(2, self.n // 5); w = np.zeros(self.n); w[-k:] = np.linspace(0, 1, k); w = w * w * (3 - 2 * w)
        for b in self.d: self.d[b] = slerp(self.d[b], np.repeat(self.d[b][:1], self.n, 0), w)
        self.move += (self.move[0] - self.move[-1]) * w[:, None]; return self
    def mix(self, other, w, bones=None):
        """Towards another pose (or its first frame, if it is a still) by w."""
        w = np.broadcast_to(np.asarray(w, float), (self.n,))
        for b in bones or self.d: o = other.d[b]; self.d[b] = slerp(self.d[b], np.broadcast_to(o if len(o) == self.n else o[:1], (self.n, 3, 3)), w)
        if bones is None: o = other.move; self.move = self.move * (1 - w[:, None]) + (o if len(o) == self.n else o[:1]) * w[:, None]
        return self
    def write(self, name, speed=0.0):
        r = self.rig
        if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
        act = bpy.data.actions.new(name); ad = r.arm.animation_data or r.arm.animation_data_create(); ad.action = act; act.use_fake_user = True
        for b in r.names: r.arm.pose.bones[b].rotation_mode = 'QUATERNION'
        r.arm.pose.bones[r.root].keyframe_insert('rotation_quaternion', frame=0)   # makes the action's slot
        for f in list(act.fcurves): act.fcurves.remove(f)
        def put(path, i, v, group):
            f = act.fcurves.new(path, index=i, action_group=group); f.keyframe_points.add(self.n); c = np.empty(self.n * 2); c[::2] = np.arange(self.n); c[1::2] = v; f.keyframe_points.foreach_set('co', c); f.keyframe_points.foreach_set('interpolation', [1] * self.n); f.update()
        for b in r.names:
            q = same_side(m2q(mul(r.R[b].T, self.d[b], r.R[b])))
            for i in range(4): put(f'pose.bones["{b}"].rotation_quaternion', i, q[:, i], b)
        l = app(r.R[r.root].T, self.move)
        for i in range(3): put(f'pose.bones["{r.root}"].location', i, l[:, i], r.root)
        ad.action = None; r.speeds = getattr(r, 'speeds', {}); r.speeds[name] = round(float(speed), 3); print('[motion] wrote', name, self.n, 'frames', f'{speed:.2f} m/s' if speed else ''); return act
def ks(*k): return [(t, np.array(v, float)) for t, v in k]
def strikes(p, H):
    """When each foot of a walk comes down (frames)."""
    o = {}
    for s in 'lr': z = p.skin(('foot_' + s, 'ball_' + s))[:-1, :, 2].min(1); g = z < .02 * H; o[s] = max((L, i) for i, L in spans(g))[1] if g.any() else 0
    return o
def thud(n, at, freq=1.7, damp=.22):
    """1 at a footfall, ringing down, round the loop."""
    t = ((np.arange(n) - at) % (n - 1)) / FPS; w = 2 * np.pi * freq; return np.exp(-damp * w * t) * np.sin(w * t)
def later(x, k): return np.roll(np.asarray(x)[:-1], k, 0).take(range(len(x)), axis=0, mode='wrap')   # the same, k frames on, round a loop
def aim(u0, e0, u, e):
    """The turn that lays the rest direction u0 on u, and brings e0 as near to e as that allows (a blade along its edge)."""
    def fr(x, q): x = norm(np.asarray(x, float)); q = norm(q - x * (q * x).sum(-1, keepdims=True)); return np.stack([x, q, np.cross(x, q)], -1)
    return mul(fr(u, np.asarray(e, float)), tr(fr(np.asarray(u0, float), np.asarray(e0, float))))
def cyc(m, k, grow):
    o = m.copy()
    for i in range(1, k + 1): o = o | np.roll(m, i) | np.roll(m, -i)
    return o
def spans(m):
    """Runs of True round a loop: (start, length)."""
    n = len(m)
    if m.all(): return [(0, n)]
    return [(i, next(L for L in range(1, n + 1) if not m[(i + L) % n])) for i in range(n) if m[i] and not m[i - 1]]
def knee(D, H, s):
    """The way a knee points now."""
    a, b, c = H['thigh_' + s], H['calf_' + s], H['foot_' + s]; e = norm(c - a); p = (b - a) - e * ((b - a) * e).sum(1, keepdims=True); f = app(D['thigh_' + s], np.array([0, -1.0, 0])); w = np.clip(np.linalg.norm(p, axis=1, keepdims=True) / (.06 * np.linalg.norm(c - a, axis=1, keepdims=True)), 0, 1); return norm(norm(p) * w + f * (1 - w) + 1e-6)
def finish(rig, order, path, meshes, creature, size, blend=None):
    """Keep these clips, in this order, grow the body to its real size (metres), note the ground speeds, and write the game file."""
    import hollow_rig as R, json; from mathutils import Matrix
    for a in list(bpy.data.actions):
        if a.name not in order: bpy.data.actions.remove(a)
    k = size / rig.V[:, 2].max(); rig.arm.animation_data.action = None
    for m in meshes: m.data.transform(Matrix.Scale(k, 4)); m.data.update()
    rig.arm.data.transform(Matrix.Scale(k, 4))
    for a in bpy.data.actions:
        for f in a.fcurves:
            if f.data_path.endswith('.location'):
                c = np.empty(len(f.keyframe_points) * 2); f.keyframe_points.foreach_get('co', c); c[1::2] *= k; f.keyframe_points.foreach_set('co', c); f.update()
    sp = {n: round(rig.speeds.get(n, 0) * k, 3) for n in order}; R.tag(rig.arm, creature=creature, height=size, speeds=sp); print('[motion] grown by', round(k, 3), 'SPEEDS', json.dumps(sp))
    for pb in rig.arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    if blend: bpy.ops.wm.save_as_mainfile(filepath=blend)
    R.export(path, rig.arm, meshes, [bpy.data.actions[n] for n in order])
