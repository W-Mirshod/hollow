// The Hollow: the ground of the plain. One mesh for ten kilometres of earth, asphalt, mud, ash and black water, and one
// kind of blade for everything that grows on it: dead grass, tussocks, sedge and rotten wheat.
//
//   HollowPlain.ground({ THREE, TSL, renderer, scene, camera, land, quality, plain })
//     -> { group, load(), use(world), update(eye, dt, night), setQuality(q), press(i, x, z, r, strength), stats }
//
// How it stays cheap and steady (docs/ECLIPSE_PLAIN.md has the rules):
//   - everything is measured from a corner near the eye, moved in whole steps of 4 m. What repeats in the world (masks,
//     noise, surfaces) gets that corner wrapped to its own period on the CPU, so a shader never sees a large number.
//     Every period divides 1024 m, so nothing jumps when the wrap comes round;
//   - what lies where comes from the two masks the blocks paint (stream.js). The surface sorts nine kinds of ground by
//     their share at a point and fetches only the first two;
//   - texture fetches of the surface, full screen: 2 masks + 2 noise + 2 (colour, normal and roughness) = 6 over most of
//     it, and 2 more in the seams between two grounds (a branch): 8 at most, no loops. Low: 2 masks + 1 noise + 1 colour
//     = 4, one more in the seams; the relief comes from the colour's own height there. Standing water reads the noise
//     once more for the clouds it mirrors, but its bed has no second ground: 7. Only along the very edge of a water, a
//     hand's breadth, do both meet: 9. The sun's shadow is extra;
//   - blades stand in patches of 4 m, dealt out round the eye in rings of falling detail, one instanced draw a ring. The
//     vertex shader reads the masks and decides what a blade is, so grass, sedge and wheat share the triangles.
//     The list of patches in view is dealt again only when the eye has moved or turned a little (some microseconds).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const WINDOW = 1024, SMALL = 64, SNAP = 4;          // metres: the masks' period, the surfaces' period, the corner's step

  // The nine grounds. file: its set under textures/plain (stand: what serves until it is there). tile: metres a repeat;
  // turned: metres a repeat for the second, turned sampling (3-4-5 turn: 12.8 m must be a whole number of them; none: the
  // second sampling is only mirrored, for grounds with a grain). road: laid along the road. mean: the mean colour it is
  // pulled toward (linear), so that whatever scan is used they lie in one light. pull: how far. bump, rough: the relief's
  // gain and the range its roughness is spread over.
  const LAYERS = [
    { id: 'meadow', tinted: true, stand: 'meadow', tile: 64 / 25, turned: 12.8 / 4, mean: [.112, .098, .052], pull: .9, bump: 1.5, rough: [.8, 1] },
    { id: 'stubble', tinted: true, stand: 'plain/straw', tile: 64 / 25, turned: 0, mean: [.118, .094, .052], pull: .9, bump: 1.4, rough: [.8, 1] },
    { id: 'litter', stand: 'burnt', tile: 64 / 28, turned: 12.8 / 5, mean: [.082, .058, .032], pull: .8, bump: 1.3, rough: [.6, 1] },
    { id: 'soil', stand: 'plain/earth', tile: 64 / 26, turned: 12.8 / 4, mean: [.066, .051, .035], pull: .8, bump: 1.4, rough: [.7, 1] },
    { id: 'mud', stand: 'mud', tile: 64 / 26, turned: 12.8 / 4, mean: [.05, .038, .025], pull: .8, bump: 1.3, rough: [.35, .9] },
    { id: 'peat', stand: 'plain/earth', tile: 64 / 25, turned: 12.8 / 5, mean: [.027, .022, .016], pull: .85, bump: 1.4, rough: [.4, .95] },
    { id: 'ash', stand: 'burnt', tile: 64 / 25, turned: 12.8 / 4, mean: [.05, .047, .043], pull: .85, bump: 1.2, rough: [.75, 1] },
    { id: 'track', stand: 'track', tile: 64 / 24, turned: 0, road: true, mean: [.07, .053, .035], pull: .85, bump: 1.5, rough: [.55, 1] },
    { id: 'asphalt', stand: 'asphalt', tile: 64 / 16, turned: 0, road: true, mean: [.06, .058, .052], pull: .8, bump: 1.2, rough: [.6, 1] }
  ];
  const GREY = .1;                                     // the mean light of meadow and stubble once graded: their tint is laid over it

  // Per tier. range: metres of blades. full: blades a square metre at the feet; near: metres to which all of them stand,
  // beyond that they thin as (near / d) ^ fall and widen to keep the cover. rings: [from metres, the blades' shapes in turn (FORM)].
  const TIERS = Object.freeze({
    high: Object.freeze({ range: 58, full: 280, near: 3.6, fall: 1.35, wide: 1, rings: [[0, '3120'], [2.5, '3101'], [7, '2101'], [15, '10'], [29, '10']] }),
    medium: Object.freeze({ range: 38, full: 210, near: 3.2, fall: 1.35, wide: 1.15, rings: [[0, '3120'], [2.5, '2101'], [7, '2101'], [15, '10']] }),
    low: Object.freeze({ range: 19, full: 84, near: 2.6, fall: 1.2, wide: 1.4, rings: [[0, '2101'], [3, '10'], [9, '10']] })
  });
  const PATCH = 4, CLUMPS = 20, TUFT = .8;            // metres a patch; clumps a square metre; metres a tussock (64 m must be a whole number)

  function ground(env) {
    const { THREE, TSL, scene, camera, plain } = env;
    const { Fn, If, attribute, positionGeometry, cameraViewMatrix, vec2, vec3, vec4, ivec2, float, int, mix, select, sin, cos, step, smoothstep, clamp, floor, fract, abs, sign, max, min, pow, sqrt, exp, dot, length, normalize, texture, textureLoad, varying, varyingProperty, property, uniform, time, dFdx, dFdy } = TSL;
    const group = new THREE.Group(); group.name = 'plain-ground'; scene.add(group);
    let quality = TIERS[env.quality] ? env.quality : 'high', tier = TIERS[quality], loading = null, ready = false;

    /* ---------- what the shaders know ---------- */
    const corner = new THREE.Vector3(1e9, 0, 1e9);     // the local corner everything is measured from
    const U = {
      big: uniform(new THREE.Vector2()), small: uniform(new THREE.Vector2()),        // the corner in the 1024 m and 64 m windows
      eye: uniform(new THREE.Vector3()), px: uniform(.0015),                          // the eye from the corner; a pixel's width a metre off
      reach: uniform(400), range: uniform(tier.range),                                // metres: masks hold, blades stand
      thin: uniform(new THREE.Vector4(1, 1, 1, 1)),                                   // near, fall, width, blades a ring-0 patch holds
      roadZ: uniform(new THREE.Vector4()), roadX: uniform(new THREE.Vector4()),       // the nearest road each way: middle from the corner, half its width, row (-1: none), 1 a track
      along: uniform(new THREE.Vector2()),                                            // the corner's place along the roads' table
      sun: uniform(new THREE.Vector3(0, 1, 0)), sunUp: uniform(.25), glow: uniform(new THREE.Color()),
      zenith: uniform(new THREE.Color()), horizon: uniform(new THREE.Color()),
      press: [uniform(new THREE.Vector4(0, 0, 1, 0)), uniform(new THREE.Vector4(0, 0, 1, 0))]
    };
    const one = float(1), turn = v => vec2(v.x.mul(.6).sub(v.y.mul(.8)), v.x.mul(.8).add(v.y.mul(.6))), back = v => vec2(v.x.mul(.6).add(v.y.mul(.8)), v.y.mul(.6).sub(v.x.mul(.8)));
    const toView = n => cameraViewMatrix.mul(vec4(n, 0)).xyz, grey = c => dot(c, vec3(.2126, .7152, .0722));

    // One noise for all of it, 256 texels: r, g the slope of a lumpy little land (hummocks a metre or two across), b its
    // height, a slow blotches. Read once over 64 m (the lie of the ground underfoot) and once, turned, over 204.8 m.
    const NOISE = (() => {
      const S = 256, h = new Float32Array(S * S), data = new Uint8Array(S * S * 4), H = P.hash, wrap = (v, n) => ((v % n) + n) % n;
      const value = (x, y, n, salt) => {
        const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
        const at = (p, q) => H(wrap(p, n), wrap(q, n), salt, 11);
        return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
      };
      const N = 26;                                     // hummocks a side
      const domes = (x, y) => {
        const u = x / S * N, v = y / S * N, i = Math.floor(u), j = Math.floor(v); let top = 0;
        for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
          const a = wrap(p, N), b = wrap(q, N), r = .45 + .5 * H(a, b, 3, 11), dx = p + H(a, b, 1, 11) - u, dy = q + H(a, b, 2, 11) - v, d = 1 - (dx * dx + dy * dy) / (r * r);
          if (d > 0) top = Math.max(top, d * (2 - d) * (.35 + .65 * H(a, b, 4, 11)));
        }
        return top;
      };
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = domes(x, y) * .2 + value(x, y, 7, 21) * .36 + value(x, y, 19, 22) * .27 + value(x, y, 53, 23) * .17;
      let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const o = y * S + x, sx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], sy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
        data[o * 4] = byte(.5 - sx * 3.2); data[o * 4 + 1] = byte(.5 - sy * 3.2); data[o * 4 + 2] = byte((h[o] - lo) / (hi - lo));
        data[o * 4 + 3] = byte((value(x, y, 13, 31) * .6 + value(x, y, 29, 32) * .4 - .5) * 1.5 + .5);
      }
      const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.name = 'plain-lie'; t.needsUpdate = true; return t;
    })();
    const lieAt = p => p.add(U.small).div(SMALL), swellAt = p => turn(p.add(U.big)).div(204.8);

    // Where the roads run: a row each, the middle every 8 m (r here, g at the next step), so that ruts and lanes follow them.
    const STEP = 8, ROWS = P.ROADS.length, COLS = P.SIZE / STEP + 1;
    const ROADS = (() => {
      const d = new Float32Array(ROWS * COLS * 4);
      P.ROADS.forEach((r, j) => { const t0 = r.axis === 'z' ? P.MIN.z : P.MIN.x; for (let i = 0; i < COLS; i++) { const o = (j * COLS + i) * 4; d[o] = r.c(t0 + i * STEP) - r.at; d[o + 1] = r.c(t0 + (i + 1) * STEP) - r.at; } });
      const t = new THREE.DataTexture(d, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
    })();
    // Metres across a road's middle (vertex shader): the faces are small enough near the eye to carry it.
    const across = (road, u, t, t0) => {
      const f = clamp(t.add(t0).div(STEP), 0, COLS - 1.01), i = floor(f), c = textureLoad(ROADS, ivec2(int(i), int(max(road.z, 0)))), slope = c.y.sub(c.x).div(STEP);
      return select(road.z.lessThan(0), float(900), u.sub(road.x).sub(mix(c.x, c.y, f.sub(i))).div(sqrt(slope.mul(slope).add(1))));
    };

    /* ---------- what lies where, the same for the ground and the blades ---------- */
    // Wind: gusts some eighty metres apart, crossing the land at a walk to a run (whole waves in 1024 m).
    const TAU = Math.PI * 2 / WINDOW;
    const gust = p => {
      const w = p.add(U.big), a = w.x.mul(TAU * 10).add(w.y.mul(TAU * 7)).sub(time.mul(.62)), b = w.x.mul(TAU * -5).add(w.y.mul(TAU * 17)).sub(time.mul(.47));
      const g = sin(a.add(sin(b).mul(1.3))).mul(.5).add(.5);
      return g.mul(g);
    };
    // The colour of what grows: olive where it is damp, dead straw where dry, russet in broad stains. n, N: the two readings of the noise.
    const LUSH = vec3(.066, .067, .035), STRAW = vec3(.152, .126, .072), RUSSET = vec3(.112, .074, .043), SEDGE = vec3(.082, .07, .038), WHEAT = vec3(.156, .129, .08), MOULD = vec3(.072, .063, .048);
    const growth = (dry, wet, n, N) => {
      const d = smoothstep(.12, .82, dry.add(N.b.sub(.5).mul(.9)).add(n.a.sub(.5).mul(.35)));
      const c = mix(mix(LUSH, STRAW, d), RUSSET, smoothstep(.56, .74, N.a).mul(.7));
      return mix(c, SEDGE, smoothstep(.45, .7, wet));
    };
    const rot = (n, N) => mix(WHEAT, MOULD, smoothstep(.42, .75, N.a.mul(.65).add(n.a.mul(.35))).mul(.8));
    const wheatShare = (dry, tall) => smoothstep(.6, .7, tall).mul(smoothstep(.5, .6, dry));
    // Standing water: metres-deep in no sense, only above or below 0. The hollows of the lie fill first.
    const pool = (wet, n, N) => wet.mul(1.7).sub(1.2).sub(n.b.sub(.5).mul(.75)).sub(N.b.sub(.5).mul(.35));

    // How far the hummocks and the swells tip the light, and how far blades standing up lean it toward a low sun.
    const LIE = .3, SWELL = .26, STAND = .62;

    /* ---------- the surface ---------- */
    const LUM = [.2126, .7152, .0722];
    const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, srgb = v => Math.round(255 * Math.min(1, v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055));
    // The sets, straight into two array textures, graded on the way: colour pulled to its mean, the texel's height (how
    // much lighter than its fellows it is) into the colour's alpha, relief and roughness spread as the table says. The
    // detail stays at 512 (relief is seen by its light, not its texels) and saves a third of the memory.
    const bitmap = async url => {
      const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      const blob = await r.blob(); try { return await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { return createImageBitmap(blob); }
    };
    const pixels = (image, size) => {
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(image, 0, 0, size, size); if (image.close) image.close(); return x.getImageData(0, 0, size, size).data;
    };
    const L = new Float32Array(256); for (let i = 0; i < 256; i++) L[i] = lin(i);
    function gradeColor(out, o0, src, l) {
      const n = src.length, mean = [0, 0, 0]; let count = 0, m2 = 0, m1 = 0;
      for (let o = 0; o < n; o += 52) { for (let c = 0; c < 3; c++) mean[c] += L[src[o + c]]; const g = (src[o] * 2 + src[o + 1] * 5 + src[o + 2]) >> 3; m1 += g; m2 += g * g; count++; }
      m1 /= count; const spread = 52 / Math.max(4, Math.sqrt(m2 / count - m1 * m1));
      const gain = mean.map((v, c) => Math.pow(l.mean[c] / Math.max(1e-4, v / count), l.pull));
      if (l.tinted) { const y = gain.reduce((s, g, c) => s + g * mean[c] / count * LUM[c], 0); for (let c = 0; c < 3; c++) gain[c] *= GREY / y; }
      const [R, G, B] = gain.map(g => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) t[i] = srgb(L[i] * g); return t; });
      for (let i = 0, o = o0; i < n; i += 4, o += 4) {
        const h = 128 + (((src[i] * 2 + src[i + 1] * 5 + src[i + 2]) >> 3) - m1) * spread;
        out[o] = R[src[i]]; out[o + 1] = G[src[i + 1]]; out[o + 2] = B[src[i + 2]]; out[o + 3] = h < 0 ? 0 : h > 255 ? 255 : h;
      }
    }
    function gradeDetail(out, o0, src, l) {
      const bump = new Uint8Array(256), rough = new Uint8Array(256);
      for (let i = 0; i < 256; i++) { bump[i] = Math.max(0, Math.min(255, Math.round(127.5 + (i - 127.5) * l.bump))); rough[i] = Math.round(255 * (l.rough[0] + (l.rough[1] - l.rough[0]) * i / 255)); }
      for (let i = 0, o = o0; i < src.length; i += 4, o += 4) { out[o] = bump[src[i]]; out[o + 1] = bump[src[i + 1]]; out[o + 2] = rough[src[i + 2]]; out[o + 3] = 255; }
    }
    const arrays = new Map();
    function surfaces(size) {
      if (arrays.has(size)) return arrays.get(size);
      const job = (async () => {
        const base = new URL('../textures/', SCRIPT || location.href), n = LAYERS.length, D = 512, color = new Uint8Array(size * size * 4 * n), detail = new Uint8Array(D * D * 4 * n);
        const one = async (set, file, px) => pixels(await bitmap(stamped(new URL(`${set}/${file}-${px}.webp`, base).href)), px);
        await Promise.all(LAYERS.map(async (l, i) => {
          let set = 'plain/g_' + l.id, c; try { c = await one(set, 'c', size); } catch (e) { set = l.stand; c = await one(set, 'c', size); }
          gradeColor(color, i * size * size * 4, c, l); gradeDetail(detail, i * D * D * 4, await one(set, 'n', D), l);
        }));
        const make = (data, px, srgb, name) => {
          const t = new THREE.DataArrayTexture(data, px, px, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
          t.anisotropy = size > 512 ? 8 : 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.name = name; t.needsUpdate = true;
          t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };      // (it lies on the GPU now: some forty megabytes given back)
          return t;
        };
        return { color: make(color, size, true, 'plain-ground/c'), detail: make(detail, D, false, 'plain-ground/n') };
      })().catch(e => { console.warn('[The Hollow] the plain\'s ground has no surfaces:', e.message || e); return null; });
      arrays.set(size, job); return job;
    }
    const blank = v => { const t = new THREE.DataArrayTexture(new Uint8Array(LAYERS.length * 4).map((_, i) => v[i % 4]), 1, 1, LAYERS.length); t.needsUpdate = true; return t; };
    const COLOR = blank([90, 80, 60, 128]), DETAIL = blank([128, 128, 230, 255]);
    let arrColor = COLOR, arrDetail = DETAIL; const samplers = [];   // every node that reads them, to hand them another size

    function terrainMaterial(low) {
      const m = plain.precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 })); m.name = 'plain-ground' + (low ? '-low' : '');
      const at = varying(positionGeometry.xz, 'vGround'), lat = varying(vec2(across(U.roadZ, positionGeometry.x, positionGeometry.z, U.along.y), across(U.roadX, positionGeometry.z, positionGeometry.x, U.along.x)), 'vAcross');
      const gN = property('vec3', 'gNormal'), gR = property('float', 'gRough'), gE = property('vec3', 'gShine'), gS = property('float', 'gSpecular');
      m.setupSpecular = () => { TSL.specularColor.assign(vec3(.04).mul(gS)); TSL.specularColorBlended.assign(vec3(.04).mul(gS)); TSL.specularF90.assign(gS); };   // (a meadow is a tangle, it has no sheen)
      const fetch2 = (arr, st, layer, gx, gy) => { const t = texture(arr, st).depth(layer).grad(gx, gy); samplers.push(t); return t; };
      m.colorNode = Fn(() => {
        const p = at.toVar(), toEye = p.sub(U.eye.xz), dist = length(toEye).toVar(), w = p.add(U.big).div(WINDOW), dx = dFdx(p).toVar(), dy = dFdy(p).toVar();
        const hold = one.sub(smoothstep(U.reach.sub(70), U.reach, dist)).toVar();
        const a = texture(plain.masks.a, w).mul(hold).toVar(), b = mix(vec4(.5, .1, .9, .3), texture(plain.masks.b, w), hold).toVar();
        const n = texture(NOISE, lieAt(p)).toVar();
        const N = (low ? vec4(.5, .5, n.a, n.b) : texture(NOISE, swellAt(p))).toVar();
        // what breaks every border: blotches of a metre or two and the lie of the ground
        const e = n.a.sub(.5).mul(.9).add(n.b.sub(.5).mul(.7)).toVar();
        const soil = a.x, dry = b.x, wet = b.y, tall = b.w;

        // The roads: metres across, which of the two crossing here is the one, and the ruts of the tracks.
        const gz = abs(lat.x).sub(U.roadZ.y), gx = abs(lat.y).sub(U.roadX.y), ew = gx.lessThan(gz), side = select(ew, lat.y, lat.x).toVar(), half = select(ew, U.roadX.y, U.roadZ.y);
        const near = one.sub(smoothstep(60, 120, dist)).toVar();
        const wander = n.b.sub(.5).mul(.5);
        const rutOf = (l, road) => { const u = abs(l.add(wander)).sub(.95).toVar(); return vec2(one.sub(smoothstep(.1, .42, abs(u))), clamp(u.div(.3), -1, 1).mul(one.sub(smoothstep(.25, .55, abs(u)))).mul(sign(l))).mul(road.w); };
        const rz = rutOf(lat.x, U.roadZ), rx = rutOf(lat.y, U.roadX), rut = max(rz.x, rx.x).mul(smoothstep(.3, .7, a.w)).toVar();

        // Shares, the upper ground first; each covers what lies under it.
        const asphalt = smoothstep(.38, .58, a.z.add(e.mul(.44))).toVar();
        const ash = smoothstep(.22, .55, a.y.add(e.mul(.45))).toVar();
        const track = smoothstep(.3, .62, a.w.add(e.mul(.6))).toVar();
        // (rain stands in the lows of every road, however dry the land)
        const water = max(pool(wet.add(rut.mul(.3)), n, N), float(.235).sub(n.b.mul(.6)).sub(N.b.mul(.4)).sub(one.sub(max(asphalt, track)).mul(2))).toVar();
        const damp = smoothstep(.3, .6, wet.add(e.mul(.3)).add(rut.mul(.25))).toVar();
        const earth = smoothstep(.26, .6, soil.add(e.mul(.6))).toVar();
        const peat = max(smoothstep(.5, .75, wet.add(e.mul(.35))), smoothstep(-.14, -.03, water)).toVar();
        const grain = wheatShare(dry, tall).toVar();
        const bare = one.sub(smoothstep(.25, .62, b.z.add(e.mul(.5)))), dust = smoothstep(.62, .82, dry.add(e.mul(.2))).toVar(), litter = bare.mul(one.sub(dust)).mul(.92).toVar();   // (nothing grows: fallen leaves, or bare dust where it is dry)
        const top = vec4(0).toVar(), sec = vec4(0).toVar(), third = float(0).toVar(), left = float(1).toVar();
        const enter = (id, share) => {
          const i = LAYERS.findIndex(l => l.id === id), l = LAYERS[i], s = left.mul(share).toVar(); left.assign(left.sub(s));
          const c = vec4(s, i, (l.road ? -1 : 1) / l.tile, l.turned ? 1 / l.turned : 0).toVar(), first = s.greaterThan(top.x).toVar();
          third.assign(max(third, min(s, sec.x)));
          sec.assign(select(first, top, select(s.greaterThan(sec.x), c, sec))); top.assign(select(first, c, top));
        };
        enter('asphalt', asphalt); enter('ash', ash); enter('track', track.mul(one.sub(rut.mul(.75)))); enter('mud', max(earth, rut).mul(max(damp, rut.mul(.8))));
        enter('soil', max(earth, bare.mul(dust).mul(.9))); enter('peat', peat); enter('stubble', grain); enter('litter', litter); enter('meadow', one);

        // Two samplings of the same ground, one turned and larger, lie in broad blotches: no repeat shows. The second fetch
        // serves whichever is the stronger: the same ground turned, or the next ground. Less the third's share both ways,
        // so that where second and third change places neither has any weight and nothing jumps.
        const blot = smoothstep(.41, .59, low ? n.a : n.a.mul(.5).add(N.b.mul(.5))).toVar(), turned = blot.greaterThan(.5).toVar(), strong = max(blot, one.sub(blot)).toVar();
        const same = top.x.mul(one.sub(strong)).toVar(), next = sec.x.mul(strong).toVar(), self = same.greaterThan(next).toVar();
        const rest = max(min(same, next), third.mul(strong)).toVar(), s1 = top.x.mul(strong).sub(rest), s2 = max(same, next).sub(rest);
        const part = s2.div(s1.add(s2).add(1e-5)).toVar(), other = select(self, top, sec).toVar(), oturned = select(self, turned.not(), turned).toVar();
        const small = p.add(U.small);
        const sample = (s, t) => {                       // -> the uv, its gradients
          const road = s.z.lessThan(0), grainy = s.w.lessThan(.01), k = select(t.and(grainy.not()), s.w, abs(s.z)).toVar();
          const lay = v => { const q = select(road, select(ew, v.yx, v), v); return select(t, select(grainy, vec2(q.x.negate(), q.y), turn(q)), q); };
          const base = select(road, select(ew, vec2(side, small.x), vec2(side, small.y)), small);
          const st = select(t, select(grainy, vec2(base.x.negate(), base.y), turn(base)), base).mul(k).add(select(t, vec2(.5, .31), vec2(0)));
          return { st, gx: lay(dx).mul(k), gy: lay(dy).mul(k), road, grainy };
        };
        const relief = (d, s, t, q) => {                 // the map's slope, turned back to the land's axes
          const v = d.xy.mul(2).sub(1), f = select(t, select(q.grainy, vec2(v.x.negate(), v.y), back(v)), v);
          return select(q.road, select(ew, f.yx, f), f);
        };
        const q1 = sample(top, turned), L1 = int(top.y.add(.5));
        const c = fetch2(arrColor, q1.st, L1, q1.gx, q1.gy).toVar(), d = (low ? vec4(.5, .5, .9, 1) : fetch2(arrDetail, q1.st, L1, q1.gx, q1.gy)).toVar();
        const slope = (low ? vec2(0) : relief(d, top, turned, q1)).toVar(), k = float(0).toVar();
        If(part.greaterThan(.02).and(water.lessThan(.025)), () => {      // (under a closed film of water nobody sees the bed)
          const q2 = sample(other, oturned), L2 = int(other.y.add(.5)), c2 = fetch2(arrColor, q2.st, L2, q2.gx, q2.gy).toVar();
          // the higher texel of the two stands: stones out of mud, straws over soil, a crumbled edge instead of a soft one
          k.assign(smoothstep(.42, .58, part.add(c2.a.sub(c.a).mul(min(part.mul(1.7), .75)))));
          c.assign(mix(c, c2, k));
          if (!low) { const d2 = fetch2(arrDetail, q2.st, L2, q2.gx, q2.gy).toVar(); slope.assign(mix(slope, relief(d2, other, oturned, q2), k)); d.assign(mix(d, d2, k)); }
        });
        if (low) {                                       // relief from the height itself, by how it changes from pixel to pixel (least on asphalt: its grit would glitter)
          const hx = dFdx(c.a), hy = dFdy(c.a), det = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)), g = vec2(hx.mul(dy.y).sub(hy.mul(dx.y)), hy.mul(dx.x).sub(hx.mul(dy.x))).div(select(abs(det).lessThan(1e-9), float(1e-9), det));
          slope.assign(clamp(g.mul(select(top.y.greaterThan(7.5), float(-.003), float(-.009))), -.35, .35).mul(one.sub(smoothstep(4, 13, dist))));
        }
        const is = i => mix(step(abs(top.y.sub(i)), .5), step(abs(other.y.sub(i)), .5), k);
        const grass = is(0).toVar(), straw = is(1).toVar(), tar = is(8).toVar(), burnt = is(6).toVar(), mudy = is(4).add(is(5)).add(is(7).mul(.5)).add(is(3).mul(.6)).toVar();
        const col = c.rgb.toVar(), rough = d.z.toVar(), g = grey(c.rgb).div(GREY).toVar();

        // Meadow and stubble take the colour of what grows on them; the scan keeps its light and shade.
        const green = growth(dry, wet, n, N).toVar(), gold = rot(n, N).toVar();
        col.assign(mix(col, green.mul(g).mul(.8), grass.mul(.75))); col.assign(mix(col, gold.mul(g).mul(.62), straw.mul(.75)));
        // Under the blades the ground lies in their shade (less of it on low, where few stand); beyond them it stands for them: their colour, their shimmer.
        const cover = b.z.mul(one.sub(a.x.mul(.8))).mul(one.sub(a.y)).mul(one.sub(asphalt)).toVar(), off = smoothstep(U.range.mul(.5), U.range.mul(.95), dist).toVar();
        const wave = gust(p).toVar();
        const field = mix(green, gold, grain).mul(mix(one, n.b.mul(.5).add(.72), .8)).mul(N.b.mul(.3).add(.85)).mul(wave.mul(.16).add(.95)).mul(pow(max(dot(toEye.div(max(dist, .05)), normalize(U.sun.xz.add(1e-5))), 0), 3).mul(.5).add(1)).toVar();
        const steep = U.eye.y.div(sqrt(dist.mul(dist).add(U.eye.y.mul(U.eye.y)))).toVar();      // (looked down on, a field shows its dark feet)
        field.mulAssign(one.sub(mix(smoothstep(.02, .4, steep).mul(.45), smoothstep(.01, .26, steep).mul(.42), grain).mul(one.sub(smoothstep(20, 60, U.eye.y).mul(.5)))));   // (a crop soonest: one looks between its rows)
        const canopy = cover.mul(off).mul(max(grass, straw)).toVar();
        col.mulAssign(one.sub(cover.mul(one.sub(off)).mul(mix(float(low ? .26 : .5), float(low ? .4 : .62), grain)).mul(one.sub(smoothstep(4, 24, dist).mul(mix(float(.45), float(.75), grain)))).mul(one.sub(rut))));
        col.assign(mix(col, field.mul(mix(one, g, .35)), canopy.mul(.9)));

        // Asphalt: polished where wheels ran, tarred over in patches, cracked along the noise's own contours.
        const lane = abs(abs(side).sub(half.mul(.46))), worn = one.sub(smoothstep(.5, 1.5, abs(lane.sub(.85)))).mul(near);
        const line = (v, at, wide) => low ? float(0) : one.sub(smoothstep(0, 1, abs(v.sub(at)).div(length(n.xy.sub(.5)).mul(.16).add(.012)).div(wide)));
        let patch = float(0), scar = float(0);
        if (!low) {                                      // squares cut out and filled again, their seams running with tar
          const down = select(ew, p.x.add(U.big.x), p.y.add(U.big.y)).add(WINDOW).toVar(), mend = floor(vec2(down.div(8), side.div(half.max(1)).add(1).mul(1.5))).toVar(), dice = fract(sin(vec4(1.7, 3.1, 5.3, 7.9).mul(TSL.mod(mend.x, WINDOW / 8).add(3)).add(vec4(9.1, 4.7, 2.3, 6.1).mul(mend.y.add(1)))).mul(917.3)).toVar();
          const inX = abs(down.sub(mend.x.add(.5).mul(8)).add(dice.x.sub(.5).mul(3))).sub(dice.y.mul(1.6).add(.9)), inY = abs(side.sub(mend.y.add(.5).div(1.5).sub(1).mul(half))).sub(dice.z.mul(.7).add(.6)), cut = max(inX, inY).add(e.mul(.12)).toVar(), there = step(.76, dice.w);
          patch = one.sub(smoothstep(-.02, .03, cut)).mul(there); scar = max(one.sub(smoothstep(.02, .07, abs(cut))).mul(there), line(n.b, .5, .05)).mul(near);
        }
        col.mulAssign(one.add(worn.mul(.22).sub(patch.mul(.24)).sub(scar.mul(.6)).mul(tar))); rough.subAssign(worn.mul(.12).add(patch.mul(.1)).mul(tar));
        // Ash: a crust with fine cracks, paler where the wind has blown it bare.
        col.mulAssign(one.add(n.a.sub(.4).mul(1.1).sub(max(line(n.b, .42, .03), line(n.b, .6, .03)).mul(.55).mul(near)).mul(burnt)));
        // Broad stains over everything, so that no field is one colour.
        col.mulAssign(N.a.mul(.36).add(n.a.mul(.2)).add(.72));
        // Dry earth bleaches to dust and lime.
        col.assign(mix(col, grey(col).mul(vec3(2.05, 1.92, 1.7)), is(3).add(is(7).mul(.4)).mul(smoothstep(.6, 1, dry)).mul(one.sub(damp)).mul(.8)));
        // Damp darkens earth and smooths it; ruts are darker still.
        const soak = max(damp, smoothstep(-.3, -.02, water)).mul(mudy.mul(.8).add(.2)).toVar();
        col.mulAssign(one.sub(soak.mul(.45))); rough.assign(mix(rough, rough.mul(.55), soak.mul(mudy))); col.mulAssign(one.sub(rut.mul(.12)));

        // The lie of the land, in light alone: the scan's relief, hummocks, broad swells, the walls of the ruts.
        const tilt = slope.mul(mix(one, float(.5), canopy)).toVar();
        tilt.addAssign(n.xy.sub(.5).mul(LIE).mul(one.sub(tar.mul(.8)))); if (!low) tilt.addAssign(N.xy.sub(.5).mul(SWELL).mul(one.sub(tar.mul(.7))));
        const wall = smoothstep(.3, .7, a.w).mul(near).mul(.3); tilt.x.subAssign(rz.y.mul(wall)); tilt.y.subAssign(rx.y.mul(wall));
        // Grass is no plane: its blades stand up into a low sun (see the blades' own normals below).
        tilt.addAssign(U.sun.xz.mul(cover.mul(max(grass, straw)).mul(mix(float(low ? .4 : .2), float(STAND), off))));

        // Black water in the hollows, still as glass, a few slow ripples near the eye. It mirrors the sky by itself: the
        // game has no reflections to lend.
        const film = smoothstep(0, .025, water).toVar(), shore = smoothstep(-.12, 0, water).mul(one.sub(film));
        const calm = one.sub(smoothstep(8, 30, dist)), wa = small, rip = vec2(sin(wa.x.mul(7.07).add(wa.y.mul(3.93)).add(time.mul(1.1))).add(sin(wa.y.mul(9.42).sub(wa.x.mul(5.5)).sub(time.mul(1.4)))), sin(wa.y.mul(8.64).add(wa.x.mul(2.36)).add(time.mul(.9))).add(sin(wa.x.mul(10.2).sub(wa.y.mul(4.71)).add(time.mul(1.3))))).mul(calm).mul(wave.mul(.012).add(.002));
        col.mulAssign(one.sub(shore.mul(.35))); rough.assign(mix(rough, float(.35), shore.mul(.6)));
        tilt.assign(mix(tilt, rip, film)); col.assign(mix(col, vec3(.010, .010, .008), film)); rough.assign(mix(rough, float(.07), film));
        gE.assign(vec3(0));
        If(film.greaterThan(.004), () => {
          const eyeWay = toEye.div(max(dist, .05)), up = steep.max(.001), flatly = sqrt(one.sub(up.mul(up)).max(0));
          const mirror = normalize(vec3(eyeWay.x.mul(flatly).add(rip.x.mul(up).mul(2)), up, eyeWay.y.mul(flatly).add(rip.y.mul(up).mul(2)))).toVar();
          // clouds of a sort: the noise again, laid on a ceiling and seen in the mirror (one more fetch, on water only)
          const cloud = low ? float(.5) : texture(NOISE, mirror.xz.div(mirror.y.add(.12)).mul(.045)).grad(vec2(.004, 0), vec2(0, .004)).b;
          const fres = pow(one.sub(up), 5).mul(.9).add(.03), sunny = max(dot(mirror, U.sun), 0);
          const above = mix(U.horizon.mul(.5), U.zenith.mul(.8), one.sub(exp(mirror.y.mul(-6)))).mul(smoothstep(.25, .8, cloud).mul(.95).add(.45));
          gE.assign(above.mul(mix(float(.5), one, smoothstep(0, .05, up))).add(U.glow.mul(pow(sunny, 9).mul(.1))).mul(fres).mul(film));   // (the far bank's shade along the very edge)
        });
        gS.assign(mix(max(mix(float(.55), float(.12), max(grass, straw)), soak.mul(mudy)), 1, film)); gN.assign(normalize(vec3(tilt.x, 1, tilt.y))); gR.assign(clamp(rough, .05, 1));
        return col;
      })();
      m.normalNode = toView(gN); m.roughnessNode = gR; m.emissiveNode = gE;
      return m;
    }
    // Faces of a hand's breadth under the eye, widening with distance to 2.6 km.
    function terrainMesh() {
      const A = 48, R = 46, far = 2600, pos = new Float32Array((R * A + 1) * 3), nor = new Float32Array(pos.length), index = [];
      nor[1] = 1;
      for (let i = 0; i < R; i++) { const t = (i + 1) / R, r = (Math.exp(t * 8.2) - 1) / (Math.exp(8.2) - 1) * (far - 12) + t * 12; for (let j = 0; j < A; j++) { const o = (1 + i * A + j) * 3, g = (j + (i & 1) * .5) / A * Math.PI * 2; pos[o] = Math.cos(g) * r; pos[o + 2] = Math.sin(g) * r; nor[o + 1] = 1; } }
      for (let j = 0; j < A; j++) index.push(0, 1 + (j + 1) % A, 1 + j);
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < A; j++) { const a = 1 + i * A + j, b = 1 + i * A + (j + 1) % A, c = a + A, d = b + A; if (i & 1) index.push(a, b, d, a, d, c); else index.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      return g;
    }

    /* ---------- the blades ---------- */
    // One patch of blades, the same for every place (turned, mirrored and shifted by the place's own numbers). They are
    // listed so that any first part of the list covers the patch evenly: a coarser ring simply holds fewer of them.
    // aC: clump x, z, its number, the blade's rank. aB: way out of the clump, how far, facing, its number. aT: height
    // along the blade as grass, side, as wheat, and wheat's width there (all 0..1).
    const FORM = {                                       // [height, side, height of a stalk, its width], and the faces
      3: { v: [[0, 0, 0, .22], [0, 1, 0, .22], [.42, 0, .72, .22], [.42, 1, .72, .22], [.78, 0, .87, 1], [.78, 1, .87, 1], [1, .5, 1, .1]], f: [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5] },
      2: { v: [[0, 0, 0, .3], [0, 1, 0, .3], [.6, 0, .82, 1], [.6, 1, .82, 1], [1, .5, 1, .1]], f: [0, 2, 1, 1, 2, 3, 2, 4, 3] },
      1: { v: [[0, 0, .8, .85], [0, 1, .8, .85], [1, .5, 1, .05]], f: [0, 2, 1] },     // (in a crop: an ear, its stem lost among the others)
      0: { v: [[0, 0, 0, .5], [0, 1, 0, .5], [1, .5, .88, .05]], f: [0, 2, 1] }       // (in a crop: a dead leaf from the root up)
    };
    function patchGeometry(count, kinds, cap) {
      const clumps = CLUMPS * PATCH * PATCH, H = (i, s) => P.hash(i, s, 91, 5), form = i => FORM[kinds[(i + Math.floor(i / clumps)) % kinds.length]], u = x => Math.max(0, Math.min(65535, Math.round(x * 65535)));
      let nv = 0, nf = 0; for (let i = 0; i < count; i++) { const f = form(i); nv += f.v.length; nf += f.f.length; }
      const C = new Uint16Array(nv * 4), B = new Uint16Array(nv * 4), T = new Uint8Array(nv * 4), index = new (nv > 65535 ? Uint32Array : Uint16Array)(nf), total = tier.full * PATCH * PATCH, q = new Array(8);
      for (let i = 0, at = 0, k = 0; i < count; i++) {
        const c = i % clumps, { v, f } = form(i);
        q[0] = u((c * .7548776662 + H(c, 1) * .05) % 1); q[1] = u((c * .5698402910 + H(c, 2) * .05) % 1); q[2] = u(H(c, 3)); q[3] = u((i + .5) / total);
        q[4] = u(H(i, 4)); q[5] = u(Math.sqrt(H(i, 5))); q[6] = u(H(i, 6)); q[7] = u(H(i, 7));
        for (const j of f) index[k++] = at + j;
        for (const p of v) { const o = at++ * 4; for (let j = 0; j < 4; j++) { C[o + j] = q[j]; B[o + j] = q[4 + j]; T[o + j] = Math.round(p[j] * 255); } }
      }
      const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage);
      const shape = new THREE.BufferAttribute(T, 4, true);
      g.setAttribute('position', shape); g.setAttribute('aT', shape);       // (three.js asks for a position; ours is worked out)
      g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4, true)); g.setAttribute('iA', at);
      g.setIndex(new THREE.BufferAttribute(index, 1)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      return { g, at };
    }
    function bladeMaterial() {
      const m = plain.precise(new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })); m.name = 'plain-blades'; m.setupEnvironment = () => null;
      const vC = varyingProperty('vec3', 'vBlade'), vN = varyingProperty('vec3', 'vBladeN');
      m.positionNode = Fn(() => {
        const inst = attribute('iA', 'vec4'), aC = attribute('aC', 'vec4'), aB = attribute('aB', 'vec4'), aT = attribute('aT', 'vec4');
        // its clump's place: the patch shifted round on itself, turned and mirrored by the patch's own numbers
        const u0 = fract(aC.xy.add(inst.zw)), u1 = select(fract(inst.z.mul(37.7)).greaterThan(.5), u0, u0.yx), u2 = vec2(select(fract(inst.w.mul(53.3)).greaterThan(.5), u1.x, one.sub(u1.x)), u1.y);
        const c = inst.xy.add(u2.mul(PATCH)).toVar(), r = fract(aC.z.add(inst.z.mul(13.1))).toVar(), r2 = fract(aB.w.add(inst.w.mul(7.7))).toVar();
        const w = c.add(U.big).div(WINDOW), a = texture(plain.masks.a, w).level(0).toVar(), b = texture(plain.masks.b, w).level(0).toVar();
        const n = texture(NOISE, lieAt(c)).level(0).toVar(), N = texture(NOISE, swellAt(c)).level(0).toVar();
        const away = c.sub(U.eye.xz).toVar(), dist = length(vec3(away.x, U.eye.y.sub(1).max(0), away.y)).toVar();
        const e = n.a.sub(.5).mul(.5).toVar(), water = pool(b.y, n, N).toVar(), wheat = step(fract(r.mul(7.3)).mul(.8).add(.1), wheatShare(b.x, b.w)).mul(step(water, -.05)).toVar();
        // Tall grass and sedge gather in tussocks, one in every eighty centimetres: t4 are a tussock's own four numbers.
        const cell = floor(c.add(U.small).div(TUFT)).toVar(), id = TSL.mod(cell, SMALL / TUFT), t4 = fract(sin(vec4(12.9898, 78.233, 37.719, 93.989).mul(id.x).add(vec4(39.346, 11.135, 83.155, 52.235).mul(id.y.add(1)))).mul(43758.5453)).toVar();
        const sedge = step(t4.x.mul(.8).add(.1), smoothstep(.36, .6, b.y)).mul(one.sub(wheat)).toVar(), tuft = max(step(t4.y, b.w.mul(1.05).sub(.14).add(e)).mul(one.sub(wheat)), sedge).toVar();
        const heart = cell.add(.5).add(t4.zw.sub(.5).mul(.7)).mul(TUFT).sub(U.small), rim = c.sub(heart).div(TUFT);
        c.assign(mix(c, heart.add(rim.mul(TUFT * .42)), tuft));
        // here and there the black stem of a dead dock or thistle, shaped as a stalk is
        const weed = step(fract(r2.mul(31.7)), .02).mul(one.sub(wheat)).mul(step(.3, b.w.add(e))).toVar(), stalk = max(wheat, weed).toVar();

        // Does it stand at all? The land's grass, less what is earth, burnt, road or under water; thinner the further off.
        // (Into the water only whole tussocks go, one in five, and not far.)
        const wade = smoothstep(-.03, .05, water).mul(mix(one, smoothstep(.12, .3, water), sedge.mul(step(t4.w, .22))));
        const grows = clamp(b.z.add(e.mul(b.z.oneMinus())), 0, 1).mul(one.sub(smoothstep(.25, .8, a.x.add(e)).mul(.88))).mul(one.sub(smoothstep(.15, .5, a.y.add(e)))).mul(one.sub(smoothstep(.3, .6, a.z.add(e.mul(.5))))).mul(one.sub(wade));
        const dens = pow(min(one, U.thin.x.div(max(dist, .1))), U.thin.y).toVar(), edge = one.sub(smoothstep(U.range.mul(.7), U.range.mul(.985), dist)).toVar();
        const lives = grows.mul(dens).mul(edge.mul(.6).add(.4)).toVar(), s = clamp(one.sub(aC.w.div(max(lives, 1e-4))).mul(5), 0, 1).mul(step(.02, grows)).mul(edge).toVar();

        // What it is: short dead grass, a tussock (highest in its middle), or a stalk of wheat.
        const crest = one.sub(dot(rim, rim).mul(1.1)).max(.35), tallness = mix(r2.mul(.16).add(.1), mix(t4.z.mul(.42).add(.36), t4.z.mul(.4).add(.5), sedge).mul(r2.mul(.4).add(.7)).mul(crest), tuft);
        const flat = smoothstep(.6, .72, N.a.add(n.a.sub(.5).mul(.25))).mul(wheat).toVar();       // where the crop has gone down
        const high = mix(mix(tallness, r.mul(.5).add(.45), weed), r2.mul(.26).add(.84), wheat).mul(s).toVar();
        const bend = mix(mix(mix(float(.5), float(.85), aB.z), aB.z.mul(.5).add(.18), tuft), aB.z.mul(.16).add(.04).add(flat.mul(.9)), stalk).toVar();
        const spread = mix(mix(float(.17), float(.09), tuft), float(.05), wheat);

        // Where it stands: out from its clump, or in the drill's rows (a quarter of a metre apart, along z).
        const way = aB.x.mul(6.2832), out = vec2(cos(way), sin(way)).toVar(); out.assign(mix(out.mul(aB.y), rim.mul(2.1).add(out.mul(.25)), tuft));   // (which way is out: of the clump, of the tussock)
        const face = way.add(aB.z.sub(.5).mul(2.4)).add(wheat.mul(r2).mul(6)), f = normalize(mix(mix(vec2(cos(face), sin(face)), out.mul(1.6).add(vec2(cos(way), sin(way)).mul(.5)), tuft), vec2(.75, .66), flat.mul(.9))).toVar();
        const foot = c.add(vec2(cos(way), sin(way)).mul(aB.y).mul(spread)).toVar(), across = foot.x.add(U.small.x), row = floor(across.mul(4).add(.5)).div(4).sub(across);
        foot.x.addAssign(row.add(aB.y.sub(.5).mul(.05)).mul(wheat));

        // Wind: the gusts roll over the field and lean it, each blade shivers on its own.
        const blow = gust(c).toVar(), shiver = sin(time.mul(2.3).add(r.mul(40)).add(r2.mul(9))).mul(blow.mul(.7).add(.25));
        const wind = vec2(.82, .57).mul(blow.mul(.42).add(.05).add(shiver.mul(.1))).mul(mix(one, float(.42), stalk)).mul(mix(float(.7), one, tuft));
        const lean = f.mul(bend).add(wind).toVar();
        for (const q of U.press) { const d = c.sub(q.xy), l = length(d), k = one.sub(smoothstep(q.z.mul(.35), q.z, l)).mul(q.w); lean.addAssign(d.div(max(l, .05)).mul(k).mul(1.5)); high.mulAssign(one.sub(k.mul(.35))); }

        const t = mix(aT.x, aT.z, stalk).toVar(), l2 = dot(lean, lean).toVar(), ear = max(t.sub(.74), 0).mul(3.85).mul(wheat);
        const curve = mix(t.mul(t).mul(.75).add(t.mul(.25)), t, stalk.mul(.7));
        const go = lean.div(sqrt(l2.mul(.55).add(1))).mul(curve).mul(high).toVar(), y = t.sub(t.mul(t).mul(min(l2.mul(.42), .62))).mul(high).div(sqrt(l2.mul(.3).add(1))).toVar();
        go.addAssign(f.mul(ear).mul(high).mul(.13)); y.subAssign(ear.mul(ear).mul(high).mul(.13));
        // Its width: never under a pixel (it would only glitter), turned toward the eye the further off it is.
        const wide = mix(mix(float(.0055), float(.006), tuft), float(.0088), stalk).mul(r2.mul(.6).add(.7)).mul(U.thin.z), broad = max(wide.mul(pow(dens, -.5)), dist.mul(U.px).mul(.62)).mul(mix(one.sub(aT.x.mul(aT.x)).add(.02), aT.w, stalk));
        const flank = vec2(f.y.negate(), f.x), view = vec2(away.y.negate(), away.x).div(max(length(away), .05)), facing = normalize(mix(flank, view.mul(select(dot(flank, view).lessThan(0), float(-1), one)), smoothstep(1, 14, dist).mul(.6).add(.3)));
        const q = foot.add(go).add(facing.mul(aT.y.sub(.5).mul(2)).mul(broad).mul(step(.001, s)));

        // Its light. A field is lit as one lumpy surface with the clumps' round backs in it; blades stand up into a low
        // sun, so their normals lean to it, and with the sun behind them they glow. Dark at the root.
        const seen = away.div(max(length(away), .05)), through = pow(max(dot(seen, normalize(U.sun.xz.add(1e-5))), 0), 3);
        const nh = out.mul(mix(float(.24), float(.42), tuft)).add(f.mul(.12)).add(n.xy.sub(.5).mul(LIE)).add(N.xy.sub(.5).mul(SWELL)).add(U.sun.xz.mul(STAND)), nw = vec3(nh.x, 1, nh.y);
        vN.assign(toView(nw));
        const h = t, base = mix(mix(growth(b.x, b.y, n, N), vec3(.05, .036, .022), weed), rot(n, N), wheat), own = mix(base, base.mul(vec3(1.35, 1.2, .95)), r2.mul(r2)).mul(mix(r, t4.y, tuft).mul(.35).add(.8));
        const shade = mix(mix(float(.42), float(.22), max(wheat, tuft.mul(.8))), float(1.12), h.mul(mix(float(1.5), one, wheat)).min(1));
        vC.assign(own.mul(shade).mul(N.a.mul(.3).add(.85)).mul(blow.mul(.14).mul(h).add(1)).mul(through.mul(h).mul(.9).add(1)));
        return vec3(q.x, y, q.y);
      })();
      m.normalNode = normalize(vN); m.colorNode = vC;
      return m;
    }
    const mats = { ground: [null, null], blade: null };
    const terrain = new THREE.Mesh(terrainMesh(), new THREE.MeshStandardNodeMaterial()); terrain.name = 'plain-ground'; terrain.renderOrder = 2;
    terrain.receiveShadow = true; terrain.frustumCulled = false; terrain.matrixAutoUpdate = false; terrain.visible = false; group.add(terrain);
    const sets = new Map(); let rings = [];               // tier -> its meshes, nearest ring first
    function blades(q) {
      if (sets.has(q)) return sets.get(q);
      const was = tier; tier = TIERS[q];
      const total = tier.full * PATCH * PATCH, list = tier.rings.map(([from, kinds], i) => {
        const share = Math.min(1, Math.pow(tier.near / Math.max(from, .1), tier.fall)), count = Math.ceil(total * share), to = i + 1 < tier.rings.length ? tier.rings[i + 1][0] : tier.range;
        const cap = Math.ceil(Math.PI * (to + PATCH) ** 2 / (PATCH * PATCH)) + 8, { g, at } = patchGeometry(count, kinds, cap);
        const m = new THREE.Mesh(g, mats.blade); m.name = 'plain-blades-' + i; m.renderOrder = 1; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m);
        return { mesh: m, geometry: g, at, data: at.array, cap, from, n: 0, faces: g.index.count / 3 };
      });
      tier = was; sets.set(q, list); return list;
    }
    function wear(q) {
      quality = q; tier = TIERS[q];
      for (const list of sets.values()) for (const r of list) r.mesh.visible = false;
      rings = blades(q);
      const low = q === 'low' ? 1 : 0; terrain.material = mats.ground[low] || (mats.ground[low] = terrainMaterial(!!low));
      U.range.value = tier.range; U.thin.value.set(tier.near, tier.fall, tier.wide, tier.full); U.reach.value = q === 'high' ? 400 : q === 'medium' ? 340 : 262;
      last.x = 1e9;
    }

    /* ---------- per frame ---------- */
    const last = { x: 1e9, z: 1e9, fx: 0, fy: 0, fz: 0, px: 0, py: 0, pz: -1, fov: 0 }, stats = { draws: 1, triangles: 0, patches: 0, deals: 0, dealMs: 0 };
    const lamps = { hemi: null, sun: null, looked: 0 }, wrap = (v, n) => ((v % n) + n) % n, _v = new THREE.Vector3();
    const nearest = (axis, v) => { let best = -1, d = 700; for (let i = 0; i < ROWS; i++) { const r = P.ROADS[i]; if (r.axis !== axis) continue; const k = Math.abs(r.at - v); if (k < d) { d = k; best = i; } } return best; };
    function rebase(eye) {
      const x = Math.round(eye.x / SNAP) * SNAP, z = Math.round(eye.z / SNAP) * SNAP; if (x === corner.x && z === corner.z) return;
      corner.set(x, 0, z); U.big.value.set(wrap(x, WINDOW), wrap(z, WINDOW)); U.small.value.set(wrap(x, SMALL), wrap(z, SMALL)); U.along.value.set(x - P.MIN.x, z - P.MIN.z);
      const i = nearest('z', x), j = nearest('x', z);
      if (i < 0) U.roadZ.value.set(0, 0, -1, 0); else { const r = P.ROADS[i]; U.roadZ.value.set(r.at - x, r.half, i, r.kind === 'track' ? 1 : 0); }
      if (j < 0) U.roadX.value.set(0, 0, -1, 0); else { const r = P.ROADS[j]; U.roadX.value.set(r.at - z, r.half, j, r.kind === 'track' ? 1 : 0); }
      terrain.position.copy(corner); terrain.updateMatrix(); terrain.matrixWorldNeedsUpdate = true;
      for (const list of sets.values()) for (const r of list) { r.mesh.position.copy(corner); r.mesh.updateMatrix(); r.mesh.matrixWorldNeedsUpdate = true; }
      last.x = 1e9;                                    // (the patches in hand are measured from the old corner: deal again at once)
    }
    // Deals the patches in view to the rings: a cone round the look, wider than the picture by a margin that grows with the
    // speed of a turn (the camera may be a frame behind the hand).
    function deal(eye, fx, fy, fz, margin) {
      const t0 = performance.now(), R = tier.range, ox = corner.x, oz = corner.z, half = PATCH / 2, reach = PATCH * .71 + .9, rise = Math.max(0, eye.y - 1) ** 2;
      const tan = Math.tan(camera.fov * Math.PI / 360) * Math.sqrt(1 + camera.aspect * camera.aspect), cone = Math.cos(Math.min(3, Math.atan(tan) + margin)), sine = Math.sqrt(1 - cone * cone);
      for (const r of rings) r.n = 0;
      const i0 = Math.floor((eye.x - R) / PATCH), i1 = Math.floor((eye.x + R) / PATCH), j0 = Math.floor((eye.z - R) / PATCH), j1 = Math.floor((eye.z + R) / PATCH), top = rings.length - 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = i * PATCH + half - eye.x, dz = j * PATCH + half - eye.z, d = Math.sqrt(dx * dx + dz * dz + rise); if (d - reach > R) continue;
        if (d > reach) {                                  // outside the cone by more than its own size?
          const dy = .4 - eye.y, along = dx * fx + dy * fy + dz * fz, off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
          if (off * cone - along * sine > reach + .5) continue;
        }
        let k = top; while (k && d - reach < rings[k].from) k--;
        const r = rings[k]; if (r.n >= r.cap) continue;
        const o = r.n++ * 4, h = P.hash(i, j, 611, 5); r.data[o] = i * PATCH - ox; r.data[o + 1] = j * PATCH - oz; r.data[o + 2] = h; r.data[o + 3] = (h * 4096) % 1;
      }
      let tris = terrain.geometry.index.count / 3, draws = 1, patches = 0;
      for (const r of rings) { r.geometry.instanceCount = r.n; r.mesh.visible = r.n > 0; r.at.needsUpdate = true; tris += r.n * r.faces; patches += r.n; if (r.n) draws++; }
      stats.triangles = tris; stats.draws = draws; stats.patches = patches; stats.deals++; stats.dealMs = performance.now() - t0;
      last.x = eye.x; last.z = eye.z; last.fx = fx; last.fy = fy; last.fz = fz;
    }
    // The game's own lights tell the water and the blades where the sun stands and what the sky looks like.
    function light() {
      if (!lamps.sun && lamps.looked++ % 120 === 0) scene.traverse(o => { if (o.isDirectionalLight && (!lamps.sun || o.castShadow)) lamps.sun = o; if (o.isHemisphereLight && !lamps.hemi) lamps.hemi = o; });
      const { sun, hemi } = lamps;
      if (scene.fog) U.horizon.value.copy(scene.fog.color);
      if (sun) { _v.copy(sun.position).sub(sun.target.position); if (_v.lengthSq() > 1e-6) { U.sun.value.copy(_v.normalize()); U.sunUp.value = _v.y; } U.glow.value.copy(sun.color).multiplyScalar(sun.intensity); }
      if (hemi) U.zenith.value.copy(hemi.color).multiplyScalar(hemi.intensity * .2);
    }
    function update(eye) {
      if (!ready) return;
      rebase(eye); light();
      U.eye.value.set(eye.x - corner.x, eye.y, eye.z - corner.z);
      U.px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, env.renderer.domElement.height);
      U.press[0].value.set(eye.x - corner.x, eye.z - corner.z, 1.05, Math.max(0, Math.min(1, 3 - eye.y)));
      const e = camera.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], swing = Math.acos(Math.min(1, fx * last.px + fy * last.py + fz * last.pz));
      last.px = fx; last.py = fy; last.pz = fz;
      if ((eye.x - last.x) ** 2 + (eye.z - last.z) ** 2 > .7 || fx * last.fx + fy * last.fy + fz * last.fz < .9993 || camera.fov !== last.fov) { last.fov = camera.fov; deal(eye, fx, fy, fz, .06 + Math.min(.5, swing * 1.3)); }
    }
    // Something heavy lies on the grass (a pickup, a body): i 1, the survivor is 0. World metres.
    function press(i, x, z, r = 1.5, strength = 1) { if (U.press[i]) U.press[i].value.set(x - corner.x, z - corner.z, r, strength); }
    const handOver = arr => {
      if (!arr || arr.color === arrColor) return; const was = [arrColor, arrDetail];
      for (const t of samplers) t.value = t.value === arrColor ? arr.color : arr.detail;
      arrColor = arr.color; arrDetail = arr.detail; for (const t of was) t.dispose();
      for (const [size, job] of arrays) job.then(a => { if (a !== arr) arrays.delete(size); });      // (fetched again if it is ever wanted back)
    };
    function load() {
      return loading || (loading = (async () => {
        const arr = await surfaces(quality === 'low' ? 512 : 1024);
        if (arr) { arrColor = arr.color; arrDetail = arr.detail; }
        mats.blade = bladeMaterial(); wear(quality); corner.x = 1e9; terrain.visible = true; ready = true;
      })());
    }
    // Another tier: the blades keep their pipeline; the ground builds its other one the first time only. Sharper surfaces
    // follow when they have arrived.
    function setQuality(q) {
      if (!TIERS[q] || q === quality) return;
      if (!ready) { quality = q; tier = TIERS[q]; return; }
      wear(q); corner.x = 1e9; surfaces(q === 'low' ? 512 : 1024).then(arr => { if (quality === q) handOver(arr); });
    }
    return { group, load, use() { last.x = 1e9; }, update, setQuality, press, stats, uniforms: U, terrain, get rings() { return rings; } };
  }
  P.ground = ground; P.GROUND_TIERS = TIERS;
  return P;
});
