# blender -b -P lowpoly_r.py -- full.glb out.blend height tris low_cfg.json : one closed-looking, hidden-face-free light mesh + the full model kept as
# the bake source. low_cfg.json: budget = triangles for each region (face, bell, bellin, crown, hands, feet, torso, arms, legs; cloth takes the rest),
# fine = how much finer than the rest a region is drawn on the texture, rope and cloak = lines in metres.
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, H, T, *EX = sys.argv[sys.argv.index('--') + 1 :]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json
CFG = json.load(open(EX[0])) if EX else {}  # rope: points of its line, metres; keep: where the triangles go
H = float(H)
T = int(T)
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
feet = v[v[:, 2] < lo[2] + 0.1 * (hh[2] - lo[2])]
cx = (feet[:, 0].min() + feet[:, 0].max()) / 2
for o in hi:
    o.data.transform(
        __import__('mathutils').Matrix.Scale(k, 4) @ __import__('mathutils').Matrix.Translation((-cx, 0, -lo[2]))
    )
    o.name = 'hi_' + o.name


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
weld(L, 2e-5 * H)
dec(L, 150000)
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
bmesh.ops.delete(b, geom=kill, context='FACES')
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
bmesh.ops.delete(b, geom=crumbs, context='VERTS')
for f in bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=9)['faces']: f.smooth = True
bmesh.ops.triangulate(b, faces=b.faces)
b.to_mesh(me)
b.free()
print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
# regions: from the generator's metal map (bell 1, cloth .6, flesh 0) and from where things are
MR = np.load(os.path.join(CFG['maps'], 'mr.npy'), mmap_mode='r'); TS = MR.shape[0]; BF = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bell_fit.npz')); z0 = lo[2]
REG = ['cloth', 'face', 'bell', 'bellin', 'crown', 'hands', 'feet', 'torso', 'arms', 'legs']
def region(P, metal):
    x, y, z = P.T; rx, ry, rz = x / k + cx, y / k, z / k + z0; e = np.hypot(rx - np.polyval(BF['px'], rz), ry - np.polyval(BF['py'], rz)) - np.interp(rz, BF['Z'], BF['R'])
    r = np.where(metal > .3, 0, 7); r[(r == 7) & (np.abs(x) > np.interp(z, [.95, 1.35, 1.45, 1.6], [.27, .25, .21, .21]))] = 8; r[(metal <= .3) & (z < 1.02) & (np.abs(x) < .27)] = 9; r[(z < .17)] = 6; r[(np.abs(x) > .285) & (z < 1.085) & (z > .6) & (y < .42)] = 5
    b = (metal > .8) & (z > 1.60); r[b] = 2; r[b & (e < -.006)] = 3; r[(z > 2.062) & (rz > .39)] = 4; r[(np.abs(rx - .003) < .049) & (rz > .245) & (rz < .392) & (ry < .085) & (e < .0045) & ((e < -.0035) | (rx > -.03))& ((e < -.0025) | (rx > .012) | (rz > .37))] = 1; r[(r == 7) & (z > 1.62)] = 3; return r
def lookup(o):
    q = o.data; li = np.empty(len(q.loops), np.int32); q.loops.foreach_get('vertex_index', li); u = np.empty(len(li) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2); a = MR[((1 - u[:, 1]) * TS).astype(int).clip(0, TS - 1), (u[:, 0] * TS).astype(int).clip(0, TS - 1), 1] / 255.0
    M = np.zeros(len(q.vertices)); c = np.zeros(len(q.vertices)); np.add.at(M, li, a); np.add.at(c, li, 1); M /= np.maximum(c, 1); c = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('co', c); return region(c.reshape(-1, 3).astype(float), M)
def count(o, r): f = np.empty(len(o.data.polygons) * 3, np.int32); o.data.polygons.foreach_get('vertices', f); f = r[f.reshape(-1, 3)]; m = np.where(f[:, 0] == f[:, 1], f[:, 0], np.where(f[:, 1] == f[:, 2], f[:, 1], f[:, 0])); return m
RG = L.data.attributes.new('region', 'INT', 'POINT'); RG.data.foreach_set('value', lookup(L).astype(np.int32))
def regs(): a = np.empty(len(L.data.vertices), np.int32); L.data.attributes['region'].data.foreach_get('value', a); return a
parts = [L]; hiT, lowT = None, None
if CFG.get('teeth'):
    import teeth as tt
    hiT, lowT = tt.teeth(CFG['maps'], k, cx, lo[2], os.path.abspath(CFG['maps'] + '/war.png')); parts.append(lowT)
