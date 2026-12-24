# blender -b --factory-startup -P clips4.py -- <built.blend|game.glb> <out.jpg> [azimuth] : five frames of every clip, for bodies longer than tall
import bpy, sys, math, os, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1 :]; az = math.radians(float(a[2]) if len(a) > 2 else 50)
if a[0].endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=a[0])
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); ms = [o for o in S.objects if o.type == 'MESH']
near = [o for o in ms if 'lod' not in o.name] or ms
for o in ms: o.hide_render = o not in near
ad = arm.animation_data or arm.animation_data_create()
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
S.render.engine = 'BLENDER_WORKBENCH'; S.display.shading.light = 'STUDIO'; S.display.shading.color_type = 'TEXTURE'; S.display.shading.show_cavity = True
for x in [x for x in S.objects if x.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(x)
vs = [near[0].matrix_world @ Vector(c) for o in near for c in o.bound_box]; H = max(v.z for v in vs) - min(v.z for v in vs); W = max(max(abs(v.x), abs(v.y)) for v in vs) * 2
R = max(H * 1.35, W * 1.12) * float(os.environ.get('CW', 1)); S.world = bpy.data.worlds.new('w'); S.world.color = (.16, .17, .18); cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = R; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
t = Vector((0, 0, R * float(os.environ.get('CZ', .22)))); co.location = t + Vector((math.sin(az), -math.cos(az), .12)) * R * 3; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.clip_end = R * 9
N = 380; NH = 250; S.render.resolution_x, S.render.resolution_y = N, NH; S.render.image_settings.file_format = 'PNG'; acts = sorted(bpy.data.actions, key=lambda x: x.name); rows = []
me = bpy.data.meshes.new('floor'); me.from_pydata([(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], [], [(0, 1, 2, 3)]); fl = bpy.data.objects.new('floor', me); S.collection.objects.link(fl)
for act in acts:
    ad.action = act
    if act.slots: ad.action_slot = act.slots[0]
    f0, f1 = act.frame_range; row = []
    for i in range(5):
        S.frame_set(int(round(f0 + (f1 - f0) * i / 4))); S.render.filepath = bpy.app.tempdir + 'f.png'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(S.render.filepath); px = np.empty(NH * N * 4, np.float32); im.pixels.foreach_get(px); row.append(px.reshape(NH, N, 4)[::-1, :, :3]); bpy.data.images.remove(im)
    rows.append(np.hstack(row)); print('CLIP', act.name, int(f1 - f0), 'frames')
half = (len(rows) + 1) // 2; rows += [np.ones_like(rows[0])] * (2 * half - len(rows)); g = np.hstack([np.vstack(rows[:half]), np.vstack(rows[half:])])
o = bpy.data.images.new('s', g.shape[1], g.shape[0]); o.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); o.filepath_raw = os.path.abspath(a[1]); o.file_format = 'JPEG'; o.save()
print('order, down the left half then the right:', ' '.join(x.name for x in acts))
