# What the generator cannot make well, built by hand: long wet hair, both rows of teeth, trailing torn linen. Places come from pieces.json (metres).
import json, math, os, random
from mathutils import Vector
import parts as Q
from parts import ease
C = json.load(open(os.environ.get('PIECES', '/root/m/shroud/pieces.json')))


def hang(J, s, top, seed=0):
    """Weights of a hanging lock: the head's where it still lies on it, then its side's two hair bones."""
    a, b = J[f'hair_{s}1'][0], J[f'hair_{s}2'][0]; m = J[f'hair_{s}2'][0].z; e = J[f'hair_{s}2'][1].z
    def w(p):
        z = p.z; h = ease(z, a.z - .035, a.z + .045); t = 1 - ease(z, m - .13, m + .13); return {k: v for k, v in (('Head', h), (f'hair_{s}1', (1 - h) * (1 - t)), (f'hair_{s}2', (1 - h) * t)) if v > .004}
    return w


def hair(bag, bvh, J, lv):
    h = C['hair']; seg = (12, 7)[lv]; x0, y0, y1 = h['parting']   # every lock starts on the parting (t: 0 at the forehead, 1 at the crown), leaves it towards az, and lower down is drawn to its own place (ax, ay)
    for n, (t, az, length, width, off, tile, ax, ay, *on) in enumerate(h['locks']):
        if lv and n in h.get('far_skip', []): continue
        a = math.radians(az); d = Vector((math.sin(a), -math.cos(a), 0)); c, nm, _, _ = bvh.ray_cast(Vector((x0 + d.x * h['gap'], y0 + (y1 - y0) * t + d.y * h['gap'], 3)), Vector((0, 0, -1)), 1); s = 'l' if az > 0 else 'r'
        def dr(p): k = 1 - ease(p.z, 2.06, 2.30); return Vector(((ax - p.x) * 4 * k, (ay - p.y) * 4 * k, 0))
        path = Q.grow(bvh, c - nm * .003, nm, length, seg, off, h['wild'], n * 3.1, drift=dr, slack=0 if on else h['slack'], fall=h['fall'], d0=d)
        if not on and any(abs(p.x) < .055 and p.z < 2.2 and p.y < .0 for p, _ in path): print('ACROSS THE THROAT', n, az); continue
        Q.ribbon(bag, path, width * (1.3 if lv else 1), f'hair{tile}', (lambda p: {'Head': 1.}) if on else hang(J, s, c.z), crease=.22, two=width > .032, ends=(.55, .06))


def gown_w(J, z, late=0.):
    """Weights for something hung on the wrapped legs at height z."""
    g = [J[f'gown_0{i}'][0].z for i in range(1, 6)] + [J['gown_05'][1].z]; mid = [(g[i] + g[i + 1]) / 2 for i in range(5)]; z -= late
    if z >= mid[0]: return {'gown_01': 1.}
    for i in range(4):
        if z >= mid[i + 1]: t = (mid[i] - z) / (mid[i] - mid[i + 1]); return {f'gown_0{i + 1}': 1 - t, f'gown_0{i + 2}': t}
    return {'gown_05': 1.}


def rags(bag, bvh, J, lv):
    seg = (9, 5)[lv]
    for n, (az, z0, length, width, tile) in enumerate(C['rags']['strips']):
        random.seed(n * 5 + 3); a = math.radians(az); d = Vector((math.sin(a), -math.cos(a), 0)); cx, cy = C['rags']['axis']; o = Vector((cx, cy, z0)); c, nm, _, _ = bvh.ray_cast(o + d * .6, -d, .8)
        if c is None: continue
        if nm.dot(d) < 0: nm = -nm
        path = Q.grow(bvh, c - nm * .004, nm, length, seg, .007, .35, n * 5.7 + 40, drift=Vector((d.x * -.03, .03, 0)), slack=.02, fall=.6); m = len(path); rows = []; us = []; ws = []; prev = None; tw = random.uniform(-.7, .7); wide = 1.
        for i, (p, f) in enumerate(path):   # torn edges: each side wanders by itself
            t = (path[min(m - 1, i + 1)][0] - path[max(0, i - 1)][0]).normalized(); s = t.cross(f).normalized() if t.cross(f).length > 1e-4 else prev; u = i / (m - 1)
            if prev is not None and s.dot(prev) < 0: s = -s
            prev = s; f2 = s.cross(t); an = tw * u * u; s2 = s * math.cos(an) + f2 * math.sin(an); w = width * .5 * (.75 + .4 * ease(u, 0, .3)) * (1 - .25 * ease(u, .6, 1)); l, r = w * random.uniform(.70, 1.15), w * random.uniform(.70, 1.15)
            if i == m - 1: l *= random.choice((.2, .9)); r *= random.choice((.15, .7))
            rows.append([p - s2 * l, p + f2 * w * .25 * math.sin(u * 5 + n), p + s2 * r]); us.append([Q.uv(f'rag{tile}', u, x) for x in (.5 - .5 * min(1, l / (width * .56)), .5, .5 + .5 * min(1, r / (width * .56)))]); ws.append([gown_w(J, p.z, .10 * u)] * 3)
        x, y, z = rows[0][0], rows[0][1], rows[1][0]; Q.grid(bag, rows, us, ws, 'rag', flip=(y - x).cross(z - x).dot(path[0][1]) < 0)


def teeth(bag, J, lv):
    t = C.get('teeth')
    if not t: return
    for row in ('upper', 'lower'):
        r = t[row]; bone = 'Head' if row == 'upper' else 'jaw'; random.seed(11 if row == 'upper' else 23); pts = r['teeth']   # [x, y, z, length, width] at the gum, facing out from the arch's middle
        m = Vector(r['middle'])
        for n, (x, y, z, ln, wd) in enumerate(pts):
            if lv and n in t.get('far_skip', {}).get(row, []): continue
            k = random.uniform(.82, 1.22); bl = random.choice((.9, .75, .2)); p = Vector((x, y, z)); out = Vector((x - m.x, y - m.y, 0)); out = out.normalized() if out.length > 1e-5 else Vector((0, -1, 0)); ax = Vector((random.uniform(-.09, .09) + r['lean'] * (m.x - x) * 6, r.get('tilt', -.10) + random.uniform(-.06, .06), -1 if row == 'upper' else 1)); Q.tooth(bag, p, ax, out, ln * k * r['long'], wd * r['wide'] * random.uniform(.92, 1.08), wd * .75, bone, f'tooth{random.randint(0, 1)}', sides=(5, 4)[lv], rings=(3, 2)[lv], blunt=bl)


def build(bvh, J, lv):
    bag = Q.Bag(); hair(bag, bvh, J, lv); rags(bag, bvh, J, lv); teeth(bag, J, lv)
    return bag
