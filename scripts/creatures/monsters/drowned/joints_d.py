# blender -b baked.blend -P joints_d.py -- guess.json out.json : (x, z, share) read off the front view -> joints; share 0..1 = how deep from
# the front skin to the back skin. Paired joints are mirrored but each finds its own depth and its own middle across the limb.
import bpy, sys, json, numpy as np
g, out = sys.argv[sys.argv.index('--') + 1 :]; G = json.load(open(g)); o = G.pop('_opt'); L = bpy.data.objects['body']; P = np.array([v.co for v in L.data.vertices]); J = {}
PAIR = ('clav', 'shoulder', 'elbow', 'wrist', 'handtip', 'hip', 'knee', 'ankle', 'toe')
def depth(x, z, b, r=.05, h=.04):
    for k in (1, 1.6, 2.6):
        q = P[(abs(P[:, 0] - x) < r * k) & (abs(P[:, 2] - z) < h * k)]
        if len(q) >= 6: break
    y = q[:, 1]; return float(np.percentile(y, 3) * (1 - b) + np.percentile(y, 97) * b)
for k, v in G.items():
    for s in (1, -1) if k in PAIR else (0,):
        x, z, b = v[0] * (s or 1), v[1], v[2]; key = k + {0: '', 1: '_l', -1: '_r'}[s]; ov = G.get(key) if s else None
        if ov: x, z, b = ov
        J[key] = [x, depth(x, z, b, .07 if not s else .045), z]
for s in 'lr':
    q = P[(P[:, 2] < .08) & (np.sign(P[:, 0]) == (1 if s == 'l' else -1))]; t = q[np.argsort(q[:, 1])[:12]].mean(0); J['toe_' + s] = [float(t[0]), float(t[1]), .025]; J['hip_' + s][1] = J['pelvis'][1]; J['clav_' + s][1] = J['shoulder_' + s][1] * .5 + J['spine3'][1] * .5
    for a, b, c, k in (('shoulder', 'elbow', 'armmid', .5), ('hip', 'knee', 'thighmid', .45)): A, B = np.array(J[f'{a}_{s}']), np.array(J[f'{b}_{s}']); J[f'{c}_{s}'] = list(map(float, A + (B - A) * k))
B = [['pelvis', 'pelvis', 'spine1', None], ['spine_01', 'spine1', 'spine2', 'pelvis'], ['spine_02', 'spine2', 'spine3', 'spine_01'], ['spine_03', 'spine3', 'neck', 'spine_02'], ['neck_01', 'neck', 'neck2', 'spine_03'], ['neck_02', 'neck2', 'head', 'neck_01'], ['Head', 'head', 'headtop', 'neck_02'], ['jaw', 'jaw', 'jawtip', 'Head']]
for s in 'lr': B += [[a + '_' + s, b + '_' + s, c + '_' + s, d + ('_' + s if d in ('clavicle', 'upperarm', 'upperarm_tw', 'lowerarm', 'thigh', 'thigh_tw', 'calf') else '')] for a, b, c, d in (('clavicle', 'clav', 'shoulder', 'spine_03'), ('upperarm', 'shoulder', 'armmid', 'clavicle'), ('upperarm_tw', 'armmid', 'elbow', 'upperarm'), ('lowerarm', 'elbow', 'wrist', 'upperarm_tw'), ('hand', 'wrist', 'handtip', 'lowerarm'), ('thigh', 'hip', 'thighmid', 'pelvis'), ('thigh_tw', 'thighmid', 'knee', 'thigh'), ('calf', 'knee', 'ankle', 'thigh_tw'), ('foot', 'ankle', 'toe', 'calf'))]
o['bones'] = B; J['_opt'] = o; json.dump(J, open(out, 'w'), indent=1); print(len(B), 'bones', {k: [round(c, 3) for c in v] for k, v in J.items() if k != '_opt'})
