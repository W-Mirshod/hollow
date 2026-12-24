// The Hollow: everything in The Body that moves and is not a creature. Dust that shows where candlelight falls, cold spores
// where it does not, the glow round every flame, sparks and thin smoke over it, moths; drops from the vault and their rings,
// mist on the marsh, bats that leave a great lamp, fire out of the vents; and what the story sets off: a bell's wave over the
// ground, the Heart's burst, the vault coming down behind the survivor, the blade of daylight on the Stair.
//
// How it stays cheap: five instanced draws carry all of it (four on low): soft (mist, smoke, dust, fire, the daylight),
// glows, motes, rocks, bats. Each has one material, built at load, and everything it can ever show lies in its buffer from
// the start, idle things as points without size: what happens in play is a number written, never a new thing. What floats
// round the eye is wrapped round it in the vertex shader. What is thrown is written once, with the second it begins (which
// may lie ahead: the dust of a slab is written when the slab lets go), and flies by itself. Dust, mist and smoke take their
// light from the picture of the lamps' light the stream keeps (light.js), so they glow in a candle's pool and nowhere else.
//
//   P.air({ THREE, TSL, renderer, scene, camera, land, quality, plain, live }) ->
//     { group, load(), use(world), update(eye, dt, night), setQuality(q), free(), stats,
//       vents(fn)              fn(k) -> 0..1: how far vent k of P.VENTS is through its burst, 0 at rest. P.VENT says what is
//                              when: sparks until `fire`, the tongue until `out`, then smoke. null: none burns
//       flare(x, y, z, k)      a burst of light and sparks: 1 an altar kindled, .3 a shot into candles, 2 a bell
//       toll(x, y, z, k)       a bell's wave: dust running outward over the ground, flames bowing before it (P.gust)
//       rupture(x, y, z)       the Heart tears: black blood, a wave of dust, then ash and spores for a long while
//       crack                  0..1, set it: the daylight on the Stair;  day(x, z) -> 0..1, how much of it falls there
//       front(z, k)            call it every frame of the collapse: the line the vault has come down to, k 0..1 (0 ends it)
//       fall(x, z, size) -> s  one great piece comes down there in s seconds, its shadow first
//       fallen                 the great pieces that lie: [{ x, z, r, from, till }] by `clock` (free: till 0), read only
//       choke                  0..1: how deep the eye is in the dust behind the line (for the fog, the sound, the breath)
//       movers, moved          the Eye or the Lung, whichever is near, as stream.move() wants them, and whether they have moved
//                              this frame: if (air.moved) stream.move(air.movers)
//       hear }                 set it to fn(what, x, y, z, k): 'bats' 'slab' (it hits the ground) 'grit' 'fire' (a vent)
//   P.gust(env) -> a uniform (x, z of the wave's middle in the world, its radius, its strength) for whatever may bow to it,
//   P.gust.at(x, z) -> the same for the rules: 0..1
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const WINDOW = 1024;                               // the local origin steps by the masks' window, as in stream.js
  // Round the eye: dust, spores, drops from the vault, ash (after the burst), grit (in the collapse). A lamp: moths, wisps
  // (smoke). embers for each of the nearest `fires`. sparks and tongues a vent. Pools: bits, puffs, curtains, rocks. halos:
  // lamps that glow. mist cards; ring cards of a bell's wave; sheets of blood; wall cards of dust; slices of the daylight.
  const TIERS = Object.freeze({
    high: Object.freeze({ dust: 460, spores: 280, moths: 5, lamps: 8, embers: 22, fires: 5, drops: 16, ash: 520, grit: 150, bits: 260, sparks: 20, vents: 16, tongues: 2, halos: 44, mist: 40, wisps: 8, puffs: 48, curtains: 12, ring: 18, sheets: 18, wall: 12, slices: 7, rocks: 40, bats: 30 }),
    medium: Object.freeze({ dust: 280, spores: 180, moths: 4, lamps: 6, embers: 16, fires: 4, drops: 12, ash: 320, grit: 100, bits: 170, sparks: 13, vents: 12, tongues: 2, halos: 32, mist: 24, wisps: 5, puffs: 32, curtains: 9, ring: 14, sheets: 10, wall: 9, slices: 5, rocks: 28, bats: 20 }),
    low: Object.freeze({ dust: 120, spores: 80, moths: 3, lamps: 4, embers: 10, fires: 3, drops: 6, ash: 120, grit: 40, bits: 70, sparks: 7, vents: 8, tongues: 1, halos: 18, mist: 0, wisps: 0, puffs: 16, curtains: 5, ring: 10, sheets: 6, wall: 6, slices: 3, rocks: 14, bats: 0 })
  });
  const MAX = TIERS.high, FLARES = 8, HALO_FAR = 90;
  // Soft things, small things, glows, by number (iC.x).
  const MIST = 0, WISP = 1, PUFF = 2, WAVE = 3, CURTAIN = 4, SHEET = 5, SMOKE = 6, FIRE = 7, WALL = 8, SHAFT = 9;
  const DUST = 0, SPORE = 1, MOTH = 2, EMBER = 3, DROP = 4, WAX = 5, BIT = 6, SPARK = 7, GRIT = 8, ASH = 9;
  const LAMP = 0, VENT = 1, RING = 2, FLARE = 3, SHADE = 4, DAY = 5;
  const STONE = 0, BLOOD = 1, HOT = 2;               // what a thrown bit is
  // A piece of the vault is seen from HIGH metres up, already falling at RUSH metres a second: DOWN seconds to the ground.
  const HIGH = 62, RUSH = 26, DOWN = (Math.sqrt(RUSH * RUSH + 19.6 * HIGH) - RUSH) / 9.8;
  const STEP = 2.6, LANE = 21;                       // metres between two rows of slabs, and how far off the way they fall
  // A vent's burst, as shares of it: .9 seconds of warning, 1.5 of fire, one of smoke (sound.js roars to the same time).
  const VENT_TIMES = P.VENT = Object.freeze({ seconds: 3.4, fire: .9 / 3.4, out: 2.4 / 3.4 });
  // The mouth of the daylight: in the tear that vault.js opens over the Stair, and as high as the vault is there.
  const TEAR = Object.freeze({ x: P.STAIR.x + 6, y: 149, z: P.STAIR.z + 26 });

  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };

  /* ---------------------------------------------------------------- the wave */
  // Made on first asking, by whoever builds a material first: the stream and the ground come before the air.
  let gustU = null; const wave = { x: 0, z: 0, r: 0, k: 0 };
  P.gust = env => gustU || (gustU = env.TSL.uniform(new env.THREE.Vector4()));
  P.gust.at = (x, z) => wave.k > 0 ? wave.k * Math.exp(-(((Math.hypot(x - wave.x, z - wave.z) - wave.r) / 7) ** 2)) : 0;

  /* ---------------------------------------------------------------- four tileable fields in one texture */
  // r: broad billows, g: fine billows, b: filaments, a: heaped cells (the cauliflower of thick smoke).
  function fieldTexture(THREE, size) {
    const rnd = P.dice(20177), data = new Uint8Array(size * size * 4), out = new Float32Array(size * size), fine = f => f * f * f * (f * (f * 6 - 15) + 10);
    // Each layer is a lattice of `period` points a side: slopes for billows (`how` 1: folded into ridges), scattered points for
    // cells (2). It runs for some tenths of a second at most, so the loops are plain.
    const layer = (period, amp, how) => {
      const n = period * period, px = new Float32Array(n), py = new Float32Array(n); for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2; px[i] = how === 2 ? rnd() : Math.cos(a); py[i] = how === 2 ? rnd() : Math.sin(a); }
      for (let y = 0; y < size; y++) {
        const v = y / size * period, iy = Math.floor(v), fy = v - iy, sy = fine(fy), r0 = iy * period, r1 = (iy + 1) % period * period;
        for (let x = 0; x < size; x++) {
          const u = x / size * period, ix = Math.floor(u), fx = u - ix; let val;
          if (how === 2) {
            val = 1; for (let j = -1; j < 2; j++) { const row = (iy + j + period) % period * period; for (let i = -1; i < 2; i++) { const k = row + (ix + i + period) % period, dx = i + px[k] - fx, dy = j + py[k] - fy, d = dx * dx + dy * dy; if (d < val) val = d; } }
            val = 1 - val;
          } else {
            const jx = (ix + 1) % period, a = r0 + ix, b = r0 + jx, c = r1 + ix, d = r1 + jx, sx = fine(fx), n0 = px[a] * fx + py[a] * fy, n1 = px[b] * (fx - 1) + py[b] * fy, n2 = px[c] * fx + py[c] * (fy - 1), n3 = px[d] * (fx - 1) + py[d] * (fy - 1);
            val = n0 + (n1 - n0) * sx; val += (n2 + (n3 - n2) * sx - val) * sy; if (how) val = 1 - Math.abs(val) * 2.6;
          }
          out[y * size + x] += val * amp;
        }
      }
    };
    [[[4, 1], [8, .5], [16, .25], [32, .12]], [[11, 1], [23, .55], [47, .3]], [[6, 1, 1], [13, .5, 1], [29, .25, 1]], [[5, 1, 2], [11, .5, 2], [23, .25, 2]]].forEach((layers, c) => {
      for (const [period, amp, how = 0] of layers) layer(period, amp, how);
      let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let i = 0; i < out.length; i++) data[i * 4 + c] = (out[i] - lo) / (hi - lo) * 255; out.fill(0);
    });
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    return t;
  }

  /* ---------------------------------------------------------------- the vault's rock, in pieces */
  // SHAPES slabs in one picture, two rows each: a corner's place and its facet's shade; the facet's normal and where it is on
  // the rock. All have the same number of corners, so one draw shows them all, each instance reading its own rows.
  const SHAPES = 8;
  function rockTexture(THREE, corners) {
    const n = corners.length / 3, d = new Float32Array(n * SHAPES * 2 * 4), rnd = P.dice(7411), R = (a, b) => a + rnd() * (b - a);
    for (let s = 0; s < SHAPES; s++) {
      // a block broken out along a dozen planes: two flat faces where the layers parted, the rest at any slant
      const planes = [[R(-.12, .12), 1, R(-.12, .12), R(.24, .4)], [R(-.2, .2), -1, R(-.2, .2), R(.2, .42)]], long = R(.58, .95), bump = R(0, 9);
      for (let i = 0, m = 7 + s % 4; i < m; i++) { const a = (i + R(-.3, .3)) / m * Math.PI * 2; planes.push([Math.cos(a), R(-.55, .4), Math.sin(a), (i % 2 ? long : 1) * R(.68, 1)]); }
      for (const p of planes) { const l = Math.hypot(p[0], p[1], p[2]); p[0] /= l; p[1] /= l; p[2] /= l; }
      const at = i => {
        const x = corners[i * 3], y = corners[i * 3 + 1], z = corners[i * 3 + 2]; let r = 1.2;
        for (const p of planes) { const c = p[0] * x + p[1] * y + p[2] * z; if (c > .02) r = Math.min(r, p[3] / c); }
        r *= 1 + (Math.sin(x * 9 + bump) * Math.sin(z * 11 + bump * 2) + Math.sin(y * 17 + x * 5 + bump)) * .035; return [x * r, y * r, z * r];
      };
      for (let i = 0; i < n; i += 3) {
        const a = at(i), b = at(i + 1), c = at(i + 2), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1, shade = R(.78, 1.16);
        [a, b, c].forEach((p, k) => { const o = (s * 2 * n + i + k) * 4, q = o + n * 4; d.set(p, o); d[o + 3] = shade; d[q] = m[0] / l; d[q + 1] = m[1] / l; d[q + 2] = m[2] / l; d[q + 3] = s * .37; });
      }
    }
    const t = new THREE.DataTexture(d, n, SHAPES * 2, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }

  function air(env) {
    const { THREE, TSL, scene, camera, plain } = env;
    const { Fn, If, attribute, property, varyingProperty, positionGeometry, positionLocal, normalLocal, uv, vec2, vec3, vec4, ivec2, float, int, mix, sin, cos, abs, max, exp, sqrt, smoothstep, select, texture, textureLevel, textureLoad, varying, uniform, uniformArray, fract, floor, length, reference } = TSL;
    const group = new THREE.Group(); group.name = 'abyss-air'; scene.add(group);
    let quality = TIERS[env.quality] ? env.quality : 'high', tier = TIERS[quality], world = null, loaded = false, loading = null, self = null;
    const rnd = P.dice(90210), R = (a, b) => a + rnd() * (b - a);

    /* ---------- what every shader reads ---------- */
    // (numbers live in the fields of vectors that are written in place: nothing is allocated for them)
    const vector = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w), many = (n, w) => Array.from({ length: n }, () => vector(0, 0, 0, w)), OLD = -1e3;
    const clockV = vector(), eyeV = new THREE.Vector3(), originV = new THREE.Vector3(), sideV = vector(1, 0, 0, -1), driftV = vector(), airV = vector(1, 1), mistV = vector(.4, .4), tollV = vector(0, 0, 0, OLD), frontV = vector(), topV = vector(0, P.VAULT), footV = vector(), burstV = vector(0, 0, 0, OLD), flockV = vector(0, 0, 0, OLD), flockV2 = vector(1, 0, 1, 1);
    const uEye = uniform(eyeV), uOrigin = uniform(originV), uSide = uniform(sideV), uDrift = uniform(driftV), uAir = uniform(airV), uMist = uniform(mistV), uToll = uniform(tollV), uFront = uniform(frontV), uTop = uniform(topV), uFoot = uniform(footV), uBurst = uniform(burstV), uFlock = uniform(flockV), uFlock2 = uniform(flockV2), T = uniform(clockV).x, uGust = P.gust(env);
    const lampV = many(MAX.lamps, 0), lampC = many(MAX.lamps, 0), hotV = many(MAX.fires, 0), ventV = many(MAX.vents, 0);      // the nearest lamps: place, strength; colour; the nearest fires; the nearest vents: place, phase
    const uLamp = uniformArray(lampV, 'vec4'), uLampC = uniformArray(lampC, 'vec4'), uHot = uniformArray(hotV, 'vec4'), uVent = uniformArray(ventV, 'vec4');
    const highp = TSL.highpModelViewMatrix || TSL.modelViewMatrix, live = env.live || (P.live ? P.live(TSL) : null);
    const fogColor = reference('color', 'color', scene.fog), fogDensity = reference('density', 'float', scene.fog);
    const seen = (d, thin) => { const k = d.mul(fogDensity).mul(thin); return exp(k.mul(k).negate()); };     // what the fog lets through
    const fall = (a, b, v) => float(1).sub(smoothstep(a, b, v)), near = (v, k) => abs(v.sub(k)).lessThan(.5);
    const field = fieldTexture(THREE, quality === 'low' ? 128 : 256);
    // The light a thing without lights of its own stands in: the cold of the air (on wet things and mist; on the dust of
    // stone, which is paler and greyer), and what the lamps' picture has here.
    const COLD = fogColor.mul(2.2).add(vec3(.003, .009, .01)), STONY = vec3(.7, 1, 1).mul(fogColor.dot(vec3(.84, 1.08, .72))).add(.004), pictures = plain && plain.light;
    const lampAt = xz => {
      if (!pictures) return vec3(0);
      const s = textureLevel(pictures.a, xz.div(WINDOW), 0).rgb, l = s.mul(s).mul(4); if (!live) return l;
      return l.mul(mix(float(1), live(vec3(xz.x, 1, xz.y).add(uOrigin)), textureLevel(pictures.b, xz.div(WINDOW), 0).w));
    };
    const roofed = xz => pictures ? smoothstep(.01, .03, textureLevel(pictures.b, xz.div(WINDOW), 0).z) : float(0);
    // The daylight at a place near the ground, and how hard a bell's wave blows there.
    const dayAt = xz => { const d = xz.sub(uFoot.xy).div(vec2(8, 13)); return exp(d.dot(d).negate()).mul(uTop.w); };
    const blow = xz => { const d = length(xz.add(uOrigin.xz).sub(uGust.xy)).sub(uGust.z).div(7); return exp(d.mul(d).negate()).mul(uGust.w); };
    // Repeats a box of things round the eye: base 0..1, size and what has drifted by in metres. Metres from the eye.
    const round = (base, size, drift, eye) => fract(base.mul(size).add(drift).sub(eye).div(size).add(.5)).sub(.5).mul(size);
    // A vent's phase as what one sees: x sparks before it, y the tongue, z the smoke after.
    const burst = p => vec3(smoothstep(0, .06, p).mul(fall(VENT_TIMES.fire, VENT_TIMES.fire + .05, p)), smoothstep(VENT_TIMES.fire, VENT_TIMES.fire + .035, p).mul(fall(VENT_TIMES.out - .07, VENT_TIMES.out + .02, p)), smoothstep(VENT_TIMES.out - .1, VENT_TIMES.out + .05, p).mul(fall(.84, 1, p)));
    // A drop from the vault. a: its place and phase, b: its pace. Where it is (xz), the seconds since it let go, whether it may.
    const DROP_TIME = 1.108, dropAt = (a, b) => {
      const lasts = b.x.mul(5).add(2.4), k = T.div(lasts).add(a.z), n = floor(k), rel = round(fract(a.xy.add(vec2(n.mul(.7548777), n.mul(.5698403)))), float(26), vec2(0), uEye.xz), at = uEye.xz.add(rel);
      return { at, t: fract(k).mul(lasts), on: fall(10, 13, length(rel)).mul(float(1).sub(roofed(at))) };
    };
    const tell = (what, x, y, z, k = 1) => { if (self.hear) self.hear(what, x, y, z, k); };

    /* ---------- draws ---------- */
    const draws = [];
    const attr = (g, name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); a.window = { start: 0, count: 0 }; g.setAttribute(name, a); return a; };
    // Marks numbers for upload (one window an attribute: the smallest that holds all that changed).
    function mark(a, from, n) {
      const w = a.window, s = from * 4, e = s + n * 4;
      if (a.updateRanges.length) { const end = Math.max(w.start + w.count, e); w.start = Math.min(w.start, s); w.count = end - w.start; } else { w.start = s; w.count = e - s; a.updateRanges.push(w); }
      a.needsUpdate = true;
    }
    const push = (d, from, n) => { if (n > 0) { mark(d.a, from, n); mark(d.b, from, n); mark(d.c, from, n); } };
    function put(d, i, a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3) {
      const A = d.a.array, B = d.b.array, C = d.c.array, o = i * 4;
      A[o] = a0; A[o + 1] = a1; A[o + 2] = a2; A[o + 3] = a3; B[o] = b0; B[o + 1] = b1; B[o + 2] = b2; B[o + 3] = b3; C[o] = c0; C[o + 1] = c1; C[o + 2] = c2; C[o + 3] = c3; push(d, i, 1);
    }
    // rooms: [name, a tier -> how many], in the order they lie in the buffer; those that are often idle come last, so that
    // the draw can stop short of them. The buffer has room for the finest tier; settle() deals it out to the tier there is.
    function draw(name, geometry, material, order, rooms, how) {
      const n = rooms.reduce((s, r) => s + r[1](MAX), 0), d = { name, n: 0, all: n, rooms, from: {}, many: {}, next: {}, drawn: false };
      d.a = attr(geometry, 'iA', n); d.b = attr(geometry, 'iB', n); d.c = attr(geometry, 'iC', n); how(material);
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); geometry.instanceCount = d.n = n;
      const m = d.mesh = new THREE.Mesh(geometry, material); m.name = material.name = 'air-' + name; material.customProgramCacheKey = () => 'air-' + name + (live ? '-live' : '');
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.raycast = () => {}; group.add(m); draws.push(d);
      m.onAfterRender = () => { d.drawn = true; };   // (shown until it has been drawn once, so that its pipeline exists)
      return d;
    }
    function settle(d) {
      let at = 0; for (const [k, many] of d.rooms) { d.from[k] = at; at += d.many[k] = many(tier); d.next[k] = 0; } d.all = at;
      d.a.array.fill(0); d.b.array.fill(0); d.c.array.fill(0); push(d, 0, at);
    }
    // The next place of a pool, the oldest first.
    const next = (d, room) => { const i = d.next[room]; d.next[room] = (i + 1) % d.many[room]; return d.from[room] + i; };
    // Colour already carries its own cover (alpha 0 adds light, alpha 1 hides what is behind), so one draw holds both kinds.
    const veil = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const strip = rows => { const g = new THREE.PlaneGeometry(1, 1, 1, rows), o = new THREE.InstancedBufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('uv', g.attributes.uv); o.setIndex(g.index); return o; };
    // positionNode gives the middle of a thing in local metres; `off` is what its corner adds in the eye's own axes.
    const facing = (m, off) => { m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off); };
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');

    /* ---------- soft things ---------- */
    // One ribbon of a card for all of them, upright, turned to the eye; each kind works out its own shape in the vertex shader
    // and hands the pixel the same few numbers. iC.x: kind.
    //   mist     iA: place in its box 0..1, width, height; iB: seed, how wet it must be, 1 if it lies on the ground, its turn
    //   wisp     iB: seed, which lamp
    //   puff     iA: x, y, z, size; iB: velocity, second it was born; iC.y: 0 stone dust, 1 blood, 2 smoke; iC.z: seconds it lives
    //   wave     iA: its angle on the ring, seed, its share of the ring
    //   curtain  iA: x, height it falls from, z, width; iB: second it was born, seed, seconds it lives, strength
    //   sheet    iA: the way it flies, speed; iB: seed, length
    //   smoke, fire  iA: x, z from the vent, width, height; iB: seed, which vent
    //   wall     iA: x off the way, metres behind the line, width, height; iB: seed
    //   shaft    iA: its place in the depth of the light, -1..1; how much of the light it carries
    // The pixel: vShow: cover, how round it is upward, sheen of the sky, fog. vForm: how ragged, how thin, how soft its edge,
    // how soon it thins toward its sides. vWhat: 0 cloud, 1 fire, 2 daylight, 3 blood; and how far up its card.
    let soft = null; const MISTBOX = 256;
    function makeSoft() {
      const off = property('vec3', 'airSoftOff'), vPlace = varyingProperty('vec4', 'vAirPlace'), vShow = varyingProperty('vec4', 'vAirShow'), vTone = varyingProperty('vec4', 'vAirTone'), vForm = varyingProperty('vec4', 'vAirForm'), vWhat = varyingProperty('vec2', 'vAirWhat');
      soft = draw('soft', strip(12), veil(), 4, [['mist', t => t.mist], ['wisps', t => t.wisps], ['puffs', t => t.puffs], ['wave', t => t.ring], ['curtains', t => t.curtains], ['sheets', t => t.sheets], ['smoke', t => t.vents], ['fire', t => t.vents * t.tongues], ['wall', t => t.wall], ['shaft', t => t.slices]], m => {
        m.positionNode = Fn(() => {
          const k = iC.x, u = positionGeometry.x.mul(2), v = uv().y, at = vec3(iA.xyz).toVar(), place = vec4(u, v, 0, 0).toVar(), shown = vec4(0).toVar(), tone = vec4(0).toVar(), form = vec4(1, 0, 1, 1).toVar(), wide = float(0).toVar(), what = vec2(0).toVar(), aside = vec2(1, 0).toVar(), lift = vec2(0).toVar();
          If(k.lessThan(MIST + .5), () => {
            // Mist keeps to wet ground. Half of it stands: banks some metres tall, never within 24 m of the eye. Half of it
            // lies: sheets at the height of a shin, which may come close.
            const lies = iB.z.greaterThan(.5), rel = round(iA.xy, select(lies, float(MISTBOX / 2), float(MISTBOX)), uDrift.zw, uEye.xz), mid = uEye.xz.add(rel);
            const wet = plain && plain.masks ? textureLevel(plain.masks.b, mid.div(WINDOW), 0).g : float(.5);
            const thick = smoothstep(uMist.y, uMist.y.add(.4), wet.add(iB.y).add(select(lies, float(0), float(.16)))).mul(uMist.x).toVar(), there = smoothstep(0, .02, thick);
            const ax = u.mul(iA.z).mul(.5).mul(there), az = v.sub(.5).mul(iA.z).mul(.62).mul(there), c = cos(iB.w), s = sin(iB.w);
            const xz = mid.add(select(lies, vec2(ax.mul(c).add(az.mul(s)), az.mul(c).sub(ax.mul(s))), vec2(0))), away = length(xz.sub(uEye.xz));
            wide.assign(select(lies, float(0), iA.z.mul(.5).mul(there)));
            at.assign(vec3(xz.x, select(lies, iB.x.mul(.3).add(.16), v.mul(iA.w).mul(thick.mul(.6).add(.5)).sub(.12)), xz.y));
            place.assign(vec4(u.mul(1.7), v.mul(select(lies, float(1.6), float(.5))).add(iB.x.mul(9)).add(T.mul(.01)), iB.x.mul(13).add(T.mul(.0035)), 0));
            const body = select(lies, sin(v.mul(3.1416)).mul(smoothstep(4, 15, away)).mul(fall(40, 60, away)).mul(.62), smoothstep(0, .3, v).mul(fall(.3, 1, v)).mul(smoothstep(24, 42, away)).mul(fall(104, 127, away)).mul(.8));
            shown.assign(vec4(thick.mul(body), .6, .12, seen(away, float(.8))));
            tone.assign(vec4(mix(COLD, STONY, .4).mul(.86).add(lampAt(xz.add(uSide.xy.mul(u.mul(wide)))).mul(.6)), .35));
            form.assign(select(lies, vec4(1.75, .06, .86, 1), vec4(1.2, .1, 1.05, 1)));
          }).ElseIf(k.lessThan(WISP + .5), () => {
            // the thread of smoke over a flame: straight at first, then it loses its way
            const l = uLamp.element(int(iB.y.add(.5))), t = v, s = iB.x.mul(17), tall = float(2.7), lost = t.mul(t);
            const sway = sin(t.mul(6).sub(T.mul(1.1)).add(s)).mul(lost).mul(.26).add(sin(t.mul(13).sub(T.mul(2.3)).add(s.mul(2))).mul(lost).mul(.12)), bow = blow(l.xz);
            at.assign(vec3(l.x.add(uSide.x.mul(sway)).add(bow.mul(t)), l.y.add(.12).add(t.mul(tall)), l.z.add(uSide.y.mul(sway))));
            wide.assign(t.mul(.15).add(.03).mul(smoothstep(0, .01, l.w)));
            const away = length(l.xz.sub(uEye.xz));
            place.assign(vec4(u.mul(.5), t.mul(1.4).sub(T.mul(.35)), s, 0));
            shown.assign(vec4(smoothstep(0, .08, t).mul(fall(.35, 1, t)).mul(l.w.min(1)).mul(fall(20, 28, away)).mul(smoothstep(1.4, 4, away)).mul(.15), 0, .1, 1));
            tone.assign(vec4(COLD.add(uLampC.element(int(iB.y.add(.5))).rgb.mul(fall(0, .55, t)).mul(.34)), .4));
            form.assign(vec4(1, .1, 1, 1.2));
          }).ElseIf(k.lessThan(PUFF + .5), () => {
            // a puff bursts out, slows, spreads and settles
            const age = T.sub(iB.w).div(iC.z), slow = float(1).sub(exp(age.mul(iC.z).mul(-2.2))).mul(.45), size = iA.w.mul(sqrt(age.max(0)).mul(1.5).add(.35)), blood = near(iC.y, BLOOD), smoke = near(iC.y, HOT);
            at.addAssign(iB.xyz.mul(slow)); at.y.addAssign(v.sub(.5).mul(size).mul(1.8).add(select(smoke, age.max(0).mul(iC.z).mul(.7), float(0))));
            const away = length(at.xz.sub(uEye.xz)), alive = smoothstep(0, .04, age).mul(fall(.12, 1, age)).mul(smoothstep(size.mul(.35), size.mul(.9).add(1), away));
            wide.assign(size.mul(smoothstep(0, .001, alive)));
            place.assign(vec4(u.mul(1.3), v.mul(.95).add(iB.w.mul(.37)).add(iA.x).sub(age.mul(.12)), iB.w.mul(.71).add(iA.w), 0));
            shown.assign(vec4(alive.mul(smoothstep(-.05, .4, at.y)).mul(select(smoke, float(.3), float(.66))), 1, .1, seen(away, float(1))));
            tone.assign(vec4(select(blood, vec3(.02, .0016, .0014), STONY.mul(select(smoke, float(.55), float(1))).add(lampAt(iA.xz).mul(1.1)).add(dayAt(iA.xz).mul(.5))), .75));
            form.assign(vec4(1.7, .05, .75, 1));
          }).ElseIf(k.lessThan(WAVE + .5), () => {
            // the bell's wave: dust lifted off the ground in a ring that runs outward and grows as it slows
            const r = uGust.z, turn = vec2(cos(iA.x), sin(iA.x)), mid = uToll.xz.add(turn.mul(r.sub(iA.y.mul(2.4)))), away = length(mid.sub(uEye.xz)), high = r.mul(.045).add(1.1).mul(iA.y.mul(.7).add(.65));
            wide.assign(r.mul(iA.z).clamp(1.5, 17).mul(smoothstep(0, .004, uGust.w)));
            at.assign(vec3(mid.x, v.mul(high).sub(.08), mid.y));
            place.assign(vec4(u.mul(wide).mul(.26), v.mul(.8).sub(T.mul(.5)), iA.y.mul(7), 0));
            shown.assign(vec4(uGust.w.min(1).mul(.62).mul(smoothstep(0, .2, v)).mul(fall(.35, 1, v)).mul(smoothstep(1.5, 7, away)), .3, .16, seen(away, float(1))));
            tone.assign(vec4(STONY.add(lampAt(mid).mul(.9)), .5));
            form.assign(vec4(1.6, .02, .9, 1));
          }).ElseIf(k.lessThan(CURTAIN + .5), () => {
            // dust let go by the vault, in a hanging curtain: its foot runs down, its head follows a second later
            const t = T.sub(iB.x), drop = s => max(0, iA.y.sub(s.max(0).mul(17)).sub(s.max(0).mul(s.max(0)).mul(4.9))), foot = drop(t), head = drop(t.sub(1.25)).add(2.5), away = length(iA.xz.sub(uEye.xz)), y = mix(foot, head, v);
            const alive = smoothstep(0, .05, t).mul(fall(iB.z.mul(.5), iB.z, t)).mul(iB.w);
            wide.assign(iA.w.mul(t.max(0).mul(.2).add(.6)).mul(mix(float(1.1), float(.85), v)).mul(smoothstep(0, .001, alive)));
            at.assign(vec3(iA.x, y, iA.z));
            place.assign(vec4(u.mul(4.6), y.mul(.05).add(T.mul(1.2)), iB.y.mul(5), 0));
            shown.assign(vec4(alive.mul(smoothstep(0, .3, v)).mul(fall(.45, 1, v)).mul(smoothstep(2, 8, away)).mul(smoothstep(.2, .9, t)).mul(.5), 0, .1, seen(away, float(.9))));
            tone.assign(vec4(STONY.mul(.9).add(lampAt(iA.xz).mul(fall(0, 9, y))), .3));
            form.assign(vec4(1.9, .1, 1.1, 1.15));
          }).ElseIf(k.lessThan(SHEET + .5), () => {
            // the Heart's blood: gouts of it flung out, drawn along their flight, torn to threads, falling
            const g = T.sub(uBurst.w).max(0), alive = smoothstep(.02, .06, g).mul(fall(3.4, 4.2, g)), slow = exp(g.mul(-.5)), mid = uBurst.xyz.add(iA.xyz.mul(iA.w).mul(float(1).sub(slow)).mul(2)).sub(vec3(0, g.mul(g).mul(3.6), 0)), away = length(mid.sub(uEye));
            const way = highp.mul(vec4(iA.xyz.mul(iA.w).mul(slow).sub(vec3(0, g.mul(7.2), 0)), 0)).xy.toVar(), fast = length(way).max(.01), dir = way.div(fast), long = iB.y.mul(fast.mul(.07).add(.9)).mul(g.min(.5).add(.3));
            aside.assign(vec2(dir.y, dir.x.negate())); lift.assign(dir.mul(v.sub(.62)).mul(long).mul(1.7)); wide.assign(iB.y.mul(sqrt(g).mul(.34).add(.16)).mul(smoothstep(0, .001, alive))); at.assign(mid);
            place.assign(vec4(u.mul(1.9), v.mul(1.1), iB.x.mul(11), 0));
            shown.assign(vec4(alive.mul(smoothstep(-1.5, .5, at.y)).mul(smoothstep(1, 5, away)), 1, 0, seen(away, float(.7))));
            tone.assign(vec4(vec3(.009, .0009, .0009).add(lampAt(mid.xz).mul(vec3(.05, .01, .008))), .5)); form.assign(vec4(1, g.mul(.3), 0, 1)); what.assign(vec2(3, v));
          }).ElseIf(k.lessThan(FIRE + .5), () => {
            // out of a vent: a tongue under pressure, and when it chokes, its smoke
            const e = uVent.element(int(iB.y.add(.5))), b = burst(e.w), away = length(e.xz.sub(uEye.xz)), fire = k.greaterThan(SMOKE + .5), roar = textureLevel(field, vec2(T.mul(.21).add(iB.x.mul(7.7)), iB.x.mul(3.1)), 0).r;
            const power = select(fire, b.y, b.z).mul(fall(100, 125, away)), high = select(fire, iA.w.mul(roar.mul(.5).add(.72)).mul(b.y.mul(.6).add(.4)), float(4.8)), rise = select(fire, float(0), e.w.sub(VENT_TIMES.out - .1).max(0).mul(9));
            wide.assign(iA.z.mul(select(fire, float(1), v.mul(1.4).add(rise.mul(.25)).add(.7))).mul(smoothstep(0, .01, power)));
            at.assign(vec3(e.x.add(iA.x), e.y.add(v.mul(high)).add(rise).sub(select(fire, float(.12), float(0))), e.z.add(iA.y)));
            // (noise in metres, stretched along the jet and torn upward with it)
            place.assign(select(fire, vec4(u.mul(wide).mul(1.35), v.mul(high).mul(.2).sub(T.mul(2.3)), iB.x.mul(9.7), T.mul(-1.1)), vec4(u.mul(1.2), v.mul(1.1).sub(T.mul(.35)), iB.x.mul(5), 0)));
            shown.assign(vec4(select(fire, power, power.mul(.5).mul(smoothstep(0, .3, v)).mul(fall(.4, 1, v))).mul(smoothstep(.6, 2.4, away)), .4, .05, seen(away, float(.7))));
            tone.assign(vec4(COLD.mul(.35).add(vec3(.05, .024, .008)), .8)); form.assign(vec4(1.5, .04, .8, 1)); what.assign(vec2(select(fire, float(1), float(0)), v));
          }).ElseIf(k.lessThan(WALL + .5), () => {
            // the dust of the vault, rolling after the line: tall, heaped, its head leaning forward, its foot running out ahead
            const mid = vec2(uFront.z.add(iA.x), uFront.x.add(iA.y).sub(v.mul(v).mul(5)).sub(float(1).sub(v).pow(4).mul(9)).add(sin(T.mul(.7).add(iB.x.mul(9))).mul(1.5))), away = length(mid.sub(uEye.xz)), high = iA.w.mul(uFront.y.mul(.8).add(.2));
            wide.assign(iA.z.mul(.5).mul(smoothstep(0, .01, uFront.y))); at.assign(vec3(mid.x, v.mul(high).sub(1), mid.y));
            place.assign(vec4(u.mul(2.3), v.mul(1.9).sub(T.mul(.16)), iB.x.mul(7).add(T.mul(.012)), T.mul(.05)));
            shown.assign(vec4(uFront.y.mul(smoothstep(2.5, 14, away)).mul(smoothstep(-.1, high.mul(.17), at.y)).mul(fall(.66, .98, v)).mul(.97), 0, .08, seen(away, float(.8))));
            tone.assign(vec4(STONY.mul(mix(float(.55), float(1.15), v)).add(lampAt(mid).mul(fall(0, .3, v)).mul(.8)), .55));
            form.assign(vec4(1.5, v.mul(v).mul(.95).sub(.35), .5, .75));
          }).Else(() => {
            // The daylight: a blade from the tear down to the Stair, cut into slices of its depth, each as wide as the light is
            // where it stands, so that walls and steps cut it as they would. a, b: where in the blade's section a corner is.
            const t = float(1).sub(v), mid = mix(uTop.xyz, vec3(uFoot.x, -.5, uFoot.y), t), wx = t.mul(4.6).add(4.4), wz = t.mul(-13).add(26), side = uSide.xy, ahead = uSide.zw;
            const half = abs(side.x).mul(wx.mul(2.1)).add(abs(side.y).mul(wz.mul(1.3))), deep = abs(ahead.x).mul(wx).add(abs(ahead.y).mul(wz)), rel = side.mul(u.mul(half)).add(ahead.mul(iA.x.mul(deep)));
            at.assign(vec3(mid.x.add(ahead.x.mul(iA.x.mul(deep))), mid.y, mid.z.add(ahead.y.mul(iA.x.mul(deep))))); wide.assign(half.mul(smoothstep(0, .002, uTop.w)));
            const away = at.sub(uEye).dot(vec3(ahead.x, 0, ahead.y)), a = rel.x.div(wx), b = rel.y.div(wz);
            // (streaks keep to one place of the section from the tear to the ground; dust sinks through them)
            place.assign(vec4(a.mul(6), b.mul(1.4), 3.7, t.mul(2.2).sub(T.mul(.012)))); form.assign(vec4(a, b, 0, 0));
            shown.assign(vec4(uTop.w.mul(iA.y).mul(smoothstep(1, 9, away)).mul(mix(float(1.15), float(.8), t)).mul(uFoot.z.mul(1.5).add(1)), t, 0, 1)); what.assign(vec2(2, 0));
          });
          off.assign(vec3(aside.mul(u).mul(wide).add(lift), 0));
          vPlace.assign(place); vShow.assign(shown); vTone.assign(tone); vForm.assign(form); vWhat.assign(what);
          return at;
        })();
        facing(m, off);
        const across = varying(vec2(positionGeometry.x, positionGeometry.y).mul(2), 'vAirAcross');
        m.colorNode = Fn(() => {
          // (both are read before anything is decided: a picture may not be read inside a branch that differs from pixel to pixel)
          const big = texture(field, vec2(vPlace.x.mul(.15).add(vPlace.z), vPlace.y.mul(.33))).toVar(), lump = texture(field, vec2(vPlace.x.mul(.23).add(vPlace.z.mul(1.3)).add(big.r.sub(.5).mul(.16)), vPlace.y.mul(.6).add(big.g.sub(.5).mul(.1)).add(vPlace.w))).toVar(), out = vec4(0).toVar();
          If(vWhat.x.lessThan(.5), () => {
            const core = float(1).sub(across.x.mul(across.x)).sub(across.y.mul(across.y).mul(vShow.y)), n = big.r.mul(.55).add(lump.a.mul(.8)).add(lump.g.mul(.15));
            const d = core.sub(across.x.mul(across.x).mul(vForm.w.sub(1))).mul(1.05).add(n.sub(.86).mul(vForm.x)).sub(vForm.y), cover = smoothstep(.08, max(vForm.z, .1), d).mul(core.mul(3.3).clamp(0, 1)).mul(vShow.x);
            const lit = vTone.rgb.mul(mix(float(1), lump.a.mul(lump.a).mul(1.6).add(.1), vTone.a)).add(fogColor.mul(lump.a.mul(lump.a)).mul(vShow.z));
            out.assign(vec4(mix(fogColor, lit, vShow.w).mul(cover), cover));
          }).ElseIf(vWhat.x.lessThan(1.5), () => {
            // whole and white where it leaves the iron, torn into tongues and loose licks above
            const v = vWhat.y, x = across.x.add(big.r.sub(.5).mul(1.5).mul(v)).add(lump.g.sub(.5).mul(.8).mul(sqrt(v.max(0)))), wide = mix(float(.24), float(.66), smoothstep(0, .55, v)), torn = lump.b.mul(.7).add(big.b.mul(.4)).add(lump.a.mul(.2));
            const f = float(1).sub(abs(x).div(wide)).add(torn.sub(.68).mul(v.mul(3).add(.3))).sub(v.mul(v).mul(1.05)).max(0).mul(fall(.75, 1, abs(across.x))).mul(fall(.86, 1, v)).mul(smoothstep(0, .04, v)), hot = f.mul(float(1.3).sub(v.mul(.72)));
            const c = mix(vec3(.26, .07, .006), vec3(.85, .28, .024), smoothstep(.03, .3, hot)).toVar(); c.assign(mix(c, vec3(1.7, .74, .1), smoothstep(.26, .68, hot))); c.assign(mix(c, vec3(2.9, 2, .85), smoothstep(.72, 1.25, hot)));
            const cover = smoothstep(.01, .15, f).mul(vShow.x).mul(vShow.w); out.assign(vec4(c.mul(cover), cover.mul(smoothstep(.03, .42, f)).mul(.75)));
          }).ElseIf(vWhat.x.lessThan(2.5), () => {
            const a = abs(vForm.x), b = abs(vForm.y), streak = big.r.mul(1.5).sub(.25).max(0), dusty = lump.g.mul(.7).add(lump.a.mul(.5)).add(.35);
            // (the blade itself, and a haze that it lights on either side)
            const body = exp(a.mul(a).mul(-3)).mul(streak.mul(streak).mul(1.25).add(.07)).add(fall(.1, 2.05, a).pow(2).mul(.075)).mul(fall(.5, 1.25, b)).mul(dusty);
            // (it ends softly at both ends: the slices would draw lines where they meet the ground)
            out.assign(vec4(vec3(.9, .97, 1).mul(body).mul(vShow.x).mul(smoothstep(0, .16, vShow.y)).mul(fall(.982, .9965, vShow.y)), 0));
          }).Else(() => {
            // a heavy head, fingers before it, a tail of threads; as it thins it opens along its length
            const v = vWhat.y, threads = lump.g.mul(.7).add(big.g.mul(.55)).sub(.6), half = mix(float(.16), float(.85), smoothstep(0, .8, v)).mul(sqrt(fall(.68, 1, v.add(threads.mul(.34))).max(0))), d = float(1).sub(abs(across.x.add(big.r.sub(.5).mul(.7).mul(float(1).sub(v)))).div(half.max(.02))).add(threads.mul(mix(float(3), float(1.3), v))).sub(vForm.y);
            const cover = smoothstep(0, .09, d).mul(fall(.8, 1, abs(across.x))).mul(smoothstep(0, .05, v)).mul(vShow.x), thick = smoothstep(0, .5, d);
            // (black in its depth, dark red where light comes through it, wet along its folds)
            const wet = smoothstep(.58, .7, lump.g).mul(thick), c = mix(vec3(.085, .0045, .003), vTone.rgb, thick).add(COLD.mul(wet).mul(.07));
            out.assign(vec4(mix(fogColor, c, vShow.w).mul(cover), cover));
          });
          return out;
        })();
      });
    }
    // Everything that keeps its place in the buffer for good.
    function arrangeSoft() {
      const deal = P.dice(55), D = (a, b) => a + deal() * (b - a), each = (room, fn) => { for (let i = 0, n = soft.many[room]; i < n; i++) fn(soft.from[room] + i, i, n); }; settle(soft);
      each('mist', (at, i) => { const lies = i % 2; put(soft, at, (i * .7548777 + .13) % 1, (i * .5698403 + .71) % 1, lies ? D(18, 32) : D(24, 46), D(2.4, 5.4), deal(), D(-.16, .16), lies, D(-.6, .6), MIST, 0, 0, 0); });
      each('wisps', (at, i) => put(soft, at, 0, 0, 0, 0, deal(), i % tier.lamps, 0, 0, WISP, 0, 0, 0));
      each('puffs', at => put(soft, at, 0, 0, 0, 1, 0, 0, 0, OLD, PUFF, 0, 1, 0));
      each('wave', (at, i, n) => put(soft, at, (i + D(-.2, .2)) / n * Math.PI * 2, deal(), 6 / n, 0, 0, 0, 0, 0, WAVE, 0, 0, 0));
      each('curtains', at => put(soft, at, 0, 1, 0, 1, OLD, 0, 1, 0, CURTAIN, 0, 0, 0));
      each('sheets', (at, i, n) => { const a = (i + D(-.3, .3)) / n * Math.PI * 2, e = D(-.5, .75), c = Math.cos(e); put(soft, at, Math.cos(a) * c, Math.sin(e), Math.sin(a) * c, D(8, 19), deal(), D(3, 9.5), 0, 0, SHEET, 0, 0, 0); });
      each('smoke', (at, i) => put(soft, at, 0, 0, 1.3, 0, deal(), i, 0, 0, SMOKE, 0, 0, 0));
      each('fire', (at, i) => { const j = i % tier.tongues; put(soft, at, j ? D(-.2, .2) : 0, j ? D(-.2, .2) : 0, j ? 1.15 : 1.5, j ? 3.9 : 5.4, deal(), i / tier.tongues | 0, 0, 0, FIRE, 0, 0, 0); });
      // (two ranks of dust, the farther one first; a tier with fewer cards has wider ones)
      each('wall', (at, i, n) => { const m = Math.ceil(n / 2), back = i < m, w = 128 / m; put(soft, at, (i % m + .5 - m / 2) * w + D(-3, 3), back ? D(17, 24) : D(5, 9), w * 2.1, back ? D(30, 40) : D(17, 27), deal(), 0, 0, 0, WALL, 0, 0, 0); });
      each('shaft', (at, i, n) => put(soft, at, 1 - (i + .5) / n * 2, 1 / n, 0, 0, 0, 0, 0, 0, SHAFT, 0, 0, 0));
    }

    /* ---------- glows ---------- */
    // Light with no body, and shade. iC.x: kind.
    //   lamp    iA: x, y, z, size; iB: colour, seed; iC: how `live` it is, how much it flickers
    //   vent    iC: which, 1 if it lies on the ground
    //   ring    iA, iB: the numbers of the drop that makes it
    //   flare   iA: x, y, z, size; iB: colour, second it was born; iC: 1 if it lies on the ground, seconds it lives
    //   shade   iA: x, y, z, size; iB: second its piece lets go, how dark
    //   day     iC: 0 at the tear, 1 over the Stair, 2 on the ground there
    let glows = null;
    function makeGlows() {
      const off = property('vec3', 'airGlowOff'), pull = property('float', 'airGlowPull'), vGlow = varyingProperty('vec4', 'vAirGlow'), vShape = varyingProperty('vec2', 'vAirShape'), vSpot = varyingProperty('vec3', 'vAirSpot');
      glows = draw('glows', strip(1), veil(), 5, [['shade', t => t.rocks], ['lamps', t => t.halos], ['rings', t => t.drops], ['flares', () => FLARES * 2], ['vents', t => t.vents * 2], ['day', () => 3]], m => {
        m.positionNode = Fn(() => {
          const k = iC.x, q = positionGeometry.xy, at = vec3(iA.xyz).toVar(), size = float(iA.w).toVar(), light = vec4(0).toVar(), shape = float(0).toVar(), lies = float(0).toVar(), alive = float(1).toVar();
          If(k.lessThan(LAMP + .5), () => {
            const away = length(at.sub(uEye)), beat = live ? mix(float(1), live(at.add(uOrigin)), iC.y) : float(1), s = iB.w.mul(40);
            const flick = sin(T.mul(9.1).add(s)).mul(.1).add(sin(T.mul(14.7).add(s.mul(1.7))).mul(.07)).add(sin(T.mul(3.3).add(s.mul(.6))).mul(.08)).mul(iC.z).add(1), bow = float(1).sub(blow(at.xz).mul(.75).min(.85));
            light.assign(vec4(iB.rgb.mul(beat).mul(flick).mul(bow).mul(fall(HALO_FAR - 14, HALO_FAR - 1, away)).mul(smoothstep(size.mul(.15), size.mul(.6).add(.3), away)).mul(seen(away, float(.8))), 0));
          }).ElseIf(k.lessThan(VENT + .5), () => {
            const e = uVent.element(int(iC.y.add(.5))), b = burst(e.w), flat = iC.z.greaterThan(.5), f = sin(T.mul(31).add(iC.y)).mul(.12).add(sin(T.mul(47).add(iC.y.mul(3))).mul(.08)).add(.85), I = b.y.mul(f).add(b.x.mul(b.x).mul(.12)).add(b.z.mul(.1)), away = length(e.xz.sub(uEye.xz));
            at.assign(vec3(e.x, select(flat, e.y.add(.06), e.y.add(b.y.mul(2.1)).add(.3)), e.z)); size.assign(iA.w); alive.assign(smoothstep(0, .002, I).mul(fall(100, 125, away))); lies.assign(iC.z); shape.assign(iC.z);
            light.assign(vec4(select(flat, vec3(1, .47, .12).mul(1.05), vec3(1, .56, .2).mul(.36)).mul(I).mul(seen(away, float(.7))), 0));
          }).ElseIf(k.lessThan(RING + .5), () => {
            const d = dropAt(iA, iB), t = d.t.sub(DROP_TIME), wet = plain && plain.masks ? smoothstep(.3, .62, textureLevel(plain.masks.b, d.at.div(WINDOW), 0).g) : float(.6);
            at.assign(vec3(d.at.x, .05, d.at.y)); size.assign(sqrt(t.max(0)).mul(.75).add(.05)); alive.assign(smoothstep(0, .01, t).mul(fall(.12, .95, t)).mul(d.on).mul(wet)); lies.assign(1); shape.assign(2);
            light.assign(vec4(COLD.mul(.9).add(lampAt(d.at).mul(1.6)).mul(alive), 0));
          }).ElseIf(k.lessThan(FLARE + .5), () => {
            const t = T.sub(iB.w).div(iC.z), up = smoothstep(0, .06, t), I = up.mul(exp(t.max(0).mul(-3.4))).mul(fall(.75, 1, t)), away = length(at.sub(uEye));
            alive.assign(smoothstep(0, .001, I)); size.mulAssign(up.mul(.4).add(.6)); lies.assign(iC.y); shape.assign(iC.y); light.assign(vec4(iB.rgb.mul(I).mul(seen(away, float(.6))), 0));
          }).ElseIf(k.lessThan(SHADE + .5), () => {
            // the shadow of what is coming: wide and faint at first, small and black as it arrives, then what lies in it
            const t = T.sub(iB.x), k0 = t.div(DOWN).clamp(0, 1); alive.assign(smoothstep(0, .1, t).mul(fall(.9, 1.5, t.sub(DOWN)))); size.assign(iA.w.mul(mix(float(2.1), float(1.25), k0))); lies.assign(1); shape.assign(3);
            light.assign(vec4(0, 0, 0, k0.mul(k0).mul(.8).add(.08).mul(alive).mul(iB.y)));
          }).Else(() => {
            const close = uFoot.z, mouth = iC.y.lessThan(.5), flat = iC.y.greaterThan(1.5);
            at.assign(select(mouth, uTop.xyz, vec3(uFoot.x, select(flat, float(.09), float(7)), uFoot.y))); size.assign(select(mouth, float(54), select(flat, float(74), mix(float(46), float(96), close)))); alive.assign(smoothstep(0, .002, uTop.w)); lies.assign(select(flat, float(1), float(0)));
            light.assign(vec4(vec3(.86, .95, 1).mul(uTop.w).mul(select(mouth, float(.26), select(flat, float(.7), close.mul(close).mul(1.4).add(.3)))), 0));
          });
          size.mulAssign(smoothstep(0, .001, alive));
          const flat = lies.greaterThan(.5), dist = length(at.sub(uEye)).max(.1);
          off.assign(select(flat, vec3(0), vec3(q.mul(size), 0)));
          // a glow is drawn nearer than it is, so that the wall behind it and the wax under it do not cut it; a hair is enough on the ground
          pull.assign(select(flat, float(.985), float(1).sub(size.mul(.3).div(dist).min(.6))));
          // (toward the floor it dies away by itself)
          vGlow.assign(light); vShape.assign(vec2(shape, select(flat, float(9), at.y.add(q.y.mul(size)).div(max(size.mul(.15), .35))))); const place = at.add(select(flat, vec3(q.x.mul(size), 0, q.y.mul(size)), vec3(0))); vSpot.assign(place);
          return place;
        })();
        m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off).mul(pull);
        m.colorNode = Fn(() => {
          const p = uv().sub(.5).mul(2), r = p.length(), edge = float(1).sub(r).max(0), k = vShape.x, mottle = texture(field, vSpot.xz.mul(.11)).g.mul(.8).add(texture(field, vSpot.xz.mul(.37)).a.mul(.5)).add(.25).toVar();
          const halo = float(1).div(r.mul(r).mul(55).add(1)).mul(1.35).mul(edge.mul(edge)), pool = float(1).div(r.mul(r).mul(18).add(1)).mul(smoothstep(0, .6, edge)).mul(mottle);
          const ring = smoothstep(.76, .9, r).mul(fall(.9, 1, r)).add(smoothstep(.4, .52, r).mul(fall(.52, .66, r)).mul(.28)), shade = smoothstep(0, .7, edge);
          return vGlow.mul(select(k.lessThan(.5), halo.mul(smoothstep(0, 1, vShape.y)), select(k.lessThan(1.5), pool, select(k.lessThan(2.5), ring, shade))));
        })();
      });
    }
    function arrangeGlows() {
      const deal = P.dice(33), each = (room, fn) => { for (let i = 0; i < glows.many[room]; i++) fn(glows.from[room] + i, i); }; settle(glows);
      each('shade', at => put(glows, at, 0, 0, 0, 0, OLD, 0, 0, 0, SHADE, 0, 0, 0));
      each('rings', at => put(glows, at, deal(), deal(), deal(), 0, deal(), 0, 0, 0, RING, 0, 0, 0));   // (the same numbers, in the same order, as the drops among the motes)
      each('flares', (at, i) => put(glows, at, 0, 0, 0, 0, 0, 0, 0, OLD, FLARE, i % 2, 1, 0));
      each('vents', (at, i) => put(glows, at, 0, 0, 0, i % 2 ? 13 : 9, 0, 0, 0, 0, VENT, i >> 1, i % 2, 0));
      each('day', (at, i) => put(glows, at, 0, 0, 0, 0, 0, 0, 0, 0, DAY, i, 0, 0));
    }

    /* ---------- small things ---------- */
    // iC.x: kind, iC.w: how full the air must be before this one is there.
    //   in the air     iA: place in its box 0..1 and a phase; iB: four numbers of its own
    //   moth, wax, ember, spark    iC.y: which of the nearest lamps, fires, vents
    //   thrown         iA: x, y, z, size; iB: velocity, second it was thrown; iC.y: stone, blood or a spark
    let motes = null; const BOX = 16;
    function makeMotes() {
      const off = property('vec3', 'airMoteOff'), vCol = varyingProperty('vec4', 'vAirMote'), vKind = varyingProperty('vec2', 'vAirMoteKind');
      const pixel = d => d.mul(2).div(TSL.cameraProjectionMatrix.element(int(1)).y.mul(TSL.screenSize.y.max(1)));   // metres one pixel covers at d
      motes = draw('motes', strip(1), veil(), 7, [['dust', t => t.dust], ['spores', t => t.spores], ['moths', t => t.moths * t.lamps], ['embers', t => t.embers * t.fires], ['drops', t => t.drops], ['wax', t => t.lamps], ['bits', t => t.bits], ['sparks', t => t.sparks * t.vents], ['grit', t => t.grit], ['ash', t => t.ash]], m => {
        m.positionNode = Fn(() => {
          const k = iC.x, q = positionGeometry.xy.mul(2), at = vec3(0).toVar(), col = vec4(0).toVar(), size = vec2(0).toVar(), run = vec3(0).toVar(), tumble = float(0).toVar(), least = float(1).toVar(), shape = float(0).toVar(), eye = uEye.xz;
          If(k.lessThan(DUST + .5), () => {
            // dust hangs everywhere and shows only where a candle or the day finds it
            const rel = round(iA.xy, float(14), uDrift.xy.mul(iB.x.mul(.5).add(.75)), eye), y = fract(iA.z.add(T.mul(iB.y.sub(.5).mul(.014)))).mul(4.4), xz = eye.add(rel).add(vec2(sin(T.mul(.5).add(iA.w.mul(50))), cos(T.mul(.43).add(iA.w.mul(70)))).mul(.3)), away = length(rel), high = y.sub(1.1);
            const lit = lampAt(xz).div(high.mul(high).mul(.12).add(1)).mul(4.5).add(dayAt(xz).mul(1.8)).toVar(), there = smoothstep(iC.w, iC.w.add(.06), uAir.x).mul(fall(5.4, 7, away)).mul(smoothstep(.4, 1.1, away)).mul(smoothstep(0, .3, y)).mul(fall(3.6, 4.4, y)).mul(smoothstep(.02, .08, lit.x.add(lit.z)));
            at.assign(vec3(xz.x, y.add(sin(T.mul(.63).add(iB.z.mul(50))).mul(.16)), xz.y)); size.assign(vec2(iB.z.mul(iB.z).mul(.0065).add(.0028)).mul(smoothstep(0, .01, there)));
            col.assign(vec4(lit.min(vec3(2.4)).mul(there).mul(sin(T.mul(iB.x.add(.6)).add(iA.w.mul(90))).max(0).pow(3).mul(.75).add(.4)), .08));
          }).ElseIf(k.lessThan(SPORE + .5), () => {
            // spores: they shine by themselves, breathe, and go dark near a flame
            const rel = round(iA.xy, float(22), uDrift.xy.mul(.6), eye), y = fract(iA.z.add(T.mul(iB.y.sub(.35).mul(.011)))).mul(7), t = T.mul(iB.x.mul(.2).add(.16)).add(iA.w.mul(60)), xz = eye.add(rel).add(vec2(sin(t), cos(t.mul(.83))).mul(.8)), away = length(rel);
            const dark = fall(.01, .12, lampAt(xz).x), there = smoothstep(iC.w, iC.w.add(.06), uAir.y).mul(fall(8, 11, away)).mul(smoothstep(.8, 2, away)).mul(smoothstep(0, .5, y)).mul(fall(5.6, 7, y)).mul(dark), breath = sin(T.mul(iB.x.mul(.7).add(.5)).add(iA.w.mul(40))).mul(.5).add(.5);
            at.assign(vec3(xz.x, y.add(sin(t.mul(1.7)).mul(.3)), xz.y)); size.assign(vec2(iB.z.mul(iB.z).mul(.016).add(.007)).mul(smoothstep(0, .01, there))); least.assign(1.4);
            col.assign(vec4(mix(vec3(.16, 1.35, 1.15), vec3(.42, 1.15, 1.5), iB.w).mul(breath.mul(breath).mul(1).add(.16)).mul(there), .05));
          }).ElseIf(k.lessThan(MOTH + .5), () => {
            const l = uLamp.element(int(iC.y.add(.5))), c = uLampC.element(int(iC.y.add(.5))), t = T.mul(iB.x.mul(2).add(1.6)).add(iA.w.mul(60)), r = iB.y.mul(iB.y).mul(.75).add(.16);
            at.assign(l.xyz.add(vec3(sin(t).add(sin(t.mul(2.7).add(1)).mul(.45)), sin(t.mul(1.31).add(iB.z.mul(9))).mul(.75).add(.12), cos(t.mul(.87).add(2)).add(cos(t.mul(3.1)).mul(.4))).mul(r)));
            const beat = abs(sin(T.mul(31).add(iA.w.mul(50)))).mul(.8).add(.2), s = iB.w.mul(.01).add(.012); size.assign(vec2(s.mul(beat), s).mul(smoothstep(0, .02, l.w)).mul(fall(20, 28, length(l.xz.sub(eye))))); shape.assign(2);
            col.assign(vec4(c.rgb.mul(float(.34).div(r.mul(1.4).add(.5))).add(COLD.mul(.4)), .85));
          }).ElseIf(k.lessThan(EMBER + .5), () => {
            // sparks climb on a fire's heat and wander off as it leaves them
            const h = uHot.element(int(iC.y.add(.5))), life = fract(T.mul(iB.x.mul(.2).add(.2)).add(iA.w)), a0 = iA.x.mul(6.283), rise = life.pow(.8).mul(iB.y.mul(3.4).add(1.1)), bow = blow(h.xz);
            const swirl = vec2(sin(rise.mul(1.9).add(iB.z.mul(20)).add(T.mul(1.3))), cos(rise.mul(2.1).add(iB.w.mul(20)).sub(T.mul(1.1)))).mul(life.mul(.5).add(.04)), xz = h.xz.add(vec2(cos(a0), sin(a0)).mul(iA.y.mul(.22))).add(swirl);
            at.assign(vec3(xz.x.add(bow.mul(rise)), h.y.add(rise).sub(.1), xz.y)); const s = iB.w.mul(iB.w).mul(.009).add(.004); size.assign(vec2(s, s.mul(iB.z.add(1.1))).mul(smoothstep(0, .02, h.w))); least.assign(1.4);
            col.assign(vec4(mix(vec3(7, 3.3, .75), vec3(1.7, .5, .05), life).mul(fall(.5, 1, life)).mul(smoothstep(0, .05, life)).mul(sin(T.mul(iB.x.mul(20).add(9)).add(iA.w.mul(70))).mul(.3).add(.7)).mul(h.w.min(1)), .1));
          }).ElseIf(k.lessThan(DROP + .5), () => {
            const d = dropAt(iA, iB), y = float(16).sub(d.t.mul(9)).sub(d.t.mul(d.t).mul(4.9)), on = d.on.mul(smoothstep(0, .1, d.t)).mul(fall(DROP_TIME - .02, DROP_TIME, d.t));
            at.assign(vec3(d.at.x, y, d.at.y)); run.y.assign(d.t.mul(-9.8).sub(9)); size.assign(vec2(.0045, .006).mul(smoothstep(0, .01, on))); col.assign(vec4(COLD.mul(1.7).add(lampAt(d.at).mul(1.4)), .2).mul(on));
          }).ElseIf(k.lessThan(WAX + .5), () => {
            // a bead of wax lets go now and then: bright as it falls, dull on the ground
            const l = uLamp.element(int(iC.y.add(.5))), lasts = iB.x.mul(3.6).add(1.4), n = T.div(lasts).add(iA.w), t = fract(n).mul(lasts), a0 = floor(n).mul(2.4).add(iB.y.mul(6)), y = l.y.sub(.08).sub(t.mul(t).mul(4.9));
            at.assign(vec3(l.x.add(cos(a0).mul(.17)), y, l.z.add(sin(a0).mul(.17)))); run.y.assign(t.mul(-9.8)); size.assign(vec2(.0045, .006).mul(smoothstep(0, .02, l.w)).mul(smoothstep(0, .02, y)).mul(fall(9, 14, length(l.xz.sub(eye)))).mul(step01(l.y, .5)));
            col.assign(vec4(uLampC.element(int(iC.y.add(.5))).rgb.mul(1.3), .4));
          }).ElseIf(k.lessThan(BIT + .5), () => {
            // thrown: splinters, blood, sparks. (Written before it happens: until its second comes it has no size.)
            const blood = near(iC.y, BLOOD), hot = near(iC.y, HOT), age = T.sub(iB.w), land = iB.y.add(sqrt(iB.y.mul(iB.y).add(iA.y.mul(19.6)))).div(9.8), t = select(hot, age.max(0), age.clamp(0, land)), drag = select(hot, float(1).sub(exp(t.mul(-2.4))).div(2.4), t), g = select(hot, float(2.2), float(4.9));
            at.assign(vec3(iA.x.add(iB.x.mul(drag)), iA.y.add(iB.y.mul(drag)).sub(t.mul(t).mul(g)).add(select(hot, float(0), iA.w.mul(.4))), iA.z.add(iB.z.mul(drag))));
            run.assign(select(near(iC.y, STONE), vec3(0), vec3(iB.x, iB.y.sub(t.mul(9.8)), iB.z).mul(select(hot, exp(t.mul(-2.4)), float(1)))));
            const on = smoothstep(0, .001, age).mul(select(hot, fall(iC.z.mul(.4), iC.z, age), select(blood, fall(land.sub(.02), land.add(.02), age), fall(2.4, 3.4, age)))); size.assign(vec2(iA.w).mul(select(hot, on, smoothstep(0, .5, on)))); tumble.assign(select(near(iC.y, STONE), float(1), float(0))); shape.assign(tumble); least.assign(select(hot, float(1.4), float(1)));
            col.assign(select(hot, vec4(mix(vec3(7, 3.9, 1.2), vec3(1.7, .5, .05), age.div(iC.z)).mul(on), .1), select(blood, vec4(vec3(.022, .0016, .0014).add(COLD.mul(.05)), 1), vec4(STONY.mul(.6).add(lampAt(at.xz).mul(.5)), 1))));
          }).ElseIf(k.lessThan(SPARK + .5), () => {
            // a vent warns with a spitting of sparks at its lips, then throws them as high as a house
            const e = uVent.element(int(iC.y.add(.5))), b = burst(e.w), life = fract(T.mul(iB.x.mul(.9).add(1.1)).add(iA.w)), warn = smoothstep(0, VENT_TIMES.fire, e.w), on = max(b.y, smoothstep(iC.w, iC.w.add(.08), warn).mul(b.x)).toVar(), a0 = iA.x.mul(6.283), high = mix(iB.y.mul(1).add(.3), iB.y.mul(6).add(2.5), b.y), arc = life.mul(float(2).sub(life));
            const out = life.mul(mix(float(.7), float(1.6), b.y)).mul(iA.y.add(.2)), wob = sin(life.mul(9).add(iB.z.mul(30))).mul(life).mul(.4).mul(b.y); at.assign(vec3(e.x.add(cos(a0).mul(out)).add(wob), e.y.add(arc.mul(high)), e.z.add(sin(a0).mul(out)).sub(wob)));
            run.assign(vec3(cos(a0), high.mul(float(1.6).sub(life.mul(1.6))), sin(a0)).mul(1.4)); on.mulAssign(fall(80, 110, length(e.xz.sub(eye)))); const s = iB.w.mul(iB.w).mul(.012).add(.005); size.assign(vec2(s).mul(smoothstep(0, .02, on))); least.assign(1.4);
            col.assign(vec4(mix(vec3(8, 5, 1.7), vec3(1.8, .55, .05), life).mul(fall(.55, 1, life)).mul(on), .1));
          }).ElseIf(k.lessThan(GRIT + .5), () => {
            // the vault crumbles before it falls: pebbles that patter and hop, and the false stars coming down among them
            const lasts = iB.x.mul(.9).add(1.15), n = T.div(lasts).add(iA.z), c = floor(n), t = fract(n).mul(lasts), star = smoothstep(.79, .8, iB.z), rel = round(fract(iA.xy.add(vec2(c.mul(.7548777), c.mul(.5698403)))), float(34), vec2(0), eye), xz = eye.add(rel), speed = mix(float(18), float(11), star), y0 = mix(float(12), float(9), star), t1 = y0.div(speed), hop = t.sub(t1).max(0);
            const on = smoothstep(iC.w, iC.w.add(.05), uAir.w).mul(fall(13, 17, length(rel))).mul(select(star.greaterThan(.5), fall(.1, .6, hop), fall(.3, .45, hop)));
            at.assign(vec3(xz.x.add(hop.mul(iB.y.sub(.5)).mul(2)), select(t.lessThan(t1), y0.sub(t.mul(speed)), hop.mul(iB.w.mul(2).add(1)).sub(hop.mul(hop).mul(4.9)).max(0)).add(.03), xz.y.add(hop.mul(iB.w.sub(.5)).mul(2))));
            run.y.assign(select(t.lessThan(t1), speed.negate(), float(0)).mul(star.mul(.8).add(.2))); size.assign(vec2(mix(iB.w.mul(iB.w).mul(.022).add(.007), float(.012), star)).mul(smoothstep(0, .01, on))); least.assign(mix(float(1), float(1.5), star));
            col.assign(mix(vec4(STONY.mul(.7).add(lampAt(xz).mul(.7)), 1), vec4(vec3(.35, 1.9, 1.75), .1), star).mul(on)); shape.assign(select(star.greaterThan(.5), float(0), float(1)));
          }).Else(() => {
            // after the burst: pale ash comes down for a long while, a cold spark among it here and there
            const rel = round(iA.xy, float(BOX), uDrift.xy.mul(iB.x.mul(.5).add(.75)), eye), h = float(6.5), y = fract(iA.z.sub(T.mul(iB.y.mul(.04).add(.034)))).mul(h), star = smoothstep(.82, .83, iB.z), xz = eye.add(rel).add(vec2(sin(T.mul(.9).add(iA.w.mul(40))), cos(T.mul(.7).add(iA.w.mul(60)))).mul(.35));
            const on = smoothstep(iC.w, iC.w.add(.06), uAir.z).mul(fall(6, 8, length(rel))).mul(smoothstep(0, .3, y)).mul(fall(h.sub(1.5), h, y)); at.assign(vec3(xz.x, y, xz.y)); size.assign(vec2(iB.w.mul(iB.w).mul(.026).add(.011)).mul(smoothstep(0, .01, on)).mul(mix(float(1), float(.45), star)));
            tumble.assign(float(1).sub(star)); shape.assign(tumble); least.assign(mix(float(1), float(1.4), star));
            col.assign(mix(vec4(STONY.mul(1.35).add(lampAt(xz).mul(1.2)).add(dayAt(xz).mul(.6)), .92), vec4(vec3(.2, 1.05, .95).mul(sin(T.mul(2).add(iA.w.mul(90))).mul(.35).add(.65)), .1), star).mul(on));
          });
          // Three ways to turn: tumbling about two axes of its own, drawn out along its flight, or simply facing the eye. None is
          // ever thinner than a pixel: it pales instead of flickering.
          const view = length(at.sub(uEye)), floor0 = pixel(view).mul(.5).mul(least), fast = highp.mul(vec4(run, 0)).xyz.toVar(), quick = length(fast.xy).toVar(), dir = select(quick.greaterThan(.01), fast.xy.div(quick.max(.01)), vec2(0, 1));
          size.assign(size.min(view.mul(.0075))); size.y.addAssign(quick.mul(.011).mul(smoothstep(0, 1e-5, size.x)));
          const grown = size.max(vec2(floor0).mul(smoothstep(0, 1e-5, size.x))), thin = size.x.mul(size.y).div(grown.x.mul(grown.y).max(1e-9)).clamp(.06, 1), a1 = T.mul(iB.y.mul(1.6).add(.7)).add(iA.w.mul(50)), a2 = T.mul(iB.x.mul(1.1).add(.5)).add(iB.z.mul(50));
          const ax = vec3(cos(a1), sin(a1).mul(sin(a2)), sin(a1).mul(cos(a2))), ay = vec3(0, cos(a2), sin(a2).negate()), turned = highp.mul(vec4(ax.mul(q.x.mul(grown.x)).add(ay.mul(q.y.mul(grown.y))), 0)).xyz;
          off.assign(select(tumble.greaterThan(.5), turned, vec3(vec2(dir.y, dir.x.negate()).mul(q.x.mul(grown.x)).add(dir.mul(q.y.mul(grown.y))), 0)));
          vCol.assign(col.mul(thin).mul(seen(view, float(.8))).mul(smoothstep(.35, 1.1, view))); vKind.assign(vec2(shape, iA.w.add(iB.x)));
          return at;
        })();
        facing(m, off);
        m.colorNode = Fn(() => {
          const q = uv().mul(2).sub(1), r = q.length(), k = vKind.x, rough = texture(field, q.mul(.06).add(vKind.y.mul(7))).g.toVar();
          const disc = fall(.1, 1, r), flake = fall(.62, .8, r.add(rough.sub(.5).mul(.9))), wing = fall(.7, 1, length(vec2(abs(q.x).sub(.48).mul(1.9), q.y.sub(abs(q.x).mul(.35)).mul(1.35))));
          return vCol.mul(select(k.lessThan(.5), disc, select(k.lessThan(1.5), flake, wing))).mul(vec4(vec3(select(k.greaterThan(.5).and(k.lessThan(1.5)), q.y.mul(.35).add(rough).add(.45), float(1))), 1));
        })();
      });
    }
    // 1 when a lamp hangs or stands high enough for its wax to be seen falling.
    const step01 = (y, least) => smoothstep(least, least + .1, y);
    function arrangeMotes() {
      const deal = P.dice(34), drops = P.dice(33), each = (room, fn) => { for (let i = 0, n = motes.many[room]; i < n; i++) fn(motes.from[room] + i, i, n); }; settle(motes);
      const lay = (room, kind, slots = 0) => each(room, (at, i, n) => put(motes, at, deal(), deal(), deal(), deal(), deal(), deal(), deal(), deal(), kind, slots ? i % slots : 0, 0, slots ? (i / slots | 0) / (n / slots) * .8 : (i + .5) / n * .94));
      lay('dust', DUST); lay('spores', SPORE); lay('grit', GRIT); lay('ash', ASH);
      lay('moths', MOTH, tier.lamps); lay('embers', EMBER, tier.fires); lay('wax', WAX, tier.lamps); lay('sparks', SPARK, tier.vents);
      each('drops', at => put(motes, at, drops(), drops(), drops(), 0, drops(), 0, 0, 0, DROP, 0, 0, 0));
      each('bits', at => put(motes, at, 0, 0, 0, 0, 0, 0, 0, OLD, BIT, 0, 1, 0));
    }

    /* ---------- the vault's pieces ---------- */
    // iA: x, z, second it lets go, size; iB: which shape, yaw, seed, seconds it lies; iC: how it lies (two tilts), its spin.
    let rocks = null, shapes = null;
    function makeRocks() {
      const ball = new THREE.IcosahedronGeometry(1, 2), n = ball.attributes.position.count, g = new THREE.InstancedBufferGeometry(); shapes = rockTexture(THREE, ball.attributes.position.array); g.setAttribute('position', ball.attributes.position); g.setAttribute('normal', ball.attributes.normal);
      rocks = draw('rocks', g, new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .92 }), 0, [['rocks', t => t.rocks]], m => {
        const vRock = varyingProperty('vec4', 'vAirRock'), vStars = varyingProperty('vec2', 'vAirStars');
        m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
        m.positionNode = Fn(() => {
          const row = int(iB.x.add(.5)).mul(2), corner = int(TSL.vertexIndex).mod(n), p = textureLoad(shapes, ivec2(corner, row)).toVar(), q = textureLoad(shapes, ivec2(corner, row.add(1))).toVar();
          const t = T.sub(iA.z), left = t.sub(DOWN), before = left.min(0), after = left.max(0), jolt = exp(after.mul(-5)).mul(sin(after.mul(14))).mul(step(0, left)).mul(.1);
          const ax = iC.x.add(iC.z.mul(before)).add(jolt), az = iC.y.add(iC.z.mul(before).mul(.6)).sub(jolt.mul(.7)), cx = cos(ax), sx = sin(ax), cz = cos(az), sz = sin(az), cy = cos(iB.y), sy = sin(iB.y);
          const turn = v => { const r = vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z), h = vec3(r.x, r.y.mul(cx).sub(r.z.mul(sx)), r.y.mul(sx).add(r.z.mul(cx))); return vec3(h.x.mul(cy).add(h.z.mul(sy)), h.y, h.z.mul(cy).sub(h.x.mul(sy))); };
          // it falls, strikes, hops once, settles, and in the end goes under in the dust
          const s = iA.w.mul(smoothstep(0, .1, t)).mul(fall(iB.w.add(2.4), iB.w.add(2.5), t)), high = max(0, float(HIGH).sub(t.max(0).mul(RUSH)).sub(t.max(0).mul(t.max(0)).mul(4.9))), hop = abs(sin(after.mul(8))).mul(exp(after.mul(-6.5))).mul(iA.w).mul(.16);
          const y = iA.w.mul(.2).add(high).add(hop).sub(smoothstep(iB.w, iB.w.add(2.4), t).mul(iA.w));
          normalLocal.assign(turn(q.xyz)); vRock.assign(vec4(p.xyz.mul(iA.w), p.w)); vStars.assign(vec2(smoothstep(.45, .8, abs(q.y)).mul(exp(after.mul(-.9))), iB.z));
          return turn(p.xyz.mul(s)).add(vec3(iA.x, y, iA.y));
        })();
        // layered rock, pale along fresh breaks; where it hung as ceiling the glow-worms are still on it, and go out
        const at = vRock.xyz.mul(.21), grain = texture(field, vec2(at.x.add(at.z.mul(.7)), at.y.mul(1.7).add(at.z.mul(.3)))), fine = texture(field, vec2(at.x.sub(at.z).mul(1.6), at.y.mul(2.3).add(at.x.mul(.6))));
        m.colorNode = mix(vec3(.13, .14, .135), vec3(.4, .4, .36), smoothstep(.25, .85, grain.r.mul(.45).add(fine.g.mul(.4)).add(grain.b.mul(.2)))).mul(vRock.w).mul(fine.b.mul(.5).add(.62));
        const worms = texture(field, vec2(at.x, at.z).mul(3.4).add(vStars.y));
        m.emissiveNode = vec3(.16, 1.5, 1.3).mul(smoothstep(.86, .93, worms.a)).mul(vStars.x).mul(2.2);
      });
      rocks.mesh.receiveShadow = false; ball.dispose();
    }
    const step = (edge, v) => select(v.lessThan(edge), float(0), float(1));
    function arrangeRocks() { settle(rocks); for (let i = 0; i < tier.rocks; i++) put(rocks, i, 0, 0, OLD, 0, i % SHAPES, 0, 0, 1, 0, 0, 0, 0); }

    /* ---------- bats ---------- */
    // They hang in the dark over a great lamp until somebody comes to it. Their whole flight is one curve, worked out from the
    // second they let go: out of the lamp's light in a widening screw, then off together. iA: four numbers of its own.
    let bats = null;
    function batGeometry() {
      // Looks along +z. y of `limb`: how far out along a wing (-1..1), 0 the body.
      const pos = [], limb = [], idx = [], v = (x, y, z, w = 0) => { pos.push(x, y, z); limb.push(w); return limb.length - 1; };
      const nose = v(0, .02, .15), tail = v(0, .01, -.13), top = v(0, .055, .03), low = v(0, -.05, .02), l = v(.045, .01, .03), r = v(-.045, .01, .03); idx.push(nose, l, top, nose, top, r, nose, low, l, nose, r, low, tail, top, l, tail, r, top, tail, l, low, tail, low, r);
      for (const s of [1, -1]) {
        const ear = v(s * .03, .1, .1), a = v(s * .02, .04, .1, .02 * s), b = v(s * .03, .02, -.08, .02 * s), wrist = v(s * .24, .06, .13, .45 * s), notch = v(s * .2, .02, -.1, .42 * s), in1 = v(s * .33, .03, -.13, .65 * s), tip = v(s * .5, .03, .01, 1 * s), in2 = v(s * .38, .03, -.05, .75 * s);
        idx.push(top, ear, nose, a, wrist, b, b, wrist, notch, notch, wrist, in1, wrist, tip, in2, wrist, in2, in1);
      }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1)); g.setIndex(idx); return g;
    }
    function makeBats() {
      bats = draw('bats', batGeometry(), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), 1, [['bats', t => t.bats]], m => {
        const vNear = varyingProperty('vec3', 'vAirBat'), limb = attribute('limb', 'float');
        m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
        m.positionNode = Fn(() => {
          const own = T.sub(uFlock.w).sub(iA.x.mul(1.3)).max(0).toVar(), dir = uFlock2.z;
          const path = t => {
            const a = iA.y.mul(6.283).add(t.mul(iA.z.mul(.9).add(2.1)).mul(dir)), r = smoothstep(0, 2.2, t).mul(iA.w.mul(2.6).add(1.6)).add(sin(t.mul(2.3).add(iA.x.mul(40))).mul(.5)).add(.25), off = t.sub(iA.z.mul(1.6).add(3)).max(0), away = off.pow(1.45).mul(3.4);
            return vec3(cos(a).mul(r).add(uFlock2.x.mul(away)), t.mul(1.05).add(sin(t.mul(1.9).add(iA.y.mul(20))).mul(.7)).add(off.mul(1.6)).add(.7).sub(fall(0, .7, t).mul(.9)), sin(a).mul(r).add(uFlock2.y.mul(away)));
          };
          const here = path(own).toVar(), way = path(own.add(.06)).sub(here).toVar(), flat = length(way.xz).max(1e-4), yaw = way.xz.div(flat), tilt = way.y.div(flat).clamp(-1, 1).mul(.6), w = abs(limb), side = TSL.sign(limb), alive = smoothstep(0, .1, own).mul(fall(9.5, 11, own));
          const flap = sin(T.mul(iA.z.mul(8).add(30)).add(iA.x.mul(50)).sub(w.mul(1.1))).mul(.95).add(.15), g = positionGeometry, out = abs(g.x), p = vec3(select(w.greaterThan(.001), side.mul(out).mul(cos(flap)), g.x), g.y.add(sin(flap).mul(out).mul(smoothstep(0, .02, w))), g.z).mul(iA.w.mul(.25).add(.68)).mul(alive);
          const up = vec3(p.x, p.y.sub(p.z.mul(tilt).negate()), p.z), at = vec3(up.x.mul(yaw.y).add(up.z.mul(yaw.x)), up.y, up.z.mul(yaw.y).sub(up.x.mul(yaw.x)));
          // lit from the flame below while they are near it: the skin of the wings lets some through
          const d2 = here.dot(here), glow = float(uFlock2.w).mul(.055).div(d2.mul(.2).add(1)).mul(w.mul(1.3).add(.2)), away = length(here.add(uFlock.xyz).sub(uEye));
          vNear.assign(mix(fogColor, vec3(1, .5, .17).mul(glow).add(COLD.mul(.07)), seen(away, float(.8))));
          return at.add(here).add(uFlock.xyz);
        })();
        m.colorNode = varying(vNear);
      });
    }
    function arrangeBats() { const deal = P.dice(71); settle(bats); for (let i = 0; i < tier.bats; i++) put(bats, i, deal(), deal(), deal(), deal(), 0, 0, 0, 0, 0, 0, 0, 0); }

    /* ---------- lists, read again when the survivor has moved ---------- */
    const origin = { x: 1e9, z: 1e9 }, last = { x: 1e9, z: 1e9, changes: -1, blocks: -1, t: 0 }, share = { marsh: 0, broods: 0, silk: 0, roots: 0, wax: 0 };
    const stats = { draws: 0, triangles: 0, halos: 0, refreshes: 0, refreshMs: 0, worstRefresh: 0 };
    const found = Array.from({ length: MAX.halos }, () => ({ lamp: null, d: 0 })), spare = [], colorOf = P.lampColor || (c => Array.isArray(c) ? c : [1, .52, .16]);
    const seated = new Int32Array(24); let seatedAt = 0;   // the great lamps whose bats have left
    const great = l => (l.reach || 0) >= 14, keyOf = l => Math.round(l.x) * 8192 + Math.round(l.z);
    let lampN = 0, vents = null, ventN = 0, nextFlock = 0; const ventK = new Int16Array(MAX.vents);
    // The nearest burning lamps, nearest first, as many as the tier lets glow.
    function gather(l, ex, ez) {
      if (l.size < .05) return;            // (a light without a source, as those within the Heart: no ball in the air)
      const dx = l.x - ex, dz = l.z - ez, d = dx * dx + dz * dz; if (d > HALO_FAR * HALO_FAR || lampN === tier.halos && d >= found[lampN - 1].d || world.strength(l) <= 0) return;
      let i = lampN < tier.halos ? lampN++ : lampN - 1; const free = found[i]; while (i > 0 && found[i - 1].d > d) { found[i] = found[i - 1]; i--; } found[i] = free; free.lamp = l; free.d = d;
    }
    function refresh(ex, ez) {
      const t0 = performance.now(), active = plain && plain.active, ox = origin.x, oz = origin.z; lampN = 0;
      if (active) { for (const b of active) if (Math.abs(b.x0 + 64 - ex) < 64 + HALO_FAR && Math.abs(b.z0 + 64 - ez) < 64 + HALO_FAR) for (const l of b.lamps) gather(l, ex, ez); }
      else { spare.length = 0; for (const l of world.spots('lamps', ex, ez, HALO_FAR, spare)) gather(l, ex, ez); }
      let near0 = 0, hot = 0;
      for (let i = 0; i < tier.halos; i++) {
        if (i >= lampN) { if (glows.a.array[(glows.from.lamps + i) * 4 + 3] > 0) put(glows, glows.from.lamps + i, 0, 0, 0, 0, 0, 0, 0, 0, LAMP, 0, 0, 0); continue; }
        const l = found[i].lamp, c = colorOf(l.color), k = world.strength(l), reach = l.reach || 7 + 3 * Math.min(2, l.size || 1), v = k * Math.min(1.6, l.power ?? 1), beats = l.live === true ? 1 : +l.live || 0, seed = P.hash(Math.round(l.x * 10), Math.round(l.z * 10), 87, 3), cold = c[2] > c[0], I = (cold ? .05 : reach < 9 ? .15 : .2) * v;
        // (a cold light often hangs in the air without a source: it is a haze there, never a ball)
        put(glows, glows.from.lamps + i, l.x - ox, l.y + .1, l.z - oz, (1.1 + reach * .27) * (cold ? 1.7 : 1), c[0] * I, c[1] * I, c[2] * I, seed, LAMP, beats, beats ? 0 : 1, 0);
        // (what flutters, drips and smokes keeps to flames: not to the Heart's red, not to cold lights)
        const flame = !beats && c[0] > c[2] * 1.5; if (!flame) continue;
        if (near0 < tier.lamps) { lampV[near0].set(l.x - ox, l.y, l.z - oz, v); lampC[near0++].set(c[0], c[1], c[2], reach); }
        if (hot < tier.fires && great(l) && found[i].d < 60 * 60) hotV[hot++].set(l.x - ox, l.y, l.z - oz, v);
      }
      while (near0 < MAX.lamps) lampV[near0++].w = 0; while (hot < MAX.fires) hotV[hot++].w = 0;
      // the vents in reach
      const V = P.VENTS || spare; ventN = 0; if (V !== spare) for (let k = 0; k < V.length && ventN < tier.vents; k++) { const v = V[k], dx = v.x - ex, dz = v.z - ez; if (dx * dx + dz * dz < 125 * 125) ventK[ventN++] = k; }
      for (let i = 0; i < MAX.vents; i++) { if (i >= ventN) { ventV[i].w = 0; continue; } const v = V[ventK[i]]; ventV[i].set(v.x - ox, v.y || 0, v.z - oz, ventV[i].w); }
      P.landAt(ex, ez, share); stats.halos = lampN;
      last.x = ex; last.z = ez; last.changes = world.changes; last.blocks = active ? active.length : 0; last.t = clockV.x;
      const ms = performance.now() - t0; stats.refreshes++; stats.refreshMs = ms; if (stats.refreshes > 1) stats.worstRefresh = Math.max(stats.worstRefresh, ms);
    }
    // One comes up to a great lamp: what hung over it leaves, once for each lamp, and not twice within half a minute.
    function rouse(ex, ez) {
      if (!tier.bats || clockV.x < nextFlock) return;
      for (let i = 0; i < lampN && found[i].d < 13 * 13; i++) {
        const l = found[i].lamp; if (!great(l) || colorOf(l.color)[0] < .9 || l.live) continue; const key = keyOf(l); if (seated.includes(key)) continue;
        seated[seatedAt] = key; seatedAt = (seatedAt + 1) % seated.length; nextFlock = clockV.x + 34; const a = Math.atan2(l.z - ez, l.x - ex) + R(-.7, .7);
        flockV.set(l.x - origin.x, l.y + 1.2, l.z - origin.z, clockV.x); flockV2.set(Math.cos(a), Math.sin(a), rnd() < .5 ? -1 : 1, Math.min(1.4, l.power ?? 1)); tell('bats', l.x, l.y + 2, l.z); return;
      }
    }

    /* ---------- what the story sets off ---------- */
    const soon = Array.from({ length: 24 }, () => ({ t: 0, what: '', x: 0, y: 0, z: 0, k: 0 })); let soonAt = 0;   // sounds that wait for their second
    const later = (t, what, x, y, z, k) => { const s = soon[soonAt]; soonAt = (soonAt + 1) % soon.length; s.t = t; s.what = what; s.x = x; s.y = y; s.z = z; s.k = k; };
    const ready = () => loaded && !!world && origin.x < 1e8;
    function puff(t, x, y, z, vx, vy, vz, size, kind, lasts) { put(soft, next(soft, 'puffs'), x - origin.x, y, z - origin.z, size, vx, vy, vz, t, PUFF, kind, lasts, 0); }
    function bit(t, x, y, z, vx, vy, vz, size, kind, lasts) { put(motes, next(motes, 'bits'), x - origin.x, y, z - origin.z, size, vx, vy, vz, t, BIT, kind, lasts, 0); }
    // A share of what the finest tier throws, at least one.
    const some = n => Math.max(1, Math.round(n * tier.bits / MAX.bits));

    function flare(x, y, z, k = 1) {
      if (!ready()) return; const t = clockV.x, big = Math.sqrt(k), lasts = .5 + big * .7;
      put(glows, next(glows, 'flares'), x - origin.x, y, z - origin.z, 3 + 7 * big, 1.1 * big, .56 * big, .18 * big, t, FLARE, 0, lasts, 0);
      put(glows, next(glows, 'flares'), x - origin.x, .07, z - origin.z, 5 + 11 * big, .62 * big / (1 + y * .12), .29 * big / (1 + y * .12), .075 * big / (1 + y * .12), t, FLARE, 1, lasts, 0);
      for (let n = some(26 * big); n > 0; n--) { const a = rnd() * 6.283, v = R(.5, 3.4) * big; bit(t + rnd() * .1, x, y, z, Math.cos(a) * v, R(.8, 5.2) * big, Math.sin(a) * v, R(.004, .01), HOT, R(.5, 1.5) * (.7 + .3 * big)); }
      if (k >= .3) puff(t + .08, x, y + .2, z, 0, .6, 0, .5 + .7 * big, HOT, 1.4 + big);
    }

    const RUN = 5.4;                                  // seconds a bell's wave runs
    let tollK = 0;
    function toll(x, y, z, k = 1) {
      if (!ready()) return; tollK = k; wave.x = x; wave.z = z; wave.r = 0; tollV.set(x - origin.x, y, z - origin.z, clockV.x);
      const up = y > 3 ? 1 : .4; for (let i = 0, n = some(5); i < n; i++) { const a = i / n * 6.283 + rnd(); puff(clockV.x + rnd() * .1, x + Math.cos(a) * 2, .5, z + Math.sin(a) * 2, Math.cos(a) * 7, 1.2, Math.sin(a) * 7, 1.6 * up + .6, STONE, 2.6); }
    }

    let burstAt = OLD;
    function rupture(x, y, z) {
      if (!ready()) return; const t = burstAt = clockV.x; burstV.set(x - origin.x, y, z - origin.z, t); toll(x, y, z, 1.7);
      // blood in ropes and drops: most of it at once, some while the Heart comes apart
      for (let n = Math.round(tier.bits * .62); n > 0; n--) { const a = rnd() * 6.283, e = R(-.5, 1.2), v = R(3, 17), c = Math.cos(e); bit(t + (rnd() < .7 ? rnd() * .12 : R(.2, 2.6)), x + Math.cos(a) * 3, y + R(-6, 5), z + Math.sin(a) * 3, Math.cos(a) * c * v, Math.sin(e) * v, Math.sin(a) * c * v, .05 + rnd() ** 3 * .34, BLOOD, 1); }
      // the last of its light
      put(glows, next(glows, 'flares'), x - origin.x, y, z - origin.z, 64, 2.1, .13, .07, t, FLARE, 0, 1.5, 0); put(glows, next(glows, 'flares'), x - origin.x, .07, z - origin.z, 90, .5, .03, .016, t, FLARE, 1, 1.5, 0);
      for (let i = 0, n = Math.min(14, tier.puffs >> 1); i < n; i++) { const a = i / n * 6.283 + rnd() * .4, wet = i % 3 === 0; puff(t + rnd() * .25, x + Math.cos(a) * 5, wet ? y + R(-6, 4) : 1.6, z + Math.sin(a) * 5, Math.cos(a) * (wet ? 14 : 22), wet ? 3 : 2.5, Math.sin(a) * (wet ? 14 : 22), wet ? R(3, 4.6) : R(4, 7), wet ? BLOOD : STONE, wet ? 1.7 : R(4, 6.5)); }
    }

    // A piece of the vault lets go over (x, z): everything it will do is written now. great: one the story counts on.
    function slab(x, z, size, great) {
      const t = clockV.x, hit = t + DOWN, i = next(rocks, 'rocks'), lies = great ? 22 : R(8, 12), tilt = great ? .12 : .34;
      put(rocks, i, x - origin.x, z - origin.z, t, size, rnd() * SHAPES | 0, rnd() * 6.283, rnd(), lies, R(-tilt, tilt) + (rnd() < .5 ? Math.PI : 0), R(-tilt, tilt), R(-2.6, 2.6), 0);
      put(glows, glows.from.shade + i, x - origin.x, .06, z - origin.z, size * 2, t, great ? 1 : .6, 0, 0, SHADE, 0, 0, 0);
      const reach = Math.sqrt(size), n = great ? 9 : tier.puffs > 40 ? 3 : 2;
      for (let j = 0; j < n; j++) { const a = j / n * 6.283 + rnd(), v = R(4, 8) * reach; puff(hit + rnd() * .05, x + Math.cos(a) * size * .5, .5, z + Math.sin(a) * size * .5, Math.cos(a) * v, R(.8, 2.6) * reach, Math.sin(a) * v, R(.8, 1.25) * size, STONE, R(1.9, 3.2)); }
      for (let j = some(great ? 30 : 9); j > 0; j--) { const a = rnd() * 6.283, v = R(1.5, 7) * reach * .8; bit(hit + rnd() * .04, x + Math.cos(a) * size * .5, .1, z + Math.sin(a) * size * .5, Math.cos(a) * v, R(2, 7.5) * reach * .7, Math.sin(a) * v, R(.02, .075) * reach, STONE, 1); }
      later(hit, 'slab', x, 0, z, size);
    }
    const curtain = (x, z, wide, k, lasts) => put(soft, next(soft, 'curtains'), x - origin.x, R(38, 52), z - origin.z, wide, clockV.x, rnd(), lasts, k, CURTAIN, 0, 0, 0);
    const fallen = Array.from({ length: 6 }, () => ({ x: 0, z: 0, r: 0, from: 0, till: 0 })); let fallenAt = 0;
    function fall1(x, z, size = 3.4) {
      if (!ready()) return DOWN; slab(x, z, size, true); curtain(x, z, size * 1.3, .8, 3); later(clockV.x + .1, 'grit', x, 6, z, 1);
      const f = fallen[fallenAt]; fallenAt = (fallenAt + 1) % fallen.length; f.x = x; f.z = z; f.r = size * .72; f.from = clockV.x + DOWN; f.till = f.from + 20; return DOWN;
    }

    // The collapse. Where the line stands is the caller's; from its pace follows which row of slabs must let go now to strike
    // as it gets there. The rows are the world's own (P.hash), so partners see the same pieces fall.
    const line = { z: 0, k: 0, t: OLD, speed: 0, row: 0, veil: 0 };
    function front(z, k = 1) {
      if (!ready()) return; const t = clockV.x;
      if (k <= 0) { line.k = 0; return; }
      if (line.k <= 0 || t - line.t > 1.5) { line.speed = 6; line.row = Math.ceil(z / STEP); line.veil = 0; }
      else if (t > line.t) line.speed += (Math.min(16, Math.max(0, (line.z - z) / (t - line.t))) - line.speed) * Math.min(1, (t - line.t) * 2.5);
      line.z = z; line.k = k; line.t = t;
    }
    function crumble(dt, ex, ez) {
      if (line.k > 0 && clockV.x - line.t > 1.5) line.k = 0;             // (nobody moves the line any more)
      if (line.k <= 0) return;
      const till = Math.floor((line.z - line.speed * DOWN) / STEP); let guard = 6;
      for (; line.row > till && guard-- > 0; line.row--) {
        const n = P.hash(line.row, 1, 77, world.seed) < .5 * line.k ? 2 : 1;
        for (let j = 0; j < n; j++) {
          const h = P.hash(line.row, 2 + j, 78, world.seed); let x = (h - .5) * 2 * LANE, z = line.row * STEP + (P.hash(line.row, 2 + j, 79, world.seed) - .5) * 3; const size = 1.1 + P.hash(line.row, 2 + j, 80, world.seed) ** 2 * 2.6;
          if (Math.abs(x - ex) < size + 1 && Math.abs(z - ez) < size + 2) x += x < ex ? -size - 2 : size + 2;                                      // (the line itself is what kills, not a stone out of nowhere)
          slab(x, z, size, false);
        }
      }
      if (line.row > till) line.row = till;
      line.veil -= dt; if (line.veil <= 0) { line.veil = 2.9 / tier.curtains * R(.7, 1.3); const ahead = R(6, 62); curtain(R(-1, 1) * LANE, line.z - ahead, R(2.6, 6), line.k * (1 - ahead / 110), R(2.6, 3.6)); if (rnd() < .3) later(clockV.x + 1, 'grit', R(-9, 9), 5, line.z - ahead, line.k); }
    }

    /* ---------- the Eye, and the Lung ---------- */
    // Two things of places-a.js that move, for stream.move(): drawn over the ones that stand there, a little larger. The Eye
    // rests on one thing, then jumps, as eyes do; between the jumps it drifts after what it watches, slower than one runs.
    const movers = [], still = [], REACH = 420, eyeball = { part: 'eye_ball', x: 0, y: 0, z: 0, s: 1, yaw: 0, tx: 0, tz: 0 }, gaze = { yaw: 0, up: 0, toYaw: 0, toUp: 0, wait: 0, shown: 9 }, lobes = [];
    const turnTo = (a, b) => { const d = b - a; return d - Math.round(d / 6.283185) * 6.283185; };
    // What is near is what is listed: the Eye, the Lung, or nothing.
    function list(what) { if (movers.length === what.length && movers[0] === what[0]) return; movers.length = 0; for (const m of what) movers.push(m); self.moved = true; }
    const eyes = [eyeball];
    function watch(dt, ex, ey, ez) {
      self.moved = false; const E = P.EYE, L = lobes[0], dx = E ? ex - E.x : 1e9, dz = E ? ez - E.z : 1e9;
      if (dx * dx + dz * dz < REACH * REACH) {
        list(eyes); const G = gaze, yaw = E.yaw + Math.max(-E.reach, Math.min(E.reach, turnTo(E.yaw, Math.atan2(dx, dz)))), up = Math.max(-.2, Math.min(.16, Math.atan2(ey - E.y, Math.hypot(dx, dz))));
        G.wait -= dt;
        if (G.wait <= 0) {
          // most jumps go most of the way to the survivor; one in six looks past, at what may stand behind
          const past = rnd() < .16 ? R(-.26, .26) : 0, part = R(.6, .95); G.toYaw = G.yaw + turnTo(G.yaw, yaw) * part + past; G.toUp = G.up + (up - G.up) * part + past * .3; G.wait = past ? R(.5, 1) : R(.7, 2.6);
        }
        const drift = Math.min(1, dt * .22), jump = Math.min(1, dt * 22); G.toYaw += turnTo(G.toYaw, yaw) * drift; G.toUp += (up - G.toUp) * drift; G.yaw += turnTo(G.yaw, G.toYaw) * jump; G.up += (G.toUp - G.up) * jump;
        if (Math.abs(G.yaw + G.up * 1.7 - G.shown) < .004 && !self.moved) return;
        // (the ball turns about its middle, its shape about its foot)
        G.shown = G.yaw + G.up * 1.7; eyeball.yaw = G.yaw; eyeball.tx = -G.up; eyeball.x = E.x + E.r * Math.sin(G.up) * Math.sin(G.yaw); eyeball.z = E.z + E.r * Math.sin(G.up) * Math.cos(G.yaw); eyeball.y = E.y - E.r * Math.cos(G.up); self.moved = true;
      } else if (L && (ex - L.x) ** 2 + (ez - L.z) ** 2 < REACH * REACH) {
        // a breath every eleven seconds, the second lobe a little late
        list(lobes); for (let i = 0; i < lobes.length; i++) { const m = lobes[i], s = m.s0 * (1.026 + .024 * Math.sin(clockV.x * .57 - i * .5)); if (Math.abs(s - m.s) > .0016) { m.s = s; self.moved = true; } }
      } else list(still);
    }

    /* ---------- every frame ---------- */
    const wrap = (v, by) => v - Math.floor(v / by) * by;
    // What was thrown keeps its place in the world when the local origin steps.
    function shift(d, room, dx, dz, flat = false) { const A = d.a.array, from = d.from[room], n = d.many[room], z = flat ? 1 : 2; for (let i = from; i < from + n; i++) { A[i * 4] -= dx; A[i * 4 + z] -= dz; } push(d, from, n); }
    function seat(ox, oz) {
      if (origin.x < 1e8) {
        const dx = ox - origin.x, dz = oz - origin.z; shift(soft, 'puffs', dx, dz); shift(soft, 'curtains', dx, dz); shift(motes, 'bits', dx, dz); shift(glows, 'flares', dx, dz); shift(glows, 'shade', dx, dz); shift(rocks, 'rocks', dx, dz, true);
        tollV.x -= dx; tollV.z -= dz; burstV.x -= dx; burstV.z -= dz; flockV.x -= dx; flockV.z -= dz;
      }
      origin.x = ox; origin.z = oz; originV.set(ox, 0, oz); last.x = 1e9; for (const d of draws) { d.mesh.position.set(ox, 0, oz); d.mesh.updateMatrix(); d.mesh.matrixWorldNeedsUpdate = true; }
    }
    // How much of a buffer is drawn: up to the last room in use. on: whether there is anything at all.
    const until = (d, room) => { d.mesh.geometry.instanceCount = d.n = d.drawn ? d.from[room] + d.many[room] : d.all; }, show = (d, on) => { d.mesh.visible = on || !d.drawn; };
    function day(x, z) { const f = P.STAIR, dx = (x - f.x) / 12, dz = (z - f.z) / 18; return self.crack * Math.min(1, Math.exp(-(dx * dx + dz * dz)) + .5 * ease(200, 15, Math.hypot(x - f.x, z - f.z))); }
    let rested = OLD;                                 // the second the last slab struck or will

    function update(eye, dt) {
      if (!world || !loaded) return;
      dt = Math.min(dt, .1); clockV.x += dt; const t = clockV.x;
      const ox = Math.round(eye.x / WINDOW) * WINDOW, oz = Math.round(eye.z / WINDOW) * WINDOW;
      // (half a window and a bit before the origin moves back, so that a survivor pacing on the line does not move it to and fro)
      if (origin.x > 1e8 || Math.abs(eye.x - origin.x) > WINDOW * .55 || Math.abs(eye.z - origin.z) > WINDOW * .55) seat(ox, oz);
      eyeV.set(eye.x - origin.x, eye.y, eye.z - origin.z);
      if (camera) { const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; sideV.set(e[0] / l, e[2] / l, e[2] / l, -e[0] / l); }
      // The air of this place breathes: it is drawn toward the Heart and let go again, and wanders a little besides.
      const hx = P.HEART.x - eye.x, hz = P.HEART.z - eye.z, hd = Math.hypot(hx, hz) || 1, breath = Math.cos(t * .62) * .24 * Math.min(1, hd / 20), a = t * .017 + Math.sin(t * .043) * 1.4, wx = Math.cos(a) * .1 + hx / hd * breath, wz = Math.sin(a) * .1 + hz / hd * breath;
      driftV.x = wrap(driftV.x + wx * dt, 6400); driftV.y = wrap(driftV.y + wz * dt, 6400); driftV.z = wrap(driftV.z + wx * dt * 1.2, MISTBOX); driftV.w = wrap(driftV.w + wz * dt * 1.2, MISTBOX);

      const blocks = plain && plain.active ? plain.active.length : 0, dx = eye.x - last.x, dz = eye.z - last.z;
      if (dx * dx + dz * dz > 25 || world.changes !== last.changes || blocks !== last.blocks && t - last.t > .4) refresh(eye.x, eye.z);
      rouse(eye.x, eye.z);

      // the wave of a bell: quick at first, slower as it spreads
      const run = t - tollV.w; if (run < RUN) { wave.r = 112 * (1 - Math.exp(-run * .3)); wave.k = tollK * ease(0, .12, run) * Math.exp(-run * .42) * (1 - ease(RUN - 1.4, RUN, run)); } else wave.k = 0;
      gustU.value.set(wave.x, wave.z, wave.r, wave.k);
      crumble(dt, eye.x, eye.z); frontV.x = line.z - origin.z; frontV.y += (line.k - frontV.y) * Math.min(1, dt * 1.4); if (line.k <= 0 && frontV.y < .004) frontV.y = 0; frontV.z = -origin.x;
      const behind = eye.z - line.z; self.choke = frontV.y * ease(-7, 16, behind);
      const shake = frontV.y * Math.max(.25, 1 - Math.max(0, -behind) / 90);

      // the daylight: its light grows as one comes to it
      const S = P.STAIR, far = Math.hypot(eye.x - S.x, eye.z - S.z); topV.set(TEAR.x - origin.x, TEAR.y, TEAR.z - origin.z, clamp01(self.crack)); footV.set(S.x - origin.x, S.z - origin.z, ease(260, 24, far), 0);

      const since = t - burstAt, rain = burstAt > OLD ? ease(1.5, 9, since) * (1 - .6 * ease(60, 140, since)) : 0, k = Math.min(1, dt * .6);
      airV.x = Math.min(1, .72 + shake * .4 + self.crack * .2); airV.y += (Math.min(1, .55 + .45 * Math.max(share.broods || 0, share.silk || 0, share.roots || 0) - .3 * (share.wax || 0)) - airV.y) * k; airV.z = rain; airV.w = shake;
      const damp = Math.max(share.marsh || 0, (share.broods || 0) * .9, (share.roots || 0) * .6, (share.silk || 0) * .55); mistV.x += (.42 + damp * .5 - mistV.x) * k; mistV.y += (.44 - damp * .34 - mistV.y) * k;

      let burning = false;
      for (let i = 0; i < ventN; i++) { const p = vents ? clamp01(vents(ventK[i]) || 0) : 0, was = ventV[i].w; ventV[i].w = p; if (p > 0) burning = true; if (was < VENT_TIMES.fire && p >= VENT_TIMES.fire && p < VENT_TIMES.out) { const v = P.VENTS[ventK[i]]; tell('fire', v.x, v.y || 0, v.z); } }
      for (const s of soon) if (s.t > 0 && t >= s.t) { s.t = 0; tell(s.what, s.x, s.y, s.z, s.k); if (s.what === 'slab') rested = t; }
      watch(dt, eye.x, eye.y, eye.z);

      const dayOn = topV.w > 0, falling = frontV.y > 0;
      until(soft, dayOn ? 'shaft' : falling ? 'wall' : burning ? 'fire' : t - burstV.w < 4 ? 'sheets' : line.k > 0 || t - rested < 8 ? 'curtains' : wave.k > 0 ? 'wave' : 'puffs');
      until(glows, dayOn ? 'day' : burning ? 'vents' : 'flares');
      until(motes, rain > 0 ? 'ash' : falling ? 'grit' : burning ? 'sparks' : 'bits');
      show(rocks, t - rested < 26); show(bats, t - flockV.w < 13);
      let n = 0, tris = 0; for (const d of draws) if (d.mesh.visible) { const g = d.mesh.geometry; n++; tris += d.n * (g.index ? g.index.count : g.attributes.position.count) / 3; } stats.draws = n; stats.triangles = tris;
    }

    /* ---------- coming and going ---------- */
    function arrange() { arrangeSoft(); arrangeGlows(); arrangeMotes(); arrangeRocks(); arrangeBats(); }
    async function load() {
      return loading = loading || (async () => { makeSoft(); makeGlows(); makeMotes(); makeRocks(); makeBats(); arrange(); loaded = true; })();
    }
    // Nothing of the last run is left: no wave, no slab, no daylight.
    function use(w) {
      world = w; origin.x = origin.z = last.x = last.z = 1e9; last.changes = -1; wave.k = line.k = tollK = 0; line.t = rested = burstAt = OLD; tollV.w = burstV.w = flockV.w = OLD; frontV.y = airV.z = airV.w = 0; self.crack = self.choke = 0; vents = null; seated.fill(0); nextFlock = 0;
      for (const s of soon) s.t = 0; for (const f of fallen) f.till = 0; for (const v of ventV) v.w = 0; if (loaded) arrange();
      movers.length = lobes.length = 0; if (P.EYE) { eyeball.part = P.EYE.part; gaze.yaw = gaze.toYaw = P.EYE.yaw; } for (const l of P.LUNG || []) lobes.push({ y: 0, yaw: 0, ...l, s0: l.s || 1 });
    }
    function setQuality(q) { if (q === quality || !TIERS[q]) return; quality = q; tier = TIERS[q]; last.x = 1e9; if (loaded) arrange(); }
    function free() {
      world = null; loaded = false; for (const d of draws) { group.remove(d.mesh); d.mesh.geometry.dispose(); d.mesh.material.dispose(); } draws.length = 0; field.dispose(); if (shapes) shapes.dispose(); if (group.parent) group.parent.remove(group); wave.k = 0; gustU.value.w = 0;
    }
    self = { group, load, use, update, setQuality, free, stats, vents: fn => { vents = fn || null; }, flare, toll, rupture, front, fall: fall1, fallen, day, crack: 0, choke: 0, movers, moved: false, get clock() { return clockV.x; }, hear: null };
    return self;
  }
  P.air = air;
  return P;
});
