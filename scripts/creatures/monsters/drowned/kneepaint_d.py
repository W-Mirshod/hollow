# blender -b rig.blend -P kneepaint_d.py [-- out.blend] : what the few triangles of a folded leg cannot show goes into its bump and colour maps: kneecap, tendons, the
# hollows beside them, the crest of the shin; bone-pale skin rubbed raw on the kneecap, dark blood in the folds. Painted by place on the crawling body.
import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shape_d import ss; import knee_d
m = bpy.data.objects['body']; me = m.data; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); n = len(me.vertices)
V = np.array([v.co for v in me.vertices], float); F = np.array([p.vertices[:] for p in me.polygons]); U = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', U); U = U.reshape(-1, 3, 2)
nm = [g.name for g in m.vertex_groups]; W = np.zeros((n, len(nm)))
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
IM = {k: next(i for i in bpy.data.images if i.name.startswith(k)) for k in ('col', 'nrm')}; PX = {}
for k, i in IM.items(): a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); PX[k] = a.reshape(i.size[1], i.size[0], 4)
N = IM['col'].size[0]
grid = np.random.default_rng(5).random((3, 32, 32, 32))
def noise(P, f, c=0):
    q = P * f; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1): o = o + grid[c, (i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + d) % 32] * np.abs(1 - a - t[:, 0]) * np.abs(1 - b - t[:, 1]) * np.abs(1 - d - t[:, 2])
    return o * 2 - 1
G = lambda x, w: np.exp(-(x / w) ** 2)
class Leg:
    def __init__(s, side):
        H = {a: np.array(arm.data.bones[a + '_' + side].head_local) for a in ('thigh', 'calf', 'foot')}; s.K = H['calf']; s.A = knee_d.axes(s.K, H['thigh'], H['foot']); u = H['foot'] - s.K; s.L = np.linalg.norm(u); s.u = u / s.L; f = s.A[1] - s.u * (s.A[1] @ s.u); s.f = f / np.linalg.norm(f); s.g = np.cross(s.u, s.f)
        j = [nm.index(a + '_' + side) for a in ('thigh', 'thigh_tw', 'calf', 'foot')]; s.w = W[:, j].sum(1); s.calf = W[:, j[2]]
        q = V - s.K; t = q @ s.u; k = (s.calf > .6); s.zs = np.linspace(.12, s.L - .06, 9); c = []
        for z in s.zs: p = q[k & (np.abs(t - z) < .07)]; c.append([(np.min(p @ e) + np.max(p @ e)) / 2 for e in (s.f, s.g)])
        s.c = np.array(c)
    def feel(s, P, calf):
        """Height of the bones under the skin (metres) and masks: cap, hollow, fold."""
        q = (P - s.K) @ s.A.T; x = q[:, 0]; rho = np.hypot(q[:, 1], q[:, 2]); phi = np.degrees(np.arctan2(q[:, 2], q[:, 1])) + 14; wob = noise(P, 38) * .004; arc = np.radians(phi) * np.maximum(rho, .05); near = 1 - ss(rho, .17, .24); leg_ = 1.0; outer = ss(rho, .050, .085) * near
        d = np.hypot((arc + wob) / .046, (x + wob) / .033); cap = (1 - ss(d, .72, 1.08)) * outer; ring = G(d - 1.30, .26) * outer
        ten = (G(x + wob * .6, .013) * ss(np.abs(phi), 30, 45) * (1 - ss(np.abs(phi), 90, 118))) * outer
        # from the side, which is what faces the player: the thighbone's knob, the shin's outer bone under it, the cords that run back from both, the fold between thigh and calf
        out = ss(np.abs(x), .018, .036) * near; b, c = q[:, 1] + wob, q[:, 2] + wob * .7; bump = lambda b0, c0, r: 1 - ss(np.hypot(b - b0, c - c0), .45 * r, 1.25 * r)
        def line(p0, p1, w): u = np.array(p1) - p0; k = np.clip(((b - p0[0]) * u[0] + (c - p0[1]) * u[1]) / (u @ u), 0, 1); return G(np.hypot(b - p0[0] - k * u[0], c - p0[1] - k * u[1]), w) * (1 - .6 * k)
        knob = np.maximum(bump(.040, .014, .034), .8 * bump(-.012, -.052, .022)) * out; joint = G(np.hypot(b - .040, c - .014) - .052, .010) * ss(b, -.03, .02) * out
        cords = np.maximum.reduce([line((.010, .056), (-.20, .088), .0075), line((-.020, -.056), (-.20, -.060), .0070), .7 * line((.075, -.030), (-.05, -.085), .0065), .7 * line((.085, .030), (.0, .100), .0065)]) * out
        fold = G(c + noise(P, 22, 1) * .006, .011) * ss(-b, .005, .045) * (1 - ss(rho, .22, .32)) * leg_; wr = np.sin((c + noise(P, 20, 1) * .012) * 330) * ss(-b, -.01, .03) * (1 - ss(np.abs(c), .03, .055)) * near
        h = .0085 * cap - .0060 * ring + .0065 * ten + .0100 * knob - .0045 * joint + .0050 * cords - .010 * fold + .0007 * wr + .0016 * cap * noise(P, 70, 2)
        r = P - s.K; t = r @ s.u; e = r @ s.f - np.interp(t, s.zs, s.c[:, 0]); g = r @ s.g - np.interp(t, s.zs, s.c[:, 1]) + noise(P, 9, 1) * .006; an = np.degrees(np.arctan2(g, e)); on = ss(calf, .5, .9) * ss(t, .10, .20) * (1 - ss(t, s.L - .16, s.L - .05)); shin = G(an - 4, 13) * on; grooves = (G(an - 40, 13) + G(an + 34, 13)) * on; aa = np.abs(an) + 12 * noise(P, 5, 2); cord = (G(aa - 66, 8) + G(aa - 108, 9)) * on; sink = (G(aa - 87, 10) + .8 * G(aa - 128, 10)) * on; vein = G(noise(P, 10, 2) + .35 * noise(P, 27, 1), .055) * on * ss(noise(P, 6, 0), -.15, .25)
        h = h + .0075 * shin - .0055 * grooves + .0070 * cord - .0065 * sink + .0022 * vein; return h, dict(cap=cap, ring=ring, fold=fold, shin=shin, grooves=np.maximum(grooves, sink), cord=cord, vein=vein, on=on, ten=ten, knob=knob, joint=joint, cords=cords, wr=wr)
