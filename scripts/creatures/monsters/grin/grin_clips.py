# blender -b <rig or built .blend> -P grin_clips.py -- out.blend [clip,clip] : every clip of the grin, keyed with mo.py; the skip
# itself is a 100STYLE take (Skip_FW, CC BY 4.0) with this body's own head, arms, jaw and planted feet laid over it.
import bpy, sys, os, math, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.environ.get('GRIN_SCR', HERE + '/../scr'))
import mo, hollow_rig as R
from mo import E, both, L, Rt, mix, keyed, wob, rad
from mathutils import Vector, Matrix, Quaternion
W = os.environ.get('HOLLOW_WORK', '/root/m/grin/w') + '/'
SP = {}          # clip -> metres a second
CL = {}          # clip -> (function(rig) -> frames, loop)
def clip(loop=False):
    def d(f): CL[f.__name__] = (f, loop); return f
    return d
def run_keys(rg, dur, f, extra=None, loop=False):
    n = int(round(dur * 30)); fr = []
    for i in range(n + 1):
        t = i / 30; p = f(t)
        if extra: extra(p, t, i)
        fr.append(rg.solve(p))
    if loop: fr[-1] = (fr[0][0].copy(), {k: v.copy() for k, v in fr[0][1].items()})
    return fr
def loose(rg, fr, loop=False, wind=(0, 0, 0)):
    """the rag trails and swings"""
    if 'rag' in rg.R: rg.swing(fr, 'rag', k=70, c=5, grav=.75, loop=loop, wind=wind, limit=70)
    return fr
def shiver(p, t, a=1.0, s=0):
    """never quite still: small, uneven tremor in the head and the knives"""
    p['hr'] += a * 1.1 * wob(t, 1 + s, 7); p['hp'] += a * .8 * wob(t, 2 + s, 8); p['jaw'] += a * .8 * max(0, wob(t, 3 + s, 10))
    for sd, k in (('l', 4), ('r', 5)): p[sd + '_k'] += a * 5 * wob(t, k + s, 9); p[sd + '_hb'] += a * 2 * wob(t, k + 9 + s, 6)

# How it stands: pigeon-toed like a child, shoulders up, head pushed forward, the knives hanging clear of its legs.
STAND = mix(dict(pz=-.012, pp=4, sp=13, np=8, hp=-13), both(cu=9, cf=8, x=.17, y=.09, z=-.49, ex=.75, ey=-.8, ez=.1, hb=-6, fw=-9, fx=-.05, k=0))

@clip(True)
def idle(rg):
    D = 5.0
    K = keyed([
        (0, mix(STAND, dict(hr=4, pr=1.5, px=.02))),
        (1.7, dict(hr=37, ny=-4, hy=-6, nr=6, px=.035, pr=2.5, sr=-3, jaw=2)),               # the head goes over, slowly, too far
        (2.75, dict(hr=40, jaw=3)),
        (2.88, dict(hr=-26, nr=-6, ny=5, hy=7, px=.03, jaw=13)),                              # and snaps across
        (2.98, dict(hr=-22, jaw=1)),
        (3.8, dict(hr=-24, nr=-5, px=-.03, pr=-2, sr=3, jaw=2)),
        (D, mix(STAND, dict(hr=4, nr=0, ny=0, hy=0, sr=0, pr=1.5, px=.02, jaw=0)))], loop=True)
    def ex(p, t, i):
        w = math.sin(2 * math.pi * t / D); b = math.sin(2 * math.pi * t * 2 / D)
        p['sp'] += 1.6 * b; p['pz'] -= .004 * (1 + b); p['l_y'] += .02 * w; p['r_y'] -= .02 * w; p['l_cu'] += 2 * b; p['r_cu'] += 2 * b
        shiver(p, min(t, D - t) , .8)
    return loose(rg, run_keys(rg, D, K, ex, True), True)

