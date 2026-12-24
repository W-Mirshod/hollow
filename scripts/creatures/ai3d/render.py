# blender -b --factory-startup -P render.py -- model.glb outprefix [views] : neutral 4-view + head closeup
import bpy,sys,math
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
S=bpy.context.scene; ms=[o for o in S.objects if o.type=='MESH']
vs=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]; lo=Vector(map(min,zip(*vs))); hi=Vector(map(max,zip(*vs))); c=(lo+hi)/2; H=hi.z-lo.z
print('BOX',lo,hi,'tris',sum(len(o.data.polygons) for o in ms))
S.render.engine='CYCLES'; S.cycles.samples=int(__import__("os").environ.get("SPP","12")); S.cycles.use_denoising=True; S.cycles.device='CPU'; S.view_settings.view_transform='AgX'
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.32,.34,.36,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
def L(p,e,s):
    d=bpy.data.lights.new('l','AREA'); d.energy=e*H*H; d.size=s*H; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); o.location=c+Vector(p)*H; o.rotation_euler=(c-o.location).to_track_quat('-Z','Y').to_euler()
L((-1.4,-1.8,1.2),70,1); L((1.8,-1,.3),25,1.2); L((.6,2,1.2),60,.8); L((-1.5,1.5,.4),25,1)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.lens=85
V={'front':(0,1,0,.5),'q':(40,1,0,.5),'side':(90,1,0,.5),'back':(180,1,0,.5),'face':(0,.24,0,.885),'face3q':(35,.24,0,.885),'chest':(12,.4,0,.68)}
for k in (a[2].split(',') if len(a)>2 else V):
    az,zoom,_,hz=V[k]; t=Vector((c.x,c.y,lo.z+H*hz)); full=zoom==1
    S.render.resolution_x,S.render.resolution_y=(600,1200) if full else (900,900)
    D=(max(H,2*max(hi.x-lo.x,hi.y-lo.y)) if full else H*zoom)*1.08/(2*math.tan(cam.angle_y/2 if False else math.atan(18/85)))  # long side = 36 mm
    r=math.radians(az); co.location=t+Vector((math.sin(r),-math.cos(r),.03))*D; co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    S.render.image_settings.file_format='JPEG'; S.render.image_settings.quality=93; S.render.filepath=f'{a[1]}_{k}.jpg'; bpy.ops.render.render(write_still=True)
