# blender -b baked.blend -P bind.py -- joints.json out.blend [face.json] : skeleton and weights for body and body_far.
# Upper body: Blender's heat weights on a cleaned copy, carried over by nearest surface. Gown, jaw and neck: set by place, below. Pieces from parts.py bring their own.
import bpy, bmesh, sys, os, json, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig as G
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1:]; J = G.joints(a[0]); FJ = json.load(open(a[2])) if len(a) > 2 else json.load(open(a[0])).get('_face'); names = [b[0] for b in G.BONES]; ix = {n: i for i, n in enumerate(names)}
arm = G.armature(J); bodies = [bpy.data.objects[n] for n in ('body', 'body_far') if n in bpy.data.objects]; step = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))


def heat(src, faces=14000):
    p = src.copy(); p.data = src.data.copy(); bpy.context.scene.collection.objects.link(p); p.modifiers.clear(); b = bmesh.new(); b.from_mesh(p.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.0025); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    # only the big pieces: the solver gives up on crumbs
    left = set(b.verts); keep = []
    while left:
        st = [left.pop()]; c = [st[0]]
        while st:
            for e in st.pop().link_edges:
                for y in e.verts:
                    if y in left: left.remove(y); st.append(y); c.append(y)
        keep.append(c)
    big = max(map(len, keep)); bmesh.ops.delete(b, geom=[v for c in keep if len(c) < .03 * big for v in c], context='VERTS'); b.to_mesh(p.data); b.free()
    bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); arm.select_set(True); bpy.context.view_layer.objects.active = arm; off = [n for n in names if n.startswith(('hair', 'jaw', 'gown_02', 'gown_03', 'gown_04', 'gown_05'))]
    for n in off: arm.data.bones[n].use_deform = False
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for n in off: arm.data.bones[n].use_deform = True
    W = np.zeros((len(p.data.vertices), len(names)), np.float32); g = {x.index: ix.get(x.name) for x in p.vertex_groups}
    for v in p.data.vertices:
        for x in v.groups:
            if g[x.group] is not None: W[v.index, g[x.group]] = x.weight
    P = np.array([v.co for v in p.data.vertices]); F = [tuple(f.vertices) for f in p.data.polygons]; bpy.data.objects.remove(p, do_unlink=True); print('HEAT', len(P), 'empty', int((W.sum(1) < 1e-3).sum())); return P, F, W


def carry(P, F, W, Q):
    """Weights at points Q from the nearest place on the proxy."""
    t = BVHTree.FromPolygons([Vector(p) for p in P], F); out = np.zeros((len(Q), W.shape[1]), np.float32)
    for i, q in enumerate(Q):
        c, _, f, _ = t.find_nearest(Vector(q)); v = F[f]; d = np.array([1 / (np.linalg.norm(P[j] - np.array(c)) + 1e-5) for j in v]); w = (W[list(v)] * d[:, None]).sum(0); out[i] = w / max(1e-6, d.sum())
    return out


def links(me, Q):   # vertices in the same place count as one
    _, spot = np.unique(np.round(Q / .0015), axis=0, return_inverse=True); spot = spot.ravel(); e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = spot[e.reshape(-1, 2)]; return spot, e[e[:, 0] != e[:, 1]]


def smooth(Wt, spot, e, free, n, k=.5):
    ns = spot.max() + 1; S = np.zeros((ns, Wt.shape[1])); c = np.bincount(spot, minlength=ns)[:, None]; np.add.at(S, spot, Wt); S /= c; fr = np.zeros(ns); np.maximum.at(fr, spot, free); fr = fr[:, None] * k; deg = np.maximum(np.bincount(e.ravel(), minlength=ns)[:, None], 1)
    for _ in range(n): N = np.zeros_like(S); np.add.at(N, e[:, 0], S[e[:, 1]]); np.add.at(N, e[:, 1], S[e[:, 0]]); S = S * (1 - fr) + N / deg * fr
    return S[spot]


