# The Shroud's added pieces, as plain lists: teeth, gums, throat, tongue, eyes and hair ribbons, with their uv (in the painted strip) and bone weights.
# Everything in metres on the standing body (faces -Y, left +X). Used by assemble.py for the near and the far mesh.
import math, random, os, sys
from mathutils import Vector, Quaternion, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from strip_paint import TILES, SW, SH
STRIP = SH / SW   # share of the square atlas


def uv(tile, u, v):
    """u 0..1 left to right, v 0..1 top to bottom inside a tile -> atlas uv (v up, strip at the bottom)."""
    x0, y0, x1, y1 = TILES[tile]; m = 2.5; x = x0 + m + (x1 - x0 - 2 * m) * min(1, max(0, u)); y = y0 + m + (y1 - y0 - 2 * m) * min(1, max(0, v)); return (x / SW, (SH - y) / SW)


class Bag:
    def __init__(s): s.v = []; s.f = []; s.t = []; s.w = []; s.tag = []
    def add(s, pts, faces, uvs, weights, tag):
        """uvs: one per point; weights: a dict per point."""
        k = len(s.v); s.v += [tuple(p) for p in pts]; s.w += weights; s.f += [tuple(i + k for i in f) for f in faces]; s.t += [tuple(uvs[i] for i in f) for f in faces]; s.tag += [tag] * len(faces)
    def tris(s): return sum(len(f) - 2 for f in s.f)


def tooth(bag, base, axis, front, length, width, thick, bone, tile, sides=5, bend=.18, rng=random, rings=3, blunt=.6):
    """A root buried in the gum, a bulge, a worn point; axis: which way it grows, front: which way it faces."""
    axis = axis.normalized(); front = (front - axis * front.dot(axis)).normalized(); side = axis.cross(front); P = []; U = []; F = []; prof = {3: [(-.03, .86), (.45, 1.0), (.72 + .22 * blunt, .55 + .30 * blunt)], 2: [(-.06, 1.0), (.62 + .25 * blunt, .80)]}[rings]
    for h, r in prof:
        c = base + axis * length * h - front * length * bend * h * h
        for i in range(sides): a = 2 * math.pi * (i + .5) / sides; P.append(c + side * math.cos(a) * width * .5 * r + front * math.sin(a) * thick * .5 * r); U.append(uv(tile, .5 + .48 * math.cos(a) * (1 if math.sin(a) > -.2 else .8), max(0, h) * .95))
    n = len(prof); P.append(base + axis * length - front * length * bend + side * width * rng.uniform(-.12, .12)); U.append(uv(tile, .5, 1))
    for r in range(n - 1):
        for i in range(sides): j = (i + 1) % sides; a, b, c, d = r * sides + i, r * sides + j, (r + 1) * sides + j, (r + 1) * sides + i; F += [(a, b, c), (a, c, d)]
    for i in range(sides): F.append(((n - 1) * sides + i, (n - 1) * sides + (i + 1) % sides, n * sides))
    if axis.cross(front).dot(side) * 1 > 0: F = [f[::-1] for f in F] if ((P[1] - P[0]).cross(P[sides] - P[0])).dot(P[0] - (base + axis * length * prof[0][0])) < 0 else F
    bag.add(P, F, U, [{bone: 1.0}] * len(P), 'tooth')


def grid(bag, rows, uvs, wts, tag, flip=False, close=False):
    """A sheet out of rows of points."""
    n = len(rows[0]); P = [p for r in rows for p in r]; F = []
    for i in range(len(rows) - 1):
        for j in range(n if close else n - 1): k = (j + 1) % n; q = (i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j); F.append(q[::-1] if flip else q)
    bag.add(P, F, [u for r in uvs for u in r], [w for r in wts for w in r], tag)


