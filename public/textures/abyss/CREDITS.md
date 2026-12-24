# Surface credits of The Hollow Heart

Everything here is our own work. Eight surfaces are made by `scripts/abyss/surfaces.mjs`: skulls, long bones and starved bodies
modelled as signed distance fields, laid out and baked from the front (skulls, femurs, dead), and runs, fibres, veins and
threads drawn line by line (wax, flesh, hide, silk, flow). The ground's nine (`g_*`) are laid out stone by stone and clod by clod by `ground.mjs`, the
Heart's own skin (`heart`) is sculpted and baked by `core.mjs`, the vault's rock (`vault`) by `vault.mjs`. No model of anyone else is in them. Only their fine grain (light
and dark, and relief) comes from PBR scans of [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), released under **CC0** (public domain).

Format: `c-<size>.webp` colour with ambient occlusion folded in, `n-<size>.webp` normal X/Y and roughness. One line per
source: `<folder>: <id>, <author>, CC0, <link>`.

- skulls: marble_rock_02, Amal Kumar, CC0, https://polyhaven.com/a/marble_rock_02
- skulls: rock_2, Rob Tuytel, CC0, https://polyhaven.com/a/rock_2
- femurs: marble_rock_02, Amal Kumar, CC0, https://polyhaven.com/a/marble_rock_02
- femurs: rock_2, Rob Tuytel, CC0, https://polyhaven.com/a/rock_2
- dead: rock_08, Rob Tuytel, CC0, https://polyhaven.com/a/rock_08
- dead: rock_2, Rob Tuytel, CC0, https://polyhaven.com/a/rock_2
- flesh: rock_2, Rob Tuytel, CC0, https://polyhaven.com/a/rock_2
- hide: brown_leather, Rob Tuytel, CC0, https://polyhaven.com/a/brown_leather
- flow: rock_2, Rob Tuytel, CC0, https://polyhaven.com/a/rock_2
- wax, silk: no source but our own
- g_rock: Rock035, ambientCG, CC0, https://ambientcg.com/a/Rock035
- g_flags: Rock020, ambientCG, CC0, https://ambientcg.com/a/Rock020
- g_silt, g_blood, g_bone: Ground026, ambientCG, CC0, https://ambientcg.com/a/Ground026
- g_loam: Ground084, ambientCG, CC0, https://ambientcg.com/a/Ground084
- g_skin: Leather007, ambientCG, CC0, https://ambientcg.com/a/Leather007
- g_ash: burned_ground_01, Rob Tuytel, CC0, https://polyhaven.com/a/burned_ground_01
- g_wax, heart, vault: no source but our own
