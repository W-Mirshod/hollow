# blender -b --factory-startup -P sheet.py -- unpacked.glb outprefix [views] : the finished game mesh in its rest pose, lit from the sides (Cycles)
import bpy, sys, math; from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0]); S = bpy.context.scene
for o in list(S.objects):
    if o.type == 'MESH' and ('lod' in o.name and len(a) < 4 or 'Icosphere' in o.name): bpy.data.objects.remove(o)
arm = next(o for o in S.objects if o.type == 'ARMATURE'); arm.animation_data_clear(); [setattr(b, 'matrix_basis', b.matrix_basis.Identity(4)) for b in arm.pose.bones]; print('TRIS', sum(len(o.data.polygons) for o in S.objects if o.type == 'MESH'))
S.render.engine = 'CYCLES'; S.cycles.samples = 24; S.cycles.use_denoising = True; S.cycles.device = 'CPU'; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.20, .22, .25, 1); b.inputs[1].default_value = .55; c = Vector((0, .05, 1.3)); H = 2.5
def L(p, e, s, col): d = bpy.data.lights.new('l', 'AREA'); d.energy = e * H * H; d.size = s * H; d.color = col; o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = c + Vector(p) * H; o.rotation_euler = (c - o.location).to_track_quat('-Z', 'Y').to_euler()
L((-1.4, -1.8, 1.2), 75, .7, (1, .95, .88)); L((1.8, -1, .3), 18, 1.2, (.8, .9, 1)); L((.6, 2, 1.2), 80, .8, (.8, .88, 1)); L((-1.5, 1.5, .4), 30, 1, (1, .9, .8))
cam = bpy.data.cameras.new('c'); cam.lens = 85; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
V = {'front': (0, 2.62, 1.25, 0), 'q': (-40, 2.62, 1.25, 0), 'side': (90, 2.62, 1.25, .1), 'back': (180, 2.62, 1.25, 0), 'face': (0, .46, 2.27, 0), 'face3q': (-38, .50, 2.25, 0), 'chest': (14, 1.0, 1.95, 0)}
for k in (a[2].split(',') if len(a) > 2 else V):
    az, h, z, dy = V[k]; full = h > 2; S.render.resolution_x, S.render.resolution_y = (600, 1200) if full else (900, 900); r = math.radians(az); t = Vector((0, dy if full else -.10, z)); D = h * 85 / 36; co.location = t + Vector((math.sin(r), -math.cos(r), .02)) * D; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 94; S.render.filepath = f'{a[1]}_{k}.jpg'; bpy.ops.render.render(write_still=True)
