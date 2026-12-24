# blender -b --factory-startup -P fartest.py -- <build.glb> <clip> <second> <out.jpg> : the phone's mesh in a pose, seen close
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = 30; bpy.ops.import_scene.gltf(filepath=a[0])
S = bpy.context.scene; r = [o for o in S.objects if o.type == 'ARMATURE'][0]; [bpy.data.objects.remove(o) for o in list(S.objects) if o.type == 'MESH' and len(o.vertex_groups) < 5]
ac = bpy.data.actions[a[1]]; [setattr(t, 'mute', True) for t in r.animation_data.nla_tracks]; r.animation_data.action = ac
if hasattr(r.animation_data, 'action_slot') and ac.slots: r.animation_data.action_slot = ac.slots[0]
S.frame_set(int(ac.frame_range[0] + float(a[2]) * 30)); bpy.ops.wm.save_as_mainfile(filepath=a[3])