@clip(True)
def idle2(rg):
    # Rocks like a bored child, lifts one hand of knives in front of the skin where its eyes were, turns it over, lets it drop.
    D = 5.0
    up = L(x=-.02, y=.30, z=-.02, ex=.9, ey=-.1, ez=-.9, hb=22, ht=-20, k=0)
    K = keyed([
        (0, mix(STAND, dict(pp=5))), (.9, dict(pp=1, py=-.02, sp=9, hr=-6)),
        (1.7, mix(up, dict(pp=6, py=.02, sp=16, hp=2, hr=-20, hy=8, ny=6))),
        (2.3, L(ht=55, hb=30, k=10)), (2.9, mix(L(ht=-30, hb=14, k=-8), dict(hr=24, jaw=5))),
        (3.5, dict(jaw=16)), (3.62, dict(jaw=1)), (3.76, dict(jaw=12)), (3.88, dict(jaw=1)),
        (4.35, mix(STAND, dict(hr=10, hy=0, ny=0, jaw=0, pp=6))), (D, mix(STAND, dict(pp=5, hr=0, py=0)))], loop=True)
    def ex(p, t, i): shiver(p, min(t, D - t), .7, 20)
    return loose(rg, run_keys(rg, D, K, ex, True), True)

# ---- gaits made here: feet that stand still on the ground while the body goes over them
def gait(rg, T, v, duty, phase, body, lift=.16, reach=.55, heel=58, strike=-12, out=0.0, width=0.0, land=None):
    """phase {'l':, 'r':}: when each foot comes down (share of the cycle). body(p, u): the rest of the pose at share u."""
    n = int(round(T * 30)); T = n / 30; fr = []
    for i in range(n + 1):
        u = (i % n) / n; p = dict(mo.DEF); p.update(STAND)
        for sd in 'lr':
            q = (u - phase[sd]) % 1; du = duty[sd] if isinstance(duty, dict) else duty; dist = v * T * du; y0 = dist * reach; y1 = y0 - dist
            if q < du:
                s = q / du; y = y0 - dist * s; z = 0
                pit = strike * max(0, 1 - s / .22) + 34 * max(0, (s - .55) / .45) ** 1.6
            else:
                s = (q - du) / (1 - du); e = s * s * (3 - 2 * s); y = y1 + (y0 - y1) * (e * .85 + s * .15) + .0; z = lift * math.sin(math.pi * min(1, s * 1.05)) ** 1.2 if s < .952 else 0
                pit = 34 + (heel - 34) * math.sin(math.pi * min(1, s / .55) / 2) if s < .55 else heel + (strike - heel) * (lambda x: x * x * (3 - 2 * x))((s - .55) / .45)
            p.update({sd + '_fy': y, sd + '_fz': z, sd + '_fp': pit, sd + '_fw': out, sd + '_fx': -.05 + width})
        body(p, u); fr.append(rg.solve(p))
    return fr
C = lambda u, k=1, ph=0: math.cos(2 * math.pi * (k * u - ph))

@clip(True)
def sprint(rg):
    # Sudden speed: folded forward, arms flung back with the knives trailing, the head locked level, jaw hanging open.
    v = SP['sprint'] = 5.2
    def body(p, u):
        p.update(pz=-.13 + .035 * C(u, 2, .16), py=.02, pp=20, sp=20, np=-8, hp=-22, pyaw=9 * C(u, 1, .12), sy=-15 * C(u, 1, .12), pr=3 * C(u, 1, .3), hy=5 * C(u, 1, .12), hr=9 + 3 * C(u, 2, .4), jaw=17 + 4 * C(u, 2, .3))
        for sd, ph in (('l', .62), ('r', .12)):
            c = C(u, 1, ph); p.update({sd + '_x': .30 + .04 * c, sd + '_y': -.30 + .13 * c, sd + '_z': -.33 - .03 * C(u, 2, ph), sd + '_ex': .8, sd + '_ey': -.3, sd + '_ez': .7, sd + '_hb': -10 + 8 * c, sd + '_k': 8 * C(u, 2, ph + .1), sd + '_cf': -14, sd + '_cu': 8})
    return loose(rg, gait(rg, .5667, v, .27, {'l': 0, 'r': .5}, body, lift=.24, reach=.52, heel=78), True, (0, 4, 0))

