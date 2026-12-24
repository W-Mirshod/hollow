# blender -b built.blend -P minz.py : how deep any skin goes under the floor, a clip at a time, and which bone's
import bpy, numpy as np
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH' and 'lod' not in o.name); [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]; G = [g.name for g in m.vertex_groups]; own = np.array([max(v.groups, key=lambda g: g.weight).group for v in m.data.vertices])
import sys
for a in bpy.data.actions:
    if '--' in sys.argv and a.name not in sys.argv: continue
    arm.animation_data.action = a; arm.animation_data.action_slot = a.slots[0]; s, e = map(int, a.frame_range); r = {}; last = {}
    for f in range(s, e + 1, 2 if e - s > 40 else 1):
        bpy.context.scene.frame_set(f); ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = np.empty(len(own) * 3, np.float32); ev.data.vertices.foreach_get('co', q); z = q.reshape(-1, 3)[:, 2]
        for g in np.unique(own):
            k = float(z[own == g].min()); last[G[g]] = k
            if k < r.get(G[g], (0, 0))[0]: r[G[g]] = (k, f)
    print('MZ', a.name, 'last', {k: round(v, 3) for k, v in last.items() if v < -.01}, 'worst', {k: (round(v[0], 3), v[1]) for k, v in r.items() if v[0] < -.012} if a.name != 'rise' else '')
