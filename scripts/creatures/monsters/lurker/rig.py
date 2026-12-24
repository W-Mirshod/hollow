# The lurker's own posing kit (plain numpy, no Blender): poses are written as directions and ground contacts, solved
# onto 26 bones: the biped, a second elbow in each arm, a jaw. Blender frame: Z up, facing -Y, its left is +X.
# Authoring frame: (out/left, forward, up); angles in degrees: pitch + forward, yaw + to its left, roll + to its left.
import numpy as np
V = lambda *a: np.array(a, float)
def rx(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(d): c, s = np.cos(np.radians(d)), np.sin(np.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def eul(v): return rz(v[1]) @ rx(v[0]) @ ry(v[2])
def unit(v): n = np.linalg.norm(v); return v / n if n > 1e-9 else v
def swing(a, b):
    """The smallest turn taking direction a to b."""
    a, b = unit(a), unit(b); c = float(a @ b); v = np.cross(a, b)
    if c < -.9999: return -np.eye(3) + 2 * np.outer(p := unit(np.cross(a, [1, 0, 0]) if abs(a[0]) < .9 else np.cross(a, [0, 1, 0])), p)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + k + k @ k / (1 + c)
def axis(v, d):
    v = unit(v); k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); r = np.radians(d); return np.eye(3) + np.sin(r) * k + (1 - np.cos(r)) * k @ k
def part(R, w):
    """A fraction w of a rotation."""
    c = np.clip((np.trace(R) - 1) / 2, -1, 1); a = np.degrees(np.arccos(c))
    if a < 1e-4: return np.eye(3)
    v = V(R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1])
    return axis(v, a * w)
def frame(a, p):
    a = unit(a); p = unit(p - a * (p @ a)); return np.stack([a, p, np.cross(a, p)], 1)
W = lambda v, s=1: V(v[0] * s, -v[1], v[2])     # authoring -> Blender; s = -1 mirrors for the right side
BONES = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'),
         ('spine_03', 'spine3', 'neck', 'spine_02'), ('neck_01', 'neck', 'head', 'spine_03'), ('Head', 'head', 'headtop', 'neck_01'), ('jaw', 'jaw', 'jawtip', 'Head')]
for s in 'lr':
    BONES += [(f'clavicle_{s}', f'clav_{s}', f'shoulder_{s}', 'spine_03'), (f'upperarm_{s}', f'shoulder_{s}', f'elbow_{s}', f'clavicle_{s}'),
              (f'lowerarm_{s}', f'elbow_{s}', f'elbowb_{s}', f'upperarm_{s}'), (f'lowerarmb_{s}', f'elbowb_{s}', f'wrist_{s}', f'lowerarm_{s}'),
              (f'hand_{s}', f'wrist_{s}', f'handtip_{s}', f'lowerarmb_{s}'),
              (f'thigh_{s}', f'hip_{s}', f'knee_{s}', 'pelvis'), (f'calf_{s}', f'knee_{s}', f'ankle_{s}', f'thigh_{s}'),
              (f'foot_{s}', f'ankle_{s}', f'ball_{s}', f'calf_{s}'), (f'ball_{s}', f'ball_{s}', f'toe_{s}', f'foot_{s}')]
