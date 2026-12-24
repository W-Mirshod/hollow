# proj.py mapsdir base.png out.png : project the source picture on the model's texture, colour-match the rest
import sys, numpy as np, cv2, time

o, base, out, lo_, hi_ = sys.argv[1:6]   # lo_: the cut-out the shape was made from; hi_: the same picture larger, its head repainted finer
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
# the finer picture through the same crop (ov.py's) and the same correction, at 4096
K_ = 2
a_ = cv2.imread(lo_, -1)[..., 3]; hi = cv2.imread(hi_, -1); Z_ = hi.shape[1] / a_.shape[1]; ys_, xs_ = np.where(a_ > 204); x0_, x1_, y0_, y1_ = xs_.min(), xs_.max(), ys_.min(), ys_.max()
cx_, cy_ = (x0_ + x1_) // 2, (y0_ + y1_) // 2; h_ = int((max(x1_ - x0_, y1_ - y0_) // 2 + 1) * 1.10)
ha = cv2.erode((hi[..., 3] > 235).astype(np.uint8), np.ones((3, 3)), iterations=3); _, lb_ = cv2.distanceTransformWithLabels(1 - ha, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yy_, xx_ = np.where(ha); lt_ = np.zeros((lb_.max() + 1, 3), np.uint8); lt_[lb_[yy_, xx_]] = hi[yy_, xx_, :3]
he = hi[..., :3].copy(); he[ha == 0] = lt_[lb_[ha == 0]]; bb = cv2.GaussianBlur(he, (0, 0), 5); he[ha == 0] = bb[ha == 0]
gy_, gx_ = np.mgrid[0 : 2048 * K_, 0 : 2048 * K_].astype(np.float32); gx_ = (gx_ + 0.5) / K_ - 0.5; gy_ = (gy_ + 0.5) / K_ - 0.5; F2 = cv2.resize(fl, (2048 * K_, 2048 * K_), interpolation=cv2.INTER_CUBIC)
px_, py_ = (gx_ + F2[..., 0]) * h_ / 1024 + cx_ - h_, (gy_ + F2[..., 1]) * h_ / 1024 + cy_ - h_
warH = cv2.remap(he, ((px_ + 0.5) * Z_ - 0.5).astype(np.float32), ((py_ + 0.5) * Z_ - 0.5).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); cv2.imwrite(o + '/war_hi.png', warH); print('fine picture', hi.shape, 'zoom', Z_)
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
c = smp(warH, (u + 0.5) * K_ - 0.5, (v + 0.5) * K_ - 0.5, cv2.INTER_CUBIC).astype(np.float32)
R = c * wt + m * (1 - wt)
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
