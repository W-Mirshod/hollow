# blender -b --factory-startup -P model.py -- full.glb picks.json out.blend triangles size : the generated body made game-light, with the
# grin's modelled mouth, blades and nails in place of what the generator melted, all on one mesh with one texture.
# picks.json: what was traced on pic.png (see mouth.py). Textures: pic.png (the picture as the generator cropped it), inner.png, rust.png.
import bpy, bmesh, sys, os, json, math, subprocess, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import cam, mouth
full, pk, out, TRIS, SIZE = sys.argv[sys.argv.index('--') + 1:]; TRIS, SIZE = int(TRIS), int(SIZE)
K = json.load(open(pk)); HT = K.get('height', 1.85); TEX = os.path.dirname(os.path.abspath(pk)) + '/'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=full); S = bpy.context.scene
for o in list(S.objects):
    if o.type != 'MESH' or 'strands' in o.name: bpy.data.objects.remove(o, do_unlink=True)
hi = max(S.objects, key=lambda o: len(o.data.vertices))
for o in list(S.objects):
    if o != hi: bpy.data.objects.remove(o, do_unlink=True)
def only(*os_):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
only(hi); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); hi.name = 'hi_body'
def verts(me): v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); return v.reshape(-1, 3)
def faces3(me): f = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', f); return f.reshape(-1, 3)
V = verts(hi.data); lo, hh = V.min(0), V.max(0)
if 'floor' in K: lo[2] = K['floor']
mm = (hh[2] - lo[2]) / HT / 1000; print('MM', mm, 'box', lo.round(3), hh.round(3))
b = bmesh.new(); b.from_mesh(hi.data); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(hi.data); b.free(); V = verts(hi.data); F = faces3(hi.data)

# ---- where the generator modelled what is better painted (the sewn lips, the nostrils' pit), the surface is ironed flat
def inpoly(p, poly):
    poly = np.asarray(poly, float); x, y = p[:, 0], p[:, 1]; c = np.zeros(len(p), bool); j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]; xj, yj = poly[j]; c ^= ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi); j = i
    return c
if K.get('iron'):
    b = bmesh.new(); b.from_mesh(hi.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6); b.verts.ensure_lookup_table(); P = np.array([v.co for v in b.verts]); uv = cam.uv(P)
    for poly, n in K['iron']:
        q = [b.verts[i] for i in np.where(inpoly(uv, poly) & (P[:, 1] < np.median(P[:, 1])))[0]]
        for _ in range(n): bmesh.ops.smooth_vert(b, verts=q, factor=.5, use_axis_x=False, use_axis_y=True, use_axis_z=False)   # in depth only: the picture stays where it is
        print('IRONED', len(q))
    b.to_mesh(hi.data); b.free(); hi.data.polygons.foreach_set('use_smooth', [True] * len(hi.data.polygons))
    if hi.data.has_custom_normals: only(hi); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    V = verts(hi.data); F = faces3(hi.data)

# ---- the head's surface, the mouth on it
z_of = lambda v: float(cam.at(0, v, -.06)[2]); H = mouth.Head(V, F, z_of(K['head_z'][1]), z_of(K['head_z'][0])); M, info = mouth.build(H, K, mm)
parts = []      # (name, verts, faces, uv 0..1, jaw share, image)
for n, (v, f, u, j) in M.items():
    parts.append((n, v, f, u if n == 'maw' else np.stack([(u[:, 0] + .5) / 2048, 1 - (u[:, 1] + .5) / 2048], -1), j, 'inner' if n == 'maw' else 'pic'))
bvh = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(f) for f in F])
def ray(u, v):
    q = cam.at(u, v, 0.0); o = Vector((0, -cam.D, 0)); h = bvh.ray_cast(o, (Vector(q) - o).normalized()); return h
