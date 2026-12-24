# blender -b file.blend -P clipsheet.py -- out.jpg clip[,clip] [frames per clip] [azimuth] [cell px] [from:to seconds] : contact sheet of clips, many frames each
import bpy, sys, math, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; out, names = a[0], a[1].split(','); K = int(a[2]) if len(a) > 2 else 10; az = [math.radians(float(x)) for x in (a[3] if len(a) > 3 else '50').split(',')]; N = int(a[4]) if len(a) > 4 else 220
span = [float(x) for x in a[5].split(':')] if len(a) > 5 else None
S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); ms = [o for o in S.objects if o.type == 'MESH']
for o in ms: o.hide_render = 'lod' in o.name and any('lod' not in x.name for x in ms)
S.render.engine = 'BLENDER_WORKBENCH'; sh = S.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE' if any(n.type == 'TEX_IMAGE' for m in ms for x in m.data.materials if x and x.node_tree for n in x.node_tree.nodes) else 'MATERIAL'; sh.show_cavity = True
for x in [x for x in S.objects if x.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(x)
R = 2.5; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = R; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.clip_end = 40
me = bpy.data.meshes.new('floor'); me.from_pydata([(-5, -5, 0), (5, -5, 0), (5, 5, 0), (-5, 5, 0), (0, -1.2, 0), (0, 1.2, 0)], [(4, 5)], [(0, 1, 2, 3)]); fl = bpy.data.objects.new('floor', me); S.collection.objects.link(fl)
S.render.resolution_x = S.render.resolution_y = N; S.render.image_settings.file_format = 'PNG'; S.display.shading.background_type = 'VIEWPORT'; S.display.shading.background_color = (.12, .13, .14); ad = arm.animation_data or arm.animation_data_create(); rows = []
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
for nm in names:
    act = bpy.data.actions[nm]; ad.action = act; ad.action_slot = act.slots[0]; f0, f1 = act.frame_range
    if span: f0, f1 = span[0] * 30, min(f1, span[1] * 30)
    for z in az:
        w = 3.3 if nm == 'death' else R; cam.ortho_scale = w; t = Vector((0, .75 if nm == 'death' else 0, w * .42)); co.location = t + Vector((math.sin(z), -math.cos(z), .1)) * 9; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); row = []
        for i in range(K):
            S.frame_set(int(round(f0 + (f1 - f0) * i / (K - 1)))); S.render.filepath = bpy.app.tempdir + 'f.png'; bpy.ops.render.render(write_still=True)
            im = bpy.data.images.load(S.render.filepath); px = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(px); row.append(px.reshape(N, N, 4)[::-1, :, :3]); bpy.data.images.remove(im)
        rows.append(np.hstack(row))
g = np.clip(np.vstack(rows), 0, 1) ** .62; o = bpy.data.images.new('s', g.shape[1], g.shape[0]); o.pixels.foreach_set(np.dstack([g, np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); o.filepath_raw = out; o.file_format = 'JPEG'; o.save()
