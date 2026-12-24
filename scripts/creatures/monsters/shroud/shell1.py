# blender -b hi.blend -P shell1.py -- out.npz : the full model's triangles as points on a fine net (for shell2.py)
import bpy, sys, numpy as np
o = next(x for x in bpy.data.objects if x.name.startswith('hi_')); me = o.data; me.calc_loop_triangles(); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); np.savez(sys.argv[-1], P=P.reshape(-1, 3), F=F.reshape(-1, 3))
