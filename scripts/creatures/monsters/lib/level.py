# blender -b -P level.py -- in.glb yaw out.json x,y x,y x,y x,y [r] : pitch and roll that put four feet (places given after the yaw) on one floor
import bpy, sys, json, math, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0]); P = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH': v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); M = np.array(o.matrix_world); P.append(v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
P = np.concatenate(P); y = math.radians(float(a[1])); Rz = lambda y: np.array([[math.cos(y), -math.sin(y), 0], [math.sin(y), math.cos(y), 0], [0, 0, 1]]); Q = P @ Rz(y).T; lo, hi = Q.min(0), Q.max(0); Q -= [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]
r = float(a[7]) if len(a) > 7 else .05; F = []
for s in a[3:7]:
    x, yy = map(float, s.split(',')); m = np.hypot(Q[:, 0] - x, Q[:, 1] - yy) < r; q = Q[m]; i = np.argsort(q[:, 2])[:40]; F.append(q[i].mean(0)); print('foot', s, F[-1].round(3))
F = np.array(F); A = np.c_[F[:, :2], np.ones(4)]; (gx, gy, c), res, *_ = np.linalg.lstsq(A, F[:, 2], rcond=None)
print('slope', gx, gy, 'left over', (A @ [gx, gy, c] - F[:, 2]).round(4)); pitch = -math.degrees(math.atan(gy)); roll = math.degrees(math.atan(gx)); json.dump({'yaw': float(a[1]), 'pitch': pitch, 'roll': roll, 'scale': 1}, open(a[2], 'w')); print(open(a[2]).read())
