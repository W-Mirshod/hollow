# blender -b rig0.blend -P repose.py -- rig.blend : lays the standing body down into its crawl and makes that the rest pose. The skin is carried there in many
# small steps, each point turning with the bones it hangs on, so that joints bend like flesh and keep their thickness (one big step would pinch them flat).
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.expanduser('~/lib/motion-kit')]
import motion as M, crawl, knee_d; from crawl import *; from mathutils import Matrix
out = sys.argv[sys.argv.index('--') + 1]; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = bpy.data.objects['body']; rg = M.Rig(arm, m); crawl.wear(rg)
b = Beast(1); b.jaw += C['rest_jaw'] - C['jaw']; P = b.solve(3); K = 120; Q = M.Pose(r, K + 1); t = np.linspace(0, 1, K + 1); t = t * t * (3 - 2 * t)
for a in r.names: Q.d[a] = slerp(np.repeat(np.eye(3)[None], K + 1, 0), np.repeat(P.d[a], K + 1, 0), t)
Q.move = P.move * t[:, None]; D, H = Q.world(); V = rg.V.copy(); n = len(V); W = np.zeros((n, len(r.names))); order = {a: i for i, a in enumerate(r.names)}
for k in range(4): np.add.at(W, (np.arange(n), [order[rg.names[i]] for i in rg.gi[:, k]]), rg.gw[:, k])
use = [np.where(W[:, i] > 0)[0] for i in range(len(r.names))]
me = m.data; TR = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', TR); TR = TR.reshape(-1, 3); LEG = {s: W[:, [order[a + '_' + s] for a in ('thigh', 'thigh_tw', 'calf', 'foot')]].sum(1).clip(0, 1) for s in 'lr'}
for s in 'lr': V = knee_d.thin(V, TR, LEG[s], {a: r.head[a + '_' + s] for a in ('thigh', 'calf', 'foot')}, *C.get('knee_thin', [.34, .26]))
for k in range(K):
    d = np.zeros_like(V)
    for i, a in enumerate(r.names): j = use[i]; A = D[a][k + 1] @ D[a][k].T; d[j] += W[j, i][:, None] * ((V[j] - H[a][k]) @ A.T + H[a][k + 1] - V[j])
    V += d
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); l0 = np.linalg.norm(rg.V[E[:, 0]] - rg.V[E[:, 1]], axis=1); l1 = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1); q = l1 / np.maximum(l0, .012); print('REPOSE edges drawn over 1.8x', int((q > 1.8).sum()), 'most', round(float(q.max()), 2), 'pressed under .4x', int((l1 / np.maximum(l0, .004) < .4).sum()))
# where skin was bunched or drawn, let it settle: the tensions even out between neighbours, along the surface
bad = np.zeros(n); np.maximum.at(bad, E[:, 0], np.abs(np.log(np.maximum(q, .2)))); np.maximum.at(bad, E[:, 1], np.abs(np.log(np.maximum(q, .2)))); hold = W[:, [order[a] for a in ('Head', 'jaw', 'hand_l', 'hand_r', 'foot_l', 'foot_r')]].sum(1) > .5; reg = np.empty(n, np.int32); me.attributes['region'].data.foreach_get('value', reg); hold |= reg > 10; deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]
for _ in range(4): a = np.zeros(n); np.add.at(a, E[:, 0], bad[E[:, 1]]); np.add.at(a, E[:, 1], bad[E[:, 0]]); bad = np.maximum(bad * .8, a / deg[:, 0])
w = np.clip((bad - .25) / .5, 0, 1)[:, None] * .5 * (~hold)[:, None]
for _ in range(C.get('settle', 10)):
    for s in (1, -.9): a = np.zeros_like(V); np.add.at(a, E[:, 0], V[E[:, 1]]); np.add.at(a, E[:, 1], V[E[:, 0]]); V = V + s * w * (a / deg - V)
