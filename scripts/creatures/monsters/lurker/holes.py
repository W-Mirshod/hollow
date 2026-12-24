# blender -b in.blend -P holes.py -- : open edges of the light body after welding by place (seams do not count), loop by loop
import bpy, numpy as np
from collections import defaultdict
o = bpy.data.objects.get('body') or max((o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('hi') and not o.name.endswith('_lod')), key=lambda o: len(o.data.polygons)); me = o.data
P = np.array([v.co for v in me.vertices]); _, w = np.unique(np.round(P / 2e-5).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); ec = defaultdict(list)
for f in me.polygons:
    v = [w[i] for i in f.vertices]
    for a, b in zip(v, v[1:] + v[:1]): ec[(min(a, b), max(a, b))].append((a, b, f.index))
op = [x[0] for x in ec.values() if len(x) == 1]; nm = sum(len(x) > 2 for x in ec.values()); adj = defaultdict(list); rep = {}
for i, q in enumerate(w): rep[q] = i
for a, b, f in op: adj[a].append(b); adj[b].append(a)
seen = set(); k = 0
for s in list(adj):
    if s in seen: continue
    st, c = [s], []; seen.add(s)
    while st:
        x = st.pop(); c.append(x)
        for y in adj[x]:
            if y not in seen: seen.add(y); st.append(y)
    q = P[[rep[i] for i in c]]; k += 1; print('HOLE', len(c), 'at', q.mean(0).round(3), 'span', (q.max(0) - q.min(0)).round(3), 'deg', sorted({len(adj[i]) for i in c}))
print('HOLES', k, 'open edges', len(op), 'edges with 3+ faces', nm, o.name, len(me.polygons))
