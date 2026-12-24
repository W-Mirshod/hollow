# blender -b --factory-startup -P eye.py -- <file.blend> <out.jpg> <clip,clip> frames size [dist,az[;dist,az]] [lod] : what the player sees: a camera 1.6 m up, dist metres away, looking at the thing's middle, 60 degrees wide
import bpy, sys, math, os, numpy as np; from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1 :]; bpy.ops.wm.open_mainfile(filepath=a[0]); S = bpy.context.scene; arm = next(o for o in S.objects if o.type == 'ARMATURE'); ms = [o for o in S.objects if o.type == 'MESH']; lod = len(a) > 6; near = [o for o in ms if ('lod' in o.name) == lod] or ms
for o in ms: o.hide_render = o not in near
n, N = int(a[3]), int(a[4]); ad = arm.animation_data or arm.animation_data_create(); [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]
S.render.engine = 'BLENDER_WORKBENCH'; S.display.shading.light = 'STUDIO'; S.display.shading.color_type = 'TEXTURE'; S.display.shading.show_cavity = True; S.display.render_aa = '5'; S.world = S.world or bpy.data.worlds.new('w'); S.world.use_nodes = False; S.world.color = (.10, .12, .14)
cam = bpy.data.cameras.new('c'); cam.angle = math.radians(62); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
me = bpy.data.meshes.new('f'); g = np.linspace(-4, 4, 17); V = [(x, y, 0) for y in g for x in g]; F = [(i * 17 + j, i * 17 + j + 1, i * 17 + j + 18, i * 17 + j + 17) for i in range(16) for j in range(16) if (i + j) % 2]; me.from_pydata(V, [], F); S.collection.objects.link(bpy.data.objects.new('f', me))
S.render.resolution_x, S.render.resolution_y = N, int(N * .75); S.render.image_settings.file_format = 'BMP'; rows = []; H = int(N * .75)
for c in a[2].split(','):
    act = bpy.data.actions[c]; ad.action = act; ad.action_slot = act.slots[0]; f0, f1 = act.frame_range
    for v in (a[5] if len(a) > 5 else '2.5,0').split(';'):
        d, z = [float(x) for x in v.split(',')]; z = math.radians(z); co.location = (math.sin(z) * d, -math.cos(z) * d, 1.6); co.rotation_euler = (Vector((0, -.2, float(os.environ.get('AIM', .55)))) - co.location).to_track_quat('-Z', 'Y').to_euler(); row = []
        for i in range(n):
            S.frame_set(round(f0 + (f1 - f0) * i / (n - 1))); S.render.filepath = bpy.app.tempdir + 'f.bmp'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath); px = np.empty(N * H * 4, np.float32); im.pixels.foreach_get(px); row.append((px.reshape(H, N, 4)[::-1, :, :3] * 255).astype(np.uint8)); bpy.data.images.remove(im)
        rows.append(np.hstack(row))
g = np.vstack(rows); np.save(a[1] + '.npy', g); os.system(f'''python3 -c "import numpy as n,sys;from PIL import Image;Image.fromarray(n.load('{a[1]}.npy')).save('{a[1]}',quality=88)"; rm {a[1]}.npy''')
