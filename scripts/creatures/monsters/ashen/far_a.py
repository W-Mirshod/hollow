# far mesh of the Ashen (3,000 triangles, and all a phone gets): the kit's far_mesh with its own cutting down. The head is swollen while edges collapse,
# every fang becomes a cone of three triangles, the cord a thin triangular one; the texture's half covered edge pixels are put right (they made dark seams).
import bpy, bmesh, os, subprocess, numpy as np, hollow_rig as R
from collections import defaultdict
HERE = os.environ['AI']
def isle(me, pick):
    """Loose pieces of the picked vertices, each as sorted vertex numbers."""
    par = np.arange(len(me.vertices))
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e in me.edges:
        a, b = e.vertices
        if pick[a] and pick[b]: par[root(a)] = root(b)
    g = defaultdict(list); [g[root(i)].append(i) for i in np.where(pick)[0]]; return [sorted(x) for x in g.values()]
def far_mesh(m, budget, name, size=1024, W=''):
    S = bpy.context.scene; me = m.data; n = len(me.vertices); pid = np.empty(n, np.float32); me.attributes['pid'].data.foreach_get('value', pid); pid = np.rint(pid).astype(int); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); G = [g.name for g in m.vertex_groups]
    wt = [[(g.group, g.weight) for g in v.groups] for v in me.vertices]; nv, nf, nw = [], [], []
    for I in isle(me, pid == 2):   # fangs
        k = 5 if len(I) in (16, 21) else 4; r = [I[0], I[2], I[3]] if k == 5 else [I[0], I[1], I[2]]; c = P[I[:k]].mean(0); d = P[I[k:2 * k]].mean(0) - c; b = len(nv); a = np.linalg.norm(P[I[0]] - c)
        q = np.array([P[i] - c for i in r]); q = q - q.mean(0) if k == 4 else q; q = q / np.linalg.norm(q, axis=1, keepdims=True) * a * 1.35; tip = P[I[-1]]; f = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]; nrm = np.cross(q[1] - q[0], q[2] - q[0])
        if nrm @ (tip - c) < 0: f = [x[::-1] for x in f]
        nv += [c + d * .5 + x for x in q] + [tip]; nw += [wt[I[0]]] * 4; nf += [tuple(b + j for j in x) for x in f]
    cl = isle(me, pid == 1); cord = max(cl, key=lambda I: np.ptp(P[I, 0]) + np.ptp(P[I, 1]))
    if len(cord) == 150:
        b = len(nv); ring = list(range(0, 30, 2)); N = len(ring); off = [0, 2, 3]
        for i in ring: c = P[cord[i * 5:i * 5 + 5]].mean(0); nv += [c + (P[cord[i * 5 + j]] - c) * 1.25 for j in off]; nw += [wt[cord[i * 5]]] * 3
        nf += [t for i in range(N) for j in range(3) for t in ((b + i * 3 + j, b + i * 3 + (j + 1) % 3, b + (i + 1) % N * 3 + (j + 1) % 3), (b + i * 3 + j, b + (i + 1) % N * 3 + (j + 1) % 3, b + (i + 1) % N * 3 + j))]
    else: cord = []
    print('[far] fangs', len(isle(me, pid == 2)), 'cord', len(cord), 'new tris', len(nf))
    def cut(keep, nt, th, swell):
        c = m.copy(); c.data = me.copy(); S.collection.objects.link(c); c.modifiers.clear(); c.parent = None; d = c.data
        while d.uv_layers: d.uv_layers.remove(d.uv_layers[0])
        b = bmesh.new(); b.from_mesh(d); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if not keep[v.index]], context='VERTS'); bmesh.ops.remove_doubles(b, verts=b.verts, dist=th); b.to_mesh(d); b.free(); q = np.empty(len(d.vertices) * 3, np.float32); d.vertices.foreach_get('co', q); q = q.reshape(-1, 3)
        gz = np.linspace(0, 2.2, 4401); u = np.clip((gz - 1.47) / .06, 0, 1); gs = 1 + swell * u * u * (3 - 2 * u); gZ = np.concatenate([[0], np.cumsum((gs[1:] + gs[:-1]) / 2 * np.diff(gz))]); s = np.interp(q[:, 2], gz, gs)[:, None]; d.vertices.foreach_set('co', np.concatenate([q[:, :2] * s, np.interp(q[:, 2], gz, gZ)[:, None]], 1).astype(np.float32).ravel()); d.update()
        R.select_only([c]); bpy.context.view_layer.objects.active = c; md = c.modifiers.new('dec', 'DECIMATE'); md.ratio = min(1, nt / R.tris([c])); md.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='dec'); d.validate()
        q = np.empty(len(d.vertices) * 3, np.float32); d.vertices.foreach_get('co', q); q = q.reshape(-1, 3); z = np.interp(q[:, 2], gZ, gz); s = np.interp(z, gz, gs)[:, None]; d.vertices.foreach_set('co', np.concatenate([q[:, :2] / s, z[:, None]], 1).astype(np.float32).ravel()); d.update(); return c
    iscord = np.zeros(n, bool); iscord[cord] = True; rag = cut((pid == 1) & ~iscord, 230, 1e-5, 0); c = cut(pid == 0, budget - len(nf) - R.tris([rag]), .0015, float(os.environ.get('FARX', .45)))
    t = bpy.data.meshes.new('t'); t.from_pydata([tuple(map(float, p)) for p in nv], [], nf); o = bpy.data.objects.new('t', t); S.collection.objects.link(o); [o.vertex_groups.new(name=g) for g in G]
    for i, w in enumerate(nw): [o.vertex_groups[g].add([i], a, 'REPLACE') for g, a in w]
    for x in (o, rag):
        while x.data.materials: x.data.materials.pop()
        x.data.materials.append(me.materials[0])
    R.select_only([c, rag, o]); bpy.context.view_layer.objects.active = c; bpy.ops.object.join(); c.name = c.data.name = name; me = c.data
    for a in ('pid', 'pcol', 'ploc'):
        if a in me.attributes: me.attributes.remove(me.attributes[a])
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free(); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if me.has_custom_normals: R.select_only([c]); bpy.context.view_layer.objects.active = c; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); P = P.reshape(-1, 3); u = np.clip((P[:, 2] - 1.50) / .05, 0, 1) * (np.abs(P[:, 0]) < .34); c0 = np.float32([0, -.05, 1.68])
    t = W + f'work/{name}'; np.savez(t + '.npz', P=(c0 + (P - c0) * (1 + .4 * u)[:, None]).astype(np.float32), F=F.reshape(-1, 3)); print(subprocess.run(['python3', '-I', HERE + '/unwrap.py', t + '.npz', t + '.npy', str(size), '4', '60'], check=True, capture_output=True, text=True).stdout)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
    old = m.data.materials[0]; mat = old.copy(); mat.name = name; me.materials.clear(); me.materials.append(mat); nt = mat.node_tree; bs = nt.nodes['Principled BSDF']
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0
    for x in [x for x in nt.nodes if x.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(x)
    R.select_only([m, c]); bpy.context.view_layer.objects.active = c; tex = {}
    def bake(kind, what, colour, **k):
        got = None; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t
        for out, reach in ((.012, .035), (.03, .08), (.05, .2)):
            im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach; bpy.ops.object.bake(type=what, **k)
            px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4); a = px[..., 3:]
            if got is None: print('[far]', kind, 'filled by the first reach', round(float((px[..., :3].max(-1) > 1e-6).mean()), 3), 'levels', np.unique(px[::97, ::97, :3].round(2)).size)
            dark = (px[..., :3].max(-1) < (1e-4 if kind != 'col' else 1e-6))[..., None]; px = np.where(dark, 0, px); got = px if got is None else np.where(got[..., 3:] > .5, got, px)
        for _ in range(64):   # spread each patch's edge outwards, so that smaller copies of the texture do not pick up the gaps
            hole = got[..., 3] < .5; w = np.zeros((size, size, 1), np.float32); s = np.zeros((size, size, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
            fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
        got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1)
        if colour: v = got[..., :3]; got[..., :3] = np.where(v < .0031308, v * 12.92, 1.055 * np.clip(v, 1e-6, 1) ** (1 / 2.4) - .055)
        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; got[..., 3] = 1; im.pixels.foreach_set(got.astype(np.float32).ravel()); im.scale(size // 2, size // 2); im.pack(); t.image = im; tex[kind] = t
    bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False)
    n_ = old.node_tree; p = n_.nodes['Principled BSDF']; o_ = next(x for x in n_.nodes if x.type == 'OUTPUT_MATERIAL'); e = n_.nodes.new('ShaderNodeEmission'); n_.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n_.links.new(e.outputs[0], o_.inputs['Surface']); bake('col', 'EMIT', True); n_.links.new(p.outputs[0], o_.inputs['Surface']); n_.nodes.remove(e)
    k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
    c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = next(x.object for x in m.modifiers if x.type == 'ARMATURE')
    for a in ('pid', 'pcol', 'ploc'):   # not for the game: a colour attribute would tint the skin there
        if a in m.data.attributes: m.data.attributes.remove(m.data.attributes[a])
    print('[far] attributes left', [a.name for a in m.data.attributes], [a.name for a in me.attributes]); return c
