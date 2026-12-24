# lowpoly_free.py for the severed head: weights by region instead of boxes (ten numbers after centre_x)
# ai3d/lowpoly.py for bodies that are no biped: blender -b -P lowpoly_free.py -- full.glb out.blend height tris centre_x [x0,x1,z0,z1,weight ...]
# (shares of the height; those boxes, front side only, keep more of the triangles; the first that fits counts) : one closed-looking, hidden-face-free light mesh + the full model kept as the bake source
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, H, T, CX, *KEEP = sys.argv[sys.argv.index('--') + 1 :]
KEEP = [[float(x) for x in k.split(',')] for k in KEEP]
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
cx = float(CX) if CX != 'mid' else (lo[0] + hh[0]) / 2   # in the full model's own units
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
# where the budget goes: teeth, eye and socket first, then the skull's outline, ears and tails, last the wings
vg = L.vertex_groups.new(name='keep')
reg = {}
def region(p, n):
    x, y, z = p
    if abs(x) < .062 and .45 < z < .575 and y < -.20: return 'mouth', K[0]
    if -.105 < x < -.022 and .605 < z < .70 and y < -.17: return 'eye', K[1]
    if .02 < x < .125 and .575 < z < .72 and y < -.17: return 'socket', K[2]
    if abs(x) > .118 and abs(x) < .185 and .54 < z < .68 and -.15 < y < -.045: return 'ear', K[3]
    if z > .62 and abs(x) < .16 and y < .09: return 'skull', K[4]
    if abs(x) < .13 and z > .39 and y < -.03: return 'face', K[5]
    if abs(x) < .12 and z < .40 and z > .24 and y < .11: return 'neck', K[6]
    if z <= .24: return 'tail', K[7]
    if y > .14 and abs(x) < .06 and z < .42: return 'bonytail', K[7]
    if abs(x) > .19: return 'wing', K[8]
    return 'nape', K[9]
K = KEEP[0]
for i, vv in enumerate(me.vertices): vg.add([i], region(vv.co, vv.normal)[1], 'REPLACE')
parts = [L]
for o in hi:
    if 'back' in o.name:
        c = dup(o, 'p')
        weld(c, 1e-5)
        dec(c, 700 if 'flesh' in o.name else 120)
        parts.append(c)
n2 = sum(len(c.data.polygons) for c in parts[1:])
dec(L, T - n2, 'keep')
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
        os.path.join(os.environ['AI3D'], 'unwrap.py'),
        out + '.npz',
        out + '.npy',
        '2048',
        '5',
        '45',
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
import collections; print('SHARE', dict(collections.Counter(region(p.center, p.normal)[0] for p in me.polygons)))
print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts')
bpy.ops.wm.save_as_mainfile(filepath=out)
