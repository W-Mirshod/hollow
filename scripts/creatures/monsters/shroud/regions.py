# Where things are on the Shroud's body (metres, faces -Y): how much of the triangles and of the texture each place gets. Read off the real shape.
import json, os, numpy as np
R = json.load(open(os.environ.get('REGIONS', '/root/m/shroud/regions.json')))
step = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
def face(P):
    """0..1: how much a point belongs to the face (front of the head between the hair)."""
    f = R['face']; x, y, z = P.T; return (1 - step(np.abs(x - f.get('cx', 0)), f['half'] * .85, f['half'] * 1.15)) * step(z, f['z0'] - .02, f['z0'] + .01) * (1 - step(z, f['z1'] - .01, f['z1'] + .02)) * (1 - step(y, f['y1'] - .02, f['y1'] + .02))
def hand(P): x, y, z = P.T; h = R['hand']; return step(np.abs(x), h['x'] - .02, h['x'] + .02) * (1 - step(z, h['z'] - .02, h['z'] + .03))
def keep(P):
    """How firmly the simplifier holds on (0 = free to collapse)."""
    x, y, z = P.T; return np.clip(R['keep']['face'] * face(P) + R['keep']['hand'] * hand(P) + R['keep']['chest'] * step(z, R['chest'][0], R['chest'][0] + .05) * (1 - step(z, R['chest'][1], R['chest'][1] + .05)) * (y < R['chest'][2]), 0, 1)
def detail(P, N):
    """Texture pixels a metre, 1 = the body's."""
    x, y, z = P.T; t = R['tex']; w = 1 + (t['face'] - 1) * face(P) + (t['hand'] - 1) * hand(P); w = np.where((face(P) < .1) & (z > R['face']['z0'] - .05), np.minimum(w, t['hair']), w)
    back = step(N[:, 1], .1, .7) * (1 - hand(P)); low = 1 - step(z, R['skirt'] - .3, R['skirt'] + .1); return w * (1 - (1 - t['back']) * back) * (1 - (1 - t['gown']) * low)
def patch(P, N):
    """The face is laid out as one patch, rolled off a cylinder: (which faces, function corner -> metres)."""
    f = R['face']; c = np.array([f.get('cx', 0), f['yc']]); d = P[:, :2] - c; r = np.linalg.norm(d, axis=1) + 1e-9; ok = (face(P) > .5) & ((N[:, :2] * d).sum(1) / r > .12) & (d[:, 1] < 0)
    if f.get('mouth'): m = f['mouth']; ok &= ~((np.abs(P[:, 0] - m['x']) < m['w']) & (np.abs(P[:, 2] - m['z']) < m['h']) & (P[:, 1] > m['y']))
    if f.get('jawline'): j = f['jawline']; ok &= P[:, 2] > j['z'] + (P[:, 1] - j['y']) * j['up']   # the throat under the chin has a patch of its own
    return ok, lambda q: np.stack([np.arctan2(q[..., 0] - c[0], -(q[..., 1] - c[1])) * f['rad'], q[..., 2]], -1)
