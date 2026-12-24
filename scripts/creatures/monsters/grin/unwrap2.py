# python3 -I unwrap2.py mesh.npz out.npy size padding max_cost : xatlas UVs, one per face corner; faces carry a group (G) and each
# group its own share of texels (S: scale per group), so that the face and the hands get more of the picture than the trousers.
import sys, numpy as np, xatlas
src, out = sys.argv[1:3]; size, pad, cost = [float(x) for x in sys.argv[3:6]]
d = np.load(src); P, F, G, S = d['P'].astype(np.float32), d['F'].astype(np.uint32), d['G'], d['S']
a = xatlas.Atlas(); idx = []
for g in range(len(S)):
    f = np.where(G == g)[0]
    if len(f): u, inv = np.unique(F[f], return_inverse=True); a.add_mesh(P[u] * float(S[g]), inv.reshape(-1, 3).astype(np.uint32)); idx.append(f)
c = xatlas.ChartOptions(); c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .7 if cost <= 12 else .3; c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1
p = xatlas.PackOptions(); p.resolution = int(size); p.padding = int(pad); p.bilinear = True; p.create_image = False
a.generate(c, p); o = np.zeros((len(F), 3, 2), np.float32); assert a.atlas_count == 1, a.atlas_count
for i, f in enumerate(idx): v, ix, uv = a[i]; o[f] = uv[ix].reshape(-1, 3, 2)
np.save(out, o.reshape(-1, 2)); print('charts', a.chart_count, 'filled', round(a.utilization, 2), a.width, a.height)
