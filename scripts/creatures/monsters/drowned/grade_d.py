# blender -b baked.blend -P grade_d.py : the skin's middle tones taken down for the game, whose torch burns pale flesh out at arm's length; whites of eyes and teeth and the black hair stay. Once only.
import bpy, numpy as np
im = next(n.image for n in bpy.data.objects['body'].data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image.colorspace_settings.name == 'sRGB')
if im.get('graded'): print('GRADE done before')
else:
    q = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(-1, 4); c = q[:, :3]; L = c @ np.array([.30, .59, .11], np.float32); f = np.interp(L, [0, .2, .42, .68, .80, .90, 1], [1, .94, .74, .70, .76, .95, 1])[:, None]; s = np.interp(L, [0, .25, .7, .9], [1, 1.22, 1.22, 1])[:, None]
    red = np.clip((c[:, 0] - c[:, 1:].max(1) - .10) / .15, 0, 1)[:, None]; f = f * (1 - .24 * red)   # raw flesh darker than the skin round it
    q[:, :3] = np.clip((L[:, None] + (c - L[:, None]) * s) * f, 0, 1); im.pixels.foreach_set(q.ravel()); im.update(); im.pack(); im['graded'] = True; print('GRADE mean', L.mean().round(3), '->', (q[:, :3] @ np.array([.30, .59, .11])).mean().round(3)); bpy.ops.wm.save_mainfile()
