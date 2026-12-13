# The Hollow creature pipeline: shared helpers for Blender 4.5 (blender -b --factory-startup --python <script>).
# Loads a rigged creature, stands it up (Z up, facing -Y, feet on the ground, metres), retargets clips from
# reference skeletons (Quaternius UAL1/UAL2, CC0; 100STYLE mocap, CC BY 4.0) onto the creature's own bones, and
# exports one GLB with the mesh, its skin and every clip by name.
import bpy, re, math, os, sys
from mathutils import Matrix, Vector, Quaternion

FPS = 30
SPEEDS = {}      # clip -> ground speed (m/s) of the creature playing it at 1x (travel of the source, scaled by leg length)

# ---------------------------------------------------------------- canonical skeleton (UAL2 names)
SPINE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']
ARM = ['clavicle', 'upperarm', 'lowerarm', 'hand']
LEG = ['thigh', 'calf', 'foot', 'ball']
FING = [f + '_0' + str(i) for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
CANON = SPINE + [b + '_' + s for s in 'lr' for b in ARM + LEG + FING]
# Bones that follow the source's world rotation change from rest (keep the creature's own posture) vs bones that
# point the same way as the source's (limbs: an A-posed arm still hangs where the source's T-posed arm hangs).
POSTURE = set(SPINE + ['clavicle_l', 'clavicle_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'])
PARENT = {'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'Head': 'neck_01'}
for s in 'lr':
    PARENT.update({'clavicle_' + s: 'spine_03', 'upperarm_' + s: 'clavicle_' + s, 'lowerarm_' + s: 'upperarm_' + s,
                   'hand_' + s: 'lowerarm_' + s, 'thigh_' + s: 'pelvis', 'calf_' + s: 'thigh_' + s, 'foot_' + s: 'calf_' + s,
                   'ball_' + s: 'foot_' + s})
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        PARENT[f'{f}_01_{s}'] = 'hand_' + s; PARENT[f'{f}_02_{s}'] = f'{f}_01_{s}'; PARENT[f'{f}_03_{s}'] = f'{f}_02_{s}'

# Source maps: canonical -> source bone name.
UAL2 = {c: c for c in CANON}
UAL1 = {'pelvis': 'DEF-hips', 'spine_01': 'DEF-spine.001', 'spine_02': 'DEF-spine.002', 'spine_03': 'DEF-spine.003',
        'neck_01': 'DEF-neck', 'Head': 'DEF-head'}
for s, S in (('l', 'L'), ('r', 'R')):
    UAL1.update({'clavicle_' + s: 'DEF-shoulder.' + S, 'upperarm_' + s: 'DEF-upper_arm.' + S, 'lowerarm_' + s: 'DEF-forearm.' + S,
                 'hand_' + s: 'DEF-hand.' + S, 'thigh_' + s: 'DEF-thigh.' + S, 'calf_' + s: 'DEF-shin.' + S,
                 'foot_' + s: 'DEF-foot.' + S, 'ball_' + s: 'DEF-toe.' + S})
    for f in ('index', 'middle', 'ring', 'pinky'):
        for i in (1, 2, 3): UAL1[f'{f}_0{i}_{s}'] = f'DEF-f_{f}.0{i}.{S}'
    for i in (1, 2, 3): UAL1[f'thumb_0{i}_{s}'] = f'DEF-thumb.0{i}.{S}'
STYLE = {'pelvis': 'Hips', 'spine_01': 'Chest', 'spine_02': 'Chest3', 'spine_03': 'Chest4', 'neck_01': 'Neck', 'Head': 'Head'}
for s, S in (('l', 'Left'), ('r', 'Right')):
    STYLE.update({'clavicle_' + s: S + 'Collar', 'upperarm_' + s: S + 'Shoulder', 'lowerarm_' + s: S + 'Elbow', 'hand_' + s: S + 'Wrist',
                  'thigh_' + s: S + 'Hip', 'calf_' + s: S + 'Knee', 'foot_' + s: S + 'Ankle', 'ball_' + s: S + 'Toe'})


def log(*a):
    print('[rig]', *a, flush=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS; sc.render.fps_base = 1


def strip(name):
    """Sketchfab's exporter suffixes node names (_012); drop that for matching."""
    return re.sub(r'_\d+$', '', name)


def objects_under(root):
    out = [root]
    for c in root.children: out += objects_under(c)
    return out


def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arms = [o for o in new if o.type == 'ARMATURE']
    meshes = [o for o in new if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
    return new, arms, meshes


def import_bvh(path):
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=path, global_scale=0.01, frame_start=0, use_fps_scale=False, update_scene_fps=False,
                            update_scene_duration=False, rotate_mode='NATIVE', axis_forward='-Z', axis_up='Y')
    new = [o for o in bpy.data.objects if o not in before]
    return [o for o in new if o.type == 'ARMATURE'][0]


def bvh_source(path):
    """A 100STYLE take (cut by bvhcut.py) as a Source at 60 fps; its floor is under the rest toes."""
    arm = import_bvh(path)
    smap = {c: n for c, n in STYLE.items() if n in arm.data.bones}
    frame = stand_source(arm, smap)
    toe = min((frame @ arm.matrix_world @ arm.data.bones[smap[k]].matrix_local).translation.z for k in ('ball_l', 'ball_r'))
    src = Source(arm, smap, frame, ground=toe - 0.02, fps=60)
    src.action = arm.animation_data.action
    return src


def select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def flatten(arm, meshes, junk):
    """Unparent the armature and its meshes (keeping where they are), bake every transform into them, delete the rest."""
    for o in [arm] + meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in junk:
        if o not in [arm] + meshes: bpy.data.objects.remove(o, do_unlink=True)
    select_only([arm] + meshes)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for m in meshes:
        for mod in m.modifiers:
            if mod.type == 'ARMATURE': mod.object = arm


def bind(arm, meshes):
    """Parent the meshes to the armature for export (every transform is identity by now, so no inverse)."""
    for m in meshes:
        m.parent = arm; m.matrix_parent_inverse = Matrix.Identity(4); m.matrix_basis = Matrix.Identity(4)


def bone(arm, name):
    if name in arm.data.bones: return arm.data.bones[name]
    for b in arm.data.bones:
        if strip(b.name) == name: return b
    return None


def resolve(arm, spec):
    """spec: canonical -> name or [names] (regex on stripped names allowed with 're:'). Returns canonical -> [bone names]."""
    out = {}
    for c, v in spec.items():
        names = v if isinstance(v, (list, tuple)) else [v]
        got = []
        for n in names:
            if n.startswith('re:'):
                rx = re.compile(n[3:])
                got += [b.name for b in arm.data.bones if rx.search(strip(b.name))]
            else:
                b = bone(arm, n)
                if b: got.append(b.name)
                else: log('missing bone', n)
        if got: out[c] = got
    return out


def head_of(arm, name):
    return arm.data.bones[name].head_local.copy()


def stand(arm, meshes, smap, height=None, face=None):
    """Turn so the creature faces -Y with Z up, put its feet on the ground under the pelvis, scale to `height` metres.
    face: force a yaw in degrees instead of reading the legs."""
    pelvis = head_of(arm, smap['pelvis'][0])
    feet = (head_of(arm, smap['foot_l'][0]) + head_of(arm, smap['foot_r'][0])) / 2
    up = (pelvis - feet).normalized()
    left = (head_of(arm, smap['thigh_l'][0]) - head_of(arm, smap['thigh_r'][0]))
    left = (left - up * left.dot(up)).normalized()
    fwd = left.cross(up).normalized()            # facing direction for a creature whose left is `left`
    # target frame: up -> +Z, fwd -> -Y, left -> +X
    src = Matrix((left, -fwd, up)).transposed()   # columns: where +X, +Y, +Z of the target frame are now
    rot = src.transposed().to_4x4()               # inverse of an orthonormal matrix
    if face is not None: rot = Matrix.Rotation(math.radians(face), 4, 'Z') @ rot
    select_only([arm] + meshes)
    for o in [arm] + meshes: o.matrix_world = rot @ o.matrix_world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # feet on the ground, pelvis over the origin
    zs = []
    for m in meshes:
        zs += [(m.matrix_world @ v.co) for v in m.data.vertices]
    lo = min(p.z for p in zs); hi = max(p.z for p in zs)
    p = head_of(arm, smap['pelvis'][0])
    s = (height / (hi - lo)) if height else 1.0
    for o in [arm] + meshes:
        o.matrix_world = Matrix.Scale(s, 4) @ Matrix.Translation((-p.x, -p.y, -lo)) @ o.matrix_world
    select_only([arm] + meshes)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    log('stood up: height', round((hi - lo) * s, 3), 'scale', round(s, 4))
    return (hi - lo) * s


def stand_source(arm, smap):
    """The same frame for a reference skeleton (object-level, rest pose only)."""
    pelvis = head_of(arm, smap['pelvis'])
    feet = (head_of(arm, smap['foot_l']) + head_of(arm, smap['foot_r'])) / 2
    up = (pelvis - feet).normalized()
    left = head_of(arm, smap['thigh_l']) - head_of(arm, smap['thigh_r'])
    left = (left - up * left.dot(up)).normalized()
    fwd = left.cross(up).normalized()
    src = Matrix((left, -fwd, up)).transposed()
    return src.transposed().to_4x4()


def chain_order(arm, names):
    depth = lambda n: (lambda b: 0 if not b.parent else 1 + depth(b.parent.name))(arm.data.bones[n])
    return sorted(names, key=depth)


def leg_length(arm, thigh, foot):
    return (head_of(arm, thigh) - head_of(arm, foot)).length + head_of(arm, foot).z


class Source:
    """A reference skeleton with its clips, evaluated in the target's frame (Z up, facing -Y)."""

    def __init__(self, arm, smap, frame=None, ground=0.0, fps=FPS):
        self.arm, self.map, self.fps = arm, smap, fps
        self.frame = frame if frame is not None else stand_source(arm, smap)   # source armature space -> standard
        self.rest = {}
        for c, n in smap.items():
            if n in arm.data.bones:
                b = arm.data.bones[n]
                m = self.frame @ arm.matrix_world @ b.matrix_local
                m.translation.z -= ground      # rest skeletons that hang from the origin (BVH) stand on the floor
                self.rest[c] = m
        self.hip = (self.rest['thigh_l'].translation - self.rest['foot_l'].translation).length + self.rest['foot_l'].translation.z

    def use(self, action):
        ad = self.arm.animation_data or self.arm.animation_data_create()
        ad.action = action
        if hasattr(ad, 'action_slot') and action.slots: ad.action_slot = action.slots[0]
        fr = action.frame_range
        return int(round(fr[0])), int(round(fr[1]))

    def pose(self, frame):
        bpy.context.scene.frame_set(int(frame), subframe=frame - int(frame))
        out = {}
        for c, n in self.map.items():
            pb = self.arm.pose.bones.get(n)
            if pb is None or c not in self.rest: continue
            out[c] = self.frame @ self.arm.matrix_world @ pb.matrix
        return out


def retarget(src, action, dst, tmap, name, opts=None):
    """Bake `action` (on src) onto armature dst as action `name`. tmap: canonical -> [dst bone names].
    opts: travel (keep root travel), frames (a,b) source frames, step (source frames per output frame), speed,
    offsets {canonical: (x,y,z) degrees extra world rotation}, loop (blend last frames into first), mirror."""
    opts = opts or {}
    a, b = src.use(action)
    if 'frames' in opts: a, b = opts['frames']
    step = opts.get('step', src.fps / FPS) * opts.get('speed', 1.0)
    sc = bpy.context.scene
    bones = dst.data.bones
    # rest data of the target
    rest = {n: bones[n].matrix_local.copy() for n in [x for v in tmap.values() for x in v]}
    order = chain_order(dst, list(rest.keys()))
    canon_of = {n: c for c, v in tmap.items() for n in v}
    # min rotation from the target bone's rest direction to the source bone's (limbs)
    align = {}
    for n in order:
        c = canon_of[n]
        if c not in src.rest: continue
        td = (rest[n].to_3x3() @ Vector((0, 1, 0))).normalized()
        # the source bone's direction: towards its child joint when we know it (bone tails are importer guesses)
        sd = (src.rest[c].to_3x3() @ Vector((0, 1, 0))).normalized()
        kid = next((k for k, p in PARENT.items() if p == c and k in src.rest and k[:-2] in ('lowerarm', 'hand', 'calf', 'foot', 'ball') + tuple(FING)), None)
        if c.startswith(('upperarm', 'lowerarm', 'thigh', 'calf')) and kid:
            sd = (src.rest[kid].translation - src.rest[c].translation).normalized()
        tkid = None
        for k, p in PARENT.items():
            if p == c and k in tmap and k[:-2] in ('lowerarm', 'hand', 'calf', 'foot'):
                tkid = tmap[k][0]
        if c.startswith(('upperarm', 'lowerarm', 'thigh', 'calf')) and tkid and len(tmap[c]) == 1:
            td = (rest[tkid].translation - rest[n].translation).normalized()
        align[n] = td.rotation_difference(sd).to_matrix()
    # pelvis height: straight-leg length ratio (a bent-kneed bind pose must not sink the feet once the legs straighten)
    k = 1.0; lift = 0.0
    tl, tc, tf = (tmap.get(x, [None])[0] for x in ('thigh_l', 'calf_l', 'foot_l'))
    if tl and tc and tf:
        tlen = (rest[tl].translation - rest[tc].translation).length + (rest[tc].translation - rest[tf].translation).length + rest[tf].translation.z
        sr = src.rest
        slen = (sr['thigh_l'].translation - sr['calf_l'].translation).length + (sr['calf_l'].translation - sr['foot_l'].translation).length + sr['foot_l'].translation.z
        k = tlen / slen
        # pelvis joint above the hip joints: the target's own offset replaces the source's scaled one
        lift = (rest[tmap['pelvis'][0]].translation.z - rest[tl].translation.z) - (sr['pelvis'].translation.z - sr['thigh_l'].translation.z) * k
    k_travel = k * opts.get('stride', 1.0)
    # limbs: match the source's joint directions and its elbow/knee bend plane (rest poses may differ a lot)
    limbs = []
    for cu, cl, ce, kind in LIMBS:
        if not all(c in tmap and c in src.rest for c in (cu, cl, ce)): continue
        tr, tm, te = (rest[tmap[c][0]].translation for c in (cu, cl, ce))
        p0, u0, w0 = _pole(tr, tm, te, kind)
        sr_, sm_, se_ = (src.rest[c].translation for c in (cu, cl, ce))
        ps0, us0, ws0 = _pole(sr_, sm_, se_, kind)
        limbs.append(dict(cu=cu, cl=cl, ce=ce, kind=kind, F1t=_frame(u0, p0), F2t=_frame(w0, p0), F2s=_frame(ws0, ps0), ps0=ps0))
    offsets = {c: Matrix(Euler_deg(v)) if not isinstance(v, Matrix) else v for c, v in opts.get('offsets', {}).items()}
    # chains: posture bones mapped to several dst bones spread the change along the chain
    spread = {}
    for c, v in tmap.items():
        if c in POSTURE and len(v) > 1:
            for i, n in enumerate(chain_order(dst, v)): spread[n] = (i + 1) / len(v)
    if name in bpy.data.actions: bpy.data.actions[name].name = name + '_src'
    act = bpy.data.actions.new(name)
    ad = dst.animation_data or dst.animation_data_create()
    ad.action = act
    for pb in dst.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.matrix_basis = Matrix.Identity(4)
    frames = []
    f = float(a)
    while f <= b + 1e-6:
        frames.append(f); f += step
    srest_pelvis = src.rest['pelvis'].translation
    # turn the take so the creature faces -Y: along its travel (walks) or its pelvis (idles); or a fixed yaw
    yaw = math.radians(opts.get('yaw', 0.0))
    face = opts.get('face')
    if face:
        acc = Vector((0, 0, 0))
        if face == 'travel':
            acc = src.pose(b)['pelvis'].translation - src.pose(a)['pelvis'].translation
        else:
            f = float(a)
            while f <= b:
                Sx = src.pose(f)
                D = Sx['pelvis'].to_3x3() @ src.rest['pelvis'].to_3x3().inverted()
                v = D @ Vector((0, -1, 0)); v.z = 0
                if v.length > 1e-6: acc += v.normalized()
                f += max(1.0, step * 3)
        yaw += -math.pi / 2 - math.atan2(acc.y, acc.x)
    Ry = Matrix.Rotation(yaw, 4, 'Z')
    # pelvis path in the turned frame: a straight trend line is removed for in-place clips (sway stays)
    PP = []
    for f in frames:
        PP.append((Ry @ src.pose(f)['pelvis']).translation.copy())
    trend = []
    for i in range(len(frames)):
        t = i / max(1, len(frames) - 1)
        trend.append(PP[0].lerp(PP[-1], t))
    resid = [PP[i] - trend[i] for i in range(len(frames))]
    mean = sum((r for r in resid), Vector((0, 0, 0))) / max(1, len(resid))
    resid = [r - mean for r in resid]
    dur = (frames[-1] - frames[0]) / src.fps if len(frames) > 1 else 1.0
    travel = (PP[-1] - PP[0]); travel.z = 0
    SPEEDS[name] = round(travel.length * k * opts.get('speed', 1.0) / max(dur, 1e-6), 3)
    keys = {n: [] for n in order}
    locs = []
    feet = []
    for fi, f in enumerate(frames):
        S = {c: Ry @ m for c, m in src.pose(f).items()}
        feet.append({sd: (S.get('ball_' + sd) or S['foot_' + sd]).translation.copy() for sd in 'lr'})
        solved = {}
        for L in limbs:
            Ru = S[L['cu']].to_3x3() @ src.rest[L['cu']].to_3x3().inverted()
            pole, u, w = _pole(S[L['cu']].translation, S[L['cl']].translation, S[L['ce']].translation, L['kind'], Ru @ L['ps0'])
            R1 = _frame(u, pole) @ L['F1t'].inverted()
            R2 = _frame(w, pole) @ L['F2t'].inverted()
            solved[L['cu']] = R1; solved[L['cl']] = R2
            if L['kind'] == 'arm':
                # the wrist: the source hand's turn relative to its forearm, carried over in the forearm's own frame
                Dl = S[L['cl']].to_3x3() @ src.rest[L['cl']].to_3x3().inverted()
                Dh = S[L['ce']].to_3x3() @ src.rest[L['ce']].to_3x3().inverted()
                Fs2 = _frame(w, pole)
                rel_local = L['F2s'].inverted() @ (Fs2 @ L['F2s'].inverted()).inverted() @ Dh @ L['F2s']
                solved[L['ce']] = R2 @ L['F2t'] @ rel_local @ L['F2t'].inverted()
        posed = {}
        def parent_posed(n):
            p = bones[n].parent
            while p is not None:
                if p.name in posed: return p.name, posed[p.name]
                p = p.parent
            return None, None
        for n in order:
            c = canon_of[n]
            if c not in S: continue
            D = S[c].to_3x3() @ src.rest[c].to_3x3().inverted()
            if c in offsets: D = offsets[c] @ D
            if c in POSTURE:
                if n in spread: D = Quaternion().slerp(D.to_quaternion(), spread[n]).to_matrix()
                R = D @ rest[n].to_3x3()
            elif c in solved:
                R = solved[c] @ rest[n].to_3x3()      # the main bone and any twist bone riding along with it
            else:
                R = D @ align[n] @ rest[n].to_3x3()
            # where this bone's head ends up: from its posed parent (through any unmapped bones at rest)
            pname, P = parent_posed(n)
            if pname is None:
                M_rest_chain = rest[n]
                head = M_rest_chain.translation.copy()
            else:
                head = (P @ rest[pname].inverted() @ rest[n]).translation
            if c == 'pelvis':
                sp = S[c].translation
                if opts.get('travel'):
                    head = Vector(((sp.x - PP[0].x) * k_travel, (sp.y - PP[0].y) * k_travel, sp.z * k + lift))
                else:
                    sw = opts.get('sway', 1.0) * k
                    head = Vector((rest[n].translation.x + resid[fi].x * sw, rest[n].translation.y + resid[fi].y * sw, sp.z * k + lift))
                head.z += opts.get('drop', 0.0)
            M = R.to_4x4(); M.translation = head
            posed[n] = M
        # basis for each mapped bone relative to its actual parent's posed matrix (unmapped bones stay at rest)
        def posed_of(name):
            if name in posed: return posed[name]
            bb = bones[name]
            if bb.parent is None: return bb.matrix_local.copy()
            pm = posed_of(bb.parent.name)
            return pm @ bb.parent.matrix_local.inverted() @ bb.matrix_local
        for n in order:
            if n not in posed: continue
            bb = bones[n]
            if bb.parent is None:
                basis = bb.matrix_local.inverted() @ posed[n]
            else:
                pm = posed_of(bb.parent.name)
                rel = bb.parent.matrix_local.inverted() @ bb.matrix_local
                basis = rel.inverted() @ pm.inverted() @ posed[n]
            keys[n].append((fi, basis))
    if opts.get('gait') and SPEEDS[name] < 0.1:
        # an in-place cycle: the planted foot slides back under the body at the ground speed
        vs = []
        for sd in 'lr':
            zmin = min(ft[sd].z for ft in feet)
            for i in range(1, len(feet)):
                if feet[i][sd].z < zmin + 0.03 and feet[i - 1][sd].z < zmin + 0.03:
                    vs.append((feet[i][sd].y - feet[i - 1][sd].y) * FPS)
        if vs:
            vs.sort(); SPEEDS[name] = round(max(0.0, vs[len(vs) // 2]) * k, 3)
    # write keys
    for n in order:
        pb = dst.pose.bones[n]
        series = keys[n]
        if not series: continue
        qs = [m.to_quaternion() for _, m in series]
        for i in range(1, len(qs)):
            if qs[i].dot(qs[i - 1]) < 0: qs[i].negate()
        if opts.get('loop') and len(qs) > 4:
            blend = max(2, len(qs) // 8)
            for i in range(blend):
                w = (blend - i) / (blend + 1) * 0.5
                j = len(qs) - blend + i
                qs[j] = qs[j].slerp(qs[0] if qs[0].dot(qs[j]) >= 0 else -qs[0], w * (i + 1) / blend)
        for (fi, m), q in zip(series, qs):
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=fi, group=n)
            if canon_of[n] == 'pelvis':
                pb.location = m.translation
                pb.keyframe_insert('location', frame=fi, group=n)
    ad.action = None
    act.use_fake_user = True
    log('baked', name, len(frames), 'frames')
    return act


LIMBS = [('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, 'arm') for s in 'lr'] + [('thigh_' + s, 'calf_' + s, 'foot_' + s, 'leg') for s in 'lr']
DEFAULT_POLE = {'arm': Vector((0, 1, 0)), 'leg': Vector((0, -1, 0))}     # elbows point back, knees forward (facing -Y)


def _perp(v, axis):
    p = v - axis * v.dot(axis)
    return p.normalized() if p.length > 1e-6 else None


def _frame(a, p):
    p = _perp(p, a)
    if p is None:
        p = _perp(Vector((0, 0, 1)), a) or _perp(Vector((1, 0, 0)), a)
    return Matrix((a, p, a.cross(p))).transposed()


def _pole(root, mid, end, kind, ref=None):
    """Which way the elbow/knee sticks out of the root-end line; `ref` (or the anatomical default) when nearly straight."""
    u, w = (mid - root).normalized(), (end - mid).normalized()
    bs = u.cross(w).length
    d = end - root
    bend = None
    if bs > 1e-4 and d.length > 1e-6:
        bend = (mid - root) - d * ((mid - root).dot(d) / d.length_squared)
        bend = bend.normalized() if bend.length > 1e-6 else None
    fall = ref if ref is not None else DEFAULT_POLE[kind]
    t = max(0.0, min(1.0, (bs - 0.06) / 0.2))
    if bend is None: return fall.copy(), u, w
    fp = _perp(fall, u) or bend
    return fp.lerp(bend, t).normalized(), u, w


def Euler_deg(v):
    from mathutils import Euler
    return Euler([math.radians(x) for x in v], 'XYZ').to_matrix()


def push_tracks(arm, actions):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = None
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    for act in actions:
        t = ad.nla_tracks.new(); t.name = act.name
        s = t.strips.new(act.name, int(act.frame_range[0]), act)
        t.mute = True


def export(path, arm, meshes, actions):
    bind(arm, meshes)
    push_tracks(arm, actions)
    select_only([arm] + meshes)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=1,
                              export_def_bones=False, export_skins=True, export_morph=False, export_apply=False,
                              export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_image_format='AUTO', export_optimize_animation_size=True, export_reset_pose_bones=True,
                              export_current_frame=False, export_rest_position_armature=True, export_anim_slide_to_zero=True,
                              export_extras=True)
    log('exported', path, os.path.getsize(path))


# ---------------------------------------------------------------- floor contact
def lowest(meshes, every=3):
    import numpy as np
    deps = bpy.context.evaluated_depsgraph_get()
    lo = 1e9
    for m in meshes:
        ev = m.evaluated_get(deps)
        me = ev.to_mesh()
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        mw = np.array(m.matrix_world)
        z = co.reshape(-1, 3)[::every] @ mw[2, :3] + mw[2, 3]
        lo = min(lo, float(z.min()))
        ev.to_mesh_clear()
    return lo


def ground(arm, meshes, act, mode='plant', pelvis=None, smooth=2, loop=False):
    """Move the pelvis keys so the skinned mesh meets the floor: 'plant' keeps the lowest point on it every frame
    (idles, walks, swings), 'lift' only stops it sinking (runs, leaps, getting up), 'death' lifts during the fall
    and lays the body on the floor for the last third."""
    import numpy as np
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    if hasattr(ad, 'action_slot') and act.slots: ad.action_slot = act.slots[0]
    fcs = [fc for fc in act.fcurves if fc.data_path.endswith('.location')]
    if not fcs: return
    pel = pelvis or re.search(r'pose\.bones\["(.+)"\]', fcs[0].data_path).group(1)
    fcs = sorted([fc for fc in fcs if f'["{pel}"]' in fc.data_path], key=lambda fc: fc.array_index)
    frames = [int(round(kp.co[0])) for kp in fcs[0].keyframe_points]
    sc = bpy.context.scene
    lows = []
    for f in frames:
        sc.frame_set(f)
        lows.append(lowest(meshes))
    lows = np.array(lows)
    n = len(lows)
    if mode == 'plant':
        off = -lows
    elif mode == 'death':
        off = np.maximum(0, -lows)
        tail = int(n * 0.66)
        for i in range(tail, n):
            w = min(1.0, (i - tail + 1) / max(1, (n - tail) * 0.4))
            off[i] = off[i] * (1 - w) + (-lows[i]) * w
    else:
        off = np.maximum(0, -lows)
        # never sink: widen each lift a little before smoothing
        off = np.array([off[max(0, i - smooth):i + smooth + 1].max() for i in range(n)])
    if smooth and n > 3:
        k = 2 * smooth + 1
        pad = np.concatenate([off[-smooth:], off, off[:smooth]]) if loop else np.pad(off, smooth, mode='edge')
        off = np.convolve(pad, np.ones(k) / k, mode='valid')
    b = arm.data.bones[pel]
    to_local = b.matrix_local.to_3x3().inverted()
    for i, f in enumerate(frames):
        d = to_local @ Vector((0, 0, float(off[i])))
        for j in range(3):
            kp = fcs[j].keyframe_points[i]
            kp.co[1] += d[j]; kp.handle_left[1] += d[j]; kp.handle_right[1] += d[j]
    for fc in fcs: fc.update()
    ad.action = None
    log('ground', act.name, mode, 'low', round(float(lows.min()), 3), round(float(lows.max()), 3), '-> shift', round(float(off.min()), 3), round(float(off.max()), 3))


# ---------------------------------------------------------------- level of detail
def decimate(meshes, ratio, suffix='_lod1'):
    """Copies of the meshes, collapsed to `ratio` of their faces, still skinned to the same armature."""
    out = []
    for m in meshes:
        c = m.copy(); c.data = m.data.copy(); c.name = m.name + suffix
        bpy.context.scene.collection.objects.link(c)
        mod = c.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio; mod.use_collapse_triangulate = True
        # the decimate must run before the armature modifier
        bpy.context.view_layer.objects.active = c
        bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
        bpy.ops.object.modifier_apply(modifier='dec')
        out.append(c)
    return out


def tris(meshes):
    return sum(sum(len(p.vertices) - 2 for p in m.data.polygons) for m in meshes)


def tag(arm, **info):
    """Facts the game reads from the armature node's extras (clip speeds, sizes)."""
    import json
    arm['hollow'] = json.dumps(info)


def fold_weights(arm, meshes, root):
    """Skin weights on bones outside the body's hierarchy (IK targets, poles, helpers left at the rig root) would pin
    skin to where those bones rest. Hand every such weight to the nearest bone of the body, then drop those groups."""
    bones = arm.data.bones
    body = set()
    def walk(b):
        body.add(b.name)
        for c in b.children: walk(c)
    walk(bones[root])
    for m in meshes:
        names = {g.index: g.name for g in m.vertex_groups}
        foreign = {i for i, n in names.items() if n in bones and n not in body}
        if not foreign: continue
        kept = [(i, bones[n]) for i, n in names.items() if n in body]
        segs = [(i, b.head_local.copy(), b.tail_local.copy()) for i, b in kept]
        moved = 0
        adds = {}
        for v in m.data.vertices:
            fw = sum(g.weight for g in v.groups if g.group in foreign)
            if fw <= 0: continue
            p = v.co
            best, bi = 1e18, None
            for i, h, t in segs:
                d = t - h; L = d.length_squared
                u = 0.0 if L < 1e-12 else max(0.0, min(1.0, (p - h).dot(d) / L))
                q = h + d * u
                dd = (p - q).length_squared
                if dd < best: best, bi = dd, i
            adds.setdefault(bi, []).append((v.index, fw))
            moved += 1
        for gi, lst in adds.items():
            g = m.vertex_groups[gi]
            for vi, w in lst:
                # add on top of what the vertex already has in that group
                cur = 0.0
                for e in m.data.vertices[vi].groups:
                    if e.group == gi: cur = e.weight
                g.add([vi], min(1.0, cur + w), 'REPLACE')
        for i in sorted(foreign, reverse=True):
            m.vertex_groups.remove(m.vertex_groups[names[i]])
        log('folded weights of', len(foreign), 'helper bones,', moved, 'vertices, on', m.name)


def rebind(arm, meshes, action, frame):
    """Make one frame of the model's own animation its rest pose: some rigs park skin on helper bones whose rest
    is nowhere near where they ride (IK targets); baking a real frame puts that skin back where it belongs."""
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = action
    if hasattr(ad, 'action_slot') and action.slots: ad.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(frame))
    bpy.context.view_layer.update()
    for m in meshes:
        R_mods = [md for md in m.modifiers if md.type == 'ARMATURE']
        bpy.context.view_layer.objects.active = m
        for md in R_mods:
            bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    ad.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    for m in meshes:
        md = m.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    log('rebound to', action.name, 'frame', frame)


def stretch_report(arm, meshes, acts, samples=4):
    """Largest edge stretch (posed / rest) over a few frames of every clip: a sick weight shows up as a ribbon."""
    import numpy as np
    out = {}
    ad = arm.animation_data or arm.animation_data_create()
    m = meshes[0]
    me = m.data
    E = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
    co0 = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co0); co0 = co0.reshape(-1, 3)
    L0 = np.linalg.norm(co0[E[:, 0]] - co0[E[:, 1]], axis=1) + 1e-4
    deps = bpy.context.evaluated_depsgraph_get()
    for act in acts:
        ad.action = act
        if hasattr(ad, 'action_slot') and act.slots: ad.action_slot = act.slots[0]
        a, b = act.frame_range
        worst = 0
        for i in range(samples):
            bpy.context.scene.frame_set(int(a + (b - a) * i / max(1, samples - 1)))
            ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get())
            mm = ev.to_mesh()
            co = np.empty(len(mm.vertices) * 3, np.float32); mm.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            L = np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1)
            worst = max(worst, float(np.max(np.where(L > 0.06, L / L0, 1))))
            ev.to_mesh_clear()
        out[act.name] = round(worst, 2)
    ad.action = None
    log('STRETCH', out)
    return out


DEBUG_V = -1


def relax(m, idx, iters=12, k=0.6):
    """Laplacian smoothing of the vertices in idx (others stay put): irons out crumpled seams."""
    if not idx or iters <= 0: return
    nb = {i: [] for i in idx}
    for e in m.data.edges:
        a, b = e.vertices
        if a in nb: nb[a].append(b)
        if b in nb: nb[b].append(a)
    co = {i: m.data.vertices[i].co.copy() for v in nb.values() for i in v}
    co.update({i: m.data.vertices[i].co.copy() for i in idx})
    for _ in range(iters):
        new = {}
        for i, ns in nb.items():
            if not ns: continue
            avg = sum((co[j] for j in ns), Vector((0, 0, 0))) / len(ns)
            new[i] = co[i].lerp(avg, k)
        co.update(new)
    for i in idx: m.data.vertices[i].co = co[i]
    log('relaxed', len(idx), 'vertices')


def refold(arm, meshes, action, frame, root, relax_iters=12):
    """Skin parked on helper bones (IK targets resting far from where they ride): pose the model with its own
    animation at `frame`, hand each helper weight to the nearest body bone there, then move the vertex to the bind
    position that lands it on the same posed point with its new weights. The rest of the mesh keeps its bind pose."""
    import numpy as np
    bones = arm.data.bones
    body = set()
    def walk(b):
        body.add(b.name)
        for c in b.children: walk(c)
    walk(bones[root])
    ad = arm.animation_data or arm.animation_data_create()
    log('refold: action at import', ad.action.name if ad.action else None)
    if action is not None:
        ad.action = action
        if hasattr(ad, 'action_slot') and action.slots: ad.action_slot = action.slots[0]
        bpy.context.scene.frame_set(int(frame) - 1)
        bpy.context.scene.frame_set(int(frame))
    else:
        ad.action = None     # the file's own default pose (node transforms), as the importer left it
    bpy.context.view_layer.update()
    amw = arm.matrix_world
    if DEBUG_V >= 0:
        log('refold action', ad.action.name if ad.action else None, getattr(ad, 'action_slot', None), 'frame', bpy.context.scene.frame_current,
            'basis', [tuple(round(x, 3) for x in arm.pose.bones[i].matrix_basis.to_quaternion()) for i in range(3)])
    for m in meshes:
        names = {g.index: g.name for g in m.vertex_groups}
        foreign = {i for i, n in names.items() if n in bones and n not in body}
        if not foreign: continue
        deps = bpy.context.evaluated_depsgraph_get()
        ev = m.evaluated_get(deps); pm = ev.to_mesh()
        posed = [v.co.copy() for v in pm.vertices]
        ev.to_mesh_clear()
        to_mesh = m.matrix_world.inverted() @ amw
        K = {}
        for i, n in names.items():
            if n in bones:
                pb = arm.pose.bones[n]
                K[i] = m.matrix_world.inverted() @ amw @ pb.matrix @ bones[n].matrix_local.inverted() @ amw.inverted() @ m.matrix_world
        segs = []
        for i, n in names.items():
            if n in body:
                pb = arm.pose.bones[n]
                segs.append((i, to_mesh @ pb.head, to_mesh @ pb.tail))
        moved = 0
        touched = set()
        for v in m.data.vertices:
            fw = sum(g.weight for g in v.groups if g.group in foreign)
            if fw <= 0: continue
            if fw > 0.3: touched.add(v.index)
            p = posed[v.index]
            best, bi = 1e18, None
            for i, h, t in segs:
                d = t - h; L = d.length_squared
                u = 0.0 if L < 1e-12 else max(0.0, min(1.0, (p - h).dot(d) / L))
                dd = (p - (h + d * u)).length_squared
                if dd < best: best, bi = dd, i
            w = {}
            for g in v.groups:
                gi = bi if g.group in foreign else g.group
                if gi in K: w[gi] = w.get(gi, 0.0) + g.weight
            tot = sum(w.values())
            if tot <= 0: continue
            M = Matrix(((0, 0, 0, 0), (0, 0, 0, 0), (0, 0, 0, 0), (0, 0, 0, 0)))
            for gi, ww in w.items():
                M = M + K[gi] * (ww / tot)
            try:
                newco = M.inverted() @ p
            except ValueError:
                continue
            if v.index == DEBUG_V: log('dbg', tuple(v.co), {names[k]: round(x, 3) for k, x in w.items()}, 'p', tuple(p), 'new', tuple(newco), 'check', tuple(M @ newco))
            v.co = newco
            for g in list(v.groups):
                if g.group in foreign: m.vertex_groups[g.group].remove([v.index])
            m.vertex_groups[bi].add([v.index], w[bi] / tot, 'REPLACE')
            for gi, ww in w.items():
                if gi != bi: m.vertex_groups[gi].add([v.index], ww / tot, 'REPLACE')
            moved += 1
        for i in sorted(foreign, reverse=True):
            m.vertex_groups.remove(m.vertex_groups[names[i]])
        log('refolded', moved, 'vertices off', len(foreign), 'helper bones on', m.name)
        relax(m, touched, iters=relax_iters)
    ad.action = None
    for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
