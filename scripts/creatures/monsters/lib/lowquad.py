# blender -b -P lowquad.py -- full.glb out.blend cfg.json (yaw, pitch, roll, scale, tris, keep) : one closed-looking, hidden-face-free light mesh + the full model kept as the bake source
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, CFG = sys.argv[sys.argv.index('--') + 1 :]
import json, math
cfg = json.load(open(CFG))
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
# turn the body off the picture's three-quarter view to face -Y, level it, give it its size, stand it on the floor
M4 = __import__('mathutils').Matrix
R3 = M4.Rotation(math.radians(cfg.get('roll', 0)), 4, 'Y') @ M4.Rotation(math.radians(cfg.get('pitch', 0)), 4, 'X') @ M4.Rotation(math.radians(cfg['yaw']), 4, 'Z')
v = v @ np.array(R3)[:3, :3].T
lo, hh = v.min(0), v.max(0)
k = cfg['scale']
H = float((hh - lo).max() * k)
T = cfg['tris']
for o in hi:
    o.data.transform(M4.Scale(k, 4) @ M4.Translation((-(lo[0] + hh[0]) / 2, -(lo[1] + hh[1]) / 2, -lo[2])) @ R3)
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
dec(L, 90000)
# Film: sheets thinner than `film` metres seen from both sides (webs between fingers, flaps the generator hung on limbs) go, but
# for those inside a box of `filmok` ([x0, x1, y0, y1, z0, z1]); everything inside a box of `chop` goes too. thin.py lists them.
if cfg.get('film') or cfg.get('chop'):
    t = cfg.get('film', 0)
    tr = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get())
    b = bmesh.new()
    b.from_mesh(L.data)
    b.faces.ensure_lookup_table()
    rng = np.random.default_rng(1)
    D = rng.normal(size=(24, 3))
    D = [Vector(d / np.linalg.norm(d)) for d in D]
    inside = lambda c, q: q[0] <= c.x <= q[1] and q[2] <= c.y <= q[3] and q[4] <= c.z <= q[5]

    def out_(p, n):
        q = [d for d in D if d.dot(n) > 0.15]
        return sum(tr.ray_cast(p + n * 3e-4, d, 3)[0] is None for d in q) > 0.2 * len(q)

    film = set()
    for f in b.faces:
        c = f.calc_center_median()
        if any(inside(c, q) for q in cfg.get('filmok', [])) or not t:
            continue
        h = tr.ray_cast(c - f.normal * 1e-4, -f.normal, t)
        if h[0] is not None and h[1].dot(f.normal) < -0.6 and out_(c, f.normal) and out_(h[0], h[1]):
            film.add(f.index)
    big = set()
    todo = set(film)
    while todo:
        st = [todo.pop()]
        comp = []
        while st:
            k = st.pop()
            comp.append(k)
            for e in b.faces[k].edges:
                for g in e.link_faces:
                    if g.index in todo:
                        todo.discard(g.index)
                        st.append(g.index)
        if sum(b.faces[k].calc_area() for k in comp) > 6e-4:
            big |= set(comp)
    cut = [f for f in b.faces if f.index in big or any(inside(f.calc_center_median(), q) for q in cfg.get('chop', []))]
    print('FILM faces cut', len(cut))
    bmesh.ops.delete(b, geom=cut, context='FACES')
    for _ in range(4):   # the rims the sheets leave: ribbons with every corner on the cut
        rim = [f for f in b.faces if all(any(e.is_boundary for e in v0.link_edges) for v0 in f.verts)]
        bmesh.ops.delete(b, geom=rim, context='FACES')
    bmesh.ops.delete(b, geom=[v0 for v0 in b.verts if not v0.link_faces], context='VERTS')
    b.to_mesh(L.data)
    b.free()
else:
    tr = None
# faces no light can reach are never seen: drop them
me = L.data
tr = tr or BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get())   # with the film still there: what it covered stays covered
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
    if len(comp) < 160:
        crumbs += comp
bmesh.ops.delete(b, geom=crumbs, context='VERTS')
b.to_mesh(me)
b.free()
print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
# the head, hands and whatever else the recipe names keep more of the budget: keep = [[x, y, z, radius, share], ...]
vg = L.vertex_groups.new(name='keep')
for i, vv in enumerate(me.vertices):
    w = max([q[4] for q in cfg.get('keep', []) if (vv.co - Vector(q[:3])).length < q[3]] or [0])
    if w:
        vg.add([i], w, 'REPLACE')
parts = [L]
for o in hi:
    if 'back' in o.name:
        c = dup(o, 'p')
        weld(c, 1e-5)
        dec(c, 700 if 'flesh' in o.name else 120)
        parts.append(c)
n2 = sum(len(c.data.polygons) for c in parts[1:])
dec(L, T - n2, 'keep')
# specks the cutting and thinning left floating
b = bmesh.new()
b.from_mesh(L.data)
todo = set(b.faces)
kill = []
while todo:
    st = [todo.pop()]
    comp = []
    while st:
        x = st.pop()
        comp.append(x)
        for v0 in x.verts:
            for y in v0.link_faces:
                if y in todo:
                    todo.discard(y)
                    st.append(y)
    if len(comp) < 60:
        kill += comp
print('SPECKS', len(kill))
bmesh.ops.delete(b, geom=kill, context='FACES')
b.to_mesh(L.data)
b.free()
if len(parts) > 1:
    bpy.ops.object.select_all(action='DESELECT')
    [c.select_set(True) for c in parts]
    bpy.context.view_layer.objects.active = L
    bpy.ops.object.join()
L.vertex_groups.clear()
weld(L, 1e-6)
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
np.savez(out + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3))
r = subprocess.run(
    [
        'python3',
        '-I',
        os.path.join(os.environ.get('AI3D', os.path.dirname(os.path.abspath(__file__))), 'unwrap.py'),
        out + '.npz',
        out + '.npy',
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
