# blender -b rig.blend -P ready.py -- info.json far.blend out.blend far_triangles far_size : jaw, knives and rag weights on autorig.py's
# rig, then the far mesh (its own light parts, layout and bake). Next comes clips.
import bpy, bmesh, sys, os, json, math, subprocess, numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); inf, farb, out, FT, FS = sys.argv[sys.argv.index('--') + 1:]; FT, FS = int(FT), int(FS); I = json.load(open(inf)); C = I.get('cfg', {})
S = bpy.context.scene; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); me = m.data; m.name = me.name = 'grin'
for b in arm.data.bones: b.use_deform = True
B = arm.data.bones; pv = np.array(I['pivot_m']); ax = np.array(I['axis_m']); ts = np.array(I['ts']); zt, zb = np.array(I['ztop_m']), np.array(I['zbot_m'])
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def attr(me, n, d): a = me.attributes.get(n); v = np.zeros(len(me.vertices), d); a.data.foreach_get('value', v) if a else None; return v
def weights(o):
    me = o.data; nv = len(me.vertices); nb = len(B); names = [b.name for b in B]; ix = {n: i for i, n in enumerate(names)}; W = np.zeros((nv, nb)); g = {x.index: ix[x.name] for x in o.vertex_groups if x.name in ix}
    P = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float)
    for v in me.vertices:
        for x in v.groups:
            if x.group in g: W[v.index, g[x.group]] = x.weight
    part = attr(me, 'part', np.int32); jw = attr(me, 'jaw_w', np.float32)
    s = W.sum(1); W[s < 1e-6, ix['pelvis']] = 1; W /= W.sum(1, keepdims=True)
    def give(mask, bone, k):
        k = np.broadcast_to(k, (nv,))[mask][:, None]; W[mask] *= 1 - k; W[mask, ix[bone]] += k[:, 0]
    b0 = part == 0
    # the sleeve ends at the armpit: the shirt's side stays with the ribs instead of being drawn up into a wing
    zz = P[:, 2]; ax_ = np.abs(P[:, 0]); x0 = np.interp(zz, [1.0, 1.20, 1.30, 1.40, 1.46], [.200, .178, .152, .118, .085]); x1 = np.interp(zz, [1.0, 1.20, 1.30, 1.40, 1.46], [.232, .206, .202, .194, .185]); up_ = [i for i, n in enumerate(names) if n.startswith(('hand_', 'lowerarm_', 'upperarm_'))]; re_ = [i for i in range(nb) if i not in up_]
    q = np.where(b0 & (zz > 1.0) & (zz < 1.58))[0]; a_ = ss(ax_, x0, x1)
    for i in q:
        a0 = W[i, up_].sum(); sd = 'l' if P[i, 0] > 0 else 'r'; t_ = np.clip((zz[i] - 1.18) / .15, 0, 1)
        if a0 > 1e-4: W[i, up_] *= a_[i] / a0
        else: W[i, ix['upperarm_' + sd if zz[i] > 1.165 else 'lowerarm_' + sd]] = a_[i]
        r0 = W[i, re_].sum()
        if r0 > 1e-4: W[i, re_] *= (1 - a_[i]) / r0
        else: W[i, ix['spine_03']] += (1 - a_[i]) * t_; W[i, ix['spine_02']] += (1 - a_[i]) * (1 - t_)
    # hands hang near the thighs: no trouser leg follows a hand, no hand follows a leg
    sep = np.interp(P[:, 2], [1.0, 1.13], [.222, .200]); low = P[:, 2] < 1.13; arms = [i for i, n in enumerate(names) if n.startswith(('hand_', 'lowerarm_', 'upperarm_', 'knives_', 'clavicle_'))]; body_ = [i for i in range(nb) if i not in arms]
    for q, drop in ((b0 & low & ((np.abs(P[:, 0]) < sep) | (P[:, 2] < .62)), arms), (b0 & low & (np.abs(P[:, 0]) >= sep) & (P[:, 2] >= .62), body_)):
        for i in np.where(q)[0]:
            k = W[i].copy(); k[drop] = 0
            if k.sum() > 1e-4: W[i] = k / k.sum()
            else: W[i] = 0; W[i, ix['pelvis'] if drop is arms else ix['hand_l' if P[i, 0] > 0 else 'hand_r']] = 1
    # the face is all head; the chin and the skin under it go with the jaw, fading down the neck and back to the hinge
    th = np.arctan2(P[:, 0] - ax[0], -(P[:, 1] - ax[1])); r = np.hypot(P[:, 0] - ax[0], P[:, 1] - ax[1]); top, bot = np.interp(th, ts, zt), np.interp(th, ts, zb); ch = pv[2]
    head = b0 & (P[:, 2] > bot - .02); up = ss(P[:, 2], bot - .015, bot + .03); give(head, 'Head', np.where(P[:, 2] > ch - .01, 1, up))
    n0 = C.get('chin', .055); w = (1 - ss(bot - P[:, 2], .006, n0)) * (P[:, 2] < bot + .012) * ss(-(P[:, 1] - pv[1]), -.012, .030) * (np.abs(th) < 1.9)
    give(b0 & (w > 0), 'jaw', w)
    for k in (1, 2, 3): q = part == k; W[q] = 0; W[q, ix['Head']] = 1 - jw[q]; W[q, ix['jaw']] = jw[q]
    q = part == 4; W[q] = 0; W[q, ix['Head']] = 1
    for sd, sg in (('l', 1), ('r', -1)):
        h, t = np.array(B['knives_' + sd].head_local), np.array(B['knives_' + sd].tail_local); d = (t - h) / np.linalg.norm(t - h)
        q = (part == 5) & (P[:, 0] * sg > 0); W[q] = 0; W[q, ix['knives_' + sd]] = 1
        q = b0 & (P[:, 0] * sg > 0) & (W[:, ix['hand_' + sd]] + W[:, ix['lowerarm_' + sd]] > .2); a = (P - h) @ d; give(q, 'knives_' + sd, ss(a, -.022, .022))
    if 'rag' in B:
        # the shirt's front hem, below the belt: free at the bottom, fading into the body at its sides and top
        z0, z1, y0, x1 = C.get('rag', (.99, .80, .0, .19)); k = .8 * ss(-P[:, 2], -z0, -z1) * ss(-P[:, 1], y0, y0 + .07) * (1 - ss(np.abs(P[:, 0]), x1 * .5, x1)); give(b0 & (P[:, 2] > z1 - .018) & (P[:, 2] < z0) & (k > 0), 'rag', k)
    # the legs inside the trousers move exactly as the cloth round them does
    for i in np.where(part == 6)[0]:
        q = b0 & (np.abs(P[:, 2] - P[i, 2]) < .035) & (np.abs(P[:, 0] - P[i, 0]) < .11) & (P[:, 0] * P[i, 0] > 0); W[i] = W[q].mean(0) if q.any() else W[i]
    # seams move as one, at most four bones a point
    key = np.round(P / 2e-4).astype(np.int64); _, inv = np.unique(np.concatenate([key, part[:, None]], 1), axis=0, return_inverse=True); inv = inv.ravel(); A = np.zeros((inv.max() + 1, nb)); np.add.at(A, inv, W); W = A[inv]; W /= W.sum(1, keepdims=True)
    kp = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, kp, 0, 1); W[W < .01] = 0; W /= W.sum(1, keepdims=True)
    o.vertex_groups.clear(); G = [o.vertex_groups.new(name=n) for n in names]
    for i, j in zip(*np.where(W > 0)): G[j].add([int(i)], float(W[i, j]), 'REPLACE')
    # where the generator had glued a sleeve to the shirt's side or a trouser leg, the few faces between them are cut away
    aw = W[:, [ix[n] for n in names if n.startswith(('hand_', 'lowerarm_', 'upperarm_', 'knives_'))]].sum(1); bb = bmesh.new(); bb.from_mesh(me); bb.verts.ensure_lookup_table()
    gone = [f for f in bb.faces if f.calc_center_median().z < 1.26 and max(aw[v.index] for v in f.verts) - min(aw[v.index] for v in f.verts) > .45 and all(b0[v.index] for v in f.verts)]
    bmesh.ops.delete(bb, geom=gone, context='FACES'); bb.to_mesh(me); bb.free(); print('CUT between sleeve and body', len(gone))
    print('WEIGHTS', o.name, 'jaw', int((W[:, ix['jaw']] > .01).sum()), 'knives', int((W[:, ix['knives_l']] > .01).sum()), int((W[:, ix['knives_r']] > .01).sum()), 'rag', int((W[:, ix['rag']] > .01).sum()) if 'rag' in ix else 0)
