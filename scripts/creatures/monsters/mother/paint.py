# paint.py <fix dir> <in.png> <out.png> : two repairs by place on the body. 1. The colour match turns her long hair grey. Where the generator itself painted near-black hair, bring the black back.
import sys, numpy as np, cv2
d, a, b = sys.argv[1:4]; P = np.load(d + '/POSITION.npy', mmap_mode='r'); im = cv2.imread(a)[..., :3]; raw = cv2.imread(d + '/base.png')[..., :3]; T = im.shape[0]; K = 5.6 / .89
rs = cv2.resize(raw, (T, T)) if raw.shape[0] != T else raw; l = rs.max(-1).astype(np.float32) / 255; ch = l - rs.min(-1).astype(np.float32) / 255
m = np.clip((.27 - l) / .08, 0, 1) * np.clip((.052 - ch) / .015, 0, 1); out = im.copy()
for y0 in range(0, T, 512):
    p = np.asarray(P[y0:y0 + 512, :, :3]) * K; x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2] + .4356 * K
    m[y0:y0 + 512] *= np.clip((z - 2.9) / .3, 0, 1) * np.clip((.85 - x) / .1, 0, 1) * (1 - np.clip((z - 5.12) / .06, 0, 1) * np.clip((x - .17) / .05, 0, 1)) * (1 - ((y < -.1) & (x < .2) & (z > 4.3) & (z < 5.05)))
m = cv2.GaussianBlur(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), (0, 0), 1.6)
for y0 in range(0, T, 512):
    c = im[y0:y0 + 512].astype(np.float32) / 255; k = m[y0:y0 + 512, :, None]
    dark = np.clip((c - .2) * .55 + .075, .022, .24); out[y0:y0 + 512] = np.clip((c * (1 - k) + dark * k) * 255, 0, 255)
# 2. The hollow behind her split face came out orange; make it wet dark flesh with the folds of a gullet, darker the deeper it lies.
c = .005; Z0, Z1 = 4.3, 5.2; nx, nz = int(.44 / c), int((Z1 - Z0) / c); D = np.full((nz, nx), 9., np.float32); sel = []
for y0 in range(0, T, 512):
    p = np.asarray(P[y0:y0 + 512, :, :3]) * K; x, y, z = p[..., 0], p[..., 1], p[..., 2] + .4356 * K; ok = (np.abs(p).sum(-1) > 1e-6) & (np.abs(x) < .2) & (z > 4.42) & (z < 5.0) & (y < .15)
    i, j = np.nonzero(ok); X, Y, Zz = x[ok], y[ok], z[ok]; np.minimum.at(D, (((Zz - Z0) / c).astype(int), ((X + .22) / c).astype(int)), Y); sel.append((i + y0, j, X, Y, Zz))
i, j, X, Y, Zz = (np.concatenate(q) for q in zip(*sel)); F = cv2.GaussianBlur(cv2.erode(D, np.ones((3, 25), np.uint8)), (0, 0), 2)
deep = Y - F[((Zz - Z0) / c).astype(int), ((X + .22) / c).astype(int)]; o = out[i, j].astype(np.float32)[:, ::-1] / 255; k = np.clip((deep - .025) / .03, 0, 1) * np.clip((o.max(1) - o.min(1) - .10) / .08, 0, 1) * np.clip((.17 - np.abs(X)) / .02, 0, 1)
fold = .72 + .28 * np.sin(Zz * 190 + 2.5 * np.sin(X * 45) + 1.7 * np.sin(Y * 38 + 3 * X * 20)); vein = np.clip(np.sin(X * 160 + 4 * np.sin(Zz * 33) + 3 * np.sin(Y * 50)) - .86, 0, 1) * 3
q = (fold * np.interp(deep, [.02, .12, .35], [1, .74, .34]))[:, None]; flesh = np.array([.80, .13, .11]) * q + np.array([.2, .08, .06]) * vein[:, None] * q; o = o * (1 - k[:, None]) + flesh * k[:, None]; out[i, j] = np.clip(o * 255, 0, 255)[:, ::-1]; print('gullet texels', int((k > .5).sum()))
cv2.imwrite(b, out, [cv2.IMWRITE_PNG_COMPRESSION, 1]); print('hair texels', float((m > .5).mean()))
