# blender -b --factory-startup -P repair.py -- raw.glb repaired.glb : cuts off what the generator grew by mistake: a horn of bronze over the
# crack, a lip standing 18 cm out beside it (left as a short torn edge), a red spike under the chin, a plate under the right foot.
# bell_fit.npz: the bell's axis (lines px, py over z) and its radius R over Z, fitted to the raw shape (its units: 1 = 2.33 m).
import bpy, bmesh, os, sys, numpy as np
from mathutils import noise, Vector
src, out = sys.argv[sys.argv.index('--') + 1 :]; B = np.load(os.path.dirname(os.path.abspath(__file__)) + '/bell_fit.npz')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); m = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]; bpy.context.view_layer.objects.active = m; m.select_set(True); bpy.ops.object.transform_apply(); me = m.data
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
im = [n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name == 'sRGB'][0]; T = im.size[0]; px = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(T, T, 4)
b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5); uv = b.loops.layers.uv.active
def excess(p):
    r = np.hypot(p.x - np.polyval(B['px'], p.z), p.y - np.polyval(B['py'], p.z)); return r - np.interp(p.z, B['Z'], B['R'])
def red(v):
    for l in v.link_loops:
        c = px[int(l[uv].uv.y * T) % T, int(l[uv].uv.x * T) % T]
        if c[0] > .42 and c[1] < .2 and c[2] < .2: return True   # as stored: linear values of the red paint are far from every other colour
    return False
kill = set()
for v in b.verts:
    p = v.co
    if not (.2 < p.z < .395 and p.y < .06 and -.006 < p.x < .06): continue
    e = excess(p); top = p.z > .352 or p.x < .02
    t = .0035 + .003 * noise.noise(Vector((p.x * 90, 0, 3))) if top else .004 + .022 * max(0, noise.noise(Vector((1, p.z * 95, 7))) + .12)
    if e > t: kill.add(v)
spike = [v for v in b.verts if .22 < v.co.z < .285 and v.co.y < .06 and 0 < v.co.x < .045 and red(v)]
for v in spike: kill.add(v); kill.update(e.other_vert(v) for e in v.link_edges)
print('KILL', len(kill), 'spike', len(spike)); near = {w for v in kill for e in v.link_edges for w in [e.other_vert(v)]} - kill
old = {e for e in b.edges if e.is_boundary}; print('OPEN before', len(old))
bmesh.ops.delete(b, geom=list(kill), context='VERTS')
# crumbs left hanging, then caps over the cuts (each cap face takes one texel of its neighbour)
b.verts.ensure_lookup_table(); seen = set(); comps = []
for v0 in b.verts:
    if v0 in seen: continue
    st = [v0]; c = []; seen.add(v0)
    while st:
        x = st.pop(); c.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); st.append(y)
    comps.append(c)
comps.sort(key=len); print('PIECES', [len(c) for c in comps]); bmesh.ops.delete(b, geom=[v for c in comps[:-1] for v in c], context='VERTS')
ed = [e for e in b.edges if e.is_boundary and e not in old]; print('OPEN edges', len(ed)); new = []
for k in range(6):   # simple loops first, then what a figure-of-eight leaves: fan each remaining run of edges
    ed = [e for e in b.edges if e.is_valid and e.is_boundary and e.verts[0].co.z > .2 and e.verts[0].co.y < .08]
    if not ed: break
    r = bmesh.ops.holes_fill(b, edges=ed, sides=0)['faces'] if k % 2 == 0 else [g for g in bmesh.ops.triangle_fill(b, edges=ed, use_beauty=True)['geom'] if isinstance(g, bmesh.types.BMFace)]
    new += r; print('  pass', k, 'open', len(ed), 'filled', len(r))
new = [f for f in dict.fromkeys(new) if f.is_valid]; new = bmesh.ops.triangulate(b, faces=new)['faces']
for f in new:
    d = None
    for v in f.verts:
        for l in v.link_loops:
            if l.face not in new: d = l[uv].uv.copy(); break
        if d: break
    for l in f.loops: l[uv].uv = d or (0, 0)
    f.smooth = True
