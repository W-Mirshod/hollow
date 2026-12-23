# Creature pipeline (the bestiary)

Offline tools that turned downloaded models and motion into `public/models/creatures/*.glb`; the game never runs them.
The game side is `public/creatures.js` (roster, loading, gait choice, paint, and `wear` for game.js's own monsters).
Sources and licences: `public/models/creatures/CREDITS.html`.

## Needs (outside this repo)

- Blender 4.5 (headless is fine: `blender -b --factory-startup --python build.py -- <creature>`).
- Python 3 with numpy (for the BVH cutting).
- Node with `npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp`
  in the folder you run `pack.mjs` from (copy it there: a symlink breaks module resolution).

## Sources

| File | Source (Objaverse uid, CC BY 4.0) | Motion |
| --- | --- | --- |
| hollowed | bf2562338f7a40be800623c3af7f7c99 | retargeted (build.py) |
| grinner | 29d25984795b40d6bc9ad3169ea00472 | retargeted (build.py) |
| sow | bba636efaee04b3ea988b2ae4487cfc1 | retargeted (build.py) |
| pale | afad51522f28489aa4ce7f50caf0cf66 | retargeted (build.py) |
| hound | 23cc6fa23e6b41f49f3467986ca1e61e | its own takes, cut in creatures.js (`take`) |
| beast | 05452cfd83bb436493c82770773597d9 | its own take, cut in creatures.js (`take`) |
| flier | 01323e4b2563430f9da85cd255b6e176 | rest pose; the game beats its wings and curls its sting |

Objaverse files download from `https://huggingface.co/datasets/allenai/objaverse/resolve/main/<path>`, where `<path>`
comes from the dataset's `object-paths.json.gz` (`glbs/000-xxx/<uid>.glb`). Put them in `$HOLLOW_RAW` as `<uid>.glb`.

Motion:
- 100STYLE (Mason, Starke and Komura, CC BY 4.0, https://doi.org/10.5281/zenodo.8127870): unzip its BVH takes, then cut
  the spans with `python3 bvhcut.py $HOLLOW_CLIPS <take>.bvh[:kind[:min:max]] ...` (kind ID idle, FW walk, FR run).
  `clips.json` here records the spans the shipped files were built from (source frames at 60 fps).
- Quaternius Universal Animation Library and Universal Animation Library 2, Standard (CC0, https://quaternius.com/):
  `$HOLLOW_UAL1` = `AnimationLibrary_Godot_Standard.glb`, `$HOLLOW_UAL2` = `UAL2_Standard.glb`.

## Build

```sh
export HOLLOW_RAW=... HOLLOW_UAL1=... HOLLOW_UAL2=... HOLLOW_CLIPS=... HOLLOW_OUT=...
blender -b --factory-startup --python scripts/creatures/build.py -- pale        # or hollowed, grinner, sow
```

`build.py` (with `hollow_rig.py`) imports the creature, folds helper bones into its body, stands it at its height, maps
its skeleton onto a common biped, retargets each clip (100STYLE takes by joint rotation, UAL actions bone to bone),
fits the feet to the ground (`plant` for walks and idles, `lift` for runs, `death` lets it fall), measures each gait's
ground speed (stored in the armature's `hollow` extras, read by creatures.js), decimates to the full mesh plus a
far-distance `_lod` mesh, and writes `<name>.glb` and `<name>_lo.glb` (the far mesh alone) to `$HOLLOW_OUT`.

## Pack

```sh
node pack.mjs $HOLLOW_OUT/pale.glb public/models/creatures/pale.glb '{"tex":1024,"normal":1024,"orm":512,"tris":24000}'
node pack.mjs $HOLLOW_OUT/pale_lo.glb public/models/creatures/pale_lo.glb '{"tex":512,"normal":512,"orm":256}'
```

The three with their own animation are packed straight from the download, with a triangle budget per file:
hound 16000 / 5000, beast 30000 / 9000, flier 14000 / 4500 (full / phone, same texture sizes as above).

Budgets the tests hold (tests/creatures.test.js): full file under 1.5 MiB, phone file under 1 MiB and smaller.

## From a picture (`ai3d/`)

`burial` and `ribcage` have no download: they began as our own pictures (`designs/`), turned into 3D by a free model.
Everything runs on a CPU. `$W` is a work folder, `$HOLLOW_WORK` below; the Blender scripts all run as
`blender -b --factory-startup -P <script> -- <arguments>`.

1. **Shape.** [trellis.cpp](https://github.com/pwilkin/trellis.cpp) (MIT) at 6b9d57f with `ai3d/trellis-cpp.patch`,
   its ggml with `ai3d/ggml.patch` (both only for speed), and the Pixal3D weights (MIT): `trellis-cli <cutout.png> raw.glb
   --model pixal3d --fov 30 --res 1536 --faces 300000 --atlas 4096 --seed 42 --backend CPU`, about an hour each.
   Clean the cutout first: background left between the ribs becomes a hole (`clean_ribs.py`).
2. **Picture back onto the shape.** The generator loses teeth, eyes and colour. `maps.py` (views and texture maps of the
   model), `ov.py` (lines the picture up), `proj.py` (projects it, matches the unseen sides), `finish.py` (fills the torn
   back, thins the hair, shades the hollows, makes the bump map).
3. **Light mesh.** `lowpoly.py -- full.glb low.blend <height> <triangles>` (drops hidden faces; unwraps with
   `unwrap.py`, which needs `pip install xatlas`), then `bake.py -- baked.blend 2048`, opened on `low.blend`.
4. **Skeleton.** `joints.py` turns joint guesses read off the front view into `joints_<name>.json` (kept here), and
   `autorig/autorig.py` fits the bones and weights: `$W/work/<name>_rig.blend`.
5. **Motion.** `HOLLOW_WORK=$W blender ... build.py -- burial` (or `ribcage`): 100STYLE takes cut into `$W/clips` as above,
   and the hand-keyed moves from creatures the game already ships, unpacked to `$W/src` with `plain.mjs` (skinny,
   butcher, hollowed). It also makes the far mesh with a texture layout of its own. `slide.py` measures foot sliding.
6. **Pack.** `{"tex":1280,"normal":1024,"orm":512}` for the full file; the phone file is packed from the same GLB with
   `{"tex":512,"normal":512,"orm":256,"keep":"_lod$"}`.

## Adding a creature

1. Build and pack it as above, credit it in `public/models/creatures/CREDITS.html` (`name.glb:` line).
2. Add it to `ROSTER` in `public/creatures.js`: `height` (in the file's units), `turn`/`offset` if it does not face +Z
   centred over its feet, `take` to cut clips out of its own animation, `speeds` where the measured figure is wrong.
3. Check its gait in the game: the walk, run or sprint is picked by speed (`gait()`), and the feet should not slide.