@clip(True)
def run(rg):
    # Bounding, almost playful: knees high, knives held up on either side of its face, the head thrown from side to side.
    v = SP['run'] = 3.3
    def body(p, u):
        p.update(pz=-.05 + .05 * C(u, 2, .2), pp=8, sp=12, np=4, hp=-12, pyaw=7 * C(u, 1, .1), sy=-12 * C(u, 1, .1), pr=4 * C(u, 1, .3), sr=-5 * C(u, 1, .3), hr=20 * C(u, 1, .42), hy=4 * C(u, 1, .1), jaw=9 + 6 * C(u, 2, .35))
        for sd, ph in (('l', .6), ('r', .1)):
            c = C(u, 1, ph); p.update({sd + '_x': .20 + .03 * c, sd + '_y': .22 + .10 * c, sd + '_z': -.12 + .07 * C(u, 2, ph + .1), sd + '_ex': 1, sd + '_ey': -.5, sd + '_ez': -.5, sd + '_hb': -30 + 14 * C(u, 2, ph + .25), sd + '_k': 10 * C(u, 2, ph + .3), sd + '_cu': 14})
    return loose(rg, gait(rg, .6667, v, .34, {'l': 0, 'r': .5}, body, lift=.25, reach=.55, heel=62), True, (0, 2, 0))

@clip(True)
def walk2(rg):
    # A child playing horse, wrong: one leg always leads, the other is dragged up to it, the head lies on its shoulder the whole time.
    v = SP['walk2'] = 1.7
    def body(p, u):
        p.update(pz=-.045 + .040 * C(u, 1, .80) + .012 * C(u, 2, .1), pp=6 + 4 * C(u, 1, .1), sp=12 - 5 * C(u, 1, .0), pyaw=-16, sy=10, ny=5, hy=3, pr=-3 + 3 * C(u, 1, .2), nr=10, hr=30 + 5 * C(u, 1, .95), np=6, hp=-10 + 4 * C(u, 1, .05), jaw=4 + 5 * max(0, C(u, 1, .02)))
        p.update(l_x=.20, l_y=.20 - .10 * C(u, 1, .1), l_z=-.42 + .05 * C(u, 1, .05), l_hb=-14 + 10 * C(u, 1, .2), l_k=9 * C(u, 1, .3), r_x=.24, r_y=.02 + .16 * C(u, 1, .1), r_z=-.44 + .05 * C(u, 1, .05), r_hb=-14 - 10 * C(u, 1, .2), r_k=9 * C(u, 1, .35), l_cu=10 + 6 * C(u, 1, .9), r_cu=10 + 6 * C(u, 1, .9))
    fr = gait(rg, .7, v, {'l': .46, 'r': .40}, {'l': 0, 'r': .33}, body, lift=.13, reach=.5, heel=40)
    return loose(rg, fr, True, (0, 1, 0))

