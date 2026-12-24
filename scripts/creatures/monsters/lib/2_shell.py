# blender -b model.blend --factory-startup -P shell.py -- <object> <voxel> [smooth voxels] [tear width / 2, voxels] [cap] : adds "shell_<object>", one closed skin around a torn, folded generated mesh, clean to make light
# (the light mesh is cut from it, the picture is still baked from the real one). The field itself is made by system Python (scipy): shell.py mesh.npz field.npz voxel smooth tear
import sys, os, numpy as np
if __name__ == '__main__' and '--' not in sys.argv:
    from scipy import ndimage as I
    m = np.load(sys.argv[1]); P, F, h, s = m['P'], m['F'], float(sys.argv[3]), float(sys.argv[4]); lo = P.min(0) - 5 * h; T = P[F]; n = tuple(np.ceil((P.max(0) - lo) / h).astype(int) + 6); g = np.zeros(n, bool)
    while True:   # big flat faces are cut up first, or the sampling below would leave holes in them
        e = np.stack([np.linalg.norm(T[:, i] - T[:, (i + 1) % 3], axis=1) for i in range(3)], 1).max(1); big = e > 2.2 * h
        if not big.any(): break
        a, b, c = T[big].transpose(1, 0, 2); d, e, f = (a + b) / 2, (b + c) / 2, (c + a) / 2; T = np.concatenate([T[~big], *(np.stack(t, 1) for t in ((a, d, f), (d, b, e), (f, e, c), (d, e, f)))])
    for a, b, c in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (.34, .33, .33), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)): i = np.round((T[:, 0] * a + T[:, 1] * b + T[:, 2] * c - lo) / h).astype(int); g[i[:, 0], i[:, 1], i[:, 2]] = True
    c6, c18 = I.generate_binary_structure(3, 1), I.generate_binary_structure(3, 2); r = int(sys.argv[5]); g = np.pad(g, r + 2); lo = lo - (r + 2) * h; real = g.copy(); planes = [[float(x) for x in q.split(',')] for q in sys.argv[6][2:].split(';')] if len(sys.argv) > 6 and sys.argv[6][:2] == 'p:' else []; cap = [float(x) for x in sys.argv[6].split(',')] if len(sys.argv) > 6 and not planes else None   # cap y0,z0,y1,z1: the cut end of a neck is open; a floor along that line (flat in front of y0) shuts it
    if cap: Y, Z = (np.arange(g.shape[k]) * h + lo[k] for k in (1, 2)); fl = cap[1] + np.maximum(0, Y - cap[0]) * (cap[3] - cap[1]) / (cap[2] - cap[0]); below = (Z[None] < fl[:, None])[None]; g |= below & (Z[None] > fl[:, None] - 3 * h)[None]
    if planes:   # cap 'p:ny,nz,d;...': an open back is shut by flat walls where ny*y + nz*z = d, and nothing beyond them is kept
        Y, Z = (np.arange(g.shape[k]) * h + lo[k] for k in (1, 2)); val = np.max([a * Y[:, None] + b * Z[None] - d for a, b, d in planes], 0)[None]; below = val > 0; g &= ~below; g |= below & (val < 3 * h); real &= ~below; cap = planes
    far = I.distance_transform_edt(~g) > r; lab, k = I.label(far); air = lab == (lab[0, 0, -1] if not planes else np.bincount(lab[0, 0][~below[0, 0]])[1:].argmax() + 1)   # outside air, with every tear up to 2r voxels wide shut
    wall = I.binary_dilation(g, c6); air = I.binary_dilation(air, c18, iterations=int(r * 1.6) + 1, mask=~wall); solid = I.binary_erosion(~air, c6) | g; q, k = I.label(solid); c = np.bincount(q.ravel()); c[0] = 0; solid = q == c.argmax()
    if cap: solid &= ~below
    solid = I.binary_fill_holes(I.binary_opening(solid, c6) | (real & solid))   # then the air flows back between teeth, but not far into a tear
    f = I.gaussian_filter(solid.astype(np.float32), s); np.savez(sys.argv[2], f=.5 - f, lo=lo); print('solid', solid.mean(), 'wall', real.mean(), n); sys.exit()
import bpy, subprocess, openvdb as vdb
def skin(o, h, smooth=.8, tear=4, cap=None):
    me = o.data; w, w2 = (os.path.join(bpy.app.tempdir, k) for k in ('m.npz', 'f.npz')); me.calc_loop_triangles(); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); np.savez(w, P=P.reshape(-1, 3), F=F.reshape(-1, 3))
    q = subprocess.run(['python3', os.path.abspath(__file__), w, w2, str(h), str(smooth), str(tear), *([cap] if cap else [])], capture_output=True, text=True, env={'PATH': '/usr/local/bin:/usr/bin:/bin'}); print(q.stdout, q.stderr[-500:]); z = np.load(w2); g = vdb.FloatGrid(1.0); g.copyFromArray(z['f']); p, quad = g.convertToQuads(0.0)
    n = bpy.data.meshes.new('shell_' + o.name); n.from_pydata(p * h + z['lo'], [], quad[:, ::-1].tolist()); n.update(); s = bpy.data.objects.new('shell_' + o.name, n); bpy.context.scene.collection.objects.link(s); s.matrix_world = o.matrix_world
    v, c, a = np.empty(len(n.polygons) * 3, np.float32), np.empty(len(n.polygons) * 3, np.float32), np.empty(len(n.polygons), np.float32); n.polygons.foreach_get('normal', v); n.polygons.foreach_get('center', c); n.polygons.foreach_get('area', a); c = c.reshape(-1, 3)
    if ((c - c.mean(0)) * v.reshape(-1, 3)).sum(1) @ a < 0: n.flip_normals()
    n.polygons.foreach_set('use_smooth', [True] * len(n.polygons)); print('SHELL', len(n.polygons), 'quads'); return s
if __name__ == '__main__': name, h, *r = sys.argv[sys.argv.index('--') + 1:]; skin(bpy.data.objects[name], float(h), *r); bpy.ops.wm.save_mainfile()
