# The grin itself, modelled: gums, single teeth, the hollow behind them and a tongue, laid on the generated head.
# Everything is placed by curves traced on the picture (picks.json, pixels of pic.png), so the picture lands on it tooth by tooth.
import numpy as np, math, json
import cam
from mathutils import Vector
from mathutils.bvhtree import BVHTree

class Head:
    """smooth surface of the lower face round the head's own axis: r(theta, z); theta 0 = straight ahead, + = its left"""
    def __init__(s, verts, faces, z0, z1, axis=None):
        s.b = BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(f) for f in faces])
        V = np.asarray(verts); m = (V[:, 2] > z0) & (V[:, 2] < z1) & (abs(V[:, 0]) < .12); q = V[m]
        s.ax = axis or (float(np.median(q[:, 0])), float((np.percentile(q[:, 1], 2) + np.percentile(q[:, 1], 98)) / 2)); s.z0, s.z1 = z0, z1
        th, zz, rr = [], [], []
        for z in np.linspace(z0, z1, 26):
            for t in np.radians(np.linspace(-112, 112, 75)):
                d = Vector((math.sin(t), -math.cos(t), 0)); h = s.b.ray_cast(Vector((s.ax[0], s.ax[1], z)) + d * .3, -d, .3)
                if h[0]: th.append(t); zz.append(z); rr.append(.3 - h[3])
        th, zz, rr = map(np.array, (th, zz, rr)); A = s.basis(th, zz); w = np.ones(len(rr))
        for _ in range(12): c = np.linalg.lstsq(A * w[:, None], rr * w, rcond=None)[0]; e = rr - A @ c; w = 1 / (1 + (e / .004) ** 2)
        s.c = c; print('HEAD axis', np.round(s.ax, 4), 'r', rr.min().round(3), rr.max().round(3), 'fit', np.abs(e).mean().round(4))
    def basis(s, t, z):
        t, z = np.broadcast_arrays(np.asarray(t, float), np.asarray(z, float)); h = (z - s.z0) / (s.z1 - s.z0) * 2 - 1
        return np.stack([np.cos(i * t) * h**j for i in range(4) for j in range(4 if i < 2 else 3)] + [np.sin(i * t) * h**j for i in (1, 2) for j in range(2)], -1)
    def r(s, t, z): return s.basis(np.clip(t, -1.9, 1.9), np.clip(z, s.z0, s.z1)) @ s.c
    def p(s, t, z, d=0.0):
        t, z = np.broadcast_arrays(np.asarray(t, float), np.asarray(z, float)); r = s.r(t, z) + d
        return np.stack([s.ax[0] + r * np.sin(t), s.ax[1] - r * np.cos(t), z], -1)
    def of(s, u, v):
        """picture pixel -> (theta, z) on the surface"""
        y = s.ax[1] - .07
        for _ in range(40):
            X = cam.at(u, v, y); x = X[0] - s.ax[0]; t = math.asin(max(-1, min(1, x / float(s.r(math.atan2(x, max(1e-4, s.ax[1] - y)), X[2])))))
            y = .5 * y + .5 * (s.ax[1] - float(s.r(t, X[2])) * math.cos(t))
        return t, float(X[2])

def curve(H, pts, tc):
    q = sorted(H.of(*p) for p in pts); T = np.array([a for a, _ in q]); Z = np.array([b for _, b in q])
    from numpy import interp
    # smooth through the points (cubic Hermite with averaged slopes), flat beyond the ends
    m = np.gradient(Z, T)
    def f(t):
        t = np.clip(np.asarray(t, float), T[0], T[-1]); i = np.clip(np.searchsorted(T, t) - 1, 0, len(T) - 2); h = T[i + 1] - T[i]; s = (t - T[i]) / h
        return (2*s**3-3*s**2+1)*Z[i] + (s**3-2*s**2+s)*h*m[i] + (-2*s**3+3*s**2)*Z[i+1] + (s**3-s**2)*h*m[i+1]
    return f

class Part:
    def __init__(s, name): s.name = name; s.v = []; s.f = []; s.uv = []; s.jaw = []; s.n = 0
    def add(s, v, f, uv, jaw):
        v = np.asarray(v, float).reshape(-1, 3); s.f += [tuple(int(i) + s.n for i in q) for q in f]; s.v.append(v); s.uv.append(np.asarray(uv, float).reshape(-1, 2)); s.jaw.append(np.broadcast_to(np.asarray(jaw, float), (len(v),)).copy()); s.n += len(v)
    def done(s): return np.concatenate(s.v), s.f, np.concatenate(s.uv), np.concatenate(s.jaw)
def grid(nr, nc, flip=False):
    f = [(i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j) for i in range(nr - 1) for j in range(nc - 1)]
    return [q[::-1] for q in f] if flip else f

