# blender -b --factory-startup -P probe.py -- <full.glb> <out.npz> : the generated body in metres (as assemble.py places it), and how deep it is at each joint
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]
import parts as X, J as JJ, cut; from mathutils import Matrix, Vector; from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0]); o = next(o for o in bpy.context.scene.objects if o.type == 'MESH'); X.only(o); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
P = X.verts(o); lo, hi = P.min(0), P.max(0); print('BOX', lo, hi, 'verts', len(P)); k = 3.6 / (hi[2] - lo[2]); ft = P[P[:, 2] < lo[2] + .02 * (hi[2] - lo[2])]; o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(ft[:, 0].min() + ft[:, 0].max()) / 2, 0, -lo[2]))); P = X.verts(o); T = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); print('METRES', P.min(0).round(3), P.max(0).round(3), 'k', k)
def layers(x, z):
    y, r = -2.0, []
    for _ in range(12):
        h = T.ray_cast(Vector((x, y, z)), Vector((0, 1, 0)))
        if h[0] is None: break
        r.append(round(h[0].y, 3)); y = h[0].y + 1e-3
    return r
for n, v in JJ.GUESS.items(): print('J', n, np.round(v, 2), layers(v[0], v[2]))
for z in np.arange(.05, 3.6, .15): s = P[np.abs(P[:, 2] - z) < .02]; c = s[np.abs(s[:, 0]) < .2]; print('Z %.2f x %.2f..%.2f y %.2f..%.2f | middle y %s' % (z, s[:, 0].min(), s[:, 0].max(), s[:, 1].min(), s[:, 1].max(), (c[:, 1].min().round(2), c[:, 1].max().round(2)) if len(c) else '-'))
np.savez_compressed(a[1], P=P)
