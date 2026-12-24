# blender -b --factory-startup -P grime.py -- <far.blend> <out.blend> <bake dir> [tone] : what a photograph from the front cannot give: veins and bruises over the whole skull, blood that has run
# from the crater down throat and breast, mud and moth and old stains on every side of the robe, the nap of the cloth; then the whole graded for the level's fierce light. Written into the two sets of textures.
import bpy, sys, os, numpy as np
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); TONE = float(a[3]) if len(a) > 3 else 1.3; PARTS = ['robe', 'sleeve_l', 'sleeve_r', 'head', 'foot_l', 'foot_r', 'crater', 'teeth', 'halo', 'hand_l', 'hand_r', 'claws_l', 'claws_r']
rng = np.random.default_rng(4); PERM = np.r_[(p := rng.permutation(256)), p]; GR = rng.normal(size=(256, 3)); GR /= np.linalg.norm(GR, axis=1)[:, None]; GR = GR.astype(np.float32)
def noise(P):
    I = np.floor(P).astype(np.int32); f = (P - I).astype(np.float32); u = f * f * f * (f * (f * 6 - 15) + 10); I &= 255; o = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): h = PERM[PERM[PERM[(I[:, 0] + i) & 255] + ((I[:, 1] + j) & 255)] + ((I[:, 2] + k) & 255)]; g = GR[h]; d = g[:, 0] * (f[:, 0] - i) + g[:, 1] * (f[:, 1] - j) + g[:, 2] * (f[:, 2] - k); o = o + d * (u[:, 0] if i else 1 - u[:, 0]) * (u[:, 1] if j else 1 - u[:, 1]) * (u[:, 2] if k else 1 - u[:, 2])
    return o * 1.6
def fbm(P, s, n=4, seed=0, gain=.5): return sum(noise(P * s * 2 ** i + seed * 17.3 + i * 5.1) * gain ** i for i in range(n))
ss = lambda x, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((x - p) / (q - p), 0, 1)); toL = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4); toS = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); lin = lambda c: toL(np.array(c, float) / 255)
def spread(o, T):
    """For every texel: where on the body it lies, which part it is of, and how many texels cover a metre there."""
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); P = np.empty(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); N = np.empty(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); pt = np.empty(n, int); me.attributes['part'].data.foreach_get('value', pt); m = len(me.loop_triangles); F = np.empty(m * 3, int); me.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3); L = np.empty(m * 3, int); me.loop_triangles.foreach_get('loops', L); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); U = uv.reshape(-1, 2)[L].reshape(-1, 3, 2) * T - .5
    ix = np.full((T, T), -1, np.int32); W = np.zeros((T, T, 2), np.float32)
    for t, q in enumerate(U):
        x0, y0 = np.floor(q.min(0) - .6).astype(int); x1, y1 = np.ceil(q.max(0) + .6).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, T - 1), min(y1, T - 1); e1, e2 = q[1] - q[0], q[2] - q[0]; d = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) - q[0, 0], np.arange(y0, y1 + 1) - q[0, 1]); u = (X * e2[1] - Y * e2[0]) / d; v = (Y * e1[0] - X * e1[1]) / d; tol = .7 / max(np.sqrt(abs(d)), .7); k = (u >= -tol) & (v >= -tol) & (u + v <= 1 + tol); s = ix[y0 : y1 + 1, x0 : x1 + 1]; inside = (u >= 0) & (v >= 0) & (u + v <= 1); k &= (s < 0) | inside; s[k] = t; w = W[y0 : y1 + 1, x0 : x1 + 1]; w[k] = np.stack([u, v], -1)[k]
    on = ix >= 0; t = ix[on]; w = np.concatenate([1 - W[on].sum(1, keepdims=True), W[on]], 1); E = lambda A: (A[F[t]] * w[..., None]).sum(1); a3 = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); a2 = np.abs(np.cross(U[:, 1] - U[:, 0], U[:, 2] - U[:, 0])); return on, E(P), E(N), pt[F[t, 0]], np.sqrt(a2 / np.maximum(a3, 1e-12))[t]
