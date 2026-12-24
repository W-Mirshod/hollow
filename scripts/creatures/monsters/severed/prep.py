# blender -b --factory-startup -P prep.py -- full.glb fixdir full2.glb
# The severed head only: takes off the two wire-like strands under the jaw, smooths the dimples the generator left on the
# skull, and gives the back of the head (which the picture does not show) something to look at: raised veins, bruising,
# and the patch where its scalp was torn off to make the wings. Works in the full model's own units.
import bpy, bmesh, sys, os; sys.path.append(os.path.expanduser('~/blsp'))   # scipy for Blender's python: pip install --target ~/blsp --no-deps scipy==1.13.1
import numpy as np
from mathutils import Vector
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import dijkstra
src, D, out = sys.argv[sys.argv.index('--') + 1:]
rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene; m = next(o for o in S.objects if o.type == 'MESH'); bpy.context.view_layer.objects.active = m; m.select_set(True); bpy.ops.object.transform_apply(); me = m.data
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
sm = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
_h = rng.random(1 << 16)
def noise(p, f, seed=0):
    q = np.asarray(p, np.float64) * f + 100 + seed * 17.3; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _h[((i[:, 0] + dx) * 73856093 ^ (i[:, 1] + dy) * 19349663 ^ (i[:, 2] + dz) * 83492791) & 0xffff]
                r = r + h * (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
    return r * 2 - 1
fbm = lambda p, f, n=3, seed=0: sum(noise(p, f * 2 ** k, seed + k) * .5 ** k for k in range(n))

# ---- strands: walk up each one from its tip until it is no longer thin, cut there, close the end
b = bmesh.new(); b.from_mesh(me)
def cut(tip, reach, wide):
    b.verts.ensure_lookup_table(); P = np.array([v.co for v in b.verts]); n = len(P); q = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    near = np.linalg.norm(P - np.array(tip), axis=1); t0 = near.argmin(); print('tip', near[t0].round(4), P[t0].round(3))
    w = np.array([(q[e.verts[0].index], q[e.verts[1].index], e.calc_length() + 1e-7) for e in b.edges]); k = q.max() + 1
    d = dijkstra(coo_matrix((w[:, 2], (w[:, 0].astype(int), w[:, 1].astype(int))), (k, k)).tocsr(), directed=False, indices=q[t0], limit=reach)[q]
    stop = reach
    for a in np.arange(.006, reach, .003):
        r = P[(d >= a) & (d < a + .003)]
        if len(r) and np.linalg.norm(r - r.mean(0), axis=1).max() > wide: stop = a; break
    kill = [b.verts[i] for i in np.where(d < stop)[0]]; print('strand', len(kill), 'verts, length', round(stop, 3)); bmesh.ops.delete(b, geom=kill, context='VERTS')
cut((.032, -.041, -.126), .25, .0085)
cut((-.035, .003, -.123), .10, .0105)
bmesh.ops.remove_doubles(b, verts=[v for v in b.verts if any(e.is_boundary for e in v.link_edges)], dist=2e-5)
uvl = b.loops.layers.uv.active; at = {v: next(l[uvl].uv.copy() for l in v.link_loops) for v in {v for e in b.edges if e.is_boundary for v in e.verts}}
caps = bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=400)['faces']; caps = bmesh.ops.triangulate(b, faces=caps)['faces']
for f in caps:   # each cap takes one spot of the picture: its corners lie on patches far apart
    u = at[f.verts[0]]
    for l, o in zip(f.loops, ((0, 0), (4e-4, 0), (0, 4e-4))): l[uvl].uv = u + Vector(o)
print('caps', len(caps))
bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5); b.to_mesh(me); b.free()
print('open edges', sum(1 for _ in ()), 'verts', len(me.vertices))

