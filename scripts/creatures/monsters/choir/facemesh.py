# blender -b --factory-startup -P facemesh.py -- raw.glb mapsdir cut.png out.blend voxel neck-cap(y0,z0,y1,z1 or none) g0 g1 g2 g3 : the generator's fast setting gives a shape with no colour.
# Keeps the one big piece and paints it a colour a vertex (facetex.py, from the picture; the shape is so fine that this is sharper than a texture).
import bpy, bmesh, sys, os, subprocess, numpy as np
src, W, cut, out, vox, cap, *g = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; o = next(x for x in S.objects if x.type == 'MESH')
bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); me = o.data; b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6); b.to_mesh(me); b.free()
def edges(): E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); return E.reshape(-1, 2)
E = edges(); lab = np.arange(len(me.vertices))
while True:   # connected pieces
    m = np.minimum(lab[E[:, 0]], lab[E[:, 1]]); new = lab.copy(); np.minimum.at(new, E[:, 0], m); np.minimum.at(new, E[:, 1], m); new = new[new]
    if (new == lab).all(): break
    lab = new
u, c = np.unique(lab, return_counts=True); big = u[c.argmax()]; b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in np.where(~np.isin(lab, u[c > 60]))[0]], context='VERTS'); b.to_mesh(me); b.free(); print('PIECES', len(u), 'kept', c.max(), 'of', c.sum()); S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; wd = bpy.data.worlds.new('w'); S.world = wd; S.render.bake.target = 'VERTEX_COLORS'
sys.path.insert(0, os.path.expanduser('~/work/tools')); from shell import skin; raw = o; o = skin(raw, float(vox), 1.3, 8, None if cap == 'none' else cap); bpy.data.objects.remove(raw); me = o.data; o.name = 'face'; top = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', top); top = top.reshape(-1, 3); lim = .474 + .15 * (top[:, 1] - .09); over = np.maximum(0, top[:, 2] - lim); top[:, 2] -= over * .93; me.vertices.foreach_set('co', top.ravel()); me.update();   # the generator's box cut the crown off in a jagged rim: pressed flat
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o   # the fast setting leaves tears and random winding: one closed skin instead
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.clear(); m = bpy.data.materials.new('head'); m.use_nodes = True; me.materials.append(m); nt = m.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .6
ca = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; S.cycles.samples = 24; wd.light_settings.distance = .16; bpy.ops.object.bake(type='AO')
v = lambda k, d, q: (lambda a: (q.foreach_get(k, a), a.reshape(-1, d))[1])(np.empty(len(q) * d, np.float32)); P = v('co', 3, me.vertices); N = v('normal', 3, me.vertices); AO = v('color', 4, ca.data)[:, 0]
os.makedirs(W, exist_ok=True); np.savez(W + '/verts.npz', P=P, N=N, E=edges(), AO=AO)
# the camera's own look at it (kit maps.py wants a texture; only depth is needed here)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import math
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.sensor_width = 36; cam.lens = 18 / math.tan(math.radians(15)); cam.clip_start = .01; co.location = (0, -1.8660254, 0); co.rotation_euler = (math.pi / 2, 0, 0)
S.render.resolution_x = S.render.resolution_y = 2048; S.cycles.samples = 1; S.cycles.use_denoising = False; S.cycles.pixel_filter_type = 'BOX'; S.render.film_transparent = True; vl = S.view_layers[0]; vl.use_pass_position = vl.use_pass_diffuse_color = True; S.use_nodes = True; t = S.node_tree; rl = t.nodes.new('CompositorNodeRLayers'); fo = t.nodes.new('CompositorNodeOutputFile'); fo.base_path = W; fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.file_slots.clear()
for k in ('DiffCol', 'Position'): fo.file_slots.new(f'front_{k}_'); t.links.new(rl.outputs[k], fo.inputs[f'front_{k}_'])
S.frame_set(1); bpy.ops.render.render()
for k in ('DiffCol', 'Position'): i = bpy.data.images.load(f'{W}/front_{k}_0001.exr'); a = np.empty(2048 * 2048 * 4, np.float32); i.pixels.foreach_get(a); np.save(f'{W}/front_{k}.npy', a.reshape(2048, 2048, 4)[::-1, :, :3])
S.use_nodes = False; sh = lambda *a: print(subprocess.run(['python3', *a], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}))
sh('-I', os.path.expanduser('~/kit/repo-scripts/ai3d/ov.py'), cut, W); sh(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'facetex.py'), W, *g); col = np.load(W + '/cols.npy'); lin = np.where(col < .04045, col / 12.92, ((col + .055) / 1.055) ** 2.4)
me.color_attributes.remove(ca); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[lin, np.ones(len(lin))].astype(np.float32).ravel()); me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
x = nt.nodes.new('ShaderNodeVertexColor'); x.layer_name = 'Col'; nt.links.new(x.outputs['Color'], bs.inputs['Base Color']); bpy.data.objects.remove(co); o.name = 'face'; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out)); print('OUT', len(me.polygons), len(me.vertices))
