# The Hollow Mother (Heart boss `mother`, 5.6 m)

- Near mesh 19,998 triangles, far mesh 4,949, 34 bones, one material each, at most 4 weights a vertex. `mother.glb` 1.37 MB, `mother_lo.glb` 0.48 MB.
- Her face is two halves (`face_l` / `face_r`, on the head) over a wet, folded gullet. It parts a little in `idle`, wide in `scream` and in the wind-up of
  both attacks, and stays open while she hunts. The belly's sides (`lip_l` / `lip_r`) only breathe. The four small arms (`arm2_*`, `arm3_*`) never stop, each on its own beat.
- Eyes shut: `eyes: null`. She is 5.6 m tall, so every clip looks down at the player.
- Clips, ground speed at 1x: idle, idle2 (cradles her belly), walk 2.09, walk2 1.39, run 3.68, sprint 4.7, attack (one hand from behind the shoulder, blow at .7 s),
  attack2 (both hands, she stoops over you, .7 s), hit, death 3.5 s (knees, then over backwards), rise 2.6 s, scream 2.6 s.
- `rise` starts in exactly the pose `death` ends in: her back arms push her up, the head comes last. For it to be seen, heart.js needs two changes:
  play `rise` for her in state `rise` (now it plays `scream`, about line 2431) and drop her own sinking (`f.position.y = -Math.max(0, 1 - e.t / 2.4) * 3`, about line 2447).
- Light: with the Sow's numbers her skin burns out in the Heart. heart.js LOOK that looks right: `mother: { tint: [.64, .63, .66], rough: .5 }` (game.jpg is taken with it).
- Checked: loops close (0.0 cm), skin never deeper than 3 cm under the floor, shape and picture agree to 94%, seen in the real Heart level at high and at phone quality (game.jpg: scream, attack2, idle, and the phone file at the bottom right).
- Weak: for about 0.3 s in `rise` she hangs up to 18 cm over the floor, at her back, while the arms push. Fingers do not bend on their own.
- New in scripts/: `lowpoly_keep.py` takes "share" in regions.json (so many triangles for the face, the belly, each hand) and "voxel" (one closed skin first).
  The far mesh is made that way from the full shape (`regions_far.json`), not from the near mesh, and `build.py` picks it up from work/<name>_far.npz.
  Cut from the near mesh, hers lost its feet and hands. Look at every far mesh once: phones show nothing else.
- `paint.py` puts back the black hair and paints the gullet, before finish.py. `close.py` = pictures of one bone. The rest as for the Glutton (run.sh).
- Walks: 100STYLE (Proud_FW, Monk_FW, BigSteps_FW; CC BY 4.0), steps locked. Everything else is keyed in `mother_clips.py`.
