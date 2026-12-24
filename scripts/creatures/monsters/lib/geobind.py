# python3 geobind.py in.npz out.npy : skin weights by distance travelled inside the body (geodesic voxel binding).
# Heat weights fail on thin wing skin and jump from an arm to the ribs beside it; here a bone reaches only what it is joined to.
# in.npz: P points, F triangles, H and T bone heads and tails, R how strongly each bone holds on (1 normal, >1 reaches further),
# h voxel size (m), k sharpness (4 soft .. 10 crisp), smooth passes.
import sys, numpy as np
from scipy import ndimage, sparse
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
d = np.load(sys.argv[1]); P, F, H, T, R = (d[k] for k in ('P', 'F', 'H', 'T', 'R')); h, k, smooth = float(d['h']), float(d['k']), int(d['smooth'])
lo = P.min(0) - 3 * h; dim = (np.ceil((P.max(0) + 3 * h - lo) / h)).astype(int) + 1
A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; L = np.maximum(np.linalg.norm(B - A, axis=1), np.maximum(np.linalg.norm(C - A, axis=1), np.linalg.norm(C - B, axis=1)))
n = np.ceil(L / (h * .6)).astype(int) + 1; vox = np.zeros(dim, bool)
for m in np.unique(n):
    i, j = np.mgrid[0:m + 1, 0:m + 1]; q = i + j <= m; u, v = (i[q] / m)[None, :, None], (j[q] / m)[None, :, None]; s = n == m
    X = (A[s, None] + u * (B - A)[s, None] + v * (C - A)[s, None]).reshape(-1, 3); c = ((X - lo) / h).astype(int); vox[c[:, 0], c[:, 1], c[:, 2]] = True
votes = np.zeros(dim, np.int8)                       # a body with small holes still has an inside: filled in 2 of 3 slicings
for ax in range(3):
    for i in range(dim[ax]):
        s = [slice(None)] * 3; s[ax] = i; s = tuple(s)
        if vox[s].any(): votes[s] += ndimage.binary_fill_holes(vox[s])
sol = vox | (votes >= 2); ids = -np.ones(dim, np.int64); ids[sol] = np.arange(sol.sum()); N = int(sol.sum()); xyz = np.argwhere(sol)
I, J, W = [], [], []
for o in [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) > (0, 0, 0)]:
    q = xyz + o; t = ids[q[:, 0], q[:, 1], q[:, 2]]; s = np.where(t >= 0)[0]; I.append(s); J.append(t[s]); W.append(np.full(len(s), h * np.linalg.norm(o)))
G = sparse.csr_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), shape=(N, N)); cen = lo + (xyz + .5) * h; tree = cKDTree(cen)
_, near = tree.query(P, k=4); off = np.linalg.norm(P[:, None] - cen[near], axis=2); D = np.empty((len(P), len(H)))
for b in range(len(H)):
    m = max(2, int(np.linalg.norm(T[b] - H[b]) / (h * .5))); X = H[b] + (T[b] - H[b]) * np.linspace(0, 1, m)[:, None]; dd, s = tree.query(X)
    s = np.unique(s[dd < 3 * h]) if (dd < 3 * h).any() else s[[dd.argmin()]]
    g = dijkstra(G, directed=False, indices=s, min_only=True); D[:, b] = (g[near] + off).min(1) / R[b]
far = ~np.isfinite(D).any(1); D = np.where(np.isfinite(D), D, 1e3)
w = (1 / np.maximum(D, h * .6)) ** k; w /= w.max(1, keepdims=True); w[w < .02] = 0; w /= w.sum(1, keepdims=True)
if far.any():                                        # crumbs apart from the body move with what is nearest
    ok = np.where(~far)[0]; w[far] = w[ok[cKDTree(P[ok]).query(P[far])[1]]]
_, spot = np.unique(np.round(P / (h * .15)), axis=0, return_inverse=True); spot = spot.ravel(); ns = spot.max() + 1; S = np.zeros((ns, w.shape[1])); c = np.bincount(spot, minlength=ns)[:, None]; np.add.at(S, spot, w); S /= c
E = spot[np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])]; E = E[E[:, 0] != E[:, 1]]; M = sparse.csr_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(ns, ns)); M.data[:] = 1; deg = np.maximum(np.asarray(M.sum(1)), 1)
for _ in range(smooth): S = .5 * S + .5 * (M @ S) / deg
w = S[spot]; keep = np.argsort(-w, 1)[:, :4]; o = np.zeros_like(w); np.put_along_axis(o, keep, np.take_along_axis(w, keep, 1), 1); o[o < .01] = 0; o /= o.sum(1, keepdims=True); np.save(sys.argv[2], o)
print('voxels', N, 'loose', int(far.sum()), 'share', ' '.join(f'{x:.3f}' for x in o.mean(0)))
