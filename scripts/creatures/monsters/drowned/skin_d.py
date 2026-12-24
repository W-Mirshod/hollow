# skin_d.py : what the picture cannot show of the Drowned, and it is what the player sees most: it crawls, so its back is up. Called by proj_d.py with every
# texel's place p and normal n (raw units, 1 = 2.56 m), the generator's own colour bt, the colour-matched one m and the picture's weight wt.
# Returns the colour for unseen texels, the picture's weight, roughness 0..255 and a height map 0..255 (fine wrinkles, veins, strands) for the relief.
import os, numpy as np, cv2
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
def noise(p, f, seed, octaves=3):
    """Smooth noise about 0 (-1..1) at points p [n,3], f waves a unit (a number or one for each axis)."""
    r = np.random.default_rng(seed); G = r.uniform(-1, 1, (64, 64, 64)).astype(np.float32); o = np.zeros(len(p), np.float32); a = 1; s = 0; f = np.asarray(f, np.float32) * np.ones(3, np.float32)
    for k in range(octaves):
        for i in range(0, len(p), 2**21): o[i : i + 2**21] += a * map_coordinates(G, ((p[i : i + 2**21] * f * 2**k + 17.3 * k) % 63).T, order=1)
        s += a; a *= .5
    return o / s * 1.6
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def veins(p, f, seed, width):
    """A branching net: where warped noise crosses zero. 1 on the vein, 0 a width away (width in units)."""
    w = np.stack([noise(p, f * 1.7, seed + k, 2) for k in range(3)], -1) * (.35 / f); q = p + w; a = noise(q, f, seed + 7, 1); e = .25 / f; g = np.sqrt(sum(((noise(q + np.eye(3)[k] * e, f, seed + 7, 1) - a) / e) ** 2 for k in range(3))) + f * .25; return np.clip(1 - np.abs(a) / g / width, 0, 1)
def grid(p, cell):
    k = np.floor(p / cell).astype(np.int64); k -= k.min(0); key = (k[:, 0] * 100003 + k[:, 1]) * 100003 + k[:, 2]; u, inv = np.unique(key, return_inverse=True); return inv, len(u)
def mean(v, inv, n, w=None):
    w = np.ones(len(inv)) if w is None else w; s = np.bincount(inv, w, n); v = v.reshape(len(inv), -1); return np.stack([np.bincount(inv, w * v[:, k], n) for k in range(v.shape[1])], 1) / np.maximum(s, 1e-9)[:, None], s
def near(q, val, p, k=6):
    """Values known at places q (cell means) read at every point p, without the cells showing."""
    out = np.empty((len(p), val.shape[1]), np.float32); T = cKDTree(q)
    for i in range(0, len(p), 2**21): d, j = T.query(p[i : i + 2**21], k=k, workers=-1); g = 1 / (d + 2e-4) ** 2; g *= np.clip(1.02 - d / d[:, -1:], 0, 1); out[i : i + 2**21] = (val[j] * g[..., None]).sum(1) / g.sum(1, keepdims=True)
    return out
def regions(o, p, bt, mr):
    """0 skin 1 hair 2 cloth, by the generator's own colour and roughness, voted over a few millimetres."""
    x, y, z = p.T; L = bt.astype(np.float32).mean(1); hair = ((L < 62) & (mr[:, 0] > 165) | (L < 30) | (bt[:, 0].astype(int) >= bt[:, 2].astype(int) - 1) & (L < 125) & (z < .295) & (z > .225) & (np.hypot(x, y - .03) > .028)) & (z > .215) & ~((y < -.005) & (np.abs(x - .002) < .030) & (z < .335)) & (np.hypot(x, y - .05) < .12)
    ax = np.abs(x); waist = np.where(y > .05, .018 + .026 * ss(ax, .01, .08), -.021 + .060 * ss(ax, .02, .09)); hem = np.interp(y, [-.02, .04, .07, .10], [-.014, -.045, -.060, -.070]); hem = np.where((ax < .056) & (y > .062) | (ax < .027), -.12, hem); hem = np.where((x < -.012) & (x > -.062) & (y < .012), -.088, hem)
    cl = (L < 100) & (z < waist) & (z > hem) & (ax < .125)
    inv, n = grid(p, .003); c, s = mean(p, inv, n); f = mean(np.stack([hair, cl], 1).astype(float), inv, n)[0]; T = cKDTree(c); d, i = T.query(c, k=48, workers=-1); w = np.exp(-(d / .0065) ** 2) * s[i]; f = (f[i] * w[..., None]).sum(1) / w.sum(1, keepdims=True); return np.where(f[inv, 0] > .5, 1, np.where(f[inv, 1] > .52, 2, 0)), f[inv]
