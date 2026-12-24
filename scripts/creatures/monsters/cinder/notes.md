# The Cinder (Eclipse `burnt`)
- 14,000 triangles near, 3,000 far; 23 bones; 12 clips. `cinder.glb` 1,088,288 bytes, `cinder_lo.glb` 446,748 bytes. Emissive (embers) in both.
- Eyes (from the Head bone): [.044, .108, .154]. Faces +z, height 2.
- **eclipse.js LOOK**: `burnt: { tint: [1, .97, .97], grey: 0, wet: .75, rim: .7, emit: 1 },` (no `glow`: the embers are painted, not guessed from colour).
- KINDS `burnt`: `name: 'The Cinder', model: 'cinder'`; size 2, speed 5.1 and rise 1.6 fit as they are.
- Clips (m/s): idle, idle2, walk .935, walk2 .518 (drags its left foot), run 3.1, sprint 5.4, attack and attack2 (land at .5 s), hit, death (flat, burnt hands curl up), rise (from under the ground), scream.
- walk and walk2 start from 100STYLE takes (Drunk, LimpLeft; Mason, Starke, Komura, CC BY 4.0: needs its credit line in CREDITS.html); the other ten are written by hand in `build/cinder_clips.py`.
- Checks: planted feet slide 0 cm (walk), up to 1.8 cm (run), 1.1 cm (sprint); loops close within .02 cm; no joint flips (largest step 68 degrees in one frame, the attack's right shoulder).
- Seen in the game: day and night on High (`game.jpg`, `game_night.jpg`), rise, run, strike and death on Low with the phone file (`game_attack_phone.jpg`).
- Build order: `fix2.sh` (own back texture, `back_layer.py`), then `make.sh cinder mesh rig far clips pack` (`parts.py` mouth, teeth, eyes; `embers3d.py`; `rough.py`; `weights.py`; `cinder_clips.py`), then `deliver.sh cinder sheet|clips|copy`. `live.js` keeps one game open for pictures, `snap.js` takes them.
- Kit fixes worth keeping: `build.py far_mesh` baked with `use_clear`, so every texel counted as hit and dark lines showed on the seams (now off); far teeth are put back as simple ones (110 triangles); `motion.py` elbows and knees no longer flip.
## Still weak
- The back is painted by a script, not from a picture: good at play distance, softer than the front close up.
- Fingers move as one hand (no finger bones). Arms and the shins' edges are angular when the camera is very close.
- Far mesh: eyes are a little faceted, seen only on phones when it is in your face.
- Checked with software rendering at 1 to 3 frames a second: frame rate on a real phone is not measured.
