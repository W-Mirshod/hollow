# close-up of the head out of the full picture, eyes painted over and the mouth widened, as the start for a sharper drawing of it
import cv2, numpy as np
im = cv2.imread('d2.png'); x0, y0, s = 505, 72, 264; k = 832 / s
c = cv2.resize(im[y0:y0 + s, x0:x0 + s], (832, 832), interpolation=cv2.INTER_LANCZOS4)
P = lambda x, y: ((x - x0) * k, (y - y0) * k)
m = np.zeros((832, 832), np.uint8)
for x, y, rx, ry in ((602, 135, 11, 15), (673, 135, 12, 15)): q = P(x, y); cv2.ellipse(m, (int(q[0]), int(q[1])), (int(rx * k), int(ry * k)), 0, 0, 360, 255, -1)
c = cv2.inpaint(c, m, 9, cv2.INPAINT_TELEA); n = np.random.default_rng(1).normal(0, 7, (208, 208, 1)); n = cv2.resize(n, (832, 832))[..., None]; b = cv2.GaussianBlur(m, (0, 0), 6)[..., None] / 255.; c = np.clip(c + n * b, 0, 255).astype(np.uint8)
gy, gx = np.mgrid[0:832, 0:832].astype(np.float32); cx, cy = P(637, 176); d = np.hypot((gx - cx) / 1.0, (gy - cy) / 1.05); R = 62 * k; t = np.clip(d / R, 0, 1); f = np.where(d < R, .70 + .30 * t ** 2.2, 1).astype(np.float32)   # f < 1: magnify
w = cv2.remap(c, cx + (gx - cx) * f, cy + (gy - cy) * f, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); cv2.imwrite('head_init.png', w)
# the throat: dark wet flesh in rings instead of a black hole (a black hole would become a hole through the model)
w = w.astype(np.float32); mx, my = P(637, 178); q = np.hypot((gx - mx) / (118 * .98), (gy - my) / (128 * .98)); lum = w.max(-1); ang = np.arctan2(gy - my, gx - mx)
fl = 58 + 26 * np.cos(q * 16) + 14 * np.sin(ang * 9 + q * 6) - 34 * np.clip(1 - q * 1.7, 0, 1); flesh = np.dstack([fl * .30, fl * .22, fl * 1.25]); a = np.clip((70 - lum) / 45, 0, 1) * np.clip((1.02 - q) / .12, 0, 1); a = cv2.GaussianBlur(a, (0, 0), 2)[..., None]
w = w * (1 - a) + (flesh * .85 + w * .35) * a; cv2.imwrite('head_init.png', w.clip(0, 255).astype(np.uint8))