# ---- the skull: smooth away the dimples
n = len(me.vertices); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3).astype(np.float64)
E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
A = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)); A = (A + A.T).tocsr(); A = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
C = np.array([.003, -.078, .19])
def cap(p):   # 1 on the bare skull, 0 on face, ears, neck folds
    x, y, z = p.T; front = sm(y, -.205, -.15) ; low = sm(z, .125 , .165) * (1 - (1 - sm(z, .155, .185)) * sm(np.abs(x), .100, .112)); on = 1 - sm(np.abs(np.linalg.norm((p - C) / [.93, 1.08, 1], axis=1) - .13), .022, .035)
    return front * low * on
w = cap(P)[:, None]; Q = P.copy()
for k in range(140): Q = Q + w * (.5 if k % 2 == 0 else -.515) * (A @ Q - Q)
P = Q

stub = np.exp(-(np.linalg.norm(P - [.0915, -.045, .007], axis=1) / .013) ** 4)[:, None]
for k in range(90): P = P + stub * .6 * (A @ P - P)
# ---- the torn socket: the generator filled it with a ball, the picture shows a black pit
def pit(p):   # 1 in the middle of the socket, 0 at its torn rim
    r = np.hypot((p[:, 0] - .056) / .029, (p[:, 2] - .160) / .027); return np.clip(1 - r * r, 0, 1) * sm(p[:, 1], -.214, -.204) * (1 - sm(p[:, 1], -.176, -.168))
sock = pit(P)
# ---- the torn patch and the veins, as functions of a point near the skull
PC = np.array([.010, .058, .195])   # middle of the patch
def patch(p):   # < 0 inside; roughly metres to the rim
    d = p - PC; a = d[:, 0] * .94 + d[:, 2] * .25; c = d[:, 2] * .94 - d[:, 0] * .25; r = np.hypot(a / .056, c / .073)
    t = np.arctan2(c, a); r = r - (.17 * np.sin(t * 2 + 2.2) + .13 * np.sin(t * 3 + 1.1) + .07 * np.sin(t * 7)) * sm(r, .2, .8); return np.where(p[:, 1] > -.03, (r - 1) * .06 + .013 * fbm(p, 38, 3, 1) + .005 * fbm(p, 160, 2, 4), .2)
def knocked(p):   # the hole in the bone: distance and angle from its middle, its broken outline, 1 inside
    hc = p - (PC + [.008, 0, .010]); x, z = hc[:, 0] * .8 + hc[:, 2] * .35, hc[:, 2] * 1.15 - hc[:, 0] * .25; a = np.arctan2(z, x); r = np.hypot(x, z)
    k = np.interp(a, np.array([-3.1416, -2.7, -2.0, -1.55, -.9, -.35, .1, .75, 1.2, 1.9, 2.5, 3.1416]), [.019, .022, .0165, .021, .023, .017, .0195, .0225, .016, .021, .0245, .019]) * .92 + .0012 * noise(p, 200, 97)
    return r, a, k, np.where(p[:, 1] > -.03, 1 - sm(r - k, -.0016, .0006), 0)
tr = cKDTree(P); pts, rad = [], []; on = lambda d: C + d * np.linalg.norm(P[tr.query(C + d * .13)[1]] - C)
def vein(d, h, r, n, depth):
    """walks over the skull from direction d, heading h, and forks"""
    for i in range(n):
        h = h + rng.normal(size=3) * .30; h -= d * h.dot(d); h /= np.linalg.norm(h); d0 = d; d = d + h * .030; d /= np.linalg.norm(d)
        for t in (.33, .67, 1): e = d0 + (d - d0) * t; pts.append(on(e / np.linalg.norm(e))); rad.append(r)
        r *= .985
        if depth and rng.random() < .13: s = np.cross(d, h) * rng.choice([-1, 1]); vein(d.copy(), h * .7 + s * .75, r * .72, int(n * .62), depth - 1)
