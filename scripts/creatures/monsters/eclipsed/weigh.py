# Weights for a robed body: written by rule (a heat solve makes trousers of a robe), then eased over the mesh's own edges.
import numpy as np
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def chain(t, names, cuts, soft):
    """Along a chain: bone i up to cuts[i], eased over soft each side."""
    o = {n: np.zeros(len(t)) for n in names}; left = np.ones(len(t))
    for n, c, s in zip(names, cuts, soft): k = left * (1 - ss(t, c - s, c + s)); o[n] = o[n] + k; left = left - k
    o[names[-1]] = o[names[-1]] + left; return o
def rules(P, J, part):
    """part: per vertex 'robe', 'sleeve_l', 'hand_l', 'foot_l', 'head', 'halo' (what it was told to be), or 'body' for anything."""
    n = len(P); W = {}; part = np.asarray(part, dtype=object); part = np.where(part == 'claws_l', 'hand_l', np.where(part == 'claws_r', 'hand_r', part)); maw = np.isin(part, ('crater', 'teeth')); part = np.where(maw, 'head', part); x, y, z = P.T; j = {k: np.array(v) for k, v in J.items()}
    def add(m, d, k=1.0):
        for b, w in d.items(): W.setdefault(b, np.zeros(n))[m] += w * (k[m] if np.ndim(k) else k)
    isarm = np.zeros(n)
    # ---- arms: how much of a point belongs to the arm; how far along it is
    for s, S in (('l', 1), ('r', -1)):
        sh, el, wr, kn, ft = [j[k + '_' + s] for k in ('shoulder', 'elbow', 'wrist', 'handtip', 'fingertip')]; X = x * S; sx = sh[0] * S
        line = np.interp(z, [j['spine1'][2] - .3, j['spine1'][2], sh[2] - .25, sh[2] + .1], [sx * 1.02, sx * 1.0, sx * .92, sx * .72]); a = ss(X, line - .05, line + .10) * (z < sh[2] + .35)
        a = np.where((part == 'sleeve_' + s) | (part == 'hand_' + s), np.where(part == 'hand_' + s, 1, np.maximum(a, ss(X, sx * .8, sx * 1.15))), np.where(part == 'body', a, np.where(part == 'robe', a * (z > j['spine1'][2] - .02), 0))); isarm = isarm + a
        # along: nearest place on the arm, sideways only (cloth hangs under the bone it hangs from)
        def along(A, B): d = (B - A)[:2]; return ((P[:, :2] - A[:2]) @ d) / (d @ d)
        def dist(A, B): t = np.clip(((P - A) @ (B - A)) / ((B - A) @ (B - A)), 0, 1); return np.linalg.norm(P - A - t[:, None] * (B - A), axis=1), t
        d1, t1 = dist(sh, el); d2, t2 = dist(el, wr); h1, h2 = np.clip(along(sh, el), 0, 1), np.clip(along(el, wr), 0, 1); f = np.where(h2 > 0, 1 + h2, h1); g = np.where(d2 < d1, 1 + t2, t1); top = np.interp(f, [0, 1, 2], [sh[2], el[2], wr[2]]); drop = top - z; w = ss(drop, .10, .35); t = g * (1 - w) + f * w
        c = chain(t, ['clavicle_' + s, 'upperarm_' + s, 'lowerarm_' + s], [.10, 1.0], [.16, .24]); m = (a > 0) & (part != 'hand_' + s); hang = ss(drop, .10, .60) * ss(t, .55, 1.15) * .92
        for b in c: add(m, {b: c[b][m] * (1 - hang[m]) * a[m]})
        add(m, {'sleeve_' + s: hang[m] * a[m]})
        m = part == 'hand_' + s; d = (ft - wr); u = ((P - wr) @ d) / (d @ d); k = ((kn - wr) @ d) / (d @ d); c = chain(u, ['lowerarm_' + s, 'hand_' + s, 'fingers_' + s], [0, k], [.10, .10])
        for b in c: add(m, {b: c[b][m]})
        m = part == 'foot_' + s; add(m, {'foot_' + s: ss(-z[m], -.32, -.16)}); add(m, {'calf_' + s: 1 - ss(-z[m], -.32, -.16)})
    # ---- body: spine by height, then the skirt's panels round the waist, the legs pushing it from inside
    m = (isarm < 1) & np.isin(part, ('robe', 'body', 'head', 'sleeve_l', 'sleeve_r')); body = np.clip(1 - isarm, 0, 1); zz = [j[k][2] for k in ('spine1', 'spine2', 'spine3', 'neck', 'head')]
    c = chain(z, ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'], [zz[0] + .02, zz[1], zz[2], zz[3] + .02, zz[4] + .02], [.10, .10, .10, .06, .06]); wide = ss(np.hypot(x, y - j['neck'][1]), .13, .20) * (z < zz[4] + .12) * (part != 'head')   # the collar stays with the chest
    for b in ('neck_01', 'Head'): add(m, {'spine_03': (c[b] * wide * body)[m]}); c[b] = c[b] * (1 - wide)
    belt = j['skf'][2]; down = ss(belt - z, -.02, .55); hem = ss(belt - z, .5, 1.6); knee = j['knee_l'][2]; phi = np.arctan2(x, -(y - j['pelvis'][1])); cf, sl = np.cos(phi), np.sin(phi)
    pan = {'skirt_f': np.maximum(cf, 0) ** 2, 'skirt_b': np.maximum(-cf, 0) ** 2, 'skirt_l': np.maximum(sl, 0) ** 2, 'skirt_r': np.maximum(-sl, 0) ** 2}
    sideL = ss(x, -.16, .16); leg = down * np.interp(z, [0, knee - .35, knee + .1, belt - .25, belt], [.16, .24, .42, .46, 0]); calf = 1 - ss(z, knee - .30, knee + .22)
    for b in c: add(m, {b: (c[b] * body)[m] * (1 - down[m])})
    for b in pan: add(m, {b: (pan[b] * body * down * (1 - leg / np.maximum(down, 1e-6)))[m]})
    for s, k in (('l', sideL), ('r', 1 - sideL)): add(m, {'thigh_' + s: (k * leg * (1 - calf) * body)[m]}); add(m, {'calf_' + s: (k * leg * calf * body)[m]})
    # ---- the crater's lower half and chin open like a jaw
    if 'crater' in J:
        cr = np.array(J['crater']); m = part == 'head'; k = np.zeros(n); fr = ss(-(y - j['jaw'][1]), -.05, .06); k = ss(cr[2] - .015 - z, -.03, .16) * fr * (z > j['chin'][2] - .12); k = k * ss(z, j['chin'][2] - .10, j['chin'][2] - .02); m = m & (k > 0)
        for b in list(W): W[b][m] *= 1 - k[m]
        add(m, {'jaw': k[m]})
    m = part == 'halo'
    for b in list(W): W[b][m] = 0
    add(m, {'halo': 1.0}); return W
def bind(ob, arm, J, part, ease=6, fixed=()):
    me = ob.data; names = [b.name for b in arm.data.bones]; P = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); W = rules(P, J, part); A = np.zeros((len(P), len(names)))
    for b, w in W.items(): A[:, names.index(b)] = w
    A = np.maximum(A, 0); t = A.sum(1); E0 = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E0); E0 = E0.reshape(-1, 2); pt = np.asarray(part, dtype=object); hard_ = np.isin(pt, ('teeth', 'claws_l', 'claws_r')); isl = np.arange(len(P)); e = E0[hard_[E0].all(1)]
    while len(e):
        m = np.minimum(isl[e[:, 0]], isl[e[:, 1]]); new = isl.copy(); np.minimum.at(new, e[:, 0], m); np.minimum.at(new, e[:, 1], m)
        if (new == isl).all(): break
        isl = new
    for i in np.unique(isl[hard_]): k = hard_ & (isl == i); A[k] = A[k].mean(0)   # a tooth or a claw moves in one piece
    t = A.sum(1); assert (t > .01).all(), ('unweighted', int((t < .01).sum()), P[t < .01][:5]); A /= t[:, None]
    # vertices in one place move as one; the whole is eased along the edges
    _, spot = np.unique(np.round(P / 2e-4), axis=0, return_inverse=True); spot = spot.ravel(); ns = spot.max() + 1; cnt = np.bincount(spot, minlength=ns)[:, None]; S = np.zeros((ns, len(names))); np.add.at(S, spot, A); S /= cnt
    E = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E); E = spot[E.reshape(-1, 2)]; E = E[E[:, 0] != E[:, 1]]; deg = np.bincount(E.ravel(), minlength=ns)[:, None]; hard = np.zeros(ns, bool); hard[spot[np.isin(np.asarray(part), ('halo', 'hand_l', 'hand_r', 'claws_l', 'claws_r', 'foot_l', 'foot_r', 'head', 'crater', 'teeth') + tuple(fixed))]] = True
    for _ in range(ease):
        N = np.zeros_like(S); np.add.at(N, E[:, 0], S[E[:, 1]]); np.add.at(N, E[:, 1], S[E[:, 0]]); S = np.where(hard[:, None] | (deg == 0), S, .5 * S + .5 * N / np.maximum(deg, 1))
    A = S[spot]; top = np.argsort(-A, 1)[:, :4]; ob.vertex_groups.clear(); G = [ob.vertex_groups.new(name=n) for n in names]
    for i in range(len(A)):
        w = A[i, top[i]]; w = np.where(w < .01, 0, w); w /= w.sum()
        for k, q in zip(top[i], w):
            if q > 0: G[k].add([i], float(q), 'REPLACE')
    ob.parent = arm; [ob.modifiers.remove(m) for m in list(ob.modifiers)]; ob.modifiers.new('Armature', 'ARMATURE').object = arm; return A
