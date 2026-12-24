# python3 joints_plus.py joints.json info.json out.json : adds the jaw, the knives and the rag to joints.py's biped joints
import json, sys, numpy as np
J = json.load(open(sys.argv[1])); I = json.load(open(sys.argv[2])); o = J['_opt']; pv = I['pivot_m']; C = I.get('cfg', {})
zb = min(I['zbot_m']); ax = I['axis_m']; J['jaw0'] = [0, pv[1], pv[2]]; J['jaw1'] = [0, pv[1] - .10, zb + .02]
more = [['jaw', 'jaw0', 'jaw1', 'Head']]
for s, sg in (('l', 1), ('r', -1)):
    b = [q for q in I['blades_m'] if q[0][0] * sg > 0]; w, t = np.array(J['wrist_' + s]), np.array(J['handtip_' + s])
    a = np.mean([q[0] for q in b], 0) if b else w + (t - w) * 1.0; e = np.mean([q[1] for q in b], 0) if b else w + (t - w) * 2.6
    k = w + (a - w) * C.get('knuckle', .62); J['kn0_' + s] = k.tolist(); J['kn1_' + s] = e.tolist(); J['handtip_' + s] = (w + (a - w) * .9).tolist(); more.append(['knives_' + s, 'kn0_' + s, 'kn1_' + s, 'hand_' + s])
r = C.get('rag_bone')
if r: J['rag0'], J['rag1'] = r[:2]; more.append(['rag', 'rag0', 'rag1', r[2] if len(r) > 2 else 'pelvis'])
o['more'] = more; o['no_deform'] = [m[0] for m in more]; json.dump(J, open(sys.argv[3], 'w'), indent=1); print({k: np.round(v, 3).tolist() for k, v in J.items() if k != '_opt'})
