# blender -b --factory-startup -P con_back.py -- full.glb cut2.png out.glb : the generator could not see the back and left it bare, with the shroud
# looking like a nappy. Copies of the giant's own heads and arms are sunk into its back, and the shroud there is soaked in soil and old blood.
import bpy, bmesh, sys, math, numpy as np; from mathutils import Vector, Matrix, noise; from mathutils.bvhtree import BVHTree
src, cut, out = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; m = [o for o in S.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = m; m.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); me = m.data; MAT = me.materials[0]
im = bpy.data.images.load(cut); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); A = a.reshape(h, w, 4)[::-1, :, 3] > .8; ys, xs = np.where(A); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; half = int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10); f = 1024 / math.tan(math.radians(15)); bpy.data.images.remove(im)
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); T = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(p.vertices) for p in me.polygons]); H = np.ptp(P[:, 2]); Z0 = P[:, 2].min(); pxl = 1.8 * half / 1024 / f   # metres (model units) a picture pixel covers, about
F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3); C = P[F].mean(1); px = 1.78 / (f * half / 1024)
def front(u, v): u, v = (u - (cx - half)) * 1024 / half, (v - (cy - half)) * 1024 / half; o = Vector((0, -1.8660254, 0)); d = Vector(((u - 1023.5) / f, 1, -(v - 1023.5) / f)).normalized(); q = T.ray_cast(o, d); return q[0], d
WELD = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
def patch(sel, dist, d, r, deep):
    """A copy of some faces as an object of its own: its largest piece only, the ragged rim pushed in along the view so that it ends inside the body."""
    i = np.where(sel)[0]; f = WELD[F[i]]; ids, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3); lab = np.arange(len(ids))
    for _ in range(400):
        q = lab[f].min(1); l2 = lab.copy(); [np.minimum.at(l2, f[:, k], q) for k in range(3)]
        if (l2 == lab).all(): break
        lab = l2
    big = np.bincount(lab).argmax(); keep = set(i[(lab[f] == big).all(1)].tolist())
    b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[x for x in b.faces if x.index not in keep], context='FACES'); d = Vector(d)
    for v in b.verts: u = max(0, min(1, (dist(np.array(v.co)) - .72 * r) / (.4 * r))); v.co += d * (u * u * (3 - 2 * u) * deep * r)
    e = bpy.data.meshes.new('p'); b.to_mesh(e); b.free(); e.materials.append(MAT); return e
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2).mean(1); im0 = next(n for n in MAT.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].links[0].from_node.image; n0 = im0.size[0]; q0 = np.empty(n0 * n0 * 4, np.float32); im0.pixels.foreach_get(q0); LUM = q0.reshape(n0, n0, 4)[(uv[:, 1] * n0).astype(int).clip(0, n0 - 1), (uv[:, 0] * n0).astype(int).clip(0, n0 - 1), :3].mean(1); del q0
E3 = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); LU = LUM.copy()
for _ in range(6): vs = np.bincount(F.ravel(), np.repeat(LU, 3), len(P)) / np.maximum(np.bincount(F.ravel(), minlength=len(P)), 1); LU = vs[F].mean(1)   # each face with the shade of its neighbourhood
HEADS = {'a': (440, 326, 50), 'b': (555, 338, 46), 'c': (362, 268, 50), 'd': (285, 298, 48), 'e': (385, 378, 46), 'f': (618, 298, 44), 'g': (638, 383, 40), 'h': (578, 562, 46), 'k': (365, 930, 46), 'l': (732, 486, 46)}; M = {}
for k, (u, v, r) in HEADS.items(): q, d = front(u, v); R = r * px; c = q + d * R * .8; D = np.linalg.norm(C - np.array(c), axis=1); ax = np.array(d); ce = np.array(c); far = lambda p, ce=ce, ax=ax: np.linalg.norm((p - ce) - ((p - ce) @ ax) * ax); M[k] = (patch((D < R * 1.2) & (LU > .15), far, d, R, 1.7), c, R)
for k, (u0, v0, u1, v1, r) in {'A': (408, 538, 520, 440, 21), 'B': (545, 398, 640, 480, 22), 'C': (150, 482, 150, 660, 24), 'D': (540, 432, 625, 505, 21)}.items():   # arms: what lies round a line down the bone
    (p, d), (q, _) = front(u0, v0), front(u1, v1); R = r * px; p, q = (np.array(x + d * R * .7) for x in (p, q)); e = q - p; t = np.clip((C - p) @ e / (e @ e), 0, 1); D = np.linalg.norm(C - p - t[:, None] * e, axis=1); ax = np.array(d); lat = np.cross(e, ax); lat /= np.linalg.norm(lat); far = lambda x, p=p, e=e, lat=lat, R=R: max(abs((x - p) @ lat), (abs((x - p) @ e / (e @ e) - .5) - .5) * np.linalg.norm(e) + .72 * R); M[k] = (patch((D < R * 1.1) & (LU > .25), far, d, R, 2.2), Vector((p + q) / 2), R)
