import sys, numpy as np, cv2
d, amount = sys.argv[1], float(sys.argv[2]); A = np.load(d + '/in.npz'); c, g = A['c'], A['g']; n = c.shape[0]; up = lambda q: cv2.resize(q, (n, n), interpolation=cv2.INTER_LINEAR); P, N = up(A['POSITION']), up(A['NORMAL']) * 2 - 1
on = np.abs(P).sum(-1) > 1e-6; H = P[..., 2][on].max(); L = cv2.GaussianBlur((c @ np.float32([.3, .59, .11])).astype(np.float32), (0, 0), .8)
bh = cv2.morphologyEx(L, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))); crack = np.clip((bh - .035) / .06, 0, 1) * (L < .22) * cv2.erode(on.astype(np.uint8), np.ones((7, 7)))
rng = np.random.default_rng(5); f = np.zeros(P.shape[:2], np.float32)   # smooth 3D noise: a few random waves
for s, a in ((14, 1), (31, .6), (70, .35)):
    for _ in range(10): w = rng.normal(size=3) * s; f += a * np.sin(P @ w.astype(np.float32) + rng.uniform(0, 6.28)) / 3.2
z = P[..., 2] / H; back = np.clip((N[..., 1] + .15) / .5, 0, 1)   # its back is +y; the front keeps the picture's own embers
heat = 1.0 * np.exp(-((P[..., 0] / (.05 * H)) ** 2) - ((z - .66) / .16) ** 2) + .8 * np.exp(-((z - .52) / .07) ** 2) + .5 * np.exp(-((z - .38) / .09) ** 2) + .45 * np.exp(-((z - .79) / .04) ** 2) - 2 * (z > .85) - .7 * np.clip((.25 - z) / .1, 0, 1)
heat = heat - 3 * (np.abs(P[..., 0]) > .155 * H) * (z < .55)   # not the hands
k = crack * np.clip((f * .75 + heat * .75 - .95) / .8, 0, 1) * back * amount; k = np.clip(cv2.GaussianBlur(k, (0, 0), .8) * 1.4, 0, 1)
r = lambda t: np.dstack([np.interp(t, [0, .35, .7, 1], v) for v in ([.13, .50, .86, 1], [.03, .14, .30, .48], [.02, .02, .03, .06])]); hot = r(k); m = np.clip(k * 1.5, 0, 1)[..., None]
np.savez(d + '/out.npz', c=(c * (1 - m) + hot * m).astype(np.float32), g=np.maximum(g, hot * m * (k[..., None] > .12)).astype(np.float32)); print('embers', float((g.max(-1) > .25)[on].mean()), '->', float((np.maximum(g, hot * m).max(-1) > .25)[on].mean()))
