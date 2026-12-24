# blender -b severed_rig.blend -P weights.py -- out.blend : replaces autorig.py's heat weights on the severed head, whose
# parts lie too close together for them (ear against wing root, chin against neck bones). Every weight is worked out
# from where a point lies:
#   jaw   by its angle about the hinge, so that skin opens like a fan round the corner of the mouth; teeth are never split
#   wings by the distance out from the head; ears are found as pieces of their own and stay with the skull
#   neck  by height, the torn cowl softly; the windpipe and the bony tail along their own line; the skin between
#         the fingers partly on a loose bone of its own that lags behind the beat
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); me = m.data; n = len(me.vertices)
P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(float); x, y, z = P.T; ax = np.abs(x)
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
J = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in arm.data.bones}; names = list(J); W = {k: np.zeros(n) for k in names}
sm = lambda v, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))
def pieces(sel):
    p = np.arange(n)
    def f(i):
        while p[i] != i: p[i] = p[p[i]]; i = p[i]
        return i
    for a, b in E:
        if sel[a] and sel[b]: p[f(a)] = f(b)
    r = np.array([f(i) if sel[i] else -1 for i in range(n)]); return [r == k for k in np.unique(r[r >= 0])]
# ears
ear = np.zeros(n, bool); wingish = np.zeros(n, bool)
for s in (1, -1):
    for c in pieces((x * s > .137) & (z > .43)):
        if (ax[c].max() > .25): wingish |= c
        elif y[c].mean() < -.03: ear |= c
print('ear verts', ear.sum(), 'wing verts', wingish.sum())
# colour at each vertex: teeth are the only cream things in the mouth
im = next(i for i in bpy.data.images if i.name.startswith('col')); T = im.size[0]; px = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(T, T, 4)
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); fu = uv.reshape(-1, 3, 2)
fc = np.mean([px[(np.clip((fu * np.roll([.6, .2, .2], k)[None, :, None]).sum(1)[:, 1] * T, 0, T - 1)).astype(int), (np.clip((fu * np.roll([.6, .2, .2], k)[None, :, None]).sum(1)[:, 0] * T, 0, T - 1)).astype(int), :3] for k in range(3)], 0)
Cn = P[F].mean(1); lum = fc.mean(1); box = (np.abs(Cn[:, 0]) < .047) & (Cn[:, 1] < -.215) & (Cn[:, 2] > .455) & (Cn[:, 2] < .552)
tf = box & (lum > .33) & ((fc[:, 0] - fc[:, 2]) / (fc[:, 0] + 1e-6) > .22) & (fc[:, 1] > .60 * fc[:, 0]); tooth = np.zeros(n, bool); tooth[F[tf].ravel()] = True; print('tooth faces', tf.sum(), 'verts', tooth.sum())
# jaw
h = J['jaw'][0]; th = np.degrees(np.arctan2(h[2] - z, h[1] - y)); r = np.hypot(z - h[2], y - h[1])
rho = np.hypot(x / .052, (z - .497) / .056); near = 1 - sm(rho, 1.0, 1.9); side = sm(ax, .020, .044)
hw = (5 + 11 * side) * near + 23 * (1 - near); mid = 32.5
tooth &= (np.abs(th - mid) > 3) & (ax < .043); j = sm(th, mid - hw, mid + hw); j[tooth] = (th[tooth] > mid) * 1.
j *= (1 - sm(th, 98, 132)) * sm(r, .02, .07) * ~ear * ~wingish * (1 - sm(y, -.075, .0)) * sm(z, .36, .40)   # and not the windpipe, which hangs below the hinge
W['jaw'] = j
# wings: how much of a point belongs to the wing, then how far out along it
rest = 1 - j
for s, d in ((1, 'l'), (-1, 'r')):
    X = x * s; t = sm(X + .25 * np.clip(y - .06, 0, .1), .112, .225) * ~ear * sm(z, .40, .47) * sm(y, -.13, -.05 ) ; t = np.where(wingish & (X > .2), np.maximum(t, sm(X, .112, .215)), t); t *= (X > 0) * rest
    o = sm(X, .225, .335); q = sm(X, .385, .50); back = sm(y - np.interp(X, [.15, .262, .435, .6], [.03, -.085, .055, .19]), .06, .22) * sm(X, .16, .25) * (1 - sm(X, .40, .52)) * .75
    W[f'wing3_{d}'] = t * o * q * (1 - back); W[f'wing2_{d}'] = t * o * (1 - q) * (1 - back); W[f'wing1_{d}'] = t * (1 - o) * (1 - back); W[f'skin_{d}'] = t * back
