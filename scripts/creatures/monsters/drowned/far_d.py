# blender -b --factory-startup -P far_d.py -- [tris] : the Drowned laid in its crawl, plus its far mesh -> work/drowned_far.blend
# (after the Bellringer's far_r.py: a triangle budget and a texture share for each region, from low_cfg.json: far_budget, far_fine)
import bpy, bmesh, sys, os, json, subprocess, numpy as np; A = os.environ['AI']; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [A, os.path.dirname(A)]; import hollow_rig as R
W = os.environ['HOLLOW_WORK'] + '/'; key = 'drowned'; CFG = json.load(open(HERE + '/low_cfg.json')); REG = ['cloth', 'head', 'hair', 'hands', 'feet', 'torso', 'arms', 'legs']; name, size, BUD = key + '_lod', 1024, 3000
bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); arm = next(x for x in bpy.data.objects if x.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); R.flatten(arm, [m], []); m.name = m.data.name = key; m.data.validate()
# baked standing: in the crawl the thighs lie against the belly and the long reach would take one for the other
Q = np.load(HERE + '/stand.npz')['V']; src = m.copy(); src.data = m.data.copy(); bpy.context.scene.collection.objects.link(src); src.modifiers.clear(); src.parent = None; src.data.vertices.foreach_set('co', Q.astype(np.float32).ravel()); src.data.update()
c = m.copy(); c.data = m.data.copy(); c.name = c.data.name = name; bpy.context.scene.collection.objects.link(c); c.modifiers.clear(); c.parent = None; me = c.data; me.uv_layers.remove(me.uv_layers[0]); R.select_only([c]); bpy.context.view_layer.objects.active = c
at = me.attributes.new('stand', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', Q.astype(np.float32).ravel())
def regs(): a = np.empty(len(me.vertices), np.int32); me.attributes['region'].data.foreach_get('value', a); return a
def faces(r): f = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', f); f = r[f.reshape(-1, 3)]; return np.where(f[:, 0] == f[:, 1], f[:, 0], np.where(f[:, 1] == f[:, 2], f[:, 1], f[:, 0]))
# of the loose locks of hair every other one, the rest can then keep their shape
b = bmesh.new(); b.from_mesh(me); la = b.verts.layers.int['region']; ls = b.verts.layers.float_vector['stand']; seen = set(); locks = []
for v0 in list(b.verts):
    if v0 in seen or v0[la] != 11: continue
    st, cp = [v0], []; seen.add(v0)
    while st:
        x = st.pop(); cp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if max((p_[ls] - q_[ls]).length for p_ in cp for q_ in cp[:2]) > .16: locks.append(cp)
locks.sort(key=lambda c_: sum(v[ls].x for v in c_) / len(c_)); print('FAR locks', len(locks)); bmesh.ops.delete(b, geom=[v for c_ in locks[1::2] for v in c_], context='VERTS'); b.to_mesh(me); b.free()
# decimated standing too (a shape key swap would do the same: the standing places are the ones simplified, the crawl ones come back from the nearest point of the near mesh)
q_ = np.empty(len(me.vertices) * 3, np.float32); me.attributes['stand'].data.foreach_get('vector', q_); me.vertices.foreach_set('co', q_); me.update(); fy = CFG['far_face']
for reg, n1 in CFG['far_budget'].items():
    ks = [REG.index(reg)] if reg in REG else [11, 12, 13] if reg == 'bits' else []; r = regs(); fr = np.isin(faces(r), ks); n = int(fr.sum()); t = len(me.polygons)
    if n <= n1: print('FAR', reg, n, 'kept'); continue
    if reg == 'cloth': b = bmesh.new(); b.from_mesh(me); la = b.verts.layers.int['region']; bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if v[la] == 0], dist=.022); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free(); r = regs(); fr = np.isin(faces(r), ks); n = int(fr.sum()); t = len(me.polygons); P = np.empty(len(me.vertices) * 3, np.float32); w = np.where(np.isin(r, ks), 1.0, 0)
    P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); w = np.where(np.isin(r, ks), 1.0, 0)
    if reg == 'head': w[(w > 0) & (P[:, 1] < fy)] = CFG['far_face_w']
    if reg == 'bits': w[r == 11] = np.where(P[r == 11][:, 1] < fy, .5, 1)
    g = c.vertex_groups.new(name='dec'); [g.add(np.where(w == q)[0].tolist(), float(q), 'REPLACE') for q in np.unique(w) if q > 0]; d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = max(.001, (t - n + n1) / t); d.use_collapse_triangulate = True; d.vertex_group = 'dec'; bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['dec']); print('FAR', reg, n, '->', int(np.isin(faces(regs()), ks).sum()))
