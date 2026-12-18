# One material per creature: pack every material's colour (and normal) map, cropped to the UVs it uses, into one atlas
# and move the UVs there. Solid-colour materials get a small swatch. (The game tells near and far meshes apart by
# name, which only works for single-primitive meshes; one material is also one draw call.)
import bpy, numpy as np, math

def _upstream_image(sock, depth=0):
    if not sock.is_linked or depth > 6: return None
    n = sock.links[0].from_node
    if n.type == 'TEX_IMAGE' and n.image: return n.image
    for i in n.inputs:
        im = _upstream_image(i, depth + 1)
        if im: return im
    return None

def _pixels(img):
    w, h = img.size
    px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)

def _resize(arr, tw, th):
    """arr (h, w, 4) -> (th, tw, 4) through a scratch Blender image (good filtering)."""
    h, w = arr.shape[:2]
    if (w, h) == (tw, th): return arr
    im = bpy.data.images.new('_scratch', w, h, alpha=True, float_buffer=True)
    im.pixels.foreach_set(arr.ravel()); im.scale(tw, th)
    out = _pixels(im).copy(); bpy.data.images.remove(im)
    return out

def build(m, W=2048, max_tile=1024, log=print, rough=0.75, name=None, upscale=1.0):
    me = m.data
    uvl = me.uv_layers.active or me.uv_layers[0]
    uv = np.empty(len(me.loops) * 2, np.float32); uvl.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi)
    area = np.empty(len(me.polygons), np.float32); me.polygons.foreach_get('area', area)
    lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt)
    lm = np.repeat(mi, lt)
    tiles = []
    double = False
    for i, slot in enumerate(m.material_slots):
        sel = lm == i
        if not sel.any() or slot.material is None: continue
        mat = slot.material; double |= not mat.use_backface_culling
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat.node_tree else None
        base = _upstream_image(bsdf.inputs['Base Color']) if bsdf else None
        nrm = None
        if bsdf and bsdf.inputs['Normal'].is_linked:
            nn = bsdf.inputs['Normal'].links[0].from_node
            if nn.type == 'NORMAL_MAP': nrm = _upstream_image(nn.inputs['Color'])
        col = list(bsdf.inputs['Base Color'].default_value) if bsdf else [0.5, 0.5, 0.5, 1]
        q = uv[sel]
        if base is None:
            tiles.append(dict(slot=i, solid=col, w=8, h=8, uv=(0, 0, 1, 1)))
            continue
        bw, bh = base.size
        mu = 4 / bw; mv = 4 / bh
        u0, v0 = max(0.0, float(q[:, 0].min()) - mu), max(0.0, float(q[:, 1].min()) - mv)
        u1, v1 = min(1.0, float(q[:, 0].max()) + mu), min(1.0, float(q[:, 1].max()) + mv)
        cw, ch = max(8, int(round((u1 - u0) * bw))), max(8, int(round((v1 - v0) * bh)))
        tiles.append(dict(slot=i, base=base, nrm=nrm, w=cw, h=ch, uv=(u0, v0, u1, v1), share=float(area[mi == i].sum() / area.sum())))
    # small parts (teeth, nails, eyes) get less room than the skin: tiles scale with the root of their share of faces
    top = max(t.get('share', 0) for t in tiles)
    for t in tiles:
        if 'solid' in t: continue
        k = max(0.25, math.sqrt(t['share'] / top)) if upscale != 1.0 else 1.0
        t['w0'], t['h0'] = t['w'], t['h']
        t['w'], t['h'] = max(8, int(t['w'] * k * upscale)), max(8, int(t['h'] * k * upscale))
    # shelf packing, scaling the tiles down until they fit
    scale = min(1.0, max_tile / max(max(t['w'], t['h']) for t in tiles))
    while True:
        x = y = shelf = 0; ok = True; Hn = 0
        order = sorted(tiles, key=lambda t: -t['h'] if 'solid' not in t else 0)
        for t in order:
            tw = t['w'] if 'solid' in t else max(8, int(t['w'] * scale)); th = t['h'] if 'solid' in t else max(8, int(t['h'] * scale))
            if x + tw > W: x = 0; y += shelf; shelf = 0
            t['rect'] = (x, y, tw, th); x += tw; shelf = max(shelf, th)
        Hn = y + shelf
        if Hn <= W: break
        scale *= 0.92
    H = 1 << max(3, math.ceil(math.log2(Hn)))
    log('atlas', W, 'x', H, 'scale', round(scale, 3), [(m.material_slots[t['slot']].material.name, t['rect']) for t in tiles])
    A = np.zeros((H, W, 4), np.float32); A[..., 3] = 1
    N = np.zeros((H, W, 4), np.float32); N[..., 0] = .5; N[..., 1] = .5; N[..., 2] = 1; N[..., 3] = 1
    newuv = uv.copy()
    for t in tiles:
        x, y, tw, th = t['rect']
        if 'solid' in t:
            A[y:y + th, x:x + tw, :3] = t['solid'][:3]
        else:
            for src, dst in ((t['base'], A), (t['nrm'], N)):
                if src is None: continue
                if src.size[:] != t['base'].size[:]:
                    p = _resize(_pixels(src), *t['base'].size[:])
                else: p = _pixels(src)
                bw, bh = t['base'].size
                u0, v0, u1, v1 = t['uv']
                crop = p[int(v0 * bh):int(v0 * bh) + t['h0'], int(u0 * bw):int(u0 * bw) + t['w0']]
                dst[y:y + th, x:x + tw] = _resize(np.ascontiguousarray(crop), tw, th)
        sel = lm == t['slot']
        u0, v0, u1, v1 = t['uv']
        if 'solid' in t:
            newuv[sel, 0] = (x + tw / 2) / W; newuv[sel, 1] = (y + th / 2) / H
        else:
            # the crop covers pixel columns [int(u0*bw), +w): map exactly that span onto the tile
            bw, bh = t['base'].size
            cu0, cv0 = int(u0 * bw) / bw, int(v0 * bh) / bh
            newuv[sel, 0] = (x + (uv[sel, 0] - cu0) * bw / t['w0'] * tw) / W
            newuv[sel, 1] = (y + (uv[sel, 1] - cv0) * bh / t['h0'] * th) / H
    uvl.data.foreach_set('uv', np.clip(newuv, 0, 1).ravel())
    for extra in [l for l in me.uv_layers if l != uvl]: me.uv_layers.remove(extra)
    nm = name or m.name
    ia = bpy.data.images.new(nm + '_atlas', W, H, alpha=False); ia.pixels.foreach_set(A.ravel()); ia.pack()
    has_n = any(t.get('nrm') is not None for t in tiles)
    inn = None
    if has_n:
        inn = bpy.data.images.new(nm + '_atlas_n', W, H, alpha=False); inn.colorspace_settings.name = 'Non-Color'; inn.pixels.foreach_set(N.ravel()); inn.pack()
    mat = bpy.data.materials.new(nm); mat.use_nodes = True; mat.use_backface_culling = not double
    nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = ia; nt.links.new(tb.outputs['Color'], bsdf.inputs['Base Color'])
    if inn:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = inn; tnm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs['Color'], tnm.inputs['Color']); nt.links.new(tnm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = rough; bsdf.inputs['Metallic'].default_value = 0
    me.materials.clear(); me.materials.append(mat)
    for p in me.polygons: p.material_index = 0
    return mat

def dilate(meshes, images, res=1024, iters=24, log=print):
    """Grow every texture's UV islands outward over the empty texels (so smaller mips and the phone file's 512 maps do
    not bleed the atlas background into the skin)."""
    mask = np.zeros((res, res), bool)
    for m in meshes:
        me = m.data; me.calc_loop_triangles()
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * res
        tl = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tri = uv[tl.reshape(-1, 3)]
        for a, b, c in tri:
            x0, y0 = int(max(0, min(a[0], b[0], c[0]) - 1)), int(max(0, min(a[1], b[1], c[1]) - 1))
            x1, y1 = int(min(res - 1, max(a[0], b[0], c[0]) + 1)), int(min(res - 1, max(a[1], b[1], c[1]) + 1))
            if x1 < x0 or y1 < y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9:
                mask[y0:y1 + 1, x0:x1 + 1] |= True; continue
            l1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
            l2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
            e = 1.5 / max(1.0, abs(d) ** .5)
            mask[y0:y1 + 1, x0:x1 + 1] |= (l1 >= -e) & (l2 >= -e) & (1 - l1 - l2 >= -e)
    log('dilate: islands cover', round(float(mask.mean()), 3), 'of the atlas')
    for img in images:
        w, h = img.size
        px = _pixels(img).copy()
        # the island mask at this image's size (nearest)
        ys = (np.arange(h) * res // h); xs = (np.arange(w) * res // w)
        filled = mask[ys][:, xs].copy()
        col = px[..., :3] * filled[..., None]
        for _ in range(iters * max(1, w // res)):
            if filled.all(): break
            acc = np.zeros_like(col); cnt = np.zeros(filled.shape, np.float32)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                f = np.roll(np.roll(filled, dy, 0), dx, 1); c = np.roll(np.roll(col, dy, 0), dx, 1)
                acc += c * f[..., None]; cnt += f
            grow = (~filled) & (cnt > 0)
            col[grow] = acc[grow] / cnt[grow][:, None]
            filled |= grow
        px[..., :3] = np.where(filled[..., None], col, px[..., :3])
        img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
        log('dilated', img.name)
