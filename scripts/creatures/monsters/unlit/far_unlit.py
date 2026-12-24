# blender -b --factory-startup -P far_unlit.py -- <rig.blend> <blend with keep_far_*> <joints.json> <out.blend> <triangles> [bake size] [kept size] : the mesh
# for far away and for phones. The near skin cut down (head and hands less), the simple mouth and its few teeth in place of the fine ones, a layout and textures of its own.
import bpy, bmesh, sys, os, json, subprocess, numpy as np; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from bakeparts import *; from unlit_weights import settle; from mathutils import kdtree
src, spare, jf, out, T, *z = sys.argv[sys.argv.index('--') + 1 :]; T = int(T); size, small = (int(z[0]), int(z[1])) if len(z) > 1 else (1024, 512); bpy.ops.wm.open_mainfile(filepath=src); S = bpy.context.scene
arm = next(o for o in S.objects if o.type == 'ARMATURE'); near = next(o for o in S.objects if o.type == 'MESH'); near.name = near.data.name = 'unlit'; names = [b.name for b in arm.data.bones]; arm.data.pose_position = 'REST'
with bpy.data.libraries.load(spare) as (a, b): b.objects = ['keep_far_mouth', 'keep_far_teeth']
extra = []
for o, p in zip(b.objects, (1, 2)):
    S.collection.objects.link(o); at = o.data.attributes.get('part') or o.data.attributes.new('part', 'INT', 'FACE'); at.data.foreach_set('value', np.full(len(o.data.polygons), p, np.int32)); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); extra.append(o)
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
c = piece(near, 0, 'unlit_lod'); me = c.data; me.name = 'unlit_lod'; only(c); m = bmesh.new(); m.from_mesh(me); bmesh.ops.remove_doubles(m, verts=m.verts, dist=.0012); m.to_mesh(me); m.free()
kept = {'Head': .5, 'lip_l': .55, 'lip_r': .55, 'neck_01': .3, 'hand_l': .42, 'hand_r': .42, 'arm2_lower_l': .38, 'arm2_lower_r': .38, 'spine_03': .38, 'spine_02': .38, 'spine_01': .36, 'pelvis': .40, 'clavicle_l': .3, 'clavicle_r': .3, 'thigh_l': .28, 'thigh_r': .28, 'calf_l': .24, 'calf_r': .24, 'upperarm_l': .28, 'upperarm_r': .28, 'lowerarm_l': .24, 'lowerarm_r': .24, 'arm2_upper_l': .26, 'arm2_upper_r': .26, 'foot_l': .28, 'foot_r': .28}; gn = {g.index: g.name for g in c.vertex_groups}; w = [max([kept.get(gn[g.group], 0) * g.weight for g in v.groups] or [0]) for v in me.vertices]; vg = c.vertex_groups.new(name='keepthis')
for i, x in enumerate(w): vg.add([i], x, 'REPLACE')
goal = T - sum(tris(o) for o in extra)
for _ in range(4):   # the modifier aims low or high when it weighs vertices
    t = tris(c)
    if t <= goal: break
    d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = goal / t; d.use_collapse_triangulate = True; d.vertex_group = 'keepthis'; d.vertex_group_factor = float(os.environ.get('KEEP', '1')); d.invert_vertex_group = True; bpy.ops.object.modifier_apply(modifier='dec')
at = me.attributes['part'].data; at.foreach_set('value', np.zeros(len(me.polygons), np.int32)); c.vertex_groups.clear(); only(*extra, c); bpy.ops.object.join(); me = c.data; me.materials.clear(); m = bmesh.new(); m.from_mesh(me); bmesh.ops.triangulate(m, faces=m.faces); m.to_mesh(me); m.free(); me.validate(); print('[far]', tris(c), 'triangles')
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); t = out.replace('.blend', '_uv'); hd = P[F].mean(1)[:, 2] > .835 * P[:, 2].max(); np.savez(t + '.npz', P=np.vstack([P, P * 1.6]), F=np.where(hd[:, None], F + len(P), F))   # the face gets more of the texture
print(subprocess.run(['python3', '-I', HERE + '/unwrap2.py', t + '.npz', t + '.npy', '640', '4', '60', '1.18', 'tight'], check=True, capture_output=True, text=True).stdout.strip()); me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
mat = bpy.data.materials.new('unlit_lod'); mat.use_nodes = True; me.materials.append(mat); hs = [piece(near, i, f'hi{i}') for i in range(3)]
bake_all(c, ((hs[0], ((.010, .03), (.025, .07), (.05, .2))), (hs[1], ((.005, .02), (.02, .06))), (hs[2], ((.004, .012), (.012, .04)))), size, 'unlit_lod', small)
for h in hs: bpy.data.objects.remove(h, do_unlink=True)
# weights: what the near skin just there has, then the face's own rules
nm = near.data; W0 = np.zeros((len(nm.vertices), len(names))); gi = {g.index: names.index(g.name) for g in near.vertex_groups}; np_ = parts_of(near); vs = sorted({i for p in nm.polygons if np_[p.index] == 0 for i in p.vertices}); kd = kdtree.KDTree(len(vs))
for v in nm.vertices:
    for g in v.groups: W0[v.index, gi[g.group]] = g.weight
for i in vs: kd.insert(nm.vertices[i].co, i)
kd.balance(); W = np.zeros((len(P), len(names)))
for i, p in enumerate(P):
    for _, j, d in kd.find_n(p, 5): W[i] += W0[j] / (d + .002) ** 2
W /= W.sum(1, keepdims=True); part = np.zeros(len(P), int); fp = parts_of(c)
for j, f in enumerate(F): part[f] = np.maximum(part[f], fp[j])
E = np.array([e.vertices[:] for e in me.edges]); W = settle(W, P, part, E, names, json.load(open(jf))); gs = [c.vertex_groups.new(name=x) for x in names]
for i in range(len(P)):
    k = np.argsort(-W[i])[:4]; w = W[i, k] / W[i, k].sum()
    for j, x in zip(k, w):
        if x > .008: gs[j].add([i], float(x), 'REPLACE')
c.parent = arm; c.matrix_world = near.matrix_world; c.modifiers.clear(); c.modifiers.new('Armature', 'ARMATURE').object = arm; arm.data.pose_position = 'POSE'; bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=out); print('[far] saved', out)
