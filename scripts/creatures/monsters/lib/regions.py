# blender -b <x>_rig.blend -P regions.py -- regions.json out.blend : hard parts belong to one bone. Each region is an outline on the front view
# (metres, x to the creature's left, z up) with a depth range; inside it the skin goes over to its bone, over `soft` metres at the edge.
# [{"bone": "jaw", "poly": [[x, z], ...], "y": [front, back], "soft": .012, "of": ["Head", "neck_01"], "mirror": false}, ...]
# of: only skin that already hangs mostly on these bones. mirror: the same for _r, x turned round.
import bpy, sys, json, numpy as np
spec, out = sys.argv[sys.argv.index('--') + 1 :][:2]; L = json.load(open(spec)); m = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices)); G = [g.name for g in m.vertex_groups]
L += [dict(r, bone=r['bone'][:-2] + '_r', poly=[[-x, z] for x, z in r['poly']], of=[b[:-2] + '_r' if b.endswith('_l') else b for b in r['of']] if r.get('of') else None) for r in L if r.get('mirror')]
P = np.array([v.co for v in m.data.vertices]); W = np.zeros((len(P), len(G)))
for v in m.data.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
def inside(P, poly):
    """Distance to the outline, positive inside."""
    x, z = P[:, 0], P[:, 2]; c = np.zeros(len(P), bool); d = np.full(len(P), 9.0); A = np.array(poly, float)
    for a, b in zip(A, np.roll(A, -1, 0)):
        hit = ((a[1] > z) != (b[1] > z)) & (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1] + 1e-12) + a[0]); c ^= hit
        e = b - a; t = np.clip(((x - a[0]) * e[0] + (z - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - t * e[0], z - a[1] - t * e[1]))
    return np.where(c, d, -d)
for r in L:
    s = r.get('soft', .012); d = inside(P, r['poly']); y = r.get('y', [-9, 9]); d = np.minimum(d, np.minimum(P[:, 1] - y[0], y[1] - P[:, 1])); w = np.clip(d / s, 0, 1); w = w * w * (3 - 2 * w)
    if r.get('of'): w = w * (W[:, [G.index(b) for b in r['of'] if b in G]].sum(1) > .5)
    k = G.index(r['bone']); W *= (1 - w)[:, None]; W[:, k] += w; print('REGION', r['bone'], int((w > .5).sum()), 'vertices')
for g in m.vertex_groups: g.remove(range(len(P)))
keep = np.argsort(-W, 1)[:, :4]
for i in range(len(P)):
    q = W[i, keep[i]]; q = q / q.sum()
    for j, x in zip(keep[i], q):
        if x > .004: m.vertex_groups[int(j)].add([i], float(x), 'REPLACE')
for b in next(o for o in bpy.data.objects if o.type == 'ARMATURE').data.bones: b.use_deform = True   # autorig kept these out of its heat weights (_opt.no_deform)
bpy.ops.wm.save_as_mainfile(filepath=out)
