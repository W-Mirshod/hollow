# blender -b --factory-startup -P shots.py -- model.glb out.jpg cols N '[{clip,f,az,el,x,y,z,w,box}]' : Cycles pictures of the game file, posed by its own clips, on a stone box if asked
import bpy,sys,json,math,os,numpy as np
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps=30; bpy.ops.import_scene.gltf(filepath=a[0]); S=bpy.context.scene
arm=next(o for o in S.objects if o.type=='ARMATURE'); ad=arm.animation_data or arm.animation_data_create()
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
want=os.environ.get('LOD')
for o in S.objects:
    if o.type=='MESH': o.hide_render=o.name.startswith('Icosphere') or ('_lod' in o.name)!=bool(want)
mt=bpy.data.materials.new('box'); mt.use_nodes=True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.17,.165,.15,1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.9
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,.05,-.15)); box=bpy.context.object; box.scale=(.62,.62,.30); box.data.materials.append(mt); bpy.ops.mesh.primitive_plane_add(size=30,location=(0,0,-.30)); fl=bpy.context.object; m2=mt.copy(); m2.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.05,.052,.05,1); fl.data.materials.append(m2)
S.render.engine='CYCLES'; S.cycles.samples=int(os.environ.get('SPP','20')); S.cycles.use_denoising=True; S.cycles.device='CPU'; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.30,.34,.38,1); w.node_tree.nodes['Background'].inputs[1].default_value=.45
ls=[]
for p,e,s in (((-1.6,-2.2,2.6),130,1),((2.4,-1.6,1.2),28,1.4),((.8,2.4,2.4),110,.9),((-2.2,1.8,1.4),45,1)): d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=s; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); ls.append((o,Vector(p)))
cam=bpy.data.cameras.new('c'); cam.lens=85; cam.clip_start=.01; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co
C,N=int(a[2]),int(a[3]); asp=float(os.environ.get('ASP','1')); H=int(N*asp); S.render.resolution_x=N; S.render.resolution_y=H; S.render.image_settings.file_format='PNG'; ims=[]
for s in json.loads(a[4]):
    for pb in arm.pose.bones: pb.matrix_basis.identity()      # channels that never move are not in the packed file
    if s.get('clip'):
        act=bpy.data.actions[s['clip']]; ad.action=act; ad.action_slot=act.slots[0]; S.frame_set(int(s['f']),subframe=s['f']%1)
    else:
        ad.action=None
        for pb in arm.pose.bones: pb.matrix_basis.identity()
    box.hide_render=fl.hide_render=not s.get('box'); az,el=math.radians(s.get('az',0)),math.radians(s.get('el',3)); r=math.radians(s['az'] if s.get('turnlight') else 0); D=s['w']/(2*math.tan(math.atan(18/85)))*max(1,asp if s.get('tall') else 1); t=Vector((s.get('x',0),s.get('y',0),s.get('z',.9)))
    for o,p in ls: o.location=Vector((p.x*math.cos(r)-p.y*math.sin(r),p.x*math.sin(r)+p.y*math.cos(r),p.z)); o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
    co.location=t+Vector((math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)))*D; co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler(); cam.sensor_fit='HORIZONTAL'
    S.render.filepath=bpy.app.tempdir+'p.png'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(S.render.filepath); px=np.empty(N*H*4,np.float32); im.pixels.foreach_get(px); ims.append(px.reshape(H,N,4)[::-1,:,:3]); bpy.data.images.remove(im)
while len(ims)%C: ims.append(np.ones_like(ims[0]))
g=np.vstack([np.hstack(ims[i:i+C]) for i in range(0,len(ims),C)]); o=bpy.data.images.new('s',g.shape[1],g.shape[0]); o.pixels.foreach_set(np.dstack([g,np.ones(g.shape[:2])])[::-1].astype(np.float32).ravel()); o.filepath_raw=a[1]; o.file_format='JPEG'; S.render.image_settings.quality=92; o.save(quality=92) if False else o.save()
