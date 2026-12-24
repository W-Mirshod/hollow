# blender -b --factory-startup -P far_r.py -- : the rigged Bellringer centred over its feet, plus its far mesh -> work/ringer_far.blend
# (build.py's far_mesh with a triangle budget and a texture size for each region, from low_cfg.json: far_budget, far_fine)
import bpy, bmesh, sys, os, json, subprocess, numpy as np; A = os.environ['AI']; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [A, os.path.dirname(A)]; import hollow_rig as R; from mathutils import Matrix, Vector
W = os.environ['HOLLOW_WORK'] + '/'; key = 'ringer'; CFG = json.load(open(HERE + '/low_cfg.json')); REG = ['cloth', 'face', 'bell', 'bellin', 'crown', 'hands', 'feet', 'torso', 'arms', 'legs']
def far_mesh(m, budget, name, size=1024):
    """The mesh for far away and for phones. Cut straight from the near one its texture smears across the face, because
    that layout's hundreds of small patches do not survive: so it gets a layout of its own and its own bake."""
    src = m.copy(); src.data = m.data.copy(); bpy.context.scene.collection.objects.link(src); src.modifiers.clear(); src.parent = None   # without the lining, also as the thing to bake from
    # the cloth has two sides a few millimetres apart: far away one sheet does, seen from both sides (the game draws both)
    from mathutils.bvhtree import BVHTree
    b = bmesh.new(); b.from_mesh(src.data); la = b.verts.layers.int['region']; b.faces.ensure_lookup_table(); fs = [f for f in b.faces if sum(v[la] == 0 for v in f.verts) >= 2]; tr = BVHTree.FromPolygons([v.co for v in b.verts], [[v.index for v in f.verts] for f in fs]); gone = []
    for f in fs:
        q, n = f.calc_center_median(), f.normal; h = tr.ray_cast(q - n * 4e-4, -n, .07); o = Vector((q.x, q.y - R.head_of(arm, 'pelvis').y, 0))
        out = (n.x * o.x + n.y * o.y) / max(1e-4, o.length)
        if h[0] is not None and h[1].dot(n) < 0 and out < .05: gone.append(f)
    gs = set(gone); fz = set(fs)   # scraps of lining between the rest of it go too
    for _ in range(8):
        add = []
        for f in fz - gs:
            q, n = f.calc_center_median(), f.normal; o = Vector((q.x, q.y - R.head_of(arm, 'pelvis').y, 0)); near_ = [g for e in f.edges for g in e.link_faces if g is not f]; k = sum(g in gs for g in near_)
            if (k >= 2 or k and k == len(near_)) and n.x * o.x + n.y * o.y < .35 * o.length: add.append(f)
        if not add: break
        gs.update(add)
    gone = list(gs)
    bmesh.ops.delete(b, geom=gone, context='FACES'); b.verts.ensure_lookup_table(); seen = set()
    for v0 in list(b.verts):
        if v0 in seen: continue
        st, cp = [v0], []; seen.add(v0)
        while st:
            x = st.pop(); cp.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(cp) < 16 and cp[0][la] in (0, 7): bmesh.ops.delete(b, geom=cp, context='VERTS')
    b.to_mesh(src.data); b.free(); print('FAR lining gone', len(gone), 'of', len(fs), 'left', len(src.data.polygons))
    c = src.copy(); c.data = src.data.copy(); c.name = c.data.name = name; bpy.context.scene.collection.objects.link(c); c.modifiers.clear(); c.parent = None
    me = c.data; me.uv_layers.remove(me.uv_layers[0]); R.select_only([c]); bpy.context.view_layer.objects.active = c
    b = bmesh.new(); b.from_mesh(me); lp = b.verts.layers.int['vpart']; [bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if v[lp] == k], dist=.0015) for k in range(7)]; b.to_mesh(me); b.free()   # not across the cuts between cloak, legs and bell
    # region by region, so that the face in the bell still reads on a phone; the modelled teeth go, the baked ones stay
    b = bmesh.new(); b.from_mesh(me); la = b.verts.layers.int['region']; bmesh.ops.delete(b, geom=[v for v in b.verts if v[la] == 11], context='VERTS'); b.to_mesh(me); b.free()
    def regs(): a = np.empty(len(me.vertices), np.int32); me.attributes['region'].data.foreach_get('value', a); return a
    def faces(r): f = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', f); f = r[f.reshape(-1, 3)]; return np.where(f[:, 0] == f[:, 1], f[:, 0], np.where(f[:, 1] == f[:, 2], f[:, 1], f[:, 0]))
    order = list(CFG['far_budget'].items()) + [('cloth', None)]
    for reg, n1 in order:
        k = REG.index(reg) if reg != 'rope' else 15; r = regs(); n = int((faces(r) == k).sum()); t = len(me.polygons); n1 = budget - t + n if n1 is None else n1
        if n <= n1: continue
        g = c.vertex_groups.new(name='dec'); g.add(np.where(r == k)[0].tolist(), 1.0, 'REPLACE'); d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = max(.001, (t - n + n1) / t); d.use_collapse_triangulate = True; d.vertex_group = 'dec'; bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['dec']); print('FAR', reg, n, '->', int((faces(regs()) == k).sum()))
    for k in range(4):   # what the regions could not reach on their own: everything but the face together, close vertices joined
        t = len(me.polygons)
        if t <= budget: break
        b = bmesh.new(); b.from_mesh(me); la = b.verts.layers.int['region']; lp = b.verts.layers.int['vpart']; [bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if v[la] not in (0, 1, 15) and v[lp] == g], dist=.0015 * (k + 1)) for g in range(7)]; bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5); b.to_mesh(me); b.free(); t = len(me.polygons); r = regs()
        g = c.vertex_groups.new(name='dec'); g.add(np.where(r != 1)[0].tolist(), 1.0, 'REPLACE'); d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = min(1, budget / t); d.use_collapse_triangulate = True; d.vertex_group = 'dec'; bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['dec']); print('FAR all', t, '->', len(me.polygons))
    me.validate(); r = regs(); fr = faces(r) % 10; S_ = np.array([CFG['far_fine'].get(x, 1.0) for x in REG])[fr]; me.attributes.remove(me.attributes['region']); me.attributes.remove(me.attributes['vpart'])
    P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F)
    t = W + f'work/{name}'; np.savez(t + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3), S=S_)
    print(subprocess.run(['python3', '-I', HERE + '/unwrap.py', t + '.npz', t + '.npy', str(size), '7', '60'], check=True, capture_output=True, text=True).stdout)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
    # Bake the near mesh's colour, bumps and roughness onto it: a short reach first, a long one where that found nothing
    # (alone, the long one picks up hair and lining that hang in front of the skin).
    old = me.materials[0]; mat = old.copy(); mat.name = name; me.materials[0] = mat; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; S = bpy.context.scene
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False   # a cleared image is opaque: nothing would count as missed, no edge would be filled
    for n in [n for n in nt.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(n)
    R.select_only([src, c]); bpy.context.view_layer.objects.active = c; tex = {}
    def bake(kind, what, colour, **k):
        got = None; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t
        for out, reach in ((.012, .035), (.03, .08), (.05, .2)):
            im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0)
            t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach; bpy.ops.object.bake(type=what, **k)
            px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4)
            got = px if got is None else np.where(got[..., 3:] > .5, got, px)
        # Spread each patch's edge outwards, so that smaller copies of the texture do not pick up the gaps.
        for _ in range(24):
            hole = got[..., 3] < .5; w = np.zeros((size, size, 1), np.float32); s = np.zeros((size, size, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
                q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
            fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
        got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1)
        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel()); im.scale(size // 2, size // 2); im.pack(); t.image = im; tex[kind] = t
    bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False)
    n = old.node_tree; p = n.nodes['Principled BSDF']; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'); e = n.nodes.new('ShaderNodeEmission')
    n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n.links.new(e.outputs[0], o.inputs['Surface']); bake('col', 'EMIT', True)
    n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
    k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal'])
    nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
    bpy.data.objects.remove(src, do_unlink=True); c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = next(x.object for x in m.modifiers if x.type == 'ARMATURE')
    return c


bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); arm = next(x for x in bpy.data.objects if x.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); R.flatten(arm, [m], []); p = R.head_of(arm, 'pelvis')
for o in (arm, m): o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
R.select_only([arm, m]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m.name = m.data.name = key; m.data.validate()
lo = far_mesh(m, 3000, key + '_lod', 1024); [m.data.attributes.remove(m.data.attributes[x]) for x in ('region', 'vpart')]; print('tris', R.tris([m]), 'lod', R.tris([lo])); bpy.ops.wm.save_as_mainfile(filepath=W + f'work/{key}_far.blend')
