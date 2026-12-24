# A rough clay figure of the lurker (signed distances, smooth unions) so that the picture model keeps our proportions:
# stilt legs, two elbows in each arm, a sack of a head with a torn mouth. python3 block.py -> block.npz
import numpy as np, sys
from skimage.measure import marching_cubes
rng = np.random.default_rng(3); h = .0045
lo = np.array([-.85, -.35, -.01]); hi = np.array([.85, .30, 2.24]); n = ((hi - lo) / h).astype(int) + 1; print(n, n.prod() / 1e6)
F = np.full(n, 9, np.float32); CO = np.zeros((*n, 3), np.float32); SKIN = np.array([.36, .345, .335])
ax = [np.linspace(lo[i], lo[i] + h * (n[i] - 1), n[i], dtype=np.float32) for i in range(3)]
def box(p, q, m):
    a = np.clip(((np.minimum(p, q) - m - lo) / h).astype(int), 0, n - 2); b = np.clip(((np.maximum(p, q) + m - lo) / h).astype(int) + 2, a + 2, n); s = tuple(slice(i, j) for i, j in zip(a, b))
    return s, np.stack(np.meshgrid(*[ax[i][s[i]] for i in range(3)], indexing='ij'), -1)
def smin(a, b, k): t = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * t - k * t * (1 - t)
def cone(p, q, r1, r2, k=.02, flat=1.0):
    p, q = np.array(p, np.float32), np.array(q, np.float32); s, X = box(p, q, max(r1, r2) + k + .02); d = q - p; L = d @ d + 1e-9; t = np.clip((X - p) @ d / L, 0, 1); c = p + t[..., None] * d; v = X - c
    if flat != 1: v = v * np.array([1, flat, 1], np.float32)
    F[s] = smin(F[s], np.linalg.norm(v, axis=-1) - (r1 + (r2 - r1) * t), k)
def ell(c, r, k=.03, sub=False, rot=0):
    c, r = np.array(c, np.float32), np.array(r, np.float32); s, X = box(c, c, r.max() + k + .02); v = X - c
    if rot: a = np.radians(rot); v = np.stack([v[..., 0] * np.cos(a) + v[..., 2] * np.sin(a), v[..., 1], -v[..., 0] * np.sin(a) + v[..., 2] * np.cos(a)], -1)
    q = v / r; l = np.linalg.norm(q, axis=-1); d = (l - 1) * r.min() if not sub else (l - 1) * np.sort(r)[1]
    F[s] = -smin(-F[s], d, k) if sub else smin(F[s], d, k)
# legs
for m in (1, -1):
    hip, kn, an = (.085 * m, .02, 1.20), (.150 * m, -.01, .635), (.215 * m, .04, .085)
    cone(hip, (.118 * m, .0, .93), .056, .040, .05); cone((.118 * m, 0, .93), (.147 * m, .0, .66), .040, .029, .008); cone((.10 * m, -.03, 1.12), (.150 * m, -.02, .70), .030, .012, .05); ell(kn, (.037, .042, .058), .035); ell((kn[0], -.036, .645), (.022, .016, .030), .02)
    cone((.150 * m, .005, .61), (.172 * m, .026, .45), .028, .030, .03); cone((.172 * m, .026, .45), an, .030, .018, .006); cone((.158 * m, .035, .57), (.190 * m, .055, .20), .020, .008, .04); ell((an[0] - .022 * m, .04, .095), (.012, .014, .016), .02); ell((an[0] + .022 * m, .045, .085), (.014, .016, .018), .015)
    fx = .235 * m; cone((an[0], .065, .035), (fx, -.07, .034), .030, .030, .03, 1); ell((an[0], .085, .03), (.03, .035, .028), .02)
    for i, (dx, ly, rr) in enumerate(((-.034, -.19, .015), (-.013, -.195, .011), (.005, -.185, .0105), (.022, -.170, .010), (.038, -.150, .0095))): cone((fx + dx * m * .8, -.07, .030), (fx + dx * m * 1.25 + .012 * m, ly, .013), rr * 1.15, rr, .012)
# trunk: short starved cage, hollow belly that sags, hip bones
cone((0, .03, 1.18), (0, .035, 1.36), .082, .062, .05, 1.25); cone((0, .03, 1.42), (0, .035, 1.62), .098, .092, .05, 1.15); ell((0, -.045, 1.265), (.062, .045, .062), .05)
for m in (1, -1): ell((.088 * m, -.02, 1.255), (.022, .035, .036), .03); cone((.02 * m, -.045, 1.665), (.165 * m, -.012, 1.705), .010, .012, .028); ell((.165 * m, .02, 1.70), (.04, .042, .04), .04); cone((.05 * m, .03, 1.76), (.15 * m, .03, 1.71), .025, .03, .05)
for m in (1, -1):
    for i in range(7):
        z = 1.635 - i * .036; w = .092 + .012 * np.sin(np.pi * min(1, i / 5)); pts = [(m * w * np.sin(t), .03 - (.088) * np.cos(t) * (1 - .02 * i), z - .032 * np.sin(t) + .03 * (1 - np.cos(t)) * (i > 3)) for t in np.linspace(.22 + .06 * max(0, i - 3), 2.2, 9)]
        for a, b in zip(pts[:-1], pts[1:]): cone(a, b, .0050, .0050, .020)
