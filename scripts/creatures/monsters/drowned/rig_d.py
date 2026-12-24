# blender -b baked.blend -P rig_d.py -- rig0.blend size : bones and weights for the Drowned, standing as it was generated. Nothing is guessed by a heat solver:
# every point knows its place on the raw shape (shape_d.py undone), and each joint gets a blend as wide as the crawl needs. size: metres per metre.
import bpy, sys, os, json, numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import shape_d; from shape_d import ss
out, SIZE = sys.argv[sys.argv.index('--') + 1 :]; SIZE = float(SIZE); m = bpy.data.objects['body']; me = m.data; S = np.load(HERE + '/../low.blend.shape.npz'); k, zf = float(S['k']), float(S['zf']); SH = shape_d.Shape(S['raw'].astype(float)); RAW = S['raw'].astype(float)
n = len(me.vertices); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float); R = np.empty(n, np.int32); me.attributes['region'].data.foreach_get('value', R)
kind = np.where(R == 2, 1, np.where(R > 10, R - 10, 0)); X = SH.back(P, kind, k, zf); x, y, z = X.T; err = np.abs((SH.at(X, kind) - [0, 0, zf]) * k - P).max(); print('RIG back to raw within', round(float(err) * 1000, 2), 'mm')
def depth(x0, z0, b, r=.02, h=.012): q = RAW[(np.abs(RAW[:, 0] - x0) < r) & (np.abs(RAW[:, 2] - z0) < h)][:, 1]; return float(np.percentile(q, 2) * (1 - b) + np.percentile(q, 98) * b)
# ---- joints, raw units
J = {}
for nm, z0, b in (('pelvis', -.004, .58), ('spine1', .030, .62), ('spine2', .088, .64), ('spine3', .150, .62), ('neck', .214, .60)): J[nm] = [0, depth(0, z0, b), z0]
J['neck'][1] = .062; J['neck2'] = [0, .040, .243]; J['head'] = [0, .040, .272]; J['headtop'] = [0, .040, .385]; J['jaw'] = [0, .026, .309]; J['jawtip'] = [0, -.050, .262]
def limb(R_, u0): u, D, C, _ = R_; return [float(np.interp(u0, u, C[:, i])) for i in range(3)]
for s, sg in (('l', 1), ('r', -1)):
    J['shoulder_' + s] = limb(SH.arm[sg], .090); J['clav_' + s] = [sg * .018, (J['shoulder_' + s][1] + J['neck'][1]) / 2, .196]; J['elbow_' + s] = limb(SH.arm[sg], .232); J['wrist_' + s] = limb(SH.arm[sg], .362); w = np.array(J['wrist_' + s]); q = X[(R == 3) & (x * sg > .40)]; J['handtip_' + s] = list(q[np.argsort(-q[:, 0] * sg)[:40]].mean(0))
    J['hip_' + s] = [sg * .052, J['pelvis'][1] + .004, -.014]; J['knee_' + s] = limb(SH.leg[sg], .1745); J['ankle_' + s] = limb(SH.leg[sg], .332); q = X[(R == 4) & (x * sg > 0)]; t = q[np.argsort(q[:, 1])[:30]].mean(0); J['toe_' + s] = [t[0], t[1], float(q[:, 2].min()) + .004]
    for a, b, c, f in (('shoulder', 'elbow', 'armmid', .5), ('hip', 'knee', 'thighmid', .45)): A, B = np.array(J[f'{a}_{s}']), np.array(J[f'{b}_{s}']); J[f'{c}_{s}'] = list(A + (B - A) * f)
