# blender -b --factory-startup -P but_body.py -- full.glb dir out.glb : puts paint.py's texture on, drops the blade that floats behind him, and makes a cleaver on the
# handle in his fist (outline with nicks, ground edge towards his body, bolster).
import bpy, bmesh, sys, math, numpy as np; from mathutils import Vector
src, dr, out = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; m = [o for o in S.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = m; m.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(); me = m.data
P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); bad = np.where(P[:, 1] > .20)[0]   # nothing of the body reaches that far back
b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in bad], context='VERTS'); b.to_mesh(me); b.free(); print('blade verts dropped', len(bad)); m.name = 'body0'
def tex(nt, inp, path, data=False):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; l = inp.links[0].from_node if inp.links else None
    if l and l.type == 'SEPARATE_COLOR': l = l.inputs[0].links[0].from_node
    if l and l.type == 'TEX_IMAGE': l.image = im; return
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = im
    if data: s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs[0], s.inputs[0]); nt.links.new(s.outputs[1], inp)
    else: nt.links.new(t.outputs[0], inp)
nt = me.materials[0].node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); tex(nt, bs.inputs['Base Color'], dr + '/col.jpg'); tex(nt, bs.inputs['Roughness'], dr + '/orm.jpg', True)
A = Vector((-.223, .008, -.1355)); d = Vector((-.06, .50, -1)).normalized(); e = Vector((1, 0, 0)); e = (e - d * e.dot(d)).normalized(); n = e.cross(d).normalized()   # along the handle and down, to the edge, through the blade
L, W0, W1, T0 = .257, -.052, .062, .0040; top = .024; rng = np.random.default_rng(4); NL, NW = 22, 6; V, UV, F = [], [], []
nick = np.zeros(NL + 1); nick[[4, 9, 10, 15, 18]] = [.006, .010, .004, .007, .003]; cols = [0, .22, .5, .74, .84, 1.0]; th = [1, 1, 1, .95, .55, .06]
for side in (1, -1):
    for i in range(NL + 1):
        t = i / NL
        for c, k in zip(cols, th):
            w = W0 + (W1 - W0) * c; lo = L * (1 - .10 * (1 - c)) ; y = top + lo * t; w -= nick[i] * (c > .9) + nick[i] * .25 * (.8 < c < .9); w += .004 * math.sin(t * 3) * (c > .7); V.append(A + d * y + e * w + n * (side * T0 * k * (1 - .15 * (t < .02)))); UV.append((c, 1 - t))
Q = (NL + 1) * NW
for s in (0, 1):
    for i in range(NL):
        for c in range(NW - 1): a = s * Q + i * NW + c; f = [a, a + 1, a + NW + 1, a + NW]; F.append(f if s else f[::-1])
rim = [i * NW for i in range(NL + 1)] + [NL * NW + c for c in range(1, NW)] + [i * NW + NW - 1 for i in range(NL - 1, -1, -1)] + [c for c in range(NW - 2, 0, -1)]
for a, b_ in zip(rim, rim[1:] + rim[:1]): F.append([a, b_, b_ + Q, a + Q])
def box(o, r0, r1, y0, y1, rect, sg=10):   # a round-cornered sleeve along the handle
    s0 = len(V)
    for y, r in ((y0, r0), (y1, r1)):
        for k in range(sg): q = 2 * math.pi * k / sg; V.append(o + d * y + e * math.cos(q) * r + n * math.sin(q) * r * .72); UV.append(tuple(np.array(rect[:2]) + np.array(rect[2:]) * (k / sg, (y - y0) / (y1 - y0))))
    for k in range(sg): F.append([s0 + k, s0 + (k + 1) % sg, s0 + sg + (k + 1) % sg, s0 + sg + k])
    for y, a in ((y0, s0), (y1, s0 + sg)): F.append([a + k for k in range(sg)][:: 1 if a > s0 else -1])
box(A, .0125, .0150, top - .012, top + .013, (.05, .75, .3, .1)); box(A, .0095, .0095, -.050, top + .004, (.1, .45, .25, .2), 8)
bm = bpy.data.meshes.new('blade'); bm.from_pydata([tuple(v) for v in V], [], F); u = bm.uv_layers.new(name='UVMap'); [setattr(u.data[l], 'uv', UV[bm.loops[l].vertex_index]) for l in range(len(bm.loops))]; b = bmesh.new(); b.from_mesh(bm); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(bm); b.free(); o = bpy.data.objects.new('back_flesh_blade', bm); S.collection.objects.link(o)
mt = bpy.data.materials.new('blade'); mt.use_nodes = True; q = mt.node_tree.nodes['Principled BSDF']; tex(mt.node_tree, q.inputs['Base Color'], dr + '/blade.png'); tex(mt.node_tree, q.inputs['Roughness'], dr + '/blade_orm.png', True); bm.materials.append(mt); print('blade tris', sum(len(p.vertices) - 2 for p in bm.polygons), 'lowest', min(v.z for v in V))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=out, export_image_format='JPEG', export_jpeg_quality=94, export_tangents=False)
