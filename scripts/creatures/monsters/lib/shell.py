# blender -b --factory-startup -P shell.py -- full.glb out.blend height tris regions.json : a far (phone) mesh for a body made of many loose, overlapping parts.
# 1 distance to the surface on a grid  2 fill from outside, not through cracks narrower than "close"  3 one closed skin round that  4 thinned region by region ("share")
# regions.json: {"voxel": grid step, "close": widest crack that is closed, "share": [[|x|0, |x|1, y0, y1, z0, z1, triangles], ...]} in metres at `height`; the rest of the body gets what is left.
# optional: "open": thinner flakes than this go, "apart": {"part of an object's name": triangles} keeps an object (a blade: thinner than the grid) out of the skin and thins it by itself
import bpy, bmesh, json, sys, subprocess, os, numpy as np, openvdb as vdb; from mathutils import Matrix; from mathutils.bvhtree import BVHTree
src, out, H, T, REG = sys.argv[sys.argv.index('--') + 1 :]; REG = json.load(open(REG)); H, T = float(H), int(T); h = REG['voxel']; rc = REG['close']; import time; t0 = time.time(); tm = lambda: f'{time.time() - t0:.0f} s'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; hi = [o for o in S.objects if o.type == 'MESH']
for o in hi: o.select_set(True)
bpy.context.view_layer.objects.active = hi[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
def pts(o): v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)
def tri(o): o.data.calc_loop_triangles(); f = np.empty(len(o.data.loop_triangles) * 3, np.int32); o.data.loop_triangles.foreach_get('vertices', f); return f.reshape(-1, 3)
v = pts(max(hi, key=lambda o: len(o.data.vertices))); lo, hh = v.min(0), v.max(0); k = H / (hh[2] - lo[2]); f = v[v[:, 2] < lo[2] + .1 * (hh[2] - lo[2])]; cx = (f[:, 0].min() + f[:, 0].max()) / 2   # placed as lowpoly.py does
M = Matrix.Scale(k, 4) @ Matrix.Translation((-cx, 0, -lo[2])); P, F, n = [], [], 0; AP = REG.get('apart', {}); apart = [(o, k_) for o in hi for t_, k_ in AP.items() if t_ in o.name]; T -= sum(k_ for _, k_ in apart)
for o in hi: o.data.transform(M)
for o in hi:
    if o in [q[0] for q in apart]: continue
    p, t = pts(o), tri(o); P.append(p); F.append(t + n); n += len(p)
P, F = np.concatenate(P), np.concatenate(F); band = int(np.ceil(rc / h)) + 3
g = vdb.FloatGrid.createLevelSetFromPolygons(P.astype(np.float64), triangles=F.astype(np.uint32), transform=vdb.createLinearTransform(h), halfWidth=float(band))
a, b = g.evalActiveVoxelBoundingBox(); a = np.array(a) - 3; N = np.array(b) + 3 - a + 1; D = np.full(N, band * h, np.float32); g.copyToArray(D, ijk=tuple(int(x) for x in a)); D = np.abs(D); print('SHELL grid', N, tm(), flush=True)
def grow(seed, free):   # flood fill, sweeping along whole rows at a time
    m = seed & free
    while True:
        c = int(m.sum())
        for ax in range(3):
            f, q = np.moveaxis(free, ax, 0), np.moveaxis(m, ax, 0)
            for i in range(1, len(f)): q[i] |= q[i - 1] & f[i]
            for i in range(len(f) - 2, -1, -1): q[i] |= q[i + 1] & f[i]
        if int(m.sum()) == c: return m
free = D > rc; seed = np.zeros(N, bool); seed[0], seed[-1], seed[:, 0], seed[:, -1], seed[:, :, 0], seed[:, :, -1] = (free[0], free[-1], free[:, 0], free[:, -1], free[:, :, 0], free[:, :, -1]); far = grow(seed, free)
def ball(m, r):   # every cell within r of m
    R = int(np.ceil(r / h)); o = np.zeros_like(m); edge = np.argwhere(m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1) & np.roll(m, 1, 2) & np.roll(m, -1, 2))); o |= m
    for i in range(-R, R + 1):
        for j in range(-R, R + 1):
            for l in range(-R, R + 1):
                if 0 < i * i + j * j + l * l <= (r / h) ** 2: q = np.clip(edge + (i, j, l), 0, np.array(m.shape) - 1); o[q[:, 0], q[:, 1], q[:, 2]] = True
    return o
