# blender -b rig.blend -P wfix.py -- out.blend : the jaw gets its weights by shape (heat smears them), every tooth and splinter follows its root as one piece
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; o = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 3000); arm = next(a for a in bpy.data.objects if a.type == 'ARMATURE'); me = o.data
names = [g.name for g in o.vertex_groups]; n = len(me.vertices); W = np.zeros((n, len(names)), np.float32)
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
P = np.array([o.matrix_world @ v.co for v in me.vertices]); ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); B = arm.data.bones; h = np.array(arm.matrix_world @ B['jaw'].head_local); t = np.array(arm.matrix_world @ B['jaw'].tail_local); neck = np.array(arm.matrix_world @ B['Head'].head_local)
# the throat hangs from the skull and the neck, not from the collarbones: chest -> neck -> head by height, inside a column round the neck
nk = np.array(arm.matrix_world @ B['neck_01'].head_local); iN, iH, iS = names.index('neck_01'), names.index('Head'), names.index('spine_03'); z = P[:, 2]
c1 = ss(z, nk[2] - .075, nk[2] + .01); c2 = ss(z, nk[2] + .035, neck[2] - .005); T = np.zeros_like(W); T[:, iS] = 1 - c1; T[:, iN] = c1 * (1 - c2); T[:, iH] = c1 * c2
rad = np.hypot(P[:, 0] - nk[0], (P[:, 1] - nk[1]) * .8); mix = (1 - ss(rad, .062, .105)) * ss(z, nk[2] - .085, nk[2] - .02); mix = np.maximum(mix, ss(z, neck[2] - .02, neck[2] + .02) * (np.hypot(P[:, 0], P[:, 1]) < .2)); W /= W.sum(1, keepdims=True) + 1e-9; W = W * (1 - mix[:, None]) + T * mix[:, None]
j, hd = names.index('jaw'), names.index('Head'); ax = (t - h) / np.linalg.norm(t - h); ln = np.linalg.norm(t - h)
s = (P - h) @ ax / ln   # 0 at the hinge, 1 at the chin
near = (np.linalg.norm((P - neck)[:, :2], axis=1) < .16) & (P[:, 2] > t[2] - .05) & (P[:, 2] < h[2] + .06)
front = ss(-(P[:, 1] - h[1]), -.035, .03); w = near * (1 - ss(P[:, 2], t[2] + .035, t[2] + .115)) * front * (1 - ss(t[2] - P[:, 2], -.004, .05)); print('WFIX jaw full under', t[2] + .035, 'none over', t[2] + .115)
W[:, j] = 0; W /= W.sum(1, keepdims=True) + 1e-9; W *= (1 - w)[:, None]; W[:, j] = w
e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); lab = np.arange(n)
while True:   # islands
    a = lab.copy(); np.minimum.at(a, e[:, 0], lab[e[:, 1]]); np.minimum.at(a, e[:, 1], a[e[:, 0]]); a = a[a]
    if (a == lab).all(): break
    lab = a
A = np.zeros((n, 1), np.float32); np.add.at(A, e.ravel(), 1)   # ease every weight into its neighbours
for _ in range(3): X = np.zeros_like(W); np.add.at(X, e[:, 0], W[e[:, 1]]); np.add.at(X, e[:, 1], W[e[:, 0]]); W = W * .5 + X / np.maximum(A, 1) * .5
u, c = np.unique(lab, return_counts=True); big = u[c.argmax()]; bi = np.where(lab == big)[0]; k = 0
for q in u:
    if q == big: continue
    i = np.where(lab == q)[0]
    if len(i) > 40: continue
    d = ((P[i][:, None] - P[bi][None]) ** 2).sum(-1); r = i[:4] if len(i) >= 9 else i[:3]; a = d[:len(r)].argsort(1)[:, :3]; m = W[bi[a.ravel()]].mean(0); m[j] = round(float(m[j]) * 1.0, 3); m /= m.sum(); W[i] = m; k += 1
lim = np.sort(W, 1)[:, -4][:, None]; W = np.where(W >= lim, W, 0); W[W < .01] = 0; W /= W.sum(1, keepdims=True)
for g in list(o.vertex_groups): o.vertex_groups.remove(g)
for i, nm in enumerate(names):
    g = o.vertex_groups.new(name=nm)
    for v in np.where(W[:, i] > 0)[0]: g.add([int(v)], float(W[v, i]), 'REPLACE')
print('WFIX islands moved as one', k, 'jaw verts', int((W[:, j] > .5).sum()), 'most weights', int((W > 0).sum(1).max())); bpy.ops.wm.save_as_mainfile(filepath=out)
