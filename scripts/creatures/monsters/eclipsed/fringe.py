# blender -b --factory-startup -P fringe.py -- <far.blend> <out.blend> <dir with eclipsed_final.npy> [tufts] [threads] : the red trim is a rag of torn threads: real little tapers, one triangle each,
# growing out of wherever the near mesh is painted trim red, coloured and carried by the cloth they stand on
import bpy, bmesh, sys, numpy as np; from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); o = bpy.data.objects['eclipsed']; me = o.data; C = np.load(a[2] + '/eclipsed_final.npy'); T = C.shape[0]; N1 = int(a[3]) if len(a) > 3 else 760; N2 = int(a[4]) if len(a) > 4 else 60; rng = np.random.default_rng(3)
me.calc_loop_triangles(); names = [g.name for g in o.vertex_groups]; P = np.array([v.co for v in me.vertices]); F = np.array([p.vertices[:] for p in me.polygons]); L = np.array([p.loop_indices[:] for p in me.polygons]); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
own = np.array([names[max(v.groups, key=lambda g: g.weight).group] for v in me.vertices]); bad = np.isin(own, ('Head', 'jaw', 'halo', 'hand_l', 'hand_r', 'fingers_l', 'fingers_r', 'foot_l', 'foot_r', 'neck_01')); ok = ~bad[F].any(1)
E1, E2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; Nf = np.cross(E1, E2); A = np.linalg.norm(Nf, axis=1); Nf /= np.maximum(A, 1e-12)[:, None]; pr = A * ok; n = 160000; f = rng.choice(len(F), n, p=pr / pr.sum()); u, v = rng.random(n), rng.random(n); s = u + v > 1; u[s], v[s] = 1 - u[s], 1 - v[s]; w = np.stack([1 - u - v, u, v], 1)
Q = (P[F[f]] * w[..., None]).sum(1); U = (uv[L[f]] * w[..., None]).sum(1); px = np.clip((U * T).astype(int), 0, T - 1); c = C[px[:, 1], px[:, 0]]; R_, G, B = c.T
red = (R_ > .20) & (R_ < .62) & (R_ > 1.75 * G) & (R_ > 1.55 * B) & (Q[:, 2] < 2.70); chest = (np.abs(Q[:, 0]) < .20) & (Q[:, 2] > 1.80) & (Q[:, 1] < 0) & (np.abs(Q[:, 0]) < .13); red &= ~chest; print('[fringe] trim share', round(float(red.mean()), 3))
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(map(int, x)) for x in F]); i = np.where(red)[0]; i = i[rng.permutation(len(i))]; keep = []; grid = {}; gap = float(a[5]) if len(a) > 5 else .030
for k in i:
    q = tuple(np.floor(Q[k] / gap).astype(int))
    if any(np.linalg.norm(Q[k] - Q[m]) < gap for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for m in grid.get((q[0] + dx, q[1] + dy, q[2] + dz), ())): continue
    nn = Nf[f[k]]; out = Vector(Q[k] + nn * .004)
    if tree.ray_cast(out, Vector(nn), .05)[0] is not None: continue   # inside a fold: nobody sees it
    if nn[2] > .45 or tree.ray_cast(out - Vector((0, 0, .004)), Vector((nn[0] * .25, nn[1] * .25, -1)).normalized(), .10)[0] is not None: continue   # it hangs from an edge, over nothing
    grid.setdefault(q, []).append(k); keep.append(k)
    if len(keep) >= N1: break
low = np.array([Q[k][2] for k in keep]); thr = set() if True else set(np.array(keep)[np.argsort(low + rng.uniform(0, .5, len(low)))[: N2 * 3]][::3].tolist()) if N2 else set()
bm = bmesh.new(); bm.from_mesh(me); ul = bm.loops.layers.uv.active; dl = bm.verts.layers.deform.active; bm.verts.ensure_lookup_table(); made = 0; NN = []; W0 = [{g.group: g.weight for g in v.groups} for v in me.vertices]
for k in keep:
    nn = Nf[f[k]]; nn = np.array([nn[0], nn[1], min(nn[2], .1) * .4]); nn /= max(np.linalg.norm(nn), 1e-6); dn = np.array([0, 0, -1.0]); d = nn * rng.uniform(.0, .45) + dn + rng.normal(0, .24, 3); d /= np.linalg.norm(d); long_ = True; q_ = rng.random(); ln = .035 + .045 * q_ + .11 * q_ ** 5; wd = rng.uniform(.0018, .0036); sd = np.cross(d, nn + rng.normal(0, .12, 3)); sd /= np.linalg.norm(sd); b = Q[k] - nn * .002 - d * .006; g = {}
    for vi, ww in zip(F[f[k]], w[k]):
        for q, x in W0[vi].items(): g[q] = g.get(q, 0) + x * ww
    g = dict(sorted(g.items(), key=lambda t: -t[1])[:4]); s = sum(g.values()); d2 = d * .5 + dn * .6 + rng.normal(0, .22, 3); d2 /= np.linalg.norm(d2); pts = [b - sd * wd, b + sd * wd] + ([b + d * ln * .35 + sd * wd * .7, b + d * ln * .35 - sd * wd * .7, b + d * ln * .35 + d2 * ln * .75] if long_ else [b + d * ln]); vs = []
    for p in pts:
        x = bm.verts.new(p)
        for q, y in g.items(): x[dl][q] = y / s
        vs.append(x)
    e = 3.0 / T; uvs = [U[k] + (-e, 0), U[k] + (e, 0), U[k] + (e * .6, e * 1.5), U[k] + (-e * .6, e * 1.5), U[k] + (0, e * 2)] if long_ else [U[k] + (-e, 0), U[k] + (e, 0), U[k] + (0, e * 2)]
    for t in ([(0, 1, 2), (0, 2, 3), (3, 2, 4)] if long_ else [(0, 1, 2)]):
        ps = [np.array(vs[j].co) for j in t]; t = t if np.cross(ps[1] - ps[0], ps[2] - ps[0]) @ nn >= 0 else t[::-1]; fc = bm.faces.new([vs[j] for j in t]); fc.smooth = True; made += 1
        for l, j in zip(fc.loops, t): l[ul].uv = np.clip(uvs[j], .001, .999); NN.append(nn)
nl = len(me.loops); keepn = np.array([tuple(c.vector) for c in me.corner_normals]); bm.to_mesh(me); bm.free(); cn = np.empty(len(me.loops) * 3); cn = np.array([tuple(c.vector) for c in me.corner_normals]); cn[:nl] = keepn; cn[nl:] = np.array(NN); me.normals_split_custom_set([tuple(x) for x in cn]); print('[fringe] tufts', len(keep), 'triangles', made, 'whole', len(me.polygons))
# (paint left over from the made parts would be exported as vertex colours and tint the game's picture)
for q in (o, bpy.data.objects['eclipsed_lod']): [q.data.attributes.remove(q.data.attributes[k]) for k in ('tone', 'wet') if k in q.data.attributes]
bpy.ops.wm.save_as_mainfile(filepath=a[1])