weights(m)
# ---- the far mesh
def only(*os_): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
def zones(o, plan, rest):
    """one zone after another is brought to its own number of triangles, all other points held still, so the seams between them stay shut"""
    only(o); me = o.data; V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); done = np.zeros(len(me.vertices), bool)
    for f, n in [*plan, (None, rest)]:
        V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); oth = np.zeros(len(V), bool)
        for g, _ in plan: oth |= g(V) if g is not f else False
        q = f(V) if f else ~oth; F_ = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F_); k = int(q[F_.reshape(-1, 3)].all(1).sum())
        if k <= n and f: continue
        vg = o.vertex_groups.new(name='zone'); vg.add([int(i) for i in np.where(q)[0]], 1, 'REPLACE'); d = o.modifiers.new('d', 'DECIMATE'); d.use_collapse_triangulate = True; d.vertex_group = 'zone'; d.vertex_group_factor = 1; d.ratio = (len(me.polygons) - k + n if f else min(len(me.polygons), sum(x for _, x in plan) + rest)) / len(me.polygons)
        bpy.ops.object.modifier_apply(modifier='d'); o.vertex_groups.remove(o.vertex_groups['zone']); 
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); F_ = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F_); F_ = F_.reshape(-1, 3); c = [f(V)[F_] for f, _ in plan]
    print("ZONES", [(int(x.all(1).sum()), int((x.any(1) & ~x.all(1)).sum()), n) for x, (_, n) in zip(c, plan)], 'rest', int((~np.any(c, 0)).all(1).sum()), rest, 'all', len(F_))
