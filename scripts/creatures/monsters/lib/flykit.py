# Keys a flyer's clips by script and exports the game file. Used from a monster's own script:
#   blender -b --factory-startup -P <name>_clips.py            (HOLLOW_WORK, KIT set; reads work/<name>_rig.blend)
#   import flykit; k = flykit.Kit('seraph', height=1.9, lo=2500); k.clip('idle', 2.0, fn, loop=True, springs=[...]); k.finish()
# fn(k, t, u) poses one frame: t seconds, u 0..1 through the clip. Angles are degrees about the creature's own axes at rest,
# carried along by the parent bone: x + nods forward (a hanging limb swings back), y + tips to its left, z + turns to its left.
# k.both(base, up, back, x) poses the _l and _r bones as mirror images: up raises a wing, back sweeps it backwards.
import bpy, sys, os, json, math, numpy as np
from mathutils import Matrix, Vector, Quaternion
KIT = os.environ.get('KIT', os.path.expanduser('~/kit')); W = os.environ['HOLLOW_WORK'] + '/'
sys.path[:0] = [KIT + '/repo-scripts', KIT + '/repo-scripts/ai3d']
import hollow_rig as R, build as B
FPS = 30
if os.environ.get('FLY_REGIONS'): B.HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'far')   # far mesh keeps the near one's sharp parts
def sharpen(me, deg=75):
    """A thin wing's front and back must not share a normal along the edge, or the light goes out there."""
    for n in ('custom_normal', 'sharp_edge', 'sharp_face'):
        if n in me.attributes: me.attributes.remove(me.attributes[n])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(deg)); me.update()
import inspect; B.sharpen = sharpen; _f = inspect.getsource(B.far_mesh); assert _f.count('me.validate()') == 1; exec(_f.replace('me.validate()', 'me.validate(); sharpen(me)'), B.__dict__)   # between thinning and baking
def rm(ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]] if ax == 'x' else [[c, 0, s], [0, 1, 0], [-s, 0, c]] if ax == 'y' else [[c, -s, 0], [s, c, 0], [0, 0, 1]])
def between(a, b, lim=None):
    """The smallest turn that takes direction a to b (at most lim degrees)."""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); ax = np.cross(a, b); s = np.linalg.norm(ax); g = math.atan2(s, float(a @ b))
    if s < 1e-9: return np.eye(3)
    if lim is not None: g = min(g, math.radians(lim))
    x, y, z = ax / s; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + math.sin(g) * K + (1 - math.cos(g)) * K @ K
