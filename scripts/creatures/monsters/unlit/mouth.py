# blender -b --factory-startup -P mouth.py -- <full.glb> <fix dir> <out.blend> : the Unlit's face made whole.
# The generator turns its teeth to mush, so the mouth is cut out of the shape along the slit seen in the picture and built again: a rolled black lip,
# wet gums, a throat, and every tooth of the picture as its own little wedge at its own place. Works in the generated shape's own space (about 1 tall).
import bpy, bmesh, sys, numpy as np, math, os
from mathutils import Vector, noise
src, fx, out = sys.argv[sys.argv.index('--') + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene
body = max([o for o in S.objects if o.type == 'MESH'], key=lambda o: len(o.data.vertices)); bpy.context.view_layer.objects.active = body; body.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); body.name = 'hi_body'
FP = np.load(fx + '/front_Position.npy'); D0 = 1.8660254; F0 = 1024 / math.tan(math.radians(15))
# picture (960x1248) -> the generator's 2048 view, as ov.py crops it
import json; bb = json.load(open(fx + '/bbox.json')); x0, x1, y0, y1 = bb; cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; h = int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10); K = 1024 / h
px = lambda u, v: (K * (u - (cx - h)), K * (v - (cy - h)))
P8 = lambda u, v: (455 + u / 8, 80 + v / 8)      # the enlargement the points below were read off
def ray(u, v, y): d = y + D0; a, b = px(*P8(u, v)); return np.array([(a - 1023.5) * d / F0, y, -(b - 1023.5) * d / F0])
def surf(u, v, r=3):
    a, b = [int(round(q)) for q in px(*P8(u, v))]; q = FP[b - r : b + r + 1, a - r : a + r + 1].reshape(-1, 3); q = q[np.abs(q).sum(1) > 0]; return float(np.median(q[:, 1])) if len(q) else None
RIM = [(300, 104), (352, 116), (400, 160), (438, 220), (462, 300), (475, 400), (479, 520), (475, 640), (470, 760), (462, 860), (450, 950), (432, 1030), (408, 1098), (376, 1150), (340, 1180), (300, 1190), (262, 1176), (228, 1138), (202, 1080), (180, 1010), (160, 920), (144, 820), (130, 700), (121, 580), (117, 470), (121, 370), (138, 270), (170, 190), (215, 132), (258, 108)]
TEETH = [(272, 160, 280, 246, 46), (222, 196, 238, 296, 44), (166, 262, 212, 332, 36), (150, 342, 212, 386, 38), (138, 398, 207, 464, 38), (134, 486, 194, 526, 30), (130, 566, 186, 588, 24), (130, 636, 192, 656, 28), (140, 722, 213, 736, 50), (142, 795, 218, 812, 44), (156, 885, 232, 880, 42), (168, 950, 240, 941, 42), (184, 1012, 249, 998, 42), (206, 1084, 250, 1034, 42), (258, 1150, 271, 1064, 44), (318, 1166, 312, 1070, 38), (366, 1146, 347, 1080, 36),
         (342, 156, 322, 248, 42), (400, 176, 362, 269, 44), (446, 230, 380, 316, 46), (462, 334, 390, 372, 50), (474, 420, 400, 450, 46), (476, 522, 408, 520, 44), (468, 612, 414, 612, 32), (462, 696, 400, 690, 30), (462, 752, 393, 745, 34), (458, 818, 389, 815, 36), (450, 880, 388, 872, 32), (440, 948, 384, 924, 40), (424, 1022, 373, 979, 40), (402, 1086, 364, 1046, 42)]
