# The Fetch (`fetch`, Eclipse `crawler`)
A skinned hound on four dead men's forearms, sewn on with black thread, each ending in a spread human hand; a man's cranium drawn
out into a fanged snout, empty sockets, a tail of bare vertebrae.
- Near 13,995 triangles, far 3,000, 25 bones, one material each. `fetch.glb` 1.09 MB, `fetch_lo.glb` 0.45 MB.
- Bones: `jaw` opens (weights set by hand, the teeth part cleanly), `fing_l/r` bend the front fingers as the hands peel and slap.
- Height 1.9 is the game's size and the file's metres are the game's: it stands 1.65 m at the skull, rears to about 2.6 m in `attack2`.
- Clips: idle 4.2 s (dead still, then the head snaps round); walk 0.767 s at 2.2 m/s; run 0.5 s at 5.0 m/s; attack 1.13 s (bite) and
  attack2 1.2 s (rears up like a man, slams both hands), blow at .50 s; hit 0.53 s; death 1.9 s (keels over, lies on its side);
  rise 2.8 s, skull and hand first from 1 m under (`deep`, no sinking by the game); scream 2.0 s.
- Motion is our own script (tools/quad.py + fetch_clips.py), no capture data. Paws are pinned to the ground at these speeds.
- Eclipse light: LOOK.crawler `{ tint: [.62, .58, .56], grey: .05, wet: .6, rim: .7 }` (no `emit`), otherwise the skull burns out.
  In KINDS.crawler set `model: 'fetch'`, and for a deep rise skip the -.16 sinking.
- Rebuild: tools/ (`body.sh`, `pack.sh`, `deliver.sh`); picture design.png, cut-out and full 284k mesh in src/.
- Weak: hind hands have no finger bone (26-bone budget); tissue at the jaw hinge stretches at full gape; the far side of the body was
  never in the picture and is a little softer.
