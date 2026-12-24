# blender -b baked.blend -P joints_free.py -- guess.json joints.json : ai3d/joints.py for bodies that are no biped.
# guess.json: joints read off the front view (metres, the body's left is +x), any names, and the bones between them:
#   {"skull": [0, .52], "crown": [0, .86], "jaw": [0, .46, .35], "wing_a_l": [.12, .60], ...,
#    "_opt": {"bones": [["Head", "skull", "crown", null], ["jaw", "jaw", "chin", "Head"], ["wing1_l", "wing_a_l", "wing_b_l", "Head"], ...]}}
# [x, z] puts the joint midway through the body there; a third number says how deep instead (0 front .. 1 back).
# Only the left side is needed: joints and bones ending _l (or _l_1, _l_2) are mirrored unless their _r is given too, and
# each side takes its depth from its own half of the mesh. autorig.py then binds the result as it is.
import bpy, sys, json, re, numpy as np
g, out = sys.argv[sys.argv.index('--') + 1 :]; G = json.load(open(g)); o = G.pop('_opt')
P = np.array([v.co for v in max((x for x in bpy.data.objects if x.type == 'MESH'), key=lambda x: len(x.data.vertices)).data.vertices])
right = lambda n: re.sub(r'_l(?=$|_\d+$)', '_r', n) if isinstance(n, str) else n
for k in list(G):
    if right(k) != k and right(k) not in G: G[right(k)] = [-G[k][0], *G[k][1:]]
have = {b[0] for b in o['bones']}; o['bones'] += [[right(x) for x in b] for b in o['bones'] if right(b[0]) != b[0] and right(b[0]) not in have]
J = {}
for k, v in G.items():
    if len(v) > 3: J[k] = [v[0], v[3], v[1]]; continue   # [x, z, null, y]: placed by hand
    d = np.hypot(P[:, 0] - v[0], P[:, 2] - v[1]); q = P[d < max(.03, np.sort(d)[min(24, len(d) - 1)])][:, 1]; b = v[2] if len(v) > 2 else .5   # the nearest 25 points at least
    J[k] = [v[0], float(np.percentile(q, 3) * (1 - b) + np.percentile(q, 97) * b), v[1]]
miss = {n for b in o['bones'] for n in b[1:3]} - set(J); assert not miss, f'joints without a place: {miss}'
json.dump(dict(J, _opt=o), open(out, 'w'), indent=1); print('JOINTS', len(J), 'BONES', len(o['bones']), {k: [round(c, 3) for c in v] for k, v in J.items()})
