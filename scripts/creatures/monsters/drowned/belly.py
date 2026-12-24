# blender -b -P belly.py -- clips.blend : lowest skin of the trunk, of each hand and foot, and the highest point, in every clip
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); sys.path.insert(0,'/root/lib/motion-kit'); import motion as M
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); m=next(o for o in bpy.data.objects if o.type=='MESH' and not o.name.endswith('_lod')); r=M.Rig(arm,m); own=r.own; T=np.isin(own,['pelvis','spine_01','spine_02','spine_03','neck_01','neck_02','clavicle_l','clavicle_r'])
G={'trunk':T,'head':np.isin(own,['Head','jaw'])}; G.update({b:own==b for b in ('hand_l','hand_r','foot_l','foot_r')}); G['limbs']=~T&~G['head']&~np.isin(own,['hand_l','hand_r','foot_l','foot_r'])
for act in ([bpy.data.actions[x] for x in a[1].split(',')] if len(a)>1 else bpy.data.actions):
    S=r.take(act.name).skin()[...,2]; print('BELLY',act.name,'top',S.max().round(2),{k:(S[:,g].min().round(3),S[:,g].min(1).max().round(3)) for k,g in G.items()})
