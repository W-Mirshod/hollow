# blender -b --factory-startup -P parts.py -- full.glb full.blend 2.0 : the sculpt has a gum shield for teeth and flat eyes. Opens the mouth and
# the eye sockets and puts in real ones: a throat, a tongue, single teeth, eyeballs (metres; feet on the floor; the front is -y).
import bpy, bmesh, sys, math, random, numpy as np
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree
src, out, H = sys.argv[sys.argv.index('--') + 1 :]; H = float(H); random.seed(3); rng = np.random.default_rng(3)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; o = max((x for x in S.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices))
bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); me = o.data; n = len(me.vertices); V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
lo, hi = V.min(0), V.max(0); k = H / (hi[2] - lo[2]); f = V[V[:, 2] < lo[2] + .1 * (hi[2] - lo[2])]; cx = (f[:, 0].min() + f[:, 0].max()) / 2; V = (V - [cx, 0, lo[2]]) * k; print('SHIFT', cx * k)
X = -cx * k   # what was measured on the unshifted model moves by this
# --- sockets: dig out the shallow bowls so an eyeball can sit in them
EYES = [(-.0568 + X, -.1735, 1.8478), (.0318 + X, -.1735, 1.8490)]; R = .0150
for ex, ey, ez in EYES:
    r = np.hypot((V[:, 0] - ex) / .0235, (V[:, 2] - ez) / .0195); w = np.clip(1 - r * r, 0, 1) ** .6; w[V[:, 1] > -.13] = 0; V[:, 1] += np.maximum(0, (-.158 - V[:, 1])) * w
top = V[:, 2] > H - .007; tx, ty = [(V[top, a].min() + V[top, a].max()) / 2 for a in (0, 1)]; rx, ry = [(V[top, a].max() - V[top, a].min()) / 2 + .004 for a in (0, 1)]; r = np.hypot((V[:, 0] - tx) / rx, (V[:, 1] - ty) / ry); V[:, 2] += (V[:, 2] > H - .03) * (r < 1) * (rx + ry) / 2 * .9 * (np.sqrt(np.maximum(1.8 ** 2 - r * r, 0)) - np.sqrt(1.8 ** 2 - 1)); print('mouth/crown', rx, ry)   # the crown came out flat
for sd in (1, -1):   # it stood on its toes, one foot in the air: both soles flat on the floor
    q_ = (V[:, 0] * sd > .12) & (V[:, 2] < .30); g_ = V[q_]; y0 = g_[:, 1].min(); toe = g_[g_[:, 1] < y0 + .05][:, 2].min(); heel = g_[(g_[:, 1] > y0 + .27) & (g_[:, 1] < y0 + .33)][:, 2].min(); w = np.clip((.24 - g_[:, 2]) / .15, 0, 1); w = w * w * (3 - 2 * w); V[q_, 2] -= w * (toe + (heel - toe) / .30 * np.clip(g_[:, 1] - y0, 0, .36)); print('mouth/foot', sd, 'toe', round(float(toe), 3), 'heel', round(float(heel), 3))
