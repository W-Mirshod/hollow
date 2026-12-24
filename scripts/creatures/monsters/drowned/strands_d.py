# python3 strands_d.py full.npz maps parts.npz : adds teeth, weed, hair and rags to parts.npz. Each comes twice: hi_* (round, coloured, baked from) and
# lo_* (few faces, goes into the game mesh). lo_*_K says which bone it hangs on: 1 skull, 2 jaw, 3 hips. Units: the shape's own (1 = 2.56 m).
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from skin_d import noise, ss
from scipy.spatial import cKDTree
D = np.load(sys.argv[1]); P, F, N, CO = D['P'], D['F'], D['N'], D['C']; FP = np.load(sys.argv[2] + '/front_Position.npy', mmap_mode='r'); out = dict(np.load(sys.argv[3])); r = np.random.default_rng(11); T = cKDTree(P); X0 = .0015
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12); F0 = 1024 / np.tan(np.radians(15)); CAM = 1.8660254
def front(x, z):
    """How far forward the front skin is at (x, z), from the camera's own map."""
    y = -.05
    for _ in range(4):
        d = CAM + y; u, v = F0 * x / d + 1023.5, 1023.5 - F0 * z / d; a = np.asarray(FP[int(v) - 2 : int(v) + 3, int(u) - 2 : int(u) + 3]).reshape(-1, 3); a = a[np.abs(a).sum(1) > 0]
        if len(a): y = float(np.median(a[:, 1]))
    return y
class Pile:
    def __init__(s): s.P, s.F, s.C, s.R, s.K, s.n = [], [], [], [], [], 0
    def add(s, P, F, C, R, k): s.P.append(P); s.F.append(F + s.n); s.C.append(C); s.R.append(R); s.K.append(np.full(len(P), k)); s.n += len(P)
    def save(s, name): out[name + '_P'], out[name + '_F'], out[name + '_C'], out[name + '_R'], out[name + '_K'] = (np.concatenate(a) for a in (s.P, s.F, s.C, s.R, s.K)); print(name, s.n, 'verts', sum(len(f) for f in s.F), 'tris')
