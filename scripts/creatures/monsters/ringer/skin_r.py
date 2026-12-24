# skin_r.py : what the picture cannot show of the Bellringer. Called by proj_r.py with every texel's place p and normal n (raw units, 1 = 2.33 m).
# The bell is round, so its back is painted with the picture's own bronze, taken from the clean strips beside the crack, height for height,
# with the studio light taken out. Returns the colour for unseen texels, the picture's weight, and roughness 0..255.
import os, numpy as np, cv2
from scipy.ndimage import map_coordinates, gaussian_filter
HERE = os.path.dirname(os.path.abspath(__file__))
def noise(p, f, seed, octaves=3):
    """Smooth noise about 0 (-1..1) at points p [n,3], f waves a unit."""
    r = np.random.default_rng(seed); G = r.uniform(-1, 1, (64, 64, 64)).astype(np.float32); o = np.zeros(len(p), np.float32); a = 1; s = 0
    for k in range(octaves):
        for i in range(0, len(p), 2**21): o[i : i + 2**21] += a * map_coordinates(G, ((p[i : i + 2**21] * f * 2**k + 17.3 * k) % 63).T, order=1)
        s += a; a *= .5
    return o / s * 1.6
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def paint(o, p, n, ys, xs, war, m, wt, F0, D, smp, FP):
    B = np.load(HERE + '/bell_fit.npz'); mr = np.load(o + '/mr.npy', mmap_mode='r'); mr = np.asarray(mr[ys, xs]); metal = mr[:, 1] / 255.0
    cx, cy = np.polyval(B['px'], p[:, 2]), np.polyval(B['py'], p[:, 2]); r = np.hypot(p[:, 0] - cx, p[:, 1] - cy); th = np.degrees(np.arctan2(p[:, 0] - cx, -(p[:, 1] - cy))); R = np.interp(p[:, 2], B['Z'], B['R']); e = r - R
    hole = (np.abs(p[:, 0] - .003) < .046) & (p[:, 2] > .255) & (p[:, 2] < .388) & (p[:, 1] < .08) & (e < -.0035); bell = (metal > .8) & (p[:, 2] > .195) & ~hole; k = hole & (metal > .5); m[k] = m[k].mean(1, keepdims=True) * np.array([.42, .38, .75]); body = bell & (p[:, 2] < .392); outer = body & (e > -.006); crown = bell & ~body; inner = body & ~outer
    # the picture's bronze unrolled: angle -70..70 by .1 degree, height .196...392 by .0002
    A = np.arange(-70, 70.01, .1); Z = np.arange(.196, .3921, .0002); a, z = np.meshgrid(np.radians(A), Z); rr = np.interp(z, B['Z'], B['R']) + .001; X = np.polyval(B['px'], z) + rr * np.sin(a); Y = np.polyval(B['py'], z) - rr * np.cos(a); d = Y + D
    S = cv2.remap(war, (F0 * X / d + 1023.5).astype(np.float32), (-F0 * z / d + 1023.5).astype(np.float32), cv2.INTER_CUBIC).astype(np.float32); cv2.imwrite(o + '/bell_unrolled.png', S[::-1])
    red = cv2.dilate(((S[..., 2] - S[..., 1] > 13) & (S[..., 2] > 45)).astype(np.uint8), np.ones((17, 17))); red[:, :1000] = 0; S = cv2.inpaint(S.clip(0, 255).astype(np.uint8), red, 9, cv2.INPAINT_TELEA).astype(np.float32)   # the crack's corner reaches into the right strip
    def strip(a0, a1):
        q = S[:, int((a0 + 70) * 10) : int((a1 + 70) * 10)]; L = q.mean(-1); lo = np.stack([gaussian_filter(L, (90, 90), mode='nearest')] * 1, -1); flat = q / np.maximum(lo, 8); k = q.shape[1]; return np.concatenate([flat, flat[:, ::-1]], 1), k, lo[..., 0]
    SA, ka, la = strip(-66, -34); SB, kb, lb = strip(47, 66); level = float(np.median(np.concatenate([la.ravel(), lb.ravel()]))); print('bronze level', level, 'colour', np.median(S[:, 40:360].reshape(-1, 3), 0)[::-1])
    i = np.where(outer)[0]; q = p[i]; t = th[i]; w = noise(q, 30, 5, 2); zz = (q[:, 2] - .196) / .0002; jit = noise(q, 45, 6, 2)
    def look(T, k, off): u = ((t + off) * 10 + w * 25) % (2 * k); return np.stack([map_coordinates(T[..., c], (np.clip(zz + jit * 5, 0, len(T) - 1), u), order=1, mode='wrap') for c in range(3)], -1)
    mix = ss(noise(np.stack([q[:, 0], q[:, 1], q[:, 2] * .5], -1), 14, 9, 2), -.25, .25)[:, None]; pat = look(SA, ka, 0) * (1 - mix) + look(SB, kb, 31) * mix
    # verdigris in the low places and run down from the mouldings, brown wear on the high ones
    run = noise(np.stack([t * .010, t * 0 + 3.0, q[:, 2] * 1.2], -1), 40, 21, 3); green = ss(run + .5 * noise(q, 60, 22, 3), .25, .9)[:, None] * .55; lev = level * (1.0 + .22 * noise(q, 10, 23, 2))[:, None]; col = pat * lev; g = col.mean(1, keepdims=True); col = col * (1 - green) + green * g * np.array([1.02, 1.12, .80]); scar = ss(noise(np.stack([q[:, 0] + q[:, 2], q[:, 1], q[:, 2] * .2], -1), 160, 24, 2), .62, .8)[:, None] * .35; col = col * (1 - scar) + scar * g * np.array([.75, 1.05, 1.35]); m[i] = col.clip(0, 235)
    # the crown: the picture's front, seen again from behind and from the sides
    i = np.where(crown)[0]; q = p[i]; nn = np.abs(n[i]); side = ss(nn[:, 0], .55, .8)[:, None]; c0 = np.polyval(B['px'], .43); c1 = float(np.median(q[:, 1])); dd = D + c1 - .04
    f = lambda x: smp(war, (F0 * x / dd + 1023.5).astype(np.float32), (-F0 * q[:, 2] / dd + 1023.5).astype(np.float32)).astype(np.float32)
    col = f(q[:, 0]) * (1 - side) + f(c0 + (q[:, 1] - c1)) * side; g = col.mean(1, keepdims=True); m[i] = np.where(g < 40, col * .5 + .5 * m[i] * .6, col)
    m[inner] = m[inner] * .35 * np.array([.8, .95, 1.05])
    # the cloak: darker damp in patches, dust along the hem, old blood that ran off the bell onto its shoulders and down the back
    hue = m[:, 2] - m[:, 0]; cloth = (metal > .3) & (metal < .8) & (p[:, 2] < .21); i = np.where(cloth)[0]; q = p[i]; k = 1 + .30 * noise(q, 22, 31, 4) + .16 * noise(np.stack([q[:, 0], q[:, 1], q[:, 2] * .12], -1), 260, 32, 2) + .10 * noise(np.stack([q[:, 0] * .15, q[:, 1] * .15, q[:, 2]], -1), 300, 33, 1); c = m[i] * k[:, None]
    fall = ss(noise(np.stack([q[:, 0], q[:, 1] * .6, q[:, 2] * .10], -1), 55, 34, 3) + .9 * ss(q[:, 2], -.05, .19) - .55, .15, .5)[:, None] * .75; c = c * (1 - fall) + fall * np.array([10, 8, 34.0]) * (.7 + .5 * k[:, None]); hem = ss(-q[:, 2], .16, .26)[:, None] * (.35 + .3 * noise(q, 40, 35, 3))[:, None].clip(0, 1); c = c * (1 - hem) + hem * np.array([52, 62, 72.0]); m[i] = c
    # flesh nobody photographed: bruises and dirt, so that backs of arms and legs are as uneven as their fronts
    fl = metal < .3; i = np.where(fl)[0]; q = p[i]; k = 1 + .22 * noise(q, 45, 41, 4); br = ss(noise(q, 26, 42, 3), .15, .65)[:, None] * .45; c = m[i] * k[:, None]; m[i] = c * (1 - br) + br * c * np.array([.95, .62, .85])
    m = m.clip(0, 255).astype(np.float32)
    # roughness
    F = smp(war, (F0 * p[:, 0] / (p[:, 1] + D) + 1023.5).astype(np.float32), (-F0 * p[:, 2] / (p[:, 1] + D) + 1023.5).astype(np.float32)).astype(np.float32); C = F * wt + m * (1 - wt); L = C.mean(1); sat = C[:, 2] - np.maximum(C[:, 0], C[:, 1]); ro = np.where(metal > .8, .42, np.where(metal > .3, .94, .66)); ro += .05 * noise(p, 90, 51, 2)
    b = bell; gr = ss(C[:, 1] - C[:, 2], 2, 18); ro[b] += (.20 * gr + .10 * ss(95 - L, 0, 60) - .05 * ss(L, 130, 190))[b]
    face = (p[:, 2] > .235) & (p[:, 2] < .392) & (p[:, 1] < .075) & (e < -.002) & ~bell; ro[face] = .46 + .10 * noise(p[face], 120, 52, 2)
    wet = (sat > 38) & (p[:, 2] > .19) & (p[:, 1] < .08); ro[wet] = .27; eye = face & (L > 150) & (np.ptp(C, axis=1) < 26) & (p[:, 2] > .325) & (p[:, 2] < .355) & (p[:, 0] < 0); ro[eye] = .14; ro[inner] = .8
    bone = ~bell & (metal < .3) & (L > 120) & (C[:, 2] - C[:, 0] > 22) & ~face; ro[bone] = .52; print('shares: bell', b.mean(), 'cloth', cloth.mean(), 'face', face.mean(), 'eye', eye.sum(), 'wet', wet.sum())
    return m, wt, (ro.clip(.1, 1) * 255).astype(np.uint8)
