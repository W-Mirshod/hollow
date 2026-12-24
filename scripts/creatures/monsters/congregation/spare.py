# blender -b <name>_rig.blend -P spare.py -- cfg.json : gives the extra bones (jaw, fingers, dead arms, lolling heads) the skin round them
# cfg: {"bone": {"r": [full, none], "root": .15, "below": [[x,y,z],[nx,ny,nz], soft]}, ...}; distances in metres from the bone's own line; root: share of its length over which
# it takes hold (so the skin at its foot stays put); below: only on the side of a plane the normal points to. "seg": [[x,y,z],[x,y,z]] uses another line.
import bpy, sys, json, numpy as np
C = json.load(open(sys.argv[sys.argv.index('--') + 1])); SOLID = C.pop('_solid', []); ISL = C.pop('_islands', [])   # _islands: [[x0, x1, y0, y1, z0, z1], bone]: loose pieces that lie wholly in the box (a blade, its handle) hang on that bone alone
# _solid: [[x,y,z], r0, r1, bone or null, squash?]: a skull or a blade in one piece: one set of weights inside r0, easing out to r1
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); me = m.data; P = np.array([v.co for v in me.vertices]); names = [b.name for b in arm.data.bones]; gn = [g.name for g in m.vertex_groups]; W = np.zeros((len(P), len(names)))
for v in me.vertices:
    for g in v.groups: W[v.index, names.index(gn[g.group])] = g.weight
ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); E = np.array([e.vertices for e in me.edges])
for b in C: j = names.index(b); W[:, names.index(arm.data.bones[b].parent.name)] += W[:, j]; W[:, j] = 0
for b, c in C.items():
    B = arm.data.bones[b]; h, t = [np.array(x, float) for x in c.get('seg', (B.head_local, B.tail_local))]; d = t - h; L2 = d @ d; u = (P - h) @ d / L2; q = np.linalg.norm(P - h - np.clip(u, 0, 1)[:, None] * d, axis=1); r0, r1 = c['r']; w = 1 - ss((q - r0) / max(r1 - r0, 1e-6)); k = c.get('root', .15)
    if k: w *= ss((u + k * .2) / k)
    for p0, n, soft in c.get('planes', []) + ([c['below']] if 'below' in c else []): w *= ss(((P - np.array(p0)) @ (np.array(n, float) / np.linalg.norm(n))) / soft + .5)
    if c.get('joined', True):   # only skin that hangs together with the bone's own
        e = E[(w[E[:, 0]] > .02) & (w[E[:, 1]] > .02)]; lab = np.arange(len(P))   # the piece with the most skin on the bone
        for _ in range(600):
            l2 = lab.copy(); np.minimum.at(l2, e[:, 0], lab[e[:, 1]]); np.minimum.at(l2, e[:, 1], lab[e[:, 0]])
            if (l2 == lab).all(): break
            lab = l2
        seed = lab == np.bincount(lab, weights=w).argmax()
        w = w * seed
    j = names.index(b); W *= (1 - w)[:, None]; W[:, j] += w; print('[spare]', b, int((w > .5).sum()), 'of', len(P), 'verts'); B.use_deform = True
SQ, ONE, base = [], [], W.copy()   # pieces that touch share the skin between them by which is nearer, so that none is pulled out of shape
for s_ in SOLID:
    p0, r0, r1, b = s_[:4]; q = np.linalg.norm((P - np.array(p0, float)) / (np.array(s_[4], float) if len(s_) > 4 else 1.0), axis=1); core = q < (r0 + r1) / 2; ONE.append(np.eye(len(names))[names.index(b)] if b else base[core].sum(0) / max(1, core.sum())); SQ.append((q, 1 - ss((q - r0) / max(r1 - r0, 1e-6))))
if SOLID:
    Q = np.array([q for q, _ in SQ]); w = np.array([x for _, x in SQ])
    for i in range(len(Q)): o = np.delete(Q, i, 0).min(0) if len(Q) > 1 else Q[i] + 9; w[i] *= ss((o - Q[i]) / .02 + .5); print('[solid]', SOLID[i][3], int((w[i] > .5).sum()))
    w /= np.maximum(w.sum(0), 1); W = W * (1 - w.sum(0))[:, None] + w.T @ np.array(ONE)
if ISL:
    lab = np.arange(len(P)); we = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    for _ in range(3000):
        l2 = lab.copy(); q = np.minimum(l2[E[:, 0]], l2[E[:, 1]]); np.minimum.at(l2, E[:, 0], q); np.minimum.at(l2, E[:, 1], q); mn = np.full(we.max() + 1, len(P)); np.minimum.at(mn, we, l2); l2 = mn[we]
        if (l2 == lab).all(): break
        lab = l2
    for bx, b in ISL:
        ins = np.all([(P[:, k] > bx[2 * k]) & (P[:, k] < bx[2 * k + 1]) for k in range(3)], 0); good = np.setdiff1d(np.unique(lab[ins]), np.unique(lab[~ins])); i = np.isin(lab, good); W[i] = np.eye(len(names))[names.index(b)]; print('[island]', b, int(i.sum()), 'verts in', len(good), 'pieces')
_, sp = np.unique(np.round(P / 1e-4), axis=0, return_inverse=True); sp = sp.ravel(); S = np.zeros((sp.max() + 1, len(names))); np.add.at(S, sp, W); W = (S / np.bincount(sp)[:, None])[sp]
for g in list(m.vertex_groups): m.vertex_groups.remove(g)
G = [m.vertex_groups.new(name=n) for n in names]; top = np.argsort(-W, 1)[:, :4]
for i in range(len(P)):
    w = W[i, top[i]]; w = np.where(w > .01, w, 0); w /= w.sum()
    for j, x in zip(top[i], w):
        if x > 0: G[j].add([i], float(x), 'REPLACE')
bpy.ops.wm.save_mainfile(); print('[spare] bones', len(names))
