#!/bin/bash
# Raw downloads: Objaverse GLBs named by uid in $RAW (https://huggingface.co/datasets/allenai/objaverse, object-paths.json.gz).
R=${RAW:?set RAW to the folder of raw GLBs}; O=${OUT:-public/models/vehicles}
run(){ echo "== $1"; node scripts/models/vehicle.mjs $R/$2*.glb $O/$1.glb "$3" | grep -v "prune\|quantize\|metalRough"; }
W='"wheel_FL":{"node":"%s"},"wheel_FR":{"node":"%s"},"wheel_RL":{"node":"%s"},"wheel_RR":{"node":"%s"}'
run pickup 6c48c94b '{"length":5.3,"rot":[0,-90,0],"ratio":0.6,"parts":{"wheel_FL":{"node":"Wheel_FL"},"wheel_FR":{"node":"Wheel_FR"},"wheel_RL":{"node":"Wheel_RL"},"wheel_RR":{"node":"Wheel_RR"}}}'
run scout e79a07b4 '{"length":8.6,"rot":[0,-90,0],"ratio":0.6,"parts":{"rotor":{"node":"^pale_"},"tail":{"node":"arri"}}}'
run gunship 957b170a '{"length":10.4,"rot":[0,180,0],"ratio":0.8,"parts":{"tail":{"box":[-2,1.2,4.0,-0.05,4,5.3]},"rotor":{"cone":[0,1.35,3.1,0.3,3.9,4.05],"pivot":[0,null,1.35]}}}'
ls -la $O
