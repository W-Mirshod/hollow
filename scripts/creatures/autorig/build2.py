# Build one creature for /tmp/rig: blender -b --factory-startup --python build2.py -- <creature> [clip,clip]
# Based on hollow's scripts/creatures/build.py; adds auto-rigged sources (autorig.py .blend), bone-parented parts,
# a high-to-low normal bake, and the current UAL1 naming (UAL1_Standard.glb uses the UAL2 bone names).
import bpy, sys, json, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import hollow_rig as R
import atlas as A
import mosimp
from mathutils import Matrix, Vector
RAW = '/tmp/mons2/glb/'; WORK = '/tmp/rig/work/'; CLIPS = '/tmp/rig/clips/'; OUT = '/tmp/rig/build/'
U1 = '/tmp/rig/src/ual/UAL1_Standard.glb'; U2 = '/tmp/rig/src/ual/UAL2_Standard.glb'
os.makedirs(OUT, exist_ok=True)
LOOP = {'loop': True}
CANON_ID = {c: c for c in R.CANON}

def vurdalak():
    m = {'pelvis': 'spine1_02', 'spine_01': 'spine2_03', 'spine_02': 'spine3_04', 'spine_03': 'spine4_05', 'neck_01': 'neck_012', 'Head': 'head_013'}
    return m

def demon():
    m = {'pelvis': ['Root_M', 'RootPart1_M', 'RootPart2_M'], 'spine_01': ['Spine1_M', 'Spine1Part1_M'], 'spine_02': 'Spine1Part2_M', 'spine_03': 'Chest_M',
         'neck_01': ['Neck_M', 'NeckPart1_M', 'NeckPart2_M'], 'Head': 'Head_M'}
    for s, S in (('l', 'L'), ('r', 'R')):
        m.update({'clavicle_' + s: f'Scapula_{S}', 'upperarm_' + s: [f'Shoulder_{S}', f'ShoulderPart1_{S}', f'ShoulderPart2_{S}'],
                  'lowerarm_' + s: [f'Elbow_{S}', f'ElbowPart1_{S}', f'ElbowPart2_{S}'], 'hand_' + s: f'Wrist_{S}',
                  'thigh_' + s: [f'Hip_{S}', f'HipPart1_{S}', f'HipPart2_{S}'], 'calf_' + s: f'Knee_{S}', 'foot_' + s: f'Ankle_{S}', 'ball_' + s: f'Toes_{S}'})
    return m

