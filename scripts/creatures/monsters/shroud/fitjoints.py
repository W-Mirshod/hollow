# blender -b low.blend -P fitjoints.py -- guess.json cut.png out.json : picture pixels -> metres on the standing body; depth from where the body's front and back lie there
import bpy, json, sys, math, numpy as np; from mathutils import Vector; from mathutils.bvhtree import BVHTree
g, view, out = sys.argv[sys.argv.index('--') + 1:]; G = {k: v for k, v in json.load(open(g)).items() if k[0] != '_'}; V = json.load(open(view))   # view.json: how the picture lies over the model (written by prep.py)
o = bpy.data.objects.get('body') or next(x for x in bpy.data.objects if x.name.startswith('hi_')); t = BVHTree.FromPolygons([v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]); J = {}
def ray(px, py):   # the generator's camera: 1.866 away, 30 degrees, picture centred on the figure
    u, v = (px * V['q'] - V['cx']) / V['h'], (py * V['q'] - V['cy']) / V['h']; k = math.tan(math.radians(15)); c = Vector((0, -1.8660254, 0)); d = Vector((u * k, 1, -v * k)); M = lambda p: (p + Vector(V['off'])) * V['scale']; a, b = M(c), M(c + d); return a, (b - a).normalized()
for n, (x, y, b) in G.items():
    a, d = ray(x, y); h = []; p = a.copy()
    for r in range(12):
        c, nm, i, dist = t.ray_cast(p, d)
        if c is None: break
        h.append(c); p = c + d * 1e-4
    if len(h) >= 2: q = h[0].lerp(h[-1], b)
    else: q = None
    J[n] = q
near = lambda n: min((m for m in J if J[m] is not None), key=lambda m: (G[m][0] - G[n][0]) ** 2 + (G[m][1] - G[n][1]) ** 2)
for n in J:
    if J[n] is None: a, d = ray(*G[n][:2]); m = J[near(n)]; J[n] = a + d * ((m.y - a.y) / d.y); print('off the body, depth of', near(n), 'for', n)
J['g0'] = J['pelvis'].copy(); json.dump({k: [round(c, 4) for c in v] for k, v in J.items()}, open(out, 'w'), indent=1); print({k: [round(c, 3) for c in v] for k, v in J.items()})
