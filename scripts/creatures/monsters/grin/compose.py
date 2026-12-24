# compose.py sketch face.png out.png          : puts a painted face into the body sketch (832x1248), for the body's own repaint
# compose.py master body.png face.png out.png : the repainted body at 3x with the painted face at its full sharpness, lined up
import sys, cv2, numpy as np
Z = 1.12; n2 = int(256 * Z); X0 = int(292 + 127 - 127 * Z); Y0 = int(70 + 204 - 204 * Z)
def mask(n, k=1.0, neck=True):
    s = n / 256; m = np.zeros((n, n), np.float32); cv2.ellipse(m, (int(127 * s), int(108 * s)), (int(64 * s * k), int(96 * s * k)), 0, 0, 360, 1, -1)
    if neck: cv2.rectangle(m, (int(97 * s), int(170 * s)), (int(158 * s), int(214 * s)), 1, -1)
    return cv2.GaussianBlur(m, (0, 0), 4.5 * s)[..., None]
if sys.argv[1] == 'sketch':
    b = cv2.imread('body_sketch.png').astype(np.float32); f = cv2.resize(cv2.imread(sys.argv[2]), (n2, n2), interpolation=cv2.INTER_AREA).astype(np.float32); m = mask(n2)
    b[Y0:Y0 + n2, X0:X0 + n2] = b[Y0:Y0 + n2, X0:X0 + n2] * (1 - m) + f * m; cv2.imwrite(sys.argv[3], b.clip(0, 255).astype(np.uint8))
else:
    S = 3; b = cv2.imread(sys.argv[2]); B = cv2.resize(b, None, fx=S, fy=S, interpolation=cv2.INTER_LANCZOS4).astype(np.float32); N = n2 * S
    F = cv2.resize(cv2.imread(sys.argv[3]), (N, N), interpolation=cv2.INTER_AREA).astype(np.float32); R = B[Y0 * S:Y0 * S + N, X0 * S:X0 * S + N]
    g = lambda i: cv2.GaussianBlur(cv2.cvtColor(i.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY), (0, 0), 5).astype(np.float32); W = np.eye(2, 3, dtype=np.float32); m = mask(N, 1.0)
    try: cc, W = cv2.findTransformECC(g(R), g(F), W, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_COUNT | cv2.TERM_CRITERIA_EPS, 80, 1e-5), (m[..., 0] > .5).astype(np.uint8), 5); print('ECC', round(cc, 3), W.round(3).tolist())
    except cv2.error as e: print('no alignment', e)
    kx, ky, px, py = .915, .93, N * .5, N * .70  # a little larger than the old head, held at the throat
    A = np.array([[kx, 0, px * (1 - kx)], [0, ky, py * (1 - ky)], [0, 0, 1]]); W = (np.vstack([W, [0, 0, 1]]) @ A)[:2].astype(np.float32)
    F = cv2.warpAffine(F, W, (N, N), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    k = m > .5; lo = lambda i: cv2.GaussianBlur(i, (0, 0), 60); F2 = F * np.clip(R[k[..., 0]].mean(0) / F[k[..., 0]].mean(0), .8, 1.25); B[Y0 * S:Y0 * S + N, X0 * S:X0 * S + N] = R * (1 - m) + F2 * m
    cv2.imwrite(sys.argv[4], B.clip(0, 255).astype(np.uint8))