ease = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, x)))
def ramp(a, b, t): return ease((t - a) / (b - a))
def wave(u, n=1, ph=0): return math.sin(2 * math.pi * (n * u + ph))     # n whole beats a clip, so it loops
class Kit:
    def __init__(self, key, height, lo=2500, far=True):
        self.key, self.height = key, height; bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); sc = bpy.context.scene; sc.render.fps = FPS; sc.render.fps_base = 1; sc.render.bake.use_clear = False   # far_mesh tells hit from missed by alpha: clearing first makes all of it opaque
        self.arm = arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); self.mesh = m = next(o for o in bpy.data.objects if o.type == 'MESH')
        R.flatten(arm, [m], []); b0 = arm.data.bones[0].head_local; zs = min(v.co.z for v in m.data.vertices)
        for o in (arm, m): o.matrix_world = Matrix.Translation((-b0.x, -b0.y, -zs)) @ o.matrix_world
        R.select_only([arm, m]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); m.name = m.data.name = key; m.data.validate()
        self.lod = [B.far_mesh(m, lo, key + '_lod')] if far else []; R.log('tris', R.tris([m]), 'lod', R.tris(self.lod) if far else 0)
        for im in [n.image for o in self.lod for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and '_lod_col' in n.image.name]:   # where the far mesh bridges a notch no ray met anything: the colour beside it, not black
            w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); q = px.reshape(h, w, 4); hole = (np.abs(q[..., :3] - .05) < .006).all(-1); n0 = int(hole.sum())
            grow = hole.copy(); [grow.__ior__(np.roll(hole, d, ax)) for ax in (0, 1) for d in (1, -1)]; hole = grow   # the rim is half black
            for _ in range(300):
                if not hole.any(): break
                s = np.zeros((h, w, 4), np.float32)
                for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(q, d, ax); ok = ~np.roll(hole, d, ax); s[..., :3] += r[..., :3] * ok[..., None]; s[..., 3] += ok
                f = hole & (s[..., 3] > 0); q[f, :3] = s[f, :3] / s[f, 3:]; hole = hole & ~f
            im.pixels.foreach_set(px); im.pack(); R.log('far mesh: texels no ray reached', n0)
        for im in [n.image for o in self.lod for n in o.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and '_lod_nrm' in n.image.name]:   # a bump that points into the body came from the far side of a thin part: black in the light
            px = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); q = px.reshape(-1, 4); bad = q[:, 2] < .6; q[bad, :3] = (.5, .5, 1); im.pixels.foreach_set(px); im.pack(); R.log('far mesh: normals facing inwards', round(float(bad.mean()), 4))
        for o in [m] + self.lod:   # thinning the mesh mixes weights: four a vertex, no more
            R.select_only([o]); bpy.context.view_layer.objects.active = o; bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        bs = list(arm.data.bones); self.names = [b.name for b in bs]; self.i = {n: j for j, n in enumerate(self.names)}; self.par = [self.i[b.parent.name] if b.parent else -1 for b in bs]
        self.H = np.array([b.head_local[:] for b in bs]); self.T = np.array([b.tail_local[:] for b in bs]); self.rest = np.array([np.array(b.matrix_local.to_3x3()) for b in bs])
        for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
        self.acts, self.speeds, self.closed = [], {}, {}
    # -- posing one frame
    def rot(self, bone, x=0, y=0, z=0):
        """Adds a turn: nod x, then tip y, then turn z."""
        if bone not in self.i: raise KeyError(bone)
        j = self.i[bone]; self.D[j] = rm('z', z) @ rm('y', y) @ rm('x', x) @ self.D[j]
    def both(self, base, up=0, back=0, x=0, odd=0):
        """Mirror images; odd: how many degrees higher the left one is than the right (nothing dying is symmetrical)."""
        for s, k in (('_l', 1), ('_r', -1)): self.rot(base + s, x=x, y=-k * (up + k * odd / 2), z=k * back)
    def move(self, bone, x=0, y=0, z=0): self.L[self.i[bone]] += (x, y, z)
    # -- one clip
    def clip(self, name, seconds, fn, loop=False, springs=(), speed=0, wind=(0, 0, 0), ground=None, drape=()):
        """springs: [(bone, stiffness, damping, limit degrees)] parents first: those bones trail behind the motion (stiffness
        ~30 limp .. 300 taut, damping ~4 swinging .. 25 dead). wind: a steady push on them in m/s2 (flight: (0, 15, 0) = backwards).
        ground: (t0, t1) for a death: by t1 the lowest point is on z = 0 and stays there. drape: [(bone, height, t0, t1)] parents first: limbs that sink onto that ground."""
        n = max(2, round(seconds * FPS)); F = n + 1; nb = len(self.names); DD = np.empty((F, nb, 3, 3)); LL = np.zeros((F, nb, 3))
        for f in range(F):
            self.D = np.array([np.eye(3)] * nb); self.L = np.zeros((nb, 3)); u = f / n
            fn(self, f / FPS, (0 if loop and f == n else u)); DD[f] = self.D; LL[f] = self.L
        if springs: DD = self._spring(DD, LL, springs, loop, np.array(wind, float))
        if ground: self._ground(DD, LL, ground, drape)
        if loop: DD[-1] = DD[0]; LL[-1] = LL[0]
        self._write(name, DD, LL); self.speeds[name] = speed; self.closed[name] = loop; return DD, LL
    def _fk(self, D, L, want=None):
        A = np.empty_like(D); X = np.empty((len(D), 3))
        for b in range(len(D)):
            p = self.par[b]
            if p < 0: A[b] = D[b]; X[b] = self.H[b] + L[b]
            else: X[b] = X[p] + A[p] @ (self.H[b] - self.H[p] + L[b]); A[b] = A[p] @ D[b]
        return A, X
    def _spring(self, DD, LL, springs, loop, wind):
        F = len(DD); out = DD.copy(); S = [(self.i[n], k, c, lim) for n, k, c, lim in springs]; sub = 6; dt = 1 / FPS / sub; st = {}; g = np.array([0, 0, -9.8]); passes = 4 if loop else 1
        for ps in range(passes):
            for f in range(ps > 0, F):
                D = DD[f].copy(); done = {}
                for b, k, c, lim in S:
                    A, X = self._fk(D, LL[f]); p = self.par[b]; v0 = self.T[b] - self.H[b]; ln = np.linalg.norm(v0); goal = X[b] + A[b] @ v0
                    if b not in st: st[b] = [goal.copy(), np.zeros(3), goal.copy(), X[b].copy()]
                    x, v, g0, h0 = st[b]
                    for s in range(sub):
                        w = (s + 1) / sub; gg = g0 + (goal - g0) * w; hh = h0 + (X[b] - h0) * w; v = v + (k * (gg - x) - c * v + (g + wind) * .35) * dt; q = x + v * dt; r = q - hh; q = hh + r / np.linalg.norm(r) * ln; v = (q - x) / dt; x = q
                    turn = between(A[b] @ v0, x - X[b], lim); st[b] = [x, v, goal, X[b].copy()]; D[b] = A[p].T @ turn @ A[p] @ D[b] if p >= 0 else turn @ D[b]
                out[f] = D
        return out
    def _low(self, D, L, bones=None):   # the lowest skin of the body, or of some bones
        if not hasattr(self, 'V'):
            me = self.mesh.data; g = {v.index: self.i.get(v.name, 0) for v in self.mesh.vertex_groups}; self.V = np.array([v.co[:] for v in me.vertices]); self.WW = np.zeros((len(self.V), len(self.names)))
            for v in me.vertices:
                for e in v.groups: self.WW[v.index, g[e.group]] += e.weight
            self.WW /= self.WW.sum(1, keepdims=True)
        A, X = self._fk(D, L); z = np.einsum('vb,vb->v', self.WW, np.einsum('bj,vbj->vb', A[:, 2], self.V[:, None] - self.H[None]) + X[:, 2]); return z.min() if bones is None else z[self.WW[:, [self.i[b] for b in bones]].sum(1) > .5].min()
    def _ground(self, DD, LL, ground, drape):
        limbs = {b for b, *_ in drape}; trunk = [n for n in self.names if n not in limbs]
        for f in range(len(DD)):
            t = f / FPS; w = ramp(*ground, t)
            if w <= 0: continue
            D, L = DD[f], LL[f]; floor = self._low(D, L, trunk)
            for n, r, t0, t1 in drape:
                b, k = self.i[n], ramp(t0, t1, t)
                if k <= 0: continue
                A, X = self._fk(D, L); p = self.par[b]; v = A[b] @ (self.T[b] - self.H[b]); ln = np.linalg.norm(v); q = v / ln; z = np.clip((floor + r - X[b][2]) / ln, -.96, .96); h = np.array([q[0], q[1], 0]); h /= np.linalg.norm(h) + 1e-9
                turn = between(q, q * (1 - k) + np.array([*(h[:2] * math.sqrt(1 - z * z)), z]) * k); D[b] = A[p].T @ turn @ A[p] @ D[b]
                if n.startswith(('wing', 'trail')):   # and the skin turns flat about the bone
                    q = turn @ q; m = turn @ A[b] @ self._flat(b); m = m - q * (m @ q); m /= np.linalg.norm(m); up = np.array([0, 0, 1.]) * (1 if m[2] >= 0 else -1); up = up - q * (up @ q); up /= np.linalg.norm(up) + 1e-9; a = math.atan2(np.cross(m, up) @ q, m @ up) * k
                    K = np.array([[0, -q[2], q[1]], [q[2], 0, -q[0]], [-q[1], q[0], 0]]); D[b] = A[p].T @ (np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K) @ A[p] @ D[b]
            L[0, 2] -= w * self._low(D, L)
    def _flat(self, b):   # which way the skin of a wing bone faces at rest
        q = self.V[self.WW[:, b] > .4]; return np.linalg.svd(q - q.mean(0), full_matrices=False)[2][2]
    def _write(self, name, DD, LL):
        arm = self.arm; ad = arm.animation_data or arm.animation_data_create()
        if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
        act = bpy.data.actions.new(name); act.use_fake_user = True; ad.action = act; arm.pose.bones[0].keyframe_insert('rotation_quaternion', frame=0); F = len(DD); fr = np.arange(F, dtype=np.float32)
        def curve(path, i, vals, grp):
            fc = act.fcurves.find(path, index=i) or act.fcurves.new(path, index=i, action_group=grp); fc.keyframe_points.clear(); fc.keyframe_points.add(F); fc.keyframe_points.foreach_set('co', np.stack([fr, vals], 1).astype(np.float32).ravel()); fc.keyframe_points.foreach_set('interpolation', [1] * F); fc.update()
        for b, n in enumerate(self.names):
            q = []; last = None
            for f in range(F):
                x = Matrix((self.rest[b].T @ DD[f, b] @ self.rest[b]).tolist()).to_quaternion()
                if last and x.dot(last) < 0: x.negate()
                last = x; q.append(x[:])
            q = np.array(q)
            for i in range(4): curve(f'pose.bones["{n}"].rotation_quaternion', i, q[:, i], n)
            if np.abs(LL[:, b]).max() > 1e-6:
                l = LL[:, b] @ self.rest[b]
                for i in range(3): curve(f'pose.bones["{n}"].location', i, l[:, i], n)
        ad.action = None
        for pb in arm.pose.bones: pb.matrix_basis = Matrix()
        self.acts.append(act)
    def finish(self, export=True):
        arm, m = self.arm, self.mesh; R.stretch_report(arm, [m], self.acts, samples=9)
        for act in self.acts:   # a loop must close
            if self.closed[act.name]:
                gap = max(abs(fc.keyframe_points[0].co[1] - fc.keyframe_points[-1].co[1]) for fc in act.fcurves); assert gap < 1e-4, (act.name, gap)
        R.tag(arm, creature=self.key, height=self.height, speeds=self.speeds); arm.animation_data.action = None; h = arm.data.bones.get('Head')
        if h: R.log('HEAD', tuple(round(x, 4) for x in h.head_local))
        for o in list(bpy.data.objects):
            if o not in [arm, m] + self.lod: bpy.data.objects.remove(o, do_unlink=True)
        bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{self.key}_built.blend')
        if export: R.export(W + f'build/{self.key}.glb', arm, [m] + self.lod, self.acts)
