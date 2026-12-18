# Decimate a skinned Blender mesh with meshoptimizer (seam-aware: UV and normal seams stay intact, so no triangle
# straddles two UV islands). Vertices keep their positions, weights, UVs and normals; only triangles change.
import bpy, bmesh, numpy as np, subprocess, os

def decimate(m, target, suffix, log=print, tmp='/tmp/rig/work/simp'):
    me = m.data; me.calc_loop_triangles()
    nl = len(me.loops)
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    uv = np.empty(nl * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    key = np.concatenate([lv[:, None].astype(np.float64), np.round(uv, 5), np.round(cn, 3)], 1)
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    sv = lv[first]                                   # split vertex -> Blender vertex
    tl = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    idx = inv[tl].astype(np.uint32)
    co[sv].astype(np.float32).tofile(tmp + '.pos')
    np.concatenate([uv[first], cn[first]], 1).astype(np.float32).tofile(tmp + '.att')
    idx.tofile(tmp + '.idx')
    r = subprocess.run(['node', '/tmp/rig/scripts/simp.mjs', tmp, str(int(target))], capture_output=True, text=True)
    log(r.stdout.strip(), r.stderr.strip()[-300:])
    out = np.fromfile(tmp + '.out', np.uint32).reshape(-1, 3)
    # new mesh
    used = np.unique(sv[out.ravel()])
    remap = -np.ones(len(me.vertices), np.int64); remap[used] = np.arange(len(used))
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    dw = bm.verts.layers.deform.verify()
    vs = [bm.verts.new(co[i]) for i in used]
    bm.verts.ensure_lookup_table()
    loopn = []
    skipped = 0
    for t in out:
        ov = remap[sv[t]]
        if len(set(ov.tolist())) < 3: skipped += 1; continue
        try: f = bm.faces.new([vs[i] for i in ov])
        except ValueError: skipped += 1; continue
        for l, s in zip(f.loops, t):
            l[uvl].uv = uv[first[s]]; loopn.append(cn[first[s]])
    # weights
    src_groups = {}
    for i, oi in enumerate(used):
        d = vs[i][dw]
        for g in me.vertices[int(oi)].groups: d[g.group] = g.weight
    nm = bpy.data.meshes.new(me.name + suffix)
    bm.to_mesh(nm); bm.free()
    for mat in me.materials: nm.materials.append(mat)
    nm.polygons.foreach_set('use_smooth', [True] * len(nm.polygons))
    nm.normals_split_custom_set(np.array(loopn, np.float32))
    c = bpy.data.objects.new(m.name + suffix, nm); bpy.context.scene.collection.objects.link(c)
    c.matrix_world = m.matrix_world.copy()
    for g in m.vertex_groups: c.vertex_groups.new(name=g.name)
    for md in m.modifiers:
        if md.type == 'ARMATURE':
            a = c.modifiers.new(md.name, 'ARMATURE'); a.object = md.object
    log('meshopt decimate', m.name, len(me.loop_triangles), '->', len(nm.polygons), 'tris; skipped', skipped)
    return c
