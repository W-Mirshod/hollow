# blender -b -P lowpoly_d.py -- full.glb out.blend height tris low_cfg.json : cuts the generated hands and feet off, sews the modelled ones on, lengthens limbs and neck, then one closed-looking, hidden-face-free light mesh + the full model kept as the bake source
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, H, T, *EX = sys.argv[sys.argv.index('--') + 1 :]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json
CFG = json.load(open(EX[0])) if EX else {}  # rope: points of its line, metres; keep: where the triangles go
H = float(H)
T = int(T)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene
hi = [o for o in S.objects if o.type == 'MESH' and 'strands' not in o.name]
for o in list(S.objects):
    if 'strands' in o.name:
        bpy.data.objects.remove(o, do_unlink=True)
for o in hi:
    o.select_set(True)
bpy.context.view_layer.objects.active = hi[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply()
body = max(hi, key=lambda o: len(o.data.vertices))
v = np.empty(len(body.data.vertices) * 3, np.float32)
body.data.vertices.foreach_get('co', v)
v = v.reshape(-1, 3)
lo, hh = v.min(0), v.max(0)
k = H / (hh[2] - lo[2])
import parts_in, shape_d
from mathutils import Matrix
k = 2.0 / (hh[2] - lo[2]); z0 = float(lo[2])   # metres when the raw body stands 2 m; weights.py sets the final size
PF = CFG['parts']; PN = np.load(PF); cx = 0.0
def coords(me): q = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', q); return q.reshape(-1, 3).astype(float)
def put(me, q): me.vertices.foreach_set('co', np.asarray(q, np.float32).ravel()); me.update()
CUTX, CUTZ, GAP = .3795, -.3318, .003
def cut(o, extremity, m=0.0):
    """Leaves the body without hands and feet, or a hand or foot without its stump (m: overlap kept)."""
    b = bmesh.new(); b.from_mesh(o.data)
    for n, d in (((1, 0, 0), CUTX), ((-1, 0, 0), CUTX), ((0, 0, -1), -CUTZ)):
        if extremity and n[0] * (1 if extremity[-1] == 'l' else -1) <= 0 and extremity[0] == 'h' or extremity and (extremity[0] == 'f') != (n[2] != 0): continue
        n = Vector(n) * (-1 if extremity else 1); d = -d if extremity else d; bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=n * (d + m), plane_no=n, clear_outer=True)
    b.to_mesh(o.data); b.free()
SH = shape_d.Shape(v[::5].astype(float)); bpy.context.view_layer.update()
grown = {n: parts_in.make('hi_' + n, PN[n + '_P'], PN[n + '_F'], PN[n + '_C'], PN[n + '_R']) for n in ('hand_l', 'hand_r', 'foot_l', 'foot_r')}
bits_hi = parts_in.make('hi_bits', SH.at(PN['hi_bits_P'], PN['hi_bits_K']), PN['hi_bits_F'], PN['hi_bits_C'], PN['hi_bits_R']); bits_lo = parts_in.make('bits', SH.at(PN['lo_bits_P'], PN['lo_bits_K']), PN['lo_bits_F']); bits_lo.data.attributes.new('region', 'INT', 'POINT').data.foreach_set('value', 10 + PN['lo_bits_K'].astype(np.int32))
def tri(me): f = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', f); return f.reshape(-1, 3)
# the full body welded, so that its seams move together
only_ = body; b = bmesh.new(); b.from_mesh(body.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(body.data); b.free(); raw = coords(body.data); put(body.data, shape_d.carve(raw, tri(body.data))); body.name = 'hi_body'
if body.data.has_custom_normals: bpy.context.view_layer.objects.active = body; bpy.ops.mesh.customdata_custom_splitnormals_clear()


def dup(o, n):
    c = o.copy()
    c.data = o.data.copy()
    c.name = n
    S.collection.objects.link(c)
    return c


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def weld(o, d):
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=d)
    bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6)
    b.to_mesh(o.data)
    b.free()