rim = np.array(RIM, float)
def smooth_loop(p, n):   # an even, rounder loop through the points
    q = np.vstack([p, p[:1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = np.linspace(0, s[-1], n, endpoint=False); r = np.stack([np.interp(t, s, q[:, i]) for i in (0, 1)], 1)
    for _ in range(3): r = .5 * r + .25 * (np.roll(r, 1, 0) + np.roll(r, -1, 0))
    return r
N = 40; rim = smooth_loop(rim, N); mid = np.array([300, 640.]); axis = lambda p: np.stack([np.full(len(p), 300.) * 0 + mid[0], np.clip(p[:, 1], 330, 960)], 1)   # each point's own centre, along the slit
out_ = rim - axis(rim); out_ /= np.linalg.norm(out_, axis=1, keepdims=True)
# the surface just outside the slit, all round, evened out
Y = np.array([surf(*(rim[i] + out_[i] * 16)) or np.nan for i in range(N)]); Y = np.where(np.isfinite(Y), Y, np.nanmedian(Y))
for _ in range(6): Y = .4 * Y + .3 * (np.roll(Y, 1) + np.roll(Y, -1))
Y2 = np.array([surf(*(rim[i] + out_[i] * 40)) or np.nan for i in range(N)]); Y2 = np.where(np.isfinite(Y2), Y2, Y + .002)
for _ in range(6): Y2 = .4 * Y2 + .3 * (np.roll(Y2, 1) + np.roll(Y2, -1))
SL = np.clip((Y2 - Y) / 24, -1e-4, 1.6e-4); lie = lambda e: np.clip(e, -5, 40) - 16   # how the skin falls away from the slit, so that the lip lies on it
print('[mouth] rim depth', Y.min().round(4), Y.max().round(4)); U = 1 / 640 / 8   # a metre-ish step: one unit of the enlargement in shape space
U = float(np.linalg.norm(ray(400, 600, Y.mean()) - ray(300, 600, Y.mean())) / 100); print('[mouth] one unit', U)
# ---- cut the generator's own mouth out
def inside(q, poly):
    x, y = q[:, 0], q[:, 1]; r = np.zeros(len(q), bool); a = poly; b = np.roll(poly, -1, 0)
    for (x1_, y1_), (x2_, y2_) in zip(a, b): c = ((y1_ > y) != (y2_ > y)); r ^= c & (x < (x2_ - x1_) * (y - y1_) / (y2_ - y1_ + 1e-12) + x1_)
    return r
me = body.data; V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); d = V[:, 1] + D0; q8 = np.stack([((V[:, 0] * F0 / d + 1023.5) / K + cx - h - 455) * 8, ((-V[:, 2] * F0 / d + 1023.5) / K + cy - h - 80) * 8], 1)
hole = inside(q8, rim + out_ * 13) & (V[:, 1] < Y.mean() + float(os.environ.get('CUT', '.05')))
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); kill = [f for f in bm.faces if all(hole[v.index] for v in f.verts)]; print('[mouth] faces cut', len(kill), 'of', len(bm.faces)); bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(me); bm.free()
# what the generator had painted round its own mouth is not lip: the skin next to the new one is tar
V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); d = V[:, 1] + D0; q8 = np.stack([((V[:, 0] * F0 / d + 1023.5) / K + cx - h - 455) * 8, ((-V[:, 2] * F0 / d + 1023.5) / K + cy - h - 80) * 8], 1); far_ = np.full(len(V), 1e3); near_ = np.where((np.abs(q8 - mid) < [320, 720]).all(1) & (V[:, 1] < Y.mean() + .06))[0]; rd = smooth_loop(np.array(RIM, float), 300); far_[near_] = np.sqrt(((q8[near_][:, None] - rd[None]) ** 2).sum(-1)).min(1); f_ = np.clip((62 - far_) / 32, 0, 1)
at = me.attributes.new('lipskin', 'FLOAT', 'POINT'); at.data.foreach_set('value', (f_ * f_ * (3 - 2 * f_)).astype(np.float32))
for m in {s_.material for s_ in body.material_slots}:
    nt = m.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); l = b.inputs['Base Color'].links[0].from_socket; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; w = nt.nodes.new('ShaderNodeAttribute'); w.attribute_name = 'lipskin'; nt.links.new(w.outputs['Fac'], x.inputs[0]); nt.links.new(l, x.inputs[6]); x.inputs[7].default_value = (.030, .025, .027, 1); nt.links.new(x.outputs[2], b.inputs['Base Color'])
