# blender -b bound.blend -P weights.py -- out.blend : what autorig's heat weights cannot know. The jaw takes the skin under a line from the corners
# of the mouth to its hinge, its own teeth and the tongue; the upper teeth and the eyes stay with the skull.
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; m = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices)); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); me = m.data; n = len(me.vertices); G = [g.name for g in m.vertex_groups]
P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); x, y, z = P.T; pid = np.empty(n, np.float32); me.attributes['pid'].data.foreach_get('value', pid); pid = np.rint(pid).astype(int); W = np.zeros((n, len(G)))
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-6); J, H = G.index('jaw'), G.index('Head')
t = P[pid == 2]; mx, mz = (t[:, 0].min() + t[:, 0].max()) / 2, (t[:, 2].min() + t[:, 2].max()) / 2; hb = np.array(arm.data.bones['jaw'].head_local); st = lambda a, lo, hi: (lambda u: u * u * (3 - 2 * u))(np.clip((a - lo) / (hi - lo), 0, 1)); print('MOUTH x', round(float(mx), 4), 'z', round(float(mz), 4), 'hinge', hb.round(3))
def under(A, B): d = np.array(B) - A; nrm = np.array([d[1], -d[0]]) / np.hypot(*d); return (y - A[0]) * nrm[0] + (z - A[1]) * nrm[1]   # metres below the line A -> B (seen from the side)
corner = float(np.median(t[np.abs(t[:, 2] - mz) < .014][:, 1])) if (np.abs(t[:, 2] - mz) < .014).any() else -.175
soft = np.where(y < corner + .02, .009, .009 + np.clip((y - corner - .02) / .06, 0, 1) * .020); s = under((corner, mz), (hb[1], hb[2])); front = -under((corner + .060, mz - .085), (hb[1] + .018, mz + .015))
w = st(s, -soft, soft) * st(front, -.012, .014) * (np.abs(x - mx) < .10) * (y < hb[1] + .03) * (z > mz - .10); w[W[:, H] + W[:, G.index('neck_01')] < .3] = 0
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1); skin = pid == 0
for _ in range(3): a = (np.bincount(E[:, 0], w[E[:, 1]], n) + np.bincount(E[:, 1], w[E[:, 0]], n)) / deg; w = np.where(skin, .5 * w + .5 * a, w)
w[pid == 2] = (z[pid == 2] < mz) * 1.0; tongue = (pid == 1) & (np.abs(x - mx) < .0225) & (z < mz) & (np.array(me.attributes['pcol'].data[0].color)[0] > -1); c = np.empty(n * 4, np.float32); me.attributes['pcol'].data.foreach_get('color', c); c = c.reshape(-1, 4)
thr = pid == 1; w[thr] = st(mz - z[thr], -.026, .026) * st(-(y[thr] - (hb[1] - .035)), 0, .05); hot = thr & (c[:, 0] > .10) & (np.abs(x - mx) < .021) & (z < mz - .004) & (z > mz - .035); w[hot] = 1.0; w[pid >= 3] = 0
own = pid > 0; W[own] = 0; W[own, H] = 1
f = skin & (y < -.06) & (z > mz + .03) & (np.abs(x) < .12); W[f] = 0; W[f, H] = 1   # the face is bone and tight skin: it does not follow the neck
W *= (1 - w)[:, None]; W[:, J] += w; print('jaw takes', int((w > .5).sum()), 'of', n)
for g in m.vertex_groups: g.remove(range(n))
keep = np.argsort(-W, 1)[:, :4]
for i in range(n):
    q = W[i, keep[i]]; q = q / q.sum()
    for j, a in zip(keep[i], q):
        if a > .004: m.vertex_groups[int(j)].add([i], float(a), 'REPLACE')
for b in arm.data.bones: b.use_deform = True
bpy.ops.wm.save_as_mainfile(filepath=out)
