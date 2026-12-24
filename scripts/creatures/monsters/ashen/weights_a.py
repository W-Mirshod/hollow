# blender -b rig.blend -P weights_a.py -- out.blend : what heat weights cannot know (run after regions.py). The skull and the lower mouth are one bone's,
# the fangs go with the bone they stand on, cord and cloth hang from the hips and the long strips give way to the legs behind them.
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; m = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices)); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); me = m.data; n = len(me.vertices); G = [g.name for g in m.vertex_groups]
P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); x, y, z = P.T; pid = np.empty(n, np.float32); me.attributes['pid'].data.foreach_get('value', pid); pid = np.rint(pid).astype(int); W = np.zeros((n, len(G)))
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-6); I = G.index; st = lambda a, lo, hi: (lambda u: u * u * (3 - 2 * u))(np.clip((a - lo) / (hi - lo), 0, 1)); skin = pid == 0
jaw = W[:, I('jaw_l')] + W[:, I('jaw_r')]
# above a line from under the chin to the nape everything is skull
A, B = np.array([-.125, 1.452]), np.array([.085, 1.560]); d = (B - A) / np.hypot(*(B - A)); s = (z - A[1]) * d[0] - (y - A[0]) * d[1]; hw = st(s, -.022, .020) * (np.abs(x) < .20) * (z > 1.43) * (y < .13)
hw = np.where(skin, hw * (1 - jaw), 0); W *= (1 - hw)[:, None]; W[:, I('Head')] += hw; print('HEAD takes', int((hw > .5).sum()))
t = pid == 2; W[t] = 0; side = np.where(np.abs(x + .005) > .083, np.where(x > 0, I('jaw_l'), I('jaw_r')), I('Head')); W[np.where(t)[0], side[t]] = 1; print('teeth on jaws', int((t & (np.abs(x + .005) > .083)).sum()), 'on head', int((t & (np.abs(x + .005) <= .083)).sum()))
c = pid == 1; W[c] = 0; low = st(1.0 - z, .10, .34) * .62; back = y > .06; w = np.where(back, low, low * .55); L = st(x, -.05, .05)
W[c, I('pelvis')] = (1 - w)[c]; W[c, I('thigh_l')] = (w * L)[c]; W[c, I('thigh_r')] = (w * (1 - L))[c]
for g in m.vertex_groups: g.remove(range(n))
keep = np.argsort(-W, 1)[:, :4]
for i in range(n):
    q = W[i, keep[i]]; q = q / max(q.sum(), 1e-6)
    for j, a in zip(keep[i], q):
        if a > .004: m.vertex_groups[int(j)].add([i], float(a), 'REPLACE')
for b in arm.data.bones: b.use_deform = True
print('TRIS', len(me.polygons), 'bones', len(arm.data.bones), [b.name for b in arm.data.bones]); bpy.ops.wm.save_as_mainfile(filepath=out)