RJ = {a: np.array(b, float) for a, b in J.items()}; JM = {a: (SH.at(b[None], 1 if a in ('head', 'headtop', 'jaw', 'jawtip') else 0)[0] - [0, 0, zf]) * k * SIZE for a, b in RJ.items()}
B = [('pelvis', 'pelvis', 'spine1', None), ('spine_01', 'spine1', 'spine2', 'pelvis'), ('spine_02', 'spine2', 'spine3', 'spine_01'), ('spine_03', 'spine3', 'neck', 'spine_02'), ('neck_01', 'neck', 'neck2', 'spine_03'), ('neck_02', 'neck2', 'head', 'neck_01'), ('Head', 'head', 'headtop', 'neck_02'), ('jaw', 'jaw', 'jawtip', 'Head')]
for s in 'lr': B += [(a + '_' + s, b + '_' + s, c + '_' + s, d + ('_' + s if d in ('clavicle', 'upperarm', 'upperarm_tw', 'lowerarm', 'thigh', 'thigh_tw', 'calf') else '')) for a, b, c, d in (('clavicle', 'clav', 'shoulder', 'spine_03'), ('upperarm', 'shoulder', 'armmid', 'clavicle'), ('upperarm_tw', 'armmid', 'elbow', 'upperarm'), ('lowerarm', 'elbow', 'wrist', 'upperarm_tw'), ('hand', 'wrist', 'handtip', 'lowerarm'), ('thigh', 'hip', 'thighmid', 'pelvis'), ('thigh_tw', 'thighmid', 'knee', 'thigh'), ('calf', 'knee', 'ankle', 'thigh_tw'), ('foot', 'ankle', 'toe', 'calf'))]
json.dump({**{a: [float(c) for c in b] for a, b in JM.items()}, '_opt': {'bones': B, 'size': SIZE}}, open(HERE + '/joints.json', 'w'), indent=1)
names = [b[0] for b in B]; N = {a: i for i, a in enumerate(names)}; W = np.zeros((n, len(names)))
# ---- weights
ax = np.abs(x); L = x > 0; side = lambda b: np.where(L, N[b + '_l'], N[b + '_r']); I = np.arange(n)
ycn = np.interp(z, [.20, .245, .275], [.050, .040, .040]); rad = np.hypot(x, y - ycn)
def chain(t, joints, bones):
    """Shares along a chain: joints [(place, half width)], one fewer than bones."""
    C = np.zeros((len(t), len(names))); s = [np.ones(len(t))] + [ss(t, a - w, a + w) for a, w in joints] + [np.zeros(len(t))]
    for i, b in enumerate(bones): C[:, N[b]] += s[i] * 1.0 - s[i + 1] if i + 1 < len(s) else s[i]
    return np.maximum(C, 0)
