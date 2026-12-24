# blender -b x.blend -P loops.py : does each looped clip end on the pose it starts with (degrees, cm)
import bpy, math
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); S = bpy.context.scene
def pose(f):
    S.frame_set(int(f), subframe=f % 1); return {b.name: b.matrix_basis.copy() for b in rig.pose.bones}
for a in bpy.data.actions:
    rig.animation_data_create(); 
    for t in rig.animation_data.nla_tracks: t.mute = True
    rig.animation_data.action = a
    if hasattr(rig.animation_data, 'action_slot') and a.slots: rig.animation_data.action_slot = a.slots[0]
    s, e = a.frame_range; p, q = pose(s), pose(e)
    d = max((math.degrees(p[n].to_quaternion().rotation_difference(q[n].to_quaternion()).angle), n) for n in p if n != 'rag')
    t = max(((p[n].translation - q[n].translation).length * 100, n) for n in p if n != 'rag')
    print('LOOP', a.name, round(s, 1), round(e, 1), 'turn %.2f %s' % d, 'move %.2f %s' % t)
