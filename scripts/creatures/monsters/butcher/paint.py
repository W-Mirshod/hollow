# python3 -I paint.py full.glb cut2.png maps outdir : the Butcher's texture after the picture is on it. The bare back gets the skin of his belly instead of the
# generator's grain, a badly sewn autopsy cut and lashes; blood runs from the mouth, over the leather and up both arms. Also paints the cleaver (blade.png).
import sys, json, struct, io, numpy as np, cv2
from PIL import Image
src, cut, maps, out = sys.argv[1:]; b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20 : 20 + n]); B0 = 28 + n
def image(tex): v = j['bufferViews'][j['images'][j['textures'][tex]['source']]['bufferView']]; o = B0 + v.get('byteOffset', 0); return np.asarray(Image.open(io.BytesIO(b[o : o + v['byteLength']])).convert('RGB'))
M = j['materials'][0]['pbrMetallicRoughness']; col = image(M['baseColorTexture']['index']).astype(np.float32) / 255; orm = image(M['metallicRoughnessTexture']['index']).copy(); T = len(col)
P = np.load(maps + '/POSITION.npy', mmap_mode='r'); N = np.load(maps + '/NORMAL.npy', mmap_mode='r'); X, Y, Z = (np.asarray(P[..., i], np.float32) for i in range(3)); ny = np.asarray(N[..., 1], np.float32) * 2 - 1; on = np.abs(X) + np.abs(Y) + np.abs(Z) > 1e-6   # normals are stored as 0..1
if len(X) != T: raise SystemExit('maps and texture differ')
rng = np.random.default_rng(7); LAT = rng.random((48, 48, 48)).astype(np.float32)
st = lambda x, a, c: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))
def noise(s, o=0, mask=None):   # value noise in the body's own space, s = [cells a unit] on x, y, z
    m = on if mask is None else mask; s = np.broadcast_to(np.asarray(s, np.float32), 3); R = (X[m] * .8 + Z[m] * .6, Y[m] * .8 + X[m] * .36 - Z[m] * .48, Z[m] * .64 - X[m] * .48 + Y[m] * .6) if s[0] == s[2] else (X[m], Y[m], Z[m])   # turned, so that the lattice does not show
    q = [(A * k + 7.3 * (o + 1) * (i + 1)) for i, (A, k) in enumerate(zip(R, s))]; f = [np.floor(x) for x in q]; t = [x - g for x, g in zip(q, f)]; t = [x * x * (3 - 2 * x) for x in t]; g = [x.astype(np.int32) for x in f]; r = 0
    for a in range(8): i = [(g[k] + (a >> k & 1)) % 48 for k in range(3)]; w = np.prod([t[k] if a >> k & 1 else 1 - t[k] for k in range(3)], 0); r = r + w * LAT[i[0], i[1], i[2]]
    z = np.zeros(X.shape, np.float32); z[m] = r; return z
