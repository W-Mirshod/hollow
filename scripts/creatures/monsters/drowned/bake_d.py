# blender -b low.blend -P bake_d.py -- out.blend size : bake.py in three reaches (short first: teeth, fingers and hair stand close together) : colour, normal, roughness from the full model (kept in the file as hi_*) onto the light mesh
import bpy, sys, numpy as np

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
b.margin = 0
b.use_clear = False
bpy.ops.object.select_all(action='DESELECT')
[o.select_set(True) for o in hi + [L]]
bpy.context.view_layer.objects.active = L


# the loose pieces (teeth, weed, hair, rags) and the body are baked apart, or each would leave its shadow on the other
RG = np.empty(len(L.data.vertices), np.int32); L.data.attributes['region'].data.foreach_get('value', RG); import bmesh
def part(name, on):
    o = L.copy(); o.data = L.data.copy(); o.name = name; S.collection.objects.link(o); q = bmesh.new(); q.from_mesh(o.data); la = q.verts.layers.int['region']; bmesh.ops.delete(q, geom=[f for f in q.faces if (f.verts[0][la] >= 10) != on], context='FACES'); q.to_mesh(o.data); q.free(); return o
SETS = ((part('low_body', False), [o for o in hi if 'bits' not in o.name]), (part('low_bits', True), [o for o in hi if 'bits' in o.name])); L.hide_render = True
def node(n, col, **bk):
    t = nt.nodes.new('ShaderNodeTexImage'); got = None
    for x in nt.nodes: x.select = x == t
    nt.nodes.active = t
    for out_, reach in ((.004, .010), (.010, .028), (.03, .08)):
        im = bpy.data.images.new(n + '_', T, T, alpha=True, float_buffer=not col); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; b.cage_extrusion = out_; b.max_ray_distance = reach
        for lowp, his in SETS: bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in his + [lowp]]; bpy.context.view_layer.objects.active = lowp; bpy.ops.object.bake(**bk)
        q = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(T, T, 4)
        if bk['type'] == 'NORMAL': q[..., 3] *= q[..., 2] > .53
        print('PASS', n, out_, 'texels', int((q[..., 3] > .5).sum())); got = q if got is None else np.where(got[..., 3:] > .5, got, q); bpy.data.images.remove(im)
    for _ in range(12):   # each patch's edge outwards
        hole = got[..., 3] < .5; w = np.zeros((T, T, 1), np.float32); s = np.zeros((T, T, 4), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
        f = hole & (w[..., 0] > 0); got[f] = (s / np.maximum(w, 1))[f]; got[f, 3] = 1
    got[got[..., 3] < .5] = (.5, .5, 1, 1) if n == 'nrm' else (.2, .2, .2, 1) if col else (.7, .7, .7, 1); got[..., 3] = 1
    im = bpy.data.images.new(n, T, T, alpha=False); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; im.pixels.foreach_set(got.ravel()); t.image = im; return t, im


tn, ni = node('nrm', False, type='NORMAL', normal_space='TANGENT')
tr, ri = node('rough', False, type='ROUGHNESS')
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
tc, ci = node('col', True, type='EMIT')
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
L.hide_render = False
for o in hi + [q[0] for q in SETS]:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=out)
bpy.ops.export_scene.gltf(filepath=out.replace('.blend', '.glb'), export_image_format='JPEG', export_jpeg_quality=95)
