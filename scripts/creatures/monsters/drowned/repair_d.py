# blender -b --factory-startup -P repair_d.py -- raw.glb repaired.glb : see fair.py, which does the pressing; the texture's layout stays as it is
import bpy, bmesh, os, subprocess, sys, tempfile, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1 :]; HERE = os.path.dirname(os.path.abspath(__file__)); T = tempfile.mkdtemp()
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); m = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = m; m.select_set(True); bpy.ops.object.transform_apply(); me = m.data
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5); b.verts.index_update(); np.savez(T + '/a.npz', P=np.array([v.co for v in b.verts]), F=np.array([[v.index for v in f.verts] for f in b.faces]))
print(subprocess.run(['python3', '-I', HERE + '/fair.py', T + '/a.npz', T + '/b.npz'], capture_output=True, text=True)); P = np.load(T + '/b.npz')['P']
for v, p in zip(b.verts, P): v.co = p
b.to_mesh(me); b.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); print('TRIS', len(me.polygons)); bpy.ops.export_scene.gltf(filepath=out, export_image_format='AUTO', export_tangents=False)
