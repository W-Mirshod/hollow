# where the head's own model goes on the body: both pictures are crops of one, and the generator centres each cutout in its square
import cv2, numpy as np, json
def frame(p):
    a = cv2.imread(p, -1)[..., 3]; ys, xs = np.where(a > 204); x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max(); return (x0 + x1) // 2, (y0 + y1) // 2, int((max(x1 - x0, y1 - y0) // 2 + 1) * 1.10)
bx, by, bh = frame('cut_body2.png'); hx, hy, hh = frame('cut_head.png'); x0, y0, s = 505, 72, 264 / 832; cut = 246   # neck height in the whole picture
o = dict(k=hh * s / bh, x=(x0 + hx * s - bx) / (2 * bh), z=-(y0 + hy * s - by) / (2 * bh), y=None, cut=-(cut - by) / (2 * bh), overlap=8 / (2 * bh), r=78 / (2 * bh)); o['axis'] = [(638 - bx) / (2 * bh), 0]
o |= dict(ysq=0, up=-.003, down=.020, tuck=[.158, .013, .07], drop=[[-.03, .03, 0, .3, -.4, -.171], [-.05, .055, -.3, -.147, .116, 1], [-.05, .055, -.3, -.130, .132, 1]], extra={'tail': 'tail.blend'})
json.dump({k: v if not isinstance(v, float) else round(v, 5) for k, v in o.items()}, open('place.json', 'w'), default=float); print(o, 'body', bx, by, bh, 'head', hx, hy, hh)