def build(H, K, mm, far=False):
    """K: the traced curves. mm: a millimetre of the finished monster, in this space. Returns parts with picture-pixel UVs."""
    cl, cr = H.of(*K['corner_l']), H.of(*K['corner_r'])                       # corners by its own left and right
    tl, tr = cl[0], cr[0]; F = K.get('fold', 52) * math.pi / 180
    C = {k: curve(H, [K['corner_l'], *K[k], K['corner_r']], 0) for k in ('top', 'gumU', 'bite', 'gumL', 'bot')}
    fold = lambda t: np.where(np.abs(t) > F, np.sign(t) * (2 * F - np.abs(t)), t)
    def tex(t, k):
        """where a point k (0 top .. 1 gumU .. 2 bite .. 3 gumL .. 4 bot) of the mouth is on the picture; past the fold, mirrored back"""
        t, k = np.broadcast_arrays(np.asarray(t, float), np.asarray(k, float)); q = fold(t); Z = np.stack([C[n](q) for n in ('top', 'gumU', 'bite', 'gumL', 'bot')], -1)
        i = np.clip(np.floor(k).astype(int), 0, 3); f = k - i; z = np.take_along_axis(Z, i[..., None], -1)[..., 0] * (1 - f) + np.take_along_axis(Z, i[..., None] + 1, -1)[..., 0] * f
        return cam.uv(H.p(q, z, 0))
    end = lambda t: np.clip(np.minimum((tl - t) / .22, (t - tr) / .22), 0, 1)  # 0 at the corners: everything thins out there
    P = {n: Part(n) for n in ('gums', 'teeth', 'maw')}
    N = 13 if far else 25; ts = tr + (tl - tr) * (np.arange(N) / (N - 1))
    def z_of(t, k):
        Z = np.stack([C[n](t) for n in ('top', 'gumU', 'bite', 'gumL', 'bot')], -1); i = np.clip(np.floor(k).astype(int), 0, 3); f = k - i
        return np.take_along_axis(Z, i[..., None], -1)[..., 0] * (1 - f) + np.take_along_axis(Z, i[..., None] + 1, -1)[..., 0] * f
    if far:         # two plain strips, gums and teeth in one, the picture on them
        for up in (1, 0):
            V, U = [], []; ks, ds = ((.0, .85, 1.99), (-1, 1.2, 1.4)) if up else ((4.0, 3.15, 2.01), (-1, 1.2, 1.4))
            for k, d in zip(ks, ds): kk = np.full(N, k); V.append(H.p(ts, z_of(ts, kk), d * mm)); U.append(tex(ts, kk))
            P['teeth'].add(np.concatenate(V), grid(3, N, flip=bool(up)), np.concatenate(U), 0 if up else 1)
    for up in (1, 0) if not far else ():
        # k along the gum from under the skin's edge to behind the teeth; d its height over the head's surface (mm)
        # the first row runs on behind the skin, wider than the opening, so that no gap at the rim looks into the head
        ks = [-.12, -.12, .10, .55, .98, 1.22] if up else [4.10, 4.10, 3.90, 3.45, 3.02, 2.78]; ds = [-16, -5.0, .2, 1.6, -.4, -6.5]; sg = 1 if up else -1
        V, U = [], []; tg = np.r_[tr - .4, tr - .14, ts, tl + .14, tl + .4]; edge = np.r_[1, 1, np.zeros(N), 1, 1]; NG = N + 4
        for r_, (k, d) in enumerate(zip(ks, ds)):
            kk = np.full(NG, float(np.clip(k, 0, 4))); z = z_of(tg, kk) + (k - np.clip(k, 0, 4)) * (C['top'](tg) - C['gumU'](tg)) * (-1) + (sg * (10 + 15 * edge) * mm if r_ == 0 else 0)
            e = end(tg); V.append(H.p(tg, z, np.where(edge > 0, -14.0, d * (.35 + .65 * e)) * mm)); U.append(tex(tg, kk))
        P['gums'].add(np.concatenate(V), grid(6, NG, flip=bool(up)), np.concatenate(U), 0 if up else 1)
    rng = np.random.default_rng(K.get('seed', 5))
    for up, name in ((1, 'upper'), (0, 'lower')) if not far else ():
        # tooth borders: picked on the picture near the front, carried on past the fold at the same pitch
        R = sorted((H.of(*a)[0], H.of(*b)[0]) for a, b in K[name]); R = [list(x) for x in R]
        pitch = abs(np.median(np.diff([x[1] for x in R])))
        while R[-1][1] + pitch * .95 < tl - .05: R.append([min(R[-1][0] + pitch * rng.uniform(.85, 1.02), tl), R[-1][1] + pitch * rng.uniform(.85, 1.02)])
        while R[0][1] - pitch * .95 > tr + .05: R.insert(0, [max(R[0][0] - pitch * rng.uniform(.85, 1.02), tr), R[0][1] - pitch * rng.uniform(.85, 1.02)])
        for i in range(len(R) - 1):
            a0, b0 = R[i]; a1, b1 = R[i + 1]; tm = (b0 + b1) / 2; e = float(end(tm)); gap = .035 * (b1 - b0)
            sg = 1 if up else -1; k0, k1 = (1, 2) if up else (3, 2); long_ = K.get('over', {}).get(name, .10) * rng.uniform(.2, 1.0) if e > .5 else 0
            rows = [(-.16, .62, -.9), (.08, .84, .8), (.55, 1.03, 1.8), (.88, .97, 1.2), (1.0 + long_, .72, .1)]; V, U = [], []
            tilt = rng.normal(0, .035) * (b1 - b0) / pitch; push = rng.uniform(-.5, .7)
            for s, w, d in rows:
                c = np.clip(s, 0, 1); lo = a0 * (1 - c) + b0 * c + gap; hi = a1 * (1 - c) + b1 * c - gap; m, h = (lo + hi) / 2 + tilt * s, (hi - lo) / 2 * w
                k = np.clip(k0 + (k1 - k0) * s, 0, 4)
                for x, dd in ((-1, -6.5), (-.96, -1.2), (-.45, .9), (.45, .9), (.96, -1.2), (1, -6.5)):
                    t = m + h * x; z = float(z_of(np.array([t]), np.array([k]))[0]); V.append(H.p(t, z, ((d + push + dd) * (.4 + .6 * e) if dd > -3 else dd * (.4 + .6 * e)) * mm))
                    U.append(tex(np.clip(m + h * x * .95, min(lo, hi), max(lo, hi)), min(k, 1.985) if up else max(k, 2.015)))
            n = len(rows); f = grid(n, 6, flip=bool(up)); q = (n - 1) * 6; cap = (q, q + 1, q + 4, q + 5); cap2 = (q + 1, q + 2, q + 3, q + 4)
            f += [cap[::-1], cap2[::-1]] if not up else [cap, cap2]
            P['teeth'].add(V, f, U, 0 if up else 1)
    # the hollow behind: a sock from the upper gum round the throat to the lower gum; its own dark flesh (inner.png, 0..1)
    M = 7 if far else 15; tt = tr + (tl - tr) * (np.arange(M) / (M - 1)); e = end(tt); V, U, J = [], [], []
    sock = [(1.15, -5.5, 0), (1.25, -20, 0), (1.55, -44, .15), (2.0, -56, .5), (2.45, -44, .85), (2.75, -20, 1), (2.85, -5.5, 1)]
    if far: sock = [(1.9, 0, 0), (1.5, -40, .1), (2.5, -40, .9), (2.1, 0, 1)]
    for i, (k, d, j) in enumerate(sock):
        V.append(H.p(tt, z_of(tt, np.full(M, k)) + (0 if i in (0, len(sock) - 1) or far else (4 if i < 3 else -4 if i > 3 else 0) * mm * e), d * mm * (.12 + .88 * e) * np.where(np.abs(tt) > 1.0, .55, 1))); U.append(np.stack([np.linspace(.03, .72, M), np.full(M, 1 - (.03 + i / (len(sock) - 1) * .94))], -1)); J.append(np.full(M, j))
    P['maw'].add(np.concatenate(V), grid(len(sock), M, flip=True), np.concatenate(U), np.concatenate(J))
    # tongue: a thick, cracked slab lying behind the lower teeth
    n, c = 6, 5; V, U = [], []
    zb = lambda t: float(z_of(np.array([t]), np.array([2.7]))[0]); front = H.p(0., zb(0.), -11 * mm)
    for i in range(n) if not far else ():
        s = i / (n - 1); half = (19 * math.sin(min(1, s * 1.7 + .28) * math.pi / 2)) * mm; y = front[1] + s * 46 * mm; z = front[2] + (6 + 7 * math.sin(s * math.pi * .8)) * mm
        for jx in range(c): x = jx / (c - 1) * 2 - 1; V.append((front[0] + x * half, y + abs(x) ** 2 * 5 * mm * (1 - s), z - abs(x) ** 2.2 * 8 * mm + (0 if abs(x) > .1 else -1.6 * mm))); U.append((.76 + .22 * jx / (c - 1), .05 + .9 * (1 - s)))
    if not far: P['maw'].add(V, grid(n, c, flip=True), U, 1)
    piv = (H.p(tl, cl[1], -10 * mm) + H.p(tr, cr[1], -10 * mm)) / 2
    rim = {'top': [cam.uv(H.p(t, C['top'](t))).tolist() for t in ts], 'bot': [cam.uv(H.p(t, C['bot'](t))).tolist() for t in ts]}
    info = dict(pivot=piv.tolist(), axis=list(H.ax), tl=tl, tr=tr, ts=ts.tolist(), ztop=C['top'](ts).tolist(), zbite=C['bite'](ts).tolist(), zbot=C['bot'](ts).tolist(), rim=rim)
    return {k: p.done() for k, p in P.items() if p.n}, info
