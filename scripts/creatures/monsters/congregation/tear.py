# blender -b --factory-startup -P tear.py -- <name>_far.blend <name>_all.blend [stretch=3.2] : where a hanging arm was fused to the flank, the skin would stretch like a web
# as soon as the arm goes up. Finds those faces over all clips, takes them out, and closes both wounds with raw flesh. Rewrites the far file; make the clips again after.
import bpy, bmesh, sys, numpy as np
far, al, *k = sys.argv[sys.argv.index('--') + 1 :]; K = float(k[0]) if k else 3.0; bpy.ops.wm.open_mainfile(filepath=al); S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); ad = arm.animation_data or arm.animation_data_create(); [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]; BAD = {}
ms = [o for o in S.objects if o.type == 'MESH']; G = {}
for m in ms: P = np.array([v.co for v in m.data.vertices]); F = np.array([p.vertices for p in m.data.polygons]); H = np.ptp(P[:, 2]); E = F[:, [[0, 1], [1, 2], [2, 0]]]; L = np.linalg.norm(P[E[..., 0]] - P[E[..., 1]], axis=2); gi = {g.index for g in m.vertex_groups if g.name.startswith(('upperarm', 'lowerarm', 'hand', 'fingers'))}; A = np.array([sum(g.weight for g in v.groups if g.group in gi) for v in m.data.vertices])[F]; G[m.name] = [F, E, L, H, np.zeros(len(F)), len(P), (A.max(1) > .1) & (A.min(1) < .9)]   # only where an arm meets the rest
for a in bpy.data.actions:
    ad.action = a; ad.action_slot = a.slots[0]; f0, f1 = [int(round(x)) for x in a.frame_range]
    for f in range(f0, f1 + 1, 4):
        S.frame_set(f); dg = bpy.context.evaluated_depsgraph_get()
        for m in ms: e = m.evaluated_get(dg).data; q = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', q); q = q.reshape(-1, 3); F, E, L, H, B, _, arms = G[m.name]; l = np.linalg.norm(q[E[..., 0]] - q[E[..., 1]], axis=2); np.maximum(B, np.where(l > .06 * H, l / np.maximum(L, .015 * H), 0).max(1) * arms, out=B)
bpy.ops.wm.open_mainfile(filepath=far)
for m in [o for o in bpy.data.objects if o.type == 'MESH']:
    F, E, L, H, B, nv, _ = G[m.name]; assert len(m.data.polygons) == len(F) and len(m.data.vertices) == nv, 'the two files do not match'
    im = next(n for n in m.data.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image; N = im.size[0]; px = np.empty(N * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(im.size[1], N, 4)[..., :3]; r = 10   # the wettest, reddest dark patch of the texture
    c = px[: px.shape[0] // r * r, : N // r * r].reshape(px.shape[0] // r, r, N // r, r, 3); mu, sd = c.mean((1, 3)), c.std((1, 3)).mean(-1); sc = (mu[..., 0] - mu[..., 1:].mean(-1)) / (mu.sum(-1) + .05) - 3 * sd - 2 * np.maximum(0, mu.mean(-1) - .16) - 9 * (mu.mean(-1) < .035); y, x = np.unravel_index(sc.argmax(), sc.shape); spot = ((x + .5) * r / N, (y + .5) * r / px.shape[0]); print('[tear] wound colour', mu[y, x].round(3))
    b = bmesh.new(); b.from_mesh(m.data); b.faces.ensure_lookup_table(); uv = b.loops.layers.uv.active; bad = [f for f in b.faces if B[f.index] > K]; old = {e for e in b.edges if e.is_boundary}; bmesh.ops.delete(b, geom=bad, context='FACES'); n0 = set(b.faces)
    new = [e for e in b.edges if e.is_boundary and e not in old]; res = bmesh.ops.holes_fill(b, edges=new, sides=60)['faces']; bmesh.ops.triangulate(b, faces=res); caps = [f for f in b.faces if f not in n0]
    for f in caps:
        f.smooth = True
        for i, l in enumerate(f.loops): l[uv].uv = (spot[0] + (i == 1) * 3 / N, spot[1] + (i == 2) * 3 / N)
    loose = [v for v in b.verts if not v.link_faces]; bmesh.ops.delete(b, geom=loose, context='VERTS'); b.to_mesh(m.data); b.free(); print('[tear]', m.name, 'faces out', len(bad), 'wounds closed with', len(caps), 'now', len(m.data.polygons))
bpy.ops.wm.save_mainfile()
