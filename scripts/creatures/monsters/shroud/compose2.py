# python3 -I compose2.py full.png head.png x y size out.png : the full picture enlarged twice (sharpened), the head repainted at 832 laid in over head, hair and throat only
import sys, numpy as np, cv2
f, h, x, y, s, o = sys.argv[1:7]; x, y, s = int(x) * 2, int(y) * 2, int(s) * 2
F = cv2.imread(f)[..., :3]; F = cv2.resize(F, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC); b = cv2.GaussianBlur(F, (0, 0), 1.6); F = cv2.addWeighted(F, 1.6, b, -.6, 0)
H = cv2.imread(h)[..., :3]; k = 832 / s; R = F[y:y + s, x:x + s].astype(np.float32); H = cv2.resize(H, (s, s), interpolation=cv2.INTER_AREA).astype(np.float32); n = lambda v: int(v / 832 * s)
bg = lambda i: np.median(i[: n(60)].reshape(-1, 3), 0); H *= bg(R) / bg(H)   # the same light on both
m = np.zeros((s, s), np.float32); cv2.fillPoly(m, [np.int32([(n(u), n(v)) for u, v in ((60, 40), (770, 40), (770, 330), (650, 520), (560, 560), (500, 600), (440, 640), (380, 640), (330, 600), (280, 560), (190, 520), (60, 330))])], 1); m = cv2.GaussianBlur(m, (0, 0), n(22))[..., None]
F[y:y + s, x:x + s] = (R * (1 - m) + H * m).clip(0, 255).astype(np.uint8); cv2.imwrite(o, F); print(F.shape)
