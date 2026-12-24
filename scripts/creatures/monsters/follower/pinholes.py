# blender -b <file.blend> -P pinholes.py -- out.png [mesh] [clip:frame,...] : daylight through the skin. Writes the silhouettes, back faces culled; pinholes_count.py counts the small spots of background inside
import bpy, sys, math, numpy as np; from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; S = bpy.context.scene; name = a[1] if len(a) > 1 else 'follower'; poses = a[2].split(',') if len(a) > 2 else [None]; N = 900; m = bpy.data.objects[name]
for o in S.objects: o.hide_render = o is not m
arm = next((o for o in S.objects if o.type == 'ARMATURE'), None)
if arm and arm.animation_data: [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]; arm.animation_data.action = None
S.render.engine = 'BLENDER_WORKBENCH'; h = S.display.shading; h.light = 'FLAT'; h.color_type = 'SINGLE'; h.single_color = (0, 0, 0); h.show_backface_culling = True; h.show_cavity = False; S.display.render_aa = 'OFF'; S.render.film_transparent = True; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.resolution_x = S.render.resolution_y = N
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2.8; c.clip_end = 40; co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co; ims = []; tot = 0
for p in poses:
    if p: n, f = p.split(':'); act = bpy.data.actions[n]; arm.animation_data.action = act; arm.animation_data.action_slot = act.slots[0]; S.frame_set(int(f))
    for az in (0, 35, 90, 145, 180, 215, 270, 325):
        r = math.radians(az); t = Vector((0, 0, 1.3)); co.location = t + Vector((math.sin(r), -math.cos(r), .05)) * 12; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = bpy.app.tempdir + 'p.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath); px = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(px); A = px.reshape(N, N, 4)[::-1, :, 3] > .5
        ims.append(A)
np.save(a[0], np.stack(ims))