def ball(bag, c, r, tile, bone, look=Vector((0, -1, 0)), seg=12, rings=5, arc=1.35):
    """The seen cap of an eyeball, its picture laid on from the front."""
    q = look.normalized().to_track_quat('Z', 'Y'); P = [c + q @ Vector((0, 0, r))]; U = [uv(tile, .5, .5)]; F = []
    for i in range(1, rings + 1):
        a = arc * i / rings
        for j in range(seg):
            b = 2 * math.pi * j / seg; d = q @ Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))); P.append(c + d * r); k = .5 * min(1, a / 1.25); U.append(uv(tile, .5 + k * d.x / max(1e-6, math.hypot(d.x, d.z)), .5 - k * d.z / max(1e-6, math.hypot(d.x, d.z))))
    for j in range(seg): F.append((0, 1 + j, 1 + (j + 1) % seg))
    for i in range(rings - 1):
        for j in range(seg): a, b = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg; F += [(a, a + seg, b + seg), (a, b + seg, b)]
    if (P[2] - P[0]).cross(P[1] - P[0]).dot(look) > 0: F = [f if ((P[f[1]] - P[f[0]]).cross(P[f[2]] - P[f[0]])).dot(P[f[0]] - c) > 0 else f[::-1] for f in F]
    bag.add(P, F, U, [{bone: 1.0}] * len(P), 'eye')


def grow(bvh, p, n, length, steps, off, wild, seed, pull=.35, drift=Vector((0, 0, 0)), fall=.30, slack=.0, d0=None):
    """A strand's path: along the surface it starts on, then hanging free, never inside the body (Blender BVH). Returns points and the way each faces."""
    d = Vector((0, 0, -1)); d = (d - n * d.dot(n)).normalized() if abs(n.z) < .98 else Vector((n.x, n.y, -.2)).normalized(); d = (d0 - n * d0.dot(n)).normalized() if d0 else d; st = length / steps; out = [(p + n * off, n.copy())]; p = p + n * off; last = n.copy()
    for i in range(steps):
        d = (d + Vector((0, 0, -fall)) + (drift(p) if callable(drift) else drift) + noise.noise_vector(p * 9 + Vector((seed, 0, 0))) * wild).normalized(); q = p + d * st; c, nm, _, dist = bvh.find_nearest(q, .25)
        if c is not None:
            h = (q - c).dot(nm); o = off + slack * i / steps
            if dist < .05 and h < o: q = c + nm * o; d = (q - p).normalized()
            last = (last * .5 + (nm if dist < .06 else Vector((q.x, q.y, 0)).normalized()) * .5).normalized()
        out.append((q.copy(), last.copy())); p = q
    return out


def ribbon(bag, path, width, tile, weight, crease=.25, ends=(.75, .06), tag='hair', two=True, u0=0., u1=1.):
    """A flat clump of hair along a path of (point, facing): creased down the middle, narrowing to a point."""
    n = len(path); rows = []; uvs = []; wts = []; prev = None
    for i, (p, f) in enumerate(path):
        t = (path[min(n - 1, i + 1)][0] - path[max(0, i - 1)][0]).normalized(); s = t.cross(f); s = s.normalized() if s.length > 1e-4 else prev
        if prev is not None: s = (s + prev * .8).normalized() if s.dot(prev) > 0 else (prev * .8 - s).normalized()
        prev = s; u = i / (n - 1); w = width * .5 * (ends[0] + (1 - ends[0]) * min(1, u * 4)) * (1 - ease(u, .45, 1) * (1 - ends[1])); up = s.cross(t); up = up if up.dot(f) > 0 else -up
        rows.append([p - s * w, p + up * w * crease * 2, p + s * w] if two else [p - s * w, p + s * w]); uvs.append([uv(tile, u0 + (u1 - u0) * x, u) for x in ((0, .5, 1) if two else (0, 1))]); wts.append([weight(p)] * (3 if two else 2))
    a, b, c = rows[0][0], rows[0][1], rows[1][0]; grid(bag, rows, uvs, wts, tag, flip=(b - a).cross(c - a).dot(path[0][1]) < 0)


def ease(x, a=0, b=1): k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k)
