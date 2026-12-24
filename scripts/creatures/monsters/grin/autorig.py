# Fit a humanoid armature (canonical UAL2 bone names) to a prepped mesh (prep.py) and bind it with automatic weights.
# usage: blender -b prep.blend --python autorig.py -- joints.json out.blend out_prefix(for joint dump)
import bpy, sys, json, math
import numpy as np
from mathutils import Vector, Matrix, kdtree
a = sys.argv[sys.argv.index('--') + 1:]
J = json.load(open(a[0]))
opt = J.pop('_opt', {})
def mirror(J):
    for k in list(J):
        if k.endswith('_l') and k[:-2] + '_r' not in J:
            x, y, z = J[k]; J[k[:-2] + '_r'] = [-x, y, z]
mirror(J)
ms = [o for o in bpy.data.objects if o.type == 'MESH']
# merge seam duplicates (UVs and materials live on face corners, so they survive), drop loose bits
for o in ms:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=opt.get('merge', 1e-4), use_sharp_edge_from_normals=False)
    bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
for o in ms: o.select_set(True)
body = max(ms, key=lambda o: len(o.data.polygons))
bpy.context.view_layer.objects.active = body
if len(ms) > 1: bpy.ops.object.join()
body.name = 'body'
me = body.data
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); P = co.reshape(-1, 3).astype(np.float64)

def refine_h(p, r, w=0.015, axes=(0, 1)):
    p = np.array(p, float)
    m = (np.abs(P[:, 2] - p[2]) < w) & (np.hypot(P[:, 0] - p[0], P[:, 1] - p[1]) < r)
    if m.sum() < 8: return p.tolist()
    q = P[m]; c = (q.min(0) + q.max(0)) / 2
    for i in axes: p[i] = c[i]
    return p.tolist()

def refine_d(p, d, r, w=0.015):
    p = np.array(p, float); d = np.array(d, float); d /= np.linalg.norm(d)
    rel = P - p; along = rel @ d; perp = rel - np.outer(along, d)
    m = (np.abs(along) < w) & (np.linalg.norm(perp, axis=1) < r)
    if m.sum() < 8: return p.tolist()
    u = np.cross(d, [0, 0, 1.0]);
    if np.linalg.norm(u) < 1e-3: u = np.cross(d, [1.0, 0, 0])
    u /= np.linalg.norm(u); v = np.cross(d, u)
    q = perp[m]; qu, qv = q @ u, q @ v
    cu, cv = (qu.min() + qu.max()) / 2, (qv.min() + qv.max()) / 2
    return (p + u * cu + v * cv).tolist()

R = opt.get('r', 0.12)
for it in range(0 if opt.get('bones') else 2):
    for s in 'lr':
        for k in ('knee', 'ankle'):
            if opt.get('refine_' + k, True): J[k + '_' + s] = refine_h(J[k + '_' + s], R)
        if opt.get('refine_hip', False): J['hip_' + s] = refine_h(J['hip_' + s], R * 1.2)
        for k, pa, ch in (('elbow', 'shoulder', 'wrist'), ('wrist', 'elbow', 'handtip')):
            if not opt.get('refine_' + k, True): continue
            d1 = np.subtract(J[k + '_' + s], J[pa + '_' + s]); d2 = np.subtract(J[ch + '_' + s], J[k + '_' + s])
            d = d1 / np.linalg.norm(d1) + d2 / np.linalg.norm(d2)
            J[k + '_' + s] = refine_d(J[k + '_' + s], d, R * (0.8 if k == 'wrist' else 1.0))
        if opt.get('refine_ball', True): J['ball_' + s] = refine_h(J['ball_' + s], 0.07, w=0.02, axes=(0,))
if opt.get('auto_feet'):
    for s in 'lr':
        x0 = J['ball_' + s][0]
        m = (P[:, 2] < 0.05 * J['headtop'][2] / 2.3) & (np.abs(P[:, 0] - x0) < 0.12) & (np.abs(P[:, 1] - J['ankle_' + s][1]) < 0.45)
        q = P[m]; i = np.argmin(q[:, 1]); tip = q[i]
        J['toe_' + s] = [float(tip[0]), float(tip[1]), 0.02]
        J['ball_' + s] = [float(tip[0] * 0.6 + J['ankle_' + s][0] * 0.4), float(tip[1] + opt.get('toe_len', 0.09)), 0.04]
