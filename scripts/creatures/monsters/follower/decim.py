# Region by region decimation: each part is brought to its own triangle count, so the face keeps what the coat can spare.
import bpy, numpy as np
import regions
def coords(o): v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)
def faces_in(o, p): f = np.empty(len(o.data.polygons) * 3, np.int32); o.data.polygons.foreach_get('vertices', f); return p[f.reshape(-1, 3)].max(1)
def cut(o, targets, grow=2):
    """targets: {part: triangles}; the parts in this order."""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for k, n in targets.items():
        p = regions.part(coords(o)); fp = faces_in(o, p); have = int((fp == k).sum())
        if have <= n: print('[decim] part', k, 'has', have); continue
        e = np.empty(len(o.data.edges) * 2, np.int32); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); m = p == k
        for _ in range(grow): g = m.copy(); g[e[:, 0]] |= m[e[:, 1]]; g[e[:, 1]] |= m[e[:, 0]]; m = g
        o.vertex_groups.clear(); vg = o.vertex_groups.new(name='cut'); vg.add([int(i) for i in np.where(m)[0]], 1.0, 'REPLACE'); tot = len(o.data.polygons); extra = int((m[np.array([q.vertices[:] for q in o.data.polygons])].all(1)).sum()) - have
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = max(.0001, (tot - have + n - extra * .6) / tot); d.vertex_group = 'cut'; d.vertex_group_factor = 1.0; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
        fp = faces_in(o, regions.part(coords(o))); print('[decim] part', k, have, '->', int((fp == k).sum()), 'total', len(o.data.polygons))
    o.vertex_groups.clear()
