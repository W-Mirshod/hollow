# HOLLOW_WORK=.. AI3D=.. blender -b --factory-startup -P mourner_build.py -- mourner [clips] : air.py, with a far mesh of its own:
# more of its 2,500 triangles on the faces and hands, no gums, tongue or sinews, and the cuts between the blocks stay cuts.
# FAST=1 skips the far mesh (for looking at clips)
import sys, os, inspect
HERE = os.path.dirname(os.path.abspath(__file__)); AI = os.environ['AI3D']; sys.path[:0] = [HERE, AI, os.path.dirname(AI)]
import build, air, gutter, bpy, numpy as np
TEETH = []
def prepare(c):
    """before the cut: the parts I made by hand become simple ones that survive it (a deep black mouth behind the lips, black pits for eyes); the teeth come back afterwards"""
    import bmesh
    me = c.data; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(me); k = bm.faces.layers.int['part']; al = bm.verts.layers.float['al']; dl = bm.verts.layers.deform.active; bm.faces.ensure_lookup_table(); TEETH.clear(); seen = set()
    for f in bm.faces:
        if f[k] != 2 or f in seen: continue
        st = [f]; seen.add(f); q = []
        while st:
            g = st.pop(); q.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen: seen.add(h); st.append(h)
        ring = [(l.vert.co.copy(), l.link_loop_next.vert.co.copy()) for g in q for l in g.loops if len(l.edge.link_faces) == 1]; mid = sum((p for p, _ in ring), ring[0][0] * 0) / len(ring)
        tip = max((v for g in q for v in g.verts), key=lambda v: (v.co - mid).length); TEETH.append(([(mid + (p - mid) * 1.12, mid + (r - mid) * 1.12) for p, r in ring], mid + (tip.co - mid) * 1.06, dict(tip[dl].items())))
    pits = {v for f in bm.faces if f[k] == 5 for v in f.verts if v[al] == 0}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[k] in (2, 3, 4, 5, 6)], context='FACES')
    for left in (True, False):
        es = [e for e in bm.edges if e.is_boundary and all(v in pits and (v.co.x > .006) == left for v in e.verts)]
        if not es: continue
        vs = list({v for e in es for v in e.verts}); mid = sum((v.co for v in vs), vs[0].co * 0) / len(vs); mid.y += .010; o = bm.verts.new(mid)
        for g, w in vs[0][dl].items(): o[dl][g] = w
        for e in es: l = e.link_loops[0]; f = bm.faces.new((l.link_loop_next.vert, l.vert, o)); f[k] = 5; f.smooth = True
        print('FAR eye', len(es))
    deep = [v for v in bm.verts if v[al] > .4 and any(f[k] == 1 for f in v.link_faces)]; o = max(deep, key=lambda v: v[al]); bmesh.ops.weld_verts(bm, targetmap={v: o for v in deep if v != o})
    bm.to_mesh(me); bm.free(); me.validate()
    n = len(me.vertices); w = np.zeros(n); pt = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', pt); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); x, y, z = P.reshape(-1, 3).T; x = x - .006
    w[:] = .10; w[(z > .55) & (z < .85) & (np.abs(x) > .36)] = .22; w[(z > 1.25) & (np.abs(x) < .27)] = .18; w[(np.abs(x) > .07) & (np.abs(x) < .27) & (z > 1.27) & (z < 1.48) & (y < .07)] = .34; w[(np.abs(x) < .10) & (z > 1.24) & (z < 1.50) & (y < -.05)] = .62
    for p, f in zip(pt, me.polygons):
        if p in (1, 5, 7, 8):
            for v in f.vertices: w[v] = {1: .74, 5: 1, 7: .03, 8: 1}[p]
    g = c.vertex_groups.new(name='far')
    for i in range(n): g.add([i], float(w[i]), 'REPLACE')
def teeth(c):
    import bmesh
    me = c.data; bm = bmesh.new(); bm.from_mesh(me); k = bm.faces.layers.int['part']; dl = bm.verts.layers.deform.active; n = 0
    for ring, tip, w in TEETH:
        vs = {}
        def vert(p):
            q = tuple(round(x, 6) for x in p)
            if q not in vs:
                v = vs[q] = bm.verts.new(p)
                for g, x in w.items(): v[dl][g] = x
            return vs[q]
        for p, r in ring: f = bm.faces.new((vert(p), vert(r), vert(tip))); f[k] = 2; f.smooth = False; n += 1
    bm.to_mesh(me); bm.free(); print('FAR teeth', len(TEETH), n)
    import collections; pt = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', pt); print('FAR parts', collections.Counter(pt.tolist()))
