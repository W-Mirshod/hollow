# blender -b --factory-startup -P parts.py -- full.glb full.blend 1.85 : what the sculpt got wrong, put right by script (metres; feet on the floor; front is -y).
# Soles flat, blades sharpened, the lumps it made for teeth sunk into the gums and single fangs set in, the rag's odd ends cut off and torn cloth hung there.
import bpy, bmesh, sys, math, random, os, numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
src, out, H = sys.argv[sys.argv.index('--') + 1 :][:3]; H = float(H); random.seed(3); rng = np.random.default_rng(3); ease = lambda t: (lambda u: u * u * (3 - 2 * u))(np.clip(t, 0, 1))
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; o = max((x for x in S.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices))
bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); me = o.data; o.name = 'body'
b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-6); b.to_mesh(me); b.free()   # one skin again (its UVs live on the corners)
n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
lo, hi = V.min(0), V.max(0); k = H / (hi[2] - lo[2]); f = V[V[:, 2] < lo[2] + .1 * (hi[2] - lo[2])]; cx = (f[:, 0].min() + f[:, 0].max()) / 2; V = (V - [cx, 0, lo[2]]) * k
for sd, y0, a in ((1, -.032, .036 / .27), (-1, -.123, .031 / .27)):   # the picture looks down on its feet, so they stood on their toes
    q = V[:, 0] * sd > .10; w = ease((.22 - V[q, 2]) / .13); V[q, 2] -= w * a * np.clip(V[q, 1] - y0 - .02, 0, .30)
# --- the blades end in points
for sd in (1, -1):
    q = np.where((V[:, 0] * sd > .425) & (V[:, 2] < .70) & (V[:, 2] > .45))[0]; z = V[q, 2]; z0 = z.min(); bins = np.linspace(z0, .70, 9); c = np.array([[V[q[(z >= a_) & (z <= b_)]][:, j].mean() if ((z >= a_) & (z <= b_)).any() else np.nan for j in (0, 1)] for a_, b_ in zip(bins, bins[1:])]); m_ = (bins[1:] + bins[:-1]) / 2; ok = ~np.isnan(c[:, 0])
    s = np.clip((z - z0) / (.70 - z0), 0, 1) ** .62 * .97 + .03
    for j in (0, 1): ctr = np.interp(z, m_[ok], c[ok, j]); V[q, j] = ctr + (V[q, j] - ctr) * s
    V[q, 2] -= .040 * ((.70 - z) / (.70 - z0)) ** 2; print('PARTS blade', sd, 'tip', round(float(V[q, 2].min()), 3), 'verts', len(q))
# --- colour at each vertex, to know teeth from gums
li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); uv = np.empty(len(li) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); img = bpy.data.images.load(os.path.expanduser('~/ashen/w/fix/base2.png')); T = img.size[0]; px = np.empty(T * T * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(T, T, 4)   # the texture that still has its teeth
C = np.zeros((n, 3), np.float32); C[li] = px[(uv[:, 1] * T).astype(int).clip(0, T - 1), (uv[:, 0] * T).astype(int).clip(0, T - 1), :3]; r, g, bl = C.T
x, y, z = V.T; yellow = (r > .20) & (g / (r + 1e-4) > .60) & ((r - bl) / (r + 1e-4) > .24); mouth = (np.abs(x + .012) < .064) & (y < -.095) & (z > 1.478) & (z < 1.645); wing = (np.abs(x + .008) > .088) & (z > 1.640) & (z < 1.722) & (y < .05)
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)
def near(w, k=1):   # each vertex takes the mean of its neighbours
    for _ in range(k): w = (np.stack([np.bincount(E[:, 0], w[E[:, 1], j], n) + np.bincount(E[:, 1], w[E[:, 0], j], n) for j in range(w.shape[1])], 1)) / deg[:, None]
    return w
