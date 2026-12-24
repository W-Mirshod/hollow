// The Hollow: everything in Helion that moves and is not an enemy. Salt that snakes over the ground from the wave southward,
// glittering flakes, ash in the orchard, the three shafts of light the story is about, the flame and the far spark of every
// lamp, moths, gulls gone to bones and rags, spray falling from the lip of the sea, rings in the brine, mist that comes in
// from the foot of the water, a glint over what is worth walking to, the crust that breaks where something rises.
//
// How it stays cheap: six instanced draws carry all of it (veils, glows, beams, small things, birds, crust), each with one
// material built at load. What drifts, circles or falls is worked out in the vertex shader from a clock and is never written
// again; the birds too. Lists (which lamps burn, which caches lie near, where the sea's foot runs) are read from the blocks
// the stream already has, a quarter of them a frame, only when the survivor has moved 8 m or something changed. Nothing is
// allocated while playing.
//
// HollowHelion.life({ THREE, TSL, renderer, scene, camera, land, quality, plain, sky }) ->
//   { group, load(), use(world), update(eye, dt, night), setQuality(q), stats,
//     stage                 0 partial, 1 deep, 2 turning, 3 totality, 4 dawn: set by the story (left alone, `night` and sky.dawn decide)
//     beams                 { set(i, k, from, to, now), power, floor }: i 0..2 the mirrors' shafts to the lens (P.MIRRORS), 3 the
//                           one from the lens down to the dais, 4 the one from the lens to the sun. k: 0..1; the light runs
//                           out from the mirror by itself (now: it is there at once). from, to: [x, y, z], if not the
//                           story's own places. 3 and 4 follow the mirrors until they are set. power: 1, times all of
//                           it; floor: how high the dais' top lies
//     startle(x, z, r)      birds within r metres of a noise take off (call it on gunshots)
//     burst(x, z, size, kind)  'salt' something comes up through the crust, 'stone' a slab grinds up, 'gold' the dawn
//     splash(x, z, size)    a step in brine
//     still()               whatever burst, splashed or flew is over at once, and mist and light stand where the hour wants them (after a curtain)
//     collected(x, z)       a cache was taken: its glint goes out
//     loot                  the caches in range that still shine: [{ kind, x, z }], read only
//     wind                  { x, z, gust }: metres a second it moves the salt, and how hard it blows just now (0..1)
//     ring                  { x, z, radius, height }: a circle of low fire; height 0 is none
//     heaps(x, z, range, out)  burning lamps round a point (x, z, strength triples), for sound and warmth
//     hear                  set it to fn(what, x, y, z) to give things their sound: 'crows' take off (the gulls), the
//                           'river' of them leaves at dawn, a 'beam' reaches the lens, 'salt' and 'stone' burst }
// HollowHelion.live(TSL) -> how lamps that are `live` flicker (stream.js): each place a little out of step with the next.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const WINDOW = 1024;                               // the local origin steps by the masks' window, as in stream.js
  // Veils: snakes of salt on the ground close by, low sheets of it far off, mist round the eye, mist at the sea's foot, falls
  // of spray, puffs (pooled). Small things: flakes and ash in the air, dust in each shaft of light, moths and the lamps they
  // keep to, drips, chips (pooled). Birds: in gyres, in flocks on the ground, and how many leave at dawn (the same birds).
  // plates: pieces of crust (pooled). Budgets: 60 k / 40 k / 12 k triangles, 14 / 10 / 6 draws.
  const TIERS = Object.freeze({
    high: Object.freeze({ snakes: 96, sheets: 46, mist: 96, foot: 44, spray: 26, puffs: 36, flakes: 620, ash: 620, shaft: 90, moths: 8, lamps: 8, drips: 12, bits: 150, chips: 18, gyre: 60, flocks: 3, river: 200, plates: 120, sparks: 220, loot: 16, fire: 44 }),
    medium: Object.freeze({ snakes: 62, sheets: 30, mist: 62, foot: 30, spray: 14, puffs: 26, flakes: 380, ash: 380, shaft: 54, moths: 6, lamps: 6, drips: 8, bits: 100, chips: 13, gyre: 42, flocks: 2, river: 130, plates: 72, sparks: 160, loot: 12, fire: 32 }),
    low: Object.freeze({ snakes: 26, sheets: 14, mist: 26, foot: 14, spray: 6, puffs: 12, flakes: 140, ash: 140, shaft: 20, moths: 4, lamps: 3, drips: 4, bits: 50, chips: 7, gyre: 16, flocks: 1, river: 30, plates: 32, sparks: 80, loot: 8, fire: 18 })
  });
  const MAX = TIERS.high, FLOCK = 11, BEAMS = 5;
  const BIRDS = Math.max(MAX.gyre + MAX.flocks * FLOCK, MAX.river);
  // What a veil is (iC.x), what a small thing is, what a glow is, what a piece of light is, what a bird does.
  const SNAKE = 0, SHEET = 1, BANK = 2, LYING = 3, FOOT = 4, SPRAY = 5, PUFF = 6;
  const FLAKE = 0, ASH = 1, DUST = 2, MOTH = 3, DRIP = 4, CHIP = 5, DROP = 6, LEAF = 7;
  const LAMP = 0, RING = 1, THREAD = 2, GLINT = 3, POCK = 4, FIRE = 5;
  const SHAFT = 0, FLARE = 1, POOL = 2;
  const GYRE = 0, SEAT = 1, RIVER = 2;
  const RINGS = 8, FULL = Math.PI * 2, SUN = P.SUN || [0, .3584, -.9336];

  // A stream of numbers 0..1 (mulberry32; world.js has the same, but stream.js takes its name in the page).
  function numbers(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ease = (a, b, v) => { v = clamp01((v - a) / (b - a)); return v * v * (3 - 2 * v); };

  // Lamps that are `live` breathe and now and then duck, a street not all at once. (Whole turns in 64 m, so that places
  // kilometres away are as fine as those at the altar.)
  P.live = TSL => {
    const { float, fract, sin, smoothstep, time } = TSL, turn = v => fract(v.div(64)).mul(FULL);
    return p => {
      const x = turn(p.x), z = turn(p.z), a = sin(time.mul(8.3).add(x.mul(7)).add(z.mul(5))).mul(.07), b = sin(time.mul(13.9).add(x.mul(3)).sub(z.mul(11))).mul(.05);
      const slow = sin(time.mul(1.7).add(x.mul(2)).add(z.mul(9))), duck = smoothstep(.93, 1, sin(time.mul(.71).add(x.mul(5)).sub(z.mul(4)))).mul(slow.mul(.5).add(.5));
      return float(.92).add(a).add(b).add(slow.mul(.05)).sub(duck.mul(.34));
    };
  };

  /* ---------------------------------------------------------------- four tileable fields in one texture */
  // r: broad billows, g: fine billows, b: filaments, a: heaped cells.
  function fieldTexture(THREE, size = 256) {
    const rnd = numbers(20411), data = new Uint8Array(size * size * 4), out = new Float32Array(size * size);
    const layer = (period, amp, ridge) => {
      const gx = new Float32Array(period * period), gy = new Float32Array(period * period);
      for (let i = 0; i < gx.length; i++) { const a = rnd() * FULL; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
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
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    return t;
  }

  /* ---------------------------------------------------------------- the lip of the sea */
  // Where spray falls from: how high the lip hangs and how far in from the foot, `s` metres along it (P.seaAt). The numbers
  // are the sea's own (sea.js coast(), its row LIP); should it say them itself one day, P.crest(s) -> { y, inward } is asked.
  function lipAt(s) {
    if (P.crest) { const c = P.crest(s); if (c && Number.isFinite(c.y)) return c; }
    const L = P.SEA.length, g = Math.min(s, L - s), near = 1 - ease(130, 750, g), at = 1 - ease(7, 41, g), ridge = v => 1 - Math.pow(Math.min(1, Math.abs(v) * 1.35), .8) * 2, mix = (a, b, k) => a + (b - a) * k, hold = (v, a, b) => Math.max(a, Math.min(b, v)), N = i => WAVES[i](s);
    const h = mix(hold(113 + 15 * N(0) + 9 * N(1) + 3.4 * N(2), 90, 134), mix(hold(124 + 13 * N(1) + 6 * N(2), 108, 137), 139 + 3 * at, 1 - ease(45, 175, g)), near), r = mix(hold(35 + 8 * N(3) + 5 * N(4), 25, 45), 40 + 3 * N(4), near), curl = mix(hold(.62 + .5 * N(5) + .28 * N(6), .08, 1), .92, near);
    const lip = 8 * N(7) + 7 * ridge(N(8)) + 3.5 * ridge(N(9)) + 1.6 * N(10) + 4 * at;
    return { y: h / 140 * mix(122, 115.5, curl) - .83 * lip, inward: r / 38 * mix(28.6, 41.5, curl) + .55 * lip };
  }
  const WAVES = [[46, 1], [150, 2], [520, 3], [70, 4], [260, 5], [58, 6], [190, 7], [330, 22], [620, 19], [1700, 20], [3000, 21]].map(([n, seed]) => {   // n waves of smooth noise all the way round
    const v = new Float32Array(n), L = P.SEA.length; let a = Math.imul(seed, 2654435761) >>> 0; for (let i = 0; i < n; i++) { a = (Math.imul(a ^ (a >>> 15), 2246822519) + 0x9E3779B9) >>> 0; v[i] = ((a ^ (a >>> 13)) >>> 0) / 2147483648 - 1; }
    return s => { const x = (((s / L) % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, p = v[(i + n - 1) % n], q = v[i % n], r = v[(i + 1) % n], t = v[(i + 2) % n]; return (q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - t + f * (3 * (q - r) + t - p)))) * 1.1; };
  });

  /* ---------------------------------------------------------------- a gull of bones and rags */
  // Looks along +z, 1.5 m from tip to tip. wing.x: how far out along a wing (0 body, -1..1 the tips, 2 a leg); wing.y: how
  // much a rag it is (0 bone, 1 the loose end). Feathers are missing, not the same ones on either side.
  function gullGeometry(THREE) {
    const pos = [], nor = [], wing = [], idx = [], rnd = numbers(8117);
    const v = (x, y, z, w, r, nx, ny, nz) => { pos.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); wing.push(w, r); return pos.length / 3 - 1; };
    // a bone: a three-sided stick
    const bone = (a, b, ra, rb, wa, wb) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz), X = [dx / l, dy / l, dz / l], up = Math.abs(X[1]) > .8 ? [1, 0, 0] : [0, 1, 0];
      const U = [X[1] * up[2] - X[2] * up[1], X[2] * up[0] - X[0] * up[2], X[0] * up[1] - X[1] * up[0]], m = Math.hypot(...U); for (let i = 0; i < 3; i++) U[i] /= m;
      const V = [X[1] * U[2] - X[2] * U[1], X[2] * U[0] - X[0] * U[2], X[0] * U[1] - X[1] * U[0]], first = pos.length / 3;
      for (const [p, r, w] of [[a, ra, wa], [b, rb, wb]]) for (let k = 0; k < 3; k++) { const t = k / 3 * FULL + .5, c = Math.cos(t), s = Math.sin(t), n = [U[0] * c + V[0] * s, U[1] * c + V[1] * s, U[2] * c + V[2] * s]; v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, w, 0, ...n); }
      for (let k = 0; k < 3; k++) { const a0 = first + k, a1 = first + (k + 1) % 3; idx.push(a0, a0 + 3, a1, a1, a0 + 3, a1 + 3); }
    };
    // a feather gone to a splinter, or a rag: from a line of bone back and out to a torn point
    const rag = (a, b, tip, tip2, wa, wt, loose) => { const i = v(...a, wa, 0, 0, 1, .1), j = v(...b, wa, 0, 0, 1, .1), k = v(...tip, wt, loose, 0, 1, -.1); idx.push(i, k, j); if (tip2) { const m = v(...tip2, wt, loose, 0, 1, -.1); idx.push(j, k, m); } };
    // spine, breastbone, ribs
    bone([0, .02, -.17], [0, .035, .1], .012, .015, 0, 0); bone([0, .03, .1], [0, .075, .19], .013, .01, 0, 0); bone([0, .075, .19], [0, .07, .26], .012, .02, 0, 0);
    { const a = v(0, -.075, .11, 0, 0, 1, 0, 0), b = v(0, -.05, -.1, 0, 0, 1, 0, 0), c = v(0, -.03, .1, 0, 0, 1, 0, 0), d = v(0, -.03, -.09, 0, 0, 1, 0, 0); idx.push(a, b, c, c, b, d); }
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const z = .09 - i * .05, w = .058 - Math.abs(i - 1.2) * .008; bone([0, .028, z], [s * w, -.012, z - .012], .0065, .0065, 0, 0); bone([s * w, -.012, z - .012], [s * .008, -.05, z + .004], .0065, .005, 0, 0); }
    // the skull: a wedge, a long hooked beak, an empty eye one can see through from the side
    { const f = pos.length / 3; v(.024, .078, .275, 0, 0, 1, .3, 0); v(-.024, .078, .275, 0, 0, -1, .3, 0); v(0, .104, .27, 0, 0, 0, 1, 0); v(0, .055, .275, 0, 0, 0, -1, 0); v(0, .07, .235, 0, 0, 0, 0, -1); v(0, .082, .335, 0, 0, 0, .8, 1); const t = v(0, .052, .41, 0, 0, 0, 0, 1); const b = v(0, .058, .33, 0, 0, 0, -1, 0);
      idx.push(f, f + 2, f + 5, f + 2, f + 1, f + 5, f + 4, f + 2, f, f + 4, f + 1, f + 2, f + 4, f, f + 3, f + 4, f + 3, f + 1, f, f + 5, b, f + 1, b, f + 5, f + 5, t, b); }
    // wings: shoulder, elbow, wrist, tip; the comb of quills behind them, and the rags that hang there
    for (const s of [1, -1]) {
      const A = [s * .035, .035, .07], B = [s * .21, .06, -.01], C = [s * .42, .05, .09], D = [s * .56, .042, .06], E = [s * .72, .035, -.02];
      const at = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], out = p => Math.abs(p[0]) / .75 * s;
      bone(A, B, .013, .011, out(A), out(B)); bone(B, C, .009, .009, out(B), out(C)); bone(C, D, .009, .006, out(C), out(D)); bone(D, E, .006, .003, out(D), out(E));
      const miss = s > 0 ? [1, 6] : [3, 4, 8];
      for (let i = 0; i < 10; i++) {
        if (miss.includes(i)) continue;
        const hand = i > 4, t = hand ? (i - 5) / 4.6 : i / 5, t2 = t + (hand ? .13 : .13), p = hand ? (t < .5 ? at(C, D, t * 2) : at(D, E, t * 2 - 1)) : at(B, C, t), q = hand ? (t2 < .5 ? at(C, D, t2 * 2) : at(D, E, Math.min(1, t2 * 2 - 1))) : at(B, C, Math.min(1, t2));
        const long = (hand ? .2 + t * .1 : .15 + t * .04) * (.7 + rnd() * .45), fan = hand ? .25 + t * .75 : t * .2, tip = [p[0] + s * long * fan * .9, p[1] - .012, p[2] - long * (1 - fan * .35)], end = [tip[0] + s * .016, tip[1], tip[2] + .03 + rnd() * .03];
        rag(p, q, tip, end, out(p), out(tip), .35);
      }
      rag(A, at(A, B, .55), [s * .09, .0, -.14], [s * .135, .01, -.06], out(A), .16 * s, .7); rag(at(A, B, .6), B, [s * .2, .01, -.17], null, out(B) * .7, .27 * s, .8);
      // a leg
      bone([s * .024, -.03, -.05], [s * .03, -.17, -.02], .006, .005, 2, 2); { const a = v(s * .03, -.17, -.03, 2, 0, 0, 1, 0), b = v(s * .055, -.172, .05, 2, 0, 0, 1, 0), c = v(s * .01, -.172, .05, 2, 0, 0, 1, 0); idx.push(a, b, c); }
    }
    // what is left of the tail, and a strip of something it trails
    rag([.012, .02, -.15], [-.012, .02, -.16], [.05, .01, -.33], [.015, .012, -.29], 0, 0, .3); rag([-.01, .02, -.16], [.01, .02, -.15], [-.06, .008, -.3], null, 0, 0, .3);
    rag([.03, -.04, -.02], [-.02, -.045, .03], [.02, -.13, -.33], [-.015, -.1, -.24], 0, 0, 1);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 2)); g.setIndex(idx); g.instanceCount = 0;
    return g;
  }

  // A piece of crust: a flat shard with a broken outline, 1 m across, its middle at 0; top.x: 1 on the face that lay in the sun.
  function shardGeometry(THREE) {
    const pos = [], nor = [], top = [], idx = [], rnd = numbers(613), n = 7, r = [], a = [];
    for (let i = 0; i < n; i++) { a.push((i + rnd() * .6 - .3) / n * FULL); r.push(.36 + rnd() * .2); }
    const v = (x, y, z, nx, ny, nz, t) => { pos.push(x, y, z); nor.push(nx, ny, nz); top.push(t); return pos.length / 3 - 1; };
    for (const s of [1, -1]) { const c = v(0, s * .07, 0, 0, s, 0, s > 0 ? 1 : 0), f = c + 1; for (let i = 0; i < n; i++) v(Math.cos(a[i]) * r[i] * (s > 0 ? 1 : .86), s * (.05 + rnd() * .025), Math.sin(a[i]) * r[i] * (s > 0 ? 1 : .86), 0, s, 0, s > 0 ? 1 : 0); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (s > 0) idx.push(c, f + j, f + i); else idx.push(c, f + i, f + j); } }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = (1 + i) * 3, B = (1 + j) * 3, C = (n + 2 + i) * 3, D = (n + 2 + j) * 3, m = (a[i] + (j ? a[j] : a[j] + FULL)) / 2, nx = Math.cos(m), nz = Math.sin(m);
      const q = [A, B, C, D].map((o, k) => v(pos[o], pos[o + 1], pos[o + 2], nx, 0, nz, k < 2 ? .6 : .2)); idx.push(q[0], q[1], q[2], q[1], q[3], q[2]);
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('top', new THREE.Float32BufferAttribute(top, 1)); g.setIndex(idx); g.instanceCount = 0;
    return g;
  }

  function life(env) {
    const { THREE, TSL, scene, plain } = env;
    const { Fn, If, attribute, property, varyingProperty, positionGeometry, positionLocal, normalLocal, uv, vec2, vec3, vec4, float, int, mix, sin, cos, abs, max, min, exp, sqrt, floor, smoothstep, select, texture, textureLevel, varying, uniform, uniformArray, fract, length, normalize, cross, reference } = TSL;
    const group = new THREE.Group(); group.name = 'helion-life'; scene.add(group);
    let quality = env.quality || 'high', tier = TIERS[quality] || TIERS.high, world = null, loaded = false, loading = null, self = null;
    const rnd = numbers(90210), R = (a, b) => a + rnd() * (b - a);

    /* ---------- what every shader reads ---------- */
    // (numbers live in the fields of vectors that are written in place: nothing is allocated for them)
    const vector = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
    const clockV = vector(), eyeV = new THREE.Vector3(), windV = vector(0, 1, .5, 5), driftV = vector(), airV = vector(), tideV = vector(900, 0, 1, 60), hourV = vector(), sunV = new THREE.Vector3(1, .4, .2), skyV = new THREE.Vector3(.5, .5, .5), ringV = vector(), riverV = vector(0, 0, 0, -1e4);
    const uClock = uniform(clockV), uEye = uniform(eyeV), uWind = uniform(windV), uDrift = uniform(driftV), uAir = uniform(airV), uTide = uniform(tideV), uHour = uniform(hourV), SUNLIT = uniform(sunV), SKYLIT = uniform(skyV), uRing = uniform(ringV), uRiver = uniform(riverV);
    const lampV = Array.from({ length: MAX.lamps }, () => vector(0, -9, 0, 0)), lampC = Array.from({ length: MAX.lamps }, () => vector(1, .5, .2, 0)), beamA = Array.from({ length: BEAMS }, () => vector()), beamB = Array.from({ length: BEAMS }, () => vector(0, 0, 1, 1));
    const uLamp = uniformArray(lampV, 'vec4'), uLampC = uniformArray(lampC, 'vec4');       // the nearest lamps: x, y, z, how brightly it burns; its colour
    const uBeamA = uniformArray(beamA, 'vec4'), uBeamB = uniformArray(beamB, 'vec4');       // the shafts: from, strength; to, radius
    const T = uClock.x, DAWN = uClock.z;             // seconds of life; the freed sun, 0..1
    const highp = TSL.highpModelViewMatrix || TSL.modelViewMatrix, toSun = vec3(...SUN);
    const fogColor = reference('color', 'color', scene.fog), fogDensity = reference('density', 'float', scene.fog), THIN = plain && plain.thin || uniform(.34);
    const seen = (d, thin) => { const k = d.mul(fogDensity).mul(thin); return exp(k.mul(k).negate()); };     // what the fog lets through
    const fall = (a, b, v) => float(1).sub(smoothstep(a, b, v));
    const flat = (node, name) => varying(node, name).setInterpolation('flat');
    const field = fieldTexture(THREE);
    const pixel = d => d.mul(2).div(TSL.cameraProjectionMatrix.element(int(1)).y.mul(TSL.screenSize.y.max(1)));   // metres one pixel covers at d
    // Small bright things throw light onward, not back: how much more of it reaches one who looks against it. c: the cosine
    // between the way the light goes and the way to the eye; g: how much onward (Henyey and Greenstein's curve).
    const onward = (c, g) => float((1 - g * g)).div(sqrt(float(1 + g * g).sub(c.mul(2 * g))).pow(3));
    // Repeats a box of things round the eye: base 0..1, size and what has drifted by in metres. Metres from the eye.
    const round = (base, size, drift, eye) => fract(base.mul(size).add(drift).sub(eye).div(size).add(.5)).sub(.5).mul(size);
    // The ground at a place: masks a { mud, ash, paved, track }, b { salt, wet, sand, coral }; and whether a roof is over it.
    const maskA = at => plain && plain.masks ? textureLevel(plain.masks.a, at.div(WINDOW), 0) : vec4(0), maskB = at => plain && plain.masks ? textureLevel(plain.masks.b, at.div(WINDOW), 0) : vec4(.6, 0, 0, 0);
    const open = at => plain && plain.light ? fall(.01, .03, textureLevel(plain.light.b, at.div(WINDOW), 0).z) : float(1);
    // How far the mist has come in from the sea's foot, at a place: 1 well within it, 0 beyond.
    const tide = (at, n) => { const d = uTide.x.add(at.sub(uEye.xz).dot(uTide.yz)).add(n.sub(.5).mul(uTide.w.mul(.5))); return fall(uTide.w.mul(.55), uTide.w, d); };
    const WIND = uWind.xy;                           // which way it blows, a unit vector; .z how hard, 0..1; .w metres a second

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
    const pushAll = (d, from, n) => { push(d.a, from, n); push(d.b, from, n); push(d.c, from, n); };
    function draw(name, geometry, material, order) {
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.Mesh(geometry, material); m.name = 'life-' + name; material.name = 'helion-life-' + name; material.customProgramCacheKey = () => 'helion-life-' + name;
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.raycast = () => {}; group.add(m); meshes.push(m);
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
    const trio = (g, n) => ({ a: attr(g, 'iA', n), b: attr(g, 'iB', n), c: attr(g, 'iC', n), n: 0 });

    /* ---------- veils: salt over the ground, mist, spray, dust ---------- */
    // One ribbon of a card for all of them; each kind works out its own shape in the vertex shader and hands the pixel the same
    // few numbers. iC.x: kind.
    //   snake  iA: place in its 64 m box 0..1, length, width; iB: four numbers of its own
    //   sheet  the same in a 256 m box, camera-facing, low
    //   bank   iA: place in its 256 m box, width, height; iB: seed, -, -, turn. lying: the same in a 128 m box, on the ground
    //   foot   iA: x, z, width, height; iB: seed, the way in x, z. spray: iA: x, y, z of the lip, width; iB: the same
    //   puff   iA: x, y, z, size; iB: velocity, second it was born; iC.y: 0 salt, 1 stone, 2 brine, 3 gold; iC.z: seconds it lives
    let veils = null, puffAt = 0, footFrom = 0, sprayFrom = 0, puffFrom = 0, lieFrom = 0, lies = 0, lieAt = 0;
    const VEILS = MAX.snakes + MAX.sheets + MAX.mist + MAX.foot + MAX.spray + MAX.puffs, NEAR = 64, FAR = 256;
    function makeVeils() {
      const g = strip(14), d = trio(g, VEILS), m = soft();
      const off = property('vec3', 'veilOff'), vTex = varyingProperty('vec4', 'vVeilTex'), vShow = varyingProperty('vec4', 'vVeilShow'), vTone = varyingProperty('vec4', 'vVeilTone'), vForm = varyingProperty('vec4', 'vVeilForm');
      // vTex: where in the field the two layers are read. vShow: cover, how much the ends fade, how much of it is threads (0
      // billows, 1 streaks), what the fog lets through. vTone: colour, how far its lumps go dark. vForm: how ragged, how thin, how soft, how soon it thins toward its edges.
      m.positionNode = Fn(() => {
        const u = positionGeometry.x.mul(2), v = uv().y, kind = iC.x, eye = uEye.xz;
        const at = vec3(0).toVar(), tex = vec4(0).toVar(), show = vec4(0).toVar(), tone = vec4(0).toVar(), form = vec4(1, 0, 1, 3.3).toVar();
        off.assign(vec3(0));
        const across = vec2(WIND.y, WIND.x.negate());
        // white salt: the sky's light, and the sun's that comes through it when one looks north
        const lit = (to, sunny) => { const view = normalize(vec3(to.x, .2, to.y)); return SKYLIT.mul(.72).add(SUNLIT.mul(onward(view.dot(toSun), .55).mul(.16).add(.1)).mul(sunny)); };
        If(kind.lessThan(.5), () => {
          // a snake of salt: threads that run with the wind, swing from side to side as they go, and thin away at both ends
          const rel = round(iA.xy, float(NEAR), uDrift.xy.mul(iB.x.mul(.3).add(.85)), eye), mid = eye.add(rel), away = length(rel);
          const ground = maskB(mid), ash = maskA(mid).g, patchy = textureLevel(field, mid.div(WINDOW / 4).sub(uDrift.xy.div(WINDOW / 3)), 0).r;
          const there = smoothstep(iB.y.mul(.35).add(.32), iB.y.mul(.35).add(.6), patchy.add(uAir.w.mul(.5)).add(ground.x.mul(.12))).mul(float(1).sub(ground.y.mul(.85))).mul(open(mid)).mul(fall(20, 31, away)).toVar();
          const s = v.sub(.5).mul(iA.z), b = s.mul(.12).add(T.mul(.7)).add(iB.w.mul(40)), half = iA.w.mul(.5).mul(smoothstep(0, .01, there));
          const place = mid.add(WIND.mul(s)).add(across.mul(sin(b).mul(1.1).add(u.mul(half)))), to = vec3(place.x, .05, place.y).sub(uEye);
          at.assign(vec3(place.x, float(.045).add(iB.x.mul(.06)), place.y));
          tex.assign(vec4(u.mul(iA.w).mul(.085).add(iB.z.mul(9)), s.mul(.021).sub(T.mul(.123)).add(iB.w), u.mul(iA.w).mul(.27).add(iB.w.mul(7)), s.mul(.046).sub(T.mul(.308))));
          show.assign(vec4(there.mul(.36).mul(smoothstep(2, 14, length(to)).mul(.85).add(.15)), 1, 1, seen(away, float(1))));
          tone.assign(vec4(mix(lit(to.xz, float(1)), SKYLIT.mul(vec3(.3, .29, .28)), ash.mul(.8)), .25)); form.assign(vec4(2.5, .16, 1.35, 1.15));
        }).ElseIf(kind.lessThan(1.5), () => {
          // far off the same salt is a low white breath that races over the flats
          const rel = round(iA.xy, float(FAR), uDrift.xy, eye), mid = eye.add(rel), away = length(rel), ground = maskB(mid), patchy = textureLevel(field, mid.div(WINDOW / 2).sub(uDrift.xy.div(WINDOW)), 0).r;
          const there = smoothstep(.45, .75, patchy.add(uAir.w.mul(.45)).add(ground.x.mul(.16)).add(iB.x.mul(.1))).mul(smoothstep(26, 52, away)).mul(fall(98, 126, away)).mul(open(mid)).toVar(), wide = iA.z.mul(.5).mul(smoothstep(0, .01, there));
          at.assign(vec3(mid.x, v.mul(iA.w).mul(patchy.add(.5)).sub(.1), mid.y)); off.assign(vec3(u.mul(wide), 0, 0));
          tex.assign(vec4(u.mul(iA.z).mul(.017).add(iB.y.mul(7)), v.mul(.12).add(iB.z).add(T.mul(.031)), u.mul(iA.z).mul(.032).add(iB.w.mul(5)).add(T.mul(.043)), v.mul(.3).sub(T.mul(.05)).add(iB.x)));
          show.assign(vec4(there.mul(.5).mul(fall(.15, 1, v)), .15, .35, seen(away, float(.9)))); tone.assign(vec4(lit(rel, float(1.3)), .2)); form.assign(vec4(1.2, .06, 1.05, 2.4));
        }).ElseIf(kind.lessThan(3.5), () => {
          // Mist comes in from the foot of the wave. Half of it stands: banks some metres tall, never within 20 m of the eye.
          // Half of it lies: sheets at the height of a shin, which may come close.
          const lies = kind.greaterThan(2.5), rel = round(iA.xy, select(lies, float(FAR / 2), float(FAR)), uDrift.zw, eye), mid = eye.add(rel);
          const thick = tide(mid, iB.x).mul(smoothstep(.1, .5, iB.y.add(uAir.x))).mul(mix(open(mid), float(1), .15)).mul(select(lies, iC.y, float(1))).toVar(), there = smoothstep(0, .02, thick);
          const ax = u.mul(iA.z).mul(.5).mul(there), az = v.sub(.5).mul(iA.z).mul(.62).mul(there), c = cos(iB.w), s = sin(iB.w);
          const xz = mid.add(select(lies, vec2(ax.mul(c).add(az.mul(s)), az.mul(c).sub(ax.mul(s))), vec2(0))), away = length(xz.sub(eye));
          off.assign(vec3(select(lies, float(0), u.mul(iA.z).mul(.5).mul(there)), 0, 0));
          at.assign(vec3(xz.x, select(lies, iB.x.mul(.3).add(.14), v.mul(iA.w).mul(thick.mul(.6).add(.5)).sub(.12)), xz.y));
          const y = v.mul(select(lies, float(.55), float(.17))).add(iB.x.mul(9));
          tex.assign(vec4(u.mul(.26).add(iB.x.mul(13)).add(T.mul(.004)), y.add(T.mul(.004)), u.mul(.4).add(iB.x.mul(17)).sub(T.mul(.003)), y.mul(1.8).add(T.mul(.007))));
          const body = select(lies, sin(v.mul(3.1416)).mul(smoothstep(3, 14, away)).mul(fall(42, 62, away)).mul(.6), smoothstep(0, .55, v).mul(fall(.45, 1, v)).mul(smoothstep(20, 40, away)).mul(fall(104, 127, away)).mul(.7));
          show.assign(vec4(thick.mul(body), .12, 0, seen(away, float(.8))));
          tone.assign(vec4(mix(fogColor.mul(1.25), lit(xz.sub(eye), float(.7)), .55), .3)); form.assign(select(lies, vec4(1.75, .06, .86, 3.3), vec4(1.1, .1, 1.05, 3.3)));
        }).ElseIf(kind.lessThan(4.5), () => {
          // where the water stands on the ground its breath lies in banks, and reaches further in as the world turns
          const reach = uTide.w.mul(.05).clamp(0, 34), mid = iA.xy.add(iB.yz.mul(reach.mul(iB.w).add(4))).add(vec2(sin(T.mul(.05).add(iB.x.mul(30))), cos(T.mul(.041).add(iB.x.mul(50)))).mul(5)), away = length(mid.sub(eye)), thick = smoothstep(0, 60, uTide.w);
          at.assign(vec3(mid.x, v.mul(iA.w).mul(thick.mul(.7).add(.5)).sub(1.2), mid.y)); off.assign(vec3(u.mul(iA.z).mul(.5), 0, 0));
          tex.assign(vec4(u.mul(.3).add(iB.x.mul(13)).add(T.mul(.0031)), v.mul(.16).add(iB.x.mul(9)).sub(T.mul(.004)), u.mul(.55).add(iB.x.mul(7)).sub(T.mul(.0042)), v.mul(.33).add(T.mul(.0053)).add(iB.x.mul(3))));
          show.assign(vec4(thick.mul(smoothstep(.02, .3, v)).mul(fall(.35, 1, v)).mul(smoothstep(14, 44, away)).mul(fall(880, 990, away)).mul(.85), .1, 0, seen(away, THIN.mul(.8))));
          tone.assign(vec4(lit(mid.sub(eye), float(.8)).mul(1.1), .35)); form.assign(vec4(1.25, .06, 1, 3.3));
        }).ElseIf(kind.lessThan(5.5), () => {
          // A thread of spray lets go of the lip, falls for seconds, leans with the wind, widens and is gone in the mist. The
          // sun stands behind it.
          const down = float(1).sub(v), here = uHour.x.mul(smoothstep(.02, .3, sin(T.mul(iC.y.mul(.03).add(.05)).add(iC.y.mul(40))).mul(.5).add(.72))), lean = down.mul(down).mul(iC.z);
          const mid = iA.xz.add(iB.yz.mul(lean)), away = length(iA.xz.sub(eye)), wide = iA.w.mul(down.mul(1.7).add(.35)).mul(smoothstep(0, .01, here));
          at.assign(vec3(mid.x, v.mul(iA.y), mid.y)); off.assign(vec3(u.mul(wide).add(sin(down.mul(3).add(iB.x.mul(30)).sub(T.mul(.23))).mul(down).mul(1.1)), 0, 0));
          const h = down.mul(iA.y);
          tex.assign(vec4(u.mul(.3).add(iB.x.mul(13)), h.mul(.0042).sub(T.mul(.06)).add(iB.x.mul(5)), u.mul(.8).add(iB.x.mul(7)), h.mul(.0095).sub(T.mul(.125)).add(iB.x.mul(3))));
          show.assign(vec4(here.mul(smoothstep(0, .03, down)).mul(fall(iC.y.mul(.35), iC.y.mul(.4).add(.6), down)).mul(fall(900, 1010, away)).mul(.9), .02, 1, seen(away, THIN)));
          tone.assign(vec4(lit(mid.sub(eye), float(1.5)).mul(1.15), .15)); form.assign(vec4(2.6, .3, 1.5, 1.1));
        }).Else(() => {
          // a puff bursts out, slows, spreads, leans away with the wind and settles
          const age = T.sub(iB.w).div(iC.z), k = float(1).sub(exp(age.mul(iC.z).mul(-2.2))).mul(.45), away = length(iA.xz.sub(eye)), size = iA.w.mul(sqrt(age.max(0)).mul(1.6).add(.35)), gold = iC.y.greaterThan(2.5), brine = iC.y.greaterThan(1.5).and(iC.y.lessThan(2.5));
          const live = smoothstep(0, .04, age).mul(fall(.12, 1, age)).mul(smoothstep(.4, 1.6, away)), blown = age.max(0).pow(1.6).mul(iC.z).mul(.5);
          at.assign(iA.xyz.add(iB.xyz.mul(k)).add(vec3(WIND.x.mul(blown), v.sub(.5).mul(size).mul(1.8), WIND.y.mul(blown)))); off.assign(vec3(u.mul(size).mul(smoothstep(0, .001, live)), 0, 0));
          const y = v.mul(.32).add(iB.w.mul(.37)).add(iA.x).sub(age.mul(.05));
          tex.assign(vec4(u.mul(.2).add(iB.w.mul(.71)).add(iA.w), y, u.mul(.3).add(iB.w.mul(.9)), y.mul(1.8)));
          show.assign(vec4(live.mul(smoothstep(-.1, 1.1, at.y)).mul(select(brine, float(.35), select(gold, float(.3), float(.6)))), 1, 0, seen(away, float(1))));
          tone.assign(vec4(select(gold, SUNLIT.mul(vec3(.75, .5, .2)).add(vec3(.24, .14, .035)), lit(iA.xz.sub(eye), float(.8)).mul(select(iC.y.greaterThan(.5).and(iC.y.lessThan(1.5)), vec3(.78, .73, .64), vec3(1)))), .6)); form.assign(vec4(1.45, .05, 1.15, 2.2));
        });
        vTex.assign(tex); vShow.assign(show); vTone.assign(tone); vForm.assign(form);
        return at;
      })();
      facing(m, off);
      const side = varying(vec2(positionGeometry.x, positionGeometry.y).mul(2), 'vVeilSide');
      m.colorNode = Fn(() => {
        const big = texture(field, vTex.xy), fine = texture(field, vTex.zw.add(mix(vec2(big.r, big.g).sub(.5).mul(.1), vec2(sin(vTex.w.mul(FULL * 3)).mul(.05).add(sin(vTex.y.mul(FULL * 12)).mul(.034)), 0), vShow.z)));
        const n = mix(big.r.mul(.55).add(fine.a.mul(.8)).add(fine.g.mul(.15)), big.b.mul(.72).add(fine.b.mul(.5)).add(big.r.mul(.3)), vShow.z);
        const core = float(1).sub(side.x.mul(side.x)).sub(side.y.mul(side.y).mul(vShow.y)), d = core.mul(1.05).add(n.sub(.86).mul(vForm.x)).sub(vForm.y);
        // (billows have an outline of their own; threads are only as thick as they are many)
        const strands = smoothstep(.5, 1, fine.b).mul(.62).add(smoothstep(.45, 1, big.b).mul(.5)).mul(big.r.mul(1.1).add(fine.r.mul(.5)).sub(.12).clamp(0, 1)).mul(core.max(0).pow(1.3));
        const cover = mix(smoothstep(.08, vForm.z, d).mul(core.mul(vForm.w).clamp(0, 1)), strands, smoothstep(.5, .9, vShow.z)).mul(vShow.x);
        const lump = mix(float(1), fine.a.mul(fine.a).mul(1.5).add(.25), vTone.w);
        return vec4(mix(fogColor, vTone.rgb.mul(lump), vShow.w).mul(cover), cover);
      })();
      veils = d; d.mesh = draw('veils', g, m, 4); arrangeVeils();
    }
    // (a tier draws a shorter run of the same buffer)
    function arrangeVeils() {
      const A = veils.a.array, B = veils.b.array, C = veils.c.array, deal = numbers(511), D = (a, b) => a + deal() * (b - a); let n = 0;
      const lay = (kind, many, fn) => { for (let i = 0; i < many; i++) { const o = n++ * 4; A[o] = (i * .7548777 + .13 + kind * .31) % 1; A[o + 1] = (i * .5698403 + .71 + kind * .17) % 1; for (let k = 0; k < 4; k++) B[o + k] = deal(); C[o] = kind; C[o + 1] = 0; C[o + 2] = 1; C[o + 3] = 0; fn(o, i); } };
      lay(SNAKE, tier.snakes, (o, i) => { const big = i % 3 === 0; A[o + 2] = big ? D(20, 30) : D(10, 20); A[o + 3] = big ? D(3.4, 6) : D(1, 2.6); });
      lay(SHEET, tier.sheets, o => { A[o + 2] = D(34, 64); A[o + 3] = D(1, 2.7); });
      lay(BANK, tier.mist >> 1, o => { A[o + 2] = D(22, 44); A[o + 3] = D(3, 6.8); });
      lieFrom = n; lies = tier.mist - (tier.mist >> 1); lay(LYING, lies, o => { A[o + 2] = D(18, 32); B[o + 3] = D(-.6, .6); C[o + 1] = 1; });
      footFrom = n; lay(FOOT, tier.foot, o => { A[o] = A[o + 1] = 1e6; }); sprayFrom = n; lay(SPRAY, tier.spray, o => { A[o] = A[o + 2] = 1e6; A[o + 1] = 1; });
      puffFrom = n; puffAt = 0; lay(PUFF, tier.puffs, o => { A[o] = A[o + 1] = A[o + 2] = 0; A[o + 3] = 1; B[o + 3] = -1e3; });
      count(veils, n); pushAll(veils, 0, n); shore = -1; lieAt = -1;
    }
    // A sheet that lies across a wall would be cut off by it in a hard line. Nobody can see the wall's depth from in here, so each
    // sheet in turn is looked at (one a frame) and the ones that a wall runs into thin away (iC.y).
    function lieClear(i) {
      const A = veils.a.array, C = veils.c.array, o = (lieFrom + i) * 4, box = FAR / 2, near = (base, drift, eye) => { const v = (base * box + drift - eye) / box + .5; return (v - Math.floor(v) - .5) * box; };
      const x = near(A[o], driftV.z, eyeV.x), z = near(A[o + 1], driftV.w, eyeV.z), wide = A[o + 2], turn = veils.b.array[o + 3], cx = eyeV.x + origin.x + x, cz = eyeV.z + origin.z + z, ux = Math.cos(turn) * wide * .22, uz = -Math.sin(turn) * wide * .22, r = wide * .3; let gap = 1;
      if (x * x + z * z < 70 * 70) for (let bx = Math.floor((cx - wide / 2) / 128); bx <= Math.floor((cx + wide / 2) / 128); bx++) for (let bz = Math.floor((cz - wide / 2) / 128); bz <= Math.floor((cz + wide / 2) / 128); bz++) {
        if (!world.has(bx, bz)) continue; const q = world.block(bx, bz).solids, lx = cx - bx * 128, lz = cz - bz * 128;
        for (let j = 0; j < q.length; j += 9) {
          if (q[j + 7] > .4 || q[j + 8] < .3 || Math.max(q[j + 2], q[j + 3], q[j + 4]) < 1.1) continue;      // (what is thinner than a man is tall may stand in it)
          for (let k = -1; k <= 1; k += 2) {
            const dx = lx + ux * k - q[j], dz = lz + uz * k - q[j + 1], u = Math.abs(dx * q[j + 5] - dz * q[j + 6]) - q[j + 3], v = Math.abs(dx * q[j + 6] + dz * q[j + 5]) - q[j + 4];
            const d = q[j + 2] > 0 ? Math.hypot(dx, dz) - q[j + 2] : Math.hypot(Math.max(0, u), Math.max(0, v)); if (d < r * gap) gap = Math.max(0, d / r);
          }
        }
      }
      const to = ease(.55, .95, gap), now = first ? to : C[o + 1] + (to - C[o + 1]) * .45; if (Math.abs(now - C[o + 1]) > .004) { C[o + 1] = now; push(veils.c, lieFrom + i, 1); }
    }

    /* ---------- the shafts of light ---------- */
    // iA: from, kind; iB: to, which shaft; iC: strength, how far the light has run along it (0..1), radius at either end. A
    // flare: iA the place, iB.x its size, iB.y at least so many pixels. A pool: iA its middle, iB.x its radius.
    // A shaft is one ribbon that turns to the eye: the rays of the mirror's facets inside it, the air that drifts through it,
    // a wide faint body of lit haze round it. Far away it never gets thinner than a hair of light, and beyond the camera's
    // reach it is drawn on the nearest side of that, in the same place on the screen.
    let light = null; const PIECES = BEAMS + 4 + 1, EDGE = 2250, AIR = 4200;
    function makeBeams() {
      const g = strip(28), d = trio(g, PIECES), m = soft();
      const vAt = varyingProperty('vec4', 'vBeamAt'), vLit = varyingProperty('vec4', 'vBeamLit'), vWhat = flat(vec4(iA.w, iB.w, iC.x, iC.y), 'vBeamWhat');
      m.positionNode = Fn(() => {
        const u = positionGeometry.x.mul(2), v = uv().y, kind = iA.w, at = vec3(0).toVar(), where = vec4(0).toVar(), lit = vec4(0).toVar(), on = smoothstep(0, .004, iC.x);
        If(kind.lessThan(.5), () => {
          const way = iB.xyz.sub(iA.xyz), long = length(way).toVar(), dir = way.div(long.max(.001)).toVar(), endless = long.greaterThan(6000);
          // (the one that goes to the sun runs out of sight: its rows lie ever wider apart)
          const s = select(endless, exp(v.mul(6)).sub(1).div(Math.exp(6) - 1), v).mul(long).toVar(), p = iA.xyz.add(dir.mul(s)), rel = p.sub(uEye).toVar(), away = length(rel).max(.01).toVar(), to = rel.div(away);
          const radius = mix(iC.z, iC.w, s.div(long.max(.001))).toVar(), px = pixel(away), core = max(radius, px.mul(.95)), half = max(core.mul(5.2), px.mul(7)).mul(on);
          const c = cross(dir, to), sine = length(c).max(.02), wide = c.div(sine);
          const fit = min(1, float(EDGE).div(away)).toVar(); at.assign(uEye.add(rel.add(wide.mul(u.mul(half))).mul(fit)));
          // seen along itself there is more of it to look through; against the light it burns
          const through = min(float(1).div(sine), 5).sqrt(), towards = onward(dir.dot(to).negate(), .52).mul(.36).add(.52);
          const run = iC.y.mul(1.1), done = fall(run.sub(.1), run, s.div(select(endless, float(2600), long)).min(1)), ends = smoothstep(0, 2.4, s).mul(select(endless, smoothstep(.1, .17, TSL.acos(to.dot(toSun).clamp(-1, 1))), smoothstep(0, 1.6, long.sub(s))));
          const thin = radius.div(core).pow(.55), haze = exp(away.min(9000).div(AIR).negate());
          const tex = select(endless, TSL.log2(s.div(30).add(1)).mul(44), s);
          // (across it is measured as it is drawn, drawn nearer and all: only then do its threads run straight from row to row)
          where.assign(vec4(u.mul(half).mul(fit), tex, core.mul(fit), smoothstep(170, 40, away))); // (the short one down to the dais is for those who stand before it: from the avenue it would make a cross with the others)
          const near = select(iB.w.greaterThan(2.5).and(iB.w.lessThan(3.5)), fall(50, 95, length(iA.xz.sub(uEye.xz))), float(1));
          lit.assign(vec4(through.mul(towards), done.mul(ends).mul(near), thin.mul(haze), exp(run.sub(s.div(long)).mul(14).max(0).negate()).mul(fall(.96, 1.06, iC.y))));
        }).ElseIf(kind.lessThan(1.5), () => {
          const rel = iA.xyz.sub(uEye), away = length(rel), size = max(iB.x, pixel(away).mul(iB.y)).mul(.5).mul(on), to = rel.div(away.max(.01)), wide = normalize(cross(to, vec3(0, 1, 0))), high = cross(wide, to);
          at.assign(uEye.add(rel.add(wide.mul(u.mul(size))).add(high.mul(v.mul(2).sub(1).mul(size))).mul(min(.985, float(EDGE).div(away)))));
          where.assign(vec4(u, v.mul(2).sub(1), size, away)); lit.assign(vec4(1, 1, exp(away.min(9000).div(AIR).negate()), 0));
        }).Else(() => {
          const flatly = vec3(u, 0, v.mul(2).sub(1)).mul(iB.x).mul(on), p = iA.xyz.add(flatly), rel = p.sub(uEye), away = length(rel);
          at.assign(uEye.add(rel.mul(.985))); where.assign(vec4(flatly.x, flatly.z, iB.x, away)); lit.assign(vec4(1, 1, seen(away, THIN), 0));
        });
        vAt.assign(where); vLit.assign(lit);
        return at;
      })();
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
      m.colorNode = Fn(() => {
        const kind = vWhat.x, seed = vWhat.y, k = vWhat.z, shaft = kind.lessThan(.5), flare = kind.lessThan(1.5);
        // one place in the field for each of the three layers, whatever this piece is
        const x = vAt.x, s = vAt.y, r = length(vAt.xy), turn = TSL.atan(vAt.y, vAt.x).div(FULL);
        const spin = T.mul(.021), c0 = cos(spin), s0 = sin(spin), swirl = vec2(x.mul(c0).sub(s.mul(s0)), x.mul(s0).add(s.mul(c0)));
        const smoke = texture(field, select(shaft, vec2(s.div(52).add(T.mul(.013)).add(seed.mul(.37)), x.div(27).add(T.mul(.034)).add(seed.mul(.61))), select(flare, vec2(turn.mul(2).add(T.mul(.006)), seed.mul(.21).add(T.mul(.004))), swirl.div(13).add(T.mul(.006))))).toVar();
        const rays = texture(field, select(shaft, vec2(x.div(vAt.z.mul(3.4)).add(seed.mul(.43)).add(T.mul(.006)), s.div(310).sub(T.mul(.016))), select(flare, vec2(turn.mul(3).sub(T.mul(.009)), seed.mul(.4).add(.3)), swirl.div(8).add(smoke.rg.mul(.24)).sub(T.mul(.011))))).toVar();
        const wisp = texture(field, select(shaft, vec2(s.div(12).sub(T.mul(.05)), x.div(7).add(T.mul(.12)).add(smoke.g.mul(.2))), select(flare, vec2(turn.mul(5), .7), swirl.div(3.1).sub(T.mul(.02))))).toVar();
        const q = abs(x).div(vAt.z.max(.001)), beat = sin(T.mul(2.3).add(seed.mul(2))).mul(.05).add(sin(T.mul(5.9).add(seed.mul(5))).mul(.03)).add(.96);
        // the shaft: a hot thread made of many, in a sleeve of ember light, in a breath of haze
        const dust = smoothstep(.12, .85, smoke.r.mul(.8).add(wisp.r.mul(vAt.w).mul(.55)).add(float(1).sub(vAt.w).mul(.2))), veil = exp(q.mul(q).mul(-1.05)), threads = smoothstep(.5, 1, rays.b.mul(.8).add(rays.r.mul(.25))).mul(exp(q.mul(q).mul(-.85)));
        const sleeve = exp(q.mul(-1.05)), breath = float(1).sub(q.div(5.2)).max(0).pow(1.8).mul(smoke.r.mul(smoke.r).mul(1.9).add(wisp.g.mul(smoke.g).mul(vAt.w).mul(.6)).add(.1));
        const shaftC = vec3(1.15, .66, .24).mul(veil).mul(dust.mul(.8).add(.22)).add(vec3(2.9, 2.2, 1.25).mul(threads).mul(dust.mul(.85).add(.25))).add(vec3(.95, .36, .09).mul(sleeve).mul(dust.mul(.6).add(.2)).mul(.7)).add(vec3(.9, .3, .075).mul(breath).mul(.42)).add(vec3(3, 2.2, 1.2).mul(vLit.w).mul(veil).mul(1.5));
        // where it is thrown and where it lands: a burst of uneven rays round a white eye
        const e = float(1).sub(r).max(0), burst = e.pow(2.2).mul(rays.b.mul(rays.b).mul(1.5)).mul(smoke.b.mul(1.2)).mul(.9).add(e.pow(3).mul(.35)).add(exp(r.mul(r).mul(-90)).mul(3.4)).add(exp(r.mul(-9)).mul(.9)).mul(smoothstep(0, .12, e));
        const flareC = mix(vec3(1.25, .5, .15), vec3(2.6, 2, 1.25), exp(r.mul(-5))).mul(burst);
        // on the stone: light that has been through a lens lies in bright nets
        const o = r.div(vAt.z.max(.001)), net = rays.b.pow(6).mul(2.6).add(wisp.b.pow(6).mul(1.3)).add(.12), disc = fall(.2, .52, o).mul(net).add(exp(o.mul(o).mul(-26)).mul(.8)).add(fall(.45, .54, o).mul(smoothstep(.34, .45, o)).mul(net).mul(.8)).add(float(1).sub(o).max(0).pow(3).mul(.22)), poolC = mix(vec3(.62, .27, .08), vec3(1.05, .72, .38), net.min(1)).mul(disc);
        const power = k.mul(beat).mul(vLit.y).mul(vLit.z), body = select(shaft, shaftC.mul(vLit.x), select(flare, flareC, poolC)).mul(power);
        return vec4(body, select(shaft, exp(q.mul(q).mul(-1.1)).mul(.34).mul(power.min(1)), float(0)));
      })();
      light = d; d.mesh = draw('beams', g, m, 6); count(light, PIECES);
    }
    const LENS = [P.PLACES.altar.x, P.PLACES.altar.lens, P.PLACES.altar.z], ENDLESS = 40000;
    const goal = new Float32Array(BEAMS), shone = new Float32Array(BEAMS), ran = new Float32Array(BEAMS), given = new Uint8Array(BEAMS), from = [], to = []; let beamDirty = true, struck = 0;
    for (const m of P.MIRRORS) { const l = Math.hypot(m.x - LENS[0], m.z - LENS[2]) || 1; from.push([m.x - (m.x - LENS[0]) / l * 1.2, m.dish, m.z - (m.z - LENS[2]) / l * 1.2]); to.push(LENS.slice()); }
    from.push(LENS.slice()); to.push([LENS[0], P.MACHINES && P.MACHINES.altar ? P.MACHINES.altar.table : .9, LENS[2]]); from.push(LENS.slice()); to.push([LENS[0] + SUN[0] * ENDLESS, LENS[1] + SUN[1] * ENDLESS, LENS[2] + SUN[2] * ENDLESS]);
    const RADII = [[1.15, .8], [1.15, .8], [1.15, .8], [.75, 1.7], [1.5, 520]];   // (as thick as a man; the last opens like a road toward the sun)
    const put3 = (into, v) => { if (!v) return; into[0] = v.x ?? v[0]; into[1] = v.y ?? v[1]; into[2] = v.z ?? v[2]; };
    const beams = {
      power: 1, floor: P.MACHINES && P.MACHINES.altar ? P.MACHINES.altar.table : .9,
      set(i, k, a, b, now = false) { if (!(i >= 0 && i < BEAMS)) return; goal[i] = Math.max(0, +k || 0); given[i] = 1; put3(from[i], a); put3(to[i], b); if (now) { shone[i] = goal[i]; ran[i] = goal[i] > 0 ? 1 : 0; } beamDirty = true; },
      // (all of them out at once, and the last two follow the mirrors again)
      release() { goal.fill(0); shone.fill(0); ran.fill(0); given.fill(0); struck = 0; beamDirty = true; },
      // how strongly shaft i burns just now, and how far its light has run (0..1)
      shining: i => shone[i], reached: i => ran[i]
    };
    let powerWas = -1, floorWas = -1;
    function shine(dt, settled) {
      let all = 1, some = 0; for (let i = 0; i < 3; i++) { all = Math.min(all, ran[i] >= 1 ? shone[i] : 0); some += (ran[i] >= 1 ? shone[i] : 0) / 3; }
      if (!given[3]) goal[3] = some * (.45 + .3 * all); if (!given[4]) goal[4] = all;
      let moving = beamDirty || beams.power !== powerWas || beams.floor !== floorWas || moved0;
      for (let i = 0; i < BEAMS; i++) {
        if (settled) { if (shone[i] !== goal[i]) moving = true; shone[i] = goal[i]; ran[i] = goal[i] > 0 ? 1 : 0; continue; }
        const d = goal[i] - shone[i]; if (d) { shone[i] = Math.abs(d) < .003 ? goal[i] : shone[i] + d * Math.min(1, dt * (d > 0 ? 3.2 : 1.8)); moving = true; }
        if (goal[i] > 0 && ran[i] < 1) { ran[i] = Math.min(1, ran[i] + dt / (i === 3 ? .5 : i === 4 ? 1.6 : 1.15)); moving = true; if (ran[i] === 1 && i < 3) { struck = 1; tell('beam', LENS[0], LENS[1], LENS[2]); } } else if (shone[i] === 0 && ran[i]) { ran[i] = 0; moving = true; }
      }
      if (struck > 0) { struck = Math.max(0, struck - dt * .8); moving = true; }
      if (!moving) return;
      moved0 = beamDirty = false; powerWas = beams.power; floorWas = beams.floor;
      const A = light.a.array, B = light.b.array, C = light.c.array, ox = origin.x, oz = origin.z; let any = 0;
      if (to[3][1] === floorWas || !given[3]) to[3][1] = beams.floor;
      for (let i = 0; i < BEAMS; i++) {
        const o = i * 4, a = from[i], b = to[i], k = shone[i] * beams.power; any = Math.max(any, k);
        A[o] = a[0] - ox; A[o + 1] = a[1]; A[o + 2] = a[2] - oz; A[o + 3] = SHAFT; B[o] = b[0] - ox; B[o + 1] = b[1]; B[o + 2] = b[2] - oz; B[o + 3] = i; C[o] = k; C[o + 1] = ran[i]; C[o + 2] = RADII[i][0]; C[o + 3] = RADII[i][1];
        beamA[i].set(A[o], A[o + 1], A[o + 2], ran[i] >= 1 ? k : 0); if (i < 4) beamB[i].set(B[o], B[o + 1], B[o + 2], RADII[i][0]); else beamB[i].set(A[o] + SUN[0] * 400, A[o + 1] + SUN[1] * 400, A[o + 2] + SUN[2] * 400, 2.4);
      }
      for (let i = 0; i < 4; i++) {                  // the three dishes, the lens
        const o = (BEAMS + i) * 4, lens = i === 3, a = lens ? LENS : from[i], k = lens ? (some * .75 + all * .55 + struck * .7) * beams.power : shone[i] * beams.power;
        A[o] = a[0] - ox; A[o + 1] = a[1]; A[o + 2] = a[2] - oz; A[o + 3] = FLARE; B[o] = lens ? 15 + 7 * all + 11 * struck : 12; B[o + 1] = lens ? 34 : 20; B[o + 2] = 0; B[o + 3] = i; C[o] = k; C[o + 1] = 1; C[o + 2] = C[o + 3] = 1; any = Math.max(any, k);
      }
      { const o = (BEAMS + 4) * 4, k = shone[3] * ease(.7, 1, ran[3]) * beams.power; A[o] = to[3][0] - ox; A[o + 1] = to[3][1] + .06; A[o + 2] = to[3][2] - oz; A[o + 3] = POOL; B[o] = 13; B[o + 3] = 4; C[o] = k; C[o + 1] = 1; }
      pushAll(light, 0, PIECES); lightOn = any > .001; stats.beams = +any.toFixed(2);
    }
    let lightOn = false, moved0 = true;

    /* ---------- glows ---------- */
    // Light with no body, all of it added. iA: x, y, z, size; iB: colour, seed; iC: kind, then
    //   lamp    how it burns now, how it did before, the second that changed (a flame ducks and gutters before it goes)
    //   ring    the second it was born; pock: a drip's ring, which makes its own time and place (iA: 0..1, 0..1, period, phase)
    //   thread, glint  over a cache; fire: iA: angle, -, metres off the circle, height; iB: width, -, -, seed
    let glows = null, ringAt = 0, steady = 0, fireFrom = 0;
    const GLOW = RINGS + MAX.drips + MAX.fire + MAX.loot * 2 + MAX.sparks;
    const PERIOD = c => c.mul(3).add(2.6);           // seconds from one drip to the next at a place
    const dripAt = (a, eye) => { const beat = T.div(PERIOD(a.z)).add(a.w.mul(17)), n = floor(beat), rel = round(fract(a.xy.add(vec2(n.mul(.61803), n.mul(.41421)))), float(32), vec2(0), eye); return { rel, f: fract(beat).mul(PERIOD(a.z)) }; };
    function makeGlows() {
      const g = strip(1), d = trio(g, GLOW), m = soft(), q = positionGeometry.xy, off = property('vec3', 'glowOff');
      const vGlow = varyingProperty('vec4', 'vGlow'), vAt = varyingProperty('vec4', 'vGlowAt'), vKind = flat(vec4(iC.x, iB.w, iA.w, iC.y), 'vGlowKind');
      m.positionNode = Fn(() => {
        const kind = iC.x, eye = uEye.xz, at = iA.xyz.toVar(), col = vec4(0).toVar(), where = vec4(0).toVar(), size = float(0).toVar();
        off.assign(vec3(0));
        If(kind.lessThan(.5), () => {
          // a lamp: near by a flame in its own small haze, far away a spark that never gets lost
          const since = T.sub(iC.w), out = iC.y.lessThan(iC.z), gutter = sin(since.mul(31)).mul(.5).add(.5).mul(sin(since.mul(13)).mul(.5).add(.5)).mul(fall(.4, 2, since)).mul(iC.z), burn = select(out, max(iC.y, max(fall(0, .5, since).mul(iC.z), gutter)), mix(iC.z, iC.y, smoothstep(0, 1.4, since)).mul(sin(since.mul(9)).mul(exp(since.mul(-2)).mul(.5)).add(1)));
          const away = length(iA.xyz.sub(uEye)), px = pixel(away), fly = sin(T.mul(8.7).add(iB.w.mul(40))).mul(.07).add(sin(T.mul(15.1).add(iB.w.mul(70))).mul(.05)).add(sin(T.mul(2.9).add(iB.w.mul(20))).mul(.06)).add(.9);
          size.assign(max(iA.w.mul(2.5), px.mul(8)).mul(smoothstep(0, .004, burn)));
          col.assign(vec4(iB.xyz.mul(burn).mul(fly).mul(exp(away.div(620).pow(2).negate())), fall(30, 46, away)));
          where.assign(vec4(q.mul(size), px, smoothstep(18, 90, away)));
          off.assign(vec3(q.mul(size), 0));
        }).ElseIf(kind.lessThan(1.5), () => {
          const age = T.sub(iC.y), away = length(iA.xz.sub(eye)); size.assign(iA.w.mul(sqrt(age.max(0)).mul(.8).add(.12)).mul(smoothstep(0, .05, age)).mul(fall(1.4, 1.5, age)));
          at.assign(iA.xyz.add(vec3(q.x.mul(size), 0, q.y.mul(size)))); col.assign(vec4(iB.xyz.mul(fall(.3, 1.5, age)).mul(seen(away, float(1))), 0));
        }).ElseIf(kind.greaterThan(4.5), () => {
          // the circle of low fire, if the story asks for one
          const h = uRing.w, far = uRing.z.add(iA.z), beat = textureLevel(field, vec2(T.mul(.06).add(iB.w.mul(7.7)), iB.w.mul(3.1)), 0).r, tall = iA.w.mul(h).mul(beat.mul(.7).add(.6)); size.assign(iB.x.mul(smoothstep(0, .01, h)));
          at.assign(vec3(uRing.x.add(sin(iA.x).mul(far)), q.y.add(.5).mul(tall), uRing.y.add(cos(iA.x).mul(far)))); off.assign(vec3(q.x.mul(size), 0, 0));
          const away = length(at.xz.sub(eye)); col.assign(vec4(vec3(1).mul(seen(away, THIN)).mul(smoothstep(.6, 3, away)), 0)); where.assign(vec4(q.x.mul(size), q.y.add(.5).mul(tall), tall.max(.01), size));
        }).ElseIf(kind.greaterThan(3.5), () => {
          const drip = dripAt(iA, eye), mid = eye.add(drip.rel), age = drip.f.sub(.62), wet = smoothstep(.55, .7, maskB(mid).y); size.assign(sqrt(age.max(0)).mul(.62).mul(wet).mul(smoothstep(0, .03, age)).mul(fall(1.7, 1.8, age)));
          at.assign(vec3(mid.x.add(q.x.mul(size)), .045, mid.y.add(q.y.mul(size)))); col.assign(vec4(fogColor.mul(.4).add(SUNLIT.mul(.05)).mul(fall(.2, 1.7, age)).mul(fall(11, 16, length(drip.rel))), 0));
        }).Else(() => {
          // (what shines over a cache goes out as one comes up to it: by then one sees the thing itself)
          const away = length(iA.xz.sub(eye)), thread = kind.lessThan(2.5); size.assign(select(thread, iA.w, max(iA.w, pixel(away).mul(7))));
          at.y.addAssign(select(thread, q.y.mul(3.4).mul(iA.w), float(0))); off.assign(vec3(q.x.mul(size), select(thread, float(0), q.y.mul(size)), 0));
          col.assign(vec4(iB.xyz.mul(smoothstep(2, 7, away)).mul(seen(away, float(.8))), 0));
        });
        vGlow.assign(col); vAt.assign(where);
        return at;
      })();
      // (a hair nearer than it is, so that glass, ruts and crust never cut it)
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off).mul(.985);
      m.colorNode = Fn(() => {
        const p = uv().sub(.5).mul(2), r = p.length(), e = float(1).sub(r).max(0), k = vKind.x, seed = vKind.y;
        const flame = k.lessThan(.5), fire = k.greaterThan(4.5), wx = vAt.x, h = select(fire, vAt.y.div(vAt.z), vAt.y.add(.055).div(sqrt(vKind.z.max(.05)).mul(.21)));
        // one flame for lamps and fires: noise that rises, a body that narrows, a pale heart, a blue foot
        const lick = texture(field, vec2(wx.mul(select(fire, float(.35), float(1.1))).add(seed.mul(7)), h.mul(select(fire, float(.2), float(.1))).sub(T.mul(select(fire, float(.55), float(.75))))));
        const y = h.clamp(0, 1), bent = wx.add(lick.r.sub(.5).mul(y).mul(select(fire, vAt.w.mul(.7), float(.085)))).add(lick.g.sub(.5).mul(y).mul(select(fire, float(0), float(.03)))), body = float(1).sub(abs(bent).div(sqrt(y).mul(float(1).sub(y).max(0).pow(.75)).mul(select(fire, vAt.w.mul(.8), sqrt(vKind.z.max(.05)).mul(.062))).max(.0004)));
        const f = body.clamp(0, 1).mul(smoothstep(0, .06, h)).mul(fall(.9, 1, h)).mul(select(fire, lick.b.mul(1.5), float(1))), hot = f.mul(float(1).sub(y.mul(.45)));
        const ember = mix(mix(vec3(.55, .05, .004), vec3(1.5, .34, .025), smoothstep(.02, .3, hot)), vec3(3.4, 1.9, .62), smoothstep(.36, .95, hot)).mul(smoothstep(0, .2, f)).mul(mix(vec3(.12, .2, .6), vec3(1), smoothstep(.02, .2, h)));
        // the haze round it, and the spark it is from down the street (drawn in pixels: a hot point in a little star of its own light)
        const dot = length(vec2(vAt.x, vAt.y)).div(vAt.z.max(1e-5)), spark = exp(dot.mul(dot).mul(-.62)).mul(2.2).add(exp(dot.mul(-.95)).mul(.42)).mul(vAt.w), haze = e.pow(3).mul(.07).add(e.pow(8).mul(.14)).add(e.pow(24).mul(.5));
        const lamp = vGlow.rgb.mul(haze.add(spark)).add(ember.mul(vGlow.w).mul(smoothstep(.0, .3, max(vGlow.r, max(vGlow.g, vGlow.b)))).mul(mix(vec3(1), vGlow.rgb.div(max(vGlow.r, max(vGlow.g, vGlow.b)).max(.001)), .35)));
        const wave = smoothstep(.7, .86, r).mul(fall(.86, 1, r)).add(smoothstep(.3, .46, r).mul(fall(.46, .6, r)).mul(.45));
        // over a cache: a thread of dust in a light that has no lamp, and a spark that comes and goes
        const motes = texture(field, vec2(p.x.mul(.09).add(seed), uv().y.mul(.55).sub(T.mul(.035)).add(seed))).a;
        const thread = float(1).sub(abs(p.x)).max(0).pow(2.4).mul(fall(-.7, 1, p.y)).mul(smoothstep(-1, -.8, p.y)).mul(motes.mul(motes).mul(1.5).add(.2)).mul(.7), spin = texture(field, vec2(TSL.atan(p.y, p.x).div(FULL).mul(3).add(seed), seed.mul(3).add(T.mul(.01)))).b;
        const glint = e.pow(2).mul(spin.mul(spin)).mul(.55).add(e.pow(7).mul(1.4)).mul(sin(T.mul(1.9).add(seed.mul(30))).max(0).pow(5).mul(.9).add(.14));
        const rest = vGlow.rgb.mul(select(k.lessThan(1.5).or(k.greaterThan(3.5)), wave, select(k.lessThan(2.5), thread, glint)));
        return vec4(select(fire, ember.mul(vGlow.r), select(flame, lamp, rest)), 0);
      })();
      glows = d; d.mesh = draw('glows', g, m, 5); arrangeGlows();
    }
    function arrangeGlows() {
      const A = glows.a.array, B = glows.b.array, C = glows.c.array, deal = numbers(71); A.fill(0); B.fill(0); C.fill(0);
      for (let i = 0; i < RINGS; i++) { const o = i * 4; A[o + 3] = 1; C[o] = RING; C[o + 1] = -1e3; }
      for (let i = 0; i < tier.drips; i++) { const o = (RINGS + i) * 4; for (let k = 0; k < 4; k++) A[o + k] = deal(); C[o] = POCK; }
      fireFrom = RINGS + tier.drips;
      for (let i = 0; i < tier.fire; i++) { const o = (fireFrom + i) * 4; A[o] = i * .61803 % 1 * FULL; A[o + 2] = deal() * 1.2 - .6; A[o + 3] = .7 + deal() * 1.2; B[o] = .8 + deal() * .9; B[o + 3] = deal(); C[o] = FIRE; }
      steady = fireFrom + tier.fire; count(glows, steady); pushAll(glows, 0, steady); asked = true;
    }

    /* ---------- small things: flakes, ash, dust in the light, moths, drips, chips, gold ---------- */
    // iC.x: kind, iC.w: how full the air must be before this one is there.
    //   air      iA: place in its box 0..1 and a phase; iB: four numbers of its own
    //   dust     iC.y: which shaft; moth: which lamp; drip: as its ring (iA is the same)
    //   thrown   iA: x, y, z, size; iB: velocity, second it was thrown; iC.y: 0 salt, 1 stone, 3 gold
    let motes = null, bitsFrom = 0, bitAt = 0;
    const BOX = 16, SPAN = 64, SMALL = t => t.flakes + t.ash + t.shaft * 4 + t.moths * t.lamps + t.drips + t.bits;   // (boxes go into the window a whole number of times: no jump when the origin steps)
    function makeMotes() {
      const g = strip(1), d = trio(g, SMALL(MAX)), m = soft();
      const off = property('vec3', 'moteOff'), vCol = varyingProperty('vec4', 'vMote'), vKind = varyingProperty('vec2', 'vMoteKind');
      m.positionNode = Fn(() => {
        const kind = iC.x, q = positionGeometry.xy.mul(2), at = vec3(0).toVar(), col = vec4(0).toVar(), size = vec2(0).toVar(), tumble = float(0).toVar(), least = float(1).toVar(), eye = uEye.xz;
        // turning over in the air: two axes of its own, and the face between them, which now and then throws the sun at one
        const a1 = T.mul(iB.y.mul(2.6).add(.9)).add(iA.w.mul(50)), a2 = T.mul(iB.x.mul(1.7).add(.6)).add(iB.z.mul(50));
        const ax = vec3(cos(a1), sin(a1).mul(sin(a2)), sin(a1).mul(cos(a2))).toVar(), ay = vec3(0, cos(a2), sin(a2).negate()).toVar(), face = cross(ax, ay);
        const flash = p => { const to = normalize(p.sub(uEye)), half = normalize(toSun.sub(to)); return abs(face.dot(half)).pow(26); };
        If(kind.lessThan(.5), () => {
          // flakes of salt sail by on the wind, glittering, and now and then a splinter of the wave: dark red glass with a bright
          // rim. At dawn there is gold among them
          const h = float(6), rel = round(iA.xy, float(BOX), uDrift.xy.mul(iB.x.mul(.45).add(.4)), eye), y = fract(iA.z.sub(T.mul(iB.y.mul(.03).add(.008)))).mul(h), mid = eye.add(rel);
          at.assign(vec3(mid.x.add(sin(T.mul(.9).add(iA.w.mul(40))).mul(.3)), y.add(sin(T.mul(1.3).add(iB.z.mul(40))).mul(.22)).add(.1), mid.y.add(cos(T.mul(.7).add(iA.w.mul(60))).mul(.3))));
          const there = smoothstep(iC.w, iC.w.add(.08), uAir.y).mul(fall(5.5, 8, length(rel))).mul(smoothstep(1.5, 2.8, length(rel))).mul(smoothstep(0, .3, y)).mul(fall(h.sub(1), h, y)).mul(mix(.25, 1, open(mid)));
          const glass = smoothstep(.93, .94, iB.z).mul(DAWN.oneMinus()), f = flash(at), to = normalize(at.sub(uEye)), towards = onward(to.dot(toSun), .5).mul(.35).add(.25);
          size.assign(vec2(iB.w.mul(iB.w).mul(.0040).add(.0022)).mul(mix(vec2(1), vec2(.9, 5).mul(iB.w.mul(1.6).add(.5)), glass)).mul(smoothstep(0, .01, there)).mul(DAWN.mul(.8).add(1))); tumble.assign(1); least.assign(f.mul(.7).add(1));
          const salt = mix(SKYLIT.mul(.75).add(SUNLIT.mul(towards)), SUNLIT.mul(vec3(1.1, .8, .32)), DAWN.mul(.8)).add(mix(SUNLIT, vec3(1.6, 1.15, .45), DAWN).mul(f).mul(9));
          col.assign(vec4(mix(salt, vec3(.20, .010, .012).mul(SUNLIT.add(.4)).add(SUNLIT.mul(f).mul(5)), glass), .7).mul(there));
        }).ElseIf(kind.lessThan(1.5), () => {
          // ash comes down slowly, turning, in the orchard; at dawn it is gold leaf, and it falls everywhere
          const h = float(6.4), rel = round(iA.xy, float(BOX), uDrift.xy.mul(iB.x.mul(.12).add(.1)), eye), y = fract(iA.z.sub(T.mul(iB.y.mul(.045).add(.045)))).mul(h), mid = eye.add(rel);
          at.assign(vec3(mid.x.add(sin(T.mul(.9).add(iA.w.mul(40))).mul(.35)), y, mid.y.add(cos(T.mul(.7).add(iA.w.mul(60))).mul(.35))));
          const there = smoothstep(iC.w, iC.w.add(.06), uAir.z).mul(fall(6, 8, length(rel))).mul(smoothstep(.9, 2, length(rel))).mul(smoothstep(0, .3, y)).mul(fall(h.sub(1.5), h, y)).mul(mix(.1, 1, open(mid)));
          size.assign(vec2(iB.w.mul(iB.w).mul(.026).add(.013)).mul(smoothstep(0, .01, there)).mul(DAWN.mul(iB.z).mul(.5).add(1))); tumble.assign(1);
          const gold = vec3(1, .66, .2).mul(SKYLIT.mul(.8).add(SUNLIT.mul(.35))).add(vec3(2.6, 1.75, .6).mul(flash(at).mul(3.5).add(.1)));
          col.assign(vec4(mix(vec3(SKYLIT.dot(vec3(.3, .5, .2))).mul(vec3(1.02, 1, .96)).mul(iB.z.mul(.6).add(.4)).add(SUNLIT.mul(.06)), gold, DAWN), .95).mul(there));
        }).ElseIf(kind.lessThan(2.5), () => {
          // dust that drifts through a shaft of light and shines while it is in it
          const A = uBeamA.element(int(iC.y.add(.5))), B = uBeamB.element(int(iC.y.add(.5))), way = B.xyz.sub(A.xyz), long = length(way), dir = way.div(long.max(.001)), near = uEye.sub(A.xyz).dot(dir), span = float(SPAN);
          const s = near.add(fract(iA.x.add(T.mul(iB.y.sub(.35).mul(.007))).sub(near.div(span)).add(.5)).sub(.5).mul(span)), side = normalize(cross(dir, vec3(0, 1, 0))), up = cross(side, dir);
          const e = fract(iA.y.add(T.mul(iB.x.mul(.05).add(.03)))).mul(2).sub(1), f = iA.z.mul(2).sub(1).add(sin(T.mul(.7).add(iA.w.mul(30))).mul(.12)), rr = e.mul(e).add(f.mul(f));
          at.assign(A.xyz.add(dir.mul(s)).add(side.mul(e.mul(B.w))).add(up.mul(f.mul(B.w))));
          const on = A.w.mul(smoothstep(0, 1.5, s)).mul(smoothstep(0, 1.5, long.sub(s))).mul(fall(span.mul(.36), span.mul(.5), abs(s.sub(near)))).mul(fall(.6, 1.05, rr)), blink = sin(T.mul(iB.z.mul(5).add(2)).add(iA.w.mul(90))).mul(.5).add(.5).pow(3).mul(1.5).add(.3);
          size.assign(vec2(iB.w.mul(iB.w).mul(.03).add(.016)).mul(smoothstep(0, .01, on))); least.assign(1.25); col.assign(vec4(vec3(5.6, 4.1, 2.2).mul(on).mul(blink), 0));
        }).ElseIf(kind.lessThan(3.5), () => {
          const i = int(iC.y.add(.5)), l = uLamp.element(i), t = T.mul(iB.x.mul(2).add(1.6)).add(iA.w.mul(60)), r = iB.y.mul(iB.y).mul(.7).add(.16);
          at.assign(l.xyz.add(vec3(sin(t).add(sin(t.mul(2.7).add(1)).mul(.45)), sin(t.mul(1.31).add(iB.z.mul(9))).mul(.75), cos(t.mul(.87).add(2)).add(cos(t.mul(3.1)).mul(.4))).mul(r)));
          const beat = abs(sin(T.mul(31).add(iA.w.mul(50)))).mul(.8).add(.2), s = iB.w.mul(.009).add(.011);
          size.assign(vec2(s.mul(beat), s).mul(smoothstep(.1, .2, l.w)).mul(fall(26, 34, length(l.xz.sub(eye)))));
          col.assign(vec4(uLampC.element(i).xyz.mul(float(.4).div(r.mul(1.4).add(.5))).add(SKYLIT.mul(.12)), .9));
        }).ElseIf(kind.lessThan(4.5), () => {
          const drip = dripAt(iA, eye), mid = eye.add(drip.rel), y = float(1.9).sub(drip.f.mul(drip.f).mul(4.9)), wet = smoothstep(.55, .7, maskB(mid).y);
          at.assign(vec3(mid.x, y.max(0), mid.y)); size.assign(vec2(.004, .05).mul(wet).mul(smoothstep(.1, .2, drip.f)).mul(fall(.6, .62, drip.f)).mul(fall(9, 12, length(drip.rel)))); col.assign(vec4(SKYLIT.mul(1.2).add(SUNLIT.mul(.3)), .4));
        }).Else(() => {
          // thrown: shards of crust, chips of stone, drops of brine; gold leaf goes up slowly and will not come down
          const drop = kind.greaterThan(5.5).and(kind.lessThan(6.5)), leaf = kind.greaterThan(6.5), age = T.sub(iB.w), land = iB.y.add(sqrt(iB.y.mul(iB.y).add(iA.y.mul(19.6)))).div(9.8), t = age.clamp(0, land), lasts = select(leaf, float(6), float(3.4));
          const slow = float(1).sub(exp(age.max(0).mul(-1.5))).div(1.5), fallen = vec3(iA.x.add(iB.x.mul(t)), iA.y.add(iB.y.mul(t)).sub(t.mul(t).mul(4.9)).add(iA.w.mul(.4)), iA.z.add(iB.z.mul(t)));
          at.assign(select(leaf, iA.xyz.add(iB.xyz.mul(slow)).add(vec3(sin(age.mul(2).add(iA.w.mul(900))).mul(.25).add(WIND.x.mul(age)), age.mul(-.32), cos(age.mul(1.7).add(iB.x.mul(9))).mul(.25).add(WIND.y.mul(age)))), fallen)); at.y.assign(at.y.max(.01));
          const on = smoothstep(0, .001, age).mul(select(drop, fall(land.sub(.03), land, age), fall(lasts.sub(1), lasts, age)));
          size.assign(select(drop, vec2(iA.w.mul(.6), iA.w.mul(1.5)), vec2(iA.w)).mul(on)); tumble.assign(select(leaf, float(1), float(0)));
          col.assign(select(drop, vec4(SKYLIT.mul(.5), .55), select(leaf, vec4(vec3(1, .66, .2).mul(SKYLIT.add(SUNLIT.mul(.3))).add(vec3(3, 2, .7).mul(flash(at)).mul(3)), .95), vec4(SKYLIT.mul(.75).add(SUNLIT.mul(.14)).mul(select(iC.y.greaterThan(.5), vec3(.74, .68, .58), vec3(1))), 1))));
        });
        const view = length(at.sub(uEye)), floorPx = pixel(view).mul(.5).mul(least), grown = size.max(vec2(floorPx).mul(smoothstep(0, 1e-5, size.x))), thin = size.x.mul(size.y).div(grown.x.mul(grown.y).max(1e-9)).clamp(.07, 1);
        const turned = highp.mul(vec4(ax.mul(q.x.mul(grown.x)).add(ay.mul(q.y.mul(grown.y))), 0)).xyz;
        off.assign(select(tumble.greaterThan(.5), turned, vec3(q.mul(grown), 0)));
        vCol.assign(col.mul(thin).mul(seen(view, float(1))).mul(smoothstep(.45, 1.3, view))); vKind.assign(vec2(kind, iA.w.add(iB.x)));
        return at;
      })();
      facing(m, off);
      m.colorNode = Fn(() => {
        const q = uv().mul(2).sub(1), r = q.length(), k = vKind.x, rough = texture(field, q.mul(.06).add(vKind.y.mul(7))).g;
        const disc = fall(.15, 1, r), flake = fall(.62, .8, r.add(rough.sub(.5).mul(.9))), wing = fall(.7, 1, length(vec2(abs(q.x).sub(.48).mul(1.9), q.y.sub(abs(q.x).mul(.35)).mul(1.35))));
        const solid = k.lessThan(1.5).or(k.greaterThan(4.5).and(k.lessThan(5.5))).or(k.greaterThan(6.5)), shade = select(k.greaterThan(4.5).and(k.lessThan(5.5)), q.y.mul(.35).add(rough.mul(.8)).add(.4), float(1));
        return vec4(vCol.rgb.mul(shade), vCol.a).mul(select(solid, flake, select(k.greaterThan(2.5).and(k.lessThan(3.5)), wing, disc)));
      })();
      motes = d; d.mesh = draw('motes', g, m, 7); arrangeMotes();
    }
    function arrangeMotes() {
      const A = motes.a.array, B = motes.b.array, C = motes.c.array, deal = numbers(33); let n = 0;
      const lay = (kind, many, slots, each = many) => {
        for (let i = 0; i < many; i++) { const o = n++ * 4; for (let k = 0; k < 4; k++) { A[o + k] = deal(); B[o + k] = deal(); } C[o] = kind; C[o + 1] = slots ? i / each | 0 : 0; C[o + 2] = 0; C[o + 3] = (i + .5) / many * .94; }
      };
      lay(FLAKE, tier.flakes); lay(ASH, tier.ash); lay(DUST, tier.shaft * 4, 4, tier.shaft); lay(MOTH, tier.moths * tier.lamps, tier.lamps, tier.moths);
      { const from = n; lay(DRIP, tier.drips); for (let i = 0; i < tier.drips; i++) for (let k = 0; k < 4; k++) A[(from + i) * 4 + k] = glows.a.array[(RINGS + i) * 4 + k]; }
      bitsFrom = n; bitAt = 0;
      for (let i = 0; i < tier.bits; i++) { const o = n++ * 4; A.fill(0, o, o + 4); B.fill(0, o, o + 4); B[o + 3] = -1e3; C[o] = CHIP; }
      count(motes, n); pushAll(motes, 0, n);
    }

    /* ---------- birds ---------- */
    // Where a bird is follows from the clock alone, so they cost the CPU nothing: it only says who circles where and who has
    // been frightened when. iC.x: what it does.
    //   gyre   iA: middle x, height, z, scale; iB: radius, phase, radians a second (its sign: which way round), seed
    //   seat   iA: where it stands, scale; iB: radius of the circle it takes off into, the way it flees, which way round, seed;
    //          iC.y: the second it takes off (far ahead: it sits), iC.z: how high it climbs
    //   river  iA: how far behind the first, metres aside, metres up, scale; iB: -, -, -, seed
    let birds = null;
    function makeBirds() {
      const g = gullGeometry(THREE), d = trio(g, BIRDS), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), wing = attribute('wing', 'vec2');
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
      const vN = varyingProperty('vec4', 'vGullN'), vAway = varyingProperty('vec2', 'vGullAway');
      m.positionNode = Fn(() => {
        const kind = iC.x, seed = iB.w, at = vec3(0).toVar(), yaw = float(0).toVar(), pitch = float(0).toVar(), bank = float(0).toVar(), fold = float(0).toVar(), work = float(0).toVar(), grow = float(1).toVar(), beat = T.mul(seed.mul(1.5).add(5.4)).add(seed.mul(60));
        If(kind.lessThan(.5), () => {
          const a = T.mul(iB.z).add(iB.y), breathe = sin(T.mul(.11).add(seed.mul(30))).mul(.09).add(1), r = iB.x.mul(breathe);
          at.assign(vec3(iA.x.add(cos(a).mul(r)), iA.y.add(sin(T.mul(.17).add(seed.mul(50))).mul(5)), iA.z.add(sin(a).mul(r))));
          const way = select(iB.z.lessThan(0), float(-1), float(1)); yaw.assign(TSL.atan(sin(a).negate().mul(way), cos(a).mul(way))); bank.assign(way.mul(-.46)); work.assign(smoothstep(.72, .95, sin(T.mul(.23).add(seed.mul(80)))));
          { const d = length(iA.xz.sub(uEye.xz)); grow.assign(fall(1150, 1300, d).mul(iA.w).mul(d.div(170).clamp(1, 3))); }   // (far off they are drawn larger than they are, or nobody would see them)
        }).ElseIf(kind.lessThan(1.5), () => {
          // it sits hunched and pecks; then it runs, climbs, and wheels away higher and wider until it is gone
          const t = T.sub(iC.y), up = t.max(0), run = up.sub(float(1).sub(exp(up.mul(-1.6))).div(1.6)).mul(8.5), round0 = iB.x, w = run.div(round0), n = vec2(sin(iB.y).negate(), cos(iB.y)).mul(iB.z), head = vec2(cos(iB.y), sin(iB.y));
          const go = head.mul(sin(w)).add(n.mul(float(1).sub(cos(w)))).mul(round0.mul(up.mul(.012).add(1))), high = float(1).sub(exp(up.mul(-.13))).mul(iC.z).add(smoothstep(0, .5, up).mul(.3)), dir = head.mul(cos(w)).add(n.mul(sin(w)));
          at.assign(iA.xyz.add(vec3(go.x, high.add(.165), go.y))); fold.assign(fall(-.12, .25, t));
          yaw.assign(mix(TSL.atan(dir.x, dir.y), seed.mul(40).add(sin(T.mul(.3).add(seed.mul(30))).mul(.5)), step0(t))); bank.assign(iB.z.mul(-.4).mul(smoothstep(.8, 2.5, up)));
          pitch.assign(mix(exp(up.mul(-.35)).mul(-.55), sin(T.mul(.8).add(seed.mul(40))).sub(.9).max(0).mul(8).sub(.5), fold)); work.assign(max(fall(4, 9, up), smoothstep(.6, .9, sin(T.mul(.31).add(seed.mul(70)))))); beat.mulAssign(1.7);
          grow.assign(fall(38, 48, t).mul(iA.w));
        }).Else(() => {
          // dawn: all of them leave in one river, over the survivor's head and out over where the sea was
          const u = T.sub(uRiver.w).sub(iA.x).mul(17).sub(330), dir = vec2(sin(uRiver.z), cos(uRiver.z)), bend = sin(u.mul(.012).add(1)).mul(17).add(sin(u.mul(.031).add(T.mul(.1))).mul(7)).mul(fall(80, 420, u).mul(.6).add(.4)), side = iA.y.add(bend).add(sin(T.mul(.7).add(seed.mul(30))).mul(1.6));
          at.assign(vec3(uRiver.x.add(dir.x.mul(u)).add(dir.y.mul(side)), u.sub(20).max(0).mul(.2).add(25).add(iA.z).add(sin(u.mul(.02)).mul(5)), uRiver.y.add(dir.y.mul(u)).sub(dir.x.mul(side))));
          yaw.assign(uRiver.z.add(cos(u.mul(.012).add(1)).mul(.2))); pitch.assign(smoothstep(0, 40, u).mul(-.2)); bank.assign(sin(T.mul(.8).add(seed.mul(20))).mul(.2)); work.assign(sin(T.mul(.5).add(seed.mul(40))).mul(.5).add(.5));
          grow.assign(iA.w.mul(smoothstep(-330, -270, u)).mul(fall(760, 960, u)));
        });
        const away = length(at.sub(uEye)), g0 = positionGeometry.add(attribute('normal', 'vec3').mul(pixel(away).mul(.33).div(iA.w.max(1)).min(.02))), w0 = wing.x, w = abs(w0), leg = w.greaterThan(1.5), side = TSL.sign(w0), out = abs(g0.x), flat0 = w.greaterThan(.001).and(leg.not());
        // the beat runs out along the wing: the tip follows the shoulder; what is only rag follows late and flutters
        const angle = sin(beat.sub(w.mul(1.25)).sub(wing.y.mul(.7))).mul(work.mul(.62).add(.05)).mul(w.mul(.6).add(.4)).add(.13), flap = sin(T.mul(11).add(seed.mul(50)).add(g0.z.mul(16)).add(g0.x.mul(9))).mul(wing.y).mul(.028);
        const spread = vec3(side.mul(out).mul(cos(angle)), g0.y.add(sin(angle).mul(out)).add(flap), g0.z.sub(abs(sin(angle)).mul(w).mul(.05)));
        const shut = vec3(side.mul(w.mul(.012).add(.046)), g0.y.mul(.4).sub(w.mul(.055)).add(.012), g0.z.mul(.45).sub(w.mul(.26)).add(.03));
        const bow = smoothstep(.12, .2, g0.z).mul(fold).mul(.62), hy = g0.y.sub(.04), hz = g0.z.sub(.15), nod = mix(g0, vec3(g0.x, hy.mul(cos(bow)).sub(hz.mul(sin(bow))).add(.04), hy.mul(sin(bow)).add(hz.mul(cos(bow))).add(.15)), smoothstep(.12, .2, g0.z)).add(vec3(0, flap, 0));
        const p = select(leg, mix(vec3(g0.x, g0.y.mul(.25).sub(.03), g0.y.add(.03).mul(1.1).sub(.06)), g0, fold), select(flat0, mix(spread, shut, fold), nod)).toVar();
        const cp = cos(pitch), sp = sin(pitch), cr = cos(bank), sr = sin(bank), cy = cos(yaw), sy = sin(yaw);
        const turn = (v, stand) => { const r = vec3(v.x.mul(cr).sub(v.y.mul(sr)), v.x.mul(sr).add(v.y.mul(cr)), v.z), t = vec3(r.x, r.y.mul(cp).sub(r.z.mul(sp)), r.y.mul(sp).add(r.z.mul(cp))), h = stand ? select(leg, mix(t, r, fold), t) : t; return vec3(h.x.mul(cy).add(h.z.mul(sy)), h.y, h.z.mul(cy).sub(h.x.mul(sy))); };
        vN.assign(vec4(turn(attribute('normal', 'vec3'), false), wing.y)); vAway.assign(vec2(away, smoothstep(12, 60, at.y)));
        return turn(p, true).mul(grow.max(0)).add(at);
      })();
      // Bone: the sky lies on it, the sun edges it red and comes through the rags; high up the haze takes less of them.
      const n = normalize(vN.xyz), sunny = n.dot(toSun), skin = mix(vec3(.72, .67, .57), vec3(.3, .25, .2), vN.w);
      const shade = skin.mul(SKYLIT.mul(n.y.mul(.3).add(.5)).add(SUNLIT.mul(max(sunny, 0).mul(.6).add(abs(sunny).mul(vN.w).mul(.3)))));
      m.colorNode = mix(fogColor, shade.mul(mix(float(1), float(.42), vAway.y)), seen(vAway.x, varying(mix(float(.7), THIN, vAway.y), 'vGullThin')));
      birds = d; d.mesh = draw('birds', g, m, 1);
    }
    const step0 = t => fall(0, .02, t);
    // Who is where. gyres: slots of birds round a middle; flocks: on the ground or on something with a top to stand on.
    const F64 = n => new Float64Array(n), F32 = n => new Float32Array(n);
    const bx = F64(MAX.flocks * FLOCK), bz = F64(MAX.flocks * FLOCK), by = F32(MAX.flocks * FLOCK), sits = new Uint8Array(MAX.flocks * FLOCK), flockAt = F64(MAX.flocks * 2), flockIs = new Uint8Array(MAX.flocks), flockT = F32(MAX.flocks);   // flockIs: 0 nowhere, 1 down, 2 up
    const SEATS = 160, seatX = F64(SEATS), seatY = F64(SEATS), seatZ = F64(SEATS), tops = new Map(); let seats = 0, left = false, riverT = -1;
    // How high a part stands over its own middle, from its middle level of detail (its size is only its box); 0: nothing to
    // stand on there. Read once, while the level loads.
    function topOf(part) {
      let top = tops.get(part); if (top !== undefined) return top; top = 0;
      const bt = plain && plain.batches && plain.batches.get(part), lod = bt && (bt.lods[1] || bt.lods[0]); if (!lod || !lod.meshes) return 0;
      for (const { geometry } of lod.meshes) {
        const p = geometry.attributes.position, ix = geometry.index; if (!ix) continue;
        for (let i = 0; i < ix.count; i += 3) {
          const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), ax = p.getX(a), az = p.getZ(a), qx = p.getX(b), qz = p.getZ(b), rx = p.getX(c), rz = p.getZ(c), k = (qx - ax) * (rz - az) - (rx - ax) * (qz - az);
          if (Math.abs(k) < 1e-9) continue; const u = (qx * rz - rx * qz) / k, v = (rx * az - ax * rz) / k, w = 1 - u - v; if (u >= 0 && v >= 0 && w >= 0) top = Math.max(top, p.getY(a) * u + p.getY(b) * v + p.getY(c) * w);
        }
      }
      if (top < part.size[1] * .8) top = 0;            // (a hollow thing, a ring, a bowl)
      tops.set(part, top); return top;
    }
    const perch = p => p.size[1] > .9 && p.size[1] < 9 && p.solids.length > 0 && p.size[0] < 4;
    function scoutSeats(active, ex, ez) {
      seats = 0;
      for (const b of active) {
        const mx = b.x0 + 64 - ex, mz = b.z0 + 64 - ez; if (mx * mx + mz * mz > 190 * 190) continue;
        for (const it of b.items) {
          const h = tops.get(it.part); if (!h) continue; const v = it.data, stride = 8 * (1 + (it.n >> 3));
          for (let i = 0; i < v.length && seats < SEATS; i += stride) if (Math.abs(v[i + 5]) + Math.abs(v[i + 6]) < .06) { seatX[seats] = b.x0 + v[i]; seatY[seats] = v[i + 1] + h * v[i + 3]; seatZ[seats++] = b.z0 + v[i + 2]; }
        }
      }
    }
    const birdAt = (f, k) => tier.gyre + f * FLOCK + k;
    function writeSeat(i, o, t0, flee) {
      const A = birds.a.array, B = birds.b.array, C = birds.c.array, s = P.hash(i, 5, 97, 3);
      A[o] = bx[i] - origin.x; A[o + 1] = by[i]; A[o + 2] = bz[i] - origin.z; A[o + 3] = 1.05 + s * .3; B[o] = 11 + s * 17; B[o + 1] = flee; B[o + 2] = (i / FLOCK | 0) % 2 ? 1 : -1; B[o + 3] = s; C[o] = SEAT; C[o + 1] = t0; C[o + 2] = 26 + s * 22;
    }
    // Is all there that world.blocks looks at from here? (Asked of a block that is not made yet, it would make it, in this frame.)
    const made = (x, z) => { for (let i = 0; i < 4; i++) if (!world.has(Math.floor((x + (i & 1 ? 17 : -17)) / 128), Math.floor((z + (i & 2 ? 17 : -17)) / 128))) return false; return true; };
    // A flock somewhere new, 26 to 120 metres from the eye: scattered on open ground, some on what stands round it.
    function settle(f, ex, ez, near) {
      let x = 0, z = 0, found = false;
      for (let k = 0; k < 10 && !found; k++) { const a = rnd() * FULL, d = R(near, 120); x = ex + Math.cos(a) * d; z = ez + Math.sin(a) * d; found = made(x, z) && P.edgeDepth(x, z) > 20 && !world.blocks(x, .6, z); }
      if (!found) { flockT[f] = 1; return; }
      flockIs[f] = 1; flockAt[f * 2] = x; flockAt[f * 2 + 1] = z; const many = 6 + (rnd() * (FLOCK - 5) | 0); let from = rnd() * seats | 0;
      for (let k = 0; k < FLOCK; k++) {
        const i = f * FLOCK + k, o = birdAt(f, k) * 4; sits[i] = 0; birds.a.array[o + 3] = 0; if (k >= many) continue;
        let ok = false;
        if (k % 3 === 0) for (let q = 0; q < seats && !ok; q++) { const s = (from + q) % seats; if ((seatX[s] - x) ** 2 + (seatZ[s] - z) ** 2 < 24 * 24) { bx[i] = seatX[s]; by[i] = seatY[s]; bz[i] = seatZ[s]; from = s + 1; ok = true; for (let j = f * FLOCK; j < i; j++) if (sits[j] && bx[j] === bx[i] && bz[j] === bz[i]) ok = false; } }
        for (let q = 0; q < 4 && !ok; q++) { const a = rnd() * FULL, d = Math.sqrt(rnd()) * 7; bx[i] = x + Math.cos(a) * d; by[i] = .01; bz[i] = z + Math.sin(a) * d; ok = made(bx[i], bz[i]) && !world.blocks(bx[i], .3, bz[i]); }
        if (!ok) continue; sits[i] = 1; writeSeat(i, o, 1e9, 0);
      }
      pushAll(birds, birdAt(f, 0), FLOCK);
    }
    function rouse(i, wait, x, z) {
      if (!sits[i]) return; sits[i] = 0; const f = i / FLOCK | 0; writeSeat(i, birdAt(f, i % FLOCK) * 4, clockV.x + wait, Math.atan2(bz[i] - z, bx[i] - x) + R(-.5, .5)); flockIs[f] = 2; flockT[f] = 50; pushAll(birds, birdAt(f, i % FLOCK), 1);
    }
    // A shot, an engine, a fall: every bird within r metres is off, the nearest first.
    function startle(x, z, r = 60) {
      if (!loaded || !world || left) return; let up = 0;
      for (let i = 0; i < tier.flocks * FLOCK; i++) { if (!sits[i]) continue; const d = Math.hypot(bx[i] - x, bz[i] - z); if (d > r) continue; if (!up++) tell('crows', bx[i], 1, bz[i]); rouse(i, d / 330 + rnd() * .4, x, z); }
    }
    function flocks(dt, ex, ez) {
      if (left) return;
      for (let f = 0; f < tier.flocks; f++) {
        if (flockIs[f] !== 1) { flockT[f] -= dt; if (flockT[f] <= 0) settle(f, ex, ez, flockIs[f] ? 70 : 28); continue; }
        const x = flockAt[f * 2] - ex, z = flockAt[f * 2 + 1] - ez, d2 = x * x + z * z; if (d2 > 170 * 170) { flockIs[f] = 2; flockT[f] = 0; continue; }
        if (d2 < 30 * 30) for (let k = 0; k < FLOCK; k++) { const i = f * FLOCK + k; if (sits[i] && (bx[i] - ex) ** 2 + (bz[i] - ez) ** 2 < 140) { startle(ex, ez, 34); break; } }
      }
    }
    // The gyres: half of them under the lip of the wave where it is nearest, half high over the land round the eye.
    // In the core they keep to the lens, and to the towers.
    let gyresAt = -1; const OVER = [[0, 0, 58, 26], [P.PLACES.bell.x + 30, P.PLACES.bell.z - 40, 52, 22], [P.PLACES.hours.x, P.PLACES.hours.z, 60, 24]];
    function gyres(ex, ez) {
      if (left) return;
      const core = Math.hypot(ex, ez) < 560, cell = Math.floor(ex / 320) * 4096 + Math.floor(ez / 320), key = (cell * 64 + (footNear >= 0 ? footNear >> 3 : 0)) * 2 + (core ? 1 : 0); if (key === gyresAt) return; gyresAt = key;
      const A = birds.a.array, B = birds.b.array, C = birds.c.array, many = tier.gyre, rings = quality === 'low' ? 2 : 5, cx = (Math.floor(ex / 320) + .5) * 320, cz = (Math.floor(ez / 320) + .5) * 320;
      for (let i = 0; i < many; i++) {
        const o = i * 4, k = i % rings, s = P.hash(i, 3, 91, 3), t = P.hash(i, 7, 93, 3), sea = k % 2 === 0 && footNear >= 0; let x, z, y, r, scale;
        if (sea) { const j = (footNear + (k - 2) * 9 + FEET) % FEET; x = footX[j] + footIX[j] * 95; z = footZ[j] + footIZ[j] * 95; y = lipY[j] * (.55 + k * .06); r = 38 + s * 44; scale = 1.3 + t * .5; }
        else if (core) { const c = OVER[k >> 1]; x = c[0]; z = c[1]; y = c[2]; r = c[3] + s * 16; scale = 1.2 + t * .5; }
        else { const h = P.hash(Math.floor(ex / 320), Math.floor(ez / 320), 95 + k, 3); x = cx + Math.cos(h * 40 + k * 2) * 130; z = cz + Math.sin(h * 40 + k * 2) * 130; y = 48 + k * 9; r = 20 + s * 30; scale = 1.2 + t * .5; }
        const way = k % 3 ? 1 : -1; A[o] = x - origin.x; A[o + 1] = y + (t - .5) * 22; A[o + 2] = z - origin.z; A[o + 3] = scale; B[o] = r; B[o + 1] = i * 2.39996; B[o + 2] = way * 8.5 / r * (.85 + s * .3); B[o + 3] = s; C[o] = GYRE; C[o + 1] = 0; C[o + 2] = 0;
      }
      pushAll(birds, 0, many);
    }
    // Dawn: once, all together.
    function leave(ex, ez) {
      left = true; riverT = 0; const n = P.edgeNormal(ex, ez), far = P.sea(ex, ez), core = Math.hypot(ex, ez) < 900 || far > 1500; riverV.set(ex - origin.x, ez - origin.z, core ? Math.PI : Math.atan2(-n.x, -n.z), clockV.x); tell('river', ex, 30, ez);
      const A = birds.a.array, B = birds.b.array, C = birds.c.array; for (let i = 0; i < tier.river; i++) { const o = i * 4; A[o] = (i / tier.river + rnd() * .06) * 15; A[o + 1] = (rnd() + rnd() + rnd() - 1.5) * 15; A[o + 2] = (rnd() + rnd() - 1) * 9; A[o + 3] = R(1.4, 2.3); B[o] = B[o + 1] = B[o + 2] = 0; B[o + 3] = rnd(); C[o] = RIVER; C[o + 1] = C[o + 2] = 0; }
      count(birds, tier.river); pushAll(birds, 0, tier.river);
    }
    function arrangeBirds() { gyresAt = -1; left = false; riverT = -1; flockIs.fill(0); sits.fill(0); for (let f = 0; f < MAX.flocks; f++) flockT[f] = .4 + f * 1.3; const n = tier.gyre + tier.flocks * FLOCK; for (let i = 0; i < n; i++) birds.a.array[i * 4 + 3] = 0; count(birds, n); pushAll(birds, 0, n); }

    /* ---------- crust ---------- */
    // What breaks when something comes up from under it. iA: x, y, z, size; iB: which way it leans, how far, seed, the second
    // it broke; iC: 0 a plate that heaves up and lies there, 1 a lump of salt that flies, 2 one of stone, 3 the wet dark under it all; then its throw out and up, seconds it stays.
    let crust = null, plateAt = 0;
    function makeCrust() {
      const g = shardGeometry(THREE), d = trio(g, MAX.plates), m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .92 });
      m.setupPositionView = () => highp.mul(positionLocal).xyz;
      m.positionNode = Fn(() => {
        const age = T.sub(iB.w), lump = iC.x.greaterThan(.5).and(iC.x.lessThan(2.5)), stay = iC.w, gone = fall(stay.sub(1.6), stay, age), dir = vec2(cos(iB.x), sin(iB.x));
        const rise = age.div(.34).clamp(0, 1), kick = sin(rise.mul(1.5708)).mul(iB.y).add(sin(age.max(0).mul(21)).mul(exp(age.max(0).mul(-6))).mul(.09)), land = iC.z.div(4.9), t = age.clamp(0, land), spin = t.mul(iB.z.mul(9).add(3));
        const p0 = positionGeometry.mul(vec3(iA.w, select(lump, iA.w.mul(3.2), select(iC.x.greaterThan(2.5), float(.1), iA.w.mul(.9))), iA.w)), n0 = normalLocal;
        const yaw = iB.z.mul(40), cy = cos(yaw), sy = sin(yaw), about = (v, c, s) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
        // a plate hinges about its outer edge and is shoved out; a lump turns over as it flies
        const tilt = select(lump, spin.add(iB.z.mul(6)), kick.negate()), ct = cos(tilt), st = sin(tilt), lean = v => { const o = v.xz.dot(dir), w = vec3(v.x.sub(dir.x.mul(o)), 0, v.z.sub(dir.y.mul(o))), a = o.mul(ct).sub(v.y.mul(st)), b = o.mul(st).add(v.y.mul(ct)); return vec3(w.x.add(dir.x.mul(a)), b, w.z.add(dir.y.mul(a))); };
        const p1 = about(p0, cy, sy), edge = vec3(dir.x, 0, dir.y).mul(iA.w.mul(.42)), hinged = select(lump, lean(p1), lean(p1.sub(edge)).add(edge)), out = select(lump, iC.y.mul(t), iC.y.mul(rise)), high = select(lump, iC.z.mul(t).sub(t.mul(t).mul(4.9)).add(iA.w.mul(.12)), rise.mul(.05));
        normalLocal.assign(lean(about(n0, cy, sy)));
        return hinged.mul(smoothstep(0, .02, age).mul(gone)).add(iA.xyz).add(vec3(dir.x.mul(out), high.sub(float(1).sub(gone).mul(.12)), dir.y.mul(out)));
      })();
      const at = varying(positionGeometry, 'vShard'), top = varying(attribute('top', 'float'), 'vShardTop'), what = flat(vec2(iC.x, iB.z), 'vShardKind'), stone = what.x.greaterThan(1.5), hole = what.x.greaterThan(2.5);
      const grain = texture(field, at.xz.mul(.55).add(what.y.mul(9))), pits = texture(field, at.xz.mul(1.7).add(at.y).add(what.y.mul(5)));
      const salt = mix(vec3(.5, .42, .36), vec3(.8, .77, .71), smoothstep(.1, .9, top)).mul(grain.a.mul(.5).add(pits.g.mul(.35)).add(.45)), marble = vec3(.62, .57, .48).mul(grain.r.mul(.5).add(pits.b.mul(.3)).add(.5));
      m.colorNode = select(hole, mix(vec3(.02, .015, .013), vec3(.34, .31, .28), smoothstep(.55, .9, length(at.xz).mul(1.7).add(grain.r.sub(.5).mul(.7)))), select(stone, marble, salt)); m.roughnessNode = float(.94);
      crust = d; d.mesh = draw('crust', g, m, 0); d.mesh.receiveShadow = true; arrangeCrust();
    }
    function arrangeCrust() { const B = crust.b.array; for (let i = 0; i < MAX.plates; i++) B[i * 4 + 3] = -1e3; plateAt = 0; crustUntil = 0; count(crust, tier.plates); push(crust.b, 0, tier.plates); }
    let crustUntil = 0;

    /* ---------- the sea's foot ---------- */
    // Its line walked once, when a world is taken up: a point every 32 m, the way in, how high the lip hangs over it.
    const STEP = 32, FEET = Math.floor(P.SEA.length / STEP), footX = F64(FEET), footZ = F64(FEET), footIX = F32(FEET), footIZ = F32(FEET), lipY = F32(FEET), lipIn = F32(FEET); let footNear = -1, shore = -1;
    function walk() {
      for (let i = 0; i < FEET; i++) { const q = P.seaAt(i * STEP), l = lipAt(i * STEP); footX[i] = q.x; footZ[i] = q.z; footIX[i] = q.inX; footIZ[i] = q.inZ; lipY[i] = l.y; lipIn[i] = l.inward; }
    }
    // Mist and spray along the nearest stretch of it, laid anew when another stretch is the nearest.
    function coast(ex, ez) {
      let best = 1e12; for (let i = 0; i < FEET; i++) { const x = footX[i] - ex, z = footZ[i] - ez, d = x * x + z * z; if (d < best) { best = d; footNear = i; } }
      if (footNear === shore) return; shore = footNear;
      const A = veils.a.array, B = veils.b.array, C = veils.c.array, near = best < 1100 * 1100;
      for (let k = 0; k < tier.foot; k++) {           // (to either side in turn; always the same bank at the same place)
        const o = (footFrom + k) * 4; if (!near) { A[o] = A[o + 1] = 1e6; continue; }
        const j = (footNear + (k & 1 ? -(k + 1 >> 1) : k >> 1) * (tier.foot < 40 ? 2 : 1) + FEET) % FEET, h = P.hash(j, 1, 81, 3), g = P.hash(j, 2, 83, 3), w = P.hash(j, 4, 85, 3);
        A[o] = footX[j] - origin.x; A[o + 1] = footZ[j] - origin.z; A[o + 2] = (52 + h * 42) * (tier.foot < 40 ? 1.5 : 1); A[o + 3] = 6 + g * 11; B[o] = h; B[o + 1] = footIX[j]; B[o + 2] = footIZ[j]; B[o + 3] = w;
      }
      for (let k = 0; k < tier.spray; k++) {
        const o = (sprayFrom + k) * 4; if (!near) { A[o] = A[o + 2] = 1e6; continue; }
        const j = (footNear + (k & 1 ? -(k + 1 >> 1) : k >> 1) * 2 + FEET) % FEET, h = P.hash(j, 1, 87, 3), g = P.hash(j, 2, 89, 3), aside = (h - .5) * 60;
        A[o] = footX[j] + footIX[j] * lipIn[j] - footIZ[j] * aside - origin.x; A[o + 1] = lipY[j] - 3; A[o + 2] = footZ[j] + footIZ[j] * lipIn[j] + footIX[j] * aside - origin.z; A[o + 3] = 5 + g * 8; B[o] = h; B[o + 1] = footIX[j]; B[o + 2] = footIZ[j]; C[o + 1] = g; C[o + 2] = 9 + h * 12;
      }
      push(veils.a, footFrom, tier.foot + tier.spray); push(veils.b, footFrom, tier.foot + tier.spray); push(veils.c, sprayFrom, tier.spray);
    }

    /* ---------- lists, read again when the survivor has moved ---------- */
    const origin = { x: 1e9, z: 1e9 }, last = { x: 1e9, z: 1e9, blocks: -1, changes: -1, t: 0 }, share = {};
    for (const [, , land] of P.REGIONS || []) share[land] = 0;
    const stats = { draws: 0, triangles: 0, lamps: 0, birds: 0, beams: 0, refreshes: 0, refreshMs: 0, worstRefresh: 0 };
    const loot = [], gone = new Set(), none = [], keyOf = (x, z) => Math.round(x * 2) * 65536 + Math.round(z * 2), nearD = F32(MAX.lamps), burnX = F64(48), burnZ = F64(48), burnK = F32(48); let burning = 0;
    function glow(kind, x, y, z, size, c0, c1, c2, seed, a, b, c) {
      if (steady >= GLOW) return; const o = steady++ * 4, A = glows.a.array, B = glows.b.array, C = glows.c.array;
      A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = size; B[o] = c0; B[o + 1] = c1; B[o + 2] = c2; B[o + 3] = seed; C[o] = kind; C[o + 1] = a; C[o + 2] = b; C[o + 3] = c;
    }
    const colorOf = P.lampColor || (() => [1, .52, .16]);
    // Every lamp that burns, or did until a moment ago; the blocks come nearest first.
    function lightLamps(active, ex, ez) {
      const t = clockV.x; let n = 0; nearD.fill(1e9); burning = 0; for (const v of lampV) v.w = 0;
      for (const b of active) for (const l of b.lamps) {
        const on = world.strength(l), d = Math.hypot(l.x - ex, l.z - ez);
        if (l.shown === undefined) { l.shown = l.before = on; l.since = -1e3; } else if (l.shown !== on) { l.before = l.shown; l.shown = on; l.since = t + Math.min(1.6, d / 160) * P.hash(Math.round(l.x * 10), Math.round(l.z * 10), 53, 3); }
        if (d > 470 || on <= 0 && t - l.since > 3 || n >= tier.sparks) continue; n++;
        const c = colorOf(l.color), size = l.size || 1; glow(LAMP, l.x - origin.x, l.y, l.z - origin.z, Math.min(2, size), c[0], c[1], c[2], P.hash(Math.round(l.x * 10), Math.round(l.z * 10), 51, 3), on, l.before, l.since);
        if (on > 0 && d < 90) {
          if (burning < 48) { burnX[burning] = l.x; burnZ[burning] = l.z; burnK[burning++] = on; }
          if (d < nearD[tier.lamps - 1]) { let k = tier.lamps - 1; while (k > 0 && nearD[k - 1] > d) { nearD[k] = nearD[k - 1]; lampV[k].copy(lampV[k - 1]); lampC[k].copy(lampC[k - 1]); k--; } nearD[k] = d; lampV[k].set(l.x - origin.x, l.y, l.z - origin.z, on); lampC[k].set(c[0], c[1], c[2], 0); }
        }
      }
      stats.lamps = n;
    }
    // Read in slices, one a frame, so that no frame pays for all of it (`whole`: at once, on arriving somewhere).
    let slice = 0, asked = false, fresh = true;
    function refresh(ex, ez, whole) {
      const t0 = performance.now(), active = plain && plain.active && plain.active.length ? plain.active : none;
      if (whole) slice = 0;
      do {
        if (slice === 0) {
          asked = false; last.x = ex; last.z = ez; last.blocks = active.length; last.changes = world.changes; last.t = clockV.x; steady = fireFrom + tier.fire; loot.length = 0;
          for (const b of active) for (const v of b.loot) {
            const d = Math.hypot(v.x - ex, v.z - ez); if (d > 110 || loot.length >= tier.loot || gone.has(keyOf(v.x, v.z))) continue;
            const s = P.hash(Math.round(v.x * 10), Math.round(v.z * 10), 87, 3); loot.push(v);
            glow(THREAD, v.x - origin.x, 1.5, v.z - origin.z, .8, .62, .42, .17, s, 0, 0, 0); glow(GLINT, v.x - origin.x, .75, v.z - origin.z, .8, 1.5, 1, .42, s, 0, 0, 0);
          }
          lightLamps(active, ex, ez);
          const from = fireFrom + tier.fire; count(glows, steady); pushAll(glows, from, steady - from); fresh = !!plain && active === none;
        } else if (slice === 1) { P.landAt(ex, ez, share); tideV.x = P.sea(ex, ez); const n = P.edgeNormal(ex, ez); tideV.y = n.x; tideV.z = n.z; }
        else if (slice === 2) coast(ex, ez);
        else { gyres(ex, ez); scoutSeats(active, ex, ez); }
        slice = (slice + 1) % 4;
      } while (whole && slice);
      const ms = performance.now() - t0; stats.refreshes++; stats.refreshMs = ms; if (!whole) stats.worstRefresh = Math.max(stats.worstRefresh, ms);
    }

    /* ---------- what the game asks for ---------- */
    let dirtyBits = false, dirtyPuffs = false, dirtyRings = false, dirtyCrust = false;
    function puff(x, y, z, vx, vy, vz, size, what, lasts) {
      const o = (puffFrom + puffAt) * 4, A = veils.a.array, B = veils.b.array, C = veils.c.array; puffAt = (puffAt + 1) % tier.puffs;
      A[o] = x - origin.x; A[o + 1] = y; A[o + 2] = z - origin.z; A[o + 3] = size; B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; B[o + 3] = clockV.x; C[o + 1] = what; C[o + 2] = lasts; dirtyPuffs = true;
    }
    function bit(kind, what, x, y, z, size, vx, vy, vz, wait) {
      const o = (bitsFrom + bitAt) * 4, A = motes.a.array, B = motes.b.array, C = motes.c.array; bitAt = (bitAt + 1) % tier.bits;
      A[o] = x - origin.x; A[o + 1] = y; A[o + 2] = z - origin.z; A[o + 3] = size; B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; B[o + 3] = clockV.x + wait; C[o] = kind; C[o + 1] = what; dirtyBits = true;
    }
    function plate(kind, x, z, size, lean, tilt, out, up, stay, wait) {
      const o = plateAt * 4, A = crust.a.array, B = crust.b.array, C = crust.c.array; plateAt = (plateAt + 1) % tier.plates;
      A[o] = x - origin.x; A[o + 1] = .02; A[o + 2] = z - origin.z; A[o + 3] = size; B[o] = lean; B[o + 1] = tilt; B[o + 2] = rnd(); B[o + 3] = clockV.x + wait; C[o] = kind; C[o + 1] = out; C[o + 2] = up; C[o + 3] = stay; crustUntil = Math.max(crustUntil, clockV.x + wait + stay + .1); dirtyCrust = true;
    }
    // 'salt': the crust heaves up in plates round a hole, lumps fly, white dust rolls away. 'stone': a slab `size` metres wide
    // grinds up: chips along its foot, dust that hangs. 'gold': leaf by the handful. size: 1 a man, 3 a giant.
    function burst(x, z, size = 1, kind = 'salt') {
      if (!loaded || !world) return;
      const big = Math.sqrt(size), part = tier.chips / 18, stone = kind === 'stone', gold = kind === 'gold'; tell(kind, x, 0, z);
      if (gold) {
        for (let k = 0, n = Math.min(tier.bits, Math.round(34 * part * big)); k < n; k++) { const a = rnd() * FULL, r = R(0, .8) * size; bit(LEAF, 3, x + Math.cos(a) * r, .3 + rnd(), z + Math.sin(a) * r, R(.012, .034), Math.cos(a) * R(.5, 3) * big, R(2.5, 8) * big, Math.sin(a) * R(.5, 3) * big, rnd() * .5); }
        for (let k = 0, n = Math.round(4 * part) + 1; k < n; k++) puff(x + R(-.4, .4) * size, .6, z + R(-.4, .4) * size, R(-.8, .8), R(1.5, 3), R(-.8, .8), R(1, 1.7) * size, 3, R(2, 3.2)); return;
      }
      if (stone) {
        for (let k = 0, n = Math.round(tier.chips * Math.min(2, big)); k < n; k++) { const w = R(-.5, .5) * size, s = rnd() < .5 ? 1 : -1; if (k % 3) bit(CHIP, 1, x + w, .05, z + s * .5, R(.012, .05), R(-.8, .8), R(.8, 3.2), s * R(.4, 1.9), rnd() * 1.6); else plate(2, x + w, z + s * .5, R(.05, .16), s * 1.57 + R(-.6, .6), 0, R(.5, 1.8), R(1, 3), R(9, 14), rnd() * 1.4); }
        for (let k = 0, n = Math.min(tier.puffs >> 1, Math.round((3 + size) * 1.6 * part)); k < n; k++) puff(x + (k / Math.max(1, n - 1) - .5) * size, .35, z + R(-.6, .6), R(-.5, .5), R(.3, 1.1), R(-1.3, 1.3), R(.9, 1.7), 1, R(3, 5)); return;
      }
      const plates = Math.min(tier.plates >> 2, Math.round((quality === 'low' ? 5 : 7) * Math.min(1.7, big)));
      plate(3, x, z, 1.75 * size, 0, 0, 0, 0, 20, 0);
      for (let k = 0; k < plates; k++) { const a = (k + R(-.3, .3)) / plates * FULL, r = R(.55, .74) * size; plate(0, x + Math.cos(a) * r, z + Math.sin(a) * r, R(.42, .82) * size, a, R(.3, 1.15), R(.05, .3) * big, 0, R(13, 19), rnd() * .09); }
      for (let k = 0; k < plates; k++) { const a = rnd() * FULL, r = R(.85, 1.35) * size; plate(0, x + Math.cos(a) * r, z + Math.sin(a) * r, R(.14, .36) * size, a, R(.08, .5), R(.05, .45) * big, 0, R(11, 17), R(.04, .2)); }
      for (let k = 0, n = Math.round(6 * part * big); k < n; k++) { const a = rnd() * FULL; plate(1, x + Math.cos(a) * .3 * size, z + Math.sin(a) * .3 * size, R(.07, .2) * big, a, 0, R(.8, 2.6) * big, R(2.2, 5) * big, R(8, 14), rnd() * .12); }
      for (let k = 0, n = Math.min(tier.bits, Math.round(tier.chips * Math.min(3, big))); k < n; k++) { const a = rnd() * FULL, r = R(.1, .6) * size, out = R(.5, 3) * big; bit(CHIP, 0, x + Math.cos(a) * r, .03, z + Math.sin(a) * r, R(.014, .055) * big, Math.cos(a) * out, R(1.8, 5.6) * big, Math.sin(a) * out, rnd() * .2); }
      for (let k = 0, n = Math.min(tier.puffs, quality === 'low' ? 3 : 7); k < n; k++) { const a = k / n * FULL + rnd(); puff(x + Math.cos(a) * .4 * size, .3 * big, z + Math.sin(a) * .4 * size, Math.cos(a) * R(1, 2.6) * big, R(.6, 2.4) * big, Math.sin(a) * R(1, 2.6) * big, R(.55, 1) * size, 0, R(1.8, 3)); }
    }
    // A step in brine: a crown of drops, a ring that runs out. size: 1 a step, 2 a fall or a wheel.
    function splash(x, z, size = 1) {
      if (!loaded || !world) return;
      for (let k = 0, n = Math.min(tier.bits, Math.round((quality === 'low' ? 5 : 10) * size)); k < n; k++) { const a = rnd() * FULL, out = R(.5, 1.5) * size; bit(DROP, 0, x + Math.cos(a) * .12 * size, .03, z + Math.sin(a) * .12 * size, R(.007, .018), Math.cos(a) * out, R(1, 2.6) * Math.sqrt(size), Math.sin(a) * out, rnd() * .05); }
      if (size >= 1.5) puff(x, .3, z, 0, .8, 0, .7 * size, 2, 1.1);
      const o = ringAt * 4, a = glows.a.array, b = glows.b.array, l = scene.fog.color; ringAt = (ringAt + 1) % RINGS;
      a[o] = x - origin.x; a[o + 1] = .05; a[o + 2] = z - origin.z; a[o + 3] = 1.5 * size; b[o] = l.r * .4 + sunV.x * .06 + .003; b[o + 1] = l.g * .4 + sunV.y * .06 + .004; b[o + 2] = l.b * .4 + sunV.z * .06 + .004; glows.c.array[o + 1] = clockV.x; dirtyRings = true;
    }
    function still() {
      if (!loaded) return; const over = (d, from, n) => { const b = d.b.array; for (let i = from; i < from + n; i++) b[i * 4 + 3] = -1e3; push(d.b, from, n); };
      over(veils, puffFrom, tier.puffs); over(motes, bitsFrom, tier.bits); over(crust, 0, tier.plates); crustUntil = 0; for (let i = 0; i < RINGS; i++) glows.c.array[i * 4 + 1] = -1e3; push(glows.c, 0, RINGS); first = true;
    }
    function collected(x, z) {
      let best = 16, found = null; for (const v of loot) { const d = (v.x - x) ** 2 + (v.z - z) ** 2; if (d < best) { best = d; found = v; } }
      if (found) { gone.add(keyOf(found.x, found.z)); asked = true; bit(LEAF, 3, found.x, .8, found.z, .02, .2, 1.2, .1, 0); } else gone.add(keyOf(x, z));
    }
    function heaps(x, z, range, out) { out.length = 0; for (let i = 0; i < burning; i++) if ((burnX[i] - x) ** 2 + (burnZ[i] - z) ** 2 < range * range) out.push(burnX[i], burnZ[i], burnK[i]); return out; }

    /* ---------- every frame ---------- */
    async function load() {
      if (loading) return loading;
      return loading = (async () => {
        makeVeils(); makeGlows(); makeBeams(); makeMotes(); makeBirds(); makeCrust(); arrangeBirds(); loaded = true; seat();
        if (!plain || !plain.load) return;
        await Promise.resolve(plain.load()).catch(() => {});
        let t = performance.now(); for (const p of P.PARTS.values()) if (perch(p)) { topOf(p); if (performance.now() - t > 6) { await new Promise(ok => setTimeout(ok, 0)); t = performance.now(); } }
      })();
    }
    function seat() { for (const m of meshes) { m.position.set(origin.x < 1e8 ? origin.x : 0, 0, origin.z < 1e8 ? origin.z : 0); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; } }
    // What was thrown or stands somewhere keeps its place in the world when the local origin steps.
    function shift(dx, dz) {
      const slide = (a, from, n, z) => { for (let i = from; i < from + n; i++) { a.array[i * 4] -= dx; a.array[i * 4 + z] -= dz; } push(a, from, n); };
      slide(motes.a, bitsFrom, tier.bits, 2); slide(veils.a, puffFrom, tier.puffs, 2); slide(glows.a, 0, RINGS, 2); slide(crust.a, 0, tier.plates, 2);
      if (!left) slide(birds.a, 0, birds.n, 2); riverV.x -= dx; riverV.y -= dz; shore = -1; gyresAt = -1; moved0 = true;
    }
    const wrap = (v, by) => v - Math.floor(v / by) * by, show = (d, on) => { d.mesh.visible = on && d.n > 0 || !d.mesh.userData.drawn; };
    // How the hour stands: the story's stage, or what `night` says. Everything below glides toward it.
    let told = null, now = 0; const REACH = [52, 190, 640, 900, 0], BLOW = [.5, .68, .8, .5, .2], wind = { x: 0, z: 5, gust: .5 };
    const FALLBACK = { hemi: { sky: [.62, .58, .52], ground: [.5, .4, .32], intensity: 2.6 }, sun: { color: [1, .4, .18], intensity: 5 } };
    // (a recipe is a new object each time it is asked for: four times a second is often enough)
    let hourAt = -1, hourT = -1;
    function hour(night) {
      if (clockV.x - hourT < .25 && Math.abs(night - hourAt) < .01) return;
      hourAt = night; hourT = clockV.x; const r = env.sky && env.sky.recipe ? env.sky.recipe(night) : P.skyRecipe ? P.skyRecipe(night) : FALLBACK, h = r.hemi, s = r.sun, a = h.intensity / Math.PI, b = s.intensity / Math.PI;
      skyV.set((h.sky[0] * .7 + h.ground[0] * .3) * a, (h.sky[1] * .7 + h.ground[1] * .3) * a, (h.sky[2] * .7 + h.ground[2] * .3) * a); sunV.set(s.color[0] * b, s.color[1] * b, s.color[2] * b);
    }
    function update(eye, dt, night) {
      if (!world || !loaded) return;
      dt = Math.min(dt, .1); clockV.x += dt; clockV.y = night; now = told ?? (env.sky && env.sky.dawn > .02 ? 4 : night >= .999 ? 3 : night > .67 ? 2 : night >= .34 ? 1 : 0);
      const ox = Math.round(eye.x / WINDOW) * WINDOW, oz = Math.round(eye.z / WINDOW) * WINDOW, moved = ox !== origin.x || oz !== origin.z, t = clockV.x;
      if (moved) { const dx = ox - origin.x, dz = oz - origin.z, had = origin.x < 1e8; origin.x = ox; origin.z = oz; if (had) shift(dx, dz); seat(); }
      eyeV.set(eye.x - ox, eye.y, eye.z - oz); hour(night);
      if (first || lieAt < 0) { for (let i = 0; i < lies; i++) lieClear(i); lieAt = 0; } else if (lies) { lieAt = (lieAt + 1) % lies; lieClear(lieAt); }
      // The wind comes from the wave in the north, wanders a little and blows in long breaths; what floats is carried by the sum of it.
      const k = first ? 1 : Math.min(1, dt * .4), a = Math.sin(t * .023) * .2 + Math.sin(t * .061 + 1) * .09, gust = clamp01(.5 + Math.sin(t * .21) * .22 + Math.sin(t * .083 + 2) * .2 + Math.sin(t * .57 + 4) * .1);
      airV.w += (BLOW[now] - airV.w) * k; const speed = (2.6 + gust * 3.4) * (.55 + airV.w * .75), wx = Math.sin(a), wz = now === 4 ? -Math.cos(a) : Math.cos(a);
      windV.x = now === 4 ? windV.x + (wx - windV.x) * k : wx; windV.y += (wz - windV.y) * (now === 4 ? k : 1); windV.z = gust; windV.w = speed; wind.x = windV.x * speed; wind.z = windV.y * speed; wind.gust = gust;
      driftV.x = wrap(driftV.x + wind.x * dt, 256 * 40); driftV.y = wrap(driftV.y + wind.z * dt, 256 * 40); driftV.z = wrap(driftV.z + wind.x * dt * .16, FAR); driftV.w = wrap(driftV.w + wind.z * dt * .16, FAR);
      const blocks = plain && plain.active ? plain.active.length : 0, far = (eye.x - last.x) ** 2 + (eye.z - last.z) ** 2;
      // (blocks come from the maker's thread: until the first is here there is nothing to read, and none is made for this)
      if (!fresh && far > 150 * 150) arrive();
      if (fresh) { if (blocks || moved || !plain) refresh(eye.x, eye.z, true); }
      else if (moved) refresh(eye.x, eye.z, true);   // (all of it is measured from the origin)
      else if (slice || asked || far > 64 || world.changes !== last.changes || blocks !== last.blocks && t - last.t > .5) refresh(eye.x, eye.z, false);
      const deep = now === 1 || now === 2 || now === 3 ? 1 : 0, dawn = now === 4 ? 1 : 0;
      hourV.x += (deep - hourV.x) * (first ? 1 : Math.min(1, dt * .25)); clockV.z += (dawn - clockV.z) * (first ? 1 : Math.min(1, dt * .3));
      // the mist walks in from the water at the pace of a man running, and is gone faster at dawn
      const want = REACH[now]; tideV.w = first ? want : tideV.w < want ? Math.min(want, tideV.w + dt * 6.5) : Math.max(want, tideV.w - dt * 45);
      airV.x += ((now === 3 ? .5 : .32) - airV.x) * k; airV.y += (.34 + gust * .5 + (share.salt || 0) * .25 - airV.y) * (first ? 1 : Math.min(1, dt)); airV.z += ((dawn ? 1 : Math.min(1, (share.orchard || 0) * .95 + .015)) - airV.z) * k;
      if (dawn && !left && !first) leave(eye.x, eye.z); else if (left && !dawn) arrangeBirds();
      if (riverT >= 0) riverT += dt; if (!left) flocks(dt, eye.x, eye.z);
      ringV.set(self.ring.x - ox, self.ring.z - oz, self.ring.radius, self.ring.height); shine(dt, first);
      if (dirtyBits) { dirtyBits = false; pushAll(motes, bitsFrom, tier.bits); }
      if (dirtyPuffs) { dirtyPuffs = false; pushAll(veils, puffFrom, tier.puffs); }
      if (dirtyRings) { dirtyRings = false; pushAll(glows, 0, RINGS); }
      if (dirtyCrust) { dirtyCrust = false; pushAll(crust, 0, tier.plates); }
      show(veils, true); show(glows, true); show(motes, true); show(light, lightOn); show(birds, !left || riverT < 90); show(crust, t < crustUntil); if (!fresh) first = false;
      let draws = 0, tris = 0; for (let i = 0; i < meshes.length; i++) { const m = meshes[i], g = m.geometry; if (m.visible && g.instanceCount) { draws++; tris += g.instanceCount * g.index.count / 3; } }
      stats.draws = draws; stats.triangles = tris; stats.birds = birds.mesh.visible ? birds.n : 0;
    }
    let first = true;

    // Somewhere else all at once: birds, mist and air begin anew there.
    function arrive() { fresh = first = true; shore = -1; if (loaded) arrangeBirds(); }
    function use(w) { world = w; if (!footX[0] && !footZ[0]) walk(); origin.x = origin.z = 1e9; loot.length = 0; gone.clear(); goal.fill(0); shone.fill(0); ran.fill(0); given.fill(0); beams.power = 1; beamDirty = true; told = null; last.x = last.z = 1e9; arrive(); }
    function setQuality(q) {
      if (q === quality || !TIERS[q]) return;
      quality = q; tier = TIERS[q]; asked = true;
      if (loaded) { arrangeVeils(); arrangeGlows(); arrangeMotes(); arrangeCrust(); arrangeBirds(); }
    }
    function free() { for (const m of meshes) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } field.dispose(); if (group.parent) group.parent.remove(group); meshes.length = 0; loaded = false; world = null; }
    self = { group, load, use, update, setQuality, stats, startle, burst, splash, still, collected, loot, heaps, beams, wind, free, ring: { x: 0, z: 0, radius: 0, height: 0 }, hear: null, get stage() { return told ?? now; }, set stage(v) { told = v === null || v === undefined ? null : Math.max(0, Math.min(4, v | 0)); } };
    return self;
  }
  P.life = life;
  return P;
});
