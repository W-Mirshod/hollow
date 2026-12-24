# blender -b --factory-startup -P wb.py -- <blend|glb> <out.jpg> <hide regex> <az,az> <zc 0..1> <zoom> [px] [cx] : quick textured Workbench views
import bpy, sys, math, re, os, numpy as np
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]
if a[0].endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=a[0])
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
S=bpy.context.scene; ms=[o for o in S.objects if o.type=='MESH']
for o in ms: o.hide_render=bool(re.search(a[2],o.name)) if a[2] else False
ms=[o for o in ms if not o.hide_render]
S.render.engine='BLENDER_WORKBENCH'; sh=S.display.shading; sh.light=os.environ.get('LIGHT','STUDIO'); sh.color_type=os.environ.get('COL','TEXTURE'); sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_specular_highlight=True; S.display.render_aa='8'
if sh.color_type=='SINGLE': sh.single_color=(.6,.58,.56)
S.world=S.world or bpy.data.worlds.new('w'); S.world.use_nodes=False; S.world.color=(.32,.34,.36)
vs=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]; lo=Vector(map(min,zip(*vs))); hi=Vector(map(max,zip(*vs))); H=hi.z-lo.z; print('BOX',lo,hi,'tris',sum(len(o.data.polygons) for o in ms))
z,zoom=float(a[4]),float(a[5]); N=int(a[6]) if len(a)>6 else 700; cx=float(a[7]) if len(a)>7 else 0; asp=float(os.environ.get('ASP','1'))
c=Vector((cx*H,(lo.y+hi.y)/2,lo.z+H*z)); cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=H*zoom*max(1,asp); cam.clip_end=50; cam.clip_start=.001; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; S.render.resolution_x=int(N*asp); S.render.resolution_y=N; ims=[]; S.render.image_settings.file_format='BMP'
for t in a[3].split(','):
    r=math.radians(float(t)); co.location=c+Vector((math.sin(r),-math.cos(r),float(os.environ.get('EL','0'))))*H*3; co.rotation_euler=(c-co.location).to_track_quat('-Z','Y').to_euler(); S.render.filepath=bpy.app.tempdir+'f.bmp'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(S.render.filepath); w,h=im.size; px=np.empty(w*h*4,np.float32); im.pixels.foreach_get(px); ims.append((px.reshape(h,w,4)[::-1,:,:3]*255).astype(np.uint8)); bpy.data.images.remove(im)
np.save(a[1]+'.npy',np.hstack(ims)); os.system(f'''python3 -c "import numpy as n;from PIL import Image;Image.fromarray(n.load('{a[1]}.npy')).save('{a[1]}',quality=90)"; rm {a[1]}.npy''')