U = lambda *v: np.array(v, float) / np.linalg.norm(v)
for d, h, r, k in [((.95, .25, -.12), (.1, .5, 1), .0036, 38), ((-.95, .25, -.12), (-.1, .4, 1), .0036, 38), ((.98, -.25, .05), (0, -.2, 1), .0032, 30), ((-.98, -.2, .05), (0, .1, 1), .0032, 32),
                   ((.62, .80, -.35), (.9, .2, 1), .0036, 34), ((-.62, .78, -.35), (-.9, .2, 1), .0036, 34), ((.25, .6, .8), (.3, -1, .2), .0032, 30), ((-.2, .6, .8), (-.5, -1, .3), .0032, 30), ((.48, .85, .1), (1, -.3, .5), .003, 30), ((-.46, .88, .15), (-1, -.4, .6), .003, 30)]:
    vein(U(*d), U(*h), r, k, 3)
pts, rad = np.array(pts), np.array(rad); vt = cKDTree(pts); print('vein points', len(pts))
def veins(p):
    d, i = vt.query(p, k=3); k = np.exp(-((d / (rad[i] * 1.15 + .0006)) ** 2)); return k.max(1)
N = np.empty(n * 3, np.float32); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.update(); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
w = cap(P); f = patch(P); ins = 1 - sm(f, -.004, .001); rim = np.exp(-((f - .003) / .004) ** 2); hole = f < .02
bone = sm(-f, .017, .025)
h = w * (.0012 * fbm(P, 30, 3, 9) + .0030 * veins(P) * (1 - ins)) + w * (rim * .0024 - ins * (.0042 - .0015 * bone) + ins * (1 - bone) * .0016 * fbm(P * [1, 1, .4], 170, 2, 12))
inner = np.einsum('ij,ij->i', N, P - C) < 0; h = np.where(inner, w * sm(-f, -.02, -.005) * .020, h - w * knocked(P)[3] * .0025)   # the skull has a lining a few millimetres in: it must not come through
P = P + N * h[:, None]; P[:, 1] += .034 * sock ** .55
for k in range(12): P = P + (sock > .02)[:, None] * .5 * (A @ P - P)
me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()

