# python3 -I detail.py mapsdir view.json out.png : what the picture never saw (sides, back) gets the picture's own fine grain, stains, and streaked hair instead of a smooth guess
import sys, json, numpy as np, cv2
o, vj, out = sys.argv[1:4]; V = json.load(open(vj)); B = cv2.imread(o + '/base2.png')[..., :3].astype(np.float32) / 255; W = cv2.imread(o + '/weight.png', 0).astype(np.float32) / 255; T = B.shape[0]; P = np.load(o + '/POSITION.npy', mmap_mode='r'); N = np.load(o + '/NORMAL.npy', mmap_mode='r'); war = cv2.imread(o + '/war.png').astype(np.float32) / 255
ok = np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6; ys, xs = np.where(ok); p = np.asarray(P[ys, xs, :3]); n = np.asarray(N[ys, xs, :3]).copy(); n = n * 2 - 1 if n.min() >= 0 else n; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; m = (p + np.float32(V['off'])) * V['scale']; w = W[ys, xs]; c = B[ys, xs]; lum = c.mean(1); X, Y, Z = m.T
F0 = 1024 / np.tan(np.radians(15)); D = 1.8660254; rng = np.random.default_rng(5)
def smp(im, u, v):
    r = []
    for s in range(0, len(u), 2 ** 23): a, b = u[s:s + 2 ** 23], v[s:s + 2 ** 23]; h = -(-len(a) // 4096); q = np.full(h * 4096, -1, np.float32); t = q.copy(); q[:len(a)] = a; t[:len(a)] = b; r.append(cv2.remap(im, q.reshape(h, 4096), t.reshape(h, 4096), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(h * 4096, -1)[:len(a)])
    return np.concatenate(r)
def noise3(q, seed):   # smooth 3D noise from three crossed sheets
    r = 0
    for i, (a, b) in enumerate(((0, 1), (1, 2), (0, 2))):
        g = np.random.default_rng(seed + i).random((256, 256), np.float32); r = r + smp(g, ((q[:, a] * 1.0 + 40.3 * i) % 255).astype(np.float32), ((q[:, b] + 17.7) % 255).astype(np.float32))[:, 0]
    return r / 3
# the head's hair: dark, on the head, not the face's own hollows
front = (np.abs(X) < .085) & (n[:, 1] < .35) & (Z < 2.43) & (Y < -.03); hair = (Z > 2.08) & (lum < .23) & ~front; print('hair share', hair.mean())
# grain: the picture's fine part, laid on straight through from the front for the back, folded round for the sides
g = war.mean(2); lo = cv2.GaussianBlur(g, (0, 0), 13); hp = cv2.GaussianBlur(g, (0, 0), .7) - lo; hp = hp / (cv2.GaussianBlur(np.abs(hp), (0, 0), 30) + .012); hp = np.clip(hp, -2.4, 2.4)
z = np.round((Z - Z.min()) / .02).astype(int); arm = np.abs(X) > .21; yc = np.zeros_like(Y)
for sel in (~arm, arm & (X > 0), arm & (X < 0)): cnt = np.bincount(z[sel], minlength=z.max() + 1); s = np.bincount(z[sel], Y[sel], z.max() + 1) / np.maximum(cnt, 1); yc[sel] = s[z[sel]]
u = F0 * p[:, 0] / D + 1023.5; v = -F0 * p[:, 2] / D + 1023.5; fold = u - np.sign(n[:, 0]) * np.abs(Y - yc) / V['scale'] * F0 / D; k = np.clip(np.abs(n[:, 0]) * 1.6 - .5, 0, 1)
h = smp(hp, u.astype(np.float32), v.astype(np.float32))[:, 0] * (1 - k) + smp(hp, fold.astype(np.float32), v.astype(np.float32))[:, 0] * k; stain = np.clip(noise3(m * 26, 1) * .55 + noise3(m * 70, 7) * .45, 0, 1); stain = (stain - stain.mean()) / stain.std()
fine = noise3(m * 420, 11); fine = (fine - fine.mean()) / fine.std(); un = (1 - w) * (~hair); linen = np.clip((c[:, 2] - c[:, 0]) / .07, 0, 1)   # warm = linen (BGR)
gain = 1 + un * (.17 * h + .15 * stain * (.6 + .6 * linen) + .055 * fine); q = c * np.clip(gain, .35, 1.75)[:, None]; dirt = np.clip(stain - .7, 0, 1.4)[:, None] * (un * linen)[:, None] * .5; q = q * (1 - dirt) + q * np.float32([.42, .55, .72]) * dirt   # brown soaked patches
# hair: strands from the parting down
az = np.arctan2(X, -(Y - .045)); strand = np.zeros((512, 4096), np.float32); base = np.zeros(4096, np.float32)
for s_, a_ in ((1.0, .8), (2.2, .7), (6, .3)): r = rng.random(4096).astype(np.float32); r = cv2.GaussianBlur(np.tile(r, 3)[None], (0, 0), s_)[0, 4096:8192]; base += a_ * (r - r.mean()) / r.std()
for i in range(512): strand[i] = np.interp((np.arange(4096) + 22 * np.sin(i / 71) + 9 * np.sin(i / 23 + 2)) % 4096, np.arange(4096), base)
H = smp(strand, ((az / (2 * np.pi) + .5) * 4095).astype(np.float32), ((2.52 - Z) / .5 * 511).clip(0, 511).astype(np.float32))[:, 0]; H = np.clip(H * .20 + .42, 0, 1.6); hc = np.float32([.100, .092, .092]) * (.45 + 1.05 * H ** 1.5)[:, None]; wet = np.clip(H - .85, 0, 1)[:, None] * np.float32([.22, .20, .20]); keep = np.clip(w * 1.3 - .15, 0, 1)[:, None]
q = np.where(hair[:, None], q * keep + (hc + wet) * (1 - keep), q); R = B.copy(); R[ys, xs] = q
zz = (~ok).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(zz, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); lut = np.zeros((lab.max() + 1, 3), np.float32); lut[lab[ys, xs]] = q; R[~ok] = lut[lab[~ok]]; cv2.imwrite(out, (R * 255).clip(0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 1]); print('grain on', round(float((un > .5).mean()), 2))