@clip(True)
def walk(rg):
    # The skip, from a captured take, put on this body: planted feet held still, arms limp with the knives' weight, the head late.
    take = 'Skip_FW'; meta = json.load(open(W + 'clips/clips.json'))[take]; arm = rg.arm
    src = R.bvh_source(W + f'clips/{take}.bvh'); tmap = {c: [c] for c in R.CANON if c in arm.data.bones}
    act = R.retarget(src, src.action, arm, tmap, 'skip_src', dict(loop=True, face='travel', gait=True, speed=1.15, frames=tuple(meta['frames'])))
    n = int(round(act.frame_range[1])); v0 = R.SPEEDS['skip_src']; fr = [rg.read(act, i) for i in range(n + 1)]
    for o in [o for o in bpy.data.objects if o.type == 'ARMATURE' and o != arm]: bpy.data.objects.remove(o, do_unlink=True)
    SP['walk'] = round(v0, 2); fr = plant(rg, fr, v0, n)
    lag = lambda i, k: fr[(i - k) % n][1]['spine_03']
    out = []
    for i in range(n + 1):
        loc, D = fr[i % n]; D = {k: m.copy() for k, m in D.items()}; u = (i % n) / n; loc = loc.copy()
        up = D['spine_03'].to_quaternion(); D['spine_03'] = E(9, 0, 0) @ D['spine_03']
        late = lag(i, 4); D['neck_01'] = mo.slerp3(late, D['spine_03'], .4) @ E(4); D['Head'] = mo.slerp3(late, mo.I3, .55) @ E(-2 + 7 * C(u, 2, .1), 0, 14 + 15 * C(u, 1, .3)); D['jaw'] = D['Head'] @ E(5 + 6 * C(u, 2, .2))
        for sd, m, ph in (('l', 1, .25), ('r', -1, .75)):
            P = rg.place(dict(D), loc); S = P['upperarm_' + sd]; c = C(u, 1, ph); b = C(u, 2, .15)
            Wp = S + D['spine_03'] @ Vector((m * (.24 + .03 * b), -(.10 + .17 * c), -.45 + .04 * b + .03 * c))
            rg.reach(D, loc, sd, Wp, D['spine_03'] @ Vector((m * .9, .7, .1)), hb=-10 + 14 * C(u, 1, ph + .12), hs=0, k=10 * C(u, 2, ph + .2))
        out.append((loc, D))
    bpy.data.actions.remove(act)
    return loose(rg, out, True, (0, 1, 0))
def plant(rg, fr, v, n):
    """Hold each foot still on the ground (moving back at exactly the clip's speed) while it is down."""
    P = [rg.place(dict(D), loc) for loc, D in fr[:n]]
    for sd in 'lr':
        toe = [rg_tip(rg, P[i], fr[i][1], sd) for i in range(n)]; lo = min(t.z for t in toe); vy = [(toe[(i + 1) % n].y - toe[i - 1].y) * 15 for i in range(n)]
        down = [toe[i].z < lo + .045 and vy[i] > v * .35 for i in range(n)]
        for i in range(n):      # lone gaps
            if not down[i] and down[i - 1] and down[(i + 1) % n]: down[i] = True
        off = [None] * n; i0 = next((i for i in range(n) if down[i] and not down[i - 1]), None)
        if i0 is None: continue
        i = i0
        while i < i0 + n:
            if down[i % n]:
                j = i
                while down[(j + 1) % n] and j + 1 < i0 + n: j += 1
                mid = (i + j) / 2; ym = sum(toe[k % n].y - v * (k - mid) / 30 for k in range(i, j + 1)) / (j - i + 1); xm = sum(toe[k % n].x for k in range(i, j + 1)) / (j - i + 1)
                for k in range(i, j + 1): off[k % n] = Vector((xm - toe[k % n].x, ym + v * (k - mid) / 30 - toe[k % n].y, max(-.03, min(.03, rg.sole_z - toe[k % n].z))))
                i = j + 1
            else: i += 1
        for i in range(n):
            if off[i] is None or not down[i]:
                a = next(k for k in range(1, n) if down[(i - k) % n]); b = next(k for k in range(1, n) if down[(i + k) % n]); t = a / (a + b); t = t * t * (3 - 2 * t)
                off[i] = off_at(off, down, (i - a) % n).lerp(off_at(off, down, (i + b) % n), t)
        for i in range(n): loc, D = fr[i]; rg.step(D, loc, sd, P[i]['foot_' + sd] + off[i], D['foot_' + sd])
    return fr
def off_at(off, down, i): return off[i]
def rg_tip(rg, P, D, sd): return P['ball_' + sd]

