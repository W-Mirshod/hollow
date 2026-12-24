# ---- what the picture does not show (exec'd by proj_a.py): limbs take the picture straight through; the rest is painted in 3D from what the
# front looks like: grey ash caked in cracked plates, ribs and vertebrae standing out of dark dried flesh, blades of worn bone. Metres, front is -y.
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
KM = 1.85 / np.ptp(p[:, 2]); q = p * KM; q = q - np.float32([.0101, 0, q[:, 2].min()]); need = np.where(wt[:, 0] < .995)[0]; Q = q[need]; NN = n[need]
def noi(Q, s, k): G = np.random.default_rng(k).normal(size=(32, 32, 32)).astype(np.float32); return map_coordinates(G, (Q / s + 7.3).T % 31.999, order=1, mode='grid-wrap').astype(np.float32)   # smooth noise, features s metres across
fbm = lambda Q, s, k: (noi(Q, s, k) + .5 * noi(Q, s / 2.1, k + 1) + .25 * noi(Q, s / 4.3, k + 2)) / 1.2
def cells(Q, g, k):   # distance to the nearest plate edge, and a random tone for each plate
    r = np.random.default_rng(k); lo, hi = Q.min(0) - g, Q.max(0) + g; X = np.stack(np.meshgrid(*[np.arange(a, b, g) for a, b in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3); X = X + r.uniform(-.48, .48, X.shape) * g
    d, i = cKDTree(X).query(Q, k=3, workers=4); a = X[i[:, 0]]; e = 9.0
    for j in (1, 2): b = X[i[:, j]]; e = np.minimum(e, ((d[:, j] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(b - a, axis=1))))
    return e.astype(np.float32), r.uniform(-1, 1, len(X)).astype(np.float32)[i[:, 0]]
# how far the back stands out from what is round it: ribs and vertebrae against the hollows between them
BP = np.load(o + '/back_Position.npy')[..., :3]; bg = np.abs(BP).sum(-1) > 0; by = np.where(bg, BP[..., 1], 0).astype(np.float32); G_ = lambda s: cv2.GaussianBlur(by, (0, 0), s) / np.maximum(cv2.GaussianBlur(bg.astype(np.float32), (0, 0), s), .05)
rel = np.where(bg, .5 * (by - G_(9)) / .0022 + .5 * (by - G_(22)) / .0055, 0).astype(np.float32); pb = p[need]; db = D - pb[:, 1]; ub, vb = (-F0 * pb[:, 0] / db + 1023.5).astype(np.float32), (-F0 * pb[:, 2] / db + 1023.5).astype(np.float32)
R_ = smp(cv2.GaussianBlur(rel, (0, 0), 1.2), ub, vb)[:, 0] * ss(NN[:, 1], -.1, .35)
z, y, x = Q[:, 2], Q[:, 1], np.abs(Q[:, 0]); g1, g2, g3, fine = fbm(Q, .15, 11), fbm(Q, .045, 21), fbm(Q, .08, 31), noi(Q, .003, 41) * .6 + noi(Q, .007, 42) * .6
warp = np.stack([noi(Q, .028, 40 + i) * .008 + noi(Q, .010, 45 + i) * .0032 + noi(Q, .0045, 48 + i) * .0013 for i in range(3)], 1); E1, T1 = cells(Q * np.float32([1, 1, .75]) + warp, .040, 1); E2, T2 = cells(Q + warp * .7, .016, 2)
w1 = .0008 + .0010 * ss(noi(Q, .06, 51), -1.2, 1.2); hasc = ss(noi(Q, .07, 52) + .5 * noi(Q, .02, 57), -.5, .6); k1 = np.exp(-((E1 / w1) ** 2)) * (.1 + .9 * hasc); k2 = np.exp(-((E2 / .0007) ** 2)) * ss(noi(Q, .045, 53) + .4 * noi(Q, .015, 58), -.1, 1) * .7
rim = np.exp(-(((E1 - .0036) / .002) ** 2)) * .12 * hasc
tone = np.clip(128 + 22 * g1 + 20 * g2 + 9 * T1 * hasc + 5 * T2 + 12 * fine, 30, 215) * (1 + rim); C = tone[:, None] * np.float32([.91, .96, 1.03])   # ash
C = C * (1 - .30 * ss(.55 - z, 0, .35))[:, None]                                                                       # sootier towards the feet, as in front
torso = ss(z, 1.02, 1.10) * ss(1.60 - z, 0, .06) * ss(.235 - x, 0, .03); hollow = ss(-R_, -.35, .75) * torso; flesh = np.stack([50 + 9 * g2 + 6 * fine, 48 + 9 * g2 + 6 * fine, 74 + 15 * g2 + 9 * fine], 1) * (.44 + .25 * ss(R_, -1.2, .3))[:, None]
bone = ss(R_, .15, 1.0) * torso; B_ = np.float32([136, 156, 170]) * np.clip(1 + .16 * g2 + .12 * fine + .10 * g1, .5, 1.35)[:, None]
C = C * (1 - .55 * torso[:, None]) + .55 * torso[:, None] * np.float32([70, 69, 88]) * np.clip(1 + .2 * g2 + .12 * fine, .4, 1.5)[:, None]; C = C * (1 - hollow[:, None]) + hollow[:, None] * flesh; C = C * (1 - bone[:, None]) + bone[:, None] * B_
raw = (ss(g3 + .5 * noi(Q, .014, 61) + .3 * noi(Q, .006, 62), .75, 1.7) * .55 * (z < 1.62))[:, None]; C = C * (1 - raw) + raw * (tone[:, None] * np.float32([.55, .55, .78]))     # ash fallen off, dried flesh under it
skull = ss(z, 1.60, 1.66) * ss(.115 - x, 0, .01); K_ = np.float32([176, 184, 192]) * np.clip(1 + .13 * g1 + .13 * g2 + .07 * fine, .4, 1.22)[:, None]; stain = ss(noi(Q, .05, 81) + .5 * noi(Q, .018, 82), .5, 1.6) * .55; K_ = K_ * (1 - stain[:, None]) + stain[:, None] * np.float32([74, 80, 106])
C = C * (1 - skull[:, None]) + skull[:, None] * K_
mand = ss(x, .070, .10) * ss(z, 1.575, 1.61) * ss(1.76 - z, 0, .02) * ss(z - 1.66 + 1.1 * (x - .07), -.02, .03); M0 = m[need]; scab = ss(noi(Q, .022, 95) + .5 * noi(Q, .008, 96), .1, 1.3)[:, None]
Md = (M0 * .75 + .25 * np.float32([88, 92, 112])) * np.clip(1 + .22 * g2 + .20 * fine + .14 * noi(Q, .012, 97), .4, 1.6)[:, None]; Md = Md * (1 - .6 * scab) + .6 * scab * np.float32([138, 146, 158]) * np.clip(1 + .15 * fine + .15 * g2, .5, 1.3)[:, None]; C = C * (1 - mand[:, None]) + mand[:, None] * Md
C = C * (1 - np.maximum(k1 * (1 - .8 * mand) * (1 - .35 * skull), k2) * .80 * (1 - .55 * torso))[:, None]
# the bone blades: worn yellow, streaked along their length, darker at the root and red-brown at the edge and the point
xb = np.interp(z, [.50, .55, .60, .65, .70, .75, .80, .85, .90, .94], [.482, .482, .482, .475, .465, .452, .437, .422, .405, .390]) + np.where(Q[:, 0] < 0, .006, 0); bl = ss(x - (xb - .024), -.004, .004) * ss(.945 - z, 0, .01) * (z > .44) * ss(.045 - x + xb, 0, .01)
Qs = Q + np.stack([0 * z, .010 * noi(Q, .09, 98), 0 * z], 1); st = noi(Qs * np.float32([1, 1, .035]), .0022, 91) * .8 + noi(Qs * np.float32([1, 1, .05]), .0055, 92) * .7 + .5 * noi(Q, .004, 99); cut = ss(np.abs(noi(Qs * np.float32([1, 1, .05]), .0060, 89)), .10, .0) * ss(noi(Q, .05, 88), -.2, .7)
Bl = np.float32([124, 146, 160]) * np.clip(1 + .13 * st + .12 * g1 + .10 * g2 - .34 * ss(z, .85, .94) - .22 * ss(noi(Q, .022, 93) + .4 * noi(Q, .007, 90), .5, 1.5) - .42 * cut, .25, 1.3)[:, None]
edge = np.maximum(ss(y, .012, .040), ss(.66 - z, 0, .14)) * .55 + .25 * ss(noi(Q, .03, 94), .3, 1.4); Bl = Bl * (1 - edge[:, None]) + edge[:, None] * np.float32([62, 78, 122]) * np.clip(1 + .15 * st, .5, 1.4)[:, None]; C = C * (1 - bl[:, None]) + bl[:, None] * Bl
# limbs: the picture straight through (their backs are the same skin), broken up by the painted cracks
limb = np.maximum(ss(x - .235, 0, .03) * ss(z, .70, .75) * (z < 1.45), ss(.90 - z, 0, .06)) * (1 - bl) * (1 - mand); f_ = f[need]; X_ = (ss(-f_, .15, .5) * limb * .85)[:, None]; C = C * (1 - X_) + X_ * c[need] * np.clip(1 + .08 * fine + .1 * g2, .6, 1.4)[:, None]
# inside the head it is dark: the sockets, the throat behind the teeth
for ex, ez in ((-.055, 1.690), (.030, 1.690)): r = np.hypot((Q[:, 0] - ex) / .030, (z - ez) / .027); k_ = (ss(-r, -1.15, -.85) * ss(y, -.176, -.158) * (y < -.05))[:, None]; C = C * (1 - k_) + k_ * np.float32([9, 9, 15]) * np.clip(1 + .3 * g2, .5, 1.5)[:, None]
k_ = (ss(.044 - np.abs(Q[:, 0] + .012), 0, .012) * ss(y, -.165 + .045 * (z > 1.585), -.145 + .045 * (z > 1.585)) * (y < .02) * ss(z, 1.485, 1.50) * ss(1.632 - z, 0, .012))[:, None]; C = C * (1 - k_) + k_ * np.float32([20, 15, 52]) * np.clip(1 + .35 * g2 + .3 * fine, .3, 1.8)[:, None]
m = m.copy(); m[need] = np.clip(C, 0, 255); print('painted texels', len(need), 'bone', float((bone > .5).mean()), 'hollow', float((hollow > .5).mean()), 'blade', float((bl > .5).mean()), 'limb', float((X_ > .4).mean()))
# height for the bump map: cracks sink, plates stand
CR = np.zeros(ok.shape, np.float32); CR[ys[need], xs[need]] = np.maximum(k1, k2 * .7) * (1 - wt[need, 0]) * (1 - .55 * torso) * (1 - bl); np.save(o + '/cracks.npy', CR.astype(np.float16))
