# blender -b --factory-startup -P graft.py -- body_full.glb head_full.glb|.blend place.json out.blend
# Puts a head made from its own close-up picture onto the body made from the whole picture. Both pictures are the same one, so the
# place is known. place.json: {"k": size, "x":, "z": offset, "y": depth offset or null (matched at the neck), "cut": neck height z, "overlap": m,
#   "r": how far from the head's axis the body is cut away, "axis": [x, y], "drop": [boxes cut from the body], "extra": {"name": "file.blend"} more parts}  in the body's generator units (1 = the picture's square).
import bpy, bmesh, sys, os, json, numpy as np
from mathutils import Matrix
b_, h_, p_, out = sys.argv[sys.argv.index('--') + 1:]; C = json.load(open(p_)); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def load(f, n='head'):
    old = set(S.objects)
    if f.endswith('.blend'):
        with bpy.data.libraries.load(os.path.abspath(f)) as (src, dst): dst.objects = [n]
        S.collection.objects.link(dst.objects[0])
    else: bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in S.objects if o not in old]; bpy.ops.object.select_all(action='DESELECT'); ms = [o for o in new if o.type == 'MESH']; [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); [bpy.data.objects.remove(o, do_unlink=True) for o in new if o not in ms]
    if len(ms) > 1: bpy.ops.object.join()
    return bpy.context.view_layer.objects.active
def pts(me): v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); return v.reshape(-1, 3)
B = load(b_); H = load(h_); B.name = 'body'; H.name = 'head'; H.data.transform(Matrix.Translation((C['x'], 0, C['z'])) @ Matrix.Scale(C['k'], 4)); cut, ov = C['cut'], C.get('overlap', .01); b, h = pts(B.data), pts(H.data); ax = C.get('axis', [C['x'], 0])
if C.get('y') is None:   # the two necks' middles meet
    s = lambda q: q[(abs(q[:, 2] - cut) < ov) & (abs(q[:, 0] - ax[0]) < C['r'] * .6)][:, 1]; y = (s(b).min() + s(b).max()) / 2 - (s(h).min() + s(h).max()) / 2; print('NECK body', s(b).min(), s(b).max(), 'head', s(h).min(), s(h).max())
else: y = C['y']
H.data.transform(Matrix.Translation((0, y, 0))); print('Y', y)
def trim(o, kill):
    m = bmesh.new(); m.from_mesh(o.data); bmesh.ops.delete(m, geom=[v for v in m.verts if kill(v.co)], context='VERTS'); m.to_mesh(o.data); m.free(); print(o.name, len(o.data.polygons))
if C.get('tuck'):   # the end of the head's neck bends back and narrows, so that it goes into the body's neck: [height it starts at, shift back, narrowing]
    top, back, slim = C['tuck']; h = pts(H.data); f = np.clip((top - h[:, 2]) / (top - cut + C.get('down', ov)), 0, 1); f = f * f * (3 - 2 * f); m = h[:, 2] < cut + .01; cy = h[m, 1].mean(); h[:, 0] = ax[0] + (h[:, 0] - ax[0]) * (1 - slim * f); h[:, 1] = cy + (h[:, 1] - cy) * (1 - slim * f) + back * f; H.data.vertices.foreach_set('co', h.astype(np.float32).ravel()); H.data.update()
trim(B, lambda c: c.z > cut + C.get('up', ov) and (c.x - ax[0]) ** 2 + (c.y - C.get('yc', 0)) ** 2 * C.get('ysq', 1) < C['r'] ** 2); trim(H, lambda c: c.z < cut - C.get('down', ov))
for x0, x1, y0, y1, z0, z1 in C.get('drop', []): trim(B, lambda c: x0 < c.x < x1 and y0 < c.y < y1 and z0 < c.z < z1)
for n, f in C.get('extra', {}).items(): o = load(f, n); o.name = n; print(n, len(o.data.polygons))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
