# blender -b --factory-startup -P assemble.py -- <full.glb> <joints.json|guess> <out_dir> [near_tris far_tris] : the generated body, cleaned of what it got wrong (halo, teeth, hands),
# the made parts put in, one light mesh and one far mesh, each unwrapped as a whole and baked part by part from its own dense twin, then skinned.
import bpy, bmesh, sys, os, json, math, subprocess, time, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
import parts as X, J as JJ, weigh, cut; from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1 :]; src, jf, OUT = a[:3]; NEAR, FAR = (int(a[3]), int(a[4])) if len(a) > 4 else (19800, 5000); BASE = int(os.environ.get('BASE', 2048)); os.makedirs(OUT, exist_ok=True); t0 = time.time()
def log(*k): print('[asm]', round(time.time() - t0), *k, flush=True)
J = JJ.full(json.load(open(jf))) if jf != 'guess' else dict(JJ.GUESS)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; ms = [o for o in S.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); bpy.ops.object.join() if len(ms) > 1 else None; B = bpy.context.view_layer.objects.active; [bpy.data.objects.remove(o) for o in list(S.objects) if o is not B]
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons); k, c0 = cut.place(X.verts(B)); M = Matrix.Scale(k, 4) @ Matrix.Translation(tuple(-c0)); B.data.transform(M); B.name = 'hi_body'; B.data.update(); X.only(B)
bm = bmesh.new(); bm.from_mesh(B.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); bm.to_mesh(B.data); bm.free(); log('body', tri(B), 'scale', round(k, 4)); P = X.verts(B)
# ---- take out what the made parts replace
def drop(o, m):
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if all(m[v.index] for v in f.verts)], context='FACES'); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(o.data); b.free()
def crumbs(o, least):
    """Bits of the generated body that hang on nothing."""
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); seen = np.zeros(len(b.verts), bool); bad = []
    for v0 in b.verts:
        if seen[v0.index]: continue
        st, comp = [v0], []; seen[v0.index] = True
        while st:
            x = st.pop(); comp.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if not seen[y.index]: seen[y.index] = True; st.append(y)
        if len(comp) < least: bad += comp
    bmesh.ops.delete(b, geom=bad, context='VERTS'); b.to_mesh(o.data); b.free(); return len(bad)
edge = cut.slit(B, J, X); P = X.verts(B); gone = cut.gone(P, J, B); drop(B, gone); log('pieces', cut.biggest(B)); log('cut away', int(gone.sum()), 'crumbs', crumbs(B, 60), 'left', tri(B)); P = X.verts(B); tree = BVHTree.FromObject(B, bpy.context.evaluated_depsgraph_get())
# ---- the parts
cx, cz = J['crater'][0], J['crater'][2]
ha = X.halo(J['halo'], tris=2150)
ang = np.linspace(0, 2 * np.pi, 72, endpoint=False); GR = J.get('grow', [1.0])[0]; wr = lambda v, n=9: np.convolve(np.r_[v[-n:], v, v[:n]], np.hanning(n + 2)[1:-1] / np.hanning(n + 2)[1:-1].sum(), 'same')[n:-n]; e = X.egg(ang) * GR
RO = np.full(72, np.nan); YO = np.full(72, np.nan)      # where the skin is just outside the hole that was cut, and how deep
for i, f in enumerate(ang):
    q = np.abs((edge[:, 0] - f + np.pi) % (2 * np.pi) - np.pi) < .05
    if q.any(): RO[i], YO[i] = edge[q, 1].max(), cut.face(f)
