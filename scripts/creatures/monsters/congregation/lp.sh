. ~/env.sh; export AI BLENDER KIT; cd ~/work/congregation
Z='[[-0.12,0.12,-1,0.1,0.80,1,0.9],[-0.25,0.25,-1,-0.02,0.5,0.8,0.55],[0.2,1,-1,1,0.25,0.5,0.35],[-1,-0.2,-1,1,0.25,0.5,0.35]]'
$BLENDER -b --factory-startup -P ~/work/kit2/lowpoly_b.py -- full2.glb low.blend 1.9 20000 "$Z" 2>&1 | grep -E "Error|LOW|charts|line|HIDD"
$BLENDER -b low.blend -P $AI/bake.py -- baked.blend 2048 2>&1 | grep -E "Error|wild|line"
$BLENDER -b baked.blend --python-expr "
import bpy
m=[o for o in bpy.data.objects if o.type=='MESH']; print('OBJ',[o.name for o in m]); [o.select_set(o.name=='body') for o in bpy.data.objects]
bpy.ops.export_scene.gltf(filepath='baked.glb',use_selection=True)" 2>&1 | grep -E "OBJ|Error"
