# moves.py : gaits for quad.py. gait(rig, spec) -> (name, frames, pose function, options) of one closed stride.
import math, numpy as np
from quad import FPS, step, spring, ss, noise
FRONT, HIND = ('fl', 'fr'), ('hl', 'hr')
def add(*ps):
    """Poses on top of each other: turns and offsets add up, legs and world-held bones come from the last that has them."""
    out = {}
    for p in ps:
        for k, v in p.items():
            out[k] = {**out.get(k, {}), **v} if k == 'abs' or isinstance(v, dict) else tuple(np.add(out.get(k, (0, 0, 0)), v)) if k in out else tuple(v)
    return out
def gait(rig, name, T, v, land, duty, lift, home=None, peel=(35, 35), hang=(70, 60), slap=14, peak=.45, spine=(), base=None, twist=(26, 22), drop=(30, 30), sway=.25, bob=(0., 0.), flex=(0., 0.), pitch=(0., 0.), head='Head', necks=('neck_01',), look=(0, 0, 0), headbob=0., tail=(), wag=10, jaw=None, splay=None, wave=(0, 0), extra=None, curl=22):
    """land: when each paw comes down (share of the stride); duty/lift: (front, hind); home: {leg: (x, y)} under the body;
    twist: girdle yaw and drop: girdle roll, following the feet; bob/flex/pitch: (size, when) once a stride (gallops) or, with
    'bob2' in extra, twice; wave: (degrees, waves along the body) of a sideways slither."""
    n = int(round(T * FPS)); T = n / FPS; home = home or {}; base = base or {}; extra = extra or {}; F = {k: [] for k in land}
    for i in range(n + 1):
        for k in land:
            j = 0 if k in FRONT else 1; F[k].append(step(((i % n) / n - land[k]) % 1, duty[j], v * duty[j] * T, lift[j], peel[j], hang[j], slap, peak))
    F = {k: np.array(x) for k, x in F.items()}; c = np.arange(n + 1) / n * 2 * math.pi; S = lambda x, f=3., z=.6: spring(x, f, z, 0, True)
    f2 = max(2.2, 3.2 / T)
    cy = S(twist[0] * (F['fl'][:, 0] - F['fr'][:, 0]), f2); py = S(twist[1] * (F['hl'][:, 0] - F['hr'][:, 0]), f2)
    cr = S(drop[0] * (F['fl'][:, 1] - F['fr'][:, 1]), f2); pr = S(drop[1] * (F['hl'][:, 1] - F['hr'][:, 1]), f2)
    sx = S(-sway * ((F['hl'][:, 1] - F['hr'][:, 1]) * .5 + (F['fl'][:, 1] - F['fr'][:, 1]) * .5), f2)
    k2 = 2 if extra.get('bob2') else 1; bz = bob[0] * np.cos(k2 * (c - bob[1] * 2 * math.pi)); fl = flex[0] * np.cos(c - flex[1] * 2 * math.pi); pt = pitch[0] * np.cos(k2 * (c - pitch[1] * 2 * math.pi))
    hb = S(headbob * np.cos(k2 * (c - (bob[1] + .12) * 2 * math.pi)), 2.5, .4); m = len(spine); tl = S(np.stack([py * 1.4 + wag * np.sin(c), pt * 2 - bz * 120 - fl * .8], 1), 1.8, .3)
    def pose(i):
        i = i % n if i != n else 0; W = lambda q: wave[0] * math.sin(c[i] - q * wave[1] * 2 * math.pi)
        P = {'pos': (sx[i], 0, bz[i]), 'rot': (pt[i] - fl[i] * .55, py[i] + W(1.), pr[i])}
        for k, b in enumerate(spine): P[b] = (fl[i] * 1.1 / m, (cy[i] - py[i]) / m + W(1 - (k + 1) / (m + 1)) - W(1 - k / (m + 1)), (cr[i] - pr[i]) / m)
        for b in necks: P[b] = (hb[i] * .5 - (pt[i] + fl[i] * .5) * .5 / len(necks), 0, 0)
        P['abs'] = {head: (look[0] + hb[i], look[1] + W(-.25) * .5, look[2] + cr[i] * .25, .85)}
        for k, b in enumerate(tail): j = (i - 2 * k) % n; P[b] = (tl[j, 1] * .5, tl[j, 0] / max(1, len(tail)) * (1 + .4 * k) + (W(1.2 + .25 * k) - W(1.2 + .25 * (k - 1))) * 1.0, 0)
        if jaw: P['jaw'] = (jaw[0] + jaw[1] * math.cos(k2 * (c[i] - jaw[2] * 2 * math.pi)), 0, 0)
        for k in land:
            x, y = home.get(k, rig.ball[k][:2]); y0, z, heel, cu = F[k][i]; sg = 1 if k[1] == 'l' else -1
            P[k] = dict(ball=(x + sg * (splay or (0, 0))[0 if k in FRONT else 1] * z, y + y0, rig.ball[k][2] + z), heel=heel, curl=curl * cu)
        q = extra.get('pose'); return add(base, P, q(i / n) if q else {})
    return name, n, pose, dict(loop=True, speed=v)
def stand(rig, home=None):
    return {k: dict(ball=(*(home or {}).get(k, rig.ball[k][:2]), rig.ball[k][2])) for k in rig.legs}
