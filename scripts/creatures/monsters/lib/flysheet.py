# blender -b --factory-startup -P flysheet.py -- <built.blend> <out.jpg> [azimuth=50] [frames=5] [cell=400] [clips=idle,fly] [cols=1]
# contact sheet of a flyer's clips on a light ground, no floor (kit/clips.py is for things that walk)
import bpy, sys, math, os, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; o = dict(x.split('=') for x in a[2:]); N = int(o.get('cell', 400)); K = int(o.get('frames', 5)); cols = int(o.get('cols', 1)); az = math.radians(float(o.get('azimuth', 50)))
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a[0])); S = bpy.context.scene; arm = next(x for x in S.objects if x.type == 'ARMATURE'); ms = [x for x in S.objects if x.type == 'MESH']; near = [x for x in ms if 'lod' not in x.name] or ms
if o.get('lod'): near = [x for x in ms if 'lod' in x.name]
for x in ms: x.hide_render = x not in near
for x in [x for x in S.objects if x.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(x)
ad = arm.animation_data or arm.animation_data_create(); [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]
S.render.engine = 'BLENDER_WORKBENCH'; sh = S.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_cavity = True; sh.background_type = 'WORLD'; S.display.render_aa = '8'
wd = bpy.data.worlds.new('w'); wd.color = (.32, .34, .37); S.world = wd; S.view_settings.view_transform = 'Standard'
vs = [x.matrix_world @ Vector(c) for x in near for c in x.bound_box]; H = max(v.z for v in vs) - min(v.z for v in vs); Wd = max(max(abs(v.x), abs(v.y)) for v in vs) * 2
R = float(o.get('size', max(H * 1.5, Wd * 1.12))); cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = R; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.clip_end = R * 9
t = Vector((0, 0, H * float(o.get('mid', .58)))); co.location = t + Vector((math.sin(az), -math.cos(az), float(o.get('up', .1)))) * R * 3; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
S.render.resolution_x = S.render.resolution_y = N; S.render.image_settings.file_format = 'PNG'; rows = []; want = o.get('clips'); acts = [bpy.data.actions[n] for n in want.split(',')] if want else sorted(bpy.data.actions, key=lambda x: x.name)
for act in acts:
    ad.action = act
    if act.slots: ad.action_slot = act.slots[0]
    f0, f1 = act.frame_range; row = []
    for i in range(K):
        S.frame_set(int(round(f0 + (f1 - f0) * i / (K - 1)))); S.render.filepath = bpy.app.tempdir + 'f.png'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(S.render.filepath); px = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(px); row.append(px.reshape(N, N, 4)[::-1, :, :3]); bpy.data.images.remove(im)
    rows.append(np.hstack(row)); print('CLIP', act.name, int(f1 - f0), 'frames')
half = -(-len(rows) // cols); rows += [np.full_like(rows[0], .6)] * (cols * half - len(rows)); g = np.hstack([np.vstack(rows[c * half:(c + 1) * half]) for c in range(cols)])
im = bpy.data.images.new('s', g.shape[1], g.shape[0]); im.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); im.filepath_raw = os.path.abspath(a[1]); im.file_format = 'JPEG'; im.save()
print('order', ' '.join(x.name for x in acts))
