# The Shroud's skeleton (26 bones) out of joints.json, and forward kinematics in the body's own axes.
# Faces -Y, its left is +X, up is +Z. turn(x, y, z): degrees, x + nods down / leans forward, y + rolls to its right, z + looks to its left.
import bpy, json, math
from mathutils import Vector, Matrix, Quaternion
BONES = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'), ('spine_03', 'spine3', 'neck', 'spine_02'),
         ('neck_01', 'neck', 'head', 'spine_03'), ('Head', 'head', 'headtop', 'neck_01'), ('jaw', 'jaw', 'chin', 'Head')]
for s in 'lr':
    BONES += [(f'clavicle_{s}', f'clav_{s}', f'shoulder_{s}', 'spine_03'), (f'upperarm_{s}', f'shoulder_{s}', f'elbow_{s}', f'clavicle_{s}'), (f'lowerarm_{s}', f'elbow_{s}', f'wrist_{s}', f'upperarm_{s}'),
              (f'hand_{s}', f'wrist_{s}', f'knuckle_{s}', f'lowerarm_{s}'), (f'fingers_{s}', f'knuckle_{s}', f'fingertip_{s}', f'hand_{s}')]
BONES += [(f'gown_0{i}', f'g{i - 1}', f'g{i}', 'pelvis' if i == 1 else f'gown_0{i - 1}') for i in range(1, 6)]
for s in 'lr': BONES += [(f'hair_{s}1', f'hair0_{s}', f'hair1_{s}', 'Head'), (f'hair_{s}2', f'hair1_{s}', f'hair2_{s}', f'hair_{s}1')]
CHAINS = {'gown': [f'gown_0{i}' for i in range(1, 6)], 'hair_l': ['hair_l1', 'hair_l2'], 'hair_r': ['hair_r1', 'hair_r2']}


def joints(path): return {k: v for k, v in json.load(open(path)).items() if not k.startswith('_')}


def armature(J, name='shroud_rig'):
    ad = bpy.data.armatures.new('rig'); arm = bpy.data.objects.new(name, ad); bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
    for n, h, t, p in BONES:
        b = ad.edit_bones.new(n); b.head = Vector(J[h]); b.tail = Vector(J[t]); b.align_roll(Vector((0, 0, 1)) if n.startswith(('clavicle', 'upperarm', 'lowerarm', 'hand', 'fingers')) else Vector((0, -1, 0)))
        if p: b.parent = eb[p]; b.use_connect = False
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT'); return arm
