# python3 paint.py <name> mapsdir in.png out.png turn.json : dirt, bruises and blood laid on the texture by place on the body (<name>_paint.py says where).
import sys, os, json, math, importlib.util, numpy as np, cv2
from scipy.ndimage import map_coordinates
name, o, src, out, T = sys.argv[1:6]; T = json.load(open(T)); P = np.load(o + '/POSITION.npy', mmap_mode='r'); B = cv2.imread(src)[..., :3]; ok = np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6; ys, xs = np.where(ok); p = np.asarray(P[ys, xs, :3]).astype(np.float32)
def R(ax, d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array({'X': [[1, 0, 0], [0, c, -s], [0, s, c]], 'Y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'Z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
M = (R('Y', T.get('roll', 0)) @ R('X', T.get('pitch', 0)) @ R('Z', T['yaw'])).T.astype(np.float32); q = p @ M; lo, hi = q.min(0), q.max(0); q = (q - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]).astype(np.float32) * T['scale']
n = np.asarray(np.load(o + '/NORMAL.npy', mmap_mode='r')[ys, xs, :3]).astype(np.float32); n = n * 2 - 1 if n.min() >= 0 else n; n = n @ M; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
def noise(size, seed=0, octaves=3, stretch=(1, 1, 1)):
    """Soft 0..1 noise, features about `size` metres; stretch > 1 draws them out along that axis (drips: z)."""
    s = 0; w = 0
    for k in range(octaves):
        g = np.random.default_rng(seed * 17 + k).random((32, 32, 32)).astype(np.float32); c = (q / (np.float32(stretch) * size / 2**k) + 7.3 * k).T; s = s + map_coordinates(g, c, order=1, mode='grid-wrap') * .6**k; w += .6**k
    s /= w; a, b = np.percentile(s[::50], [2, 98]); return np.clip((s - a) / (b - a), 0, 1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
sp = importlib.util.spec_from_file_location('c', os.path.join(os.path.dirname(os.path.abspath(__file__)), name + '_paint.py')); C = importlib.util.module_from_spec(sp); sp.loader.exec_module(C)
rgb = B[ys, xs][:, ::-1].astype(np.float32) / 255; rgb = C.paint(rgb, q, n, noise, smooth); B[ys, xs] = (np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)[:, ::-1]; cv2.imwrite(out, B)
