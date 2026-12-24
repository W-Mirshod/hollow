# blender -b --factory-startup -P poke.py -- <built.blend> [clips] : where a shin comes out through the robe: share of shin points with no cloth outside them, frame by frame
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]; from motion import *; from mathutils import Vector; from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); o = bpy.data.objects['eclipsed']; r = Rig(arm, o); me = o.data; pt = np.empty(len(me.vertices), int); me.attributes['part'].data.foreach_get('value', pt); F = np.array([p.vertices[:] for p in me.polygons]); cl = F[(pt[F] < 3).all(1)].tolist()
for n in (a[1].split(',') if len(a) > 1 else [x.name for x in bpy.data.actions]):
    p = r.take(n); step = max(1, p.n // 26); K = p.skin()[::step]; D, H = p.world(); out = []
    for i, k in enumerate(K):
        T = BVHTree.FromPolygons([tuple(v) for v in k], cl); f = i * step; row = []
        for s, q in (('l', 4), ('r', 5), ('l', 9), ('r', 10)):
            arm_ = q > 5; w = (r.V - r.head['hand_' + s]) @ ((r.head['lowerarm_' + s] - r.head['hand_' + s]) / np.linalg.norm(r.head['lowerarm_' + s] - r.head['hand_' + s])); m = np.nonzero((pt == q) & ((w > .03) if arm_ else (r.V[:, 2] > .22)))[0]; ax0, ax1 = (H['lowerarm_' + s][f], H['hand_' + s][f]) if arm_ else (H['calf_' + s][f], H['foot_' + s][f]); bad = 0; c = (H['calf_l'][f] + H['calf_r'][f] + H['foot_l'][f] + H['foot_r'][f]) / 4; cp = H['pelvis'][f]
            for v in m:
                x = k[v]; t = np.clip((x - ax0) @ (ax1 - ax0) / ((ax1 - ax0) @ (ax1 - ax0)), 0, 1); e = x - (ax0 + t * (ax1 - ax0)); e /= max(np.linalg.norm(e), 1e-6); hit = T.ray_cast(Vector(x + e * .002), Vector(e), 3); bad += (hit[0] is None or (arm_ and hit[3] > .30))
            row.append(round(bad / len(m), 2))
        out.append((f, *row))
    b = [q for q in out if max(q[1:]) > .12]; print('[poke]', n, b)
