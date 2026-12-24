# blender -b low.blend -P bake.py -- out.blend size : colour, normal, roughness from the full model (kept in the file as hi_*) onto the light mesh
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
# --- the parts parts.py made (throat, tongue, teeth, eyes) are painted from what they are, not from the sculpt behind them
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
loc /= np.linalg.norm(loc, axis=1, keepdims=True) + 1e-6
th = np.arccos(np.clip(-loc[:, 1], -1, 1))
az = np.arctan2(loc[:, 2], loc[:, 0])
eye = pid >= 3
rg = np.random.default_rng(5)
veins = np.zeros(len(th), np.float32)
for i in range(26):  # thin red threads running in from the rim
    a0, w0, f0 = rg.uniform(-np.pi, np.pi), rg.uniform(0.02, 0.05), rg.uniform(3, 9)
    dd = np.angle(np.exp(1j * (az - a0 - 0.12 * np.sin(f0 * th + i))))
    veins = np.maximum(veins, np.exp(-((dd * np.maximum(th, 0.2) / w0) ** 2)) * np.clip((th - rg.uniform(0.45, 0.8)) / 0.3, 0, 1))
st = lambda x, a_, b_: np.clip((x - a_) / (b_ - a_), 0, 1) ** 2 * (3 - 2 * np.clip((x - a_) / (b_ - a_), 0, 1))
mixc = lambda A, B_, k_: A * (1 - k_[:, None]) + np.float32(B_) * k_[:, None]
e_ = np.tile(np.float32([0.60, 0.53, 0.43]), (len(th), 1))
e_ = mixc(e_, [0.34, 0.05, 0.035], np.maximum(veins * 0.8, st(th, 0.95, 1.5)))
e_ = mixc(e_, [0.05, 0.035, 0.03], st(th, 0.43, 0.37) * 0.8)
iris = np.float32([0.46, 0.40, 0.33]) * (0.75 + 0.35 * np.sin(az * 23) * np.sin(az * 9 + 1))[:, None]
k_ = st(th, 0.37, 0.32)[:, None]
e_ = e_ * (1 - k_) + iris * k_
e_ = mixc(e_, [0.75, 0.20, 0.03], st(th, 0.25, 0.17))
e_ = mixc(e_, [0.004, 0.003, 0.003], st(th, 0.165, 0.13))
e_ *= (1 - 0.62 * st(loc[:, 2], 0.10, 0.80) - 0.25 * st(-loc[:, 2], 0.45, 0.95))[:, None]  # the brow's shadow lies on the ball
col[eye] = e_[eye]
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
rr[on, :3] = np.select([pid == 1, pid == 2], [0.32, 0.38], 0.14)[on][:, None]
ri.pixels.foreach_set(rr.ravel())
print('PARTS texels', int(on.sum()), 'eye', int(eye.sum()))
px = np.empty(T * T * 4, np.float32)
ni.pixels.foreach_get(px)
px.reshape(-1, 4)[on, :3] = (0.5, 0.5, 1)
q = px.reshape(-1, 4)
bad = q[:, 2] < 0.55
q[bad, :3] = (0.5, 0.5, 1)
ni.pixels.foreach_set(px)
print('wild normals', bad.mean())
maps = [(ci, 'col'), (ni, 'nrm'), (ri, 'rough')]
if 'ember' in more:  # orange, saturated and bright in the colour map = still burning
    ci.pixels.foreach_get(px)
    c = px.reshape(-1, 4)[:, :3]
    hi_, lo_ = c.max(1), c.min(1)
    sat = (hi_ - lo_) / np.maximum(hi_, 1e-4)
    warm = np.clip((c[:, 0] - c[:, 1]) / np.maximum(c[:, 0] - c[:, 2], 1e-4), 0, 1)  # 0 yellow .. 1 red
    st = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
    k = st(sat, 0.55, 0.8) * st(hi_, 0.30, 0.55) * (1 - st(warm, 0.80, 0.93)) * (c[:, 0] > c[:, 2])
    ei = bpy.data.images.new('glow', T, T, alpha=False)
    e = np.ones((T * T, 4), np.float32)
    k[on] = 0  # teeth and eyes are not embers; but a little fire shows behind the pupils
    e[:, :3] = c * k[:, None]
    e[eye, :3] = np.float32([0.95, 0.36, 0.06]) * ((1 - np.clip(np.abs(th[eye] - 0.18) / 0.07, 0, 1)) * 0.75)[:, None]
    ei.pixels.foreach_set(e.ravel())
    te = nt.nodes.new('ShaderNodeTexImage')
    te.image = ei
    nt.links.new(te.outputs[0], bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value = 1
    maps.append((ei, 'glow'))
    print('EMBER share', float((k > 0.3).mean()))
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
