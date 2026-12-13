#!/bin/bash
# Every first-person rig and the shared arms. RAW: a folder of the Objaverse GLBs named as RIGS[kind].src in
# public/gunrig.js (uid -> file: https://huggingface.co/datasets/allenai/objaverse, object-paths.json.gz), and for the
# guns held by a donor rig (src '<kind>_donor') the donor and gun files named in scripts/models/donor.mjs DONORS.
R=${RAW:?set RAW to the folder of raw rigs}; O=${OUT:-public/models/guns/fp}
mkdir -p $O
# The donor-held guns first: <kind>_donor.glb is written into RAW.
node scripts/models/donor.mjs $R all
node scripts/models/viewmodel.mjs $R/pistol_anim_b.glb $O/arms.glb --arms | grep -v "prune\|quantize"
for kind in $(node -e "console.log(Object.keys(require('./public/gunrig.js').RIGS).join(' '))"); do
  src=$(node -e "console.log(require('./public/gunrig.js').RIGS['$kind'].src)")
  node scripts/models/viewmodel.mjs $R/$src.glb $O/$kind.glb $kind | grep -v "prune\|quantize"
done
ls -la $O
