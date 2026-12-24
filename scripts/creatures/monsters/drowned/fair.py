# python3 fair.py welded.npz moved.npz : presses what the generator grew by mistake back into the skin, keeping every vertex (and its place on the
# texture): the trunk of "weed" out of the mouth, two sausages of cloth between the legs, a rod of hair. Raw units, 1 = 2.56 m.
import sys, numpy as np
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.linalg import spsolve
from scipy.sparse.csgraph import connected_components
d = np.load(sys.argv[1]); P, F = d['P'].astype(float), d['F']; n = len(P); E = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]], 1), axis=0); A = coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n)).tocsr(); x, y, z = P.T; X0 = P.copy()
def comps(sel): k = sel[E].all(1); e = E[k]; l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]; return np.where(sel, l, -1)
def grow(sel, k):
    for _ in range(k): sel = sel | (A @ sel > 0)
    return sel
def flatten(sel, rounds=12, ease=4, name=''):
    """Harmonic fill of the chosen skin between its fixed rim, then a few rounds of true (area aware) smoothing over a slightly wider patch."""
    global P
    # keep only pieces whose rim is there; drop islands of the choice
    i = np.where(sel)[0]; D = diags(np.asarray(A[i].sum(1)).ravel()); L = D - A[i][:, i]; o = np.setdiff1d(np.unique(A[i].indices), i); P[i] = np.stack([spsolve(L.tocsc(), A[i][:, o] @ P[o][:, c]) for c in range(3)], 1)
    w = grow(sel, ease); j = np.where(w)[0]
    for _ in range(rounds):   # implicit cotangent flow on the patch
        f = F[w[F].any(1)]; a, b, c = P[f[:, 0]], P[f[:, 1]], P[f[:, 2]]; W = 0
        for p, q, r, (s, t) in ((a, b, c, (1, 2)), (b, c, a, (2, 0)), (c, a, b, (0, 1))): u, v = q - p, r - p; ct = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12), .05, 8) * .5; W = W + coo_matrix((np.r_[ct, ct], (np.r_[f[:, s], f[:, t]], np.r_[f[:, t], f[:, s]])), (n, n))
        W = W.tocsr(); dg = np.asarray(W[j].sum(1)).ravel(); M = identity(len(j)) + 3.0 * (identity(len(j)) - diags(1 / np.maximum(dg, 1e-9)) @ W[j][:, j]); o = np.setdiff1d(np.unique(W[j].indices), j); rhs = P[j] + 3.0 * (diags(1 / np.maximum(dg, 1e-9)) @ (W[j][:, o] @ P[o])); P[j] = np.stack([spsolve(M.tocsc(), rhs[:, c]) for c in range(3)], 1)
    print('PRESSED', name, len(i), 'moved most', round(float(np.linalg.norm(P - X0, axis=1)[i].max()), 3), flush=True)
# the trunk: everything in front of where the chin should be, and its root on the lip and in the mouth
dx = x - .003; Y = np.interp(z, [.262, .265, .27, .275, .281, .286, .292], [-.0520, -.0520, -.0565, -.0605, -.0610, -.0565, -.051]) + 35 * dx**2; Y = np.where(z < .2625, np.minimum(Y, -.0520), Y)
trunk = (y < Y - .0012) & (z < .283) & (z > .215) & (x > -.010) & (x < .030); root = (x > -.0055) & (x < .023) & (z > .266) & (z < .2905) & (y < -.041); s = trunk | root; l = comps(s); k = np.bincount(l[l >= 0]).argmax(); s = l == k; s = grow(s, 1); flatten(s, 3, 2, 'weed')
# the lower lip goes on where the trunk came out: a soft roll along the line its two ends point to
L = np.array([[-.0155, -.0520, .2862], [-.0095, -.0547, .2802], [-.003, -.0565, .2758], [.0035, -.0572, .2745], [.010, -.0563, .2755], [.0165, -.0538, .2790], [.0225, -.0500, .2850]]); t = np.linspace(0, len(L) - 1, 200); C = np.stack([np.interp(t, range(len(L)), L[:, k]) for k in range(3)], 1); g = np.where(grow(s, 2))[0]
q = P[g]; inn = q[:, 1] > np.interp(q[:, 0], L[:, 0], L[:, 1]) + .002; lz = np.interp(q[:, 0], L[:, 0], L[:, 2]); P[g[inn], 2] = np.minimum(q[inn, 2], lz[inn] - .001 + .35 * np.clip(q[inn, 1] + .049, 0, 1))
for _ in range(3):
    D = np.linalg.norm(P[g][:, None] - C[None], axis=2); i = D.argmin(1); r = D.min(1); R = .0036 * np.clip(np.minimum(i, 199 - i) / 25, .05, 1); q = r < R; dv = P[g] - C[i]; P[g[q]] = C[i[q]] + dv[q] / np.maximum(r[q], 1e-6)[:, None] * (R[q] * .85 + r[q] * .15)[:, None]
    for _ in range(4): P[g] = .5 * P[g] + .5 * (A[g] @ P) / np.asarray(A[g].sum(1))
def tails(box, name, cut):
    s = (z < cut) & (x > box[0]) & (x < box[1]) & (y > box[2]) & (y < box[3]) & (z > box[4]); l = comps(s); u, ct = np.unique(l[s], return_counts=True); keep = np.isin(l, u[ct > 30]); flatten(grow(keep, 1), 6, 2, name)
tails((-.030, -.010, -.004, .036, -.12), 'cloth tail 1', -.052); tails((.002, .0255, -.012, .022, -.12), 'cloth tail 2', -.046)
s = (z < .2575) & (z > .22) & (x > .023) & (x < .038) & (y > -.032) & (y < .0); flatten(grow(s, 1), 4, 2, 'hair rod')
np.savez(sys.argv[2], P=P)
