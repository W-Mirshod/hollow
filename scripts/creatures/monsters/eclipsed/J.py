# joints of the Eclipsed, metres, body facing -Y, Z up, its left +X. Bones: name, head, tail, parent
def full(J):
    for k in list(J):
        if k.endswith('_l') and k[:-2] + '_r' not in J: x, y, z = J[k]; J[k[:-2] + '_r'] = [-x, y, z]
    return J
GUESS = full(dict(pelvis=[0, .02, 1.66], spine1=[0, .02, 1.86], spine2=[0, .03, 2.06], spine3=[0, .04, 2.26], neck=[0, .06, 2.52], head=[0, .05, 2.72], headtop=[0, .0, 3.11],
    jaw=[0, -.02, 2.82], chin=[0, -.28, 2.66], halo=[0, .33, 2.977], halotip=[0, .45, 2.977], clav_l=[.06, .03, 2.44], shoulder_l=[.33, .05, 2.42], elbow_l=[.59, .09, 2.12], wrist_l=[.705, -.275, 1.985], hand_dir=[.10, -.80, -.58],
    handtip_l=[.75, -.48, 1.90], fingertip_l=[.77, -.56, 1.72], sleeve_l=[.65, -.12, 2.02], sleevetip_l=[.68, -.06, 1.02], hip_l=[.15, .02, 1.62], knee_l=[.25, -.03, .90], ankle_l=[.345, -.02, .15], toe_l=[.37, -.24, .03],
    crater=[0, -.25, 2.85], grow=[1.0], skf=[0, -.22, 1.80], skf2=[0, -.33, .06], skb=[0, .20, 1.80], skb2=[0, .48, .06], skl_l=[.24, 0, 1.80], skl2_l=[.45, .08, .06]))
BONES = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'), ('spine_03', 'spine3', 'neck', 'spine_02'), ('neck_01', 'neck', 'head', 'spine_03'),
    ('Head', 'head', 'headtop', 'neck_01'), ('jaw', 'jaw', 'chin', 'Head'), ('halo', 'halo', 'halotip', 'Head'), ('skirt_f', 'skf', 'skf2', 'pelvis'), ('skirt_b', 'skb', 'skb2', 'pelvis')]
for s in 'lr':
    BONES += [('clavicle_' + s, 'clav_' + s, 'shoulder_' + s, 'spine_03'), ('upperarm_' + s, 'shoulder_' + s, 'elbow_' + s, 'clavicle_' + s), ('lowerarm_' + s, 'elbow_' + s, 'wrist_' + s, 'upperarm_' + s),
        ('hand_' + s, 'wrist_' + s, 'handtip_' + s, 'lowerarm_' + s), ('fingers_' + s, 'handtip_' + s, 'fingertip_' + s, 'hand_' + s), ('sleeve_' + s, 'sleeve_' + s, 'sleevetip_' + s, 'lowerarm_' + s),
        ('thigh_' + s, 'hip_' + s, 'knee_' + s, 'pelvis'), ('calf_' + s, 'knee_' + s, 'ankle_' + s, 'thigh_' + s), ('foot_' + s, 'ankle_' + s, 'toe_' + s, 'calf_' + s), ('skirt_' + s, 'skl_' + s, 'skl2_' + s, 'pelvis')]
def armature(J, name='rig'):
    import bpy; from mathutils import Vector
    ad = bpy.data.armatures.new(name); arm = bpy.data.objects.new(name, ad); bpy.context.scene.collection.objects.link(arm); bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
    for n, h, t, p in BONES:
        b = ad.edit_bones.new(n); b.head = Vector(J[h]); b.tail = Vector(J[t]); b.align_roll(Vector((0, 0, 1)) if n.startswith(('clav', 'upper', 'lower', 'hand', 'fing', 'halo')) else Vector((0, -1, 0)))
        if p: b.parent = eb[p]; b.use_connect = False
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT'); assert len(ad.bones) == 30, len(ad.bones); return arm
