# python3 -I unwrap2.py in.npz out.npy size strip pad cost : xatlas patches, each enlarged by how much it matters, packed above a free strip.
# in: P points, F faces, W a face's wanted detail (1 = average), G own patch per face (-1: let xatlas cut it) with GU its corner coordinates in metres.
# out: one uv per face corner (0..1, v up); the bottom `strip` share of the picture stays free for the painted parts (hair, teeth, eyes).
import sys, numpy as np, xatlas
src, out = sys.argv[1:3]; size, strip, pad, cost = [float(x) for x in sys.argv[3:7]]; d = np.load(src); P, F, W, G, GU = d['P'].astype(np.float32), d['F'].astype(np.uint32), d['W'], d['G'], d['GU'].astype(np.float32)
UV = np.zeros((len(F), 3, 2), np.float32); C = np.full(len(F), -1); nc = 0
for g in np.unique(G[G >= 0]): UV[G == g] = GU[G == g]; C[G == g] = nc; nc += 1
R = np.where(G < 0)[0]; used, idx = np.unique(F[R], return_inverse=True); f = idx.reshape(-1, 3).astype(np.uint32)
a = xatlas.Atlas(); a.add_mesh(P[used], f); c = xatlas.ChartOptions(); c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .7 if cost <= 12 else .3; c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1; a.generate(c, xatlas.PackOptions()); vm, ix, uv = a[0]
assert (vm[ix] == f).all(); uv = uv * [a.width, a.height]; q = uv[ix].astype(np.float32)
for k in range(a.chart_count) if hasattr(a, 'chart_count') else []:   # which patch each face went to
    ch = a.get_mesh_chart(0, k); fs = np.asarray(ch.faces, int); C[R[fs]] = nc + k; UV[R[fs]] = q[fs]
nc += a.chart_count
A3 = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); e1, e2 = UV[:, 1] - UV[:, 0], UV[:, 2] - UV[:, 0]; A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); s3 = np.bincount(C, A3, nc); s2 = np.bincount(C, A2, nc); w = np.bincount(C, A3 * W, nc) / np.maximum(s3, 1e-12)
UV *= (np.sqrt(s3 / np.maximum(s2, 1e-12)) * w)[C][:, None, None]
key = np.concatenate([np.repeat(C, 3)[:, None], F.reshape(-1, 1)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); U = UV.reshape(-1, 2)[first]
# packing: patches on a coarse grid, largest first, each turned eight ways to the lowest free place (found by convolution); the scale is searched
from scipy.signal import fftconvolve; from scipy.spatial import ConvexHull; import cv2
GR = 512; cell = size / GR; H = int(GR * (1 - strip)); faces = inv.reshape(-1, 3); cf = C; ch = [np.unique(faces[cf == k]) for k in range(nc)]; base = []
for v in ch:   # stand each patch in its tightest box first
    p = U[v]; best = None
    for a in np.linspace(0, np.pi / 2, 31)[:-1]: q = p @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]); e = np.ptp(q, 0); best = min(best or (9e9, 0), (e[0] * e[1], a))
    base.append(best[1])
order = np.argsort([-s3[k] * w[k] ** 2 for k in range(nc)])
def pack(s):
    occ = np.zeros((H, GR), np.float32); T = np.zeros_like(U)
    for k in order:
        v = ch[k]; loc = np.searchsorted(v, faces[cf == k]); got = None
        for r in range(4):
            a = base[k] + r * np.pi / 2; q = U[v] @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]) * s / cell; q -= q.min(0); m = pad / cell; n = np.ceil(q.max(0) + 2 * m).astype(int) + 1
            if n[0] > GR or n[1] > H: continue
            im = np.zeros((n[1], n[0]), np.uint8); cv2.fillPoly(im, list(np.round((q + m)[loc] * 16).astype(np.int32)), 1, shift=4) if False else [cv2.fillConvexPoly(im, t, 1, shift=4) for t in np.round((q + m)[loc] * 16).astype(np.int32)]
            j = int(np.ceil(m)); im = cv2.dilate(im, np.ones((2 * j + 1, 2 * j + 1), np.uint8)).astype(np.float32)
            hit = fftconvolve(occ, im[::-1, ::-1], 'valid') if im.size > 40 else cv2.filter2D(occ, -1, im, anchor=(0, 0), borderType=cv2.BORDER_CONSTANT)[: H - n[1] + 1, : GR - n[0] + 1]
            free = np.argwhere(hit < .5)
            if len(free): y, x = free[0]; c = (y + n[1], x)
            if len(free) and (got is None or c < got[0]): got = (c, y, x, q + m, im)
        if got is None: return None
        _, y, x, q, im = got; occ[y:y + im.shape[0], x:x + im.shape[1]] = np.maximum(occ[y:y + im.shape[0], x:x + im.shape[1]], im); T[v] = (q + [x, y]) * cell
    return T, occ.mean()
total = (s3 * w ** 2).sum(); hi = (size * size * (1 - strip) / total) ** .5; lo = hi * .5; best = None
for i in range(9):
    s = hi * .80 if i == 0 else (lo + hi) / 2; r = pack(s)
    if r: lo = s; best = (*r, s)
    else: hi = s
T, fill, s = best; t = T[inv] / size; t[:, 1] += strip; np.save(out, t.astype(np.float32)); print('patches', nc, 'pixels a metre (detail 1)', round(s), 'filled', round(float(fill), 2))
