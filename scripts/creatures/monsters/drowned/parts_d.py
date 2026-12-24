# python3 parts_d.py full.npz maps parts.npz : what the generator cannot make, modelled here in the shape's own units (1 = 2.56 m):
# hands and feet with ten long separate fingers and toes grown smoothly out of the generated palms and soles (distance fields, marching cubes),
# needle teeth, weed out of the mouth, wet locks of hair, rags of cloth. Every piece: hi (coloured, dense) and low (for the game mesh).
import sys, numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import label, binary_dilation
from skimage.measure import marching_cubes
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from skin_d import noise, ss
D = np.load(sys.argv[1]); P, F, N, CO = D['P'], D['F'], D['N'], D['C']; out = {}; rng = np.random.default_rng(3)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def rot(v, ax, deg): a = np.radians(deg); ax = unit(np.asarray(ax, float)); return v * np.cos(a) + np.cross(ax, v) * np.sin(a) + ax * (ax @ v) * (1 - np.cos(a))
def chain(q, pts, rad, k=.0012):
    """Distance to a chain of round cones; also how far along it (0..1) the nearest place is."""
    d = np.full(len(q), 9.0); along = np.zeros(len(q)); n = len(pts) - 1
    for i in range(n):
        a, b = pts[i], pts[i + 1]; ab = b - a; t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1); e = np.linalg.norm(q - a - t[:, None] * ab, axis=1) - (rad[i] + (rad[i + 1] - rad[i]) * t); along = np.where(e < d, (i + t) / n, along); d = smin(d, e, k) if i else e
    return d, along
