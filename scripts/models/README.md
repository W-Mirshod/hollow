# Model pipeline (vehicles and guns)

Offline tools that turned the downloaded models into the game's files; the game never runs them.
Needs (outside this repo): `npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp gl-matrix`.

- `vehicles.sh`: every car and helicopter. `RAW=<folder of Objaverse GLBs by uid> scripts/models/vehicles.sh`.
  `vehicle.mjs <in> <out> '<json>'` bakes transforms, turns the front to -Z (`rot`), scales to the kind's `length`,
  carves the moving parts into pivoted nodes (`parts`: by node name, box, cylinder or cone), joins the rest by material,
  simplifies (`ratio`), re-encodes textures as WebP (base colour 1024, other maps 512) and compresses with meshopt.
  `"dump":"<regex>"` prints matching parts' bounds instead, to find the boxes.
- `pistol.mjs <service_pistol_2k.gltf> public/models/guns/pistol.glb`: Poly Haven's Service Pistol into the sidearm's frame.

Sources and licences: public/models/eclipse/CREDITS.html.
