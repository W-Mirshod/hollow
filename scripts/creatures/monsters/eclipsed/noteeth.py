# python3 noteeth.py : the picture without the teeth that lie over the cheeks (real ones are modelled), for the skin round the crater
import cv2, numpy as np
for src, out in (('design.png', 'design_nt.png'), ('cut.png', 'cut_nt.png')):
    a = cv2.imread(src, -1); b = a[..., :3].copy(); H, W = b.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]; l = cv2.cvtColor(b, cv2.COLOR_BGR2LAB).astype(int); box = ((np.abs(xx - 420) < 62) & (yy > 190) & (yy < 300)) | ((np.abs(xx - 420) < 34) & (yy >= 300) & (yy < 345)); m = box & (l[..., 2] - 128 > 14) & (l[..., 0] > 95); m = cv2.dilate(m.astype(np.uint8), np.ones((5, 5)), iterations=1); d = cv2.inpaint(b, m, 7, cv2.INPAINT_TELEA); print(src, int(m.sum())); a = a.copy(); a[..., :3] = d; cv2.imwrite(out, a)
c = cv2.imread('design_nt.png')[170:360, 350:490]; cv2.imwrite('/tmp/nt.png', cv2.resize(c, None, fx=5, fy=5, interpolation=cv2.INTER_CUBIC))
