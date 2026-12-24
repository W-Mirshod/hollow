import bpy, numpy as np
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH' and 'lod' not in o.name); [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]
def pts(f): bpy.context.scene.frame_set(int(f)); ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = np.empty(len(m.data.vertices) * 3, np.float32); ev.data.vertices.foreach_get('co', q); return q.reshape(-1, 3).copy()
for a in bpy.data.actions:
    arm.animation_data.action = a; arm.animation_data.action_slot = a.slots[0]; s, e = a.frame_range; A, B = pts(s), pts(e); n = a.name
    print('EN', n, 'sec', round((e - s) / 30, 2), 'first to last frame, largest gap cm', round(float(np.linalg.norm(A - B, axis=1).max()) * 100, 2), *(['top at start', round(float(A[:, 2].max()), 3)] if n == 'rise' else []), *(['height at end', round(float(B[:, 2].max()), 2)] if n == 'death' else []), *([('t', f / 30, 'reach m', round(float(-pts(f)[:, 1].min()), 2)) for f in (5, 7, 8, 9, 10, 12)] if 'attack' in n else []))
P = np.array([v.co for v in m.data.vertices]); print('EN height', P[:, 2].max(), P[:, 2].min(), 'weights', max(len(v.groups) for v in m.data.vertices), 'bones', len(arm.data.bones))