wing = sum(W[f'{k}_{d}'] for k in ('wing1', 'wing2', 'wing3', 'skin') for d in 'lr'); rest = np.clip(rest - wing, 0, 1)
# the bony tail, along its own line
def along(p, bones):   # how far along the chain (in bones) and how far from it
    best = np.full(n, 9.); u = np.zeros(n)
    for i, b in enumerate(bones):
        a, c = J[b]; v = c - a; k = np.clip((p - a) @ v / (v @ v), 0 if i else -.6, 1); d = np.linalg.norm(p - a - k[:, None] * v, axis=1); g = d < best; best[g] = d[g]; u[g] = i + k[g]
    return u, best
u, d = along(P, ['tail_1', 'tail_2', 'tail_3']); on = np.zeros(n, bool)
for c in pieces((y > .185) & (z < .46) & (ax < .07) & (d < .06)): on |= c if P[c][:, 2].min() < .25 else False
tw = np.where(on | ((ax < .05) & (y > .13) & (z > .30) & (z < .47)), sm(u, -.35, .45), 0) * rest; k2 = sm(u, .7, 1.3); k3 = sm(u, 1.7, 2.3)
W['tail_1'] = tw * (1 - k2); W['tail_2'] = tw * k2 * (1 - k3); W['tail_3'] = tw * k3; rest = rest - tw; print('tail verts', (tw > .5).sum())
# neck, cowl and windpipe by height
hang = 1 - sm(z + .10 * np.clip(-y - .02, 0, 1) - .22 * np.clip(y - .05, 0, .15), .375, .50); hang = np.where((y < -.055) & (z > .3), 0, hang)
zz = [J[f'spine_{i}'][0][2] for i in range(1, 6)]; g = 1.
for i in range(5, 1, -1):
    b = .040 if i < 4 else .036; k = 1 - sm(z, zz[i - 1] - b, zz[i - 1] + b); W[f'spine_{i}'] = rest * hang * g * k; g = g * (1 - k)
W['spine_1'] = rest * hang * g; W['Head'] = np.clip(1 - sum(W[k] for k in names if k != 'Head'), 0, 1)
A = np.stack([W[k] for k in names], 1)
# a little smoothing along the skin, but not across the teeth or into the ears
deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1)[:, None]; fixed = tooth | ear
for _ in range(2):
    S = np.zeros_like(A); np.add.at(S, E[:, 0], A[E[:, 1]]); np.add.at(S, E[:, 1], A[E[:, 0]]); B = .6 * A + .4 * S / deg; A = np.where(fixed[:, None], A, B)
top = np.argsort(-A, 1)[:, :4]; keep = np.zeros_like(A, bool); np.put_along_axis(keep, top, True, 1); A = np.where(keep & (A > .012), A, 0); A /= A.sum(1, keepdims=True)
for g_ in list(m.vertex_groups): m.vertex_groups.remove(g_)
for i, k in enumerate(names):
    vg = m.vertex_groups.new(name=k)
    for v in np.where(A[:, i] > 0)[0]: vg.add([int(v)], float(A[v, i]), 'REPLACE')
print('weights', {k: round(float(A[:, i].sum())) for i, k in enumerate(names)}); bpy.ops.wm.save_as_mainfile(filepath=out)
