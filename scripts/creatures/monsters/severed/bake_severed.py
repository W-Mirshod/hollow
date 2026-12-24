# ai3d/bake.py with clean chart borders (gutter.py says why).
# blender -b low.blend -P bake.py -- out.blend size : colour, normal, roughness from the full model (kept in the file as hi_*) onto the light mesh
import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.expanduser('~/work/air'))

out, T = sys.argv[sys.argv.index('--') + 1 :]
T = int(T)
S = bpy.context.scene
S.render.engine = 'CYCLES'
S.cycles.device = 'CPU'
S.cycles.samples = 4
S.render.threads_mode = 'AUTO'
L = bpy.data.objects['body']
hi = [o for o in S.objects if o.name.startswith('hi_')]
nt = L.data.materials[0].node_tree
bs = nt.nodes['Principled BSDF']
b = S.render.bake
b.use_selected_to_active = True
b.cage_extrusion = 0.009
b.max_ray_distance = 0.03
b.margin = 0
b.use_clear = True
bpy.ops.object.select_all(action='DESELECT')
[o.select_set(True) for o in hi + [L]]
bpy.context.view_layer.objects.active = L


def node(n, col):
    im = bpy.data.images.new(n, T, T, alpha=True)
    im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'
    if not col:
        im.generated_color = (0.5, 0.5, 1, 0)
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = im
    for x in nt.nodes:
        x.select = x == t
    nt.nodes.active = t
    return t, im


tn, ni = node('nrm', False)
bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
tr, ri = node('rough', False)
bpy.ops.object.bake(type='ROUGHNESS')
# colour through emission: no lights, no metal guesswork
for m in {s.material for o in hi for s in o.material_slots}:
    n = m.node_tree
    p = [x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'][0]
    e = n.nodes.new('ShaderNodeEmission')
    o = [x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'][0]
    if p.inputs['Base Color'].is_linked:
        n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color'])
    else:
        e.inputs['Color'].default_value = p.inputs['Base Color'].default_value
    n.links.new(e.outputs[0], o.inputs['Surface'])
S.cycles.samples = 8
tc, ci = node('col', True)
bpy.ops.object.bake(type='EMIT')
from gutter import cover, clean as grow
u = np.empty(len(L.data.loops) * 2, np.float32)
L.data.uv_layers[0].data.foreach_get('uv', u)
MASK = cover(u.reshape(-1, 3, 2), T)
print('charts cover', MASK.mean().round(3))


def clean(im, empty):
    a = np.empty(T * T * 4, np.float32)
    im.pixels.foreach_get(a)
    im.pixels.foreach_set(grow(a.reshape(T, T, 4), MASK, empty).ravel())
    im.update()


clean(ni, (0.5, 0.5, 1, 1))
clean(ri, (0.6, 0.6, 0.6, 1))
clean(ci, (0.2, 0.15, 0.14, 1))
px = np.empty(T * T * 4, np.float32)
ni.pixels.foreach_get(px)
q = px.reshape(-1, 4)
bad = q[:, 2] < 0.55
q[bad, :3] = (0.5, 0.5, 1)
ni.pixels.foreach_set(px)
print('wild normals', bad.mean())
for i, n in ((ci, 'col'), (ni, 'nrm'), (ri, 'rough')):
    i.filepath_raw = out.replace('.blend', f'_{n}.png')
    i.file_format = 'PNG'
    i.save()
    i.pack()
nt.links.new(tc.outputs[0], bs.inputs['Base Color'])
k = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tn.outputs[0], k.inputs['Color'])
nt.links.new(k.outputs[0], bs.inputs['Normal'])
nt.links.new(tr.outputs[0], bs.inputs['Roughness'])
bs.inputs['Metallic'].default_value = 0
for o in hi:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=out)
bpy.ops.export_scene.gltf(filepath=out.replace('.blend', '.glb'), export_image_format='JPEG', export_jpeg_quality=95)