tooth = yellow & (mouth | wing); tooth = near(tooth[:, None].astype(np.float64), 3)[:, 0] > .45; old = V.copy(); up = tooth & mouth & (z > 1.583); dn = tooth & mouth & (z < 1.578); print('PARTS teeth found', int(up.sum()), int(dn.sum()), int((tooth & wing).sum()))
sink = near(tooth[:, None].astype(np.float64), 4)[:, 0] > .05; W = V.astype(np.float64)
for _ in range(160): W[sink] = near(W)[sink]
V = W.astype(np.float32)
# --- cut off: the rag's tail and the lumps that hung behind it
x, y, z = V.T; cut = ((np.abs(x) < .060) & (z < .868) & (z > .70) & (y > .055)) | ((np.abs(x) < .035) & (z < .800) & (z > .69)); me.vertices.foreach_set('co', V.ravel()); me.update()
b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table()
bmesh.ops.delete(b, geom=[v for v in b.verts if cut[v.index]], context='VERTS'); b.to_mesh(me); b.free(); me.update()
for r_ in range(3):   # where the gum closed over a sunken tooth it may lie inside out: turn those faces round
    b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); tr = BVHTree.FromBMesh(b); fl = set()
    for z_ in np.arange(1.600, 1.660, .0012):
        for x_ in np.arange(-.070, .046, .0012):
            for dx_, dz_ in ((0, 0), (.45, 0), (-.45, 0), (0, .35)):
                d_ = Vector((dx_, 1, dz_)).normalized(); h = tr.ray_cast(Vector((x_, -.12, z_)) - d_ * .3, d_)
                if h[0] is not None and h[1].dot(d_) > .05 and h[0].y < -.10: fl.add(h[2])
    for i_ in fl: b.faces[i_].normal_flip()
    print('PARTS turned', len(fl)); b.to_mesh(me); b.free(); me.update()
