# blender -b --factory-startup -P shape_apply.py -- <raw.glb> <new V.npy> <out.glb>
import bpy, sys, numpy as np
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0]); o = [o for o in bpy.data.objects if o.type == 'MESH'][0]
if o.data.has_custom_normals: bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.mesh.customdata_custom_splitnormals_clear()
o.data.vertices.foreach_set('co', np.load(a[1]).ravel()); o.data.update(); me = o.data; n = len(me.vertices); C = np.load(a[1]).astype(float); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); fn = np.cross(C[F[:, 1]] - C[F[:, 0]], C[F[:, 2]] - C[F[:, 0]]); w = np.load('w/weld.npy'); N = np.zeros((w.max() + 1, 3)); [np.add.at(N, w[F[:, i]], fn) for i in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices(N[w].astype(np.float32));
bpy.ops.export_scene.gltf(filepath=a[2], export_image_format='AUTO')
