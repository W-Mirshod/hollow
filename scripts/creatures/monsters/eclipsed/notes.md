# The Eclipsed (boss of Blood Eclipse)

- Near mesh 19,961 triangles, far mesh 4,949, 30 bones, one opaque material each, at most 4 weights a vertex. `eclipsed.glb` 1.36 MB (1280 / 1024 / 512), `eclipsed_lo.glb` 0.54 MB (512 / 512 / 256).
- **The game's own glowing ring and black disc behind the head must both go** (`e.halo`, `e.disc` in bloodeclipse.js): it carries a halo of bones, on bone `halo`, which turns in every clip.
  Halo centre 2.977 m up and 0.33 m behind; skull top 3.11 m, halo top 3.60 m (height 3.5 in the roster scales all of it by .97).
- Keep the red light in front of its face (`eclipsedGlow`), it makes the teeth burn. LOOK.eclipsed as it is (tint 1, roughness .95): pale parts are already graded down for this level's light.
- Clips, speed at 1x: idle 6 s, idle2 6 s (the hover), walk 1.0 s (1.2 m/s), walk2 1.33 s, arms raised (1.15), run .70 s (3.3), sprint .40 s (4.4), attack 1.6 s (both hands brought down, hit .70 s),
  attack2 1.6 s (rake across, hit .70 s), hit 1 s (idle2 to idle2), death 3.5 s (knees, a last look up, flat on its face), rise 2.5 s (death's last pose to idle2), scream 2.5 s.
- `down` drops the .45 m of hover in one frame. Better to ease it, for example `.45 * (1 - clamp01(E.t / .3))`: the death clip lands in about that time.
- Bones besides the biped's: `jaw` (the crater's lower lip), `halo`, `skirt_f/b/l/r`, `sleeve_l/r`, `fingers_l/r`. No `ball_*`. No eyes.
- Checked: loops, death to rise, rise to idle2 and hit to idle2 meet to 0.0 mm; planted feet slide under .05 m/s; shins stay under the robe in every clip; lengths read from the packed files;
  seen in the real level (L3): idle2, attack, walk2, death with the full file, idle2 with the phone file at low quality. No page errors. The whole fight (hunt, down, rise by themselves) was not played.
- Weak: legs of the four gaits come from captured walks, all the rest is keyed and simulated by script. Cloth is panels on bones: most of it stretches under 4.5x, a few short edges at the armpits
  and the torn hem up to 20x for a moment (attack, scream, death). Loose cloth in front goes through the floor when it lies dead. Fingers bend as one. Sleeves are angular in outline up close.
  The back was invented by the generator and is softer than the front. The far mesh has mitten hands and plain feet.
- Build: `scripts/run.sh` lists every step.
- Traps: `kit/gshot.js` lands in the wrong level (it goes onward twice), `scripts/gshot2.js` stops at this one. Vertex colours left on a mesh are exported and tint the skin (fringe.py removes them).
