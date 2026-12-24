# mouth.py (called by low.py, env MOUTH=cfg.json) : the generator turns needle teeth into lumps. The lumps are cut out along a torn
# line and the edge is drawn inwards, ring by ring, into a real throat (one skin, no gaps), painted with the picture's own mouth.
# cfg: mouth [cx, cz, rx, rz, ymax] metres, throat = depth
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def throat(body, cfg, xf, war):
    cx, cz, rx, rz, ym = cfg['mouth']; dep = cfg.get('throat', .075); me = body.data; rng = np.random.default_rng(8); ph = rng.uniform(0, 6.28, 6)
    torn = lambda th: 1 + sum(a * np.sin(n * th + p) for a, n, p in zip((.030, .028, .022, .018, .014, .010), (2, 3, 5, 8, 13, 21), ph))
    tr = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get()); N = 48; th = np.arange(N) * 2 * np.pi / N
    def front(x, z): h = tr.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)), 6)[0]; return h.y if h else np.nan
    def lane(q, w=11): y = np.array([front(cx + rx * q * np.cos(a), cz + rz * q * np.sin(a)) for a in th]); r = np.r_[y[-(w // 2):], y, y[:w // 2]]; return np.array([np.nanmedian(r[i:i + w]) for i in range(N)])
    per = lambda a, t: np.interp(np.mod(t, 2 * np.pi), np.r_[th, 2 * np.pi], np.r_[a, a[0]]); l1, l2 = lane(1.18), lane(1.4)
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5); b.verts.ensure_lookup_table()
    P = np.array([v.co[:] for v in b.verts]); u, v = (P[:, 0] - cx) / rx, (P[:, 2] - cz) / rz; e = np.hypot(u, v); t = np.arctan2(v, u); Y = per(l1, t); Z = np.minimum(Y, Y + (per(l2, t) - Y) * np.clip((e - 1.18) / .22, 0, 1))
    ss = lambda x, a, c: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (c - a), 0, 1)); mir = lambda a: np.maximum(a, per(a, np.pi - th)); s1, s2 = mir(l1), mir(l2); Z = per(s1, t) + (per(s2, t) - per(s1, t)) * np.clip((e - 1.18) / .22, 0, 1.6)
    limit = Z - .005 - .06 * ss(e, 1.35, 1.75) - .06 * ss(v, .9, 1.12) * (1 - ss(np.abs(u), .35, .7)); push = (P[:, 1] < limit) & (e < 1.75) & (P[:, 1] < ym)   # swollen lips are pressed back to the face, the deeper of the two sides being the honest one
    P[push, 1] = limit[push] - .12 * (limit[push] - P[push, 1])   # a trace of the relief stays, so that folds keep their order
    for i in np.where(push)[0]: b.verts[i].co.y = P[i, 1]
    b.normal_update(); fold = [f for f in b.faces if f.normal.y > .15 and all(push[q.index] for q in f.verts)]; bmesh.ops.delete(b, geom=fold, context='FACES_ONLY'); print('folds', len(fold))
    kill = (e < torn(t) * .99) & (P[:, 1] < cfg.get('back', .075)); print('MOUTH pressed', int(push.sum()))
    bmesh.ops.delete(b, geom=[b.verts[i] for i in np.where(kill)[0]], context='VERTS')
    def pieces():
        b.verts.ensure_lookup_table(); b.verts.index_update(); lab = np.arange(len(b.verts)); ed = np.array([(q.verts[0].index, q.verts[1].index) for q in b.edges])
        while True:
            a = lab.copy(); np.minimum.at(a, ed[:, 0], lab[ed[:, 1]]); np.minimum.at(a, ed[:, 1], lab[ed[:, 0]]); a = a[a]; a = a[a]
            if (a == lab).all(): return lab
            lab = a
    lab = pieces(); q, c = np.unique(lab, return_counts=True); bad = np.isin(lab, q[c < c.max() * .02]); bmesh.ops.delete(b, geom=[b.verts[i] for i in np.where(bad)[0]], context='VERTS')
    # the wound's edge: the longest open loop round the mouth; every other small hole there is closed
    near = lambda p: np.hypot((p.x - cx) / rx, (p.z - cz) / rz) < 1.9 and p.y < ym + .05
    for _ in range(3): x = [v for v in b.verts if near(v.co) and v.is_boundary and sum(q.is_boundary for q in v.link_edges) != 2]; bmesh.ops.delete(b, geom=x, context='VERTS') if x else None
    op = {q for q in b.edges if q.is_boundary and near(q.verts[0].co)}; loops = []
    while op:
        q = op.pop(); a, z = q.verts; path = [a, z]
        while path[-1] is not path[0]:
            nx = [k for k in path[-1].link_edges if k in op]
            if not nx: break
            op.discard(nx[0]); path.append(nx[0].other_vert(path[-1]))
        loops.append(path)
    loops.sort(key=len, reverse=True); big = [l for l in loops if len(l) > 60]; fr = min(big, key=lambda l: np.mean([v.co.y for v in l])); loops.remove(fr); loops.insert(0, fr); print('MOUTH loops', [(len(l), round(float(np.mean([v.co.y for v in l])), 3)) for l in loops[:4]]); main = loops[0][:-1] if loops[0][0] is loops[0][-1] else loops[0]; print('MOUTH cut', int(kill.sum()), 'pieces dropped', int(bad.sum()), 'edge', len(main), 'closed', loops[0][0] is loops[0][-1], 'other holes', [len(x) for x in loops[1:8]])
    for l in loops[1:]:
        if len(l) > 45: continue   # the shell's inner side, behind the throat
        k = {v for v in l}; ee = [q for q in b.edges if q.is_boundary and q.verts[0] in k and q.verts[1] in k]
        try: bmesh.ops.holes_fill(b, edges=ee, sides=0)
        except Exception as x: print('hole left', x)
    ang = lambda p: np.arctan2((p.z - cz) / rz, (p.x - cx) / rx); area = sum(main[i].co.x * main[(i + 1) % len(main)].co.z - main[(i + 1) % len(main)].co.x * main[i].co.z for i in range(len(main)))
    if area < 0: main = main[::-1]
    for _ in range(6): C = [v.co.copy() for v in main]; [setattr(v, 'co', C[i] * .5 + (C[i - 1] + C[(i + 1) % len(C)]) * .25) for i, v in enumerate(main)]   # the edge is torn, not jagged
    uvl = b.loops.layers.uv.active; k_, c0, lo = xf['k'], xf['cx'], xf['lo']; F0 = 1024 / np.tan(np.radians(15)); ymean = float(np.mean([v.co.y for v in main]))
    def uv(p): x, y, z = p.x / k_ + c0, (ymean + (p.y - ymean) * .4) / k_, p.z / k_ + lo; d = y + 1.8660254; return ((F0 * x / d + 1024) / 2048, 1 - (-F0 * z / d + 1024) / 2048)
    mi = len(me.materials); prev = main; co = [v.co.copy() for v in main]; rad = [np.hypot((p.x - cx) / rx, (p.z - cz) / rz) for p in co]; A = [ang(p) for p in co]
    # keep the turn round the wound steady, so that the rings never fold
    A = np.unwrap(A); A = np.maximum.accumulate(A); n = len(main); steps = ((.97, .10), (.90, .28), (.80, .50), (.66, .72), (.48, .89), (.26, .98))
    for s, d in steps:
        g = min(1., (1 - s) * 2.2); row = []
        for i in range(n):
            r = rad[i] * (1 - g) + 1.0 * g; row.append(b.verts.new((cx + rx * r * s * np.cos(A[i]), co[i].y * (1 - g) + ymean * g + dep * d, cz + rz * r * s * np.sin(A[i]) - .012 * d)))
        for i in range(n):
            j = (i + 1) % n; f = b.faces.new((prev[i], prev[j], row[j], row[i])); f.material_index = mi; f.smooth = True
            for l in f.loops: l[uvl].uv = uv(l.vert.co)
        prev = row
    m = b.verts.new((cx, ymean + dep, cz - .012))
    for i in range(n):
        f = b.faces.new((prev[i], prev[(i + 1) % n], m)); f.material_index = mi; f.smooth = True
        for l in f.loops: l[uvl].uv = uv(l.vert.co)
    b.normal_update(); T = [f for f in b.faces if f.material_index == mi]
    if sum(f.normal.y * f.calc_area() for f in T) > 0: bmesh.ops.reverse_faces(b, faces=T)
    b.to_mesh(me); b.free()
    if me.has_custom_normals: bpy.context.view_layer.objects.active = body; body.select_set(True); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    mt = bpy.data.materials.new('mouth'); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .3; im = mt.node_tree.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(war); mt.node_tree.links.new(im.outputs[0], bs.inputs['Base Color']); me.materials.append(mt)
    v = np.array([p.normal.y for p in me.polygons if p.material_index == mi]); print('MOUTH throat faces', len(v), 'facing out', round(float((v < 0).mean()), 2))
