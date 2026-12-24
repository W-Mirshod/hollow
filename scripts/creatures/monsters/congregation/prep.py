# python3 prep.py cut.png cut2.png : small repairs of the Congregation's cutout before it goes to the 3D step
import sys, numpy as np, cv2
im = cv2.imread(sys.argv[1], -1); a = im[..., 3].astype(np.float32); c = im[..., :3].astype(np.float32); h, w = a.shape
m = np.zeros((h, w), np.uint8); cv2.rectangle(m, (186, 568), (210, 600), 1, -1); a[m > 0] = np.maximum(a[m > 0], 255)          # grey muscle taken for background
sh = np.zeros((h, w), np.uint8); cv2.fillPoly(sh, [np.array([(500, 1130), (536, 1133), (542, 1144), (546, 1152), (560, 1158), (590, 1166), (622, 1178), (600, 1190), (500, 1170)])], 1); a[sh > 0] = 0   # floor shadow by the heel
in_ = a > 128; g = c.max(-1); lo = c.min(-1); yy = np.arange(h)[:, None]
box = np.zeros((h, w), bool)
for x0, y0, x1, y1 in ((552, 868, 580, 912), (640, 1030, 668, 1095), (215, 598, 262, 668), (420, 780, 470, 960), (640, 640, 652, 660), (92, 628, 126, 726)): box[y0:y1, x0:x1] = True
pale = in_ & box & (lo > 140) & (g - lo < 24)   # studio grey seen through gaps: shadow instead
pale = cv2.dilate(pale.astype(np.uint8), np.ones((3, 3))) > 0; k = cv2.GaussianBlur(pale.astype(np.float32), (0, 0), .8)[..., None]; c = c * (1 - k) + np.array([22, 20, 34.]) * k
k = np.clip((34 - cv2.GaussianBlur(g, (0, 0), 2)) / 22, 0, 1)[..., None] * (cv2.erode(in_.astype(np.uint8), np.ones((9, 9))) > 0)[..., None]; c = np.maximum(c, k * np.array([17, 14, 36.]))   # wounds and mouths: dark flesh, never a hole
print('pale', int(pale.sum()), 'dark', int((k > .3).sum())); cv2.imwrite(sys.argv[2], np.dstack([c, a]).clip(0, 255).astype(np.uint8))
