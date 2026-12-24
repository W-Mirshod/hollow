# python3 -I withhair.py design_mine.png nh1.png out.png : the final body with the long hair of the design laid back over it (the picture the finished monster is judged against)
import sys, numpy as np, cv2
a = cv2.imread(sys.argv[1]).astype(np.float32); b = cv2.imread(sys.argv[2]).astype(np.float32); h, w = a.shape[:2]; q = w / 832; L = cv2.cvtColor((a / 255).astype(np.float32), cv2.COLOR_BGR2LAB)[..., 0]
P = np.zeros((h, w), np.uint8)
for pts in ([(318, 170), (390, 170), (388, 224), (386, 250), (376, 300), (378, 345), (358, 400), (346, 470), (316, 470), (322, 380), (326, 300), (326, 246), (316, 240)], [(452, 170), (520, 170), (536, 250), (532, 262), (500, 252), (497, 296), (470, 296), (456, 230)], [(503, 340), (513, 340), (519, 412), (503, 412)]): cv2.fillPoly(P, [np.int32([(x * q, y * q) for x, y in pts])], 1)
m = np.clip((52 - L) / 14, 0, 1) * cv2.GaussianBlur(P.astype(np.float32), (0, 0), 2 * q); m = cv2.GaussianBlur(m, (0, 0), .7)[..., None]; cv2.imwrite(sys.argv[3], (b * (1 - m) + a * m).clip(0, 255).astype(np.uint8))