def work(o, name):
    C, R, M = [np.load(f'{a[2]}/{name}_{k}.npy') for k in ('col', 'rough', 'nrm')]; T = C.shape[0]; on, P, N, part, dens = spread(o, T); c = toL(C[on].astype(float)); r = R[on][:, 0].astype(float); h = np.zeros(len(P)); x, y, z = P.T; is_ = lambda *k: np.isin(part, [PARTS.index(q) for q in k]); print('[grime]', name, 'texels', int(on.sum()), 'share', round(float(on.mean()), 2))
    lum = c @ [.2126, .7152, .0722]; red = (c[:, 0] > 2.2 * c[:, 1]) & (c[:, 0] > .02); big, mid_, fine = fbm(P, 2.2, 3, 1), fbm(P, 9, 4, 2), fbm(P, 55, 3, 3); grit = fbm(P, 170, 2, 4)
    mix = lambda c, col, k: c * (1 - k[:, None]) + col * k[:, None]
    # ---- cloth: old stains, a felted nap, dust where it is worn, mud climbing from the hem, moth
    cl = is_('robe', 'sleeve_l', 'sleeve_r') & ~((lum > .10) & ~red); front = ss(-N[:, 1], -.1, .4); k = cl * 1.0
    c *= (1 + k * (.30 * fine + .20 * grit + .30 * mid_))[:, None]; h += k * (.0011 * fine + .0007 * grit); worn = cl * ss(mid_ + .5 * fine + .35 * big, .22, .75) * (1 - .6 * red); c = mix(c, lin((92, 82, 70)) * (.7 + .5 * np.clip(fine + .5, 0, 1))[:, None], worn * .17); dk = cl * ss(-big - .4 * mid_, .10, .55); c = mix(c, c * .42, dk * .55)
    mud = cl * ss(.42 + .30 * mid_ + .20 * big - z, -.10, .36); c = mix(c, lin((70, 54, 40)) * (.55 + .55 * np.clip(fine + .4, 0, 1.2))[:, None], mud * .62); r = r * (1 - mud * .1) + mud * .1; h += mud * .0010 * ss(fine, 0, .5)
    c = np.where((cl & red)[:, None], mix(c, lin((74, 12, 14)) * (.6 + .9 * np.clip(fine + .45, 0, 1.3))[:, None], np.full(len(c), .35)) * .80, c)
    # ---- skin of skull and throat: a net of dead veins, bruises, drawn wrinkles
    sk = is_('head') * ss(lum, .015, .05); q = P * [1, 1, .72] + .012 * np.stack([fbm(P, 30, 2, 11), fbm(P, 30, 2, 12), fbm(P, 30, 2, 13)], 1); v1 = 1 - ss(np.abs(noise(q * 17 + 3.3)), .0, .050); v2 = 1 - ss(np.abs(noise(q * 38 + 7.7)), .0, .075); veins = np.clip(v1 + .5 * v2 * ss(noise(P * 9), -.1, .3), 0, 1); br = ss(mid_ + .6 * big, .02, .60)
    c *= (1 + sk * (.28 * fine + .30 * mid_ + .10 * grit))[:, None]; c = mix(c, lin((66, 40, 62)), sk * br * .55); c = mix(c, lin((44, 20, 36)), sk * veins * .58); h += sk * (.0016 * veins + .0008 * fine - .0011 * (1 - ss(np.abs(noise(P * [30, 30, 75])), 0, .10))); c = mix(c, c * [.62, .56, .60], sk * ss(y, -.12, .14) * .55)
    # ---- blood: out over the lower lip, down the throat, the breastbone, the edges of the robe; and what the claws have dried on them
    st = noise(np.stack([x * 26, y * 5, z * 1.7], 1)) + .5 * noise(np.stack([x * 70 + 5, y * 9, z * 3.5], 1)) + .25 * fine; fall = ss(z, 1.55, 2.72) ** 1.4; wide = np.exp(-(x / (.085 + .05 * (1 - fall))) ** 2); bl = ss(st + 1.25 * fall * wide, .62, .95) * wide ** .35 * (y < .02) * (np.abs(x) < .24) * (z < 2.80) * ss(z, 1.45, 1.75) * (is_('robe', 'head') * 1.0); lip = is_('head') * ss(-y, .13, .20) * ss(2.76 + .05 * mid_ - z, -.02, .07); bl = np.clip(bl + lip * ss(st, -.35, .3), 0, 1)
    for s in (1, -1): d = np.sqrt((x * s - .68) ** 2 + (z - 1.02) ** 2); bl = np.maximum(bl, is_('sleeve_l' if s > 0 else 'sleeve_r') * ss(.30 + .25 * mid_ - (z - 1.0), 0, .22) * ss(st, -.2, .35) * .75)
    wet = lin((58, 5, 6)) * (.55 + .7 * np.clip(fine + .4, 0, 1.2))[:, None]; c = mix(c, wet, bl * .88); r = r * (1 - bl) + bl * (.24 + .12 * np.clip(fine, 0, 1)); h += bl * .0007
    fin = is_('hand_l', 'hand_r') * ss(1.86 + .05 * mid_ - z, 0, .10); c = mix(c, lin((52, 10, 12)), fin * ss(st, -.4, .4) * .55)
    bo = is_('halo') * ss(st + mid_ * .8, .15, .8); c = mix(c, lin((74, 22, 16)), bo * .45); chest = is_('robe') & (lum > .10) & ~red; c = mix(c, c * [.60, .44, .42], chest * ss(-mid_ - .5 * fine, -.2, .5) * .7)
    # ---- the level burns pale things out to white: bring them down, leave the dark
    y_ = c @ [.2126, .7152, .0722]; c = c / (1 + TONE * np.maximum(y_, 0))[:, None]; C[on] = np.clip(toS(np.clip(c, 0, 1)), 0, 1)
    # ---- relief into the normals: slope of the height across the texels
    H = np.zeros((T, T), np.float32); H[on] = h * dens; g = lambda ax: np.where(np.roll(on, -1, ax) & np.roll(on, 1, ax), (np.roll(H, -1, ax) - np.roll(H, 1, ax)) / 2, 0); gu, gv = np.clip(g(1), -.9, .9)[on], np.clip(g(0), -.9, .9)[on]; n = M[on] * 2 - 1; n[:, 0] -= gu * n[:, 2]; n[:, 1] -= gv * n[:, 2]; n[:, 2] = np.maximum(n[:, 2], .15); n /= np.linalg.norm(n, axis=1)[:, None]; M[on] = n * .5 + .5; R[on] = np.clip(r, .12, 1)[:, None]
    for A in (C, R, M):   # outwards from every patch again
        ok = on.copy()
        for _ in range(12):
            w = np.zeros((T, T, 1), np.float32); s = np.zeros_like(A)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): k = np.roll(ok, d, ax)[..., None].astype(np.float32); s += np.roll(A, d, ax) * k; w += k
            f = ~ok & (w[..., 0] > 0); A[f] = (s / np.maximum(w, 1))[f]; ok |= f
    for A, k in ((C, 'col'), (R, 'rough'), (M, 'nrm')):
        old = bpy.data.images[f'{name}_{k}']; im = bpy.data.images.new('new', T, T, alpha=False); im.colorspace_settings.name = 'sRGB' if k == 'col' else 'Non-Color'; im.pixels.foreach_set(np.concatenate([A, np.ones((T, T, 1))], 2).astype(np.float32).ravel()); im.update(); im.scale(*old.size) if tuple(old.size) != (T, T) else None; im.pack(); old.user_remap(im); bpy.data.images.remove(old); im.name = f'{name}_{k}'
    np.save(f'{a[2]}/{name}_final.npy', C)
work(bpy.data.objects['eclipsed'], 'eclipsed'); work(bpy.data.objects['eclipsed_lod'], 'eclipsed_lod'); bpy.ops.wm.save_as_mainfile(filepath=a[1])
