# python3 clean_ribs.py cutout.png clean.png : paint out the background left between the ribs (cool-tinted specks in the chest)
import sys
import cv2, numpy as np

i = cv2.imread(sys.argv[1], -1)
a = i[..., 3] > 128
b = i[..., :3].astype(int)
ys, xs = np.where(a)
y0, y1 = ys.min(), ys.max()
H = y1 - y0
w = (b.min(-1) > 120) & ((b[..., 2] - b[..., 0]) < 5) & a
r = np.zeros_like(w)
r[
    y0 + int(0.30 * H) : y0 + int(0.46 * H),
    xs.min() + int(0.29 * (xs.max() - xs.min())) : xs.min() + int(0.70 * (xs.max() - xs.min())),
] = True
w &= r
n, l, s, _ = cv2.connectedComponentsWithStats(w.astype(np.uint8))
k = np.isin(l, [j for j in range(1, n) if s[j, 4] > 5])
m = cv2.dilate(k.astype(np.uint8), np.ones((3, 3)), iterations=2)
print('white px', k.sum(), 'blobs', n)
o = cv2.inpaint(i[..., :3], m, 5, cv2.INPAINT_TELEA)
f = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1)[..., None]
o = (o * (1 - f) + np.array([14, 10, 26]) * f).astype(np.uint8)
cv2.imwrite(sys.argv[2], np.dstack([o, i[..., 3]]))
