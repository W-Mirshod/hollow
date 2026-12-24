# blender -b built.blend -P low.py -- clip : lowest point and what bone it belongs to, every third frame
import bpy, sys, numpy as np
c = sys.argv[sys.argv.index('--') + 1]; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = bpy.data.objects['severed']; ad = arm.animation_data or arm.animation_data_create(); ad.action = bpy.data.actions[c]; ad.action_slot = ad.action.slots[0]
for f in range(0, int(ad.action.frame_range[1]) + 1, 3):
    bpy.context.scene.frame_set(f); e = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); P = np.empty(len(e.data.vertices) * 3, np.float32); e.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); r = []
    for g in ('Head', 'jaw', 'wing1_l', 'wing2_l', 'wing3_l', 'wing1_r', 'wing3_r', 'spine_1', 'spine_5', 'tail_3'):
        i = m.vertex_groups[g].index; s = [v.index for v in m.data.vertices if any(k.group == i and k.weight > .6 for k in v.groups)]; r.append(f'{g} {P[s, 2].min():.2f}' if s else g + ' -')
    print('LOW', f, round(float(P[:, 2].min()), 3), ' '.join(r))
