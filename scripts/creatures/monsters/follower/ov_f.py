# python3 ov.py cutout.png mapsdir : crop the picture the way the generator does, and check how well the model covers it
import sys, numpy as np, cv2

src, o = sys.argv[1:3]
im = cv2.imread(src, -1)
a = im[..., 3]
ys, xs = np.where(a > 204)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
h = int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10)
M = np.float32([[1024 / h, 0, -(cx - h) * 1024 / h], [0, 1024 / h, -(cy - h) * 1024 / h]])
P = cv2.warpAffine(im, M, (2048, 2048), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
cv2.imwrite(o + '/pic.png', P)
cv2.imwrite(o + '/pic4.png', cv2.warpAffine(im, M * 2, (4096, 4096), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)))   # the same crop, twice as sharp
f = np.load(o + '/front_DiffCol.npy')
s = lambda x: np.where(x < 0.0031308, x * 12.92, 1.055 * np.clip(x, 1e-6, 1) ** (1 / 2.4) - 0.055)
F = (np.clip(s(f), 0, 1)[..., ::-1] * 255).astype(np.uint8)
pos = np.load(o + '/front_Position.npy')
fg = np.abs(pos).sum(-1) > 0
cv2.imwrite(o + '/ren.png', F)
A = P[..., 3] > 128
print('IoU', (A & fg).sum() / (A | fg).sum(), 'h', h)
for n, m in (('pic', A), ('ren', fg)):
    y, x = np.where(m)
    print(n, x.min(), x.max(), y.min(), y.max())
G = np.full(P.shape[:2] + (3,), 128, np.uint8)
B = G.copy()
B[A] = P[A][:, :3]
C = G.copy()
C[fg] = F[fg]
D = np.zeros_like(G)
D[..., 2] = A * 255
D[..., 1] = fg * 255
cv2.imwrite(
    o + '/ov_full.jpg',
    np.hstack([cv2.resize(i[:, 450:1600], (575, 1024), interpolation=cv2.INTER_AREA) for i in (B, C, D)]),
)
cv2.imwrite(
    o + '/ov_head.jpg',
    np.hstack([cv2.resize(i[80:560, 780:1260], (720, 720)) for i in (B, C, cv2.addWeighted(B, 0.5, C, 0.5, 0))]),
)
