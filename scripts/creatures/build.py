# Build one creature: blender -b --factory-startup --python build.py -- <creature> [clip,clip,...]
# Paths (environment): HOLLOW_RAW, the folder of downloaded Objaverse GLBs (<uid>.glb); HOLLOW_UAL1 and HOLLOW_UAL2, the
# Quaternius Universal Animation Library GLBs; HOLLOW_CLIPS, the cut 100STYLE clips (bvhcut.py); HOLLOW_OUT, where the
# built files go. See README.md.
import bpy, sys, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hollow_rig as R

WORK = os.environ.get('HOLLOW_WORK', os.path.join(HERE, 'work'))
RAW = os.environ.get('HOLLOW_RAW', os.path.join(WORK, 'raw')) + '/'
U2 = os.environ.get('HOLLOW_UAL2', os.path.join(WORK, 'ual', 'UAL2_Standard.glb'))
U1 = os.environ.get('HOLLOW_UAL1', os.path.join(WORK, 'ual', 'AnimationLibrary_Godot_Standard.glb'))
CLIPS = os.environ.get('HOLLOW_CLIPS', os.path.join(WORK, 'clips')) + '/'
OUT = os.environ.get('HOLLOW_OUT', os.path.join(WORK, 'out')) + '/'
os.makedirs(OUT, exist_ok=True)

def mixamo(pre='mixamorig:'):
    m = {'pelvis': pre + 'Hips', 'spine_01': pre + 'Spine', 'spine_02': pre + 'Spine1', 'spine_03': pre + 'Spine2', 'neck_01': pre + 'Neck', 'Head': pre + 'Head'}
    for s, S in (('l', 'Left'), ('r', 'Right')):
        m.update({'clavicle_' + s: f'{pre}{S}Shoulder', 'upperarm_' + s: f'{pre}{S}Arm', 'lowerarm_' + s: f'{pre}{S}ForeArm', 'hand_' + s: f'{pre}{S}Hand',
                  'thigh_' + s: f'{pre}{S}UpLeg', 'calf_' + s: f'{pre}{S}Leg', 'foot_' + s: f'{pre}{S}Foot', 'ball_' + s: f'{pre}{S}ToeBase'})
    return m

def hollowed():
    m = {'pelvis': 'Bone', 'spine_01': 'Bone.002', 'spine_02': 'Bone.001', 'neck_01': ['Bone.003', 'Bone.004'], 'Head': 'Bone.005'}
    for s, S in (('l', 'L'), ('r', 'R')):
        m.update({'clavicle_' + s: f'Bone.006.{S}', 'upperarm_' + s: f'Bone.007.{S}', 'lowerarm_' + s: f'Bone.008.{S}', 'hand_' + s: f'Bone.009.{S}',
                  'thigh_' + s: f'Bone.029.{S}', 'calf_' + s: f'Bone.030.{S}', 'foot_' + s: f'Bone.031.{S}', 'ball_' + s: f'Bone.032.{S}'})
    return m

def biped(pre='Bip001 '):
    m = {'pelvis': pre + 'Pelvis', 'spine_01': pre + 'Spine', 'spine_02': pre + 'Spine1', 'spine_03': pre + 'Spine2',
         'neck_01': [pre + 'Neck', pre + 'Neck1', pre + 'Neck2', pre + 'Neck3', pre + 'Neck4'], 'Head': pre + 'Head'}
    for s, S in (('l', 'L'), ('r', 'R')):
        # Biped twist bones hang off the clavicle / upper arm / spine: they ride with their limb bone
        m.update({'clavicle_' + s: f'{pre}{S} Clavicle', 'upperarm_' + s: [f'{pre}{S} UpperArm', f'{pre}{S}UpArmTwist'],
                  'lowerarm_' + s: [f'{pre}{S} Forearm', f'{pre}{S} ForeTwist'], 'hand_' + s: f'{pre}{S} Hand',
                  'thigh_' + s: [f'{pre}{S} Thigh', f'{pre}{S}ThighTwist'], 'calf_' + s: f'{pre}{S} Calf', 'foot_' + s: f'{pre}{S} Foot', 'ball_' + s: f'{pre}{S} Toe0'})
    return m

