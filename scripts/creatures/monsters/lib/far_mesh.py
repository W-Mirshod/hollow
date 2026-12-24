"""The far (phone) mesh, in place of build.py's far_mesh(): cut from work/<name>_far.npz when there is one (shell.py, lowpoly_keep.py), else from the near mesh.
Two faults of the older bake are gone: 1 gaps between the texture's patches were left black (dark lines along every seam), 2 parts of the near mesh that are wound
inside out gave normals that point into the body (dark blotches). `dense` = [[x, y, z, radius, gain], ...]: places that get more of the texture (the face)."""
import bpy, os, subprocess, numpy as np, build as B, hollow_rig as R
def fill(a, w):
    """Colours every empty texel (w = 0) from the nearest filled ones, coarse to fine."""
    if min(w.shape) <= 1 or w.min() > 0: return a / np.maximum(w, 1e-6)[..., None]
    h, k = w.shape[0] // 2, w.shape[1] // 2; c = fill(*(x.reshape((h, 2, k, 2) + x.shape[2:]).sum((1, 3)) for x in (a, w))); c = c.repeat(2, 0).repeat(2, 1); v = np.minimum(w, 1)[..., None]
    return np.where(w[..., None] > 0, a / np.maximum(w, 1e-6)[..., None], c)
def spread(a, ok, near=6):
    n = a.shape[0]; ok = ok.astype(np.float32)
    for _ in range(near):   # the first texels round a patch: straight from its edge
        w = np.zeros_like(ok); s = np.zeros_like(a)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(ok, d, ax); s += np.roll(a, d, ax) * q[..., None]; w += q
        g = (ok < .5) & (w > 0); a[g] = s[g] / w[g][:, None]; ok[g] = 1
    N = 1 << int(np.ceil(np.log2(n))); A = np.zeros((N, N, 3), np.float32); W = np.zeros((N, N), np.float32); A[:n, :n] = a * ok[..., None]; W[:n, :n] = ok; return fill(A, W)[:n, :n]
def far_mesh(m, budget, name, size=1024, dense=(), keep=None):
    c = m.copy(); c.data = m.data.copy(); c.name = c.data.name = name; bpy.context.scene.collection.objects.link(c); c.modifiers.clear(); c.parent = None; R.select_only([c]); bpy.context.view_layer.objects.active = c; cut = B.W + f'work/{m.name}_far.npz'
    if os.path.exists(cut): me = B.own_far(m, c, cut)
    else:
        me = c.data; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0015); bpy.ops.object.mode_set(mode='OBJECT'); d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = budget / R.tris([c]); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='dec'); me.validate()
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); P2 = P.copy()
    for x, y, z, r, g in dense: q = P - np.array([x + m['shift'][0], y + m['shift'][1], z]); l = np.linalg.norm(q, axis=1, keepdims=True); P2 = P2 + g * r * np.tanh(l / r) * q / np.maximum(l, 1e-6)
    t = B.W + f'work/{name}'; np.savez(t + '.npz', P=P2.astype(np.float32), F=F.reshape(-1, 3)); print('[far]', subprocess.run(['python3', '-I', B.HERE + '/unwrap.py', t + '.npz', t + '.npy', str(size), '3', '60'], check=True, capture_output=True, text=True).stdout.strip())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
    old = me.materials[0]; mat = old.copy(); mat.name = name; me.materials[0] = mat; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; S = bpy.context.scene
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False   # use_clear makes every texel opaque: a miss could not be told from a hit
    for n in [n for n in nt.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(n)
    R.select_only([m, c]); bpy.context.view_layer.objects.active = c; tex = {}
    def bake(kind, what, colour, **k):
        got = None; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t
        for out, reach in ((.012, .035), (.03, .08), (.05, .2)):
            im = bpy.data.images.new(f'{name}_{kind}_b', size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0); im.pixels.foreach_set(np.zeros(size * size * 4, np.float32)); t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach; bpy.ops.object.bake(type=what, **k)
            px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4); got = px.copy() if got is None else np.where(got[..., 3:] > .5, got, px); bpy.data.images.remove(im)
        ok = got[..., 3] > .5; a = got[..., :3]
        if kind == 'nrm': inn = ok & (a[..., 2] < .5); a[inn] = 1 - a[inn]; a[..., 2] = np.where(ok, np.maximum(a[..., 2], .62), a[..., 2]); print('[far] texels', round(float(ok.mean()), 2), 'turned round', round(float(inn.sum() / ok.sum()), 2))
        a = spread(a, ok); s2 = size // 2; a = a.reshape(s2, 2, s2, 2, 3).mean((1, 3))
        if colour: a = np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-6) ** (1 / 2.4) - .055)
        im = bpy.data.images.new(f'{name}_{kind}', s2, s2, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; q = np.ones((s2, s2, 4), np.float32); q[..., :3] = np.clip(a, 0, 1); im.pixels.foreach_set(q.ravel()); im.pack(); t.image = im; tex[kind] = t
    bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False)
    n = old.node_tree; p = n.nodes['Principled BSDF']; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'); e = n.nodes.new('ShaderNodeEmission'); n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n.links.new(e.outputs[0], o.inputs['Surface']); bake('col', 'EMIT', True); n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
    k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
    c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = next(x.object for x in m.modifiers if x.type == 'ARMATURE'); return c
