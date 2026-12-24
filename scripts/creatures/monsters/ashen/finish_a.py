# blender -b -P finish.py -- in.glb mapsdir base.png out.glb [hole=x0,x1,z0,z1] [hair=zmin] [strands=N]
import bpy, os, sys, math, random, numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1 :]
o = a[1]
kw = dict(x.split('=') for x in a[4:])
random.seed(4)
rng = np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
S = bpy.context.scene
m = [x for x in S.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = m
m.select_set(True)
bpy.ops.object.transform_apply()
me = m.data
mat = me.materials[0]
nt = mat.node_tree
bs = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
img = bpy.data.images.load(a[2])
T = img.size[0]
t = nt.nodes.new('ShaderNodeTexImage')
t.image = img
nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])


def newmat(n, c, r, im=None):
    k = bpy.data.materials.new(n)
    k.use_nodes = True
    b = k.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = r
    if im is not None:
        x = k.node_tree.nodes.new('ShaderNodeTexImage')
        x.image = im
        k.node_tree.links.new(x.outputs['Color'], b.inputs['Base Color'])
    return k


def mk(name, v, f, mt, uv=None, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(v, [], f)
    d.materials.append(mt)
    d.polygons.foreach_set('use_smooth', [smooth] * len(d.polygons))
    if uv is not None:
        l = d.uv_layers.new(name='UVMap')
        li = np.empty(len(d.loops), np.int32)
        d.loops.foreach_get('vertex_index', li)
        l.data.foreach_set('uv', np.asarray(uv, np.float32)[li].ravel())
    ob = bpy.data.objects.new(name, d)
    S.collection.objects.link(ob)
    return ob


extra = []
if 'hole' in kw:  # rebuild the missing back wall from the surface around it
    x0, x1, z0, z1 = map(float, kw['hole'].split(','))
    BP = np.load(o + '/back_Position.npy')
    ng = (110, 120)
    y = np.full((ng[1], ng[0]), -9.0)
    X = np.linspace(x0, x1, ng[0])
    Z = np.linspace(z1, z0, ng[1])
    f = 1024 / math.tan(math.radians(15))
    for j, z in enumerate(Z):
        yy = 0.09
        for _ in range(2):
            pass
        uu = (-f * X / (1.866 - yy) + 1023.5).astype(int)
        vv = int(-f * z / (1.866 - yy) + 1023.5)
        y[j] = np.where(np.abs(BP[vv, uu]).sum(-1) > 0, BP[vv, uu, 1], -9)
    # robust outer surface: quadratic fit to outermost points, reweighted
    gx, gz = np.meshgrid(np.linspace(-1, 1, ng[0]), np.linspace(-1, 1, ng[1]))
    A = np.stack([gx**i * gz**j for i in range(5) for j in range(5 - i)], -1).reshape(-1, 15)
    yy = y.ravel()
    w = yy > np.percentile(yy[yy > -1], 45)
    for _ in range(12):
        c = np.linalg.lstsq(A[w], yy[w], rcond=None)[0]
        r = yy - A @ c
        w = (r > -0.004) & (yy > -1)
    fit = (A @ c).reshape(y.shape)
    hole = y < fit - 0.006
    hole[:, :3] = hole[:, -3:] = False
    hole[:3] = False
    print('HOLE share', hole.mean(), 'fit err', np.abs(r[w]).mean())
    dist = np.zeros(hole.shape)
    h = hole.copy()
    for _ in range(40):
        dist += h
        h = h & np.roll(h, 1, 0) & np.roll(h, -1, 0) & np.roll(h, 1, 1) & np.roll(h, -1, 1)
    xc = 0.0
    bump = np.zeros(y.shape)
    for j, z in enumerate(Z):
        ve = 0.5 + 0.5 * math.cos(z / 0.0165 * 2 * math.pi)
        wv = np.array([noise.noise(Vector((x * 38, z * 38, 3))) for x in X])
        dm = np.array([0.5 + 0.9 * noise.noise(Vector((x * 26, z * 26, 9))) for x in X]).clip(0, 1)
        xs_ = X + 0.004 * wv
        s = np.exp(-(((xs_ - xc) / (0.004 + 0.0025 * ve)) ** 2)) * (0.0015 + 0.0035 * ve)
        rb = (
            np.exp(-((np.abs(((z + np.abs(X) * 0.62 + 0.006 * wv) / 0.0225) % 1 - 0.5) / 0.17) ** 2))
            * np.clip((np.abs(X) - 0.008) / 0.02, 0, 1)
            * 0.0034
            * dm
        )
        bump[j] = s + rb + 0.0016 * wv
    Yp = fit - 0.0125 + bump
    pad = hole.copy()
    for _ in range(5):
        pad = pad | np.roll(pad, 1, 0) | np.roll(pad, -1, 0) | np.roll(pad, 1, 1) | np.roll(pad, -1, 1)
    idx = -np.ones(y.shape, int)
    idx[pad] = np.arange(pad.sum())
    v = [(X[i], Yp[j, i], Z[j]) for j, i in zip(*np.where(pad))]
    fs = [
        (idx[j, i], idx[j + 1, i], idx[j + 1, i + 1], idx[j, i + 1])
        for j in range(ng[1] - 1)
        for i in range(ng[0] - 1)
        if min(idx[j, i], idx[j + 1, i], idx[j + 1, i + 1], idx[j, i + 1]) >= 0
    ]
    # flesh texture: noise-mottled from the picture's own skin colours, blood in the hollows
    n = 512
    tex = np.ones((n, n, 4), np.float32)
    zz = np.linspace(z0, z1, n)
    xx = np.linspace(x0, x1, n)

    def up(q):
        J = np.interp(np.linspace(ng[1] - 1, 0, n), np.arange(ng[1]), np.arange(ng[1]))
        I = np.linspace(0, ng[0] - 1, n)
        j0 = J.astype(int).clip(0, ng[1] - 2)
        i0 = I.astype(int).clip(0, ng[0] - 2)
        fj = (J - j0)[:, None]
        fi = (I - i0)[None]
        return (
            q[j0][:, i0] * (1 - fj) * (1 - fi)
            + q[j0 + 1][:, i0] * fj * (1 - fi)
            + q[j0][:, i0 + 1] * (1 - fj) * fi
            + q[j0 + 1][:, i0 + 1] * fj * fi
        )

    hgt = np.clip(up(bump) / 0.0055, 0, 1)
    dd = np.clip(up(dist) / 9, 0, 1)
    no = np.zeros((n, n))
    for j in range(0, n, 2):
        for i in range(0, n, 2):
            no[j : j + 2, i : i + 2] = noise.fractal(Vector((xx[i] * 70, zz[j] * 70, 1)), 1, 2, 5)
    no = np.clip(no * 0.5 + 0.5, 0, 1)
    skin = np.array([0.27, 0.17, 0.145])
    bru = np.array([0.09, 0.055, 0.07])
    blood = np.array([0.045, 0.008, 0.008])
    bone = np.array([0.36, 0.29, 0.20])
    c = skin * no[..., None] + bru * (1 - no[..., None])
    bl = np.clip((1 - hgt) * 1.25 - 0.25 + 0.5 * (1 - no), 0, 1)[..., None]
    c = c * (1 - bl) + blood * bl
    bn = np.clip(hgt * 2.6 - 1.6, 0, 1)[..., None] * no[..., None]
    c = c * (1 - bn) + bone * bn
    c *= (0.25 + 0.75 * dd)[..., None]
    tex[..., :3] = np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - 0.055)
    fi = bpy.data.images.new('flesh', n, n)
    fi.pixels.foreach_set(tex.ravel())
    fi.filepath_raw = os.path.join(bpy.app.tempdir, 'flesh.png')
    fi.file_format = 'PNG'
    fi.save()
    uv = [((p[0] - x0) / (x1 - x0), (p[2] - z0) / (z1 - z0)) for p in v]
    extra.append(mk('back_flesh', v, fs, newmat('flesh', (1, 1, 1), 0.42, fi), uv))
    extra.append(
        mk(
            'back_inner',
            [(p[0], p[1] - 0.006, p[2]) for p in v],
            [q[::-1] for q in fs],
            newmat('inside', (0.02, 0.003, 0.003), 0.35),
        )
    )