# ---- paint
mat = me.materials[0]; nt = mat.node_tree; bs = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
ic = bs.inputs['Base Color'].links[0].from_node; sep = bs.inputs['Roughness'].links[0].from_node; io = sep.inputs[0].links[0].from_node
T = ic.image.size[0]; pos = np.load(D + '/POSITION.npy', mmap_mode='r')[::-1]
def px(im): a = np.empty(im.size[0] ** 2 * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[0], im.size[0], 4)
B, O = px(ic.image), px(io.image); assert O.shape == B.shape
X = np.asarray(pos[..., :3]).reshape(-1, 3); W = px(bpy.data.images.load(D + '/weight.png'))[..., 0].reshape(-1); sel = np.where((X[:, 2] > .0) & (np.abs(X[:, 0]) < .16) & (X[:, 1] > -.24) & (np.abs(X).sum(1) > 1e-6))[0]
p = X[sel].astype(np.float64); c = B.reshape(-1, 4)[sel, :3].astype(np.float64); r = O.reshape(-1, 4)[sel, 1].astype(np.float64); un = 1 - W[sel]
w = cap(p) ; seen = sm(p[:, 1], -.17, -.09); wk = w * seen   # the picture stays as it is where the picture shows it
f = patch(p); ins = 1 - sm(f, -.0015, .0005); v = veins(p); lay = lambda c, k, t: c * (1 - k[:, None]) + np.asarray(t) * k[:, None]
base = c.copy(); lum = c.mean(1, keepdims=True)
a1, a2, a3 = fbm(p, 14, 4, 20), fbm(p, 24, 4, 30), fbm(p, 60, 4, 40)
c = c * (1 - .28 * wk[:, None])                                                      # not so bright
c = lay(c, wk * sm(a1, -.05, .55) * .62, [.30, .20, .23])                            # livor: purple pools
c = lay(c, wk * sm(a2, .10, .60) * .50, [.36, .33, .22])                             # sick yellow-green
c = lay(c, wk * sm(a3, .15, .6) * .45, [.20, .13, .13])                              # age spots, grime
c = lay(c, wk * (1 - ins) * v * .80, [.15, .10, .19])                                # veins
c = lay(c, np.exp(-(np.linalg.norm(p - [.0915, -.045, .007], axis=1) / .009) ** 4) * .8, [.33, .13, .12])
near = np.exp(-np.maximum(f, 0) / .013) * (1 - ins); c = lay(c, w * near * .75 * sm(fbm(p, 45, 3, 50), -.6, .4), [.26, .07, .07])   # inflamed
crust = np.exp(-((f - .0015) / .0024) ** 2); c = lay(c, w * crust * .9, [.12, .025, .025])
edge = np.exp(-((f - .0055) / .002) ** 2); c = lay(c, w * edge * .35, [.62, .47, .42])
fl = np.array([.36, .045, .05]) * (0.55 + .75 * sm(fbm(p * [1, 1, .4], 170, 3, 12), -.7, .7))[:, None]; fl = lay(fl, sm(fbm(p, 90, 3, 60), .1, .5) * .7, [.13, .012, .02]); fl = lay(fl, sm(fbm(p, 130, 2, 65), .25, .6) * .5, [.62, .38, .26])
bone = sm(-f + .009 * fbm(p, 55, 3, 70), .016, .020); bn = np.array([.55, .44, .31]) * (.85 + .35 * fbm(p, 60, 3, 72))[:, None]
bn = lay(bn, sm(fbm(p, 34, 4, 94), -.25, .45) * .80, [.27, .09, .065])
hr, a_, jag, gap = knocked(p)   # cracks running out of the hole
rays = np.zeros(len(p))
for a0, ln, wob, wd in ((.9, .062, 1, .0008), (2.3, .040, 2, .0006), (3.5, .058, 3, .0008), (4.9, .034, 4, .0006)): rays = np.maximum(rays, np.exp(-((np.angle(np.exp(1j * (a_ - a0 - .75 * noise(np.c_[hr, hr * 0 + wob, hr * 0], 70, wob) - .25 * noise(np.c_[hr, hr * 0 + wob, hr * 0], 260, wob)))) * hr) / wd) ** 2) * (1 - sm(hr, ln * .6, ln)))
bn = lay(bn, rays * .75, [.17, .07, .05]); bn = lay(bn, np.exp(-np.maximum(hr - jag, 0) / .006) * .55, [.24, .05, .04]); bn = lay(bn, np.exp(-((hr - jag - .0014) / .0012) ** 2) * .55, [.68, .58, .44]); bn = lay(bn, gap, [.022, .006, .006])
fl = fl * (1 - bone[:, None]) + bn * bone[:, None]; c = c * (1 - (w * ins)[:, None]) + fl * (w * ins)[:, None]
r = r * (1 - w * .0); wet = w * ins * (1 - bone); r = r * (1 - wet) + wet * (.24 + .2 * sm(a3, -.5, .5)); r = r * (1 - w * ins * bone) + w * ins * bone * (.5 + .45 * gap); r = np.clip(r + wk * (1 - ins) * .10 * a2, .2, 1); r = r * (1 - w * crust * .6) + w * crust * .6 * .3
# blood that ran down from the patch over the nape, in a few crooked lines
run = np.zeros(len(p))
for x0, zb, wd in ((-.030, .035, .0045), (-.012, -.005, .0065), (.012, .02, .0035), (.028, -.02, .0055), (.047, .06, .004)):
    xx = x0 + .006 * noise(np.c_[p[:, 2], p[:, 2] * 0, p[:, 2] * 0 + x0], 30, 90) + .003 * noise(p, 90, 91); ww = wd * (.55 + .45 * sm(p[:, 2], zb, .16)); run = np.maximum(run, np.exp(-((p[:, 0] - xx) / ww) ** 4) * sm(p[:, 2], zb, zb + .02) * (1 - sm(p[:, 2], .13, .17)))
