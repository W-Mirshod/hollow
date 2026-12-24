# python3 paint_inner.py outdir : the flesh behind the teeth (left: gum to throat, right: tongue) and the rust of the nails, painted from noise
import sys, numpy as np, cv2
o = sys.argv[1]; rng = np.random.default_rng(8)
def noise(h, w, s): return cv2.resize(rng.normal(size=(int(h / s) + 3, int(w / s) + 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
N = 512; n = noise(N, N, 5) * .3 + noise(N, N, 14) * .5 + noise(N, N, 40) * .6; y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
im = np.zeros((N, N, 3), np.float32); d = np.abs(y - .5) * 2                       # 1 at the gums, 0 in the throat
im[:] = np.array([20, 16, 62]); im *= (.34 + .85 * d[..., None] ** 1.3); fold = np.sin(y * 46 + n * 1.6 + 3 * np.sin(x * 9)); im *= (1 + .22 * fold[..., None] + .22 * n[..., None])
vein = np.exp(-(np.abs(noise(N, N, 26) + .15 * n) / .06) ** 2); im = im * (1 - .45 * vein[..., None])
t = x > .74; u = (x - .74) / .26; tn = np.zeros_like(im) + np.array([52, 44, 104]); crack = np.exp(-((u - .5 - .02 * n) / .025) ** 2) + .6 * np.exp(-(np.abs(noise(N, N, 18)) / .05) ** 2)
tn *= (.55 + .55 * y[..., None]) * (1 + .22 * n[..., None]) * (1 - .55 * np.clip(crack, 0, 1)[..., None]); tn += (np.clip(noise(N, N, 3) - .9, 0, 1) * 40)[..., None]; im[t] = tn[t]
cv2.imwrite(o + '/inner.png', im.clip(0, 255).astype(np.uint8))
M = 128; r = noise(M, M, 3) * .5 + noise(M, M, 10) * .7; k = np.clip(r * .5 + .5, 0, 1)[..., None]; ru = np.array([22, 38, 62]) * (1 - k) + np.array([48, 84, 128]) * k; ru *= (1 - .4 * (noise(M, M, 5) > .8))[..., None]; cv2.imwrite(o + '/rust.png', ru.clip(0, 255).astype(np.uint8))