print('SHELL filled', tm(), flush=True); outside = ball(far, rc) & (D > h * .35)
if REG.get('open'): solid = ball(ball(~outside, 0) & ~ball(outside, REG['open']), REG['open'] + .5 * h); print('SHELL flakes gone', int((~outside & ~solid).sum()), tm(), flush=True); outside |= ~solid
thick = REG.get('thick', h * .6); sd = np.where(outside, np.minimum(D, 3 * h) - thick, -np.minimum(D, 3 * h) - thick).astype(np.float32)
for ax in range(3): sd = (np.roll(sd, 1, ax) + 2 * sd + np.roll(sd, -1, ax)) / 4
print('SHELL outside', tm(), flush=True); g2 = vdb.FloatGrid(float(3 * h)); g2.copyFromArray(sd, ijk=tuple(int(x) for x in a)); g2.transform = vdb.createLinearTransform(h); V, Q = g2.convertToQuads(isovalue=0.0)
Q = Q[:, ::-1]; me = bpy.data.meshes.new('body'); me.from_pydata(V.tolist(), [], Q.tolist()); me.validate(); L = bpy.data.objects.new('body', me); S.collection.objects.link(L)
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); seen, parts = set(), []
for v0 in bm.verts:
    if v0 in seen: continue
    st, comp = [v0], []; seen.add(v0)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    parts.append(comp)
parts.sort(key=len); big = len(parts[-1]); drop = [q for c in parts if len(c) < .01 * big for q in c]; bmesh.ops.delete(bm, geom=drop, context='VERTS'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); vol = bm.calc_volume(signed=True)
if vol < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); print('SHELL', tm(), 'parts', len(parts), 'kept', sum(len(c) >= .01 * big for c in parts), 'triangles', len(me.polygons), 'handles', 1 - (len(me.vertices) - len(me.edges) + len(me.polygons)) / 2)
print(end='', flush=True)
# back onto the real surface, where it is near
tree = BVHTree.FromPolygons(P.tolist(), F.tolist()); me.update()
NV, CO = [q.normal.copy() for q in me.vertices], [q.co.copy() for q in me.vertices]   # (read first: every write makes Blender work out all normals again)
for i, q in enumerate(CO):
    c, nn, _, d = tree.find_nearest(q, 2.5 * h)
    if c is not None and abs(nn.dot(NV[i])) > .3: CO[i] = c
me.vertices.foreach_set('co', np.array([tuple(c) for c in CO], np.float32).ravel()); me.update()
for _ in range(2): bpy.context.view_layer.objects.active = L; m = L.modifiers.new('s', 'SMOOTH'); m.factor = .25; m.iterations = 1; bpy.ops.object.modifier_apply(modifier='s')
def dec(n, vg=None):
    m = L.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(L.data.polygons); m.use_collapse_triangulate = True
    if vg: m.vertex_group = vg; m.vertex_group_factor = 1000.0; m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')
print('SHELL snapped', tm(), flush=True); bpy.ops.object.select_all(action='DESELECT'); L.select_set(True); bpy.context.view_layer.objects.active = L; SH = REG['share']; dec(REG.get('first', 90000))
def region(c): return next((i for i, b in enumerate(SH) if b[0] <= abs(c[0]) < b[1] and b[2] < c[1] < b[3] and b[4] < c[2] < b[5]), len(SH))
goal = [b[6] for b in SH]; goal.append(T - sum(goal))
for turn in range(3):   # a region stops at a neighbour that is still dense, so they take turns
    for i in sorted(range(len(goal)), key=lambda i: -goal[i]):
        now = [region(q.center) for q in L.data.polygons].count(i); g_ = goal[i] * (2.2, 1.25, 1)[turn]
        if now > g_:
            L.vertex_groups.clear(); g = L.vertex_groups.new(name='keep'); g.add([q.index for q in L.data.vertices if region(q.co) != i], 1.0, 'REPLACE'); dec(len(L.data.polygons) - (now - g_), 'keep')
c_ = [region(q.center) for q in L.data.polygons]; print('SHELL regions', [(goal[i], c_.count(i)) for i in range(len(goal))])
L.vertex_groups.clear(); print('SHELL', len(L.data.polygons), 'triangles', tm())
if len(L.data.polygons) > T * 1.01: dec(T)
bm = bmesh.new(); bm.from_mesh(L.data)   # triangles that folded over when their neighbours went: iron them out
for r_ in range(12):
    bm.normal_update(); bad = [f for f in bm.faces if any(f.normal.dot(e.link_faces[0].normal if e.link_faces[0] is not f else e.link_faces[-1].normal) < -.5 for e in f.edges) or f.calc_area() < 1e-8]; vs = list({v for f in bad for v in f.verts})
    if not bad: break
    if r_ == 0: print('SHELL folded', len(bad))
    bmesh.ops.smooth_vert(bm, verts=vs, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
print('SHELL still folded', len(bad)); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(L.data); bm.free()
body_ = L
for o, k_ in apart:
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(o.data); b.free(); bpy.context.view_layer.objects.active = L = o; dec(k_); print('SHELL apart', o.name, len(o.data.polygons)); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); body_.select_set(True); bpy.context.view_layer.objects.active = body_; hi.remove(o); bpy.ops.object.join()
L = body_; me = L.data; P = pts(L); F = tri(L); np.savez(out + '.npz', P=P, F=F); print('SHELL', len(F), 'triangles', len(P), 'points')
for o in hi: bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=out)
