# blender -b --factory-startup -P face.py -- built.blend out.jpg size "clip:frame:az:el:span;..." [lod] : the face, followed wherever the clip takes it
import bpy,sys,math,os,numpy as np
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); S=bpy.context.scene; arm=next(o for o in S.objects if o.type=='ARMATURE'); lod=len(a)>4
for o in S.objects:
    if o.type=='MESH': o.hide_render=('lod' in o.name)!=lod
ad=arm.animation_data or arm.animation_data_create(); [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=8; S.cycles.use_denoising=True; S.view_settings.view_transform='AgX'; w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.2,.22,.24,1)
S.render.threads_mode='FIXED'; S.render.threads=4; N=int(a[2]); S.render.resolution_x=S.render.resolution_y=N; S.render.image_settings.file_format='PNG'
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; L=[]
for p,e in (((-1.2,-1.6,1.0),26),((1.4,-1,-.2),7),((.5,1.6,1.2),24)):
    d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=.7; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); L.append((o,Vector(p)))
T=[]
for i,s in enumerate(a[3].split(';')):
    c,f,az,el,sp=s.split(':'); act=bpy.data.actions[c]; ad.action=act; ad.action_slot=act.slots[0]; S.frame_set(int(f)); b=arm.pose.bones['Head']; t=arm.matrix_world@((b.head*.45+b.tail*.55)); r,e=math.radians(float(az)),math.radians(float(el)); d=Vector((math.sin(r)*math.cos(e),-math.cos(r)*math.cos(e),math.sin(e))); co.location=t+d*3; co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); cam.ortho_scale=float(sp)
    for o,p in L: o.location=t+p; o.rotation_euler=(-p).to_track_quat('-Z','Y').to_euler()
    S.render.filepath=f'{a[1]}.{i}.png'; bpy.ops.render.render(write_still=True); T.append(S.render.filepath)
os.system('python3 -c "import sys;from PIL import Image;I=[Image.open(f).convert(\'RGB\') for f in sys.argv[2:]];o=Image.new(\'RGB\',(sum(i.width for i in I),I[0].height));x=0\nfor i in I: o.paste(i,(x,0));x+=i.width\no.save(sys.argv[1],quality=90)" '+a[1]+' '+' '.join(T)); [os.remove(t) for t in T]
