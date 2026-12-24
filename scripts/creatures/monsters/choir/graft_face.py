# blender -b --factory-startup -P graft_face.py -- body.blend face_full.blend out.blend : the great face from its own close-up, put where the
# whole picture has it. The same picture made both, so size and place are known; the depth is matched to the face the body came with, which then goes.
import bpy, bmesh, sys, os, subprocess, json, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
b_, f_, out = sys.argv[sys.argv.index('--') + 1:]; HERE = os.path.dirname(os.path.abspath(__file__)); D, F0 = 1.8660254, 3821.6
P = json.loads(subprocess.run(['python3', '-c', '''
import cv2, numpy as np, json
def frame(p):
    a = cv2.imread(p, -1)[..., 3]; ys, xs = np.where(a > 204); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); return int((x0 + x1) // 2), int((y0 + y1) // 2), int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10)
print(json.dumps([frame("cut.png"), frame("cut_face.png")]))'''], capture_output=True, text=True, cwd=HERE, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}).stdout); (bx, by, bh), (fx, fy, fh) = P
k0 = fh / 3 / bh; x0 = (580 + fx / 3 - bx) / (2 * bh); z0 = -(215 + fy / 3 - by) / (2 * bh); print('FRAME', P, k0, x0, z0)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(b_)); S = bpy.context.scene; B = bpy.data.objects['body']; shell = bpy.data.objects['shell_body']   # solo.py, then shell.py
with bpy.data.libraries.load(os.path.abspath(f_)) as (src, dst): dst.objects = ['face']
H = dst.objects[0]; S.collection.objects.link(H); cam = Vector((0, -D, 0))
def tree(o, M=Matrix()): return BVHTree.FromPolygons([M @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
tb = tree(B); Y = -.1
for it in range(5):   # nearer to the camera means smaller for the same picture
    s = (D + Y) / D; M = Matrix.Translation((x0 * s, Y, z0 * s)) @ Matrix.Scale(k0 * s, 4); th = tree(H, M) if it in (0, 4) else th; d = []
    if it in (0, 4): M0 = M
    for px in range(612, 800, 6):
        for py in range(245, 440, 6):
            r = Vector(((px - bx) / (2 * bh), D, -(py - by) / (2 * bh))).normalized(); a = tb.ray_cast(cam, r)[0]; c = th.ray_cast(cam, r)[0]
            if a and c: d.append(a.y - c.y + (0 if it in (0, 4) else M0.translation.y - Y))
    e = float(np.median(d)); print('DEPTH', it, round(Y, 4), round(e, 4), len(d), np.percentile(d, [10, 90]).round(3)); Y += e if it < 4 else 0
Y -= .004; s = (D + Y) / D; M = Matrix.Translation((x0 * s, Y, z0 * s)) @ Matrix.Scale(k0 * s, 4); H.data.transform(M); q = np.array([v.co for v in H.data.vertices]); mid = (q.min(0) + q.max(0)) / 2; back = q[:, 1].max()
t = np.clip((q[:, 1] - back + .062) / .062, 0, 1) ** 2; up = np.clip((q[:, 2] - mid[2]) / (q[:, 2].max() - mid[2]), 0, 1); q[:, 2] -= .042 * t * up ** 2; H.data.vertices.foreach_set('co', q.astype(np.float32).ravel()); H.data.update(); th = tree(H)   # the skull rounds off behind instead of ending in a step
def behind(o, close):   # what the new face covers or would have in its mouth, and the rim of the old one around it
    kill = []
    for v in o.data.vertices:
        r = v.co - cam; l = r.length; r.normalize(); p = th.ray_cast(cam, r)[0]
        if (close or p) and v.co.y < back - .022 + .75 * min(.08, max(0, .05 - v.co.z)) * (1 if p else 0) and abs(v.co.x - mid[0]) < (.078 if v.co.z > -.015 else .092) and v.co.z > -.13: kill.append(v.index); continue   # also the old jaw, which hides behind the new one
        if not p: continue
        last = (p - cam).length
        while True:
            p = th.ray_cast(cam + r * (last + 1e-4), r)[0]
            if not p: break
            last = (p - cam).length
        if l < last + .002: kill.append(v.index)
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in kill], context='VERTS')
    if close:   # a closed skin again: it gets light without a frayed edge
        f = bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)['faces']; f = bmesh.ops.triangulate(b, faces=f)['faces']; bmesh.ops.recalc_face_normals(b, faces=b.faces); own = set(f)
        for step in range(7):   # the patches become a slack membrane instead of flat boards
            long = [e for e in {e for g in own if g.is_valid for e in g.edges} if e.calc_length() > .007 and all(g in own for g in e.link_faces)]
            if not long: break
            r = bmesh.ops.subdivide_edges(b, edges=long, cuts=1); own = {g for g in own if g.is_valid} | {g for g in r['geom'] if isinstance(g, bmesh.types.BMFace) and g.is_valid}; own |= set(bmesh.ops.triangulate(b, faces=[g for g in own if len(g.verts) > 3])['faces']); own = {g for g in own if g.is_valid}
        vs = {v for g in own for v in g.verts}; ring = set(vs)
        for _ in range(4): ring |= {e.other_vert(v) for v in list(ring) for e in v.link_edges}
        for _ in range(14): bmesh.ops.smooth_vert(b, verts=list(ring), factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        f = list(own); print('FILLED', len(f)); co = [v.co.copy() for g in f for v in g.verts]; me = bpy.data.meshes.new('wet'); me.from_pydata(co, [], [(i, i + 1, i + 2) for i in range(0, len(co), 3)]); w = bpy.data.objects.new('wet', me); S.collection.objects.link(w)   # what the bake finds there: raw flesh
    b.to_mesh(o.data); b.free(); print('CUT', o.name, len(kill), 'left', len(o.data.polygons))
print('BACK', back); behind(B, False); behind(shell, True)
m = bpy.data.materials.new('wet'); m.use_nodes = True; N = m.node_tree; n = N.nodes; p = n['Principled BSDF']; c = n.new('ShaderNodeTexCoord'); z = n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = 13; z.inputs['Detail'].default_value = 6; z.inputs['Distortion'].default_value = 1.6; r = n.new('ShaderNodeValToRGB'); u = n.new('ShaderNodeBump'); u.inputs['Distance'].default_value = .004
r.color_ramp.elements[0].position = .34; r.color_ramp.elements[0].color = (.014, .008, .007, 1); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = (.125, .066, .055, 1); N.links.new(c.outputs['Object'], z.inputs['Vector']); N.links.new(z.outputs['Fac'], r.inputs['Fac']); N.links.new(r.outputs[0], p.inputs['Base Color']); N.links.new(z.outputs['Fac'], u.inputs['Height']); N.links.new(u.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = .38
w = bpy.data.objects['wet']; w.data.materials.append(m); bpy.ops.object.select_all(action='DESELECT'); w.select_set(True); B.select_set(True); S.view_layers[0].objects.active = B; bpy.ops.object.join(); print('JOINED', len(B.data.polygons), [x.name for x in B.data.materials])
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
