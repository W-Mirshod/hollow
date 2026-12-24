# blender -b --factory-startup -P build4.py -- <name> [clip,clip] [nolod] : a four-legged creature's clips and far mesh.
# Reads $HOLLOW_WORK/work/<name>_rig.blend (autorig.py) and <folder>/<name>_clips.py, which gives:
#   NAME, HEIGHT, LO (far mesh triangles), LEGS (quad.Rig's), REST (a pose of the bound skeleton that becomes the new rest, or None),
#   clips(rig) -> [(name, frames, pose function, options)], options: loop, speed (m/s), floor ('lift' = never under the floor,
#   'lay' = also settle on it over the last third, None = leave), and optionally fix(mesh, arm) for weights and
#   trim(mesh) for its shape. A clip with rest={part: weight} and land=frame is a body that must come to lie on the floor by itself.
import bpy, sys, os, json, importlib.util, numpy as np
Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q, os.environ['AI3D'], os.path.dirname(os.environ['AI3D'])]
import quad, hollow_rig as R
from mathutils import Matrix, Vector
W = os.environ['HOLLOW_WORK'] + '/'; a = sys.argv[sys.argv.index('--') + 1:]; key = a[0]; only = set(a[1].split(',')) if len(a) > 1 and a[1] != '-' else None
sp = importlib.util.spec_from_file_location('c', f'{Q}/{key}_clips.py'); C = importlib.util.module_from_spec(sp); sp.loader.exec_module(C)
bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); sc = bpy.context.scene; sc.render.fps = 30; sc.render.fps_base = 1
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); m = next(o for o in bpy.data.objects if o.type == 'MESH'); R.flatten(arm, [m], []); m.name = m.data.name = key
if hasattr(C, 'fix'): C.fix(m, arm)
if C.REST:   # the bound pose is the picture's; straighten it, then let that be the rest
    r = quad.Rig(arm, C.LEGS); r.clip('rest', 1, lambda i: C.REST(r) if callable(C.REST) else C.REST); act = bpy.data.actions['rest']; arm.animation_data.action = act; arm.animation_data.action_slot = act.slots[0]; sc.frame_set(1)
    R.select_only([m]); [bpy.ops.object.modifier_copy(modifier=x.name) for x in list(m.modifiers)[:1]]; bpy.ops.object.modifier_apply(modifier=m.modifiers[0].name)
    R.select_only([arm]); bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT'); arm.animation_data.action = None; bpy.data.actions.remove(act)
    for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    if m.data.has_custom_normals: R.select_only([m]); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    m.data.polygons.foreach_set('use_smooth', [True] * len(m.data.polygons)); m.data.update()
if hasattr(C, 'trim'): C.trim(m); m.data.update()   # small dents and spikes, in the final standing pose
rig = quad.Rig(arm, C.LEGS); co = np.empty(len(m.data.vertices) * 3, np.float32); m.data.vertices.foreach_get('co', co); print('REST box', co.reshape(-1, 3).min(0).round(3), co.reshape(-1, 3).max(0).round(3))
lo = []
if 'nolod' not in a: import build; m.data.validate(); lo = [build.far_mesh(m, C.LO, key + '_lod')]
R.log('tris', R.tris([m]), 'lod', R.tris(lo) if lo else 0, 'bones', len(arm.data.bones))
# skinning in numpy (faster than evaluating the mesh): the lowest point and the feet's slide, frame by frame
P = co.reshape(-1, 3).astype(float); nb = [b.name for b in arm.data.bones]; Wt = np.zeros((len(P), len(nb))); gi = {g.index: nb.index(g.name) for g in m.vertex_groups if g.name in nb}
for v in m.data.vertices:
    for g in v.groups:
        if g.group in gi: Wt[v.index, gi[g.group]] = g.weight
Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9); sub = np.arange(0, len(P), 2)
def low(pose):
    D, pos = rig.solve(pose); z = np.zeros(len(sub))
    for k, n in enumerate(nb): z += Wt[sub, k] * ((P[sub] - rig.H[n]) @ D[n][2] + pos[n][2])
    return z.min()
