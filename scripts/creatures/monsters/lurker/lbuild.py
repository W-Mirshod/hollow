# blender -b --factory-startup -P lbuild.py -- <rig.blend> <out folder> [clip,clip] : the lurker for the game.
# Far mesh (ai3d/build.py's far_mesh), then every clip of anim/clips.py keyed onto the 26 bones, floor check, export.
import bpy, sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/ai3d', HERE + '/../anim']
import hollow_rig as R, build as B, rig as K, clips as CL
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1:]; rigf, out = a[:2]; only = set(a[2].split(',')) if len(a) > 2 and a[2] else None; NAME = 'lurker'; HEIGHT = 2.2; LO = int(os.environ.get('LO', 3000))
bpy.ops.wm.open_mainfile(filepath=rigf); sc = bpy.context.scene; sc.render.fps = 30; sc.render.fps_base = 1
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); meshes = [o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
R.flatten(arm, meshes, []); p = R.head_of(arm, 'pelvis')
for o in [arm] + meshes: o.matrix_world = Matrix.Translation((-p.x, -p.y, 0)) @ o.matrix_world
R.select_only([arm] + meshes); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = meshes[0]; m.name = m.data.name = NAME; m.data.validate()
far = os.environ.get('FAR', '1') == '1'; lo = [B.far_mesh(m, LO, NAME + '_lod')] if far else []; R.log('tris', R.tris([m]), 'lod', R.tris(lo))
J = {}
for b, h, t, _ in K.BONES: J[h] = list(arm.data.bones[b].head_local); J[t] = J.get(t) or list(arm.data.bones[b].tail_local)
json.dump(J, open(out + '/joints_built.json', 'w'), indent=1)
rig = K.Rig(J); base = K.defaults(rig); rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}; order = [b for b, *_ in K.BONES]; acts = []; ad = arm.animation_data or arm.animation_data_create()
for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'
def key(c):
    act = bpy.data.actions.new(c.name); ad.action = act; act.use_fake_user = True; last = {}; rig.reach = 0
    for f in range(c.frames()):
        D, H = rig.solve(c.pose(min(f / 30, c.dur), base)); M = {}
        for b in order: x = (Matrix(D[b].tolist()) @ rest[b].to_3x3()).to_4x4(); x.translation = Vector(H[b]); M[b] = x
        for b in order:
            pr = arm.data.bones[b].parent; B0 = rest[b].inverted() @ M[b] if pr is None else (rest[pr.name].inverted() @ rest[b]).inverted() @ M[pr.name].inverted() @ M[b]
            q = B0.to_quaternion()
            if b in last and q.dot(last[b]) < 0: q.negate()
            last[b] = q; pb = arm.pose.bones[b]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f, group=b)
            if b in ('pelvis', 'jaw'): pb.location = B0.translation; pb.keyframe_insert('location', frame=f, group=b)
    # how low the skin gets, and how far joints pulled apart (they never should)
    lows = [];
    for f in range(0, c.frames(), 2): sc.frame_set(f); lows.append(R.lowest([m], 1))
    print('CLIP', c.name, c.frames(), 'frames, legs at', round(rig.reach, 3), 'of full, lowest skin', round(min(lows), 3), 'to', round(max(lows), 3), 'at the end', round(lows[-1], 3)); ad.action = None; return act
cl = [c for c in CL.make(rig) if not only or c.name in only]; acts = [key(c) for c in cl]
R.stretch_report(arm, [m], acts)
speeds = {c.name: c.speed for c in cl}; R.tag(arm, creature=NAME, height=HEIGHT, speeds=speeds); R.log('SPEEDS', json.dumps(speeds))
keep = [arm, m] + lo
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.ops.wm.save_as_mainfile(filepath=out + f'/{NAME}_built.blend'); R.export(out + f'/{NAME}.glb', arm, [m] + lo, acts)