# ---- nails: a head and a shaft, driven in at a slant
nail = mouth.Part('nails')
def tube(part, pts, rs, sides, u0, u1, jaw=0, cap=True, phase=0):
    n = len(pts); V_, U_ = [], []; pts = [Vector(p) for p in pts]
    d0 = (pts[1] - pts[0]).normalized(); x = d0.orthogonal().normalized()
    for i, (p, r) in enumerate(zip(pts, rs)):
        d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized(); x = (x - d * x.dot(d)).normalized(); y = d.cross(x)
        for k in range(sides): a = 2 * math.pi * (k + phase) / sides; V_.append(p + x * math.cos(a) * r + y * math.sin(a) * r); U_.append((u0 + (u1 - u0) * k / sides, i / (n - 1)))
    f = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(n - 1) for k in range(sides)]
    if cap: f += [tuple(range(sides))[::-1], tuple((n - 1) * sides + k for k in range(sides))]
    part.add([tuple(v) for v in V_], f, U_, jaw)
rng = np.random.default_rng(3)
for q in K.get('nails', []):
    h = ray(q[0], q[1])
    if not h[0]: continue
    nrm = h[1] if h[1].dot(Vector((0, -1, 0))) > 0 else -h[1]; L = (q[2] if len(q) > 2 else 13) * mm
    d = (nrm + Vector((float(rng.normal(0, .22)), 0, float(rng.normal(.12, .22))))).normalized() if len(q) < 5 else Vector((q[3], -.25, -q[4])).normalized()
    p = h[0]; w = K.get('nail_r', 1.5) * mm; a = float(rng.uniform(0, .8)); tube(nail, [p - d * 3 * mm, p + d * L, p + d * (L + .4 * mm), p + d * (L + 1.8 * mm)], [w, w, w * 2.5, w * 2.3], 5, a, a + .15)
# ---- blades, traced: stations of [spine u, v, edge u, v] from the handle to the tip; wedge cross-section
blade = mouth.Part('blades'); info['blades'] = []
uvV = cam.uv(V)
for bi, q in enumerate(K.get('blades', [])):
    st = np.array(q['st'], float); y0, y1 = q['y']; n = len(st); T = q.get('t', 3.6) * mm; V_, U_ = [], []; A = cam.at(st[0, ::2].mean(), st[0, 1::2].mean(), y0); B = cam.at(st[-1, ::2].mean(), st[-1, 1::2].mean(), y1); ax = Vector(B - A).normalized()
    g = V[inpoly(uvV, K['cut'][bi])]; g = g - np.array(ax) * ((g - g.mean(0)) @ np.array(ax))[:, None]; wd = Vector(np.linalg.eigh(np.cov(g.T))[1][:, 2]); wd = (wd - ax * wd.dot(ax)).normalized()      # which way the generated blade is broad
    way = np.r_[0, np.cumsum(np.hypot(*np.diff(st[:, :2] + st[:, 2:], axis=0).T))]; way /= way[-1]
    for i, (su, sv, eu, ev) in enumerate(st):
        y = y0 + (y1 - y0) * way[i]; s, e = Vector(cam.at(su, sv, y)), Vector(cam.at(eu, ev, y)); c = (s + e) / 2; t_ = ((c - Vector((0, -cam.D, 0))).cross(ax)).normalized(); d = wd if wd.dot(t_) > 0 else -wd; k_ = max(d.dot(t_), .55)
        h_ = d * (e - s).dot(t_) / k_ / 2; s, e = c - h_, c + h_; s, e = (s, e) if i else (s - ax * 16 * mm, e - ax * 16 * mm)        # the first pair is sunk in the handle
        w = d.cross(ax).normalized() * (T / 2) * (1 if i < n - 1 else .3); V_ += [s - w, e, s + w]; U_ += [(su, sv), (eu, ev), (su, sv)]
    print('BLADE', bi, 'length mm', round((B - A).__abs__().max() / mm) if 0 else round(float(np.linalg.norm(B - A)) / mm), 'seen', round(d.dot(t_), 2), 'points', len(g))
    f = []
    for i in range(n - 1): a, c = i * 3, i * 3 + 3; f += [(a, a + 1, c + 1, c), (a + 1, a + 2, c + 2, c + 1), (a + 2, a, c, c + 2)]
    f += [(0, 2, 1), ((n - 1) * 3, (n - 1) * 3 + 1, (n - 1) * 3 + 2)]
    nm = (Vector(V_[1]) - Vector(V_[0])).cross(Vector(V_[3]) - Vector(V_[0]))
    if nm.dot(Vector(V_[0]) - Vector(V_[2])) < 0: f = [x[::-1] for x in f]
    U_ = np.array(U_); blade.add([tuple(v) for v in V_], f, np.stack([(U_[:, 0] + .5) / 2048, 1 - (U_[:, 1] + .5) / 2048], -1), 0); info['blades'].append([list(A), list(B)])
