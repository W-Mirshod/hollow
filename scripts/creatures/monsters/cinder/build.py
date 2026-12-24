# Build an AI-made creature (autorig.py's $HOLLOW_WORK/work/<name>_rig.blend) for the game:
#   blender -b --factory-startup --python build.py -- <burial|ribcage> [clip,clip]
# Same steps as autorig/build2.py, but the hand-keyed moves (UAL) come from creatures the game already
# ships ($HOLLOW_WORK/src/<name>.glb, unpacked with plain.mjs).
import bpy, sys, os, json, subprocess, numpy as np
HERE = os.environ['AI']; sys.path.insert(0, os.path.dirname(HERE))
import hollow_rig as R
from mathutils import Matrix
W = os.environ['HOLLOW_WORK'] + '/'
LOOP = {'loop': True}
G = lambda f, **k: dict(LOOP, face=f, **k)
# Straighten a slumped take by this many degrees at the neck (less at the hips), so its chest and face still show.
up = lambda d: {'spine_01': (-d * .3, 0, 0), 'spine_02': (-d * .6, 0, 0), 'spine_03': (-d * .8, 0, 0), 'neck_01': (-d, 0, 0), 'Head': (-d * 1.15, 0, 0)}
CREATURES = {
    # Stiff in its burial suit: arms held out, a slow rocking walk; it lurches when it runs.
    'burial': dict(height=1.86, lo=3500, hair=(1.28, 1.56), clips=[
        ('idle', 's:Zombie_ID', G('pelvis'), 'plant'), ('idle2', 's:Depressed_ID', G('pelvis', offsets=up(12)), 'plant'),
        ('walk', 's:Zombie_FW', G('travel', gait=True), 'plant'), ('walk2', 's:DragLeftLeg_FW', G('travel', gait=True), 'plant'),
        ('run', 's:Zombie_FR', G('travel', gait=True), 'lift'), ('sprint', 'skinny:sprint', dict(LOOP, gait=True, speed=.92), 'lift'),
        ('attack', 'skinny:attack', {'speed': .85}, 'plant'), ('attack2', 'butcher:attack2', {}, 'plant'), ('hit', 'butcher:hit', {'speed': .8}, 'plant'),
        ('death', 'skinny:death', {'travel': True}, 'death'), ('rise', 'hollowed:rise', {}, 'plant')]),
    # Broken open and bent: drags a leg, folds over as it runs, claws.
    'ribcage': dict(height=1.92, lo=3500, clips=[
        ('idle', 's:Depressed_ID', G('pelvis', offsets=up(22)), 'plant'), ('idle2', 's:BentForward_ID', G('pelvis', offsets=up(45)), 'plant'),
        ('walk', 's:DragRightLeg_FW', G('travel', gait=True), 'plant'), ('walk2', 's:Depressed_FW', G('travel', gait=True), 'plant'),
        ('run', 's:BentForward_FR', G('travel', gait=True, offsets=dict(up(38), Head=(-66, 0, 0))), 'lift'), ('sprint', 'skinny:sprint', dict(LOOP, gait=True), 'lift'),
        ('attack', 'skinny:attack', {}, 'plant'), ('attack2', 'skinny:attack2', {}, 'plant'), ('hit', 'skinny:hit', {}, 'plant'),
        ('death', 'skinny:death', {'travel': True}, 'death'), ('rise', 'hollowed:rise', {'speed': 1.1}, 'plant')]),
}
# The rest keep their recipe beside this script, one file each: creatures/<name>.json, the same fields as above.
# {"height": 2.3, "lo": 3500, "clips": [["walk", "s:Zombie_FW", {"loop": true, "face": "travel", "gait": true}, "plant"], ...]}
# up: degrees to straighten a slumped take by (see up()), written there as "up": 20 inside a clip's options.
def recipe(key):
    if key in CREATURES: return CREATURES[key]
    c = json.load(open(f'{HERE}/creatures/{key}.json'))
    for _, _, o, _ in c['clips']:
        if 'up' in o: o['offsets'] = dict(up(o.pop('up')), **o.get('offsets', {}))
        if 'offsets' in o: o['offsets'] = {k: tuple(v) for k, v in o['offsets'].items()}
    return c
