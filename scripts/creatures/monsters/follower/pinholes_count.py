# python3 -I pinholes_count.py sil.npy out.png : small spots of background inside the figure (from pinholes.py)
import sys, numpy as np; from scipy import ndimage as nd; from PIL import Image
I = np.load(sys.argv[1]); ims, tot = [], []
for A in I:
    L, k = nd.label(~A); s = np.bincount(L.ravel()); small = (s < 120) & (np.arange(len(s)) > 0); H = small[L]; tot.append((int(small.sum()), int(H.sum()))); g = np.zeros(A.shape + (3,), np.uint8); g[A] = 70; g[nd.binary_dilation(H, iterations=3)] = (255, 60, 60); ims.append(g[:, 230:670])
print('spots, pixels per view', tot, 'total', sum(t[0] for t in tot), sum(t[1] for t in tot)); Image.fromarray(np.vstack([np.hstack(ims[i:i + 8]) for i in range(0, len(ims), 8)])).save(sys.argv[2])
