# blender -b --factory-startup -P lowpoly_unlit.py -- <mouth.blend> <out.blend> <height> <triangles> : the light mesh, after lowpoly.py, for a body with four
# hands and a mouth of its own: hidden faces dropped, the budget kept for the head, the hands and the ribs, the built mouth and teeth joined on untouched.
# An int attribute "part" on the faces remembers what is skin (0), mouth (1) and teeth (2); the full shape stays in the file as hi_* to bake from.
import bpy, bmesh, os, sys, numpy as np, subprocess
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
src, out, H, T = sys.argv[sys.argv.index('--') + 1 :]; H, T = float(H), int(T); bpy.ops.wm.open_mainfile(filepath=src); S = bpy.context.scene; O = bpy.data.objects; body = O['hi_body']; AI = os.environ['AI']
TILT = float(os.environ.get('TILT', '-10.6'))   # the figure was drawn leaning: stood upright, its soles lie flat
v = np.empty(len(body.data.vertices) * 3, np.float32); body.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); R_ = np.array(Matrix.Rotation(np.radians(TILT), 3, 'X')); q = v @ R_.T; lo, hh = q.min(0), q.max(0); k = H / (hh[2] - lo[2]); feet = q[q[:, 2] < lo[2] + .06 * (hh[2] - lo[2])]; cx = (feet[:, 0].min() + feet[:, 0].max()) / 2; cy = (feet[:, 1].min() + feet[:, 1].max()) / 2; M = Matrix.Scale(k, 4) @ Matrix.Translation((-cx, -cy, -lo[2])) @ Matrix.Rotation(np.radians(TILT), 4, 'X')
for o in [o for o in O if o.type == 'MESH']: o.data.transform(M)
np.savez(out + '.fit.npz', M=np.array(M)); rim = np.load(os.path.dirname(os.path.abspath(src)) + '/mouth.npz')['rim']; np.save(os.path.dirname(os.path.abspath(out)) + '/rim.npy', (np.c_[rim, np.ones(len(rim))] @ np.array(M).T)[:, :3]); print('scale', k)
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def weld(o, d): b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=d); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-6); b.to_mesh(o.data); b.free()
def dec(o, n, vg=None):
    only(o); t = tris(o)
    if t <= n: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / t; m.use_collapse_triangulate = True
    if vg: m.vertex_group = vg; m.vertex_group_factor = 1.; m.invert_vertex_group = True
    bpy.ops.object.modifier_apply(modifier='d')
L = body.copy(); L.data = body.data.copy(); L.name = 'body'; S.collection.objects.link(L); weld(L, 2e-5 * H)
# clods of tar on the legs would only become spikes: the light mesh runs smooth under them (they come back in the baked bumps)
me = L.data; V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); PN = (np.c_[V, np.ones(len(V))] @ np.linalg.inv(np.array(M)).T)[:, :3]
hands = ((np.abs(PN[:, 0]) > .20) & (PN[:, 2] < .02) & (PN[:, 2] > -.21)) | ((np.abs(PN[:, 0]) > .10) & (np.abs(PN[:, 0]) < .20) & (PN[:, 2] < -.035) & (PN[:, 2] > -.21) & (PN[:, 1] < .075)); zz = V[:, 2] / H; k = np.clip((zz - .055) / .03, 0, 1) * np.clip((.55 - zz) / .03, 0, 1) * ~hands; n = len(V); deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]
for it in range(80):   # shrink, swell back (Taubin)
    s_ = np.stack([np.bincount(E[:, 0], V[E[:, 1], a], n) + np.bincount(E[:, 1], V[E[:, 0], a], n) for a in range(3)], 1) / deg; V = V + (s_ - V) * k[:, None] * (.6 if it % 2 == 0 else -.61)
