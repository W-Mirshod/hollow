# python3 -I shell2.py in.npz out.npz : one clean closed skin round the generated crust. Everything air can reach is outside; cracks narrower than a few millimetres are closed, so the folded linen inside costs nothing.
import sys, numpy as np; from scipy import ndimage as nd
d = np.load(sys.argv[1]); P, F = d['P'], d['F']; h = .003; lo = P.min(0) - 8 * h; n = np.ceil((P.max(0) + 8 * h - lo) / h).astype(int); occ = np.zeros(n, bool); T = P[F]; L = np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1)
k = np.ceil(L / (h * .45)).astype(int).clip(1, 60)
for m in np.unique(k):   # points spread over every triangle, closer than a cell
    t = T[k == m]; i, j = np.meshgrid(np.arange(m + 1), np.arange(m + 1)); s = i + j <= m; a, b = i[s] / m, j[s] / m
    for q in np.array_split(t, max(1, len(t) * len(a) // 4000000)): p = q[:, :1] + a[None, :, None] * (q[:, 1:2] - q[:, :1]) + b[None, :, None] * (q[:, 2:3] - q[:, :1]); c = ((p.reshape(-1, 3) - lo) / h).astype(np.int32); occ[c[:, 0], c[:, 1], c[:, 2]] = True
print('grid', n, 'crust', occ.sum()); z = lo[2] + (np.arange(n[2]) + .5) * h; x = lo[0] + (np.arange(n[0]) + .5) * h; D = nd.distance_transform_edt(~occ).astype(np.float32); G = np.full(n, 0, np.float32); r = np.full(n[2], 2.6, np.float32); r = np.interp(z, [2.07, 2.13], [2.6, 1.3]).astype(np.float32); r = np.broadcast_to(r[None, None], n).copy(); r[np.abs(x) > .41] = np.minimum(r[np.abs(x) > .41], 1.3)   # face and hands: hardly any
wall = D <= r; lab, _ = nd.label(~wall); out = lab == lab[0, 0, 0]; del lab, wall; lab, m = nd.label(~out); sz = np.bincount(lab.ravel()); sz[0] = 0; print('pieces', m, np.sort(sz)[::-1][:6]); out = lab != sz.argmax(); del lab
S = nd.distance_transform_edt(~out).astype(np.float32) - r - 0.35; del D, out   # > 0 inside the skin
S = nd.gaussian_filter(np.clip(S, -4, 4), .7).astype(np.float32); np.savez(sys.argv[2], S=S, lo=lo, h=h)
