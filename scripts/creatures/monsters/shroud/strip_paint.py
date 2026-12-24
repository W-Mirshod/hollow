# python3 strip_paint.py outprefix design.png : the painted strip under the baked patches (2048 x 288): 8 hair clumps, 2 teeth, gum, throat, tongue, 2 eyes.
# Writes <prefix>_col.png, _nrm.png, _rough.png. TILES (x0, y0, x1, y1 in strip pixels, y down) is what parts.py reads its coordinates from.
import sys, numpy as np
SW, SH = 2048, 288
TILES = {f'hair{i}': (4 + i * 150, 0, 4 + i * 150 + 142, 288) for i in range(8)} | {'tooth0': (1212, 0, 1312, 140), 'tooth1': (1320, 0, 1420, 140), 'gum': (1212, 150, 1420, 288), 'throat': (1430, 0, 1570, 288), 'tongue': (1580, 0, 1720, 140), 'flesh': (1580, 150, 1720, 288),
         'eye_l': (1732, 0, 1884, 140), 'eye_r': (1892, 0, 2044, 140), 'rag0': (1732, 150, 2044, 216), 'rag1': (1732, 222, 2044, 288)}
if __name__ == '__main__':
    import cv2
    rng = np.random.default_rng(7); col = np.zeros((SH, SW, 3), np.float32); hgt = np.zeros((SH, SW), np.float32); rgh = np.full((SH, SW), .55, np.float32)
    def fbm(h, w, s, o=4):
        r = np.zeros((h, w), np.float32); a = 1; t = 0
        for i in range(o):
            n = rng.random((max(2, int(h / s * 2 ** i) + 2), max(2, int(w / s * 2 ** i) + 2))).astype(np.float32); r += a * cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC); t += a; a *= .55
        return r / t
    def put(name, c, h=None, r=None):
        x0, y0, x1, y1 = TILES[name]; col[y0:y1, x0:x1] = c
        if h is not None: hgt[y0:y1, x0:x1] = h
        if r is not None: rgh[y0:y1, x0:x1] = r
    for k in range(8):   # wet clumped hair: many fine strands side by side, a few pale and dry, darker towards the clump's edges
        x0, y0, x1, y1 = TILES[f'hair{k}']; w, h = x1 - x0, y1 - y0; v = np.linspace(0, 1, h)[:, None]; u = np.linspace(-1, 1, w)[None]; H = np.zeros((h, w), np.float32); T = np.zeros((h, w), np.float32)
        xs = np.arange(w)[None] * 1.0
        for _ in range(95):
            c = rng.uniform(-4, w + 4); wob = rng.uniform(0, 5) * np.sin(v * rng.uniform(1, 7) + rng.uniform(0, 7)) + rng.uniform(-9, 9) * (v - .5); s = rng.uniform(.7, 1.9); a = rng.uniform(.25, 1) ** 1.6; g = np.exp(-((xs - c - wob) / s) ** 2)
            H = np.maximum(H, g * a); T = np.maximum(T, g * a * (rng.random() < .16))
        lum = .0055 + .026 * H ** 1.8 + .085 * T ** 1.5; lum *= (1 - .6 * u ** 2) * (.6 + .8 * fbm(h, w, 60)) * (.85 + .3 * v); put(f'hair{k}', np.stack([lum * 1.0, lum * .95, lum * .97], -1), H * 4.0, .88 - .30 * T - .10 * H)
    for k in range(2):   # a tooth, root at the top: gum-stained, then worn ivory with cracks, a grey tip
        x0, y0, x1, y1 = TILES[f'tooth{k}']; w, h = x1 - x0, y1 - y0; v = np.linspace(0, 1, h)[:, None]; n = fbm(h, w, 40); st = fbm(h, w, 9, 2) * .5 + cv2.resize(rng.random((3, 26)).astype(np.float32), (w, h)) * .5
        iv = np.array([.74, .61, .38]) * (.62 + .55 * n[..., None]) * (.75 + .4 * st[..., None]); stain = np.array([.13, .028, .020]); m = np.clip(.95 - v * 4.2 + (n - .5) * 1.1, 0, 1)[..., None]; c = iv * (1 - m) + stain * m; c *= (.80 + .3 * v)[..., None]
        for _ in range(3): x = rng.integers(10, w - 10); cv2.polylines(c.view(), [], False, 0) if False else None; pts = np.stack([x + np.cumsum(rng.normal(0, 1.6, 12)), np.linspace(h * .3, h, 12)], 1).astype(np.int32); cc = np.ascontiguousarray(c.astype(np.float32)); cv2.polylines(cc, [pts], False, (.10, .06, .03), 1, cv2.LINE_AA); c = cc
        put(f'tooth{k}', c, st * 1.2, .40)
    def flesh(name, a, b, s, h=2.5, r=.38):
        x0, y0, x1, y1 = TILES[name]; w, hh = x1 - x0, y1 - y0; n = np.clip(fbm(hh, w, s) * 1.9 - .45, 0, 1)[..., None]; put(name, np.array(a) * n + np.array(b) * (1 - n), n[..., 0] * h, r); return n
    flesh('gum', (.20, .030, .028), (.055, .006, .008), 34); flesh('flesh', (.15, .022, .022), (.03, .004, .006), 40); n = flesh('tongue', (.17, .028, .030), (.06, .008, .010), 14, 4)
    x0, y0, x1, y1 = TILES['tongue']; u = np.linspace(-1, 1, x1 - x0)[None, :, None]; col[y0:y1, x0:x1] *= 1 - .6 * np.exp(-(u / .10) ** 2)
    n = flesh('throat', (.17, .020, .020), (.05, .005, .007), 44, 3); x0, y0, x1, y1 = TILES['throat']; v = np.linspace(0, 1, y1 - y0)[:, None, None]; col[y0:y1, x0:x1] *= np.clip(1.05 - v * 1.6, .035, 1) ** 1.6
    pic = (cv2.imread(sys.argv[2])[..., ::-1] / 255.).astype(np.float32); pic = np.where(pic < .04045, pic / 12.92, ((pic + .055) / 1.055) ** 2.4).astype(np.float32)   # torn linen: two bands lifted straight off the design picture, along the tile
    BAND = [([(110, 740), (285, 808), (440, 925), (590, 1062), (680, 1180)], 43), ([(45, 395), (250, 292), (450, 172), (640, 62)], 36)]
    for k, (ln, hw) in enumerate(BAND):
        x0, y0, x1, y1 = TILES[f'rag{k}']; w, h = x1 - x0, y1 - y0; ln = np.array(ln, float) / 1.909 + (620, 1000); d = np.r_[0, np.cumsum(np.hypot(*np.diff(ln, axis=0).T))]; q = np.linspace(0, d[-1], w); cx, cy = np.interp(q, d, ln[:, 0]), np.interp(q, d, ln[:, 1]); g = cv2.GaussianBlur(np.stack([np.gradient(cx), np.gradient(cy)], 0), (0, 0), 12); g /= np.hypot(*g); o = np.linspace(-1, 1, h)[:, None] * hw / 1.909 * .9
        c = cv2.remap(pic, (cx[None] - g[1][None] * o).astype(np.float32), (cy[None] + g[0][None] * o).astype(np.float32), cv2.INTER_CUBIC).clip(0, 1); l = c.mean(2); gx, gy = np.meshgrid(np.arange(w), np.arange(h)); wv = np.sin(gx * 2.3) * .5 + np.sin(gy * 2.1) * .5 + rng.normal(0, .5, (h, w)); fray = np.clip(1.15 - np.abs(np.linspace(-1, 1, h))[:, None] ** 6 * .8, 0, 1); sg = np.sqrt(l)
        soil = (1 - .55 * np.linspace(0, 1, w)[None] ** 1.4) * (.72 + .5 * fbm(h, w, 40)); put(f'rag{k}', c * (1 + .13 * wv[..., None]) * (fray * soil)[..., None], cv2.GaussianBlur(sg, (0, 0), 1) * 14 + wv * .35, .8)
    for k, s in enumerate('lr'):
        x0, y0, x1, y1 = TILES['eye_' + s]; w, h = x1 - x0, y1 - y0; gy, gx = np.mgrid[0:h, 0:w]; r = np.hypot((gx - w / 2) / (h / 2), (gy - h / 2) / (h / 2)); ang = np.arctan2(gy - h / 2, gx - w / 2); n = fbm(h, w, 26)
        white = np.array([.30, .27, .22]) * (.7 + .6 * n[..., None]); vein = np.clip(np.sin(ang * 9 + 5 * n) - .82, 0, 1)[..., None] * 3 * np.clip(r - .35, 0, 1)[..., None]; c = white * (1 - vein) + np.array([.20, .03, .02]) * vein
        ir = np.array([.52, .52, .46]) * (.8 + .35 * np.sin(ang * 34 + 6 * n)[..., None] * .4); m = np.clip((.40 - r) / .04, 0, 1)[..., None]; c = c * (1 - m) + ir * m; c *= 1 - .8 * np.exp(-((r - .40) / .035) ** 2)[..., None]; p = np.clip((.085 - r) / .03, 0, 1)[..., None]; c = c * (1 - p) + .01 * p
        c *= np.clip(1.55 - r * 1.25, .05, 1)[..., None]; put('eye_' + s, c, None, .15)
    srgb = np.where(col < .0031308, col * 12.92, 1.055 * np.clip(col, 1e-6, 1) ** (1 / 2.4) - .055); cv2.imwrite(sys.argv[1] + '_col.png', (srgb[..., ::-1] * 255).clip(0, 255).astype(np.uint8)); hb = cv2.GaussianBlur(hgt, (0, 0), .8)
    gx, gy = cv2.Sobel(hb, cv2.CV_32F, 1, 0, scale=.125), cv2.Sobel(hb, cv2.CV_32F, 0, 1, scale=.125); nx, ny, nz = -gx * 1.3, gy * 1.3, np.ones_like(gx); l = np.sqrt(nx ** 2 + ny ** 2 + 1); N = np.stack([nx / l, ny / l, nz / l], -1) * .5 + .5
    cv2.imwrite(sys.argv[1] + '_nrm.png', (N[..., ::-1] * 255).astype(np.uint8)); cv2.imwrite(sys.argv[1] + '_rough.png', (rgh * 255).astype(np.uint8))
