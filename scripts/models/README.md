# Model pipeline (vehicles, guns and survivors)

Offline tools that turned the downloaded models into the game's files; the game never runs them.
Needs (outside this repo): `npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp gl-matrix`.

- `vehicles.sh`: every car and helicopter. `RAW=<folder of Objaverse GLBs by uid> scripts/models/vehicles.sh`.
  `vehicle.mjs <in> <out> '<json>'` bakes transforms, turns the front to -Z (`rot`), scales to the kind's `length`,
  carves the moving parts into pivoted nodes (`parts`: by node name, box, cylinder or cone), joins the rest by material,
  simplifies (`ratio`), re-encodes textures as WebP (base colour 1024, other maps 512) and compresses with meshopt.
  `"dump":"<regex>"` prints matching parts' bounds instead, to find the boxes.
- `pistol.mjs <service_pistol_2k.gltf> public/models/guns/pistol.glb`: Poly Haven's Service Pistol into the sidearm's frame.
- `viewmodels.sh`: every first-person rig (arms and gun, animated) in `public/models/guns/fp/`.
  `RAW=<folder of raw rigs> scripts/models/viewmodels.sh`. Per kind it runs
  `viewmodel.mjs <raw.glb> <out.glb> <kind>`, which reads the kind's entry in `public/gunrig.js` RIGS: wraps the scene in
  a `vm` node that puts the camera at the rig's `eye` (metres, looking down -Z), cuts the one "allanims" timeline into
  the named clips (draw, fire, reload, empty, pump, bolt, insert, idle, melee), drops the arms' own textures (the shared
  `arms.glb`, built with `--arms`, carries them), re-encodes textures as WebP (base colour and normal 1024, others 512)
  and compresses with meshopt. A rig file is 0.6 to 1.6 MB.
- `donor.mjs <raw folder> <kind|all>`: a gun with no animated rig of its own (AA-12, flare gun, RPG-7, crossbow, nail
  gun) hung on a donor rig's animated gun body, in its arms, written as `<kind>_donor.glb` for `viewmodel.mjs`
  (placement, parts and fixes per kind in its `DONORS` table). `viewmodels.sh` runs it first.
- `heart.mjs [name ...]`: the props of L5 The Hollow Heart (bells, candles, skulls, chandelier, brazier, statue,
  sarcophagus, broken pillar, chains) into public/models/heart/. `RAW=<folder of Objaverse GLBs by uid>`; each entry
  turns (`rot`), scales one dimension to metres (`fit`, `size`), stands the prop on y=0 or hangs it from it (`hang`),
  drops flame meshes (`drop`), simplifies (`ratio`) and caps textures (`tex`). Credits: public/models/heart/CREDITS.html.

- `survivor.mjs <in.glb> <out.glb> '<json>'`: a Sketchfab (Mixamo-rigged) character into a partner body: the A-pose
  bind kept, `drop` parts deleted (the carried rifle), loose parts bound to a bone (`bind`), bones renamed without
  `mixamorig`, every material into one atlas (base colour `atlas`, `normal`, metal-roughness `mr` sizes), one skinned
  primitive simplified to `ratio`/`error`, WebP and meshopt. The four bodies (Objaverse GLBs by uid in /tmp/assets/raw):
  ```
  node survivor.mjs 9e82fabf26194896b5ad4a364d864eab.glb operator-black.glb '{"drop":"^(part_2_low|Circle|Plane)","ratio":0.4}'
  node survivor.mjs 43a561e941704eefb1ab0614be4f0049.glb operator-flora.glb '{"drop":"^(Gun|Circle|Plane|fsb)","bind":[["^pouch","Spine2"]],"ratio":0.4}'
  node survivor.mjs 9e82…glb operator-black-lite.glb '{"drop":"^(part_2_low|Circle|Plane)","ratio":0.16,"error":0.01,"atlas":1024,"normal":512,"mr":512}'
  node survivor.mjs 43a5…glb operator-flora-lite.glb '{"drop":"^(Gun|Circle|Plane|fsb)","bind":[["^pouch","Spine2"]],"ratio":0.16,"error":0.01,"atlas":1024,"normal":512,"mr":512}'
  ```
- `survivor-moves.mjs <body.glb> <UAL1.glb> <UAL2.glb> <moves.glb>`: Quaternius's Universal Animation Library 1 and 2
  (Standard, CC0; the glTF in each zip) retargeted onto the body's skeleton by world-rotation deltas from each library's
  T-pose, hips height scaled; the clips the game uses are listed in `CLIPS`; keyframes meshopt-packed.
  `node survivor-moves.mjs operator-black.glb UAL1_Standard.glb UAL2_Standard.glb moves.glb`

Sources and licences: public/models/eclipse/CREDITS.html, public/models/survivors/CREDITS.html.
