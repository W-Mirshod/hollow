# python3 shape.py <raw V.npy> <raw F.npy> <new V.npy> : small repairs to the generated shape, vertices only (its texture stays right):
# the muzzle drawn back into the head, the pegs under the toes pressed flat, the blunt fingers drawn out into claws. Still in the generator's own space.
import sys, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
V = np.load(sys.argv[1]).astype(float); F = np.load(sys.argv[2]); ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1)); N = V.copy()
# muzzle: less deep, and leaning back at the chin
y0 = -.043; head = ease((V[:, 2] - .270) / .02) * (V[:, 1] < y0 + .03) * (np.abs(V[:, 0]) < .055) * ease((.425 - V[:, 2]) / .05); f = np.clip(y0 - V[:, 1], 0, 1); N[:, 1] += head * f * .36 + head * ease((y0 + .03 - V[:, 1]) / .05) * np.clip(.405 - V[:, 2], 0, .2) * .16
# one vertex per place, for walking over the surface
from scipy.spatial import cKDTree; pr = cKDTree(V).query_pairs(3e-5, output_type='ndarray'); _, w = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), (len(V),) * 2), directed=False); np.save('w/weld.npy', w); n = w.max() + 1; c = np.zeros((n, 3)); cnt = np.bincount(w, minlength=n)[:, None]; np.add.at(c, w, N); c /= cnt; e = np.vstack([w[F[:, [0, 1]]], w[F[:, [1, 2]]], w[F[:, [2, 0]]]]); d = np.linalg.norm(c[e[:, 0]] - c[e[:, 1]], axis=1) + 1e-9
def graph(m):
    ix = -np.ones(n, int); ix[m] = np.arange(m.sum()); k = m[e[:, 0]] & m[e[:, 1]]; return np.where(m)[0], coo_matrix((d[k], (ix[e[k, 0]], ix[e[k, 1]])), (m.sum(),) * 2).tocsr()
# the two slits that want to be eyes: the head is blank, so they are smoothed to dents
A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = A + A.T; A.data[:] = 1; deg = np.asarray(A.sum(1)); s0 = c.copy()
for sx in (1, -1): EYE = np.array([sx * float(__import__('os').environ.get('EX', '.0235')), 0, .390]); g = np.hypot((s0[:, 0] - EYE[0]) / 1.25, s0[:, 2] - EYE[2]); k = (ease((.0165 - g) / .008) * (s0[:, 1] < -.02))[:, None]; q = c.copy(); [q.__setitem__(slice(None), q + k * .8 * (A @ q / np.maximum(deg, 1) - q)) for _ in range(140)]; N += (q - c)[w]; c = q; print('dent', sx, 'moved', np.linalg.norm(q - s0, axis=1).max().round(4))
# feet: the pegs. The sole is a straight line leaning about 10 degrees (the whole figure was drawn leaning): nothing may reach under it
SOLE = (-.4816, .188, .196); line = lambda y: SOLE[0] - SOLE[1] * (SOLE[2] - y); foot = V[:, 2] < -.45; z = line(V[:, 1]) + .0006; low = foot & (N[:, 2] < z); N[low, 2] = z[low] - .02 * (z[low] - N[low, 2]); print('pegs pressed flat', low.sum())
# claws: the last joint of every finger thins to a point and grows by a third
for name, box in (('hand_l', (.20, .30, -.20, .012)), ('hand_r', (-.30, -.20, -.20, .012)), ('hand2_l', (.09, .20, -.21, -.038)), ('hand2_r', (-.195, -.10, -.21, -.038))):
    m = (c[:, 0] > box[0]) & (c[:, 0] < box[1]) & (c[:, 2] > box[2]) & (c[:, 2] < box[3]) & (c[:, 1] < .085 + .1 * (abs(c[:, 0]) > .14)); I, G = graph(m); k, lab = connected_components(G, directed=False); big = np.bincount(lab).argmax(); keep = lab == big; I0 = I[keep]; G = G[keep][:, keep]; top = c[I0][:, 2].argmax(); D = dijkstra(G, directed=False, indices=top); tips = []; C_ = G.tocoo(); peak = np.ones(len(D), bool); peak[C_.row[D[C_.row] < D[C_.col]]] = False; peak[C_.col[D[C_.col] < D[C_.row]]] = False
    for t in sorted(np.where(peak & (D > .038) & np.isfinite(D))[0], key=lambda q: -D[q]):   # every finger end is a place farthest from the wrist
        near = dijkstra(G, directed=False, indices=t, limit=.034)
        if D[t] > .045 and D[near < .010].max() <= D[t] + 1e-9 and all(np.linalg.norm(c[I0[t]] - c[I0[q]]) > .008 for q, _ in tips): tips.append((t, near))
    if '-v' in sys.argv: print(name, 'from', c[I0[top]].round(3), 'n', len(I0), 'of', len(I), [(c[I0[t]].round(3).tolist(), round(D[t],3)) for t in np.where(peak & (D > .02))[0]])
    mv = np.zeros((n, 3)); second = '2' in name
    for t, near in tips:
        z_ = c[I0[t]][2]; finger = z_ < (-.115 if second else -.09); thumb = (-.097 < z_ < -.0815) if second else (-.056 < z_ < -.045)
        if not (finger or thumb): continue   # a knuckle, not an end
        R_, grow = (.021, .010) if finger else (.0125, .009)
        ring = (near > R_ * .9) & (near < R_ * 1.12); b = c[I0[ring]].mean(0) if ring.any() else c[I0[t]]; ax = c[I0[t]] - b; L = np.linalg.norm(ax); ax /= L; k_ = np.where(near < R_ * 1.05)[0]; q = c[I0[k_]] - b; u = np.clip(q @ ax / L, 0, 1); rad = q - (q @ ax)[:, None] * ax; new = b + ax * (q @ ax + grow * ease(u))[:, None] + rad * (1 - .86 * u ** 1.25)[:, None]; mv[I0[k_]] = new - c[I0[k_]]; print('  ', name, c[I0[t]].round(3), 'girth', np.linalg.norm(rad, axis=1).max().round(4), 'length', L.round(4), 'n', len(k_))
    N += mv[w]
np.save(sys.argv[3], N.astype(np.float32))
