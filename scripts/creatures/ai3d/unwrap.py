# python3 unwrap.py mesh.npz out.npy [size padding max_cost] : xatlas UVs for a triangle mesh (P points, F faces), one per face corner.
# A higher max_cost makes fewer, larger charts: fewer seams, so fewer vertices, for a little more stretch.
import sys
import numpy as np, xatlas

src, out = sys.argv[1:3]
size, pad, cost = [float(x) for x in (sys.argv[3:6] or (2048, 5, 12))]
d = np.load(src)
atlas = xatlas.Atlas()
atlas.add_mesh(d['P'], d['F'].astype(np.uint32))
c = xatlas.ChartOptions()
c.max_iterations = 4; c.max_cost = cost; c.normal_deviation_weight = .7 if cost <= 12 else .3
c.roundness_weight = .005; c.straightness_weight = 3; c.normal_seam_weight = 1
p = xatlas.PackOptions()
p.resolution = int(size); p.padding = int(pad); p.bilinear = True; p.create_image = False
atlas.generate(c, p)
vmap, idx, uv = atlas[0]
assert atlas.atlas_count == 1 and (vmap[idx] == d['F']).all()
np.save(out, uv[idx].reshape(-1, 2))
print('charts', atlas.chart_count, 'filled', round(atlas.utilization, 2), atlas.width, atlas.height)
