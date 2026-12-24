# where each part of the body is over the ground in the last frame of death
import bpy,sys,numpy as np
bpy.ops.wm.open_mainfile(filepath='/root/work/build/ringer_built.blend'); sys.path.insert(0,'/root/lib/motion-kit'); import motion as M
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); m=next(o for o in bpy.data.objects if o.type=='MESH' and not o.name.endswith('_lod')); r=M.Rig(arm,m); P=r.take('death'); S=P.skin(); D,H=P.world()
for f in (18,24,30,57): print('LIE',f,{b:(round(float(S[f][r.own==b][:,2].min()),2),round(float(H[b][f][2]),2)) for b in ('Head','spine_03','spine_02','pelvis','thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r','ball_l','ball_r','hand_l','hand_r','rope_3','cloak_1')})