for p, im in ((nail, 'rust'), (blade, 'pic')):
    if p.n: v, f, u, j = p.done(); parts.append((p.name, v, f, u, j, im))
# ---- a withered leg inside each trouser leg, seen through the holes; its skin is the belly's
lg = mouth.Part('legs'); feet = V[V[:, 2] < lo[2] + .1 * (hh[2] - lo[2])]; cx = float(feet[:, 0].min() + feet[:, 0].max()) / 2; me_ = 1000 * mm
for sg in (1, -1):
    pts, rs = [], []
    for z, r in ((.74, .048), (.62, .043), (.545, .043), (.49, .045), (.41, .038), (.28, .035), (.13, .028)):
        x = float(np.interp(z, [.105, .5, .92], [.178, .13, .095])) * sg * me_ + cx; zz = lo[2] + z * me_; m_ = (abs(V[:, 0] - x) < .05 * me_) & (abs(V[:, 2] - zz) < .03 * me_); pts.append((x, float(np.percentile(V[m_, 1], 3) + np.percentile(V[m_, 1], 97)) / 2 - .012 * me_, zz)); rs.append(r * me_)
    tube(lg, pts, rs, 8, 0, 1)
v, f, u, j = lg.done(); u = np.stack([(995 + 70 * (1 - np.abs(2 * u[:, 0] - 1)) + .5) / 2048, 1 - (740 + 130 * u[:, 1] + .5) / 2048], -1); parts.append(('legs', v, f, u, j, 'pic'))
far = [(n, v, f, u if n == 'maw' else np.stack([(u[:, 0] + .5) / 2048, 1 - (u[:, 1] + .5) / 2048], -1), j, 'inner' if n == 'maw' else 'pic') for n, (v, f, u, j) in mouth.build(H, K, mm, far=True)[0].items()] + [p for p in parts if p[0] == 'blades']
def image(n): return bpy.data.images.get(n) or (lambda i: (setattr(i, 'name', n), i)[1])(bpy.data.images.load(TEX + n + '.png'))
def lit(name, im, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(im); t.extension = 'EXTEND'; uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'src'; nt.links.new(uv.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], p.inputs['Base Color'])
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .5; b.inputs['Distance'].default_value = .0010; bw = nt.nodes.new('ShaderNodeRGBToBW'); nt.links.new(t.outputs[0], bw.inputs[0]); nt.links.new(bw.outputs[0], b.inputs['Height']); nt.links.new(b.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = rough; return m
ROUGH = {'gums': .34, 'teeth': .38, 'maw': .42, 'nails': .7, 'blades': .52, 'legs': .6}
# ---- the light body
body = hi.copy(); body.data = hi.data.copy(); body.name = 'body'; S.collection.objects.link(body); only(body)
b = bmesh.new(); b.from_mesh(body.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5 * 2); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); b.to_mesh(body.data); b.free()
def dec(o, n, vg=None):
    only(o); t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if t <= n: return
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / t; d.use_collapse_triangulate = True
    if vg: d.vertex_group = vg; d.vertex_group_factor = K.get('keep', 5); d.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')
dec(body, 120000); me = body.data; me.update()
# faces no light reaches are never seen
tr = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get()); D = np.random.default_rng(1).normal(size=(110, 3)); dirs = [Vector(d / np.linalg.norm(d)) for d in D]; bad = set()
for p in me.polygons:
    c, n = p.center, p.normal; seen = 0
    for d in dirs:
        if d.dot(n) > .08 and tr.ray_cast(c + n * 2e-4, d, 3)[0] is None:
            seen += 1
            if seen >= 5: break
    if seen < 5: bad.add(p.index)
