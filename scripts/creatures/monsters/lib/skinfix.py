# python3 skinfix.py mapsdir base2.png out.png turn.json "x,y,z,r;..." [v=62] [grey=0] : the generator leaves black plastic-looking flakes on the
# body. Every near-black grey texel outside the given balls (mouth, eye sockets; in the turned body's metres) becomes darkened skin of its neighbours.
import sys, json, math, numpy as np, cv2
from scipy.spatial import cKDTree
o, src, out, T, keep = sys.argv[1:6]; V = float(sys.argv[6]) if len(sys.argv) > 6 else 62; T = json.load(open(T))
P = np.load(o + '/POSITION.npy', mmap_mode='r'); B = cv2.imread(src)[..., :3]; ok = np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6; ys, xs = np.where(ok); p = np.asarray(P[ys, xs, :3]).astype(np.float32); b = B[ys, xs].astype(np.float32)
def R(ax, d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array({'X': [[1, 0, 0], [0, c, -s], [0, s, c]], 'Y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'Z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
q = p @ (R('Y', T.get('roll', 0)) @ R('X', T.get('pitch', 0)) @ R('Z', T['yaw'])).T.astype(np.float32); lo, hi = q.min(0), q.max(0); q = (q - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * T['scale']
v = b.max(1); c = v - b.min(1); red = b[:, 2] - b[:, 0]
soft = cv2.blur((B.max(2) * ok).astype(np.float32), (9, 9)) / np.maximum(cv2.blur(ok.astype(np.float32), (9, 9)), .05); v2 = soft[ys, xs]
dark = (np.minimum(v, v2) < V) & (red < 14 + .1 * v)
for s in keep.split(';'):
    if s: x, y, z, r = map(float, s.split(',')); dark &= np.linalg.norm(q - np.float32([x, y, z]), axis=1) > r
G = float(sys.argv[7]) if len(sys.argv) > 7 else 0; dark |= (c < G) & (v > 40)   # neutral grey: leftovers of the picture's backdrop
m = np.zeros(ok.shape, np.uint8); m[ys[dark], xs[dark]] = 1; m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); m = cv2.dilate(m, np.ones((9, 9), np.uint8)); dk = m[ys, xs] > 0
print('dark share', dark.mean().round(4), 'treated', dk.mean().round(4)); rng = np.random.default_rng(1); g = np.where(~dk & (v > V * 1.25))[0]; g = rng.choice(g, min(len(g), 700000), False)
t = cKDTree(q[g]); i = np.where(dk)[0]; d, j = t.query(q[i], k=24, workers=2); w = 1 / (d + .004); col = (b[g][j] * w[..., None]).sum(1) / w.sum(1, keepdims=True)
f = cv2.blur(m.astype(np.float32), (7, 7))[ys[i], xs[i]][:, None]; lum = np.clip(v[i] / V, 0, 1.2)[:, None]; new = col * (.62 + .2 * lum); B[ys[i], xs[i]] = np.clip(new * f + b[i] * (1 - f) * .5 + new * (1 - f) * .5, 0, 255); cv2.imwrite(out, B); cv2.imwrite(out + '.mask.png', cv2.resize(m * 255, (1024, 1024)))