# a dead body rests on its trunk: from the moment it lands, a small least-squares fit bends it until the parts named in `rest` lie on the floor and nothing is under it
dom = [nb[k] for k in Wt[sub].argmax(1)]; part_of = lambda *ns: np.array([d in ns for d in dom]); TRUNK = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r')
KN = ['z', 'rot.0', 'rot.2'] + [f'{b}.{a}' for b in ('spine_02', 'spine_03', 'neck_01', 'tail_01', 'tail_02') for a in (0, 1)] + [f'{l}.{k}' for l in C.LEGS for k in ('up', 'hang', 'swivel')]
UN = np.array([.3 if k == 'z' or k.endswith('.up') else 25. for k in KN])   # one unit of each knob: metres or degrees
def bent(q, x):
    q = dict(q); v = dict(zip(KN, x * UN)); a, b, c = q.get('pos', (0, 0, 0)); q['pos'] = (a, b, c + v['z'])
    for b in ('rot', 'spine_02', 'spine_03', 'neck_01', 'tail_01', 'tail_02'): e = list(q.get(b, (0, 0, 0))); q[b] = tuple(e[i] + v.get(f'{b}.{i}', 0) for i in range(3))
    for l in C.LEGS: q[l] = dict(q[l], up=q[l].get('up', 0) + v[l + '.up'], hang=q[l].get('hang', 60) + v[l + '.hang'], swivel=q[l].get('swivel', 0) + v[l + '.swivel'])
    return q
def heights(pose):
    D, pos = rig.solve(pose); z = np.zeros(len(sub))
    for k, n in enumerate(nb): z += Wt[sub, k] * ((P[sub] - rig.H[n]) @ D[n][2] + pos[n][2])
    return z
groups = {n: part_of(n) for n in nb}; groups['trunk'] = part_of(*TRUNK); groups['chest'] = part_of('spine_03', 'clavicle_l', 'clavicle_r'); groups = {k: v for k, v in groups.items() if v.any()}
def fit(q, x, x0, rest, it=14):
    def res(x):
        z = heights(bent(q, x)); return np.array([w * z[groups[k]].min() for k, w in rest.items()] + [12 * min(0, z[g].min() + .008) for g in groups.values()] + list(.09 * x) + list(.05 * (x - x0)))
    lam = 1e-3; r = res(x); f = r @ r
    for _ in range(it):
        J = np.stack([(res(x + d) - r) / 1e-3 for d in np.eye(len(x)) * 1e-3], 1); A = J.T @ J; dx = -np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-6), J.T @ r); y = x + np.clip(dx, -.6, .6); ry = res(y)
        if ry @ ry < f: gain = f - ry @ ry; x, r, f = y, ry, ry @ ry; lam = max(1e-6, lam / 4)
        else: gain = 1; lam *= 6
        if gain < 1e-6: break
    return x
