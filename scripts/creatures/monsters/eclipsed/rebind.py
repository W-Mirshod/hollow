# blender -b --factory-startup -P rebind.py -- <far.blend> <joints.json> : the weights written again on a baked body (after a change in weigh.py), nothing else touched
import bpy, sys, os, json, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]
import weigh; a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); J = json.load(open(a[1])); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); PARTS = ['robe', 'sleeve_l', 'sleeve_r', 'head', 'foot_l', 'foot_r', 'crater', 'teeth', 'halo', 'hand_l', 'hand_r', 'claws_l', 'claws_r']
def shins(o, q):
    """Draw the shins in behind the cloth: thinner, and leaning back inside the robe as they go up."""
    if o.get('shins'): return
    P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    for i, s, S in ((4, 'l', 1), (5, 'r', -1)):
        m = (q == i) & (P[:, 2] > .16); A, K = np.array(J['ankle_' + s]), np.array(J['knee_' + s]); t = np.clip((P[m, 2] - A[2]) / (K[2] - A[2]), 0, 1)[:, None]; c = A + (K - A) * t; k = np.clip((P[m, 2:3] - .16) / .15, 0, 1); d = P[m] - c; d[:, :2] *= 1 - .32 * k; P[m] = c + d + t * np.array([-.045 * S, .115, 0]); print('[shin]', s, int(m.sum()))
    o.data.vertices.foreach_set('co', P.ravel()); o.data.update(); o['shins'] = 1
def stubs(o, q):
    """The end of the forearm, short and thin enough to stay inside the sleeve."""
    if o.get('stubs'): return
    P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    for i, s in ((9, 'l'), (10, 'r')):
        W, E = np.array(J['wrist_' + s]), np.array(J['elbow_' + s]); u = (E - W) / np.linalg.norm(E - W); t = (P - W) @ u; m = (q == i) & (t > .02); k = np.clip((t[m] - .02) / .14, 0, 1)[:, None]; c = W + t[m][:, None] * u; P[m] = W + (.02 + (t[m][:, None] - .02) * .42) * u + (P[m] - c) * (1 - .45 * k) - np.array([0, 0, .012]) * k; print('[stub]', s, int(m.sum()))
    o.data.vertices.foreach_set('co', P.ravel()); o.data.update(); o['stubs'] = 1
for n in ('eclipsed', 'eclipsed_lod'): o = bpy.data.objects[n]; q = np.empty(len(o.data.vertices), int); o.data.attributes['part'].data.foreach_get('value', q); shins(o, q); stubs(o, q); weigh.bind(o, arm, J, [PARTS[i] for i in q]); print('[bind]', n)
bpy.ops.wm.save_as_mainfile(filepath=a[0])