ok = ~np.isnan(YO); RO = np.interp(ang, ang[ok], RO[ok], period=2 * np.pi); YO = cut.face(ang); log('rim', np.round(YO[::6], 3).tolist(), np.round(RO[::6], 2).tolist(), int(ok.sum())); RO = np.maximum(wr(RO, 3), 1.05) - .03; ring = wr(YO * .25 + cut.RIM * .75, 11); YO = YO - .006
per = lambda v: (lambda f: np.interp(np.asarray(f) % (2 * np.pi), np.r_[ang, 2 * np.pi], np.r_[v, v[0]]))
def SURF(x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); return per(ring)(np.arctan2(z - cz, x - cx))
cr = X.crater((cx, cz), SURF, grow=GR, out=lambda f: (per(RO)(f), per(YO)(f))); log('sewn', cut.weld(B, cr['lip'], J, X)); hands = {s: X.hand(J['wrist_' + s], 1 if s == 'l' else -1, seed=1 if s == 'l' else 5, d=tuple(J.get('hand_dir', (.30, -.58, -.76))), arm=np.array(J['elbow_' + s]) - np.array(J['wrist_' + s])) for s in 'lr'}
for s in 'lr': J['handtip_' + s] = list(map(float, hands[s]['knuckle'])); J['fingertip_' + s] = list(map(float, hands[s]['tip']))
near = {'halo': [ha[1]], 'crater': [cr['lo'][0]], 'teeth': [cr['lo'][1]]}; far = {'halo': [ha[2]], 'crater': [cr['far'][0]], 'teeth': [cr['far'][1]]}; hi_ = {'halo': [ha[0]], 'crater': [cr['hi'][0]], 'teeth': [cr['hi'][1]], 'body': [B]}
for s in 'lr': near['hand_' + s] = [hands[s]['lo'][0]]; near['claws_' + s] = [hands[s]['lo'][1]]; far['hand_' + s] = hands[s]['far']; hi_['hand_' + s] = [hands[s]['hi'][0]]; hi_['claws_' + s] = [hands[s]['hi'][1]]
extra = cut.extra(J, B, X) if hasattr(cut, 'extra') else {}
for k_, (h_, l_, f_) in extra.items(): hi_[k_], near[k_], far[k_] = h_, l_, f_
n_parts = sum(tri(o) for v in near.values() for o in v); f_parts = sum(tri(o) for v in far.values() for o in v); log('parts', n_parts, 'far', f_parts)
if os.environ.get('STOP') == 'parts': [bpy.data.objects.remove(o) for v in list(near.values()) + list(far.values()) for o in v]; bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/parts.blend'); sys.exit()
# ---- the light bodies
def light(n, name):
    c = B.copy(); c.data = B.data.copy(); c.name = c.data.name = name; S.collection.objects.link(c); b = bmesh.new(); b.from_mesh(c.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=6e-5); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); b.to_mesh(c.data); b.free()
    if tri(c) > 90000: X.apply(c, 'DECIMATE', ratio=90000 / tri(c), use_collapse_triangulate=True)
    hidden(c); g = c.vertex_groups.new(name='keep'); w = cut.keep(X.verts(c), J)
    for i, v in enumerate(w):
        if v > .01: g.add([i], float(v), 'REPLACE')
    X.apply(c, 'DECIMATE', ratio=n / tri(c), use_collapse_triangulate=True, vertex_group='keep', vertex_group_factor=1.0, invert_vertex_group=True) if tri(c) > n else None; c.vertex_groups.clear(); X.apply(c, 'TRIANGULATE'); return c