run *= (p[:, 1] > .02) * un * (1 - ins); c = lay(c, run * .85, [.20, .02, .025]); r = r * (1 - run) + run * .27
# the pit: wet red at the rim, black in the middle, no shine down there
k = pit(p); fib = sm(fbm(p * [1, .5, 1], 150, 3, 77), -.5, .6)[:, None]; ring = np.minimum(k * 9, 1) * (1 - sm(k, .22, .50)); c = lay(c, ring * .75, [1, 1, 1] * (np.array([.20, .012, .018]) * (.45 + .9 * fib)))
c = lay(c, sm(k, .20, .52), [.0045, .0012, .0016]); r = r * (1 - sm(k, .25, .55)) + .95 * sm(k, .25, .55)
k = np.clip(np.linalg.norm(c - base, axis=1) * 40, 0, 1)[:, None]; c = base * (1 - k) + c * k
B.reshape(-1, 4)[sel, :3] = np.clip(c, 0, 1); O.reshape(-1, 4)[sel, 1] = np.clip(r, 0, 1)
hole = (np.abs(X).sum(1) > 1e-6) & (np.linalg.norm(X - [.018, .06, .21], axis=1) < 0); 
def keep(im, a, name, cs):
    n = bpy.data.images.new(name, T, T); n.colorspace_settings.name = cs; n.pixels.foreach_set(a.ravel()); n.filepath_raw = os.path.join(D, name + '.png'); n.file_format = 'PNG'; n.save(); return n
# islands' gutters: spread the new paint outwards a little so that no old skin shows at the seams
def spread(a, valid, n=5):
    for _ in range(n):
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            q = np.roll(a, d, ax); v = np.roll(valid, d, ax); t = v & ~valid; a[t] = q[t]; valid = valid | t
    return a
vd = np.abs(X).sum(1).reshape(T, T) > 1e-6; spread(B, vd); spread(O, vd)
ic.image = keep(ic.image, B, 'base5', 'sRGB'); io.image = keep(io.image, O, 'orm5', 'Non-Color')

# ---- fine relief from the paint, as finish.py does
S.render.engine = 'CYCLES'; S.cycles.samples = 4; S.cycles.device = 'CPU'
bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .55; bu.inputs['Distance'].default_value = .0016; bw = nt.nodes.new('ShaderNodeRGBToBW')
nt.links.new(ic.outputs['Color'], bw.inputs[0]); nt.links.new(bw.outputs[0], bu.inputs['Height']); nmn = bs.inputs['Normal'].links[0].from_node; old = nmn.inputs['Color'].links[0].from_node; nt.links.new(bu.outputs[0], bs.inputs['Normal'])
im = bpy.data.images.new('nrm5', T, T); im.colorspace_settings.name = 'Non-Color'; tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = im
for x in nt.nodes: x.select = x == tn
nt.nodes.active = tn; bpy.ops.object.select_all(action='DESELECT'); m.select_set(True); bpy.ops.object.bake(type='NORMAL', margin=6)
q = px(im); bad = q[..., 2] < .55; q[bad, :3] = (.5, .5, 1); im.pixels.foreach_set(q.ravel()); print('dead spots in the relief', bad.mean())   # they show as black dots
im.filepath_raw = os.path.join(D, 'nrm5.png'); im.file_format = 'PNG'; im.save(); old.image = im; nt.links.new(nmn.outputs[0], bs.inputs['Normal'])
for x in (bu, bw, tn): nt.nodes.remove(x)
print('TRIS', len(me.polygons)); bpy.ops.export_scene.gltf(filepath=out, export_image_format='JPEG', export_jpeg_quality=94)
