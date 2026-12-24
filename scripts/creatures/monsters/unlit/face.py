# blender -b --factory-startup -P face.py -- <blend|glb> <out.jpg> <hide regex> [az,az] [zc zoom] : close-up of the head, Cycles
import bpy, sys, math, re, os
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]
if a[0].endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=a[0])
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
S=bpy.context.scene; [bpy.data.objects.remove(o) for o in list(S.objects) if o.type=='MESH' and len(o.vertex_groups)<5]; ms=[o for o in S.objects if o.type=='MESH']
for o in ms: o.hide_render=bool(re.search(a[2],o.name)) if a[2] else False
ms=[o for o in ms if not o.hide_render]
for o in [o for o in S.objects if o.type in ('CAMERA','LIGHT')]: bpy.data.objects.remove(o)
vs=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]; lo=Vector(map(min,zip(*vs))); hi=Vector(map(max,zip(*vs))); H=float(os.environ.get('HH',hi.z-lo.z)); 
c=Vector((float(os.environ.get('CX','0'))*H,float(os.environ.get('CYY','-.02'))*H,lo.z+H*float(a[4] if len(a)>4 else .9))); zoom=float(a[5]) if len(a)>5 else .2
S.render.engine='CYCLES'; S.cycles.samples=int(os.environ.get('SPP','24')); S.cycles.use_denoising=True; S.cycles.device='CPU'; S.view_settings.view_transform='AgX'; S.render.threads_mode='FIXED'; S.render.threads=3
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.32,.34,.36,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
def L(p,e,s):
    d=bpy.data.lights.new('l','AREA'); d.energy=e*H*H*zoom*zoom*8; d.size=s*H*zoom*2; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); o.location=c+Vector(p)*H*zoom*3; o.rotation_euler=(c-o.location).to_track_quat('-Z','Y').to_euler()
L((-1.4,-1.8,1.2),70,1); L((1.8,-1,.3),25,1.2); L((.6,2,1.2),60,.8)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.lens=85; D=H*zoom/(2*math.tan(math.atan(18/85))); cam.clip_start=.001
N=int(os.environ.get('PX','700')); S.render.resolution_x=S.render.resolution_y=N; S.render.image_settings.file_format='JPEG'; out=[]
el=float(os.environ.get('EL','.03'))
for i,z in enumerate((a[3] if len(a)>3 else '0,40').split(',')):
    r=math.radians(float(z)); co.location=c+Vector((math.sin(r),-math.cos(r),el)).normalized()*D; co.rotation_euler=(c-co.location).to_track_quat('-Z','Y').to_euler(); S.render.filepath=f'{a[1]}.{i}.jpg'; bpy.ops.render.render(write_still=True); out.append(S.render.filepath)
os.system('python3 -c "import sys;from PIL import Image;I=[Image.open(x) for x in sys.argv[2:]];o=Image.new(\'RGB\',(sum(i.width for i in I),I[0].height));x=0\nfor i in I: o.paste(i,(x,0)); x+=i.width\no.save(sys.argv[1],quality=92)" '+a[1]+' '+' '.join(out)+'; rm '+' '.join(out))