def hollowed():
    m = {'pelvis': 'Bone', 'spine_01': 'Bone.002', 'spine_02': 'Bone.001', 'neck_01': 'Bone.003', 'Head': 'Bone.005'}
    for s, S in (('l', 'L'), ('r', 'R')):
        for c, i in (('clavicle', 6), ('upperarm', 7), ('lowerarm', 8), ('hand', 9), ('thigh', 29), ('calf', 30), ('foot', 31), ('ball', 32)): m[f'{c}_{s}'] = f'Bone.{i:03d}.{S}'
    return m
def shipped(name):
    before = set(bpy.data.actions); new, arms, _ = R.import_glb(W + 'src/' + name + '.glb'); a = arms[0]
    for o in new:
        if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
    for act in [x for x in bpy.data.actions if x not in before]: act.name = name + ':' + act.name
    m = R.resolve(a, hollowed() if name == 'hollowed' else {c: c for c in R.CANON if c in a.data.bones})
    return R.Source(a, {c: v[0] for c, v in m.items()})
def act_named(n):
    c = [a for a in bpy.data.actions if a.name == n or a.name.startswith(n + '_') or a.name.startswith(n + '.')]
    return sorted(c, key=lambda a: len(a.name))[0]
def hair_to_head(m, z0, z1):
    """Hair (near-black, near the head) rides the head bone, not the collar it hangs over."""
    me = m.data; img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB')
    w, h = img.size; px = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(h, w, 4)
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    c = px[(uv[:, 1] * h).astype(int).clip(0, h - 1), (uv[:, 0] * w).astype(int).clip(0, w - 1), :3]; dark = np.zeros(len(me.vertices)); cnt = np.zeros(len(me.vertices)); np.add.at(dark, lv, c.max(1) < .20); np.add.at(cnt, lv, 1)
    G = list(m.vertex_groups); nb = len(G); nv = len(me.vertices); hi = m.vertex_groups['Head'].index
    Wt = np.zeros((nv, nb)); z = np.empty(nv)
    for v in me.vertices:
        z[v.index] = v.co.z
        for x in v.groups: Wt[v.index, x.group] = x.weight
    # The higher the hair, the more it is the head's; the tips stay with the chest they lie on.
    t = np.clip((z - z0) / (z1 - z0), 0, 1); t = t * t * (3 - 2 * t) * (dark >= .5 * cnt)
    co = np.array([v.co[:] for v in me.vertices]); t[(np.abs(co[:, 0]) > .20) & (z < z1)] = 0
    Wt *= (1 - t)[:, None]; Wt[:, hi] += t
    # Vertices in the same place move together, and the seam between hair, collar and neck is eased over its neighbours.
    _, spot = np.unique(np.round(co / .004), axis=0, return_inverse=True); spot = spot.ravel(); ns = spot.max() + 1
    S = np.zeros((ns, nb)); c = np.bincount(spot, minlength=ns)[:, None]; np.add.at(S, spot, Wt); S /= c
    e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = spot[e.reshape(-1, 2)]; e = e[e[:, 0] != e[:, 1]]
    sz = np.zeros(ns); np.add.at(sz, spot, z); sz /= c[:, 0]; free = ((sz > z0 - .12) & (sz < z1 + .12))[:, None]
    deg = np.bincount(e.ravel(), minlength=ns)[:, None]
    for _ in range(14):
        N = np.zeros_like(S); np.add.at(N, e[:, 0], S[e[:, 1]]); np.add.at(N, e[:, 1], S[e[:, 0]])
        S = np.where(free & (deg > 0), .4 * S + .6 * N / np.maximum(deg, 1), S)
    Wt = S[spot]; keep = np.argsort(-Wt, 1)[:, :4]
    for v in me.vertices:
        if not (z0 - .12 < v.co.z): continue
        k = keep[v.index]; w4 = Wt[v.index, k]; w4 /= w4.sum()
        for x in list(v.groups): m.vertex_groups[x.group].remove([v.index])
        for j, wj in zip(k, w4):
            if wj > .004: G[j].add([v.index], float(wj), 'REPLACE')
    R.log('hair eased onto the head bone:', int((t > .05).sum()), 'vertices')
