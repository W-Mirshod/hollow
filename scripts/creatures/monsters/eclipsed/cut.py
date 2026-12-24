# What is what on the generated body: which of it goes, which keeps its detail, what each point is (for the weights). Metres, facing -Y.
import math, numpy as np
from weigh import ss
import parts as X
YC = .16
def place(P):
    """Scale and shift that stand the generated body in metres: feet on 0, top of the skull at 3.11, the middle of the hips over 0."""
    lo, hi = P.min(0), P.max(0); H = hi[2] - lo[2]; ft = P[P[:, 2] < lo[2] + .02 * H]; cx = (ft[:, 0].min() + ft[:, 0].max()) / 2; sk = P[(np.abs(P[:, 0] - cx) < .03 * H) & (P[:, 2] < lo[2] + .87 * H) & (P[:, 1] < lo[1] + .24 * H + .0)]; top = sk[:, 2].max() if len(sk) else hi[2]; k = 3.11 / (top - lo[2])
    return k, np.array([cx, YC / k, lo[2]])
RIM = -.235      # the crater's rim lies near this depth
def face(f): return np.interp(np.degrees(np.arctan2(np.sin(f), np.abs(np.cos(f)))), [-90, -60, -30, 0, 45, 90], [-.20, -.15, -.10, -.09, -.13, -.20])   # what stands in front of this, round the mouth, goes: the generated lips and teeth
def gone(P, J, B):
    x, y, z = P.T; c = J['crater']; f = np.arctan2(z - c[2], x - c[0]); r = np.hypot(x - c[0], z - c[2]); g = J.get('grow', [1])[0]
    m = (y > .35) & (z > 2.2)                                                                              # the halo
    m |= ((r < X.egg(f) * g * 1.02) & (y < -.09) | (r < X.egg(f) * .70) & (y < .045)) & (z > 2.60)                                                   # the mouth
    for s, S in (('l', 1), ('r', -1)): w = np.array(J['wrist_' + s]); d = np.array(J['hand_dir']) * [S, 1, 1]; d = d / np.linalg.norm(d); q = P - w; t = q @ d; m |= (x * S > .5) & (z > 1.5) & ((y < -.350) | (t > -.05) & (np.linalg.norm(q - t[:, None] * d, axis=1) < .080) & (y < -.25))
    m |= (z < .115) & (y < -.115) & (np.abs(x) > .235) & (np.abs(x) < .50)                                    # the stubs of toes
    return m
def extra(J, B, X):
    """Feet and shins of our own: when it hangs in the air they hang out of the robe."""
    o = {}
    for s, S in (('l', 1), ('r', -1)): a, t, k = [np.array(J[n + s]) for n in ('ankle_', 'toe_', 'knee_')]; g = (t - a) * [S, 1, 0]; p = X.hand(a, S, tris=520, voxel=.0026, d=tuple(g), seed=3 + S, foot=k); o['foot_' + s] = (p['hi'], p['lo'], p['far'])
    return o
def slit(o, J, X):
    """Cut the generated lips off along a smooth line, and say where that line runs: for each angle round the mouth how far out."""
    import bmesh; cx, _, cz = J['crater']; b = bmesh.new(); b.from_mesh(o.data)
    def field():
        P = np.array([v.co for v in b.verts]); f = np.arctan2(P[:, 2] - cz, P[:, 0] - cx); s = np.hypot(P[:, 0] - cx, P[:, 2] - cz) / X.egg(f); return P, f, s, np.where((s < 1.5) & (P[:, 2] > 2.60) & (P[:, 1] < .02), P[:, 1] - face(f), 1.0)
    b.verts.ensure_lookup_table(); P, f, s, v = field(); v[np.abs(v) < 1e-4] = 1e-4; new = {}
    for e in list(b.edges):
        i, j = e.verts[0].index, e.verts[1].index
        if v[i] * v[j] < 0 and max(abs(v[i]), abs(v[j])) < .5: _, n = bmesh.utils.edge_split(e, e.verts[0], abs(v[i]) / (abs(v[i]) + abs(v[j]))); new[n] = 1
    for q in {q for n in new for q in n.link_faces}:
        w = [x for x in q.verts if x in new]
        if len(w) == 2: bmesh.utils.face_split(q, w[0], w[1])
    b.verts.index_update(); P, f, s, v = field(); on = np.array([x in new for x in b.verts]); v[on] = 0; bmesh.ops.delete(b, geom=[q for q in b.faces if min(v[x.index] for x in q.verts) < 0], context='FACES'); bmesh.ops.triangulate(b, faces=[q for q in b.faces if len(q.verts) > 3]); L = np.array([(math.atan2(x.co.z - cz, x.co.x - cx) % (2 * math.pi), 0, x.co.y) for x in new if x.is_valid and x.link_faces]); rr = np.array([math.hypot(x.co.x - cx, x.co.z - cz) for x in new if x.is_valid and x.link_faces]); L[:, 1] = rr / X.egg(L[:, 0]); bmesh.ops.delete(b, geom=[x for x in b.verts if not x.link_faces], context='VERTS'); b.to_mesh(o.data); b.free(); return L
