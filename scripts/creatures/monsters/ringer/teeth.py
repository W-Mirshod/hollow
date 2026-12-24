# teeth.py : real teeth over the painted ones. Their places are read off the picture (war.png: x, top, tip, half width in pixels of the 2048 view).
import bpy, math, numpy as np
UP = [(1009, 419, 433, 4.6), (1016, 415, 426, 3.4), (1023, 411, 425.5, 4.4), (1033, 409, 423, 4.6), (1043, 409, 423, 4.6), (1051.5, 412, 425, 4.0)]
LO = [(1011.5, 470, 459.5, 3.9), (1020, 470, 458.5, 4.2), (1028.5, 470, 459, 3.8), (1037, 470, 458.5, 4.1), (1046, 471, 459.5, 4.1), (1055.5, 475, 461.5, 3.9)]
D = 1.8660254; F0 = 1024 / math.tan(math.radians(15))
def teeth(mapsdir, k, cx, z0, img, seed=2):
    """(hi, low): hi rounded and coloured from the picture, low a few faces each. k, cx, z0: how lowpoly_r.py scales the shape."""
    P = np.load(mapsdir + '/front_Position.npy', mmap_mode='r'); r = np.random.default_rng(seed); out = []
    def depth(u, v):
        a = np.asarray(P[int(v) - 3 : int(v) + 4, int(u) - 3 : int(u) + 4]).reshape(-1, 3); a = a[(np.abs(a).sum(1) > 0) & (a[:, 1] < .05)]; return float(np.median(a[:, 1])) if len(a) else None
    for name, ns, nr in (('hi_teeth', 14, 9), ('teeth_low', 5, 3)):
        V, F, UV = [], [], []; rr = np.random.default_rng(seed)
        for row, sg in ((UP, 1), (LO, -1)):
            ds = [depth(u, a + (3 if sg > 0 else -3)) for u, a, b, w in row]; ok = [d for d in ds if d is not None]; ds = [d if d is not None else np.median(ok) for d in ds]
            for (u, a, b, w), d0 in zip(row, ds):
                base = len(V); lean = rr.uniform(-.6, .6); d1 = d0 + rr.uniform(-.0006, .0004)
                for i in range(nr):
                    t = i / (nr - 1); s = (1 - t ** 4 * .30) * (.80 + .20 * math.sin(math.pi * min(1, t * 1.3))) ; v = a + (b - a) * t; hw = w * s * (.55 if (i == nr - 1) else 1); th = .0030 * (1 - .35 * t) * (.5 if i == nr - 1 else 1)
                    for j in range(ns):
                        g = 2 * math.pi * (j + .5) / ns; c, q = math.cos(g), math.sin(g); c = math.copysign(abs(c) ** .6, c); q = math.copysign(abs(q) ** .7, q); y = d1 + .0010 - q * th * .62 - .0002; dd = y + D; uu = u + c * hw + lean * t; x = (uu - 1023.5) * dd / F0; z = -(v - 1023.5) * dd / F0; V.append(((x - cx) * k, y * k, (z - z0) * k)); vv = v + (1.0 if t < .15 else -1.6 if t > .8 else 0) * sg * (1 if sg > 0 else 1); UV.append(((u + c * hw * .82 + .5) / 2048, 1 - (vv + .5) / 2048))
                for i in range(nr - 1):
                    for j in range(ns): n = (j + 1) % ns; f = (base + i * ns + j, base + i * ns + n, base + (i + 1) * ns + n, base + (i + 1) * ns + j); F.append(f if sg > 0 else f[::-1])
                f = tuple(base + (nr - 1) * ns + j for j in range(ns)); F.append(f if sg > 0 else f[::-1])
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, q)) for q in V], [], F); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); l = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); l.data.foreach_set('uv', np.asarray(UV, np.float32)[li].ravel()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        if name.startswith('hi'):
            m = bpy.data.materials.new('teeth'); m.use_nodes = True; n = m.node_tree; t = n.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); bs = n.nodes['Principled BSDF']; n.links.new(t.outputs[0], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .30; me.materials.append(m)
        out.append(o)
    return out
