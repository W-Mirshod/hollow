# blender -b in.blend -P teeth.py -- out.blend cfg.json prefix : real needle teeth and glass splinters set into the torn mouth (about 14 triangles each).
# Their colours are the strips tex.py paints into a free corner of the atlas (prefix_strip.json).
import bpy, bmesh, sys, json, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
out, cfg, pre = sys.argv[sys.argv.index('--') + 1:]; c = json.load(open(cfg)); L = bpy.data.objects['body']; me = L.data; rng = np.random.default_rng(c.get('tseed', 5)); cx, cz, rx, rz, ym = c.get('tmouth', c['mouth'])
st = json.load(open(pre + '_strip.json'))
tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get()); uvn = me.uv_layers[0].name
def surf(x, z): h = tr.ray_cast(Vector((x, -2, z)), Vector((0, 1, 0)), 4)[0]; return h.y if h else ym - .02
if c.get('save'):
    g = L.vertex_groups.new(name='_thin'); g.add([v.index for v in me.vertices if (.25 < v.co.z < 1.55 and abs(v.co.x) < .30)], 1., 'REPLACE'); md = L.modifiers.new('thin', 'DECIMATE'); md.vertex_group = '_thin'; md.ratio = 1 - c['save'] / len(me.polygons); md.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = L; n_ = len(me.polygons); bpy.ops.object.modifier_apply(modifier='thin'); L.vertex_groups.remove(L.vertex_groups['_thin']); me = L.data; tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get()); print('TEETH thinned', n_, 'to', len(me.polygons))
# cracks left in the light body are closed first, in one flat skin colour taken from the faces round each
from mathutils.geometry import tessellate_polygon
P = np.array([v.co for v in me.vertices]); _, w = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); rep = {int(q): i for i, q in enumerate(w)}; ec = {}
for f in me.polygons:
    v = [int(w[i]) for i in f.vertices]
    for x, y in zip(v, v[1:] + v[:1]): ec.setdefault((min(x, y), max(x, y)), []).append((x, y, f.index))
nxt = {}; fof = {}
for q in ec.values():
    if len(q) == 1: x, y, f = q[0]; nxt.setdefault(y, []).append(x); fof.setdefault(x, []).append(f); fof.setdefault(y, []).append(f)
