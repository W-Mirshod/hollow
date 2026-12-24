# blender -b low.blend -P pick.py -- cut.png xf.json points.json joints.json : joints read off the design picture, in 3D
# points.json: {"name": [u, v, b], ...}: a pixel of the cutout and how deep in the body it lies along the camera's own ray (0 front skin, 1 back skin; .5 if left out).
# A 4th number caps how far behind the front skin it may lie (share of the height). "_opt" is passed on to autorig.py.
import bpy, sys, json, math, numpy as np; from mathutils import Vector; from mathutils.bvhtree import BVHTree
cut, xf, pts, out = sys.argv[sys.argv.index('--') + 1 :]; X = json.load(open(xf)); G = json.load(open(pts)); opt = G.pop('_opt', {})
im = bpy.data.images.load(cut); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); A = a.reshape(h, w, 4)[::-1, :, 3] > .8; ys, xs = np.where(A); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; half = int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10)   # as ov.py frames it
L = bpy.data.objects['body']; T = BVHTree.FromPolygons([tuple(v.co) for v in L.data.vertices], [tuple(p.vertices) for p in L.data.polygons]); f = 1024 / math.tan(math.radians(15)); H = max(v.co.z for v in L.data.vertices); W = lambda p: Vector(((p[0] - X['cx']) * X['k'], p[1] * X['k'], (p[2] - X['lo']) * X['k'])); J = {}
def ray(u, v):
    u, v = (u - (cx - half)) * 1024 / half, (v - (cy - half)) * 1024 / half; o = W((0, -1.8660254, 0)); d = (W(((u - 1023.5) / f, 1 - 1.8660254, -(v - 1023.5) / f)) - o).normalized(); hits = []; p = o
    for _ in range(40):
        q, n, i, s = T.ray_cast(p, d)
        if q is None: break
        hits.append((q, n.dot(d) < 0)); p = q + d * 1e-4 * H
    return d, hits
for k, g in G.items():
    d, hits = ray(g[0], g[1]); b = g[2] if len(g) > 2 else .5
    for r in range(2, 40, 2):   # a thin arm or finger may sit a few pixels off the picture: take the nearest skin
        if hits: break
        for a in range(16):
            d, hits = ray(g[0] + r * math.cos(a * math.pi / 8), g[1] + r * math.sin(a * math.pi / 8))
            if hits: print('near', k, r); break
    if not hits: print('MISS', k, g); continue
    F, B = hits[0][0], hits[-1][0]
    if len(g) > 3 and (B - F).length > g[3] * H: B = F + d * g[3] * H
    J[k] = list(F.lerp(B, b))
P = np.array([v.co for v in L.data.vertices])
for s in 'lr':   # feet: the toes are the skin near the floor that reaches furthest from the ankle, forwards
    a = np.array(J['ankle_' + s]); q = P[(P[:, 2] < .05 * H) & (np.hypot(P[:, 0] - a[0], P[:, 1] - a[1]) < .2 * H) & (np.sign(P[:, 0]) == np.sign(a[0]))]; r = q[:, 1] < np.percentile(q[:, 1], 6); tip = q[r].mean(0)
    J.setdefault('toe_' + s, [float(tip[0]), float(tip[1]), .012 * H]); J.setdefault('ball_' + s, [float(tip[0] * .62 + a[0] * .38), float(tip[1] * .62 + a[1] * .38), .02 * H])
print({k: [round(c, 3) for c in v] for k, v in J.items()}); J['_opt'] = opt; json.dump(J, open(out, 'w'), indent=1)
