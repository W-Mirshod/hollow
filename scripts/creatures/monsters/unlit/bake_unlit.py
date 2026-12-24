# blender -b low.blend -P bake_unlit.py -- <out.blend> <size> : colour, bumps and roughness from the full shape onto the light mesh, part by part.
import bpy, sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakeparts import *
out, T = sys.argv[sys.argv.index('--') + 1 :]; O = bpy.data.objects
def tone(kind, a, who, col):
    """The skin: tar that still reads as skin. Lifted off black where it is dry and brown; wet, so shiny, where it is blackest."""
    s = who == 0; LIFT, GAMMA, WARM = [float(x) for x in os.environ.get('TONE', '.92,1.25,1.15').split(',')]
    if kind == 'col': c = a[s, :3]; m = c.mean(1, keepdims=True); c = m * (c / np.maximum(m, 1e-3)) ** WARM; c = LIFT * np.clip(c, 0, 1) ** GAMMA; m2 = c.mean(1, keepdims=True); a[s, :3] = np.clip(c * np.where(m2 > .24, .24 + .25 * (m2 - .24), m2) / np.maximum(m2, 1e-3), 0, 1); print('[tone] skin', 'was', np.percentile(m, (5, 25, 50, 75, 95)).round(3), 'is', np.percentile(a[s, :3].mean(1), (5, 25, 50, 75, 95)).round(3))
    if kind == 'rough': m = col[s, :3].mean(1); lo, hi = np.percentile(m, (15, 85)); d = np.clip((m - lo) / (hi - lo + 1e-6), 0, 1); r = a[s, 0]; r = .26 + .24 * d + .5 * (r - np.median(r)); a[s, :3] = np.clip(r, .2, .65)[:, None]; print('[tone] rough', np.percentile(r, (5, 50, 95)).round(2))
    return a
for im, k in zip(bake_all(O['body'], ((O['hi_body'], ((.004, .012), (.009, .03), (.02, .06))), (O['hi_mouth'], ((.003, .009), (.008, .025))), (O['hi_teeth'], ((.0022, .006), (.004, .012)))), int(T), 'unlit', tone=tone), ('col', 'nrm', 'rough')): im.filepath_raw = out.replace('.blend', f'_{k}.png'); im.file_format = 'PNG'; im.save()
for o in [o for o in O if o.name.startswith('hi_')]: O.remove(o, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=out)