json.dump(J, open(a[2] + '_joints.json', 'w'), indent=1)

BONES = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'),
         ('spine_03', 'spine3', 'neck', 'spine_02'), ('neck_01', 'neck', 'head', 'spine_03'), ('Head', 'head', 'headtop', 'neck_01')]
for s in 'lr':
    BONES += [('clavicle_' + s, 'clav_' + s, 'shoulder_' + s, 'spine_03'), ('upperarm_' + s, 'shoulder_' + s, 'elbow_' + s, 'clavicle_' + s),
              ('lowerarm_' + s, 'elbow_' + s, 'wrist_' + s, 'upperarm_' + s), ('hand_' + s, 'wrist_' + s, 'handtip_' + s, 'lowerarm_' + s),
              ('thigh_' + s, 'hip_' + s, 'knee_' + s, 'pelvis'), ('calf_' + s, 'knee_' + s, 'ankle_' + s, 'thigh_' + s),
              ('foot_' + s, 'ankle_' + s, 'ball_' + s, 'calf_' + s), ('ball_' + s, 'ball_' + s, 'toe_' + s, 'foot_' + s)]
# A body that is no biped (wings, four legs, a trailing gown) brings its own list: _opt.bones = [[name, head, tail, parent], ...]
# over joints of any name; _opt.more adds to the biped's instead.
if opt.get('bones'): BONES = [tuple(b) for b in opt['bones']]
BONES += [tuple(b) for b in opt.get('more', [])]
ad = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(arm)
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for n, h, t, p in BONES:
    b = ad.edit_bones.new(n); b.head = Vector(J[h]); b.tail = Vector(J[t])
    b.use_deform = n not in opt.get('no_deform', [])
    # roll: bone z axis towards the body's front (-Y) for spine/legs, up for arms
    b.align_roll(Vector((0, -1, 0)) if not n.startswith(('clavicle', 'upperarm', 'lowerarm', 'hand', 'wing')) else Vector((0, 0, 1)))
    if p: b.parent = eb[p]; b.use_connect = (Vector(J[h]) - eb[p].tail).length < 1e-6
    eb[n] = b
bpy.ops.object.mode_set(mode='OBJECT')
# bind: heat weights on the merged body, then a spatial blur of the weights (every vertex within r, whatever piece it
# is on): layers of clothing, eyes and teeth then move with the skin under them, and the heat solve's holes fill in
import bmesh
names = [b.name for b in ad.bones]
def heat(obj):
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    Wx = np.zeros((len(obj.data.vertices), len(names)), np.float32)
    gn = {g.index: g.name for g in obj.vertex_groups}
    for v in obj.data.vertices:
        for g in v.groups:
            if gn[g.group] in names: Wx[v.index, names.index(gn[g.group])] = g.weight
    return Wx
if opt.get('heat_proxy'):
    # heat on a cleaned, decimated copy (sculpts with many shells and seams defeat the solver), copied back by nearest
    proxy = body.copy(); proxy.data = body.data.copy(); proxy.name = 'proxy'; bpy.context.scene.collection.objects.link(proxy)
    bm = bmesh.new(); bm.from_mesh(proxy.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=opt.get('proxy_merge', 0.002))
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    loose = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(proxy.data); bm.free()
    if len(proxy.data.polygons) > opt['heat_proxy']:
        dm = proxy.modifiers.new('dm', 'DECIMATE'); dm.ratio = opt['heat_proxy'] / len(proxy.data.polygons)
        bpy.context.view_layer.objects.active = proxy; bpy.ops.object.modifier_apply(modifier='dm')
    print('[autorig] heat proxy faces', len(proxy.data.polygons))
    Wp = heat(proxy)
    pco = np.empty(len(proxy.data.vertices) * 3, np.float32); proxy.data.vertices.foreach_get('co', pco); pco = pco.reshape(-1, 3)
    if not Wp.any() and opt.get('heat_file'):       # the solver failed on this mesh: the weights it found on an earlier build of the same body
        h = np.load(opt['heat_file']); pco = h['P']; Wp = np.zeros((len(pco), len(names)), np.float32)
        for j, n_ in enumerate(h['names']): Wp[:, names.index(str(n_))] = h['W'][:, j]
        print('[autorig] heat solve failed; weights from', opt['heat_file'])
    ok = np.where(Wp.sum(1) > 1e-3)[0]
    print('[autorig] proxy weighted', len(ok), 'of', len(pco))
    kp = kdtree.KDTree(len(ok))
    for i, gi in enumerate(ok): kp.insert(pco[gi], i)
    kp.balance()
    W = np.zeros((len(P), len(names)), np.float32)
    for vi in range(len(P)):
        acc = np.zeros(len(names), np.float32); ws = 0
        for _, i, d in kp.find_n(P[vi], 3):
            k = 1 / (d + 1e-4); acc += Wp[ok[i]] * k; ws += k
        W[vi] = acc / ws
    bpy.data.objects.remove(proxy, do_unlink=True)
    body.parent = arm; body.matrix_parent_inverse = Matrix.Identity(4)
    if not any(m.type == 'ARMATURE' for m in body.modifiers):
        md = body.modifiers.new('Armature', 'ARMATURE'); md.object = arm