if 'hair' in kw:
    zm = float(kw['hair'])
    nv = len(me.vertices)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    nn = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get('normal', nn)
    nn = nn.reshape(-1, 3)
    px = np.empty(T * T * 4, np.float32)
    bpy.data.images.load(kw['orig']).pixels.foreach_get(px)
    px = px.reshape(T, T, 4)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    uv = np.empty(len(li) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    VU = np.zeros((nv, 2))
    VU[li] = uv
    col = px[(VU[:, 1] * T).astype(int).clip(0, T - 1), (VU[:, 0] * T).astype(int).clip(0, T - 1), :3]
    lum = col.mean(1)
    face = (np.abs(co[:, 0]) < np.where(co[:, 2] < 0.337, 0.028, 0.048)) & (co[:, 1] < -0.03) & (co[:, 2] < 0.40)
    hair = (
        (co[:, 2] > zm)
        & (lum < 0.20)
        & (np.ptp(col, axis=1) < 0.10)
        & ~face
        & ((co[:, 2] > 0.325) | (np.abs(co[:, 0]) < 0.092))
    )
    print('HAIR verts', hair.sum(), 'lum', np.percentile(lum[co[:, 2] > zm], [5, 25, 50, 75]))
    bvh = BVHTree.FromPolygons([tuple(c) for c in co], [tuple(p.vertices) for p in me.polygons])
    th = np.zeros(nv)
    for i in np.where(hair)[0]:
        q = Vector(co[i])
        d = -Vector(nn[i])
        h = bvh.ray_cast(q + d * 2e-4, d, 0.02)
        th[i] = h[3] if h[0] else 0.02
    # smooth the shrink so clumps thin evenly
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    sh = np.where(hair & (th < 0.016), th * 0.27, 0.0)
    for _ in range(4):
        s = np.bincount(e[:, 0], sh[e[:, 1]], nv) + np.bincount(e[:, 1], sh[e[:, 0]], nv)
        k = np.bincount(e.ravel(), minlength=nv)
        sh = 0.4 * sh + 0.6 * s / np.maximum(k, 1)
    co2 = co - nn * sh[:, None]
    me.vertices.foreach_set('co', co2.ravel().astype(np.float32))
    me.update()
    bvh = BVHTree.FromPolygons([tuple(c) for c in co2], [tuple(p.vertices) for p in me.polygons])
    H = np.where(hair)[0]
    pr = np.clip((co2[H, 2] - zm) / (co2[H, 2].max() - zm), 0.05, 1) ** 1.5
    st = rng.choice(H, int(kw.get('strands', 3200)), p=pr / pr.sum())
    V = []
    Fq = []
    C = []
    for i in st:
        p = Vector(co2[i]) + Vector(nn[i]) * 0.0001
        nv_ = Vector(nn[i])
        dr = Vector((co2[i][0] * 6, co2[i][1] * 6, -1))
        dr = dr - nv_ * dr.dot(nv_)
        dr = dr.normalized() if dr.length > 0.05 else Vector((0, 0.7, -0.7))
        L = random.uniform(0.05, 0.13)
        n = 12
        stp = L / n
        w = random.uniform(0.00022, 0.00042)
        seed = Vector((random.random() * 50, 0, 0))
        side = None
        off = random.uniform(0.0004, 0.0022)
        base = len(V)
        for j in range(n + 1):
            c, nm, _, dst = bvh.find_nearest(p, 0.02)
            if c:
                of = off * min(1, j / 4) + 0.0001
                p = (
                    c + nm * min(max((p - c).dot(nm), of), of + 0.0012 * j)
                    if c.z > 0.36
                    else (c + nm * of if (p - c).dot(nm) < of else p)
                )
                tn = dr - nm * dr.dot(nm)
                dr = (
                    dr * 0.5
                    + (tn.normalized() if tn.length > 0.05 else dr) * 0.35
                    + Vector((0, 0, -0.35))
                    + noise.noise_vector(p * 55 + seed) * 0.22
                ).normalized()
            else:
                dr = (dr + Vector((0, 0, -0.3)) + noise.noise_vector(p * 45 + seed) * 0.25).normalized()
            out = Vector((p.x, p.y - 0.0, 0))
            out = out.normalized() if out.length > 1e-5 else Vector((0, -1, 0))
            sd = dr.cross(out)
            sd = sd.normalized() if sd.length > 1e-4 else Vector((1, 0, 0))
            ww = w * (1 - (j / n) ** 2 * 0.85)
            V += [tuple(p - sd * ww), tuple(p + sd * ww)]
            if j:
                b = base + 2 * j
                Fq.append((b - 2, b - 1, b + 1, b))
            p = p + dr * stp
    hm = newmat('hair', (0.012, 0.010, 0.009), 0.5)
    hm.use_backface_culling = False
    extra.append(mk('hair_strands', V, Fq, hm))
    np.save(o + '/hairmask.npy', hair)
    # darken the clumps to the picture's near-black
    B = np.empty(T * T * 4, np.float32)
    img.pixels.foreach_get(B)
    B = B.reshape(T, T, 4)
    P = np.load(o + '/POSITION.npy', mmap_mode='r')[::-1]
    O = px[..., :3]
    zz = np.asarray(P[..., 2])
    xx = np.asarray(P[..., 0])
    yy = np.asarray(P[..., 1])
    M = (
        (zz > zm)
        & (O.mean(-1) < 0.20)
        & (np.ptp(O, axis=-1) < 0.10)
        & ~((np.abs(xx) < np.where(zz < 0.337, 0.028, 0.048)) & (yy < -0.03) & (zz < 0.40))
        & ((zz > 0.325) | (np.abs(xx) < 0.092))
    )
    lm = O.mean(-1, keepdims=True)
    B[..., :3] = np.where(M[..., None], np.clip(lm * np.array([0.62, 0.58, 0.55]), 0.05, 0.13), B[..., :3])
    img.pixels.foreach_set(B.ravel())
    img.update()
    img.filepath_raw = o + '/base3.png'
    img.file_format = 'PNG'
    img.save()
# deep hollows go dark: ambient occlusion baked into the colour where almost no light reaches
S.render.engine = 'CYCLES'
S.cycles.samples = 16
S.cycles.device = 'CPU'
wd = bpy.data.worlds.new('w')
S.world = wd
wd.light_settings.distance = 0.16
for k in extra:
    if k.name == 'back_inner':
        q = k.data.materials[0].node_tree.nodes['Principled BSDF']
        q.inputs['Base Color'].default_value = (0.004, 0.001, 0.001, 1)
        q.inputs['Roughness'].default_value = 1
        q.inputs['Specular IOR Level'].default_value = 0
ai = bpy.data.images.new('ao', 2048, 2048)
ai.colorspace_settings.name = 'Non-Color'
an = nt.nodes.new('ShaderNodeTexImage')
an.image = ai
for x in nt.nodes:
    x.select = x == an
nt.nodes.active = an
bpy.ops.object.select_all(action='DESELECT')
m.select_set(True)
bpy.context.view_layer.objects.active = m
bpy.ops.object.bake(type='AO', margin=4)
AO = np.empty(2048 * 2048 * 4, np.float32)
ai.pixels.foreach_get(AO)
AO = AO.reshape(2048, 2048, 4)[..., 0]
AO = (AO + np.roll(AO, 1, 0) + np.roll(AO, 1, 1) + np.roll(AO, (1, 1), (0, 1))) / 4
AO = np.repeat(np.repeat(AO, T // 2048, 0), T // 2048, 1)
q = np.clip((AO - 0.05) / 0.33, 0, 1)
q = 0.16 + 0.84 * q * q * (3 - 2 * q)
wi = bpy.data.images.load(o + '/weight.png')
wi.colorspace_settings.name = 'Non-Color'
WW = np.empty(T * T * 4, np.float32)
wi.pixels.foreach_get(WW)
WW = WW.reshape(T, T, 4)[..., 0]
q = q + (1 - q) * WW  # the picture already holds its own shadows
KM = 2.0622  # raw units -> metres; the raised gum hid behind lumps the sculpt took for teeth, which are gone now
P_ = np.asarray(np.load(o + '/POSITION.npy', mmap_mode='r')[::-1][..., :3], np.float32) * KM
zf = float(np.load(o + '/ZMIN.npy')) if os.path.exists(o + '/ZMIN.npy') else None
gb = (np.abs(P_[..., 0] - 0.0101 + 0.012) < 0.064) & (P_[..., 1] < -0.100) & (P_[..., 2] - zf > 1.585) & (P_[..., 2] - zf < 1.656)
q = np.where(gb, np.maximum(q, 0.80), q)
print('GUM lit', int(gb.sum()))
del P_
B = np.empty(T * T * 4, np.float32)
img.pixels.foreach_get(B)
B = B.reshape(T, T, 4)
if 'cloth' in kw:  # unseen frayed threads take the cloth's colour
    P = np.load(o + '/POSITION.npy', mmap_mode='r')[::-1]
    z0, z1, xm = map(float, kw['cloth'].split(','))
    I = (np.asarray(P[..., 2]) > z0) & (np.asarray(P[..., 2]) < z1) & (np.abs(np.asarray(P[..., 0])) < xm) & (WW < 0.6)
    I &= np.abs(np.asarray(P[..., :3])).sum(-1) > 1e-6
    c = B[I][:, :3]
    l = c.mean(1, keepdims=True)
    warm = c[:, :1] - c[:, 2:3]
    cool = warm[:, 0] < np.percentile(warm, 40)
    ref = c[cool].mean(0)
    k = np.clip((warm - 0.02) / 0.05, 0, 1) * (1 - WW[I][:, None])
    B[I, :3] = c * (1 - k) + k * (ref / ref.mean()) * np.clip(l * 0.72, 0, 0.3)
    print('CLOTH', I.sum(), ref)
B[..., :3] *= q[..., None]
if 'eyes' in kw:  # pale pupils at u,v pixels of the camera view
    e = list(map(int, kw['eyes'].split(',')))
    FP = np.load(o + '/front_Position.npy')
    P = np.asarray(np.load(o + '/POSITION.npy', mmap_mode='r')[::-1][..., :3])
    for u, v in ((e[0], e[1]), (e[2], e[3])):
        d = np.linalg.norm(P - FP[v, u], axis=-1)
        k = np.exp(-((d / 0.0030) ** 4))[..., None]
        g = np.exp(-((d / 0.0062) ** 2))[..., None] * 0.25
        B[..., :3] = B[..., :3] * (1 - g) + np.array([0.30, 0.31, 0.27]) * g
        B[..., :3] = B[..., :3] * (1 - k * 0.93) + np.array([0.80, 0.76, 0.62]) * k * 0.93
        print('EYE', FP[v, u], (d < 0.003).sum())
img.pixels.foreach_set(B.ravel())
img.update()
img.filepath_raw = o + '/base4.png'
img.file_format = 'PNG'
img.save()
print('AO dark share', (q < 0.5).mean())
# fine relief from the picture: bump -> baked tangent normal map
S.render.engine = 'CYCLES'
S.cycles.samples = 4
S.cycles.device = 'CPU'
b = nt.nodes.new('ShaderNodeBump')
b.inputs['Strength'].default_value = 0.55
b.inputs['Distance'].default_value = 0.0016
bw = nt.nodes.new('ShaderNodeRGBToBW')
nt.links.new(t.outputs['Color'], bw.inputs[0])
nt.links.new(bw.outputs[0], b.inputs['Height'])
old = [l.from_socket for l in bs.inputs['Normal'].links]
nt.links.new(b.outputs[0], bs.inputs['Normal'])
im = bpy.data.images.new('nrm', T, T)
im.colorspace_settings.name = 'Non-Color'
tn = nt.nodes.new('ShaderNodeTexImage')
tn.image = im
for x in nt.nodes:
    x.select = x == tn
nt.nodes.active = tn
bpy.ops.object.select_all(action='DESELECT')
m.select_set(True)
bpy.context.view_layer.objects.active = m
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
bpy.ops.object.bake(type='NORMAL', margin=6)
im.filepath_raw = o + '/normal.png'
im.file_format = 'PNG'
im.save()
nm = nt.nodes.new('ShaderNodeNormalMap')
nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs[0], bs.inputs['Normal'])
print('TRIS', sum(sum(len(p.vertices) - 2 for p in x.data.polygons) for x in S.objects if x.type == 'MESH'))
bpy.ops.export_scene.gltf(filepath=a[3], export_image_format='JPEG', export_jpeg_quality=94, export_tangents=False)
