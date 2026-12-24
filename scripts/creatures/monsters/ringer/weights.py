# blender -b rig0.blend -P weights.py -- rig.blend : the parts heat weights get wrong. Regions come from lowpoly_r.py (attribute `region`):
# 0 cloth 1 face 2 bell 3 inside of the bell 4 crown 5 hands 6 feet 7 torso 8 arms 9 legs, 11 teeth, 15 the hanging rope.
import bpy, bmesh, json, os, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; HERE = os.path.dirname(os.path.abspath(__file__)); C = json.load(open(HERE + '/low_cfg.json')); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); me = m.data
# The generator grew the cloak onto the thighs, the loincloth onto both and the cowl onto the bell's inside: the mesh is cut apart along those
# lines (nothing is lost, the edges only stop being shared), so that each can move without drawing the other out into ribbons.
def neckcol(x, y, z): return (np.abs(x) < .13) & (y > .16) & (y < .42) & (z > 1.52) & (z < 1.80) & (np.hypot(x, y - .29) < .11)
def part(r, x, y, z):   # 1 head, 2 cloak, 3 loincloth, 4 legs, 5 arms and hands, 6 rope, 0 the rest of the body
    p = np.zeros(len(r), int); p[np.isin(r, (1, 2, 4, 11))] = 1; p[((r == 3) | (z > 1.70)) & ~neckcol(x, y, z)] = 1; p[np.isin(r, (6, 9))] = 4; p[np.isin(r, (5, 8)) & (z < 1.36)] = 5; p[r == 15] = 6
    c = r == 0; flap = c & (z < 1.08) & (y < np.interp(np.abs(x), [0, .14, .20], [.47, .44, .36])) & (np.abs(x) < .205); p[c & (z < 1.34)] = 2; p[flap] = 3; p[np.isin(r, (6, 9)) & (np.abs(x) < .058) & (z > .5) & (z < .96)] = 3; return p   # (nothing of a leg is between the legs: that is hem)
b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); b.faces.ensure_lookup_table(); la = b.verts.layers.int['region']; q = np.array([v.co for v in b.verts]); pv = part(np.array([v[la] for v in b.verts]), *q.T); fp = []
for f in b.faces: k = [pv[v.index] for v in f.verts]; fp.append(max(set(k), key=lambda t: (k.count(t), t)))
fl = b.faces.layers.int.new('part'); pl = b.verts.layers.int.new('vpart')
for f in b.faces: f[fl] = fp[f.index]
n0 = len(b.verts)
for k in range(1, 7): bmesh.ops.split(b, geom=[f for f in b.faces if f[fl] == k])   # every part on its own ...
for v in b.verts:
    k = [f[fl] for f in v.link_faces]; v[pl] = max(set(k), key=k.count) if k else 0
# ... and sewn back where they do belong together: arms on shoulders, loincloth on hips, cloak on its cowl, coils of rope on the arm
sew = lambda a, z: a in (0, 3, 5) or (a == 2 and z > 1.24); at_ = {}; tm = {}
for v in b.verts:
    if sew(v[pl], v.co.z): at_.setdefault(tuple(round(c, 6) for c in v.co), []).append(v)
for g in at_.values():
    if len(g) > 1:
        g.sort(key=lambda v: v[pl]); k0 = g[0][pl]
        if k0 == 0 or all(v[pl] == k0 for v in g):
            for v in g[1:]: tm[v] = g[0]
bmesh.ops.weld_verts(b, targetmap=tm); cut = range(len(b.verts) - n0)
b.faces.layers.int.remove(fl); b.to_mesh(me); b.free(); print('[weights] cut apart,', len(cut), 'vertices more')
for b in arm.data.bones: b.use_deform = True   # joints.json kept rope and cloak out of the heat solve only
names = [b.name for b in arm.data.bones]; N = {n: i for i, n in enumerate(names)}; nv = len(me.vertices); P = np.array([v.co for v in me.vertices]); R = np.empty(nv, np.int32); me.attributes['region'].data.foreach_get('value', R); PT = np.empty(nv, np.int32); me.attributes['vpart'].data.foreach_get('value', PT)
for n in names:
    if n not in m.vertex_groups: m.vertex_groups.new(name=n)
