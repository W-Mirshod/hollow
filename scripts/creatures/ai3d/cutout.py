# python3 cutout.py picture.png cutout.png : cuts a creature out of its plain studio background (no model needed).
# The background is a smooth field fitted to the picture's own edges; GrabCut settles the outline between sure and unsure.
import sys, numpy as np, cv2
im = cv2.imread(sys.argv[1])[..., :3]; h, w = im.shape[:2]
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
gy, gx = np.mgrid[0:h, 0:w].astype(np.float32); gy = gy / h * 2 - 1; gx = gx / w * 2 - 1
A = np.stack([np.ones_like(gx), gx, gy, gx * gy, gx**2, gy**2, gy**3, gx**2 * gy], -1).reshape(-1, 8)
e = int(.05 * min(h, w)); known = np.zeros((h, w), bool); known[:e] = known[:, :e] = known[:, -e:] = True; known[-e // 2:] = True
L = lab.reshape(-1, 3); k = known.ravel()
for _ in range(8):   # refit on everything that already agrees with the field
    idx = np.where(k)[0]; idx = idx[:: max(1, len(idx) // 60000)]
    C = np.linalg.lstsq(A[idx], L[idx], rcond=None)[0]; r = np.abs(L - A @ C); d = np.sqrt((r[:, 0] * .55) ** 2 + (r[:, 1] * 1.6) ** 2 + (r[:, 2] * 1.6) ** 2)
    k = d < 7
d = d.reshape(h, w)
# A soft shadow on the floor: the background's own colour, only darker, and smooth.
off = (L - A @ C).reshape(h, w, 3); l = lab[..., 0]; soft = np.sqrt(np.maximum(cv2.blur(l * l, (11, 11)) - cv2.blur(l, (11, 11)) ** 2, 0)) < 7
shade = (np.hypot(off[..., 1], off[..., 2]) < 6) & (off[..., 0] < 0) & (off[..., 0] > -95) & soft; shade[: int(h * .72)] = False
shade = cv2.morphologyEx(cv2.morphologyEx(shade.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7))), cv2.MORPH_DILATE, np.ones((17, 17))) > 0
d = np.where(shade & (np.hypot(off[..., 1], off[..., 2]) < 8), 0, d); fg = cv2.morphologyEx((d > 16).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5)))
n, lb, st, _ = cv2.connectedComponentsWithStats(fg); main = lb == 1 + st[1:, 4].argmax()
mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8); mask[d < 5] = cv2.GC_BGD; mask[main] = cv2.GC_PR_FGD
mask[(cv2.erode(main.astype(np.uint8), np.ones((9, 9))) > 0) & (d > 24)] = cv2.GC_FGD; mask[shade & (d < 1)] = cv2.GC_BGD; mask[: e // 2] = mask[:, : e // 2] = mask[:, -e // 2 :] = cv2.GC_BGD
cv2.grabCut(im, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
m = ((mask == 1) | (mask == 3)).astype(np.uint8); n, lb, st, _ = cv2.connectedComponentsWithStats(m)
keep = np.isin(lb, [i for i in range(1, n) if st[i, 4] > .004 * st[1:, 4].max()])
hole = cv2.connectedComponentsWithStats((~keep).astype(np.uint8)); [keep.__setitem__(hole[1] == i, True) for i in range(1, hole[0]) if hole[2][i, 4] < 60]
a = cv2.GaussianBlur(cv2.erode(keep.astype(np.uint8), np.ones((3, 3))).astype(np.float32), (0, 0), .8)
cv2.imwrite(sys.argv[2], np.dstack([im, (a * 255).astype(np.uint8)]))
print('share', round(float(keep.mean()), 3), 'pieces', n - 1)
