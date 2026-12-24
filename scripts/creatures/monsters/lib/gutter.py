# Clean borders for baked textures. Blender 4.5 gives every texel of a bake alpha 1, also the empty ones, so that filling
# by alpha does nothing: texels half off a chart keep the black behind them and show as thin black lines along the seams.
# Here the charts are drawn again from the UVs, their outermost texels thrown away, and the rest grown outwards.
import numpy as np


def cover(uv, T):
    """uv: triangles x 3 x 2, 0..1 -> T x T mask of the texels whose middle a triangle covers"""
    m = np.zeros((T, T), bool)
    for t in np.asarray(uv, np.float64) * T - .5:
        a, b = np.floor(t.min(0)).astype(int), np.ceil(t.max(0)).astype(int); a = np.maximum(a, 0); b = np.minimum(b, T - 1)
        if (b < a).any(): continue
        x, y = np.meshgrid(np.arange(a[0], b[0] + 1), np.arange(a[1], b[1] + 1)); (ax, ay), (bx, by), (cx, cy) = t
        d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if abs(d) < 1e-12: continue
        u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d; v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d; m[a[1]:b[1] + 1, a[0]:b[0] + 1] |= (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return m


def clean(a, mask, empty, grow=24):
    """a: T x T x 4, changed in place. Texels the rays missed (pure black) are filled from around them too."""
    hit = mask & (a[..., :3].sum(-1) > 1e-5); v = hit.copy()
    for ax in (0, 1):
        for d in (1, -1): v &= np.roll(mask, d, ax)
    for k in range(grow):
        s = np.zeros_like(a); w = np.zeros(a.shape[:2] + (1,), a.dtype)
        for ax in (0, 1):
            for d in (1, -1): q = np.roll(v, d, ax)[..., None]; s += np.roll(a, d, ax) * q; w += q
        f = ~v & (w[..., 0] > 0); a[f] = (s / np.maximum(w, 1))[f]; v |= f
        if k == 2: v |= hit   # charts too small to have an inside keep what they have
    a[~v] = empty; a[..., 3] = 1; return a


def paint(uv, val, T):
    """uv: triangles x 3 x 2, val: triangles x 3 x channels -> T x T x channels, blended over each triangle"""
    o = np.zeros((T, T, val.shape[2]), np.float32)
    for t, c in zip(np.asarray(uv, np.float64) * T - .5, val):
        a, b = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0), np.minimum(np.ceil(t.max(0)).astype(int) + 1, T - 1); (ax, ay), (bx, by), (cx, cy) = t; d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
        if (b < a).any() or abs(d) < 1e-12: continue
        x, y = np.meshgrid(np.arange(a[0], b[0] + 1), np.arange(a[1], b[1] + 1)); u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d; v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d
        i = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6); u, v = u[i][:, None], v[i][:, None]; o[y[i], x[i]] = c[0] * (1 - u - v) + c[1] * u + c[2] * v
    return o


def near_colour(P, F, uv, img, Q, k=6):
    """colour of a textured mesh (points, triangles, uv, T x T x 4 image) at the points Q: the mean of the k faces nearest to each"""
    c = np.zeros((len(F), 4)); T = img.shape[0]
    for b in ((.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (1 / 3, 1 / 3, 1 / 3)): p = np.clip((np.einsum('fkd,k->fd', uv, b) * T).astype(int), 0, T - 1); c += img[p[:, 1], p[:, 0]] / 4
    C = P[F].mean(1); o = np.zeros((len(Q), 4))
    for i in range(0, len(Q), 500):
        d = ((Q[i:i + 500, None] - C[None]) ** 2).sum(-1); j = np.argpartition(d, k, 1)[:, :k]; w = 1 / (np.take_along_axis(d, j, 1) + 1e-6); o[i:i + 500] = (c[j] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
    return o
