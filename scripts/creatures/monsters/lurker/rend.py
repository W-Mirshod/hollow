# blender -b --factory-startup -P rend.py -- block.npz out.png W H : the clay figure as a studio photograph
import bpy, sys, math, numpy as np, random; from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; d = np.load(a[0]); W, H = int(a[2]), int(a[3]); random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def mat(n, c, r=.6, vc=False, **k):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r
    if vc:
        v = m.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'c'; m.node_tree.links.new(v.outputs[0], b.inputs['Base Color'])
        t = m.node_tree.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 60; t.inputs['Detail'].default_value = 8; bp = m.node_tree.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .8; bp.inputs['Distance'].default_value = .006; m.node_tree.links.new(t.outputs[0], bp.inputs['Height']); m.node_tree.links.new(bp.outputs[0], b.inputs['Normal'])
    return m
def add(n, v, f, m, sm=True): me = bpy.data.meshes.new(n); me.from_pydata(v, [], f); me.materials.append(m); me.polygons.foreach_set('use_smooth', [sm] * len(me.polygons)); o = bpy.data.objects.new(n, me); S.collection.objects.link(o); return o
b = add('body', d['v'].tolist(), d['f'][:, ::-1].tolist(), mat('skin', (1, 1, 1), .62, True)); ca = b.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[d['c'], np.ones(len(d['c']))].astype(np.float32).ravel())
bone, glass, eye, cable, rag = mat('tooth', (.60, .52, .34), .35), mat('glass', (.75, .8, .82), .08), mat('eye', (.004, .004, .005), .03), mat('cable', (.012, .012, .013), .5), mat('rag', (.085, .066, .05), .9)
def cone(p, q, r, m):
    p, q = Vector(p), Vector(q); bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=r, radius2=r * .08, depth=(q - p).length, location=(p + q) / 2); o = bpy.context.object; o.rotation_euler = (q - p).to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(m); [setattr(x, 'use_smooth', True) for x in o.data.polygons]; return o
MC, MR = d['MC'], d['MR']; HZ = float(d['HZ'])
for ring, (n, rr, dep, L) in enumerate(((30, 1.0, -.032, .034), (30, .94, -.018, .046), (22, .84, .000, .056), (14, .62, .018, .050))):
    for i in range(n):
        t = (i + .5 * (ring % 2) + random.uniform(-.25, .25)) / n * 2 * math.pi; l = L * random.uniform(.65, 1.35) * (1.15 if abs(math.sin(t)) > .5 else .8)
        p = Vector((MC[0] + MR[0] * rr * math.cos(t), MC[1] + .062 + dep, MC[2] + MR[2] * rr * math.sin(t))); q = Vector((MC[0], MC[1] - .012, MC[2])) - p; q.y = 0; q.normalize(); u = (q + Vector((random.uniform(-.3, .3), random.uniform(-1.5, -.75), random.uniform(-.25, .25)))).normalized(); cone(p, p + u * l, random.uniform(.0019, .0031), glass if random.random() < .16 else bone)
for x, z, rot in ((.033, .022, 14), (-.033, .014, -16)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0100, location=(x, -.0535, HZ + z)); o = bpy.context.object; o.data.materials.append(eye); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
def tube(pts, r, m): c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); [(setattr(bp, 'co', p), setattr(bp, 'handle_left_type', 'AUTO'), setattr(bp, 'handle_right_type', 'AUTO')) for bp, p in zip(s.bezier_points, pts)]; c.materials.append(m); o = bpy.data.objects.new('t', c); S.collection.objects.link(o)
for m, o in ((1, 0), (-1, .01)):
    for k in range(2): x = (.10 + k * .035) * m; z = 1.722 - k * .004 + o; tube([(x, .0, z), (x + .012 * m, -.026, z + .012), (x + .030 * m, -.055, z - .030 - .02 * k), (x + .034 * m, -.060, z - .075 - .03 * k)], .0034, cable)
for k in range(4): tube([(.021 + .0185 * math.cos(q), .044 + .0185 * math.sin(q), 2.104 + .0055 * k + .003 * math.sin(q + k)) for q in [i / 10 * 2 * math.pi for i in range(11)]], .0032, cable)
# rag: a low band round the hips with torn tails
v, f = [], []; N, M = 72, 9
for j in range(M):
    for i in range(N):
        t = i / N * 2 * math.pi; w = .5 + .5 * math.sin(t * 11 + 2 * math.sin(4 * t)); L = .06 + (.13 * max(0, math.cos(t)) ** 3 + .10 * max(0, -math.cos(t)) ** 3) * (.6 + .5 * w) + .015 * w; k = j / (M - 1); r = 1 + .05 * k + .04 * math.sin(t * 13 + j * .8) * k
        v.append((.132 * r * math.sin(t), .020 - .108 * r * math.cos(t), 1.225 + .018 * math.cos(2 * t) - L * k + .012 * math.sin(t)))
for j in range(M - 1):
    for i in range(N): f.append((j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i))
r = add('rag', v, f, rag); so = r.modifiers.new('s', 'SOLIDIFY'); so.thickness = .006; sb = r.modifiers.new('b', 'SUBSURF'); sb.render_levels = 2
S.render.engine = 'CYCLES'; S.cycles.samples = 24; S.cycles.use_denoising = True; S.cycles.device = 'CPU'; S.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.40, .405, .41, 1); bg.inputs[1].default_value = .62
bgm = bpy.data.materials.new('bg'); bgm.use_nodes = True; nt = bgm.node_tree; e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (.215, .22, .225, 1); nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs[0]); wall = add('wall', [(-9, 3, -9), (9, 3, -9), (9, 3, 9), (-9, 3, 9)], [(0, 1, 2, 3)], bgm); wall.visible_diffuse = wall.visible_glossy = False
def L(p, e, s): q = bpy.data.lights.new('l', 'AREA'); q.energy = e; q.size = s; o = bpy.data.objects.new('l', q); S.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector((0, 0, 1.2)) - o.location).to_track_quat('-Z', 'Y').to_euler()
L((-1.6, -3, 3.4), 120, 1.6); L((2.4, -2.4, 1.6), 40, 2); L((0, 2, 3.5), 60, 1.5)
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co; c.lens = 85; D = 2.36 * 85 / 36; co.location = (0, -D, 1.115); co.rotation_euler = (math.pi / 2, 0, 0)

S.render.resolution_x, S.render.resolution_y = W, H
if len(a) > 4:   # a[4]: x0,y0,x1,y1 of an 832x1344 frame, rendered W x H
    x0, y0, x1, y1 = map(float, a[4].split(',')); z = 832 / (x1 - x0); c.sensor_fit = 'VERTICAL'; c.sensor_height = 36 * (y1 - y0) / 1344; c.shift_x = ((x0 + x1) / 2 - 416) / (y1 - y0); c.shift_y = (672 - (y0 + y1) / 2) / (y1 - y0)
S.render.filepath = a[1]; S.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