class Rig:
    def __init__(self, J):
        self.J = {k: np.array(v, float) for k, v in J.items() if not k.startswith('_')}
        self.head = {b: self.J[h] for b, h, t, p in BONES}; self.tail = {b: self.J[t] for b, h, t, p in BONES}; self.par = {b: p for b, h, t, p in BONES}
        J = self.J; self.legpole = {}
        for s in 'lr':     # which way each knee points at rest
            a = unit(J[f'ankle_{s}'] - J[f'hip_{s}']); self.legpole[s] = V(.15 if s == 'l' else -.15, -1, 0)
    def L(self, a, b): return float(np.linalg.norm(self.J[a] - self.J[b]))
    def solve(self, P):
        """P: channel -> values (see DEF). Returns world turn D and head position for each bone."""
        J, h0 = self.J, self.head; D, H = {}, {}
        D['pelvis'] = eul(P['pelr']); H['pelvis'] = h0['pelvis'] + W(P['pel'])
        def child(b, R=None):
            p = self.par[b]; H[b] = H[p] + D[p] @ (h0[b] - h0[p]); D[b] = D[p] if R is None else R
        R = D['pelvis']
        for b, w in (('spine_01', .28), ('spine_02', .36), ('spine_03', .36)):
            R = R @ eul(np.array(P['sp']) * w); child(b, R)
        hd = eul(P['hd']); D3 = D['spine_03']; child('neck_01', D3 @ part(D3.T @ hd, .5) @ eul(P['nk'])); child('Head', hd); 
        # the jaw: the mouth is torn open at rest (20); below that it clenches, above it the chin drops and the cheeks stretch
        v = P['jaw'][0]; o = max(0., v - 20) / 34; child('jaw', hd @ rx(-max(0., 20 - v) * 1.15 + 7 * o)); H['jaw'] = H['jaw'] + hd @ V(0, .006, -.055) * o
        for s, m in (('l', 1), ('r', -1)):
            c = P[f'cl_{s}']; child(f'clavicle_{s}', D3 @ ry(-c[0] * m) @ rz(c[1] * -m))
            up = f'upperarm_{s}'; child(up); S = H[up]
            names = [f'upperarm_{s}', f'lowerarm_{s}', f'lowerarmb_{s}', f'hand_{s}']
            yaw = rz(P['pelr'][1] + P['sp'][1] * .7)
            dirs = [unit(yaw @ W(P[f'{k}_{s}'], m)) for k in ('a1', 'a2', 'a3', 'h')]
            w = P[f'ik_{s}'][0]
            if w > 1e-3:
                dk = self.arm_ik(s, S, W(P[f'to_{s}'], m), dirs, P[f'ik_{s}'][1], W(P[f'ep_{s}'], m)); dirs = [unit(a * (1 - w) + b * w) for a, b in zip(dirs[:3], dk)] + [dirs[3]]
            prev = D[f'clavicle_{s}']
            for i, (n, d) in enumerate(zip(names, dirs)):
                if n != names[0]: H[n] = H[self.par[n]] + D[self.par[n]] @ (h0[n] - h0[self.par[n]])
                r0 = self.tail[n] - h0[n]
                if P['floor'][0] > .5:      # an arm lies on the floor, never in it
                    l = np.linalg.norm(r0); lo = (.04, .035, .03, .012)[i]
                    if H[n][2] + d[2] * l < lo:
                        z = np.clip((lo - H[n][2]) / l, -.99, .99); q = d[:2] / max(1e-6, np.linalg.norm(d[:2])) * np.sqrt(1 - z * z); d = V(q[0], q[1], z); dirs[i] = d
                D[n] = swing(prev @ r0, d) @ prev; prev = D[n]
            tw = P[f'tw_{s}'][0]
            if tw: D[names[3]] = axis(dirs[3], tw * m) @ D[names[3]]
            # legs: the ball of the foot is where the clip puts it; the ankle follows from the foot's pitch
            fr = P[f'fr_{s}']; Df = rz(fr[1] * m) @ rx(fr[0]); ball = W(P[f'ft_{s}'], m); ball = V(ball[0], ball[1], ball[2] + h0[f'ball_{s}'][2])
            ank = ball + Df @ (h0[f'foot_{s}'] - h0[f'ball_{s}'])
            if P['floor'][0] > .5 and ank[2] < .05: ank[2] = .05
            hip = H['pelvis'] + D['pelvis'] @ (h0[f'thigh_{s}'] - h0['pelvis'])
            a, b = self.L(f'hip_{s}', f'knee_{s}'), self.L(f'knee_{s}', f'ankle_{s}'); d = ank - hip; L = np.linalg.norm(d); self.reach = max(getattr(self, 'reach', 0), L / (a + b))
            l = min(L, (a + b) * .9985); u = unit(d); x = (a * a + l * l - b * b) / (2 * l); y = np.sqrt(max(0, a * a - x * x)); po = W(P[f'kp_{s}'], m); po = unit(po - u * (po @ u))
            knee = hip + u * x + po * y; T, C = f'thigh_{s}', f'calf_{s}'; H[T] = hip; H[C] = knee
            p0 = self.legpole[s]; D[T] = frame(knee - hip, po) @ frame(self.tail[T] - h0[T], p0).T; D[C] = frame(ank - knee, po if y > .002 else D[T] @ p0) @ frame(self.tail[C] - h0[C], p0).T
            F, B = f'foot_{s}', f'ball_{s}'; H[F] = knee + unit(ank - knee) * b; D[F] = Df; H[B] = H[F] + Df @ (h0[B] - h0[F]); D[B] = rz(fr[1] * m) @ rx(fr[2])
        return D, H
    def arm_ik(self, s, S, T, hint, fold, ep):
        """Three bones to a wrist target: fold is the second elbow's bend (degrees), bent the opposite way to the first."""
        a, b, c = self.L(f'shoulder_{s}', f'elbow_{s}'), self.L(f'elbow_{s}', f'elbowb_{s}'), self.L(f'elbowb_{s}', f'wrist_{s}')
        d = T - S; L = np.linalg.norm(d); f = np.radians(fold)
        need = min(L, (a + b + c) * .999) - a
        while f > .02 and np.sqrt(b * b + c * c + 2 * b * c * np.cos(f)) < need: f -= .02      # reaching far: the second elbow opens
        v = np.sqrt(b * b + c * c + 2 * b * c * np.cos(f)); g = np.arctan2(c * np.sin(f), b + c * np.cos(f)); u = unit(d); l = np.clip(L, abs(a - v) + 1e-3, a + v - 1e-4)
        x = (a * a + l * l - v * v) / (2 * l); y = np.sqrt(max(0, a * a - x * x)); po = unit(ep - u * (ep @ u)); E = u * x + po * y; w = unit(u * l - E); n = unit(np.cross(u, po))
        R = axis(n, np.degrees(g)); q = R @ w
        if (q - w) @ po < 0: R = axis(n, -np.degrees(g)); q = R @ w; sg = -1
        else: sg = 1
        return [unit(E), q, axis(n, -sg * np.degrees(f)) @ q]