ell((0, -.040, 1.60), (.075, .035, .075), .05); ell((0, -.050, 1.235), (.070, .050, .050), .05); ell((0, -.098, 1.262), (.006, .010, .008), .010, True)
for i in range(15): ell((0, .125 - .012 * abs(i - 9) / 3, 1.74 - i * .037), (.012, .018, .013), .014)
# neck: long and thin, cords
cone((0, .035, 1.70), (0, .0, 1.88), .034, .032, .03)
for m in (1, -1): cone((.02 * m, -.05, 1.68), (.034 * m, .0, 1.86), .006, .007, .02)
# head: a sack of its own skin drawn tight over a long skull whose jaw has come unhinged; the slack is twisted off on the
# crown, tied with cable, and ends in a few torn flaps
HZ = 1.985; ell((0, .025, HZ + .03), (.079, .100, .100), .03); ell((0, -.008, HZ - .075), (.056, .070, .100), .05); ell((0, -.030, HZ - .152), (.034, .040, .030), .04)
for m in (1, -1): ell((.055 * m, -.046, HZ - .018), (.016, .020, .012), .035); ell((.030 * m, -.062, HZ + .052), (.030, .022, .014), .035)      # cheekbones, brow
KN = np.array([.022, .045, 2.118]); cone((.006, .03, HZ + .105), KN, .040, .015, .05); ell(KN + [0, 0, .010], (.019, .019, .012), .008)
for q, l, up in ((.3, .040, .022), (1.2, .030, .034), (2.2, .034, .014), (3.1, .040, .020), (4.1, .030, .030), (5.1, .036, .012)):
    e_ = KN + [0, 0, .014]; m_ = e_ + np.array([np.cos(q) * l * .6, np.sin(q) * l * .6, up]); f_ = m_ + np.array([np.cos(q + .4) * l * .6, np.sin(q + .4) * l * .6, -.006 - .4 * up]); cone(e_, m_, .0085, .0062, .008); cone(m_, f_, .0062, .0022, .006)
for i in range(18):
    t = i / 18 * 2 * np.pi + .2 + .1 * np.sin(5 * i); rr = 1 + .02 * np.sin(3 * i); e_ = np.array((.079 * rr * np.sin(t), .025 - .098 * rr * np.cos(t), HZ + .045 + .025 * np.sin(5 * t))); g_ = KN + np.array([.013 * np.sin(t), -.013 * np.cos(t), -.004]); sc_ = np.array([0, .025, HZ + .03]); dr_ = (e_ * .45 + g_ * .55) - sc_; md = sc_ + dr_ / np.linalg.norm(dr_ / np.array([.079, .100, .100])) * 1.02 + np.array([0, 0, .004]); cone(e_, md, .0015, .0042, .008); cone(md, g_, .0042, .0048, .008)
for m in (1, -1): ell((.034 * m, -.094, HZ + .020 + .004 * m), (.027, .028, .022), .020, True, 16 * m); ell((.033 * m, -.074, HZ + .018 + .004 * m), (.020, .028, .0048), .003, True, 20 * m)
MC, MR = np.array([.003, -.086, HZ - .092]), np.array([.041, .072, .074]); ell(MC, MR, .008, True); ell(MC + np.array([.014, 0, -.032]), (.034, .06, .046), .008, True, 24); ell(MC + np.array([-.018, 0, .038]), (.026, .06, .040), .008, True, 30)
for i in range(26):    # the torn rim: thick, uneven, curling outward
    t = i / 26 * 2 * np.pi; j = 1.06 + .13 * np.sin(3 * t + 1) + .11 * np.sin(8 * t); p = MC + np.array([MR[0] * np.cos(t) * j, .024 + .022 * abs(np.cos(t)), MR[2] * np.sin(t) * j]); ell(p, (.006 + .002 * np.sin(5 * i), .0075, .0075), .008)