# -- wings
def stroke(p, down=.42):
    """Where a wing stands in its beat: 1 raised .. -1 swept down. It comes down hard and goes up slower. p in beats."""
    p %= 1; return math.cos(math.pi * p / down) if p < down else -math.cos(math.pi * (p - down) / (1 - down))
def rising(p, down=.42):
    """0 on the way down, up to 1 halfway up (the wing folds then)."""
    p %= 1; return 0 if p < down else math.sin(math.pi * (p - down) / (1 - down))
def beats(amps, u):
    """Uneven beats over a loop: amps = strength of each. Returns (phase in beats, strength now, eased from one beat to the next)."""
    n = len(amps); x = (u % 1) * n; i = int(x) % n; f = x - int(x); a = amps[i]; b = amps[(i + 1) % n]; return x, a + (b - a) * ease((f - .55) / .45)
def heave(amps, height, F=240, sag=.15):
    """How the body rides on those beats: thrown up by every downstroke, sinking between (periodic; metres). Returns a function of u."""
    acc = np.array([(lambda p, a: a * max(0, math.sin(math.pi * min(1, (p % 1) / .42))))(*beats(amps, i / F)) for i in range(F)]); f = np.fft.rfft(acc - acc.mean()); w = np.fft.rfftfreq(F, 1 / F) * 2 * np.pi
    f[1:] = f[1:] / -(w[1:] ** 2 + sag * (2 * np.pi) ** 2); f[0] = 0; z = np.fft.irfft(f, F); z *= height / np.ptp(z); return lambda u: float(np.interp((u % 1) * F, np.arange(F + 1), np.r_[z, z[0]]))
def jerk(t, at, up=.05, hold=.2, down=.5):
    """0 -> 1 in `up` seconds at time `at`, held, then let go slowly: the sudden move of something that had been still."""
    return ramp(at, at + up, t) - ramp(at + up + hold, at + up + hold + down, t)
def tremble(t, hz=17, seed=0): return (math.sin(t * hz * 6.283 + seed) + .6 * math.sin(t * hz * 1.73 * 6.283 + seed * 2.1)) / 1.6   # for one-shot clips only (does not loop)
