# The Hollow: art direction

One rule for every level, so the game reads as one film instead of a set of default renders.

## The house style: rot and sodium

| | What it means on screen |
|---|---|
| **Shadows** | Sink into a cold verdigris black (green-teal). Never neutral grey and never blue. The toe is crushed slightly, so the dark keeps its mystery. |
| **Midtones** | Drained. Saturation sits at 0.5 to 0.8 depending on the level. |
| **Highlights** | Bone and sodium amber: torches, lamps and the low sun. |
| **Red** | The only colour allowed to stay saturated: blood, fire, eyes, exit signs and health crosses. The grade desaturates everything else and spares reds (`keepReds`), so the eye goes to the threat. |
| **Lens** | Filmic tone curve (ACES), a light barrel distortion, chromatic fringing in the corners only, grain under the highlights and a heavy vignette. |

## The looks (public/looks.js)

Each level has one look, and two of them slide into a deeper variant as the level goes on (`k` from 0 to 1).

| Level | Look | Mood |
|---|---|---|
| Menu | `menu` | A quiet, cold still |
| L1 The Eclipse | `eclipse` → `eclipseDeep` (follows the eclipse) | A sick, jaundiced afternoon that turns into a drained night with crushed blacks and a hard amber rim. Exposure is pulled down to 0.86. |
| B1 ward / maze floors | `hell` (`manor` for the manor) | Sodium tubes over wet green-black tile, or candle amber in a brown-black house |
| L3 Blood Eclipse | `bloodeclipse` → `bloodeclipseDeep` (follows totality) | Ivory, black and one red: a white city under an ember sun early on, moon-pale under the swallowed one, with a ring of dull red evening round the horizon and lanterns for warmth. Shade stays a cool bone grey, never black |
| L4 The Hollow Heart | `heart` | A drowned teal cave under false stars, candle amber in it, and one red that nothing else has: the Heart's |
| S1 / S2 | `garden`, `graveyard` | Silver moonlight on a verdigris churchyard |

Each look sets: lift, gamma and gain per channel (ASC CDL style), split-tone shadow and highlight tints with a balance, saturation, `keepReds`, black crush (`toe`), contrast, bloom gain and threshold, vignette, grain, chromatic fringing, a fog tint and an exposure multiplier.

Layering: the level's look comes first, then weather and the Blood Moon bend it (`ENV_MODS` in game.js). The fog tint and exposure go through the first modifier, so a Blood Moon still turns the fog red on every level.

## The film pipeline per quality tier (public/postfx.mjs)

| | low | medium | high |
|---|---|---|---|
| Grade (the look), tone curve, vignette, grain | CSS vignette and grain only | yes | yes |
| Bloom | none | half res, capped at 960 px | half res, capped at 1920 px, with lens dirt |
| Ambient occlusion (GTAO) | none | none | half res, 12 taps, depth-aware blur |
| Anti-aliasing | none | none | FXAA, then RCAS sharpening |
| Camera motion blur | none | none | 8 jittered taps, rotation only, with a 1/110 s shutter at any frame rate |
| Aim focus (depth of field at the edges when aiming) | none | none | 8-tap golden-angle disc |

Motion blur and aim focus only blur the world. The viewmodel is drawn into its own target on high, so the gun stays sharp. On every tier it is drawn before the world, and what it hides is never painted. Both follow the game's Motion setting (and the OS reduced-motion setting), and motion blur is off outside play.

Shader warm-up: every look value is a uniform. Changing level, eclipse depth, Blood Moon or weather never compiles a shader. Only a change of quality tier rebuilds the pipeline, as before.

## Lighting and materials

- **Torch:** the projected cookie (realism.mjs) has a broad fall-off across its core and a long soft edge, so it reads as a real lens on a wall instead of a stamped disc.
- **Health packs:** chipped enamel tins lit by the world (PBR, slightly metallic) with a faintly self-lit red cross. They replace the unlit mint boxes.
- Everything else keeps its PBR maps, environment reflections, GTAO and shadow tiers.

## Adding a level

1. Add a look to `LOOKS` in looks.js. Start from the closest existing one and keep the house rules: a cold shadow tint, highlights warmer than shadows, saturation of 0.8 or less, and `keepReds` of 0.85 or more.
2. Map the level id in `ROUTES`. Give it a second look if the level should darken as it goes on.
3. Return the id from `lookId()` in game.js, and its depth from `lookDepth()` if it has one.

QA: `HollowTest.look()` returns the resolved look, and `HollowTest.postfx()` returns the pipeline's snapshot (tier, AA, motion blur, AO).