def dec(o, n, vg=None):
    only(o)
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if t <= n:
        return
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = n / t
    m.use_collapse_triangulate = True
    if vg:
        m.vertex_group = vg
        m.vertex_group_factor = 1.0
        m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')


L = dup(body, 'body')
dec(L, 120000)
# faces no light can reach are never seen: drop them
me = L.data
tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get())
rng = np.random.default_rng(1)
D = rng.normal(size=(110, 3))
D /= np.linalg.norm(D, axis=1)[:, None]
dirs = [Vector(d) for d in D]
bad = []
for p in me.polygons:
    c, n = p.center, p.normal
    seen = 0
    tot = 0
    for d in dirs:
        if d.dot(n) > 0.08:
            tot += 1
            if tr.ray_cast(c + n * 3e-4, d, 3)[0] is None:
                seen += 1
                if seen >= 5:
                    break
    if seen < 5:
        bad.append(p.index)
b = bmesh.new()
b.from_mesh(me)
b.faces.ensure_lookup_table()
bs = set(bad)
# keep a face if any neighbour is seen (no pinholes at the rim)
kill = [b.faces[i] for i in bad if all(f.index in bs for e in b.faces[i].edges for f in e.link_faces)]
spread = lambda c: -.16 < c.z < .06 or (.055 < abs(c.x) < .13 and c.z > .10)   # crotch and armpits: hidden when it stands, wide open when it crawls: only what no ray at all leaves (the body's inner wall) goes
D2 = rng.normal(size=(900, 3)); D2 /= np.linalg.norm(D2, axis=1)[:, None]; D2 = [Vector(d) for d in D2]; keep_ = {f for f in kill if spread(f.calc_center_median()) and any(tr.ray_cast(f.calc_center_median() + f.normal * 3e-4, d, 3)[0] is None for d in D2 if d.dot(f.normal) > .02)}
for _ in range(3): keep_ |= {g for f in keep_ for e in f.edges for g in e.link_faces }
print('HIDDEN there, kept', len(keep_), 'of', len(kill)); kill = [f for f in kill if f not in keep_]
gone_ = {f.index for f in kill}; bmesh.ops.delete(b, geom=kill, context='FACES')
# crumbs
b.verts.ensure_lookup_table()
seen = set()
crumbs = []
for v0 in b.verts:
    if v0 in seen:
        continue
    st = [v0]
    comp = []
    seen.add(v0)
    while st:
        x = st.pop()
        comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen:
                seen.add(y)
                st.append(y)
    if len(comp) < 40:
        crumbs += comp
bmesh.ops.delete(b, geom=crumbs, context='VERTS'); n0 = len(b.faces)
def holes(limit):
    E = {e for e in b.edges if e.is_boundary}
    while E:
        st = [E.pop()]; c = [st[0]]
        while st:
            for q in st.pop().verts:
                for e in q.link_edges:
                    if e in E: E.discard(e); st.append(e); c.append(e)
        if sum(e.calc_length() for e in c) < limit: yield c
for c_ in list(holes(.09)): bmesh.ops.holes_fill(b, edges=c_, sides=0)
bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 3]); print('HIDDEN holes closed with', len(b.faces) - n0, 'faces')
b.to_mesh(me)
b.free()
print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
# the full body loses its inner wall as well: where the light mesh runs a little under the skin the bake would find that wall first
b = bmesh.new(); b.from_mesh(body.data); far_ = [f for f in b.faces if tr.find_nearest(f.calc_center_median())[2] in gone_]; bmesh.ops.delete(b, geom=far_, context='FACES'); b.to_mesh(body.data); b.free(); print('HIDDEN taken from the full body', len(far_), 'left', len(body.data.polygons))
# off with the generated hands and feet, on with the grown ones: loop to loop
cut(L, None); LQ = coords(L.data); cut(L, None, -GAP); G = []
seam_ = {}
for n, o in grown.items(): c = dup(o, 'low_' + n); c.data.materials.clear(); dec(c, 26000); cut(c, n); seam_[n] = (LQ, coords(c.data)); cut(c, n, -GAP); c.data.attributes.new('region', 'INT', 'POINT').data.foreach_set('value', np.full(len(c.data.vertices), 3 if n[0] == 'h' else 4, np.int32)); cut(o, n, .0006); G.append(c)
L.data.attributes.new('region', 'INT', 'POINT').data.foreach_set('value', np.full(len(L.data.vertices), 9, np.int32)); cut(body, None, .0006)
# both sides of each cut are led to one outline, so that no step or cuff is left at wrist and ankle (light and full mesh alike)
TH = np.linspace(-np.pi, np.pi, 73)
def outline(q, c):
    d = q - c; a = np.arctan2(d[:, 1], d[:, 0]); r = np.hypot(*d.T); o = np.argsort(a); a, r = a[o], r[o]; w = np.array([np.exp(-((np.angle(np.exp(1j * (a - t)))) / .16) ** 2) for t in TH]); R_ = (w * r).sum(1) / np.maximum(w.sum(1), 1e-9); R_[-1] = R_[0]; return R_
