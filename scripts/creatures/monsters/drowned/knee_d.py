# knee_d.py : bony knees for repose.py. A thick limb folded this far gives a smooth round club, so the leg is starved on both sides of the joint while it still
# stands (thin), and the folded knee is then cut to what lies under the skin: a kneecap at the point, the thighbone's two knobs beside it, hollows round them.
import numpy as np
from shape_d import ss
def points(P, F, n=60000, seed=2):
    """Even points on the skin: slices through them do not miss a thin limb between two rows of vertices."""
    A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; a = np.linalg.norm(np.cross(B - A, C - A), axis=1); g = np.random.default_rng(seed); i = g.choice(len(F), n, p=a / a.sum()); u, v = g.random((2, n)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; return A[i] + (B - A)[i] * u[:, None] + (C - A)[i] * v[:, None], i
def thin(V, F, leg, head, thigh=.34, calf=.26):
    """The standing leg, leaner above and below the knee. leg: how much each point belongs to this leg; head: joint -> place."""
    k, h, a = head['calf'], head['thigh'], head['foot']; f = leg[F].min(1) > .5; q, _ = points(V, F[f]); zs = np.linspace(a[2] + .05, h[2] - .16, 34); C = []
    for z in zs: s = q[np.abs(q[:, 2] - z) < .02]; C.append((np.percentile(s, 1, 0) + np.percentile(s, 99, 0)) / 2)
    C = np.array(C)[:, :2]
    for _ in range(4): C[1:-1] = .25 * C[:-2] + .5 * C[1:-1] + .25 * C[2:]
    d = V[:, 2] - k[2]; up, dn = d / (h[2] - k[2]), -d / (k[2] - a[2])   # 0 at the knee, 1 at the hip and at the ankle
    w = np.where(d > 0, thigh * (.30 + .70 * ss(up, .02, .20)) * (1 - ss(up, .30, .74)), calf * (thigh * .30 / calf + (1 - thigh * .30 / calf) * ss(dn, .02, .20)) * (1 - ss(dn, .26, .62))) * leg
    c = np.stack([np.interp(V[:, 2], zs, C[:, i]) for i in (0, 1)], 1); O = V.copy(); O[:, :2] += (c - V[:, :2]) * w[:, None]; return O
def axes(K, hip, ankle):
    """The folded knee's own frame: across the joint, out through its point, and towards the thigh."""
    n = lambda v: v / np.linalg.norm(v); d1, d2 = n(hip - K), n(ankle - K); b = -n(d1 + d2); a = n(np.cross(d1, d2)); return np.stack([a, b, np.cross(a, b)])
def bony(V, F, leg, K, hip, ankle, cap=.128, waist=.080, knob=.066, tip=.036, tilt=-14.0):
    """cap: how far the kneecap stands out of the joint; waist: the same 55 degrees to either side; knob, tip: half the width at the bone's knobs and at the kneecap. Metres."""
    A = axes(K, hip, ankle); q = (V - K) @ A.T; rho = np.hypot(q[:, 1], q[:, 2]); phi = np.degrees(np.arctan2(q[:, 2], q[:, 1])) - tilt; f = leg[F].min(1) > .5; s, _ = points(q, F[f]); sr = np.hypot(s[:, 1], s[:, 2]); sp = np.degrees(np.arctan2(s[:, 2], s[:, 1])) - tilt
    an = np.arange(-125, 126, 6.0); rim = np.array([np.percentile(sr[(np.abs(sp - t) < 7) & (sr < .26)], 97) for t in an]); rim = np.convolve(np.pad(rim, 2, 'edge'), np.ones(5) / 5, 'valid')
    want = waist + (cap - waist) * np.exp(-(an / 27.0) ** 2) + .020 * ss(np.abs(an), 60, 110); near = leg * (1 - ss(rho, .15, .27)) * (1 - ss(np.abs(phi), 95, 125)); g = np.interp(phi, an, want / rim); O = q.copy(); O[:, 1:] *= (1 + (g - 1) * near)[:, None]
    r2 = np.hypot(O[:, 1], O[:, 2]); N = np.zeros_like(V); c = np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]); [np.add.at(N, F[:, i], c) for i in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    out = np.interp(np.abs(phi), [0, 25, 70], [cap, .5 * (cap + waist), waist]); t = np.clip(r2 / out, 0, 1.4); half = tip + (knob - tip) * np.sqrt(np.clip(1 - ((t - .30) / .78).clip(0, 1) ** 2, 0, 1)); m = q[:, 0] - np.interp(rho, *mid(s, sr)); flat = np.maximum(ss(np.abs(N[:, 0]), .35, .75) * (np.sign(N[:, 0]) == np.sign(m)), ss(np.abs(m), .012, .034) * (1 - ss(rho, .055, .095)));   # and the fold behind the joint is pressed shut
    to = np.sign(m) * np.where(np.abs(m) > half, half, np.abs(m) + (half - np.abs(m)) * flat * .9)
    side = np.maximum(near, leg * (1 - ss(rho, .06, .115))); O[:, 0] = q[:, 0] + (to + np.interp(rho, *mid(s, sr)) - q[:, 0]) * side; return K + O @ A
def mid(s, sr):
    """The middle of the leg's width, by distance from the joint."""
    r = np.array([.03, .08, .13, .18]); return r, np.array([(np.percentile(s[np.abs(sr - x) < .03, 0], 3) + np.percentile(s[np.abs(sr - x) < .03, 0], 97)) / 2 for x in r])
