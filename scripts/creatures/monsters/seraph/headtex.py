# python3 headtex.py mapsdir picture.png(after ov.py: mapsdir/pic.png) : paints the head. What the camera saw comes from the picture; the rest takes the
# colour of the nearest skin the camera saw, with the grain of the picture's own forehead and neck. Reads verts.npz, writes cols.npy (one sRGB colour a vertex; see headmesh.py).
import sys, numpy as np, cv2
from scipy.spatial import cKDTree
o = sys.argv[1]; D = 1.8660254; F0 = 1024 / np.tan(np.radians(15)); M = np.load(o + '/verts.npz'); p, n, E, ao = M['P'].astype(np.float32), M['N'], M['E'], M['AO']; FP = np.load(o + '/front_Position.npy'); pic = cv2.imread(o + '/pic.png', -1)
a = pic[..., 3]; core = cv2.erode((a > 235).astype(np.uint8), np.ones((3, 3)), iterations=3); _, lab = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yy, xx = np.where(core); lut = np.zeros((lab.max() + 1, 3), np.uint8); lut[lab[yy, xx]] = pic[yy, xx, :3]; ext = pic[..., :3].copy(); ext[core == 0] = lut[lab[core == 0]]
d = p[:, 1] + D; u = (F0 * p[:, 0] / d + 1023.5).astype(np.float32); v = (-F0 * p[:, 2] / d + 1023.5).astype(np.float32); W_ = 4096; pad = lambda q: np.r_[q, np.full(-len(q) % W_, -1, np.float32)].reshape(-1, W_)
smp = lambda i, m: cv2.remap(i, pad(u), pad(v), m).reshape(len(u) + (-len(u) % W_), -1)[: len(u)]
fg = np.abs(FP).sum(-1) > 0; front = cv2.dilate(np.where(fg, FP[..., 1], -9).astype(np.float32), np.ones((3, 3))); vis = (p[:, 1] - smp(front, cv2.INTER_NEAREST)[:, 0]) < .006
view = -np.stack([p[:, 0], d, p[:, 2]], 1); view /= np.linalg.norm(view, axis=1, keepdims=True); f = (n * view).sum(1); ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); inpic = smp(core * 255, cv2.INTER_LINEAR)[:, 0] > 128
mouth = np.hypot((u - 1036) / 330, (v - 940) / 400) < 1   # inside the open mouth the picture is all there is, however steep the wall
w = (vis * inpic * np.where(mouth, ss(f, -.05, .12), ss(f, .16, .48))).astype(np.float32); deg = np.maximum(np.bincount(E.ravel(), minlength=len(p)), 1)
for _ in range(4): w = np.minimum(w, .5 * w + .5 * (np.bincount(E[:, 0], w[E[:, 1]], len(p)) + np.bincount(E[:, 1], w[E[:, 0]], len(p))) / deg)   # soft edge along the skin
w = w.astype(np.float32)[:, None]; c = smp(ext, cv2.INTER_CUBIC).astype(np.float32)
# the outside skin the camera saw (not the mouth: red or toothy) lends its colour
lo = cv2.GaussianBlur(ext, (0, 0), 14); cl = smp(lo, cv2.INTER_LINEAR).astype(np.float32); hsv = cv2.cvtColor(lo, cv2.COLOR_BGR2HSV); mx, my = [np.average(q, weights=(hsv[..., 1] > 120) * (a > 128)) for q in (np.mgrid[0:2048, 0:2048][1], np.mgrid[0:2048, 0:2048][0])]; print('mouth', mx, my)
skin = (w[:, 0] > .6) & (hsv[v.astype(int).clip(0, 2047), u.astype(int).clip(0, 2047), 1] < 88); i = np.random.default_rng(0).choice(np.where(skin)[0], 24000); T = cKDTree(p[i] * [1, .55, 1]); q = np.where(w[:, 0] < .999)[0]
C = c.copy(); far = np.zeros((len(q), 3), np.float32); inside = np.zeros(len(q), bool)
for s in range(0, len(q), 200000):
    dd, j = T.query(p[q[s:s + 200000]] * [1, .55, 1], k=12, workers=2); wt = 1 / (dd + .012) ** 2; far[s:s + 200000] = (cl[i][j] * wt[..., None]).sum(1) / wt.sum(1, keepdims=True)
# grain: a clean piece of forehead, made even, mirrored into a tile, laid on from three sides
g = ext[int(sys.argv[2]):int(sys.argv[3]), int(sys.argv[4]):int(sys.argv[5])].astype(np.float32); g = g / cv2.GaussianBlur(g, (0, 0), 40, borderType=cv2.BORDER_REFLECT); g = np.vstack([np.hstack([g, g[:, ::-1]]), np.hstack([g[::-1], g[::-1, ::-1]])]); cv2.imwrite(o + '/grain.png', (g * 128).clip(0, 255).astype(np.uint8)); h_, w_ = g.shape[:2]; px = 2048 / .9331
pq, nq = p[q] * px, np.abs(n[q]) ** 4; nq /= nq.sum(1, keepdims=True); L = lambda A, B: g[(A.astype(int) % h_), (B.astype(int) % w_)]; tri = L(pq[:, 2], pq[:, 1]) * nq[:, :1] + L(pq[:, 2] + 311, pq[:, 0] + 97) * nq[:, 1:2] + L(pq[:, 1] + 53, pq[:, 0] + 211) * nq[:, 2:]
big = np.sin(p[q] @ [31, 17, 23]) * np.sin(p[q] @ [-13, 29, 41]) * .07; C[q] = far * (1 + (tri - 1) * 1.15) * (1 + big[:, None])
# deep inside the mouth, unseen: dark flesh. Inside is where the skin looks in at the middle of the mouth, not away from it.
cx, cz = (mx - 1023.5) / F0 * 1.7, -(my - 1023.5) / F0 * 1.7; rx, rz = p[:, 0] - cx, p[:, 2] - cz; rl = np.hypot(rx, rz) + 1e-6; sc = np.clip(-(n[:, 0] * rx + n[:, 2] * rz) / rl - .7 * n[:, 1], -1, 1) * 3; sc = np.clip(sc, 0, 1) * ss(-ao, -.95, -.6) * (np.hypot(rx / .19, np.where(rz < 0, rz / .17, rz / .23)) < 1) * ~(vis & ~mouth)
for _ in range(14): sc = .4 * sc + .6 * (np.bincount(E[:, 0], sc[E[:, 1]], len(p)) + np.bincount(E[:, 1], sc[E[:, 0]], len(p))) / deg
inner = ss(sc, .3, .7)[:, None]; C = C * (1 - inner) + (C * .12 + np.float32([22, 16, 78]) * .88) * inner
k = np.clip((ao - .05) / .4, 0, 1); k = .05 + .95 * k * k * (3 - 2 * k); R = (c * w + C * (1 - w)) * (k + (1 - k) * w[:, 0])[:, None]   # hollows the picture did not show go dark
np.save(o + '/cols.npy', R.clip(0, 255)[:, ::-1] / 255); print('seen share', float((w > .5).mean()), 'inner', int((inner>.5).sum()))