def tube(path, wide, thick, side, sides, closed=True):
    """Sweeps an ellipse along path; side: which way its width goes. A point at the far end."""
    n = len(path); tn = unit(np.gradient(path, axis=0)); sd = unit(side - tn * (side * tn).sum(-1, keepdims=True)); up = np.cross(tn, sd); g = 2 * np.pi * (np.arange(sides) + .5) / sides; V = (path[:, None] + sd[:, None] * (np.cos(g)[None] * wide[:, None])[..., None] + up[:, None] * (np.sin(g)[None] * thick[:, None])[..., None]).reshape(-1, 3); f = []
    for i in range(n - 1):
        for j in range(sides): k = (j + 1) % sides; a, b, c, d = i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j; f += [(a, b, c), (a, c, d)]
    if closed: V = np.r_[V, path[-1:] + tn[-1:] * thick[-1]]; e = len(V) - 1; f += [((n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides, e) for j in range(sides)]
    return V, np.array(f)
def sheet(path, wide, side, cols=2):
    n = len(path); tn = unit(np.gradient(path, axis=0)); sd = unit(side - tn * (side * tn).sum(-1, keepdims=True)); g = np.linspace(-1, 1, cols); V = (path[:, None] + sd[:, None] * (g[None] * wide[:, None])[..., None]).reshape(-1, 3); f = []
    for i in range(n - 1):
        for j in range(cols - 1): a, b, c, d = i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j; f += [(a, b, c), (a, c, d)]
    return V, np.array(f)
def curve(pts, n): pts = np.asarray(pts, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; from scipy.interpolate import PchipInterpolator as I; return I(t / t[-1], pts)(np.linspace(0, 1, n))
hi, lo = Pile(), Pile()
# ---- teeth: long thin needles, no two alike, crossing when the jaw shuts
def tooth(root, tip, rad, bend, k):
    ax = unit(tip - root); L = np.linalg.norm(tip - root); mid = (root + tip) / 2 + bend * L; q = curve([root - ax * .0025, root, mid, tip], 14); t = np.linspace(0, 1, 14); w = rad * np.where(t < .2, 1.0, 1 - ((t - .2) / .8) ** 1.35 * .93); s = np.tile([1.0, 0, 0], (14, 1)); V, f = tube(q, w, w * .8, s, 10); tt = np.r_[np.repeat(t, 10), 1.0]; g = noise(V, 700, 21, 2)
    C = np.array([128, 176, 196.]) * (1 + .10 * g)[:, None]; m = lambda c, k_: C * (1 - k_[:, None]) + k_[:, None] * np.asarray(c, float); C = m((52, 74, 104), .85 * (1 - ss(tt, .12, .42))); C = m((40, 26, 62), .95 * (1 - ss(tt, .04, .18))); C = m((150, 172, 178), .6 * ss(tt, .6, 1)); C = m((58, 78, 88), .5 * ss(g, .2, .7) * (1 - tt)); hi.add(V, f, C, np.full(len(V), .34), k)
    q3 = curve([root - ax * .002, root, mid, tip], 5)[[0, 2, 4]]; V, f = tube(q3, np.array([rad * 1.05, rad * .92, rad * .16]), np.array([rad * .85, rad * .74, rad * .12]), np.tile([1.0, 0, 0], (3, 1)), 4, False); lo.add(V, f, np.full((len(V), 3), 128.), np.ones(len(V)), k)
xs = np.r_[-.0148, -.0127, -.0103, -.0079, -.0053, -.0026, .0003, .0031, .0058, .0083, .0109, .0134, .0155]
for i, x in enumerate(xs):   # upper: rooted where the picture has them, over its painted ones, and on down over the hole
    e = (x - X0 + .0008) / .0165; z = .3108 - .0120 * abs(e) ** 2.2; y = front(x, z) + .0002; ye = min(front(x, z - .004), y) - .0004; L = (.0185 + r.uniform(-.0040, .0050)) * (1 - .42 * abs(e) ** 1.5) * (1.22 if i in (3, 9) else 1); tp = np.array([x * (1 - .10 * abs(e)) + r.uniform(-.0013, .0013), ye + r.uniform(.0010, .0040), z - L]); tooth(np.array([x, y, z]), tp, r.uniform(.00115, .0016) * (1 + .15 * (i in (3, 9))), np.array([r.uniform(-.03, .03), -.075 + r.uniform(-.02, .02), 0]), 1)
LP = np.array([[-.0155, -.0520, .2862], [-.0095, -.0547, .2802], [-.003, -.0565, .2758], [.0035, -.0572, .2745], [.010, -.0563, .2755], [.0165, -.0538, .2790], [.0225, -.0500, .2850]])
for i, x in enumerate(np.r_[-.0128, -.0106, -.0082, -.0057, -.0032, -.0006, .0021, .0048, .0074, .0101, .0127, .0152, .0176]):   # lower: up from inside the lip
    y, z = np.interp(x, LP[:, 0], LP[:, 1]) + .0032, np.interp(x, LP[:, 0], LP[:, 2]) + .0022; e = (x - .0025) / .0155; L = (.0112 + r.uniform(-.0035, .0040)) * (1 - .35 * abs(e) ** 1.5); tooth(np.array([x, y, z - .001]), np.array([x + r.uniform(-.0014, .0014), y - r.uniform(-.0006, .0022), z + L]), r.uniform(.0010, .0014), np.array([r.uniform(-.04, .04), -.05, 0]), 2)
# ---- weed: slimy blades that come up out of the throat, over the lip, down the chin
def blade(pts, w0, k, dark):
    m = 46; q = curve(pts, m); t = np.linspace(0, 1, m); ph = r.uniform(0, 6, 3); wob = np.sin(t * 23 + ph[0]) * .5 + np.sin(t * 41 + ph[1]) * .3; w = w0 * (.75 + .45 * wob * t) * np.where(t > .8, np.sqrt(np.maximum(1e-3, (1 - t) / .2)), 1) * (.55 + .45 * ss(t, 0, .25)); sd = np.stack([np.cos(.9 * np.sin(t * 4 + ph[2])), np.sin(.9 * np.sin(t * 4 + ph[2])), 0 * t], 1); V, f = tube(q, w, np.minimum(w * .35, .0009) + .0002, sd, 10); tt = np.r_[np.repeat(t, 10), 1.0]; g = noise(V, 330, 31, 3); g2 = noise(V, 900, 32, 1)
    C = np.array([22, 58, 40.]) * dark * (1 + .55 * g + .2 * g2)[:, None]; k_ = ss(noise(V, 150, 33, 2), .05, .5)[:, None]; C = C * (1 - k_) + k_ * np.array([20, 44, 64.]) * dark; C = C + 60 * (ss(g2 + g, .75, 1.1))[:, None] * np.array([.6, 1, .8]); hi.add(V, f, C.clip(6, 230), np.full(len(V), .36), k)
    i = np.round(np.linspace(0, m - 1, 7)).astype(int); V, f = sheet(q[i], np.maximum(w[i], .0006) * 1.05, sd[i]); lo.add(V, f, np.full((len(V), 3), 128.), np.ones(len(V)), k)
for j in range(11):
    x = .0055 + r.uniform(-.0105, .0135); ly, lz = np.interp(x, LP[:, 0], LP[:, 1]), np.interp(x, LP[:, 0], LP[:, 2]); L = r.uniform(.022, .062) * (1.25 if j < 3 else r.uniform(.5, 1)); off = .0008 + .0008 * (j % 4); xe = x + r.uniform(-.006, .006); pts = [[x * .6 + .002, -.030, lz + .006], [x * .85 + .001, ly + .009, lz + .0055 + .0006 * j % .003], [x, ly - .0006, lz + .0046], [x, ly - .0042 - off * .5, lz + .0005]]
    for s in (.35, .7, 1.0): z = lz - L * s; y = front(x, z) if z > .2535 else pts[-1][1] + .0012; pts.append([x + (xe - x) * s, min(y, -.036) - off if z > .2535 else y, z])
    blade(pts, r.uniform(.0013, .0030), 2, r.uniform(.5, 1.0))
# ---- hair: wet ropes over the slab the generator made, longer than it, some stuck across the brow and cheeks
def lock(pts, w0, k=1):
    m = 40; q = curve(pts, m); t = np.linspace(0, 1, m); q = q + np.stack([noise(q * [1, 1, 1] + j * 9.0, 60, 41 + j, 2) for j in range(3)], 1) * .0022 * ss(t, .1, .6)[:, None]; w = w0 * (.10 + .90 * ss(t, -.04, .24)) * (1 - .82 * ss(t, .35, 1)); q = q - unit(q - np.array([0.002, .055, 0]) - q * [0, 0, 1])* (.0016 * (1 - ss(t, 0, .2)))[:, None]; rad_ = unit(q - np.array([0.002, .055, 0]) * [1, 1, 0] - q * [0, 0, 1]); sd = np.cross(rad_, [0, 0, 1.0]); V, f = tube(q, w, w * .5, sd, 12); a = np.tile(np.arange(12), m); tt = np.r_[np.repeat(t, 12), 1.0]; a = np.r_[a, 0]; g = noise(np.stack([a * .7, tt * 1.2, 0 * tt + w0 * 1e4], 1), 1.0, 43, 2)
    V[:-1] += (np.repeat(rad_, 12, 0) * (np.where(a[:-1] % 3 == 0, 1, -.6) * np.repeat(w, 12) * .10)[:, None]); C = np.stack([15 + 26 * np.clip(.4 + g, 0, 1.4) ** 2, 13 + 22 * np.clip(.4 + g, 0, 1.4) ** 2, 12 + 19 * np.clip(.4 + g, 0, 1.4) ** 2], 1); hi.add(V, f, C, np.full(len(V), .50), k)
    i = np.round(np.linspace(0, m - 1, 5)).astype(int); V, f = tube(q[i], np.maximum(w[i], .0005) * 1.05, np.maximum(w[i] * .5, .0003) * 1.05, sd[i], 3, False); lo.add(V, f, np.full((len(V), 3), 128.), np.ones(len(V)), k)
hv = np.where((CO.max(1) < 75) & (P[:, 2] > .24) & (P[:, 2] < .372) & ((P[:, 1] > .012) | (np.abs(P[:, 0]) > .027)) & (np.hypot(P[:, 0], P[:, 1] - .05) < .12) & (np.hypot(P[:, 0], P[:, 1] - .055) > .024))[0]; HP = P[hv]; az = np.degrees(np.arctan2(HP[:, 0], -(HP[:, 1] - .055)))
def hull(a, z):
    """The outermost hair at an angle round the head and a height."""
    i = (np.abs((az - a + 180) % 360 - 180) < 9) & (np.abs(HP[:, 2] - z) < .004)
    if i.sum() < 3: return None
    q = HP[i]; return q[np.argsort(-np.hypot(q[:, 0], q[:, 1] - .055))[: max(2, len(q) // 12)]].mean(0)
cnt = 0
for a in np.r_[np.linspace(48, 312, 23), 58, 302, 70, 290]:
    a = a + r.uniform(-4, 4); z = r.uniform(.315, .362); pts = []; end = r.uniform(.176, .228)
    while z > .255:
        h = hull(a, z)
        if h is not None: o = unit((h - [0, .055, 0]) * [1, 1, 0]); pts.append(h + o * .0007)
        z -= .013
    if len(pts) < 3: continue
    p = pts[-1].copy(); o = unit((p - [0, .055, 0]) * [1, 1, 0])
    while p[2] > end + .012: p = p + np.array([0, 0, -.014]) + o * -.0012 + r.normal(0, .0012, 3) * [1, 1, 0]; pts.append(p.copy())
    lock(pts, r.uniform(.0028, .0052)); cnt += 1
for x0, x1, x2, z0, z2, w in ((-.0275, -.0225, -.0285, .3480, .250, .0011), (.0300, .0265, .0270, .3500, .235, .0012), (-.0290, -.0290, -.0240, .325, .262, .0009)):   # stuck over temple and cheek
    pts = []
    for s in np.linspace(0, 1, 11): z = z0 + (z2 - z0) * s; x = (x0 * (1 - s) ** 2 + 2 * x1 * s * (1 - s) + x2 * s * s); y = front(x, z); pts.append([x, np.clip(y, pts[-1][1] - .007, pts[-1][1] + .005) if pts else y, z])
    lock(np.array(pts) - [0, w * .45, 0], w); cnt += 1
print('locks', cnt)
# ---- rags: what is left of the cloth, hanging to the floor side of a body that crawls (forward, when it stands)
CL = np.load(sys.argv[2] + '/cloth.npy'); CT = cKDTree(CL)
def rag(p0, d0, L, w0, side):
    m = 30; t = np.linspace(0, 1, m); d = unit(np.asarray(d0, float)); ph = r.uniform(0, 6, 2); q = p0 + d * (L * t)[:, None] + np.array([0, -.35, 0]) * (L * t**2)[:, None] + unit(np.cross(d, side)) * (.05 * L * np.sin(t * 5 + ph[0]))[:, None]; w = w0 * (1 - .55 * t) * (1 + .22 * np.sin(t * 19 + ph[1]) + .14 * np.sin(t * 43)) * np.where(t > .82, np.maximum(.06, (1 - t) / .18), 1); V, f = tube(q, w, np.full(m, .0006), np.tile(side, (m, 1)), 14); g = noise(V, 60, 51, 4); th = noise(V, 520, 52, 1); tt = np.r_[np.repeat(t, 14), 1]; C = np.array([54, 60, 66.]) * (1 + .4 * g + .15 * th - .35 * tt)[:, None]; hi.add(V + noise(V, 160, 53, 2)[:, None] * .0008, f, C.clip(8, 160), np.full(len(V), .95), 3)
    i = np.round(np.linspace(0, m - 1, 5)).astype(int); V, f = sheet(q[i], np.maximum(w[i], .001), np.tile(side, (5, 1))); lo.add(V, f, np.full((len(V), 3), 128.), np.ones(len(V)), 3)
for sg in (1, -1):
    for x, y, z, L, w0, sy in ((.092, .030, -.028, .070, .0095, .4), (.094, .050, -.034, .085, .0115, 0), (.088, .072, -.045, .060, .0085, -.3), (.070, .010, -.010, .050, .0075, .7), (.040, .088, -.075, .060, .0100, 0), (.018, .092, -.080, .075, .0085, 0)):
        p = CL[CT.query([sg * x, y, z])[1]]; back = y > .08; rag(p + np.array([sg * .001, 0, .004]), [sg * r.uniform(.02, .25), -.15 if back else -.75, -.95 if back else -.62], L * r.uniform(.8, 1.2), w0, np.array([1.0 if back else .15, .0 if back else .5, .1 if back else -.6]))
for p, n in ((hi, 'hi_bits'), (lo, 'lo_bits')): p.save(n)
np.savez(sys.argv[3], **out)
