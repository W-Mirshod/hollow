# python3 -I teeth_round.py <fix folder> <low.blend.json> <in.png> <out.png> [tilt] [depth] : the picture only shows the teeth from the front,
# so on the sides of the mouth they smear. The front row is carried on round the jaw instead, mirrored, darker towards the throat.
import sys, json, math, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
Image.MAX_IMAGE_PIXELS = None
F, js, a, b = sys.argv[1:5]; tilt = float(sys.argv[5]) if len(sys.argv) > 5 else 16; depth = float(sys.argv[6]) if len(sys.argv) > 6 else .0751
J = json.load(open(js)); P = np.load(F + '/POSITION.npy'); T = np.array(Image.open(a).convert('RGB')); r = -math.radians(tilt); c, s = math.cos(r), math.sin(r); k = J['k']
X = (P[..., 0] - J['cx']) * k; Y = (P[..., 1] * c - P[..., 2] * s - depth) * k; Z = (P[..., 1] * s + P[..., 2] * c - J['lo']) * k; some = P.any(-1)
Z0, Z1, YF, YB, XL, XR = 2.316, 2.364, -.139, -.046, -.012, .060     # the mouth: lips, front of the teeth, corner; the last teeth the picture shows well
def ss(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
row = some & (Z > Z0 - .004) & (Z < Z1 + .004) & (Y < -.12) & (X > XL - .003) & (X < XR + .003); tree = cKDTree(np.stack([X[row], Z[row]], 1)); C = T[row].astype(np.float32); print('front row texels', len(C))
for left in (True, False):
    if not left: YB = -.062   # the grin's torn left corner is painted well already: stop before it
    side = some & (Z > Z0) & (Z < Z1) & (Y > YF) & (Y < YB) & ((X < XL) & (X > -.068) if left else (X > XR) & (X < .108)); y, z = Y[side], Z[side]; d = y - YF
    u = np.clip(d * .92, 0, XR - XL); xs = XL + u if left else XR - u; _, i = tree.query(np.stack([xs, z], 1), k=3); col = C[i].mean(1); lum = col.mean(1, keepdims=True)
    f = np.clip(d / (YB - YF), 0, 1)[:, None]; col = col * (1 - .80 * f ** .8) + np.array([26, 6, 6.]) * f * .8
    w = ss(d, .001, .009) * ss(z, Z0, Z0 + .005) * (1 - ss(z, Z1 - .005, Z1)) * (1 - ss(y, YB - .012, YB)); T[side] = np.clip(T[side] * (1 - w[:, None]) + col * w[:, None], 0, 255).astype(np.uint8); print('side', 'l' if left else 'r', len(y))
Image.fromarray(T).save(b, compress_level=2)
