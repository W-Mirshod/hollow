# blender -b --factory-startup -P eyes.py : where the two eyes sit from the head bone, in the pose the skin is bound in ([half spacing, up, forward], metres), for roster.json
import bpy, os, sys, json, numpy as np
bpy.ops.wm.open_mainfile(filepath='/root/work/work/drowned_rig.blend'); HERE='/root/drowned/build'; sys.path.insert(0,HERE); import shape_d
S=np.load('/root/drowned/low.blend.shape.npz'); k,zf=float(S['k']),float(S['zf']); SH=shape_d.Shape(S['raw'].astype(float)); SIZE=json.load(open(HERE+'/joints.json'))['_opt']['size']
m=next(o for o in bpy.data.objects if o.type=='MESH'); a=next(o for o in bpy.data.objects if o.type=='ARMATURE'); V=np.array([v.co for v in m.data.vertices]); Q=np.load(HERE+'/stand.npz')['V']; RW=S['raw']; h=np.array(a.data.bones['Head'].head_local); E=[]
for x in (-.0198,.0158):
    f=RW[(abs(RW[:,0]-x)<.006)&(abs(RW[:,2]-.335)<.006)]; y=np.percentile(f[:,1],3); p=(SH.at(np.array([[x,y,.335]]),1)[0]-[0,0,zf])*k*SIZE; i=np.argsort(np.linalg.norm(Q-p,axis=1))[:4]; E.append(V[i].mean(0)); print('EYE',x,'standing',p.round(3),'off',np.linalg.norm(Q[i]-p,axis=1).round(3),'crawl',E[-1].round(3))
E=np.array(E); c=E.mean(0)-h; print('EYES',[round(float(abs(E[0,0]-E[1,0])/2),3),round(float(c[2]),3),round(float(-c[1]),3)],'sideways',round(float(c[0]),3),'head bone',h.round(3))