def paint(o, W, Q):
    me = o.data; spot, e = links(me, Q); z, x, y = Q[:, 2], Q[:, 0], Q[:, 1]; W[np.ix_((np.abs(x) < .24) & (z < 1.5), [ix[f'{b}_{s}'] for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'fingers') for s in 'lr'])] = 0; W[W.sum(1) < 1e-4, ix['pelvis']] = 1; W = W / np.maximum(W.sum(1, keepdims=True), 1e-6); W = smooth(W, spot, e, np.ones(len(Q)), 4)
    # the gown: a share to each bone by how far down the skirt it lies, the hips and it easing into one another
    arms = W[:, [ix[f'{b}_{s}'] for b in ('upperarm', 'lowerarm', 'hand', 'fingers') for s in 'lr']].sum(1); gz = [J[f'g{i}'][2] for i in range(6)]; mid = [(gz[i] + gz[i + 1]) / 2 for i in range(5)]; H = np.zeros((len(Q), 6)); zz = np.clip(z, mid[4], gz[0] + (gz[0] - mid[0])); pts = [gz[0] + (gz[0] - mid[0])] + mid
    for i in range(6):   # hat functions over pelvis, gown_01..05
        up = np.interp(zz, [pts[i + 1], pts[i]], [0, 1]) if i < 5 else np.ones(len(Q)); dn = np.interp(zz, [pts[i], pts[i - 1]], [1, 0]) if i else np.ones(len(Q)); H[:, i] = np.where(zz < pts[i], up if i < 5 else 1, dn)
    H = H / np.maximum(H.sum(1, keepdims=True), 1e-6); Gw = np.zeros_like(W); Gw[:, [ix['pelvis']] + [ix[f'gown_0{i}'] for i in range(1, 6)]] = H; k = step(z, gz[0] + .10, gz[0] - .02) if False else 1 - step(z, gz[0] - .02, gz[0] + .12); k = (k * (arms < .5))[:, None]; W = W * (1 - k) + Gw * k
    # the jaw: everything below the line from its hinge through the corners of the mouth, fading out down the throat and towards the ears
    if FJ:
        hy, hz = J['jaw'][1], J['jaw'][2]; ang = np.degrees(np.arctan2(hz - z, hy - y)); lo, up_ = FJ['upper_deg'], FJ['lower_deg']; j = step(ang, lo, up_) * step(hy - y, FJ.get('back', .0), FJ.get('front', .045)) * (1 - step(np.abs(x), FJ['half'] * .75, FJ['half'] * 1.25)); under = 1 - step(FJ['chin_z'] - z, 0, FJ.get('fade', .10)); j = (j * under * (z > FJ['chin_z'] - .2) * (arms < .3))[:, None]
        hd = np.zeros(W.shape[1]); hd[ix['jaw']] = 1; W = W * (1 - j) + hd * j; near = ((np.abs(ang - (lo + up_) / 2) < 60) & (z > FJ['chin_z'] - .15) & (np.abs(x) < FJ['half'] * 1.6) & (y < hy)).astype(float) * FJ.get('ease', .3); W = smooth(W, spot, e, near, 3)
    return W


def write(o, W):
    for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    G_ = [o.vertex_groups.new(name=n) for n in names]; keep = np.argsort(-W, 1)[:, :4]
    for i in range(len(W)):
        w = W[i, keep[i]]; w = np.where(w < .012, 0, w); w = w / w.sum()
        for j, wj in zip(keep[i], w):
            if wj > 0: G_[j].add([i], float(wj), 'REPLACE')
    o.parent = arm; o.matrix_parent_inverse = Matrix.Identity(4); o.modifiers.clear(); o.modifiers.new('Armature', 'ARMATURE').object = arm


if __name__ == '__main__':
    P, F, W = heat(bodies[0]); ok = W.sum(1) > 1e-3
    if (~ok).any():   # holes in the heat: the nearest solved point
        from mathutils.kdtree import KDTree
        kd = KDTree(int(ok.sum())); g = np.where(ok)[0]; [kd.insert(P[i], n) for n, i in enumerate(g)]; kd.balance()
        for i in np.where(~ok)[0]: W[i] = W[g[kd.find(P[i])[1]]]
    for o in bodies: Q = np.array([v.co for v in o.data.vertices]); write(o, paint(o, carry(P, F, W, Q), Q))
    bpy.ops.wm.save_as_mainfile(filepath=a[1])
