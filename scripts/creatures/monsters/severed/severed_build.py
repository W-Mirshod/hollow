# HOLLOW_WORK=.. AI3D=.. blender -b --factory-startup -P severed_build.py -- severed [clips] : air.py, with one change:
# the far mesh keeps more of its 1,800 triangles on the mouth, the eye and the socket (vertex group "far", made here).
import sys, os, inspect
HERE = os.path.dirname(os.path.abspath(__file__)); AI = os.environ['AI3D']; sys.path[:0] = [HERE, AI, os.path.dirname(AI)]
import build, air, gutter
src = inspect.getsource(build.far_mesh)
new = src.replace("d.use_collapse_triangulate = True;", "far_weights(c); d.vertex_group = 'far'; d.vertex_group_factor = 1; d.invert_vertex_group = True; d.use_collapse_triangulate = True;")
new = new.replace("bpy.ops.object.modifier_apply(modifier='dec');", "bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['far']);"); assert new.count("'far'") == 2
a, b = new.index("        # Spread each patch's edge outwards"), new.index("        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False)")
new = new[:a] + '''        if colour: got = whole(m, c, got, MASK)
        if kind == 'nrm': got[got[..., 2] < .55] = (.5, .5, 1, 1)
        got = clean(got, MASK, (.5, .5, 1, 1) if kind == 'nrm' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1))
''' + new[b:]   # black lines at the seams otherwise: gutter.py says why
new = new.replace("    def bake(kind, what, colour, **k):", "    MASK = cover(np.load(t + '.npy').reshape(-1, 3, 2), size)\n    def bake(kind, what, colour, **k):")
new = new.replace('px = px.reshape(size, size, 4)', 'px = px.reshape(size, size, 4); px[..., 3] = px[..., :3].sum(-1) > 1e-5')   # a miss is black, not clear: else the longer reaches never get used
build.cover, build.clean = gutter.cover, gutter.clean
def whole(m, c, got, mask):
    '''where the rays found nothing, or something much darker than the skin that lies there, take the colour of the near mesh's closest faces'''
    import numpy as np, bpy
    def tri(o):
        me = o.data; P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); return P.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 3, 2)
    im = next(i for i in bpy.data.images if i.name.split('.')[0] in ('col', 'baked_col')); a = np.empty(im.size[0] ** 2 * 4, np.float32); im.pixels.foreach_get(a)
    P, F, U = tri(m); Q, G, V = tri(c); ref = gutter.paint(V, gutter.near_colour(P, F, U, a.reshape(im.size[0], im.size[0], 4), Q)[G], got.shape[0]); l, r = got[..., :3].mean(-1), ref[..., :3].mean(-1)
    at = gutter.paint(V, Q[G], got.shape[0]); x, y, z = np.abs(at[..., 0]), at[..., 1] - .037, at[..., 2]
    bad = mask & ((l < 1e-4) | ((l < .30 * r) & (x > .17)) | ((l < .6 * r) & (r > .35) & (x < .05) & (y < -.21) & (z > .45) & (z < .56))); print('FAR texels from the closest faces', round(float((mask & (l < 1e-4)).mean()), 4), 'missed', round(float(bad.mean()), 4), 'with the too dark'); got[bad] = ref[bad]; got[..., 3] = 1; return got
def far_weights(c):
    g = c.vertex_groups.new(name='far')
    for v in c.data.vertices:
        x, y, z = v.co; y += .037   # the origin sits under the head bone by now
        w = 1 if abs(x) < .048 and .455 < z < .555 and y < -.215 else .9 if abs(x) < .062 and .45 < z < .575 and y < -.2 else .9 if -.105 < x < -.022 and .605 < z < .70 and y < -.17 else .7 if .02 < x < .125 and .575 < z < .72 and y < -.17 else .45 if y < 0 and abs(x) < .19 and z > .4 else .5 if z < .25 else .3
        g.add([v.index], w, 'REPLACE')
build.far_weights = far_weights; build.whole = whole; exec(compile(new, 'far_mesh', 'exec'), build.__dict__)
def forward(m, objs):
    """the game adds a backlight wherever a surface turns away from the eye, also deep in the socket, the mouth and the
    nostrils, where it looks like dark glass: let the black walls down there face the front, and take their relief and their shine away"""
    import numpy as np, bpy
    sm = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
    def get(o):
        me = o.data; P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F); U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); return P.reshape(-1, 3), F.reshape(-1, 3), U.reshape(-1, 3, 2)
    def px(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
    P, F, U = get(m); col = px(next(i for i in bpy.data.images if i.name.split('.')[0] in ('col', 'baked_col')))
    for o in objs:
        Q, G, V = get(o); x, y, z = Q.T; y = y - .037; l = gutter.near_colour(P, F, U, col, Q)[:, :3].mean(1)
        pit = np.clip(1 - ((x - .070) / .037) ** 2 - ((z - .648) / .035) ** 2, 0, 1); at = (pit > 0) & (y > -.275) & (y < -.12) | (np.abs(x) < .06) & (z > .43) & (z < .61) & (y < -.1)
        k = at * (1 - sm(l, .13, .27)); me = o.data; n = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3); c = k[G.ravel()][:, None]
        n = n * (1 - c) + np.array([0, -1, 0]) * c; n /= np.linalg.norm(n, axis=1, keepdims=True); me.normals_split_custom_set(n.tolist())
        nt = me.materials[0].node_tree; im = next(q for q in nt.nodes if q.type == 'NORMAL_MAP').inputs['Color'].links[0].from_node.image; a = px(im); T = a.shape[0]; w = gutter.paint(V, k[G][..., None], T)
        a[..., :3] = a[..., :3] * (1 - w) + np.array([.5, .5, 1]) * w; im.pixels.foreach_set(a.ravel()); im.update(); im.pack()
        q = nt.nodes['Principled BSDF'].inputs['Roughness'].links[0].from_node
        while q.type != 'TEX_IMAGE': q = next(i for i in q.inputs if i.is_linked).links[0].from_node
        a = px(q.image); w = np.clip(w * 1.6, 0, 1); a[..., :3] = a[..., :3] * (1 - w) + w; q.image.pixels.foreach_set(a.ravel()); q.image.update(); q.image.pack()   # and no shine from the player's own light
        print('forward', o.name, 'verts facing front', int((k > .5).sum()), 'of', len(k), 'texels', round(float((w > .5).mean()), 4))
_far = build.far_mesh
def far_mesh(m, *a, **k): c = _far(m, *a, **k); forward(m, [m, c]); return c
build.far_mesh = far_mesh
a = sys.argv[sys.argv.index('--') + 1:]; air.main(a[0], set(a[1].split(',')) if len(a) > 1 else None)
import bpy; lo = bpy.data.objects[a[0] + '_lod']; import collections; print('far groups', len(lo.vertex_groups), collections.Counter('mouth' if abs(p.center.x) < .062 and .45 < p.center.z < .575 and p.center.y < -.163 else 'head' if abs(p.center.x) < .19 and p.center.z > .4 and p.center.y < .037 else 'wing' if abs(p.center.x) > .19 else 'rest' for p in lo.data.polygons))
