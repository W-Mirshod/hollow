# python3 prep.py design.png cut.png cut2.png : the Butcher's cutout, repaired: whole blade (made a true cleaver, twice as broad), clean soles, no hole in the hood
import sys, numpy as np, cv2
pic = cv2.imread(sys.argv[1])[..., :3].astype(np.float32); a = cv2.imread(sys.argv[2], -1)[..., 3].astype(np.float32) / 255; h, w = a.shape
def poly(pts, soft=.7): m = np.zeros((h * 4, w * 4), np.uint8); cv2.fillPoly(m, [(np.array(pts) * 4).astype(np.int32)], 255); m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; return cv2.GaussianBlur(m, (0, 0), soft) if soft else m
a = np.maximum(a, poly([(418, 170), (446, 170), (446, 206), (418, 206)], 0))
# soles: everything under them and beside them is floor
for p in ([(394, 1135), (470, 1130), (470, 1240), (225, 1240), (200, 1190), (240, 1180), (259, 1184), (260, 1202), (275, 1207), (310, 1209), (342, 1208), (358, 1200), (367, 1184), (371, 1177), (392, 1171)],
          [(560, 1150), (576, 1150), (577, 1172), (607, 1181), (614, 1192), (627, 1202), (652, 1208), (700, 1203), (729, 1198), (731, 1180), (760, 1170), (760, 1240), (560, 1240)]): a *= 1 - poly(p)
# the blade: cut by hand, stretched to a cleaver's shape and set back under the fist
B = [(186, 868), (191, 866), (236, 865), (235.8, 1010), (234.6, 1150), (229.6, 1187), (189.4, 1147), (188, 1010)]; m = poly(B, .5); a *= 1 - (np.arange(h)[:, None] > 856) * (np.arange(w)[None] < 250) * 1.0 * (np.arange(h)[:, None] < 1200) * (poly([(170, 862), (250, 858), (250, 1200), (170, 1200)], 0))
sx, sy, X0, Y0 = 2.0, .77, 211.0, 866.0; M = np.float32([[sx, 0, 213 - sx * X0], [0, sy, 855 - sy * Y0]]); bl = cv2.warpAffine(pic, M, (w, h), flags=cv2.INTER_CUBIC); bm = cv2.warpAffine(m, M, (w, h), flags=cv2.INTER_LINEAR); bl = bl + (bl - cv2.GaussianBlur(bl, (0, 0), 2)) * .6
hand = a * (np.arange(h)[:, None] < 866); under = bm * (1 - hand); c = pic * (1 - under[..., None]) + bl * under[..., None]; a = np.maximum(a, bm)
g = c.max(-1); k = np.clip((26 - cv2.GaussianBlur(g, (0, 0), 2)) / 18, 0, 1)[..., None]; c = np.maximum(c, k * np.where(np.arange(h)[:, None, None] < 600, np.array([15, 13, 34.]), np.array([22, 22, 25.])))   # no pure black: it would become a hole
cv2.imwrite(sys.argv[3], np.dstack([c, a * 255]).clip(0, 255).astype(np.uint8))
