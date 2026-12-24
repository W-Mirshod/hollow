# blender -b low.blend -P joints2.py -- guess.json out.json : joints.py's job (depth of every joint from the body's cross-section), but on points
# spread evenly over the surface, because the light mesh has too few corners in the sleeves; the spine is then smoothed.
import bpy, sys, json, numpy as np
g, out = sys.argv[sys.argv.index('--') + 1:]; G = json.load(open(g)); o = G.pop('_opt'); me = bpy.data.objects['body'].data
part = np.zeros(len(me.vertices), np.int32); me.attributes['part'].data.foreach_get('value', part); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); me.calc_loop_triangles()
T = np.array([t.vertices for t in me.loop_triangles]); T = T[part[T[:, 0]] == 0]; A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ar = np.linalg.norm(np.cross(B - A, C - A), axis=1); r = np.random.default_rng(1)
i = r.choice(len(T), 400000, p=ar / ar.sum()); u, v = r.random((2, 400000)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; P = A[i] + (B[i] - A[i]) * u[:, None] + (C[i] - A[i]) * v[:, None]
def y(x, z, r=.05, h=.02, b=.5):
    q = P[(abs(P[:, 0] - x) < r) & (abs(P[:, 2] - z) < h)]; a, c = np.percentile(q[:, 1], [2, 98]); return float(a * (1 - b) + c * b)
frac = dict(pelvis=.55, spine1=.60, spine2=.62, spine3=.60, neck=.58, head=.52, headtop=.5); J = {}
for k, (x, z) in G.items():
    if k in frac: J[k] = [x, y(x, z, .10 if 'spine' in k or k == 'pelvis' else .05, b=frac[k]), z]
    else:
        for s, n in ((1, 'l'), (-1, 'r')): J[f'{k}_{n}'] = [x * s, y(x * s, z, .06 if k in ('elbow', 'shoulder') else .045), z]
sp = ['pelvis', 'spine1', 'spine2', 'spine3', 'neck']; q = np.polyfit([J[k][2] for k in sp], [J[k][1] for k in sp], 2)
for k in sp: J[k][1] = float(np.polyval(q, J[k][2]))
J['headtop'][1] = J['head'][1] - .01
for s in 'lr':
    J['hip_' + s][1] = J['pelvis'][1]; J['clav_' + s][1] = J['shoulder_' + s][1] * .6 + J['spine3'][1] * .4; sg = 1 if s == 'l' else -1
    q = P[(P[:, 2] < .05) & (P[:, 0] * sg > 0)]; t = q[q[:, 1] < q[:, 1].min() + .02]; h = q[q[:, 1] > q[:, 1].max() - .03]; tip = [float(t[:, 0].mean()), float(q[:, 1].min()), .02]; heel = h.mean(0)
    J['toe_' + s] = tip; J['ankle_' + s][0] = float(heel[0] * .85 + tip[0] * .15); J['ankle_' + s][1] = float(heel[1] - .045); J['ball_' + s] = [float(tip[0] * .72 + heel[0] * .28), float(tip[1] + .075), .035]
J['_opt'] = o; json.dump(J, open(out, 'w'), indent=1); print({k: [round(c, 3) for c in v] for k, v in J.items() if k != '_opt'})
