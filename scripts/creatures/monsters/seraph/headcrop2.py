# second pass on the close-up: no eye bulges, no ears, no tongue; two inner rings of needle teeth down the throat
import cv2, numpy as np
im = cv2.imread('head1.png').astype(np.float32); h, w = im.shape[:2]; gy, gx = np.mgrid[0:h, 0:w].astype(np.float32); rng = np.random.default_rng(3)
def soft(m, s): return cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)[..., None]
# eye bulges -> plain stretched skin (membrane fill from the rim, then skin noise and a few veins)
m = np.zeros((h, w), np.uint8); cv2.ellipse(m, (292, 205), (48, 66), 18, 0, 360, 255, -1); cv2.ellipse(m, (543, 205), (48, 66), -18, 0, 360, 255, -1)
sil = np.zeros((h, w), np.uint8); cv2.ellipse(sil, (417, 262), (172, 200), 0, 0, 360, 255, -1); m &= sil
f = im.copy(); k = m > 0; f[k] = im[(~k) & (sil > 0) & (gy < 260)].mean(0)
for _ in range(900):
    b = cv2.blur(f, (5, 5)); f[k] = b[k]
n = cv2.resize(rng.normal(0, 1, (104, 104)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * 5 + cv2.resize(rng.normal(0, 1, (416, 416)).astype(np.float32), (w, h)) * 4
f += n[..., None] * (m[..., None] > 0); a = soft(m > 0, 5); im = im * (1 - a) + f * a
# the head narrows to the jaw without ears
bg = np.dstack([np.full((h, w), im[330:380, 60:200, c].mean()) for c in range(3)]); 
for s in (1, -1):
    X = gx if s == 1 else 834 - gx; edge = np.interp(gy, [215, 240, 260, 290, 320, 350, 380, 410, 435, 455], [240, 245, 251, 263, 275, 287, 301, 317, 330, 330]); out = (X < edge) & (gy > 215) & (gy < 455); a = soft(out, 2.5); im = im * (1 - a) + bg * a
# throat
mx, my = 421, 335; q = np.hypot((gx - mx) / 95, (gy - my) / 122); ang = np.arctan2(gy - my, gx - mx); mouth = q < .86
hsv = cv2.cvtColor(im.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV); tooth = (hsv[..., 0] > 12) & (hsv[..., 0] < 32) & (hsv[..., 2] > 95) & (hsv[..., 1] > 50); tooth = cv2.dilate(tooth.astype(np.uint8), np.ones((5, 5))) > 0
fl = 72 + 26 * np.cos(q * 21) + 9 * np.sin(ang * 13 + 5 * q) + n - 62 * np.clip(1 - q * 1.55, 0, 1); flesh = np.dstack([fl * .30, fl * .22, fl * 1.2]); a = soft(mouth & ~tooth, 3); im = im * (1 - a) + flesh * a
im = im.clip(0, 255).astype(np.uint8)
for R, L, N, o in ((.80, .24, 26, .1), (.50, .19, 18, .35)):
    for i in range(N):
        if rng.random() < .1: continue
        t = (i + o) / N * 2 * np.pi; r = R * (1 + rng.normal(0, .03)); l = L * rng.uniform(.55, 1.5); dt = .33 * rng.uniform(.7, 1.2) * 2 * np.pi / N; c = np.array([mx, my]); e = lambda r_, t_: c + np.array([np.cos(t_) * r_ * 95, np.sin(t_) * r_ * 122])
        tri = np.array([e(r, t - dt), e(r - l, t + rng.normal(0, .13)), e(r, t + dt)]); s = .62 + .38 * R; lay = im.copy(); cv2.fillConvexPoly(lay, (tri * 8).astype(np.int32), tuple(int(v * s * rng.uniform(.93, 1.02)) for v in (105, 165, 190)), cv2.LINE_AA, 3); cv2.polylines(lay, [(tri * 8).astype(np.int32)], True, (20, 30, 70), 1, cv2.LINE_AA, 3); im = np.where((tooth & (R > .7))[..., None], im, lay)
cv2.imwrite('head_init2.png', im)
