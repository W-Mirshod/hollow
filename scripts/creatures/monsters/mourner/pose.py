# blender -b --factory-startup -P pose.py -- built.blend out.jpg '[{"az":..,"el":..,"z":..,"zoom":..,"pose":{"jaw":[x,y,z],..}} ..]' [cols] : poses in body axes degrees, workbench
import bpy, sys, json, math, numpy as np
from mathutils import Vector, Quaternion
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); S = bpy.context.scene
arm = next(o for o in S.objects if o.type == 'ARMATURE'); ms = [o for o in S.objects if o.type == 'MESH']
want = '_lod' if len(a) > 4 and a[4] == 'lod' else ''
for o in ms: o.hide_render = ('_lod' in o.name) != bool(want)
if arm.animation_data: arm.animation_data.action = None
S.render.engine = 'BLENDER_WORKBENCH'; S.display.shading.light = 'STUDIO'; S.display.shading.color_type = 'TEXTURE'; S.display.shading.show_cavity = False; S.display.shading.show_specular_highlight = False; S.display.shading.show_backface_culling = True
if S.world is None: S.world = bpy.data.worlds.new('w')
S.display.shading.background_type = 'VIEWPORT'; S.display.shading.background_color = (.35, .37, .39)
N = 640; S.render.resolution_x = S.render.resolution_y = N; S.render.image_settings.file_format = 'PNG'; cam = bpy.data.cameras.new('c'); cam.lens = 85; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
sh = json.loads(a[2]); C = int(a[3]) if len(a) > 3 else 4; ims = []
for s in sh:
    for pb in arm.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    f = lambda d: Quaternion((0, 0, 1), math.radians(d[2])) @ Quaternion((0, 1, 0), math.radians(d[1])) @ Quaternion((1, 0, 0), math.radians(d[0]))
    if 'clip' in s:
        ad = arm.animation_data or arm.animation_data_create(); ad.action = bpy.data.actions[s['clip']]; ad.action_slot = ad.action.slots[0]; S.frame_set(s['f'])
    else:
        if arm.animation_data: arm.animation_data.action = None
        for k, d in s.get('pose', {}).items(): r = arm.data.bones[k].matrix_local.to_quaternion(); arm.pose.bones[k].rotation_quaternion = r.inverted() @ f(d) @ r
    az, el = math.radians(s.get('az', 0)), math.radians(s.get('el', 4)); t = Vector((s.get('x', 0), s.get('y', 0), s.get('z', .5))); Z = s.get('zoom', 1.3); D = max(Z, .9) / .4235; cam.lens = 85 * max(Z, .9) / Z
    co.location = t + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * D; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = bpy.app.tempdir + 'p.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath); px = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(px); ims.append(px.reshape(N, N, 4)[::-1, :, :3]); bpy.data.images.remove(im)
while len(ims) % C: ims.append(np.ones_like(ims[0]))
g = np.vstack([np.hstack(ims[i:i + C]) for i in range(0, len(ims), C)]); o = bpy.data.images.new('s', g.shape[1], g.shape[0]); o.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); o.filepath_raw = a[1]; o.file_format = 'JPEG'; o.save()
