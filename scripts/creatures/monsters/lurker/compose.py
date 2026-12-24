# python3 compose.py body.png head.png out/ : puts the finely painted head on the body picture, writes the clean picture (1x, for
# the shape) and the aged one at 4x (for the skin). The body picture is cleaned of stray bits first.
import sys, cv2, numpy as np
b, h, o = sys.argv[1:4]; im = cv2.imread(b)[..., :3]; H, W = im.shape[:2]; Z = 4; X0, Y0, X1, Y1 = 316, 46, 526, 296
m = np.zeros((H, W), np.uint8)
for x0, y0, x1, y1 in ((163, 1036, 173, 1064), (300, 700, 337, 728), (436, 728, 452, 756), (360, 822, 372, 842)): m[y0:y1, x0:x1] = 1
g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); d = np.zeros_like(m); d[1028:1068, 144:176] = g[1028:1068, 144:176] < 100; m |= cv2.dilate(d, np.ones((5, 5))); im = cv2.inpaint(im, m, 5, cv2.INPAINT_TELEA)
big = cv2.resize(im, None, fx=Z, fy=Z, interpolation=cv2.INTER_LANCZOS4).astype(np.float32); hd = cv2.resize(cv2.imread(h)[..., :3], ((X1 - X0) * Z, (Y1 - Y0) * Z), interpolation=cv2.INTER_AREA).astype(np.float32)
R = big[Y0 * Z:Y1 * Z, X0 * Z:X1 * Z]; hd += np.median(R[:200, :200], (0, 1)) - np.median(hd[:200, :200], (0, 1))
# the head, retouched: staple out, eyes sunk in black hollows with one wet spark each, the knot dirty (points in the head picture, scaled)
def blob(cx, cy, rx, ry, soft=1.6, ang=0):
    yy, xx = np.mgrid[0:hd.shape[0], 0:hd.shape[1]].astype(np.float32); c_, s_ = np.cos(np.radians(ang)), np.sin(np.radians(ang)); u = ((xx - cx) * c_ + (yy - cy) * s_) / rx; v = (-(xx - cx) * s_ + (yy - cy) * c_) / ry; r_ = np.sqrt(u * u + v * v); return np.clip((soft - r_) / (soft - 1 + 1e-6), 0, 1)[..., None]
ox, oy = (290 - X0) * Z, (40 - Y0) * Z   # the points below were read off a view that began at 290,40
q8 = hd.clip(0, 255).astype(np.uint8); sm = (blob(595 + ox, 313 + oy, 17, 19, 1.3)[..., 0] > 0).astype(np.uint8); hd = np.where(sm[..., None] > 0, cv2.inpaint(q8, sm, 7, cv2.INPAINT_TELEA), q8).astype(np.float32)
for cx, cy, a in ((424, 487, -8), (584, 471, 8)):
    cx += ox; cy += oy; hd *= 1 - .62 * blob(cx, cy - 6, 26, 14, 2.6, a); e_ = blob(cx, cy, 24, 11, 1.25, a); hd = hd * (1 - e_) + np.array([9, 8, 10]) * e_; s_ = blob(cx - 6, cy - 4, 1.6, 1.5, 2.4) * .75; hd = hd * (1 - s_) + np.array([205, 212, 212]) * s_
yy = np.mgrid[0:hd.shape[0], 0:hd.shape[1]][0]; kn = (np.clip((232 + oy - yy) / 30, 0, 1) * (np.abs(hd - np.median(hd[:200, :200], (0, 1))).max(-1) > 14))[..., None]; kn = cv2.GaussianBlur(kn.astype(np.float32), (0, 0), 2)[..., None]; hd *= 1 - kn * np.array([.52, .46, .40])
w = np.ones(hd.shape[:2], np.float32); n = 30 * Z; w[-n:] = np.linspace(1, 0, n)[:, None] ** .8; e = 8 * Z; r = np.clip(np.arange(w.shape[1]) / e, 0, 1); w *= np.minimum(r, r[::-1])[None]; w[:e] *= np.linspace(0, 1, e)[:, None]; w = (w * w * (3 - 2 * w))[..., None]
big[Y0 * Z:Y1 * Z, X0 * Z:X1 * Z] = hd * w + R * (1 - w); big = big.clip(0, 255); one = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA).clip(0, 255).astype(np.uint8); cv2.imwrite(o + '/clean.png', one)
# ageing: deeper folds, livid hands and feet, grime in the hollows (worked out small, applied large; gentler on the head)
up = lambda q: cv2.resize(q.astype(np.float32), (W * Z, H * Z), interpolation=cv2.INTER_CUBIC); lab = cv2.cvtColor(big.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); L1 = cv2.cvtColor(one.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)[..., 0]; L = lab[..., 0]
lo = up(cv2.GaussianBlur(L1, (0, 0), 14)); det = L - lo; y = np.arange(H)[:, None] / H; x = np.abs(np.arange(W)[None] - W / 2) / W; body = up(np.repeat(np.clip((y - .19) / .04, 0, 1), W, 1)); k = 1.28 + .47 * body
L2 = lo + det * k; L2 = 50 + (L2 - 56) * 1.12; q = np.random.default_rng(2); N = sum(cv2.resize(q.normal(size=(H // s + 2, W // s + 2)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * a for s, a in ((90, .5), (40, .45), (16, .35), (6, .25)))
liv = np.clip(np.clip((y - .60) / .16, 0, 1) * (x > .16) + np.clip((y - .80) / .16, 0, 1) * (x <= .24) * .8 + .28 * np.clip(N - .35, 0, 1.2) * (y > .2), 0, 1); liv = up(cv2.GaussianBlur(liv.astype(np.float32), (0, 0), 5)); N = up(N)
L2 *= 1 - .40 * liv; lab[..., 1] = lab[..., 1] * 1.12 + 3.5 * liv; lab[..., 2] = lab[..., 2] * 1.05 + 1.6 - 1.5 * liv; gr = np.clip((-det - 1) / 6, 0, 1) * np.clip(.6 + .5 * N, 0, 1) * (.35 + .65 * body); L2 *= 1 - .30 * gr; lab[..., 2] += 4 * gr; lab[..., 1] += 1.5 * gr
lab[..., 0] = np.clip(L2, 1, 97); cv2.imwrite(o + '/aged.png', (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255).astype(np.uint8))
