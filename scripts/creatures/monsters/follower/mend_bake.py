# blender -b baked.blend -P mend_bake.py : rays that hit nothing leave black, mirror-smooth texels, which sparkle in the sun. Fill them from their neighbours.
import bpy, numpy as np
m = bpy.data.objects['body']; nt = m.data.materials[0].node_tree; bs = nt.nodes['Principled BSDF']; im = {k: bs.inputs[s].links[0].from_node.image for k, s in (('col', 'Base Color'), ('rough', 'Roughness'))}
def get(i): p = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(p); return p.reshape(i.size[1], i.size[0], 4)
c, r = get(im['col']), get(im['rough']); hole = r[..., 0] < .25; print('MISSED', hole.mean()); good = ~hole
for _ in range(60):
    if good.all(): break
    w = np.zeros(good.shape, np.float32); s = np.zeros_like(c)
    for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): g = np.roll(good, d, ax); s += np.roll(c, d, ax) * g[..., None]; w += g
    f = ~good & (w > 0); c[f] = s[f] / w[f][:, None]; good |= f
r[..., :3] = np.maximum(r[..., :3], .9)
for k, v in (('col', c), ('rough', r)): v[..., 3] = 1; im[k].pixels.foreach_set(v.ravel()); im[k].update(); im[k].pack()
# relief that leans over more than about 40 degrees is a ray that found the wrong side of the cloth: it would catch the sun behind it
t = next(x for x in nt.nodes if x.type == 'NORMAL_MAP').inputs['Color'].links[0].from_node.image; n = get(t); q = n[..., :3] * 2 - 1; q[hole] = (0, 0, 1); d = np.linalg.norm(q[..., :2], axis=-1); print('STEEP', (d > .64).mean())
q[..., :2] *= np.minimum(1, .64 / np.maximum(d, 1e-6))[..., None]; q[..., 2] = np.sqrt(np.maximum(0, 1 - (q[..., :2] ** 2).sum(-1))); n[..., :3] = q * .5 + .5; n[..., 3] = 1; t.pixels.foreach_set(n.ravel()); t.update(); t.pack()
bpy.ops.wm.save_mainfile()
