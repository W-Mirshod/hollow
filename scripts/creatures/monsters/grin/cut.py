# cut.py master.png kitcut.png out.png : cleaner outline than the kit's cutout (GrabCut at a third of the size, seeded by it and by a hand-drawn figure)
import sys, cv2, numpy as np
from scipy import ndimage as nd
m = cv2.imread(sys.argv[1]); k = cv2.imread(sys.argv[2], -1)[..., 3]; H, W = m.shape[:2]; h, w = H // 3, W // 3
s = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA); a = cv2.resize(k, (w, h), interpolation=cv2.INTER_AREA) > 128
fig = nd.binary_closing(np.pad(a, 40), iterations=14)[40:-40, 40:-40]
P = lambda pts: cv2.fillPoly(np.zeros((h, w), np.uint8), [np.array(pts, np.int32)], 1) > 0
u = 832 / 800
q = lambda ox, sx, p: [((x - sx) / 1.4667 + ox, y / 1.4667 + 2050) for x, y in p]   # the blades, traced on a zoomed crop (picture pixels)
blades = [q(400, 0, [(190, 312), (250, 318), (270, 352), (215, 530), (150, 760), (100, 880), (42, 957), (36, 925), (45, 830), (80, 680), (130, 510)]),
          q(400, 0, [(312, 362), (388, 362), (405, 540), (425, 730), (442, 960), (440, 1022), (415, 980), (380, 870), (350, 700), (325, 500)]),
          q(1780, 760, [(893, 428), (988, 455), (965, 600), (920, 870), (885, 1000), (850, 1076), (833, 1020), (830, 920), (850, 700), (880, 500)]),
          q(1780, 760, [(1037, 395), (1075, 378), (1110, 520), (1165, 730), (1210, 920), (1236, 1045), (1215, 1010), (1165, 870), (1110, 690), (1065, 520)])]
B = np.zeros((h, w), bool)
for b in blades: B |= P([(x / 3, y / 3) for x, y in b])
g = np.full((h, w), cv2.GC_BGD, np.uint8); near = nd.binary_dilation(fig | B, iterations=9); g[near] = cv2.GC_PR_BGD; g[fig | nd.binary_dilation(B, iterations=2)] = cv2.GC_PR_FGD
g[nd.binary_erosion(fig, iterations=9)] = cv2.GC_FGD
f32 = cv2.GaussianBlur(s, (0, 0), 1.2).astype(np.float32); yy, xx = np.mgrid[0:h, 0:w]; X, Y = xx / w - .5, yy / h - .5   # the studio wall as a smooth surface: what looks like it is wall
T = np.stack([X ** i * Y ** j for i in range(5) for j in range(6 - i)], -1).astype(np.float32); out = ~nd.binary_dilation(fig | B, iterations=14); out[int(1080 * u):] = False
wall = T @ np.linalg.lstsq(T[out][::7], f32[out][::7], rcond=None)[0]; d = np.abs(f32 - wall).max(-1); gr = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY).astype(np.float32); sd = np.sqrt(np.maximum(cv2.blur(gr * gr, (7, 7)) - cv2.blur(gr, (7, 7)) ** 2, 0))
web = nd.binary_opening((d < 12) & (sd < 3.5) & ~a, iterations=2); web[int(1080 * u):] = False; g[web] = cv2.GC_BGD; g[B] = cv2.GC_FGD; g[nd.binary_dilation(B, iterations=5) & ~B & (np.arange(h)[:, None] > 745 * u)] = cv2.GC_BGD; print('wall error', d[out].mean().round(2), 'web', web[fig].sum())
floor = np.zeros((h, w), bool); floor[int(1130 * u):] = True; g[floor & (g == cv2.GC_PR_FGD) & ~a] = cv2.GC_PR_BGD
cv2.grabCut(s, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK); o = (g == 1) | (g == 3); soft = (d < 14) & (sd < 6) & ~a & ~B; soft |= (d < 18) & ~a & ~B & nd.binary_dilation(web, iterations=14); soft[int(1080 * u):] = False; o &= ~nd.binary_dilation(soft, iterations=1) | nd.binary_erosion(fig, iterations=22)
o &= ~P([(x * u, y * u) for x, y in [(323, 1106), (352, 1100), (352, 1136), (296, 1172), (311, 1146)]]); o |= nd.binary_dilation(B, iterations=1)
o = nd.binary_opening(o, iterations=1) | (o & a) | B; lab, n = nd.label(o); sz = np.bincount(lab.ravel()); sz[0] = 0; o = (lab == sz.argmax()) | np.isin(lab, np.unique(lab[B & (lab > 0)])); o |= nd.binary_closing(o, iterations=5) & nd.binary_dilation(B, iterations=8)
hol, n = nd.label(~o); hs = np.bincount(hol.ravel()); o |= (hs < 500)[hol] & (hol > 0)
for x0, x1, y0, y1 in [(270, 306, 440, 548), (510, 532, 440, 548), (390, 416, 725, 800), (184, 200, 722, 750)]:   # the last slivers of wall in the armpits, crotch and between the handles
    z = np.zeros((h, w), bool); z[int(y0 * u):int(y1 * u), int(x0 * u):int(x1 * u)] = True; o &= ~(z & (d < 30) & ~B & (gr > 88) & (np.abs(f32[..., 2] - f32[..., 0]) < 12))
o = nd.binary_opening(o, iterations=1) | (o & B); hol, n = nd.label(~o); h2 = np.bincount(hol.ravel()); o |= (h2 < 500)[hol] & (hol > 0)
al = cv2.GaussianBlur(cv2.resize(o.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 2.2); al = np.clip((al - .5) * 3 + .35, 0, 1)
cv2.imwrite(sys.argv[3], np.dstack([m, (al * 255).astype(np.uint8)])); print('kept', o.mean().round(3), 'holes left', int((hs[1:] >= 500).sum()) - 1)