def biggest(o):
    """Only what hangs together with the body stays."""
    import bmesh; b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); n = len(b.verts); lab = np.full(n, -1); k = 0; sizes = []
    for v0 in b.verts:
        if lab[v0.index] >= 0: continue
        st = [v0]; lab[v0.index] = k; m = 0
        while st:
            x = st.pop(); m += 1
            for e in x.link_edges:
                y = e.other_vert(x)
                if lab[y.index] < 0: lab[y.index] = k; st.append(y)
        sizes.append(m); k += 1
    z = np.array([v.co.z for v in b.verts]); big = int(np.argmax(sizes)); bad = (lab != big) & np.isin(lab, [i for i in range(k) if sizes[i] < 3000 or z[lab == i].min() > 2.5]); bmesh.ops.delete(b, geom=[b.verts[i] for i in np.nonzero(bad)[0]], context='VERTS'); b.to_mesh(o.data); b.free(); return sorted(sizes)[::-1][:8]
def loops(b, near):
    """Closed boundary lines, as lists of vertices."""
    E = {}; out = []
    for e in b.edges:
        if len(e.link_faces) == 1 and near(e.verts[0].co) and near(e.verts[1].co): [E.setdefault(v, []).append(e) for v in e.verts]
    seen = set()
    for v0 in E:
        if v0 in seen: continue
        L = [v0]; seen.add(v0); v = v0
        while True:
            w = next((e.other_vert(v) for e in E[v] if e.other_vert(v) not in seen), None)
            if w is None: break
            seen.add(w); L.append(w); v = w
        out.append(L)
    return out
