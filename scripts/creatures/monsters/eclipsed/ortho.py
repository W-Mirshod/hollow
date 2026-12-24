# blender -b --factory-startup -P ortho.py -- <glb|blend> <out.jpg> <"view,h0,v0,width,height,px per metre;..."> [placed] : flat pictures with a 10 cm grid, to read positions off (views: front side back top left)
import bpy, sys, os, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]
from mathutils import Matrix, Vector
a = sys.argv[sys.argv.index('--') + 1 :]
if a[0].endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=a[0])
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=a[0])
S = bpy.context.scene; o = next(o for o in S.objects if o.type == 'MESH' and 'lod' not in o.name)
if len(a) > 3:
    n = len(o.data.vertices); P = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); P = P @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation); import cut; k, c = cut.place(P); print('PLACE', k, c); o.matrix_world = Matrix.Scale(k, 4) @ Matrix.Translation(tuple(-c)) @ o.matrix_world
S.render.engine = 'BLENDER_WORKBENCH'; S.display.shading.light = 'STUDIO'; S.display.shading.color_type = 'TEXTURE'; S.display.shading.show_cavity = True; S.view_settings.view_transform = 'Standard'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; ims = []
for q in a[2].split(';'):
    v, *r = q.split(','); h, w0, wd, ht, pm = map(float, r); c = {'front': (h, -9, w0), 'back': (h, 9, w0), 'side': (9, h, w0), 'left': (-9, h, w0), 'top': (h, w0, 9)}[v]; d = {'front': (0, 1, 0), 'back': (0, -1, 0), 'side': (-1, 0, 0), 'left': (1, 0, 0), 'top': (0, 0, -1)}[v]
    co.location = c; co.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); cam.ortho_scale = max(wd, ht); S.render.resolution_x, S.render.resolution_y = int(wd * pm), int(ht * pm); p = f'{a[1]}.{len(ims)}.png'; S.render.filepath = p; bpy.ops.render.render(write_still=True); ims.append(f'{p},{h},{w0},{wd},{ht},{pm},{v}')
open('/tmp/_g.py', 'w').write('''import sys
from PIL import Image, ImageDraw
L=[]
for s in sys.argv[2:]:
    p,*q,v=s.split(','); h,w,wd,ht,pm=map(float,q); im=Image.open(p).convert('RGB'); d=ImageDraw.Draw(im); sg={'back':-1,'left':-1}.get(v,1)
    import math
    for i in range(math.ceil((h-wd/2)*10),int((h+wd/2)*10)+1): x=(i/10-h)*pm*sg+wd*pm/2; d.line((x,0,x,ht*pm),fill=(255,255,0) if i%5==0 else (90,130,160)); d.text((x+2,2),f'{i/10:.1f}',fill=(255,255,255))
    for i in range(math.ceil((w-ht/2)*10),int((w+ht/2)*10)+1): y=ht*pm/2-(i/10-w)*pm; d.line((0,y,wd*pm,y),fill=(255,255,0) if i%5==0 else (90,130,160)); d.text((2,y+1),f'{i/10:.1f}',fill=(255,255,255))
    L.append(im)
h=max(i.size[1] for i in L); o=Image.new('RGB',(sum(i.size[0] for i in L),h)); x=0
for i in L: o.paste(i,(x,0)); x+=i.size[0]
o.save(sys.argv[1],quality=90)''')
import subprocess; subprocess.run(['python3', '-I', '/tmp/_g.py', a[1]] + ims); [os.remove(i.split(',')[0]) for i in ims]
