# Creature pipeline (the bestiary)

Offline tools that make `public/models/creatures/*.glb`; the game never runs them. The game side is
`public/creatures.js` (roster, loading, gait choice, paint, and `wear` for game.js's own monsters). Licences of every
tool and motion used: `public/models/creatures/CREDITS.html`.

Every creature is our own: a picture (`designs/`, the words that made it in `designs/prompts/`), a body made from the
picture by a free model, the picture painted back onto it, a skeleton, then motion. Everything runs on a CPU (the two
model programs want one with AMX: four cores of a recent Xeon take 9 minutes a picture and 40 a body), and costs nothing.

## Needs (outside this repo)

- Blender 4.5 (headless is fine), Python 3 with numpy, scipy, opencv, pillow and xatlas.
- Node with `npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp`
  in the folder you run `pack.mjs` from (copy it there: a symlink breaks module resolution).
- [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) and [trellis.cpp](https://github.com/pwilkin/trellis.cpp)
  (both MIT; the second at 6b9d57f with `ai3d/trellis-cpp.patch`, the ggml of both with `ai3d/ggml.patch`, only for speed).
- Motion: 100STYLE (Mason, Starke and Komura, CC BY 4.0, https://doi.org/10.5281/zenodo.8127870), cut with
  `python3 bvhcut.py $HOLLOW_CLIPS <take>.bvh[:kind[:min:max]] ...` (kind ID idle, FW walk, FR run; `clips.json` records
  the spans used first, source frames at 60 fps), and Quaternius' Universal Animation Library 1 and 2 (CC0,
  https://quaternius.com/) through the creatures that wore its moves: `skinny`, `butcher` and `hollowed`, last shipped in
  commit 0494056 (`git show 0494056:public/models/creatures/skinny.glb`), unpacked to `$HOLLOW_WORK/src` with `plain.mjs`.

## The steps

`$W` is a work folder, `$HOLLOW_WORK` below; the Blender scripts all run as `blender -b --factory-startup -P <script> -- <arguments>`.

1. **Picture.** Z-Image-Turbo (Apache-2.0), 8 steps, `ai3d/pic.sh <prompt> <w> <h> <seed> <out.png>`. The whole body in
   frame, limbs clear of it, flat light, plain grey behind. A pure black hole in the picture becomes a hole through the
   body: have the wound show dark flesh. `ai3d/cutout.py` takes the background and the floor shadow off.
2. **Shape.** Pixal3D (MIT), `ai3d/gen.sh <cutout.png> <prefix> 1024`; it keeps checkpoints and resumes.
3. **Picture back onto the shape.** The generator loses teeth, eyes and colour. `ai3d/fix.sh` runs `maps.py` (views and
   texture maps of the model), `ov.py` (lines the picture up), `proj.py` (projects it, matches the unseen sides) and
   `finish.py` (fills holes, thins the hair, shades the hollows, makes the bump map).
4. **Light mesh.** `lowpoly.py -- full.glb low.blend <height> <triangles>` (drops hidden faces; unwraps with `unwrap.py`),
   then `bake.py -- baked.blend 2048`, opened on `low.blend`.
5. **Skeleton.** `joints.py` turns joint guesses read off the front view into `joints_<name>.json` (kept in `ai3d/joints/`),
   and `autorig/autorig.py` fits the bones and weights: `$W/work/<name>_rig.blend`. `_opt.more` in that file adds bones (a
   jaw, a second pair of arms), `_opt.bones` replaces the biped (four legs, wings).
6. **Motion.** `ai3d/creatures/<name>.json` lists the clips and where each comes from; `build.py -- <name>` retargets them
   (by joint rotation from 100STYLE, bone to bone from the rest), fits the feet to the ground (`plant` for walks and
   idles, `lift` for runs, `death` lets it fall), measures each gait's ground speed (kept in the armature's `hollow`
   extras, read by creatures.js) and makes the far mesh, with a texture layout of its own. `slide.py` measures foot sliding.
7. **Pack.** `node pack.mjs build/<name>.glb <name>.glb '{"tex":1024,"normal":1024,"orm":512}'`, and the phone file from the
   same GLB with `{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}`.

## Budgets

Near mesh 14,000 triangles and 26 bones (a boss 20,000 and 30, a flyer 10,000, the small one 7,000 and 18), far mesh
3,000 (a boss 5,000), one mesh and one material each. Bones are what a crowd costs: every one of them is moved for every
body in every frame. `tests/creatures.test.js` holds each file to them.

## Adding a creature

1. Build and pack it as above, credit it in `public/models/creatures/CREDITS.html` (`name.glb:` line).
2. Add it to `ROSTER` in `public/creatures.js`: `height` and `eyes` in metres, `head` (its head bone), `fly` if it does,
   `speeds` where the measured figure is wrong.
3. Check its gait in the game: the walk, run or sprint is picked by speed (`gait()`), and the feet should not slide.