legs = [Leg(s) for s in 'lr']; done = np.zeros((N, N), bool); col, nrm = PX['col'], PX['nrm']; cnt = 0
for L in legs:
    q = V - L.K; reach = (np.linalg.norm(q, axis=1) < .26) | (L.calf > .3); T = np.where((L.w[F].min(1) > .35) & reach[F].any(1))[0]; X, Y, B, I = [], [], [], []
    for i in T:   # the texels of each triangle, half a texel over its edge
        a, b, c = U[i] * N - .5; det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-6: continue
        lo, hi = np.floor(np.minimum(np.minimum(a, b), c) - 1).astype(int), np.ceil(np.maximum(np.maximum(a, b), c) + 1).astype(int); xx, yy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); xx, yy = xx.ravel(), yy.ravel()
        v = ((xx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (yy - a[1])) / det; w = ((b[0] - a[0]) * (yy - a[1]) - (xx - a[0]) * (b[1] - a[1])) / det; e = 1.0 * max(np.ptp([a[1], b[1], c[1]]), np.ptp([a[0], b[0], c[0]])) / abs(det); k = (v > -e) & (w > -e) & (v + w < 1 + e) & (xx >= 0) & (yy >= 0) & (xx < N) & (yy < N); X.append(xx[k]); Y.append(yy[k]); B.append(np.stack([1 - v - w, v, w], 1)[k]); I.append(np.full(k.sum(), i))
    X, Y, B, I = (np.concatenate(a) for a in (X, Y, B, I)); o = np.argsort(-B.min(1), kind='stable'); X, Y, B, I = X[o], Y[o], B[o], I[o]; _, u = np.unique(Y * N + X, return_index=True); X, Y, B, I = X[u], Y[u], B[u], I[u]
    P = (V[F[I]] * B[:, :, None]).sum(1); wc = (L.calf[F[I]] * B).sum(1); wl = ss((L.w[F[I]] * B).sum(1), .4, .8); e1, e2 = V[F[I, 1]] - V[F[I, 0]], V[F[I, 2]] - V[F[I, 0]]; d1, d2 = U[I, 1] - U[I, 0], U[I, 2] - U[I, 0]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; tn = lambda a: a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-12)
    Tn, Bn = tn((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]), tn((e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]); h, M = L.feel(P, wc); E = .0015; gT, gB = [(L.feel(P + d * E, wc)[0] - L.feel(P - d * E, wc)[0]) / (2 * E) * wl for d in (Tn, Bn)]
    z = nrm[Y, X, :3] * 2 - 1; z = z / np.maximum(z[:, 2:], .25); z[:, 0] -= np.clip(gT, -1.2, 1.2); z[:, 1] -= np.clip(gB, -1.2, 1.2); nrm[Y, X, :3] = tn(z) * .5 + .5
    c = col[Y, X, :3]; mix = lambda c, t, w: c + (np.array(t) - c) * np.clip(w * wl, 0, 1)[:, None]; lum = c.mean(1, keepdims=True); c = c * (1 + np.array([.24, .26, .20]) * (M['on'] * wl)[:, None]); raw = ss(noise(P, 34, 1) + .5 * noise(P, 90, 2), .05, .55)
    c = mix(c, (.62, .53, .46), .50 * M['cap'] + .30 * M['shin'] + .34 * M['cord'] + .22 * M['ten'] + .42 * M['knob'] + .20 * M['cords']); c = mix(c, (.36, .10, .09), .75 * M['cap'] * raw + .35 * M['knob'] * raw); c = mix(c, (.17, .17, .24), .55 * M['vein']); c = c * (1 - np.clip((.42 * M['ring'] + .45 * M['joint'] + .34 * M['grooves'] + .80 * M['fold'] + .10 * np.maximum(-M['wr'], 0)) * wl, 0, .85))[:, None] + np.array([.045, .012, .018]) * ((M['ring'] + M['joint'] + .6 * M['grooves']) * wl)[:, None]
    col[Y, X, :3] = np.clip(c, 0, 1); cnt += len(X)
for k, i in IM.items(): i.pixels.foreach_set(PX[k].ravel()); i.update(); i.pack()
print('KNEES painted texels', cnt, 'of', N * N); o = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else bpy.data.filepath; bpy.ops.wm.save_as_mainfile(filepath=o)
