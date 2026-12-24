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
H = np.clip((440 - np.arange(2048, dtype=np.float32)) / 60, 0, 1)[:, None]; H = H * H * (3 - 2 * H); fl *= (1 - H)[..., None]  # the head: the picture as it is, the modelled mouth and nails are placed on it by its pixels
gy, gx = np.mgrid[0:2048, 0:2048].astype(np.float32)
war = cv2.remap(ext, gx + fl[..., 0], gy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
war = (war.astype(np.float32) + .75 * (war.astype(np.float32) - cv2.GaussianBlur(war.astype(np.float32), (0, 0), 5)) * (1 - .6 * H[..., None])).clip(0, 255).astype(np.uint8)   # crisper stripes, ribs and folds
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
hd = smp(np.repeat(H, 2048, 1), u, v)[:, 0]; vis2 = (p[:, 1] - smp(dmax, u, v, cv2.INTER_NEAREST)[:, 0]) < 0.006
wt = (vis * ss(f, 0.12, 0.42) * (1 - hd) + vis2 * ss(f, 0.08, 0.30) * hd).astype(np.float32)
# feather in texture space inside charts
Wm = np.zeros(ok.shape, np.float32)
Wm[ys, xs] = wt
k = ok.astype(np.float32)
Wm = np.minimum(Wm, cv2.GaussianBlur(Wm, (0, 0), 2) / (cv2.GaussianBlur(k, (0, 0), 2) + 1e-3))
wt = Wm[ys, xs][:, None]
c = smp(war, u, v, cv2.INTER_CUBIC).astype(np.float32)
# the studio light painted into the picture (one side in shadow) is evened out against the generator's unlit colours, broad shapes only
mr = (cv2.cvtColor(((q(np.clip(L(ren), lo, hi).reshape(-1, 3)) @ C) * np.float32([100, 60, 60])).reshape(1, -1, 3).astype(np.float32), cv2.COLOR_LAB2BGR).reshape(2048, 2048, 3) * 255).clip(0, 255)
gl = lambda i: cv2.cvtColor(i.astype(np.float32), cv2.COLOR_BGR2GRAY) * fg; fz = lambda i: cv2.GaussianBlur(i, (0, 0), 26); G_ = np.clip((fz(gl(mr)) + 2) / (fz(gl(war)) + 2), .7, 1.9) ** .8
print('light gain', np.percentile(G_[fg], [5, 50, 95]).round(2)); c = c * smp(G_.astype(np.float32), u, v)
R = c * wt + m * (1 - wt)
# the skull: one dead skin all round. The picture's grey rim and the generator's pink are both brought to the forehead's colour, with bruises
from scipy import ndimage as nd
k_ = p[:, 2] > .30; h_ = p[k_].astype(np.float32); r_ = R[k_].astype(np.float32); fr_ = ss(f[k_], .74, .94) * (wt[k_, 0] > .5)
g0 = h_.min(0); cell = .006; ix = ((h_ - g0) / cell).astype(int); sh = ix.max(0) + 1; fl_ = np.ravel_multi_index(ix.T, sh); cnt = np.bincount(fl_, minlength=int(np.prod(sh))).astype(np.float32).reshape(sh)
G3 = lambda x: nd.gaussian_filter(x, 1.3); den = G3(cnt) + 1e-6; w_ = wt[k_, 0]; big = lambda x: nd.gaussian_filter(np.bincount(fl_, x, int(np.prod(sh))).reshape(sh).astype(np.float32), 3)[tuple(ix.T)]; cw = big(w_); cn = big(np.ones(len(w_))) + 1e-6; m_ = m[k_]; mw = big(1 - w_) + 1e-3
# in holes of the projection the generator's colour is first pulled to the picture's colour round about
gm = np.stack([(big(c[k_][:, j] * w_) / (cw + 1e-3) + 4) / (big(m_[:, j] * (1 - w_)) / mw + 4) for j in range(3)], 1); cf = np.clip(cw / cn * 2.5 - .3, 0, 1)[:, None]; r_ = c[k_] * wt[k_] + m_ * (1 - wt[k_]) * (1 - cf + cf * np.clip(gm, .4, 2)); r_ = r_.astype(np.float32)
low = np.stack([(G3(np.bincount(fl_, r_[:, j], int(np.prod(sh))).reshape(sh).astype(np.float32)) / den)[tuple(ix.T)] for j in range(3)], 1)
fh = (abs(h_[:, 0]) < .05) & (h_[:, 2] > .425) & (h_[:, 2] < .47) & (fr_ > .9); S_ = np.median(r_[fh], 0) * 1.06; print('forehead colour', S_.round())
top = ss(h_[:, 2], .422, .438); back = ss(h_[:, 1], .215, .245) * ss(h_[:, 2], .312, .335); nois = np.random.default_rng(4).normal(size=(3, 40, 40, 40)).astype(np.float32); nz = lambda i, w: nd.map_coordinates(nois[i], ((h_ - g0) / w).T % 38, order=1)
n1 = nz(0, .030) * .6 + nz(1, .011) * .5 + nz(2, .0045) * .3; a_ = (np.maximum(top, back) * (1 - fr_))[:, None]; gain = np.clip(S_ / (low + 1), .45, 2.2)
br = np.clip(n1 * .9, 0, 1)[:, None] * a_; r2_ = r_ * (1 - a_ + a_ * gain); r2_ = r2_ * (1 - br * .42 * np.float32([.85, 1.0, .80])) * (1 - .10 * a_ * np.clip(-n1, -1, 1)[:, None]); R[k_] = r2_
O = np.zeros_like(B)
# the shirt's stripes go on round the back and along the sleeves, where the generator only left streaks
MX, MZ = lambda x: x * .53361 + .0017, lambda z: z * .53361 - .486
ax2 = np.abs(p[:, 0] - .0017); a0, a1 = np.array([.172 * .53361, MZ(1.445)]), np.array([.352 * .53361, MZ(.90)]); dr = (a1 - a0) / np.linalg.norm(a1 - a0); off_ = (ax2 - a0[0]) * dr[1] - (p[:, 2] - a0[1]) * dr[0]
arm_ = ax2 > MX(np.interp(p[:, 2], [MZ(1.0), MZ(1.2), MZ(1.4), MZ(1.5)], [.215, .19, .165, .14])) ; uu = np.where(arm_, off_, p[:, 0]); lum = R.mean(1); sat = (R.max(1) - R.min(1)) / (R.max(1) + 1)
sh_ = ss(p[:, 2], MZ(.80), MZ(.82)) * (1 - ss(p[:, 2], MZ(1.49), MZ(1.52))) * np.where(arm_, ss(p[:, 2], MZ(.93), MZ(.95)), 1) * ss(lum, 45, 75) * (1 - ss(sat, .34, .46)) * (1 - ss(wt[:, 0], .1, .6)) * ((np.abs(p[:, 0]) > .06) | (p[:, 1] > .2))
ny_, nx_ = np.abs(n[:, 1]), np.abs(n[:, 0]); uu = np.where(ny_ > nx_ * .9, uu, p[:, 1]); sh_ = sh_ * ss(np.maximum(ny_, nx_) - .9 * np.minimum(ny_, nx_), .06, .30)     # seen from the side they run by depth
wv = .0009 * np.sin(p[:, 2] * 70 + p[:, 0] * 25) + .0006 * np.sin(p[:, 2] * 190); ph = ((uu + wv) / (.036 * .53361)) % 1; ln = np.exp(-((ph - .42) / .055) ** 2) + np.exp(-((ph - .62) / .055) ** 2)
rag_ = .75 + .25 * np.sin(p[:, 2] * 310 + 9 * np.sin(uu * 400)); k9 = (sh_ * np.clip(ln, 0, 1) * rag_)[:, None].astype(np.float32); R = R * (1 - k9 * np.float32([.36, .46, .52])); print('stripes on', float((sh_ > .5).mean()))
# dead skin: less pink, but the raw flesh keeps its red
q9 = R[:, 2] / (R[:, 1] + 1); dead = (np.maximum(ss(p[:, 2], .305, .335), ss(-p[:, 2], -MZ(.95), -MZ(.92))) * (1 - ss(q9, 1.36, 1.7)) * .5)[:, None]; R = R * (1 - dead) + lum[:, None] * np.float32([.93, 1.0, 1.06]) * dead
# the game darkens this body (tint .6) and shows it at night: everything is lifted, the head most of all, with a soft shoulder
def lift(rgb, g): x = np.clip(rgb / 255, 0, 1); x = np.where(x < .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4); x = x * g / (1 + x * (g - 1)); return np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-7) ** (1 / 2.4) - .055) * 255
R = lift(R, (1.55 + .75 * ss(p[:, 2], .30, .35))[:, None].astype(np.float32))
O[ys, xs] = R.clip(0, 255)
z = (~ok).astype(np.uint8)
_, lab = cv2.distanceTransformWithLabels(z, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
lut = np.zeros((lab.max() + 1, 3), np.uint8)
lut[lab[ys, xs]] = O[ys, xs]
O[~ok] = lut[lab[~ok]]
cv2.imwrite(out, O, [cv2.IMWRITE_PNG_COMPRESSION, 1])
cv2.imwrite(o + '/weight.png', (Wm * 255).astype(np.uint8))
print('projected share', float((wt > 0.5).mean()), 's', time.time() - t0)
