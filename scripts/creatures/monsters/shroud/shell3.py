# blender -b --factory-startup -P shell3.py -- hi.blend field.npz out.blend : the skin as a mesh, drawn back onto the full model where that lies within 4 mm
import bpy, sys, numpy as np, openvdb; from mathutils import Vector; from mathutils.bvhtree import BVHTree
hi, fl, out = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=hi); d = np.load(fl); g = openvdb.FloatGrid(-4.0); g.copyFromArray(d['S'].astype(np.float64)); p, q = g.convertToQuads(isovalue=0.0); p = p * d['h'] + d['lo'] + d['h'] / 2
o = next(x for x in bpy.data.objects if x.name.startswith('hi_')); t = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [tuple(f.vertices) for f in o.data.polygons]); n = 0
for i in range(len(p)):
    c, nm, _, r = t.find_nearest(Vector(p[i]), .004)
    if c is not None: p[i] = c; n += 1
me = bpy.data.meshes.new('skin'); me.from_pydata(p.tolist(), [], q.tolist()); s = bpy.data.objects.new('skin', me); bpy.context.scene.collection.objects.link(s); me.validate(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); bpy.ops.object.select_all(action='DESELECT'); s.select_set(True); bpy.context.view_layer.objects.active = s; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); print('SKIN', len(p), len(q), 'drawn back', n); bpy.ops.wm.save_as_mainfile(filepath=out)
