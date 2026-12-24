# python3 unwrap_d.py mesh.npz out.npy [size padding max_cost] : like ai3d/unwrap.py, but each face says how much texture it gets
# (npz: P points, F faces, D density per face, 1 = normal, 3 = three times as sharp). Faces of one density form their own charts.
import sys, numpy as np, xatlas
src, out = sys.argv[1:3]; size, pad, cost = [float(x) for x in (sys.argv[3:6] or (2048, 5, 12))]
d = np.load(src); P, F, D = d['P'], d['F'], d['D']; atlas = xatlas.Atlas(); ks = np.unique(D); parts = []
for k in ks:
    f = np.where(D == k)[0]; u, inv = np.unique(F[f], return_inverse=True); atlas.add_mesh((P[u] * k).astype(np.float32), inv.reshape(-1, 3).astype(np.uint32)); parts.append((f, inv.reshape(-1, 3)))
c = xatlas.ChartOptions(); c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .7 if cost <= 12 else .3; c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1
p = xatlas.PackOptions(); p.resolution = int(size); p.padding = int(pad); p.bilinear = True; p.create_image = False
atlas.generate(c, p); U = np.zeros((len(F), 3, 2), np.float32)
for i, (f, inv) in enumerate(parts):
    vmap, idx, uv = atlas[i]; assert (vmap[idx] == inv).all(); U[f] = uv[idx]
assert atlas.atlas_count == 1; np.save(out, U.reshape(-1, 2)); print('charts', atlas.chart_count, 'filled', round(atlas.utilization, 2), atlas.width, atlas.height)