@clip()
def attack(rg):
    # Two slashes across, right then left, without a wind-up worth the name; the head stays on you.
    up = dict(x=.34, y=.06, z=.20, ex=1, ey=-.5, ez=.2, hb=-34, cu=22, k=-14); mid = dict(x=.06, y=.57, z=-.02, ex=1, ey=-.1, ez=.1, hb=4, cu=14, cf=16, k=4); low = dict(x=-.30, y=.44, z=-.26, ex=.9, ey=-.2, ez=.3, hb=22, cu=4, cf=20, k=16)
    K = keyed([
        (0, mix(STAND, dict(jaw=2))),
        (.13, mix(dict(pyaw=-10, sy=-24, sp=6, pp=2, hy=18, ny=10, hr=-12, jaw=16, py=-.03, pz=-.03), Rt(**up), L(x=.24, y=.24, z=-.26, hb=-20))),
        (.22, mix(dict(pyaw=2, sy=2, sp=16, pp=10, hy=0, ny=0, py=.08, pz=-.06, jaw=26), Rt(**mid), L(x=.32, y=.10, z=.02, ex=1, ey=-.5, ez=.2, cu=16), L(fy=.18))),
        (.30, mix(dict(pyaw=10, sy=24, sp=22, pp=12, hy=-18, ny=-10, hr=12, py=.12, pz=-.08), Rt(**low), L(**up), L(fy=.30))),
        (.38, mix(dict(pyaw=9, sy=22, jaw=20), Rt(x=-.24, y=.36, z=-.34), L(x=.36, y=.02, z=.24))),
        (.47, mix(dict(pyaw=-3, sy=-4, sp=24, pp=14, hy=2, ny=0, jaw=31, py=.16, pz=-.10), L(**mid), Rt(x=.10, y=.24, z=-.40, hb=0, ex=.7, ey=-.8, ez=.2, cf=4), Rt(fp=20))),
        (.55, mix(dict(pyaw=-12, sy=-26, sp=27, hy=20, ny=10, hr=-14, py=.18, pz=-.11), L(**low), Rt(x=.26, y=.06, z=-.42, hb=-10, cf=0, k=0, fp=26))),
        (.68, mix(dict(pyaw=-10, sy=-22, jaw=20, py=.16), L(x=-.18, y=.34, z=-.40, k=4))),
        (1.0, mix(STAND, dict(pyaw=0, sy=0, py=0, hy=0, ny=0, hr=0, jaw=3), both(fy=0, fp=0, fz=0)))])
    def ex(p, t, i):
        if .10 < t < .30: p['l_fz'] += .07 * math.sin(math.pi * (t - .10) / .20)
        if .72 < t < .98: p['l_fz'] += .05 * math.sin(math.pi * (t - .72) / .26)
    return loose(rg, run_keys(rg, 1.0, K, ex))

@clip()
def attack2(rg):
    # Both hands of knives thrown up over the head and brought down together, the whole mouth open.
    K = keyed([
        (0, STAND),
        (.14, mix(dict(pp=-8, sp=-16, np=-4, hp=10, jaw=30, py=-.04, pz=-.01, hr=12), both(x=.12, y=.12, z=.48, ex=1, ey=.1, ez=.1, hb=30, cu=34, cf=0, k=-18, fp=14))),
        (.19, both(z=.50, y=.02, hb=44)),
        (.265, mix(dict(pp=8, sp=16, hp=-14, np=-8, py=.12, pz=-.08, jaw=37), both(x=.06, y=.57, z=.20, hb=10, cu=20, cf=14, fp=0), L(fy=.24))),
        (.33, mix(dict(pp=20, sp=36, np=-14, hp=-32, py=.20, pz=-.17, hr=0), both(x=.03, y=.58, z=-.06, ex=.9, ey=0, ez=.4, hb=8, cu=4, cf=20, k=20), L(fy=.34), Rt(fp=30))),
        (.45, mix(dict(pp=23, sp=41, jaw=24, pz=-.20), both(x=.08, y=.52, z=-.20, k=6, hb=0))),
        (.70, mix(dict(pp=17, sp=32, jaw=14, pz=-.15), both(x=.16, y=.34, z=-.36))),
        (1.1, mix(STAND, dict(py=0, hr=5, jaw=2), both(fy=0, fp=0)))])
    def ex(p, t, i):
        if .15 < t < .32: p['l_fz'] += .09 * math.sin(math.pi * (t - .15) / .17)
        if .74 < t < 1.04: p['l_fz'] += .05 * math.sin(math.pi * (t - .74) / .30)
    return loose(rg, run_keys(rg, 1.1, K, ex))

