# shape_d.py : makes the generated body into the thing that crawls: longer arms, legs and neck, ribs and spine standing out. All in raw units.
import numpy as np
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Shape:
    """Built from the generated skin's points; at(P, kind) moves any points along (kind: 0 body, 1 hangs on the skull, 2 on the jaw, 3 rags)."""
    ARM, LEG, NECK, THIN = (.10, .46), (.10, .42), .028, .10   # how much longer upper and lower arm, thigh and calf grow; how much neck is added; how much thinner the limbs get
    def __init__(s, P):
        x, y, z = P.T; s.arm = {}; s.leg = {}
        for sg in (1, -1):
            u = np.arange(.080, .372, .008); C = []
            for a in u: q = P[(np.abs(x * sg - a) < .005) & (z > .06)]; C.append([sg * a, (q[:, 1].min() + q[:, 1].max()) / 2, (q[:, 2].min() + q[:, 2].max()) / 2])
            C = np.array(C); k = u < .112; C[k] = C[~k][0] + (C[~k][3] - C[~k][0]) / (u[~k][3] - u[~k][0]) * (u[k] - u[~k][0])[:, None]; s.arm[sg] = s._run(u, C, .092, .232, .35, s.ARM)
            v = np.arange(-.350, -.010, .008)[::-1]; C = []
            for a in v: q = P[(np.abs(z - a) < .005) & (x * sg > .012)]; C.append([(q[:, 0].min() + q[:, 0].max()) / 2, (q[:, 1].min() + q[:, 1].max()) / 2, a])
            C = np.array(C); k = v > -.115; C[k] = C[~k][0] + (C[~k][4] - C[~k][0]) / (v[~k][4] - v[~k][0]) * (v[k] - v[~k][0])[:, None]; s.leg[sg] = s._run(-v, C, .045, .1745, .325, s.LEG)
    @staticmethod
    def _run(u, C, a, m, b, k):
        """How far a place this far along the limb moves: k times the way from a on (k changes at the joint m), nothing more after b."""
        for _ in range(6): C[1:-1] = .25 * C[:-2] + .5 * C[1:-1] + .25 * C[2:]
        g = (k[0] + (k[1] - k[0]) * ss(u, m + .004, m + .036)) * ss(u, a, a + .05) * (1 - ss(u, b - .020, b + .008)); d = np.gradient(C, u, axis=0); D = np.concatenate([[np.zeros(3)], np.cumsum((g[1:] + g[:-1])[:, None] / 2 * (d[1:] + d[:-1]) / 2 * np.diff(u)[:, None], 0)]); return u, D, C, ss(u, a + .02, a + .06) * (1 - .8 * np.exp(-((u - m) / .018) ** 2)) * (1 - ss(u, b - .030, b))
    def at(s, P, kind=0):
        P = np.asarray(P, float); x, y, z = P.T; O = P.copy(); kind = np.broadcast_to(kind, x.shape)
        for sg in (1, -1):
            u, D, C, th = s.arm[sg]; m = (x * sg > .07) & (z > .03); f = lambda A, t: np.stack([np.interp(t, u, A[:, k]) for k in range(3)], 1); t = x[m] * sg; O[m] += f(D, t) + (f(C, t) - P[m]) * [0, 1, 1] * (s.THIN * np.interp(t, u, th))[:, None]; u, D, C, th = s.leg[sg]; m = (x * sg >= 0) & (z < -.02); t = -z[m]; f = lambda A, t: np.stack([np.interp(t, u, A[:, k]) for k in range(3)], 1); d = f(D, t) + (f(C, t) - P[m]) * [1, 1, 0] * (s.THIN * np.interp(t, u, th) * ss(t, .10, .13))[:, None]; d[:, :2] *= ss(np.abs(x[m]), 0, .035)[:, None]; O[m] += d
        rad = np.hypot(x, y - .045); t = ss(z, .205, .265) * np.where(z > .262, 1, 1 - ss(rad, .042, .070)); t = np.where((y < -.022) & (z > .15) & (np.abs(x) < .06), 1, t); t = np.where((kind == 1) | (kind == 2), 1, np.where(np.abs(x) > .09, 0, t)); O[:, 2] += s.NECK * t; O[:, 1] -= .35 * s.NECK * t; return O
    def back(s, Q, kind=0, k=1.0, zf=0.0):
        """Raw places of points given in metres in the finished shape."""
        T = np.asarray(Q, float) / k + [0, 0, zf]; X = T.copy()
        for _ in range(60): X = X + .7 * (T - s.at(X, kind))
        return X
def carve(P, F, amp=.75, rounds=14):
    """Bones pushed out, hollows sunk (not the face); a row of knobs down the spine."""
    n = len(P); E = np.unique(np.sort(np.concatenate([F[:, :2], F[:, 1:], F[:, [2, 0]]]), 1), axis=0); i = np.r_[E[:, 0], E[:, 1]]; j = np.r_[E[:, 1], E[:, 0]]; c = np.maximum(np.bincount(i, minlength=n), 1); S = P.copy()
    for _ in range(rounds): S = .4 * S + .6 * np.stack([np.bincount(i, S[j, k], n) for k in range(3)], 1) / c[:, None]
    N = np.zeros_like(P); q = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.stack([sum(np.bincount(F[:, a], q[:, k], n) for a in range(3)) for k in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-15
    x, y, z = P.T; d = ((P - S) * N).sum(1).clip(-.0035, .0035); m = (1 - ss(z, .215, .235) * (y < .06)) * (1 - ss(z, .27, .28)); m *= (1 - .6 * ss(-y, .02, .05)) * (1 - ss(np.abs(x), .325, .365)) * (1 - ss(-z, .285, .322)); o = P + N * (d * amp * m)[:, None]
    b = (y > .06) & (np.abs(x) < .016) & (N[:, 1] > .1); k = np.zeros(n); zs = .035
    while zs < .238: k += .0050 * np.exp(-((z - zs) / .0042) ** 2) * np.exp(-((x - .0005) / .0052) ** 2) * (.6 + .4 * ss(zs, .06, .15)); zs += .0118 + .0022 * (1 - ss(zs, .06, .22))
    o[b] += (N * k[:, None])[b] * [1, 1, .4]; return o
