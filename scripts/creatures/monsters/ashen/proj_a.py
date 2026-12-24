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
exec(open('/root/ashen/back_layer.py').read())
np.save(o + '/ZMIN.npy', (p[:, 2] * KM).min())
blue = ss(c[:, 0] - c[:, 2], 2, 10)[:, None] * (c.mean(1, keepdims=True) > 70); wt = wt * (1 - blue)   # the grey studio showing through gaps in the picture
R = c * wt + m * (1 - wt)
# the teeth it painted on lumps go: gums there, and real fangs are set in by parts.py
r_, g_, b_ = R[:, 2], R[:, 1], R[:, 0]; yel = ss(g_ / (r_ + 1), .52, .60) * ss((r_ - b_) / (r_ + 1), .16, .24) * (r_ > 26); qx = q[:, 0] + .012
box = ((np.abs(qx) < .066) & (q[:, 1] < -.092) & (q[:, 2] > 1.476) & (q[:, 2] < 1.646)) | ((np.abs(qx) > .084) & (q[:, 2] > 1.636) & (q[:, 2] < 1.724) & (q[:, 1] < .05) & (np.abs(qx) < .275))
Ym = np.zeros(ok.shape, np.float32); Ym[ys, xs] = yel * box; Ym = cv2.GaussianBlur(cv2.dilate(Ym, np.ones((9, 9))), (0, 0), 3); k_ = np.clip(Ym[ys, xs] * 1.5, 0, 1)[:, None]; i_ = np.where(k_[:, 0] > .01)[0]
gm = np.float32([30, 24, 92]) * np.clip(1 + .45 * noi(q[i_], .006, 5) + .35 * noi(q[i_], .0025, 6), .25, 1.9)[:, None]; R[i_] = R[i_] * (1 - k_[i_]) + k_[i_] * gm; print('gum texels', len(i_))
# black smears where the picture had shadow or nothing: raw flesh on the roots of the jaw halves and on the upper gum
v_ = R.max(1); dk = ss(-v_, -78, -46) * ss(-(R[:, 2] - R[:, 0]) / (v_ + 1), -.62, -.45); zq = q[:, 2]; bx = ((np.abs(qx) > .070) & (np.abs(qx) < .165) & (zq > 1.585) & (zq < 1.705) & (q[:, 1] < .06)) | ((np.abs(qx) < .062) & (zq > 1.600) & (zq < 1.654) & (q[:, 1] < -.105))
Dm = np.zeros(ok.shape, np.float32); Dm[ys, xs] = dk * bx; Dm = cv2.GaussianBlur(cv2.dilate(Dm, np.ones((5, 5))), (0, 0), 3); k_ = np.clip(Dm[ys, xs] * 1.4, 0, 1)[:, None]; i_ = np.where(k_[:, 0] > .01)[0]
gm = np.float32([26, 21, 78]) * np.clip(1 + .45 * noi(q[i_], .006, 7) + .35 * noi(q[i_], .0025, 8), .3, 1.9)[:, None]; R[i_] = R[i_] * (1 - k_[i_]) + k_[i_] * gm; print('smears', len(i_))
gu = ss(-np.abs(qx), -.066, -.056) * ss(-q[:, 1], .100, .112) * ss(-(zq + .0035 * noi(q, .009, 9)), -1.652, -1.640) * ss(zq, 1.585, 1.595); i_ = np.where(gu > .01)[0]; k_ = gu[i_][:, None]
gm = np.float32([30, 25, 98]) * np.clip(1 + .45 * noi(q[i_], .006, 7) + .35 * noi(q[i_], .0025, 8), .35, 1.9)[:, None]; R[i_] = R[i_] * (1 - k_) + k_ * gm; print('upper gum', len(i_))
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