@clip()
def hit(rg):
    # The blow lands, the head goes too far round, and comes back in jerks.
    K = keyed([
        (0, STAND),
        (.10, mix(dict(pp=-10, sp=-20, sy=-22, pyaw=-8, np=-14, hp=-16, hy=-34, hr=-30, py=-.10, pz=-.05, jaw=20), Rt(x=.36, y=-.14, z=-.30, hb=-20, k=-15), L(x=.30, y=.24, z=-.24, hb=-24, k=12), Rt(fy=-.0), L(fp=10))),
        (.22, dict(hy=-30, hr=-38, jaw=26, py=-.13, sy=-24)),
        (.34, dict(hy=-14, hr=-18, jaw=4, sp=-2, sy=-12)), (.40, dict(hy=-14, hr=-20)),
        (.48, dict(hy=6, hr=14, jaw=10)),
        (.75, mix(STAND, dict(py=0, sy=0, pyaw=0, hy=0, hr=0, jaw=0), both(fp=0, fy=0)))])
    return loose(rg, run_keys(rg, .75, K))

@clip()
def death(rg):
    # It stops. Looks at you, head on one side, as if it had been told something. Then falls straight back like a board.
    K = keyed([
        (0, STAND),
        (.10, mix(dict(sp=-6, hp=-8, hr=-8, jaw=22, pp=-3), both(x=.26, y=.10, z=-.36, hb=-20, k=-10))),
        (.30, mix(dict(sp=2, pp=0, hp=-2, hr=30, jaw=3, np=4), both(x=.20, y=.04, z=-.50, hb=0, k=0, cu=2, ex=.8))),
        (.62, dict(hr=36, sp=0, pz=-.006)), (1.25, dict(hr=36))])
    A0 = .62; A1 = 1.22; n = int(1.9 * 30); fr = []; hl = .5 * (rg.H['foot_l'].y + rg.H['foot_r'].y) + .06
    B = keyed([(0, {}), (A0, dict(l_x=.20)), (A1 - .12, mix(dict(hp=16, jaw=6), both(x=.42, y=.10, z=-.28, hb=-14, k=-14))),
               (A1, mix(dict(hp=-6, jaw=30, sp=0), both(x=.52, y=-.03, z=-.22, k=0, hb=-4))), (A1 + .09, mix(dict(hp=10, jaw=16, hr=30), both(y=.10, k=-16))), (A1 + .22, mix(dict(hp=-8, jaw=22, hr=44, hy=22), both(y=-.02, k=0))), (1.9, dict(jaw=24, hr=46, hy=26))], start=K(A0))
    for i in range(n + 1):
        t = i / 30; p = K(t) if t <= A0 else B(t)
        if t <= A0: fr.append(rg.solve(p)); continue
        s = min(1, (t - A0) / (A1 - A0)); a = 90 * (.12 * s + .88 * s ** 2.7); q = dict(p)
        if t > A1: b = t - A1; a = 90 - 5.5 * max(0, math.sin(min(1, b / .2) * math.pi)) * math.exp(-b * 6)
        # stiff until it lands: solve it standing, then turn all of it round its heels
        p['pp'] = 0; loc, D = rg.solve(p); M = E(-a); piv = Vector((0, hl, 0)); down = M @ (rg.H['pelvis'] + loc - piv) + piv
        fl = max(0, (t - A1) / .25); fl = min(1, fl)
        D2 = {k: M @ d for k, d in D.items()}
        for sd, m, o in (('l', 1, 26), ('r', -1, 10)):          # the feet fall open
            D2['thigh_' + sd] = D2['thigh_' + sd]; D2['foot_' + sd] = M @ E(26 * fl, m * o * fl) @ M.transposed() @ D2['foot_' + sd]
        fr.append((down - rg.H['pelvis'], D2))
    return loose(rg, fr)