def settle(pose, frames, land, rest):
    ks = list(range(frames, land, -3)) + [land]; X = {}; x = np.zeros(len(KN))
    for i in ks: x = fit(pose(i), x.copy(), x.copy(), rest, 30 if i == frames else 8); X[i] = x
    kk = sorted(X); T = np.arange(frames + 1); A = np.stack([np.interp(T, kk, [X[k][j] for k in kk]) for j in range(len(KN))], 1); A *= np.array([quad.ss(land - 13, land, t) for t in T])[:, None]
    q = lambda i: bent(pose(i), A[i]); up = np.zeros(frames + 1)
    for i in T:   # on the way down only the parts the body carries may push it up; a planted hand stays where it stands
        p = q(i); z = heights(p); own = np.ones(len(sub), bool)
        for l, L in C.LEGS.items():
            if p[l].get('rel', 0) < .5: own &= ~part_of(*[b for b in L['chain'][1:] if b])
        up[i] = max(0, -z[own].min() - .012)
    up = np.array([up[max(0, i - 2):i + 3].max() for i in T]); up = np.convolve(np.pad(up, 2, mode='edge'), np.ones(5) / 5, 'valid')
    def g(i): p = q(i); a, b, c = p['pos']; p['pos'] = (a, b, c + up[i]); return p
    def raised(p, ds):
        p = dict(p)
        for l, d in ds.items(): r = p[l].get('rel', 0); x, y, z = p[l]['ball']; p[l] = dict(p[l], up=p[l].get('up', 0) + d) if r > .5 else dict(p[l], ball=(x, y, z + d / (1 - r + r * r)), up=p[l].get('up', 0) + d * r / (1 - r + r * r))
        return p
    PAW = {l: part_of(*[b for b in L['chain'][3:] if b]) for l, L in C.LEGS.items()}; H = {l: np.zeros(frames + 1) for l in C.LEGS}
    for i in T:   # a paw that turns over on the way down is lifted clear of the floor
        for _ in range(4):
            z = heights(raised(g(i), {l: H[l][i] for l in H}))
            for l in H: H[l][i] += max(0, -z[PAW[l]].min() - .008)
    for l in H: m3 = np.array([H[l][max(0, i - 1):i + 2].max() for i in T]); H[l] = np.convolve(np.pad(m3, 1, mode='edge'), np.ones(3) / 3, 'valid')
    print('   paws lifted', {l: round(float(v.max()), 3) for l, v in H.items()}); f = lambda i: raised(g(i), {l: H[l][i] for l in H})
    z = heights(f(frames)); print('   lies on', {k: round(float(z[g].min()), 3) for k, g in groups.items()}); lw = [heights(f(i)).min() for i in T]; print('   deepest', round(min(lw), 3), 'at frame', int(np.argmin(lw)), 'lift', round(up.max(), 3)); return f
acts = []; speeds = {}; book = {}
for name, frames, pose, opt in C.clips(rig):
    if only and name not in only: continue
    f = pose
    if opt.get('rest'): f = settle(pose, frames, opt['land'], opt['rest'])
    elif opt.get('floor'):
        off = np.array([max(0, -low(pose(i))) if opt['floor'] == 'lift' or i < frames * .6 else -low(pose(i)) for i in range(frames + 1)])
        if opt['floor'] == 'lay': k = np.clip((np.arange(frames + 1) / frames - .6) / .2, 0, 1); lowest = np.array([-low(pose(i)) for i in range(frames + 1)]); off = np.maximum(0, lowest) * (1 - k) + lowest * k
        pad = np.pad(off, 2, mode='wrap' if opt.get('loop') else 'edge'); off = np.convolve(pad, np.ones(5) / 5, 'valid')
        def f(i, off=off, pose=pose): q = dict(pose(i)); x, y, z = q.get('pos', (0, 0, 0)); q['pos'] = (x, y, z + off[i]); return q
    acts.append(rig.clip(name, frames, f, opt.get('loop', False))); speeds[name] = round(float(opt.get('speed', 0)), 3); book[name] = dict(frames=frames, seconds=round(frames / 30, 3), loop=bool(opt.get('loop')), speed=speeds[name], floor=opt.get('floor'), deep=bool(opt.get('deep')))
    if opt.get('deep'): print('   highest point of', name, 'at the start', round(max(heights(f(0))), 3))
    ls = [low(f(i)) for i in range(0, frames + 1, 3)]; print('   lowest point', round(min(ls), 3), '..', round(max(ls), 3), 'speed', speeds[name])
R.stretch_report(arm, [m], acts) if hasattr(R, 'stretch_report') else None
if not only: json.dump(dict(name=key, height=C.HEIGHT, fps=30, made_by=key + '_clips.py through build4.py and quad.py (no motion capture)', clips=book), open(W + f'build/{key}.clips.json', 'w'), indent=1)
R.tag(arm, creature=key, height=C.HEIGHT, speeds=speeds)
for o in list(bpy.data.objects):
    if o not in [arm, m] + lo: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{key}_built.blend')
if lo: R.export(W + f'build/{key}.glb', arm, [m] + lo, acts)
