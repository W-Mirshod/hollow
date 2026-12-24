# blender -b baked.blend -P rough.py -- out.blend : a real roughness map. Char and soot are dead matt, ash a little less, the raw scorched flesh is wet;
# teeth and eyes keep what bake_c.py gave them. (With one flat value the Eclipse's low sun turned a lit wrist cream white.)
import bpy, sys, numpy as np
out = sys.argv[sys.argv.index('--') + 1]; L = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); bs = L.data.materials[0].node_tree.nodes['Principled BSDF']; src = lambda s: bs.inputs[s].links[0].from_node.image
def px(i): q = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(q); return q.reshape(i.size[1], i.size[0], 4)
ci, ri, gi = src('Base Color'), src('Roughness'), src('Emission Color'); c, r, g = px(ci)[..., :3], px(ri), px(gi)[..., :3].max(2); st = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
if c.shape[:2] != r.shape[:2]: k = c.shape[0] // r.shape[0]; c, g = c[::k, ::k], g[::k, ::k]
hi, lo = c.max(2), c.min(2); sat = (hi - lo) / np.maximum(hi, 1e-3); flesh = st(sat, .15, .36) * st(hi, .16, .38) * (1 - st(g, .1, .4)); ash = st(hi, .3, .6) * (1 - st(sat, .15, .35)); new = .95 - .07 * ash - .43 * flesh - .05 * st(hi, .02, .14) * (1 - flesh)
flat = np.abs(r[..., 0] - .65) < .02; r[..., :3] = np.where(flat, new, r[..., 0])[..., None]; r[..., 3] = 1; ri.pixels.foreach_set(r.ravel()); ri.update(); ri.pack()
print('ROUGH Error' if flat.mean() < .2 else 'EMBER rough', 'flat', round(float(flat.mean()), 3), 'pct', np.percentile(new[flat], [2, 10, 30, 50, 80]).round(2)); bpy.ops.wm.save_as_mainfile(filepath=out)