# the mouth's opening and the melted blades go
P = verts(me); uv = cam.uv(P); th = np.arctan2(P[:, 0] - H.ax[0], -(P[:, 1] - H.ax[1])); rad_ = np.hypot(P[:, 0] - H.ax[0], P[:, 1] - H.ax[1])
ts = np.array(info['ts']); zt = np.interp(th, ts, info['ztop']); zb = np.interp(th, ts, info['zbot']); inside = (th > ts[0]) & (th < ts[-1]) & (P[:, 2] < zt - .8 * mm) & (P[:, 2] > zb + .8 * mm) & (rad_ > .45 * H.r(th, P[:, 2]))
cut = np.zeros(len(P), bool)
for q in K.get('cut', []): cut |= inpoly(uv, q)
b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); b.verts.ensure_lookup_table()
kill = [f for f in b.faces if all(inside[v.index] for v in f.verts) or any(cut[v.index] for v in f.verts) or (f.index in bad and all(g.index in bad for e in f.edges for g in e.link_faces))]
print('CUT mouth', int(inside.sum()), 'blades', int(cut.sum()), 'hidden', len(bad), 'faces gone', len(kill)); bmesh.ops.delete(b, geom=kill, context='FACES')
seen = set(); crumbs = []
for v0 in b.verts:
    if v0 in seen: continue
    st, comp = [v0], []; seen.add(v0)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if len(comp) < K.get('crumb', 60): crumbs += comp
bmesh.ops.delete(b, geom=crumbs, context='VERTS'); print('CRUMBS', len(crumbs))
# the opening's edge is pulled onto the traced line and turned in under it, a lip of skin over the gums
b.verts.ensure_lookup_table(); n_ = 0
for v in b.verts:
    if not v.is_boundary: continue
    t = math.atan2(v.co.x - H.ax[0], -(v.co.y - H.ax[1]))
    if not ts[0] - .05 < t < ts[-1] + .05 or v.co.y > H.ax[1] + .03: continue
    a, c = np.interp(t, ts, info['ztop']), np.interp(t, ts, info['zbot'])
    if min(abs(v.co.z - a), abs(v.co.z - c)) > 9 * mm: continue
    z = a if abs(v.co.z - a) < abs(v.co.z - c) else c; q = H.p(t, z, -1.0 * mm); r0 = math.hypot(v.co.x - H.ax[0], v.co.y - H.ax[1]); k = min(1, max(.0, 1)); v.co = v.co.lerp(Vector(q), .85); n_ += 1
print('RIM verts', n_); b.to_mesh(me); b.free(); me.update()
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
# scale to metres, feet on the floor, between the feet
g = V[(V[:, 2] > lo[2] + .50 * (hh[2] - lo[2])) & (V[:, 2] < lo[2] + .56 * (hh[2] - lo[2])) & (abs(V[:, 0] - cx) < .09)]; cy = float(np.percentile(g[:, 1], 3) + np.percentile(g[:, 1], 97)) / 2; print('CENTRE', cx, cy); k = .001 / mm; X = Matrix.Scale(k, 4) @ Matrix.Translation((-cx, -cy, -float(lo[2])))
def solid(n, v, f, u, j, im):
    m2 = bpy.data.meshes.new(n); m2.from_pydata([tuple(x) for x in v], [], f); l = m2.uv_layers.new(name='src'); li = np.empty(len(m2.loops), np.int32); m2.loops.foreach_get('vertex_index', li); l.data.foreach_set('uv', u[li].astype(np.float32).ravel()); m2.materials.append(lit(n, im, ROUGH[n]))
    a = m2.attributes.new('jaw_w', 'FLOAT', 'POINT'); a.data.foreach_set('value', j.astype(np.float32)); bb = bmesh.new(); bb.from_mesh(m2); bmesh.ops.triangulate(bb, faces=bb.faces); bb.to_mesh(m2); bb.free(); a = m2.attributes.new('part', 'INT', 'POINT'); a.data.foreach_set('value', [['gums', 'teeth', 'maw', 'nails', 'blades', 'legs'].index(n) + 1] * len(m2.vertices))
    o = bpy.data.objects.new('p_' + n, m2); S.collection.objects.link(o); m2.transform(X); m2.polygons.foreach_set('use_smooth', [n != 'blades'] * len(m2.polygons)); return o
