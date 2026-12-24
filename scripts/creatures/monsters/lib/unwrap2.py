# python3 unwrap2.py mesh.npz out.npy [size padding cost] : unwrap.py, and then its crumbs joined up. xatlas leaves hundreds of one-triangle patches on a bony body;
# each patch here is tried against its neighbours, flattened with them again (least squares conformal), and kept if nothing folds, overlaps or stretches.
# Fewer patches: fewer doubled vertices to skin, less of the texture lost to gaps, fewer seams.
import sys, numpy as np, xatlas; from collections import defaultdict; from scipy.sparse import csr_matrix; from scipy.sparse.linalg import splu
src, out = sys.argv[1:3]; size, pad, cost = [float(x) for x in (sys.argv[3:6] or (2048, 5, 40))]; LIM = float(sys.argv[6]) if len(sys.argv) > 6 else 1.18
d = np.load(src); P, F = d['P'].astype(float), d['F'].astype(int); A = xatlas.Atlas(); A.add_mesh(d['P'], d['F'].astype(np.uint32)); c = xatlas.ChartOptions(); c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .3; c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1; p = xatlas.PackOptions(); p.resolution = int(size); p.padding = int(pad); A.generate(c, p); vm, ix, uv = A[0]; uv = uv * [A.width, A.height]
nF = len(F); lab = np.arange(len(vm))
def find(x):
    while lab[x] != x: lab[x] = lab[lab[x]]; x = lab[x]
    return x
for t in ix: a, b, e = [find(i) for i in t]; lab[b] = a; lab[find(e)] = a
chart = np.unique([find(t[0]) for t in ix], return_inverse=True)[1]; Q = uv[ix].astype(float)   # Q: every corner's place, patch by patch
e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; nrm = np.cross(e1, e2); A3 = np.linalg.norm(nrm, axis=1) / 2; X = e1 / np.maximum(np.linalg.norm(e1, axis=1), 1e-12)[:, None]; Yv = np.cross(nrm / np.maximum(2 * A3, 1e-14)[:, None], X); L2 = np.stack([np.zeros((nF, 2)), np.stack([(e1 * X).sum(1), (e1 * Yv).sum(1)], 1), np.stack([(e2 * X).sum(1), (e2 * Yv).sum(1)], 1)], 1)   # each triangle laid flat
edge = defaultdict(list)
for f, t in enumerate(F):
    for k in range(3): edge[(min(t[k], t[(k + 1) % 3]), max(t[k], t[(k + 1) % 3]))].append((f, t[k] < t[(k + 1) % 3]))
near = [[] for _ in range(nF)]
for (a, b), l in edge.items():
    if len(l) == 2 and l[0][1] != l[1][1]: w = np.linalg.norm(P[a] - P[b]); near[l[0][0]].append((l[1][0], w)); near[l[1][0]].append((l[0][0], w))
