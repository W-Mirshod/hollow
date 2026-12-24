# blender -b -P lowpoly_keep.py -- full.glb out.blend height tris regions.json : ai3d/lowpoly.py, plus boxes that keep more of the budget
# regions.json: {"keep": [[x0,x1,y0,y1,z0,z1,weight], ...], "whole": [[x0,x1,y0,y1,z0,z1], ...]} in metres of the finished body; faces inside a
# "whole" box are only dropped when nothing near them is seen (the inside of a wound that opens later).
import bpy, bmesh, json, os, sys, numpy as np, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree

src, out, H, T, REG = sys.argv[sys.argv.index('--') + 1 :]
REG = json.load(open(REG))
inbox = lambda c, b: b[0] < c[0] < b[1] and b[2] < c[1] < b[3] and b[4] < c[2] < b[5]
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
if REG.get('voxel'):   # one closed skin without slivers, for a far mesh of a few thousand triangles: only a clean mesh lets itself be cut that far
    only(L)
    L.data.remesh_voxel_size = REG['voxel']
    L.data.remesh_voxel_adaptivity = 0
    bpy.ops.object.voxel_remesh()
    print('LOW remeshed', len(L.data.polygons))
dec(L, REG.get('first', 90000))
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
    wound = any(inbox(c, b) for b in REG.get('whole', []))
    seen = 0
    tot = 0
    for d in dirs:
        if d.dot(n) > 0.08:
            tot += 1
            if tr.ray_cast(c + n * 3e-4, d, 3)[0] is None:
                seen += 1
                if seen >= (1 if wound else 5):
                    break
    if seen < (1 if wound else 5):
        bad.append(p.index)
b = bmesh.new()
b.from_mesh(me)
b.faces.ensure_lookup_table()
bs = set(bad)
# keep a face if any neighbour is seen (no pinholes at the rim)
# (inside a wound that opens later, five rings of faces round what is seen stay as well)
near = {i for i in bad if any(inbox(me.polygons[i].center, q) for q in REG.get('whole', []))}
for _ in range(REG.get('rings', 5)):
    rim = {i for i in near if any(f.index not in bs for v in b.faces[i].verts for f in v.link_faces)}
    bs -= rim
    near -= rim
bad = sorted(bs)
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
vg = L.vertex_groups.new(name='keep')
for i, vv in enumerate(me.vertices):
    z = vv.co.z / H
    w = 0.0
    if z > 0.86:
        w = 0.75 if vv.co.y < 0.0 else 0.35
    elif abs(vv.co.x) > 0.155 * H and z < 0.50:
        w = 0.6
    elif 0.55 < z < 0.86 and vv.co.y < 0 and abs(vv.co.x) < 0.1 * H:
        w = 0.35
    for b in REG['keep']:
        if inbox(vv.co, b):
            w = b[6]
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
if REG.get('share'):
    # every region gets its own number of triangles: [|x|0, |x|1, y0, y1, z0, z1, triangles], first match wins, the rest shares what is left
    SH = REG['share']

    def region(c):
        q = (abs(c[0]), c[1], c[2])
        return next((i for i, b in enumerate(SH) if inbox(q, b)), len(SH))

    goal = [b[6] for b in SH]
    goal.append(T - n2 - sum(goal))
    for i in range(len(goal)):
        now = [region(q.center) for q in me.polygons].count(i)
        if now > goal[i]:
            L.vertex_groups.clear()
            vg = L.vertex_groups.new(name='keep')
            vg.add([q.index for q in me.vertices if region(q.co) != i], 1.0, 'REPLACE')   # weight 1 = left alone
            dec(L, len(me.polygons) - (now - goal[i]), 'keep')
            me = L.data
        print('LOW region', i, 'had', now, 'gets', goal[i], 'total', len(me.polygons))
dec(L, T - n2, None if REG.get('share') else 'keep')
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
