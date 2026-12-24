# blender -b baked.blend -P joints.py -- guess.json out.json : (x,z) guesses read off the front view -> 3D joints, depth from the body's own cross-section
import bpy, sys, json, numpy as np

g, out = sys.argv[sys.argv.index('--') + 1 :]
G = json.load(open(g))
o = G.pop('_opt'); [G.pop(k, None) for k in ('chin', 'headbox', 'brow')]
L = bpy.data.objects['body']
P = np.array([v.co for v in L.data.vertices])
J = {}


def y(x, z, r=0.05, h=0.035, b=0.5):
    q = P[:0]
    while len(q) < 8:   # widen the slice until it holds some skin (a light mesh has few vertices)
        q = P[(abs(P[:, 0] - x) < r) & (abs(P[:, 2] - z) < h)]; r *= 1.3; h *= 1.3
    return float(np.percentile(q[:, 1], 3) * (1 - b) + np.percentile(q[:, 1], 97) * b)


for k, v in G.items():
    s = (
        [1, -1]
        if len(v) > 2 or k in ('clav', 'shoulder', 'elbow', 'wrist', 'handtip', 'hip', 'knee', 'ankle', 'ball', 'toe')
        else [0]
    )
    for t in s:
        x, z = (v[0] * (t or 1), v[1])
        n = k + ('' if t == 0 else '_l' if t > 0 else '_r')
        J[n] = [x, y(x, z, 0.07 if t == 0 else 0.05, b=v[2] if len(v) > 2 else 0.62 if t == 0 else 0.5), z]
for s in 'lr':
    J['clav_' + s][1] = J['shoulder_' + s][1] * 0.6 + J['spine3'][1] * 0.4
    a = J['ankle_' + s]
    q = P[(P[:, 2] < 0.07) & (abs(P[:, 0] - J['ball_' + s][0]) < 0.09)]
    i = q[:, 1].argmin()
    tip = q[i]
    J['toe_' + s] = [float(tip[0]), float(tip[1]), 0.02]
    J['ball_' + s] = [float(tip[0] * 0.65 + a[0] * 0.35), float(tip[1] + 0.085), 0.035]
    J['hip_' + s][1] = J['pelvis'][1]
J['headtop'][1] = J['head'][1] - 0.01
J['_opt'] = o
json.dump(J, open(out, 'w'), indent=1)
print({k: [round(c, 3) for c in v] for k, v in J.items() if k != '_opt'})
