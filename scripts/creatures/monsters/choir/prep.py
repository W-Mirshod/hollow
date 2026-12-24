# the small test drawing, enlarged, its see-through wings turned into opaque dead skin: the start for the sharp final drawing
import cv2, numpy as np
im = cv2.imread('s3a.png'); W, H = 1248, 1040; s = W / 768; im = cv2.resize(im, (W, H), interpolation=cv2.INTER_LANCZOS4).astype(np.float32); rng = np.random.default_rng(2)
polys = [[(16,40),(62,41),(105,60),(175,115),(230,160),(292,206),(288,240),(230,225),(170,202),(110,168),(50,112),(22,72)], [(55,228),(100,217),(180,226),(288,250),(288,298),(230,308),(160,299),(100,272)],
         [(752,40),(706,41),(663,60),(593,115),(538,160),(488,206),(480,246),(540,234),(600,207),(660,168),(715,118),(745,77)], [(713,237),(680,224),(600,228),(488,250),(500,298),(545,309),(610,297),(670,270)]]
m = np.zeros((H, W), np.uint8); [cv2.fillPoly(m, [(np.array(p) * s).astype(np.int32)], 255) for p in polys]
bg = cv2.GaussianBlur(im, (0, 0), 1); sat = bg.max(-1) - bg.min(-1); see = np.clip((62 - sat) / 40, 0, 1) * np.clip((bg.mean(-1) - 95) / 50, 0, 1) * (cv2.GaussianBlur(m, (0, 0), 3) / 255.)
n = lambda k, a: cv2.resize(rng.normal(0, 1, (H // k, W // k)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * a
lum = 92 + n(40, 16) + n(12, 9) + n(4, 5); skin = np.dstack([lum * .72, lum * .78, lum * 1.12]); a = np.clip(see * 1.35, 0, .93)[..., None]; out = im * (1 - a) + skin * a
# no drips under the chin (they would become loose threads)
grey = im[int(520 * s):int(560 * s), int(340 * s):int(430 * s)].mean((0, 1)); d = np.zeros((H, W), np.float32); cv2.rectangle(d, (int(374 * s), int(432 * s)), (int(412 * s), int(528 * s)), 1, -1); d = cv2.GaussianBlur(d, (0, 0), 4)[..., None]; row = cv2.GaussianBlur(np.stack([im[:, int(355 * s)], np.broadcast_to(grey, (H, 3))], 1), (0, 0), 1).mean(1)[:, None] * 0 + grey; out = out * (1 - d) + row * d
gy, gx = np.mgrid[0:H, 0:W].astype(np.float32); q = np.hypot((gx - 647) / 40, (gy - 482) / 98); dk = np.clip((60 - out.max(-1)) / 35, 0, 1) * np.clip((1 - q) / .15, 0, 1); dk = cv2.GaussianBlur(dk, (0, 0), 2)[..., None]; fl = 62 + n(8, 9) + 20 * np.cos(q * 14) - 26 * np.clip(1 - q * 1.6, 0, 1); out = out * (1 - dk) + np.dstack([fl * .3, fl * .22, fl * 1.2]) * dk
cv2.imwrite('init4.png', out.clip(0, 255).astype(np.uint8))
