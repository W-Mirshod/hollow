# Baking part by part (skin from skin, gums from gums, teeth from teeth): in one bake the lips land on the teeth. Shared by bake_unlit.py and far_unlit.py.
import bpy, bmesh, numpy as np
def only(*o): bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; bpy.context.view_layer.objects.active = o[-1]
def parts_of(o): p = np.empty(len(o.data.polygons), np.int32); o.data.attributes['part'].data.foreach_get('value', p); return p
def piece(o, i, name):   # a copy of o with nothing but part i
    c = o.copy(); c.data = o.data.copy(); c.name = name; c.modifiers.clear(); c.parent = None; c.matrix_world = o.matrix_world; bpy.context.scene.collection.objects.link(c); m = bmesh.new(); m.from_mesh(c.data); m.faces.ensure_lookup_table(); bmesh.ops.delete(m, geom=[m.faces[j] for j in np.where(parts_of(o) != i)[0]], context='FACES'); m.to_mesh(c.data); m.free(); return c
def bake_all(L, highs, T, name, small=None, tone=None):
    """highs: per part (full object, ((cage, reach), ...) tried in turn). Leaves L's material with new nrm, rough, col images. Returns them.
    tone(kind, picture, part of each texel, colour picture) may repaint each map before its edges are spread."""
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False; mat = L.data.materials[0]; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; lows = [(piece(L, i, f'low{i}'), h, r) for i, (h, r) in enumerate(highs)]
    keep = {}
    def bake(kind, what, colour, **k):
        got = np.zeros((T, T, 4), np.float32); who = np.full((T, T), -1); t = nt.nodes.new('ShaderNodeTexImage')
        for part, (c, h, reach) in enumerate(lows):
            for out_, far in reach:
                im = bpy.data.images.new('tmp', T, T, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im
                for x in nt.nodes: x.select = x == t
                nt.nodes.active = t; b.cage_extrusion = out_; b.max_ray_distance = far; only(h, c); bpy.ops.object.bake(type=what, **k); px = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(T, T, 4); bpy.data.images.remove(im)
                if kind == 'nrm': px[px[..., 2] < .5, 3] = 0   # a ray that found the wrong side
                who = np.where((got[..., 3] < .5) & (px[..., 3] > .5), part, who); got = np.where(got[..., 3:] > .5, got, px)
        if tone: got = tone(kind, got, who, keep.get('col')); keep[kind] = got.copy()
        print('[bake]', name, kind, 'covered', (got[..., 3] > .5).mean().round(3))
        for _ in range(20):   # spread the patches' edges, so that smaller copies of the texture do not pick up the gaps
            hole = got[..., 3] < .5; w = np.zeros((T, T, 1), np.float32); s = np.zeros((T, T, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
            f = hole & (w[..., 0] > 0); got[f] = (s / np.maximum(w, 1))[f]; got[f, 3] = 1
        got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.06, .055, .055, 1) if colour else (.5, .5, .5, 1); got[..., 3] = 1
        im = bpy.data.images.new(f'{name}_{kind}', T, T, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel())
        if small: im.scale(small, small)
        im.pack(); t.image = im; return t
    back = []
    for m in {s.material for _, h, _ in lows for s in h.material_slots}:   # the colour alone, unlit
        n = m.node_tree; p = [x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'][0]; e = n.nodes.new('ShaderNodeEmission'); o = [x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'][0]; back.append((n, p, e, o))
        if p.inputs['Base Color'].is_linked: n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color'])
        else: e.inputs['Color'].default_value = p.inputs['Base Color'].default_value
        n.links.new(e.outputs[0], o.inputs['Surface'])
    S.cycles.samples = 8; tc = bake('col', 'EMIT', True)
    for n, p, e, o in back: n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
    S.cycles.samples = 4; tr = bake('rough', 'ROUGHNESS', False); tn = bake('nrm', 'NORMAL', False, normal_space='TANGENT')
    nt.links.new(tc.outputs[0], bs.inputs['Base Color']); k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tr.outputs[0], bs.inputs['Roughness']); bs.inputs['Metallic'].default_value = 0; nt.nodes.active = tc
    for c, _, _ in lows: bpy.data.objects.remove(c, do_unlink=True)
    return tc.image, tn.image, tr.image
