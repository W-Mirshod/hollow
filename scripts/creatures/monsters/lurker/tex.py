# python3 tex.py prefix cfg.json : last touch on the baked pictures <prefix>_col/_nrm/_rough.png -> <prefix>_col2/_rough2/_nrm2.png
# cfg: eyes [[x,y,z],[x,y,z]] r_eye, mouth [cx,cz,rx,rz,ymax] (metres), gain
import sys, json, cv2, numpy as np
p, c = sys.argv[1], json.load(open(sys.argv[2])); col = cv2.imread(p + '_col.png').astype(np.float32); T = col.shape[0]; rg = cv2.imread(p + '_rough.png')[..., 0].astype(np.float32) / 255; ao = cv2.resize(cv2.imread(p + '_ao.png', 0).astype(np.float32) / 255, (T, T), interpolation=cv2.INTER_CUBIC).clip(0, 1)
d = np.load(p + '_uv.npz'); P = np.zeros((T, T, 3), np.float32); M = np.zeros((T, T), np.uint8); Nn = np.zeros((T, T, 3), np.float32)
for q, v, n in zip(d['uv'], d['p'], d['n']):   # position and normal of every texel
    a = np.stack([q[:, 0] * T - .5, (1 - q[:, 1]) * T - .5], 1); lo = np.maximum(np.floor(a.min(0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(a.max(0)).astype(int) + 2, T); den = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
    if abs(den) < 1e-9 or (hi <= lo).any(): continue
    y, x = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; w0 = ((a[1, 1] - a[2, 1]) * (x - a[2, 0]) + (a[2, 0] - a[1, 0]) * (y - a[2, 1])) / den; w1 = ((a[2, 1] - a[0, 1]) * (x - a[2, 0]) + (a[0, 0] - a[2, 0]) * (y - a[2, 1])) / den; w2 = 1 - w0 - w1; k = (w0 > -.6 / max(1, 1)) & (w1 > -.6) & (w2 > -.6) & (np.minimum(np.minimum(w0, w1), w2) > -.35); inn = (w0 >= 0) & (w1 >= 0) & (w2 >= 0); m = M[lo[1]:hi[1], lo[0]:hi[0]]; k &= inn | (m == 0)
    P[lo[1]:hi[1], lo[0]:hi[0]][k] = (w0[..., None] * v[0] + w1[..., None] * v[1] + w2[..., None] * v[2])[k]; Nn[lo[1]:hi[1], lo[0]:hi[0]][k] = (w0[..., None] * n[0] + w1[..., None] * n[1] + w2[..., None] * n[2])[k]; m[inn] = 2; m[k & ~inn] = 1
ok = M > 0; ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True) + 1e-9; nz = lambda a, b_: ss(a, *b_)
if c.get('war'):   # the skin round the wound is painted again straight from the picture: pressing the lips back had folded lumps into it
    x = json.load(open(c['xf'])); war = cv2.imread(c['war']); K = war.shape[0] / 2048; F0 = 1024 / np.tan(np.radians(15)); g = np.stack([P[..., 0] / x['k'] + x['cx'], P[..., 1] / x['k'], P[..., 2] / x['k'] + x['lo']], -1); dd = g[..., 1] + 1.8660254
    pu = ((F0 * g[..., 0] / dd + 1024) * K - .5).astype(np.float32); pv = ((-F0 * g[..., 2] / dd + 1024) * K - .5).astype(np.float32); smp = cv2.remap(war, pu, pv, cv2.INTER_AREA if 0 else cv2.INTER_LINEAR).astype(np.float32)
    cx, cz, rx, rz, ym = c['mouth']; e = np.sqrt(((P[..., 0] - cx) / rx) ** 2 + ((P[..., 2] - cz) / rz) ** 2); wr = ok * ss(e, .96, 1.04) * (1 - ss(e, 1.7, 2.1)) * ss(-Nn[..., 1], .0, .25) * (P[..., 1] < ym); col = col * (1 - wr[..., None]) + smp * wr[..., None]
for (sx, sy, sz, sr) in c.get('spots', []):   # stray dark bits of glass and cable left on the skin: filled from the clean skin round them
    ds = np.linalg.norm(P - np.array([sx, sy, sz], np.float32), axis=-1); ds[~ok] = 9; zone = ds < sr * 2.2; lm = cv2.cvtColor((col / 255).astype(np.float32), cv2.COLOR_BGR2LAB)[..., 0]; md = float(np.median(lm[zone])); bad = cv2.dilate(((ds < sr) & (lm < md - 7)).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; keep = (zone & ~bad & (lm > md - 7)).astype(np.float32); fl = cv2.GaussianBlur(col * keep[..., None], (0, 0), 9) / (cv2.GaussianBlur(keep, (0, 0), 9)[..., None] + 1e-5); mean = col[keep > 0].mean(0); kk = (cv2.GaussianBlur(keep, (0, 0), 9) > .02)[..., None]; fl = np.where(kk, fl, mean); sm = cv2.GaussianBlur((bad & (ds < sr * 1.5)).astype(np.float32), (0, 0), 1.6)[..., None]; col = col * (1 - sm) + fl * sm; print('spot', sz, 'median', round(md), 'texels', int(bad.sum()))
if c.get('back', 0):   # the sides and the back, which no picture shows, take the front's colours height by height, then blotches, veins and dirt of their own
    from scipy.ndimage import map_coordinates
    lab = cv2.cvtColor((col / 255).astype(np.float32), cv2.COLOR_BGR2LAB); fw = ss(-Nn[..., 1], .05, .45); z = P[..., 2]; zz = np.linspace(0, 2.25, 40); q = np.random.default_rng(4); G = [q.normal(size=(48, 48, 48)).astype(np.float32) for _ in range(4)]
    def noise(i, s_): return map_coordinates(G[i], [(P[ok][:, a] / s_ + 24) % 47 for a in (0, 1, 2)], order=1)
    o, f_ = fw[ok], z[ok]; bk = 1 - o; lb_ = lab[ok]
    for ch in range(3):
        mf = np.array([np.average(lb_[:, ch], weights=o * np.exp(-((f_ - h) / .07) ** 2) + 1e-9) for h in zz]); mb = np.array([np.average(lb_[:, ch], weights=bk * np.exp(-((f_ - h) / .07) ** 2) + 1e-9) for h in zz]); lb_[:, ch] += np.interp(f_, zz, mf - mb) * bk * c['back']
    n1 = noise(0, .055) * .6 + noise(1, .022) * .45 + noise(2, .009) * .3; vein = np.clip(1 - np.abs(noise(3, .045) + .35 * noise(1, .02)) / .10, 0, 1) * ss(noise(2, .13), -.2, .5)
    lb_[:, 0] += bk * (-7.5 * np.clip(n1, -.5, 1.4) - 6 * vein); lb_[:, 1] += bk * (3.0 * np.clip(n1, 0, 1.5) - 1.0 * vein); lb_[:, 2] += bk * (-1.5 * np.clip(n1, 0, 1.5) - 5 * vein); lab[ok] = lb_; col = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255)
if c.get('knot'):   # skin gathered in pleats towards the tie
    kx, ky = c['knot'][:2]; r_ = np.hypot(P[..., 0] - kx, P[..., 1] - ky); an = np.arctan2(P[..., 1] - ky, P[..., 0] - kx); f_ = ok * ss(P[..., 2], 2.09, 2.14) * (1 - ss(r_, .05, .115)); g_ = np.abs(np.sin(5.5 * an + 14 * r_ + .8 * np.sin(3 * an))) ** .45; col = col * (1 - f_ * .62 * (1 - g_))[..., None]; col = col * (1 - .75 * ok * (P[..., 2] > 2.1) * (1 - ss(r_, .008, .022)))[..., None]
lab = cv2.cvtColor((col / 255).astype(np.float32), cv2.COLOR_BGR2LAB); L = lab[..., 0]; w1 = ok.astype(np.float32); gb = lambda a, s: cv2.GaussianBlur(a * w1, (0, 0), s) / (cv2.GaussianBlur(w1, (0, 0), s) + 1e-4)
lo = gb(L, T / 90); big = gb(L, T / 28); med = float(np.median(L[ok])); L = lo + (L - lo) * c.get('crisp', 1.15) - (big - med) * c.get('even', .35)   # paler, fewer large dark patches
L = L * (1 - c.get('ao', .55) * (1 - ao) ** 1.2); L = 100 * (L.clip(0, 100) / 100) ** c.get('gamma', 1.0) * c.get('gain', 1.0); lab[..., 0] = L.clip(0, 98)
col = (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255).clip(0, 255)
R = np.clip(c.get('skin', .93) + .5 * (rg - np.median(rg[ok])), .72, 1.)   # dry dead skin; the game halves it
if 'mouth' in c:
    cx, cz, rx, rz, ym = c['mouth']; e = np.sqrt(((P[..., 0] - cx) / rx) ** 2 + ((P[..., 2] - cz) / rz) ** 2); m = ok * (1 - ss(e, .95, 1.12)) * (P[..., 1] < ym); red = np.clip((lab[..., 1] - 6) / 14, 0, 1) * ok * (1 - ss(e, 1.2, 1.5)) * (P[..., 1] < ym); wet = np.maximum(m, red); q_ = cv2.cvtColor((col / 255).astype(np.float32), cv2.COLOR_BGR2LAB); k_ = wet * np.clip((q_[..., 1] - 4) / 8, 0, 1) * c.get('raw', .5); q_[..., 1] *= 1 + k_; q_[..., 2] *= 1 + .5 * k_; col = (cv2.cvtColor(q_, cv2.COLOR_LAB2BGR) * 255).clip(0, 255); R = R * (1 - wet) + c.get('wet', .34) * wet
    deep = m * ss(-lab[..., 0], -34, -14); col *= 1 - .45 * deep[..., None]
    if c.get('teeth'): t = m * ss(lab[..., 0], 52, 70); col = col * (1 + c['teeth'] * t[..., None])
for i, e in enumerate(c.get('eyes', [])):
    r = np.linalg.norm((P - np.array(e, np.float32)) * np.array([1, .6, 1.25], np.float32), axis=-1); r[~ok] = 9; s = c.get('r_eye', .011); so = 1 - ss(r, s * 1.1, s * 3.0); col *= 1 - c.get('socket', .6) * so[..., None]; b = 1 - ss(r, s * .85, s * 1.15); col = col * (1 - b[..., None]) + np.array([7, 6, 8]) * b[..., None]; R = R * (1 - b) + .16 * b
z = (~ok).astype(np.uint8); _, lb = cv2.distanceTransformWithLabels(z, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yy, xx = np.where(ok); ix = np.zeros(lb.max() + 1, np.int64); ix[lb[yy, xx]] = yy * T + xx
fill = lambda a: np.where(ok[..., None] if a.ndim == 3 else ok, a, a.reshape(T * T, -1)[ix[lb]].reshape(a.shape))
col, R = fill(col), fill(R); nr = cv2.imread(p + '_nrm.png'); q = T / 2048
for e in c.get('eyes', []): r = np.linalg.norm((P - np.array(e, np.float32)) * np.array([1, .6, 1.25], np.float32), axis=-1); nr[ok & (r < c.get('r_eye', .011) * 1.25)] = (255, 128, 128)
for sx, sy, sz, sr in c.get('spots', []): ds = np.linalg.norm(P - np.array([sx, sy, sz], np.float32), axis=-1); k_ = (ok * (1 - ss(ds, sr * .9, sr * 1.5)))[..., None] * .85; nr = (nr * (1 - k_) + np.array([255, 128, 128]) * k_).astype(np.uint8)
# a free corner of the atlas is painted with the teeth's own colours: four tooth strips and two of glass, root (top) to tip (bottom)
w_, h_ = int(6 * 18 * q) + 2, int(64 * q); I = cv2.integral((M > 0).astype(np.uint8)); mg = int(5 * q) + 1; A = I[h_ + 2 * mg:, w_ + 2 * mg:] - I[:-h_ - 2 * mg, w_ + 2 * mg:] - I[h_ + 2 * mg:, :-w_ - 2 * mg] + I[:-h_ - 2 * mg, :-w_ - 2 * mg]; y0, x0 = np.unravel_index(A.argmin(), A.shape); print('strip at', x0 + mg, y0 + mg, 'covers', int(A.min()), 'used texels'); y0 += mg; x0 += mg
g = np.random.default_rng(3); v = np.linspace(0, 1, h_); sw = w_ / 6; strips = [((.13, .10, .27), (.38, .50, .58), (.60, .72, .77)), ((.10, .08, .22), (.27, .39, .48), (.48, .62, .69)), ((.12, .08, .28), (.44, .56, .63), (.66, .77, .80)), ((.08, .09, .19), (.18, .28, .37), (.36, .49, .57)), ((.14, .09, .22), (.50, .52, .48), (.78, .82, .80)), ((.18, .20, .24), (.60, .64, .60), (.88, .90, .88))]
for n, (a_, b_, c_) in enumerate(strips):
    r = np.array([np.interp(v, (0, .16, .45, 1), (a_[k], a_[k] * .6 + b_[k] * .4, b_[k], c_[k])) for k in range(3)]).T[:, None] * 255; xa, xb = int(x0 + n * sw), int(x0 + (n + 1) * sw); u = np.arange(xb - xa); fib = cv2.GaussianBlur(g.normal(0, 1, (h_, xb - xa)).astype(np.float32), (0, 0), sigmaX=1.2 * q + .3, sigmaY=9 * q + 1); fib /= fib.std() + 1e-6; col[y0:y0 + h_, xa:xb] = (r * (1 + .10 * fib[..., None] * (n < 4))).clip(0, 255)
R[y0:y0 + h_, x0:x0 + w_] = .42; R[y0:y0 + h_, int(x0 + 4 * sw):x0 + w_] = .12; nr[y0 - mg:y0 + h_ + mg, x0 - mg:x0 + w_ + mg] = (255, 128, 128); cv2.imwrite(p + '_nrm2.png', nr)
json.dump(dict(x=[(x0 + (n + .5) * sw) / T for n in range(6)], hw=sw * .28 / T, y0=1 - (y0 + 2 * q) / T, y1=1 - (y0 + h_ - 2 * q) / T), open(p + '_strip.json', 'w'))
cv2.imwrite(p + '_col2.png', col.clip(0, 255).astype(np.uint8)); cv2.imwrite(p + '_rough2.png', (R.clip(0, 1) * 255).astype(np.uint8)); np.save(p + '_pos.npy', P.astype(np.float16)); print('texels', ok.mean(), 'L median', float(np.median(lab[..., 0][ok])))