if 'rope' in CFG:
    import rope as rp
    rh, rl = rp.rope(CFG['rope'], CFG.get('rope_radius', .017)); parts.append(rl)
for o, g in ((lowT, 1), (rl if 'rope' in CFG else None, 5)):
    if o:
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(o.data); b.free(); o.data.attributes.new('region', 'INT', 'POINT').data.foreach_set('value', np.full(len(o.data.vertices), 10 + g, np.int32))
def shrink(name, budget):
    i = REG.index(name); r = regs(); n = int((count(L, r) == i).sum())
    if n <= budget: print('REGION', name, n, 'kept'); return
    g = L.vertex_groups.new(name=name); g.add(np.where(r == i)[0].tolist(), 1.0, 'REPLACE'); only(L); t = len(L.data.polygons); m = L.modifiers.new('d', 'DECIMATE'); m.ratio = (t - n + budget) / t; m.use_collapse_triangulate = True; m.vertex_group = name; m.vertex_group_factor = 1.0; bpy.ops.object.modifier_apply(modifier='d'); L.vertex_groups.remove(L.vertex_groups[name]); print('REGION', name, n, '->', int((count(L, regs()) == i).sum()))
n2 = sum(len(c.data.polygons) for c in parts[1:])
for name, budget in CFG['budget'].items(): shrink(name, budget)
r = regs(); rest = T - n2 - len(L.data.polygons) + int((count(L, r) == 0).sum()); shrink('cloth', rest)
if len(parts) > 1:
    bpy.ops.object.select_all(action='DESELECT')
    [c.select_set(True) for c in parts]
    bpy.context.view_layer.objects.active = L
    bpy.ops.object.join()
L.vertex_groups.clear()
weld(L, 1e-6)
me = L.data
b = bmesh.new(); b.from_mesh(me); q = bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=4)['faces']; bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(me); b.free(); print('SMALL holes filled', len(q))
# how much of the open air each face sees: linings and undersides get less of the texture
tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get()); op = []
for p in me.polygons: c, n = p.center, p.normal; h = [d for d in dirs if d.dot(n) > .15]; op.append(sum(tr.ray_cast(c + n * 1e-3, d, 3)[0] is None for d in h) / max(1, len(h)))
op = np.array(op); rg = np.empty(len(me.vertices), np.int32); me.attributes['region'].data.foreach_get('value', rg); fr = count(L, rg % 10); fine = np.array([CFG['fine'].get(x, 1.0) for x in REG])[fr]; # (smoothed over the neighbours, two sizes only: every change of size is a seam)
FF = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', FF); FF = FF.reshape(-1, 3)
def spread(q, times):
    for _ in range(times): a = np.zeros(len(me.vertices)); c = np.zeros(len(me.vertices)); np.add.at(a, FF.ravel(), np.repeat(q, 3)); np.add.at(c, FF.ravel(), 1); q = (a / np.maximum(c, 1))[FF].mean(1)
    return q
open_ = spread((spread(np.clip(op, 0, .5), 6) > .13).astype(float), 5) > .5; fr = np.array(fr)
for g in range(1, len(REG)): w = spread((fr == g).astype(float), 3); fr[(fr != g) & (w > .62)] = g; fr[(fr == g) & (w < .30) & (g != 1)] = 0
fine = np.array([CFG['fine'].get(x, 1.0) for x in REG])[fr]; S = np.where(open_ | (fr == 1), fine, .5); print('OPEN', np.round(np.percentile(op, [5, 25, 50, 75]), 2), 'sizes', dict(zip(*np.unique(S, return_counts=True))))
P = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', P)
F = np.empty(len(me.polygons) * 3, np.int32)
me.polygons.foreach_get('vertices', F)
np.savez(out + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3), S=S)
r = subprocess.run(
    [
        'python3',
        '-I',
        os.path.join(os.path.dirname(os.path.abspath(__file__)), 'unwrap.py'),
        out + '.npz',
        out + '.npy',
        '2048', '4', '30',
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