else:
    W = heat(body)
# small separate pieces (belts, buckles, eyes, teeth, nails) take the weights of the big pieces around them
E = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
par = np.arange(len(P))
def find(x):
    while par[x] != x:
        par[x] = par[par[x]]; x = par[x]
    return x
for a_, b_ in E:
    ra, rb = find(a_), find(b_)
    if ra != rb: par[ra] = rb
roots = np.array([find(i) for i in range(len(P))])
uniq, cnt = np.unique(roots, return_counts=True)
big = set(uniq[cnt >= opt.get('island_min', 0.04) * len(P)].tolist())
small = np.array([r not in big for r in roots])
print('[autorig] islands', len(uniq), 'big', [int(c) for c in cnt[cnt >= opt.get('island_min', 0.04) * len(P)]], 'small verts', int(small.sum()))
W[small] = 0
tot = W.sum(1)
print('[autorig] heat unweighted', int((tot < 1e-3).sum()), 'of', len(me.vertices))
kd = kdtree.KDTree(len(P))
for i, p in enumerate(P): kd.insert(p, i)
kd.balance()
r = opt.get('blur', 0.03)
for it in range(opt.get('blur_iters', 2)):
    Wn = W / np.maximum(W.sum(1, keepdims=True), 1e-6)
    has = W.sum(1) > 1e-3
    out = np.zeros_like(W)
    for vi in range(len(P)):
        hits = kd.find_range(P[vi], r)
        acc = np.zeros(len(names), np.float32); ws = 0.0
        for _, j, d in hits:
            if not has[j]: continue
            k = 1.0 - d / r * 0.7; acc += Wn[j] * k; ws += k
        if ws == 0:
            _, j, _ = kd.find(P[vi]) if False else (None, None, None)
            out[vi] = Wn[vi]
        else: out[vi] = acc / ws
    W = out
# still empty (far from any weighted vertex): nearest weighted vertex
has = W.sum(1) > 1e-3
if (~has).any():
    good = np.where(has)[0]; kg = kdtree.KDTree(len(good))
    for i, gi in enumerate(good): kg.insert(P[gi], i)
    kg.balance()
    for vi in np.where(~has)[0]:
        _, i, _ = kg.find(P[vi]); W[vi] = W[good[i]]
    print('[autorig] filled', int((~has).sum()))
# keep the 4 largest, normalised
for g in list(body.vertex_groups): body.vertex_groups.remove(g)
groups = [body.vertex_groups.new(name=n) for n in names]
acc = {}
for vi in range(len(P)):
    w = W[vi]; top = np.argsort(-w)[:4]; tw = w[top].sum()
    for gi in top:
        if w[gi] > 0.01: acc.setdefault(int(gi), []).append((vi, float(w[gi] / tw)))
for gi, lst in acc.items():
    for vi, ww in lst: groups[gi].add([vi], ww, 'REPLACE')
bpy.ops.wm.save_as_mainfile(filepath=a[1])
print('[autorig] saved', a[1])