gi = [N.get(g.name, -1) for g in m.vertex_groups]; W = np.zeros((nv, len(names)))
for v in me.vertices:
    for g in v.groups:
        if gi[g.group] >= 0: W[v.index, gi[g.group]] = g.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-6); x, y, z = P.T; R[(PT == 1) & ~np.isin(R, (1, 2, 3, 4, 11))] = 3; R[(PT == 2) | (PT == 3)] = 0; R[(PT == 4) & ~np.isin(R, (6, 9))] = 9; k = (PT == 5) & ~np.isin(R, (5, 8)); R[k] = np.where(z[k] < 1.085, 5, 8); k = (PT == 0) & (np.isin(R, (1, 2, 4, 9, 6, 11)) | (R == 3) & ~neckcol(x, y, z)); R[k] = 7; ss = lambda t, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((t - a) / (b - a), 0, 1))
def put(i, **k):
    W[i] = 0
    for n, w in k.items(): W[i, N[n]] = np.broadcast_to(w, (len(i),)) if np.ndim(w) else w
def only(i, keep):
    q = np.zeros_like(W[i]); c = [N[n] for n in keep]; q[:, c] = W[i][:, c]; s = q.sum(1, keepdims=True); bad = s[:, 0] < 1e-4; q[bad, c[0]] = 1; W[i] = q / np.maximum(q.sum(1, keepdims=True), 1e-6)
at = lambda *r: np.where(np.isin(R, r))[0]
# flesh keeps to its own limb: no thigh in the ribs, no belly in the hand
for s, sg in (('l', 1), ('r', -1)):
    side = lambda *r: at(*r)[np.sign(x[at(*r)]) == sg]
    only(side(5), [f'hand_{s}', f'lowerarm_{s}']); only(side(8), [f'upperarm_{s}', f'lowerarm_{s}', f'clavicle_{s}', f'hand_{s}', 'spine_03']); only(side(6), [f'foot_{s}', f'ball_{s}', f'calf_{s}']); only(side(9), [f'thigh_{s}', f'calf_{s}', f'foot_{s}', 'pelvis'])
    i = side(5); w = ss(z[i], .925, .955); k = np.array([W[i, N[f'hand_{s}']], W[i, N[f'lowerarm_{s}']]]).T; q = np.zeros((len(i), 2)); q[:, 1] = w; q[:, 0] = 1 - w; put(i, **{f'hand_{s}': q[:, 0], f'lowerarm_{s}': q[:, 1]})   # the rope's coils are one with the forearm
