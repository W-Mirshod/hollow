# blender -b --factory-startup -P flylow.py -- regions.json full.glb|.blend out.blend : light mesh of a flyer (ai3d/lowpoly.py for bodies with wings)
# regions.json: {"height": 1.9, "tris": 10000, "x0": 0, "density": .8, "regions": [{"at": [x, z], "r": r | [rx, rz], "keep": 0..1, "density": 2.5, "face": "front|back"}, ...]}
# positions in metres on the finished body, read off the front view. "tris" may be {"body": n, "head": n}, a budget for each mesh in the file.
# keep: how much of the triangle budget that part holds on to; density: how sharp its texture is. Later regions win.
import bpy, bmesh, os, sys, json, subprocess, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
cfgp, src, out = sys.argv[sys.argv.index('--') + 1:]; C = json.load(open(cfgp)); H = float(C['height']); T = C['tris']; HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
if src.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=os.path.abspath(src))
else: bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene; S.render.bake.target = 'IMAGE_TEXTURES'; S.use_nodes = False; hi = [o for o in S.objects if o.type == 'MESH' and not o.name.startswith('shell_')]; shell = {o.name: S.objects.get('shell_' + o.name) for o in hi}   # shell.py's clean skin, where one was made
for s in filter(None, shell.values()): s.name = 'sh'
for o in hi: o.select_set(True)
bpy.context.view_layer.objects.active = hi[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
def pts(me): v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); return v.reshape(-1, 3)
v = np.vstack([pts(o.data) for o in hi]); k = H / (v[:, 2].max() - v[:, 2].min()); M = Matrix.Scale(k, 4) @ Matrix.Translation((-C.get('x0', 0), 0, -v[:, 2].min())); print('SCALE', k, 'z0', v[:, 2].min())
clean = [shell[o.name] for o in hi]
for o, s in zip(hi, clean): o.data.transform(M); o.name = 'hi_' + o.name; s and s.data.transform(M)
def dup(o, n): c = o.copy(); c.data = o.data.copy(); c.name = n; S.collection.objects.link(c); return c
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def weld(o, d):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=d); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); b.to_mesh(o.data); b.free()
def dec(o, n, vg=None):
    only(o); t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if t <= n: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / t; m.use_collapse_triangulate = True
    if vg: m.vertex_group = vg; m.vertex_group_factor = 1.0; m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')
def inside(R, x, z):
    r = R['r'] if isinstance(R['r'], list) else [R['r']] * 2; X = np.abs(x) if R.get('mirror', True) else x; ax = abs(R['at'][0]) if R.get('mirror', True) else R['at'][0]; return ((X - ax) / r[0]) ** 2 + ((z - R['at'][1]) / r[1]) ** 2 < 1
parts = []
for o, s in zip(hi, clean):
    L = s or dup(o, 'body'); weld(L, 2e-5 * H); dec(L, C.get('first', 90000)); parts.append(L)
# faces no light can reach are never seen: drop them; and crumbs
V, FF, off = [], [], 0
for L in parts: q = pts(L.data); V += [tuple(x) for x in q]; FF += [tuple(i + off for i in p.vertices) for p in L.data.polygons]; off += len(q)
tr = BVHTree.FromPolygons(V, FF); rng = np.random.default_rng(1); D = rng.normal(size=(110, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; dirs = [Vector(d) for d in D]
budget = [T[o.name[3:]] for o in hi] if isinstance(T, dict) else [int(T * len(L.data.polygons) / len(FF)) for L in parts]
need = C.get('seen', 5)   # of 110 rays, how many must reach the open for a face to stay
for L, n_ in zip(parts, budget):
    me = L.data; bad = []
    for p in me.polygons:
        c, n = p.center, p.normal; seen = 0
        for d in dirs:
            if d.dot(n) > .08 and tr.ray_cast(c + n * 3e-4, d, 3)[0] is None:
                seen += 1
                if seen >= need: break
        if seen < need: bad.append(p.index)
    b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bs = set(bad); kill = [b.faces[i] for i in bad if all(f.index in bs for e in b.faces[i].edges for f in e.link_faces)]; bmesh.ops.delete(b, geom=kill, context='FACES')
    b.verts.ensure_lookup_table(); seen = set(); crumbs = []
    for v0 in b.verts:
        if v0 in seen: continue
        st = [v0]; comp = []; seen.add(v0)
        while st:
            x = st.pop(); comp.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(comp) < C.get('crumb', 60): crumbs += comp
    bmesh.ops.delete(b, geom=crumbs, context='VERTS'); b.to_mesh(me); b.free(); print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
    vg = L.vertex_groups.new(name='keep'); co = pts(me); w = np.full(len(co), C.get('keep', 0.0))
    for R in C['regions']:
        if 'keep' in R: w[inside(R, co[:, 0], co[:, 2])] = R['keep']
    for i in np.where(w > 0)[0]: vg.add([int(i)], float(w[i]), 'REPLACE')
    dec(L, n_, 'keep'); L.vertex_groups.clear()
if len(parts) > 1: bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in parts]; bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
L = parts[0]; L.name = 'body'; me = L.data; weld(L, 1e-6); b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free()
P = pts(me); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); cen = P[F].mean(1); nr = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); dens = np.full(len(F), float(C.get('density', 1)))
for R in C['regions']:
    if 'density' in R:
        s = inside(R, cen[:, 0], cen[:, 2])
        if R.get('face'): s &= (nr[:, 1] > 0) == (R['face'] == 'back')
        dens[s] = R['density']
np.savez(out + '.npz', P=P, F=F, D=dens); r = subprocess.run(['python3', '-I', HERE + '/unwrap_d.py', out + '.npz', out + '.npy'], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(r.stdout[-300:], r.stderr[-600:])
for l in list(me.uv_layers): me.uv_layers.remove(l)
for c in list(me.color_attributes): me.color_attributes.remove(c)   # the parts' paint is baked; left in, the game would multiply it in
me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(out + '.npy').ravel()); me.materials.clear(); mt = bpy.data.materials.new('skin'); mt.use_nodes = True; me.materials.append(mt); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
if me.has_custom_normals: only(L); bpy.ops.mesh.customdata_custom_splitnormals_clear()
print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts', 'box', P.min(0).round(3), P.max(0).round(3)); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