t = len(me.polygons)
if t > BUD: d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = (BUD - 2) / t; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='dec'); print('FAR all', t, '->', len(me.polygons))
me.validate(); r = regs(); fr = faces(r); S_ = np.array([CFG['far_fine'].get(REG[i] if i < 8 else 'bits', 1.0) for i in fr])
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); P = P.reshape(-1, 3); S_[(fr == 1) & (P[F].mean(1)[:, 1] < fy)] = CFG['far_fine']['face']
t = W + f'work/{name}'; np.savez(t + '.npz', P=P, F=F, S=S_); print(subprocess.run(['python3', '-I', HERE + '/unwrap.py', t + '.npz', t + '.npy', str(size), '7', '60'], check=True, capture_output=True, text=True).stdout); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
old = me.materials[0]; mat = old.copy(); mat.name = name; me.materials[0] = mat; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False
for n in [n for n in nt.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(n)
def part(o0, nm, on):
    o = o0.copy(); o.data = o0.data.copy(); o.name = nm; S.collection.objects.link(o); q = bmesh.new(); q.from_mesh(o.data); la = q.verts.layers.int['region']; bmesh.ops.delete(q, geom=[f for f in q.faces if (f.verts[0][la] >= 10) != on], context='FACES'); q.to_mesh(o.data); q.free(); return o
SETS = [(part(c, 'far_a', False), part(src, 'src_a', False)), (part(c, 'far_b', True), part(src, 'src_b', True))]; tex = {}
def bake(kind, what, colour, **k):
    got = None; t = nt.nodes.new('ShaderNodeTexImage')
    for x in nt.nodes: x.select = x == t
    nt.nodes.active = t
    for out, reach in ((.012, .035), (.03, .08), (.05, .2)):
        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach
        for lo_, hi_ in SETS: R.select_only([hi_, lo_]); bpy.context.view_layer.objects.active = lo_; bpy.ops.object.bake(type=what, **k)
        px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4)
        if kind == 'nrm': px[..., 3] *= px[..., 2] > .53
        got = px if got is None else np.where(got[..., 3:] > .5, got, px)
    for _ in range(24):   # each patch's edge outwards
        hole = got[..., 3] < .5; w = np.zeros((size, size, 1), np.float32); s = np.zeros((size, size, 4), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
        fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
    got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1); im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel()); im.scale(size // 2, size // 2); im.pack(); t.image = im; tex[kind] = t
bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False); n = old.node_tree; p = n.nodes['Principled BSDF']; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'); e = n.nodes.new('ShaderNodeEmission'); n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n.links.new(e.outputs[0], o.inputs['Surface']); bake('col', 'EMIT', True); n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
for x in SETS: [bpy.data.objects.remove(o, do_unlink=True) for o in x]
# down into the crawl: each far point keeps its offset from the near skin beside it, turned with that skin
from mathutils.kdtree import KDTree
V1 = np.empty(len(m.data.vertices) * 3, np.float32); m.data.vertices.foreach_get('co', V1); V1 = V1.reshape(-1, 3).astype(float); rn = np.empty(len(V1), np.int32); m.data.attributes['region'].data.foreach_get('value', rn); far = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', far); far = far.reshape(-1, 3).astype(float); out = far.copy(); rf = regs(); worst = 0
E = np.empty(len(m.data.edges) * 2, np.int32); m.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); lab = np.arange(len(V1))
while True:   # which piece each point belongs to
    q = lab.copy(); np.minimum.at(q, E[:, 0], lab[E[:, 1]]); np.minimum.at(q, E[:, 1], lab[E[:, 0]])
    if (q == lab).all(): break
    lab = q
trees = {}
for grp in ('skin', 'bits'): i = np.where((rn > 10) == (grp == 'bits'))[0]; t = KDTree(len(i)); [t.insert(Q[j], int(j)) for j in i]; t.balance(); trees[grp] = t
G = [g.name for g in m.vertex_groups]; WN = np.zeros((len(V1), len(G)))
for v in m.data.vertices:
    for g in v.groups: WN[v.index, g.group] = g.weight
NW = np.zeros((len(far), len(G)))
for i, q in enumerate(far):
    hit = trees['bits' if rf[i] > 10 else 'skin'].find_n(q, 12); j = np.array([h[1] for h in hit]); d = np.array([h[2] for h in hit]); same = lab[j] == lab[j[0]] if rf[i] > 10 else np.ones(len(j), bool); j, d = j[same], d[same]; w = 1 / (d + .002) ** 2; w /= w.sum(); NW[i] = w[:4] @ WN[j[:4]] / w[:4].sum()
    # the turn that carries this patch from standing to crawl
    A0, A1 = Q[j], V1[j]; c0, c1 = w @ A0, w @ A1; H = (A0 - c0).T @ ((A1 - c1) * w[:, None])
    U, s_, Vt = np.linalg.svd(H); D_ = np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))]); out[i] = c1 + (Vt.T @ D_ @ U.T) @ (q - c0)
me.vertices.foreach_set('co', out.astype(np.float32).ravel()); me.update(); c.vertex_groups.clear(); g = [c.vertex_groups.new(name=x) for x in G]; o = np.argsort(-NW, 1)[:, :4]
for i in range(len(NW)):
    w = NW[i, o[i]]; w = np.where(w < .015, 0, w); w /= w.sum()
    for a, b_ in zip(o[i], w):
        if b_ > 0: g[a].add([i], float(b_), 'REPLACE')
bpy.data.objects.remove(src, do_unlink=True); c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = arm
for x in (m, c): [x.data.attributes.remove(x.data.attributes[y]) for y in ('region', 'stand') if y in x.data.attributes]
for x in (m, c): [x.data.color_attributes.remove(x.data.color_attributes[y]) for y in ('Col', 'Rough') if y in x.data.color_attributes]   # left by the modelled hands
for x in (m, c): x.data.materials[0].use_backface_culling = False
print('FAR tris', R.tris([m]), 'lod', R.tris([c]), 'height', out[:, 2].max().round(3), 'lowest', out[:, 2].min().round(3)); bpy.ops.wm.save_as_mainfile(filepath=W + f'work/{key}_far.blend')
