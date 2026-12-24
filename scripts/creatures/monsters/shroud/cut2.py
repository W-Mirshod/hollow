# python3 -I cut2.py design.png cut0.png cut.png "x0,y0,x1,y1 of the face" : mends kit/cutout.py's outline: no holes in the pale face, no background left between hair, arms and rags
import sys, numpy as np, cv2
# where background shows through (pixels of the 832-wide picture)
BOX = [(325, 60, 375, 262), (478, 60, 524, 214), (318, 330, 346, 420), (494, 332, 514, 352), (344, 780, 362, 862), (364, 950, 386, 1018), (410, 1036, 424, 1088), (400, 1130, 434, 1230), (328, 885, 352, 930), (352, 1050, 376, 1210)]
im = cv2.imread(sys.argv[1])[..., :3]; c = cv2.imread(sys.argv[2], -1); a = c[..., 3] > 127; h, w = a.shape; x0, y0, x1, y1 = [int(float(v) * w) for v in sys.argv[4].split(',')]
bg = np.median(np.concatenate([im[: h // 40].reshape(-1, 3), im[:, : w // 40].reshape(-1, 3), im[:, -w // 40:].reshape(-1, 3)]), 0); f = np.zeros_like(a); f[y0:y1, x0:x1] = True
n, lb, st, _ = cv2.connectedComponentsWithStats((~a).astype(np.uint8)); out = lb[0, 0]
q = w / 832; a |= cv2.fillPoly(np.zeros((h, w), np.uint8), [np.int32([(x * q, y * q) for x, y in ((390, 58), (446, 58), (461, 105), (461, 150), (452, 200), (454, 226), (384, 226), (388, 200), (375, 150), (377, 105))])], 1) > 0   # face and throat are solid
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32); loc = np.zeros((h, w, 3), np.float32); m = (~a & ~f).astype(np.float32); k = w // 6 * 2 + 1   # the background's colour round about
wt = cv2.blur(m, (k, k)) + 1e-4; loc = np.dstack([cv2.blur(lab[..., i] * m, (k, k)) / wt for i in range(3)]); d = np.sqrt(((lab[..., 0] - loc[..., 0]) * .6) ** 2 + (lab[..., 1] - loc[..., 1]) ** 2 * 4 + (lab[..., 2] - loc[..., 2]) ** 2 * 4)
B = cv2.cvtColor(np.uint8([[bg]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32); Z = np.zeros_like(a); q = w / 832; [Z.__setitem__((slice(int(b[1] * q), int(b[3] * q)), slice(int(b[0] * q), int(b[2] * q))), True) for b in BOX]; left = a & Z & (np.abs(lab[..., 0] - B[0]) < 34) & (np.hypot(lab[..., 1] - B[1], lab[..., 2] - B[2]) < 6); left = cv2.morphologyEx(left.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3))); n, lb, st, _ = cv2.connectedComponentsWithStats(left); rim = cv2.dilate((~a).astype(np.uint8), np.ones((9, 9))) > 0; gone = 0
for i in range(1, n):
    if st[i, 4] > (w / 832) ** 2 * 5: a &= ~(cv2.dilate((lb == i).astype(np.uint8), np.ones((3, 3))) > 0); gone += st[i, 4]
for pts in ([(300, 890), (351, 902), (357, 940), (362, 985), (372, 1012), (380, 1080), (300, 1080)], [(395, 1181), (440, 1181), (440, 1248), (395, 1248)]): a &= cv2.fillPoly(np.zeros((h, w), np.uint8), [np.int32([(x * q, y * q) for x, y in pts])], 1) == 0   # the loose strip and the threads below the feet: built by hand instead
hz = np.zeros_like(a); hz[: int(192 * q), int(330 * q): int(380 * q)] = hz[: int(192 * q), int(462 * q): int(510 * q)] = True; a = np.where(hz, cv2.erode(a.astype(np.uint8), np.ones((7, 7))) > 0, a)
n, lb, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8)); a = np.isin(lb, [i for i in range(1, n) if st[i, 4] > .004 * st[1:, 4].max()]); al = cv2.GaussianBlur(a.astype(np.float32), (0, 0), .8); cv2.imwrite(sys.argv[3], np.dstack([im, (al * 255).astype(np.uint8)])); print('background removed', gone, 'share', a.mean())
