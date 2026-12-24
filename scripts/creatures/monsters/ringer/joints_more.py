# joints_more.py : after joints.py. The body is hollow (ribs in front, cloak behind), so depths measured through it zigzag: they are set by hand
# here (metres, feet on 0), together with the rope's bones (off the right wrist) and the cloak's.
import json, os; p = os.path.dirname(os.path.abspath(__file__)); J = json.load(open(p + '/joints.json')); C = json.load(open(p + '/low_cfg.json')); L = C['rope']; import numpy as np
SET = json.load(open(p + '/joints_set.json'))
for k, v in SET.items():
    if k + '_l' in J and len(v) == 3: J[k + '_l'] = [v[0], v[1], v[2]]; J[k + '_r'] = [-v[0], v[1], v[2]]
    else: J[k] = v
L = np.array(L, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
for i in range(4): J[f'rope{i}'] = [float(np.interp(d[-1] * i / 3, d, L[:, k])) for k in range(3)]
J['cloak0'], J['cloak1'] = C['cloak']; J['_opt'].update({'refine_' + k: False for k in ('knee', 'ankle', 'elbow', 'wrist', 'ball')}); J['_opt']['more'] = [['rope_1', 'rope0', 'rope1', 'hand_r'], ['rope_2', 'rope1', 'rope2', 'rope_1'], ['rope_3', 'rope2', 'rope3', 'rope_2'], ['cloak_1', 'cloak0', 'cloak1', 'spine_03']]
J['_opt']['no_deform'] = ['rope_1', 'rope_2', 'rope_3', 'cloak_1']; json.dump(J, open(p + '/joints.json', 'w'), indent=1)
