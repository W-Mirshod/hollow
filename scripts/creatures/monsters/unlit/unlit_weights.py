# The Unlit's own weights, laid over the automatic ones; used for the near mesh and again for the far one.
import numpy as np, os
RIM = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'w/rim.npy'))   # the slit's edge in metres, all round
ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
def face(P, J):
    """How much a point of the head belongs to the left and the right half of the mouth."""
    zc = (RIM[:, 2].max() + RIM[:, 2].min()) / 2; hl = (RIM[:, 2].max() - RIM[:, 2].min()) / 2; o = np.argsort(RIM[:, 2]); yf = np.interp(P[:, 2], RIM[o, 2], RIM[o, 1]); yh = (J['lipa_l'][1] + J['lipa_r'][1]) / 2 + .03
    up = np.clip(1 - np.abs(P[:, 2] - zc) / (hl * 1.32), 0, 1); w = ease(up * 1.75) * ease((yh - P[:, 1]) / np.maximum(yh - yf - .012, .02)); xc = RIM[:, 0].mean(); s = ease(.5 + (P[:, 0] - xc) / .016); return w * s, w * (1 - s)
def pieces(n, E, keep):
    par = np.arange(n)
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for a, b in E:
        if keep[a] and keep[b]: par[find(a)] = find(b)
    return np.array([find(i) for i in range(n)])
def settle(W, P, part, E, names, J):
    ix = names.index; W = W.copy(); n = len(P)
    # the mouth and its teeth belong to the head, whatever is nearest
    inner = part > 0; W[inner] = 0; W[inner, ix('Head')] = 1
    hd = np.where(P[:, 2] > RIM[:, 2].min() - .05)[0]; l, r = np.zeros(n), np.zeros(n); l[hd], r[hd] = face(P[hd], J); inside = np.isin(np.arange(n), hd)
    m_ = np.where(part == 1)[0]; o = np.argsort(RIM[:, 2]); u = (RIM[:, 2].max() - RIM[:, 2].min()) / 1086; dep = (P[m_, 1] - np.interp(P[m_, 2], RIM[o, 2], RIM[o, 1])) / u; q = 1 - ease((dep - 50) / 150); l[m_] *= q; r[m_] *= q   # the throat stays where it is: a wide mouth opens on a deep narrow hole
    sk = np.where((part == 0) & inside)[0]; d = np.sqrt(((P[sk][:, None] - RIM[None]) ** 2).sum(-1)).min(1); t = ease(1 - (d - .015) / .06)[:, None]; H_ = np.zeros((1, len(names))); H_[0, ix('Head')] = 1; W[sk] = W[sk] * (1 - t) + H_ * t   # the skin round the lips goes with the lips, not with the neck
    comp = pieces(n, E, part == 2)   # a tooth is stiff
    for c in np.unique(comp[part == 2]): i = np.where((comp == c) & (part == 2))[0]; a, b = face(P[i], J); m = (P[i, 0].mean() > RIM[:, 0].mean()); s = (a + b).max() * (1 - ease(((P[i, 1].mean() - np.interp(P[i, 2].mean(), RIM[o, 2], RIM[o, 1])) / u - 50) / 150)); l[i], r[i] = (s, 0) if m else (0, s)
    k = l + r; hw = W[:, ix('Head')] + W[:, ix('neck_01')]; W *= (1 - k * (hw > .3))[:, None]; W[:, ix('lip_l')] += l * (hw > .3); W[:, ix('lip_r')] += r * (hw > .3)
    return W / W.sum(1, keepdims=True)