def region(sel_f, count=320000):
    f = F[sel_f]; a, b, c = P[f[:, 0]], P[f[:, 1]], P[f[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1); i = rng.choice(len(f), count, p=ar / ar.sum()); u, v = rng.random((2, count)); s = u + v > 1; u[s], v[s] = 1 - u[s], 1 - v[s]; w = np.stack([1 - u - v, u, v], 1)[..., None]; g = lambda A: (A[f[i]] * w).sum(1); return g(P), unit(g(N)), g(CO)
def mesh(d, shape, lo, h): v, f, n, _ = marching_cubes(d.reshape(shape), 0, spacing=(h, h, h)); return v + lo, f[:, ::-1]
def smooth(v, f, k=2):
    E = np.r_[f[:, :2], f[:, 1:], f[:, [2, 0]]]
    for s in (.5, -.52) * k: a = np.zeros_like(v); np.add.at(a, E[:, 0], v[E[:, 1]]); np.add.at(a, E[:, 1], v[E[:, 0]]); c = np.bincount(E.ravel(), minlength=len(v))[:, None]; v = v + s * (a / c - v)
    return v
def normals(v, f): n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v); [np.add.at(o, f[:, k], n) for k in range(3)]; return unit(o)
fc = P[F].mean(1); h = .00068
def extremity(name, sel_f, lo, hi, cut, digits, web, melt=.0065, ck=.005):
    """digits: list of (points, radii, claw points, claw radii); cut: list of (point, direction) behind which the generated skin is kept."""
    S, SN, SC = region(sel_f); T = cKDTree(S)
    if name.startswith('foot'):   # thin-walled: samples that look at another wall close by are the hollow's, and go
        q = rng.choice(len(S), 50000, False); inner = np.zeros(len(q), bool)
        for t in np.arange(.0025, .047, .0015): d, i = T.query(S[q] + SN[q] * t, workers=-1, distance_upper_bound=.0012); i = np.minimum(i, len(S) - 1); inner |= np.isfinite(d) & ((SN[i] * SN[q]).sum(1) < .2)
        j = cKDTree(S[q]).query(S, k=9, workers=-1)[1]; keep = inner[j].mean(1) < .5; S, SN, SC = S[keep], SN[keep], SC[keep]; T = cKDTree(S); print(name, 'inner wall dropped', round(1 - keep.mean(), 2))
    def raw_(G): dd, i = T.query(G, k=6, workers=-1); return dd[:, 0] * np.sign(((G[:, None] - S[i]) * SN[i]).sum(-1).sum(1))
    H = 4 * h; sc = np.ceil((hi - lo) / H).astype(int) + 1; ax = [lo[k] + H * np.arange(sc[k]) for k in range(3)]; GC = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    # the generator made its limbs hollow, with an inner wall: air that no way leads to from outside counts as flesh
    lab = label(raw_(GC).reshape(sc) > 0)[0]; hollow = (lab > 0) & (lab != np.bincount(lab[lab > 0]).argmax()); hollow = binary_dilation(hollow, iterations=1)
    def total(G):
        d = raw_(G); j = np.clip(np.round((G - lo) / H).astype(int), 0, np.array(sc) - 1); d = np.where((d > 0) & hollow[tuple(j.T)], -d, d)
        for p, n in cut: e = (G - p) @ n; d = -smin(-d, -e, ck)
        dig = np.full(len(G), 9.0); al = np.zeros(len(G)); claw = np.full(len(G), 9.0)
        for pts, rad, cp, cr in digits: e, a = chain(G, pts, rad); k = chain(G, cp, cr, .0003)[0]; al = np.where(e < dig, a, al); dig = smin(dig, e, web * np.clip(1 - al * 1.9, .02, 1)); claw = np.minimum(claw, k)
        return smin(smin(d, dig, melt), claw, .0006), d, dig, claw, al
    coarse = total(GC)[0].reshape(sc); sh = 4 * (sc - 1); ij = [np.minimum(np.arange(k) / 4, c - 1.001) for k, c in zip(sh, sc)]
    V = coarse
    for k in range(3): i0 = ij[k].astype(int); w = (ij[k] - i0).reshape([-1 if j == k else 1 for j in range(3)]); V = np.take(V, i0, k) * (1 - w) + np.take(V, i0 + 1, k) * w
    act = np.argwhere(np.abs(V) < 3.2 * h); V[tuple(act.T)] = total(lo + act * h)[0]; v, f = mesh(V, V.shape, lo, h); v = smooth(v, f, 2); _, d, dig, claw, a = total(v); isd = ss(d - dig, -.002, .004); isc = ss(dig - claw, -.0002, .0006) * (a > .85); n = normals(v, f)
    # colour: the generated skin's own where it still is, then pale swollen fingers going livid and black towards the tips
    dd, i = T.query(v, k=24, workers=-1); g = np.exp(-(dd / .0025) ** 2) + 1e-9; own = (SC[i] * g[..., None]).sum(1) / g.sum(1, keepdims=True); base = np.median(own[isd < .1], 0) if (isd < .1).any() else np.array([110, 118, 128.]); L = base.mean(); tone = lambda C, c, k: C * (1 - k[:, None]) + k[:, None] * np.asarray(c, float)
    L = max(L, 108.0); C = np.tile(base * .35 + .65 * L * np.array([.92, 1.0, 1.14]), (len(v), 1)); C = tone(C, L * np.array([.80, .80, 1.14]), .8 * ss(a, .15, .60)); C = tone(C, L * np.array([.60, .52, .82]), .8 * ss(a, .62, .92)); C = tone(C, L * np.array([.32, .28, .34]), .85 * ss(a, .90, 1.0)); keep = (1 - isd) * np.exp(-(dd[:, 0] / .004) ** 2); C = C * (1 - keep[:, None]) + own * keep[:, None]
    m1, m2, m3 = noise(v, 90, 11, 3), noise(v, 38, 12, 3), noise(v, 420, 13, 2); C = C * (1 + .16 * m1 + .08 * m3)[:, None]; C = tone(C, L * np.array([.60, .72, .62]), .45 * ss(m2, .15, .7) * isd); C = tone(C, L * np.array([.55, .42, .55]), .45 * ss(-m2, .2, .7) * isd)
    joints = np.zeros(len(v))
    for pts, rad, cp, cr in digits:
        for j in range(1, len(pts) - 1):
            if j in JOINT: joints = np.maximum(joints, np.exp(-(np.linalg.norm(v - pts[j], axis=1) / (rad[j] * 1.45)) ** 2))
    wr = noise(np.c_[v @ np.eye(3)] , 300, 14, 2); C = tone(C, L * np.array([.55, .50, .92]), .55 * joints * ss(n[:, 2], -.2, .5)); C = tone(C, (24, 21, 22), isc); C = tone(C, (60, 66, 78), .5 * isc * ss(claw - dig, -.002, 0))
    v = v + n * (.00022 * wr * (1 - isc) * (.4 + joints) - .00020 * np.abs(noise(v, 170, 15, 2)) * (1 - isc))[:, None]; R = .62 + .10 * m1 - .22 * ss(a, .5, .9) * isd - .25 * isc; out[name + '_P'], out[name + '_F'], out[name + '_C'], out[name + '_R'] = v, f[:, ::-1], C.clip(3, 240), R.clip(.12, 1); print(name, len(v), 'verts', len(f), 'tris', v.min(0).round(3), v.max(0).round(3))
def digit(K, d0, up, length, r, pitch, start=.012, claw=.017, share=(.40, .33, .27), tipr=.55):
    """Points and radii of a finger from its knuckle K: three bones, knobs at the joints, thin between them, a hooked claw."""
    lat = np.cross(d0, up); pts, rad = [K - rot(d0, lat, pitch[0] * .4) * start], [r * 1.0]; p = K; pts.append(p); rad.append(r * 1.10); f = [1.0, .80, .66, tipr]
    for i, s in enumerate(share):
        v = rot(d0, lat, pitch[i]); a = p + v * length * s * .5; p = p + v * length * s; pts += [a, p]; rad += [r * (f[i] * .5 + f[i + 1] * .5) * .80, r * f[i + 1] * (1.13 if i < 2 else .95)]
    cp = [p - v * r * .5]; cr = [r * tipr * .86]; q = cp[0]; g = pitch[2]
    for i in range(4): g -= 9; q = q + rot(d0, lat, g) * claw * (.34, .30, .25, .18)[i]; cp.append(q); cr.append(r * tipr * (.80, .62, .38, .08)[i])
    return np.array(pts), np.array(rad), np.array(cp), np.array(cr)
