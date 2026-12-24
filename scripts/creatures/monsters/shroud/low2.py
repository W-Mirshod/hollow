# blender -b skin.blend -P low2.py -- out.blend near_tris far_tris : light near and far meshes of the hi_* model, with the hidden inside gone and a texture layout that favours the face
import bpy, bmesh, sys, os, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import regions as Z; from strip_paint import SH, SW
from mathutils import Vector; from mathutils.bvhtree import BVHTree
out, nT, fT = sys.argv[sys.argv.index('--') + 1:][:3]; S = bpy.context.scene; hi = [o for o in S.objects if o.type == 'MESH' and o.name.startswith('hi_')]
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def dup(o, n): c = o.copy(); c.data = o.data.copy(); c.name = c.data.name = n; S.collection.objects.link(c); return c
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def weld(o, d): b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=d); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); b.to_mesh(o.data); b.free()
def pts(o): p = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', p); return p.reshape(-1, 3)
def dec(o, n, keep=False):
    only(o); t = tris(o)
    if t <= n: return
    if keep:
        g = o.vertex_groups.get('keep') or o.vertex_groups.new(name='keep'); w = Z.keep(pts(o)); [g.add([i], float(x), 'REPLACE') for i, x in enumerate(w) if x > .01]
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / t; m.use_collapse_triangulate = True
    if keep: m.vertex_group = 'keep'; m.vertex_group_factor = 1.0; m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')
L = dup(bpy.data.objects['skin'], 'body'); bpy.data.objects.remove(bpy.data.objects['skin'], do_unlink=True)   # shell3.py's closed skin; hi_* is only baked from
weld(L, 4e-5); dec(L, 110000); me = L.data; t = BVHTree.FromObject(L, bpy.context.evaluated_depsgraph_get()); rng = np.random.default_rng(1); D = rng.normal(size=(110, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; dirs = [Vector(d) for d in D]; bad = []
for p in me.polygons:   # what no light can reach is never seen
    n, seen = p.normal, 0; c = p.center + n * 4e-4
    for d in dirs:
        if d.dot(n) > .08 and t.ray_cast(c, d, 3)[0] is None:
            seen += 1
            if seen >= 4: break
    if seen < 4: bad.append(p.index)
b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bs = set(bad); kill = [b.faces[i] for i in bad if all(f.index in bs for e in b.faces[i].edges for f in e.link_faces)]; bmesh.ops.delete(b, geom=kill, context='FACES'); left = set(b.verts); crumbs = []
while left:
    st = [left.pop()]; c = [st[0]]
    while st:
        for e in st.pop().link_edges:
            for y in e.verts:
                if y in left: left.remove(y); st.append(y); c.append(y)
    if len(c) < 60: crumbs += c
bmesh.ops.delete(b, geom=crumbs, context='VERTS'); b.to_mesh(me); b.free(); print('HIDDEN', len(kill), 'crumbs', len(crumbs), 'left', len(me.polygons))
far = None
def finish(o, size, name):
    o.vertex_groups.clear(); weld(o, 1e-6); me = o.data; b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces); left = set(b.verts); crumbs = []
    while left:
        st = [left.pop()]; c = [st[0]]
        while st:
            for e in st.pop().link_edges:
                for y in e.verts:
                    if y in left: left.remove(y); st.append(y); c.append(y)
        if len(c) < 40: crumbs += c
    print('LOOSE bits dropped', len(crumbs)); bmesh.ops.delete(b, geom=crumbs, context='VERTS'); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); b.to_mesh(me); b.free(); P = pts(o); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3)
    c = P[F].mean(1); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; ok, f = Z.patch(c, n); GU = f(P[F]); ar = np.cross(GU[:, 1] - GU[:, 0], GU[:, 2] - GU[:, 0]); sg = np.sign(np.median(ar[ok])) if ok.any() else 1; ok &= ar * sg > 1e-9
    if sg < 0: GU[..., 0] *= -1; print('patch mirrored')
    q = f'{out}_{name}'; np.savez(q + '.npz', P=P, F=F, W=Z.detail(c, n), G=np.where(ok, 0, -1), GU=GU); r = subprocess.run(['python3', '-I', HERE + '/unwrap2.py', q + '.npz', q + '.npy', str(size), str(SH / SW), str(6 if size > 1024 else 5), '14' if size > 1024 else '40'], capture_output=True, text=True); print(name, r.stdout[-300:], r.stderr[-900:])
    for l in list(me.uv_layers): me.uv_layers.remove(l)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(q + '.npy').ravel()); me.materials.clear(); mt = bpy.data.materials.new(name); mt.use_nodes = True; me.materials.append(mt); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if me.has_custom_normals: only(o); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    k = Z.face(c) > .5; h = Z.hand(c) > .5; print('LOW', name, len(F), 'triangles; face', int(k.sum()), 'hands', int(h.sum()), 'vertices', len(P))
def share(o, goal):   # each place thinned to its own number of triangles, the others held still meanwhile
    for name, n in goal:
        P = pts(o); m = {'face': Z.face(P), 'hands': Z.hand(P), 'cap': (P[:, 2] > 2.10) * (1 - Z.face(P))}; m['body'] = 1 - np.clip(sum(m.values()), 0, 1); w = m[name]; c = np.array([p.center for p in o.data.polygons], np.float32); f = {'face': Z.face(c), 'hands': Z.hand(c), 'cap': (c[:, 2] > 2.10) * (1 - Z.face(c))}; f['body'] = 1 - np.clip(sum(f.values()), 0, 1); have = int((f[name] > .5).sum())
        if have <= n: continue
        only(o); o.vertex_groups.clear(); g = o.vertex_groups.new(name='k'); [g.add([int(i)], 1.0, 'REPLACE') for i in np.where(w > .5)[0]]; t = tris(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = (t - have + n) / t; d.use_collapse_triangulate = True; d.vertex_group = 'k'; bpy.ops.object.modifier_apply(modifier='d')
    c = np.array([p.center for p in o.data.polygons]); print('SHARE', o.name, len(c), 'face', int((Z.face(c) > .5).sum()), 'hands', int((Z.hand(c) > .5).sum()), 'cap', int(((c[:, 2] > 2.1) & (Z.face(c) < .5)).sum()))
far = dup(L, 'body_far'); g = Z.R['goal']; share(L, g['near']); share(far, g['far']); weld(L, 1e-5); weld(far, 1e-5)
if 'only' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=out); sys.exit()
finish(L, 2048, 'body'); finish(far, 1024, 'body_far'); bpy.ops.wm.save_as_mainfile(filepath=out)