def cat(pre='Base Human'):
    m = {'pelvis': pre + 'Pelvis', 'spine_01': pre + 'Spine1', 'spine_02': [pre + 'Spine2', pre + 'Spine3'], 'spine_03': pre + 'Ribcage',
         'neck_01': [pre + 'Neck1', pre + 'Neck2', pre + 'Neck3', pre + 'Neck4'], 'Head': pre + 'Head'}
    for s in 'LR':
        c = s.lower()
        m.update({'clavicle_' + c: f'{pre}{s}Collarbone', 'upperarm_' + c: f'{pre}{s}Upperarm1', 'lowerarm_' + c: f'{pre}{s}Forearm1', 'hand_' + c: f'{pre}{s}Palm',
                  'thigh_' + c: f'{pre}{s}Thigh', 'calf_' + c: f'{pre}{s}Calf', 'foot_' + c: f'{pre}{s}Foot'})
    return m

# clip: (name, source, opts, ground mode). source 'u1:Name' / 'u2:Name' (Quaternius UAL, CC0) or 's:Take' (100STYLE, CC BY 4.0)
LOOP = {'loop': True}
CREATURES = {
    'hollowed': dict(file='bf2562338f7a40be800623c3af7f7c99', spec=hollowed(), height=1.88, rebind=(None, 0), hi=20000, lo=3500, clips=[
        ('idle', 's:Depressed_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('idle2', 's:BentForward_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:DragRightLeg_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('walk2', 's:Depressed_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:BentForward_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True, speed=.92), 'lift'),
        ('attack', 'u2:Zombie_Scratch', {}, 'plant'),
        ('attack2', 'u1:Sword_Attack', {'speed': 1.25}, 'plant'),
        ('hit', 'u1:Hit_Chest', {'speed': .8}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
        ('rise', 'u2:LayToIdle', {'speed': .8}, 'lift'),
    ]),
    'grinner': dict(file='29d25984795b40d6bc9ad3169ea00472', spec=mixamo(), height=2.05, hi=20000, lo=3500, clips=[
        ('idle', 's:OnToesBentForward_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:OnToesBentForward_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 'u1:Sprint_Loop', dict(LOOP, gait=True), 'lift'),
        ('attack', 'u2:Sword_Regular_B', {}, 'plant'),
        ('attack2', 'u2:Zombie_Scratch', {'speed': 1.4}, 'plant'),
        ('hit', 'u1:Hit_Head', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
        ('rise', 'u2:LayToIdle', {}, 'lift'),
    ]),
    'sow': dict(file='bba636efaee04b3ea988b2ae4487cfc1', spec=biped(), height=2.2, hi=20000, lo=3500, clips=[
        ('idle', 's:Heavyset_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:Heavyset_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:Heavyset_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True, speed=.85), 'lift'),
        ('attack', 'u1:Punch_Cross', {}, 'plant'),
        ('attack2', 'u1:Sword_Attack', {}, 'plant'),
        ('hit', 'u1:Hit_Chest', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
        ('scream', 's:BeatChest_ID_150', dict(face='pelvis'), 'plant'),
        ('rise', 'u2:LayToIdle', {'speed': .8}, 'lift'),
    ]),
    'pale': dict(file='afad51522f28489aa4ce7f50caf0cf66', spec=cat(), height=2.3, hi=20000, lo=3500, clips=[
        ('idle', 's:Stiff_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('idle2', 's:InTheDark_ID', dict(LOOP, face='pelvis'), 'plant'),
        ('walk', 's:Monk_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('walk2', 's:OnToesCrouched_FW', dict(LOOP, face='travel', gait=True), 'plant'),
        ('run', 's:Rushed_FR', dict(LOOP, face='travel', gait=True), 'lift'),
        ('sprint', 'u1:Sprint_Loop', dict(LOOP, gait=True), 'lift'),
        ('attack', 'u2:Zombie_Scratch', {'speed': 1.2}, 'plant'),
        ('attack2', 'u2:Sword_Regular_C', {}, 'plant'),
        ('hit', 'u1:Hit_Head', {}, 'plant'),
        ('death', 'u1:Death01', {'travel': True}, 'death'),
        ('rise', 'u2:LayToIdle', {'speed': .7}, 'lift'),
    ]),
}
def act_named(name, arm=None):
    for a in bpy.data.actions:
        if a.name == name and len(a.fcurves): return a
    for a in bpy.data.actions:
        if a.name.startswith(name) and len(a.fcurves): return a
    raise KeyError(name)

def main(key, only=None):
    cfg = CREATURES[key]
    R.reset()
    srcs = {}
    need = {c[1].split(':')[0] for c in cfg['clips']}
    if 'u2' in need:
        new, arms, _ = R.import_glb(U2); a = arms[0]
        for o in new:
            if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
        for act in list(bpy.data.actions): act.name = 'u2:' + act.name
        srcs['u2'] = R.Source(a, {c: n for c, n in R.UAL2.items() if n in a.data.bones})
    if 'u1' in need:
        before = set(bpy.data.actions)
        new, arms, _ = R.import_glb(U1); a = arms[0]
        for o in new:
            if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)
        for act in [a for a in bpy.data.actions if a not in before]: act.name = 'u1:' + act.name
        srcs['u1'] = R.Source(a, {c: n for c, n in R.UAL1.items() if n in a.data.bones})
    before = set(bpy.data.actions)
    new, arms, meshes = R.import_glb(RAW + cfg['file'] + '.glb')
    arm = arms[0]
    own = [a for a in bpy.data.actions if a not in before]
    if cfg.get('rebind') is not None:
        act = next(a for a in own if cfg['rebind'][0] in a.name) if cfg['rebind'][0] else None
        body = R.resolve(arm, {'pelvis': cfg['spec']['pelvis']})['pelvis'][0]
        R.refold(arm, meshes, act, cfg['rebind'][1], body)
    for act in own: bpy.data.actions.remove(act)
    R.flatten(arm, meshes, new)
    tmap = R.resolve(arm, cfg['spec'])
    missing = [c for c in cfg['spec'] if c not in tmap]
    if missing: R.log('UNMAPPED', missing)
    R.stand(arm, meshes, tmap, height=cfg['height'])
    R.fold_weights(arm, meshes, tmap['pelvis'][0] if not cfg.get('body') else cfg['body'])
    # join the meshes into one per creature (one draw call per material)
    if len(meshes) > 1:
        R.select_only(meshes); bpy.ops.object.join(); meshes = [bpy.context.view_layer.objects.active]
    meshes[0].name = key
    t = R.tris(meshes)
    if t > cfg['hi']:
        meshes = [m for m in meshes]
        hi = R.decimate(meshes, cfg['hi'] / t, suffix='')
        for m in meshes: bpy.data.objects.remove(m, do_unlink=True)
        meshes = hi; meshes[0].name = key
    lo = R.decimate(meshes, cfg['lo'] / R.tris(meshes), suffix='_lod')
    lo[0].name = key + '_lod'
    R.log('tris', R.tris(meshes), 'lod', R.tris(lo))
    acts = []
    for name, source, opts, mode in cfg['clips']:
        if only and name not in only: continue
        kind, clip = source.split(':', 1)
        if kind == 's':
            meta = json.load(open(CLIPS + 'clips.json'))[clip]
            src = R.bvh_source(CLIPS + clip + '.bvh')
            act = R.retarget(src, src.action, arm, tmap, name, dict(opts, frames=tuple(meta['frames'])))
        else:
            act = R.retarget(srcs[kind], act_named(source), arm, tmap, name, opts)
        R.ground(arm, meshes, act, mode, pelvis=tmap['pelvis'][0], loop=opts.get('loop', False))
        acts.append(act)
    R.stretch_report(arm, meshes, acts)
    R.tag(arm, creature=key, height=cfg['height'], speeds={a.name: R.SPEEDS.get(a.name, 0) for a in acts})
    R.log('SPEEDS', json.dumps({a.name: R.SPEEDS.get(a.name, 0) for a in acts}))
    R.export(OUT + key + '.glb', arm, meshes + lo, acts)
    # phone file: the low mesh only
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
