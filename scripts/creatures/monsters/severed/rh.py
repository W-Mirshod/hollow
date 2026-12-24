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
HY=float(__import__('os').environ.get('HY','0'));cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.lens=85
V={'top':(150,.6,0,.72),'b90':(110,.6,0,.72),'b_90':(-110,.6,0,.72),'front':(0,1.15,0,.5),'q':(40,1.15,0,.5),'side':(90,1.15,0,.5),'back':(180,1.15,0,.5),'face':(0,.5,0,.72),'face3q':(38,.5,0,.72),'mouth':(8,.24,0,.6),'eyes':(0,.3,0,.79),'skullback':(155,.55,0,.75),'neck':(15,.42,0,.4),'neckside':(80,.5,0,.4),'wingback':(200,.8,0,.75),'n0':(0,.36,0,.38),'n40':(40,.36,0,.38),'n80':(80,.36,0,.38),'n_40':(-40,.36,0,.38),'n_80':(-80,.36,0,.38),'n140':(140,.45,0,.42),'n_140':(-140,.45,0,.42),'n180':(180,.45,0,.42),'n20u':(20,.4,0,.44),'side_r':(-90,1.15,0,.5)}
for k in (a[2].split(',') if len(a)>2 else V):
    az,zoom,_,hz=V[k]; full=zoom>=1; t=Vector((c.x if full else 0,c.y if full else HY,lo.z+H*hz))
    S.render.resolution_x,S.render.resolution_y=(900,900) if full else (900,900)
    D=(max(H,hi.x-lo.x,hi.y-lo.y)*zoom if full else H*zoom)*1.08/(2*math.tan(cam.angle_y/2 if False else math.atan(18/85)))  # long side = 36 mm
    r=math.radians(az); co.location=t+Vector((math.sin(r),-math.cos(r),.03))*D; co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler()
    S.render.image_settings.file_format='JPEG'; S.render.image_settings.quality=93; S.render.filepath=f'{a[1]}_{k}.jpg'; bpy.ops.render.render(write_still=True)