def low(c, m, r): w = cv2.blur(m.astype(np.float32), (r, r)); return cv2.blur(c * m[..., None], (r, r)) / np.maximum(w, 1e-3)[..., None]
lum = col.mean(-1); red = col[..., 0] - col[..., 1:].mean(-1)
# --- the back: belly skin, laid on from behind
back = on & (ny > -.05) & (Y > .015) & (Z > .04) & (Z < .32); skin = st(ny, .05, .35) * st(-np.abs(X), -.175, -.160) * st(Z, .052, .066) * st(-Z, -.265, -.235) * (1 - st(cv2.blur(red, (9, 9)), .09, .15)) * st(cv2.blur(lum, (9, 9)), .16, .24) * back
pic = np.asarray(Image.open(cut).convert('RGB'), np.float32)[506:640, 392:598] / 255; det = pic / cv2.GaussianBlur(pic, (0, 0), 16, borderType=cv2.BORDER_REFLECT); det = np.concatenate([det, det[::-1]]); det = np.concatenate([det, det[:, ::-1]], 1)   # mirrored: tiles without a seam
def lay(k, ang, ox, oz): c, s = np.cos(ang), np.sin(ang); u, v = (X * c + Z * s + ox) / (.00079 * k), (-X * s + Z * c + oz) / (.00079 * k); h, w = det.shape[:2]; return cv2.remap(det, np.mod(u, w - 1).astype(np.float32), np.mod(v, h - 1).astype(np.float32), cv2.INTER_LINEAR)
w1 = st(noise(9, 1), .40, .60)[..., None]; D = lay(1.0, .5, 0, 0) * w1 + lay(1.35, -.9, .3, .2) * (1 - w1); D = np.clip(D, .66, 1.3); base = np.minimum(low(col, on & (skin > .02), 41), .62); blot = noise(16, 2); new = base * (.62 + .38 * D) * D * 1.04; new *= 1 + .16 * (blot - .5)[..., None] * np.array([.6, 1.2, 1.0], np.float32); col = col * (1 - skin[..., None]) + new * skin[..., None]
def gash(pts, width, stitch=None, deep=1.0, on_back=True):   # a cut drawn on the back plane through (x, z) points
    global col
    pts = np.array(pts, np.float32); seg = np.concatenate([pts[:-1], pts[1:]], 1); d = np.full(X.shape, 9, np.float32); s = np.zeros(X.shape, np.float32); sd = np.zeros(X.shape, np.float32); L = 0; wob = (noise(60, 3) - .5) * .008; m = back & (ny > .1) if on_back else on & (Y < -.02) & (ny < -.1) & (Z > .0) & (Z < .3)
    x, z = X[m] + wob[m], Z[m]; dd, ss, sg = d[m], s[m], sd[m]
    for ax, az, bx, bz in seg: ex, ez = bx - ax, bz - az; l = np.hypot(ex, ez); t = np.clip(((x - ax) * ex + (z - az) * ez) / l**2, 0, 1); q = np.hypot(x - ax - t * ex, z - az - t * ez); c = q < dd; dd[c] = q[c]; ss[c] = (L + t * l)[c]; sg[c] = np.sign((x - ax) * ez - (z - az) * ex)[c]; L += l
    taper = np.clip(np.minimum(ss, L - ss) / (.12 * L), .15, 1) ** .6; w = width * taper; a = 1 - st(dd, w * .5, w); halo = 1 - st(dd, w, w * 5); lip = np.exp(-(((dd - w * 1.5) / (w * .55)) ** 2)); c = col[m]; c = c * (1 - halo[:, None] * np.array([.24, .46, .42], np.float32) * deep); c = c * (1 + lip[:, None] * .28); c = c * (1 - a[:, None]) + np.array([.12, .014, .016], np.float32) * a[:, None]
    if stitch: k = np.abs(np.mod(ss + sg * dd * .25, stitch) - stitch / 2); th = (1 - st(k, .0011, .0019)) * (1 - st(dd, w * 2.6, w * 3.0)) * (np.minimum(ss, L - ss) > .01); hole = (1 - st(np.hypot(k, dd - w * 2.7), .0018, .0032)); c = c * (1 - th[:, None] * .93) + np.array([.02, .017, .016], np.float32) * th[:, None] * .93; c = c * (1 - hole[:, None] * .7) + np.array([.16, .02, .02], np.float32) * hole[:, None] * .7
    col[m] = c