img = bpy.data.images.load(pre + '_col2.png'); T = img.size[0]; px = np.empty(T * T * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(T, T, 4)[..., :3].mean(-1); uv0 = me.uv_layers[0].data; bpy.data.images.remove(img); loops = []
while any(nxt.values()):
    s = next(k for k, v in nxt.items() if v); path = [s]
    while nxt.get(path[-1]):
        n_ = nxt[path[-1]].pop()
        if n_ in path: i = path.index(n_); loops.append(path[i:]); path = path[:i + 1]
        else: path.append(n_)
fills = []
for lp in loops:
    if len(lp) < 3: continue
    c_ = [np.mean([uv0[i].uv for i in me.polygons[f].loop_indices], 0) for v in lp for f in fof.get(v, [])]; lum = np.array([px[int(u[1] * T) % T, int(u[0] * T) % T] for u in c_]); u = c_[int(np.abs(lum - np.percentile(lum, 60)).argmin())]; co = [Vector(P[rep[v]]) for v in lp]
    fills += [([rep[lp[i]] for i in t], u) for t in tessellate_polygon([co])]; nrm = sum((co[i - 1].cross(co[i]) for i in range(len(co))), Vector())
    k = len(tessellate_polygon([co])); a_ = sum(((co[t[1]] - co[t[0]]).cross(co[t[2]] - co[t[0]]) for t in tessellate_polygon([co])), Vector())
    if a_.dot(nrm) < 0: fills[-k:] = [(t[::-1], u) for t, u in fills[-k:]]
b = bmesh.new(); b.from_mesh(me); uvl = b.loops.layers.uv[uvn]; b.verts.ensure_lookup_table(); nf = 0
for t, u in fills:
    try: f = b.faces.new([b.verts[i] for i in t])
    except ValueError: continue
    f.smooth = True; f.material_index = 0; nf += 1
    for l, d_ in zip(f.loops, ((0, 0), (.0006, 0), (0, .0006))): l[uvl].uv = (u[0] + d_[0], u[1] + d_[1])
kn = c.get('knot')
if kn:   # the skin of the skull is drawn up to a tie, the sack's own knot, and the torn ends stand out above it
    kx, ky, kh, kr = kn; nb = {}
    for v in b.verts:
        r_ = np.hypot(v.co.x - kx, v.co.y - ky)
        if v.co.z > 2.08 and r_ < .11: v.co.z += kh * np.exp(-(r_ / kr) ** 1.6); g_ = .22 * np.exp(-((r_ - .03) / .025) ** 2); v.co.x -= (v.co.x - kx) * g_; v.co.y -= (v.co.y - ky) * g_
n0 = len(b.faces); print('TEETH cracks closed', len(loops), 'with', nf, 'triangles')
def spike(base, tip, r, bend, sides, cols, flat=1.):
    ax = (tip - base); ln = ax.length; ax.normalize(); s1 = ax.cross(Vector((.3, -.9, .2))).normalized(); s2 = ax.cross(s1); rings = []
    for f, k in ((0, 1), (.5, .72)):
        p = base + ax * ln * f + bend * (f * f); rings.append([b.verts.new(p + (s1 * np.cos(a) + s2 * np.sin(a) * flat) * r * k) for a in np.arange(sides) * 2 * np.pi / sides])
    t = b.verts.new(tip + bend); fs = []
    for i in range(sides):
        j = (i + 1) % sides; fs += [(b.faces.new((rings[0][i], rings[0][j], rings[1][j])), (0, 0, 1)), (b.faces.new((rings[0][i], rings[1][j], rings[1][i])), (0, 1, 1)), (b.faces.new((rings[1][i], rings[1][j], t)), (1, 1, 2))]
    x = st['x'][cols]
    for f, k in fs:
        f.smooth = True; f.material_index = 0
        for n, (l, kk) in enumerate(zip(f.loops, k)): l[uvl].uv = (x + st['hw'] * (n - 1), st['y0'] + (st['y1'] - st['y0']) * (0, .5, 1)[kk])
def at(th, s): return cx + rx * s * np.cos(th), cz + rz * s * np.sin(th)
rows = []
for up, n, l0 in ((1, c.get('upper', 13), c.get('len', .040)), (-1, c.get('lower', 12), c.get('len', .040) * .95)):   # two uneven rows along the upper and the lower curve
    for i in range(n):
        f = (i + .5) / n + rng.normal(0, .022); th = up * np.pi * (.10 + .80 * f); k = np.sin(np.pi * f); rows.append((th, l0 * (.45 + .55 * k) * rng.choice([.5, .75, .95, 1.1, 1.35]) * rng.uniform(.9, 1.1), rng.uniform(.0030, .0044) * (.7 + .3 * k)))
for th, ln, r in rows:
    x, z = at(th, c.get('rim', .93)); y = surf(x, z); y2 = surf(*at(th, 1.06)); y = min(y, y2 + .012) + .002; d = Vector((-np.cos(th) * .55 + rng.normal(0, .16), -.34 + rng.normal(0, .14), -np.sin(th) + rng.normal(0, .08))).normalized(); base = Vector((x, y, z)) - d * .004
    spike(base, base + d * (ln + .004), r, Vector((0, -.004, 0)) + Vector(rng.normal(0, .0025, 3)), 4, int(rng.integers(4)))
for i in range(c.get('shards', 6)):   # lamp glass, driven in crosswise, each its own way
    th = [2.75, .35, 1.15, 5.6, 3.6, 4.4, 2.1, .0][i % 8] + rng.normal(0, .12); x, z = at(th, .95); y = surf(x, z); to = at(th + np.pi + rng.choice([-1, 1]) * rng.uniform(.35, .9), rng.uniform(.25, .8)); d = Vector((to[0] - x, -rng.uniform(-.004, .016), to[1] - z)); d *= min(1, .075 / d.length); base = Vector((x, y + .002, z)); spike(base, base + d, rng.uniform(.0016, .0024), Vector((0, 0, 0)), 3, 4 + i % 2, .5)
if kn:   # the gathered skin goes on through the tie as a dead twisted end, which has flopped over and is torn off
    top = max((v.co.z for v in b.verts if np.hypot(v.co.x - kx, v.co.y - ky) < .02 and v.co.z > 2.1), default=2.2); n1 = len(b.faces); q = np.random.default_rng(11)
    hf = [f for f in me.polygons if abs(f.center.x) > .40 and .78 < f.center.z < 1.0]; cu = np.array([np.mean([uv0[i].uv for i in f.loop_indices], 0) for f in hf]); blk = np.array([px[max(int(u[1] * T) - 9, 0):int(u[1] * T) + 9, max(int(u[0] * T) - 9, 0):int(u[0] * T) + 9].mean() for u in cu]); sdv = np.array([px[max(int(u[1] * T) - 9, 0):int(u[1] * T) + 9, max(int(u[0] * T) - 9, 0):int(u[0] * T) + 9].std() for u in cu]); su = cu[int((np.abs(blk - .27) + sdv * .8).argmin())]   # dead dark skin, the same as its hands
    path = [((0, 0, -.021), .0165, 0), ((0, 0, -.002), .0088, 0), ((.0005, .0005, .004), .0082, 1), ((.001, .001, .013), .0125, 0), ((.004, .002, .023), .0135, 0)]; K_ = 6; Rg = []; pc = [Vector((kx, ky, top)) + Vector(p) for p, _, _ in path]
    for n_, (p_, r_, _) in enumerate(path):
        d = (pc[min(n_ + 1, len(pc) - 1)] - pc[max(n_ - 1, 0)]).normalized(); e1 = d.cross(Vector((.5, -.8, .1))).normalized(); e2 = d.cross(e1); fl = 1 if n_ < 4 else .6
        Rg.append([b.verts.new(pc[n_] + (e1 * np.cos(a) + e2 * np.sin(a) * fl) * r_ * q.uniform(.86, 1.14)) for a in np.arange(K_) * 2 * np.pi / K_ + .35 * n_])
    for u_ in range(len(Rg) - 1):
        wire = path[u_ + 1][2]
        for i in range(K_):
            j = (i + 1) % K_
            for tri, w_ in (((Rg[u_][i], Rg[u_][j], Rg[u_ + 1][j]), ((0, 0), (1, 0), (1, 1))), ((Rg[u_][i], Rg[u_ + 1][j], Rg[u_ + 1][i]), ((0, 0), (1, 1), (0, 1)))):
                f = b.faces.new(tri); f.smooth = True; f.material_index = 0
                for l, (a_, e_) in zip(f.loops, w_): l[uvl].uv = (st['x'][3] + st['hw'] * (a_ - .5), st['y0'] - .0004 * e_) if wire else (su[0] + .0035 * (abs(i + a_ - 3) - 1.5), su[1] + .003 * (u_ + e_ - 2))
    dn = (pc[-1] - pc[-2]).normalized()
    for i in range(6):   # torn off in rags
        a_ = i * 2 * np.pi / 6 + q.normal(0, .3); d = Vector((np.cos(a_) * q.uniform(.5, 1.2), np.sin(a_) * q.uniform(.5, 1.2), q.uniform(.35, 1.))).normalized(); ln = q.uniform(.012, .034); base = pc[-1] - dn * .006 + Vector((np.cos(a_), np.sin(a_), 0)) * .006; n2 = len(b.faces); spike(base, base + d * ln, q.uniform(.008, .012), Vector((np.cos(a_) * .3, np.sin(a_) * .3, -1)) * q.uniform(.004, .014), 3, 1, .3); b.faces.ensure_lookup_table()
        for f in b.faces[n2:]:
            for l in f.loops: h2 = (l.vert.co - base).length / ln; l[uvl].uv = (su[0] + .003 * (l.vert.co - base).x / .012, su[1] + .004 * (h2 - .5))
    print('TEETH knot at', round(top, 3), len(b.faces) - n1, 'triangles')
b.normal_update(); b.to_mesh(me); b.free(); print('TEETH', len(me.polygons) - n0, 'triangles, now', len(me.polygons)); bpy.ops.wm.save_as_mainfile(filepath=out)
