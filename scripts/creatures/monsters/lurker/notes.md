# lurker
Near 13,975 triangles, far 2,998. 25 bones (22 biped, one second elbow per arm, jaw), at most 4 weights.
lurker.glb 885,492 bytes, lurker_lo.glb 428,520 bytes. Textures 1024 / 1024 / 512, far 512 / 512 / 512 (256 rough on phone).
Head bone `Head`; roster.json has eyes and `deep` (rise starts under the ground).
Clips: idle 5.0, idle2 6.0, walk 1.30 s at 1.35 m/s, walk2 1.50 at 1.1, run .83 at 2.85, sprint .63 at 4.4, attack 1.0, attack2 1.2 (both blows at .30 s), hit .7, death 2.6, rise 3.0, scream 2.2. Loops close to 0 mm.
Height 2.2 m is the crown of the skull; the knot of skin stands about 5 cm above it.

Seen in the real game (night town, no page errors): live rise, walk, walk2, sprint, attack2, high quality; frozen idle, idle2, scream, walk, sprint, death, some also at low quality. `attack` and `hit` were looked at in Blender only; `run` in the game only as it began.

Weak points
- The eyes sit in wide dark sockets, not in slits as asked.
- No picture shows its sides or back: those are painted by script, softer than the front, with a tone change at the side of the head.
- Close up: a hard fold on its right cheek, a bruise with a jagged edge at the temple, slits of a few millimetres at the lip.
- attack2 stretches the skin at the armpit most (worst edge 4.9 times its length, about 5 cm).
- One hand dips up to 4 cm into the floor for a moment in death; 2 cm in attack2. Death ends on its back with one knee still raised.
- The sprint's back leg is at full stretch at push-off.
- Eyeshine shows only with ?torch=1; seen once, at about 2.5 m, not checked further away.
- Frame rate not measured: the test machine draws in software at 2 frames a second. Not tried on a phone.

Rebuild: src/run.sh (paths are of the build machine). src/rig.blend has mesh, rig and pictures.