objs = [solid(*p) for p in parts]; np_ = sum(len(o.data.polygons) for o in objs); print('PARTS', {o.name: len(o.data.polygons) for o in objs})
fo = [solid(*p) for p in far]; print('FAR PARTS', {o.name: len(o.data.polygons) for o in fo})      # kept in a file of their own for the far mesh
for o in fo: o.name = 'far_' + o.name.split('.')[0][2:]
bpy.data.libraries.write(out.replace('.blend', '_far.blend'), set(fo), fake_user=True)
for o in fo: bpy.data.objects.remove(o, do_unlink=True)
for o in (hi, body): o.data.transform(X)
Y = lambda p: list(X @ Vector(p))
info['pivot_m'] = Y(info['pivot']); info['axis_m'] = Y((H.ax[0], H.ax[1], 0)); info['blades_m'] = [[Y(a), Y(c)] for a, c in info['blades']]; info['X'] = [list(r) for r in X]
info['ztop_m'] = [Y((0, 0, z))[2] for z in info['ztop']]; info['zbot_m'] = [Y((0, 0, z))[2] for z in info['zbot']]; info['zbite_m'] = [Y((0, 0, z))[2] for z in info['zbite']]; json.dump(info, open(out.replace('.blend', '_info.json'), 'w'), indent=1)
# where the triangles go: the head and the hands first
q = K.get('hand_x', .30); T_ = TRIS - np_; hd = lambda V: V[:, 2] > HT * .855
zones(body, [(lambda V: hd(V) & (V[:, 1] < .0), int(T_ * .34)), (lambda V: hd(V) & (V[:, 1] >= .0), int(T_ * .035)), (lambda V: (abs(V[:, 0]) > .28) & (V[:, 2] > HT * .36) & (V[:, 2] < HT * .505), int(T_ * .15)), (lambda V: V[:, 2] < .075, int(T_ * .05))], int(T_ * .425))
dec(body, T_); body.vertex_groups.clear(); print('BODY', len(me.polygons), 'head', sum(p.center.z > HT * .862 for p in me.polygons), 'hands', sum(abs(p.center.x) > q for p in me.polygons))
if me.has_custom_normals: only(body); bpy.ops.mesh.customdata_custom_splitnormals_clear()
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); a = me.attributes.new('part', 'INT', 'POINT'); a.data.foreach_set('value', [0] * len(me.vertices)); a = me.attributes.new('jaw_w', 'FLOAT', 'POINT'); a.data.foreach_set('value', [0.0] * len(me.vertices))
# ---- one layout for all: the face gets K.face times the texels of the clothes
for l in list(me.uv_layers): me.uv_layers.remove(l)
al = [body] + objs; Ps, Fs, Gs = [], [], []; off = 0
for o in al:
    o.data.validate(); p_, f_ = verts(o.data), faces3(o.data); c = p_[f_].mean(1); g = np.zeros(len(f_), int); g[c[:, 2] > HT * .845] = 1; g[(abs(c[:, 0]) > q) & (c[:, 2] < HT * .5) & (c[:, 2] > HT * .3)] = 2
    if o.name in ('p_teeth', 'p_gums'): g[:] = 3
    if o.name == 'p_maw': g[:] = 4
    if o.name == 'p_blades': g[:] = 2
    if o.name == 'p_nails': g[:] = 4
    if o.name == 'p_legs': g[:] = 5
    Ps.append(p_); Fs.append(f_ + off); Gs.append(g); off += len(p_)
sc = K.get('texels', [1, 1.9, 1.25, 2.4, .9, .5]); np.savez(out + '.npz', P=np.concatenate(Ps), F=np.concatenate(Fs), G=np.concatenate(Gs), S=np.array(sc))
r = subprocess.run(['python3', '-I', HERE + '/unwrap2.py', out + '.npz', out + '.npy', str(SIZE), '5', str(K.get('cost', 12))], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(r.stdout[-300:], r.stderr[-600:]); U = np.load(out + '.npy'); i = 0
for o in al: n = len(o.data.loops); l = o.data.uv_layers.new(name='UVMap'); o.data.uv_layers['UVMap'].data.foreach_set('uv', U[i:i + n].astype(np.float32).ravel()); o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True; i += n
# ---- bake: the body from the full model, the parts from their own textures, onto one sheet
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; bk = S.render.bake; bk.margin = 0
hm = [s.material for s in hi.material_slots][0]; bm_ = bpy.data.materials.new('skin'); bm_.use_nodes = True; me.materials.clear(); me.materials.append(bm_); me.polygons.foreach_set('material_index', [0] * len(me.polygons))
def emit(m, on):
    n = m.node_tree; p = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED'); o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL')
    if on: e = n.nodes.new('ShaderNodeEmission'); e.name = 'E'; n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs[0]); n.links.new(e.outputs[0], o.inputs['Surface'])
    else: n.nodes.remove(n.nodes['E']); n.links.new(p.outputs[0], o.inputs['Surface'])
