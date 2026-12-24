# blender -b built.blend -P slide.py : speed of the standing foot against the clip's ground speed (cm/s, in place clips; body faces -Y, so a planted foot moves +Y)
import bpy, numpy as np
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); S = bpy.context.scene; ad = rig.animation_data or rig.animation_data_create()
for t in ad.nla_tracks: t.mute = True
toe = [b.name for b in rig.pose.bones if 'toe' in b.name.lower() or 'ball' in b.name.lower()] or [b.name for b in rig.pose.bones if 'foot' in b.name.lower()]
for n, v in (('walk', 1.55), ('walk2', 1.7), ('run', 3.3), ('sprint', 5.2)):
    a = bpy.data.actions[n]; ad.action = a; ad.action_slot = a.slots[0]; f0, f1 = map(int, a.frame_range); P = []
    for f in range(f0, f1 + 1): S.frame_set(f); P.append([tuple(rig.pose.bones[t].head) for t in toe])
    P = np.array(P); z = P[..., 2]; vy = np.diff(P[..., 1], axis=0) * 30; lo = z.min(0); out = []
    for i in range(len(toe)):
        st = (z[:-1, i] < lo[i] + .02) & (z[1:, i] < lo[i] + .02); out += list(vy[st, i])
    print('SLIDE', n, 'ground', v, 'standing foot mean %.2f min %.2f max %.2f frames %d of %d' % (np.mean(out), min(out), max(out), len(out), 2 * (f1 - f0)))
