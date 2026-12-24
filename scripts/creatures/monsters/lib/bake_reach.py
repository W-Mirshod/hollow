# blender -b low.blend -P bake_reach.py -- out.blend size [scale] : ai3d/bake.py with three reaches (times scale): where the short ray finds nothing
# (the middle of a large triangle on a round belly lies deeper than that), a longer one fills in. Without it such spots come out as pale discs.
import bpy, sys, numpy as np

out, T, *K = sys.argv[sys.argv.index('--') + 1 :]
T = int(T)
K = float(K[0]) if K else 1.0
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
b.margin = 0
b.use_clear = False  # clearing makes every texel opaque, and a miss could not be told from a hit
bpy.ops.object.select_all(action='DESELECT')
[o.select_set(True) for o in hi + [L]]
bpy.context.view_layer.objects.active = L


def node(n, col):
    im = bpy.data.images.new(n, T, T, alpha=True)
    im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'
    im.generated_color = (0, 0, 0, 0)
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = im
    for x in nt.nodes:
        x.select = x == t
    nt.nodes.active = t
    return t, im


def bake(im, **k):
    got = None
    for cage, reach in ((0.009, 0.03), (0.024, 0.06), (0.05, 0.12)):
        b.cage_extrusion, b.max_ray_distance = cage * K, reach * K
        im.pixels.foreach_set(np.zeros(T * T * 4, np.float32))
        im.update()
        bpy.ops.object.bake(**k)
        px = np.empty(T * T * 4, np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(T, T, 4)
        if got is None:
            got = px
        else:
            m = (got[..., 3] < 0.5) & (px[..., 3] > 0.5)
            print('[bake]', im.name, 'reach', reach * K, 'adds', round(float(m.mean()) * 100, 2), '%')
            got[m] = px[m]
    for _ in range(12):  # spread every patch's edge outwards
        hole = got[..., 3] < 0.5
        w = np.zeros((T, T, 1), np.float32)
        s = np.zeros((T, T, 4), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            q = np.roll(got, d, ax)
            a = (q[..., 3:] > 0.5).astype(np.float32)
            s += q * a
            w += a
        f = hole & (w[..., 0] > 0)
        got[f] = (s / np.maximum(w, 1))[f]
        got[f, 3] = 1
    got[got[..., 3] < 0.5] = (0.5, 0.5, 1, 1) if im.name.startswith('nrm') else (0.06, 0.05, 0.05, 1) if im.name.startswith('col') else (0.7, 0.7, 0.7, 1)
    im.pixels.foreach_set(got.ravel())
    im.update()


tn, ni = node('nrm', False)
bake(ni, type='NORMAL', normal_space='TANGENT')
tr, ri = node('rough', False)
bake(ri, type='ROUGHNESS')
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
bake(ci, type='EMIT')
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
