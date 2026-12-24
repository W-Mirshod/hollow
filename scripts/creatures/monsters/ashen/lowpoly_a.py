# blender -b -P lowpoly_a.py -- full.glb out.blend height tris : one closed-looking, hidden-face-free light mesh + the full model kept as the bake source
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, H, T = sys.argv[sys.argv.index('--') + 1 :]
H = float(H)
T = int(T)
bpy.ops.wm.open_mainfile(filepath=src)  # the Ashen: made by parts.py, with its fangs, cord and cloth as part_* objects
S = bpy.context.scene
hi = [o for o in S.objects if o.type == 'MESH' and 'strands' not in o.name and not o.name.startswith('part_')]
part = [o for o in S.objects if o.name.startswith('part_')]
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
for o in hi + part:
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
b.to_mesh(me)
b.free()
print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
# head and hands keep more of the budget
# (Blender's keep-weights are a hard order, they left the limbs in ruins; instead the head is swollen while the edges collapse, so its errors cost more)
V_ = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', V_)
V_ = V_.reshape(-1, 3)
gz = np.linspace(0, 2.2, 4401)
gs = 1 + float(os.environ.get('HEADX', 0.35)) * (lambda u: u * u * (3 - 2 * u))(np.clip((gz - 1.47) / 0.06, 0, 1))
gZ = np.concatenate([[0], np.cumsum((gs[1:] + gs[:-1]) / 2 * np.diff(gz))])
q_ = np.interp(V_[:, 2], gz, gs)
V_ = np.stack([V_[:, 0] * q_, V_[:, 1] * q_, np.interp(V_[:, 2], gz, gZ)], 1)
me.vertices.foreach_set('co', V_.astype(np.float32).ravel())
parts = [L]
for o in hi:
    if 'back' in o.name:
        c = dup(o, 'p')
        weld(c, 1e-5)
        dec(c, 700 if 'flesh' in o.name else 120)
        parts.append(c)
parts += part  # these go in as they are
n2 = sum(len(c.data.polygons) for c in parts[1:])
dec(L, T - n2)
me = L.data
V_ = np.empty(len(me.vertices) * 3, np.float32)
me.vertices.foreach_get('co', V_)
V_ = V_.reshape(-1, 3)
z_ = np.interp(V_[:, 2], gZ, gz)
q_ = np.interp(z_, gz, gs)
me.vertices.foreach_set('co', np.stack([V_[:, 0] / q_, V_[:, 1] / q_, z_], 1).astype(np.float32).ravel())
me.update()
for n_, c_ in (('head', z_ > 1.5), ('ribs', (z_ > 1.0) & (z_ < 1.5) & (np.abs(V_[:, 0]) < 0.17)), ('arms', (z_ > 0.45) & (z_ < 1.5) & (np.abs(V_[:, 0]) > 0.17)), ('legs', z_ < 0.45)):
    print('TRIS', n_, int(sum(c_[p.vertices[0]] for p in me.polygons)))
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
# the face gets more of the texture than its size: it is laid out as if the head were 1.55 times as big
P = P.reshape(-1, 3).copy()
pid = np.zeros(len(P), np.float32)
if 'pid' in me.attributes:
    me.attributes['pid'].data.foreach_get('value', pid)
c0 = np.float32([0, -0.05, 1.68])
t_ = np.clip((P[:, 2] - 1.50) / 0.05, 0, 1) * (np.abs(P[:, 0]) < 0.34)
P = c0 + (P - c0) * (1 + 0.55 * t_)[:, None]
i_ = np.abs(pid - 1) < 0.1  # the cloth is dark and plain
np.savez(out + '.npz', P=P, F=F.reshape(-1, 3))
r = subprocess.run(
    [
        'python3',
        '-I',
        os.path.join(os.environ['AI'], 'unwrap.py'),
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
