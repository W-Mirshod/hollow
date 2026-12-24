# ---- what the picture does not show: limbs take the picture straight through (their backs are the same burnt skin), and the rest is
# painted in 3D: char broken into plates (Worley cells), soot, scorched flesh, bare vertebrae. Metres; the front is -y.
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
q = p * (2.0 / np.ptp(p[:, 2])); q = q - np.float32([0, 0, q[:, 2].min()]); rg = np.random.default_rng(7); need = np.where(wt[:, 0] < .995)[0]; Q = q[need]; NN = n[need]
def noi(Q, s, k):   # smooth value noise, features s metres across, -1..1
    G = np.random.default_rng(k).normal(size=(32, 32, 32)).astype(np.float32); return map_coordinates(G, (Q / s + 7.3).T % 31.999, order=1, mode='grid-wrap').astype(np.float32)
fbm = lambda Q, s, k: (noi(Q, s, k) + .5 * noi(Q, s / 2.1, k + 1) + .25 * noi(Q, s / 4.3, k + 2)) / 1.2
def cells(Q, g, k):   # distance to the nearest plate edge, and a random tone for each plate
    r = np.random.default_rng(k); lo, hi = Q.min(0) - g, Q.max(0) + g; X = np.stack(np.meshgrid(*[np.arange(a, b, g) for a, b in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3); X = X + r.uniform(-.48, .48, X.shape) * g
    d, i = cKDTree(X).query(Q, k=3, workers=4); a = X[i[:, 0]]; e = 9.0
    for j in (1, 2): b = X[i[:, j]]; e = np.minimum(e, ((d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(b - a, axis=1))))
    return e.astype(np.float32), r.uniform(-1, 1, len(X)).astype(np.float32)[i[:, 0]]
warp = np.stack([noi(Q, .030, 40 + i) * .0085 + noi(Q, .010, 45 + i) * .0030 + noi(Q, .0045, 48 + i) * .0012 for i in range(3)], 1); E1, T1 = cells(Q * np.float32([1, 1, .8]) + warp, .043, 1); E2, T2 = cells(Q + warp * .7, .017, 2)
g1, g2, g3, fine = fbm(Q, .16, 11), fbm(Q, .05, 21), fbm(Q, .09, 31), noi(Q, .0035, 41) * .6 + noi(Q, .008, 42) * .6
z, y, x = Q[:, 2], Q[:, 1], np.abs(Q[:, 0]); w1 = .0010 + .0011 * ss(noi(Q, .06, 51), -1.2, 1.2); k1 = np.exp(-((E1 / w1) ** 2)) * (.12 + .88 * ss(noi(Q, .055, 52) + .5 * noi(Q, .02, 57), -.7, .5)) * (1 - .75 * ss(z, 1.72, 1.78)); k2 = np.exp(-((E2 / .0008) ** 2)) * ss(noi(Q, .045, 53) + .4 * noi(Q, .015, 58), -.3, .9) * .85
rim = np.exp(-(((E1 - .0042) / .0022) ** 2)) * .16; tone = 42 + 14 * g1 + 14 * g2 + 6 * T1 + 4 * T2 + 11 * fine; tone = np.clip(tone * (1 + rim), 11, 120)
C = tone[:, None] * np.float32([1.03, .99, .98])   # blue-black char, grey where the ash lies
raw = (ss(g3 + .55 * noi(Q, .014, 61) + .35 * noi(Q, .006, 62), .45, 1.5) * .75 * (.5 + .5 * ss(z, 1.0, 1.3)))[:, None]; C = C * (1 - raw) + raw * (tone[:, None] * np.float32([.80, .84, 1.42]))   # scorched flesh showing through
M0 = m[need]; lm = M0.mean(1); flesh = (ss((M0[:, 2] - M0[:, 0]) / 255, .08, .20) * ss(.045 - y, 0, .05) * ss(z, 1.12, 1.18) * (z < 1.62) * (x < .24))[:, None]
C = C * (1 - flesh) + flesh * M0 * (1 + .22 * fine + .12 * g2)[:, None]   # between the ribs the generator's flesh was right
bone = (ss(lm, 120, 200) * (x < .045) * (y > 0) * ss(z, .95, 1.05) * (z < 1.7))[:, None]; C = C * (1 - bone) + bone * (np.float32([118, 146, 164]) * (.80 + .16 * g2 + .14 * fine)[:, None])   # vertebrae burnt bare
scalp = (ss(z, 1.76, 1.80) * ss(g2 + .6 * g1 + .35 * noi(Q, .012, 71) + .05, -.25, .75))[:, None]; C = C * (1 - scalp * .8) + scalp * .8 * (np.float32([84, 88, 112]) * (.9 + .25 * g1 + .2 * fine)[:, None])
C = C * (1 - np.maximum(k1, k2) * .82)[:, None]
limb = np.maximum(ss(x - (.215 + .10 * np.clip(1.30 - z, 0, .4)), 0, .03) * ss(z, .70, .75), ss(.93 - z, 0, .06)); f_ = f[need]; X_ = (ss(-f_, .18, .5) * limb)[:, None]
C = C * (1 - X_) + X_ * c[need]
m = m.copy(); m[need] = C; print('painted texels', len(need), 'limb share', float((X_ > .5).mean()), 'bone', float((bone > .5).mean()), 'flesh', float((flesh > .5).mean()))
R = c * wt + m * (1 - wt)
for ex, ez in ((-.0568, 1.8478), (.0318, 1.8490)):   # the painted eyes go: real ones are set in (parts.py)
    r = np.hypot((q[:, 0] - ex) / .0235, (q[:, 2] - ez) / .0195); k = ((q[:, 1] < -.13) * (1 - ss(r, .72, 1.0)))[:, None]; R = R * (1 - k) + k * np.float32([20, 14, 30]) * (.8 + .4 * r[:, None])