for s in 'lr': V = knee_d.bony(V, TR, LEG[s], *[H[a + '_' + s][-1] for a in ('calf', 'thigh', 'foot')], **C.get('knee', {}))
# rags hang where the floor now is: each swings about the place it is sewn on, along the skin under it, and trails on the floor if it is long enough
N_ = np.zeros_like(V); T_ = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', T_); T_ = T_.reshape(-1, 3); fn = np.cross(V[T_[:, 1]] - V[T_[:, 0]], V[T_[:, 2]] - V[T_[:, 0]]); [np.add.at(N_, T_[:, i], fn) for i in range(3)]; N_ /= np.linalg.norm(N_, axis=1, keepdims=True) + 1e-12
par = np.arange(n)
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for a, c in E[(reg[E] == 13).all(1)]: par[find(a)] = find(c)
root = np.array([find(a) if reg[a] == 13 else -1 for a in range(n)]); skin = np.where(np.isin(reg, (0, 5, 7)))[0]; rs = np.random.default_rng(4)
for k_ in np.unique(root[root >= 0]):
    i = np.where(root == k_)[0]; top = i[np.argsort(-rg.V[i, 2])[:2]]; o_ = V[top].mean(0); ax_ = V[i].mean(0) - o_; L_ = np.linalg.norm(ax_); ax_ /= L_; j = skin[np.argsort(np.linalg.norm(V[skin] - o_, axis=1))[:10]]; nn = N_[j].mean(0); nn /= np.linalg.norm(nn); dn = np.array([0, 0, -1.0]) + rs.normal(size=3) * .10; dn = dn - nn * min(0, dn @ nn) + nn * .10; dn /= np.linalg.norm(dn)
    wd = V[top[1]] - V[top[0]]; wd -= ax_ * (wd @ ax_); wd /= np.linalg.norm(wd) + 1e-9; w2 = np.cross(nn, dn); w2 /= np.linalg.norm(w2) + 1e-9; w2 *= np.sign(w2 @ wd) or 1; A = np.stack([ax_, wd, np.cross(ax_, wd)], 1); Bm = np.stack([dn, w2, np.cross(dn, w2)], 1); q = (V[i] - o_) @ (Bm @ A.T).T + o_
    low_ = np.maximum(0, C.get('rag_floor', .03) - q[:, 2]); q[:, 2] += low_; out_ = o_ * [1, 1, 0] - [0, .5, 0]; out_ /= np.linalg.norm(out_) + 1e-9; q += out_ * (low_ * .9)[:, None]; V[i] = q
np.savez(os.path.dirname(os.path.abspath(__file__)) + '/stand.npz', V=rg.V); [bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.data.objects) if o.type == 'MESH' and o != m]
D1 = {a: D[a][-1] for a in r.names}; H1 = {a: H[a][-1] for a in r.names}; bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for a in r.names: eb = arm.data.edit_bones[a]; eb.use_connect = False
for a in r.names: eb = arm.data.edit_bones[a]; X = Matrix.Translation(H1[a].tolist()) @ Matrix(D1[a].tolist()).to_4x4() @ Matrix.Translation((-r.head[a]).tolist()); eb.transform(X)
bpy.ops.object.mode_set(mode='OBJECT'); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update(); np.savez(os.path.dirname(os.path.abspath(__file__)) + '/stance.npz', D=np.stack([D1[a] for a in r.names]), H=np.stack([H1[a] for a in r.names])); e = max(np.abs(np.array(arm.data.bones[a].head_local) - H1[a]).max() for a in r.names)
print('REPOSE bones off by', round(float(e) * 1000, 2), 'mm; height', round(float(V[:, 2].max()), 3), 'lowest', round(float(V[:, 2].min()), 3), 'length', V[:, 1].min().round(2), V[:, 1].max().round(2), 'width', np.ptp(V[:, 0]).round(2)); print('REPOSE joints', {a: H1[a].round(2).tolist() for a in ('pelvis', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l')}); bpy.ops.wm.save_as_mainfile(filepath=out)
