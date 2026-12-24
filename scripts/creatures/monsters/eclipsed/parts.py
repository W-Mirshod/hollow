# The parts the generator cannot make clean: the halo of finger bones and the crater with its teeth. Each comes twice: a dense coloured one
# to bake from, a light one for the game. Metres, body facing -Y. Colours are read off the design picture.
import bpy, bmesh, math, numpy as np
from mathutils import Vector, noise, Matrix
rng = np.random.default_rng(7)
def lin(c): c = np.asarray(c, float) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def fbm(P, k, o=4, seed=0.0): return np.array([noise.fractal(Vector((p[0] * k + seed, p[1] * k, p[2] * k)), 1, 2, o) for p in P])
def mat(name, rough=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; nt.links.new(a.outputs['Color'], b.inputs['Base Color']); r = nt.nodes.new('ShaderNodeAttribute'); r.attribute_name = 'wet'; nt.links.new(r.outputs['Fac'], b.inputs['Roughness']); return m
def paint(ob, col, rough):
    me = ob.data
    for n in ('tone', 'wet'):
        if n in me.attributes: me.attributes.remove(me.attributes[n])
    a = me.attributes.new('tone', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel()); a = me.attributes.new('wet', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(rough, np.float32))
def new(name, V, F, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def verts(o): P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', P); return P.reshape(-1, 3)
def normals(o): P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', P); return P.reshape(-1, 3)
def edges(o): E = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', E); return E.reshape(-1, 2)
def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def apply(o, kind, **k):
    only(o); m = o.modifiers.new('m', kind); [setattr(m, a, b) for a, b in k.items()]; bpy.ops.object.modifier_apply(modifier='m')
def ease(E, n, x, k):
    d = np.maximum(np.bincount(E.ravel(), minlength=n), 1)
    for _ in range(k): s = np.bincount(E[:, 0], x[E[:, 1]], n) + np.bincount(E[:, 1], x[E[:, 0]], n); x = .4 * x + .6 * s / d
    return x
def cavity(o, k=6):
    """Hollow (-) or proud (+) of the ground around it, in metres."""
    P, N, E = verts(o), normals(o), edges(o); Q = np.stack([ease(E, len(P), P[:, i], k) for i in range(3)], 1); return ((P - Q) * N).sum(1)
class Soup:
    def __init__(s): s.V, s.F = [], []
    def tube(s, ps, rr, n=12, u0=None, flat=1.0):
        ps = np.asarray(ps, float); b = len(s.V); m = len(ps)
        for i, p in enumerate(ps):
            d = norm(ps[min(i + 1, m - 1)] - ps[max(i - 1, 0)]); u = np.array([0, 1.0, 0]) if u0 is None else u0; u = norm(u - d * (u @ d)); v = np.cross(d, u)
            for x in np.arange(n) / n * 2 * np.pi: s.V.append(p + rr[i] * (u * math.cos(x) * flat + v * math.sin(x)))
        for i in range(m - 1):
            for j in range(n): s.F.append((b + i * n + j, b + i * n + (j + 1) % n, b + (i + 1) * n + (j + 1) % n, b + (i + 1) * n + j))
        s.F.append(tuple(b + j for j in range(n))[::-1]); s.F.append(tuple(b + (m - 1) * n + j for j in range(n)))
    def ball(s, c, rad, axes=None, n=10):
        b = len(s.V); A = np.eye(3) if axes is None else axes; rad = np.broadcast_to(rad, (3,))
        for i in range(1, n):
            t = math.pi * i / n
            for j in range(2 * n): f = math.pi * j / n; s.V.append(c + A.T @ (rad * [math.sin(t) * math.cos(f), math.sin(t) * math.sin(f), math.cos(t)]))
        a = len(s.V); s.V.append(c + A.T @ (rad * [0, 0, 1])); s.V.append(c - A.T @ (rad * [0, 0, 1])); k = 2 * n
        for i in range(n - 2):
            for j in range(k): s.F.append((b + i * k + j, b + (i + 1) * k + j, b + (i + 1) * k + (j + 1) % k, b + i * k + (j + 1) % k))
        for j in range(k): s.F.append((a, b + j, b + (j + 1) % k)); s.F.append((a + 1, b + (n - 2) * k + (j + 1) % k, b + (n - 2) * k + j))
N_RAYS = 13; GAP = 11   # the picture: thirteen places round the ring, the span between the 12th and 13th (upper right) broken out
def halo(c, R=.357, tris=2100, far=520, voxel=.0021):
    c = np.asarray(c, float); S = Soup(); L = Soup(); at = lambda a, r, y=0.0: c + np.array([math.cos(a) * r, y, math.sin(a) * r]); step = 2 * math.pi / N_RAYS; shaft = []; lash = []
    for i in range(N_RAYS):
        a0 = math.pi / 2 + i * step; er = np.array([math.cos(a0), 0, math.sin(a0)]); et = np.array([-math.sin(a0), 0, math.cos(a0)]); ey = np.array([0, 1.0, 0]); ln = (.272 if i == 0 else .238) * rng.uniform(.94, 1.05); th = 1.28 if i == 0 else rng.uniform(.92, 1.08); bend = rng.uniform(-.016, .016); tw = rng.uniform(-.05, .05); by = rng.uniform(-.012, .012)
        # the ray: a finger bone, knuckle on the ring, worn to a point
        t = np.array([0, .05, .11, .2, .35, .5, .68, .82, .93, .98, 1.0]); rad = np.array([.021, .0225, .0185, .0145, .0118, .0112, .0106, .0100, .0084, .0062, .003]) * th
        axis = [c + er * (R + .012 + u * ln) + et * (bend * math.sin(u * math.pi * .9) + tw * u * ln) + ey * by * u for u in t]; S.tube(axis, rad, 12, flat=.86); shaft.append((axis, er))
        A = np.stack([et, ey, er]); r1 = rng.uniform(.9, 1.12)
        S.ball(c + er * (R + .034) + et * .0185 * th, np.array([.0165, .0185, .0185]) * th, A); S.ball(c + er * (R + .031) - et * .0185 * th, np.array([.0155, .018, .0185]) * th, A)
        # the ring's own joint under it, a worn knob on the front, crumbs of cartilage
        S.ball(at(a0, R), np.array([.027, .0245, .0265]) * r1, A); S.ball(at(a0, R - .013, -.017), np.array([.0165, .0125, .0185]) * r1, A); S.ball(at(a0 + .055, R + .004, .012), .015, A); S.ball(at(a0 - .06, R - .006, .007), .0145, A)
        for _ in range(4): f = rng.uniform(0, 6.28); S.ball(at(a0, R + .012) + er * math.sin(f) * .026 + et * math.cos(f) * .03 + ey * rng.uniform(-.018, .018), rng.uniform(.005, .0085), A, 6)
        # sinew that binds the ray on
        for q in range(1, 4):
            f0 = rng.uniform(0, 6.28); side = rng.uniform(-1.3, 1.3); pts = []
            for f in np.linspace(0, 2 * math.pi, 15): w = et * math.cos(f) * (.029 + .002 * q) + ey * math.sin(f) * .0265 + er * (.012 * (q - 2) * .8 + math.sin(f + f0) * .012 * side + .012); pts.append(at(a0, R) + w)
            S.tube(pts, rng.uniform(.0016, .0031, 15), 6); lash.append(np.array(pts))
        # far away: a spike, a knot
        L.tube([c + er * (R + .012), c + er * (R + .05), axis[-1]], [.024, .016 * th, .004], 3); L.ball(at(a0, R), (.034, .028, .03), A, 2)
        if i != GAP: L.tube([at(a0 + step * x, R) for x in (0, .5, 1)], [.019, .016, .019], 4)
        # the span to the next joint: a long bone bent round, thicker at its ends
        a1 = a0 + step; k = 13
        if i != GAP:
            u = np.linspace(0, 1, k); rr = .0158 + .0062 * (np.abs(2 * u - 1) ** 3) + rng.uniform(-.0008, .0008, k); S.tube([at(a0 + (a1 - a0) * x, R + .0035 * math.sin(x * 6 + i), .003 * math.sin(x * 5 + i * 2)) for x in u], rr, 14, u0=ey, flat=.92)
        else:   # snapped: two stubs with splinters
            for a_, sg in ((a0, 1), (a1, -1)):
                S.tube([at(a_ + sg * x, R) for x in (0, .05, .10, .125)], [.021, .017, .0155, .0105], 12)
                for q in range(6): f = q / 6 * 6.28; o = np.array([math.cos(a_) * math.cos(f), math.sin(f), math.sin(a_) * math.cos(f)]) * .0095; e = .150 + rng.uniform(0, .055); S.tube([at(a_ + sg * .10, R) + o, at(a_ + sg * e, R + rng.uniform(-.008, .008)) + o * .7], [.0062, .0008], 6)
    h = new('hi_halo', S.V, S.F); apply(h, 'REMESH', mode='VOXEL', voxel_size=voxel); apply(h, 'SMOOTH', factor=.5, iterations=3)
    lo = h.copy(); lo.data = h.data.copy(); lo.name = 'halo'; bpy.context.scene.collection.objects.link(lo); fr = new('halo_far', L.V, L.F); b = bmesh.new(); b.from_mesh(fr.data); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(fr.data); b.free()
    for o, n in ((lo, tris),): apply(o, 'DECIMATE', ratio=n / sum(len(p.vertices) - 2 for p in o.data.polygons), use_collapse_triangulate=True)
    # old bone: porous, cracked along its length, stained dark where the sinew sits
    P, Nn, E = verts(h), normals(h), edges(h); n = len(P); d = P - c; rr = np.hypot(d[:, 0], d[:, 2]); an = np.arctan2(d[:, 2], d[:, 0]); out = ss(rr, R + .03, R + .06); q = ((an - math.pi / 2) / step + .5) % 1 - .5; along = np.where(out > .5, rr, an * R); across = np.where(out > .5, q * step * rr, rr - R)
    grain = np.array([noise.fractal(Vector((a * 22, b * 260, y * 260)), 1, 2, 3) for a, b, y in zip(along, across, P[:, 1])]); pore = fbm(P, 340, 2, 3); lump = fbm(P, 45, 3, 9); crack = np.clip(1 - np.abs(np.array([noise.noise(Vector((a * 9, b * 150 + 40, y * 150))) for a, b, y in zip(along, across, P[:, 1])])) / .035, 0, 1) * ss(fbm(P, 14, 2, 5), .05, .3)
    from mathutils import kdtree
    kd = kdtree.KDTree(sum(len(l) for l in lash)); i = 0
    for l in lash:
        for p in l: kd.insert(p, i); i += 1
    kd.balance(); ld = np.array([kd.find(p)[2] for p in P]); sin_ = (1 - ss(ld, .0034, .0062)) * ss(fbm(P, 50, 2, 77), -.45, -.15); joint = np.exp(-((np.hypot(rr - R - .012, q * step * R)) / .033) ** 2)
    disp = .0009 * lump + .00045 * grain - .0011 * crack - .0005 * np.clip(pore, 0, 1) * (1 - sin_); h.data.vertices.foreach_set('co', (P + Nn * disp[:, None]).ravel()); h.data.update(); cav = cavity(h, 10); cv = np.clip(cav / .0012, -1, 1)
    light, mid, dark, black = lin((228, 205, 156)), lin((168, 134, 88)), lin((84, 58, 36)), lin((30, 19, 13)); blot = fbm(P, 16, 3, 21); m = np.clip(.60 + .75 * lump + .6 * blot + .45 * grain + .45 * cv - .45 * joint + .12 * out, 0, 1)[:, None]; col = mid * (1 - m) + light * m; g = np.clip(joint * .75 - .25 + .5 * fbm(P, 60, 3, 1) - .5 * cv, 0, 1)[:, None]; col = col * (1 - g) + dark * g
    k = np.clip(-cv * .9, 0, 1)[:, None] * .75; col = col * (1 - k) + black * k; k = (crack * .85)[:, None]; col = col * (1 - k) + black * k; k = (np.clip(pore, 0, 1) * .5)[:, None]; col = col * (1 - k) + dark * k; k = (sin_ * .92)[:, None]; col = col * (1 - k) + (lin((58, 30, 24)) * (1 + .5 * lump[:, None])) * k
    tip = ss(rr, R + .20, R + .27)[:, None] * .35; col = col * (1 - tip) + lin((196, 158, 96)) * tip; paint(h, np.clip(col, 0, 1), np.clip(.62 + .2 * joint - .12 * m[:, 0], .3, 1)); h.data.materials.clear(); h.data.materials.append(mat('bone')); return h, lo, fr
# ---------------------------------------------------------------- the crater
PX = .002995
EGG = np.array([(90, 65), (68, 63), (45, 54), (22, 44), (0, 39), (-22, 38), (-45, 44), (-68, 57), (-90, 66)], float)   # the flesh's outline from its centre: angle, pixels
WIDE = [.90, 1.02, 1.08, 1.0, .92]   # fitted to the generated head: below, beside, above
PIC = None
def picture(P, blur=1):
    """The design picture's colour (linear) straight in front of each point."""
    global PIC
    if PIC is None:
        import os; im = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../design_nt.png')); w, h = im.size; q = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(h, w, 4)[..., :3]; PIC = np.where(q <= .04045, q / 12.92, ((q + .055) / 1.055) ** 2.4); bpy.data.images.remove(im)
    h, w = PIC.shape[:2]; u = P[:, 0] / PX + 420 - .5; v = h - 1 - (1222 - P[:, 2] / PX) + .5; i, j = np.clip(u.astype(int), 0, w - 2), np.clip(v.astype(int), 0, h - 2); a, b = np.clip(u - i, 0, 1)[:, None], np.clip(v - j, 0, 1)[:, None]; return (PIC[j, i] * (1 - a) + PIC[j, i + 1] * a) * (1 - b) + (PIC[j + 1, i] * (1 - a) + PIC[j + 1, i + 1] * a) * b
def egg(f):
    d = np.degrees(np.arctan2(np.sin(f), np.abs(np.cos(f)))); return np.interp(d, EGG[::-1, 0], EGG[::-1, 1]) * PX * np.interp(d, [-90, -45, 0, 45, 90], WIDE)
def crater(c, surf, grow=1.0, out=None, seg=(420, 250), lo_seg=(30, 7), far_seg=(16, 3), deeper=1.3):
    """c: its centre (x, z); surf(x, z): where the face's skin is (y). Lip, gum, then a gullet going back into the head, ringed with teeth."""
    cx, cz = c; out = out or (lambda f: (np.full(np.shape(f), 1.12), np.full(np.shape(f), np.nan))); prof_r = np.array([1.22, 1.11, 1.03, .97, .90, .82, .75, .70, .66, .60, .52, .43, .34, .24, .12, .0]); prof_d = np.array([.004, .0, -.004, -.011, -.008, .000, .010, .024, .045, .072, .100, .126, .146, .160, .168, .170]) * 1.0; prof_d = np.where(prof_d > .02, .02 + (prof_d - .02) * deeper, prof_d); prof_s = np.linspace(0, 1, len(prof_r))
    START = float(np.interp(-1.05, -prof_r, prof_s))
    def grid(nf, ns, rough, s0=0.0):
        f = np.arange(nf) / nf * 2 * np.pi; s = s0 + (1 - s0) * np.linspace(0, 1, ns) ** (1.0 if ns > 20 else .92); F, SS = np.meshgrid(f, s); r = np.interp(SS, prof_s, prof_r); d = np.interp(SS, prof_s, prof_d); ro, yo = out(F); over = ss(r, 1.03, 1.22); r = np.where(r > 1.03, 1.03 + (r - 1.03) / .19 * (ro - 1.03), r); e = egg(F) * grow; x = cx + np.cos(F) * e * r; z = cz + np.sin(F) * e * r; rim = np.minimum(r, 1.0); xe, ze = cx + np.cos(F) * e * rim, cz + np.sin(F) * e * rim
        k = ss(1 - r, .0, .30); y = surf(cx + np.cos(F) * e * np.maximum(r, .98), cz + np.sin(F) * e * np.maximum(r, .98)) * (1 - k) + (surf(np.full_like(F, cx), np.full_like(F, cz)) * 0 + YC) * k + d; z = z + ss(1 - r, .3, .9) * -.012
        y = np.where(np.isnan(yo), y, y * (1 - over) + (yo + d) * over); P = np.stack([x, y, z], -1).reshape(-1, 3); q = [(i * nf + j, (i + 1) * nf + j, (i + 1) * nf + (j + 1) % nf, i * nf + (j + 1) % nf) for i in range(ns - 1) for j in range(nf)]; return P, q, F.ravel(), SS.ravel(), r.ravel()
    ff = np.linspace(0, 2 * np.pi, 48, endpoint=False); YC = float(np.mean(surf(cx + np.cos(ff) * egg(ff) * .98, cz + np.sin(ff) * egg(ff) * .98)))
    P, Q, F, SV, r_ = grid(*seg, True); h = new('hi_crater', P, Q); N0 = normals(h); deep = ss(1 - r_, .22, .75)
    # flesh: ridges running down the throat, rings across it, a raw pebbled gum
    U = np.stack([np.cos(F) * .5, np.sin(F) * .5, SV * 1.6], 1); j = fbm(U, 3.2, 3, 2); cords = np.array([noise.noise(Vector((p[0] * 26, p[1] * 26, p[2] * 2.2))) for p in U + .02 * j[:, None]]); fold = np.abs(cords) * -2 + .6 + .35 * np.sin(F * 11 + 2.4 * j); ring = np.sin((1 - r_) * 58 + j * 3.4 + 1.2 * np.sin(F * 5)); vor = np.array([noise.voronoi(Vector(p * 58 + 14 * np.array([j_, 0, j_]) * .05))[0] for p, j_ in zip(P, j)]); peb = 1 - 1.5 * vor[:, 0]; crease = .45 + .55 * ss(vor[:, 1] - vor[:, 0], 0, .22); fib = np.array([noise.fractal(Vector((math.cos(f) * 15, math.sin(f) * 15, s_ * 5)), 1, 2, 4) for f, s_ in zip(F, SV)]); fine = fbm(P, 105, 4, 7) * (1 - deep * .55) + fib * deep * .8; vein = 1 - ss(np.abs(np.array([noise.noise(Vector(p * 42 + noise.noise_vector(Vector(p * 60)) * .6)) for p in P])), .0, .055); gum = ss(r_, .70, .80) * (1 - ss(r_, 1.02, 1.08)); rim_ = ss(r_, 1.0, 1.05); fade = 1 - .75 * ss(SV, 0.0, .10)[::1] * 0; tail = ss(SV, 0, .035); draw = np.array([noise.noise(Vector((math.cos(f) * 7.5, math.sin(f) * 7.5, s_ * 1.5))) for f, s_ in zip(F, SV)]); purse = rim_ * tail * (.0030 * (1 - 2 * np.abs(draw)) + .0012 * fbm(P, 60, 3, 9) + .0006 * fbm(P, 210, 2, 5))
    disp = deep * (.0052 * fold + .0022 * ring + .0010 * vein) + gum * (.0042 * peb * crease + .0012 * fine) + .0009 * fine * (1 - rim_) + purse; h.data.vertices.foreach_set('co', (P + N0 * disp[:, None]).ravel()); h.data.update(); cv = np.clip(cavity(h, 14) / .0011, -1, 1)
    skin, bruise, raw, red, dk, blk = lin((126, 106, 104)), lin((70, 42, 58)), lin((168, 74, 70)), lin((98, 17, 20)), lin((44, 8, 11)), lin((13, 4, 5)); lip = ss(r_, .94, 1.04)[:, None]; a = np.clip(.34 + .8 * fine + .5 * cv, 0, 1)[:, None]; g = red * (1 - a) + raw * a; g = g * (1 - (1 - crease[:, None]) * .7) + dk * (1 - crease[:, None]) * .7; g = g * (1 - lip) + (bruise * (1 - a) + skin * a) * lip
    w = np.clip(.28 + .38 * fold + .45 * cv + .6 * fine, 0, 1)[:, None]; t = dk * (1 - w) + red * 1.25 * w; k = (vein * .55)[:, None]; t = t * (1 - k) + lin((38, 6, 20)) * k; fat = (ss(fbm(P, 75, 3, 31), .28, .5) * ss(cv, -.2, .5) * .55)[:, None]; t = t * (1 - fat) + lin((150, 88, 66)) * fat; k = deep[:, None]; col = g * (1 - k) + t * k; far = ss(1 - r_, .40, .92)[:, None] * .90; col = col * (1 - far) + blk * far; hol = np.clip(-cv, 0, 1)[:, None] * .75; col = col * (1 - hol) + blk * hol
    PP = P.copy(); g_ = np.where(r_ > 1.03, (1.03 + (r_ - 1.03) * .45) / np.maximum(r_, 1e-6), 1); PP[:, 0] = cx + (P[:, 0] - cx) * g_; PP[:, 2] = 2.854 + (P[:, 2] - cz) * g_; pic = sum(picture(PP + np.stack([dx + .004 * fbm(P, 45, 2, 3), 0 * dx, dz], 1)) for dx, dz in [(np.full(len(P), u * .006), np.full(len(P), w * .006)) for u in (-1, 0, 1) for w in (-1, 0, 1)]) / 9; mot = fbm(P, 34, 4, 12); pic = pic * np.clip(1 + .55 * mot + .30 * cv + .22 * fbm(P, 150, 3, 8), .35, 1.7)[:, None]; skin2 = lin((112, 98, 94)) * np.clip(1 + .5 * mot + .3 * cv + .2 * fbm(P, 150, 3, 8), .35, 1.7)[:, None]; k = (1 - ss(SV + .025 * mot, .0, .085))[:, None] * .9; pic = pic * (1 - k) + skin2 * k; k = (rim_ * np.clip(vein * .8 - .25, 0, 1) * .55)[:, None]; pic = pic * (1 - k) + lin((46, 22, 40)) * k; k = (ss(r_, .975, 1.035) * .92)[:, None]; col = col * (1 - k) + pic * k   # the skin round it is the picture's own
    paint(h, np.clip(col, 0, 1), np.clip(.27 + .32 * lip[:, 0] + .22 * fine - .05 * deep, .14, .8)); h.data.materials.append(mat('flesh'))
    # the skin round the hole is welded to the body (cut.weld); the light crater begins just under it
    k0 = int(np.argmax(SV > prof_s[2])); lip_ = h.copy(); lip_.data = h.data.copy(); bpy.context.scene.collection.objects.link(lip_); lip_.name = 'lip'; b = bmesh.new(); b.from_mesh(lip_.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if v.index >= (k0 // seg[0] + 5) * seg[0]], context='VERTS'); b.to_mesh(lip_.data); b.free(); b = bmesh.new(); b.from_mesh(h.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if v.index < (k0 // seg[0] - 4) * seg[0]], context='VERTS'); b.to_mesh(h.data); b.free()
    prof_d = prof_d + np.where(prof_r > 1.0, .004, 0); lo = new('crater', *grid(*lo_seg, False, START)[:2]); fr = new('crater_far', *grid(*far_seg, False, START)[:2])
    # ---- teeth: (how many, how far in (r), how deep, length, thickness, which way they lean: sides splay out over the lip, top and bottom close inward)
    rows = [(27, .835, .000, .056, .0100, 0), (23, .70, .022, .034, .0074, 1), (18, .585, .076, .030, .0066, 2), (12, .44, .122, .022, .0052, 3)]; V, FF, V2, F2, V3, F3, info = [], [], [], [], [], [], []
    yr = lambda f, r: surf(cx + math.cos(f) * egg(f) * grow * .98, cz + math.sin(f) * egg(f) * grow * .98) * (1 - ss(1 - r, 0, .30)) + YC * ss(1 - r, 0, .30)
    for n, r0, dp, ln, w, row in rows:
        for i in range(n):
            f = (i + .5 * (row % 2) + rng.uniform(-.24, .24)) / n * 2 * math.pi
            if row == 0 and rng.random() < .07: continue
            e = egg(f) * grow; er = np.array([math.cos(f), 0, math.sin(f)]); side = abs(math.cos(f)); rr = r0 + rng.uniform(-.02, .02); y0 = float(yr(f, rr)) + dp; root = np.array([cx, 0, cz]) + er * e * rr + [0, y0 + .004, -.012 * ss(1 - rr, .3, .9)]
            if row == 0: big = 1.0 + .45 * side * (rng.random() < .75) + rng.uniform(-.22, .2); d = -er * (.75 - 1.15 * side) + np.array([0, -1.0 + .25 * side, 0]); 
            else: big = rng.uniform(.75, 1.2); d = -er * 1.0 + np.array([0, -.55 + .12 * row, 0])
            d = norm(d + rng.normal(0, .13, 3)); L = ln * big; W = w * (.8 + .3 * big) * rng.uniform(.9, 1.12); u = norm(np.cross(d, er) if abs(d @ er) < .95 else np.cross(d, [0, 1.0, 0])); v = np.cross(d, u); curl = -er * rng.uniform(.10, .24) if row == 0 else -er * .1 + np.array([0, .14, 0]); root = root - d * .006
            def tooth(nr, ts, rs, VV, FFF, rough=False):
                b = len(VV)
                for t, rad in zip(ts, rs):
                    p = root + d * L * t + curl * L * t * t
                    for a in np.arange(nr) / nr * 2 * np.pi: wob = 1 + (.06 * math.sin(a * 3 + i) + .04 * math.sin(a * 7 + t * 9 + i) if rough else 0); VV.append(p + W * rad * wob * (u * math.cos(a) * .82 + v * math.sin(a)))
                VV.append(root + d * L + curl * L); tp = len(VV) - 1
                for q in range(len(ts) - 1):
                    for a in range(nr): FFF.append((b + q * nr + a, b + q * nr + (a + 1) % nr, b + (q + 1) * nr + (a + 1) % nr, b + (q + 1) * nr + a))
                for a in range(nr): FFF.append((b + (len(ts) - 1) * nr + a, b + (len(ts) - 1) * nr + (a + 1) % nr, tp))
            m0 = len(V); tt = np.linspace(0, .97, 15); tooth(16, tt, np.sqrt(np.maximum(1 - tt ** 1.7, 0)) * (.92 + .16 * np.sin(np.minimum(tt * 5, 3.1))), V, FF, True); info += [(k // 16 / 15 if k < 16 * 15 else 1.0, i + row * 100, row) for k in range(len(V) - m0)]
            tooth(5 if row < 2 else 4, (0, .5) if row < 2 else (.12,), (1.0, .82) if row < 2 else (1.0,), V2, F2)
            if row < 2 and (row == 0 or i % 2 == 0): tooth(3, (.05,), (1.15,), V3, F3)
    T = new('hi_teeth', V, FF); info = np.array(info, float); Pt = np.array(V); t = info[:, 0]; fn = fbm(Pt, 210, 3, 4); st = np.array([noise.noise(Vector((p[0] * 500, p[1] * 60, p[2] * 500))) for p in Pt]); T.data.vertices.foreach_set('co', (Pt + normals(T) * (.0006 * fn + .0003 * st)[:, None]).ravel()); T.data.update()
    ivory, yel, root, gumc = lin((236, 214, 158)), lin((206, 166, 96)), lin((122, 74, 40)), lin((74, 16, 16)); tone = np.array([math.sin(q * 12.9898) * .5 + .5 for q in info[:, 1]]); m = np.clip(ss(t, .12, .62) + .25 * fn - .25 * (tone - .5), 0, 1)[:, None]; col = yel * (1 - m) + ivory * m; k = (1 - ss(t + .10 * fn, .08, .34))[:, None]; col = col * (1 - k) + root * k; k = (1 - ss(t + .05 * fn, .04, .13))[:, None]; col = col * (1 - k) + gumc * k; k = (info[:, 2] * .17)[:, None]; col = col * (1 - k) + lin((92, 40, 26)) * k; col *= (1 - .3 * np.clip(-st, 0, 1))[:, None]
    paint(T, np.clip(col, 0, 1), np.clip(.30 + .14 * fn + .15 * (1 - t), .18, .7)); T.data.materials.append(mat('tooth')); TL = new('teeth', V2, F2); TF = new('teeth_far', V3, F3)
    for o in (lo, fr, TL, TF, h, T): b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.triangulate(b, faces=b.faces) if not o.name.startswith('hi_') else None; b.to_mesh(o.data); b.free()
    [o.data.flip_normals() for o in (h, lip_, lo, fr)]   # (the grid is wound from the back)
    return dict(hi=[h, T], lo=[lo, TL], far=[fr, TF], y=YC, lip=lip_, ring=seg[0])
# ---------------------------------------------------------------- the hands: long, dry, every bone showing; talons of black horn, gold on the thumb and first finger
def hand(W, S, tris=1150, far=230, voxel=.0019, size=1.0, d=(.30, -.58, -.76), seed=1, arm=None, foot=None):
    """W: the wrist; S: +1 its left, -1 its right; d: the way the back of the hand runs (out, forward -, up)."""
    r = np.random.default_rng(seed); W = np.asarray(W, float); f = norm(np.array([d[0] * S, d[1], d[2]])); b = np.array([.10 * S, -.75, .60]); b = norm(b - f * (b @ f)); sd = np.cross(f, b); sd = sd if sd[0] * S < 0 else -sd   # sd: towards the thumb (the body's middle)
    at = lambda x, y, z: W + (f * x + sd * y + b * z) * size; P = Soup(); C = []; L = Soup(); bones = []; up = (lambda t: W + norm(arm) * t) if arm is not None else (lambda t: at(-t, 0, 0))
    if foot is not None:   # the same dead thing as the hand: a bare shin, long toes that grip, a black claw on each. W: the ankle; foot: the knee
        f = norm(np.array([d[0] * S, d[1], 0.0])); b = np.array([0, 0, 1.0]); sd = np.array([-S * 1.0, 0, 0]); sd = norm(sd - f * (sd @ f)); at = lambda x, y, z: W + f * x + sd * y + b * z; Kn = np.asarray(foot, float); leg = lambda t: W + (Kn - W) * t
        P.tube([leg(.86), leg(.72) + f * -.012, leg(.52) - f * .010, leg(.30), leg(.12), leg(0), at(0, 0, -.03)], [.050, .056, .046, .031, .027, .031, .034], 14, flat=1.15); P.tube([leg(.86) + f * .036, leg(.5) + f * .032, leg(.14) + f * .022], [.017, .015, .012], 8); P.tube([leg(.55) - f * .045, leg(.25) - f * .038, at(-.046, 0, -.06)], [.022, .012, .014], 8)   # shin bone, heel string
        P.ball(at(.004, .034, .002), .0165); P.ball(at(-.006, -.035, -.008), .0165); P.ball(at(-.045, 0, -.108), np.array([.031, .038, .036])); P.ball(at(.055, .004, -.072), np.stack([.078, .034, .036]), np.stack([norm(f - b * .32), sd, norm(b + f * .32)])); P.tube([at(-.04, -.004, -.118), at(.05, -.010, -.120), at(.15, -.002, -.122)], [.026, .024, .024], 10, flat=.8)
        for i, (x, y, ln, claw) in enumerate(((.160, .043, .110, .056), (.172, .018, .138, .054), (.166, -.005, .128, .050), (.154, -.026, .110, .046), (.138, -.045, .090, .040))):
            k0 = at(x, y, -.108 + .006 * (i == 0)); w = 1.25 if i == 0 else 1 - .05 * i; P.tube([at(.02, y * .45, -.030), at(x * .55, y * .8, -.066), k0 + b * .006], [.0105, .0095, .0125], 8); P.ball(k0, .0175 * w); p, ang, sp, pts, rad, nodes = k0, math.radians(20 + r.uniform(-4, 6)), y * 2.4 + r.uniform(-.05, .05), [k0], [.0150 * w], [k0]
            for part, (q, db) in enumerate(((.42, 0), (.33, -38), (.25, -20))):
                ang += math.radians(db); dd = norm(f * math.cos(ang) + b * math.sin(ang) + sd * sp); L0 = ln * q
                for t, w_ in ((.25, .0112), (.6, .0104), (1.0, .0140 - .0012 * part)): pts.append(p + dd * L0 * t); rad.append(w_ * w)
                p = p + dd * L0; P.ball(p, .0142 * w * (1 - .05 * part)) if part < 2 else P.ball(p, .0102 * w); nodes.append(p)
            P.tube(pts, rad, 10); C.append((p - dd * .010, norm(dd + b * .30), ang, claw, .0092 * w, False, sp)); bones.append(nodes)
        L.tube([leg(.86), leg(.3), leg(0)], [.056, .033, .036], 4); L.tube([at(-.07, 0, -.10), at(.06, 0, -.085), at(.17, 0, -.108), at(.30, -.005, -.135)], [.036, .046, .044, .022], 4, flat=.7)
    else:
        P.tube([up(.17), up(.09), at(-.02, .0, .002), at(.02, 0, .002)], [.034, .031, .034, .036], 14, u0=b, flat=.72)   # the forearm's end, up inside the sleeve
        P.ball(at(0, .0, .004), np.array([.036, .024, .034]), np.stack([sd, b, f])); P.ball(at(-.012, -.032, .008), .0145)   # the wrist and its knob
        P.ball(at(.075, -.004, -.004), np.array([.050, .021, .085]), np.stack([sd, b, f])); P.ball(at(.055, .034, -.012), np.array([.021, .018, .045]), np.stack([norm(sd + f * .2), b, norm(f + sd * .35)]))
        spec = [(.156, .047, 0, .205, 14, .110), (.166, .015, 1, .226, 18, .118), (.158, -.017, 2, .212, 22, .112), (.140, -.045, 3, .172, 26, .095)]
        for x, y, i, ln, bend, claw in spec:
            k0 = at(x, y, .006 - .004 * abs(i - 1.2)); P.tube([at(.012, y * .45, .012), at(x * .55, y * .8, .019), k0 + b * .004], [.0105, .0095, .0125], 8); P.ball(k0 + b * .003, np.array([.0165, .0175, .0165]) * (1 - .06 * i))   # the bone in the back of the hand, the knuckle
            ang = math.radians(bend + r.uniform(-5, 5)); sp = (y * 1.9) + r.uniform(-.03, .03); p = k0; pts, rad = [p], [.0142]; nodes = [p]
            for part, (q, db) in enumerate(((.46, 0), (.31, 33), (.23, 24))):
                ang += math.radians(db + r.uniform(-4, 4)); dd = norm(f * math.cos(ang) - b * math.sin(ang) + sd * sp); L0 = ln * q * size
                for t, w in ((.18, .0112), (.5, .0098), (.82, .0108), (1.0, .0142 - .0012 * part)): pts.append(p + dd * L0 * t + b * .004 * math.sin(t * 3.14)); rad.append(w * (1 - .07 * i) * (1 - .06 * part))
                p = p + dd * L0; P.ball(p, np.array([.0138, .0148, .0138]) * (1 - .08 * i) * (1 - .05 * part)) if part < 2 else P.ball(p, .0098); nodes.append(p)
            P.tube(pts, rad, 10); C.append((p - dd * .012, dd, ang, claw * .80, .0092 * (1 - .05 * i), i == 0, sp)); bones.append(nodes)
            L.tube([k0 - f * .02, nodes[1], nodes[2], nodes[3]], [.017, .0145, .0130, .011], 4)
        k0 = at(.045, .044, -.006); dd = norm(f * .62 + sd * .74 - b * .25); p1 = k0 + dd * .075; d2 = norm(f * .92 + sd * .28 - b * .32); p2 = p1 + d2 * .062; d3 = norm(f * .97 - sd * .05 - b * .38); p3 = p2 + d3 * .040
        P.tube([k0, (k0 + p1) / 2, p1, (p1 + p2) / 2, p2, (p2 + p3) / 2, p3], [.021, .016, .0165, .0118, .0145, .011, .0096], 10); P.ball(p1, .0178); P.ball(p2, .0150); P.ball(p3, .0098); C.append((p3 - d3 * .012, d3, math.radians(24), .085, .0092, True, -.05)); L.tube([k0, p1, p2, p3], [.024, .018, .015, .011], 4)
        L.tube([up(.16), at(-.02, 0, .002), at(.07, 0, 0), at(.16, 0, .002)], [.034, .036, .046, .046], 6, u0=b, flat=.55)
    h = new('hi_hand', P.V, P.F); apply(h, 'REMESH', mode='VOXEL', voxel_size=voxel); apply(h, 'SMOOTH', factor=.55, iterations=5); lo = h.copy(); lo.data = h.data.copy(); lo.name = 'hand'; bpy.context.scene.collection.objects.link(lo)
    ncl = len(C) * 26; apply(lo, 'DECIMATE', ratio=(tris - ncl) / sum(len(p.vertices) - 2 for p in lo.data.polygons), use_collapse_triangulate=True)
    # skin: dead, drawn tight, bruised between the bones, tendons and veins standing
    Q, N, E = verts(h), normals(h), edges(h); fine = fbm(Q, 230, 4, 3 + S); mot = fbm(Q, 26, 4, 8 * S); med = fbm(Q, 70, 3, 5); wr = np.array([noise.noise(Vector(q * 60 + noise.noise_vector(Vector(q * 90)) * .4)) for q in Q]); vein = 1 - ss(np.abs(np.array([noise.noise(Vector(q * 24 + noise.noise_vector(Vector(q * 40)) * .5 + Vector((9, 0, S)))) for q in Q])), .0, .06); cr = 1 - ss(np.abs(wr), 0, .06)
    back = ss(N @ b, -.1, .5); h.data.vertices.foreach_set('co', (Q + N * (.0006 * fine + .0011 * med + .0012 * vein * back - .0007 * cr)[:, None]).ravel()); h.data.update(); cv = np.clip(cavity(h, 12) / .0013, -1, 1); prox = np.clip(((Q - W) @ f) / .4, 0, 1)
    pale, grey, bru, dk, red = lin((156, 136, 128)), lin((112, 96, 97)), lin((72, 52, 66)), lin((38, 27, 30)), lin((104, 42, 40)); m = np.clip(.45 + .40 * mot + .55 * cv + .22 * fine, 0, 1)[:, None]; col = grey * (1 - m) + pale * m; k = np.clip(ss(mot + .35 * med, .05, -1.0) * .95 + vein * back * .30, 0, .85)[:, None]; col = col * (1 - k) + bru * k; k = (ss(cv, .35, .95) * .22)[:, None]; col = col * (1 - k) + red * k; k = np.clip(-cv * .85 + .35 * cr, 0, .9)[:, None]; col = col * (1 - k) + dk * k; k = (ss(prox, .72, 1.0) * .55)[:, None]; col = col * (1 - k) + dk * k
    paint(h, np.clip(col, 0, 1), np.clip(.60 + .12 * fine - .1 * m[:, 0], .3, .9)); h.data.materials.clear(); h.data.materials.append(mat('dead')); V, F, VL, FL, T, G = [], [], [], [], [], []
    for p, dd, ang, ln, w, gold, sp in C:
        dn = norm(-b * .9 + f * .1 - np.array([0, 0, .35])); side = np.cross(dd, dn); side = norm(side)
        def horn(nr, ts, VV, FF, note=None):
            b0 = len(VV)
            for t in ts:
                c = p + dd * ln * t + dn * ln * .42 * t * t; rad = w * (1.12 if gold and t < .3 else 1.0) * max(1 - t, 0) ** .62; tn = norm(dd + dn * .84 * t); u = np.cross(side, tn)
                for a in np.arange(nr) / nr * 2 * np.pi: VV.append(c + rad * (side * math.cos(a) * .82 + u * math.sin(a))); note.append((t, gold)) if note is not None else 0
            VV.append(p + dd * ln + dn * ln * .42); note.append((1, gold)) if note is not None else 0; tp = len(VV) - 1
            for q in range(len(ts) - 1):
                for a in range(nr): FF.append((b0 + q * nr + a, b0 + q * nr + (a + 1) % nr, b0 + (q + 1) * nr + (a + 1) % nr, b0 + (q + 1) * nr + a))
            for a in range(nr): FF.append((b0 + (len(ts) - 1) * nr + a, b0 + (len(ts) - 1) * nr + (a + 1) % nr, tp))
        horn(20, np.linspace(0, .97, 26), V, F, T); horn(4, (0, .38, .72), VL, FL); horn(3, (.08,), L.V, L.F) if foot is None else None
    c = new('hi_claws', V, F); T = np.array(T, float); Pc = np.array(V); fn = fbm(Pc, 260, 3, 1); st = np.array([noise.noise(Vector((q[0] * 420, q[1] * 60, q[2] * 60))) for q in Pc]); c.data.vertices.foreach_set('co', (Pc + normals(c) * (.0005 * fn + .0003 * st)[:, None]).ravel()); c.data.update(); t = T[:, :1]; horn_ = lin((30, 25, 26)) * (1 - t) + lin((16, 13, 15)) * t; horn_ = horn_ + lin((120, 96, 72)) * (.28 * np.clip(st, 0, 1) * (1 - t[:, 0]))[:, None]; gold_ = lin((196, 146, 42)) * np.clip(.62 + .5 * fn + .5 * t[:, 0], .15, 1.25)[:, None]; gr = np.clip(-fn * 1.2 + .25 * (1 - t[:, 0]) - .1, 0, .8)[:, None]; gold_ = gold_ * (1 - gr) + lin((58, 36, 14)) * gr; paint(c, np.clip(np.where(T[:, 1:] > 0, gold_, horn_), 0, 1), np.where(T[:, 1] > 0, .30, .34) + .1 * fn); c.data.materials.append(mat('horn'))
    cl = new('claws', VL, FL); fr = new('hand_far', L.V, L.F)
    for o in (cl, fr): b_ = bmesh.new(); b_.from_mesh(o.data); bmesh.ops.triangulate(b_, faces=b_.faces); bmesh.ops.recalc_face_normals(b_, faces=b_.faces); b_.to_mesh(o.data); b_.free()
    knuckle = np.mean([n[0] for n in bones], 0); tipm = np.mean([n[3] for n in bones], 0); return dict(hi=[h, c], lo=[lo, cl], far=[fr], wrist=W, knuckle=knuckle, tip=tipm)