def hidden(o):
    """Faces no light can reach are never seen: drop them."""
    me = o.data; tr = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); r = np.random.default_rng(1); D = r.normal(size=(70, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D = [Vector(d) for d in D]; bad = set()
    for p in me.polygons:
        c, n = p.center, p.normal; s = 0
        for d in D:
            if d.dot(n) > .08 and tr.ray_cast(c + n * 4e-4, d, 4)[0] is None:
                s += 1
                if s >= 3: break
        if s < 3: bad.add(p.index)
    b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); kill = [b.faces[i] for i in bad if all(f.index in bad for e in b.faces[i].edges for f in e.link_faces)]; bmesh.ops.delete(b, geom=kill, context='FACES'); b.to_mesh(me); b.free(); log('hidden', len(kill), 'of', len(bad)); crumbs(o, 24)
near['body'] = [light(NEAR - n_parts, 'body')]; far['body'] = [light(FAR - f_parts, 'body_far')]; log('light bodies', tri(near['body'][0]), tri(far['body'][0]))
# ---- one layout for each: what the eye goes to gets more of it
DENS = {'body': 1.0, 'halo': 1.45, 'crater': 2.0, 'teeth': 2.1, 'hand_l': 1.75, 'hand_r': 1.75, 'claws_l': 1.6, 'claws_r': 1.6, 'foot_l': 1.15, 'foot_r': 1.15}
def layout(sets, name, size, pad, cost):
    V, F, n, sl = [], [], 0, []
    for i, (k_, L) in enumerate(sorted(sets.items())):
        for o in L:
            p = X.verts(o); d = DENS.get(k_, 1.3); p = cut.stretch(p, J) if k_ == 'body' else p * d; f = np.empty(len(o.data.polygons) * 3, np.int32); o.data.polygons.foreach_get('vertices', f); V.append(p + [i * 20, 0, 0]); F.append(f.reshape(-1, 3) + n); n += len(p); sl.append((o, len(f) // 3))
    np.savez(f'{OUT}/{name}.npz', P=np.concatenate(V).astype(np.float32), F=np.concatenate(F)); r = subprocess.run(['python3', '-I', HERE + '/unwrap2.py', f'{OUT}/{name}.npz', f'{OUT}/{name}.npy', str(size), str(pad), str(cost)], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); log(name, r.stdout.strip(), r.stderr[-300:]); U = np.load(f'{OUT}/{name}.npy').astype(np.float32); q = 0
    for o, m in sl:
        me = o.data
        for l in list(me.uv_layers): me.uv_layers.remove(l)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', U[q : q + m * 3].ravel()); q += m * 3; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        if me.has_custom_normals: X.only(o); bpy.ops.mesh.customdata_custom_splitnormals_clear()
layout(near, 'near', BASE, 7, 40); layout(far, 'far', 1024, 7, 60)
# ---- bakes
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.use_selected_to_active = True; S.render.bake.margin = 0; S.render.bake.use_clear = False
REACH = {'body': ((.010, .03), (.03, .09)), 'crater': ((.012, .03), (.03, .08)), 'teeth': ((.004, .010), (.008, .02)), 'halo': ((.005, .014), (.012, .035)), 'hand_l': ((.004, .011), (.010, .03)), 'hand_r': ((.004, .011), (.010, .03)), 'claws_l': ((.003, .009), (.006, .02)), 'claws_r': ((.003, .009), (.006, .02)), 'foot_l': ((.005, .013), (.012, .03)), 'foot_r': ((.005, .013), (.012, .03))}
def emission(on):
    for m in {s.material for L in hi_.values() for o in L for s in o.material_slots if s.material}:
        n = m.node_tree; p = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'); t = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
        if on: e_ = n.nodes.new('ShaderNodeEmission'); e_.name = 'tmp'; q = p.inputs['Base Color']; n.links.new(q.links[0].from_socket, e_.inputs['Color']) if q.is_linked else e_.inputs['Color'].__setattr__('default_value', q.default_value); n.links.new(e_.outputs[0], t.inputs['Surface'])
        else: n.links.new(p.outputs[0], t.inputs['Surface']); n.nodes.remove(n.nodes['tmp'])
def bake(sets, name, size, soft=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t; ims = {}
    for L in sets.values():
        for o in L: o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
    for kind, what, colour, smp in (('nrm', 'NORMAL', False, 8), ('rough', 'ROUGHNESS', False, 2), ('col', 'EMIT', True, 8)):
        S.cycles.samples = smp; emission(True) if colour else None; acc = np.zeros((size, size, 4), np.float32)
        for k_, L in sets.items():
            for o in L:
                for out, far_ in REACH.get(k_, REACH['body']):
                    if name.endswith('lod'): out, far_ = out * 1.7, far_ * 1.7
                    im = bpy.data.images.new('b', size, size, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0); t.image = im; S.render.bake.cage_extrusion = out; S.render.bake.max_ray_distance = far_; bpy.ops.object.select_all(action='DESELECT'); [h.select_set(True) for h in hi_[k_]]; o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type=what, use_clear=False, **({'normal_space': 'TANGENT'} if kind == 'nrm' else {})); px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4); new_ = (px[..., 3] > .5) & (acc[..., 3] < .5)
                    if kind == 'nrm': new_ &= px[..., 2] > .5
                    acc[new_] = px[new_]; acc[new_, 3] = 1; bpy.data.images.remove(im)
        emission(False) if colour else None; cover = (acc[..., 3] > .5).mean()
        if colour: c = np.clip(acc[..., :3], 0, 1); acc[..., :3] = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
        for _ in range(40):   # spread each patch outwards
            hole = acc[..., 3] < .5
            if not hole.any(): break
            w = np.zeros((size, size, 1), np.float32); s_ = np.zeros((size, size, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(acc, d, ax); u = (q[..., 3:] > .5).astype(np.float32); s_ += q * u; w += u
            fill = hole & (w[..., 0] > 0); acc[fill] = (s_ / np.maximum(w, 1))[fill]; acc[fill, 3] = 1
        acc[acc[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1); np.save(f'{OUT}/{name}_{kind}.npy', acc[..., :3]); im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; acc[..., 3] = 1; im.pixels.foreach_set(acc.ravel()); im.filepath_raw = f'{OUT}/{name}_{kind}.png'; im.file_format = 'PNG'; im.save(); (im.scale(size // 2, size // 2) if name.endswith('lod') else None); im.pack(); n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; ims[kind] = n; nt.nodes.active = t; log(name, kind, 'covered', round(float(cover), 2))
    nt.nodes.remove(t); nt.links.new(ims['col'].outputs[0], bs.inputs['Base Color']); k_ = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(ims['nrm'].outputs[0], k_.inputs['Color']); nt.links.new(k_.outputs[0], bs.inputs['Normal']); nt.links.new(ims['rough'].outputs[0], bs.inputs['Roughness']); bs.inputs['Metallic'].default_value = 0; nt.nodes.active = ims['col']
bake(near, 'eclipsed', BASE); bake(far, 'eclipsed_lod', 1024)
# ---- join, skin, save
arm = JJ.armature(J); done = []
for sets, name in ((near, 'eclipsed'), (far, 'eclipsed_lod')):
    objs, part = [], []
    for k_, L in sets.items():
        for o in L: part += cut.label(X.verts(o), J, X.edges(o)) if k_ == 'body' else [k_] * len(o.data.vertices); objs.append(o)
    X.only(objs[0]); [o.select_set(True) for o in objs]; bpy.ops.object.join(); o = objs[0]; o.name = o.data.name = name; o.data.validate(); PARTS = ['robe', 'sleeve_l', 'sleeve_r', 'head', 'foot_l', 'foot_r', 'crater', 'teeth', 'halo', 'hand_l', 'hand_r', 'claws_l', 'claws_r']; q = o.data.attributes.new('part', 'INT', 'POINT'); q.data.foreach_set('value', [PARTS.index(k) for k in part]); weigh.bind(o, arm, J, part); done.append(o); log(name, tri(o), 'tris', len(o.data.vertices), 'verts')
for L in hi_.values():
    for o in L: bpy.data.objects.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True); json.dump({k: [float(x) for x in np.ravel(v)] for k, v in J.items()}, open(f'{OUT}/joints.json', 'w'), indent=1); arm['hollow'] = '{}'; bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/far.blend'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/still.glb', export_image_format='JPEG', export_jpeg_quality=95, export_animations=False); log('saved')