for n, o in grown.items():
    hand = n[0] == 'h'; sg = 1 if n[-1] == 'l' else -1; al = lambda q: q[:, 0] * sg - CUTX if hand else CUTZ - q[:, 2]; ij = [1, 2] if hand else [0, 1]; ok = lambda q: q[:, 2] > .05 if hand else q[:, 0] * sg > 0
    A, B_ = [q[(np.abs(al(q)) < 1.5e-5) & ok(q)][:, ij] for q in seam_[n]]; ca, cb = [(q.min(0) + q.max(0)) / 2 for q in (A, B_)]; Ra, Rb = outline(A, ca), outline(B_, cb); c0 = .35 * ca + .65 * cb; R0 = .97 * (.6 * np.minimum(Ra, Rb) + .4 * (Ra + Rb) / 2)
    print('SEAM', n, 'radii mm', (Ra.mean() * 2564).round(1), (Rb.mean() * 2564).round(1), 'most apart', (np.abs(Ra - Rb).max() * 2564).round(1), 'centres', (np.linalg.norm(ca - cb) * 2564).round(1))
    for me_, c_, R_, bandw, side_ in ((L.data, ca, Ra, .060, -1), (body.data, ca, Ra, .060, -1), (G[list(grown).index(n)].data, cb, Rb, .026, 1), (o.data, cb, Rb, .026, 1)):
        q = coords(me_); t = al(q) * side_; i_ = np.where((t > -.001) & (t < bandw) & ok(q))[0]; d = q[i_][:, ij] - c_; an = np.arctan2(d[:, 1], d[:, 0]); f = (1 - shape_d.ss(np.maximum(t[i_], 0), 0, bandw))[:, None]; g = (np.interp(an, TH, R0) / np.maximum(np.interp(an, TH, R_), 1e-5))[:, None]
        q2 = q[i_][:, ij]; q[np.ix_(i_, ij)] = q2 + f * (c0 + d * g - q2); put(me_, q)
bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in G + [L]]; bpy.context.view_layer.objects.active = L; bpy.ops.object.join(); me = L.data
b = bmesh.new(); b.from_mesh(me)
def loops(on):
    E = {e for e in b.edges if e.is_boundary and all(on(q.co) for q in e.verts)}; out = []
    while E:
        st = [E.pop()]; c = [st[0]]
        while st:
            for q in st.pop().verts:
                for e in q.link_edges:
                    if e in E: E.discard(e); st.append(e); c.append(e)
        out.append(c)
    return sorted(out, key=lambda c: -sum(e.calc_length() for e in c))
