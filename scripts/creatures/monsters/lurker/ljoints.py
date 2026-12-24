# blender -b baked.blend -P ljoints.py -- guess.json joints.json : joints read off the front view ([x, z] or [x, z, share of the
# depth from the front], left and right each their own) get their depth, and limb joints are centred in the limb.
import bpy, sys, json, numpy as np
g, out = sys.argv[sys.argv.index('--') + 1:]; G = json.load(open(g)); o = G.pop('_opt'); L = bpy.data.objects['body']; P = np.array([v.co[:] for v in L.data.vertices]); J = {}
R = {'knee': .075, 'ankle': .07, 'elbow': .06, 'elbowb': .055, 'wrist': .05, 'hip': .09, 'shoulder': .07, 'handtip': .05}
for k, v in G.items():
    n = k.rsplit('_', 1)[0] if k[-2:] in ('_l', '_r') else k; r = R.get(n, .08 if n in ('pelvis', 'spine1', 'spine2', 'spine3') else .06); x, z = v[:2]
    if len(v) > 3 and v[3] == 'y': J[k] = [x, v[2], z]; continue
    q = P[(abs(P[:, 0] - x) < r) & (abs(P[:, 2] - z) < .02)]
    if len(q) < 4: q = P[(abs(P[:, 0] - x) < r) & (abs(P[:, 2] - z) < .05)]
    a, b = np.percentile(q[:, 1], [4, 96]); w = v[2] if len(v) > 2 else .5
    if n in ('knee', 'ankle', 'elbow', 'elbowb', 'wrist'): x = float((np.percentile(q[:, 0], 4) + np.percentile(q[:, 0], 96)) / 2) if o.get('centre', True) else x
    J[k] = [x, float(a * (1 - w) + b * w), z]
for s in 'lr':
    a = J['ankle_' + s]; q = P[(P[:, 2] < .05) & (np.sign(P[:, 0]) == np.sign(a[0]))]; t = q[q[:, 1].argmin()]
    if 'toe_' + s not in J: J['toe_' + s] = [float(t[0]), float(t[1]), .015]
    if 'ball_' + s not in J: J['ball_' + s] = [float(t[0] * .65 + a[0] * .35), float(t[1] + .075), .028]
J['_opt'] = o; json.dump(J, open(out, 'w'), indent=1); print({k: [round(c, 3) for c in v] for k, v in J.items() if k != '_opt'})
