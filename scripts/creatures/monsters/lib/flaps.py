# Weights for a wound that opens: blender -b rig.blend -P flaps.py -- spec.json out.blend
# spec: [{"l": bone, "r": bone, "cx": 0, "rows": [[z, lo, hi, rim, flank], ...], "y": [front, back], "fade": f, "ramp": r}, ...]   metres, |x| off cx by height
# In a wound like this a groove runs between the flesh that stands in the middle and each torn, toothed side. At every height the groove is the
# deepest place of the front with |x| between `lo` and `hi`. Flesh inside the grooves stays with the body, whatever hangs over them (teeth) goes
# with its side: told apart along the skin, not by x. From the groove the weight climbs to 1 over `ramp` metres, stays 1 over teeth and `rim` and
# falls back to 0 at the `flank`, so the skin swings like a door. Only the front takes part (y front to back, fading over the last third).
import bpy, sys, json, heapq, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; spec = json.load(open(a[0])); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); me = m.data
P = np.array([v.co[:] for v in me.vertices]); N = np.array([v.normal[:] for v in me.vertices]); names = [g.name for g in m.vertex_groups]; W = np.zeros((len(P), len(names))); F = [p.vertices[:] for p in me.polygons]; E = np.array([e.vertices[:] for e in me.edges]); k = P[:, 2].max() / 2.3
for v in me.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
ss = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1)); nb = [[] for _ in P]; EL = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1); EM = (P[E[:, 0]] + P[E[:, 1]]) / 2
def grow(seeds, cost):   # nearest seed's label and the way there, along the edges
    near = [[] for _ in P]
    for (i, j), c in zip(E, cost): near[i].append((j, c)); near[j].append((i, c))
    d = np.full(len(P), 1e9); lab = np.full(len(P), -1); q = []
    for l, idx in seeds:
        for i in idx: d[i] = 0; lab[i] = l; q.append((0., int(i)))
    heapq.heapify(q)
    while q:
        c, i = heapq.heappop(q)
        if c > d[i]: continue
        for j, w in near[i]:
            if c + w < d[j]: d[j] = c + w; lab[j] = lab[i]; heapq.heappush(q, (c + w, int(j)))
    return lab, d
for s in spec:
    R = np.array(s['rows'], float); R = R[R[:, 0].argsort()]; cx = s.get('cx', 0); z = P[:, 2]; row = lambda zz, c: np.interp(zz, R[:, 0], R[:, c]); y0, y1 = s['y']; ZS = np.arange(R[0, 0], R[-1, 0], .01 * k); A = P[np.array(F)]
    # the groove, slice by slice
    G = {1: [], -1: []}
    for zz in ZS:
        t = A[(A[:, :, 2].min(1) < zz) & (A[:, :, 2].max(1) > zz)]; pts = []
        for p in t:
            q = []
            for i, j in ((0, 1), (1, 2), (2, 0)):
                u, w = p[i, 2] - zz, p[j, 2] - zz
                if u * w < 0: q.append(p[i] + (p[j] - p[i]) * u / (u - w))
            if len(q) == 2: pts += [q[0] + (q[1] - q[0]) * f for f in np.linspace(0, 1, 12)]
        pts = np.array(pts) if pts else np.zeros((0, 3)); step = .004 * k
        for sd in (1, -1):
            u = sd * (pts[:, 0] - cx); b = np.round(u / step).astype(int); best = None
            for i in range(int(row(zz, 1) / step), int(row(zz, 2) / step) + 1):
                y = pts[b == i, 1]
                if len(y) and y.min() < y1 and (best is None or y.min() > best[1]): best = (i * step, y.min())
            G[sd].append(best or (np.nan, np.nan))
    gv = {}
    for sd in G:
        g = np.array(G[sd]); ok = ~np.isnan(g[:, 0]); g = np.stack([np.interp(ZS, ZS[ok], g[ok, c]) for c in (0, 1)], 1); g = np.stack([np.median(np.stack([np.roll(g, r, 0) for r in range(-2, 3)]), 0)][0:1], 0)[0]; g = (g + np.roll(g, 1, 0) + np.roll(g, -1, 0)) / 3 if len(g) > 6 else g; g[0], g[-1] = g[1], g[-2]; gv[sd] = g
        print('[flaps] groove', s['l'][:-2], sd, ' '.join(f'{zz:.2f}:{x:.3f}' for zz, x in list(zip(ZS, g[:, 0]))[::max(1, len(ZS) // 8)]))
    line = np.concatenate([np.stack([cx + sd * gv[sd][:, 0], gv[sd][:, 1], ZS], 1) for sd in gv]); near = lambda Q: np.sqrt(((Q[:, None] - line[None]) ** 2).sum(-1).min(1))
    u = np.abs(P[:, 0] - cx); side = np.where(P[:, 0] > cx, 1, -1); gx = np.where(side > 0, np.interp(z, ZS, gv[1][:, 0]), np.interp(z, ZS, gv[-1][:, 0])); inside = (z > R[0, 0]) & (z < R[-1, 0]) & (P[:, 1] < y1)
    mass = np.where(inside & (u < gx * .72) & (N[:, 1] < -.2))[0]; lip = np.where((u > row(z, 3) - .01 * k) & (N[:, 1] < .3) | (z > R[-1, 0]) | (z < R[0, 0]))[0]
    lab, _ = grow([(0, mass), (1, lip)], EL * (1 + 40 * np.exp(-(near(EM) / (.014 * k)) ** 2))); _, d = grow([(0, np.where(lab == 0)[0])], EL); ramp = s.get('ramp', .05 * k)
    w = np.where(lab == 1, ss((d - .25 * ramp) / ramp), 0.) * ss((row(z, 4) - u) / np.maximum(row(z, 4) - row(z, 3), 1e-4)) * ss((y1 - P[:, 1]) / ((y1 - y0) / 3)) * inside
    f = s.get('fade', .08); w *= ss((z - R[0, 0]) / f) * ss((R[-1, 0] - z) / f)
    for b, sd in ((s['l'], 1), (s['r'], -1)):
        if b not in names: m.vertex_groups.new(name=b); names.append(b); W = np.hstack([W, np.zeros((len(P), 1))])
        i = names.index(b); c = w * (side == sd); W *= (1 - c)[:, None]; W[:, i] += c; print('[flaps]', b, 'full', int((c > .95).sum()), 'part', int((c > .02).sum()), 'middle', int(((lab == 0) & (side == sd)).sum()))
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); G = {g.name: g for g in m.vertex_groups}
for v in me.vertices:
    for g in list(v.groups): m.vertex_groups[g.group].remove([v.index])
for i in range(len(P)):
    for j, w in zip(top[i], tw[i]):
        if w > .004: G[names[j]].add([i], float(w), 'REPLACE')
for s in spec:
    for b in (s['l'], s['r']): arm.data.bones[b].use_deform = True
bpy.ops.wm.save_as_mainfile(filepath=a[1])
