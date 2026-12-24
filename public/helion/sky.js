// The Hollow: the sky over Helion, and all the light under it.
//
//   - One dome that follows the eye, drawn after everything solid, so only the sky one sees is paid for. Its clouds are
//     laid out round the sun as round a drain (scripts/helion/sky.mjs bakes them so): the streaks of the high ice and the
//     torn banks under it point at the stopped sun, flow into it and turn round it, slowly, for hours, and nowhere show a seam.
//   - One glare: a soft light round the sun that hangs just this side of the Standing Sea's lip and spills over it, as a
//     low sun does over the edge of a roof. Whatever stands nearer than the wave stands dark before it.
//   - A light without a place (a probe): the sky as the shaded sides see it, rose toward the sun, bone grey away from it,
//     pale from the salt below. The city is white, and a white wall lives by such differences.
//   - recipe(night): how the game's lights, fog and exposure stand at any hour. Data only; the game applies it.
//
// The hours are pictures (HOURS, below), each a list of colours; everything between two of them is mixed, on the CPU, once
// a frame. night: 0 a bite is out of the sun, .34 deep, .67 turning, 1 totality. dawn is a value of its own: 0..1 over
// whatever hour it was when the sun was freed, and the moon goes on the way it was going.
//
// P.sky(env) -> { group, load(), use(world), update(eye, dt, night), setQuality(q), recipe(night), sunScreen(camera, to), free(), stats,
//   dawn       0..1, set by the story
//   hiccup(s)  time slips: the clouds lurch into the sun, the light gutters, the corona flares; over in a second and a half
//   air        a fog node for scene.fogNode: the scene's fog, but its colour is P.haze's. Set at once where nobody has one
//   seen       uniforms others may read: night, dawn, sun (what is left of its light: a colour), jolt (a hiccup, 1..0) }
// P.skyRecipe(night)  the same recipe, before there is a sky
// P.haze(env)   a node: the air's colour where a material looks, to use as fog in place of the scene's one colour
// P.air(env, d) the same in a direction (a unit vector as a node), for what is drawn flat on the horizon
// P.bands(env)  a node round 1: the shadow bands that crawl over all that is flat just before and after totality; a ground
//               multiplies its colour by it (it is 1, and free, at any other hour)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  const SUN = P.SUN, SUN_R = .105, MOON = 1.045;     // the sun's radius on the sky (twelve times life), the moon's in suns
  // Where the moon comes from, seen from below: from the right and a little under. So the last sickle stands on the upper
  // left, clear of the wave, and at dawn the first light breaks out on the right.
  const COME = Object.freeze({ x: .962, y: -.273 }), BITE = 1.60;   // BITE: how far off its middle is at 0, in suns
  const LIP = P.SEA ? P.SEA.z - P.SEA.halfZ + 34 : -400;            // the wave's lip on the avenue's axis (z)

  /* ================================================================ the hours */
  // Linear colours. There is no torch in this game and the city is white: the side of a wall that faces away from the sun is
  // what one sees most, so it is lit to a cool soft grey at every hour, and only the sun's edge goes beyond it.
  //   hemi/hemiK, ground: the even part of the sky's light. sun/sunK. fog, density, thin. exposure. body: light given to the living besides.
  //   front, back, over, ring, under: the probe: light from low over the sun, from the south, from straight above, from the
  //     horizon all round, up from the salt.
  //   zen, low: the sky high up and low down; warm, near: added round the sun, wide and close; band: added along the whole
  //     horizon. ice, iceK: the high streaks, how much of them; dark, rim, bankK: the banks' bellies and lit edges.
  //   away, toward: what the haze's colour is multiplied by, away from the sun and toward it.
  //   disc: the sun's face; glare: what spills. corona, stars, black (how black the moon is), bands. twist: the whirl.
  const HOURS = [
    { at: 0, hemi: [.74, .85, 1], ground: [.78, .77, .78], hemiK: .80, sun: [1, .51, .235], sunK: 6.3, fog: [.150, .112, .098], density: .0034, thin: .20, exposure: 1.0, body: [.80, .76, .74], lamps: 9,
      front: [.44, .205, .115], back: [.205, .245, .32], over: [.125, .135, .155], ring: [.080, .080, .084], under: [.125, .112, .104],
      zen: [.062, .060, .063], low: [.150, .117, .106], warm: [.170, .062, .034], near: [.27, .052, .012], band: [.110, .062, .046], ice: [.36, .265, .225], iceK: .92, dark: [.040, .036, .039], rim: [.60, .245, .130], bankK: .80,
      away: [.86, .84, .88], toward: [1.8, 1.25, .95], disc: [1.50, .026, .002], glare: [.130, .0175, .0030], corona: 0, stars: 0, black: .70, twist: .30 },
    { at: .46, hemi: [.78, .83, .98], ground: [.76, .72, .72], hemiK: .74, sun: [1, .55, .32], sunK: 4.5, fog: [.100, .030, .022], density: .0036, thin: .20, exposure: 1.06, body: [.78, .72, .70], lamps: 10,
      front: [.46, .110, .058], back: [.185, .208, .265], over: [.135, .102, .106], ring: [.108, .058, .054], under: [.105, .092, .090],
      zen: [.021, .0088, .0102], low: [.074, .0185, .0148], warm: [.235, .0265, .0092], near: [.36, .045, .0085], band: [.150, .026, .0105], ice: [.33, .057, .030], iceK: .95, dark: [.0125, .0062, .0074], rim: [.54, .080, .028], bankK: .90,
      away: [.70, .86, .98], toward: [2.3, 1.45, 1.10], disc: [3.6, .40, .035], glare: [.150, .0165, .0032], corona: 0, stars: 0, black: .84, twist: .42 },
    { at: .80, hemi: [.76, .80, 1], ground: [.68, .65, .74], hemiK: .66, sun: [1, .72, .58], sunK: 1.75, fog: [.040, .0215, .031], density: .0036, thin: .18, exposure: 1.18, body: [.72, .70, .76], lamps: 11,
      front: [.23, .085, .090], back: [.148, .166, .228], over: [.100, .096, .140], ring: [.115, .060, .056], under: [.078, .067, .075],
      zen: [.0072, .0060, .0150], low: [.0270, .0125, .0230], warm: [.072, .0170, .0215], near: [.170, .046, .0220], band: [.185, .054, .0125], ice: [.088, .036, .050], iceK: .92, dark: [.0056, .0042, .0082], rim: [.175, .050, .040], bankK: .92,
      away: [.86, .92, 1.08], toward: [2.0, 1.40, 1.15], disc: [5.0, 2.0, .70], glare: [.085, .0215, .0100], corona: .06, stars: .14, black: .94, twist: .56 },
    { at: 1, hemi: [.66, .80, 1], ground: [.52, .56, .68], hemiK: .57, sun: [.70, .84, 1], sunK: .92, fog: [.0290, .0135, .0165], density: .0033, thin: .15, exposure: 1.24, body: [.54, .62, .74], lamps: 13,
      front: [.10, .125, .17], back: [.098, .132, .186], over: [.08, .11, .165], ring: [.170, .062, .042], under: [.038, .043, .058],
      zen: [.0030, .0042, .0095], low: [.0080, .0073, .0135], warm: [.0070, .0078, .0125], near: [.022, .026, .034], band: [.62, .098, .0215], ice: [.022, .023, .032], iceK: .70, dark: [.0024, .0024, .0042], rim: [.040, .028, .032], bankK: .88,
      away: [1.0, 1.0, 1.0], toward: [1.12, 1.08, 1.12], disc: [6, 4, 2.4], glare: [.020, .023, .030], corona: 1, stars: 1, black: 1, twist: .70 }
  ];
  const DAWN = { hemi: [.74, .88, 1], ground: [1, .84, .62], hemiK: .56, sun: [1, .54, .185], sunK: 6.8, fog: [.215, .165, .118], density: .0026, thin: .13, exposure: 1.0, body: [.95, .88, .76], lamps: 7,
    front: [.62, .34, .13], back: [.155, .225, .34], over: [.115, .19, .32], ring: [.10, .095, .09], under: [.19, .135, .08],
    zen: [.014, .066, .250], low: [.095, .165, .260], warm: [.300, .135, .026], near: [1.0, .40, .066], band: [.170, .095, .036], ice: [.70, .43, .20], iceK: .80, dark: [.130, .115, .125], rim: [1.15, .56, .19], bankK: .36,
    away: [.66, .95, 1.30], toward: [1.75, 1.35, .85], disc: [6.5, 3.0, .75], glare: [.360, .135, .024], corona: 0, stars: 0, black: 0, twist: .40 };
  // Laid out as rows of numbers, so that mixing two hours is one loop and makes nothing new.
  const AT = {}; let WIDE = 0; for (const k in DAWN) { AT[k] = WIDE; WIDE += Array.isArray(DAWN[k]) ? DAWN[k].length : 1; }
  const row = h => { const o = new Float64Array(WIDE); for (const k in DAWN) if (Array.isArray(h[k])) o.set(h[k], AT[k]); else o[AT[k]] = h[k]; return o; };
  let ROWS = HOURS.map(row), DAWN_ROW = row(DAWN); const now = new Float64Array(WIDE);
  let dawnK = 0, joltK = 0, held = 0;                // how far the dawn has come; what is left of the last hiccup; the hour
  // Fills `now` for an hour. Once the sun is free the hour stands and the dawn goes over it, whatever the count of the eclipse
  // does meanwhile: no light and no moon ever turns back.
  function hour(night) {
    const n = held = Math.max(clamp01(night), dawnK > 0 ? held : 0); let i = 1; while (i < HOURS.length - 1 && n > HOURS[i].at) i++;
    const a = ROWS[i - 1], b = ROWS[i], t = (n - HOURS[i - 1].at) / (HOURS[i].at - HOURS[i - 1].at), k = i === HOURS.length - 1 ? ease((t - .12) / .82) : t, d = ease(dawnK);
    for (let j = 0; j < WIDE; j++) { const v = a[j] + (b[j] - a[j]) * k; now[j] = v + (DAWN_ROW[j] - v) * d; }
  }
  // The probe's five lights, as nine colours over directions (spherical harmonics, in the engine's order): SHAPE says how much
  // of each light goes into each of the nine. None of them is a point, so the finer the detail, the less is left of it (SOFT).
  const FROM = { front: [[0, .22, -.975, 1]], back: [[0, .30, .954, 1]], over: [[0, 1, 0, 1]], under: [[0, -1, 0, 1]], ring: Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), .06, Math.sin(i * Math.PI / 4), .28]) };
  const SOFT = [1, .92, .92, .92, .62, .62, .62, .62, .62], LIT = Object.keys(FROM), SHAPE = LIT.map(k => {
    const o = new Float64Array(9);
    for (let [x, y, z, w] of FROM[k]) { const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)].forEach((v, i) => { o[i] += v * SOFT[i] * w; }); }
    return o;
  });
  const LEAN = new Float64Array(27);                 // what the engine's probe is given
  // One sky light must be enough for whoever paints by numbers (the sea, smoke, cloth): so the recipe's hemisphere is all
  // that comes from straight above and from straight below, and the probe only how the light in between leans.
  function lean(hemi) {
    let top = 0;
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < 9; i++) { let v = 0; for (let k = 0; k < LIT.length; k++) v += now[AT[LIT[k]] + c] * SHAPE[k][i]; LEAN[i * 3 + c] = v; }
      const even = LEAN[c] * .886227 - LEAN[18 + c] * .247708 - LEAN[24 + c] * .429043, tilt = LEAN[3 + c] * 1.023328;
      LEAN[c] -= even / .886227; LEAN[3 + c] = 0; hemi.sky[c] = now[AT.hemi + c] * now[AT.hemiK] + even + tilt; hemi.ground[c] = now[AT.ground + c] * now[AT.hemiK] + even - tilt; top = Math.max(top, hemi.sky[c]);
    }
    for (let c = 0; c < 3; c++) { hemi.sky[c] /= top; hemi.ground[c] /= top; } hemi.intensity = top;
  }
  const out = { hemi: { sky: [0, 0, 0], ground: [0, 0, 0], intensity: 0 }, sun: { color: [0, 0, 0], intensity: 0, dir: SUN }, fog: { color: [0, 0, 0], density: 0, thin: 0 }, exposure: 1, body: [0, 0, 0], lamps: 9 };
  const three = (o, name) => { const i = AT[name]; o[0] = now[i]; o[1] = now[i + 1]; o[2] = now[i + 2]; };
  function recipe(night) {
    hour(night); const gutter = 1 - .5 * joltK;
    lean(out.hemi); out.hemi.intensity *= 1 - .2 * joltK;
    three(out.sun.color, 'sun'); out.sun.intensity = now[AT.sunK] * gutter;
    three(out.fog.color, 'fog'); out.fog.density = now[AT.density]; out.fog.thin = now[AT.thin];
    out.exposure = now[AT.exposure]; three(out.body, 'body'); out.lamps = now[AT.lamps];
    return out;
  }

  /* ================================================================ the air */
  // The haze's colour in a direction (a unit vector as a node): the fog's own, lit through toward the sun, dull away from it.
  let shared = null;
  const common = env => shared || (shared = { away: env.TSL.uniform(new env.THREE.Color(1, 1, 1)), toward: env.TSL.uniform(new env.THREE.Color(1, 1, 1)), bands: env.TSL.uniform(0), waveA: env.TSL.uniform(new env.THREE.Vector4()), waveB: env.TSL.uniform(new env.THREE.Vector4()) });
  const toSun = d => d.y.mul(SUN[1]).add(d.z.mul(SUN[2]));
  function air(env, fog, d) { const { mix, exp } = env.TSL, U = common(env); return fog.mul(mix(U.away, U.toward, exp(toSun(d).sub(.95).mul(1.9)))); }
  const airIn = (env, d) => air(env, env.TSL.reference('color', 'color', env.scene.fog), d);
  function haze(env) {
    const { TSL, scene } = env;
    return air(env, TSL.reference('color', 'color', scene.fog), TSL.normalize(TSL.positionWorld.sub(TSL.cameraPosition)));
  }
  // Shadow bands: thin wavy lines that run over pale ground in the last minute of the sickle. In life they are a hand wide
  // and hardly there; here two hands wide, so that one sees them at a walk. (Their phase is kept on the CPU, where numbers are fine enough.)
  const BANDS = [[9.1, 2.3], [-3.7, 1.1]];           // radians a metre, east and south: the lines, and what bends them
  function bands(env) {
    const { TSL } = env, { sin, positionWorld, cameraPosition, float } = TSL, U = common(env), p = positionWorld.xz.sub(cameraPosition.xz);
    const b1 = sin(p.x.mul(BANDS[1][0]).add(p.y.mul(BANDS[1][1])).mul(.31).add(U.waveB.x)).toVar(), b2 = sin(p.x.mul(BANDS[1][1]).sub(p.y.mul(BANDS[1][0])).mul(.47).add(U.waveB.y)).toVar(), at = p.x.mul(BANDS[0][0]).add(p.y.mul(BANDS[0][1])).add(U.waveA.x);
    const line = sin(at.add(b1.mul(1.9)).add(b2.mul(1.3))).mul(b1.mul(b2).mul(.6).add(.55)).add(sin(at.mul(2).add(b2.mul(2.6)).sub(b1)).mul(.35)), fade = float(1).sub(p.length().mul(1 / 45)).max(0);
    return line.mul(U.bands).mul(fade).mul(.15).add(1);
  }

  /* ================================================================ the sky */
  function sky(env) {
    const { THREE, TSL, renderer, scene, camera } = env, C = common(env);
    const { Fn, If, vec2, vec3, vec4, float, uint, mix, smoothstep, exp, log, uniform, positionLocal, pow, atan, length, fract, floor, sin, normalize, texture, max, min } = TSL;
    let quality = env.quality || 'high';
    const group = new THREE.Group(); group.name = 'helion-sky'; scene.add(group);
    const color = () => uniform(new THREE.Color()), U = { fog: TSL.reference('color', 'color', scene.fog), lip: uniform(-1e4), pixel: uniform(.0015), flow: uniform(new THREE.Vector4()), moon: uniform(new THREE.Vector2(2, 1)), bead: uniform(new THREE.Vector3()), whole: uniform(1), jolt: uniform(0), time: uniform(0) };
    const COLORS = ['zen', 'low', 'warm', 'near', 'band', 'ice', 'dark', 'rim', 'disc', 'glare'], NUMBERS = ['iceK', 'bankK', 'corona', 'stars', 'black', 'twist'];
    for (const k of COLORS) U[k] = color(); for (const k of NUMBERS) U[k] = uniform(0);
    const seen = { night: uniform(0), dawn: uniform(0), sun: color(), jolt: U.jolt };

    const make = (format, name) => { const t = new THREE.Texture(); t.name = 'helion-' + name; t.colorSpace = THREE.NoColorSpace; t.format = format; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; return t; };
    const T = { veil: make(THREE.RedFormat, 'veil'), veilLow: make(THREE.RedFormat, 'veil-low'), bank: make(THREE.RGFormat, 'bank'), bankLow: make(THREE.RGFormat, 'bank-low'), corona: make(THREE.RedFormat, 'corona') };
    T.corona.generateMipmaps = false; T.corona.minFilter = THREE.LinearFilter; T.corona.wrapT = THREE.ClampToEdgeWrapping;
    const REACH = 6.5, FLAME = .30, ROWS_IN = 440 / 512;                      // (as scripts/helion/sky.mjs laid the corona out)
    const fall = (a, b, x) => float(1).sub(smoothstep(a, b, x)), TAU = Math.PI * 2;

    const paint = full => Fn(() => {
      const d = normalize(positionLocal).toVar(), h = d.y.max(0).toVar(), cs = toSun(d).toVar();
      const q = vec2(d.x, d.y.mul(-SUN[2]).add(d.z.mul(SUN[1]))).toVar(), off = length(q).max(.0005).toVar();   // off: the sine of the angle to the sun
      const p = q.div(SUN_R).toVar(), front = smoothstep(0, .3, cs), rad = off.div(SUN_R).toVar();               // p, rad: in suns, x to the right
      const turn = atan(q.y, q.x).div(TAU).toVar(), deep = log(off.div(cs.add(1).max(.02))).toVar();              // round the sun, and into it
      // the drain: nearer the sun everything is further along in the whirl; and all of it flows inward (flow: this layer's way and turn)
      const lod = log(float((full ? 4096 : 2048) / TAU).mul(U.pixel).div(off)).mul(1.4427).max(0).toVar();
      const whirl = turn.add(deep.mul(U.twist).div(TAU)).toVar();
      const ice = texture(full ? T.veil : T.veilLow, vec2(whirl.add(U.flow.y), deep.add(U.flow.x).div(Math.PI))).level(lod).r.toVar();
      const b = texture(full ? T.bank : T.bankLow, vec2(whirl.add(U.flow.w).mul(2), deep.add(U.flow.z).div(TAU))).level(lod).toVar();   // (half as wide and twice as long: torn into rags)
      const inside = smoothstep(.9, 2.2, rad), wide = exp(cs.sub(1).mul(2.2)).toVar(), close = exp(cs.sub(1).mul(24)).toVar();
      const clear = smoothstep(.0, .22, h).toVar();                          // clouds drown in the haze low down

      // the air itself
      const c = mix(U.low, U.zen, pow(h, float(.55))).mul(wide.mul(-.75).add(1)).add(U.warm.mul(wide)).add(U.near.mul(close)).toVar();
      c.addAssign(U.band.mul(exp(h.mul(-8))).mul(sin(d.x.mul(2.1).add(d.z.mul(3.3)).add(1)).mul(.2).add(1)));
      // the ice: lit through; bright round the sun, pale elsewhere
      const lit = U.ice.mul(wide.mul(.85).add(.30)).add(U.near.mul(close).mul(1.15)).toVar(), thin = ice.mul(U.iceK).mul(inside.mul(.75).add(.25)).mul(clear.mul(.85).add(.15)).toVar();
      c.assign(mix(c, lit, thin));
      // the banks: black bellies, a burning edge on the side of the sun
      const edge = b.g.toVar(), body = b.r.mul(U.bankK).mul(clear).mul(smoothstep(1.3, 4.2, rad)).toVar();
      const bank = mix(U.dark, U.rim.mul(wide.mul(1.1).add(.05)), edge.mul(edge)).add(U.near.mul(close).mul(edge).mul(.55));
      c.assign(mix(c, bank, body));
      const through = float(1).sub(thin.mul(.55)).mul(float(1).sub(body)).toVar();   // what comes through from beyond

      if (full) {
        // long bars of cloud lying low: the same ice, seen along the ground
        const far = atan(d.x, d.z.negate()).div(Math.PI), bar = texture(T.veil, vec2(d.y.mul(1.05).add(.37), far.add(U.flow.y.mul(2)))).level(log(float(4096 * 1.05).mul(U.pixel)).mul(1.4427).max(0)).r;
        const lie = smoothstep(.34, .80, bar).mul(smoothstep(.02, .09, h)).mul(fall(.16, .46, h)).mul(.62).toVar();
        c.assign(mix(c, mix(U.dark, U.rim.mul(wide), float(.22)).add(U.near.mul(close).mul(.25)), lie)); through.mulAssign(float(1).sub(lie.mul(.8)));
      }

      If(U.stars.greaterThan(.01), () => {
        const g = d.xz.div(d.y.add(1)).mul(58).toVar(), cell = floor(g), id = uint(cell.x.add(512)).add(uint(cell.y.add(512)).mul(uint(1031))).toVar();
        const at = vec2(TSL.hash(id), TSL.hash(id.add(uint(7919)))).mul(.8).add(.1), m = TSL.hash(id.add(uint(104729))).toVar();
        const near = length(fract(g).sub(at)).div(U.pixel.mul(34)).mul(d.y.add(1)), glow = exp(near.mul(near).negate());
        c.addAssign(mix(vec3(.62, .76, 1), vec3(1, .80, .62), smoothstep(.6, 1, TSL.hash(id.add(uint(31))))).mul(glow).mul(pow(m, float(26)).mul(2.6).add(pow(m, float(7)).mul(.10))).mul(smoothstep(.05, .35, h)).mul(smoothstep(1, 3.6, rad)).mul(through.mul(through)).mul(U.stars));
      });

      // The sun, the moon that slides over it, the corona.
      If(rad.lessThan(REACH + 1).and(front.greaterThan(.5)), () => {
        const px = U.pixel.div(SUN_R), moon = fall(px.mul(-1).add(MOON - .004), px.add(MOON + .004), length(p.sub(U.moon))).toVar(), disc = fall(px.mul(-1).add(.995), px.add(1.005), rad).toVar();
        // its face: darker and redder toward the limb, clouds before it
        const face = U.disc.mul(mix(vec3(.62, .36, .20), vec3(1), TSL.sqrt(float(1).sub(rad.mul(rad)).max(0))));
        c.assign(mix(c, face.mul(through.mul(.72).add(.28)), disc.mul(float(1).sub(moon.mul(U.whole)))));
        const crown = float(0).toVar(), flame = float(0).toVar();
        If(U.corona.greaterThan(.004), () => {
          const x = turn.add(sin(U.time.add(rad.mul(.9))).mul(.0012)), t = TSL.sqrt(rad.sub(1).max(0).div(REACH)), w = texture(T.corona, vec2(x, t.min(1).mul(ROWS_IN - .003).add(.001))).level(0).r;
          crown.assign(w.mul(w).mul(w).mul(1.3).mul(fall(.96, 1, t)));
          const up = rad.sub(MOON - .008).div(FLAME); flame.assign(texture(T.corona, vec2(turn, up.clamp(0, 1).mul(.128).add(ROWS_IN + .005))).level(0).r.pow(.55).mul(1.15).mul(TSL.step(0, up)).mul(fall(.9, 1, up)));
        });
        // The moon: in the bite it is a dark ball before the glow; beside the sun it is lost in the light, as it is in life.
        const veiled = max(exp(rad.sub(1).max(0).mul(-9)), smoothstep(.85, 1, U.black));
        c.assign(mix(c, mix(U.dark.mul(.6), vec3(.0010, .0010, .0014), smoothstep(.85, 1, U.black)), moon.mul(U.black).mul(veiled)));
        const bare = float(1).sub(moon).mul(U.corona);
        c.addAssign(vec3(.90, .96, 1).mul(crown).mul(1.15).mul(bare).mul(through.mul(.65).add(.35)).mul(U.jolt.mul(.9).add(1)));
        c.assign(mix(c, vec3(1.55, .055, .17).mul(U.jolt.mul(1.5).add(1)), flame.clamp(0, 1).mul(bare).mul(.96)));
        // the last bead of sun, and the first: one point on the rim, and what it does to the lens
        const o = length(p.sub(U.bead.xy)), burst = exp(o.mul(o).mul(-26)).mul(26).add(exp(o.mul(-3.2)).mul(2.6)).add(exp(o.mul(-.95)).mul(.26));
        c.addAssign(vec3(1, .86, .66).mul(burst).mul(U.bead.z).mul(float(1).sub(moon.mul(.8))));
      });
      // Into the haze: the sky's foot is the colour distant things have there.
      return vec4(mix(c, air(env, U.fog, d), exp(d.y.max(0).mul(-30)).mul(.96)), 1);
    })();
    const mats = {}; for (const [k, full] of [['full', true], ['low', false]]) { const m = mats[k] = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.name = 'helion-sky-' + k; m.colorNode = paint(full); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mats[quality === 'low' ? 'low' : 'full']); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'helion-sky'; group.add(dome);

    /* ---------- the glare ---------- */
    const WIDE_ANGLE = .62, spill = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); spill.name = 'helion-glare';
    spill.blending = THREE.CustomBlending; spill.blendSrc = THREE.OneFactor; spill.blendDst = THREE.OneFactor; spill.blendEquation = THREE.AddEquation;
    spill.colorNode = Fn(() => {
      const at = positionLocal.xy.toVar(), r = length(at).mul(Math.tan(WIDE_ANGLE) / SUN_R).toVar(), end = fall(.55, 1, length(at));
      const halo = exp(r.mul(-.62)).mul(1.15).add(exp(r.mul(r).mul(-.42)).mul(1.1)).toVar();
      // where the moon stands before the sun there is less of it, and at totality none over the black
      const less = float(1).sub(fall(MOON * .7, MOON * 1.25, length(at.mul(Math.tan(WIDE_ANGLE) / SUN_R).sub(U.moon))).mul(U.black).mul(.92).mul(max(exp(r.sub(1).max(0).mul(-5)), smoothstep(.85, 1, U.black))));
      // (the light that spills lies before the water too, but no moon stands there: under the wave's lip nothing is cut out of it)
      const over = smoothstep(-7, 7, TSL.positionWorld.y.sub(U.lip));
      return vec4(U.glare.mul(halo).mul(end).mul(mix(float(1), less, over)), 1);
    })();
    const glare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), spill); glare.frustumCulled = false; glare.renderOrder = 910; glare.name = 'helion-glare';
    { const x = new THREE.Vector3(1, 0, 0), z = new THREE.Vector3(-SUN[0], -SUN[1], -SUN[2]), y = z.clone().cross(x).normalize(); glare.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    group.add(glare);

    /* ---------- the light without a place ---------- */
    const probe = new THREE.LightProbe(); probe.name = 'helion-probe'; group.add(probe);
    const lightProbe = gain => { for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(LEAN[i * 3] * gain, LEAN[i * 3 + 1] * gain, LEAN[i * 3 + 2] * gain); };

    /* ---------- pictures ---------- */
    let gone = false; const wanted = new Map();      // each is fetched once, when a quality first needs it
    const image = (t, name) => { if (!wanted.has(name)) wanted.set(name, (async () => {
      const url = stamped(new URL('../textures/helion/' + name + '.webp', SCRIPT || location.href).href), r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      const bitmap = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (gone) { bitmap.close(); return; } t.image = bitmap; t.needsUpdate = true;
    })()); return wanted.get(name); };
    const pictures = q => Promise.all([image(T.corona, 'sky_corona/corona-2048'), ...(q === 'low' ? [image(T.veilLow, 'sky_drain/veil-2048'), image(T.bankLow, 'sky_drain/bank-1024')] : [image(T.veil, 'sky_drain/veil-4096'), image(T.bank, 'sky_drain/bank-2048')])]).catch(e => console.warn('[The Hollow] the sky of Helion has no clouds:', e.message));

    // The scene's own fog, in the air's colours. A game that has a fog node of its own sets this one while Helion is played.
    const fogNode = TSL.fog(haze(env), TSL.densityFogFactor(TSL.reference('density', 'float', scene.fog))); if (!scene.fogNode) scene.fogNode = fogNode;

    let clock = 0, high = 0, low = 0, lipX = 1e9, lipY = 0; const size = new THREE.Vector2(), wrapTo = (a, n) => a - Math.floor(a / n) * n;
    const set = (u, name) => { const o = AT[name]; u.value.setRGB(now[o], now[o + 1], now[o + 2]); };
    return {
      group, dome, glare, probe, air: fogNode, seen, textures: T, recipe, get sun() { return SUN; }, get stats() { return { draws: 2 }; },
      get dawn() { return dawnK; }, set dawn(k) { dawnK = clamp01(+k || 0); },
      hiccup(strength = 1) { joltK = Math.max(joltK, clamp01(strength)); high += .10 * clamp01(strength); low += .16 * clamp01(strength); },
      reset(seconds = 0) { clock = seconds; high = seconds * .0042; low = seconds * .0075; joltK = 0; },   // where the wind stands
      load: () => pictures(quality),
      use() {},
      setQuality(q) { if (q === quality) return; quality = q; pictures(q); dome.material = mats[q === 'low' ? 'low' : 'full']; },
      // Where the sun stands on the screen, for a flare: -1..1 across and up, z 1 in front of the lens and 0 behind it.
      sunScreen(cam, to) { to.set(SUN[0], SUN[1], SUN[2]).transformDirection(cam.matrixWorldInverse); const ahead = to.z < -.02; if (ahead) to.multiplyScalar(100).applyMatrix4(cam.projectionMatrix); to.z = ahead ? 1 : 0; return to; },
      update(eye, dt, night) {
        clock += dt; joltK = joltK > .001 ? joltK * Math.exp(-dt * 2.4) : 0;
        const r = recipe(night), n = held;
        dome.position.copy(eye); dome.scale.setScalar(camera.far * .92);
        for (const k of COLORS) set(U[k], k); for (const k of NUMBERS) U[k].value = now[AT[k]];
        set(C.away, 'away'); set(C.toward, 'toward');
        const dark = ease((n - .955) / .035) * (1 - ease(dawnK / .12));
        // the moon: its bite at 0, before all of the sun from .985; at dawn on and away, to the left
        const o = BITE * (1 - clamp01(n / .985)), way = lerp(o, -2.35, Math.pow(ease(dawnK), .9)); U.moon.value.set(way * COME.x, way * COME.y); U.whole.value = 1 - ease((dawnK - .70) / .22);
        U.corona.value *= lerp(.25, 1, dark); if (dawnK > 0) U.black.value = U.whole.value;   // (the black disc slides off whole, then the light takes it)
        U.jolt.value = joltK; U.time.value = wrapTo(clock * .21, TAU);
        const last = ease((n - .90) / .05) * (1 - ease((n - .972) / .018)) * (dawnK > 0 ? 0 : 1), first = ease(dawnK / .03) * (1 - ease((dawnK - .16) / .34)), side = first > 0 ? 1 : -1;
        U.bead.value.set(side * COME.x * 1.0, side * COME.y * 1.0, Math.max(last, first * 1.25));
        // The wind goes into the sun and round it, faster the darker it is; the banks lower down go faster. Whole turns are taken off
        // here, where numbers are fine enough.
        const pace = dt * (1 + n * .8); high = wrapTo(high + pace * .0042, Math.PI); low = wrapTo(low + pace * .0075, TAU);
        U.flow.value.set(high, wrapTo(clock * .00030, 1), low, wrapTo(.21 + clock * .00052, 1));
        const flick = 1 + joltK * 1.4 * Math.abs(Math.sin(clock * 31)); U.glare.value.multiplyScalar(flick);
        // the glare hangs just before the wave's lip; far from it, or where there is none, far out
        const off = Math.min(camera.far * .80, Math.max(40, (eye.z - LIP) / -SUN[2] * .93)); glare.position.set(eye.x + SUN[0] * off, eye.y + SUN[1] * off, eye.z + SUN[2] * off); glare.scale.setScalar(off * Math.tan(WIDE_ANGLE));
        // (how high the lip is where the glare hangs: seen from here, not as it stands)
        if (P.crest && Math.abs(eye.x - lipX) > 6) { lipX = eye.x; const s = Math.abs(eye.x) > P.SEA.halfX - P.SEA.corner ? 0 : (eye.x + P.SEA.length) % P.SEA.length; lipY = (P.crest(s).y + P.crest((s + 24) % P.SEA.length).y + P.crest((s - 24 + P.SEA.length) % P.SEA.length).y) / 3; }
        U.lip.value = eye.z > LIP ? eye.y + (lipY - eye.y) * off * -SUN[2] / Math.max(1, eye.z - LIP) : -1e4;
        lightProbe(1 - .2 * joltK);
        // shadow bands: strongest while the sickle is a thread, and for a breath after the sun is free
        const b = Math.max(ease((n - .70) / .16) * (1 - ease((n - .965) / .02)) * (dawnK > 0 ? 0 : 1), ease(dawnK / .1) * (1 - ease((dawnK - .2) / .3))); C.bands.value = b;
        if (b > 0) { const go2 = clock * 7.5; C.waveA.value.x = wrapTo(eye.x * BANDS[0][0] + eye.z * BANDS[0][1] - go2, TAU); C.waveB.value.x = wrapTo((eye.x * BANDS[1][0] + eye.z * BANDS[1][1]) * .31 + clock * .9, TAU); C.waveB.value.y = wrapTo((eye.x * BANDS[1][1] - eye.z * BANDS[1][0]) * .17 - clock * .6, TAU); }
        seen.night.value = n; seen.dawn.value = dawnK; seen.sun.value.setRGB(r.sun.color[0], r.sun.color[1], r.sun.color[2]).multiplyScalar(r.sun.intensity);
        if (env.plain) { if (env.plain.thin) env.plain.thin.value = r.fog.thin; if (env.plain.lamps && env.plain.lamps.gain) env.plain.lamps.gain.value = r.lamps; }
        renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
      },
      // Left for good: pictures, shapes and shaders go. (What all skies share, the hour and the air, begins anew.)
      free() {
        gone = true; if (group.parent) group.parent.remove(group); if (scene.fogNode === fogNode) scene.fogNode = null;
        for (const k in T) { if (T[k].image && T[k].image.close) T[k].image.close(); T[k].dispose(); } dome.geometry.dispose(); glare.geometry.dispose(); spill.dispose(); for (const k in mats) mats[k].dispose(); shared = null; dawnK = joltK = held = 0;
      }
    };
  }
  P.sky = sky; P.skyRecipe = recipe; P.haze = haze; P.air = airIn; P.bands = bands; P.SKY_HOURS = { HOURS, DAWN, tune() { ROWS = HOURS.map(row); DAWN_ROW = row(DAWN); }, at(night, dawn = 0) { const was = dawnK, o = {}; dawnK = dawn; hour(night); dawnK = was; for (const k in DAWN) o[k] = Array.isArray(DAWN[k]) ? [now[AT[k]], now[AT[k] + 1], now[AT[k] + 2]] : now[AT[k]]; return o; } };
  return P;
});
