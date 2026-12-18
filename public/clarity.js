/* The Hollow: clarity. The hand torch is gone; every level is lit evenly enough to read in every direction, and the
   fear comes from the dark arriving instead: now and then the whole view drops to black for a breath (a few hundred
   milliseconds, sometimes with a stutter) and comes back.

   Pure data and math (no THREE, no DOM). game.js applies LIFT through its ENV_MODS (one modifier, right after the art
   direction's, so Blood Moon and weather still bend the brightened look) and draws blackout() as a black overlay.

   HollowClarity.lift(base) -> { hemi, ground, fogDensity, fogLift, exposure } for a level whose own hemisphere level is
   `base.hemi` and fog density `base.fog`: the floors every level is lifted to.
   HollowClarity.blackouts(rng) -> { step(dt, live) -> darkness 0..1, scare(kind) -> bool, snapshot(), force(len) }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowClarity = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Brightness floors. hemi (+ darkHemi on a dark level): the ambient (sky/ground) light level every level gets at
  // least (the old underground levels sat at .12-.16, a sunny Eclipse afternoon at ~.75). neutral: how far the sky
  // light's colour goes to warm white, so walls read in their own colours. ground: how far the dark ground colour is
  // pulled up to the sky colour, so faces and undersides are not black. fogMax: the thickest fog allowed (exp2
  // density); fogLift/fogFloor: how far a near-black fog is pulled up to a dim grey, so the far end of a corridor
  // fades to grey, not to a black wall. exposure: a flat lift on top of each level's own exposure, plus darkExposure
  // more for a level whose own ambient sits under `bright` (underground and night), so a sunny afternoon is not blown
  // out while a cathedral under the hill gets the most. vignette/toe/contrast: how much of each look's edge darkening, black
  // crush and S-curve stay.
  const LIFT = Object.freeze({ hemi: 1.5, darkHemi: 0.8, ground: 0.6, neutral: 0.45, fogMax: 0.014, fogLift: 0.55, fogFloor: 0.16, exposure: 1.12,
    darkExposure: 0.9, bright: 0.75, vignette: 0.4, toe: 0.25, contrast: 0.8 });

  function lift(base) {
    const h = Math.max(0, +base.hemi || 0), f = Math.max(0, +base.fog || 0);
    const dark = Math.min(1, Math.max(0, (LIFT.bright - h) / 0.6));
    return {
      hemi: Math.max(h, LIFT.hemi + LIFT.darkHemi * dark),
      ground: LIFT.ground,
      neutral: LIFT.neutral,
      fogDensity: Math.min(f, LIFT.fogMax),
      fogLift: LIFT.fogLift,
      exposure: LIFT.exposure + LIFT.darkExposure * dark
    };
  }

  // Blackouts. gap: seconds of play between two of them (the first waits `first` into a level); len: how long the
  // dark holds; stutter: the chance it comes back with a flicker (lights, out again, back) instead of all at once.
  // scare: a scare director's cue (a creature vanishing, a heart stopping) can call one early, `cool` apart.
  const BLACKOUT = Object.freeze({ first: [18, 30], gap: [30, 75], len: [0.14, 0.38], stutter: 0.45, cool: 8, dark: 0.97 });

  function blackouts(rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const span = (a) => a[0] + (a[1] - a[0]) * r();
    let wait = span(BLACKOUT.first), t = -1, len = 0, stutter = false, sinceLast = 1e9, count = 0;
    function begin(l) {
      t = 0; stutter = r() < BLACKOUT.stutter; len = l + (stutter ? 0.09 : 0); sinceLast = 0; count++;
    }
    // Darkness 0..1 at time t into a blackout of length len: a hard cut to black (one frame), held; a stuttering one
    // flashes the light back for ~45 ms at about two thirds, then out again, then back.
    function shape(t, len, stutter) {
      if (t < 0 || t >= len) return 0;
      if (stutter) {
        const a = len * 0.55, b = a + 0.045;
        if (t >= a && t < b) return 0.15;
      }
      const tail = Math.max(0, (t - (len - 0.05)) / 0.05); // a 50 ms fade back, so it does not pop
      return BLACKOUT.dark * (1 - tail);
    }
    return {
      // live: the survivor is in play (not in a menu, a kill cam or a vehicle cut). Off: nothing counts down.
      step(dt, live) {
        sinceLast += dt;
        if (t >= 0) {
          t += dt;
          if (t >= len) { t = -1; wait = span(BLACKOUT.gap); }
          return t < 0 ? 0 : shape(t, len, stutter);
        }
        if (!live) return 0;
        wait -= dt;
        if (wait <= 0) begin(span(BLACKOUT.len));
        return t < 0 ? 0 : shape(t, len, stutter);
      },
      // A scare cue: black out now unless one ran in the last `cool` seconds. Returns whether it did.
      scare() {
        if (t >= 0 || sinceLast < BLACKOUT.cool) return false;
        begin(span(BLACKOUT.len)); return true;
      },
      force(l) { begin(Math.max(0.05, +l || BLACKOUT.len[1])); },
      reset() { t = -1; wait = span(BLACKOUT.first); },
      get active() { return t >= 0; },
      snapshot() { return { active: t >= 0, t, len, stutter, wait, count }; }
    };
  }

  return Object.freeze({ LIFT, BLACKOUT, lift, blackouts });
});