def split(o, parts):
    c = o.copy(); c.data = o.data.copy(); S.collection.objects.link(c); c.modifiers.clear(); c.parent = None; pa = attr(c.data, 'part', np.int32); b = bmesh.new(); b.from_mesh(c.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if pa[v.index] not in parts], context='VERTS'); b.to_mesh(c.data); b.free(); return c
src = split(m, (0, 4)); src.name = 'src_body'; lod = split(m, (0,)); lod.name = 'lod_body'
with bpy.data.libraries.load(farb) as (a, b): b.objects = list(a.objects)
fp = [o for o in b.objects if o]
for o in fp: S.collection.objects.link(o)
nf = sum(len(o.data.polygons) for o in fp); only(lod); bm = bmesh.new(); bm.from_mesh(lod.data); bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.co.z < 1.56], dist=.006)
# small loose bits do not carry at a distance
seen = set(); cr = []
for v0 in list(bm.verts):
    if v0 in seen: continue
    st, comp = [v0], []; seen.add(v0)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if len(comp) < 40: cr += comp
bmesh.ops.delete(bm, geom=cr, context='VERTS'); bm.to_mesh(lod.data); bm.free()
T_ = FT - nf; hd = lambda V: V[:, 2] > 1.85 * .855
zones(lod, [(hd, int(T_ * .24)), (lambda V: (abs(V[:, 0]) > .28) & (V[:, 2] > .67) & (V[:, 2] < .93), int(T_ * .11)), (lambda V: V[:, 2] < .09, int(T_ * .08))], int(T_ * .57)); lod.data.validate()
for l in list(lod.data.uv_layers): lod.data.uv_layers.remove(l)
al = [lod] + fp; Ps, Fs, Gs = [], [], []; off = 0
def arr(o): p = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', p); f = np.empty(len(o.data.polygons) * 3, np.int32); o.data.polygons.foreach_get('vertices', f); return p.reshape(-1, 3), f.reshape(-1, 3)
for o in al:
    p, f = arr(o); c = p[f].mean(1); g = np.zeros(len(f), int); g[c[:, 2] > 1.85 * .845] = 1
    if o.name.startswith('far_'): g[:] = 2 if 'teeth' in o.name else 3
    Ps.append(p); Fs.append(f + off); Gs.append(g); off += len(p)
t = out + '.far'; np.savez(t + '.npz', P=np.concatenate(Ps), F=np.concatenate(Fs), G=np.concatenate(Gs), S=np.array([1, 1.9, 2.2, .9]))
r = subprocess.run(['python3', '-I', HERE + '/unwrap2.py', t + '.npz', t + '.npy', str(FS), '4', '60'], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(r.stdout[-300:], r.stderr[-500:]); U = np.load(t + '.npy'); i = 0
for o in al: n = len(o.data.loops); o.data.uv_layers.new(name='UVMap'); o.data.uv_layers['UVMap'].data.foreach_set('uv', U[i:i + n].astype(np.float32).ravel()); o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True; i += n
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; bk = S.render.bake; bk.margin = 0; old = m.data.materials[0]; mat = bpy.data.materials.new('grin_lod'); mat.use_nodes = True; lod.data.materials.clear(); lod.data.materials.append(mat)
def emit(m_, on):
    n = m_.node_tree; p = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'); o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
    if on: e = n.nodes.new('ShaderNodeEmission'); e.name = 'E'; n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs[0]); n.links.new(e.outputs[0], o.inputs['Surface'])
    else: n.nodes.remove(n.nodes['E']); n.links.new(p.outputs[0], o.inputs['Surface'])
