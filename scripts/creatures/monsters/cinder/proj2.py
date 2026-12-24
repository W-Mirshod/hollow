# proj.py mapsdir base.png out.png : project the source picture on the model's texture, colour-match the rest
import sys, numpy as np, cv2, time

o, base, out = sys.argv[1:4]
t0 = time.time()
D = 1.8660254
F0 = 2048 * 0.5 / np.tan(np.radians(15))
P = np.load(o + '/POSITION.npy', mmap_mode='r')
N = np.load(o + '/NORMAL.npy', mmap_mode='r')
FP = np.load(o + '/front_Position.npy')
pic = cv2.imread(o + '/pic.png', -1)
ren = cv2.imread(o + '/ren.png')
B = cv2.imread(base)[..., :3]
ok = np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6
ys, xs = np.where(ok)
p = np.asarray(P[ys, xs, :3])
n = np.asarray(N[ys, xs, :3])
if n.min() >= 0:
    n = n * 2 - 1
n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
print('texels', len(ys), 'pos', p.min(0), p.max(0), 'n', n.min(0), n.max(0))
# picture, extended past its outline so rims pick up real colour
a = pic[..., 3]
core = cv2.erode((a > 235).astype(np.uint8), np.ones((3, 3)), iterations=2)
_, lab = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
yy, xx = np.where(core)
lut = np.zeros((lab.max() + 1, 3), np.uint8)
lut[lab[yy, xx]] = pic[yy, xx, :3]
ext = pic[..., :3].copy()
ext[core == 0] = lut[lab[core == 0]]
bl = cv2.GaussianBlur(ext, (0, 0), 3)
ext[core == 0] = bl[core == 0]
# small non-rigid correction: picture -> rendered model
g = lambda i: cv2.createCLAHE(4, (16, 16)).apply(cv2.cvtColor(i, cv2.COLOR_BGR2GRAY))
fg = np.abs(FP).sum(-1) > 0
r2 = ren.copy()
r2[~fg] = 128
e2 = ext.copy()
e2[~fg] = 128
fl = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(g(r2), g(e2), None)
mag = np.linalg.norm(fl, axis=-1)
w = (fg & (mag < 14)).astype(np.float32)
sm = lambda x: cv2.resize(
    cv2.GaussianBlur(cv2.resize(x, (512, 512), interpolation=cv2.INTER_AREA), (0, 0), 5), (2048, 2048)
)
W = sm(w) + 1e-3
fl = np.dstack([sm(fl[..., k] * w) / W for k in (0, 1)]).astype(np.float32)
print('flow p50/95', np.percentile(np.linalg.norm(fl, axis=-1)[fg], [50, 95]))
gy, gx = np.mgrid[0:2048, 0:2048].astype(np.float32)
war = cv2.remap(ext, gx + fl[..., 0], gy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
cv2.imwrite(o + '/war.png', war)
# colour match in Lab: quadratic fit generated -> picture on low-frequency pairs
q = lambda c: np.concatenate(
    [np.ones((len(c), 1)), c, c**2, c[:, :1] * c[:, 1:2], c[:, :1] * c[:, 2:], c[:, 1:2] * c[:, 2:]], 1
)
L = lambda i: cv2.cvtColor(i.astype(np.float32) / 255, cv2.COLOR_BGR2LAB) / np.float32([100, 60, 60])
in_ = cv2.erode(fg.astype(np.uint8), np.ones((9, 9))) > 0
X = cv2.GaussianBlur(ren, (0, 0), 4)[in_][::37]
Y = cv2.GaussianBlur(war, (0, 0), 4)[in_][::37]
A = q(L(X[None])[0])
C = np.linalg.solve(A.T @ A + np.eye(A.shape[1]) * len(A) * 2e-4, A.T @ L(Y[None])[0]).astype(np.float32)
bt = B[ys, xs]
lb = L(bt[None])[0]
lo, hi = np.percentile(L(X[None])[0], [0.5, 99.5], axis=0)
cl = np.clip(lb, lo, hi)
m = (q(cl) @ C + (lb - cl)).astype(np.float32)
m = (cv2.cvtColor((m * np.float32([100, 60, 60]))[None], cv2.COLOR_LAB2BGR)[0] * 255).clip(0, 255)
# projection
d = p[:, 1] + D
u = (F0 * p[:, 0] / d + 1023.5).astype(np.float32)
v = (-F0 * p[:, 2] / d + 1023.5).astype(np.float32)


def smp(i, u, v, k=cv2.INTER_LINEAR):
    out = []
    for s in range(0, len(u), 2**24 // 2):
        uu = u[s : s + 2**23]
        h = -(-len(uu) // 4096)
        a1 = np.full(h * 4096, -1, np.float32)
        a2 = a1.copy()
        a1[: len(uu)] = uu
        a2[: len(uu)] = v[s : s + 2**23]
        out.append(cv2.remap(i, a1.reshape(h, 4096), a2.reshape(h, 4096), k).reshape(h * 4096, -1)[: len(uu)])
    return np.concatenate(out)


dep = np.where(fg, FP[..., 1], 9).astype(np.float32)
dmax = cv2.dilate(np.where(fg, FP[..., 1], -9).astype(np.float32), np.ones((3, 3)))
vis = (p[:, 1] - smp(dmax, u, v, cv2.INTER_NEAREST)[:, 0]) < 0.0025
view = -np.stack([p[:, 0], d, p[:, 2]], 1)
view /= np.linalg.norm(view, axis=1, keepdims=True)
f = (n * view).sum(1)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
wt = (vis * ss(f, 0.12, 0.42)).astype(np.float32)
# feather in texture space inside charts
Wm = np.zeros(ok.shape, np.float32)
Wm[ys, xs] = wt
k = ok.astype(np.float32)
Wm = np.minimum(Wm, cv2.GaussianBlur(Wm, (0, 0), 2) / (cv2.GaussianBlur(k, (0, 0), 2) + 1e-3))
wt = Wm[ys, xs][:, None]
c = smp(war, u, v, cv2.INTER_CUBIC).astype(np.float32)
# ---- what the picture does not show: limbs take the picture straight through (their backs are the same burnt skin), and the rest is
# painted in 3D: char broken into plates (Worley cells), soot, scorched flesh, bare vertebrae. Metres; the front is -y.
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
q = p * (2.0 / np.ptp(p[:, 2])); q = q - np.float32([0, 0, q[:, 2].min()]); rg = np.random.default_rng(7); need = np.where(wt[:, 0] < .995)[0]; Q = q[need]; NN = n[need]
def noi(Q, s, k):   # smooth value noise, features s metres across, -1..1
    G = np.random.default_rng(k).normal(size=(32, 32, 32)).astype(np.float32); return map_coordinates(G, (Q / s + 7.3).T % 31.999, order=1, mode='grid-wrap').astype(np.float32)
fbm = lambda Q, s, k: (noi(Q, s, k) + .5 * noi(Q, s / 2.1, k + 1) + .25 * noi(Q, s / 4.3, k + 2)) / 1.2
def cells(Q, g, k):   # distance to the nearest plate edge, and a random tone for each plate
    r = np.random.default_rng(k); lo, hi = Q.min(0) - g, Q.max(0) + g; X = np.stack(np.meshgrid(*[np.arange(a, b, g) for a, b in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3); X = X + r.uniform(-.48, .48, X.shape) * g
    d, i = cKDTree(X).query(Q, k=3, workers=4); a = X[i[:, 0]]; e = 9.0
    for j in (1, 2): b = X[i[:, j]]; e = np.minimum(e, ((d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(b - a, axis=1))))
    return e.astype(np.float32), r.uniform(-1, 1, len(X)).astype(np.float32)[i[:, 0]]
warp = np.stack([noi(Q, .030, 40 + i) * .0085 + noi(Q, .010, 45 + i) * .0030 + noi(Q, .0045, 48 + i) * .0012 for i in range(3)], 1); E1, T1 = cells(Q * np.float32([1, 1, .8]) + warp, .043, 1); E2, T2 = cells(Q + warp * .7, .017, 2)
g1, g2, g3, fine = fbm(Q, .16, 11), fbm(Q, .05, 21), fbm(Q, .09, 31), noi(Q, .0035, 41) * .6 + noi(Q, .008, 42) * .6
z, y, x = Q[:, 2], Q[:, 1], np.abs(Q[:, 0]); w1 = .0010 + .0011 * ss(noi(Q, .06, 51), -1.2, 1.2); k1 = np.exp(-((E1 / w1) ** 2)) * (.12 + .88 * ss(noi(Q, .055, 52) + .5 * noi(Q, .02, 57), -.7, .5)) * (1 - .75 * ss(z, 1.72, 1.78)); k2 = np.exp(-((E2 / .0008) ** 2)) * ss(noi(Q, .045, 53) + .4 * noi(Q, .015, 58), -.3, .9) * .85
rim = np.exp(-(((E1 - .0042) / .0022) ** 2)) * .16; tone = 42 + 14 * g1 + 14 * g2 + 6 * T1 + 4 * T2 + 11 * fine; tone = np.clip(tone * (1 + rim), 11, 120)
C = tone[:, None] * np.float32([1.03, .99, .98])   # blue-black char, grey where the ash lies
raw = (ss(g3 + .55 * noi(Q, .014, 61) + .35 * noi(Q, .006, 62), .45, 1.5) * .75 * (.5 + .5 * ss(z, 1.0, 1.3)))[:, None]; C = C * (1 - raw) + raw * (tone[:, None] * np.float32([.80, .84, 1.42]))   # scorched flesh showing through
M0 = m[need]; lm = M0.mean(1); flesh = (ss((M0[:, 2] - M0[:, 0]) / 255, .08, .20) * ss(.045 - y, 0, .05) * ss(z, 1.12, 1.18) * (z < 1.62) * (x < .24))[:, None]
C = C * (1 - flesh) + flesh * M0 * (1 + .22 * fine + .12 * g2)[:, None]   # between the ribs the generator's flesh was right
bone = (ss(lm, 120, 200) * (x < .045) * (y > 0) * ss(z, .95, 1.05) * (z < 1.7))[:, None]; C = C * (1 - bone) + bone * (np.float32([118, 146, 164]) * (.80 + .16 * g2 + .14 * fine)[:, None])   # vertebrae burnt bare
scalp = (ss(z, 1.76, 1.80) * ss(g2 + .6 * g1 + .35 * noi(Q, .012, 71) + .05, -.25, .75))[:, None]; C = C * (1 - scalp * .8) + scalp * .8 * (np.float32([84, 88, 112]) * (.9 + .25 * g1 + .2 * fine)[:, None])
C = C * (1 - np.maximum(k1, k2) * .82)[:, None]
limb = np.maximum(ss(x - (.215 + .10 * np.clip(1.30 - z, 0, .4)), 0, .03) * ss(z, .70, .75), ss(.93 - z, 0, .06)); f_ = f[need]; X_ = (ss(-f_, .18, .5) * limb)[:, None]
C = C * (1 - X_) + X_ * c[need]
m = m.copy(); m[need] = C; print('painted texels', len(need), 'limb share', float((X_ > .5).mean()), 'bone', float((bone > .5).mean()), 'flesh', float((flesh > .5).mean()))
R = c * wt + m * (1 - wt)
for ex, ez in ((-.0568, 1.8478), (.0318, 1.8490)):   # the painted eyes go: real ones are set in (parts.py)
    r = np.hypot((q[:, 0] - ex) / .0235, (q[:, 2] - ez) / .0195); k = ((q[:, 1] < -.13) * (1 - ss(r, .72, 1.0)))[:, None]; R = R * (1 - k) + k * np.float32([20, 14, 30]) * (.8 + .4 * r[:, None])
O = np.zeros_like(B)
O[ys, xs] = R.clip(0, 255)
z = (~ok).astype(np.uint8)
_, lab = cv2.distanceTransformWithLabels(z, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
lut = np.zeros((lab.max() + 1, 3), np.uint8)
lut[lab[ys, xs]] = O[ys, xs]
O[~ok] = lut[lab[~ok]]
cv2.imwrite(out, O, [cv2.IMWRITE_PNG_COMPRESSION, 1])
cv2.imwrite(o + '/weight.png', (Wm * 255).astype(np.uint8))
print('projected share', float((wt > 0.5).mean()), 's', time.time() - t0)
