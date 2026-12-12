// The Hollow: Blood Moon events. Every few minutes on every level the moon turns: a far bell tolls and the dark starts to
// blush (the omen), the red climbs over the sky (the rise), and for a minute or so the world is a blood moon night (the
// peak): fog thick and red, the light gone crimson, the moon a red coin, and every creature faster and quicker to come
// running. Then it wanes and the night goes back to how the level had it.
//
// The schedule is pure arithmetic on the level's seed and a clock, so co-op players who share the seed see the same
// moon (the host also sends its clock now and then, game.js 'bm'). The look is uniform values only (fog, lights, sky
// dome, the film grade): nothing here builds a material or a shader, so a Blood Moon never costs a pipeline compile.
// The top half (rules) runs in node for tests/bloodmoon.test.js; create() is the sound, on the game's AudioContext.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowBloodMoon = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  // Seconds. first: when the first moon of a level begins its omen; gap: calm between the end of one and the next omen.
  const TIMING = Object.freeze({ first: Object.freeze([150, 210]), gap: Object.freeze([220, 320]), omen: 16, rise: 7, peak: 65, wane: 11 });
  const LENGTH = TIMING.omen + TIMING.rise + TIMING.peak + TIMING.wane;
  const PHASES = Object.freeze(['calm', 'omen', 'rise', 'peak', 'wane']);
  // The creatures under it, at full strength (k = 1): speed multiplier, how much further a noise carries to them.
  const FRENZY = Object.freeze({ speed: .3, hearing: .5 });
  // The look at full strength. Colours are hex as the eye should see them (game.js converts: untone() for fog and sky,
  // linear for lights); mixes are how far the level's own colour goes toward these.
  const LOOK = Object.freeze({
    fog: 0x3a0806, fogMix: .72, fogThick: .8, omenThick: .12,
    hemi: 0xc23a2a, hemiMix: .6, hemiLevel: -.08,
    moonLight: 0xff4a2e, moonMix: .85, moonLevel: .35,
    skyTop: 0x170202, skyHor: 0x6e0c06, skyMix: .9,
    // The moon disc (linear, over 1 so it blooms): pale bone to a red coin.
    disc: Object.freeze([1.9, .26, .1]), omenDisc: .35,
    saturation: -.15, contrast: .1, vignette: .2, exposure: -.06,
    shadow: Object.freeze([1.14, .86, .84]), high: Object.freeze([1.22, .9, .8])
  });
  const BREATH = 4.6; // seconds per slow swell of the red at its peak

  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
  const smoother = u => { u = clamp01(u); return u * u * u * (u * (u * 6 - 15) + 10); };
  const lerp = (a, b, k) => a + (b - a) * k;

  function rng(seed) {
    let a = (Math.floor(Math.abs(Number(seed) || 0)) ^ 0x9e3779b9) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // When each moon of a level begins (its omen), by the level's seed. Cached: a level asks every frame.
  const cache = new Map();
  function starts(seed) {
    let list = cache.get(seed);
    if (list) return list;
    const r = rng(seed); list = [];
    let at = lerp(TIMING.first[0], TIMING.first[1], r());
    for (let i = 0; i < 48; i++) { list.push(at); at += LENGTH + lerp(TIMING.gap[0], TIMING.gap[1], r()); }
    if (cache.size > 16) cache.clear();
    cache.set(seed, list);
    return list;
  }
  const startOf = (seed, index) => starts(seed)[Math.max(0, Math.min(47, index | 0))];
  // Where the clock stands in moon `index` when its `phase` begins: for QA and for 'now' / 'peak' test links.
  function clockAt(seed, index, phase) {
    const s = startOf(seed, index);
    return s + (phase === 'rise' ? TIMING.omen : phase === 'peak' ? TIMING.omen + TIMING.rise : phase === 'wane' ? TIMING.omen + TIMING.rise + TIMING.peak : 0);
  }

  // The moon at `clock` seconds into a level. k: how far the world is under it (0 to 1, what the look and the creatures
  // follow); omen: the warning (0 to 1, rises before k and falls with it); left: seconds to the next phase.
  function phase(seed, clock, out) {
    const o = out || {};
    const c = Number.isFinite(clock) ? Math.max(0, clock) : 0, list = starts(seed);
    let i = 0;
    while (i < list.length - 1 && c >= list[i] + LENGTH) i++;
    const s = list[i], u = c - s;
    o.index = i; o.k = 0; o.omen = 0;
    if (u < 0 || u >= LENGTH) { o.phase = 'calm'; o.left = u < 0 ? -u : Infinity; return o; }
    if (u < TIMING.omen) { o.phase = 'omen'; o.omen = smooth(u / TIMING.omen); o.left = TIMING.omen - u; return o; }
    const r = u - TIMING.omen;
    if (r < TIMING.rise) { o.phase = 'rise'; o.omen = 1; o.k = smoother(r / TIMING.rise); o.left = TIMING.rise - r; return o; }
    const p = r - TIMING.rise;
    if (p < TIMING.peak) {
      // The red breathes slowly at its height (eases in so the peak starts at exactly 1).
      const breath = .5 - .5 * Math.cos(p / BREATH * Math.PI * 2);
      o.phase = 'peak'; o.omen = 1; o.k = 1 - .07 * breath * smooth(p / 2); o.left = TIMING.peak - p; return o;
    }
    const w = (p - TIMING.peak) / TIMING.wane;
    o.phase = 'wane'; o.k = 1 - smoother(w); o.omen = 1 - smooth(w); o.left = TIMING.wane * (1 - w);
    return o;
  }

  // What the creatures take from it.
  const pace = k => 1 + FRENZY.speed * clamp01(k);
  const hearing = k => 1 + FRENZY.hearing * clamp01(k);

  // The look's numbers for one frame, from the moon's k and omen: how far each value moves toward the Blood Moon.
  function grade(k, omen, out) {
    const o = out || {};
    k = clamp01(k); omen = clamp01(omen);
    o.fogMix = LOOK.fogMix * k + .1 * omen * (1 - k);
    o.fogDensity = 1 + LOOK.fogThick * k + LOOK.omenThick * omen * (1 - k);
    o.hemiMix = LOOK.hemiMix * k;
    o.hemiLevel = 1 + LOOK.hemiLevel * k;
    o.moonMix = LOOK.moonMix * Math.max(k, omen * .3);
    o.moonLevel = 1 + LOOK.moonLevel * k;
    o.skyMix = LOOK.skyMix * Math.max(k, omen * .18);
    o.discMix = Math.max(k, omen * LOOK.omenDisc);
    o.saturation = 1 + LOOK.saturation * k;
    o.contrast = LOOK.contrast * k;
    o.vignette = LOOK.vignette * k;
    o.exposure = 1 + LOOK.exposure * k;
    o.tint = k;
    return o;
  }

  /* ================================================================ sound */
  // A far bell for the omen, a low red drone under it all, a swell into the peak with a sub drop, and a slow heartbeat
  // while the moon is full. Synthesized (no voices), about a dozen nodes at most, all released when the moon is down.
  function create(opts) {
    const ac = opts && opts.ac, out = opts && opts.out, noise = opts && opts.noise;
    if (!ac || !out) return null;
    let drone = null, last = 'calm', lastIndex = -1, beatT = 0, tolls = [];

    function voice(freq, at, len, level, type = 'sine', dest = out) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len);
      o.connect(g); g.connect(dest); o.start(at); o.stop(at + len + .05);
      o.onended = () => { o.disconnect(); g.disconnect(); };
      return o;
    }
    // A cracked iron bell a long way off: inharmonic partials, the high ones dying first, through a dull filter.
    function toll(at, level) {
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = .4; f.connect(out);
      const base = 69.3, parts = [[.5, 1, 7], [1, .8, 5.5], [1.19, .45, 4], [1.56, .35, 3.2], [2, .3, 2.6], [2.66, .18, 1.8], [3.01, .12, 1.4]];
      for (const [ratio, amp, len] of parts) voice(base * ratio, at, len, level * amp, 'sine', f);
      setTimeout(() => f.disconnect(), 8000);
    }
    function startDrone() {
      if (drone) return;
      const g = ac.createGain(), f = ac.createBiquadFilter(), a = ac.createOscillator(), b = ac.createOscillator(), lfo = ac.createOscillator(), depth = ac.createGain();
      g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 140; f.Q.value = 2.5;
      a.type = 'sawtooth'; a.frequency.value = 36.7; b.type = 'sawtooth'; b.frequency.value = 37.05;
      lfo.frequency.value = .11; depth.gain.value = 60; lfo.connect(depth); depth.connect(f.frequency);
      a.connect(f); b.connect(f); f.connect(g); g.connect(out); a.start(); b.start(); lfo.start();
      drone = { g, f, nodes: [a, b, lfo], extra: [depth, f, g] };
    }
    function stopDrone() {
      if (!drone) return;
      const d = drone; drone = null; const now = ac.currentTime;
      d.g.gain.cancelScheduledValues(now); d.g.gain.setTargetAtTime(0, now, .3);
      for (const n of d.nodes) { n.stop(now + 1.5); }
      d.nodes[0].onended = () => { for (const n of d.nodes.concat(d.extra)) n.disconnect(); };
    }
    // Into the peak: filtered noise climbing for the rise, then a falling sub thump when the moon goes full.
    function swell(seconds) {
      const now = ac.currentTime;
      if (noise) {
        const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = noise; src.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.6;
        bp.frequency.setValueAtTime(160, now); bp.frequency.exponentialRampToValueAtTime(1500, now + seconds);
        g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.07, now + seconds * .9); g.gain.linearRampToValueAtTime(0, now + seconds + .15);
        src.connect(bp); bp.connect(g); g.connect(out); src.start(now); src.stop(now + seconds + .2);
        src.onended = () => { src.disconnect(); bp.disconnect(); g.disconnect(); };
      }
      drop(now + seconds);
    }
    function drop(at) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(26, at + 1.6);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.32, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + 2.2);
      o.connect(g); g.connect(out); o.start(at); o.stop(at + 2.3);
      o.onended = () => { o.disconnect(); g.disconnect(); };
    }
    function beat(level) {
      const now = ac.currentTime;
      voice(46, now, .32, .16 * level); voice(42, now + .27, .4, .11 * level);
    }

    function update(dt, ph) {
      if (!ph) return;
      if (ph.phase !== last || ph.index !== lastIndex) {
        const now = ac.currentTime;
        if (ph.phase === 'omen' && (last === 'calm' || ph.index !== lastIndex)) {
          // Three tolls through the omen, the last nearer and louder.
          tolls = [0, 5.2, 10.4].map((t, i) => ({ at: now + t, level: .1 + i * .04 }));
          startDrone();
        }
        if (ph.phase === 'rise') { startDrone(); swell(Math.max(.5, Math.min(ph.left, TIMING.rise))); }
        if (ph.phase === 'peak' || ph.phase === 'wane') startDrone(); // joined mid-moon (a late co-op guest, a QA jump)
        if (ph.phase === 'calm') stopDrone();
        last = ph.phase; lastIndex = ph.index;
      }
      const now = ac.currentTime;
      while (tolls.length && tolls[0].at <= now + .05) { const t = tolls.shift(); toll(Math.max(now, t.at), t.level); }
      if (drone) {
        const target = .035 * ph.omen + .06 * ph.k;
        drone.g.gain.setTargetAtTime(target, now, .25);
      }
      if (ph.phase === 'peak') {
        beatT -= dt;
        if (beatT <= 0) { beatT = 1.25; beat(ph.k); }
      } else beatT = .4;
    }
    function stop() { tolls = []; stopDrone(); last = 'calm'; lastIndex = -1; }
    return Object.freeze({ update, stop, snapshot: () => ({ drone: !!drone, phase: last, tolls: tolls.length }) });
  }

  return Object.freeze({ TIMING, LENGTH, PHASES, FRENZY, LOOK, starts, startOf, clockAt, phase, pace, hearing, grade, create, smoother });
});