only(at(7), ['spine_03', 'spine_02', 'spine_01', 'pelvis', 'neck_01', 'clavicle_l', 'clavicle_r'])
# bell, crown, face and teeth: one rigid piece on the head. The neck eases onto it below the rim, out of sight
i = at(1, 2, 3, 4, 11); put(i, Head=1.0); i = np.where(np.isin(R, (3, 7)) & (np.abs(x) < .13) & (y > .16) & (y < .42) & (z > 1.52) & (z < 1.80) & (np.hypot(x, y - .29) < .11))[0]; t = ss(z[i], 1.56, 1.72); lo_ = 1 - ss(z[i], 1.49, 1.60); put(i, Head=t * (1 - lo_), neck_01=(1 - t) * (1 - lo_), spine_03=lo_)
# the cloth
i = at(0); only(i, ['spine_03', 'spine_02', 'spine_01', 'pelvis', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'neck_01'])
flap = np.where(PT == 3)[0]
u = ss(1.02 - z[flap], 0, .40) * .40; l = ss(x[flap], -.17, .17); put(flap, pelvis=1 - u, thigh_l=u * l, thigh_r=u * (1 - l))
c = np.setdiff1d(np.where((R == 0) & (z < 1.42) & (PT != 3))[0], flap); t = ss(1.34 - z[c], 0, .42); side_ = ss(np.abs(x[c]), .02, .24) * ss(.98 - z[c], 0, .42) * np.interp(y[c], [.30, .60], [.50, .30]); g = W[c].copy(); arms_ = [N[k + '_' + e] for k in ('clavicle', 'upperarm') for e in 'lr']; keep_ = ss(z[c], 1.24, 1.42); lost = g[:, arms_].sum(1) * (1 - keep_); g[:, arms_] *= keep_[:, None]; g[:, N['spine_03']] += lost; W[c] = g * (1 - t)[:, None]; W[c, N['cloak_1']] += t * (1 - side_); W[c, N['thigh_l']] += t * side_ * (x[c] > 0); W[c, N['thigh_r']] += t * side_ * (x[c] <= 0)
print('[weights] loincloth', len(flap), 'cloak', len(c), 'bell', len(at(1, 2, 3, 4, 11)))
# ease the seams between regions (not the bell, not the rope): neighbours over the mesh
spot = np.arange(nv); E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = spot[E.reshape(-1, 2)]; ns = spot.max() + 1; S = np.zeros((ns, len(names))); cn = np.bincount(spot, minlength=ns)[:, None]; np.add.at(S, spot, W); S /= cn; fixed = np.zeros(ns, bool); fixed[spot[at(1, 2, 3, 4, 11, 15)]] = True; nk = spot[np.where(np.isin(R, (3, 7)) & (z < 1.80) & (np.hypot(x, y - .29) < .11))[0]]; fixed[nk] = False; deg = np.bincount(E.ravel(), minlength=ns)[:, None]
for _ in range(5): A = np.zeros_like(S); np.add.at(A, E[:, 0], S[E[:, 1]]); np.add.at(A, E[:, 1], S[E[:, 0]]); S = np.where(fixed[:, None], S, .5 * S + .5 * A / np.maximum(deg, 1))
W = S[spot]
# the rope: three bones along its length, its top inside the coils on the hand's bone
i = at(15); L = np.array(C['rope'], float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; T = np.array([[np.interp(s, d, L[:, k]) for k in range(3)] for s in np.linspace(0, d[-1], 400)]); sv = np.array([np.linalg.norm(T - p, axis=1).argmin() / 399 for p in P[i]]) * 3; w1 = ss(sv, .52, 1.48); w2 = ss(sv, 1.52, 2.48); h = 1 - ss(sv, -.02, .06); put(i, lowerarm_r=h, rope_1=(1 - h) * (1 - w1), rope_2=(1 - h) * (w1 - w2), rope_3=(1 - h) * w2)
keep = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, keep, 1); w4[w4 < .01] = 0; w4 /= w4.sum(1, keepdims=True); G = {n: m.vertex_groups[n] for n in names}
for g in list(m.vertex_groups): g.remove(list(range(nv)))
for v in range(nv):
    for k in range(4):
        if w4[v, k] > 0: G[names[keep[v, k]]].add([v], float(w4[v, k]), 'REPLACE')
q = np.where((np.abs(x) > .15) & (np.abs(x) < .25) & (y > .40) & (y < .48) & (z > .62) & (z < .72))[0]
if os.environ.get('DBG'): [print('[weights] dbg', P[v].round(3), 'region', R[v], 'part', PT[v], {names[keep[v, k]]: round(float(w4[v, k]), 2) for k in range(4) if w4[v, k] > 0}) for v in q]
print('[weights]', nv, 'vertices, bones', len(names), 'share by bone', {n: int(w4[keep == N[n]].sum()) for n in names}); bpy.ops.wm.save_as_mainfile(filepath=out)
