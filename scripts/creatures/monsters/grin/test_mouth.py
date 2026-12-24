import bpy, sys, numpy as np, json, math
sys.path.insert(0,'/root/m/grin/mk'); import cam, mouth
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='/root/m/grin/stand/full.glb')
ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in ms: print(o.name,len(o.data.vertices),[tuple(round(c,3) for c in (o.matrix_world@__import__('mathutils').Vector(b))) for b in (o.bound_box[0],o.bound_box[6])])
b=max(ms,key=lambda o:len(o.data.vertices)); bpy.context.view_layer.objects.active=b; b.select_set(True); bpy.ops.object.transform_apply()
V=np.empty(len(b.data.vertices)*3,np.float32); b.data.vertices.foreach_get('co',V); V=V.reshape(-1,3); F=[tuple(p.vertices) for p in b.data.polygons]
top=V[:,2].max(); hh=top-V[:,2].min(); print('top',top,'h',hh)
mm=hh/1850
H=mouth.Head(V,F,top-.135*hh,top-.05*hh)
zc=top-.085*hh
def px(t,z): return cam.uv(H.p(math.radians(t),z)).tolist()
q=lambda t:(t/80)**2
K=dict(corner_l=px(80,zc),corner_r=px(-80,zc),
 top=[px(t,zc-.022+.022*q(t)) for t in (-60,-40,-20,0,20,40,60)], gumU=[px(t,zc-.028+.024*q(t)) for t in (-60,-40,-20,0,20,40,60)],
 bite=[px(t,zc-.052+.048*q(t)) for t in (-60,-40,-20,0,20,40,60)], gumL=[px(t,zc-.076+.066*q(t)) for t in (-60,-40,-20,0,20,40,60)], bot=[px(t,zc-.086+.074*q(t)) for t in (-60,-40,-20,0,20,40,60)],
 upper=[[px(t,zc-.03),px(t*.97,zc-.052)] for t in range(-50,51,10)], lower=[[px(t,zc-.076),px(t*1.0,zc-.052)] for t in range(-49,50,9)])
P,info=mouth.build(H,K,mm); print({k:(len(p[0]),len(p[1])) for k,p in P.items()})
C={'gums':(.35,.05,.05,1),'teeth':(.75,.65,.45,1),'maw':(.12,.02,.02,1)}
b.hide_render=False
def open_(v,j,a):
    pv=np.array(info['pivot']); r=math.radians(a); d=v-pv; y=d[:,1]*math.cos(r)-d[:,2]*math.sin(r); z=d[:,1]*math.sin(r)+d[:,2]*math.cos(r); n=np.stack([d[:,0],y,z],-1)+pv; return v+(n-v)*j[:,None]
obs=[]
for A in (0,28):
    for k,(v,f,u,j) in P.items():
        v2=open_(v,j,A)+np.array([.3 if A else 0,0,0]); me=bpy.data.meshes.new(k); me.from_pydata(v2.tolist(),[],f); o=bpy.data.objects.new(k,me); bpy.context.scene.collection.objects.link(o); m=bpy.data.materials.new(k); m.diffuse_color=C[k]; m.use_backface_culling=True; me.materials.append(m)
b.location.x=-.3
S=bpy.context.scene; S.render.engine='BLENDER_WORKBENCH'; S.display.shading.light='STUDIO'; S.display.shading.color_type='MATERIAL'; S.display.shading.show_cavity=True; S.display.shading.show_backface_culling=True
cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); S.collection.objects.link(co); S.camera=co; cd.type='ORTHO'; cd.ortho_scale=.85; S.render.resolution_x=1500; S.render.resolution_y=420
from mathutils import Vector
for i,az in enumerate((0,40)):
    t=Vector((0,0,zc-.02)); a=math.radians(az); co.location=t+Vector((math.sin(a),-math.cos(a),0))*2; co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler(); S.render.filepath=f'/tmp/m{i}.png'; bpy.ops.render.render(write_still=True)
