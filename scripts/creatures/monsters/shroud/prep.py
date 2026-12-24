# blender -b hi0.blend -P prep.py -- hi.blend pieces.json : corrects the generated shape (bulky hair drawn in to the skull, hollow linen tail cut away) and finds where teeth and eyes go
import bpy, bmesh, sys, os, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from teethpos import UP, LO, full; from mathutils import Vector; from mathutils.bvhtree import BVHTree
out, pj = sys.argv[sys.argv.index('--') + 1:][:2]; V = json.load(open('/root/m/shroud/view.json')); o = next(x for x in bpy.data.objects if x.name.startswith('hi_')); me = o.data; n = len(me.vertices); C = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', C); C = C.reshape(-1, 3)
def ray(px, py): u, v = (px * V['q'] - V['cx']) / V['h'], (py * V['q'] - V['cy']) / V['h']; k = math.tan(math.radians(15)); c = Vector((0, -1.8660254, 0)); M = lambda p: (p + Vector(V['off'])) * V['scale']; a, b = M(c), M(c + Vector((u * k, 1, -v * k))); return a, (b - a).normalized()
t = BVHTree.FromPolygons([Vector(c) for c in C], [tuple(p.vertices) for p in me.polygons]); hit = lambda px, py: t.ray_cast(*ray(px, py))
K = json.load(open(pj)); T = {}; TP = {'upper': dict(sink=.0019, long=1.5, wide=1.18, lean=.25, tilt=-.02), 'lower': dict(sink=.0016, long=1.5, wide=1.15, lean=.25, tilt=-.12)}
for row, L, sg in (('upper', UP, -1), ('lower', LO, 1)):
    pts = []
    for x, g, tip, w in L:
        gum = 1.5 if row == 'upper' else -1.5; c, nm, _, _ = hit(*full(x, g - gum)); m = V['scale'] * 2 * math.tan(math.radians(15)) * 1.8660254 / (2 * V['h'] / V['q']) * .375   # metres a head-pixel
        pts.append([round(c.x, 5), round(c.y + TP[row]['sink'], 5), round(c.z, 5), round(abs(tip - g) * m, 5), round(w * m, 5)])
    T[row] = dict(teeth=pts, middle=[round(float(np.mean([p[0] for p in pts])), 5), round(max(p[1] for p in pts) + .02, 5), 0], **TP[row])
K['teeth'] = dict(T, far_skip=K.get('teeth', {}).get('far_skip', {})); K['eyes'] = [[*[round(x, 5) for x in hit(262 + u * .375, 14 + v * .375)[0]]] for u, v in ((468, 281), (354, 283))]; json.dump(K, open(pj, 'w'), indent=1); print('TEETH', K['teeth']['upper']['teeth'], K['teeth']['lower']['teeth'], 'EYES', K['eyes'])
# hair: dark, on the head, not the face
img = next(x.image for x in me.materials[0].node_tree.nodes if x.type == 'TEX_IMAGE' and x.image and x.image.colorspace_settings.name == 'sRGB'); w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); U = np.zeros((n, 2)); U[lv] = uv
lum = px[(U[:, 1] * h).astype(int).clip(0, h - 1), (U[:, 0] * w).astype(int).clip(0, w - 1), :3].mean(1); X, Y, Z = C.T; face = (np.abs(X) < .088) & (Y < -.03) & (Z < 2.43); H = ((Z > 2.09) & (lum < .27) & ~face).astype(np.float32)
_, spot = np.unique(np.round(C / 4e-5), axis=0, return_inverse=True); spot = spot.ravel(); ns = spot.max() + 1; e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = spot[e.reshape(-1, 2)]; S = np.zeros(ns); np.maximum.at(S, spot, H); deg = np.maximum(np.bincount(e.ravel(), minlength=ns), 1); av = lambda q: (np.bincount(e[:, 0], q[e[:, 1]], ns) + np.bincount(e[:, 1], q[e[:, 0]], ns)) / deg
for _ in range(6): S = (av(S) > .5).astype(float)
for _ in range(10): S = .5 * S + .5 * av(S)
H = S[spot]; st = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); f = K['hair']; cx, cy = f['axis']; low = 1 - st(Z, f['bottom'], f['crown']); k = 1 - H * (f['draw_top'] + (f['draw_low'] - f['draw_top']) * low); C2 = C.copy(); C2[:, 0] = cx + (X - cx) * k; C2[:, 1] = cy + (Y - cy) * k; print('HAIR vertices', int((H > .5).sum()))
me.vertices.foreach_set('co', C2.ravel()); me.update()
b = bmesh.new(); b.from_mesh(me); q = K['cut']; kill = [v for v in b.verts if v.co.z < q['z'] and v.co.y < q['y0'] + (v.co.z - q['z']) * q['slope']]; print('CUT', len(kill)); bmesh.ops.delete(b, geom=kill, context='VERTS'); b.to_mesh(me); b.free(); bpy.ops.wm.save_as_mainfile(filepath=out)