def few_teeth(m, c):
    """Takes the near mesh's teeth (pid 2) off the far one before it is thinned out, and gives back a function that puts simple ones in: five
    triangles each, same place, same size."""
    import bmesh
    n = len(m.data.vertices); pid = np.empty(n, np.float32); m.data.attributes['pid'].data.foreach_get('value', pid); T = np.abs(pid - 2) < .1; P = np.array([v.co[:] for v in m.data.vertices]); par = list(range(n))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e in m.data.edges:
        a, b = e.vertices
        if T[a] and T[b]: par[find(a)] = find(b)
    isl = {}
    for i in np.where(T)[0]: isl.setdefault(find(i), []).append(i)
    b = bmesh.new(); b.from_mesh(c.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in np.where(T)[0]], context='VERTS'); b.to_mesh(c.data); b.free(); mz = np.median(P[T][:, 2]); mx = P[T][:, 0].mean(); jaw = m.vertex_groups['jaw'].index; V, F, W = [], [], []
    for I in isl.values():
        q = P[I]; low = bool(max(m.data.vertices[I[0]].groups, key=lambda g: g.weight).group == jaw); z = q[:, 2] * (1 if low else -1); base, tip = q[z < np.percentile(z, 28)].mean(0), q[z > np.percentile(z, 75)].mean(0); ax = tip - base; out = np.array([(base[0] - mx) * 1.2, -.035, 0]); out -= ax * (out @ ax) / (ax @ ax); out /= np.linalg.norm(out); side = np.cross(ax, out); side /= np.linalg.norm(side); w = np.ptp(q @ side) / 2; k = len(V)
        V += [base + side * w + out * .002, base - side * w + out * .002, tip + side * w * .55 + out * .001, tip - side * w * .55 + out * .001, base - out * .004]; W += [low] * 5
        for f in ((0, 1, 3), (0, 3, 2), (0, 2, 4), (1, 4, 3), (2, 3, 4)):
            a_, b_, c_ = [np.array(V[k + i]) for i in f]; mid = np.mean(V[k : k + 5], 0); F.append(tuple(k + i for i in (f if np.cross(b_ - a_, c_ - a_) @ ((a_ + b_ + c_) / 3 - mid) > 0 else f[::-1])))
    def put(c):
        t = bpy.data.meshes.new('t'); t.from_pydata([tuple(v) for v in V], [], F); t.polygons.foreach_set('use_smooth', [True] * len(F)); t.materials.append(c.data.materials[0]); o = bpy.data.objects.new('t', t); bpy.context.scene.collection.objects.link(o)
        for nm, w in (('jaw', True), ('Head', False)): o.vertex_groups.new(name=nm).add([i for i, x in enumerate(W) if x == w], 1, 'REPLACE')
        R.select_only([o, c]); bpy.context.view_layer.objects.active = c; bpy.ops.object.join()
    return put, len(F)
