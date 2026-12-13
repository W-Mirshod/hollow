# Model pipeline (vehicles, guns and survivors)

Offline tools that turned the downloaded models into the game's files; the game never runs them.
Needs (outside this repo): `npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp gl-matrix`.

- `vehicles.sh`: every car and helicopter. `RAW=<folder of Objaverse GLBs by uid> scripts/models/vehicles.sh`.
  `vehicle.mjs <in> <out> '<json>'` bakes transforms, turns the front to -Z (`rot`), scales to the kind's `length`,
  carves the moving parts into pivoted nodes (`parts`: by node name, box, cylinder or cone), joins the rest by material,
  simplifies (`ratio`), re-encodes textures as WebP (base colour 1024, other maps 512) and compresses with meshopt.
  `"dump":"<regex>"` prints matching parts' bounds instead, to find the boxes.
- `pistol.mjs <service_pistol_2k.gltf> public/models/guns/pistol.glb`: Poly Haven's Service Pistol into the sidearm's frame.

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