CREATURES = {
    'butcher2': dict(rig='butcher_rig.blend', spec=CANON_ID, height=2.9, posture={'neck_01': (-8, 0, 0), 'Head': (-15, 0, 0)}, hi=22000, lo=5000, bake=False, clips=[
        ('idle', 's:Heavyset_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:Heavyset_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('walk2', 's:Zombie_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:Heavyset_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True, speed=.85), 'lift'),
        ('attack', 'u2:Sword_Regular_B', {}, 'plant'),
        ('attack2', 'u1:Punch_Cross', {}, 'plant'),
        ('hit', 'u1:Hit_Chest', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
    ]),
    'lurker2': dict(rig='skinny_rig.blend', spec=CANON_ID, height=2.3, max_tile=2048, upscale=2.0, hi=22000, lo=5000, bake=True, clips=[
        ('idle', 's:Stiff_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:OnToesCrouched_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:Rushed_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True), 'lift'),
        ('attack', 'u2:Zombie_Scratch', {'speed': 1.2}, 'plant'),
        ('attack2', 'u2:Sword_Regular_C', {}, 'plant'),
        ('hit', 'u1:Hit_Head', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
    ]),
    'grinner2': dict(file='3be2659730ea4e21853f925e05f2b089', spec=demon(), height=2.05, posture={'spine_01': (-8, 0, 0), 'spine_02': (-15, 0, 0), 'spine_03': (-20, 0, 0), 'neck_01': (-20, 0, 0), 'Head': (-12, 0, 0), 'clavicle_l': (-20, 0, 0), 'clavicle_r': (-20, 0, 0)}, hi=22000, lo=5000, bake=False, clips=[
        ('idle', 's:Stiff_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:OnToesCrouched_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:Zombie_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True), 'lift'),
        ('attack', 'u2:Zombie_Scratch', {'speed': 1.2}, 'plant'),
        ('attack2', 'u2:Sword_Regular_B', {}, 'plant'),
        ('hit', 'u1:Hit_Head', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
    ]),
}
CFG_EXTRA = json.loads(os.environ.get('RIG_CFG', '{}'))
cfg_detail = lambda: CFG_EXTRA.get('detail', 0.0)

def act_named(name):
    for a in bpy.data.actions:
        if a.name == name and len(a.fcurves): return a
    for a in bpy.data.actions:
        if a.name.startswith(name) and len(a.fcurves): return a
    raise KeyError(name)

def load_source(path, prefix):
    before = set(bpy.data.actions)
    new, arms, _ = R.import_glb(path); a = arms[0]
    for o in new:
        if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
    for act in [x for x in bpy.data.actions if x not in before]: act.name = prefix + ':' + act.name
    return R.Source(a, {c: n for c, n in R.UAL2.items() if n in a.data.bones})

def unskinned(new, arm, skinned):
    """Meshes that ride the rig without a skin (nails, tongue; parented to a node or a bone): skin each rigidly to the
    nearest bone the body's skin uses (by its centre, at rest)."""
    used = set()
    for m in skinned: used |= {g.name for g in m.vertex_groups}
    segs = [(b.name, arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones if b.name in used]
    out = []
    for o in new:
        if o.type != 'MESH' or o in skinned or len(o.data.polygons) < 4 or o.name.startswith('Icosphere'): continue
        c = sum((o.matrix_world @ v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
        best, bn = 1e18, None
        for n, h, t in segs:
            d = t - h; L = d.length_squared
            u = 0 if L < 1e-12 else max(0, min(1, (c - h).dot(d) / L))
            dd = (c - (h + d * u)).length_squared
            if dd < best: best, bn = dd, n
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        g = o.vertex_groups.new(name=bn); g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
        R.log('skinned', o.name, 'to', bn)
        out.append(o)
    return out

def normal_bake(hi, lo, H, size=2048, ext=0.006, ray=0.02):
    """Bake the high mesh's shading normals (geometry + its own normal map) into the low mesh's UVs, one image per
    material that covers a real share of the low mesh; the low mesh gets copies of the materials using them."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 4
    bk = sc.render.bake
    bk.use_selected_to_active = True; bk.cage_extrusion = ext * H / 2; bk.max_ray_distance = ray * H / 2; bk.margin = 8
    bk.normal_space = 'TANGENT'
    counts = {}
    for p in lo.data.polygons: counts[p.material_index] = counts.get(p.material_index, 0) + 1
    total = len(lo.data.polygons)
    imgs = {}
    for i, slot in enumerate(lo.material_slots):
        m = slot.material
        if m is None: continue
        mc = m.copy(); mc.name = m.name + '_baked'; slot.link = 'OBJECT' if False else slot.link
        lo.data.materials[i] = mc
        nt = mc.node_tree
        for n in nt.nodes: n.select = False
        if counts.get(i, 0) / total < 0.15:
            continue
        img = bpy.data.images.new(lo.name + '_nrm_' + str(i), size, size, alpha=False)
        img.colorspace_settings.name = 'Non-Color'; img.generated_color = (0.5, 0.5, 1, 1)
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; tn.select = True; nt.nodes.active = tn
        tn.interpolation = 'Linear'
        imgs[i] = (mc, tn, img)
    # a material without a bake target still needs an active image node, or Cycles refuses: give it a scrap one
    scrap = bpy.data.images.new('scrap', 8, 8)
    for i, slot in enumerate(lo.material_slots):
        if i in imgs or slot.material is None: continue
        nt = slot.material.node_tree; tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = scrap; nt.nodes.active = tn; tn.name = 'scrap'
    if CFG_EXTRA.get('bake_nomap'):
        for slot in hi.material_slots:
            nt = slot.material.node_tree
            for l in list(nt.links):
                if l.to_socket.name == 'Normal' and l.to_node.type == 'BSDF_PRINCIPLED': nt.links.remove(l)
    bpy.ops.object.select_all(action='DESELECT')
    hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    R.log('baking normals', {i: v[2].name for i, v in imgs.items()})
    bpy.ops.object.bake(type='NORMAL')
    for i, slot in enumerate(lo.material_slots):
        if slot.material is None: continue
        nt = slot.material.node_tree
        if 'scrap' in nt.nodes: nt.nodes.remove(nt.nodes['scrap'])
    import numpy as np
    for i, (mc, tn, img) in imgs.items():
        # rays that found the far side of a thin part (fingers, lips) come back as wild normals: flatten those texels
        px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(-1, 4)
        bad = px[:, 2] < 0.55
        px[bad, 0] = 0.5; px[bad, 1] = 0.5; px[bad, 2] = 1.0
        # the source's own normal map (same UVs): its fine detail goes on top of the baked shape (UDN blend)
        src_img = None
        for nd in mc.node_tree.nodes:
            if nd.type == 'NORMAL_MAP' and nd.inputs['Color'].is_linked:
                fn = nd.inputs['Color'].links[0].from_node
                if fn.type == 'TEX_IMAGE' and fn.image and fn.image != img: src_img = fn.image
        if src_img is not None and cfg_detail():
            si = src_img.copy(); si.scale(size, size)
            sp = np.empty(size * size * 4, np.float32); si.pixels.foreach_get(sp); sp = sp.reshape(-1, 4)
            bpy.data.images.remove(si)
            bg = (sp[:, 0] > 0.7) & (sp[:, 1] < 0.35)
            sp[bg, 0] = 0.5; sp[bg, 1] = 0.5; sp[bg, 2] = 1.0
            n1 = px[:, :3] * 2 - 1; n2 = sp[:, :3] * 2 - 1
            n = np.stack([n1[:, 0] + n2[:, 0] * cfg_detail(), n1[:, 1] + n2[:, 1] * cfg_detail(), n1[:, 2]], 1)
            n /= np.linalg.norm(n, axis=1, keepdims=True)
            px[:, :3] = n * 0.5 + 0.5
            R.log('blended the source normal map', src_img.name, 'into', img.name)
        img.pixels.foreach_set(px.ravel()); img.update()
        R.log('flattened', int(bad.sum()), 'wild texels of', size * size)
        img.pack()
        nt = mc.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        nm = None
        if bsdf.inputs['Normal'].is_linked:
            nm = bsdf.inputs['Normal'].links[0].from_node
            if nm.type != 'NORMAL_MAP': nm = None
        if nm is None:
            nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        for l in list(nm.inputs['Color'].links): nt.links.remove(l)
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nm.inputs['Strength'].default_value = 1.0
    bpy.data.images.remove(scrap)
    sc.render.engine = 'BLENDER_EEVEE_NEXT' if hasattr(bpy.types, 'RenderSettings') else sc.render.engine
    R.log('baked normals into', len(imgs), 'maps')

def weld_seams(m, H):
    """Vertices at the same spot (seams between pieces: head and body, UV splits) get the same weights, so they
    cannot pull apart."""
    import numpy as np
    from mathutils import kdtree
    me = m.data; n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    kd = kdtree.KDTree(n)
    for i in range(n): kd.insert(co[i], i)
    kd.balance()
    eps = 2e-4 * H
    seen = set(); fixed = 0
    for i in range(n):
        if i in seen: continue
        grp = [j for _, j, _ in kd.find_range(co[i], eps)]
        if len(grp) < 2: continue
        seen.update(grp)
        acc = {}
        for j in grp:
            for g in me.vertices[j].groups: acc[g.group] = acc.get(g.group, 0) + g.weight / len(grp)
        tot = sum(acc.values()) or 1
        for j in grp:
            for g in list(me.vertices[j].groups):
                if g.group not in acc: m.vertex_groups[g.group].remove([j])
            for gi, w in acc.items(): m.vertex_groups[gi].add([j], w / tot, 'REPLACE')
        fixed += 1
    R.log('welded weights at', fixed, 'shared spots')

def main(key, only=None):
    cfg = dict(CREATURES[key]); cfg.update(CFG_EXTRA.get(key, {}))
    if cfg.get('rig'):
        bpy.ops.wm.open_mainfile(filepath=WORK + cfg['rig'])
        sc = bpy.context.scene; sc.render.fps = R.FPS; sc.render.fps_base = 1
        arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        meshes = [o for o in bpy.data.objects if o.type == 'MESH']
        for o in bpy.data.objects:
            if o not in [arm] + meshes: bpy.data.objects.remove(o, do_unlink=True)
        R.flatten(arm, meshes, [])
    else:
        R.reset()
    srcs = {}
    need = {c[1].split(':')[0] for c in cfg['clips']}
    if 'u2' in need: srcs['u2'] = load_source(U2, 'u2')
    if 'u1' in need: srcs['u1'] = load_source(U1, 'u1')
    if not cfg.get('rig'):
        before = set(bpy.data.actions)
        new, arms, meshes = R.import_glb(RAW + cfg['file'] + '.glb')
        arm = arms[0]
        meshes += unskinned(new, arm, meshes)
        for act in [a for a in bpy.data.actions if a not in before]: bpy.data.actions.remove(act)
        R.flatten(arm, meshes, new)
    tmap = R.resolve(arm, cfg['spec'])
    missing = [c for c in cfg['spec'] if c not in tmap]
    if missing: R.log('UNMAPPED', missing)
    if cfg.get('rig'):
        # already standing, facing -Y at its height: only centre the pelvis over the origin
        p = R.head_of(arm, tmap['pelvis'][0])
        for o in [arm] + meshes: o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
        R.select_only([arm] + meshes); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    else:
        R.stand(arm, meshes, tmap, height=cfg['height'], face=cfg.get('face'))
        R.fold_weights(arm, meshes, tmap['pelvis'][0])
    if len(meshes) > 1:
        R.select_only(meshes); bpy.ops.object.join(); meshes = [bpy.context.view_layer.objects.active]
    meshes[0].name = key
    weld_seams(meshes[0], cfg['height'])
    if cfg.get('atlas', True): A.build(meshes[0], W=cfg.get('atlas_w', 2048), max_tile=cfg.get('max_tile', 1024), upscale=cfg.get('upscale', 1.0), log=R.log, rough=cfg.get('rough', 0.75), name=key)
    t = R.tris(meshes)
    R.log('source tris', t)
    if t > cfg['hi']:
        hi_src = meshes
        lo_new = [mosimp.decimate(meshes[0], cfg['hi'], '_hi', log=R.log)]
        if cfg.get('bake'):
            normal_bake(hi_src[0], lo_new[0], cfg['height'], cfg.get('bake_size', 2048), cfg.get('bake_ext', 0.006), cfg.get('bake_ray', 0.02))
        for m in hi_src: bpy.data.objects.remove(m, do_unlink=True)
        meshes = lo_new; meshes[0].name = key
    lo = [mosimp.decimate(meshes[0], cfg['lo'], '_lod', log=R.log)]
    lo[0].name = key + '_lod'
    import numpy as np
    for mm in meshes + lo:
        for l in mm.data.uv_layers:
            u = np.empty(len(mm.data.loops) * 2, np.float32); l.data.foreach_get('uv', u); l.data.foreach_set('uv', np.clip(u, 0, 1))
    R.log('tris', R.tris(meshes), 'lod', R.tris(lo))
    if cfg.get('atlas', True):
        imgs = {n.image for sl in meshes[0].material_slots if sl.material for n in sl.material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image}
        A.dilate(meshes, sorted(imgs, key=lambda i: i.name), log=R.log)
    acts = []
    meta_all = json.load(open(CLIPS + 'clips.json'))
    for name, source, opts, mode in cfg['clips']:
        if only and name not in only: continue
        kind, clip = source.split(':', 1)
        if cfg.get('posture'): opts = dict(opts, offsets=dict(cfg['posture'], **opts.get('offsets', {})))
        if kind == 's':
            meta = meta_all[clip]
            src = R.bvh_source(CLIPS + clip + '.bvh')
            act = R.retarget(src, src.action, arm, tmap, name, dict(opts, frames=tuple(meta['frames'])))
        else:
            act = R.retarget(srcs[kind], act_named(source), arm, tmap, name, opts)
        R.ground(arm, meshes, act, mode, pelvis=tmap['pelvis'][0], loop=opts.get('loop', False))
        acts.append(act)
    # in-place gaits (UAL): the planted-foot figure overshoots; use the feet's fore-aft sweep (two strides a cycle),
    # calibrated on the mocap gaits whose root travel is known (sweep * 2 / T runs 4-44%, typically ~10%, over the true speed)
    feet = [tmap.get('ball_' + s, tmap.get('foot_' + s))[0] for s in 'lr']
    ad = arm.animation_data or arm.animation_data_create()
    for (name, source, opts, mode) in cfg['clips']:
        if not opts.get('gait') or source.startswith('s:') or name not in bpy.data.actions: continue
        act = bpy.data.actions[name]; ad.action = act
        if act.slots: ad.action_slot = act.slots[0]
        a, b = [int(x) for x in act.frame_range]
        ys = {n: [] for n in feet}
        for f in range(a, b + 1):
            bpy.context.scene.frame_set(f)
            for n in feet: ys[n].append((arm.matrix_world @ arm.pose.bones[n].head).y)
        sweep = sum(max(v) - min(v) for v in ys.values()) / 2
        v = round(2 * sweep / ((b - a) / R.FPS) / 1.1, 3)
        R.log('gait', name, 'planted-foot figure', R.SPEEDS.get(name), '-> sweep figure', v)
        R.SPEEDS[name] = v
    ad.action = None
    R.stretch_report(arm, meshes, acts)
    speeds = {a.name: R.SPEEDS.get(a.name, 0) for a in acts}
    R.tag(arm, creature=key, height=cfg['height'], speeds=speeds)
    R.log('SPEEDS', json.dumps(speeds))
    R.log('HEAD', tmap['Head'][0], tuple(round(x, 4) for x in arm.data.bones[tmap['Head'][0]].head_local), 'tail', tuple(round(x, 4) for x in arm.data.bones[tmap['Head'][0]].tail_local))
    bpy.ops.wm.save_as_mainfile(filepath=OUT + key + '_built.blend')
    R.export(OUT + key + '.glb', arm, meshes + lo, acts)
    for m in meshes: m.hide_set(True); m.select_set(False)
    R.select_only([arm] + lo)
    bpy.ops.export_scene.gltf(filepath=OUT + key + '_lo.glb', export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_def_bones=False, export_skins=True,
                              export_morph=False, export_apply=False, export_yup=True, export_optimize_animation_size=True,
                              export_reset_pose_bones=True, export_rest_position_armature=True, export_anim_slide_to_zero=True, export_extras=True)
    R.log('exported lo', os.path.getsize(OUT + key + '_lo.glb'))

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    main(args[0], set(args[1].split(',')) if len(args) > 1 else None)