def far_mesh(m, budget, name, size=1024):
    """The mesh for far away and for phones. Cut straight from the near one its texture smears across the face, because
    that layout's hundreds of small patches do not survive: so it gets a layout of its own and its own bake."""
    c = m.copy(); c.data = m.data.copy(); c.name = c.data.name = name; bpy.context.scene.collection.objects.link(c); c.modifiers.clear(); c.parent = None
    me = c.data; me.uv_layers.remove(me.uv_layers[0]); R.select_only([c]); bpy.context.view_layer.objects.active = c
    teeth = few_teeth(m, c)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0015); bpy.ops.object.mode_set(mode='OBJECT')
    top = max(v.co.z for v in me.vertices); vg = c.vertex_groups.new(name='keep'); vg.add([v.index for v in me.vertices if v.co.z > .84 * top and v.co.y < .02], .55, 'REPLACE')   # the face keeps more
    d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = (budget - teeth[1]) / R.tris([c]); d.use_collapse_triangulate = True; d.vertex_group = 'keep'; d.vertex_group_factor = 1; d.invert_vertex_group = True; bpy.ops.object.modifier_apply(modifier='dec'); c.vertex_groups.remove(c.vertex_groups['keep']); teeth[0](c); me = c.data; me.validate()
    P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); F = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', F)
    t = W + f'work/{name}'; np.savez(t + '.npz', P=P.reshape(-1, 3), F=F.reshape(-1, 3))
    print(subprocess.run(['python3', '-I', HERE + '/unwrap.py', t + '.npz', t + '.npy', str(size), '4', '60'], check=True, capture_output=True, text=True).stdout)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.load(t + '.npy').astype(np.float32).ravel())
    # Bake the near mesh's colour, bumps and roughness onto it: a short reach first, a long one where that found nothing
    # (alone, the long one picks up hair and lining that hang in front of the skin).
    old = me.materials[0]; mat = old.copy(); mat.name = name; me.materials[0] = mat; nt = mat.node_tree; bs = nt.nodes['Principled BSDF']; S = bpy.context.scene
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 4; b = S.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False   # with it on, texels no ray reached come back opaque black, and neither the longer reach nor the spreading below ever ran
    for n in [n for n in nt.nodes if n.type in ('TEX_IMAGE', 'NORMAL_MAP', 'SEPARATE_COLOR')]: nt.nodes.remove(n)
    R.select_only([m, c]); bpy.context.view_layer.objects.active = c; tex = {}
    def bake(kind, what, colour, **k):
        got = None; t = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = t
        for out, reach in ((.012, .035), (.03, .08), (.05, .2)):
            im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=True, float_buffer=not colour); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.generated_color = (0, 0, 0, 0)
            t.image = im; b.cage_extrusion = out; b.max_ray_distance = reach; bpy.ops.object.bake(type=what, **k)
            px = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(size, size, 4)
            got = px if got is None else np.where(got[..., 3:] > .5, got, px)
        # Spread each patch's edge outwards, so that smaller copies of the texture do not pick up the gaps.
        for _ in range(24):
            hole = got[..., 3] < .5; w = np.zeros((size, size, 1), np.float32); s = np.zeros((size, size, 4), np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
                q = np.roll(got, d, ax); a = (q[..., 3:] > .5).astype(np.float32); s += q * a; w += a
            fill = hole & (w[..., 0] > 0); got[fill] = (s / np.maximum(w, 1))[fill]; got[fill, 3] = 1
        got[got[..., 3] < .5] = (.5, .5, 1, 1) if kind == 'nrm' else (0, 0, 0, 1) if kind == 'glow' else (.05, .05, .05, 1) if colour else (.8, .8, .8, 1)
        im = bpy.data.images.new(f'{name}_{kind}', size, size, alpha=False); im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; im.pixels.foreach_set(got.ravel()); im.scale(size // 2, size // 2); im.pack(); t.image = im; tex[kind] = t
    bake('nrm', 'NORMAL', False, normal_space='TANGENT'); bake('rough', 'ROUGHNESS', False)
    n = old.node_tree; p = n.nodes['Principled BSDF']; o = next(x for x in n.nodes if x.type == 'OUTPUT_MATERIAL'); e = n.nodes.new('ShaderNodeEmission')
    n.links.new(p.inputs['Base Color'].links[0].from_socket, e.inputs['Color']); n.links.new(e.outputs[0], o.inputs['Surface']); bake('col', 'EMIT', True)
    glow = p.inputs['Emission Color'].is_linked   # embers: the near mesh's emissive map, baked over too
    if glow: n.links.new(p.inputs['Emission Color'].links[0].from_socket, e.inputs['Color']); bake('glow', 'EMIT', True)
    n.links.new(p.outputs[0], o.inputs['Surface']); n.nodes.remove(e)
    if glow: nt.links.new(tex['glow'].outputs[0], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 1
    k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex['nrm'].outputs[0], k.inputs['Color']); nt.links.new(k.outputs[0], bs.inputs['Normal'])
    nt.links.new(tex['col'].outputs[0], bs.inputs['Base Color']); nt.links.new(tex['rough'].outputs[0], bs.inputs['Roughness'])
    c.parent = m.parent; c.modifiers.new('Armature', 'ARMATURE').object = next(x.object for x in m.modifiers if x.type == 'ARMATURE')
    return c


def lay(arm, m, act, part=.62):
    """Lay a body fallen on its back flat: a borrowed fall leaves it lying on its heels with its back in the air, because
    this body is thinner than the one the fall was made for. Turns the pelvis until back and heels both meet the floor."""
    ad = arm.animation_data; ad.action = act; ad.action_slot = act.slots[0]; sc = bpy.context.scene; a, b = [int(x) for x in act.frame_range]
    names = [g.name for g in m.vertex_groups]; own = np.array([max(v.groups, key=lambda x: x.weight).group for v in m.data.vertices])
    leg = np.array([names[i].startswith(('calf', 'foot', 'ball')) for i in own]); back = np.array([names[i].startswith(('spine', 'pelvis')) for i in own])
    def tilt(f):
        sc.frame_set(f); ev = m.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); ev.to_mesh_clear(); c = c.reshape(-1, 3)
        h, t = c[leg][c[leg][:, 2].argmin()], c[back]; ang = np.arctan2(t[:, 2] - h[2], t[:, 1] - h[1]); return float(ang[t[:, 1] > h[1] + .3].min())
    end = tilt(b); pb = arm.pose.bones['pelvis']; rest = pb.bone.matrix_local; n0 = a + (b - a) * .34; n1 = a + (b - a) * part; keys = []
    for f in range(a, b + 1):
        w = min(1, max(0, (f - n0) / (n1 - n0))); w = w * w * (3 - 2 * w); sc.frame_set(f); M = pb.matrix.copy(); p = M.translation.copy()
        N = Matrix.Translation(p) @ Matrix.Rotation(-end * w, 4, 'X') @ Matrix.Translation(-p) @ M; keys.append((f, rest.inverted() @ N))
    last = None
    for f, B in keys:
        loc, q, _ = B.decompose()
        if last and q.dot(last) < 0: q.negate()
        last = q; pb.location = loc; pb.rotation_quaternion = q; pb.keyframe_insert('location', frame=f); pb.keyframe_insert('rotation_quaternion', frame=f)
    R.log('laid flat by', round(end * 57.3, 1), 'degrees, left', round(tilt(b) * 57.3, 1)); ad.action = None
def main(key, only=None):
    cfg = recipe(key)
    bpy.ops.wm.open_mainfile(filepath=W + f'work/{key}_rig.blend'); sc = bpy.context.scene; sc.render.fps = R.FPS; sc.render.fps_base = 1
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    R.flatten(arm, meshes, [])
    tmap = R.resolve(arm, {c: c for c in R.CANON if c in arm.data.bones}); p = R.head_of(arm, 'pelvis')
    for o in [arm] + meshes: o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
    R.select_only([arm] + meshes); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = meshes[0]; m.name = m.data.name = key
    if cfg.get('hair'): hair_to_head(m, *cfg['hair'])
    m.data.validate(); lo = [far_mesh(m, cfg['lo'], key + '_lod')]; R.log('tris', R.tris([m]), 'lod', R.tris(lo))
    srcs = {k: shipped(k) for k in {c[1].split(':')[0] for c in cfg['clips'] if not only or c[0] in only} - {'s'}}
    meta = json.load(open(W + 'clips/clips.json')); acts = []
    for name, source, opts, mode in cfg['clips']:
        if only and name not in only: continue
        kind, clip = source.split(':', 1)
        if kind == 's': src = R.bvh_source(W + f'clips/{clip}.bvh'); act = R.retarget(src, src.action, arm, tmap, name, dict(opts, frames=tuple(meta[clip]['frames'])))
        else: act = R.retarget(srcs[kind], act_named(source), arm, tmap, name, opts)
        if mode == 'death': lay(arm, lo[0], act)
        R.ground(arm, lo, act, mode, pelvis='pelvis', loop=opts.get('loop', False)); acts.append(act)
    ad = arm.animation_data or arm.animation_data_create()
    for name, source, opts, mode in cfg['clips']:   # an in-place gait's pace: its feet's fore-aft sweep (see build2.py)
        if not opts.get('gait') or source.startswith('s:') or name not in bpy.data.actions: continue
        act = bpy.data.actions[name]; ad.action = act
        if act.slots: ad.action_slot = act.slots[0]
        a, b = [int(x) for x in act.frame_range]; ys = {n: [] for n in ('ball_l', 'ball_r')}
        for f in range(a, b + 1):
            sc.frame_set(f)
            for n in ys: ys[n].append((arm.matrix_world @ arm.pose.bones[n].head).y)
        R.SPEEDS[name] = round(2 * sum(max(v) - min(v) for v in ys.values()) / 2 / ((b - a) / R.FPS) / 1.1, 3)
    own = f'{HERE}/creatures/{key}.py'
    if os.path.exists(own):
        import importlib.util
        sp = importlib.util.spec_from_file_location(key, own); mod = importlib.util.module_from_spec(sp); sp.loader.exec_module(mod)
        acts = mod.post(R, arm, m, lo[0], acts) or acts
    ad.action = None; R.stretch_report(arm, [m], acts)
    speeds = {a.name: R.SPEEDS.get(a.name, 0) for a in acts}; R.tag(arm, creature=key, height=cfg['height'], speeds=speeds); R.log('SPEEDS', json.dumps(speeds))
    hb = arm.data.bones['Head']; R.log('HEAD', tuple(round(x, 4) for x in hb.head_local))
    keep = [arm, m] + lo
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=W + f'build/{key}_built.blend')
    R.export(W + f'build/{key}.glb', arm, [m] + lo, acts)
if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]; main(args[0], set(args[1].split(',')) if len(args) > 1 else None)