new = []
def put(k, x, z, roll=0, size=1.0, sink=.62, yaw=0, pitch=0, side=None):
    """Onto the back at x (share of the height, + is its left), z; sunk in by a share of the head's radius."""
    d, c, R = M[k]; o = Vector((x * H, 2, Z0 + z * H)); s = T.ray_cast(o, Vector((0, -1, 0))) if side is None else T.ray_cast(Vector((side * 2, x * H, Z0 + z * H)), Vector((-side, 0, 0)))
    if s[0] is None: print('MISS', k, x, z); return
    n = Vector((0, 1, 0)) if side is None else Vector((side, 0, 0)); n = (n * .55 + s[1] * .45 * (1 if s[1].dot(n) > 0 else -1)).normalized(); rot = Vector((0, -1, 0)).rotation_difference(Vector((n.x, n.y, 0)).normalized()).to_matrix().to_4x4()
    rot = Matrix.Rotation(math.asin(max(-.6, min(.6, n.z))) * .6, 4, Vector((n.y, -n.x, 0)).normalized() * -1) @ rot if abs(n.z) > .05 else rot; spin = Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(yaw), 4, 'Z'); at = s[0] - n * R * size * (sink - .2)
    e = d.copy(); e.transform(Matrix.Translation(at) @ rot @ spin @ Matrix.Scale(size, 4) @ Matrix.Translation(-c)); ob = bpy.data.objects.new('back_' + k, e); S.collection.objects.link(ob); new.append(ob)
for args in ( # upper back and shoulder blades
    ('b', -.150, .720, 14, 1.15), ('a', .010, .735, -10, 1.2), ('c', .145, .712, 18, 1.15), ('h', -.070, .660, -24, 1.15), ('g', .075, .655, 16, 1.3), ('e', -.165, .625, 8, 1.05), ('f', .175, .618, -12, 1.15),
    ('l', -.005, .590, 20, 1.15), ('k', -.095, .560, -16, 1.1), ('d', .100, .558, 10, 1.1),
    # over the shroud and down the legs
    ('b', -.095, .468, 26, 1.1), ('e', .035, .480, -20, 1.05), ('g', .135, .455, 12, 1.15), ('h', -.030, .405, -14, .95), ('l', .085, .385, 30, 1.0), ('c', -.125, .372, -20, .95), ('f', .130, .270, 14, .95), ('a', .155, .130, -8, .85), ('h', -.140, .285, 12, .9), ('k', -.160, .150, 6, .85),
    # the backs of the arms
    ('a', .245, .650, 12, .95), ('e', -.250, .640, -14, .95), ('h', .290, .505, -10, .85), ('g', -.295, .500, 16, .95)): put(*args[:4], args[4] * 1.3, .5)