def target(m_, im):
    n = m_.node_tree; t = n.nodes.get('T') or n.nodes.new('ShaderNodeTexImage'); t.name = 'T'; t.image = im
    for x in n.nodes: x.select = x == t
    n.nodes.active = t
def sheet(kind, what, colour, smp, **kw):
    im = bpy.data.images.new('f_' + kind, FS, FS, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; got = None; S.cycles.samples = smp; Z = np.zeros(FS * FS * 4, np.float32)
    def grab(): px = np.empty(FS * FS * 4, np.float32); im.pixels.foreach_get(px); return px.reshape(FS, FS, 4).copy()
    if colour: emit(old, True)
    for ext, reach in ((.012, .035), (.03, .08), (.05, .2)):
        im.pixels.foreach_set(Z); bk.use_selected_to_active = True; bk.cage_extrusion = ext; bk.max_ray_distance = reach; target(mat, im); only(lod, src); bpy.ops.object.bake(type=what, use_clear=False, **kw); px = grab(); got = px if got is None else np.where(got[..., 3:] > .5, got, px)
    if colour: emit(old, False)
    bk.use_selected_to_active = False
    for o in fp:
        m_ = o.data.materials[0]; im.pixels.foreach_set(Z); target(m_, im); only(o)
        if colour: emit(m_, True)
        bpy.ops.object.bake(type=what, use_clear=False, **kw)
        if colour: emit(m_, False)
        px = grab(); got = np.where(px[..., 3:] > .5, px, got)
    if kind == 'nrm': bad = got[..., 2] < .55; got[bad, :3] = (.5, .5, 1)
    for _ in range(24):
        hole = got[..., 3] < .5; w = np.zeros((FS, FS, 1), np.float32); s = np.zeros((FS, FS, 4), np.float32)
        for ax_, d_ in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(got, d_, ax_); a_ = (q[..., 3:] > .5).astype(np.float32); s += q * a_; w += a_
        fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
    got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.03, .03, .03, 1) if colour else (.8, .8, .8, 1)
    if colour: c = np.clip(got[..., :3], 0, 1); got[..., :3] = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    bpy.data.images.remove(im); im = bpy.data.images.new('far_' + kind, FS, FS, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; got[..., 3] = 1; im.pixels.foreach_set(got.ravel()); im.scale(FS // 2, FS // 2); im.pack(); return im
nr = sheet('nrm', 'NORMAL', False, 4, normal_space='TANGENT'); rg = sheet('rough', 'ROUGHNESS', False, 4); co = sheet('col', 'EMIT', True, 6)
for o in al:
    if 'src' in o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers['src'])
only(lod, *fp); bpy.ops.object.join(); L = lod.data
for i in range(len(L.materials) - 1, 0, -1): L.materials.pop(index=i)
L.polygons.foreach_set('material_index', [0] * len(L.polygons)); nt = mat.node_tree; nt.nodes.remove(nt.nodes['T']); p = nt.nodes['Principled BSDF']; t = {}
for n, im in (('col', co), ('nrm', nr), ('rough', rg)): t[n] = nt.nodes.new('ShaderNodeTexImage'); t[n].image = im
nt.links.new(t['col'].outputs[0], p.inputs['Base Color']); nk = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t['nrm'].outputs[0], nk.inputs['Color']); nt.links.new(nk.outputs[0], p.inputs['Normal']); nt.links.new(t['rough'].outputs[0], p.inputs['Roughness']); p.inputs['Metallic'].default_value = 0
bpy.data.objects.remove(src, do_unlink=True); lod.name = L.name = 'grin_lod'; weights(lod); lod.parent = arm; lod.modifiers.new('Armature', 'ARMATURE').object = arm
for o in list(bpy.data.objects):
    if o not in (arm, m, lod): bpy.data.objects.remove(o, do_unlink=True)
print('NEAR', len(me.polygons), 'FAR', len(L.polygons), 'bones', len(B)); bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=out)
