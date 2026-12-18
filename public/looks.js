/* The Hollow: art direction as data. One film look per level, resolved into the post pipeline's grade every frame.
   See docs/ART_DIRECTION.md for the reasoning behind each look.

   The house style ("rot and sodium"): shadows sink into a cold verdigris black (never neutral, never blue), midtones are
   drained, highlights go to bone and sodium amber, and red is the only colour allowed to stay saturated (blood, fire,
   eyes, exit signs), so the eye goes where the threat is. Every look below is a variation of that rule.

   Pure data and math (no THREE): HollowLooks.resolve(id, k, out) fills `out` with the look for level `id`, where k (0..1)
   blends towards the level's "deep" variant (the Eclipse going dark, Blood Eclipse at totality). No allocation when an
   `out` is passed, so it is safe to call every frame. Only uniform values change: switching looks never compiles a shader. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowLooks = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // lift/gamma/gain: per channel, in display space (ASC CDL style). shadow/high: split-tone tints (multipliers) for the
  // dark and bright ends, balance moves the crossover. keepReds: 0 = reds desaturate with everything else, 1 = reds
  // keep (or regain) full saturation. toe: black crush (0 = none). contrast: S-curve amount. bloom/threshold: bloom gain
  // and the HDR level it starts at. vignette/grain: base amounts (danger and damage add to them in the pipeline).
  // chromatic: base lens fringing in the corners. fog: a tint multiplied into the scene fog colour (1,1,1 = none).
  // exposure: multiplies the level's exposure (through the look modifiers, so Blood Moon and weather still stack).
  const BASE = Object.freeze({
    lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadow: [0.92, 0.98, 1.08], high: [1.08, 1.0, 0.86], balance: 0,
    saturation: 1, keepReds: 0, toe: 0, contrast: 0.22, bloom: 0.55, threshold: 1, vignette: 0.5, grain: 0.35, chromatic: 0.0025,
    fog: [1, 1, 1], exposure: 1
  });
  const look = o => Object.freeze(Object.assign({}, BASE, o));
  const LOOKS = Object.freeze({
    // Title screen behind the menu: a quiet, cold still.
    menu: look({ lift: [0.004, 0.008, 0.01], gain: [0.98, 0.99, 1.0], shadow: [0.88, 0.97, 1.02], high: [1.04, 1.0, 0.9],
      saturation: 0.82, keepReds: 0.6, toe: 0.02, contrast: 0.2, vignette: 0.42, grain: 0.12 }),
    // B2 The Eclipse, early: a sick afternoon. The light is bleached and jaundiced, the shadows already cold green.
    eclipse: look({ lift: [0.004, 0.01, 0.012], gamma: [0.96, 0.99, 1.02], gain: [1.0, 0.97, 0.86], shadow: [0.84, 0.94, 0.97],
      high: [1.1, 1.02, 0.8], balance: 0.08, saturation: 0.56, keepReds: 0.9, toe: 0.04, contrast: 0.36, bloom: 0.5, threshold: 1.05,
      vignette: 0.66, grain: 0.36, chromatic: 0.003, fog: [0.9, 0.97, 0.95], exposure: 0.86 }),
    // ...and at the eclipse's peak: drained night, crushed blacks, a hard rim of amber where light survives.
    eclipseDeep: look({ lift: [0.002, 0.009, 0.01], gamma: [0.94, 0.98, 1.0], gain: [1.05, 0.95, 0.82], shadow: [0.72, 0.9, 0.95],
      high: [1.16, 1.0, 0.72], balance: 0.18, saturation: 0.5, keepReds: 1, toe: 0.06, contrast: 0.46, bloom: 0.85, threshold: 0.95,
      vignette: 0.8, grain: 0.52, chromatic: 0.0035, fog: [0.85, 0.96, 0.95], exposure: 0.92 }),
    // B1 Blackwater Ward / the maze floors: sodium tubes over wet green-black tile.
    hell: look({ lift: [0.004, 0.012, 0.01], gain: [1.04, 1.0, 0.88], shadow: [0.78, 0.97, 0.94], high: [1.12, 1.02, 0.78],
      balance: 0.05, saturation: 0.7, keepReds: 0.9, toe: 0.04, contrast: 0.32, bloom: 0.6, vignette: 0.6, grain: 0.4, fog: [0.9, 1.0, 0.95] }),
    // The manor variant of B1: candle amber in a brown-black house.
    manor: look({ lift: [0.01, 0.006, 0.002], gain: [1.06, 0.98, 0.84], shadow: [0.9, 0.92, 0.9], high: [1.14, 1.0, 0.74],
      saturation: 0.74, keepReds: 0.9, toe: 0.05, contrast: 0.34, bloom: 0.65, vignette: 0.64, grain: 0.42 }),
    // The underground Hollow (no Eclipse): raw meat red, black where the torch is not.
    hollow: look({ lift: [0.01, 0.002, 0.002], gain: [1.05, 0.94, 0.88], shadow: [0.95, 0.86, 0.86], high: [1.1, 0.98, 0.84],
      saturation: 0.8, keepReds: 1, toe: 0.06, contrast: 0.36, bloom: 0.6, vignette: 0.66, grain: 0.42 }),
    // L3 Blood Eclipse: oxblood and ember. Early on the stone keeps a little of its own colour under the red sun (shadows
    // brown-black, not crushed); as the moon closes it drains into one hue, crushed to black under the swallowed sun.
    bloodeclipse: look({ lift: [0.01, 0.002, 0.002], gamma: [1.0, 0.98, 0.98], gain: [1.03, 0.95, 0.88], shadow: [0.94, 0.88, 0.9],
      high: [1.06, 0.97, 0.84], balance: -0.05, saturation: 0.78, keepReds: 0.6, toe: 0.03, contrast: 0.36, bloom: 0.5, threshold: 1.1,
      vignette: 0.66, grain: 0.4, chromatic: 0.0035, fog: [1.0, 0.9, 0.88], exposure: 1.06 }),
    bloodeclipseDeep: look({ lift: [0.008, 0.0, 0.002], gamma: [1.0, 0.94, 0.94], gain: [1.06, 0.86, 0.78], shadow: [1.0, 0.76, 0.8],
      high: [1.12, 0.94, 0.78], balance: 0, saturation: 0.75, keepReds: 1, toe: 0.07, contrast: 0.48, bloom: 0.7, threshold: 1.0,
      vignette: 0.82, grain: 0.5, chromatic: 0.004, fog: [1.0, 0.82, 0.82] }),
    // L5 The Hollow Heart: torch-lit stone the colour of old blood, highlights like bone.
    heart: look({ lift: [0.012, 0.004, 0.002], gamma: [1.0, 0.98, 0.98], gain: [1.04, 0.96, 0.86], shadow: [0.98, 0.86, 0.82],
      high: [1.08, 1.0, 0.86], balance: -0.04, saturation: 0.74, keepReds: 1, toe: 0.06, contrast: 0.38, bloom: 0.62, threshold: 0.95,
      vignette: 0.66, grain: 0.4, fog: [1.0, 0.92, 0.9] }),
    // "Who is alive?": a stylised night town, teal shadows and sodium-orange lamps, more colour than the rest.
    city: look({ lift: [0.004, 0.01, 0.018], gamma: [1.0, 1.0, 1.0], gain: [1.04, 0.99, 0.92], shadow: [0.78, 0.92, 1.08], high: [1.12, 1.0, 0.8],
      balance: 0.02, saturation: 0.85, keepReds: 0.8, toe: 0.05, contrast: 0.38, bloom: 0.6, threshold: 1.05, vignette: 0.6, grain: 0.3, fog: [0.9, 0.98, 1.1], exposure: 0.92 }),
    // S1 / S2 above ground at night: silver moonlight on a verdigris churchyard.
    garden: look({ lift: [0.002, 0.012, 0.014], gain: [0.98, 1.0, 0.98], shadow: [0.78, 0.94, 1.0], high: [1.04, 1.02, 0.92],
      saturation: 0.62, keepReds: 0.9, toe: 0.04, contrast: 0.32, bloom: 0.55, vignette: 0.6, grain: 0.4 }),
    graveyard: look({ lift: [0.002, 0.012, 0.012], gain: [0.98, 1.0, 0.96], shadow: [0.76, 0.95, 0.98], high: [1.06, 1.02, 0.88],
      saturation: 0.58, keepReds: 0.95, toe: 0.05, contrast: 0.34, bloom: 0.55, vignette: 0.64, grain: 0.42 })
  });
  // Which look plays where: level ids map onto a look and, optionally, its deep variant for k = 1.
  const ROUTES = Object.freeze({
    eclipse: ['eclipse', 'eclipseDeep'], bloodeclipse: ['bloodeclipse', 'bloodeclipseDeep'],
    b1: ['hell'], hell: ['hell'], manor: ['manor'], hollow: ['hollow'], heart: ['heart'], city: ['city'],
    garden: ['garden'], graveyard: ['graveyard'], menu: ['menu']
  });
  const VEC = ['lift', 'gamma', 'gain', 'shadow', 'high', 'fog'];
  const NUM = ['exposure', 'balance', 'saturation', 'keepReds', 'toe', 'contrast', 'bloom', 'threshold', 'vignette', 'grain', 'chromatic'];
  const clamp01 = x => (x > 1 ? 1 : x > 0 ? x : 0);

  function blank() {
    const o = {};
    for (const k of VEC) o[k] = [0, 0, 0];
    for (const k of NUM) o[k] = 0;
    o.id = '';
    return o;
  }
  // out = a + (b - a) * t, per field. a, b: looks; out: a blank() (or any look-shaped object with its own arrays).
  function mix(a, b, t, out) {
    out = out || blank(); t = clamp01(t);
    for (const k of VEC) for (let i = 0; i < 3; i++) out[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
    for (const k of NUM) out[k] = a[k] + (b[k] - a[k]) * t;
    return out;
  }
  function routeOf(id) { return ROUTES[id] || ROUTES[String(id || '').toLowerCase()] || ['hell']; }
  // The look for level `id` at depth k (0..1). Unknown ids get the house look ('hell').
  function resolve(id, k, out) {
    const r = routeOf(id), a = LOOKS[r[0]], b = LOOKS[r[1] || r[0]];
    out = mix(a, b, r[1] ? k || 0 : 0, out);
    out.id = r[0];
    return out;
  }
  return Object.freeze({ LOOKS, ROUTES, BASE, resolve, mix, blank, routeOf });
});