if me.has_custom_normals: bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
bv = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); print('PARTS cut', int(cut.sum()))
def make(name, v, fs, col, pid):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in v], [], fs); ob = bpy.data.objects.new('part_' + name, m); S.collection.objects.link(ob); m.attributes.new('pcol', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([np.asarray(col, np.float32), np.ones((len(v), 1), np.float32)], 1).ravel())
    m.attributes.new('pid', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(v), pid, np.float32)); m.attributes.new('ploc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(v, np.float32).ravel()); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.triangulate(b, faces=b.faces)
    if pid == 2: bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(m); b.free(); print('PARTS', name, len(m.polygons), 'tris'); mt = bpy.data.materials.new(ob.name); mt.use_nodes = True; nt = mt.node_tree; a_ = nt.nodes.new('ShaderNodeAttribute'); a_.attribute_name = 'pcol'; nt.links.new(a_.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color']); m.materials.append(mt); return ob
# --- fangs: long, uneven, brown at the root, a little hooked, some broken
v, c, fs = [], [], []
def fang(base, ax, L, w, hook=(0, 0, 0), broken=False, sides=5):
    ax = Vector(ax).normalized(); base = Vector(base); g_ = bv.find_nearest(base)[0]; d_ = (g_ - base).length; L = L + max(0, (base - g_).dot(ax)) * .8 if d_ < .03 else L; base = g_ if d_ < .03 else base; s = ax.orthogonal().normalized(); u = ax.cross(s); i0 = len(v); hook = Vector(hook); R = [(-.18, .95, (.075, .022, .016)), (.18, 1.0, (.33, .185, .070)), (.60, .66, (.60, .43, .21))] + ([(.66, .5, (.30, .19, .09))] if broken else []); base = Vector(base); tone = rng.uniform(.78, 1.12)
    for h, ww, col in R:
        for i in range(sides): a = 2 * math.pi * i / sides + .6; v.append(tuple(base + ax * L * h + hook * L * h * h + (s * math.cos(a) + u * math.sin(a) * .85) * w / 2 * ww)); c.append(tuple(np.array(col) * tone * rng.uniform(.9, 1.1)))
    v.append(tuple(base + ax * L * (.62 if broken else 1) + hook * L * (.4 if broken else 1))); c.append((.18, .10, .05) if broken else tuple(np.array((.70, .58, .38)) * tone)); k = len(R)
    for j in range(k - 1): fs.extend([(i0 + j * sides + i, i0 + j * sides + (i + 1) % sides, i0 + (j + 1) * sides + (i + 1) % sides, i0 + (j + 1) * sides + i) for i in range(sides)])
    fs.extend([(i0 + (k - 1) * sides + i, i0 + (k - 1) * sides + (i + 1) % sides, len(v) - 1) for i in range(sides)])
CX = -.012; U = old[up]; a = np.degrees(np.arctan2(U[:, 0] - CX, -(U[:, 1] + .125))); NU = 12; print('PARTS upper arch', a.min().round(), a.max().round(), 'z', U[:, 2].min().round(3), U[:, 2].max().round(3), 'y', U[:, 1].min().round(3))
ed = np.linspace(max(-105, np.percentile(a, 1)), min(105, np.percentile(a, 99)), NU + 1)
for i in range(NU):
    q = (a >= ed[i]) & (a < ed[i + 1])
    if q.sum() < 5: continue
    P = U[q]; zt, zb = np.percentile(P[:, 2], 96), np.percentile(P[:, 2], 4); ctr = np.median(P, 0); am = math.radians((ed[i] + ed[i + 1]) / 2); u = abs((ed[i] + ed[i + 1]) / 2); L = (.034 if 24 < u < 46 else .024 if u < 24 else .021) * rng.uniform(.86, 1.12)
    fang((ctr[0], ctr[1], zt - .002), (.10 * math.sin(am) + rng.normal() * .05, -.10 * math.cos(am), -1), L, .0128 if 24 < u < 46 else .0105, hook=(0, .10 * math.cos(am), 0), broken=i == 7)
D_ = old[dn]; a = np.degrees(np.arctan2(D_[:, 2] - 1.580, (D_[:, 0] - CX) * 1.25)); ND = 13; print('PARTS lower arch', a.min().round(), a.max().round(), 'y', D_[:, 1].min().round(3), D_[:, 1].max().round(3)); ed = np.linspace(np.percentile(a, 1), np.percentile(a, 99), ND + 1); AX = np.array([0, -.80, .60]) / 1.0
for i in range(ND):
    q = (a >= ed[i]) & (a < ed[i + 1])
    if q.sum() < 5: continue
    P = D_[q]; h = P @ AX; ctr = np.median(P, 0); base = ctr + AX * (np.percentile(h, 12) - ctr @ AX); am = (ed[i] + ed[i + 1]) / 2; u = abs(am + 90); L = (.021 if u < 14 else .034 if u < 38 else .023) * rng.uniform(.86, 1.14); fang(base, AX + np.array([-.10 * (base[0] - CX) / .04 + rng.normal() * .06, 0, 0]), L, .0122 if 14 <= u < 38 else .0102, hook=(-.12 * (base[0] - CX) / .04, .05, .12), broken=i == 3)
WG = old[tooth & wing]
for sd in (1, -1):
    P = WG[(WG[:, 0] + .008) * sd > 0]; xs = np.abs(P[:, 0]); lo_, hi_ = np.percentile(xs, [2, 98]); ed = np.linspace(lo_, hi_, 9); print('PARTS wing', sd, len(P), lo_.round(3), hi_.round(3))
    for i in range(8):
        q = P[(xs >= ed[i]) & (xs < ed[i + 1])]
        if len(q) < 4: continue
        zb, zt = np.percentile(q[:, 2], [6, 96]); y_ = np.percentile(q[:, 1], 30); fang((q[:, 0].mean(), y_, zb), (-.18 * sd, -.42, 1), max(.016, (zt - zb) * 1.05) * (.034 / .024 if i in (2, 4) else 1.1) * rng.uniform(.9, 1.1), .0098, hook=(-.12 * sd, .1, 0), sides=4)
make('teeth', v, fs, c, 2)
# --- a cord round its hips and torn cloth hanging from it: folds, holes, frayed ends
def ray(o_, d_): h = bv.ray_cast(Vector(o_), Vector(d_).normalized(), .4); return h[0]
ZC = lambda y_: float(np.interp(y_, [-.04, .16], [.985, 1.020])); NC = 30; R_ = []
for i in range(NC):
    a = 2 * math.pi * i / NC; d_ = (math.sin(a), -math.cos(a), 0); r_ = .10
    for z_ in (-.008, 0, .008): h = ray((.003 + d_[0] * .23, .075 + d_[1] * .23, ZC(.075 + d_[1] * .12) + z_), (-d_[0], -d_[1], 0)); r_ = max(r_, .23 - .4 if h is None else math.hypot(h.x - .003, h.y - .075))
    R_.append(r_)
R_ = np.array(R_)
for _ in range(4): R_ = np.maximum(R_, (np.roll(R_, 1) + np.roll(R_, -1)) / 2 - .001)
v, c, fs = [], [], []
for i in range(NC):
    a = 2 * math.pi * i / NC; d_ = np.array([math.sin(a), -math.cos(a), 0]); p_ = np.array([.003, .075, 0]) + d_ * (R_[i] + .003); p_[2] = ZC(p_[1]) + .003 * math.sin(i * 2.3)
    for j in range(5): t_ = 2 * math.pi * j / 5 + i * .5; q_ = p_ + (d_ * math.cos(t_) + np.array([0, 0, 1]) * math.sin(t_)) * .0078; v.append(tuple(q_)); g_ = .016 + .016 * (j % 2) + .008 * rng.uniform(); c.append((g_ * 1.2, g_ * .95, g_ * .75))
fs = [(i * 5 + j, i * 5 + (j + 1) % 5, (i + 1) % NC * 5 + (j + 1) % 5, (i + 1) % NC * 5 + j) for i in range(NC) for j in range(5)]; make('cord', v, fs, c, 1); cord = lambda x_, side: max((p_ for p_ in v if (p_[1] > .075) == (side > 0)), key=lambda p_: -abs(p_[0] - x_))
def cloth(name, x0, x1, ztop, ends, cast, nx, nz, off, fold, seed, dark=1.0, tuck=0.0):
    r = np.random.default_rng(seed); X = np.linspace(x0, x1, nx + 1); v, c = [], []; zb = np.interp(X, *zip(*ends)) + r.uniform(-.02, .02, nx + 1); zb[1::2] += r.uniform(.0, .05, len(zb[1::2])); mid = (x0 + x1) / 2
    for i, x_ in enumerate(X):
        last = None
        for j in range(nz + 1):
            t_ = j / nz; zt = ztop(x_); z_ = zt * (1 - t_) + zb[i] * t_; hs = [h.y for h in (ray((x_ + a_, .45 * cast + .05, z_ + b_), (0, -cast, 0)) for a_, b_ in ((0, 0), (-.008, 0), (.008, 0), (0, .010), (0, -.010))) if h and (h.y > .06 if cast > 0 else -.09 < h.y < .06)]; y_ = (max(hs) if cast > 0 else min(hs)) if hs else None
            if y_ is None: y_ = last if last is not None else (.19 if cast > 0 else -.03)
            if last is not None: y_ = max(y_, last - .012) if cast > 0 else min(y_, last + .010)
            last = y_; yy = y_ + cast * (off + fold * t_ * math.sin(i * 1.9 + seed) + .003 * math.sin(j * 1.3 + i)) + (tuck if j < 2 else 0); v.append((x_ + (mid - x_) * .22 * t_ + .012 * t_ * math.sin(j * .9 + seed), yy, z_)); g_ = dark * (.011 + .007 * r.uniform() + .012 * t_ * t_); c.append((g_ * 1.06, g_ * .98, g_ * .92))
    m_ = nz + 1; fs = []
    for i in range(nx):
        for j in range(nz):
            t_ = (j + .5) / nz; edge = i in (0, nx - 1)
            if t_ > .45 and r.uniform() < (.30 if edge else .10) * (t_ + .2): continue   # torn away
            q_ = (i * m_ + j, i * m_ + j + 1, (i + 1) * m_ + j + 1, (i + 1) * m_ + j); q_ = q_ if cast > 0 else q_[::-1]
            fs += [q_[:3]] if j == nz - 1 and r.uniform() < .5 else [q_]
    used = sorted({k_ for q_ in fs for k_ in q_}); ix = {k_: n_ for n_, k_ in enumerate(used)}; return make(name, [v[k_] for k_ in used], [tuple(ix[k_] for k_ in q_) for q_ in fs], [c[k_] for k_ in used], 1)
ztop = lambda x_: 1.018
for i, (x0, x1, e, nx, nz, off) in enumerate([(-.105, -.035, [(-.105, .84), (-.06, .72), (-.035, .79)], 6, 8, .015), (-.050, .032, [(-.050, .70), (-.01, .585), (.032, .69)], 6, 9, .013), (.016, .082, [(.016, .77), (.05, .67), (.082, .75)], 5, 8, .018), (.066, .112, [(.066, .88), (.09, .80), (.112, .87)], 4, 6, .010)]): cloth(f'back{i}', x0, x1, ztop, e, 1, nx, nz, off, .012, 2 + i, dark=.75 + .2 * (i % 2))
for i, (x0, x1, e, nx, nz, off) in enumerate([(-.054, -.002, [(-.054, .75), (-.03, .65), (-.002, .73)], 4, 6, .003), (-.018, .044, [(-.018, .69), (.012, .575), (.044, .71)], 5, 7, .006)]): cloth(f'front{i}', x0, x1, lambda x_: .905, e, -1, nx, nz, off, .009, 7 + i, dark=.9, tuck=.016)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=out)
