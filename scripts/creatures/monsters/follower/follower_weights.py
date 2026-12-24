# blender -b <rig.blend> -P follower_weights.py -- out.blend : autorig.py's weights, put right by region:
# the skull one hard piece, the collar on the chest and not on the neck, the coat's skirts on two bones of their own (the back half shared
# with the pelvis, so it never stretches between the legs), trousers on the legs, fingers on theirs, cuffs hard on the forearm.
import bpy, sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); out = sys.argv[sys.argv.index('--') + 1]
K = json.load(open(HERE + '/follower_weights.json')); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = max([o for o in bpy.data.objects if o.type == 'MESH' and any(x.type == 'ARMATURE' for x in o.modifiers)], key=lambda o: len(o.data.vertices)); me = m.data; B = arm.data.bones
P = np.array([v.co for v in me.vertices]); n = len(P); names = [b.name for b in B]; ix = {b: i for i, b in enumerate(names)}; W = np.zeros((n, len(names))); gn = {g.index: g.name for g in m.vertex_groups}
for v in me.vertices:
    for g in v.groups:
        if gn[g.group] in ix: W[v.index, ix[gn[g.group]]] = g.weight
J = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in B}; x, y, z = P.T; side = {'l': 1, 'r': -1}
def ss(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def seg(P, a, b): d = b - a; u = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - u[:, None] * d, axis=1), u
def give(mask, d):
    """Blend the weights towards {bone: share} by mask (0..1)."""
    global W; T = np.zeros_like(W)
    for b, w in d.items(): T[:, ix[b]] = w
    W = W * (1 - mask[:, None]) + T * mask[:, None]
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
# --- legs: which leg a point can belong to at all
low = z < J['thigh_l'][0][2] + .12
for s in 'lr':
    o = [ix[b + ('_r' if s == 'l' else '_l')] for b in ('thigh', 'calf', 'foot', 'ball')]; wrong = low & (x * side[s] > .015); f = W[np.ix_(wrong, o)]; W[np.ix_(wrong, o)] = 0; W[np.ix_(wrong, [ix[b + '_' + s] for b in ('thigh', 'calf', 'foot', 'ball')])] += f
# the belly is not moved by the thighs: above the hip joints they let go to the pelvis
up = ss(z, J['thigh_l'][0][2] - .02, J['thigh_l'][0][2] + .09)
for s in 'lr': k = ix['thigh_' + s]; W[:, ix['pelvis']] += W[:, k] * up; W[:, k] *= 1 - up
# --- the skirts
zt, zh = K['coat_top'], K['coat_hem']; coatness = np.zeros(n); ay = np.abs(x)
for s in 'lr':
    a, k = J['thigh_' + s]; c, _ = J['calf_' + s][0], 0; d, u = seg(P, a, c); r = np.interp(u, *K['leg_radius']); mine = x * side[s] > -.02
    away = ss(d - r, 0, K['coat_gap']); coatness = np.where(mine, away, coatness)
front = 1 - ss(y, K['front_y'][0], K['front_y'][1]); open_ = (1 - ss(ay, K['opening'][0], K['opening'][1])) * front   # the gap in front, where trousers show
coatness *= (1 - open_); arm_ = np.zeros(n, bool)
for s in 'lr':
    for b in ('lowerarm', 'hand'): d, _ = seg(P, *J[f'{b}_{s}']); arm_ |= (d < K['arm_radius']) & (x * side[s] > K['arm_x'])
zone = (z > zh - .16) & (z < zt + .12) & ~arm_; coatness = np.where(zone, coatness, 0) * ss(z, zh - .16, zh - .02)
drop = ss(zt - z, 0, K['ramp']); back = ss(y, K['back_y'][0], K['back_y'][1]); left = ss(x, -K['mid'], K['mid']); hold = drop * (1 - K['back_hold'] * back)
T = np.zeros_like(W); T[:, ix['pelvis']] = 1 - hold; T[:, ix['coat_l']] = hold * left; T[:, ix['coat_r']] = hold * (1 - left); up = ss(z, zt - .02, zt + .12); W = W * (1 - (coatness * (1 - up))[:, None]) + T * (coatness * (1 - up))[:, None]
# legs hidden in the hips: thighs let go of the coat above their joints
print('coat verts', int((coatness > .5).sum()), 'leg-like in zone', int((zone & (coatness < .5)).sum()))
# --- skull, neck, collar
hz = np.interp(y, [K['chin_y'], K['nape_y']], [K['chin_z'], K['nape_z']]); rad = np.hypot(x, y - np.interp(z, [J['neck_01'][0][2], J['Head'][0][2]], [J['neck_01'][0][1], J['Head'][0][1]])); nk = rad < np.interp(z, *K['neck_radius'])
skull = ss(z, hz - .012, hz + .012) * (np.abs(x) < K['head_x']); zn, zs = J['Head'][0][2], J['neck_01'][0][2]
inner = nk & (z > zs - .16) & (skull < 1); t = ss(z, zs - .07, zs + .06); t2 = ss(z, hz - .10, hz - .005)
Tn = np.zeros_like(W); Tn[:, ix['spine_03']] = 1 - t; Tn[:, ix['neck_01']] = t * (1 - t2); Tn[:, ix['Head']] = t * t2; W[inner] = Tn[inner]
col = ~nk & (z > zs - .10) & (skull < .5) & (np.abs(x) < K['collar_x']); hd = W[:, ix['Head']] + W[:, ix['neck_01']]; W[col, ix['Head']] = 0; W[col, ix['neck_01']] = 0; W[col, ix['spine_03']] += hd[col]
give(skull, {'Head': 1})
# --- hands: cuff on the forearm, fingers past the knuckles
for s in 'lr':
    w0, w1 = J['hand_' + s]; d = (w1 - w0) / np.linalg.norm(w1 - w0); u = (P - w0) @ d; hx = (x * side[s] > K['hand_x']) & (z < w0[2] + .10) & (z > .75); k0 = (J['fingers_' + s][0] - w0) @ d
    a = ss(u, *K['wrist']); f = ss(u, k0 + K['knuckle'][0], k0 + K['knuckle'][1]); M = np.zeros_like(W); M[:, ix['lowerarm_' + s]] = 1 - a; M[:, ix['hand_' + s]] = a * (1 - f); M[:, ix['fingers_' + s]] = a * f; e = hx & (u > K['wrist'][0] - .05); W[e] = M[e]
# --- smooth a little over the skin (not across the skull, the cuffs or the opening of the coat)
e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); deg = np.bincount(e.ravel(), minlength=n)[:, None]; hard = (skull > .99) | (coatness < .5) & zone
for _ in range(K['smooth']):
    N = np.zeros_like(W); np.add.at(N, e[:, 0], W[e[:, 1]]); np.add.at(N, e[:, 1], W[e[:, 0]]); W = np.where((deg > 0) & ~hard[:, None], .6 * W + .4 * N / np.maximum(deg, 1), W)
keep = np.argsort(-W, 1)[:, :4]
for g in list(m.vertex_groups): m.vertex_groups.remove(g)
G = [m.vertex_groups.new(name=b) for b in names]
for i in range(n):
    w = W[i, keep[i]]; w = np.where(w < .01, 0, w); w /= w.sum()
    for j, k in zip(keep[i], w):
        if k > 0: G[j].add([i], float(k), 'REPLACE')
for b in B: b.use_deform = True
print('share per bone', {b: int((W[:, i] > .5).sum()) for b, i in ix.items()}); bpy.ops.wm.save_as_mainfile(filepath=out)
