# blender -b built.blend -P stretch.py : where edges stretch or shrink most, per clip
import bpy, numpy as np
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = bpy.data.objects['severed']; ad = arm.animation_data or arm.animation_data_create()
E = np.empty(len(m.data.edges) * 2, np.int32); m.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); R = np.empty(len(m.data.vertices) * 3, np.float32); m.data.vertices.foreach_get('co', R); R = R.reshape(-1, 3); L = np.linalg.norm(R[E[:, 0]] - R[E[:, 1]], axis=1); C = (R[E[:, 0]] + R[E[:, 1]]) / 2
gn = {g.index: g.name for g in m.vertex_groups}; own = [' '.join(f'{gn[g.group]}:{g.weight:.1f}' for g in sorted(v.groups, key=lambda g: -g.weight)[:2]) for v in m.data.vertices]
for a in sorted(bpy.data.actions, key=lambda a: a.name):
    ad.action = a; ad.action_slot = a.slots[0]; w = np.zeros(len(E)); wf = np.zeros(len(E), int)
    for f in range(0, int(a.frame_range[1]) + 1, 2):
        bpy.context.scene.frame_set(f); e = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); P = np.empty(len(R) * 3, np.float32); e.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); d = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) - L; g = d > w; w[g] = d[g]; wf[g] = f
    print('STR', a.name, 'edges over +25 mm', int((w > .025).sum()), 'over +40 mm', int((w > .04).sum()))
    for i in np.argsort(-w)[:5]: print('STR   ', f'+{w[i] * 1000:.0f} mm on {L[i] * 1000:.0f} mm, frame {wf[i]}, at', C[i].round(2), own[E[i, 0]], '|', own[E[i, 1]])