zz = z + .10 * np.clip(.05 - y, -.05, .05)   # the front of a joint sits a little higher than its back
trunk = chain(zz, [(.028, .034), (.086, .036), (.148, .036), (.216, .022), (.243, .019), (.270, .018)], ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'neck_02', 'Head']); W += trunk
# arms: shoulder blade, then the arm; the armpit's floor stays with the ribs
arm = (R == 6) | (R == 3) | ((ax > .055) & (z > .11) & (z < .26) & np.isin(R, (5, 6))); s_ = ax - .55 * np.maximum(0, .178 - z) * (ax < .13) + .18 * np.clip(z - .205, 0, .03); S_u = ss(s_, .058, .118) * arm; cl = (1 - S_u) * ss(ax, .022, .070) * ss(z, .135, .185) * (1 - ss(z, .232, .250)) * np.isin(R, (5, 6)) * .75
f1, f2, f3 = ss(ax, .125, .195), ss(ax, .232 - .024, .232 + .026), ss(ax, .340, .376); f1, f2, f3 = np.maximum(f1, f2), np.maximum(f2, f3), f3; W *= (1 - S_u - cl)[:, None]; W[I, side('clavicle')] += cl
for b, w in (('upperarm', 1 - f1), ('upperarm_tw', f1 - f2), ('lowerarm', f2 - f3), ('hand', f3)): W[I, side(b)] += S_u * w
# legs: a wide band round the hip from groin to haunch; the rag over it goes with the skin under it, its middle with the pelvis
low = ~arm & (z < .05) & (R < 10); line = -.058 + .070 * np.clip(ax / .095, 0, 1) - .016 * ss(y, .05, .10); h = line - z; S_t = ss(h, -.034, .046) * ss(ax, .002, .016) * low; mid = (R == 0) & (ax < .034); S_t *= np.where(mid, .30 * ss(ax, .006, .034), 1); tl = -z; g1, g2, g3 = ss(tl, .058, .112), ss(tl, .1745 - .025, .1745 + .027), ss(tl, .300, .346); W *= (1 - S_t)[:, None]
for b, w in (('thigh', 1 - g1), ('thigh_tw', g1 - g2), ('calf', g2 - g3), ('foot', g3)): W[I, side(b)] += S_t * w
# skull, face, jaw, hair
head = np.isin(R, (1, 2)); face = ss(ycn - y, .012, .036) * ss(z, .243, .256) * head; hr = (R == 2) * ss(rad, .020, .034); f = np.maximum(face, hr) * 1.0; f = np.maximum(f, ss(z, .278, .296) * head); W *= (1 - f)[:, None]; W[:, N['Head']] += f
plane = np.interp(y, [-.06, .030], [.2925, .309]); jaw = ss(plane - z, -.004, .0085) * ss(.022 - y, 0, .030) * (R == 1) * ss(z, .238, .250); W *= (1 - jaw)[:, None]; W[:, N['jaw']] += jaw
# the loose pieces, each stiff: teeth and hair on the skull, lower teeth and weed on the jaw, rags with the skin they start from
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); W[R == 11] = 0; W[R == 11, N['Head']] = 1; W[R == 12] = 0; W[R == 12, N['jaw']] = 1; par = np.arange(n)
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for a, b in E[(R[E] == 13).all(1)]: par[find(a)] = find(b)
root = np.array([find(a) if R[a] == 13 else -1 for a in range(n)]); skin = np.where(R < 8)[0]
for r_ in np.unique(root[root >= 0]): i = np.where(root == r_)[0]; top = i[np.argsort(-z[i])[:2]]; d = np.linalg.norm(X[skin] - X[top].mean(0), axis=1); w = W[skin[np.argsort(d)[:8]]].mean(0); w[N['pelvis']] += .35; W[i] = w / w.sum()
# ease everything between neighbours, not the loose pieces nor the hands
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); fixed = R > 10; fixed |= (R == 3) & (ax > .39); deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]
for _ in range(5): A = np.zeros_like(W); np.add.at(A, E[:, 0], W[E[:, 1]]); np.add.at(A, E[:, 1], W[E[:, 0]]); W = np.where(fixed[:, None], W, .5 * W + .5 * A / deg)
o = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o, 1); w4[w4 < .012] = 0; w4 /= w4.sum(1, keepdims=True)
# ---- the skeleton
ad = bpy.data.armatures.new('rig'); arm_ = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(arm_); bpy.ops.object.select_all(action='DESELECT'); arm_.select_set(True); bpy.context.view_layer.objects.active = arm_; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for a, h, t, p in B:
    b = ad.edit_bones.new(a); b.head = Vector(JM[h]); b.tail = Vector(JM[t]); b.align_roll(Vector((0, -1, 0)) if not a.startswith(('clavicle', 'upperarm', 'lowerarm', 'hand')) else Vector((0, 0, 1)))
    if p: b.parent = eb[p]
    eb[a] = b
bpy.ops.object.mode_set(mode='OBJECT'); me.vertices.foreach_set('co', (P * SIZE).astype(np.float32).ravel()); me.update(); m.vertex_groups.clear(); G = [m.vertex_groups.new(name=a) for a in names]
for v in range(n):
    for c in range(4):
        if w4[v, c] > 0: G[o[v, c]].add([v], float(w4[v, c]), 'REPLACE')
m.parent = arm_; md = m.modifiers.new('Armature', 'ARMATURE'); md.object = arm_; print('RIG', len(names), 'bones,', n, 'vertices, share', {a: int(w4[o == N[a]].sum()) for a in names}); bpy.ops.wm.save_as_mainfile(filepath=out)
