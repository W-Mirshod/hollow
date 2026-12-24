# blender -b --factory-startup -P far_f.py -- <weighted rig.blend> <out.blend> '{"part":triangles}' : centres the rigged Follower over its feet
# and adds its far mesh: cut part by part (the face keeps its share), its own unwrap with a large head, its own bake from the near mesh.
import bpy, sys, os, json, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); A = os.environ['AI']; sys.path[:0] = [HERE, A, os.path.dirname(A)]; import decim, regions, hollow_rig as R; from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1 :]; T = {int(k): v for k, v in json.loads(a[2]).items()}; SC = {'1': 1.9, '2': 3.0, '3': 1.4, '4': 1.1}; size = 1024; key = 'follower'
bpy.ops.wm.open_mainfile(filepath=a[0]); S = bpy.context.scene; S.render.fps = R.FPS; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = max([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: len(o.data.vertices)); R.flatten(arm, [m], []); p = R.head_of(arm, 'pelvis')
for o in (arm, m): o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
R.select_only([arm, m]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m.name = m.data.name = key; m.data.validate(); regions.J['headbox'][1] -= p.y
c = m.copy(); c.data = m.data.copy(); c.name = c.data.name = key + '_lod'; S.collection.objects.link(c); c.modifiers.clear(); c.parent = None; me = c.data
W0 = np.zeros((len(m.data.vertices), len(m.vertex_groups)), np.float32)
for v in m.data.vertices:
    for g in v.groups: W0[v.index, g.group] = g.weight
R.select_only([c]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0006); bpy.ops.object.mode_set(mode='OBJECT')
decim.cut(c, T, grow=1); me.validate(); P = decim.coords(c); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3)
# weights from the nearest skin of the near mesh
from mathutils.bvhtree import BVHTree; V0 = decim.coords(m); F0 = [tuple(q.vertices) for q in m.data.polygons]; tree = BVHTree.FromPolygons([tuple(v) for v in V0], F0); names = [g.name for g in m.vertex_groups]; c.vertex_groups.clear(); G = [c.vertex_groups.new(name=x) for x in names]
for i, v in enumerate(P):
    hit = tree.find_nearest(tuple(v)); f = F0[hit[2]]; q = np.array(hit[0]); t = V0[list(f)]; M = np.linalg.lstsq(np.vstack([t.T, np.ones(3)]), np.append(q, 1), rcond=None)[0].clip(0, 1); w = (W0[list(f)] * (M / max(M.sum(), 1e-6))[:, None]).sum(0); k = np.argsort(-w)[:4]; w4 = np.where(w[k] < .02, 0, w[k]); w4 /= w4.sum()
    for j, x in zip(k, w4):
        if x > 0: G[j].add([i], float(x), 'REPLACE')
fp = regions.part(P[F].mean(1)); Q, I, n = [], np.zeros_like(F), 0
for k in np.unique(fp): u, i = np.unique(F[fp == k], return_inverse=True); I[fp == k] = i.reshape(-1, 3) + n; Q.append(P[u] * SC.get(str(k), 1.)); n += len(u)
t = a[1] + '.uv'; np.savez(t + '.npz', P=np.concatenate(Q).astype(np.float32), F=I); r = subprocess.run(['python3', '-I', A + '/unwrap.py', t + '.npz', t + '.npy', str(size), '4', '40'], capture_output=True, text=True); print('UV', r.stdout[-120:], r.stderr[-300:])
for l in list(me.uv_layers): me.uv_layers.remove(l)
me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
if me.has_custom_normals: R.select_only([c]); bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.set_sharp_from_angle(angle=np.radians(62)); old = me.materials[0]; mat = old.copy(); mat.name = key + '_lod'; me.materials[0] = mat; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.use_clear = False; b.margin = 0
for x in [x for x in nt.nodes if x.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(x)
R.select_only([m, c]); bpy.context.view_layer.objects.active = c; tex = {}
# only texels a ray covered whole count: half covered ones are half black, and draw dark lines along the seams
def bake(kind, what, colour, **k):
    got = None; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t
    for out, reach in ((.010, .025), (.025, .06), (.05, .2)):
        im = bpy.data.images.new(f'{key}_lod_{kind}', size, size, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach; bpy.ops.object.bake(type=what, **k)
        px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4); got = px if got is None else np.where(got[..., 3:] > .98, got, px)
    for _ in range(24):   # patches spread outwards, so small copies of the texture do not pick up the gaps
        hole = got[..., 3] < .98; w = np.zeros((size, size, 1), np.float32); s = np.zeros((size, size, 4), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); z = (q[..., 3:] > .98).astype(np.float32); s += q * z; w += z
        fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
    if kind == 'nrm': q = got[..., :3] * 2 - 1; d = np.linalg.norm(q[..., :2], axis=-1); q[..., :2] *= np.minimum(1, .88 / np.maximum(d, 1e-6))[..., None]; q[..., 2] = np.sqrt(np.maximum(0, 1 - (q[..., :2] ** 2).sum(-1))); got[..., :3] = q * .5 + .5
    got[got[..., 3] < .98] = (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1)
    im = bpy.data.images.new(f'{key}_lod_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel()); im.scale(size // 2, size // 2); im.pack(); t.image = im; tex[kind] = t
bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False); n = old.node_tree; p = n.nodes['Principled BSDF']; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'); e = n.nodes.new('ShaderNodeEmission'); n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n.links.new(e.outputs[0], o.inputs['Surface']); bake('col', 'EMIT', True); n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = arm; print('FAR near', R.tris([m]), 'far', R.tris([c]), 'bones', len(arm.data.bones)); bpy.ops.wm.save_as_mainfile(filepath=a[1])
