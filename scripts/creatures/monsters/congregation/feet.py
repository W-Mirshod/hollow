# blender -b --factory-startup -P feet.py -- <all.blend> <clip,clip> : per frame, each foot's speed backwards (m/s) / height of its lowest skin (cm): planted feet should read the clip's speed / 0
import bpy, sys, numpy as np; a_ = sys.argv[sys.argv.index('--') + 1 :]
bpy.ops.wm.open_mainfile(filepath=a_[0]); S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); m = next(o for o in S.objects if o.type == 'MESH' and 'lod' in o.name); ad = arm.animation_data; [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]
gi = {g.index: g.name for g in m.vertex_groups}; dom = [gi[max(v.groups, key=lambda g: g.weight).group] for v in m.data.vertices]; I = {s: np.array([d in ('foot_' + s, 'ball_' + s) for d in dom]) for s in 'lr'}
for c in a_[1].split(','):
    a = bpy.data.actions[c]; ad.action = a; ad.action_slot = a.slots[0]; f0, f1 = [int(round(x)) for x in a.frame_range]; R = {'l': [], 'r': []}
    for f in range(f0, f1 + 1):
        S.frame_set(f); e = m.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; p = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', p); p = p.reshape(-1, 3); M = np.array(m.matrix_world); p = p @ M[:3, :3].T + M[:3, 3]
        for s in 'lr': h = arm.matrix_world @ arm.pose.bones['foot_' + s].head; R[s].append((h.y, p[I[s], 2].min()))
    for s in 'lr': r = np.array(R[s]); print('[feet]', c, s, ' '.join(f'{(r[k + 1, 0] - r[k, 0]) * 30:.1f}/{r[k, 1] * 100:.0f}' for k in range(len(r) - 1)))
