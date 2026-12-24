# python3 wound.py fixb : the generator left the hind end as a clean bowl; it is painted as a torn, wet hole here (texel positions are known)
import sys, cv2, numpy as np
w = sys.argv[1]; P = np.load(w + '/POSITION.npy')[..., :3]; b = cv2.imread(w + '/base2.png').astype(np.float32); H, W = b.shape[:2]; P = P[:H, :W]
r = np.hypot((P[..., 0] + .003), (P[..., 2] + .076) * .92); N = np.load(w + '/NORMAL.npy')[:H, :W, :3] * 2 - 1; inb = (np.abs(P[..., 1] - .163 - (np.minimum(r, .05) / .045) ** 2.5 * .043) < .013) & (r < .052) & (N[..., 1] > .1); q = P[inb]; print('bowl texels', inb.sum(), q.min(0).round(3), q.max(0).round(3))
x, y, z = q.T; a = np.arctan2(z + .076, x + .003); rr = r[inb]; n = np.sin(a * 9 + 40 * y) * .5 + np.sin(a * 23 - 90 * y) * .3 + np.sin(a * 4) * .4; edge = np.clip((.046 + .004 * n - rr) / .008, 0, 1)[:, None]; dep = np.clip(rr / .046, 0, 1)[:, None] ** 2.2
flesh = np.float32([16, 10, 40]) * (1 - dep) * .35 + np.float32([44, 34, 128]) * dep * (.75 + .30 * n[:, None]); b[inb] = b[inb] * (1 - edge) + flesh * edge
cv2.imwrite(w + '/base2.png', b.clip(0, 255).astype(np.uint8))
