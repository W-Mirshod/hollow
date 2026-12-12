#!/bin/bash
# Raw downloads: Objaverse GLBs named by uid in $RAW (https://huggingface.co/datasets/allenai/objaverse, object-paths.json.gz).
R=${RAW:?set RAW to the folder of raw GLBs}; O=${OUT:-public/models/vehicles}
run(){ echo "== $1"; node scripts/models/vehicle.mjs $R/$2*.glb $O/$1.glb "$3" | grep -v "prune\|quantize\|metalRough"; }
W='"wheel_FL":{"node":"%s"},"wheel_FR":{"node":"%s"},"wheel_RL":{"node":"%s"},"wheel_RR":{"node":"%s"}'
run hearse 6b33bb08 '{"length":5.8,"rot":[0,180,0],"ratio":1,"parts":{"wheel_FL":{"node":"WheelFL"},"wheel_FR":{"node":"WheelFR"},"wheel_RL":{"node":"WheelBl"},"wheel_RR":{"node":"WheelBR"}}}'
run cruiser 219e25d6 '{"length":4.9,"rot":[0,180,0],"ratio":0.55,"parts":{"wheel_FR":{"node":"wheels","box":[0.6,-1,-3,2,0.8,0]},"wheel_RR":{"node":"wheels","box":[0.6,-1,0,2,0.8,3]},"wheel_FL":{"node":"wheels","box":[-2,-1,-3,-0.6,0.8,0]},"wheel_RL":{"node":"wheels","box":[-2,-1,0,-0.6,0.8,3]}}}'
run jeep 8dd9a0b3 '{"length":4.1,"rot":[0,180,0],"ratio":0.7,"parts":{"wheel_FL":{"node":"tireFrontLeft"},"wheel_FR":{"node":"tireFrontRight"},"wheel_RL":{"node":"tireBackLeft"},"wheel_RR":{"node":"tireBackRight"}}}'
run pickup 6c48c94b '{"length":5.3,"rot":[0,-90,0],"ratio":0.6,"parts":{"wheel_FL":{"node":"Wheel_FL"},"wheel_FR":{"node":"Wheel_FR"},"wheel_RL":{"node":"Wheel_RL"},"wheel_RR":{"node":"Wheel_RR"}}}'
run ambulance 2856dd3c '{"length":5.9,"rot":[0,-90,0],"ratio":0.6,"parts":{"wheel_FL":{"node":"Wheel_FL"},"wheel_FR":{"node":"Wheel_FR"},"wheel_RL":{"node":"Wheel_RL"},"wheel_RR":{"node":"Wheel_RR"}}}'
run scout e79a07b4 '{"length":8.6,"rot":[0,-90,0],"ratio":0.6,"parts":{"rotor":{"node":"^pale_"},"tail":{"node":"arri"}}}'
run gunship 957b170a '{"length":10.4,"rot":[0,180,0],"ratio":0.8,"parts":{"tail":{"box":[-2,1.2,4.0,-0.05,4,5.3]},"rotor":{"cone":[0,1.35,3.1,0.3,3.9,4.05],"pivot":[0,null,1.35]}}}'
ls -la $O
