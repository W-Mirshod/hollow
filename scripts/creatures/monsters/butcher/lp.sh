# full model -> 20,000 triangles -> baked colour, normal, roughness
. ~/env.sh; export AI BLENDER KIT; cd ~/work/butcher
Z='[[-0.09,0.09,-1,0.1,0.80,1,0.95],[0.2,1,-1,1,0.28,0.46,0.6],[-1,-0.2,-1,1,0.30,0.46,0.6]]'
$BLENDER -b --factory-startup -P ~/work/kit2/lowpoly_b.py -- ${1:-full.glb} low.blend 1.9 20000 "$Z" 2>&1 | grep -E "Error|LOW|charts|line|HIDD"
$BLENDER -b low.blend -P ~/work/kit2/bake_reach.py -- baked.blend 2048 2>&1 | grep -E "Error|wild|line|reach"
$BLENDER -b baked.blend --python-expr "
import bpy
[o.select_set(o.name=='body') for o in bpy.data.objects]
bpy.ops.export_scene.gltf(filepath='baked.glb',use_selection=True)" 2>&1 | grep -E "Error"