def lay_arms(arm, act, t0=.86, t1=1.22):
    """after the body has been set down: wrists on the ground, thrown wide, the blades lying flat"""
    rg = mo.Rig(arm); n = int(act.frame_range[1]); fr = [rg.read(act, i) for i in range(n + 1)]; arm.animation_data.action = None
    for i, (loc, D) in enumerate(fr):
        s = min(1, max(0, (i / 30 - t0) / (t1 - t0))); s = s * s * (3 - 2 * s)
        if not s: continue
        P = rg.place(dict(D), loc)
        for sd, m, out, up, dr in (('l', 1, .46, .20, (.80, -.55)), ('r', -1, .50, -.14, (-.25, -.95))):
            S_, W0 = P['upperarm_' + sd], P['hand_' + sd]; h0 = D['hand_' + sd].copy(); W1 = Vector((S_.x + m * out, S_.y + up, .062)); W_ = W0.lerp(W1, s); rg.reach(D, loc, sd, W_, Vector((0, .8 if sd == 'l' else -.8, .5)))
            k0 = (rg.T['knives_' + sd] - rg.H['knives_' + sd]).normalized(); hd = (rg.H['knives_' + sd] - rg.H['hand_' + sd]).normalized(); fw = D['lowerarm_' + sd] @ (rg.H['hand_' + sd] - rg.H['lowerarm_' + sd]).normalized()
            H1 = mo.frame(Vector((dr[0], dr[1], -.02)), Vector((fw.x, fw.y, 0))) @ mo.frame(k0, hd).transposed(); H = mo.slerp3(h0, H1, s); D['hand_' + sd] = H; D['knives_' + sd] = H.copy()

    return rg.write('death', fr)

@clip()
def rise(rg):
    # The knives come out of the ground first, one hand, then the other; it hauls itself up between them; the head comes up last, sideways.
    D = 3.0; z0 = -1.95
    def H(sd, x, y, z): return {sd + '_X': x, sd + '_Y': y, sd + '_Z': z, sd + '_W': 1}
    feet = lambda z, y=0: both(fz=z, fy=y)
    K = keyed([
        (0, mix(STAND, dict(pz=z0, pp=8, sp=20, hp=10, jaw=0, py=-.05), feet(z0, -.05), H('l', .20, .26, -.46), H('r', .22, .22, -.62), both(hb=0, ex=1, ey=-.4, ez=-.6))),
        (.28, mix(H('l', .22, .30, .02), L(hb=10, k=-16))), (.42, mix(H('l', .25, .36, .16), L(hb=60, k=10))), (.55, mix(dict(pz=z0 + .06), H('l', .26, .38, .09), H('r', .22, .24, -.40), L(hb=95, k=0, ey=.2, ez=1))),
        (.80, mix(H('r', .24, .30, .10), Rt(hb=10, k=-16), H('l', .26, .38, .09), dict(pz=z0 + .22))), (.95, mix(H('r', .27, .34, .09), Rt(hb=95, k=0, ey=.2, ez=1))),
        (1.45, mix(dict(pz=-1.00, sp=36, pp=16, np=10, hp=22, hr=-18, jaw=4, py=-.04), feet(-1.0, -.02), H('l', .27, .38, .09), H('r', .28, .34, .09))),
        (1.70, dict(pz=-.90, hp=10, hr=-34, jaw=18)), (1.80, dict(jaw=2, hr=-30)),
        (2.10, mix(dict(pz=-.42, sp=46, pp=34, np=0, hp=-26, hr=-8, py=-.08), feet(-.12, -.0), H('l', .28, .38, .09), H('r', .29, .34, .09))),
        (2.28, mix(dict(pz=-.36, sp=44, pp=36), feet(0, .0))),
        (2.45, mix(dict(pz=-.24, sp=36, pp=26, hp=-24, hr=6), L(W=1), Rt(W=1))),
        (2.72, mix(dict(pz=-.05, sp=16, pp=8, hp=-14, hr=20, py=0, jaw=3), both(W=0, hb=-6, ex=.75, ey=-.8, ez=.1, k=0))),
        (D, mix(STAND, dict(hr=30, py=0, jaw=0), feet(0, 0)))])
    return loose(rg, run_keys(rg, D, K))

