# blender -b low.blend -P bake2.py -- out.blend strip_prefix near=2048 far=1024 : colour, normals, roughness of the full model (hi_*) onto body and body_far,
# each on a picture of its own, with the painted strip laid along the bottom. A short reach first, longer ones only where that found nothing.
import bpy, sys, os, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; out, strip = a[:2]; size = dict(x.split('=') for x in a[2:]); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False
hi = [o for o in S.objects if o.name.startswith('hi_')]
def load(p, col): i = bpy.data.images.load(os.path.abspath(p)); i.colorspace_settings.name = 'Non-Color'; q = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(q); r = q.reshape(i.size[1], i.size[0], 4); bpy.data.images.remove(i); return r
def shrink(x, w): k = x.shape[1] // w; return x.reshape(x.shape[0] // k, k, w, k, 4).mean((1, 3)) if k > 1 else x
wrong = {}; COL = {}
def do(name, T, reach):
    L = bpy.data.objects[name]; mt = L.data.materials[0]; nt = mt.node_tree; bs = nt.nodes['Principled BSDF']; tex = {}
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in hi + [L]]; bpy.context.view_layer.objects.active = L
    def bake(kind, what, colour, spp, **k):
        got = None; t = nt.nodes.new('ShaderNodeTexImage'); S.cycles.samples = spp
        for x in nt.nodes: x.select = x == t
        nt.nodes.active = t
        for ex, far in reach:
            im = bpy.data.images.new(kind, T, T, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; b.cage_extrusion = ex; b.max_ray_distance = far; bpy.ops.object.bake(type=what, **k)
            px = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(T, T, 4); bpy.data.images.remove(im)
            if kind == 'nrm': px[(px[..., 2] < .55) & (px[..., 3] > .5), 3] = 0   # a ray that struck the wrong side
            print('BAKE', name, kind, ex, 'found', round(float((px[..., 3] > .5).mean()), 3)); got = px if got is None else np.where(got[..., 3:] > .5, got, px)
        if kind == 'col':
            ok = got[..., 3] > .5; l = got[..., :3].mean(2) * ok
            def box(q, r): c = np.pad(np.cumsum(np.cumsum(np.pad(q, r, mode='edge').astype(np.float64), 0), 1), ((1, 0), (1, 0))); d = 2 * r + 1; return c[d:, d:] - c[:-d, d:] - c[d:, :-d] + c[:-d, :-d]
            m = box(l, T // 128) / np.maximum(box(ok, T // 128), 1); bad = ok & (l < .30 * m) & (l < .02); k = box(bad, 1) > .5; bad = k & ok & (l < .6 * m); wrong[name] = bad; print('BLACK', name, int(bad.sum()))
        got[wrong[name], 3] = 0
        if kind == 'rough':
            c = np.clip(COL[name], 0, 1); l = c.mean(2) + .02; warm = np.clip((c[..., 0] - c[..., 2]) / l, -1, 1); red = np.clip((c[..., 0] - c[..., 1]) / l * 1.4 - .25, 0, 1); skin = np.clip(.75 - warm * 2.2, 0, 1); r = .88 - .30 * skin - .45 * red - .12 * np.clip(1 - l / .10, 0, 1); got[..., :3] = np.clip(r, .30, .95)[..., None]; got[..., 3] = 1
        for _ in range(T // 64):   # patches spread outwards into the gaps
            hole = got[..., 3] < .5; w = np.zeros((T, T, 1), np.float32); s = np.zeros((T, T, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d, ax); m = (q[..., 3:] > .5).astype(np.float32); s += q * m; w += m
            f = hole & (w[..., 0] > 0); got[f] = (s / np.maximum(w, 1))[f]; got[f, 3] = 1
        got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.04, .04, .04, 1) if colour else (.7, .7, .7, 1); got[..., 3] = 1
        if kind == 'col': COL[name] = got[..., :3].copy()
        p = shrink(load(f'{strip}_{kind}.png', colour), T); got[:p.shape[0]] = p
        im = bpy.data.images.new(f'{name}_{kind}', T, T, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel()); im.filepath_raw = os.path.abspath(out.replace('.blend', f'_{name}_{kind}.png')); im.file_format = 'PNG'; im.save(); im.pack(); t.image = im; tex[kind] = t
    for m in {s.material for o in hi for s in o.material_slots}:   # colour through emission: no lights in it
        n = m.node_tree; p = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'); e = n.nodes.get('emit') or n.nodes.new('ShaderNodeEmission'); e.name = 'emit'; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
        if p.inputs['Base Color'].is_linked: n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color'])
        else: e.inputs['Color'].default_value = p.inputs['Base Color'].default_value
        n.links.new(e.outputs[0], o.inputs['Surface'])
    bake('col', 'EMIT', True, 8)
    for m in {s.material for o in hi for s in o.material_slots}: n = m.node_tree; n.links.new(next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED').outputs[0], next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL').inputs['Surface'])
    bake('nrm', 'NORMAL', False, 4, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False, 4)
    nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness']); bs.inputs['Metallic'].default_value = 0
if 'near' in size: do('body', int(size['near']), ((.006, .02), (.012, .04), (.03, .09)))
if 'far' in size: do('body_far', int(size['far']), ((.012, .035), (.03, .08), (.05, .2)))
for o in hi: bpy.data.objects.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=out)
