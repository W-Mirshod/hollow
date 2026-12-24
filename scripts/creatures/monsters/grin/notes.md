# The Grin: a dead townsman, his face cut off and nailed back on upside-down over a raw ear-to-ear grin, 1.85 m
- Near mesh 13,896 triangles, far mesh `grin_lod` 2,987. 26 bones, 4 weights a vertex, one opaque double-sided material each.
- `grin.glb` 1,085,624 bytes (1024 / 1024 / 512, far 512 / 512 / 256); `grin_lo.glb` 422,120 bytes (512 / 512 / 256).
- Loops: idle 5.0 s (head goes over too far, then snaps across), idle2 5.0 (looks at its knives with no eyes), walk 1.2 s at 1.55 m/s (a skip), walk2 .7 at 1.7, run .67 at 3.3, sprint .57 at 5.2 (one knife hand up).
- One-shots: attack 1.0 s (one hand at .25 s, the other at .5), attack2 1.1 (both hands down at .3), hit .73, death 1.9 (flat on its back), rise 3.0, scream 2.47.
- `deep`: rise starts 1.95 m under the ground. Loops close exactly (only the shirt rag is up to 3 degrees off). A standing foot moves at the clip's speed (mean 1.52, 1.57, 3.15, 4.87 m/s, slower only as it lifts).
- Spare bones: jaw, knives_l, knives_r, rag (shirt hem). Teeth, gums, throat, nails and blades are modelled, not painted; the jaw opens to 37 degrees without tearing.
- Tested in the real town, high and low quality, no errors; it hunts by itself with sprint. game.jpg was taken just before the last change, which only moved the timing of attack2; game2.jpg is the final file.
- The town tint darkens bodies a lot, so the textures are lighter than design.png on purpose.
- Walk is made from 100STYLE "Skip_FW" (Zenodo 8127870, CC BY 4.0): credit needed. All other motion is ours.
Weak:
- The knives are flat: seen exactly edge-on a blade becomes a thin line.
- The nightshirt's stripes show on the back and sleeves; on the front they are faint under the dirt.
- The far mesh (what phones see) has a painted grin and black trouser holes; good from 2 m, flat closer up.
- A small dark gap between the cheek flap and the mouth on its right side; nail heads are five-sided; sleeves have flat facets within 1 m.
- Dark torn scraps hang in the armpits when the arms swing; they read as torn cloth.
- 16,157 vertices near (many texture islands). Rise and death were not tested on sloping ground. No frame rate was measured.
Rebuild: build/run.sh (1 light mesh, 2 joints and rig, 3 weights and far mesh, 4 clips, 5 pack); its paths point to /root/m/grin. If the heat weights fail, the changed autorig.py uses src/heat.npz.
