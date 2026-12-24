# blender -b --factory-startup -P dummy.py -- joints.json out.blend : a stick figure with the monster's skeleton, to try motion on
import bpy, sys, json, math
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
J = json.load(open(a[0])); J.pop('_opt', None); k = 1.85 / 1.86
J = {n: Vector(v) * k for n, v in J.items()}
bpy.ops.wm.read_factory_settings(use_empty=True)
B = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'), ('spine_03', 'spine3', 'neck', 'spine_02'), ('neck_01', 'neck', 'head', 'spine_03'), ('Head', 'head', 'headtop', 'neck_01')]
for s in 'lr':
    B += [(b + s, h + s, t + s, p if p == 'spine_03' or p == 'pelvis' else p + s) for b, h, t, p in (('clavicle_', 'clav_', 'shoulder_', 'spine_03'), ('upperarm_', 'shoulder_', 'elbow_', 'clavicle_'), ('lowerarm_', 'elbow_', 'wrist_', 'upperarm_'), ('hand_', 'wrist_', 'handtip_', 'lowerarm_'), ('thigh_', 'hip_', 'knee_', 'pelvis'), ('calf_', 'knee_', 'ankle_', 'thigh_'), ('foot_', 'ankle_', 'ball_', 'calf_'), ('ball_', 'ball_', 'toe_', 'foot_'))]
    d = (J['handtip_' + s] - J['wrist_' + s]).normalized(); J['kn_' + s] = J['wrist_' + s] + d * .1; J['kt_' + s] = J['wrist_' + s] + d * .36; B.append(('knives_' + s, 'kn_' + s, 'kt_' + s, 'hand_' + s))
J['jawh'] = J['head'] + Vector((0, .0, .03)); J['jawt'] = J['head'] + Vector((0, -.12, -.02)); B.append(('jaw', 'jawh', 'jawt', 'Head'))
J['ragh'] = J['pelvis'] + Vector((0, .1, .0)); J['ragt'] = J['pelvis'] + Vector((0, .14, -.35)); B.append(('rag', 'ragh', 'ragt', 'pelvis'))
ad = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for n, h, t, p in B:
    b = ad.edit_bones.new(n); b.head = J[h]; b.tail = J[t]; eb[n] = b
    if p: b.parent = eb[p]
    b.align_roll(Vector((0, -1, 0)) if not n.startswith(('clav', 'upper', 'lower', 'hand', 'knives')) else Vector((0, 0, 1)))
bpy.ops.object.mode_set(mode='OBJECT')
W = {'pelvis': .11, 'spine_01': .1, 'spine_02': .11, 'spine_03': .12, 'neck_01': .045, 'Head': .085, 'clavicle': .04, 'upperarm': .042, 'lowerarm': .034, 'hand': .03, 'thigh': .07, 'calf': .05, 'foot': .04, 'ball': .035, 'knives': .03, 'jaw': .05, 'rag': .06}
V, F, C, G = [], [], [], []
for n, h, t, p in B:
    A, Z = J[h], J[t]; u = (Z - A).normalized(); w = W.get(n, W.get(n[:-2], .04)); q = Vector((1, 0, 0)); q = (q - u * q.dot(u)).normalized(); r = u.cross(q); th = .006 if 'knives' in n or n == 'rag' else w * .8
    b = len(V)
    for e, kk in ((A, 1), (Z, .7)): V += [e + q * w * kk * i + r * th * kk * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F += [tuple(b + i for i in f) for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0))]; C += [n] * 6; G += [(n, range(b, b + 8))]
me = bpy.data.meshes.new('body'); me.from_pydata(V, [], F); o = bpy.data.objects.new('body', me); bpy.context.scene.collection.objects.link(o)
cols = {'jaw': (.6, .1, .1, 1), 'Head': (.8, .75, .65, 1), 'knives': (.75, .8, .85, 1), 'rag': (.3, .4, .5, 1), '_l': (.35, .5, .35, 1), '_r': (.6, .4, .3, 1)}
mats = {}
for i, n in enumerate(C):
    c = next((v for k, v in cols.items() if n.startswith(k) or n.endswith(k)), (.5, .5, .55, 1))
    if c not in mats: m = bpy.data.materials.new('m'); m.diffuse_color = c; me.materials.append(m); mats[c] = len(me.materials) - 1
    me.polygons[i].material_index = mats[c]
for n, vs in G: g = o.vertex_groups.new(name=n); g.add(list(vs), 1, 'REPLACE')
o.modifiers.new('A', 'ARMATURE').object = arm; o.parent = arm
bpy.ops.wm.save_as_mainfile(filepath=a[1])
