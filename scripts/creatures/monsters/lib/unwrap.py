# stands in for ai3d/unwrap.py when flykit makes the far mesh: the same regions get the same share of sharpness ($FLY_REGIONS, see flylow.py)
import sys, os, json, subprocess, numpy as np
src, out = sys.argv[1:3]; d = np.load(src); P, F = d['P'], d['F']; C = json.load(open(os.environ['FLY_REGIONS'])); c = P[F].mean(1); nr = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 1]; D = np.full(len(F), float(C.get('density', 1)))
for R in C['regions']:
    if 'density' in R:
        r = R['r'] if isinstance(R['r'], list) else [R['r']] * 2; m = R.get('mirror', True); s = (((np.abs(c[:, 0]) if m else c[:, 0]) - (abs(R['at'][0]) if m else R['at'][0])) / r[0]) ** 2 + ((c[:, 2] - R['at'][1]) / r[1]) ** 2 < 1
        if R.get('face'): s &= (nr > 0) == (R['face'] == 'back')
        D[s] = R['density']
np.savez(src, P=P, F=F, D=D); print(subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'unwrap_d.py'), src, out, *sys.argv[3:6]], check=True, capture_output=True, text=True).stdout)
