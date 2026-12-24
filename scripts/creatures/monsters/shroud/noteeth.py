# python3 -I noteeth.py in.png out.png : the painted teeth taken out of the picture (gum instead), because real ones are set there
import sys, os, numpy as np, cv2; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from teethpos import UP, LO, full
im = cv2.imread(sys.argv[1], -1); q = im.shape[1] / 832; w = lambda x: int((262 + x * .375) * q); h = lambda y: int((14 + y * .375) * q); x0, x1, y0, y1 = w(372), w(462), h(376), h(506); c = im[y0:y1, x0:x1, :3].copy(); f = c.astype(np.float32); B, G, R = f[..., 0], f[..., 1], f[..., 2]
m = np.zeros(c.shape[:2], np.uint8)
for x, a, b, wd in UP + LO: u, v = full(x, (a + b) / 2); cv2.ellipse(m, (int((u * q - x0) * 16), int((v * q - y0) * 16)), (int((wd * .375 * .5 * q + 2.2) * 16), int((abs(a - b) * .375 * .5 * q + 2.2) * 16)), 0, 0, 360, 1, -1, shift=4)
r = cv2.inpaint(c, m, 6, cv2.INPAINT_TELEA).astype(np.float32); r = np.where(m[..., None] > 0, r * np.float32([.72, .62, .85]), r); im[y0:y1, x0:x1, :3] = r.clip(0, 255).astype(np.uint8); cv2.imwrite(sys.argv[2], im); cv2.imwrite('/tmp/shroud_c.png', cv2.resize(np.hstack([c, r.clip(0, 255).astype(np.uint8)]), None, fx=9, fy=9, interpolation=cv2.INTER_CUBIC))
