# weights.py : hand-made skin weights for mouths, used by <name>_clips.py's fix(). Automatic weights glue a jaw to the skull.
import numpy as np
def read(m, names):
    ix = {g.index: names.index(g.name) for g in m.vertex_groups if g.name in names}; W = np.zeros((len(m.data.vertices), len(names)))
    for v in m.data.vertices:
        for g in v.groups:
            if g.group in ix: W[v.index, ix[g.group]] = g.weight
    P = np.empty(len(W) * 3, np.float32); m.data.vertices.foreach_get('co', P); return W, P.reshape(-1, 3).astype(float)
def write(m, names, W, touched):
    G = {g.name: g for g in m.vertex_groups}
    for n in names:
        if n not in G: G[n] = m.vertex_groups.new(name=n)
    for i in np.where(touched)[0]:
        k = np.argsort(-W[i])[:4]; w = W[i, k] / W[i, k].sum()
        for g in list(m.data.vertices[int(i)].groups): m.vertex_groups[g.group].remove([int(i)])
        for j, x in zip(k, w):
            if x > .004: G[names[j]].add([int(i)], float(x), 'REPLACE')
def edges(m, P, tol=2e-4):
    """Vertices in one place are one spot (texture seams split them); the spots' neighbours."""
    _, spot = np.unique(np.round(P / tol), axis=0, return_inverse=True); spot = spot.ravel(); e = np.empty(len(m.data.edges) * 2, np.int32); m.data.edges.foreach_get('vertices', e)
    e = spot[e.reshape(-1, 2)]; return spot, e[e[:, 0] != e[:, 1]]
def ease(m, P, W, free, rounds):
    """Blend the weights of the vertices in `free` over their neighbours on the surface."""
    spot, e = edges(m, P); n = spot.max() + 1; S = np.zeros((n, W.shape[1])); c = np.bincount(spot, minlength=n)[:, None]; np.add.at(S, spot, W); S /= c
    f = np.zeros(n, bool); f[spot[free]] = True; deg = np.bincount(e.ravel(), minlength=n)[:, None]
    for _ in range(rounds):
        N = np.zeros_like(S); np.add.at(N, e[:, 0], S[e[:, 1]]); np.add.at(N, e[:, 1], S[e[:, 0]]); S = np.where(f[:, None] & (deg > 0), .4 * S + .6 * N / np.maximum(deg, 1), S)
    return S[spot]
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def split(m, P, up, down, where):
    """Which of two parts each vertex in `where` hangs on: True where the way along the surface to `down` is shorter than to `up`."""
    import heapq
    spot, e = edges(m, P); n = spot.max() + 1; C = np.zeros((n, 3)); C[spot] = P; near = [[] for _ in range(n)]
    for a, b in np.unique(np.sort(e, 1), axis=0): d = float(np.linalg.norm(C[a] - C[b])); near[a].append((b, d)); near[b].append((a, d))
    D = []
    for seed in (up, down):
        d = np.full(n, 1e9); d[spot[seed]] = 0; q = [(0., int(i)) for i in np.unique(spot[seed])]; heapq.heapify(q)
        while q:
            x, i = heapq.heappop(q)
            if x > d[i]: continue
            for j, w in near[i]:
                if x + w < d[j]: d[j] = x + w; heapq.heappush(q, (x + w, int(j)))
        D.append(d)
    return (D[1] < D[0])[spot] & where