la = b.verts.layers.int['region']
for nm, on in (('hand_l', lambda c: abs(abs(c.x - CUTX) - GAP) < 1e-5), ('hand_r', lambda c: abs(abs(c.x + CUTX) - GAP) < 1e-5), ('foot_l', lambda c: abs(abs(c.z - CUTZ) - GAP) < 1e-5 and c.x > 0), ('foot_r', lambda c: abs(abs(c.z - CUTZ) - GAP) < 1e-5 and c.x < 0)):
    q = loops(on); A = [c for c in q if c[0].verts[0][la] == 9]; B_ = [c for c in q if c[0].verts[0][la] != 9]; print('SEAM', nm, [len(c) for c in A], [len(c) for c in B_]); nf = bmesh.ops.bridge_loops(b, edges=A[0] + B_[0])['faces']; bad_ = sum(not e.is_contiguous for e in A[0] if len(e.link_faces) == 2); (2 * bad_ > len(A[0])) and bmesh.ops.reverse_faces(b, faces=nf); print('BAND', nm, len(nf), 'turned' if 2 * bad_ > len(A[0]) else 'as is', 'left wrong', sum(not e.is_contiguous for e in A[0] + B_[0] if len(e.link_faces) == 2)); bmesh.ops.delete(b, geom=[e for c in A[1:] + B_[1:] for e in c if e.is_valid and len(c) < 3], context='EDGES')
sv = [q for q in b.verts if min(abs(abs(q.co.x) - CUTX), abs(q.co.z - CUTZ)) < .008]
for _ in range(8): bmesh.ops.smooth_vert(b, verts=sv, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bmesh.ops.triangulate(b, faces=b.faces); b.normal_update(); b.to_mesh(me); b.free()
# what is what: hair and rag from the painter's labels, the rest by place
q = coords(me); LB = np.load(CFG['maps'] + '/labels.npz'); from mathutils.kdtree import KDTree; kd = KDTree(len(LB['P'])); [kd.insert(p, i) for i, p in enumerate(LB['P'])]; kd.balance(); RG = np.empty(len(q), np.int32); me.attributes['region'].data.foreach_get('value', RG)
for i in np.where(RG == 9)[0]: h = kd.find_n(q[i], 7); t = np.bincount([LB['R'][j[1]] for j in h], minlength=3).argmax(); x, y, z = q[i]; RG[i] = 2 if t == 1 else 0 if t == 2 else 1 if z > .245 or (z > .225 and y < -.01) else 6 if abs(x) > .100 and z > .03 else 7 if z < -.03 else 5
me.attributes['region'].data.foreach_set('value', RG); put(me, SH.at(q, (RG == 2).astype(int))); print('OPEN edges', sum(1 for e in me.edges if e.is_loose))
q = coords(body.data); near_ = np.where((q[:, 2] > .2) & (np.abs(q[:, 0]) < .09))[0]; kd_ = np.zeros(len(q), int); kd_[near_] = [np.bincount([LB['R'][j[1]] for j in kd.find_n(q[i], 5)], minlength=3).argmax() == 1 for i in near_]; put(body.data, SH.at(q, kd_))   # the hair goes up with the skull
for o in grown.values(): put(o.data, SH.at(coords(o.data)))
zf = min(coords(o.data)[:, 2].min() for o in grown.values()); M_ = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -zf))
for o in [body, L, bits_hi, bits_lo] + list(grown.values()): o.data.transform(M_)
print('TALL', round(coords(L.data)[:, 2].max(), 3), 'SPAN', round(np.ptp(coords(L.data)[:, 0]), 3)); np.savez(out + '.shape.npz', k=k, zf=zf, raw=v[::5]); hi = [body, bits_hi] + list(grown.values())
REG = ['cloth', 'head', 'hair', 'hands', 'feet', 'torso', 'arms', 'legs']
def regs(): a = np.empty(len(L.data.vertices), np.int32); L.data.attributes['region'].data.foreach_get('value', a); return a
def count(r): f = r[tri(L.data)]; return np.where(f[:, 0] == f[:, 1], f[:, 0], np.where(f[:, 1] == f[:, 2], f[:, 1], f[:, 0]))
SHB = lambda P: SH.back(P, 0, k, zf)
def shrink(name, budget):
    i = REG.index(name); r = regs(); n = int((count(r) == i).sum())
    if n <= budget: print('REGION', name, n, 'kept'); return
    P = coords(L.data); w = np.where(r == i, 1.0, 0); fc = (r == i) & (name == 'head') & (P[:, 1] < CFG['face_y']); w[fc] = CFG['face_w']; X_ = SHB(P) if name in ('arms', 'legs') else P; w[(r == i) & (((np.abs(X_[:, 2] + .1745) < .030) & (name == 'legs')) | ((np.abs(np.abs(X_[:, 0]) - .234) < .026) & (name == 'arms')))] = CFG['joint_w']; w[(r == i) & (((X_[:, 2] < CUTZ + .045) & (name == 'legs')) | ((np.abs(X_[:, 0]) > CUTX - .040) & (name == 'arms')))] = CFG['end_w']; g = L.vertex_groups.new(name=name); [g.add(np.where(w == t)[0].tolist(), float(t), 'REPLACE') for t in np.unique(w) if t > 0]; only(L); t = len(L.data.polygons); m = L.modifiers.new('d', 'DECIMATE'); m.ratio = (t - n + budget) / t; m.use_collapse_triangulate = True; m.vertex_group = name; m.vertex_group_factor = 1.0; bpy.ops.object.modifier_apply(modifier='d'); L.vertex_groups.remove(L.vertex_groups[name]); print('REGION', name, n, '->', int((count(regs()) == i).sum()))
