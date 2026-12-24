# blender -b built.blend -P loop.py : first against last frame of the looping clips (largest vertex gap, cm), and lowest point of every clip
import bpy, numpy as np
S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); m = max((o for o in S.objects if o.type == 'MESH' and not o.name.startswith('hi_') and o.find_armature()), key=lambda o: len(o.data.vertices))
if arm.animation_data:
    for t in list(arm.animation_data.nla_tracks): arm.animation_data.nla_tracks.remove(t)
else: arm.animation_data_create()
def P(f):
    S.frame_set(f); d = bpy.context.evaluated_depsgraph_get(); e = m.evaluated_get(d).to_mesh(); q = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', q); return q.reshape(-1, 3)
for A in bpy.data.actions:
    arm.animation_data.action = A
    if hasattr(arm.animation_data, 'action_slot') and A.slots: arm.animation_data.action_slot = A.slots[0]
    a, b = [int(round(x)) for x in A.frame_range]; p0, p1 = P(a), P(b); lo = min(P(f)[:, 2].min() for f in np.linspace(a, b, 9).round().astype(int).tolist())
    print('LOOP', A.name, a, b, 'first-last %.2f cm' % (100 * np.linalg.norm(p0 - p1, axis=1).max()), 'lowest %.1f cm' % (lo * 100))