# rest-like defaults: standing, feet under the hips, arms hanging crooked
def defaults(r):
    J = r.J; d = dict(pel=(0, 0, -.03), pelr=(4, 0, 0), sp=(14, 0, 0), hd=(6, 0, 0), nk=(0, 0, 0), jaw=(20,), floor=(1,))
    for s in 'lr':
        d.update({f'cl_{s}': (0, 0), f'a1_{s}': (.32, -.18, -1), f'a2_{s}': (.1, .5, -1), f'a3_{s}': (.12, -.12, -1), f'h_{s}': (.02, .16, -1), f'ik_{s}': (0, 50), f'to_{s}': (.4, .2, 1), f'ep_{s}': (.8, -.6, 0), f'tw_{s}': (0,),
                  f'ft_{s}': (abs(J[f'hip_{s}'][0]) + .02, -J[f'ball_{s}'][1], 0), f'fr_{s}': (0, 8, 0), f'kp_{s}': (.15, 1, 0)})
    return d
# ---- time
EASE = {'s': lambda x: x * x * (3 - 2 * x), 'in': lambda x: x ** 3, 'out': lambda x: 1 - (1 - x) ** 3, 'l': lambda x: x, 'snap': lambda x: 1 - (1 - x) ** 5, 'hold': lambda x: 0.0, 'over': lambda x: 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2}
class Clip:
    """keys: channel -> [(t, value, ease into it)] or a function of t. A plain 'c' ease is a smooth curve through the keys."""
    def __init__(self, name, dur, loop=False, speed=0, **ch): self.name, self.dur, self.loop, self.speed, self.ch = name, dur, loop, speed, ch
    def at(self, k, t, base):
        c = self.ch.get(k)
        if c is None: return np.atleast_1d(np.array(base, float))
        if callable(c): return np.atleast_1d(np.array(c(t), float))
        K = [(q[0], np.atleast_1d(np.array(q[1], float)), q[2] if len(q) > 2 else 'c') for q in c]
        if len(K) == 1: return K[0][1]
        if self.loop: t = t % self.dur; K = [q for q in K if q[0] < self.dur - 1e-6] + [q for q in K if q[0] >= self.dur - 1e-6][:1]; K = ([] if K[-1][0] >= self.dur - 1e-6 else [(K[-1][0] - self.dur, K[-1][1], K[-1][2])]) + K + ([] if K[-1][0] >= self.dur - 1e-6 else [(K[0][0] + self.dur, K[0][1], K[0][2])])
        if t <= K[0][0]: return K[0][1]
        if t >= K[-1][0]: return K[-1][1]
        i = next(i for i in range(len(K) - 1) if K[i][0] <= t < K[i + 1][0]); t0, a, _ = K[i]; t1, b, e = K[i + 1]; x = (t - t0) / (t1 - t0)
        if e != 'c': return a + (b - a) * EASE[e](x)
        def tan(j):   # monotone tangents: no overshoot
            if j == 0 or j == len(K) - 1: return np.zeros_like(K[j][1])
            l, r = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return np.where(l * r <= 0, 0, 2 * l * r / np.where(np.abs(l + r) < 1e-9, 1, l + r))
        m0, m1, d = tan(i), tan(i + 1), t1 - t0; x2, x3 = x * x, x ** 3
        return (2 * x3 - 3 * x2 + 1) * a + (x3 - 2 * x2 + x) * d * m0 + (3 * x2 - 2 * x3) * b + (x3 - x2) * d * m1
    def pose(self, t, base): return {k: self.at(k, t, v) for k, v in base.items()}
    def frames(self, fps=30): return int(round(self.dur * fps)) + 1