ed = [e for e in b.edges if e.is_boundary]; print('CAPS', len(new), 'still open', len(ed))
cap = set(new)
for f in new:   # a cap turned the wrong way round against its neighbours is flipped
    same = sum(1 for l in f.loops for o in l.edge.link_loops if o.face not in cap and o.vert == l.vert); n = sum(1 for l in f.loops for o in l.edge.link_loops if o.face not in cap)
    if n and same * 2 > n: f.normal_flip()
rim = {v for f in new for v in f.verts}
for _ in range(2): bmesh.ops.smooth_vert(b, verts=list(rim), factor=.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
# the pimples the generator put on the bell's waist: its outside there is pressed back onto the fitted round
b.normal_update(); w = 0
for v in b.verts:
    p = v.co
    if not (.236 < p.z < .334) or (p.y < .07 and -.052 < p.x < .066): continue
    c = Vector((np.polyval(B['px'], p.z), np.polyval(B['py'], p.z), p.z)); d = p - c; r = d.length; e = excess(p)
    if -.0052 < e < .02 and v.normal.dot(d / r) > -.2 and (e > 0 or v.normal.dot(d / r) > .1): t = max(-.0009, min(.0009, e)); p.x += d.x / r * (t - e); p.y += d.y / r * (t - e); w += 1
print('WAIST verts pressed', w)
# the plate under the right foot goes back into the sole
Y = [.186, .196, .209, .223, .236, .244]; X = [-.088, -.095, -.094, -.083, -.0712, -.068]; n = 0
for v in b.verts:
    p = v.co
    if p.z < -.470 and p.x < 0 and Y[0] < p.y < Y[-1]:
        l = np.interp(p.y, Y, X)
        if p.x > l: p.x = l - .0035 + .04 * (p.x - l); n += 1
print('PLATE verts', n)
# faces without room on the texture (the caps, and some the generator left on one texel, on the nose of all places) get a strip of their own at
# the right edge: everything else moves left by 6%. proj_r.py then paints them from the picture like the rest.
K = .94; cell = 40 / T; per = int((1 - K) / cell); todo = []
b.faces.ensure_lookup_table(); capset = {f for f in new if f.is_valid}
for f in b.faces:
    q = [l[uv].uv for l in f.loops]; ar = abs((q[1] - q[0]).cross(q[2] - q[0])) * T * T
    if f in capset or (ar < .5 and f.calc_area() > 2e-7): todo.append(f)
own = np.array([px[int(f.loops[0][uv].uv.y * T) % T, int(f.loops[0][uv].uv.x * T) % T, :3] for f in todo]); flag = {f: i for i, f in enumerate(todo)}
for f in b.faces:
    if f not in flag:
        for l in f.loops: l[uv].uv.x *= K
for f, i in flag.items():
    x, y = K + (i % per) * cell, (i // per) * cell; g = 4 / T
    for l, c in zip(f.loops, ((g, g), (cell - g, g), (g, cell - g))): l[uv].uv = (x + c[0], y + c[1])
print('ROOM for', len(todo), 'faces, cells', per * int(1 / cell)); W = int(round(T * K))
for tex in {n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE'}:
    a = np.empty(T * T * 4, np.float32); tex.pixels.foreach_get(a); a = a.reshape(T, T, 4); r = a.copy(); u = (np.arange(W) + .5) / K - .5; i0 = np.clip(u.astype(int), 0, T - 2); w = np.clip(u - i0, 0, 1)[None, :, None].astype(np.float32); r[:, :W] = a[:, i0] * (1 - w) + a[:, i0 + 1] * w
    col = tex.colorspace_settings.name == 'sRGB'
    r[:, W:] = (.3, .2, .2, 1) if col else (0, .6, 0, 1)
    if col:
        for i, c in enumerate(own): x, y = W + (i % per) * 40, (i // per) * 40; r[y : y + 40, x : x + 40, :3] = c
    tex.pixels.foreach_set(r.ravel()); tex.update(); tex.pack()
b.to_mesh(me); b.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); print('TRIS', len(me.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_image_format='AUTO', export_tangents=False)
