# blender -b bound.blend -P assemble.py -- out.blend out.glb [clip,clip] : adds the painted pieces (pieces.py) to both bodies, keys every clip, writes the GLB
import bpy, sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ['AI'], os.path.dirname(os.environ['AI'])]
import hollow_rig as R, pieces, parts, motion_shroud as M
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; S = bpy.context.scene; S.render.fps = 30; S.render.fps_base = 1; arm = next(o for o in S.objects if o.type == 'ARMATURE'); near, far = bpy.data.objects['body'], bpy.data.objects.get('body_far')
def add(o, bag):
    if not bag.f: return
    me = bpy.data.meshes.new('p'); me.from_pydata(bag.v, [], bag.f); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([c for f in bag.t for c in f], np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(o.data.materials[0]); p = bpy.data.objects.new('p', me); S.collection.objects.link(p)
    for g in o.vertex_groups: p.vertex_groups.new(name=g.name)
    for i, w in enumerate(bag.w):
        t = sum(w.values())
        for n, x in w.items():
            if x > 0: p.vertex_groups[n].add([i], x / t, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
P = [Vector(v.co) for v in near.data.vertices]; bvh = BVHTree.FromPolygons(P, [tuple(p.vertices) for p in near.data.polygons]); J = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
for o, lv in ((near, 0), (far, 1)):
    if o is None: continue
    bag = pieces.build(bvh, J, lv); body = R.tris([o]); add(o, bag); by = {t: sum(len(f) - 2 for f, g in zip(bag.f, bag.tag) if g == t) for t in set(bag.tag)}; print('MESH', o.name, 'body', body, 'pieces', by, 'all', R.tris([o]))
near.name = near.data.name = 'shroud'; ms = [near]
if far: far.name = far.data.name = 'shroud_lod'; ms.append(far)
for n in {x.image for x in (far.data.materials[0].node_tree.nodes if far else []) if x.type == 'TEX_IMAGE' and x.image}:   # seen from afar: a quarter of the pixels
    k = 256 if 'rough' in n.name else 512
    if n.size[0] > k: n.scale(k, k); n.pack()
for o in ms:
    mt = o.data.materials[0]; mt.use_backface_culling = False
acts = M.all_clips(arm, set(a[2].split(',')) if len(a) > 2 else None); R.stretch_report(arm, [near], acts, samples=9); R.tag(arm, creature='shroud', height=2.5, speeds={x.name: 0 for x in acts}); h = arm.data.bones['Head']; print('HEAD', tuple(round(x, 4) for x in h.head_local), 'bones', len(arm.data.bones))
for o in list(bpy.data.objects):
    if o not in [arm] + ms: bpy.data.objects.remove(o, do_unlink=True)
arm.name = 'shroud_rig'; bpy.ops.wm.save_as_mainfile(filepath=a[0]); R.export(a[1], arm, ms, acts)