gash([(.012, .235), (.004, .19), (.010, .14), (-.002, .10), (.004, .066)], .0042, .0135); gash([(-.115, .205), (-.082, .165), (-.045, .142)], .0034, .012); gash([(.150, .150), (.105, .128), (.060, .118), (.036, .122)], .0030, None, 1.3); gash([(.140, .125), (.100, .104), (.050, .092)], .0026, None, 1.3); gash([(-.140, .118), (-.100, .100), (-.050, .098)], .0028, None, 1.3)
gash([(-.115, .205), (-.095, .178), (-.072, .160)], .0032, .012, 1, False)   # and one on the chest
# --- blood
fine, mid, big = noise(150, 4), noise(52, 5), noise(18, 6); drip = noise((95, 95, 9), 7) * .62 + noise((210, 210, 16), 8) * .38; spat = noise(170, 9) * .5 + noise(260, 10) * .28 + mid * .22
front = st(-ny, -.35, .1); arm = st(np.abs(X), .165, .19) * st(-Z, -.10, .13); hand = st(np.abs(X), .17, .19) * st(-Z, .02, .10)
k_arm = arm * st(big * .45 + mid * .35 + fine * .2 + .30 * hand + .10 * (X < 0), .50, .64); torso = (np.abs(X) < .165)
mouth = st(-np.abs(X), -.085, -.03) * st(-Z, -.285, -.268) * st(Z, .02, .23) * front * (Y < .02); k_mouth = mouth * st(drip + .16 * st(Z, .12, .26), .52, .64); belly = torso * front * st(Z, -.01, .0) * st(-Z, -.22, -.10) * st(spat, .70, .75) * .9
leather = torso * st(-Z, .0, .03) * st(Z, -.235, -.215); k_lea = leather * np.maximum(st(drip * .8 + big * .2 + .10 * front, .50, .62) * .85, st(spat, .70, .74)); boots = st(-Z, .33, .36) * st(spat, .66, .72) * .8; rb = back * st(ny, 0, .3) * st(-Z, -.26, -.2) * st(spat, .74, .78) * .8
k = np.clip(np.maximum.reduce([k_arm * .88, k_mouth * .92, belly, k_lea, boots, rb]), 0, 1) * on; wet = np.clip(.25 + 1.1 * mid, 0, 1)[..., None]; blood = np.array([.27, .012, .014], np.float32) * wet + np.array([.095, .012, .010], np.float32) * (1 - wet); shade = np.clip(lum / .45, .45, 1.15)[..., None]; col = col * (1 - k[..., None]) + blood * shade * k[..., None]; print('blood', round(float(k[on].mean()), 3), 'back', round(float(skin[on].mean()), 3))
r = orm[..., 1].astype(np.float32); r = r * (1 - k * .85) + 70 * k * .85; orm[..., 1] = np.clip(r, 0, 255); Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8)).save(out + '/col.jpg', quality=95, subsampling=0); Image.fromarray(orm).save(out + '/orm.jpg', quality=93)
# --- the cleaver, 512 x 1024: steel of the picture, brighter ground edge on the right, rust, scratches, old and new blood
c = np.asarray(Image.open(cut).convert('RGB').crop((166, 862, 258, 1068)).resize((512, 1024), Image.LANCZOS), np.float32) / 255; h, w = 1024, 512; v, u = np.mgrid[0:h, 0:w].astype(np.float32); u /= w; v /= h
def n2(sx, sy, s): g = np.random.default_rng(s).random((sy + 3, sx + 3)).astype(np.float32); return cv2.resize(g, (w + 0, h + 0), interpolation=cv2.INTER_CUBIC)
g = c.mean(-1, keepdims=True); c = c * .5 + (g * np.array([1.0, .97, .93], np.float32) * 1.25 + .05) * .5; c *= (.82 + .36 * n2(180, 40, 1))[..., None]; rust = st(n2(9, 18, 2) * .6 + n2(40, 80, 3) * .4, .54, .68)[..., None]; c = c * (1 - rust * .75) + np.array([.23, .095, .04], np.float32) * (.6 + .7 * n2(120, 240, 4))[..., None] * rust * .75
for _ in range(90): p = rng.random(2) * [w, h]; a = rng.normal(0, .5) + (np.pi / 2 if rng.random() < .3 else 0); l = rng.uniform(20, 170); cv2.line(c, tuple(map(int, p)), tuple(map(int, p + l * np.array([np.cos(a), np.sin(a)]))), [float(rng.uniform(.10, .55))] * 3, 1, cv2.LINE_AA)
edge = st(u, .80, .83)[..., None]; c = c * (1 - edge) + (np.array([.52, .51, .49], np.float32) * (.75 + .5 * n2(260, 8, 5))[..., None]) * edge * (1 - rust * .5) + rust * .5 * edge * np.array([.25, .11, .06], np.float32); bl = np.maximum(st(n2(26, 5, 6) * .55 + n2(9, 12, 7) * .3 + .42 * st(v, .25, 1) + .16 * u, .66, .80), st(n2(70, 140, 8), .80, .86)); wt = n2(14, 20, 9)[..., None]; c = c * (1 - bl[..., None] * .9) + (np.array([.29, .012, .014], np.float32) * wt + np.array([.10, .012, .01], np.float32) * (1 - wt)) * bl[..., None] * .9
Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(out + '/blade.png'); ro = np.clip(105 + 90 * rust[..., 0] - 45 * bl + 30 * (n2(180, 40, 1) - .5), 40, 235); Image.fromarray(np.stack([ro * 0 + 255, ro, ro * 0], -1).astype(np.uint8)).save(out + '/blade_orm.png')