me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update(); dec(L, 110000)
# faces no light can reach are never seen: the new mouth stands in the way too
def tree(objs):
    V, F = [], []
    for o in objs: b0 = len(V); V += [tuple(x.co) for x in o.data.vertices]; F += [tuple(b0 + i for i in p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons(V, F)
tr = tree([L, O['lo_mouth']]); rng = np.random.default_rng(1); D = rng.normal(size=(110, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; dirs = [Vector(d) for d in D]; me = L.data; bad = []
for p in me.polygons:
    c, n = p.center, p.normal; seen = 0
    for d in dirs:
        if d.dot(n) > .08 and tr.ray_cast(c + n * 3e-4, d, 3)[0] is None:
            seen += 1
            if seen >= 5: break
    if seen < 5: bad.append(p.index)
b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bs = set(bad); kill = [b.faces[i] for i in bad if all(f.index in bs for e in b.faces[i].edges for f in e.link_faces)]; bmesh.ops.delete(b, geom=kill, context='FACES'); b.verts.ensure_lookup_table(); seen = set(); crumbs = []
for v0 in b.verts:
    if v0 in seen: continue
    st = [v0]; comp = []; seen.add(v0)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    if len(comp) < int(os.environ.get('CRUMB', '60')): crumbs += comp
bmesh.ops.delete(b, geom=crumbs, context='VERTS'); b.to_mesh(me); b.free(); print('HIDDEN', len(kill), 'crumb verts', len(crumbs), 'left', len(me.polygons))
# who keeps the budget: head, all four hands, then ribs and feet
vg = L.vertex_groups.new(name='keep'); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3) / H; 
PN = (np.c_[P * H, np.ones(len(P))] @ np.linalg.inv(np.array(M)).T)[:, :3]; AX = np.abs(PN[:, 0]); HD = ((AX > .20) & (PN[:, 2] < .02) & (PN[:, 2] > -.21)) | ((AX > .10) & (AX < .20) & (PN[:, 2] < -.035) & (PN[:, 2] > -.21) & (PN[:, 1] < .075))   # the four hands, in the generated shape's space
KW = dict(face=.56, skull=.14, hand=.66, foot=.36, ribs=.31, hip=.38, limb=.31); KW.update({k: float(v) for k, v in (q.split('=') for q in os.environ.get('KW', '').split(',') if q)})
for i, (x, y, z) in enumerate(P):
    w = KW['limb']
    if z > .83: w = KW['face'] if y < 0 else KW['skull']
    elif HD[i]: w = KW['hand']
    elif z < .045: w = KW['foot']
    elif .60 < z < .83 and abs(x) < .1: w = KW['ribs']
    elif .42 < z < .60 and abs(x) < .13: w = KW['hip']
    if w: vg.add([i], w, 'REPLACE')
extra = [O['lo_mouth'], O['lo_teeth']]; dec(L, T - sum(tris(o) for o in extra), 'keep'); L.vertex_groups.clear(); weld(L, 1e-6)
for i, o in enumerate([L] + extra): a = o.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [i] * len(o.data.polygons))
print('skin', tris(L), 'mouth and teeth', [tris(o) for o in extra])
q_ = np.array([p.center for p in L.data.polygons]); q_[:, :] /= H; reg = lambda c: ('head' if c[2] > .83 else 'foot' if c[2] < .045 else 'arms' if abs(c[0]) > .125 or (abs(c[0]) > .1 and c[2] > .5) else 'shin' if c[2] < .27 else 'thigh' if c[2] < .47 else 'hip' if c[2] < .60 else 'chest'); from collections import Counter; print('LOW regions', Counter(reg(c) for c in q_)); keepers = [o for o in extra]
J = []
for o in keepers: c = o.copy(); c.data = o.data.copy(); S.collection.objects.link(c); J.append(c)
bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in J + [L]]; bpy.context.view_layer.objects.active = L; bpy.ops.object.join(); me = L.data
b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free()
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3)
# the face, its mouth and the hands get more of the texture: the unwrapper sees them bigger than they are
head = P[F].mean(1)[:, 2] > .835 * H; big = float(os.environ.get('BIG', '1.7')); Pu = P.copy(); hv = np.zeros(len(P), bool); hv[F[head].ravel()] = True; nv = len(P); Pu2 = np.vstack([P, P * big]); Fu = np.where(head[:, None], F + nv, F)
np.savez(out + '.npz', P=Pu2, F=Fu); r = subprocess.run(['python3', '-I', os.path.dirname(os.path.abspath(__file__)) + '/unwrap2.py', out + '.npz', out + '.npy', '900', '3', '40', '1.18', 'tight'], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(r.stdout[-300:], r.stderr[-600:]); U = np.load(out + '.npy')
for l in list(me.uv_layers): me.uv_layers.remove(l)
me.uv_layers.new(name='UVMap').data.foreach_set('uv', U.astype(np.float32).ravel()); me.materials.clear(); mt = bpy.data.materials.new('skin'); mt.use_nodes = True; me.materials.append(mt); me.polygons.foreach_set('material_index', [0] * len(me.polygons)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
if me.has_custom_normals: only(L); bpy.ops.mesh.customdata_custom_splitnormals_clear()
for n in ('lo_mouth', 'lo_teeth', 'far_mouth', 'far_teeth'): O[n].name = 'keep_' + n
for o in [o for o in O if o.type == 'EMPTY']: O.remove(o)
print('LOW', len(me.polygons), 'tris', len(me.vertices), 'verts'); bpy.ops.wm.save_as_mainfile(filepath=out)