# ---- paint: flesh and bone
rng = np.random.default_rng(7)
def fbm(w_, h_, sx, sy, seed):
    g = np.zeros((h_, w_)); 
    for o in range(5):
        k = 2 ** o; nx, ny = max(2, int(w_ / sx * k)), max(2, int(h_ / sy * k)); r = np.random.default_rng(seed + o).random((ny + 1, nx)); r = np.hstack([r, r[:, :1]]); X = np.linspace(0, nx, w_, endpoint=False); Yy = np.linspace(0, ny - 1e-6, h_); i, j = X.astype(int), Yy.astype(int); fx_, fy = X - i, Yy - j; fx_, fy = fx_ * fx_ * (3 - 2 * fx_), (fy * fy * (3 - 2 * fy))[:, None]
        g += ((r[j][:, i] * (1 - fx_) + r[j][:, i + 1] * fx_) * (1 - fy) + (r[j + 1][:, i] * (1 - fx_) + r[j + 1][:, i + 1] * fx_) * fy) / 2 ** o
    return g / 1.9375
def image(name, a, data=False):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0]); 
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([np.clip(a if a.ndim == 3 else np.repeat(a[..., None], 3, 2), 0, 1), np.ones(a.shape[:2])]).astype(np.float32).ravel()); im.pack(); return im
def mat(name, col, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for k, a, dat in (('Base Color', col, False), ('Roughness', rough, True)):
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image(name + k[0], a, dat); m.node_tree.links.new(t.outputs['Color'], b.inputs[k])
    return m
# rings of the mouth from the skin inwards: (units outside the slit's edge or, below 0, inside it; share of the way to the slit's middle; units deep; colour; roughness)
RINGS = [(30, 0, 16, (.155, .14, .14), .5), (15, 0, -5, (.115, .10, .105), .34), (5, 0, -9, (.085, .065, .075), .25), (-5, 0, -2, (.13, .045, .055), .2), (-14, 0, 12, (.40, .085, .085), .2), (-30, 0, 18, (.47, .11, .10), .2), (-48, 0, 44, (.27, .038, .042), .28), (-62, .12, 130, (.085, .011, .014), .7), (-62, .45, 250, (.018, .003, .004), .95), (-62, .80, 340, (.004, .001, .001), 1.)]
W_, H_ = 1024, 512; f1, f2, f3 = fbm(W_, H_, 26, 120, 1), fbm(W_, H_, 90, 90, 9), fbm(W_, H_, 12, 14, 17); t = np.linspace(0, len(RINGS) - 1, H_)
C = np.stack([np.interp(t, range(len(RINGS)), [r[3][i] for r in RINGS]) for i in range(3)], 1)[:, None] * np.ones((1, W_, 1)); fl = np.clip((t - 2.6) / 1, 0, 1)[:, None]; C = C * (1 + fl[..., None] * (1.1 * (f1[..., None] - .5) + .8 * (f2[..., None] - .5)) + (1 - fl[..., None]) * .5 * (f3[..., None] - .5)); C[..., 2] += fl * np.clip(f2 - .55, 0, 1) * .25; ye = fl * np.clip(f3 - .62, 0, 1) * np.clip((6 - t) / 2, 0, 1)[:, None]; C += ye[..., None] * np.array([1.1, .8, .5])
R_ = np.interp(t, range(len(RINGS)), [r[4] for r in RINGS])[:, None] + .12 * (f3 - .5); flesh = mat('flesh', C, R_)
def build(name, v, f, uv, m):
    d_ = bpy.data.meshes.new(name); d_.from_pydata([tuple(map(float, x)) for x in v], [], f); d_.materials.append(m); d_.polygons.foreach_set('use_smooth', [True] * len(d_.polygons)); l = d_.uv_layers.new(name='UVMap')
    for p in d_.polygons:
        for k, li in enumerate(p.loop_indices): l.data[li].uv = uv[p.index][k]
    o = bpy.data.objects.new(name, d_); S.collection.objects.link(o); return o
def loft(name, n, rings):
    rm = smooth_loop(np.array(RIM, float), 160); ax = axis(rm); o_ = rm - ax; o_ /= np.linalg.norm(o_, axis=1, keepdims=True); around = lambda q: np.interp(np.linspace(0, N, 160, endpoint=False), np.arange(N + 1), np.r_[q, q[0]]); yy, sl = around(Y), around(SL); pick = np.linspace(0, 160, n, endpoint=False).astype(int); v, f, uv = [], [], []
    for j in rings:
        e, c, dep, _, _ = RINGS[j]
        for i in pick:
            p = rm[i] + o_[i] * e; p = p * (1 - c) + ax[i] * c; wob = 1 + (.0 if j < 4 else .10 * math.sin(i * .9 + j)); v.append(ray(p[0], p[1], (yy[i] + sl[i] * lie(e)) * (1 - c) + yy.mean() * c + dep * U * wob))
    for a in range(len(rings) - 1):
        for i in range(n): k = (i + 1) % n; f.append((a * n + i, a * n + k, (a + 1) * n + k, (a + 1) * n + i)); u0, u1 = pick[i] / 160, (pick[i + 1] if i + 1 < n else 160) / 160; z0, z1 = rings[a] / (len(RINGS) - 1), rings[a + 1] / (len(RINGS) - 1); uv.append([(u0, z0), (u1, z0), (u1, z1), (u0, z1)])
    L = (len(rings) - 1) * n; f.append(tuple(L + i for i in range(n))); uv.append([(.5, 1)] * n); return build(name, v, f, uv, flesh)
hm = loft('hi_mouth', 160, range(10)); lm = loft('lo_mouth', 32, (0, 1, 3, 4, 6, 7, 9)); fm = loft('far_mouth', 16, (0, 2, 5, 9))
# teeth: a strip of the picture each: bone that yellows and reddens towards the gum
nT = len(TEETH); tw = 32; A = np.zeros((128, nT * tw, 3)); s_ = np.linspace(0, 1, 128)[:, None]; g1, g2 = fbm(nT * tw, 128, 10, 60, 31), fbm(nT * tw, 128, 30, 30, 41)
for i in range(nT):
    old = rng.random(); tip = np.array([.80, .745, .60]) * (1 - .10 * old); mid_ = np.array([.74, .62, .42]) * (1 - .18 * old); root = np.array([.42, .15, .085]); c = np.where(s_ < .32, root + (mid_ - root) * np.clip((s_ - .12) / .2, 0, 1), mid_ + (tip - mid_) * np.clip((s_ - .32) / .4, 0, 1)); A[:, i * tw : (i + 1) * tw] = c[:, None]
A *= 1 + .42 * (g1[..., None] - .5) + .25 * (g2[..., None] - .5); bone = mat('bone', A, .16 + .22 * g2)
def teeth(name, sides, prof):
    v, f, uv = [], [], []
    for i, (u0, v0, u1, v1, w) in enumerate(TEETH):
        a_, b_ = np.array([u0, v0], float), np.array([u1, v1], float); L = np.linalg.norm(b_ - a_); dr = (b_ - a_) / L; sd = np.array([-dr[1], dr[0]]); j = np.argmin(np.linalg.norm(rim - a_, axis=1)); a_ = a_ - out_[j] * max(0, (a_ - rim[j]) @ out_[j] + 13); L = np.linalg.norm(b_ - a_);  y0 = Y[j] + SL[j] * lie(-5); b0 = len(v); r = np.random.default_rng(100 + i); lean = r.uniform(-5, 5)
        for s, wd, th, dep in prof:
            c = a_ + dr * L * s
            for k in range(sides):
                an = 2 * math.pi * (k + .5) / sides; cs, sn = math.cos(an), math.sin(an); q = 1 / max(abs(cs), abs(sn)) ** .55 if sides > 4 else 1.35; p = c + sd * cs * q * wd * w * .5; v.append(ray(p[0], p[1], y0 + (dep + lean * s + sn * q * th * w * .5) * U))
        for m in range(len(prof) - 1):
            for k in range(sides): k2 = (k + 1) % sides; f.append((b0 + m * sides + k, b0 + m * sides + k2, b0 + (m + 1) * sides + k2, b0 + (m + 1) * sides + k)); ua, ub = (i + .1 + .8 * k / sides) / nT, (i + .1 + .8 * (k + 1) / sides) / nT; uv.append([(ua, max(0, prof[m][0])), (ub, max(0, prof[m][0])), (ub, prof[m + 1][0]), (ua, prof[m + 1][0])])
        t0 = b0 + (len(prof) - 1) * sides; f.append(tuple(t0 + k for k in range(sides))); uv.append([((i + .5) / nT, .97)] * sides)
    return build(name, v, f, uv, bone)
ht = teeth('hi_teeth', 12, [(-.25, .9, .8, 38), (.0, 1.0, .9, 23), (.25, 1.06, .92, 15), (.55, 1.04, .8, 10), (.8, .88, .58, 7), (.94, .66, .36, 6), (1.0, .42, .16, 6)]); lt = teeth('lo_teeth', 4, [(-.12, .92, .8, 30), (.5, 1.02, .82, 11), (1.0, .58, .26, 6)]); ft = teeth('far_teeth', 3, [(-.1, 1.15, .9, 22), (1.0, .5, .3, 6)])
def needles(name, sides, rings=((0, 1.1, 0, .12), (.55, .66, 8, .55)), n=22):   # a second row behind the first, seen only when the face comes apart: long uneven fangs in the throat, hooked towards you
    rm = smooth_loop(np.array(RIM, float), n * 4)[::4]; ax = axis(rm); o_ = rm - ax; o_ /= np.linalg.norm(o_, axis=1, keepdims=True); yy = np.interp(np.linspace(0, N, n, endpoint=False), np.arange(N + 1), np.r_[Y, Y[0]]); v, f, uv = [], [], []
    for i in range(n):
        r = np.random.default_rng(500 + i); b_ = (rm[i] - o_[i] * 46) * .94 + ax[i] * .06; L = r.uniform(112, 142) if i % 2 else r.uniform(66, 92); w = r.uniform(52, 62) * (1 if i % 2 else .78); sd = np.array([-o_[i][1], o_[i][0]]); tp = b_ - o_[i] * L + sd * r.uniform(-14, 14); d0 = 122 + r.uniform(-8, 8); b0 = len(v); t0 = i % nT
        for s, k_, fw, _ in rings:
            for k in range(sides): an = 2 * math.pi * (k + .5) / sides; c = b_ * (1 - s) + tp * s + sd * math.cos(an) * w * .5 * k_; v.append(ray(c[0], c[1], yy[i] + (d0 - fw + math.sin(an) * w * .5 * k_) * U))
        v.append(ray(tp[0], tp[1], yy[i] + (d0 - 46) * U))
        for k in range(sides):
            k2 = (k + 1) % sides; ua, ub = (t0 + .1 + .8 * k / sides) / nT, (t0 + .1 + .8 * (k + 1) / sides) / nT; m = len(rings) - 1; g = b0 + m * sides
            if m: f.append((b0 + k, b0 + k2, g + k2, g + k)); uv.append([(ua, rings[0][3]), (ub, rings[0][3]), (ub, rings[1][3]), (ua, rings[1][3])])
            f.append((g + k, g + k2, g + sides)); uv.append([(ua, rings[m][3]), (ub, rings[m][3]), ((ua + ub) / 2, .97)])
    return build(name, v, f, uv, bone)
def join(a, b): bpy.ops.object.select_all(action='DESELECT'); a.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active = a; bpy.ops.object.join(); return a
ht = join(ht, needles('hn', 12)); lt = join(lt, needles('ln', 4)); ft = join(ft, needles('fn', 3, ((0, 1.25, 0, .3),)))
for o in (hm, lm, fm, ht, lt, ft):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); 
    if 'mouth' in o.name:   # an open bag seen from inside: it has to face the front
        n_ = sum((x.normal.y * x.calc_area() for x in b.faces if abs(x.normal.y) > .5)); 
        if n_ > 0: bmesh.ops.reverse_faces(b, faces=b.faces)
    if o.name[:2] != 'hi': bmesh.ops.triangulate(b, faces=b.faces)
    b.to_mesh(o.data); b.free(); print('[mouth]', o.name, len(o.data.polygons), 'faces')
np.savez(os.path.dirname(os.path.abspath(out)) + '/mouth.npz', rim=np.array([ray(*rim[i], Y[i]) for i in range(N)]))   # the slit's edge in shape space, for the weights
bpy.ops.wm.save_as_mainfile(filepath=out)