def spread(c, inv, n, w, val, q, sig, k=40):
    """Values known on some cells (weight w) carried to every cell: weighted mean of the near ones and the distance to the nearest."""
    v, s = mean(val, inv, n, w); have = s > .5; T = cKDTree(c[have]); d, i = T.query(q, k=k, workers=-1); g = np.exp(-((d - d[:, :1] * .7) / sig) ** 2) * np.minimum(s[have][i], 20) + 1e-12; return (v[have][i] * g[..., None]).sum(1) / g.sum(1, keepdims=True), d[:, 0]
def paint(o, p, n, ys, xs, war, m, wt, F0, D, smp, bt, u, v):
    mr = np.load(o + '/mr.npy', mmap_mode='r'); mr = np.asarray(mr[ys, xs]); reg, f = regions(o, p, bt, mr); skin, hair, cloth = (reg == k for k in range(3)); x, y, z = p.T; w = wt[:, 0]; m = m.astype(np.float32); N = len(p); H = np.zeros(N, np.float32)
    c = smp(war, u, v).astype(np.float32); arm = ss(np.abs(x), .10, .15) * (z > .03); leg = ss(-z, .07, .13); limb = np.maximum(arm, leg) * skin * (1 - .25 * ss(np.abs(noise(p, 30, 3, 2)), .2, .6))
    m = m * (1 - .8 * limb[:, None]) + .8 * limb[:, None] * c * .97   # the far side of a limb wears its near side
    inv, k = grid(p, .004); cc = mean(p, inv, k)[0]
    for g in (skin, hair, cloth):   # each kind of surface takes the picture's tone from the nearest place the picture shows
        i = np.where(g)[0]; ii, kk = grid(p[i], .004); q = mean(p[i], ii, kk)[0]; dif, dist = spread(q, ii, kk, w[i], c[i] - m[i], q, .020); m[i] += near(q, dif * np.exp(-(dist / .11) ** 2)[:, None], p[i])
        ii, kk = grid(p[i], .0015); q = mean(p[i], ii, kk)[0]; col, dist = spread(q, ii, kk, w[i], c[i], q, .0025, 24); a = 1 - ss(dist, .0025, .0075); t = near(q, np.c_[col, a], p[i]); a = t[:, 3:]; m[i] = m[i] * (1 - a) + a * t[:, :3]   # no pale seams beside what it shows
    # how much each place stands out of its surroundings: ridges pale and rubbed, hollows dark
    ii, kk = grid(p, .0022); q = mean(p, ii, kk)[0]; nn = mean(n, ii, kk)[0]; T = cKDTree(q); rel = 0
    for sig, amp in ((.0045, 1.0), (.011, .8)): d, j = T.query(q, k=60 if sig < .006 else 160, workers=-1); g = np.exp(-(d / sig) ** 2) * ((nn[j] * nn[:, None]).sum(-1) > -.1); s = (q[j] * g[..., None]).sum(1) / g.sum(1, keepdims=True); rel = rel + amp * ((q - s) * nn).sum(1) / sig
    rel = np.clip(near(q, rel[:, None], p)[:, 0] * 4, -1, 1); un = 1 - w; i = np.where(skin)[0]; q = p[i]; a = un[i] * .9 + .1; ex = lambda t: t[:, None].astype(np.float32); C = m[i]
    def tone(C, col, k): return C * (1 - ex(k)) + ex(k) * np.asarray(col, np.float32)
    L = C.mean(1, keepdims=True); C = L + (C - L) * 1.18   # the generator's greys get the picture's colour
    g1 = noise(q, 13, 61, 3); g2 = noise(q, 17, 62, 3); g3 = noise(q, 34, 63, 4); C = C * (1 + ex(.17 * g3 * a)); C = tone(C, L[:, 0:1] * np.array([.72, 1.05, 1.02]), .55 * ss(g1, .05, .6) * a); C = tone(C, L[:, 0:1] * np.array([.66, .50, .62]), .62 * ss(g2, .05, .7) * a); C = tone(C, L[:, 0:1] * np.array([.62, .58, .50]), .6 * ss(-g2 + .4 * g3, .35, .9) * a)
    r = rel[i]; C = C * (1 + ex((.22 * np.clip(r, 0, 1) - .42 * np.clip(-r, 0, 1)) * a)); C = tone(C, (95, 100, 165), .30 * ss(r, .25, .9) * a * ss(g3, -.3, .5))
    # marbling: the veins of a body long dead, a wide net and a fine one
    v1 = veins(q, 15, 70, .0030) * ss(noise(q, 8, 74, 2), -.35, .25); v2 = veins(q, 34, 80, .0014) * ss(noise(q, 11, 84, 2), -.1, .45); C = tone(C, (70, 58, 44), .62 * v1 ** .8 * a); C = tone(C, (78, 60, 58), .5 * v2 * a); H[i] += (.22 * v1 + .12 * v2) * a
    # skin come away in sheets: raw flesh in ragged fields with a pale lifted rim. On the back, the shoulders and the backs of the thighs
    where = np.maximum(ss(y[i], .085, .13) * (z[i] > .02), .8 * np.maximum(arm, leg)[i]) * a * (1 - ss(-z[i], .22, .33)) * (1 - ss(np.abs(x[i]), .29, .385)); fld = noise(q, (15, 15, 11), 91, 4) - .30 - .9 * (1 - where); raw = ss(fld, 0, .03); rim = np.exp(-((fld + .012) / .016) ** 2); fib = noise(np.stack([q[:, 0], q[:, 1], q[:, 2] * .3], -1), 190, 92, 2)
    C = tone(C, (62, 54, 104), .80 * raw); C = C * (1 + ex(.28 * fib * raw)); C = tone(C, (150, 165, 172), .55 * rim); H[i] += -.45 * raw + .35 * rim + .10 * fib * raw
    # sores on the unseen side like those the picture has on the belly
    rg = np.random.default_rng(5); cand = np.where((un[i] > .8) & (z[i] > -.30) & (np.abs(x[i]) < .36))[0]; S = q[rg.choice(cand, 34, False)]; R = rg.uniform(.0022, .0058, 34); d, j = cKDTree(S).query(q, workers=-1); t = d / R[j] * (1 + .35 * noise(q, 150, 95, 2)); C = tone(C, (92, 62, 98), .7 * np.exp(-(t / 1.9) ** 2)); C = tone(C, (22, 14, 48), .92 * (1 - ss(t, .55, .95))); H[i] += .3 * np.exp(-((t - 1.15) / .35) ** 2) - .7 * (1 - ss(t, .4, .95))
    pore = noise(q, 420, 96, 2); wr = noise(np.stack([q[:, 0], q[:, 1], q[:, 2]], -1), (90, 90, 260), 97, 2); H[i] += .05 * pore + .10 * wr * a; m[i] = C
    # hair: wet strands, black with a cold shine
    i = np.where(hair)[0]; q = p[i]; sway = noise(q, 26, 101, 2) * .006; s1 = noise(np.stack([q[:, 0] + sway, q[:, 1] + sway, q[:, 2] * .045], -1), 560, 102, 2); s2 = noise(np.stack([q[:, 0] + sway, q[:, 1], q[:, 2] * .06], -1), 210, 103, 2); k = np.clip(.5 + .55 * s1 + .35 * s2, 0, 1.4); hc = np.stack([17 + 24 * k ** 2, 15 + 21 * k ** 2, 13 + 19 * k ** 2], -1); m[i] = hc; H[i] += .55 * s1 + .35 * s2; w[i] = w[i] * .55
    # the rag: silt, drag marks, the darker hem that never dries
    i = np.where(cloth)[0]; q = p[i]; np.save(o + '/cloth.npy', q[::23]); np.savez(o + '/labels.npz', P=p[::40].astype(np.float32), R=reg[::40].astype(np.int8)); g = noise(q, 40, 111, 4); th = noise(q, (520, 520, 520), 112, 1); dm = m[i] * ex(1 + .28 * g + .12 * th) * .82; dm = dm * (1 - ex(.4 * ss(noise(q, 16, 113, 3), .1, .6))) + ex(.4 * ss(noise(q, 16, 113, 3), .1, .6)) * np.array([48, 62, 60.]); m[i] = dm; H[i] += .20 * th + .15 * g
    # the mouth: nothing in there but the dark; the eyes: boiled white
    mo = skin & (np.abs(x - .003) < .0235) & (y > -.0475) & (y < .004) & (z > .258) & (z < .314) & (w < .75); k = ss(y, -.0475, -.030)[mo][:, None]; m[mo] = m[mo] * (1 - k) * .8 + k * np.array([14, 9, 26.]); fw = c.copy(); eye = np.zeros(N, bool)
    for ex_, ez in ((-.0198, .3350), (.0158, .3355)):
        d2 = np.hypot(x - ex_, z - ez); e = skin & (d2 < .0105) & (y < .0); lum = c.mean(1); k = (1 - ss(d2, .0052, .0088)) * ss(lum, 95, 150) * e; eye |= k > .4; tgt = np.clip(lum[:, None] * 1.12 + 22, 0, 243) * np.array([.985, 1.0, .985]); iris = np.exp(-(d2 / .0030) ** 2)[:, None] * .20; tgt = tgt * (1 - iris * np.array([.6, .75, 1.0])); fw = np.where(k[:, None] > 0, fw * (1 - .8 * k[:, None]) + .8 * k[:, None] * tgt, fw)
    e_ = np.abs(x - .0007) / .0165; gz = .3108 - .0120 * e_ ** 2.2; gum = skin * (y < -.043) * ss(z, .2965, .299) * (1 - ss(z - gz, -.0012, .0022)) * (e_ < 1.05) * (1 - ss(e_, .9, 1.05)); g_ = (.82 * gum)[:, None]; fw = fw * (1 - g_) + g_ * np.array([44, 30, 74.]) * (1 + .35 * noise(p, 300, 131, 2))[:, None]; m = m * (1 - g_) + g_ * np.array([38, 26, 64.])   # the painted teeth make room for the modelled ones
    ch = (fw - c); m = np.where(eye[:, None], np.maximum(m, fw), m).clip(0, 255).astype(np.float32); np.save(o + '/eyefix.npy', np.concatenate([np.where(np.abs(ch).sum(1) > 0)[0][:, None], ], 1)); C = c * w[:, None] + ch * w[:, None] + m * (1 - w[:, None])
    # how wet: skin slick in patches, raw flesh and sores wetter, cloth dull, eyes like glass (the game multiplies this by .45)
    ro = .80 + .10 * noise(p, 60, 121, 2) - .22 * ss(noise(p, 20, 122, 3), .0, .5); j = np.where(skin)[0]; ro[j] -= .30 * raw + .25 * np.exp(-(t / 1.0) ** 2) ; ro[hair] = .62 - .20 * np.clip(H[hair], -.5, 1); ro[cloth] = 1.0; ro[eye] = .22; ro[mo] = .45; print('regions', [int((reg == k).sum()) for k in range(3)], 'eyes', int(eye.sum()), 'raw', round(float(raw.mean()), 3))
    return C, w[:, None] * 0, (ro.clip(.05, 1) * 255).astype(np.uint8), (H.clip(-1, 1) * 110 + 128).astype(np.uint8), w
if __name__ == '__main__':
    import sys; o = sys.argv[1]; P = np.load(o + '/POSITION.npy', mmap_mode='r'); ok = np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6; ys, xs = np.where(ok); p = np.asarray(P[ys, xs, :3]); B = cv2.imread(o + '/base.png'); mr = np.load(o + '/mr.npy')[ys, xs]; r, f = regions(o, p, B[ys, xs], mr); D = B.copy(); D[ys[r == 1], xs[r == 1]] = (255, 60, 60); D[ys[r == 2], xs[r == 2]] = (60, 60, 255); cv2.imwrite(o + '/dbg.png', D)