# arms: three long bones, two elbows, bent like a folding ruler; both arms a little different
P = {1: dict(s=(.180, .02, 1.695), e=(.345, .035, 1.335), b=(.318, .0, .985), w=(.440, -.02, .690)), -1: dict(s=(-.180, .02, 1.695), e=(-.360, .03, 1.345), b=(-.325, .0, 1.000), w=(-.455, -.02, .715))}
for m, q in P.items():
    s, e, b, w = [np.array(q[k]) for k in 'sebw']; cone(s, s + (e - s) * .45, .032, .027, .035); cone(s + (e - s) * .45, e, .027, .019, .006); ell(e, (.024, .027, .034), .025); ell(e + np.array([.016 * m, .016, 0]), (.013, .016, .018), .016)
    cone(e, e + (b - e) * .35, .020, .0245, .02); cone(e + (b - e) * .35, b, .0245, .0165, .006); ell(b, (.022, .025, .032), .025); ell(b + np.array([-.016 * m, .014, -.004]), (.012, .015, .017), .016)
    cone(b, b + (w - b) * .35, .018, .022, .02); cone(b + (w - b) * .35, w, .022, .0145, .006); ell(w, (.019, .016, .018), .015)
    d = np.array([.10 * m, -.04, -1.0]); d /= np.linalg.norm(d); sd = np.array([m, -.10, .08]); pal = w + d * .085; cone(w, pal, .017, .028, .02, 1.6)
    for i, (o, l, sp) in enumerate(((-.030, .185, -.16), (-.010, .215, -.03), (.011, .205, .11), (.030, .170, .27))):
        k0 = pal + sd * o + d * .012; f = d + sd * sp; f /= np.linalg.norm(f); k1 = k0 + f * l * .42 + np.array([0, -.012, 0]); f2 = f + np.array([0, .25, 0]); f2 /= np.linalg.norm(f2); k2 = k1 + f2 * l * .32; f3 = f + np.array([0, .5, 0]); f3 /= np.linalg.norm(f3); k3 = k2 + f3 * l * .30
        cone(pal, k0, .014, .0115, .012); cone(k0, k1, .0105, .0085, .006); ell(k1, (.0102, .0102, .012), .006); cone(k1, k2, .0085, .0075, .004); ell(k2, (.0088, .0088, .010), .006); cone(k2, k3, .0078, .0035, .003)
    t0 = w + d * .035 - sd * .02; t1 = t0 - sd * .040 + d * .045 + np.array([0, -.02, 0]); t2 = t1 - sd * .016 + d * .060; t3 = t2 + sd * .004 + d * .045; cone(t0, t1, .014, .010, .012); cone(t1, t2, .010, .0085, .005); ell(t1, (.012, .012, .012), .005); cone(t2, t3, .0085, .0035, .004)
v, f, nn, _ = marching_cubes(F, 0, spacing=(h, h, h)); v += lo; print(len(v), len(f))
# colours: dead white-grey, purple blotches where blood pooled (hands, feet, joints), raw rim, dark flesh in the mouth
def noise(p, s, seed):
    r = np.random.default_rng(seed); out = 0
    for o in range(4): w_ = r.normal(size=(6, 3)) * s * 2 ** o; out = out + np.sin(p @ w_.T + r.uniform(0, 6.3, 6)).mean(1) / 1.6 ** o
    return out
c = np.tile(SKIN, (len(v), 1)); bl = np.clip(noise(v, 14, 1) * 1.9 - .15, 0, 1); ends = np.clip((np.abs(v[:, 0]) - .28) / .25, 0, 1) * (v[:, 2] < 1.1) + np.clip((.40 - v[:, 2]) / .4, 0, 1) * .9
sock = sum(np.exp(-(((v[:, 0] - .035 * m) / .024) ** 2 + ((v[:, 2] - HZ - .020) / .020) ** 2)) for m in (1, -1)) * (v[:, 1] < -.03)
k = np.clip(bl * .75 + ends * .7 + .25 * np.clip(noise(v, 40, 2), 0, 1), 0, 1)[:, None]; c = c * (1 - .75 * k) + np.array([.23, .15, .20]) * .75 * k; k = np.clip(sock * 1.1, 0, .85)[:, None]; c = c * (1 - k) + np.array([.14, .07, .08]) * k
vein = np.clip(1 - np.abs(noise(v, 22, 5)) * 16, 0, 1)[:, None] * .35; c = c * (1 - vein) + np.array([.16, .12, .19]) * vein
q = (v - MC) / MR; r = np.linalg.norm(q, axis=1); inm = np.clip((1.22 - r) / .2, 0, 1)[:, None] * (v[:, 1] < .0)[:, None]; deep = np.clip((v[:, 1] - MC[1]) / .06, 0, 1)[:, None]; c = c * (1 - inm) + inm * (np.array([.26, .045, .042]) * (1 - .75 * deep))
np.savez('block.npz', v=v, f=f, c=c, MC=MC, MR=MR, HZ=HZ)
