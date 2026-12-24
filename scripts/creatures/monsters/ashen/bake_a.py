# blender -b low.blend -P bake_a.py -- out.blend size : colour, normal, roughness from the full model (kept in the file as hi_*) onto the light mesh
import bpy, sys, numpy as np

out, T, *more = sys.argv[sys.argv.index('--') + 1 :]  # a third argument, 'ember', also writes an emissive map of the glowing cracks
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
b.margin = 10
b.use_clear = True
bpy.ops.object.select_all(action='DESELECT')
[o.select_set(True) for o in hi + [L]]
bpy.context.view_layer.objects.active = L


def node(n, col):
    im = bpy.data.images.new(n, T, T, alpha=False)
    im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'
    if not col:
        im.generated_color = (0.5, 0.5, 1, 1)
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = im
    for x in nt.nodes:
        x.select = x == t
    nt.nodes.active = t
    return t, im




def two(im, **kw):  # a short reach first (ribs, fingers and jaws do not see each other); where it found nothing, a longer one
    global miss
    A = np.empty(T * T * 4, np.float32)
    bpy.ops.object.bake(**kw)
    im.pixels.foreach_get(A)
    A = A.reshape(-1, 4).copy()
    b.cage_extrusion, b.max_ray_distance = 0.024, 0.075
    bpy.ops.object.bake(**kw)
    b.cage_extrusion, b.max_ray_distance = 0.009, 0.03
    B = np.empty(T * T * 4, np.float32)
    im.pixels.foreach_get(B)
    B = B.reshape(-1, 4)
    if miss is None:
        miss = A[:, 0] < 0.02
        print('PARTS missed by the short reach', float(miss.mean()), 'by both', float((miss & (B[:, 0] < 0.02)).mean()))
        g_ = miss.reshape(T, T)  # a little wider, so that no dark rim stays
        for _ in range(2):
            g_ = g_ | np.roll(g_, 1, 0) | np.roll(g_, -1, 0) | np.roll(g_, 1, 1) | np.roll(g_, -1, 1)
        miss = g_.ravel()
    A[miss] = B[miss]
    im.pixels.foreach_set(A.ravel())


miss = None
tr, ri = node('rough', False)
two(ri, type='ROUGHNESS')
tn, ni = node('nrm', False)
two(ni, type='NORMAL', normal_space='TANGENT')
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
two(ci, type='EMIT')
# --- the parts parts.py made (fangs, cord, cloth) are painted from what they are, not from the sculpt behind them
b.use_selected_to_active = False
bpy.ops.object.select_all(action='DESELECT')
L.select_set(True)
S.cycles.samples = 1
at = nt.nodes.new('ShaderNodeAttribute')
em = nt.nodes.new('ShaderNodeEmission')
so = [x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'][0]
nt.links.new(em.outputs[0], so.inputs['Surface'])
par = {}
for nm, sock in (('pid', 'Vector'), ('pcol', 'Color'), ('ploc', 'Vector')):
    at.attribute_name = nm
    va = nt.nodes.new('ShaderNodeVectorMath')
    va.operation = 'MULTIPLY_ADD'
    va.inputs[1].default_value, va.inputs[2].default_value = ((0.1,) * 3, (0, 0, 0)) if nm == 'pid' else ((1,) * 3, (0, 0, 0)) if nm == 'pcol' else ((0.5,) * 3, (0.5,) * 3)
    nt.links.new(at.outputs[sock], va.inputs[0])
    nt.links.new(va.outputs[0], em.inputs['Color'])
    im = bpy.data.images.new('t_' + nm, T, T, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    te = nt.nodes.new('ShaderNodeTexImage')
    te.image = im
    for x in nt.nodes:
        x.select = x == te
    nt.nodes.active = te
    bpy.ops.object.bake(type='EMIT')
    q = np.empty(T * T * 4, np.float32)
    im.pixels.foreach_get(q)
    par[nm] = q.reshape(-1, 4)[:, :3].copy()
    nt.nodes.remove(te)
    nt.nodes.remove(va)
nt.links.new(bs.outputs[0], so.inputs['Surface'])
nt.nodes.remove(at)
nt.nodes.remove(em)
pid = np.rint(par['pid'][:, 0] * 10).astype(int)
col = par['pcol'].copy()
loc = par['ploc'] * 2 - 1
# the cloth: a coarse weave, dirt and ash rubbed into the folds; the cord twisted
rg = np.random.default_rng(5)
Lo = rg.random((64, 64, 64)).astype(np.float32)


def noise(p, f):
    q_ = p * f
    i0 = np.floor(q_).astype(int)
    t_ = q_ - i0
    t_ = t_ * t_ * (3 - 2 * t_)
    s_ = 0
    for a_ in (0, 1):
        for b_ in (0, 1):
            for c_ in (0, 1):
                s_ = s_ + Lo[(i0[:, 0] + a_) % 64, (i0[:, 1] + b_) % 64, (i0[:, 2] + c_) % 64] * np.abs(1 - a_ - t_[:, 0]) * np.abs(1 - b_ - t_[:, 1]) * np.abs(1 - c_ - t_[:, 2])
    return s_


rag = pid == 1
if rag.any():
    l_ = loc[rag]
    n_ = noise(l_, 14) * 0.6 + noise(l_, 47) * 0.4
    th_ = noise(l_ * np.float32([1, 1, 0.12]), 330)  # long threads
    cr_ = noise(l_ * np.float32([0.15, 0.15, 1]), 330)
    g_ = (0.45 + 1.1 * n_) * (0.62 + 0.40 * th_ + 0.36 * cr_)
    ash = np.clip((noise(l_, 23) * 0.5 + noise(l_, 90) * 0.5 - 0.50) / 0.35, 0, 1) * 0.38
    col[rag] = col[rag] * g_[:, None] * (1 - ash[:, None]) + np.float32([0.105, 0.098, 0.090]) * ash[:, None]
tee = pid == 2
if tee.any():
    l_ = loc[tee]
    col[tee] = col[tee] * (0.72 + 0.5 * noise(l_, 420) * noise(l_ * np.float32([1, 1, 0.2]), 900) + 0.12)[:, None]
srgb = lambda c: np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - 0.055)
on = pid > 0
q = np.empty(T * T * 4, np.float32)
ci.pixels.foreach_get(q)
q = q.reshape(-1, 4)
q[on, :3] = srgb(col[on])
ci.pixels.foreach_set(q.ravel())
rr = np.empty(T * T * 4, np.float32)
ri.pixels.foreach_get(rr)
rr = rr.reshape(-1, 4)
rr[on, :3] = np.where(pid == 1, 0.95, 0.40)[on][:, None]
ri.pixels.foreach_set(rr.ravel())
print('PARTS texels', int(on.sum()), 'cloth', int(rag.sum()))
px = np.empty(T * T * 4, np.float32)
ni.pixels.foreach_get(px)
px.reshape(-1, 4)[on, :3] = (0.5, 0.5, 1)
q = px.reshape(-1, 4)
bad = q[:, 2] < 0.55
q[bad, :3] = (0.5, 0.5, 1)
ni.pixels.foreach_set(px)
print('wild normals', bad.mean())
maps = [(ci, 'col'), (ni, 'nrm'), (ri, 'rough')]
for i, n in maps:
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
