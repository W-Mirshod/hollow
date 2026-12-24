# blender -b <low.blend> -P joints_unlit.py -- <fix/bbox.json> <low.blend.fit.npz> <joints.json> : joints read off the picture (pixels), stood at the depth of the body there
import bpy, sys, json, math, numpy as np
bbf, fitf, out = sys.argv[sys.argv.index('--') + 1 :]; x0, x1, y0, y1 = json.load(open(bbf)); M = np.load(fitf)['M']; Mi = np.linalg.inv(M)
ccx, ccy = (x0 + x1) // 2, (y0 + y1) // 2; h = int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10); K = 1024 / h; F0 = 1024 / math.tan(math.radians(15)); D0 = 1.8660254
L = bpy.data.objects.get('hi_body') or bpy.data.objects['body']; P = np.array([v.co for v in L.data.vertices]); P = (np.c_[P, np.ones(len(P))] @ Mi.T)[:, :3]   # back in the picture's own space
def at(u, v, b=.5, r=.019, hh=.013, fixed=None):   # b: 0 the front skin, 1 the back
    y = 0.; w = r * 3
    for _ in range(6):
        d = y + D0; x = (K * (u - (ccx - h)) - 1023.5) * d / F0; z = -(K * (v - (ccy - h)) - 1023.5) * d / F0
        if fixed is not None: y = fixed; continue
        q = P[(abs(P[:, 0] - x) < max(r, w)) & (abs(P[:, 2] - z) < hh)]
        w *= .5
        if len(q) > 3: y = float(np.percentile(q[:, 1], 3) * (1 - b) + np.percentile(q[:, 1], 97) * b)
    return [float(c) for c in (M @ np.array([x, y, z, 1]))[:3]]
G = json.load(open(out.replace('.json', '_guess.json'))); J = {n: at(*v) if len(v) < 4 or v[3] is None else at(v[0], v[1], fixed=v[3]) for n, v in G['px'].items()}
for n, m in G.get('move', {}).items(): J[n] = [a + b for a, b in zip(J[n], m)]
J.update(G.get('abs', {})); J['_opt'] = G['opt']; json.dump(J, open(out, 'w'), indent=1); print({n: [round(c, 3) for c in v] for n, v in J.items() if n != '_opt'})