for args in (('A', .030, .690, 70, 1.1, .7), ('B', -.095, .655, -40, 1.15, .7), ('C', .095, .600, 25, 1.0, .7), ('D', -.020, .525, 95, 1.25, .7), ('A', .070, .505, 15, 1.2, .7), ('C', -.090, .515, -35, 1.0, .7), ('B', .000, .440, 60, 1.2, .7), ('A', -.060, .625, 110, 1.2, .7), ('D', .150, .575, -65, 1.2, .7)): put(*args[:4], args[4] * 1.25, .5)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in new + [m]]; bpy.context.view_layer.objects.active = m; bpy.ops.object.join(); print('faces', len(F), '->', len(m.data.polygons), 'pieces', len(new))
# the shroud behind, and white crumbs of studio background left on the skin
mat = m.data.materials[0]; nt = mat.node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); img = bs.inputs['Base Color'].links[0].from_node.image; N = img.size[0]; B = np.empty(N * N * 4, np.float32); img.pixels.foreach_get(B); B = B.reshape(N, N, 4)
POS = np.load(sys.argv[sys.argv.index('--') + 2].replace('cut2.png', 'maps/POSITION.npy'), mmap_mode='r')[::-1]; X, Y, Z = (np.asarray(POS[..., i]) for i in range(3)); hs = (Z - Z0) / H; c = B[..., :3]; lo, hi = c.min(-1), c.max(-1); on = np.abs(X) + np.abs(Y) + np.abs(Z) > 1e-6
rng = np.random.default_rng(3); g = sum(np.kron(rng.random((k, k)).astype(np.float32), np.ones((N // k, N // k), np.float32)) * 0 for k in (64,)); no = lambda s, o: (np.sin(X * s + o + 2.1 * np.sin(Z * s * .7 + o)) * np.sin(Z * s * 1.3 + 2 * o + 1.7 * np.sin(Y * s * .9)) * .5 + .5).astype(np.float32); n1 = no(38, .3) * .5 + no(90, 1.1) * .3 + no(210, 2.2) * .2
def soft(x, r=20):   # running mean: the picture's colour blocks must not show in the mask
    for ax in (0, 1): q = np.cumsum(np.pad(x, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge'), ax, dtype=np.float64); x = ((np.take(q, range(2 * r + 1, q.shape[ax]), ax) - np.take(q, range(0, q.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return x
cr, cg, cl = soft(c[..., 0]), soft(c[..., 1]), soft(lo)
st = lambda x, p, q: np.clip((x - p) / (q - p), 0, 1); cloth = on * st(.075 - (cr - cg), 0, .03) * st(cl, .24, .34) * st(hs, .355, .375) * st(-hs, -.56, -.54) * st(-np.abs(X), -.165, -.15); back = np.clip((Y + .03) / .07, 0, 1) * cloth; soak = np.clip(.62 + .5 * n1, 0, 1); dirt = np.array([.105, .070, .052], np.float32) * (1 + .5 * (n1 - .5))[..., None]; blood = np.array([.10, .022, .018], np.float32); mix = np.where((n1 > .58)[..., None], blood, dirt); lum = c.mean(-1, keepdims=True); bare = on * np.clip((Y - .02) / .08, 0, 1) * (1 - cloth) * st(n1, .45, .75) * .55; k = np.maximum(back * soak, bare)[..., None]; c = c * (1 - k) + (mix * (.35 + 1.5 * lum)) * k
crumb = on & (lo > .80) & (hi - lo < .07) & (np.abs(X) > .19) & (hs < .62); print('cloth', cloth.mean(), 'crumbs', crumb.mean()); c[crumb] = c[crumb] * .22
B[..., :3] = c; ni = bpy.data.images.new('col', N, N, alpha=False); ni.pixels.foreach_set(B.ravel()); ni.filepath_raw = out.replace('.glb', '_col.png'); ni.file_format = 'PNG'; ni.save(); bs.inputs['Base Color'].links[0].from_node.image = bpy.data.images.load(ni.filepath_raw)
bpy.ops.export_scene.gltf(filepath=out, export_image_format='JPEG', export_jpeg_quality=94, export_tangents=False)