me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update()
# --- mouth: the hole, cut along the inside of the lips
MX, MZ, MA, MB = -.0110 + X, 1.7490, .0320, .0440   # centre and half axes
bv = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); skin = lambda x, z: (bv.ray_cast(Vector((x, -.5, z)), Vector((0, 1, 0)))[0] or Vector((x, -.18, z))).y
wide = lambda si: 1 + .21 * np.clip((si + .22) / .30, 0, 1)   # the old gum shield is wider than the lower lip: its corners have to go too
ring = lambda a, s=1.0: (MX + MA * s * math.cos(a) * float(wide(math.sin(a))), MZ + MB * s * math.sin(a))
b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); dz_ = (V[:, 2] - MZ) / MB; dx_ = (V[:, 0] - MX) / MA; ins = np.hypot(dx_ / wide(dz_ / np.maximum(np.hypot(dx_ / 1.1, dz_), 1e-6)), dz_)
dead = [f_ for f_ in b.faces if all(ins[v.index] < 1 and V[v.index, 1] < -.085 for v in f_.verts)]; bmesh.ops.delete(b, geom=dead, context='FACES'); b.to_mesh(me); b.free(); me.update(); print('mouth opened', len(dead)); o.name = 'body'
NA = 24; A = [2 * math.pi * i / NA for i in range(NA)]; LIP = [min(skin(*ring(a, 1.10)), skin(*ring(a, 1.2))) for a in A]; LIP = [(LIP[i - 1] + 2 * LIP[i] + LIP[(i + 1) % NA]) / 4 for i in range(NA)]; lipy = lambda a: float(np.interp((a % (2 * math.pi)) / (2 * math.pi) * NA, range(NA + 1), LIP + LIP[:1])); print('lips y', round(min(LIP), 3), round(max(LIP), 3))
def make(name, v, fs, col, pid, loc=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in v], [], fs); ob = bpy.data.objects.new('part_' + name, m); S.collection.objects.link(ob); c = m.attributes.new('pcol', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([np.asarray(col, np.float32), np.ones((len(v), 1), np.float32)], 1).ravel())
    m.attributes.new('pid', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(v), pid, np.float32)); m.attributes.new('ploc', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', (np.zeros((len(v), 3), np.float32) if loc is None else np.asarray(loc, np.float32)).ravel()); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); return ob
# --- the throat: from behind the lips back into the skull, wet red to black
v, c, fs = [], [], []; D = [(.011, 1.02, 1.03, (.14, .020, .020)), (.016, .93, 1.01, (.10, .011, .012)), (.026, .80, .95, (.036, .005, .005)), (.044, .60, .80, (.012, .002, .002)), (.064, .42, .55, (.004, .001, .001))]; back = -.100
for d, sx, s, col in D:   # it narrows faster sideways: the cheeks are hollow
    for a in A: x, z = ring(a, s); x = MX + (x - MX) * sx / s; y = lipy(a); v.append((x, min(y + d + .002, back) if d < .05 else back + .004, z - (.010 if d > .04 else 0))); c.append(col)
for j in range(len(D) - 1):
    for i in range(NA): i2 = (i + 1) % NA; fs.append((j * NA + i, j * NA + i2, (j + 1) * NA + i2, (j + 1) * NA + i))
v.append((MX, back + .012, MZ - .012)); c.append((.003, 0, 0)); fs += [((len(D) - 1) * NA + i, (len(D) - 1) * NA + (i + 1) % NA, len(v) - 1) for i in range(NA)]; make('throat', v, fs, c, 1)
# --- the tongue: lies in the lower jaw, tip lifted
v, c, fs = [], [], []; low = lipy(1.5 * math.pi)
for j, (t, w, h, y, z) in enumerate([(0, .017, .011, back - .002, 1.735), (.3, .020, .010, back - .020, 1.739), (.6, .018, .008, (back + low) / 2 - .006, 1.734), (.85, .012, .006, low + .024, 1.727), (1, .004, .003, low + .016, 1.729)]):
    for i in range(8): a = 2 * math.pi * i / 8; v.append((MX + w * math.cos(a), y, z + h * math.sin(a) * (1 if math.sin(a) < 0 else .8) - (.003 if i == 2 else 0))); g = .55 + .45 * t; c.append((.23 * g, .035 * g, .040 * g) if i != 2 else (.10 * g, .012 * g, .015 * g))
fs = [(j * 8 + i, j * 8 + (i + 1) % 8, j * 8 + 8 + (i + 1) % 8, j * 8 + 8 + i) for j in range(4) for i in range(8)] + [tuple(range(32, 40))]; make('tongue', v, fs, c, 1)
# --- teeth: one by one along the lips, long, uneven, sooty at the root, two broken off
v, c, fs = [], [], []
def tooth(a, up, L, w, t):
    x, z = ring(a, 1.0); y = lipy(a) + .0065 + .004 * abs(math.cos(a)); e = Vector((-math.sin(a) * MA, 0, math.cos(a) * MB)); yy = (lipy(a + .06) - lipy(a - .06)) / .12; e = Vector((e.x, yy, e.z)); e.normalize(); s = -1 if up else 1
    ax = Vector((rng.normal() * .05 - .35 * math.cos(a) * 1.0, .10 if up else -.02, s)).normalized(); side = (e - ax * e.dot(ax)).normalized() * (1 if up else -1); n_ = ax.cross(side).normalized(); n_ = n_ if n_.y < 0 else -n_; i0 = len(v); base = Vector((x, y, z)) - ax * .004
    for h, ww, tt, col in ((0, .92, 1.1, (.10, .035, .022)), (.30, 1.0, 1.0, (.42, .27, .13)), (.72, .96, .75, (.66, .55, .36)), (1, .62, .34, (.60, .50, .34))):
        for p, q_ in ((-1, -.55), (-.55, .9), (.55, .9), (1, -.55)): P = base + ax * (L + .004) * h + side * p * w / 2 * ww + n_ * q_ * t / 2 * tt; v.append(tuple(P)); c.append(tuple(np.array(col) * rng.uniform(.8, 1.12)))
    for j in range(3): fs.extend([(i0 + j * 4 + i, i0 + j * 4 + (i + 1) % 4, i0 + j * 4 + 4 + (i + 1) % 4, i0 + j * 4 + 4 + i) for i in range(4)])
    fs.append(tuple(i0 + 12 + i for i in range(4)))
UP, LO = 11, 11
for i in range(UP): u = i / (UP - 1) * 2 - 1; a = math.pi / 2 - u * 1.12 + rng.normal() * .012; tooth(a, True, (.0165 if abs(u) < .3 else .0185 if abs(abs(u) - .4) < .12 else .0135) * rng.uniform(.88, 1.1) * (.5 if i == 7 else 1), .0078 if abs(u) < .25 else .0068, .0062)
for i in range(LO): u = i / (LO - 1) * 2 - 1; a = -math.pi / 2 + u * 1.08 + rng.normal() * .014; tooth(a, False, (.0125 if abs(u) < .3 else .0150 if abs(abs(u) - .4) < .12 else .0110) * rng.uniform(.85, 1.12) * (.45 if i == 3 else 1), .0066, .0056)
make('teeth', v, fs, c, 2)
# --- eyes: wide open, nearly all white, pupils shrunk to points; ploc = the place on the ball, looking down -y
for i, (ex, ey, ez) in enumerate(EYES):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=12, v_segments=8, radius=1); L = np.array([v_.co[:] for v_ in b.verts]); F = [[v_.index for v_ in f_.verts] for f_ in b.faces]; b.free(); L = np.stack([L[:, 0], -L[:, 2], L[:, 1]], 1); keep = [f_ for f_ in F if min(L[j][1] for j in f_) < .35]; use = sorted({j for f_ in keep for j in f_}); ix = {j: q_ for q_, j in enumerate(use)}
    keep = [tuple(ix[j] for j in f_)[::-1] for f_ in keep]; L = L[use]; m_ = make(f'eye{i}', L * R + np.array([ex, ey, ez]), keep, np.ones((len(L), 3)), 3 + i, L)
for ob in [x for x in S.objects if x.name.startswith('part_')]:
    b = bmesh.new(); b.from_mesh(ob.data)
    if ob.name != 'part_throat': bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if 'eye' in ob.name:
        ctr = Vector(EYES[int(ob.name[-1])])
        for f_ in b.faces:
            if (f_.calc_center_median() - ctr).dot(f_.normal) < 0: f_.normal_flip()
    if ob.name == 'part_throat':
        for f_ in b.faces:
            q_ = Vector((MX, (back + low) / 2 - .03, MZ)) - f_.calc_center_median()
            if q_.dot(f_.normal) < 0: f_.normal_flip()
    bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(ob.data); b.free(); print(ob.name, len(ob.data.polygons), 'tris'); mt = bpy.data.materials.new(ob.name); mt.use_nodes = True; nt = mt.node_tree; a_ = nt.nodes.new('ShaderNodeAttribute'); a_.attribute_name = 'pcol'; nt.links.new(a_.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = .3; ob.data.materials.append(mt)
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=out)
