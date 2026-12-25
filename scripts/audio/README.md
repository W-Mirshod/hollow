# The recorded sounds

`public/audio/fx/` holds the guns, handling, footsteps, danger hits, far-away dread and the monsters' throats: one mp3 a
pack and `index.json` with where each take starts and how long it is. They are cut from public-domain (CC0) recordings,
listed in `public/audio/fx/CREDITS.html`.

    python -m venv venv && venv/bin/pip install numpy scipy soundfile librosa   # and ffmpeg on the path
    AUDIO_SRC=/folder/of/clips venv/bin/python scripts/audio/build.py              # everything, about 40 s
    AUDIO_SRC=/folder/of/clips venv/bin/python scripts/audio/build.py guns steps   # only these

`AUDIO_SRC` is a folder of `<freesound id>.wav` (the ids are in the recipes and in the credits; the files come from the
FSD50K collection). `kit.py` has the tools (cut, bend, layer, space, loudness), `build.py` the recipes, one function a pack.

- Every pack opens with one click. Browsers leave different amounts of silence in front of an mp3, so `samples.js` finds the
  click and measures every take from it.
- Loudness is set here, not in the game: guns -7 to -12, danger hits -8 to -14, a monster's attack -13, its idle -19, steps -23
  (dB, the loudest 200 ms). A new take at the same level sits right in the mix.
- No high, woman-like or childlike voices, no screams, no breath of the survivor's own. Keep it that way.
- Who speaks with which throat, and how large it sounds: `THROATS` in `public/samples.js`.
- When the drums, stings and hushes happen: `public/tension.js` (the rules) and `tensionMoment` in `public/game.js`.
- `?samples=0` plays the game without them, `?music=0` without the score. `HollowGame.snapshot()` has `samples`, `tension`
  and `audioLog` (every sound that started).
