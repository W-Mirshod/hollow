# blender -b baked.blend -P ao.py -- outprefix size : ambient shade of the light mesh as a picture, plus its uv/position tables for tex.py
import bpy, sys, numpy as np
out, T = sys.argv[sys.argv.index('--') + 1:]; T = int(T); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 48; L = bpy.data.objects['body']; me = L.data
S.world = S.world or bpy.data.worlds.new('w'); S.world.light_settings.distance = .22
im = bpy.data.images.new('ao', T, T); im.colorspace_settings.name = 'Non-Color'; nt = me.materials[0].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im
for x in nt.nodes: x.select = x == t
nt.nodes.active = t; bpy.ops.object.select_all(action='DESELECT'); L.select_set(True); bpy.context.view_layer.objects.active = L; S.render.bake.use_selected_to_active = False; S.render.bake.margin = 8
bpy.ops.object.bake(type='AO'); im.filepath_raw = out + '_ao.png'; im.file_format = 'PNG'; im.save()
me.calc_loop_triangles(); tri = np.array([l.loops[:] for l in me.loop_triangles]); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); N = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', N)
np.savez(out + '_uv.npz', uv=uv.reshape(-1, 2)[tri], p=P.reshape(-1, 3)[li[tri]], n=N.reshape(-1, 3)[li[tri]])