JOINT = (1, 3, 5)
up = np.array([0, 0, 1.0])
def section(sel, axis, at, w=.0022): i = sel & (np.abs(P @ axis - at) < w); return P[i]
for s, sg in (('l', 1), ('r', -1)):
    side = P[:, 0] * sg > 0; far = side & (P[:, 0] * sg > .33); X = np.array([sg, 0, 0.0])
    W = section(far, X, .384).mean(0); q = section(far, X, .434); q = q[q[:, 1] > .128]; z0 = q[:, 2].max(); q = q[q[:, 2] > z0 - .034]; M = np.array([sg * .434, (q[:, 1].min() + q[:, 1].max()) / 2, (np.percentile(q[:, 2], 5) + np.percentile(q[:, 2], 95)) / 2]); d0 = unit(M - W); y0, y1 = q[:, 1].min(), q[:, 1].max(); lat = unit(np.cross(d0, up)) * sg * 1.0; lat = lat if lat[1] > 0 else -lat; n = unit(np.cross(d0, lat)); n = n if n[2] > 0 else -n; print(s, 'wrist', W.round(3), 'knuckles', M.round(3), 'width', y0.round(3), y1.round(3)); wd = y1 - y0; digs = []
    for fr, ang, ln, r, bk in ((.13, -15, .072, .0056, .002), (.38, -4, .081, .0057, 0), (.63, 8, .076, .0054, -.002), (.87, 21, .061, .0048, -.006)):
        y = y0 + fr * wd; c = q[np.abs(q[:, 1] - y) < .0045]; zc = (c[:, 2].min() + c[:, 2].max()) / 2 if len(c) else M[2]; K = np.array([sg * (.434 + bk), y, zc + .0015]); v = rot(d0, n, ang * (1 if np.cross(n, d0) @ lat > 0 else -1)); digs.append(digit(K, v, n, ln, r, (9 + 3 * rng.random(), -13 - 5 * rng.random(), -30 - 8 * rng.random())))
    t = P[far & (np.abs(P[:, 1] - .124) < .0022) & (np.abs(P[:, 0] * sg - .393) < .024) & (P[:, 2] < W[2] + .02)]; K = t.mean(0); v = unit(np.array([sg * .62, -.76, -.10])); digs.append(digit(K, v, n, .050, .0060, (0, -14, -30), .010, .015, (.42, .33, .25))); print('  thumb', K.round(3), len(t))
    cut = [(np.array([sg * .440, M[1], 0]), unit(np.array([sg, -.10, 0]))), (np.array([K[0], .121, 0]), np.array([0, -1.0, 0]))]
    lo = np.array([min(sg * .366, sg * .535), .060, .040]); hi = np.array([max(sg * .366, sg * .535), .245, .180]); extremity('hand_' + s, fc[:, 0] * sg > .355, lo, hi, cut, digs, .004)
    # the foot: heel, axis, five toes from a line across the ball
    ft = side & (P[:, 2] < -.330); Q = P[ft]; heel = Q[np.argsort(-Q[:, 1])[:60]].mean(0); a = unit(np.array([sg * .41, -.91, 0])); b = np.array([sg * .91, .41, 0]); f0 = Q[:, 2].min(); S_ = (Q - heel) @ a; c = Q[(np.abs(S_ - .098) < .0025) & (Q[:, 2] < f0 + .05)]; t = (c - heel) @ b; t0, t1 = t.min(), t.max(); print(s, 'heel', heel.round(3), 'ball', round(t0, 3), round(t1, 3), 'floor', f0.round(3)); digs = []
    for fr, ang, ln, r in ((.13, -4, .043, .0068), (.36, 3, .049, .0050), (.55, 8, .046, .0047), (.73, 14, .041, .0045), (.89, 22, .035, .0043)):
        K = heel + a * (.094 - .010 * fr) + b * (t0 + fr * (t1 - t0)); K[2] = f0 + .0105 - .002 * fr; v = rot(a, up, -ang * sg * -1); digs.append(digit(K, v, up, ln, r, (16, -14, -22), .014, .014, (.42, .32, .26), .60))
    p0 = heel + a * .101; p0[2] = f0 + .012; cut = [(p0, unit(a - .16 * b + .95 * up))]; lo = np.r_[Q[:, :2].min(0) - .055, f0 - .006]; hi = np.r_[Q[:, :2].max(0) + .055, -.318]; extremity('foot_' + s, (fc[:, 0] * sg > 0) & (fc[:, 2] < -.300), lo, hi, cut, digs, .0045, .009, .010)
np.savez(sys.argv[3], **out)
