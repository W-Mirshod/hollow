# blender -b built.blend -P cutb.py : how deep the blades go into the creature's own trunk, head or legs, a clip at a time
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH' and 'lod' not in o.name); [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]; G = [g.name for g in m.vertex_groups]; own = np.array([max(v.groups, key=lambda g: g.weight).group for v in m.data.vertices]); R = np.array([v.co for v in m.data.vertices])
bl = np.where(np.isin(own, [G.index('lowerarm_l'), G.index('lowerarm_r')]) & (R[:, 2] < .88))[0]; body = [i for i, g in enumerate(G) if g.startswith(('pelvis', 'spine', 'neck', 'Head', 'thigh', 'calf', 'foot', 'ball'))]; F = [tuple(p.vertices) for p in m.data.polygons if all(own[v] in body for v in p.vertices)]; print('CB blade vertices', len(bl))
for a in bpy.data.actions:
    arm.animation_data.action = a; arm.animation_data.action_slot = a.slots[0]; s, e = map(int, a.frame_range); w = []
    for f in range(s, e + 1, 3 if e - s > 40 else 2):
        bpy.context.scene.frame_set(f); ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = np.empty(len(own) * 3, np.float32); ev.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); t = BVHTree.FromPolygons(q.tolist(), F); d = 0; k = 0
        for i in bl:
            p = Vector(q[i]); up = t.ray_cast(p, Vector((0, .3, .95))); n = 0; o = p
            h = t.find_nearest(p, .12)
            if h[0] is not None and (p - h[0]).dot(h[1]) < -.004:
                # inside only if a ray crosses the skin an odd number of times
                o = p.copy(); dr = Vector((.31, .17, .93)).normalized()
                for _ in range(20):
                    r = t.ray_cast(o, dr)
                    if r[0] is None: break
                    n += 1; o = r[0] + dr * 1e-4
                if n % 2: k += 1; d = max(d, h[3])
        if k: w.append((f, k, round(d * 100, 1)))
    print('CB', a.name, 'frames with a blade in the body (frame, vertices, cm)', w[:8], len(w))