@clip()
def scream(rg):
    # Draws one hand of knives down the other, twice, then throws the head back and opens the whole mouth.
    cr = lambda a: mix(L(x=-.10, y=.36, z=-.20 + a, ex=1, ey=-.2, ez=-.3, hb=20, ht=30), Rt(x=-.06, y=.40, z=-.20 - a, ex=1, ey=-.2, ez=-.3, hb=20, ht=-30))
    K = keyed([
        (0, STAND), (.30, mix(cr(.10), dict(sp=22, hp=0, hr=-16, jaw=4))), (.46, mix(cr(-.10), dict(jaw=8, hr=-10))), (.66, mix(cr(.12), dict(hr=16, jaw=4))), (.80, mix(cr(-.12), dict(jaw=10, hr=12))),
        (1.02, mix(dict(pp=10, sp=26, np=10, hp=16, hr=0, jaw=0, pz=-.05), both(x=.10, y=.24, z=-.40, ht=0, hb=0))),
        (1.22, mix(dict(pp=-6, sp=-22, np=-14, hp=-22, jaw=40, pz=0, py=.02), both(x=.44, y=-.06, z=-.16, ex=.6, ey=-.8, ez=.2, hb=-24, k=-18, cf=-14, cu=16))),
        (1.38, mix(dict(pp=-4, sp=-18), both(x=.46))),
        (1.52, mix(dict(pp=18, sp=30, np=0, hp=-34, jaw=42, py=.10, pz=-.10), both(x=.42, y=-.20, z=-.20, ey=-.4, ez=.5, cf=-18), L(fy=.22))),      # and drives the open mouth at you
        (2.05, mix(dict(pp=17, sp=28, hp=-33, jaw=39, hr=8))), (2.45, mix(STAND, dict(jaw=2, hr=4, py=0), both(ht=0, fy=0)))])
    def ex(p, t, i):
        if 1.4 < t < 1.55: p['l_fz'] += .05 * math.sin(math.pi * (t - 1.4) / .15)
        if 2.12 < t < 2.4: p['l_fz'] += .04 * math.sin(math.pi * (t - 2.12) / .28)
        if 1.2 < t < 2.1: k = min(1, (t - 1.2) * 8, (2.1 - t) * 8); p['hr'] += k * 7 * wob(t, 3, 11); p['hy'] += k * 8 * wob(t, 5, 12); p['jaw'] += k * 3 * wob(t, 6, 13); p['l_k'] += k * 10 * wob(t, 7, 12); p['r_k'] += k * 10 * wob(t, 8, 12)
    return loose(rg, run_keys(rg, 2.45, K, ex))

ORDER = ['idle', 'idle2', 'walk', 'walk2', 'run', 'sprint', 'attack', 'attack2', 'hit', 'death', 'rise', 'scream']
def make(arm, only=None):
    rg = mo.Rig(arm); rg.sole_z = (rg.H['ball_l'].z + rg.H['ball_r'].z) / 2; acts = []
    for nm in ORDER:
        if only and nm not in only: continue
        f, loop = CL[nm]; fr = f(rg); acts.append(rg.write(nm, fr, loop)); print('KEYED', nm, len(fr) - 1, 'frames', SP.get(nm, ''))
    return acts
if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    make(arm, set(a[1].split(',')) if len(a) > 1 else None); bpy.ops.wm.save_as_mainfile(filepath=a[0])
