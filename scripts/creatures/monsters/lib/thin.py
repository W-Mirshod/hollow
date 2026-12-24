# blender -b -P thin.py -- full.glb turn.json [t=.012] : lists sheets thinner than t metres seen from both sides (leftover film between fingers, flaps), biggest first
import bpy, sys, json, math, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; T = json.load(open(a[1])); t = float(a[2]) if len(a) > 2 else .012
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0]); o = max([x for x in bpy.data.objects if x.type == 'MESH'], key=lambda x: len(x.data.vertices))
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
M = Matrix.Rotation(math.radians(T['roll']), 4, 'Y') @ Matrix.Rotation(math.radians(T['pitch']), 4, 'X') @ Matrix.Rotation(math.radians(T['yaw']), 4, 'Z'); o.data.transform(M); v = np.array([x.co for x in o.data.vertices]); lo, hi = v.min(0), v.max(0); o.data.transform(Matrix.Scale(T['scale'], 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); b.to_mesh(o.data); b.free()
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 90000 / len(o.data.polygons)); bpy.ops.object.modifier_apply(modifier='d'); me = o.data; tr = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); thin = {}
for f in b.faces:
    h = tr.ray_cast(f.calc_center_median() - f.normal * 1e-4, -f.normal, t)
    if h[0] is not None and h[1].dot(f.normal) < -.6: thin[f.index] = h[3]
rng = np.random.default_rng(1); D = rng.normal(size=(24, 3)); D = [Vector(d / np.linalg.norm(d)) for d in D]
def out(p, n): q = [d for d in D if d.dot(n) > .15]; return sum(tr.ray_cast(p + n * 3e-4, d, 3)[0] is None for d in q) / max(1, len(q))   # the mesh is a hollow shell: an inside wall sees nothing
def film(k):
    f = b.faces[k]; c = f.calc_center_median(); h = tr.ray_cast(c - f.normal * 1e-4, -f.normal, t); return out(c, f.normal) > .2 and out(h[0], h[1]) > .2
thin = {k: v for k, v in thin.items() if film(k)}; seen = set(); C = []
for i in thin:
    if i in seen: continue
    st = [i]; seen.add(i); c = []
    while st:
        k = st.pop(); c.append(k)
        for e in b.faces[k].edges:
            for g in e.link_faces:
                if g.index in thin and g.index not in seen: seen.add(g.index); st.append(g.index)
    C.append((sum(b.faces[k].calc_area() for k in c), c))
for A, c in sorted(C, key=lambda q: -q[0])[:24]: P = np.array([b.faces[k].calc_center_median() for k in c]); print(f'AREA {A * 1e4:6.1f} cm2', P.min(0).round(2), P.max(0).round(2), 'thick', round(float(np.median([thin[k] for k in c])), 4))
