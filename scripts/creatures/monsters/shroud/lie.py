# blender -b bound.blend -P lie.py : finds the arm angles that lay the Shroud's arms on the ground once she is down, and how low the hips go (lie.json)
import bpy, sys, os, json, math; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from mathutils import Vector
start = {'pelvis': [-86, 9, 13], 'spine': [-4, 5, 7], 'head': [-6, 6, 34], 'loc': [0, .25, -1.36], 'arm_l': [10, 62, -10, -10, 4, 0], 'arm_r': [10, 28, -10, -10, -8, 0]}
if not os.path.exists(HERE + '/lie.json'): json.dump(start, open(HERE + '/lie.json', 'w'))
import motion_shroud as M; M.LIE = start; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); B = M.Body(arm); names = [n for n in B.order if not n.startswith(('gown', 'hair'))]
def pts():
    P = M.Pose(); M.lie(P, 1, 1, 1); P.move(0, start['loc'][1], start['loc'][2]); W = B.fk(P, names); return W, lambda n, e=0: (W[n] @ Vector((0, B.len[n] * e, 0)))
W, at = pts(); back = min(at(n).z - r for n, r in (('spine_02', .13), ('spine_03', .13), ('pelvis', .13), ('spine_01', .12))); start['loc'][2] -= back - .035; W, at = pts(); print('TRUNK', {n: round(at(n).z, 3) for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head')}, 'headtop', round(at('Head', 1).z, 3))
for s in 'lr':
    k = f'arm_{s}'; goal = (('lowerarm_' + s, 0, .075), ('hand_' + s, 0, .055), ('fingers_' + s, 0, .07), ('fingers_' + s, 1, .055)); keep = list(start[k])
    def cost(): _, at = pts(); return sum((at(n, e).z - z) ** 2 for n, e, z in goal) * 1e4 + sum((a - b) ** 2 * w for a, b, w in zip(start[k], keep, (0, .004, .001, .001, .001, 0)))
    c = cost()
    for step in (16, 8, 4, 2, 1):
        for _ in range(14):
            better = False
            for i in (0, 2, 3, 4, 1):
                for d in (step, -step):
                    start[k][i] += d; e = cost()
                    if e < c - 1e-6 and abs(start[k][2]) < 60 and abs(start[k][3]) < 60: c = e; better = True
                    else: start[k][i] -= d
            if not better: break
    _, at = pts(); print('ARM', s, [round(x) for x in start[k]], 'cost', round(c, 3), [round(at(n, e).z, 3) for n, e, _ in goal])
json.dump(start, open(HERE + '/lie.json', 'w'))
