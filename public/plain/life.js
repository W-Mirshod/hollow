// The Hollow: everything on the plain of The Eclipse that moves and is not an enemy. Pyres that catch one after another as
// the sun goes, their smoke leaning with the wind, ash and embers in the air, mist in the hollows, crows, the marsh's cold
// lights, moths, leaves, a glint over what is worth walking to, the earth thrown up where a grave opens.
//
// How it stays cheap: six instanced draws carry all of it (heaps, flames, soft things, glows, motes, crows), each with one
// material built at load. What drifts round the eye lives on the GPU: its places are wrapped round the survivor in the
// vertex shader and never written again. Lists (which pyres, which caches) are read from the blocks the plain already
// has, only when the survivor has moved 8 m or new blocks came in. Nothing is allocated while playing.
//
// HollowPlain.life({ THREE, TSL, renderer, scene, camera, land, quality, plain }) ->
//   { group, load(), use(world), update(eye, dt, night), setQuality(q), stats,
//     startle(x, z, r)      crows within r metres of a noise take off (call it on gunshots)
//     burst(x, z, size)     clods and dust where a grave opens
//     splash(x, z, size)    a step in water
//     collected(x, z)       a cache was taken: its glint goes out
//     ring                  { x, z, radius, height }: a circle of fire; height 0 is none
//     loot                  the caches in range that still shine: [{ kind, x, z }], read only
//     heaps(x, z, range, out)  pyres round a point (x, z, burning 0..1 triples), for sound and warmth
//     hear                  set it to fn(what, x, y, z) to give things their sound: 'crows' take off, the 'river' of them
//                           leaves at totality, a 'pyre' near by catches }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const WINDOW = 1024;                               // the local origin steps by the masks' window, as in stream.js
  // heaps: wood drawn as wood. sheets: flame cards in all; near, mid: cards of a fire close by and further off. ribbons:
  // smoke cards, deep: how many to a column close by, mist: cards of mist, puffs: pooled dust. Then the small things: ash, dust and leaves in the air round the
  // eye, embers and the fires that throw them, moths and the lamps they keep to, clods and drops (pooled). Crows in flocks,
  // stream: how many cross the sky at totality. marsh: cold lights. Budgets: 60 k / 40 k / 12 k triangles, 14 / 10 / 6 draws.
  const TIERS = Object.freeze({
    high: Object.freeze({ heaps: 8, heapFar: 250, ring: 150, sheets: 120, near: 9, mid: 4, fires: 46, ribbons: 64, deep: 3, mist: 116, puffs: 40, ash: 900, dust: 240, leaves: 170, embers: 40, hot: 8, moths: 8, lamps: 8, bits: 180, clods: 18, flocks: 5, stream: 340, marsh: 10, loot: 16, shadow: true }),
    medium: Object.freeze({ heaps: 6, heapFar: 205, ring: 110, sheets: 72, near: 7, mid: 3, fires: 32, ribbons: 36, deep: 2, mist: 80, puffs: 28, ash: 520, dust: 150, leaves: 110, embers: 28, hot: 6, moths: 6, lamps: 6, bits: 120, clods: 14, flocks: 4, stream: 200, marsh: 8, loot: 12, shadow: false }),
    low: Object.freeze({ heaps: 3, heapFar: 150, ring: 60, sheets: 26, near: 4, mid: 2, fires: 14, ribbons: 14, deep: 1, mist: 44, puffs: 14, ash: 200, dust: 60, leaves: 50, embers: 18, hot: 4, moths: 4, lamps: 4, bits: 60, clods: 8, flocks: 2, stream: 60, marsh: 5, loot: 8, shadow: false })
  });
  const MAX = TIERS.high, PYRES = 192, REACH = 760;  // pyres remembered at once; metres after which one is forgotten
  const FLOCK = 9, RESIDENT = MAX.flocks * FLOCK;    // crows to a flock
  const small = t => t.ash + t.dust + t.leaves + t.embers * t.hot + t.moths * t.lamps + t.bits;
  // What a small thing is (iC.x), what a soft one is, what a glow is.
  const ASH = 0, EMBER = 1, DUST = 2, LEAF = 3, MOTH = 4, CLOD = 5, DROP = 6;
  const SMOKE = 0, MIST = 1, PUFF = 2;
  const POOL = 0, HALO = 1, THREAD = 2, RING = 3, GLINT = 4, WAR = 5;
  const RINGS = 8, WARS = 3, MOVING = MAX.marsh * 2 + WARS;   // glows written every frame come first, then the rings on water
  // Where a crow can sit: things with a top to stand on.
  const PERCH = new Set(['tomb_a', 'tomb_b', 'tomb_c', 'head_a', 'slab_a', 'slab_b', 'war_stone', 'marble', 'obelisk', 'iron_post', 'skull_pole', 'field_wall', 'rail_fence', 'hay_bale', 'barrel', 'crate', 'stump', 'mooring_post', 'cairn', 'coffin_stack', 'scarecrow', 'sarcophagus']);
  const TREES = new Set(['snag', 'pine_dead_a', 'pine_dead_b', 'pine_dead_c', 'charred_a', 'charred_b', 'tree_a', 'tree_b', 'tree_c', 'gallows_tree', 'windpump', 'chimney', 'crypt', 'mausoleum']);
  const ROT = new Set(['shroud_pile', 'pit_long', 'coffin_stack', 'giant_skull']);   // what flies gather on by day
  const AZ = 24 * Math.PI / 180, UP = 14.5 * Math.PI / 180;   // where the sun stands, west of north and above the horizon (sky.js)
  const LIT = .3, SPREAD = .24;                      // the night at which the first pyre catches, and how long the last one waits

  // A stream of numbers 0..1 (mulberry32; world.js has the same, but stream.js takes its name in the page).
  function numbers(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };

  /* ---------------------------------------------------------------- four tileable fields in one texture */
  // r: broad billows, g: fine billows, b: filaments, a: heaped cells (the cauliflower of thick smoke).
  function fieldTexture(THREE, size = 256) {
    const rnd = numbers(20177), data = new Uint8Array(size * size * 4), out = new Float32Array(size * size);
    const layer = (period, amp, ridge) => {
      const gx = new Float32Array(period * period), gy = new Float32Array(period * period);
      for (let i = 0; i < gx.length; i++) { const a = rnd() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * period, v = y / size * period, ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy, jx = (ix + 1) % period, jy = (iy + 1) % period;
        const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
        const a = iy * period + ix, b = iy * period + jx, c = jy * period + ix, d = jy * period + jx;
        const n0 = gx[a] * fx + gy[a] * fy, n1 = gx[b] * (fx - 1) + gy[b] * fy, n2 = gx[c] * fx + gy[c] * (fy - 1), n3 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
        const n = n0 + (n1 - n0) * sx + (n2 - n0) * sy + (n0 - n1 - n2 + n3) * sx * sy;
        out[y * size + x] += (ridge ? 1 - Math.abs(n) * 2.6 : n) * amp;
      }
    };
    const cells = (period, amp) => {
      const px = new Float32Array(period * period), py = new Float32Array(period * period);
      for (let i = 0; i < px.length; i++) { px[i] = rnd(); py[i] = rnd(); }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * period, v = y / size * period, ix = Math.floor(u), iy = Math.floor(v); let best = 9;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
          const k = ((iy + j + period) % period) * period + (ix + i + period) % period, dx = ix + i + px[k] - u, dy = iy + j + py[k] - v, d = dx * dx + dy * dy;
          if (d < best) best = d;
        }
        out[y * size + x] += (1 - Math.min(1, best)) * amp;
      }
    };
    const keep = c => {
      let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let i = 0; i < out.length; i++) data[i * 4 + c] = (out[i] - lo) / (hi - lo) * 255;
      out.fill(0);
    };
    layer(4, 1); layer(8, .5); layer(16, .25); layer(32, .12); keep(0);
    layer(11, 1); layer(23, .55); layer(47, .3); keep(1);
    layer(6, 1, true); layer(13, .5, true); layer(29, .25, true); keep(2);
    cells(5, 1); cells(11, .5); cells(23, .25); keep(3);
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    return t;
  }

  /* ---------------------------------------------------------------- the pyre's wood */
  // A cord of logs crossed in layers, poles leaned on it, the shrouded dead on top, ash and earth at its foot.
  // color: rgb the thing's own shade; a: how much of it glows once it burns.
  function heapGeometry(THREE) {
    const pos = [], nor = [], st = [], col = [], idx = [], rnd = numbers(4711), R = (a, b) => a + rnd() * (b - a);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), N = new THREE.Vector3();
    // A round thing from a to b, bent, its radius given at each ring; caps closed.
    function rod(ax, ay, az, bx, by, bz, radii, sides, bend, shade, glow, cap) {
      A.set(ax, ay, az); B.set(bx, by, bz); W.subVectors(B, A); const len = W.length(); W.divideScalar(len);
      U.set(Math.abs(W.y) > .8 ? 1 : 0, Math.abs(W.y) > .8 ? 0 : 1, 0).cross(W).normalize(); V.crossVectors(W, U);
      const n = radii.length, first = pos.length / 3, turn = R(0, 6), seed = R(0, 7), bu = R(-bend, bend), bv = R(-bend, bend);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), arch = Math.sin(t * Math.PI);
        C.copy(A).addScaledVector(W, t * len).addScaledVector(U, bu * arch).addScaledVector(V, bv * arch);
        for (let s = 0; s <= sides; s++) {
          const k = s % sides, a = turn + k / sides * Math.PI * 2, lump = 1 + (Math.sin(k * 2.4 + i * 1.7 + seed) * .5 + Math.sin(k * 4.1 + seed * 3) * .5) * .13, r = radii[i] * lump;
          N.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(V, Math.sin(a));
          const x = C.x + N.x * r, y = C.y + N.y * r, z = C.z + N.z * r;
          pos.push(x, Math.max(-.06, y), z); nor.push(N.x, N.y, N.z); st.push(s / sides * .8 + seed, t * len * .35);
          const under = .5 + .5 * clamp01(N.y * .6 + .5), low = .55 + .45 * clamp01(y / 1.1), v = under * low;
          col.push(shade[0] * v, shade[1] * v, shade[2] * v, glow * clamp01(1.35 - y / 1.7) * (.35 + .65 * clamp01(.5 - N.y * .8)));
        }
      }
      for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = first + i * (sides + 1) + s, b = a + sides + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      if (cap) for (const end of [0, n - 1]) {
        const c = pos.length / 3, ring = first + end * (sides + 1), sg = end ? 1 : -1, o = [0, 0, 0];
        for (let s = 0; s < sides; s++) for (let k = 0; k < 3; k++) o[k] += pos[(ring + s) * 3 + k] / sides;
        pos.push(o[0], o[1], o[2]); nor.push(W.x * sg, W.y * sg, W.z * sg); st.push(.5, .5); col.push(cap[0], cap[1], cap[2], glow);
        for (let s = 0; s <= sides; s++) { const j = (ring + s) * 3; pos.push(pos[j], pos[j + 1], pos[j + 2]); nor.push(W.x * sg, W.y * sg, W.z * sg); st.push(.5 + Math.cos(s) * .2, .5 + Math.sin(s) * .2); col.push(cap[0] * .55, cap[1] * .55, cap[2] * .55, glow * .6); }
        for (let s = 0; s < sides; s++) if (end) idx.push(c, c + 1 + s, c + 2 + s); else idx.push(c, c + 2 + s, c + 1 + s);
      }
    }
    const BARK = [[.17, .13, .095], [.13, .105, .08], [.2, .155, .11], [.145, .125, .1]], CUT = [.36, .26, .15], CLOTH = [.44, .4, .32];
    // the cord: five crossed layers, every log its own thickness and lie
    let y = .16;
    for (let l = 0; l < 5; l++) {
      const along = l % 2 === 0, n = along ? 4 : 5, long = along ? 3.3 : 2.15, wide = (along ? 1.6 : 2.7) * (1 - l * .055), r0 = .185 - l * .012;
      for (let i = 0; i < n; i++) {
        const off = (i / (n - 1) - .5) * wide + R(-.07, .07), r = r0 * R(.8, 1.14), h = long / 2 * R(.9, 1.16), slip = R(-.16, .16), skew = R(-.13, .13), yy = y + R(-.025, .03), tip = R(-.05, .05);
        const deep = l < 4 && i > 0 && i < n - 1, radii = deep ? [r * R(.9, 1.1), r * R(.86, 1)] : [r * R(.9, 1.1), r * R(.95, 1.12), r * R(.86, 1)];   // (what lies inside need not bend)
        if (along) rod(-h + slip, yy - tip, off - skew, h + slip, yy + tip, off + skew, radii, 6, .05, BARK[(i + l) % 4], 1, CUT);
        else rod(off - skew, yy - tip, -h + slip, off + skew, yy + tip, h + slip, radii, 6, .05, BARK[(i * 3 + l) % 4], 1, CUT);
      }
      y += r0 * 1.72;
    }
    // the dead on top, wrapped and bound: a head, shoulders, knees, feet
    for (const [z, x, yaw, lift] of [[-.36, .06, .05, 0], [.33, -.1, -.08, .02], [.02, .1, .03, .3]]) {
      const c = Math.cos(yaw), s = Math.sin(yaw), yy = y + .1 + lift, h = .9;
      rod(x - h * c, yy + .02, z + h * s, x + h * c, yy, z - h * s, [.1, .135, .115, .225, .22, .185, .15, .1], 6, .03, lift ? [.4, .36, .29] : CLOTH, .25, CLOTH);
      for (const t of [-.42, .02, .46]) rod(x + t * c - .02, yy, z - t * s, x + t * c + .02, yy, z - t * s, [.212, .205], 6, 0, [.12, .09, .06], .1, null);
    }
    // poles leaned against it, and what has rolled away from it
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + R(-.25, .25), r = R(1.7, 2.1), top = R(1.9, 3.1), over = R(-.55, -.05), k = R(.035, .068);
      rod(Math.cos(a) * r * 1.12, -.03, Math.sin(a) * r * .9, -Math.cos(a) * over, top, -Math.sin(a) * over, [k * 1.25, k, k * .55], 4, .1, BARK[i % 4], .55, null);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + .6, r = R(2, 2.5), t = a + R(.9, 2.2), h = R(.35, .75), k = R(.05, .1); rod(Math.cos(a) * r - Math.cos(t) * h, k * .7, Math.sin(a) * r - Math.sin(t) * h, Math.cos(a) * r + Math.cos(t) * h, k * .7, Math.sin(a) * r + Math.sin(t) * h, [k, k * .95, k * .85], 5, .04, BARK[i % 4], .3, CUT); }
    // the bed of ash, a low uneven cone with a soft rim that dies into the ground
    {
      const first = pos.length / 3, S = 22, rings = [[0, .13], [1.2, .13], [2.05, .05], [2.6, -.035]], ragged = Array.from({ length: S }, (_, s) => .8 + rnd() * .3 + (s % 5 === 2 ? .22 : 0));
      rings.forEach(([r, h], i) => { for (let s = 0; s < S; s++) { const a = s / S * Math.PI * 2, w = r * (i > 1 ? ragged[s] * (i > 2 ? .8 + rnd() * .4 : 1) : 1); pos.push(Math.cos(a) * w * 1.1, h, Math.sin(a) * w * .92); nor.push(0, 1, 0); st.push(Math.cos(a) * w * .4, Math.sin(a) * w * .4); const v = i < 2 ? .06 : i < 3 ? .05 : .042; col.push(v * 1.08, v * .98, v * .8, i === 0 ? .9 : i === 1 ? .75 : i === 2 ? .12 : 0); } });
      for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < S; s++) { const a = first + i * S + s, b = first + i * S + (s + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    return g;
  }

  function life(env) {
    const { THREE, TSL, scene, plain } = env;
    const { Fn, If, attribute, property, varyingProperty, positionGeometry, positionLocal, normalLocal, uv, vec2, vec3, vec4, float, int, mix, sin, cos, abs, max, exp, sqrt, smoothstep, select, texture, textureLevel, varying, uniform, uniformArray, fract, length, reference } = TSL;
    const group = new THREE.Group(); group.name = 'plain-life'; scene.add(group);
    let quality = env.quality || 'high', tier = TIERS[quality] || TIERS.high, world = null, loaded = false, loading = null, self = null;
    const rnd = numbers(90210), R = (a, b) => a + rnd() * (b - a);

    /* ---------- what every shader reads ---------- */
    // (numbers live in the fields of vectors that are written in place: nothing is allocated for them)
    const vector = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
    const clockV = vector(), eyeV = new THREE.Vector3(), windV = vector(.86, .5), driftV = vector(), airV = vector(), mistV = vector();
    const uClock = uniform(clockV), uEye = uniform(eyeV), uWind = uniform(windV), uDrift = uniform(driftV), uAir = uniform(airV), uMist = uniform(mistV);
    const hotV = Array.from({ length: MAX.hot }, () => vector(0, 0, 0, -1)), lampV = Array.from({ length: MAX.lamps }, () => vector(0, -9, 0, -1));
    const uHot = uniformArray(hotV, 'vec4'), uLamp = uniformArray(lampV, 'vec4');   // the nearest fires: x, z, size, seed; lamps and what rots: x, y, z, kind
    const T = uClock.x, NIGHT = uClock.y;            // seconds of life; 0 day .. 1 totality
    const highp = TSL.highpModelViewMatrix || TSL.modelViewMatrix;
    const fogColor = reference('color', 'color', scene.fog), fogDensity = reference('density', 'float', scene.fog), THIN = plain && plain.thin || uniform(.34);
    const seen = (d, thin) => { const k = d.mul(fogDensity).mul(thin); return exp(k.mul(k).negate()); };     // what the fog lets through
    const fall = (a, b, v) => float(1).sub(smoothstep(a, b, v));
    const flat = (node, name) => varying(node, name).setInterpolation('flat');
    const field = fieldTexture(THREE);
    // The light a thing without lights of its own stands in: the haze's colour says how bright the hour is.
    const DAYLIGHT = fogColor.mul(3);
    // A pyre catches when the night passes its own moment: seed 0..1 -> burning 0..1.
    const burning = seed => { const at = seed.mul(SPREAD).add(LIT); return smoothstep(at, at.add(.14), NIGHT); };
    const burningAt = (seed, night) => ease(LIT + seed * SPREAD, LIT + seed * SPREAD + .14, night);
    // Repeats a box of things round the eye: base 0..1, size and what has drifted by in metres. Metres from the eye.
    const round = (base, size, drift, eye) => fract(base.mul(size).add(drift).sub(eye).div(size).add(.5)).sub(.5).mul(size);

    const tell = (what, x, y, z) => { if (self.hear) self.hear(what, x, y, z); };

    /* ---------- draws ---------- */
    const meshes = [];
    const attr = (g, name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); a.window = { start: 0, count: 0 }; g.setAttribute(name, a); return a; };
    // Marks elements from .. from + n for upload (one window an attribute: the smallest that holds all that changed).
    function push(a, from, n) {
      if (n <= 0) return;
      const w = a.window, s = from * 4, e = s + n * 4;
      if (a.updateRanges.length) { const end = Math.max(w.start + w.count, e); w.start = Math.min(w.start, s); w.count = end - w.start; } else { w.start = s; w.count = e - s; a.updateRanges.push(w); }
      a.needsUpdate = true;
    }
    function draw(name, geometry, material, order) {
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.Mesh(geometry, material); m.name = 'life-' + name; material.name = 'life-' + name; material.customProgramCacheKey = () => 'life-' + name;
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); meshes.push(m);
      m.userData.drawn = false; m.onAfterRender = () => { m.userData.drawn = true; };   // (shown until it has been drawn once, so that its pipeline exists)
      return m;
    }
    const count = (d, n) => { d.n = n; d.mesh.geometry.instanceCount = n; };
    // Colour already carries its own cover (alpha 0 adds light, alpha 1 hides what is behind), so one draw holds both kinds.
    const soft = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const strip = rows => { const g = new THREE.PlaneGeometry(1, 1, 1, rows), o = new THREE.InstancedBufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('uv', g.attributes.uv); o.setIndex(g.index); o.instanceCount = 0; return o; };
    // positionNode gives the middle of a thing in local metres; OFF is what its corner adds in the eye's own axes.
    const facing = (m, off) => { m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off); return m; };
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');

    /* ---------- the heaps ---------- */
    // iA: x, z, scale, yaw; iB: seed, how far it is drawn.
    let heap = null;
    function makeHeaps() {
      const g = heapGeometry(THREE), a = attr(g, 'iA', MAX.heaps), b = attr(g, 'iB', MAX.heaps); g.instanceCount = 0;
      const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 }), tint = varying(attribute('color', 'vec4'), 'vTint');
      m.setupPositionView = () => highp.mul(positionLocal).xyz;
      m.positionNode = Fn(() => {
        const c = cos(iA.w), s = sin(iA.w), away = length(iA.xy.sub(uEye.xz)), grow = fall(iB.y.mul(.88), iB.y, away);
        const turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
        normalLocal.assign(turn(normalLocal));
        // burnt wood settles
        const p = turn(positionGeometry.mul(iA.z)).toVar(); p.y.mulAssign(grow.mul(float(1).sub(burning(iB.x).mul(.12))));
        return p.add(vec3(iA.x, 0, iA.y));
      })();
      const burn = flat(burning(iB.x), 'vBurn'), h = varying(positionGeometry.y, 'vHigh'), seed = flat(iB.x, 'vSeed');
      const grain = texture(field, uv().mul(vec2(1.5, .55))), coarse = texture(field, uv().mul(vec2(.7, .9)).add(seed)).r;
      const bark = grain.b.mul(1.1).add(grain.g.mul(.5)).add(.1);
      const wood = tint.rgb.mul(bark).mul(coarse.mul(.7).add(.65));
      m.colorNode = mix(wood, wood.mul(vec3(.16, .14, .13)).add(vec3(.006, .005, .005)), burn);
      m.roughnessNode = float(.94);
      // the coals: cracks in the charred wood breathe; above them the fire's own light lies on everything
      const breath = texture(field, uv().mul(.6).add(vec2(T.mul(.013), T.mul(-.021)).add(seed))).r;
      const crack = smoothstep(.62, .92, grain.b.mul(.62).add(coarse.mul(.36)).add(breath.sub(.45).mul(.7))).mul(tint.a);
      const flick = sin(T.mul(11).add(seed.mul(30))).mul(.09).add(sin(T.mul(17.3).add(seed.mul(50))).mul(.07)).add(.86);
      const char = wood.mul(.3).add(.004);
      m.emissiveNode = mix(vec3(.5, .03, .002), vec3(3.4, .78, .07), crack.mul(crack)).mul(crack).mul(burn).add(char.mul(vec3(2, .54, .1)).mul(burn).mul(flick).mul(fall(-.2, 2.8, h)).mul(smoothstep(.08, .3, h)));
      heap = { mesh: draw('heaps', g, m, 0), a, b, n: 0 };
      heap.mesh.receiveShadow = true; heap.mesh.castShadow = tier.shadow;
    }

    /* ---------- the flames ---------- */
    // Cards that turn to the eye, several to a fire, each tongue rooted at its own place among the logs, so the fire has
    // depth and changes as one walks round it. iA: x, y, z, height; iB: width, seed of the card, seed of the pyre, share of light.
    // The ring of fire at the altar is the same fire laid in a circle, iA.x: angle, iA.z: metres off the circle; where it
    // lies, how wide it is and how high it burns is `ring` (eclipse.js moves it), so it costs the CPU nothing.
    let flames = null, circle = null;
    const ring = { x: 0, z: 0, radius: 0, height: 0 }, ringV = vector(), uRing = uniform(ringV);
    function makeFlames(inRing) {
      const n = inRing ? MAX.ring : MAX.sheets, g = strip(6), a = attr(g, 'iA', n), b = attr(g, 'iB', n), m = soft(), gx = positionGeometry.x, gy = uv().y;
      const burn = inRing ? uRing.w : burning(iB.z), beat = textureLevel(field, vec2(T.mul(.061).add(iB.y.mul(7.7)), iB.y.mul(3.1)), 0).r;
      const tall = iA.w.mul(beat.mul(.62).add(.66)).mul(burn), far = uRing.z.add(iA.z);
      const foot = inRing ? vec2(uRing.x.add(sin(iA.x).mul(far)), uRing.y.add(cos(iA.x).mul(far))) : iA.xz;
      m.positionNode = Fn(() => { const lean = uWind.xy.mul(gy.mul(gy).mul(tall).mul(.2)); return vec3(foot.x.add(lean.x), iA.y.add(gy.mul(tall)), foot.y.add(lean.y)); })();
      facing(m, vec3(gx.mul(iB.x).mul(burn.min(1).mul(.5).add(.5)), 0, 0));
      const off = length(foot.sub(uEye.xz)), vis = flat(vec3(seen(off, THIN).mul(smoothstep(.7, 3.6, off)), iB.w, iB.y), 'vFlame'), size = flat(vec2(iB.x, iA.w), 'vFlameSize');
      m.colorNode = Fn(() => {
        const q = uv(), u = q.x.mul(2).sub(1), v = q.y, s = vis.z.mul(9.7);
        // noise in metres, rising; the finer it is the faster it climbs, and each layer bends the next
        const x0 = u.mul(size.x).mul(.5), y0 = v.mul(size.y);
        const big = texture(field, vec2(x0.mul(.115).add(s), y0.mul(.07).sub(T.mul(.3)))).r;
        const mid = texture(field, vec2(x0.mul(.2).add(s.mul(1.7)).add(big.mul(.2)), y0.mul(.08).sub(T.mul(.47)).add(big.mul(.12))));
        const fine = texture(field, vec2(x0.mul(.5).add(s.mul(2.3)).add(mid.r.mul(.16)), y0.mul(.19).sub(T.mul(.9))));
        const x = u.add(big.sub(.5).mul(1.7).mul(v)).add(mid.g.sub(.5).mul(.7).mul(sqrt(v)));
        const wide = mix(float(.8), float(.16), smoothstep(0, .9, v)).mul(smoothstep(-.25, .16, v)), body = float(1).sub(abs(x).div(wide));
        // how far inside the flame this is: whole at the root, torn into tongues and loose licks above
        const torn = mid.b.mul(.8).add(fine.b.mul(.5)).add(fine.g.mul(.2));
        const f = body.mul(.95).add(torn.sub(.8).mul(v.mul(1.7).add(.75))).sub(v.mul(v).mul(.62)).max(0).mul(fall(.72, 1, abs(u))).mul(fall(.78, 1, v)).mul(smoothstep(0, .1, v.add(fine.g.sub(.5).mul(.14)))).toVar();
        const hot = f.mul(float(1.12).sub(v.mul(.55))).toVar();
        const c = mix(vec3(.17, .007, .0005), vec3(.7, .09, .005), smoothstep(.02, .26, hot)).toVar();
        c.assign(mix(c, vec3(1.28, .28, .018), smoothstep(.2, .52, hot))); c.assign(mix(c, vec3(2.2, .84, .095), smoothstep(.5, .92, hot))); c.assign(mix(c, vec3(2.9, 1.55, .34), smoothstep(.85, 1.3, hot)));
        const cover = smoothstep(.01, .16, f).mul(vis.x).mul(vis.y);
        return vec4(c.mul(cover), cover.mul(smoothstep(.03, .42, f)).mul(.8));
      })();
      const d = { mesh: draw(inRing ? 'ring' : 'flames', g, m, 6), a, b, n: 0 };
      if (!inRing) { flames = d; return; }
      circle = d;
      for (let i = 0; i < n; i++) { const o = i * 4; a.array[o] = (i * .61803 % 1) * Math.PI * 2; a.array[o + 1] = .1; a.array[o + 2] = R(-.6, .6); a.array[o + 3] = R(.7, 1.9); b.array[o] = R(.9, 1.8); b.array[o + 1] = rnd(); b.array[o + 3] = .6; }
      push(a, 0, n); push(b, 0, n); count(circle, tier.ring);
    }

    /* ---------- soft things: smoke, mist, dust ---------- */
    // One ribbon of a card for all of them; each kind works out its own shape in the vertex shader and hands the pixel the
    // same few numbers. iC.x: kind.
    //   smoke  iA: x, y, z, height; iB: seed of the ribbon, seed of the pyre, second it was first seen, share
    //   mist   iA: place in its 256 m box 0..1, width, height; iB: seed, how wet it must be, 1 if it lies on the ground, its turn
    //   puff   iA: x, y, z, size; iB: velocity, second it was born; iC.y: 0 earth, 1 water; iC.z: seconds it lives
    // vSoftForm: how ragged, how thin, how soft its edge is, and how soon it thins out towards the sides of its card (past 1 the
    // billows alone draw the outline, never the card).
    let haze = null, puffAt = 0;
    const SOFT = MAX.ribbons + MAX.mist + MAX.puffs, MISTBOX = 256;
    function makeSoft() {
      const g = strip(14), a = attr(g, 'iA', SOFT), b = attr(g, 'iB', SOFT), c = attr(g, 'iC', SOFT), m = soft();
      const off = property('vec3', 'lifeSoftOff'), vPlace = varyingProperty('vec3', 'vSoftPlace'), vShow = varyingProperty('vec4', 'vSoftShow'), vTone = varyingProperty('vec4', 'vSoftTone'), vForm = varyingProperty('vec4', 'vSoftForm');
      m.positionNode = Fn(() => {
        const u = positionGeometry.x.mul(2), v = uv().y, at = vec3(iA.xyz).toVar(), place = vec3(u, v, 0).toVar(), shown = vec4(0).toVar(), tone = vec4(0).toVar(), form = vec4(1, 0, 1, 1).toVar(), wide = float(0).toVar();
        off.assign(vec3(0));
        If(iC.x.lessThan(.5), () => {
          // a column climbs, leans with the wind and widens; its billows are laid out so that they grow with it
          const t = v.pow(1.35), s = iB.x.mul(17.3), here = burning(iB.y).mul(smoothstep(0, 9, T.sub(iB.z))), tall = iA.w.mul(here.mul(.8).add(.2)), away = length(iA.xz.sub(uEye.xz));
          wide.assign(mix(float(1.25), iA.w.mul(.21), t.pow(.8)));
          const bend = t.pow(1.45).mul(tall).mul(.62), wave = sin(t.mul(7).sub(T.mul(.42)).add(s)).mul(t).mul(wide).mul(.22);
          at.addAssign(vec3(uWind.x.mul(bend).add(uWind.y.mul(wave)), t.mul(tall), uWind.y.mul(bend).sub(uWind.x.mul(wave))));
          place.assign(vec3(u, TSL.log2(t.mul(10).add(1)).mul(1.3).sub(T.mul(.3)).add(s.mul(.37)), s));
          shown.assign(vec4(smoothstep(0, .07, t).mul(fall(.4, 1, t)).mul(here).mul(iB.w).mul(smoothstep(1.5, 5, away)).mul(fall(REACH - 120, REACH - 20, away)), 0, .24, seen(away, THIN)));
          // black where it is thick, a little of the sky in its lumps, the fire's red under it
          tone.assign(vec4(vec3(.0035, .003, .003).add(vec3(.62, .1, .012).mul(fall(-.02, .07, t).pow(2)).mul(here)), 1));
          form.assign(vec4(2.5, t.mul(.32), .52, 1.55));
        }).ElseIf(iC.x.lessThan(1.5), () => {
          // Mist keeps to the wet hollows and thickens as the sun goes. Half of it stands: banks some metres tall, never
          // within 24 m of the eye. Half of it lies: sheets at the height of a shin, which may come close.
          const lies = iB.z.greaterThan(.5), rel = round(iA.xy, select(lies, float(MISTBOX / 2), float(MISTBOX)), uDrift.zw, uEye.xz), mid = uEye.xz.add(rel);
          const wet = plain && plain.masks ? textureLevel(plain.masks.b, mid.div(WINDOW), 0).g : float(.2);
          const thick = smoothstep(uMist.y, uMist.y.add(.4), wet.add(iB.y)).mul(uMist.x).toVar(), there = smoothstep(0, .02, thick);
          const ax = u.mul(iA.z).mul(.5).mul(there), az = v.sub(.5).mul(iA.z).mul(.62).mul(there), c = cos(iB.w), s = sin(iB.w);
          const xz = mid.add(select(lies, vec2(ax.mul(c).add(az.mul(s)), az.mul(c).sub(ax.mul(s))), vec2(0))), away = length(xz.sub(uEye.xz));
          let warm = float(0); for (let i = 0; i < 3; i++) { const h = uHot.element(i), d = h.xy.sub(xz); warm = warm.add(burning(h.w).mul(smoothstep(-.5, 0, h.w)).div(d.dot(d).mul(.012).add(1))); }
          wide.assign(select(lies, float(0), iA.z.mul(.5).mul(there)));
          at.assign(vec3(xz.x, select(lies, iB.x.mul(.3).add(.16), v.mul(iA.w).mul(thick.mul(.6).add(.5)).sub(.12)), xz.y));
          place.assign(vec3(u.mul(1.7), v.mul(select(lies, float(1.6), float(.5))).add(iB.x.mul(9)).add(T.mul(.012)), iB.x.mul(13).add(T.mul(.004))));
          const body = select(lies, sin(v.mul(3.1416)).mul(smoothstep(4, 15, away)).mul(fall(40, 60, away)).mul(.55), smoothstep(0, .3, v).mul(fall(.3, 1, v)).mul(smoothstep(24, 42, away)).mul(fall(104, 127, away)).mul(.92));
          shown.assign(vec4(thick.mul(body), .6, .12, seen(away, float(.8))));
          const grey = fogColor.dot(vec3(.3, .5, .2));
          tone.assign(vec4(mix(fogColor, vec3(.8, 1.04, .98).mul(grey), NIGHT.mul(.55)).mul(NIGHT.mul(.5).add(1.5)).add(vec3(.3, .085, .018).mul(warm)), .25));
          form.assign(select(lies, vec4(1.75, .06, .86, 1), vec4(1.1, .1, 1.05, 1)));
        }).Else(() => {
          // a puff bursts out, slows, spreads and settles
          const age = T.sub(iB.w).div(iC.z), k = float(1).sub(exp(age.mul(iC.z).mul(-2.2))).mul(.45), away = length(iA.xz.sub(uEye.xz)), size = iA.w.mul(sqrt(age.max(0)).mul(1.5).add(.35));
          const live = smoothstep(0, .04, age).mul(fall(.12, 1, age)).mul(smoothstep(.4, 1.6, away));
          at.addAssign(iB.xyz.mul(k)); at.y.addAssign(v.sub(.5).mul(size).mul(1.8));
          wide.assign(size.mul(smoothstep(0, .001, live)));
          place.assign(vec3(u.mul(1.3), v.mul(.95).add(iB.w.mul(.37)).add(iA.x).sub(age.mul(.12)), iB.w.mul(.71).add(iA.w)));
          shown.assign(vec4(live.mul(smoothstep(-.05, .4, at.y)).mul(mix(float(.62), float(.4), iC.y)), 1, .06, seen(away, float(1))));
          tone.assign(vec4(DAYLIGHT.mul(mix(vec3(.115, .09, .066), vec3(.3, .33, .31), iC.y)), .7));
          form.assign(vec4(1.7, .05, .75, 1));
        });
        off.assign(vec3(positionGeometry.x.mul(2).mul(wide), 0, 0));
        vPlace.assign(place); vShow.assign(shown); vTone.assign(tone); vForm.assign(form);
        return at;
      })();
      facing(m, off);
      const across = varying(vec2(positionGeometry.x, positionGeometry.y).mul(2), 'vSoftAcross');
      m.colorNode = Fn(() => {
        const big = texture(field, vec2(vPlace.x.mul(.15).add(vPlace.z), vPlace.y.mul(.33))), lump = texture(field, vec2(vPlace.x.mul(.23).add(vPlace.z.mul(1.3)).add(big.r.sub(.5).mul(.16)), vPlace.y.mul(.6).add(big.g.sub(.5).mul(.1))));
        const core = float(1).sub(across.x.mul(across.x)).sub(across.y.mul(across.y).mul(vShow.y)), n = big.r.mul(.55).add(lump.a.mul(.8)).add(lump.g.mul(.15));
        const d = core.sub(across.x.mul(across.x).mul(vForm.w.sub(1))).mul(1.05).add(n.sub(.86).mul(vForm.x)).sub(vForm.y);
        const cover = smoothstep(.08, vForm.z, d).mul(core.mul(3.3).clamp(0, 1)).mul(vShow.x);
        const lit = vTone.rgb.mul(mix(float(1), lump.a.mul(lump.a).mul(1.6).add(.1), vTone.a)).add(fogColor.mul(lump.a.mul(lump.a)).mul(vShow.z));
        return vec4(mix(fogColor, lit, vShow.w).mul(cover), cover);
      })();
      haze = { mesh: draw('haze', g, m, 4), a, b, c, n: 0 };
      // the mist's places, once and for all
      for (let i = 0; i < MAX.mist; i++) {
        const o = (MAX.ribbons + i) * 4;
        a.array[o] = (i * .7548777 + .13) % 1; a.array[o + 1] = (i * .5698403 + .71) % 1; a.array[o + 2] = i % 2 ? R(18, 32) : R(22, 44); a.array[o + 3] = R(3, 6.4);
        b.array[o] = rnd(); b.array[o + 1] = R(-.16, .16); b.array[o + 2] = i % 2; b.array[o + 3] = R(-.6, .6); c.array[o] = MIST;
      }
      for (let i = 0; i < MAX.puffs; i++) { const o = (MAX.ribbons + MAX.mist + i) * 4; b.array[o + 3] = -1e3; c.array[o] = PUFF; c.array[o + 2] = 1; }
      arrangeSoft();
    }
    // (a tier draws a shorter run of the same buffer: ribbons, then mist and puffs behind them, moved up)
    let mistFrom = 0, puffFrom = 0; const mistSeeds = [];
    function arrangeSoft() {
      const A = haze.a.array, B = haze.b.array, C = haze.c.array;
      if (!mistSeeds.length) for (let i = 0; i < MAX.mist; i++) { const o = (MAX.ribbons + i) * 4; mistSeeds.push([A[o], A[o + 1], A[o + 2], A[o + 3], B[o], B[o + 1], B[o + 2], B[o + 3]]); }
      mistFrom = tier.ribbons; puffFrom = mistFrom + tier.mist; puffAt = 0;
      for (let i = 0; i < tier.mist; i++) { const o = (mistFrom + i) * 4, s = mistSeeds[i]; A[o] = s[0]; A[o + 1] = s[1]; A[o + 2] = s[2]; A[o + 3] = s[3]; B[o] = s[4]; B[o + 1] = s[5]; B[o + 2] = s[6]; B[o + 3] = s[7]; C[o] = MIST; }
      for (let i = 0; i < tier.puffs; i++) { const o = (puffFrom + i) * 4; A[o] = A[o + 1] = A[o + 2] = 0; A[o + 3] = 1; B[o + 3] = -1e3; C[o] = PUFF; C[o + 1] = 0; C[o + 2] = 1; }
      const n = puffFrom + tier.puffs; count(haze, n); push(haze.a, 0, n); push(haze.b, 0, n); push(haze.c, 0, n);
    }

    /* ---------- glows ---------- */
    // Light with no body, all of it added. iA: x, y, z, size; iB: colour, seed; iC: kind, seed of the pyre it burns with
    // (-1: burns anyway; a ring on water: the second it was born), how much of the fog it feels, height over width.
    let glows = null, ringAt = 0;
    const GLOW = MOVING + RINGS + MAX.loot * 2 + MAX.fires * 3;
    function makeGlows() {
      const g = strip(1), a = attr(g, 'iA', GLOW), b = attr(g, 'iB', GLOW), c = attr(g, 'iC', GLOW), m = soft(), q = positionGeometry.xy, kind = iC.x;
      const down = kind.lessThan(.5).or(kind.greaterThan(2.5).and(kind.lessThan(3.5))), age = T.sub(iC.y), ring = kind.greaterThan(2.5).and(kind.lessThan(3.5));
      const lit = select(ring, smoothstep(0, .05, age).mul(fall(.3, 1.5, age)), select(iC.y.lessThan(-.5), float(1), burning(iC.y)));
      const size = iA.w.mul(select(ring, sqrt(age.max(0)).mul(.8).add(.12), float(1))).mul(smoothstep(0, .001, lit));
      m.positionNode = iA.xyz.add(select(down, vec3(q.x.mul(size), 0, q.y.mul(size)), vec3(0, q.y.mul(iC.w).mul(size).mul(select(kind.greaterThan(1.5), float(1), float(0))), 0)));
      // (a hair nearer than it is, so that grass and ruts never cut it)
      const off = select(down, vec3(0), vec3(q.x.mul(size), select(kind.greaterThan(1.5), float(0), q.y.mul(size)), 0));
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off).mul(select(down, float(.985), float(.98)));
      const flick = sin(T.mul(9.1).add(iB.w.mul(40))).mul(.1).add(sin(T.mul(14.7).add(iB.w.mul(70))).mul(.07)).add(sin(T.mul(3.3).add(iB.w.mul(20))).mul(.08)).add(.8);
      // (what shines over a cache goes out as one comes up to it: by then one sees the thing itself)
      const away = length(iA.xz.sub(uEye.xz)), shines = kind.greaterThan(1.5).and(kind.lessThan(2.5)).or(kind.greaterThan(3.5).and(kind.lessThan(4.5)));
      const light = varying(iB.xyz.mul(select(iC.y.lessThan(-.5).or(ring), float(1), flick)).mul(lit).mul(seen(away, iC.z)).mul(select(shines, smoothstep(2, 7, away), float(1))), 'vGlow'), what = flat(vec2(kind, iB.w), 'vGlowKind'), at = varying(iA.xz.add(select(down, q.mul(size), vec2(0))), 'vGlowAt');
      m.colorNode = Fn(() => {
        const p = uv().sub(.5).mul(2), r = p.length(), edge = float(1).sub(r).max(0), k = what.x;
        const mottle = texture(field, at.div(8)).g.mul(.7).add(texture(field, at.mul(.4)).g.mul(.6)).add(.2);
        // on the ground: how light falls round a fire a man's height off it; before the eye: the lit haze round it
        const pool = float(1).div(r.mul(r).mul(22).add(1)).mul(smoothstep(0, .6, edge)).mul(mottle), halo = edge.pow(3).mul(.5).add(edge.pow(9));
        // over a cache: a thread of dust in a light that has no lamp, and a spark that comes and goes
        const motes = texture(field, vec2(p.x.mul(.09).add(what.y), uv().y.mul(.55).sub(T.mul(.035)).add(what.y))).a;
        const thread = float(1).sub(abs(p.x)).max(0).pow(2.4).mul(fall(-.7, 1, p.y)).mul(smoothstep(-1, -.8, p.y)).mul(motes.mul(motes).mul(1.5).add(.2)).mul(mix(float(.72), float(.3), NIGHT));
        const star = edge.pow(2).mul(float(.02).div(abs(p.x).mul(abs(p.y)).add(.02))).add(edge.pow(8)).mul(sin(T.mul(1.9).add(what.y.mul(30))).max(0).pow(6).add(.12));
        const wave = smoothstep(.7, .86, r).mul(fall(.86, 1, r)).add(smoothstep(.3, .46, r).mul(fall(.46, .6, r)).mul(.45)).mul(mottle), war = edge.mul(edge).mul(edge.mul(-2).add(3));
        return vec4(light.mul(select(k.lessThan(.5), pool, select(k.lessThan(1.5), halo, select(k.lessThan(2.5), thread, select(k.lessThan(3.5), wave, select(k.lessThan(4.5), star, war)))))), 0);
      })();
      glows = { mesh: draw('glows', g, m, 5), a, b, c, n: 0 };
      for (let i = 0; i < RINGS; i++) { const o = (MOVING + i) * 4; c.array[o] = RING; c.array[o + 1] = -1e3; c.array[o + 2] = 1; a.array[o + 3] = 1; }
    }

    /* ---------- small things: ash, embers, dust, leaves, moths, clods, drops ---------- */
    // iC.x: kind, iC.w: how full the air must be before this one is there.
    //   air      iA: place in its box 0..1 and a phase; iB: four numbers of its own
    //   ember    iC.y: which of the nearest fires; moth: which lamp
    //   thrown   iA: x, y, z, size; iB: velocity, second it was thrown
    let motes = null, bitsFrom = 0, bitAt = 0;
    const BOX = 16;                                  // metres (goes into the window a whole number of times: no jump when the origin steps)
    function makeMotes() {
      const N = small(MAX), g = strip(1), a = attr(g, 'iA', N), b = attr(g, 'iB', N), c = attr(g, 'iC', N), m = soft();
      const off = property('vec3', 'lifeMoteOff'), vCol = varyingProperty('vec4', 'vMote'), vKind = varyingProperty('vec2', 'vMoteKind');
      const pixel = d => d.mul(2).div(TSL.cameraProjectionMatrix.element(int(1)).y.mul(TSL.screenSize.y.max(1)));   // metres one pixel covers at d
      m.positionNode = Fn(() => {
        const kind = iC.x, q = positionGeometry.xy.mul(2), at = vec3(0).toVar(), col = vec4(0).toVar(), size = vec2(0).toVar(), ax = vec3(0).toVar(), ay = vec3(0).toVar(), tumble = float(0).toVar(), least = float(1).toVar();
        const eye = uEye.xz;
        If(kind.lessThan(.5), () => {
          // ash comes down slowly, turning; by night some of it still burns
          const h = float(5.6), rel = round(iA.xy, float(BOX), uDrift.xy.mul(iB.x.mul(.5).add(.75)), eye), y = fract(iA.z.sub(T.mul(iB.y.mul(.05).add(.036)))).mul(h);
          const sway = vec2(sin(T.mul(.9).add(iA.w.mul(40))), cos(T.mul(.7).add(iA.w.mul(60)))).mul(.35);
          at.assign(vec3(eye.x.add(rel.x).add(sway.x), y, eye.y.add(rel.y).add(sway.y)));
          const there = smoothstep(iC.w, iC.w.add(.06), uAir.x).mul(fall(6, 8, length(rel))).mul(smoothstep(0, .3, y)).mul(fall(h.sub(1.5), h, y)), glow = smoothstep(.79, .8, iB.z.add(uAir.w.mul(.14))).mul(smoothstep(.35, .8, NIGHT));
          size.assign(vec2(iB.w.mul(iB.w).mul(.022).add(.011)).mul(smoothstep(0, .01, there)).mul(mix(float(1), float(.7), glow))); least.assign(mix(float(1), float(1.5), glow));
          const pulse = sin(T.mul(iB.x.mul(3).add(2)).add(iA.w.mul(90))).mul(.35).add(.65);
          col.assign(mix(vec4(DAYLIGHT.mul(vec3(.34, .33, .31)).add(vec3(.034, .04, .042).mul(NIGHT)).mul(iB.z.mul(.7).add(.5)).add(vec3(.004)), .92), vec4(vec3(5.5, 1.25, .16).mul(pulse), .3), glow).mul(there));
          tumble.assign(1);
        }).ElseIf(kind.lessThan(1.5), () => {
          // embers tear off the fire, climb on its heat and bend away downwind
          const h = uHot.element(int(iC.y.add(.5))), fire = burning(h.w).mul(smoothstep(-.5, 0, h.w)), life = fract(T.mul(iB.x.mul(.16).add(.17)).add(iA.w)), a0 = iA.x.mul(6.283), rise = life.pow(.8).mul(iB.y.mul(8).add(3.5));
          const swirl = vec2(sin(rise.mul(.9).add(iB.z.mul(20)).add(T.mul(1.3))), cos(rise.mul(1.1).add(iB.w.mul(20)).sub(T.mul(1.1)))).mul(life.mul(1.1).add(.1));
          const xz = h.xy.add(vec2(cos(a0), sin(a0)).mul(iA.y.mul(1.2))).add(swirl).add(uWind.xy.mul(life.mul(life).mul(5.5)));
          at.assign(vec3(xz.x, rise.add(1), xz.y));
          const s = iB.w.mul(iB.w).mul(.02).add(.008); size.assign(vec2(s, s.mul(iB.z.mul(1.1).add(1.1))).mul(fire));
          col.assign(vec4(mix(vec3(9, 3.3, .55), vec3(2.4, .22, .012), life).mul(fall(.55, 1, life)).mul(smoothstep(0, .05, life)).mul(sin(T.mul(iB.x.mul(20).add(9)).add(iA.w.mul(70))).mul(.3).add(.7)).mul(fire), .15));
          least.assign(1.5);
        }).ElseIf(kind.lessThan(2.5), () => {
          // dust in the slant light of the day, and among it down from thistles, sailing
          const down = smoothstep(.86, .87, iB.w), h = float(5), rel = round(iA.xy, float(BOX), uDrift.xy.mul(mix(iB.x.mul(.2).add(.12), iB.x.mul(.4).add(1), down)), eye);
          const y = fract(iA.z.add(T.mul(iB.y.sub(.5).mul(.018)))).mul(h);
          at.assign(vec3(eye.x.add(rel.x).add(sin(T.mul(.5).add(iA.w.mul(50))).mul(.3)), y.add(sin(T.mul(.63).add(iB.z.mul(50))).mul(.2)).add(.1), eye.y.add(rel.y).add(cos(T.mul(.43).add(iA.w.mul(70))).mul(.3))));
          const there = smoothstep(iC.w, iC.w.add(.08), uAir.y).mul(fall(5.5, 8, length(rel))).mul(smoothstep(.5, 1.2, length(rel))).mul(smoothstep(0, .5, y)).mul(fall(h.sub(1), h, y));
          size.assign(vec2(mix(iB.z.mul(.005).add(.0035), iB.z.mul(.01).add(.018), down)).mul(smoothstep(0, .01, there)));
          col.assign(vec4(DAYLIGHT.mul(mix(vec3(.5, .42, .28), vec3(.62, .57, .46), down)), .5).mul(there).mul(mix(sin(T.mul(iB.x.add(1)).add(iA.w.mul(90))).max(0).pow(4).mul(.7).add(.55), float(.95), down)));
        }).ElseIf(kind.lessThan(3.5), () => {
          // leaves let go one at a time and come down in turns
          const h = float(7), rel = round(iA.xy, float(BOX), uDrift.xy.mul(iB.x.mul(.3).add(.45)), eye), y = fract(iA.z.sub(T.mul(iB.y.mul(.045).add(.05)))).mul(h), a0 = y.mul(2.1).add(iA.w.mul(30));
          at.assign(vec3(eye.x.add(rel.x).add(cos(a0).mul(.5)), y.add(.03), eye.y.add(rel.y).add(sin(a0).mul(.5))));
          const there = smoothstep(iC.w, iC.w.add(.05), uAir.z).mul(fall(6, 8, length(rel))).mul(fall(h.sub(1), h, y));
          size.assign(vec2(iB.w.mul(.022).add(.026)).mul(smoothstep(0, .01, there)));
          col.assign(vec4(DAYLIGHT.mul(mix(vec3(.3, .15, .04), mix(vec3(.13, .075, .035), vec3(.24, .06, .03), iB.z), iB.x)), 1).mul(there));
          tumble.assign(1);
        }).ElseIf(kind.lessThan(4.5), () => {
          // moths round a lamp, flies on what rots
          const l = uLamp.element(int(iC.y.add(.5))), fly = l.w.greaterThan(8.5), on = smoothstep(-.5, 0, l.w).mul(select(fly, fall(.3, .6, NIGHT), smoothstep(.02, .3, NIGHT)));
          const w = select(fly, iB.x.mul(3).add(3), iB.x.mul(2).add(1.6)), t = T.mul(w).add(iA.w.mul(60)), r = select(fly, iB.y.mul(1.1).add(.25), iB.y.mul(iB.y).mul(.7).add(.16));
          at.assign(l.xyz.add(vec3(sin(t).add(sin(t.mul(2.7).add(1)).mul(.45)), sin(t.mul(1.31).add(iB.z.mul(9))).mul(.75).add(select(fly, float(.7), float(0))), cos(t.mul(.87).add(2)).add(cos(t.mul(3.1)).mul(.4))).mul(r)));
          const beat = select(fly, float(1), abs(sin(T.mul(31).add(iA.w.mul(50)))).mul(.8).add(.2)), s = select(fly, float(.007), iB.w.mul(.012).add(.016));
          size.assign(vec2(s.mul(beat), s).mul(smoothstep(0, .02, on)).mul(fall(26, 34, length(l.xz.sub(eye)))));
          const lamp = select(l.w.lessThan(.5), vec3(1, .62, .28), select(l.w.lessThan(1.5), vec3(1, .22, .1), select(l.w.lessThan(2.5), vec3(.66, .8, .95), vec3(.5, .95, .6))));
          col.assign(select(fly, vec4(DAYLIGHT.mul(.02), .95), vec4(lamp.mul(float(.32).div(r.mul(1.4).add(.5))).add(DAYLIGHT.mul(.12)), .9)));
        }).Else(() => {
          // earth thrown up by what is coming out of it; water thrown by a step
          const drop = kind.greaterThan(5.5), age = T.sub(iB.w), land = iB.y.add(sqrt(iB.y.mul(iB.y).add(iA.y.mul(19.6)))).div(9.8), t = age.clamp(0, land);
          at.assign(vec3(iA.x.add(iB.x.mul(t)), iA.y.add(iB.y.mul(t)).sub(t.mul(t).mul(4.9)).add(iA.w.mul(.4)), iA.z.add(iB.z.mul(t))));
          const on = smoothstep(0, .001, age).mul(select(drop, fall(land.sub(.03), land, age), fall(2.6, 3.6, age)));
          size.assign(select(drop, vec2(iA.w.mul(.6), iA.w.mul(1.5)), vec2(iA.w)).mul(on));
          col.assign(select(drop, vec4(DAYLIGHT.mul(.3).add(.004), .55), vec4(DAYLIGHT.mul(vec3(.085, .06, .042)), 1)));
        });
        // turning over in the air: two axes of its own; the rest simply face the eye
        const a1 = T.mul(iB.y.mul(1.6).add(.7)).add(iA.w.mul(50)), a2 = T.mul(iB.x.mul(1.1).add(.5)).add(iB.z.mul(50));
        ax.assign(vec3(cos(a1), sin(a1).mul(sin(a2)), sin(a1).mul(cos(a2)))); ay.assign(vec3(0, cos(a2), sin(a2).negate()));
        const view = length(at.sub(uEye)), floor = pixel(view).mul(.5).mul(least), grown = size.max(vec2(floor).mul(smoothstep(0, 1e-5, size.x))), thin = size.x.mul(size.y).div(grown.x.mul(grown.y).max(1e-9)).clamp(.06, 1);
        const turned = highp.mul(vec4(ax.mul(q.x.mul(grown.x)).add(ay.mul(q.y.mul(grown.y))), 0)).xyz;
        off.assign(select(tumble.greaterThan(.5), turned, vec3(q.mul(grown), 0)));
        vCol.assign(col.mul(thin).mul(seen(view, float(1))).mul(smoothstep(.5, 1.5, view))); vKind.assign(vec2(kind, iA.w.add(iB.x)));
        return at;
      })();
      facing(m, off);
      m.colorNode = Fn(() => {
        const q = uv().mul(2).sub(1), r = q.length(), k = vKind.x, rough = texture(field, q.mul(.06).add(vKind.y.mul(7))).g;
        const disc = fall(.15, 1, r), flake = fall(.62, .8, r.add(rough.sub(.5).mul(.9))), leaf = fall(.8, 1, abs(q.x).div(float(1).sub(q.y.mul(q.y)).max(.01).mul(.62))), wing = fall(.7, 1, length(vec2(abs(q.x).sub(.48).mul(1.9), q.y.sub(abs(q.x).mul(.35)).mul(1.35))));
        const shape = select(k.lessThan(.5), flake, select(k.lessThan(2.5), disc, select(k.lessThan(3.5), leaf, select(k.lessThan(4.5), wing, select(k.lessThan(5.5), flake, disc)))));
        const shade = select(k.greaterThan(2.5).and(k.lessThan(3.5)), fall(0, .16, abs(q.x)).mul(.35).add(.8), select(k.greaterThan(4.5).and(k.lessThan(5.5)), q.y.mul(.5).add(rough).add(.35), float(1)));
        return vec4(vCol.rgb.mul(shade), vCol.a).mul(shape);
      })();
      motes = { mesh: draw('motes', g, m, 7), a, b, c, n: 0 };
      arrangeMotes();
    }
    function arrangeMotes() {
      const A = motes.a.array, B = motes.b.array, C = motes.c.array, deal = numbers(33); let n = 0;
      const lay = (kind, many, slots) => {
        for (let i = 0; i < many; i++) { const o = n++ * 4; for (let k = 0; k < 4; k++) { A[o + k] = deal(); B[o + k] = deal(); } C[o] = kind; C[o + 1] = slots ? i % slots : 0; C[o + 2] = 0; C[o + 3] = (i + .5) / many * .94; }
      };
      lay(ASH, tier.ash); lay(EMBER, tier.embers * tier.hot, tier.hot); lay(DUST, tier.dust); lay(LEAF, tier.leaves); lay(MOTH, tier.moths * tier.lamps, tier.lamps);
      bitsFrom = n; bitAt = 0;
      for (let i = 0; i < tier.bits; i++) { const o = n++ * 4; A.fill(0, o, o + 4); B.fill(0, o, o + 4); B[o + 3] = -1e3; C[o] = CLOD; }
      count(motes, n); push(motes.a, 0, n); push(motes.b, 0, n); push(motes.c, 0, n);
    }

    /* ---------- crows ---------- */
    // iA: x, y, z, scale; iB: yaw, pitch, bank, beat of the wings; iC: how wide they beat, folded 0..1, seed, -.
    let crows = null;
    const BIRDS = RESIDENT + MAX.stream;
    function crowGeometry() {
      // Looks along +z. wing: x = how far out along a wing (0 body, -1..1 the tips, 2 a leg), y = shade.
      const pos = [], nor = [], wing = [], idx = [], v = (x, y, z, w = 0, nx = 0, ny = 1, nz = 0) => { pos.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); wing.push(w); return pos.length / 3 - 1; };
      const rings = [[-.15, .034, .028, .005], [.0, .066, .06, 0], [.115, .058, .062, .012], [.175, .034, .036, .036], [.235, .04, .044, .052]].map(([z, w, h, y]) => [v(w, y, z, 0, 1, .1, 0), v(0, y + h, z, 0, 0, 1, 0), v(-w, y, z, 0, -1, .1, 0), v(0, y - h, z, 0, 0, -1, 0)]);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const a = rings[i][k], b = rings[i][(k + 1) % 4], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % 4]; idx.push(a, c, b, b, c, d); }
      const beak = v(0, .034, .365, 0, 0, .4, 1); for (let k = 0; k < 4; k++) idx.push(rings[4][k], beak, rings[4][(k + 1) % 4]);
      const t0 = v(.02, .012, -.13), t1 = v(-.02, .012, -.13), t2 = v(.062, .006, -.33), t3 = v(-.062, .006, -.33), t4 = v(0, .004, -.36); idx.push(t0, t1, t2, t1, t3, t4, t1, t4, t2);
      for (const s of [1, -1]) {
        const a = v(s * .04, .035, .1, .02 * s), b = v(s * .04, .03, -.09, .02 * s), c = v(s * .27, .045, .15, .5 * s), d = v(s * .27, .035, -.1, .5 * s), e = v(s * .53, .04, .06, 1 * s), f = v(s * .47, .035, -.05, .92 * s), g = v(s * .38, .035, -.12, .74 * s);
        idx.push(a, c, b, b, c, d, c, e, d, e, f, d, f, g, d);
        const l0 = v(s * .02, -.03, .02, 2), l1 = v(s * .032, -.03, .035, 2), l2 = v(s * .028, -.15, .05, 2); idx.push(l0, l1, l2);
      }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1)); g.setIndex(idx); g.instanceCount = 0;
      return g;
    }
    function makeCrows() {
      const g = crowGeometry(), a = attr(g, 'iA', BIRDS), b = attr(g, 'iB', BIRDS), c = attr(g, 'iC', BIRDS), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), wing = attribute('wing', 'float');
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
      const vUp = varyingProperty('vec2', 'vCrowUp'), sun = vec3(-Math.sin(AZ) * Math.cos(UP), Math.sin(UP), -Math.cos(AZ) * Math.cos(UP));
      m.positionNode = Fn(() => {
        const g0 = positionGeometry, w = abs(wing), leg = w.greaterThan(1.5), side = TSL.sign(wing), fold = iC.y;
        // the beat runs out along the wing: the tip follows the shoulder
        const angle = sin(iB.w.sub(w.mul(1.15))).mul(iC.x).mul(w.mul(.55).add(.45)).add(.1), out = abs(g0.x);
        const open = vec3(side.mul(out).mul(cos(angle)), g0.y.add(sin(angle).mul(out)), g0.z.sub(abs(sin(angle)).mul(w).mul(.05)));
        const shut = vec3(side.mul(w.mul(.02).add(.052)), g0.y.sub(w.mul(.035)).add(.012), g0.z.mul(.5).sub(w.mul(.25)).add(.02));
        // sitting, it looks out level over a breast held high
        const bow = smoothstep(.13, .2, g0.z).mul(fold).mul(.62), hy = g0.y.sub(.03), hz = g0.z.sub(.16), nod = mix(g0, vec3(g0.x, hy.mul(cos(bow)).sub(hz.mul(sin(bow))).add(.03), hy.mul(sin(bow)).add(hz.mul(cos(bow))).add(.16)), smoothstep(.13, .2, g0.z));
        const p = select(leg, vec3(g0.x, mix(float(-.03), g0.y, fold), g0.z), select(w.greaterThan(.001), mix(open, shut, fold), nod)).toVar();
        // pitched, banked, turned
        const cp = cos(iB.y), sp = sin(iB.y), cr = cos(iB.z), sr = sin(iB.z), cy = cos(iB.x), sy = sin(iB.x);
        const turn = (v, upright) => { const r = vec3(v.x.mul(cr).sub(v.y.mul(sr)), v.x.mul(sr).add(v.y.mul(cr)), v.z), h = upright ? select(leg, r, vec3(r.x, r.y.mul(cp).sub(r.z.mul(sp)), r.y.mul(sp).add(r.z.mul(cp)))) : vec3(r.x, r.y.mul(cp).sub(r.z.mul(sp)), r.y.mul(sp).add(r.z.mul(cp))); return vec3(h.x.mul(cy).add(h.z.mul(sy)), h.y, h.z.mul(cy).sub(h.x.mul(sy))); };
        const n = turn(attribute('normal', 'vec3'), false); vUp.assign(vec2(n.y, abs(n.dot(sun))));
        return turn(p, true).mul(iA.w.mul(fold.mul(-.26).add(1.26))).add(iA.xyz);   // (a third larger on the wing than they are, or nobody would see them)
      })();
      const away = varying(length(iA.xyz.sub(uEye)), 'vCrowAway');
      // black, with the sky's sheen on the back; under the black sun its pale light comes through the feathers, or the night
      // would swallow them. The haze lies low: those high up stay sharp.
      const skin = vec3(.006, .0065, .008).add(fogColor.mul(smoothstep(.1, 1, vUp.x).mul(.13).add(.025))).add(vec3(.042, .05, .053).mul(vUp.y.mul(.85).add(.15)).mul(smoothstep(.75, 1, NIGHT)));
      m.colorNode = mix(fogColor, skin, seen(away, varying(mix(float(.7), THIN, smoothstep(14, 40, iA.y)), 'vCrowThin')));
      crows = { mesh: draw('crows', g, m, 1), a, b, c, n: 0 };
    }

    const F64 = n => new Float64Array(n), F32 = n => new Float32Array(n);
    const cx = F64(RESIDENT), cy = F64(RESIDENT), cz = F64(RESIDENT), cvx = F32(RESIDENT), cvy = F32(RESIDENT), cvz = F32(RESIDENT), cBeat = F32(RESIDENT), cAmp = F32(RESIDENT), cFold = F32(RESIDENT), cYaw = F32(RESIDENT), cPitch = F32(RESIDENT), cBank = F32(RESIDENT), cWait = F32(RESIDENT), cGrow = F32(RESIDENT), cSeed = F32(RESIDENT);
    const cpx = F64(RESIDENT), cpy = F64(RESIDENT), cpz = F64(RESIDENT), cIs = new Uint8Array(RESIDENT);
    const NONE = 0, SITS = 1, STARTS = 2, WHEELS = 3, LANDS = 4, LEAVES = 5;
    const fx = F64(MAX.flocks), fz = F64(MAX.flocks), fHigh = F32(MAX.flocks), fWide = F32(MAX.flocks), fTurn = F32(MAX.flocks), fTime = F32(MAX.flocks), fMany = new Uint8Array(MAX.flocks), fIs = new Uint8Array(MAX.flocks);   // 0 nowhere, 1 down, 2 up
    for (let i = 0; i < RESIDENT; i++) cSeed[i] = rnd();
    // Places to sit and to circle over, read from the blocks at every refresh.
    const SEATS = 220, OVER = 80, seatX = F64(SEATS), seatY = F64(SEATS), seatZ = F64(SEATS), overX = F64(OVER), overZ = F64(OVER), overY = F32(OVER); let seats = 0, overs = 0;
    const tops = new Map();
    // How high the shape stands over its own middle (its size is only its box). Milliseconds each, so load() asks for all of
    // them once the shapes are there; until then its size must do.
    function topOf(part) {
      let top = tops.get(part); if (top !== undefined) return top;
      top = -1; const bt = plain && plain.batches && plain.batches.get(part); if (!bt || !bt.lods[0]) return part.size[1];
      for (const { geometry } of bt.lods[0].meshes || []) {
        const p = geometry.attributes.position, ix = geometry.index;
        for (let i = 0; i < ix.count; i += 3) {
          const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), qx = p.getX(c), qz = p.getZ(c), d = (bx - ax) * (qz - az) - (qx - ax) * (bz - az);
          if (Math.abs(d) < 1e-9) continue;
          const u = (bx * qz - qx * bz) / d, v = (qx * az - ax * qz) / d, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue;
          top = Math.max(top, p.getY(a) * u + p.getY(b) * v + p.getY(c) * w);
        }
      }
      if (top < 0) top = part.size[1];
      tops.set(part, top); return top;
    }
    function scoutSeats(active, ex, ez) {
      seats = overs = 0;
      for (const b of active) {
        const mx = b.x0 + 64 - ex, mz = b.z0 + 64 - ez; if (mx * mx + mz * mz > 260 * 260) continue;
        for (const it of b.items) {
          const name = it.part.name, sit = PERCH.has(name), over = !sit && TREES.has(name); if (!sit && !over) continue;
          const v = it.data, step = 8 * (sit ? 1 + (it.n >> 4) : 1);      // (a few of a kind are enough)
          for (let i = 0; i < v.length; i += step) {
            const x = b.x0 + v[i], z = b.z0 + v[i + 2], s = v[i + 3];
            if (sit) {
              if (seats >= SEATS) break; if (Math.abs(v[i + 5]) + Math.abs(v[i + 6]) > .5) continue;
              const h = topOf(it.part) * s, yaw = v[i + 4], tx = v[i + 5], tz = v[i + 6], lx = -h * Math.sin(tz), ly = h * Math.cos(tz), lz = ly * Math.sin(tx), c = Math.cos(yaw), n = Math.sin(yaw);
              seatX[seats] = x + lx * c + lz * n; seatY[seats] = v[i + 1] + ly * Math.cos(tx); seatZ[seats] = z + lz * c - lx * n; seats++;
            } else { if (overs >= OVER) break; overX[overs] = x; overZ[overs] = z; overY[overs] = it.part.size[1] * s; overs++; }
          }
        }
      }
      for (const L of P.LANDMARKS) if (overs < OVER && Math.hypot(L.x - ex, L.z - ez) < 280) { overX[overs] = L.x; overZ[overs] = L.z; overY[overs] = 24; overs++; }
    }
    const taken = (x, z) => { for (let i = 0; i < RESIDENT; i++) if ((cIs[i] === SITS || cIs[i] === LANDS || cIs[i] === STARTS) && Math.abs(cpx[i] - x) < .3 && Math.abs(cpz[i] - z) < .3) return true; return false; };
    // The nearest free seat to a place, no nearer to the eye than `clear`: its index or -1.
    function seatNear(x, z, reach, ex, ez, clear) {
      let best = reach * reach, k = -1;
      for (let i = 0; i < seats; i++) { const d = (seatX[i] - x) ** 2 + (seatZ[i] - z) ** 2; if (d < best && (seatX[i] - ex) ** 2 + (seatZ[i] - ez) ** 2 > clear * clear && !taken(seatX[i], seatZ[i])) { best = d; k = i; } }
      return k;
    }
    // A flock somewhere new, between near and far metres from the eye: down among the stones, or wheeling over a tree.
    function settle(f, ex, ez, near, far) {
      fIs[f] = 0; const up = rnd() < .45 || !seats; let x = 0, z = 0, h = 9, found = false;
      for (let k = 0; k < 14 && !found; k++) {
        const n = up ? overs : seats; if (!n) break;
        const i = rnd() * n | 0; x = up ? overX[i] : seatX[i]; z = up ? overZ[i] : seatZ[i]; const d = Math.hypot(x - ex, z - ez); found = d > near && d < far; if (up) h = Math.min(30, overY[i]);
      }
      if (!found) return;
      fx[f] = x; fz[f] = z; fHigh[f] = h + R(6, 16); fWide[f] = R(8, 20); fTurn[f] = rnd() < .5 ? -1 : 1; fTime[f] = R(20, 60); fMany[f] = up ? R(5, FLOCK + .99) | 0 : R(3, FLOCK) | 0; fIs[f] = up ? 2 : 1;
      for (let k = 0; k < FLOCK; k++) {
        const i = f * FLOCK + k; cIs[i] = NONE; if (k >= fMany[f]) continue;
        cGrow[i] = 0; cvx[i] = cvy[i] = cvz[i] = 0; const s = up ? -1 : seatNear(x, z, 20, ex, ez, 16);
        if (s >= 0) { sit(i, seatX[s], seatY[s], seatZ[s]); cYaw[i] = R(-3.1, 3.1); }
        else { const a = cSeed[i] * 6.283, r = fWide[f]; cx[i] = x + Math.cos(a) * r; cz[i] = z + Math.sin(a) * r; cy[i] = fHigh[f] + R(-3, 3); cIs[i] = WHEELS; cFold[i] = 0; cAmp[i] = .6; cBeat[i] = R(0, 6); }
      }
    }
    function sit(i, x, y, z) { cpx[i] = cx[i] = x; cpy[i] = y; cy[i] = y + .17; cpz[i] = cz[i] = z; cIs[i] = SITS; cFold[i] = 1; cAmp[i] = 0; }
    function rouse(i, wait) { if (cIs[i] !== SITS) return; cIs[i] = STARTS; cWait[i] = wait; const f = i / FLOCK | 0; fIs[f] = 2; fTime[f] = R(16, 34); fx[f] = cx[i]; fz[f] = cz[i]; fHigh[f] = R(14, 24); fWide[f] = R(9, 17); }
    // A shot, an engine, a fall: every crow within r metres is off, the nearest first; those in the air scatter upward.
    function startle(x, z, r = 60) {
      if (!loaded) return; let up = 0;
      for (let i = 0; i < RESIDENT; i++) {
        if (!cIs[i]) continue; const d = Math.hypot(cx[i] - x, cz[i] - z); if (d > r) continue;
        if (cIs[i] === SITS) { if (!up++) tell('crows', cx[i], cy[i], cz[i]); rouse(i, d / 330 + rnd() * .35); }
        else if (cIs[i] === WHEELS || cIs[i] === LANDS) { cIs[i] = WHEELS; const k = 5 / (d + 2); cvx[i] += (cx[i] - x) * k * .4; cvz[i] += (cz[i] - z) * k * .4; cvy[i] += 3; }
      }
    }

    // Totality: every crow on the plain leaves in one river, once: over the survivor's head and away into the black sun.
    const RIVER = 71, FAR = 620; let river = -1, riverX = 0, riverZ = 0, riverA = 0, left = false, dusk = 0;
    const rLag = F32(MAX.stream), rSide = F32(MAX.stream), rHigh = F32(MAX.stream), rBeat = F32(MAX.stream), rSize = F32(MAX.stream);
    for (let i = 0; i < MAX.stream; i++) { rLag[i] = (i / MAX.stream + rnd() * .06) * 13; rSide[i] = (rnd() + rnd() + rnd() - 1.5) * 13; rHigh[i] = (rnd() + rnd() - 1) * 8; rBeat[i] = R(0, 6.28); rSize[i] = R(1.1, 1.55); }
    function leave(ex, ez) {
      tell('river', ex, 30, ez); river = 0; left = true; riverX = ex; riverZ = ez; riverA = Math.atan2(-Math.cos(AZ), -Math.sin(AZ));
      for (let i = 0; i < RESIDENT; i++) { if (cIs[i] === SITS) rouse(i, R(0, 5)); else if (cIs[i]) cIs[i] = LEAVES; }
    }

    function fly(dt, ex, ey, ez, night) {
      if (dusk < 0) left = night > .93;               // (who arrives after nightfall finds them gone)
      if (night > .93 && dusk <= .93 && !left) leave(ex, ez);
      if (night < .25 && left && river < 0) { left = false; for (let f = 0; f < MAX.flocks; f++) { fIs[f] = 0; fTime[f] = R(1, 25); } }   // with the light they come back, flock by flock
      dusk = night;
      const ox = origin.x, oz = origin.z, A = crows.a.array, B = crows.b.array, C = crows.c.array, t = clockV.x; let n = 0;
      for (let f = 0; f < MAX.flocks; f++) {
        if (f >= tier.flocks || left) { if (f >= tier.flocks) { fIs[f] = 0; for (let k = 0; k < FLOCK; k++) cIs[f * FLOCK + k] = NONE; } continue; }
        if (!fIs[f]) { fTime[f] -= dt; if (fTime[f] <= 0) { if (!seats && !overs) { fTime[f] = .3; continue; } settle(f, ex, ez, fMany[f] ? 80 : 26, f < 2 ? 130 : 220); if (!fIs[f]) fTime[f] = 1 + rnd(); fMany[f] = fMany[f] || 1; } continue; }
        if ((fx[f] - ex) ** 2 + (fz[f] - ez) ** 2 > 250 * 250) { fIs[f] = 0; fTime[f] = 0; for (let k = 0; k < FLOCK; k++) cIs[f * FLOCK + k] = NONE; continue; }
        fTime[f] -= dt;
        if (fTime[f] <= 0) {
          fTime[f] = R(24, 60);
          if (fIs[f] === 2 && rnd() < .7) {           // down again, somewhere near and not beside the survivor
            for (let k = 0; k < fMany[f]; k++) { const i = f * FLOCK + k; if (cIs[i] !== WHEELS) continue; const s = seatNear(fx[f], fz[f], 60, ex, ez, 30); if (s < 0) break; cpx[i] = seatX[s]; cpy[i] = seatY[s]; cpz[i] = seatZ[s]; cIs[i] = LANDS; }
            fIs[f] = 1;
          } else if (fIs[f] === 1) { const i = f * FLOCK + (rnd() * fMany[f] | 0); rouse(i, 0); }   // one is restless
        }
      }
      for (let i = 0; i < RESIDENT; i++) {
        const is = cIs[i]; if (!is) continue;
        const f = i / FLOCK | 0; cGrow[i] = Math.min(1, cGrow[i] + dt * 1.5);
        if (is === SITS || is === STARTS) {
          const dx = cx[i] - ex, dz = cz[i] - ez;
          if (is === SITS) { if (dx * dx + dz * dz < 196) { tell('crows', cx[i], cy[i], cz[i]); rouse(i, rnd() * .12); for (let k = 0; k < FLOCK; k++) { const j = f * FLOCK + k; if (cIs[j] === SITS && (cx[j] - cx[i]) ** 2 + (cz[j] - cz[i]) ** 2 < 700) rouse(j, .1 + rnd() * .6); } } }
          else if ((cWait[i] -= dt) <= 0) {
            const l = Math.hypot(dx, dz) || 1, k = 3 + rnd() * 2; cIs[i] = left ? LEAVES : WHEELS; cvx[i] = dx / l * k + R(-1.5, 1.5); cvz[i] = dz / l * k + R(-1.5, 1.5); cvy[i] = R(2.6, 4.2); cAmp[i] = 1; cBeat[i] = 1.5;
          }
          const peck = Math.max(0, Math.sin(t * .8 + cSeed[i] * 40) - .93) * 9;
          cPitch[i] = -.55 + peck; cBank[i] = 0;
        } else {
          let tx, ty, tz, top = 9, ease = 1.5;
          if (is === LANDS) { tx = cpx[i]; ty = cpy[i] + .17; tz = cpz[i]; const d = Math.hypot(tx - cx[i], ty - cy[i], tz - cz[i]); top = Math.min(8, .7 + d * .8); ease = 4; ty += Math.min(3, d * .16); if (d < .22) { const yaw = cYaw[i]; sit(i, cpx[i], cpy[i], cpz[i]); cYaw[i] = yaw; } }
          else if (is === LEAVES) { tx = cx[i] + Math.cos(riverA) * 40 + Math.sin(i) * 12; tz = cz[i] + Math.sin(riverA) * 40 + Math.cos(i * 2.3) * 12; ty = 34 + cSeed[i] * 18 + Math.hypot(cx[i] - ex, cz[i] - ez) * .2; top = 15; if ((cx[i] - ex) ** 2 + (cz[i] - ez) ** 2 > 480 * 480) { cIs[i] = NONE; continue; } }
          else { const a = cSeed[i] * 6.283 + fTurn[f] * t * (.42 + cSeed[i] * .12), r = fWide[f] * (.75 + cSeed[i] * .5); tx = fx[f] + Math.cos(a) * r; tz = fz[f] + Math.sin(a) * r; ty = fHigh[f] + Math.sin(t * .37 + cSeed[i] * 20) * 3 + cSeed[i] * 5; }
          const dx = tx - cx[i], dy = ty - cy[i], dz = tz - cz[i], d = Math.hypot(dx, dy, dz) || 1, v = Math.min(top, d * 1.4), k = Math.min(1, dt * ease), ax = (dx / d * v - cvx[i]) * k, ay = (dy / d * v - cvy[i]) * k, az = (dz / d * v - cvz[i]) * k;
          cvx[i] += ax; cvy[i] += ay; cvz[i] += az; cx[i] += cvx[i] * dt; cy[i] = Math.max(.4, cy[i] + cvy[i] * dt); cz[i] += cvz[i] * dt;
          const flat = Math.hypot(cvx[i], cvz[i]); let turn = 0;
          if (flat > .3) { let w = Math.atan2(cvx[i], cvz[i]) - cYaw[i]; w -= Math.round(w / 6.28318) * 6.28318; turn = w; cYaw[i] += w * Math.min(1, dt * 7); }
          cPitch[i] += (-Math.atan2(cvy[i], flat + 2) * .7 - cPitch[i]) * Math.min(1, dt * 5); cBank[i] += (Math.max(-.9, Math.min(.9, -turn * 2.4)) - cBank[i]) * Math.min(1, dt * 3);
          // hard work going up, long glides wheeling
          const work = cvy[i] > .5 || is !== WHEELS ? 1 : .16 + .7 * Math.max(0, Math.sin(t * .6 + cSeed[i] * 50));
          cAmp[i] += (work * .95 - cAmp[i]) * Math.min(1, dt * 4); cBeat[i] = (cBeat[i] + dt * (cvy[i] > 1.2 ? 27 : 19)) % 6.283185; cFold[i] = Math.max(0, cFold[i] - dt * 9);
        }
        if (cIs[i]) {
          const o = n++ * 4; A[o] = cx[i] - ox; A[o + 1] = cy[i]; A[o + 2] = cz[i] - oz; A[o + 3] = (1.05 + cSeed[i] * .3) * cGrow[i];
          B[o] = cYaw[i] + (cFold[i] > .5 ? Math.sin(t * .6 + cSeed[i] * 30) * .2 : 0); B[o + 1] = cPitch[i]; B[o + 2] = cBank[i]; B[o + 3] = cBeat[i]; C[o] = cAmp[i]; C[o + 1] = cFold[i]; C[o + 2] = cSeed[i];
        }
      }
      if (river >= 0) {
        river += dt; if (river > RIVER) river = -1;
        const c = Math.cos(riverA), s = Math.sin(riverA), base = -330 + river * 17, yaw = Math.atan2(c, s), m = tier.stream, every = MAX.stream / m;
        for (let j = 0; j < m; j++) {
          const i = j * every | 0, u = base - rLag[i] * 17; if (u < -330 || u > FAR) continue;
          const bend = (Math.sin(u * .012 + 1) * 17 + Math.sin(u * .031 + river * .1) * 7) * (1 - .6 * clamp01((u - 80) / 300)), climb = Math.max(0, u - 20) * .235, side = rSide[i] + bend + Math.sin(t * .7 + rBeat[i]) * 1.6, slope = Math.cos(u * .012 + 1) * .2;
          const o = n++ * 4, grow = Math.min(1, (u + 330) / 60, (FAR - u) / 160);
          A[o] = riverX + c * u - s * side - ox; A[o + 1] = 27 + climb + rHigh[i] + Math.sin(u * .02 + river * .13) * 5 + Math.sin(t * .9 + rBeat[i] * 3); A[o + 2] = riverZ + s * u + c * side - oz; A[o + 3] = rSize[i] * grow;
          B[o] = yaw - slope; B[o + 1] = u > 20 ? -.22 : 0; B[o + 2] = Math.sin(t * .8 + rBeat[i]) * .2; B[o + 3] = (t * (17 + rSize[i] * 3) + rBeat[i]) % 6.283185; C[o] = .45 + .45 * Math.max(0, Math.sin(t * .5 + rBeat[i] * 2)); C[o + 1] = 0; C[o + 2] = 0;
        }
      }
      count(crows, n); if (n) { push(crows.a, 0, n); push(crows.b, 0, n); push(crows.c, 0, n); }
      stats.crows = n;
    }

    /* ---------- the marsh's lights, the war beyond the horizon ---------- */
    const lx = F64(MAX.marsh), lz = F64(MAX.marsh), lox = F32(MAX.marsh), loz = F32(MAX.marsh), lvx = F32(MAX.marsh), lvz = F32(MAX.marsh), lUp = F32(MAX.marsh), lSeed = F32(MAX.marsh), lIs = new Uint8Array(MAX.marsh);
    const warT = F32(WARS), warFor = F32(WARS), warA = F32(WARS), warW = F32(WARS); for (let i = 0; i < WARS; i++) { warT[i] = R(2, 9); warW[i] = 1; }
    function wisps(active, ex, ez) {
      for (let i = 0; i < MAX.marsh; i++) if (lIs[i] && (i >= tier.marsh || (lx[i] - ex) ** 2 + (lz[i] - ez) ** 2 > 170 * 170)) lIs[i] = 0;
      for (const b of active) {
        if (b.id !== 'mire') continue;
        for (let k = 0; k < 4; k++) {
          const x = b.x0 + P.hash(b.bx, b.bz, 700 + k, 5) * 128, z = b.z0 + P.hash(b.bx, b.bz, 720 + k, 5) * 128, d = (x - ex) ** 2 + (z - ez) ** 2; if (d > 130 * 130 || d < 400) continue;
          let free = -1, have = false; for (let i = 0; i < tier.marsh; i++) { if (!lIs[i]) { if (free < 0) free = i; } else if (lx[i] === x && lz[i] === z) { have = true; break; } }
          if (have || free < 0) continue;
          lIs[free] = 1; lx[free] = x; lz[free] = z; lox[free] = loz[free] = lvx[free] = lvz[free] = lUp[free] = 0; lSeed[free] = P.hash(b.bx, b.bz, 740 + k, 5);
        }
      }
    }
    function drift(dt, ex, ez, night) {
      const ox = origin.x, oz = origin.z, A = glows.a.array, B = glows.b.array, C = glows.c.array, t = clockV.x, dark = ease(.08, .55, night); let any = 0;
      for (let i = 0; i < MAX.marsh; i++) {
        const o = i * 8, s = lSeed[i]; if (!lIs[i] || dark <= 0) { A[o + 3] = A[o + 7] = 0; continue; }
        const x = lx[i] + lox[i], z = lz[i] + loz[i], dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz) || 1;
        // it wanders about its place; come nearer and it backs away, always as fast; press it and it goes out
        const wx = Math.sin(t * .13 + s * 40) * 5 - lox[i], wz = Math.cos(t * .11 + s * 60) * 5 - loz[i], fear = d < 19 ? (19 - d) * .9 : 0, k = Math.min(1, dt * 1.6);
        lvx[i] += (wx * .12 + dx / d * fear - lvx[i]) * k; lvz[i] += (wz * .12 + dz / d * fear - lvz[i]) * k; lox[i] += lvx[i] * dt; loz[i] += lvz[i] * dt;
        const far = Math.hypot(lox[i], loz[i]), wane = .55 + .45 * Math.sin(t * .31 + s * 50) * Math.sin(t * .173 + s * 20), want = d < 7 || far > 46 ? 0 : wane; lUp[i] += (want - lUp[i]) * Math.min(1, dt * (want ? .9 : 3));
        if (far > 46 && lUp[i] < .02) { lox[i] = loz[i] = lvx[i] = lvz[i] = 0; }
        const v = lUp[i] * dark * (.92 + .08 * Math.sin(t * 7 + s * 90)); any++;
        A[o] = x - ox; A[o + 1] = .85 + Math.sin(t * .7 + s * 30) * .3; A[o + 2] = z - oz; A[o + 3] = 3.4; B[o] = .16 * v; B[o + 1] = 1.05 * v; B[o + 2] = .5 * v; B[o + 3] = s; C[o] = HALO; C[o + 1] = -1; C[o + 2] = .8; C[o + 3] = 1;
        A[o + 4] = x - ox; A[o + 5] = .06; A[o + 6] = z - oz; A[o + 7] = 11; B[o + 4] = .02 * v; B[o + 5] = .15 * v; B[o + 6] = .07 * v; B[o + 7] = s; C[o + 4] = POOL; C[o + 5] = -1; C[o + 6] = 1; C[o + 7] = 1;
      }
      // guns too far off to hear: the haze over the horizon lights and goes out
      const late = ease(.55, .95, night);
      for (let i = 0; i < WARS; i++) {
        const o = (MAX.marsh * 2 + i) * 4; warT[i] -= dt;
        if (warT[i] < -warFor[i]) { warT[i] = R(5, 17); warFor[i] = R(.9, 2.6); warA[i] = R(0, 6.283); warW[i] = R(320, 620); }
        const u = warT[i] < 0 ? -warT[i] / warFor[i] : 0, f = Math.sin(t * 21 + i * 5) * Math.sin(t * 13.7 + i) * .5 + .5, v = late * Math.sin(Math.PI * u) * (.15 + .85 * f * f);
        A[o] = ex - ox + Math.cos(warA[i]) * 950; A[o + 1] = 8; A[o + 2] = ez - oz + Math.sin(warA[i]) * 950; A[o + 3] = v > .001 ? warW[i] : 0; B[o] = .2 * v; B[o + 1] = .085 * v; B[o + 2] = .036 * v; B[o + 3] = i * .3; C[o] = WAR; C[o + 1] = -1; C[o + 2] = 0; C[o + 3] = .36;
        if (v > .001) any++;
      }
      push(glows.a, 0, MOVING); push(glows.b, 0, MOVING); push(glows.c, 0, MOVING); stats.lights = any;
    }

    async function load() {
      if (loading) return loading;
      return loading = (async () => { makeHeaps(); makeSoft(); makeGlows(); makeFlames(); makeFlames(true); makeMotes(); makeCrows(); loaded = true; seat();
        if (!plain || !plain.load) return;
        await Promise.resolve(plain.load()).catch(() => {});
        for (const name of PERCH) if (P.PARTS.has(name)) { topOf(P.PARTS.get(name)); await new Promise(ok => setTimeout(ok, 0)); }
      })();
    }

    /* ---------- the pyres that are known ---------- */
    const px = F64(PYRES), pz = F64(PYRES), pSeed = F32(PYRES), pBorn = F32(PYRES), pd = F32(PYRES), order = new Uint16Array(PYRES);
    let pyres = 0, fresh = true, since = 0, asked = false;   // fresh: just arrived, no block read yet; since: when that was; asked: read the lists again
    function meet(x, z, ex, ez) {
      if ((x - ex) ** 2 + (z - ez) ** 2 > (REACH - 40) ** 2) return;
      for (let i = 0; i < pyres; i++) if (px[i] === x && pz[i] === z) return;
      if (pyres >= PYRES) return;
      px[pyres] = x; pz[pyres] = z; pSeed[pyres] = P.hash(Math.round(x * 10), Math.round(z * 10), 611, 3); pBorn[pyres] = clockV.x - since < 5 ? -100 : clockV.x; pyres++;   // (what stands there on arrival has smoked for long)
    }
    function sortPyres(ex, ez) {
      for (let i = 0; i < pyres; i++) {
        const d = Math.hypot(px[i] - ex, pz[i] - ez);
        if (d > REACH) { pyres--; px[i] = px[pyres]; pz[i] = pz[pyres]; pSeed[i] = pSeed[pyres]; pBorn[i] = pBorn[pyres]; i--; continue; }
        pd[i] = d;
      }
      for (let i = 0; i < pyres; i++) { let j = i; const d = pd[i]; while (j > 0 && pd[order[j - 1]] > d) { order[j] = order[j - 1]; j--; } order[j] = i; }
    }
    // Where a fire's cards stand: x, y, z in its own metres, width, height. The first is the body, the rest are tongues.
    const SHEETS = [[0, .35, 0, 3.3, 4.6], [.7, .45, .3, 1.9, 3.3], [-.75, .4, -.22, 2, 3.6], [.1, .9, -.55, 1.7, 3.9], [-.15, .3, .72, 1.8, 2.5], [1.2, .2, -.2, 1.3, 2.1], [-1.3, .18, .25, 1.35, 1.9], [.55, .1, .95, 1.1, 1.4], [-.6, .1, -.98, 1.1, 1.5]];
    let steady = 0;                                  // glows that stay where they are, behind the moving ones and the rings
    function glow(kind, x, y, z, size, r, g, b, seed, lit, thin, tall) {
      if (steady >= GLOW) return; const o = steady++ * 4, A = glows.a.array, B = glows.b.array, C = glows.c.array;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = size; B[o] = r; B[o + 1] = g; B[o + 2] = b; B[o + 3] = seed; C[o] = kind; C[o + 1] = lit; C[o + 2] = thin; C[o + 3] = tall;
    }
    const layers = d => d < 90 ? tier.deep : d < 220 ? Math.min(2, tier.deep) : 1;
    function layPyres(ex, ez) {
      sortPyres(ex, ez);
      const ox = origin.x, oz = origin.z, HA = heap.a.array, HB = heap.b.array, FA = flames.a.array, FB = flames.b.array; let h = 0, f = 0, r = 0;
      const fires = Math.min(pyres, tier.fires);
      for (let k = 0; k < fires; k++) {
        const i = order[k], x = px[i] - ox, z = pz[i] - oz, d = pd[i], seed = pSeed[i], yaw = seed * 6.283, c = Math.cos(yaw), s = Math.sin(yaw), size = .92 + seed * .26;
        if (h < tier.heaps && d < tier.heapFar + 8) { const o = h++ * 4; HA[o] = x; HA[o + 1] = z; HA[o + 2] = size; HA[o + 3] = yaw; HB[o] = seed; HB[o + 1] = tier.heapFar; }
        const cards = d < 55 ? tier.near : d < 170 ? tier.mid : 1;
        for (let j = 0; j < cards && f < tier.sheets; j++) {
          const v = SHEETS[j], o = f++ * 4, grow = cards === 1 ? 1.12 : 1;
          FA[o] = x + (v[0] * c + v[2] * s) * size; FA[o + 1] = v[1] * size; FA[o + 2] = z + (v[2] * c - v[0] * s) * size; FA[o + 3] = v[4] * size * grow;
          FB[o] = v[3] * size * grow; FB[o + 1] = (seed * 7.3 + j * .371) % 1; FB[o + 2] = seed; FB[o + 3] = cards === 1 ? 1 : .88;
        }
        // its light: on the earth, on the grass (a second sheet over the blades, which would hide the first), in the air
        if (tier === TIERS.low || d > 140) glow(POOL, x, .3, z, 26 * size, .36, .104, .019, seed, seed, 1, 1);
        else { glow(POOL, x, .05, z, 24 * size, .24, .07, .013, seed, seed, 1, 1); glow(POOL, x, .42, z, 30 * size, .2, .058, .011, seed, seed, 1, 1); }
        glow(HALO, x, 2.2, z, 15 * size, .3, .082, .014, seed, seed, .34, 1);
      }
      for (let k = 0; k < MAX.hot; k++) if (k < fires && k < tier.hot && pd[order[k]] < 150) { const i = order[k]; hotV[k].set(px[i] - ox, pz[i] - oz, 1, pSeed[i]); } else hotV[k].set(0, 0, 0, -1);
      // smoke, the furthest first so that nearer columns lie over it; close ones have depth
      const SA = haze.a.array, SB = haze.b.array, SC = haze.c.array;
      let want = 0, end = 0; for (; end < fires && want < tier.ribbons; end++) want += layers(pd[order[end]]);
      for (let k = end - 1; k >= 0; k--) {
        const i = order[k], d = pd[i], seed = pSeed[i], n = layers(d), x = px[i] - ox, z = pz[i] - oz;
        for (let j = 0; j < n && r < tier.ribbons; j++) {
          const o = r++ * 4, a = seed * 40 + j * 2.1;
          SA[o] = x + Math.cos(a) * .5 * j; SA[o + 1] = 2.1; SA[o + 2] = z + Math.sin(a) * .5 * j; SA[o + 3] = (56 + seed * 34) * (1 - j * .14);
          SB[o] = (seed * 3.7 + j * .29) % 1; SB[o + 1] = seed; SB[o + 2] = pBorn[i]; SB[o + 3] = n === 1 ? .95 : n === 2 ? .88 : .84; SC[o] = SMOKE;
        }
      }
      for (let k = r; k < tier.ribbons; k++) { SA[k * 4 + 3] = 0; SB[k * 4 + 3] = 0; SB[k * 4 + 1] = 9; SC[k * 4] = SMOKE; }
      count(heap, h); push(heap.a, 0, h); push(heap.b, 0, h);
      count(flames, f); push(flames.a, 0, f); push(flames.b, 0, f);
      push(haze.a, 0, tier.ribbons); push(haze.b, 0, tier.ribbons); push(haze.c, 0, tier.ribbons);
      stats.pyres = fires;
    }

    /* ---------- lists, read again when the survivor has moved ---------- */
    const origin = { x: 1e9, z: 1e9 }, last = { x: 1e9, z: 1e9, blocks: -1, t: 0 }, share = { ash: 0, orchard: 0, deadwood: 0, mire: 0 }, want = vector();
    const stats = { draws: 0, triangles: 0, pyres: 0, crows: 0, lights: 0, refreshes: 0, refreshMs: 0, worstRefresh: 0 };
    const loot = [], gone = new Set(), none = [], keyOf = (x, z) => Math.round(x * 2) * 65536 + Math.round(z * 2);
    const nearD = F32(MAX.lamps);
    // Keeps the nearest few of the things moths and flies go to.
    function lampAt(x, y, z, kind, d, from, to) {
      if (d > nearD[to - 1]) return; let k = to - 1;
      while (k > from && nearD[k - 1] > d) { nearD[k] = nearD[k - 1]; lampV[k].copy(lampV[k - 1]); k--; }
      nearD[k] = d; lampV[k].set(x - origin.x, y, z - origin.z, kind);
    }
    // Read in four slices, a frame each, so that no frame pays for all of it (`whole`: at once, on arriving somewhere).
    let slice = 0;
    function refresh(ex, ez, whole) {
      const t0 = performance.now(), active = plain && plain.active && plain.active.length ? plain.active : none;
      if (whole) slice = 0;
      do {
        if (slice === 0) {
          asked = false; if (fresh) since = clockV.x;
          last.x = ex; last.z = ez; last.blocks = active.length; last.t = clockV.x; steady = MOVING + RINGS; loot.length = 0;
          for (const b of active) {
            for (let i = 0; i < b.pyres.length; i += 2) meet(b.pyres[i], b.pyres[i + 1], ex, ez);
            for (const v of b.loot) {
              const d = Math.hypot(v.x - ex, v.z - ez); if (d > 110 || loot.length >= tier.loot || gone.has(keyOf(v.x, v.z))) continue;
              const s = P.hash(Math.round(v.x * 10), Math.round(v.z * 10), 87, 3); loot.push(v);
              glow(THREAD, v.x - origin.x, 1.5, v.z - origin.z, .8, .5, .34, .15, s, -1, 1, 3.4); glow(GLINT, v.x - origin.x, .75, v.z - origin.z, .85, 1.15, .75, .32, s, -1, 1, 1);
            }
          }
          if (!plain) { const l = world.spots('pyres', ex, ez, 200); for (let i = 0; i < l.length; i += 2) meet(l[i], l[i + 1], ex, ez); }
          layPyres(ex, ez); fresh = !!plain && active === none;
          const from = MOVING + RINGS; count(glows, steady); push(glows.a, from, steady - from); push(glows.b, from, steady - from); push(glows.c, from, steady - from);
        } else if (slice === 1) {                    // lamps for the moths, what rots for the flies
          const split = Math.ceil(tier.lamps * .6); nearD.fill(1e9); for (const v of lampV) v.w = -1;
          for (const b of active) {
            if (Math.abs(b.x0 + 64 - ex) > 100 || Math.abs(b.z0 + 64 - ez) > 100) continue;
            for (const v of b.lamps) lampAt(v.x, v.y, v.z, v.color, Math.hypot(v.x - ex, v.z - ez), 0, split);
            for (const it of b.items) if (ROT.has(it.part.name)) for (let i = 0, v = it.data; i < v.length; i += 8) lampAt(b.x0 + v[i], v[i + 1] + .5, b.z0 + v[i + 2], 9, Math.hypot(b.x0 + v[i] - ex, b.z0 + v[i + 2] - ez), split, tier.lamps);
          }
        } else if (slice === 2) scoutSeats(active, ex, ez);
        else { wisps(active, ex, ez); P.landAt(ex, ez, share); }
        slice = (slice + 1) % 4;
      } while (whole && slice);
      const ms = performance.now() - t0; stats.refreshes++; stats.refreshMs = ms; if (!whole) stats.worstRefresh = Math.max(stats.worstRefresh, ms);
    }

    /* ---------- what the game asks for ---------- */
    // The dead come up: clods thrown out of the hole, dust rolling away from it. size: 1 a man, 3 the Colossus.
    function burst(x, z, size = 1) {
      if (!loaded || !world) return;
      const many = Math.min(tier.bits, Math.round(tier.clods * Math.min(3, Math.sqrt(size) * 1.0))), A = motes.a.array, B = motes.b.array, C = motes.c.array, t = clockV.x, big = Math.sqrt(size);
      for (let k = 0; k < many; k++) {
        const o = (bitsFrom + bitAt) * 4, a = rnd() * 6.283, r = R(.1, .65) * size, out = R(.5, 2.7) * big; bitAt = (bitAt + 1) % tier.bits;
        A[o] = x - origin.x + Math.cos(a) * r; A[o + 1] = .03; A[o + 2] = z - origin.z + Math.sin(a) * r; A[o + 3] = R(.022, .085) * big; B[o] = Math.cos(a) * out; B[o + 1] = R(1.8, 5.2) * big; B[o + 2] = Math.sin(a) * out; B[o + 3] = t + rnd() * .22; C[o] = CLOD;
      }
      dirtyBits = true;
      for (let k = 0, n = Math.min(tier.puffs, quality === 'low' ? 3 : 6); k < n; k++) { const a = k / n * 6.283 + rnd(); puff(x + Math.cos(a) * .4 * size, .35 * big, z + Math.sin(a) * .4 * size, Math.cos(a) * R(.9, 2.1) * big, R(.7, 2) * big, Math.sin(a) * R(.9, 2.1) * big, R(.5, .88) * size, 0, R(1.6, 2.6)); }
    }
    function puff(x, y, z, vx, vy, vz, size, water, lasts) {
      const o = (puffFrom + puffAt) * 4, A = haze.a.array, B = haze.b.array, C = haze.c.array; puffAt = (puffAt + 1) % tier.puffs;
      A[o] = x - origin.x; A[o + 1] = y; A[o + 2] = z - origin.z; A[o + 3] = size; B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; B[o + 3] = clockV.x; C[o] = PUFF; C[o + 1] = water; C[o + 2] = lasts; dirtyPuffs = true;
    }
    // A step in water: a crown of drops, a ring that runs out. size: 1 a step, 2 a fall or a wheel.
    function splash(x, z, size = 1) {
      if (!loaded || !world) return;
      const many = Math.min(tier.bits, Math.round((quality === 'low' ? 5 : 10) * size)), A = motes.a.array, B = motes.b.array, C = motes.c.array, t = clockV.x;
      for (let k = 0; k < many; k++) {
        const o = (bitsFrom + bitAt) * 4, a = rnd() * 6.283, out = R(.5, 1.5) * size; bitAt = (bitAt + 1) % tier.bits;
        A[o] = x - origin.x + Math.cos(a) * .12 * size; A[o + 1] = .03; A[o + 2] = z - origin.z + Math.sin(a) * .12 * size; A[o + 3] = R(.007, .018); B[o] = Math.cos(a) * out; B[o + 1] = R(1, 2.6) * Math.sqrt(size); B[o + 2] = Math.sin(a) * out; B[o + 3] = t + rnd() * .05; C[o] = DROP;
      }
      dirtyBits = true;
      const o = (MOVING + ringAt) * 4, a = glows.a.array, b = glows.b.array, l = scene.fog.color; ringAt = (ringAt + 1) % RINGS;
      a[o] = x - origin.x; a[o + 1] = .05; a[o + 2] = z - origin.z; a[o + 3] = 1.5 * size; b[o] = l.r * .34 + .003; b[o + 1] = l.g * .36 + .004; b[o + 2] = l.b * .4 + .004; b[o + 3] = 0; glows.c.array[o + 1] = t; dirtyRings = true;
    }
    let dirtyBits = false, dirtyPuffs = false, dirtyRings = false;
    function collected(x, z) {
      let best = 16, found = null; for (const v of loot) { const d = (v.x - x) ** 2 + (v.z - z) ** 2; if (d < best) { best = d; found = v; } }
      if (found) { gone.add(keyOf(found.x, found.z)); asked = true; } else gone.add(keyOf(x, z));
    }
    function heaps(x, z, range, out) { out.length = 0; for (let i = 0; i < pyres; i++) if ((px[i] - x) ** 2 + (pz[i] - z) ** 2 < range * range) out.push(px[i], pz[i], burningAt(pSeed[i], clockV.y)); return out; }

    /* ---------- every frame ---------- */
    function seat() { for (const m of meshes) { m.position.set(origin.x < 1e8 ? origin.x : 0, 0, origin.z < 1e8 ? origin.z : 0); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; } }
    // What was thrown keeps its place in the world when the local origin steps.
    function shift(dx, dz) {
      const A = motes.a.array, H = haze.a.array, G = glows.a.array;
      for (let i = 0; i < tier.bits; i++) { A[(bitsFrom + i) * 4] -= dx; A[(bitsFrom + i) * 4 + 2] -= dz; }
      for (let i = 0; i < tier.puffs; i++) { H[(puffFrom + i) * 4] -= dx; H[(puffFrom + i) * 4 + 2] -= dz; }
      for (let i = 0; i < RINGS; i++) { G[(MOVING + i) * 4] -= dx; G[(MOVING + i) * 4 + 2] -= dz; }
      dirtyBits = dirtyPuffs = dirtyRings = true;
    }
    const wrap = (v, by) => v - Math.floor(v / by) * by, show = (d, on) => { d.mesh.visible = on && d.n > 0 || !d.mesh.userData.drawn; };
    function update(eye, dt, night) {
      if (!world || !loaded) return;
      dt = Math.min(dt, .1); clockV.x += dt; clockV.y = night;
      const ox = Math.round(eye.x / WINDOW) * WINDOW, oz = Math.round(eye.z / WINDOW) * WINDOW, moved = ox !== origin.x || oz !== origin.z, t = clockV.x;
      if (moved) { if (origin.x < 1e8) shift(ox - origin.x, oz - origin.z); origin.x = ox; origin.z = oz; seat(); }
      eyeV.set(eye.x - ox, eye.y, eye.z - oz);
      // the wind goes round a little and comes in long breaths; what floats is carried by the sum of it
      const a = .53 + Math.sin(t * .021) * .35, w = .85 + Math.sin(t * .11) * .17 + Math.sin(t * .037 + 2) * .15;
      windV.x = Math.cos(a) * w; windV.y = Math.sin(a) * w;
      driftV.x = wrap(driftV.x + windV.x * dt * 1.1, 32 * 200); driftV.y = wrap(driftV.y + windV.y * dt * 1.1, 32 * 200); driftV.z = wrap(driftV.z + windV.x * dt * .35, MISTBOX); driftV.w = wrap(driftV.w + windV.y * dt * .35, MISTBOX);
      const blocks = plain && plain.active ? plain.active.length : 0;
      // (blocks come from the maker's thread: until the first is here there is nothing to read, and none is made for this)
      if (!fresh && (eye.x - last.x) ** 2 + (eye.z - last.z) ** 2 > 150 * 150) arrive();
      if (fresh) { if (blocks || moved || !plain) refresh(eye.x, eye.z, true); }
      else if (moved) { slice = 0; refresh(eye.x, eye.z, false); refresh(eye.x, eye.z, false); }   // (these two are measured from the origin)
      else if (slice || asked || (eye.x - last.x) ** 2 + (eye.z - last.z) ** 2 > 64 || blocks !== last.blocks && t - last.t > .5) refresh(eye.x, eye.z, false);
      // how full the air is: ash, dust, leaves; mist: how much, how wet the ground must be for it
      const k = first ? 1 : Math.min(1, dt * .5), ash = share.ash || 0, trees = Math.max(share.orchard || 0, (share.deadwood || 0) * .8), mire = share.mire || 0; if (!fresh) first = false;
      airV.x += (Math.min(1, .05 + ash * .85 + night * .28) - airV.x) * k; airV.y += ((1 - night * .8) * (1 - ash * .5) - airV.y) * k; airV.z += (Math.min(1, trees * .95 + .05) - airV.z) * k; airV.w += (ash - airV.w) * k;
      mistV.x += (.3 + night * .62 + mire * .1 - mistV.x) * k; mistV.y += (.36 - night * .5 - mistV.y) * k;
      if (night > was && night > LIT && was >= 0) for (let i = 0; i < pyres && i < 6; i++) { const j = order[i], at = LIT + pSeed[j] * SPREAD + .02; if (was < at && night >= at && pd[j] < 90) tell('pyre', px[j], 1, pz[j]); }
      was = night;
      drift(dt, eye.x, eye.z, night); fly(dt, eye.x, eye.y, eye.z, night);
      if (dirtyBits) { dirtyBits = false; push(motes.a, bitsFrom, tier.bits); push(motes.b, bitsFrom, tier.bits); push(motes.c, bitsFrom, tier.bits); }
      if (dirtyPuffs) { dirtyPuffs = false; push(haze.a, puffFrom, tier.puffs); push(haze.b, puffFrom, tier.puffs); push(haze.c, puffFrom, tier.puffs); }
      if (dirtyRings) { dirtyRings = false; push(glows.a, MOVING, RINGS); push(glows.b, MOVING, RINGS); push(glows.c, MOVING, RINGS); }
      ringV.set(ring.x - origin.x, ring.z - origin.z, ring.radius, ring.height); show(circle, ring.height > .01);
      show(flames, night > LIT); show(heap, true); show(crows, true);
      let draws = 0, tris = 0; for (let i = 0; i < meshes.length; i++) { const m = meshes[i], g = m.geometry; if (m.visible && g.instanceCount) { draws += m.castShadow ? 2 : 1; tris += g.instanceCount * g.index.count / 3 * (m.castShadow ? 2 : 1); } }
      stats.draws = draws; stats.triangles = tris;
    }
    let first = true, was = -1;

    // Somewhere else all at once: crows, cold lights and the air begin anew there.
    function arrive() { fresh = first = true; river = -1; cIs.fill(NONE); fIs.fill(0); fTime.fill(0); fMany.fill(0); lIs.fill(0); }
    function use(w) { world = w; pyres = 0; origin.x = origin.z = 1e9; left = false; dusk = was = -1; loot.length = 0; gone.clear(); arrive(); }
    function setQuality(q) {
      if (q === quality || !TIERS[q]) return;
      quality = q; tier = TIERS[q]; asked = true;
      if (loaded) { count(circle, tier.ring); heap.mesh.castShadow = tier.shadow; arrangeSoft(); arrangeMotes(); }
    }
    // Gives everything back, when the level is left.
    function free() { loaded = false; group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) m.dispose(); }); field.dispose(); group.removeFromParent(); }
    self = { group, load, use, update, setQuality, stats, startle, burst, splash, collected, free, loot, heaps, ring, hear: null };
    return self;
  }
  P.life = life;
  return P;
});