n2 = len(bits_lo.data.polygons); BU = CFG['budget']; ks = (T - n2) / sum(BU.values())
for name, budget in BU.items():
    if name == 'cloth':   # its folds touch themselves: joined where they do, or it will not get lighter
        for _ in range(3):
            b = bmesh.new(); b.from_mesh(L.data); la = b.verts.layers.int['region']; bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if v[la] == 0], dist=.007 + .004 * _); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(L.data); b.free(); shrink(name, round(budget * ks))
            if int((count(regs()) == 0).sum()) < budget * ks * 1.05: break
    else: shrink(name, round(budget * ks))
t = len(L.data.polygons); print('REGION all', t, 'and', n2)
if t + n2 > T: g = L.vertex_groups.new(name='all'); r = regs(); [g.add(np.where(r == k_)[0].tolist(), w_, 'REPLACE') for k_, w_ in ((0, 1.0), (2, .4), (3, .3), (4, .4), (5, .5), (6, .4), (7, .4), (1, .12))]; only(L); m = L.modifiers.new('d', 'DECIMATE'); m.ratio = (T - n2 - 3) / t; m.use_collapse_triangulate = True; m.vertex_group = 'all'; m.vertex_group_factor = 1.0; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in (L, bits_lo)]; bpy.context.view_layer.objects.active = L; bpy.ops.object.join()
L.vertex_groups.clear()
me = L.data
b = bmesh.new()
b.from_mesh(me)
bmesh.ops.triangulate(b, faces=b.faces)
b.to_mesh(me)
b.free()
P = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', P)
F = np.empty(len(me.polygons) * 3, np.int32)
me.polygons.foreach_get('vertices', F)
r_ = regs(); fr = count(r_); S_ = np.array([CFG['fine'].get(REG[i], 1.0) if i < 8 else CFG['fine']['bits'] for i in fr]); ctr = P.reshape(-1, 3)[F.reshape(-1, 3)].mean(1); S_[(fr == 1) & (ctr[:, 1] < CFG['face_y'])] = CFG['fine']['face']; np.savez(out + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3), S=S_)
r = subprocess.run(
    [
        'python3',
        '-I',
        os.path.join(os.path.dirname(os.path.abspath(__file__)), 'unwrap.py'),
        out + '.npz',
        out + '.npy', '2048', '4', '24',
    ],
    capture_output=True,
    text=True,
    env={'PATH': '/usr/local/bin:/usr/bin:/bin'},
)
print(r.stdout[-300:], r.stderr[-600:])
U = np.load(out + '.npy')
for l in list(me.uv_layers):
    me.uv_layers.remove(l)
me.uv_layers.new(name='UVMap').data.foreach_set('uv', U.astype(np.float32).ravel())
me.materials.clear()
mt = bpy.data.materials.new('skin')
mt.use_nodes = True
me.materials.append(mt)
me.polygons.foreach_set('material_index', [0] * len(me.polygons))
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
if me.has_custom_normals:
    only(L)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts')
bpy.ops.wm.save_as_mainfile(filepath=out)
