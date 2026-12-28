// The Folded Town: what hangs over it, the light under that, and the air between.
//
// The town was folded shut, so there is no sky: seven hundred metres up hangs its far side, upside down, roofs and yards
// and wet streets, and its street lamps are the stars. Its long streets are those of the town below come over at the Fold
// (one every 128 m, the main roads and the railway where they are below). It is a vault: over the middle a plane that
// slides as one walks, at the edge it comes down steeply and meets the Fold. There is one hole in it, over the market, and
// through that the moon looks in, the only light the town does not make itself.
//
//   - One dome that follows the eye, drawn after everything solid and behind all of it, so only the sky one sees is paid
//     for. The town in it is two pictures (what the night shows of the roofs, what its lamps light) that
//     scripts/town/sky.mjs painted, laid into one of two channels; each lamp is worked out here, for every pixel from a
//     small list, and stays a sharp point at any distance. Torn cloud slides below it and hides about half: where it is
//     thick nothing behind it is read or reckoned. The pictures repeat every two kilometres; that nobody sees it is the
//     plan's doing (plan(), below): which districts are dark, where the river runs, which roads are the bright ones.
//     What a pixel costs, open sky / thick cloud: high 8 reads / 3, medium 5 / 3, low 4 / 2.
//   - The Fold beyond the drawn range, as silhouettes (P.horizon): one draw.
//   - recipe(): how the game's lights, fog and exposure stand. Data only; the game applies it. It is always night here, so
//     the hour it is given means nothing; what counts is under, blackout and gap.
//
// P.sky(env) -> { group, load(), use(world), update(eye, dt), setQuality(q), recipe(), free(), stats, horizon,
//     under      0..1: in the tunnels (set by itself from where the eye is; a number set by hand holds until null is set)
//     blackout   0..1: the roll is called: the lamps overhead go out in a wave that comes from the north over one's head,
//                three seconds from edge to edge; back to 0 brings them back the same way. dark: how far it has come
//     gap        0..1: the hole widens for the helicopter (three seconds)
//     hole(to)   where the hole is now (a Vector3 in the world), for whatever flies through it
//     seen(dir)  a node: what a puddle shows of all this in a direction (a unit vector as a node), for one picture read
//     moon }     the way to the moon, a unit vector (recipe().sun.dir)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  // The moon stands in the north-north-west: whoever looks up the High Street from the bus has it over the market. Low
  // enough that walls catch it, high enough that a street of houses does not lie in their shadow.
  const UP = 50 * Math.PI / 180, AZ = 24 * Math.PI / 180;
  const MOON = Object.freeze([-Math.sin(AZ) * Math.cos(UP), Math.sin(UP), -Math.cos(AZ) * Math.cos(UP)]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ACROSS = cross(MOON, [0, 1, 0]).map(v => v / Math.cos(UP)), UPWARD = cross(ACROSS, MOON);   // right and up on its face, as one sees it
  const SEAS = [[-.55, .10, .27, .8], [-.44, -.14, .17, .55], [-.27, .47, .25, 1], [.22, .43, .17, .95], [.38, .13, .21, 1], [.72, .28, .08, .9], [.58, -.13, .15, .8], [-.12, -.38, .20, .75], [-.48, -.42, .11, .85]];   // the moon's dark plains: where on its face, how wide, how dark
  const HIGH = 700, WIDE = 5040, TILE = 2048, HOLE = 118, GAP = 150, LAND = 8192, CLOUD = [2300, 610], WIND = 1900;   // the vault's height and half its width; the picture's size; the hole's radius, and how much it can grow

  /* ---------------------------------------------------------------- the light */
  // Linear colours. Nobody carries a torch here, so nothing near may sink into black. The town overhead is a light of its own,
  // thousands of lamps wide: dim and nearly without colour by the time it is down here (sky). From the horizon, where the haze
  // is thick, comes a colder one, and that is what walls and ceilings have of it (ground). The moon models what the lamps do
  // not reach. (That the eye gets used to a dark place besides is the doing of city.js: PUPIL.)
  const TOWN = { sky: [.31, .46, .49], ground: [.21, .34, .38], hemi: 4.7, sun: [.49, .76, .99], sunI: 3.8, fog: [.027, .041, .044], thin: .25, exposure: 1.4, body: [.30, .38, .40] };
  const OUT_ = { sky: [.26, .43, .52], ground: [.18, .31, .38], hemi: 3.4, sun: [.49, .76, .99], sunI: 3.7, fog: [.019, .034, .041], thin: .25, exposure: 1.4, body: [.26, .36, .42] };   // when every street lamp is out
  const DEEP = { sky: [.27, .38, .30], ground: [.25, .34, .27], hemi: 4.7, sun: [.60, .80, 1], sunI: 0, fog: [.021, .034, .026], thin: 1, exposure: 1.4, body: [.30, .38, .30] };       // in the tunnels
  const FADE = { high: .0056, medium: .0068, low: .0092 }, SHORT = .033;                      // how thick the fog is: things are gone in it a little before they are no longer drawn
  const BARE = .62;                                                                           // how strong the moon is where nothing throws a shadow (low): it would reach behind every wall there
  const now = { under: 0, dark: 0, gap: 0, quality: 'high' };
  const out = { hemi: { sky: [0, 0, 0], ground: [0, 0, 0], intensity: 0 }, sun: { color: [0, 0, 0], intensity: 0, dir: MOON }, fog: { color: [0, 0, 0], density: 0, thin: 0 }, exposure: 1, body: [0, 0, 0] };   // (body: light the living and the dead are given besides)
  const three = (o, k) => { for (let i = 0; i < 3; i++) o[i] = 0; return k; };
  function add(r, k) {
    if (k <= 0) return;
    for (let i = 0; i < 3; i++) { out.hemi.sky[i] += r.sky[i] * k; out.hemi.ground[i] += r.ground[i] * k; out.sun.color[i] += r.sun[i] * k; out.fog.color[i] += r.fog[i] * k; out.body[i] += r.body[i] * k; }
    out.hemi.intensity += r.hemi * k; out.sun.intensity += r.sunI * k; out.fog.thin += r.thin * k; out.exposure += r.exposure * k;
  }
  function recipe() {
    const u = now.under, d = ease(now.dark) * (1 - u);
    three(out.hemi.sky); three(out.hemi.ground); three(out.sun.color); three(out.fog.color); three(out.body); out.hemi.intensity = out.sun.intensity = out.fog.thin = out.exposure = 0;
    add(TOWN, 1 - u - d); add(OUT_, d); add(DEEP, u);
    out.sun.intensity *= (1 + .35 * now.gap * (1 - u)) * (now.quality === 'low' ? BARE : 1); out.fog.density = lerp(FADE[now.quality] || FADE.high, SHORT, u);
    return out;
  }

  /* ---------------------------------------------------------------- how the town up there differs from place to place */
  // One small picture for all of it, a texel to 32 m: r how many of its lamps burn (whole quarters are dark, cut off along
  // streets, as when a substation goes), g the river, b the roads that are brighter than the rest, a how much light stands in the
  // air over a place. Black water a quarter of a kilometre wide comes down from the north-west and crosses the High Street;
  // only the main roads go over it.
  const SQUARES = 256;
  function plan() {
    const n = SQUARES, m = LAND / n, on = new Float32Array(n * n).fill(1), o = new Uint8Array(n * n * 4), at = v => ((Math.round(v / m) % n) + n) % n; let seed = 11; const r = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const quarter = (x0, z0, x1, z1, v) => { for (let z = z0 * 128; z < z1 * 128; z += m) for (let x = x0 * 128; x < x1 * 128; x += m) on[at(z) * n + at(x)] = v; };
    for (let i = 0; i < 46; i++) { const x = Math.floor(r() * 64) - 32, z = Math.floor(r() * 64) - 32, w = 2 + Math.floor(r() * 6), d = 2 + Math.floor(r() * 5); quarter(x, z, x + w, z + d, i < 13 ? 1.5 : r() < .6 ? .02 : .14); }
    // (what lies over the first streets is chosen: dark on the left behind the river, a bright quarter beyond, a black hole at the zenith's right)
    for (const q of [[-12, -13, -1, -9, .02], [1, -10, 8, -6, .05], [-7, -8, -1, -4, 1.35], [1, -22, 11, -15, 1.5], [-10, -24, -2, -17, .1], [2, -4, 7, 1, .03], [-9, 0, -3, 6, .04], [1, 3, 8, 9, 1.3], [-8, 8, 2, 13, .03]]) quarter(...q);
    const wave = x => -1480 + 760 * Math.sin(x / LAND * Math.PI * 2) + 210 * Math.sin(x / LAND * Math.PI * 6 + .9) + 90 * Math.sin(x / LAND * Math.PI * 14), near = (a, b) => Math.abs(a - b - LAND * Math.round((a - b) / LAND));
    const light = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i < n / 2 ? i : i - n) * m, z = (j < n / 2 ? j : j - n) * m, k = j * n + i, slope = (wave(x + 40) - wave(x - 40)) / 80, off = near(z, wave(x)) / Math.hypot(1, slope);
      const main = Math.min(near(x, 0), near(z, 0), near(x, -2048), near(z, 1792)), other = Math.min(Math.abs(x - 1024 * Math.round(x / 1024)), Math.abs(z - 1024 * Math.round(z / 1024))), road = main < 24 ? 1 : other < 24 ? .4 : 0;
      const river = road ? 0 : clamp01((150 - off) / 40), lamps = clamp01(Math.max(on[k] / 1.5, road * .75)) * (1 - river); light[k] = lamps * (1 + road);
      o[k * 4] = lamps * 255; o[k * 4 + 1] = river * 255; o[k * 4 + 2] = road * 255;
    }
    let a = light; for (let pass = 0; pass < 2; pass++) for (const step of [1, n]) { const b = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (let q = -4; q <= 4; q++) v += step === 1 ? a[j * n + ((i + q + n) % n)] : a[((j + q + n) % n) * n + i]; b[j * n + i] = v / 9; } a = b; }
    for (let k = 0; k < n * n; k++) o[k * 4 + 3] = Math.min(255, a[k] * 255);
    return o;
  }

  const LAMPS_W = 128, LAMPS_H = 240;                 // squares of 16, 32, 64 and 128 m, one size below the other
  // Four squares in a texel: rgba (four bytes a square) -> out (four whole numbers a texel). Each size of square repeats in itself.
  function lampsByFour(rgba, out) {
    for (let top = 0, many = LAMPS_W; top < LAMPS_H; top += many, many >>= 1) for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) for (let k = 0; k < 4; k++) {
      const q = ((top + (j + (k >> 1)) % many) * LAMPS_W + (i + (k & 1)) % many) * 4, g = rgba[q + 1]; out[((top + j) * LAMPS_W + i) * 4 + k] = g ? (rgba[q] | rgba[q + 2] << 8 | Math.max(1, Math.round((g / 255) ** 1.6 * 4095)) << 16) >>> 0 : 0;
    }
    return out;
  }

  /* ---------------------------------------------------------------- what hangs there */
  function sky(env) {
    const { THREE, TSL, renderer, scene, camera } = env;
    const { Fn, If, vec2, vec3, vec4, float, int, uint, ivec2, mix, smoothstep, exp, dot, uniform, positionLocal, length, fract, floor, sin, normalize, texture, textureLoad, max, min, sqrt, step, abs, select } = TSL;
    now.quality = env.quality || 'high'; now.under = now.dark = now.gap = 0;
    const group = new THREE.Group(); group.name = 'town-sky'; scene.add(group);
    const U = {
      fog: TSL.reference('color', 'color', scene.fog), eye: uniform(new THREE.Vector3()), at: uniform(new THREE.Vector2()), land: uniform(new THREE.Vector2()), hole: uniform(new THREE.Vector3(0, 0, HOLE)), near: uniform(1), under: uniform(0),
      front: uniform(-1e4), wave: uniform(0), burn: uniform(1), from: uniform(new THREE.Vector3()), past: uniform(new THREE.Vector2()), low: uniform(new THREE.Vector2()), high: uniform(new THREE.Vector2()), time: uniform(0), pixel: uniform(.0015)
    };
    const make = name => { const t = new THREE.Texture(); t.name = name; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.format = name === 'town-cloud' ? THREE.RedFormat : THREE.RGFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; };
    const townTex = make('town-overhead'), cloudTex = make('town-cloud');
    // The lamps, as whole numbers: a texel holds the four squares from its own on (its own, east, south, south-east), so that a pixel
    // which looks for its lamps in the four round it reads once. Of each lamp: bits 0..7 where it hangs, 8..15 what it is, 16..27 how bright.
    const lampTex = new THREE.DataTexture(new Uint32Array(LAMPS_W * LAMPS_H * 4), LAMPS_W, LAMPS_H, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); lampTex.name = 'town-lamps'; lampTex.colorSpace = THREE.NoColorSpace; lampTex.needsUpdate = true;
    const planTex = new THREE.DataTexture(plan(), SQUARES, SQUARES, THREE.RGBAFormat); planTex.name = 'town-plan'; planTex.wrapS = planTex.wrapT = THREE.RepeatWrapping; planTex.minFilter = planTex.magFilter = THREE.LinearFilter; planTex.colorSpace = THREE.NoColorSpace; planTex.needsUpdate = true;
    const M = vec3(...MOON), SODIUM = vec3(1, .50, .13), WARM = vec3(1, .66, .32);

    // How far off the vault is in a direction: two half pipes, elliptical, one across the other, whichever is nearer.
    // What only the eye's place decides is reckoned once a picture: from, past. (far(), below, is the same for one direction on the processor)
    const vault = d => {
      const q = d.mul(d).toVar(), A = q.xz.div(WIDE * WIDE).add(q.y.div(HIGH * HIGH)).toVar(), b = U.from.xz.mul(d.xz).add(U.from.y.mul(d.y)).toVar(), t = sqrt(max(b.mul(b).sub(A.mul(U.past)), 0)).sub(b).div(A).toVar();
      return min(t.x, t.y);
    };
    // two: cloud torn finely, for a second read; four: each pixel asks the four squares round it for their lamps (else its own only).
    const paint = (two, four) => Fn(() => {
      const d = normalize(positionLocal).toVar(), v = vec3(d.x, max(d.y, .004), d.z).toVar();
      const t = vault(v).toVar(), flat = v.xz.mul(t).toVar(), y = U.eye.y.add(v.y.mul(t)).toVar();                         // flat: metres east and south of the eye
      // where the vault comes down it is a street that climbs: metres along it, not metres across the land
      const world = U.eye.xz.add(flat), east = step(abs(world.y), abs(world.x)).toVar(), run = mix(world.y, world.x, east), drop = float(HIGH).sub(y).mul(.75).mul(TSL.sign(run));
      const p = flat.add(vec2(drop.mul(east), drop.mul(float(1).sub(east)))).toVar(), uv = U.at.add(p).div(TILE).toVar(), dx = TSL.dFdx(uv).toVar(), dy = TSL.dFdy(uv).toVar();
      const ang = max(dot(v, M).oneMinus(), 0).mul(2).sqrt().toVar();                                                        // from the moon, radians
      const quarter = texture(planTex, U.land.add(p).div(LAND)).toVar();

      // where two sides of the fold meet, the streets of the one do not go on in those of the other: a bank of cloud lies in the crease
      const seam = float(0).toVar(); If(y.lessThan(HIGH - 30), () => { seam.assign(float(1).sub(smoothstep(0, 480, abs(abs(world.x).sub(abs(world.y))))).mul(smoothstep(30, 240, float(HIGH).sub(y)))); });

      /* the lamps' wave: whoever lies north of the front is out. Streets fall in one after the other, not in one line. (Nearly always there is none) */
      const burns = U.burn.toVar();
      If(U.wave.greaterThan(.5), () => { const cell64 = floor(U.at.add(p).div(64)), jit = fract(sin(dot(cell64.mod(32), vec2(12.99, 78.23))).mul(437.58)).sub(.5).mul(220); burns.assign(smoothstep(-20, 20, p.y.add(jit).sub(U.front))); });
      const shine = SODIUM.add(vec3(0, .06, .05)).mul(quarter.a.mul(quarter.a).mul(.028).add(quarter.a.mul(.006)).mul(burns.mul(.9).add(.1)).mul(float(1).sub(seam.mul(.85)))).toVar();
      const clear = exp(t.div(-2300)).toVar(), mist = exp(v.y.mul(-15)).toVar(), glare = exp(ang.mul(-5)).toVar();              // how much of it the air lets through; how much of the low haze one looks into

      /* torn cloud, lit by whatever quarter hangs over it, pale where the moon is behind it. The hole's draught keeps a gap in it */
      const q0 = v.xz.mul(float(330).div(v.y.add(.06))).toVar(), wool = texture(cloudTex, q0.div(CLOUD[0]).add(U.low)).r.toVar();
      if (two) wool.assign(wool.mul(.68).add(texture(cloudTex, q0.div(CLOUD[1]).add(U.high)).r.mul(.32)));
      wool.addAssign(seam.mul(.46)); const cover = smoothstep(.42, .64, wool.sub(exp(ang.mul(ang).mul(-9)).mul(.30))).mul(smoothstep(.03, .15, v.y)).toVar(), thick = smoothstep(.52, .92, wool).toVar(), lining = cover.mul(float(1).sub(cover)).mul(4);
      const c = U.fog.mul(vec3(.86, 1, 1.10)).mul(thick.mul(-.66).add(1.20)).add(shine.mul(thick.mul(-.6).add(.85))).add(vec3(.62, .82, 1).mul(glare).mul(lining.mul(.18).add(thick.mul(-.05).add(.07)))).toVar();

      If(cover.lessThan(.985), () => {
        const slope = run.mul(-HIGH * HIGH / WIDE / WIDE).div(max(y, 25)).toVar(), short = float(1).div(abs(slope).mul(.75).add(1)).toVar();                  // how steeply it comes down here, and metres of land to a metre of street
        const square = abs(v.y.sub(slope.mul(mix(v.z, v.x, east)))).div(sqrt(slope.mul(slope).add(1)));                                                         // how squarely one looks at it
        const read = texture(townTex, uv).grad(dx, dy).toVar(), roof = read.r.toVar(), pool = read.g.toVar(), dry = float(1).sub(quarter.g).toVar(), alive = quarter.r.mul(1.5).mul(quarter.b.mul(1.3).add(1)).mul(dry).toVar();
        const town = vec3(.066, .110, .130).mul(roof.mul(roof)).mul(exp(ang.mul(-3.5)).mul(1.1).add(1)).mul(quarter.a.mul(.45).add(.62)).toVar();
        town.assign(mix(town, vec3(.0045, .0105, .0150).mul(glare.mul(9).add(1)), quarter.g));                                 // the river: black, and the moon in it
        town.addAssign(SODIUM.mul(pool.mul(pool)).mul(burns).mul(alive).mul(1.25));

        /* every lamp a point, of the picture whose squares are some pixels wide here. In a dark quarter nobody looks for any */
        If(alive.greaterThan(.05), () => {
          const size0 = float(16).mul(square).div(t.mul(U.pixel)), lod = TSL.log2(float(four ? 3.1 : 4.2).div(size0)).clamp(0, 2.999).toVar(), level = floor(lod).toVar(), rest = lod.sub(level).toVar();
          const wide = TSL.exp2(level).mul(16).toVar(), many = int(float(128).div(TSL.exp2(level))).toVar(), top = int(float(256).sub(float(256).div(TSL.exp2(level)))).toVar();
          const g = U.at.add(p).div(wide).sub(four ? .5 : 0).toVar(), base = floor(g).toVar(), core = max(U.pixel.mul(.85), float(.55).div(t)).toVar(), sum = vec3(0).toVar();
          const own4 = ivec2(int(base.x), int(base.y)).bitAnd(many.sub(1)), four4 = textureLoad(lampTex, own4.add(ivec2(0, top))).toVar(), slant = mix(vec2(1, short), vec2(short, 1), east).toVar();
          for (const [i, j, k] of four ? [[0, 0, 'x'], [1, 0, 'y'], [0, 1, 'z'], [1, 1, 'w']] : [[0, 0, 'x']]) {
            const s = four4[k], c1 = base.add(vec2(i, j));
            const lamp = () => {
              // (asked alone, a square keeps its lamp near its middle, so that no light is cut at its border)
              const o = vec2(float(s.shiftRight(uint(4)).bitAnd(uint(15))), float(s.bitAnd(uint(15)))).add(.5).div(16), off = c1.add(four ? o : o.mul(.44).add(.28)).sub(four ? g.add(.5) : g).mul(wide).toVar();        // metres from here to the lamp, on the vault
              const near = dot(off, off).toVar(), what = float(s.shiftRight(uint(8)).bitAnd(uint(255))).toVar(), bright = float(s.shiftRight(uint(16))).mul((255 / 190) ** 1.6 / 4095);
              // (as far as it is across the lens: a lamp is round from wherever one sees it. Never past its square's edge)
              If(near.lessThan(wide.mul(wide).mul(.25)), () => {
                const own = what.mod(64).toVar(), pane = step(128, what), keep = step(64, what.mod(128));
                const qh = off.mul(slant).toVar(), q = vec3(qh.x, slope.mul(mix(qh.y, qh.x, east)), qh.y).toVar(), along = dot(q, v), a2 = dot(q, q).sub(along.mul(along)).div(t.mul(t)).div(core.mul(core)).toVar();
                const shape = four ? exp(a2.mul(-.9)).add(exp(a2.mul(-.09)).mul(.10)) : exp(a2.mul(-.8)).mul(1.06), edge = float(1).sub(near.div(wide.mul(wide).mul(.25)));
                const lit = U.burn.toVar(); If(U.wave.greaterThan(.5), () => { lit.assign(smoothstep(-6, 6, p.y.add(off.y).add(own.sub(32).mul(5)).sub(U.front))); });
                const beat = sin(U.time.mul(own.mul(.21).add(3)).add(own)).mul(select(own.greaterThan(60), float(.5), float(.10))).add(.90);
                // (in a quarter half dark it is every third lamp that burns, not all of them a third as bright)
                const burn = smoothstep(-.15, .15, alive.sub(fract(own.mul(.381)))).mul(alive.max(.8));
                sum.addAssign(mix(SODIUM.mul(lit), WARM.mul(.42), pane).mul(bright.mul(shape).mul(edge).mul(beat).mul(burn).mul(mix(float(1).sub(rest), 1, keep))));
              });
            };
            If(s.greaterThan(uint(0)), lamp);
          }
          town.addAssign(sum.mul(TSL.pow(float(HIGH).div(t), .8)).mul(3.8).div(clear.sqrt()));
        });

        /* the hole, the thickness of the ground it is torn through, and the night beyond */
        const h = flat.sub(U.hole.xy).toVar(), r = length(h).toVar(), inside = float(0).toVar();
        If(r.lessThan(U.hole.z.add(U.near.mul(70))), () => {
          const turn = TSL.atan(h.y, h.x).toVar(), torn = sin(turn.mul(3).add(1)).mul(4).add(sin(turn.mul(7).add(sin(turn.mul(4)).mul(1.4))).mul(4)).add(sin(turn.mul(19).add(sin(turn.mul(11)).mul(2))).mul(2.2)).add(roof.sub(.5).mul(20)).mul(U.near).toVar(), rim = U.hole.z.add(torn).toVar();
          const r2 = length(flat.mul(1 + 34 / HIGH).sub(U.hole.xy)).sub(U.hole.z).sub(torn.mul(.7)).div(U.near).toVar(), crust = smoothstep(-1, 1.5, r2).toVar(), lip = r.sub(rim).div(U.near).toVar(); inside.assign(smoothstep(1, -1, lip));
          const veil = texture(cloudTex, h.div(U.near.mul(760)).add(U.low).add(vec2(.37, .11))).level(1).r.toVar(), scrap = veil.mul(veil).toVar();         // thin cloud out there
          const disc = smoothstep(.0292, .0276, ang).toVar();
          const space = vec3(.0050, .0105, .0190).add(vec3(.42, .68, 1).mul(exp(ang.mul(-15)).mul(.34).mul(scrap.mul(1.7).add(.10)).add(scrap.mul(.020)))).toVar();
          If(disc.greaterThan(.001), () => {                         // the moon's own face: its seas, their shores uneven, a little darker toward the limb
            const on = vec2(dot(v, vec3(...ACROSS)), dot(v, vec3(...UPWARD))).div(.0284).toVar(), grain = texture(cloudTex, on.mul(.16).add(vec2(.62, .30))).level(1).r.toVar(), fine = texture(cloudTex, on.mul(.5).add(vec2(.1, .7))).level(1).r.toVar(); let seas = float(0);
            for (const [x, y, w, k] of SEAS) { const e = on.sub(vec2(x, y)); seas = seas.add(exp(dot(e, e).div(-w * w)).mul(k)); }
            const lit = float(1).sub(smoothstep(.12, .95, seas.mul(grain.mul(.5).add(fine.mul(.5)).add(.5))).mul(.60)).mul(fine.mul(.28).add(.80)).mul(sqrt(max(float(1).sub(dot(on, on).mul(.93)), 0)).mul(.45).add(.55));
            space.addAssign(vec3(.70, .87, 1).mul(disc).mul(lit).mul(.66).mul(float(1).sub(scrap.mul(.75))));
          });
          const wall = vec3(.0045, .0070, .0080).mul(sin(r2.mul(.8).add(torn.div(U.near))).mul(.45).add(.9)).add(vec3(.045, .075, .095).mul(smoothstep(5, 0, r2)));          // broken layers of it, the moon on the lip
          town.assign(mix(town, mix(space, wall, crust), inside));
          town.addAssign(vec3(.10, .15, .19).mul(exp(abs(lip).mul(-.12))).mul(roof.mul(1.5)).mul(float(1).sub(inside)).mul(.42));                        // and on what is left standing at the edge
        });

        /* the air: haze that the lamps on both sides of it light */
        const haze = U.fog.mul(.72).add(shine.mul(1.1)).toVar(), open = town.mul(mix(clear, 1, inside.mul(.8))).add(haze.mul(float(1).sub(clear)).mul(float(1).sub(inside.mul(.85)))).add(vec3(.62, .82, 1).mul(glare.mul(.021)));
        c.assign(mix(open, c, cover));
      });
      // low down it goes into the mist, and the town's own light stands in that, above the last roofs one can see
      c.assign(mix(c, U.fog.add(shine.mul(.4)).add(vec3(.024, .0145, .0055).mul(smoothstep(.02, .07, v.y)).mul(burns.mul(.8).add(.2))), mist)); c.assign(mix(c, U.fog, exp(d.y.max(0).mul(-60))));

      const dither = fract(fract(dot(TSL.screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189)).sub(.5).mul(.0009);         // (so that slow gradients in the dark show no steps)
      return vec4(mix(c, U.fog.mul(mix(float(1), .55, smoothstep(0, .8, d.y))), U.under).add(dither).max(0), 1);
    })();

    const mats = {};
    for (const [k, two, four] of [['high', true, true], ['medium', true, false], ['low', false, false]]) { const m = mats[k] = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.lights = false; m.name = 'town-sky-' + k; m.colorNode = paint(two, four); }
    const kind = () => mats[now.quality] || mats.high;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), kind()); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'town-sky'; group.add(dome);

    // What standing water shows of it: every lamp where it hangs, its pool, the haze, and the moon in her hole. One picture read.
    const seen = dir => {
      const u = max(dir.y, .05).toVar(), q = dir.xz.div(u).mul(HIGH).toVar(), n = texture(townTex, U.at.add(q).div(TILE)).level(TSL.log2(U.pixel.mul(HIGH).div(u.mul(u))).clamp(.4, 6)).g.toVar(), a = max(dot(dir, M).oneMinus(), 0).toVar(), p = n.mul(n).toVar(), lamp = p.mul(p).mul(p);
      return U.fog.mul(.8).add(SODIUM.mul(p.mul(.9).add(lamp.mul(5))).mul(smoothstep(-20, 20, q.y.sub(U.front))).mul(smoothstep(.05, .3, dir.y))).add(vec3(.60, .80, 1).mul(exp(a.mul(-900)).mul(.9).add(exp(a.mul(-14)).mul(.05)))).mul(float(1).sub(U.under));
    };

    /* ---------- the horizon ---------- */
    // The Fold, far off: dark against the mist, a few windows lit in it and its street lamps, whole and sharp however far.
    // Its street lamps climb it in two rows and go over into those overhead; between the streets a few windows.
    const line = P.horizon(env, { group, air: () => U.fog, front: f => f.part.name.startsWith('fold_'), mark: f => /^fold_(bent_)?in_|slim/.test(f.part.name) ? 0 : 1, glow: ({ at, D, seed, mark }) => {
      const px = max(D.mul(U.pixel), .75), grow = TSL.exp2(TSL.ceil(TSL.log2(px.div(1.4)).max(0))).toVar(), dot2 = o => exp(dot(o, o).mul(-.8)), any = (id, k) => fract(sin(id.x.mul(12.99).add(id.y.mul(78.23)).add(seed.mul(311)).add(k)).mul(437.58));
      const cell = vec2(7, 7.5).mul(grow), g = at.add(vec2(400, 0)).div(cell).toVar(), pane = step(any(floor(g), 1), .10).mul(dot2(fract(g).sub(.5).mul(cell).div(px)));
      const rows = float(26).mul(grow.mul(.5).max(1)), side = TSL.sign(at.x), up = at.y.div(rows).add(side.mul(.25)).toVar(), lamp = dot2(vec2(abs(at.x).sub(5.5), fract(up).sub(.5).mul(rows)).div(px)).mul(step(.12, any(vec2(side, floor(up)), 7))).mul(mark);
      const roof = texture(townTex, vec2(at.x.add(seed.mul(1024).floor()), at.y).div(1024)).r, lies = smoothstep(0, 60, at.y), pool = exp(at.x.mul(at.x).mul(-.006)).mul(mark);
      return vec3(.062, .102, .118).mul(roof.mul(roof)).mul(lies.mul(.8).add(.2)).add(SODIUM.mul(lamp.mul(1.5).add(pool.mul(.045))).mul(step(U.front, 0))).add(WARM.mul(pane).mul(.55)).mul(exp(D.div(-3600)));
    } });

    // Nothing here is lit: not by the lamps of the street either. (Their light field knows each spot of the land and how high
    // the roof over it is: below that height it would darken the sky as if that stood in a room.)
    const unlit = o => { if (o.material.lights) o.material.lights = false; };

    async function bitmap(name) {
      const url = stamped(new URL('../textures/sky/' + name + '.webp', SCRIPT || location.href).href), r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }
    // The two pictures of the town in one of two channels (red the roofs, green what the lamps light): one read instead of two.
    // Safari on some Macs cannot take a picture off a canvas that lies on the graphics card: there the canvases stay in memory.
    async function both(n, inMemory = false) {
      const [a, b] = await Promise.all([bitmap('town-roofs-' + n), bitmap('town-glow-' + n)]), size = a.width, sheet = () => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }); return [c, c.getContext('2d', { alpha: false, willReadFrequently: inMemory })]; }, [c, x] = sheet(), [d, y] = sheet();
      for (const [q, p, own] of [[x, a, '#f00'], [y, b, '#0f0']]) { q.drawImage(p, 0, 0, size, size); q.globalCompositeOperation = 'multiply'; q.fillStyle = own; q.fillRect(0, 0, size, size); p.close(); }
      x.globalCompositeOperation = 'lighter'; x.drawImage(d, 0, 0); d.width = d.height = 1;
      let o = null; try { o = await createImageBitmap(c, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { if (inMemory) throw e; }
      c.width = c.height = 1; return o || both(n, true);
    }
    // The lamps' picture (red: where in its square, green: how bright, blue: what it is) as the numbers lampTex wants.
    async function lamps() {
      const b = await bitmap('town-lamps'), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(LAMPS_W, LAMPS_H) : Object.assign(document.createElement('canvas'), { width: LAMPS_W, height: LAMPS_H }), x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.drawImage(b, 0, 0); b.close();
      lampsByFour(x.getImageData(0, 0, LAMPS_W, LAMPS_H).data, lampTex.image.data); lampTex.needsUpdate = true; c.width = c.height = 1;
    }
    let lampsRead = null;
    const has = new Map();                           // which picture lies in which texture: a quality that needs another one fetches it
    const image = (t, name) => { if (has.get(t) === name) return null; has.set(t, name); return (t === townTex ? both(name) : bitmap(name)).then(b => { if (has.get(t) !== name) { b.close(); return; } if (t.image) { t.image.close?.(); t.dispose(); } t.anisotropy = t === townTex ? { low: 1, medium: 2 }[now.quality] || 4 : 1; t.image = b; t.needsUpdate = true; }); };
    const pictures = q => { const n = q === 'low' ? 1024 : 2048; return Promise.all([image(townTex, n), image(cloudTex, 'town-cloud-' + n / 2), lampsRead || (lampsRead = lamps().catch(e => { lampsRead = null; throw e; }))]).catch(e => console.warn('[The Hollow] nothing hangs over the town:', e.message)); };

    let clock = 0, want = 0, wide = 0, byHand = null, front = 0, high = HIGH; const size = new THREE.Vector2(), START = P.START;
    const pipe = (d, w, e) => { const A = (d / WIDE) ** 2 + (MOON[1] / HIGH) ** 2, b = w * d / WIDE / WIDE + e * MOON[1] / HIGH / HIGH, c = (w / WIDE) ** 2 + (e / HIGH) ** 2 - 1; return (Math.sqrt(Math.max(0, b * b - A * c)) - b) / A; };
    const far = e => Math.min(pipe(MOON[0], e.x, e.y), pipe(MOON[2], e.z, e.y));             // how far off the vault is toward the moon
    // The hole keeps nearly in line with the moon wherever one goes, or its light would come from nowhere: over the first
    // few hundred metres it slides a little across it, as a thing that near would, and then it comes along. (Out where the
    // vault comes down it is nearer, and as much smaller: it always looks the same size.)
    const slip = v => -52 * Math.tanh(v / 420);
    return {
      group, dome, recipe, seen, moon: new THREE.Vector3(...MOON), textures: { town: townTex, cloud: cloudTex, lamps: lampTex, plan: planTex }, horizon: line,
      get stats() { return { draws: line.count ? 2 : 1, horizon: line.count }; },
      get under() { return now.under; }, set under(v) { byHand = v == null ? null : clamp01(v); if (v != null) now.under = byHand; },
      get blackout() { return want; }, set blackout(v) { want = clamp01(v); }, get dark() { return front; },
      get gap() { return wide; }, set gap(v) { wide = clamp01(v); },
      hole(to) { return to.set(U.eye.value.x + U.hole.value.x, high, U.eye.value.z + U.hole.value.y); },
      load: () => Promise.all([pictures(now.quality), line.load()]),
      use: line.use,
      setQuality(q) { if (q === now.quality) return; now.quality = q; pictures(q); dome.material = kind(); },
      reset(seconds = 0) { clock = seconds; front = now.dark = want; now.gap = wide; },   // no waves: as if it had always been so
      free() { planTex.dispose(); for (const t of [townTex, cloudTex, lampTex]) { t.dispose(); t.image?.close?.(); } dome.geometry.dispose(); for (const k in mats) mats[k].dispose(); line.free(); group.removeFromParent(); },
      update(eye, dt) {
        clock += dt; const u = now.under = byHand ?? (P.isUnder(eye.z) ? 1 : 0);
        front += Math.max(-dt / 3, Math.min(dt / 3, want - front)); now.dark = front; now.gap += Math.max(-dt / 3, Math.min(dt / 3, wide - now.gap));
        const e = U.eye.value; dome.position.copy(eye); dome.scale.setScalar(camera.far * .92); U.eye.value.copy(eye); if (u) U.eye.value.set(0, eye.y, 0); U.under.value = u; U.from.value.set(e.x / WIDE / WIDE, e.y / HIGH / HIGH, e.z / WIDE / WIDE); U.past.value.set((e.x / WIDE) ** 2 + (e.y / HIGH) ** 2 - 1, (e.z / WIDE) ** 2 + (e.y / HIGH) ** 2 - 1);
        U.at.value.set(eye.x - Math.floor(eye.x / TILE) * TILE, eye.z - Math.floor(eye.z / TILE) * TILE);
        U.land.value.set(eye.x, eye.z); if (u) U.land.value.set(0, 0);
        // the wave's front runs over the sky at an even pace, seen from where one stands: metres north or south of the eye
        U.front.value = front <= 0 ? -1e5 : front >= 1 ? 1e5 : HIGH * Math.tan((front - .5) * Math.PI * .98);
        U.wave.value = front > 0 && front < 1 ? 1 : 0; U.burn.value = front <= 0 ? 1 : 0;
        const t = far(U.eye.value), k = U.near.value = t * MOON[1] / HIGH; high = U.eye.value.y + MOON[1] * t; U.hole.value.set(MOON[0] * t + slip(eye.x - START.x) * k, MOON[2] * t + slip(eye.z - START.z) * k, (HOLE + GAP * ease(now.gap)) * k);
        // (the wind turns back every quarter of an hour: nobody sees that, and nothing ever jumps; the clouds stay with the town as one walks)
        const wx = Math.sin(clock * .0068) * WIND, wz = Math.sin(clock * .0047 + .4) * WIND * .6, fx = wx * 1.2 + Math.sin(clock * .013) * 60, fz = wz * 1.2, part = (v, q) => (v / q) % 1;
        U.low.value.set(part(eye.x + wx, CLOUD[0]), part(eye.z + wz, CLOUD[0])); U.high.value.set(part(eye.x + fx, CLOUD[1]), part(eye.z + fz, CLOUD[1])); U.time.value = clock % (Math.PI * 200);
        const r = recipe(); if (env.plain) { env.plain.night.value = 1; if (env.plain.thin) env.plain.thin.value = r.fog.thin; }                 // (always night: windows and lamps glow at their full)
        const h = line.look; h.thin.value = r.fog.density * r.fog.thin; h.far.value.set(.55, 1 / 7000); h.stone.value.setRGB(.010, .016, .018); h.lit.value.setRGB(.014, .021, .023);
        line.update(eye); for (let i = 0; i < group.children.length; i++) if (group.children[i] !== dome) { group.children[i].visible = u < .5; unlit(group.children[i]); } renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
      }
    };
  }
  return Object.assign(P, { sky, skyRecipe: recipe, MOON, lampsByFour });
});