def weld(o, lip, J, X):
    """Sew the made lip into the body's skin and ease the seam till no line is left."""
    import bmesh, bpy; from mathutils.kdtree import KDTree; cx, _, cz = J['crater']; n0 = len(o.data.vertices); X.only(o); bpy.ops.mesh.customdata_custom_splitnormals_clear() if o.data.has_custom_normals else None; lip.select_set(True); bpy.ops.object.join(); b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); ang = lambda v: math.atan2(v.co.z - cz, v.co.x - cx) % (2 * math.pi); s = lambda v: math.hypot(v.co.x - cx, v.co.z - cz)
    L = loops(b, lambda c: c.z > 2.55 and c.y < 0); A = [l for l in L if l[0].index < n0 and len(l) > 60]; C = [l for l in L if l[0].index >= n0]; A = max(A, key=lambda l: np.mean([s(v) for v in l])); C = max(C, key=lambda l: np.mean([s(v) for v in l]))
    def turn(l):
        d = np.diff(np.unwrap([ang(v) for v in l])).sum(); l = l if d > 0 else l[::-1]; i = int(np.argmin([ang(v) for v in l])); l = l[i:] + l[:i]; return l, np.maximum.accumulate(np.unwrap([ang(v) for v in l]))
    (A, fa), (C, fc) = turn(A), turn(C); i = j = 0; na, nc = len(A), len(C); strip = set(); vote = 0.0; mi = max((f.material_index for f in C[0].link_faces))
    while i < na or j < nc:   # a strip of triangles between the two lines
        if j >= nc or (i < na and fa[(i + 1) % na] + (2 * math.pi if i + 1 >= na else 0) < fc[(j + 1) % nc] + (2 * math.pi if j + 1 >= nc else 0)): t = (A[i % na], A[(i + 1) % na], C[j % nc]); i += 1
        else: t = (A[i % na], C[(j + 1) % nc], C[j % nc]); j += 1
        ref = sum((g.normal for v in t for g in v.link_faces if g not in strip), t[0].normal * 0)
        try: f = b.faces.new(t)
        except ValueError: continue
        f.material_index = mi; f.smooth = True; strip.add(f)
    for i in range(na - 1):
        e = next((e for e in A[i].link_edges if e.other_vert(A[i]) is A[i + 1]), None); l = next((l for l in (e.link_loops if e else []) if l.face not in strip), None); vote += 0 if l is None else 1 if l.vert is A[i] else -1
    [f.normal_flip() for f in strip] if vote > 0 else None
    img = next(n.image for m in o.data.materials if m and m.use_nodes for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB'); W, H = img.size; q = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(q); q = q.reshape(H, W, 4)[..., :3]; uv = b.loops.layers.uv.active; own = []
    for v in A:   # the body's own colour along the seam, so that the lip runs into it
        l = next((l for l in v.link_loops if l.face.material_index != mi), None); x, y = l[uv].uv; own.append(np.median(q[int(np.clip(y * H, 3, H - 4)) - 3 : int(np.clip(y * H, 3, H - 4)) + 4, int(np.clip(x * W, 3, W - 4)) - 3 : int(np.clip(x * W, 3, W - 4)) + 4].reshape(-1, 3), 0))
    own = np.array(own); own = np.where(own <= .04045, own / 12.92, ((own + .055) / 1.055) ** 2.4); own = np.stack([np.convolve(np.r_[own[-9:, i], own[:, i], own[:9, i]], np.ones(19) / 19, 'valid') for i in range(3)], 1); tone = b.verts.layers.float_color['tone']; wet = b.verts.layers.float['wet']; ka = KDTree(na); [ka.insert(v.co, k) for k, v in enumerate(A)]; ka.balance(); P = np.array([v.co for v in b.verts if v.index >= n0 or v in set(A)]) if False else None
    for k, v in enumerate(A): v[tone] = (*own[k], 1); v[wet] = .62
    b.verts.index_update(); R = [v for v in b.verts if v.index >= n0]; P = np.array([v.co for v in R]); mot = np.clip(1 + .5 * X.fbm(P, 34, 4, 12) + .22 * X.fbm(P, 150, 3, 8), .4, 1.6)
    for v, m in zip(R, mot):
        _, k, d = ka.find(v.co); g = math.exp(-(d / .032) ** 2); v[tone] = tuple(np.array(v[tone])[:3] * (1 - g) + own[k] * m * g) + (1,)
    kd = KDTree(na + nc); [kd.insert(v.co, k) for k, v in enumerate(A + C)]; kd.balance(); band = [(v, math.exp(-(kd.find(v.co)[2] / .016) ** 2)) for v in b.verts if v.co.z > 2.55 and v.co.y < .06 and kd.find(v.co)[2] < .045]; inner = {v for v, _ in band if v.is_boundary}
    for _ in range(60):
        new = [(v, v.co + (sum((e.other_vert(v).co for e in v.link_edges), v.co * 0) / len(v.link_edges) - v.co) * .6 * w) for v, w in band if v not in inner]
        for v, c in new: v.co = c
    b.normal_update(); b.to_mesh(o.data); b.free(); o.data.update(); return na, nc
def keep(P, J):
    x, y, z = P.T; w = np.zeros(len(P)); w = np.maximum(w, .75 * (z > 2.45) * (np.abs(x) < .22) * (y < .05)); w = np.maximum(w, .45 * (z > 1.85) * (np.abs(x) < .22) * (y < 0)); return w
def stretch(P, J):
    c = np.array(J['crater']) + [0, .08, .02]; d = np.linalg.norm(P - c, axis=1); k = 1 + .75 * (1 - ss(d, .24, .50)); return c + (P - c) * k[:, None]
def near_by(P, E, seeds):
    """Which of the seed groups each point is nearest to along the surface (inf: none)."""
    import heapq; D = []; L = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); N = [[] for _ in P]
    for (a, b), l in zip(E.tolist(), L.tolist()): N[a].append((b, l)); N[b].append((a, l))
    for s in seeds:
        d = np.full(len(P), np.inf); d[s] = 0; q = [(0.0, int(i)) for i in np.nonzero(s)[0]]; heapq.heapify(q)
        while q:
            a, i = heapq.heappop(q)
            if a > d[i]: continue
            for j, l in N[i]:
                if a + l < d[j]: d[j] = a + l; heapq.heappush(q, (a + l, j))
        D.append(d)
    return D
def label(P, J, E):
    """robe, sleeves, feet, head. A sleeve hangs against the robe: what is nearer to which along the cloth decides, not where it is."""
    _, spot = np.unique(np.round(P / 2e-4), axis=0, return_inverse=True); spot = spot.ravel(); ns = spot.max() + 1; Q = np.zeros((ns, 3)); Q[spot] = P; F = spot[E]; F = F[F[:, 0] != F[:, 1]]
    x, y, z = Q.T; ax = np.abs(x); gap = np.interp(z, [.9, 1.0, 1.17, 1.32, 1.70, 1.86, 2.3], [.49, .47, .41, .385, .325, .30, .27]); o = np.full(ns, 'robe', object)
    robe = (ax < gap - .06) & (z < 1.84) | (z < .92); arm = (ax > gap + .09) & (z > .93) & (z < 1.95)
    dr, da = near_by(Q, F, [robe, arm]); o[(da < dr) & (z < 1.90)] = 'arm'; o[(z >= 1.90) & (ax > gap)] = 'arm'; lone = np.isinf(dr) & np.isinf(da); o[lone & (ax > gap) & (z > .93) & (z < 1.9)] = 'arm'
    for s, S in (('l', 1), ('r', -1)): o[(o == 'arm') & (x * S > 0)] = 'sleeve_' + s
    o[(z > 2.63) & (ax < .175) & (y < .165) & ((z > 2.70) | (np.hypot(x, y - .02) < .15) | (y < -.12))] = 'head'; o[(z > 2.42) & (z <= 2.70) & (np.hypot(x, y - .02) < .125)] = 'head'
    return list(o[spot])