def flat(fs):
    """Flatten these triangles together; None if they are not one clean sheet or come out folded, crossed or stretched."""
    t = F[fs]; vs, t2 = np.unique(t, return_inverse=True); t2 = t2.reshape(-1, 3); n = len(vs); D = np.vstack([t2[:, [0, 1]], t2[:, [1, 2]], t2[:, [2, 0]]]); key = np.sort(D, 1); u, inv, cnt = np.unique(key[:, 0] * n + key[:, 1], return_inverse=True, return_counts=True)
    if cnt.max() > 2 or n - len(u) + len(t) != 1: return None
    B = D[cnt[inv] == 1]
    if len(B) < 3 or np.bincount(B.ravel(), minlength=n).max() > 2: return None
    a = np.maximum(A3[fs], 1e-14); l = L2[fs]; W = np.stack([l[:, 2] - l[:, 1], l[:, 0] - l[:, 2], l[:, 1] - l[:, 0]], 1) / np.sqrt(2 * a)[:, None, None]; r = np.repeat(np.arange(len(t)), 3); cl = t2.ravel(); wr, wi = W[..., 0].ravel(), W[..., 1].ravel()
    m = len(t); M = csr_matrix((np.r_[wr, -wi, wi, wr], (np.r_[r, r, r + m, r + m], np.r_[cl, cl + n, cl, cl + n])), (2 * m, 2 * n)); q = P[vs]; b = np.unique(B); i = b[np.argmax(np.linalg.norm(q[b] - q[b[0]], axis=1))]; j = b[np.argmax(np.linalg.norm(q[b] - q[i], axis=1))]
    if i == j: return None
    pin = np.array([i, j, i + n, j + n]); val = np.array([0, np.linalg.norm(q[i] - q[j]), 0, 0]); free = np.setdiff1d(np.arange(2 * n), pin); G = M[:, free]
    try: s = splu((G.T @ G).tocsc()).solve(-(G.T @ (M[:, pin] @ val)))
    except RuntimeError: return None
    z = np.zeros(2 * n); z[pin] = val; z[free] = s; z = z.reshape(2, n).T; T = z[t2]; a1, a2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; ar = (a1[:, 0] * a2[:, 1] - a1[:, 1] * a2[:, 0]) / 2
    if not np.isfinite(z).all() or ar.min() <= 0: return None
    k = np.sqrt(a.sum() / ar.sum()); z *= k; T *= k; ar *= k * k; iv = np.stack([a1, a2], 2) * k; J = np.stack([l[:, 1], l[:, 2]], 2) @ np.linalg.inv(iv); st = (J ** 2).sum((1, 2)) / 2   # how much 3D each bit of the sheet has to cover
    if np.sqrt((a * st).sum() / a.sum()) > LIM or np.sqrt(np.max(st * (a > a.mean() * .05))) > 2.6 or (a / ar)[a > a.mean() * .05].max() > 3.2: return None
    s0, s1 = z[B[:, 0]], z[B[:, 1]]; d1 = s1 - s0; cr = lambda u, v: u[..., 0] * v[..., 1] - u[..., 1] * v[..., 0]; w0 = s0[None] - s0[:, None]; w1 = s1[None] - s0[:, None]; c0, c1 = cr(d1[:, None], w0), cr(d1[:, None], w1); hit = (c0 * c1 < 0) & (c0.T * c1.T < 0)
    sh = (B[:, 0, None] == B[None, :, 0]) | (B[:, 0, None] == B[None, :, 1]) | (B[:, 1, None] == B[None, :, 0]) | (B[:, 1, None] == B[None, :, 1])
    if (hit & ~sh).any(): return None
    return T
faces = {i: list(np.where(chart == i)[0]) for i in range(chart.max() + 1)}
for i, fs in faces.items():   # to real size
    T = Q[fs]; a1, a2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; Q[fs] = T * np.sqrt(A3[fs].sum() / max(abs(a1[:, 0] * a2[:, 1] - a1[:, 1] * a2[:, 0]).sum() / 2, 1e-14))
n0 = len(faces); failed = set()
for turn in range(12):
    joined = 0
    for i in sorted(faces, key=lambda i: A3[faces[i]].sum()):
        if i not in faces: continue
        nb = defaultdict(float)
        for f in faces[i]:
            for g, w in near[f]:
                if chart[g] != i: nb[chart[g]] += w
        for j in sorted(nb, key=lambda j: -nb[j]):
            k = (min(i, j), max(i, j), len(faces[i]), len(faces[j]) if i < j else -len(faces[j]))
            if k in failed or len(faces[i]) + len(faces[j]) > 900: continue
            fs = faces[i] + faces[j]; T = flat(np.array(fs))
            if T is None: failed.add(k); continue
            Q[fs] = T; faces[j] = fs; chart[faces[i]] = j; del faces[i]; joined += 1; break
    if not joined: break
UV, FU = [], np.zeros((nF, 3), np.uint32)
for i, fs in faces.items():
    m = {}; T = Q[fs]; o = T.reshape(-1, 2).min(0)
    for f, t in zip(fs, T):
        for k in range(3):
            v = F[f, k]
            if v not in m: m[v] = len(UV); UV.append(t[k] - o)
            FU[f, k] = m[v]
UV = np.array(UV, np.float32)
A = xatlas.Atlas(); A.add_uv_mesh(UV, FU, chart.astype(np.uint32).reshape(-1, 1)); p = xatlas.PackOptions(); p.resolution = int(size); p.padding = int(pad); p.bilinear = True; p.create_image = False; p.bruteForce = len(sys.argv) > 7; A.generate(xatlas.ChartOptions(), p); vm, ix, uv = A[0]
print('patches', n0, '->', len(faces), 'packed as', A.chart_count, 'filled', round(A.utilization, 2), A.width, A.height, 'sheets', A.atlas_count, 'vertices', len(UV)); assert A.atlas_count == 1 and (np.sort(vm[ix] == FU)).all(); np.save(out, uv[ix].reshape(-1, 2))