def target(m, im):
    n = m.node_tree; t = n.nodes.get('T') or n.nodes.new('ShaderNodeTexImage'); t.name = 'T'; t.image = im
    for x in n.nodes: x.select = x == t
    n.nodes.active = t
def sheet(kind, what, colour, smp, **kw):
    im = bpy.data.images.new('t_' + kind, SIZE, SIZE, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; got = None
    S.cycles.samples = smp
    def grab(): px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px); return px.reshape(SIZE, SIZE, 4).copy()
    if colour: emit(hm, True)
    for ext, reach in ((.006, .016), (.012, .035), (.03, .08)):
        im.pixels.foreach_set(np.zeros(SIZE * SIZE * 4, np.float32)); bk.use_selected_to_active = True; bk.cage_extrusion = ext; bk.max_ray_distance = reach; target(bm_, im); only(body, hi); bpy.ops.object.bake(type=what, use_clear=False, **kw); px = grab(); got = px if got is None else np.where(got[..., 3:] > .5, got, px)
    if colour: emit(hm, False)
    bk.use_selected_to_active = False
    for o in objs:
        m = o.data.materials[0]; im.pixels.foreach_set(np.zeros(SIZE * SIZE * 4, np.float32)); target(m, im); only(o)
        if colour: emit(m, True)
        bpy.ops.object.bake(type=what, use_clear=False, **kw)
        if colour: emit(m, False)
        px = grab(); got = np.where(px[..., 3:] > .5, px, got)
    if kind == 'nrm': bad = got[..., 2] < .55; got[bad, :3] = (.5, .5, 1)
    for _ in range(28):
        hole = got[..., 3] < .5; w = np.zeros((SIZE, SIZE, 1), np.float32); s = np.zeros((SIZE, SIZE, 4), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q_ = np.roll(got, d, ax); a = (q_[..., 3:] > .5).astype(np.float32); s += q_ * a; w += a
        fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
    got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (.03, .03, .03, 1) if colour else (.8, .8, .8, 1)
    if colour: c = np.clip(got[..., :3], 0, 1); got[..., :3] = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    bpy.data.images.remove(im); im = bpy.data.images.new(kind, SIZE, SIZE, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; got[..., 3] = 1; im.pixels.foreach_set(got.ravel()); im.filepath_raw = out.replace('.blend', f'_{kind}.png'); im.file_format = 'PNG'; im.save(); im.pack(); print('BAKED', kind); return im
nr = sheet('nrm', 'NORMAL', False, 4, normal_space='TANGENT'); rg = sheet('rough', 'ROUGHNESS', False, 4); co = sheet('col', 'EMIT', True, 6)
# ---- one mesh, one material
only(body, *objs)
for o in al:
    if 'src' in o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers['src'])
bpy.ops.object.join(); me = body.data; nt = bm_.node_tree; nt.nodes.remove(nt.nodes['T']); p = nt.nodes['Principled BSDF']
for i in range(len(me.materials) - 1, 0, -1): me.materials.pop(index=i)
me.polygons.foreach_set('material_index', [0] * len(me.polygons))
t = {}
for n, im in (('col', co), ('nrm', nr), ('rough', rg)): t[n] = nt.nodes.new('ShaderNodeTexImage'); t[n].image = im
nt.links.new(t['col'].outputs[0], p.inputs['Base Color']); nk = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t['nrm'].outputs[0], nk.inputs['Color']); nt.links.new(nk.outputs[0], p.inputs['Normal']); nt.links.new(t['rough'].outputs[0], p.inputs['Roughness']); p.inputs['Metallic'].default_value = 0
bpy.data.objects.remove(hi, do_unlink=True); bpy.data.orphans_purge(do_recursive=True); print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts')
bpy.ops.wm.save_as_mainfile(filepath=out); bpy.ops.export_scene.gltf(filepath=out.replace('.blend', '.glb'), export_image_format='JPEG', export_jpeg_quality=95)
