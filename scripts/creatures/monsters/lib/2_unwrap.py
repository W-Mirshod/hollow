# python3 unwrap.py mesh.npz out.npy [size padding max_cost] : xatlas UVs for a triangle mesh (P points, F faces, optional S: how much finer than
# the rest each face shall be drawn, in groups), one UV per face corner.
import sys
import numpy as np, xatlas
src, out = sys.argv[1:3]; size, pad, cost = [float(x) for x in (sys.argv[3:6] or (2048, 5, 12))]; d = np.load(src); F = d['F'].astype(np.uint32); S = d['S'] if 'S' in d.files else np.ones(len(F)); atlas = xatlas.Atlas(); groups = []
for s in np.unique(S): i = np.where(S == s)[0]; u, k = np.unique(F[i], return_inverse=True); atlas.add_mesh(d['P'][u] * float(s), k.reshape(-1, 3).astype(np.uint32)); groups.append((i, u, k.reshape(-1, 3)))
c = xatlas.ChartOptions(); c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .7 if cost <= 12 else .3; c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1
p = xatlas.PackOptions(); p.resolution = int(size); p.padding = int(pad); p.bilinear = True; p.create_image = False; atlas.generate(c, p); U = np.zeros((len(F), 3, 2), np.float32); assert atlas.atlas_count == 1
for g, (i, u, k) in enumerate(groups): v, idx, uv = atlas[g]; assert (v[idx] == k).all(); U[i] = uv[idx]
np.save(out, U.reshape(-1, 2)); print('charts', atlas.chart_count, 'filled', round(atlas.utilization, 2), atlas.width, atlas.height)
