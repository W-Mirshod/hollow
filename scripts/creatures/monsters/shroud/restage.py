# blender -b built.blend -P restage.py -- out.blend out.glb clip,clip : keys the named clips again on the finished model and writes the GLB (nothing is baked again)
import bpy, sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.environ['AI'], os.path.dirname(os.environ['AI'])]
import hollow_rig as R, motion_shroud as M
a = sys.argv[sys.argv.index('--') + 1:]; bpy.context.scene.render.fps = 30; arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); M.all_clips(arm, set(a[2].split(',')))
ms = [bpy.data.objects['shroud'], bpy.data.objects['shroud_lod']]; acts = [bpy.data.actions[n] for n in M.CLIPS]; R.stretch_report(arm, ms[:1], [bpy.data.actions[x] for x in a[2].split(',')], samples=9); bpy.ops.wm.save_as_mainfile(filepath=a[0]); R.export(a[1], arm, ms, acts)
