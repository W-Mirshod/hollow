# blender -b --factory-startup -P low_f.py -- full.glb out.blend height '{"1":900,...}' [head texture scale] : lowpoly.py for the Follower:
# hidden faces dropped, each part cut to its own budget, the head's patches unwrapped at a larger scale. Keeps the full model as hi_*.
import bpy, bmesh, math, os, sys, json, subprocess, numpy as np
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import decim, regions
a = sys.argv[sys.argv.index('--') + 1 :]; src, out, H, T = a[0], a[1], float(a[2]), {int(k): v for k, v in json.loads(a[3]).items()}; SC = json.loads(a[4]) if len(a) > 4 else {'1': 1.7, '2': 2.6, '3': 1.35, '4': 1.1}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; hi = [o for o in S.objects if o.type == 'MESH']
for o in hi: o.select_set(True)
bpy.context.view_layer.objects.active = hi[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
# the generator draws the body as if seen from a little above, so it leans forward: stand it upright first (degrees, TILT)
for o in hi: o.data.transform(Matrix.Rotation(-math.radians(float(os.environ.get('TILT', 0))), 4, 'X'))
v = np.concatenate([decim.coords(o) for o in hi]); lo, hh = v.min(0), v.max(0); k = H / (hh[2] - lo[2]); feet = v[v[:, 2] < lo[2] + .1 * (hh[2] - lo[2])]; cx = (feet[:, 0].min() + feet[:, 0].max()) / 2; print('SCALE', k, 'cx', cx, 'lo', lo[2])
for o in hi: o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-cx, -float(os.environ.get('DEPTH', 0)), -lo[2]))); o.name = 'hi_' + o.name
json.dump({'k': k, 'cx': float(cx), 'lo': float(lo[2])}, open(out + '.json', 'w'))
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
parts = []
for o in hi: c = o.copy(); c.data = o.data.copy(); S.collection.objects.link(c); parts.append(c)
only(parts[0]); [c.select_set(True) for c in parts]
if len(parts) > 1: bpy.ops.object.join()
L = parts[0]; L.name = 'body'; me = L.data; b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5 * H); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free()
def dec(o, n):
    t = len(o.data.polygons)
    if t > n: only(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / t; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
decim.cut(L, {0: 60000, 3: 16000, 4: 12000}, grow=1); print('first cut', len(me.polygons))
# faces no light can reach are never seen: drop them
tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get()); D = np.random.default_rng(1).normal(size=(110, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; dirs = [Vector(d) for d in D]; bad = []
for p in me.polygons:
    c, n = p.center, p.normal; seen = 0
    for d in dirs:
        if d.dot(n) > .08 and tr.ray_cast(c + n * 3e-4, d, 3)[0] is None:
            seen += 1
            if seen >= 2: break
    if seen < 2: bad.append(p.index)
b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bs = set(bad); kill = [b.faces[i] for i in bad if all(f.index in bs for e in b.faces[i].edges for f in e.link_faces)]; bmesh.ops.delete(b, geom=kill, context='FACES')
b.verts.ensure_lookup_table(); seen = set(); crumbs = []; pieces = []
for v0 in b.verts:
    if v0 in seen: continue
    st = [v0]; comp = []; seen.add(v0)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    pieces.append(len(comp))
    if len(comp) < 60: crumbs += comp
bmesh.ops.delete(b, geom=crumbs, context='VERTS'); b.to_mesh(me); b.free(); print('HIDDEN', len(kill), 'crumbs', len(crumbs), 'pieces', sorted(pieces)[-8:], 'left', len(me.polygons))
decim.cut(L, T); b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6 * H); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free()
def unwrap(o, tag, size=2048, pad=5, cost=12.):
    """The head's faces go to the unwrapper enlarged, so its patches get more of the texture."""
    me = o.data; P = decim.coords(o); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); fp = regions.part(P[F].mean(1)); Q, G = [], np.zeros_like(F); n = 0
    for k in np.unique(fp):
        u, i = np.unique(F[fp == k], return_inverse=True); G[fp == k] = i.reshape(-1, 3) + n; Q.append(P[u] * float(SC.get(str(k), 1.))); n += len(u)
    np.savez(tag + '.npz', P=np.concatenate(Q).astype(np.float32), F=G); r = subprocess.run(['python3', '-I', os.environ['AI'] + '/unwrap.py', tag + '.npz', tag + '.npy', str(size), str(pad), str(cost)], capture_output=True, text=True); print(r.stdout[-200:], r.stderr[-400:])
    for l in list(me.uv_layers): me.uv_layers.remove(l)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(tag + '.npy').astype(np.float32).ravel())
if __name__ == '__main__' or True:
    unwrap(L, out); me.materials.clear(); mt = bpy.data.materials.new('skin'); mt.use_nodes = True; me.materials.append(mt); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); only(L)
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    me.set_sharp_from_angle(angle=math.radians(62))   # a normal averaged round a cloth edge points away from its own face and catches the sun behind it
    print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts'); bpy.ops.wm.save_as_mainfile(filepath=out)