def whole(m, c, got, mask):
    '''where the rays found nothing take the colour of the near mesh's closest faces'''
    def tri(o):
        me = o.data; P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); return P.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 3, 2)
    im = next(i for i in bpy.data.images if i.name.split('.')[0] == 'col'); a = np.empty(im.size[0] ** 2 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[0], im.size[0], 4)
    P, F, U = tri(m); Q, G, V = tri(c); pn = np.empty(len(F), np.int32); m.data.attributes['part'].data.foreach_get('value', pn); pf = np.empty(len(G), np.int32); c.data.attributes['part'].data.foreach_get('value', pf)
    st = pn == 0; bad = mask & (got[..., :3].mean(-1) < 1e-4); ref = gutter.paint(V, gutter.near_colour(P, F[st], U[st], a, Q)[G], got.shape[0]); got[bad] = ref[bad]; print('FAR missed', round(float(bad.mean()), 4))
    for p in (1, 2, 5, 8):      # the parts I made myself lie in layers a few millimetres deep: rays mix them up, so take each from its own kind
        i, s = pf == p, pn == p
        if i.any():
            cl = gutter.near_colour(P, F[s], U[s], a, Q, 3)
            if p == 1: k = np.clip((Q[:, 1] + .142) / .022, 0, 1)[:, None]; kk = gutter.paint(V[i], k[G[i]], got.shape[0])      # the throat is black
            own = gutter.cover(V[i], got.shape[0]); r = gutter.paint(V[i], cl[G[i]], got.shape[0]);
            if p == 1: t = np.clip((kk - .03) / .25, 0, 1); r[..., :3] = r[..., :3] * (1 - t * t * (3 - 2 * t)) + .002
            if p == 5: r[..., :3] = r[..., :3] * .3 + .002
            q = own & (r[..., :3].sum(-1) > 1e-5); got[q] = r[q]
    got[..., 3] = 1; return got
def plain(c, got, kind):
    V = np.empty(len(c.data.loops) * 2, np.float32); c.data.uv_layers[0].data.foreach_get('uv', V); V = V.reshape(-1, 3, 2); pf = np.empty(len(c.data.polygons), np.int32); c.data.attributes['part'].data.foreach_get('value', pf)
    for p, r in ((1, .85), (2, .40), (5, .9), (8, .85)):
        if (pf == p).any(): got[gutter.cover(V[pf == p], got.shape[0])] = (.5, .5, 1, 1) if kind == 'nrm' else (r, r, r, 1)
def forward(c):
    """the walls of mouth, eyes and tears face the front: the game's backlight makes glass of them otherwise"""
    me = c.data; pf = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', pf); n = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3, 3); i = np.isin(pf, (1, 5, 8)); n[i] = n[i] * .1 + np.array([0, -.9, 0]); n /= np.linalg.norm(n, axis=-1, keepdims=True); me.normals_split_custom_set(n.reshape(-1, 3).tolist())
if os.environ.get('FAST'):
    def dummy(m, n, name, size): me = bpy.data.meshes.new(name); me.from_pydata([(0, 0, 0), (0, 0, .01), (.01, 0, 0)], [], [(0, 1, 2)]); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
    build.far_mesh = dummy; air.R.export = lambda *a, **k: None
else:
    src = inspect.getsource(build.far_mesh)
    def sub(a, b): global src; assert src.count(a) == 1, a; src = src.replace(a, b)
    sub("bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0015); bpy.ops.object.mode_set(mode='OBJECT')", "prepare(c)")
    sub("d.use_collapse_triangulate = True;", "d.vertex_group = 'far'; d.vertex_group_factor = 8; d.ratio = (budget - sum(len(t[0]) for t in TEETH)) / R.tris([c]); d.invert_vertex_group = True; d.use_collapse_triangulate = True;")
    sub("bpy.ops.object.modifier_apply(modifier='dec');", "bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['far']); teeth(c);")
    sub("np.savez(t + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3))", "pt = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', pt); np.savez(t + '.npz', P=(P.reshape(-1, 3) - [0, .0397, 0]) / 2.2040 + [.004, 0, -.37211], F=F.reshape(-1, 3), part=pt)")
    sub("HERE + '/unwrap.py'", "MINE + '/unwrap2.py'"); sub("'4', '60']", "'4', '60', 'far']"); build.MINE = HERE      # more of the texture for the faces
    a, b = src.index("        # Spread each patch's edge outwards"), src.index("        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False)")
    src = src[:a] + '''        if colour: got = whole(m, c, got, MASK)
        if kind == 'nrm': got[got[..., 2] < .55] = (.5, .5, 1, 1)
        if not colour: plain(c, got, kind)
        got = clean(got, MASK, (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1))
''' + src[b:]   # black lines at the seams otherwise: gutter.py says why
    sub("    def bake(kind, what, colour, **k):", "    MASK = cover(np.load(t + '.npy').reshape(-1, 3, 2), size)\n    def bake(kind, what, colour, **k):")
    sub('px = px.reshape(size, size, 4)', 'px = px.reshape(size, size, 4); px[..., 3] = px[..., :3].sum(-1) > 1e-5')   # a miss is black, not clear: else the longer reaches never get used
    build.cover, build.clean, build.prepare, build.whole, build.teeth, build.TEETH, build.plain = gutter.cover, gutter.clean, prepare, whole, teeth, TEETH, plain; exec(compile(src, 'far_mesh', 'exec'), build.__dict__)
    _far = build.far_mesh
    def far_mesh(*a, **k): c = _far(*a, **k); forward(c); return c
    build.far_mesh = far_mesh
a = sys.argv[sys.argv.index('--') + 1:]; air.main(a[0], set(a[1].split(',')) if len(a) > 1 else None)
