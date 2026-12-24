// The Hollow: the Standing Sea, the border of Helion. A wave 90 to 140 m high, near 300 on either hand of the gate, that stood up round the whole horizon on the
// day the sun was stopped, broke inward over the city, and never fell: glass the colour of black cherries, red where the
// low northern sun shines through its thin places, foam in it like the veins of marble, and in its depth, dim and huge,
// what it drowned.
//
// How it stays cheap: 35.6 km of it are one mesh. The graphics card places its vertices itself, from one number each (how
// many metres along the foot) and a table of the coast made at load: the foot, the way in, the height, how far it curls, its
// ridges. The columns of the mesh lie close together where the eye is and wide apart far off, and follow along in whole
// steps, so nothing swims and no level of detail pops. What JavaScript does is find the nearest point of the coast, and
// when that has moved by one step, write some eight hundred numbers. No fragment blends or discards; there is no transmission
// pass: the depth of the glass is worked out in the shader from how thick the water is where one looks.
//   ribbon   bank of salt, face, roof, lip and crest
//   claws    the breaking edge: clusters of hooked fingers of foam, near ones in full, far ones simpler
//   thorns   spray frozen into spikes on the bank
//   cleft    behind the Sun Gate the water is parted: two sheer walls that lead away north
//   spray    what falls from the lip when it is shaken; drawn only then
//
// HollowHelion.sea(env) -> { group, load(), use(world), update(eye, dt, night), setQuality(q), free(), stats,
//   state: { deep 0..1    water runs down its face
//            lean 0..1    the crest leans up to 12 m further in
//            fall 0..1    dawn: it sinks back into white mist, and at 1 it is gone
//            shiver(k)    a jolt runs along it and drops spray, k about 0..1 } }
// HollowHelion.sea(x, z) with numbers still is map.js's rule: how far inside the foot one stands.
// HollowHelion.crest(s) -> { y, inward }: where the tip of the lip hangs, s metres along the foot (for drips, spray, sounds).
// The light: from the sky's recipe(night) where there is a sky, else a stand-in of its own (DUSK).
// Depth: beyond 600 m it is drawn further back in the depth buffer than it is, behind everything else and just before the
// sky (.845 to .905 of camera.far), so that a horizon drawn as flat shapes at up to .84 of it stands in front of the wave.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ease = v => { v = clamp(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;

  const LENGTH = P.SEA.length, GAP = 7;              // the foot's whole length; half the width of the cleft at the gate
  // The table of the coast: one entry every 4 m, and coarser copies of it (each half as long) for what is far.
  const ENTRIES = 8896, STEP = LENGTH / ENTRIES, WIDE = 1112, LEVELS = 6, startOf = l => ENTRIES * 2 - (ENTRIES * 2 >> l);
  // How wide the pictures lie on it: whole numbers of them go round, so there is no seam.
  const TILE = LENGTH / 320, FINE = LENGTH / 2560, NEAR_LIFE = LENGTH / 40, DEEP_LIFE = LENGTH / 52, TALL = 140;
  const CLUSTERS = 1010, CLAW = LENGTH / CLUSTERS;   // one cluster of claws every 35 m of lip
  const TIERS = Object.freeze({
    high: Object.freeze({ columns: 800, rows: 1, claws: 16, far: 56, thorns: 12, spray: 200, full: true }),
    medium: Object.freeze({ columns: 600, rows: 1, claws: 10, far: 50, thorns: 10, spray: 130, full: true }),
    low: Object.freeze({ columns: 368, rows: 2, claws: 0, far: 29, thorns: 0, spray: 0, full: false })
  });
  // Without a sky: a low red sun in the north and bone grey shade.
  const DUSK = { hemi: { sky: [.60, .57, .58], ground: [.60, .47, .40], intensity: 2.6 }, sun: { color: [1, .36, .13], intensity: 7 }, fog: null };

  /* ---------------------------------------------------------------- its section */
  // The curve of the wave from the salt at its foot over the face, the roof and the lip to the back of the crest, in metres
  // for a wave 140 m high whose lip hangs 38 m in: [in, up] twice, curled over and standing (every stretch is something
  // between the two), then how thick the water is there for light (0 a film, 5 black), how much foam lies on it, how much it is salt,
  // and how much of the open sky it sees.
  const SECTION = [
    [3.2, -2, 3.2, -2, 6, 1, 1, .85], [-3.5, 1.9, -3.5, 2.2, 6, 1, 1, .85], [-11, 5.2, -9.5, 6, 6, .95, 1, .75], [-17, 10, -14, 12, 5.8, .72, .42, .6], [-22.5, 20, -16.6, 24, 5.4, .42, .03, .5],
    [-28, 35, -18.2, 40, 4.9, .24, 0, .45], [-32, 52, -18.8, 57, 4.3, .15, 0, .42], [-33, 70, -18, 74, 3.7, .12, 0, .40], [-30, 87, -15.6, 90, 3.0, .14, 0, .38], [-23, 102, -11.5, 104, 2.3, .17, 0, .35],
    [-12, 114.5, -5.4, 115, 1.75, .20, 0, .33], [2, 123.5, 2, 123.5, 1.4, .25, 0, .34], [16, 128, 10, 129, 1.2, .32, 0, .38], [28.5, 127.6, 18, 130.5, 1.1, .44, 0, .46], [37, 122.5, 24.5, 128, 1.0, .62, 0, .58],
    [41.5, 115.5, 28.6, 122, 1.0, .88, 0, .72], [44.6, 119, 31.6, 125, 1.5, .84, 0, .85], [44.4, 127, 31.4, 132, 2.2, .70, 0, .95], [37, 135, 24, 138, 2.0, .74, 0, 1], [20, 140, 8, 141, 1.6, .72, 0, 1], [-4, 138.6, -10, 139, 3, .6, 0, 1], [-26, 133, -28, 132, 4, .6, 0, 1]
  ];
  const LIP = 15, NOSE = 17, BANK = 2, ROWS = SECTION.length;
  // The rows phones draw: fewer on the face, the lip kept.
  const SPARSE = [0, 2, 3, 5, 7, 9, 10, 11, 12, 14, 15, 17, 19, 21];
  const bump = (y, at, wide) => Math.exp(-(((y - at) / wide) ** 2));
  function section() {                               // -> per row five times four numbers, as the shader reads them
    const at = (r, k) => SECTION[clamp(r, 0, ROWS - 1)][k], out = [];
    let arc = 0; const arcs = SECTION.map((r, i) => arc += i ? Math.hypot(r[0] - SECTION[i - 1][0], r[1] - SECTION[i - 1][1]) : 0);
    const shift = r => {                             // how much each of the four ridge fields moves this row: low, middle, high, lip
      const [, y] = SECTION[r], face = r < 3 ? 0 : 1, over = r > NOSE ? .4 : 1;
      return [r < 3 ? .12 * r : bump(y, 26, 34) * face * (r < 13 ? 1 : 0), bump(y, 74, 34) * face * (r < 14 ? 1 : .1), (r > LIP ? .8 * over : bump(y, 124, 32)) * face, r === LIP ? 1 : r === LIP - 1 || r === LIP + 1 ? .72 : r === NOSE ? .45 : r === LIP - 2 ? .22 : 0];
    };
    for (let r = 0; r < ROWS; r++) {
      const a = Math.max(0, r - 1), b = Math.min(ROWS - 1, r + 1), k = 1 / (b - a), d = [0, 1, 2, 3].map(i => (at(b, i) - at(a, i)) * k), l = Math.hypot(d[0], d[1]) || 1;
      let ni = d[1] / l, ny = -d[0] / l; if (r <= 1) { ni = .3; ny = .95; }                  // the way a ridge stands out there
      if (r >= LIP - 2 && r <= NOSE) { ni = .55; ny = -.83; }                                // (the lip grows forward and down)
      const m = shift(r), m0 = shift(a), m1 = shift(b);
      out.push([at(r, 0), at(r, 1), at(r, 2), at(r, 3)], d, [ni, ny, m[0], m[1]], [m[2], m[3], (m1[0] - m0[0]) * k, (m1[1] - m0[1]) * k], [(m1[2] - m0[2]) * k, (m1[3] - m0[3]) * k, arcs[r], SECTION[r][4]], [SECTION[r][5], SECTION[r][6], SECTION[r][7], 0]);
    }
    return out;
  }
  const PER = 6;                                     // rows of four numbers for each of the section's points

  /* ---------------------------------------------------------------- its coast */
  // Smooth noise on the ring: n waves of it all the way round, about -1..1.
  function ring(n, seed) {
    const v = new Float32Array(n); let a = Math.imul(seed, 2654435761) >>> 0; for (let i = 0; i < n; i++) { a = (Math.imul(a ^ (a >>> 15), 2246822519) + 0x9E3779B9) >>> 0; v[i] = ((a ^ (a >>> 13)) >>> 0) / 2147483648 - 1; }
    return s => { const x = (((s / LENGTH) % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, p = v[(i + n - 1) % n], q = v[i % n], r = v[(i + 1) % n], t = v[(i + 2) % n]; return (q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - t + f * (3 * (q - r) + t - p)))) * 1.1; };
  }
  // How the wave stands at s: [height, reach, curl, foam, ridges low, middle, high, how far the lip has grown].
  let waves = null;
  function stand(s, o, at0 = 0) {
    if (!waves) waves = { h1: ring(46, 1), h2: ring(150, 2), h3: ring(520, 3), r1: ring(70, 4), r2: ring(260, 5), c1: ring(58, 6), c2: ring(190, 7), f1: ring(64, 8), f2: ring(300, 9), w1: ring(120, 10), e1: ring(330, 11), e2: ring(760, 12), e3: ring(1500, 13), m1: ring(300, 14), m2: ring(700, 15), t1: ring(420, 16), t2: ring(1050, 17), t3: ring(2100, 18), l0: ring(330, 22), l1: ring(620, 19), l2: ring(1700, 20), l3: ring(3000, 21) };
    const { h1, h2, h3, r1, r2, c1, c2, f1, f2, w1, e1, e2, e3, m1, m2, t1, t2, t3, l0, l1, l2, l3 } = waves;
    // (a ridge: sharp toward the city, wide hollows between)
    const ridge = v => 1 - Math.pow(Math.min(1, Math.abs(v) * 1.35), .8) * 2;
    s = ((s % LENGTH) + LENGTH) % LENGTH; const g = Math.min(s, LENGTH - s), near = 1 - ease((g - 130) / 620), at = 1 - ease((g - GAP) / 34), rear = ease((g - 60) / 420) * (1 - ease((g - 620) / 1500)), swell = h2(s), short = h3(s), wide = r2(s);
    o[at0] = lerp(clamp(113 + 15 * h1(s) + 9 * swell + 3.4 * short, 90, 134), lerp(clamp(124 + 13 * swell + 6 * short, 108, 137), 139 + 3 * at, 1 - ease((g - 45) / 130)), near);
    // On either hand of the gate it rears up to twice that and more, and hangs over the city: two shoulders, and the sun in the
    // dip between them (from the Stair and from the altar one sees all of it).
    const tall = 1 + rear * (1.12 + .10 * swell + .05 * short); o[at0] *= tall;
    o[at0 + 1] = lerp(clamp(35 + 8 * r1(s) + 5 * wide, 25, 45), 40 + 3 * wide, near) * (1 + (tall - 1) * .95); o[at0 + 2] = lerp(clamp(.62 + .5 * c1(s) + .28 * c2(s), .08, 1), .92, near); o[at0 + 3] = clamp(.5 + .42 * f1(s) + .3 * f2(s), 0, 1);
    // the ridges lean as they climb: each height reads the same field a little further along
    const slant = w1(s) * 26, first = ridge(e1(s));
    o[at0 + 4] = 3.4 * first + 2.0 * ridge(e2(s)) + .7 * e3(s); o[at0 + 5] = 3.6 * ridge(e1(s + slant)) + 2.6 * ridge(m2(s)) + 1.6 * m1(s); o[at0 + 6] = 3.8 * ridge(e1(s + slant * 1.9)) + 3.0 * ridge(t2(s)) + 2.0 * t1(s) + .8 * t3(s);
    o[at0 + 7] = 8 * l0(s) + 7 * ridge(l1(s)) + 3.5 * ridge(l2(s)) + 1.6 * l3(s) + 4 * at; for (let k = 4; k < 8; k++) o[at0 + k] *= 1 + (tall - 1) * .8; return o;
  }
  // The tip of the lip: { y: metres up, inward: metres in from the foot } (for spray, drips, sounds).
  const one = new Float64Array(8);
  function crest(s) { const [H, R, curl, , , , , lip] = stand(s, one), r = SECTION[LIP]; return { y: lerp(r[3], r[1], curl) * H / TALL - .83 * lip, inward: lerp(r[2], r[0], curl) * R / 38 + .55 * lip }; }
  async function coast() {                           // (a few milliseconds at a time)
    const all = new Float32Array(startOf(LEVELS) * 12), o = new Float64Array(8); let t = performance.now();
    for (let i = 0; i < ENTRIES; i++) {
      const s = i * STEP, f = P.seaAt(s), k = i * 12; stand(s, o);
      all[k] = f.x; all[k + 1] = f.z; all[k + 2] = o[0]; all[k + 3] = o[1]; all[k + 4] = f.inX; all[k + 5] = f.inZ; for (let j = 2; j < 8; j++) all[k + 4 + j] = o[j];
      if ((i & 63) === 0 && performance.now() - t > 6) { await new Promise(ok => setTimeout(ok, 0)); t = performance.now(); }
    }
    // the coarser copies: every second entry, softened with its neighbours
    for (let l = 1; l < LEVELS; l++) {
      const n = ENTRIES >> l, m = n * 2, from = startOf(l - 1) * 12, to = startOf(l) * 12;
      for (let i = 0; i < n; i++) for (let k = 0; k < 12; k++) all[to + i * 12 + k] = all[from + i * 2 * 12 + k] * .5 + (all[from + ((i * 2 + m - 1) % m) * 12 + k] + all[from + ((i * 2 + 1) % m) * 12 + k]) * .25;
    }
    return all;
  }

  /* ---------------------------------------------------------------- shapes that grow on it */
  // Claws and thorns are the same thing to the graphics card: fingers in a small space of their own, [along, in, up] in
  // metres from a point of the wave, bent tubes that taper. `root`: where the finger starts, so that the shader can give
  // every finger of every cluster a length of its own.
  function numbers(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function grower() {
    const pos = [], nor = [], root = [], idx = [];   // root: x, y, z of its start, w: which finger; nor.w: how far along it one is (0 root .. 1 tip)
    // path(t) -> [x, y, z]; r(t) -> thickness; sides: 3 or 4 of them; steps along
    function finger(path, r, sides, steps, id, flat = 1, turn = 0) {
      const first = pos.length / 3, o = path(0);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, c = path(t), a = path(Math.max(0, t - .02)), b = path(Math.min(1, t + .02)), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
        const u0 = [1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]], ul = Math.hypot(...u0) || 1, u = u0.map(v => v / ul), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
        const n = i === steps ? 1 : sides, k = r(t);
        for (let s = 0; s < n; s++) {
          const q = turn + s / sides * Math.PI * 2, cu = Math.cos(q), cv = Math.sin(q), e = i === steps ? d : [u[0] * cu + v[0] * cv, u[1] * cu + v[1] * cv, u[2] * cu + v[2] * cv];
          const w = i === steps ? [0, 0, 0] : [u[0] * cu * flat + v[0] * cv, u[1] * cu * flat + v[1] * cv, u[2] * cu * flat + v[2] * cv];
          pos.push(c[0] + w[0] * k, c[1] + w[1] * k, c[2] + w[2] * k); nor.push(e[0], e[1], e[2], t); root.push(o[0], o[1], o[2], id);
        }
      }
      for (let i = 0; i < steps - 1; i++) for (let s = 0; s < sides; s++) { const a = first + i * sides + s, b = first + i * sides + (s + 1) % sides; idx.push(a, b, b + sides, a, b + sides, a + sides); }
      const tip = first + steps * sides, l = tip - sides; for (let s = 0; s < sides; s++) idx.push(l + s, l + (s + 1) % sides, tip);
    }
    return { finger, done(THREE) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('nor', new THREE.Float32BufferAttribute(nor, 4)); g.setAttribute('root', new THREE.Float32BufferAttribute(root, 4)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.instanceCount = 0; return g; } };
  }
  // A talon: it leaves the lip forward, a little up, and hooks down and back under itself.
  const hook = (x, y, z, long, a0, a1, drift, curl = 1.35) => t => {
    let py = 0, pz = 0; const n = 12, dt = t / n; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * Math.pow((i + .5) * dt, curl); py += Math.cos(a) * dt; pz += Math.sin(a) * dt; }
    return [x + drift * t * t, y + py * long, z + pz * long];
  };
  // The lip breaks into them in three tiers, one over the other (each grows from its own row of the section: root.w tells
  // which), so close that their roots are one mass of foam.
  function claws(full) {
    const G = grower(), rnd = numbers(79), R = (a, b) => a + rnd() * (b - a);
    //              how many, length, thickness, root in and up from its row, the angle they leave at and the one they end at, how late they bend
    const tiers = [[6, [10, 21], [1.3, 2.3], [-3, 0], [-1, 2], [-.75, .1], [-2.9, -1.9], 1.25], [5, [9, 17], [1.3, 2.1], [-2.5, 0], [-3, 2.5], [-.1, .6], [-3.0, -2.0], 1.4], [4, [8, 15], [1.2, 2.0], [-4, 1], [-1.5, 0], [.2, 1.0], [-2.6, -1.6], 1.6]];
    tiers.forEach(([n, L, W, Y, Z, A0, A1, curl], tier) => { for (let i = 0; i < n; i++) {
      const id = tier * 64 + i, x = ((i + .5) / n - .5) * CLAW + R(-2, 2), big = rnd(), long = lerp(L[0], L[1], big * big), thick = lerp(W[0], W[1], big), y = R(...Y), z = R(...Z), a0 = R(...A0), a1 = R(...A1), drift = R(-3, 3);
      G.finger(hook(x, y, z, long, a0, a1, drift, curl), t => thick * Math.pow(1 - t, .62) * (1 + .22 * Math.sin(t * 8 + id)) + .04, 3, full ? 6 : 2, id, .75, .5);
      // smaller ones beside it, out of the same root
      if (full) for (const side of i % 2 ? [-1] : [-1, 1]) G.finger(hook(x + side * thick * 1.1, y + R(-.6, .6), z + R(-1, .6), long * R(.36, .62), a0 + R(-.3, .5), a1 + R(-.5, .3), side * R(1.5, 3.5), curl), t => thick * .6 * Math.pow(1 - t, .7) + .03, 3, 3, id, .85, 1);
    } });
    return G;
  }
  // Spray that froze as it flew: tufts of straight spikes that burst from the bank, most of them after the wind, inward.
  function thorns() {
    const G = grower(), rnd = numbers(1313), R = (a, b) => a + rnd() * (b - a), tufts = [[-13.5, -2, 5, 1], [-9, 4.5, 6, 1.2], [-5.5, -5.5, 4, .7], [-1, 1, 15, 2.6], [1.5, -4, 6, 1.2], [6, 4, 5, 1.1], [9.5, -2.5, 9, 1.8], [14, 3, 5, 1], [16, -5, 4, .7]];
    tufts.forEach(([x, y, n, k], i) => {
      const z = -1.4 - Math.max(0, y) * .32 + Math.max(0, -y) * .55;
      for (let j = 0; j < n; j++) {
        const lean = ((j + R(.1, .9)) / n - .5) * 2.1, out = R(-.35, 1.2), long = k * R(1.6, 4.4) * (1.1 - Math.abs(lean) * .45), d = [lean, out, 1.2 - Math.abs(lean) * .35], l = Math.hypot(...d), r = long * R(.030, .046) + .06, x0 = x + lean * R(.2, .7) * k, y0 = y + out * R(0, .6) * k, sag = R(.02, .12) * long;
        G.finger(t => [x0 + d[0] / l * long * t, y0 + d[1] / l * long * t, z + d[2] / l * long * t - sag * t * t], t => r * (1 - t) + .012, 3, long > 6 ? 2 : 1, i, 1, j);
      }
    });
    return G;
  }

  function make(env) {
    const { THREE, TSL, renderer, scene, camera } = env;
    const { Fn, attribute, positionGeometry, positionLocal, varyingProperty, uniform, uniformArray, texture, textureLoad, vec2, vec3, vec4, ivec2, float, int, mix, smoothstep, exp, exp2, pow, dot, cross, normalize, length, sin, cos, fract, floor, max, abs, sqrt, reflect } = TSL;
    const group = new THREE.Group(); group.name = 'helion-sea'; scene.add(group);
    let quality = TIERS[env.quality] ? env.quality : 'high', tier = TIERS[quality], loaded = false, loading = null;

    /* ---------- what the shaders read ---------- */
    const U = {
      eye: uniform(new THREE.Vector3()), origin: uniform(new THREE.Vector2()), far: uniform(2600),
      uv: uniform(new THREE.Vector4()), life: uniform(new THREE.Vector4()),      // where the pictures begin at the column the eye stands before
      move: uniform(new THREE.Vector4()),            // x: metres the crest leans, y: how far it has fallen 0..1, z: how wet, w: how far the water has run
      jolt: uniform(new THREE.Vector4()),            // x: its strength in metres, y: how far it has run along the wave, z: seconds since, w: the clock
      sun: uniform(new THREE.Color()), sky: uniform(new THREE.Color()), ground: uniform(new THREE.Color()), dusk: uniform(new THREE.Color()), fog: TSL.reference('color', 'color', scene.fog)
    };
    const SUN = vec3(...P.SUN), SUNFLAT = normalize(vec3(P.SUN[0], 0, P.SUN[2]));
    const rowsOf = section().map(r => new THREE.Vector4(...r)), rowTable = uniformArray(rowsOf, 'vec4');
    const columnsData = new Float32Array(1024 * 4), columnTex = new THREE.DataTexture(columnsData, 1024, 1, THREE.RGBAFormat, THREE.FloatType);
    columnTex.magFilter = columnTex.minFilter = THREE.NearestFilter; columnTex.generateMipmaps = false; columnTex.needsUpdate = true;
    let coastTex = null, pictures = null, mats = null, table = null, gone = false;
    const highp = TSL.highpModelViewMatrix;

    /* ---------- the wave's shape, on the graphics card ---------- */
    // The coast at s: a curve through the table's entries (cubic B-spline, so it bends without a kink) and how it changes a metre on.
    const entry = (i, l, k) => { const n = int(ENTRIES).shiftRight(l), j = int(ENTRIES * 2).sub(int(ENTRIES * 2).shiftRight(l)).add(i.add(n).mod(n)).toVar(); return [0, 1, 2].map(q => textureLoad(coastTex, ivec2(j.mod(WIDE), j.div(WIDE).mul(3).add(q)))); };
    function along(s, l) {
      const step = exp2(float(l)).mul(STEP).toVar(), q = s.div(step).toVar(), i = int(floor(q)).toVar(), f = q.sub(floor(q)).toVar(), g = f.oneMinus().toVar(), f2 = f.mul(f).toVar();
      const w = [g.mul(g).mul(g).div(6), f2.mul(f).mul(3).sub(f2.mul(6)).add(4).div(6), f2.mul(f).mul(-3).add(f2.mul(3)).add(f.mul(3)).add(1).div(6), f2.mul(f).div(6)].map(v => v.toVar());
      const d = [g.mul(g).mul(-.5), f2.mul(1.5).sub(f.mul(2)), f2.mul(-1.5).add(f).add(.5), f2.mul(.5)].map(v => v.div(step).toVar());
      const t = [-1, 0, 1, 2].map(k => entry(i.add(k), l, k).map(v => v.toVar()));
      const sum = (ws, k) => t[0][k].mul(ws[0]).add(t[1][k].mul(ws[1])).add(t[2][k].mul(ws[2])).add(t[3][k].mul(ws[3])).toVar();
      return { A: sum(w, 0), B: sum(w, 1), C: sum(w, 2), dA: sum(d, 0), dB: sum(d, 1), dC: sum(d, 2) };
    }
    // One point of the section there: { at: [in, up], up: how it goes on up the section, side: how it changes a metre along, ... }
    function point(T, row, ds) {
      const r = [0, 1, 2, 3, 4, 5].map(k => rowTable.element(row.mul(PER).add(k)).toVar()), salt = r[5].y, curl = T.B.z;
      const h = T.A.z.div(TALL).toVar(), wide = mix(T.A.w.div(38), float(1), salt).toVar(), high = mix(h, float(1), salt).toVar();
      const base = mix(r[0].zw, r[0].xy, curl).toVar(), dBase = mix(r[1].zw, r[1].xy, curl), n = r[2].xy, b = vec4(r[2].zw, r[3].xy).toVar(), db = vec4(r[3].zw, r[4].xy);
      const bulge = dot(T.C, b).toVar();
      const p = base.mul(vec2(wide, high)).add(n.mul(bulge)).toVar(), up = dBase.mul(vec2(wide, high)).add(n.mul(dot(T.C, db))).toVar();
      const side = n.mul(dot(T.dC, b)).add(vec2(r[0].xy.sub(r[0].zw)).mul(vec2(wide, high)).mul(T.dB.z)).add(vec2(base.x.mul(T.dA.w.div(38)), base.y.mul(T.dA.z.div(TALL))).mul(salt.oneMinus())).toVar();
      // it leans, it is shaken, it sinks
      const k = p.y.max(0).div(T.A.z).toVar(), k2 = k.mul(k).toVar(), q = abs(ds).sub(U.jolt.y).div(70);
      const shake = sin(q.mul(9)).mul(exp(q.mul(q).negate())).mul(U.jolt.x);
      p.x.addAssign(U.move.x.mul(k2).add(shake.mul(k))); p.y.subAssign(U.move.x.mul(.28).mul(k2.mul(k2))); p.y.addAssign(shake.mul(.35).mul(k));
      const gone = U.move.y, left = gone.oneMinus();
      p.x.subAssign(gone.mul(gone).mul(260).mul(k.mul(.7).add(.3))); p.y.mulAssign(left.mul(left)); p.y.subAssign(gone.mul(3));
      return { at: p, up, side, bulge, row: r };
    }
    // From along, in and up to a place, measured from the local origin; and what the eye makes of it: beyond 600 m it is drawn
    // on its own ray, but at a depth behind all else.
    const place = (T, p) => vec3(T.A.x.sub(U.origin.x).add(T.B.x.mul(p.x)), p.y, T.A.y.sub(U.origin.y).add(T.B.y.mul(p.x)));
    const vPlace = varyingProperty('vec3', 'seaPlace'), vNormal = varyingProperty('vec3', 'seaNormal'), vA = varyingProperty('vec4', 'seaA'), vB = varyingProperty('vec4', 'seaB'), vC = varyingProperty('vec4', 'seaC'), vIn = varyingProperty('vec4', 'seaIn');
    function seen(at) {                              // fills vPlace; -> the place to draw it at
      const rel = at.sub(U.eye).toVar(), D = length(rel).toVar(); vPlace.assign(rel);
      const back = U.far.mul(D.sub(600).max(0).div(3000).negate().exp().oneMinus().mul(.06).add(.845));
      return U.eye.add(rel.mul(mix(D, back, smoothstep(600, 1300, D)).div(D)));
    }
    // How much of it the air lets through: a thin haze over the whole wave, and a thick one that lies on the ground.
    const clearness = (D, y) => exp(D.div(-6800)).mul(float(1).sub(exp(D.div(-900)).oneMinus().mul(exp(y.max(0).div(-24))).mul(.9))).mul(smoothstep(.72, 1, U.move.y).oneMinus());
    const throughOf = inZ => smoothstep(-.45, .95, inZ);                                   // how squarely the sun stands behind this stretch of it

    // How the sun's light spreads in the water, by the angle between it and the look; and dawn's white mist at a height.
    const lobes = V => { const c = dot(V, SUN).sub(1).toVar(); return exp(c.mul(3.6)).mul(.115).add(exp(c.mul(30)).mul(.20)).add(.022); };
    const mist = y => { const gone = U.move.y; return gone.mul(2.2).min(1).mul(exp(y.max(0).div(gone.mul(70).add(6)).negate())).max(smoothstep(.45, .95, gone)); };
    function precise(m) { if (highp) m.setupPositionView = () => highp.mul(positionLocal).xyz; m.fog = false; return m; }
    const ribbonPlace = () => Fn(() => {
      const c = textureLoad(columnTex, ivec2(int(positionGeometry.x.add(.5)), 0)).toVar(), row = int(positionGeometry.y.add(.5)), T = along(c.x, int(c.z.add(.5))), p = point(T, row, c.y), r = p.row;
      const inward = vec3(T.B.x, 0, T.B.y), side = vec3(T.dA.x, 0, T.dA.y).add(vec3(T.dB.x, 0, T.dB.y).mul(p.at.x)).add(inward.mul(p.side.x)).add(vec3(0, p.side.y, 0)), up = inward.mul(p.up.x).add(vec3(0, p.up.y, 0));
      vNormal.assign(normalize(cross(side, up))); vIn.assign(vec4(T.B.xy, p.bulge, mist(p.at.y)));
      const at = place(T, p.at), out = seen(at), D = length(vPlace);
      vA.assign(vec4(c.y, r[4].z.mul(T.A.z.div(TALL)), at.y, r[4].w));
      vB.assign(vec4(r[5].x, r[5].y, T.B.w, clearness(D, at.y))); vC.assign(vec4(r[5].z, T.B.w.mul(1.3).add(T.B.z.mul(.6)), T.A.w.div(60), lobes(vPlace.div(D))));
      return out;
    })();

    /* ---------- its look ---------- */
    // The light behind it as it comes through d of cherry-black water.
    const SIGMA = vec3(.90, 2.55, 2.75);
    const through = d => exp(SIGMA.mul(d).negate());
    // What the glass and the foam mirror: the evening low down, the sky above it, the white city's floor beneath.
    const mirrored = R => { const y = R.y; return mix(mix(U.fog, U.sky.mul(.26), smoothstep(.02, .55, y)), U.ground.mul(.15), smoothstep(.02, -.25, y)); };
    const behind = (V, inZ, far = lobes(V)) => U.sun.mul(throughOf(inZ)).mul(far).add(U.dusk);
    const hazed = (c, clear) => {                       // (at dawn it goes white from below, and then it is only mist)
      const air = P.haze ? P.haze(env) : U.fog, white = air.mul(1.25).add(U.sky.mul(.10)).add(U.sun.mul(.02));
      return vec4(mix(air, mix(c, white, vIn.w), clear), 1);
    };
    const skyOn = N => mix(U.ground, U.sky, N.y.mul(.5).add(.5));
    const IVORY = vec3(.78, .745, .69);

    const ribbonLook = full => Fn(() => {
      const D = length(vPlace), V = vPlace.div(D).toVar(), inward = vec3(vIn.x, 0, vIn.y), side = vec3(vIn.y, 0, vIn.x.negate());
      const arc = vA.y, y = vA.z, salt = vB.y, open = vC.x, uv = vec2(vA.x.div(TILE).add(U.uv.x).add(vC.z), arc.div(TILE).add(vC.y)).toVar(), fine = vec2(vA.x.div(FINE).add(U.uv.y), arc.div(FINE).add(U.move.w));
      const A = texture(pictures.foam, uv).toVar(), nA = texture(pictures.normal, full ? uv : uv.add(vec2(0, U.uv.z))).toVar();
      const N0 = normalize(vNormal).toVar(), up = cross(N0, side);
      let B = null, n = nA.xy.mul(2).sub(1).mul(.75);
      if (full) { B = texture(pictures.foam, fine).toVar(); n = n.add(texture(pictures.normal, fine).xy.mul(2).sub(1).mul(salt.mul(.5).add(.42))); }
      n = n.toVar();
      const N = normalize(N0.add(side.mul(n.x)).add(up.mul(n.y))).toVar(), face = dot(N, V).negate().max(.02).toVar();

      // foam: a net of it on the water, thicker where the section says so, nearly solid at the lip; the salt is foam that dried
      const more = vB.x.add(vB.z.sub(.5).mul(.30).mul(vB.x.oneMinus())).toVar();
      const net = A.x.add(A.y.mul(.42)).add(full ? B.x.mul(.26).add(B.z.mul(.20)).sub(.26) : 0).toVar();
      const foam = smoothstep(float(1.06).sub(more), float(1.62).sub(more.mul(1.15)), net).max(salt).toVar();

      // the light that comes through, and how it is lost on the way down
      const d = vA.w.mul(nA.z.mul(1.5).add(.34)).sub(vIn.z.mul(.085)).sub(A.y.mul(.35)).max(.08).toVar();
      const back = (full ? behind(V, vIn.y) : behind(V, vIn.y, vC.w)).toVar(), clearAt = through(d).toVar(), glow = clearAt.mul(back).toVar();
      const high = y.div(TALL).min(1.5), murk = vec3(.052, .0026, .0050).mul(back.x.add(U.sky.x.mul(.55))).mul(high.mul(high).mul(.6).add(high.mul(.2)).add(.2)).mul(nA.z.mul(1.4).add(.3));
      const water = glow.add(murk).toVar();
      // what drowned in it: the near ones a few metres behind the glass, the far ones deep in it, moved by where one looks from
      const slope = vec2(dot(V, side), V.y).div(dot(V, inward).negate().max(.38)).toVar(), bent = n.mul(.55);
      const inside = smoothstep(-.80, -.45, N0.y).mul(smoothstep(126, 108, y)).mul(salt.oneMinus()).toVar();
      const P1 = vec2(vA.x, y).add(slope.mul(3.5)).add(bent), one = texture(pictures.deep, vec2(P1.x.div(NEAR_LIFE).add(U.life.x), P1.y.div(128))).toVar();
      if (full) { const P2 = vec2(vA.x, y).add(slope.mul(38)).add(bent.mul(2)), two = texture(pictures.deep, vec2(P2.x.div(DEEP_LIFE).add(U.life.y), P2.y.div(128))).z; water.mulAssign(two.mul(inside).mul(.62).oneMinus()); }
      water.mulAssign(one.x.mul(inside).mul(.86).oneMinus());
      water.addAssign(vec3(.95, .50, .42).mul(one.y.mul(inside)).mul(U.sky.mul(.075).add(back.mul(.07))));
      // its skin
      const R = reflect(V, N).toVar(), e1 = face.oneMinus().toVar(), e2 = e1.mul(e1).toVar(), fresnel = e2.mul(e2).mul(e1).mul(.85).add(.02), sheen = (full ? mirrored(R) : mix(U.fog, U.sky.mul(.26), R.y.mul(2).clamp(0, 1))).mul(fresnel).mul(open.mul(.6).add(.4));
      const away = smoothstep(60, 700, D), shine = max(dot(R, SUN), 0).toVar(), s4 = shine.mul(shine).mul(shine).mul(shine).toVar(), s16 = s4.mul(s4).mul(s4).mul(s4), glint = pow(shine, mix(260, 46, away)).mul(mix(5.5, .75, away)).add(s16.mul(s4).mul(.10)).mul(dot(N0, SUN).mul(10).clamp(0, 1));
      water.addAssign(sheen).addAssign(U.sun.mul(glint));
      if (full) water.addAssign(mirrored(vec3(R.x, abs(R.y), R.z)).mul(smoothstep(.45, .95, B.y.add(A.y.mul(.35))).mul(U.move.z).mul(open).mul(.30)));   // sheets of it running down

      const lit = max(dot(N, SUN), 0).mul(.9).add(max(dot(N0, SUN).add(.3), 0).mul(.1));
      const body = smoothstep(.15, 1, net.sub(more.oneMinus().mul(.4))).mul(.45).add(.55);                                    // (thin foam is grey: the dark shows through)
      const white = IVORY.mul(skyOn(N).mul(open).mul(full ? B.z.mul(.55).add(.62) : float(.88)).mul(body).add(U.sun.mul(lit))).div(Math.PI).add(sqrt(clearAt).mul(vec3(.72, .40, .37)).mul(back).mul(.75));
      return hazed(mix(water, white, foam), vB.w);
    })();

    // Claws and thorns: iA: where along, metres from the eye's column, which entry of the table, seed; iB: the row it grows from, size.
    const grownPlace = () => Fn(() => {
      const ia = attribute('iA', 'vec4'), ib = attribute('iB', 'vec4'), root = attribute('root', 'vec4'), nor = attribute('nor', 'vec4');
      // (each finger of each cluster has a length, a root and a lean of its own)
      const chance = k => fract(sin(root.w.mul(12.9898).add(ia.w.mul(78.233)).add(k)).mul(4375.85)), claw = ib.z.oneMinus(), wild = chance(0).toVar(), long = wild.mul(.75).add(.55).mul(ib.y).toVar();
      const q = positionGeometry.sub(root.xyz).mul(long).add(root.xyz).toVar(); q.x.addAssign(chance(1.7).sub(.5).mul(7).add(chance(3.1).sub(.5).mul(nor.w.mul(nor.w)).mul(13).mul(long)).mul(claw)); q.y.addAssign(chance(4.3).sub(.5).mul(3).mul(claw));
      const s0 = ia.x.add(q.x), s = s0.clamp(GAP, LENGTH - GAP).toVar();
      const T = along(s, int(ia.z.add(.5))), tierOf = floor(root.w.div(64)).mul(claw), p = point(T, int(ib.x.add(TSL.select(tierOf.lessThan(.5), float(0), tierOf.add(NOSE - LIP - 1))).add(.5)), ia.y.add(q.x)), at = p.at.add(q.yz).toVar();
      const inward = vec3(T.B.x, 0, T.B.y), side = vec3(T.B.y, 0, T.B.x.negate());
      vNormal.assign(side.mul(nor.x).add(inward.mul(nor.y)).add(vec3(0, nor.z, 0))); vIn.assign(vec4(T.B.xy, 0, mist(at.y)));
      const out = seen(place(T, at));
      vA.assign(vec4(ia.y.add(q.x), q.y.add(q.z), at.y, nor.w)); vB.assign(vec4(wild, ib.z, 0, clearness(length(vPlace), at.y)));
      return out;
    })();
    const grownLook = full => Fn(() => {
      const V = normalize(vPlace).toVar(), N = normalize(vNormal).toVar(), face = abs(dot(N, V)), tip = vA.w, thorn = vB.y;
      const grain = full ? texture(pictures.foam, vec2(vA.x.add(vA.z.mul(.3)).div(FINE), vA.y.sub(vA.x.mul(.4)).div(FINE * 1.6))).toVar() : vec4(.35);
      const back = behind(V, vIn.y).toVar(), shade = mix(mix(float(.42), float(.6), thorn), float(1), tip);
      const c = IVORY.mul(skyOn(N).mul(shade).mul(grain.x.mul(.35).add(grain.z.mul(.4)).add(.55)).add(U.sun.mul(max(dot(N, SUN), 0)))).div(Math.PI).toVar();
      // thin tips and edges let the red sun in
      c.addAssign(back.mul(vec3(.95, .36, .24)).mul(face.oneMinus().mul(face.oneMinus()).mul(.95).add(tip.mul(tip).mul(.5)).add(grain.x.mul(.12))));
      return hazed(c, vB.w);
    })();

    // Drops of it, shaken off the lip: dark red glass, clear against the sun, with a thin bright rim.
    const dropLook = () => Fn(() => {
      const V = normalize(vPlace).toVar(), N = normalize(vNormal).toVar(), face = abs(dot(N, V)), rim = face.oneMinus().pow(5), back = behind(V, vIn.y).toVar();
      const c = vec3(.2, .008, .01).mul(back.mul(2.2).add(skyOn(N).mul(.5)).add(.12)).mul(face.mul(.8).add(.35)).toVar();
      c.addAssign(rim.mul(vec3(.75, .22, .15)).mul(back.add(.25))); c.addAssign(U.sun.mul(max(dot(reflect(V, N), SUN), 0).pow(40)).mul(.1));
      return hazed(c, vB.w);
    })();

    // The parted sea: the section itself, cut through, its edge drawn back into the north.
    const cleftPlace = () => Fn(() => {
      const hand = positionGeometry.z.toVar(), k = positionGeometry.x.toVar(), row = int(positionGeometry.y.add(.5)), s = mix(float(LENGTH - GAP), float(GAP), hand.mul(.5).add(.5));
      const T = along(s, int(0)), p = point(T, row, float(GAP)), t = p.row[4].z.div(ARC).toVar(), long = k.mul(k).mul(.75).add(k.mul(.25)).toVar();
      const deepAt = vec2(-210, smoothstep(0, .82, t).mul(T.A.z).mul(.96).mul(U.move.y.oneMinus().mul(U.move.y.oneMinus())).sub(2)), at = mix(p.at, deepAt, long).toVar();
      // it winds a little, and opens toward the sky
      const wind = sin(at.x.mul(.041).add(1.2)).mul(2.6).add(sin(at.x.mul(.093).add(at.y.mul(.03)).add(hand)).mul(1.2)).add(hand.mul(at.y.mul(.022).add(1.5).add(sin(at.y.mul(.07).add(at.x.mul(.05))).mul(1.3)))).mul(smoothstep(0, 30, p.at.x.sub(at.x)));
      vNormal.assign(normalize(vec3(hand.negate(), 0, 0))); vIn.assign(vec4(0, 1, 0, mist(at.y)));
      const q = place(T, at).add(vec3(wind, 0, 0)), out = seen(q);
      vA.assign(vec4(at.x, at.y, at.y, long)); vB.assign(vec4(smoothstep(.90, 1, t), hand, p.at.x.sub(at.x), clearness(length(vPlace), at.y)));
      return out;
    })();
    const cleftLook = full => Fn(() => {
      const V = normalize(vPlace).toVar(), hand = vB.y, uv = vec2(vA.x.div(TILE * .7), vA.y.div(TILE)).toVar(), A = texture(pictures.foam, uv).toVar(), nA = texture(pictures.normal, uv).toVar();
      const n = nA.xy.mul(2).sub(1).mul(.55), N = normalize(vec3(hand.negate(), n.y, n.x)).toVar(), face = abs(dot(N, V)).max(.02), R = reflect(V, N).toVar();
      const lit = vA.w, d = nA.z.mul(2.6).add(.5).add(vB.z.div(20).min(1).mul(2.6)).sub(lit.mul(1.6)).max(.05);
      const back = U.sun.mul(.34).add(U.fog.mul(.6)).toVar(), c = through(d).mul(back).toVar();
      const north = pow(max(dot(R, SUNFLAT), 0), 3);
      c.addAssign(mix(mirrored(R), U.fog.mul(1.6).add(U.sun.mul(.10)), north).mul(pow(face.oneMinus(), 4).mul(.85).add(.03)));
      const foam = smoothstep(float(.92).sub(vB.x.mul(.7)), 1.4, A.x.add(A.y.mul(.5))).mul(.7);
      c.assign(mix(c, vec3(.8, .77, .72).mul(skyOn(N)).div(Math.PI).mul(.7).add(back.mul(through(d.mul(.6))).mul(.5)), foam));
      return hazed(mix(c, U.fog.mul(1.5).add(U.sun.mul(.05)), smoothstep(.55, 1, lit).mul(.85)), vB.w);
    })();

    // What falls when it is shaken: iA: along (metres from the eye's column), which row, seed, when it lets go (seconds after the jolt).
    const sprayPlace = () => Fn(() => {
      const ia = attribute('iA', 'vec4'), ib = attribute('iB', 'vec4'), t = U.jolt.z.sub(ia.w).max(0).toVar(), T = along(ib.x, int(1)), p = point(T, int(LIP), ia.x);
      const fall = t.mul(t).mul(4.2).min(t.mul(34)), y = p.at.y.sub(fall), size = ia.y.mul(smoothstep(0, .25, t)).mul(smoothstep(-2, 8, y));
      const at = place(T, vec2(p.at.x.add(t.mul(ib.y)), y)).add(positionGeometry.mul(vec3(size, size.mul(t.mul(.3).add(1).min(2)), size))).add(vec3(ib.z, 0, ib.w).mul(t));
      vNormal.assign(normalize(positionGeometry)); vIn.assign(vec4(T.B.xy, 0, mist(y))); const out = seen(at);
      vA.assign(vec4(0, 0, y, .8)); vB.assign(vec4(0, 0, 0, clearness(length(vPlace), y)));
      return out;
    })();

    /* ---------- meshes ---------- */
    let ribbon = null, near = null, far = null, spikes = null, cleft = null, spray = null, ARC = 1;
    const ribbons = {};
    function ribbonShape(t) {                        // the net the wave is drawn on: x: which column, y: which point of the section
      const rows = t.rows === 1 ? SECTION.map((_, i) => i) : SPARSE, C = t.columns, R = rows.length, pos = new Float32Array(C * R * 3), idx = new Uint16Array((C - 1) * (R - 1) * 6); let o = 0;
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { pos[(c * R + r) * 3] = c; pos[(c * R + r) * 3 + 1] = rows[r]; }
      for (let c = 0; c < C - 1; c++) for (let r = 0; r < R - 1; r++) { const a = c * R + r, b = a + R; idx[o++] = a; idx[o++] = b; idx[o++] = b + 1; idx[o++] = a; idx[o++] = b + 1; idx[o++] = a + 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
    }
    function cleftShape() {
      // the cut: from the face, and from the crest's back, lines run north; the lip that hangs out before them is a strip of its own
      const pos = [], idx = [], K = 11, rows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, ROWS - 1], R = rows.length, lip = [[LIP, LIP + 1], [14, NOSE], [13, NOSE + 1], [12, NOSE + 2], [11, NOSE + 3], [10, ROWS - 1]];
      for (const hand of [-1, 1]) {
        const quad = (a, b, c, d) => { if (hand > 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };   // (a, b along to the north, c, d above them)
        let first = pos.length / 3; for (let k = 0; k < K; k++) for (const r of rows) pos.push(k / (K - 1), r, hand);
        for (let k = 0; k < K - 1; k++) for (let r = 0; r < R - 1; r++) { const a = first + k * R + r, b = a + R; quad(a, b, b + 1, a + 1); }
        first = pos.length / 3; for (const [under, over] of lip) pos.push(0, under, hand, 0, over, hand);
        for (let i = 0; i < lip.length - 1; i++) { const a = first + i * 2; quad(a, a + 2, a + 3, a + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
    }
    const slots = (g, n) => { for (const k of ['iA', 'iB']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } return g; };
    function mesh(name, geometry, material, order) { const m = new THREE.Mesh(geometry, material); m.name = 'sea-' + name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); return m; }
    function materials() {
      const out = {}; for (const full of [true, false]) {
        const of = (name, where, look) => { const m = precise(new THREE.MeshBasicNodeMaterial()); m.name = 'sea-' + name + (full ? '' : '-low'); m.positionNode = where(); m.colorNode = look; return m; };
        out[full] = { ribbon: of('ribbon', ribbonPlace, ribbonLook(full)), grown: of('grown', grownPlace, grownLook(full)), cleft: of('cleft', cleftPlace, cleftLook(full)), spray: of('spray', sprayPlace, dropLook()) };
      }
      return out;
    }

    /* ---------- where the eye stands before it ---------- */
    // The nearest point of the foot: a look round the whole coast when the eye has jumped, else downhill from the last one.
    let at = 0, atX = 1e9, atZ = 1e9, off = 0;
    const gapTo = (i, x, z) => { const o = ((i % ENTRIES) + ENTRIES) % ENTRIES * 12, dx = table[o] - x, dz = table[o + 1] - z; return dx * dx + dz * dz; };
    function nearest(x, z) {
      let best = Math.round(at / STEP);
      if ((x - atX) ** 2 + (z - atZ) ** 2 > 60 * 60) { let d = 1e18; for (let i = 0; i < ENTRIES; i += 32) { const q = gapTo(i, x, z); if (q < d) { d = q; best = i; } } atX = x; atZ = z; }
      let d = gapTo(best, x, z); for (let k = 32; k >= 1; k >>= 1) for (;;) { const a = gapTo(best - k, x, z), b = gapTo(best + k, x, z); if (a < d && a <= b) { best -= k; d = a; } else if (b < d) { best += k; d = b; } else break; }
      off = Math.sqrt(d); best = ((best % ENTRIES) + ENTRIES) % ENTRIES; return at = best * STEP;
    }
    // The columns: `fine` metres apart before the eye, wider with distance, round to the far side; the cleft is left open.
    let s0 = -1, fineAt = 0, bend = .01, used = 0; const widths = new Map();
    function bendFor(a, n) {                         // how fast they widen, so that n of them go round
      const key = a * 4096 + n; if (widths.has(key)) return widths.get(key);
      let lo = 1e-7, hi = .2; for (let i = 0; i < 50; i++) { const k = (lo + hi) / 2; if (a / k * Math.sinh(k * n / 2) > LENGTH / 2) hi = k; else lo = k; }
      widths.set(key, lo); return lo;
    }
    const round = v => { v %= LENGTH; return v < 0 ? v + LENGTH : v; };
    const levelAt = ds => clamp(Math.floor(Math.log2(Math.hypot(fineAt, bend * ds) / STEP) + .35), 0, LEVELS - 1);
    function columns() {
      const D = columnsData, half = Math.min(tier.columns - 4 >> 1, Math.floor(Math.asinh(LENGTH / 2 * bend / fineAt) / bend)); let o = 0;
      const put = (s, ds) => { D[o * 4] = s; D[o * 4 + 1] = ds; D[o * 4 + 2] = levelAt(ds); o++; };
      const shift = v => v > LENGTH / 2 ? v - LENGTH : v < -LENGTH / 2 ? v + LENGTH : v, edge = GAP + fineAt * .3;
      put(GAP, shift(GAP - s0));
      const turn = s0 < LENGTH / 2 ? 0 : LENGTH;     // the ring's end lies on one side of the eye: what is past it comes first (or last)
      const some = (from, to) => { for (let j = from; j <= to; j++) { const ds = fineAt / bend * Math.sinh(bend * j), s = s0 + ds; if (turn ? s >= LENGTH : s < 0) continue; if (s > edge && s < LENGTH - edge) put(s, ds); } };
      const rest = (from, to) => { for (let j = from; j <= to; j++) { const ds = fineAt / bend * Math.sinh(bend * j), s = s0 + ds + (turn ? -LENGTH : LENGTH); if (turn ? s < 0 : s >= LENGTH) continue; if (s > edge && s < LENGTH - edge) put(s, ds); } };
      if (turn) { rest(-half, half); some(-half, half); } else { some(-half, half); rest(-half, half); }
      put(LENGTH - GAP, shift(-GAP - s0)); used = o;
      while (o < tier.columns) put(LENGTH - GAP, shift(-GAP - s0));
      columnTex.needsUpdate = true;
      U.uv.value.x = s0 / TILE % 1; U.uv.value.y = s0 / FINE % 1; U.life.value.set(s0 / NEAR_LIFE % 1, s0 / DEEP_LIFE % 1, 0, 0);
      grow();
    }
    function grow() {                                // which clusters are drawn, in full and simply
      const put = (m, i, s, ds, seed, row, size, kind) => { const a = m.geometry.attributes.iA.array, b = m.geometry.attributes.iB.array, q = i * 4; a[q] = s; a[q + 1] = ds; a[q + 2] = levelAt(ds); a[q + 3] = seed; b[q] = row; b[q + 1] = size; b[q + 2] = kind; };
      const flush = (m, n) => { for (const k of ['iA', 'iB']) { const a = m.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } m.geometry.instanceCount = n; m.visible = n > 0; };
      const mid = Math.round(s0 / CLAW), full = off < 700 ? tier.claws : 0; let a = 0, b = 0, c = 0;
      // The lip breaks unevenly: here and there one great claw, small ones between, and from far off only the great ones count.
      for (let j = 0; j < 260 && b < tier.far; j++) {
        const k = j & 1 ? -(j + 1 >> 1) : j >> 1, i = mid + k, s = round(i * CLAW), ds = i * CLAW - s0, seed = (Math.imul(((i % CLUSTERS) + CLUSTERS) % CLUSTERS, 2654435761) >>> 8) / 16777216, g = Math.min(s, LENGTH - s); if (g < 2) continue;
        const size = (.42 + 2.3 * seed ** 4 + .3 * (1 - ease(g / 120))) * (.45 + stand(s, one)[0] / 230), away = Math.hypot(ds, off);
        if (off < 420 && j < tier.thorns && g > 16) put(spikes, c++, s, ds, seed + 3, BANK, .6 + .7 * seed, 1);
        if (j < full) put(near, a++, s, ds, seed, LIP, size, 0); else if (size > Math.min(1.1, away / 1100)) put(far, b++, s, ds, seed, LIP, size, 0);
      }
      flush(near, a); flush(far, b); flush(spikes, c);
    }

    /* ---------- the story's levers ---------- */
    let clock = 0, run = 0, slow = 0, warm = 0, joltAt = -1e9, joltK = 0; const drops = TIERS.high.spray;
    const state = {
      deep: 0, lean: 0, fall: 0,
      shiver(k = 1) {
        joltAt = clock; joltK = clamp(k, 0, 2); if (!spray) return;
        const a = spray.geometry.attributes.iA.array, b = spray.geometry.attributes.iB.array, R = (x, y) => x + Math.random() * (y - x), n = Math.min(drops, Math.round(tier.spray * Math.min(1, .4 + joltK * .6)));
        for (let i = 0; i < n; i++) { const q = i * 4, ds = R(-1, 1) * R(30, 420); a[q] = ds; a[q + 1] = R(.12, .26) + .45 * R(0, 1) ** 6; a[q + 3] = Math.abs(ds) / 260 + R(0, 1.6); b[q] = round(s0 + ds); b[q + 1] = R(-1, 5); b[q + 2] = R(-1.5, 1.5); b[q + 3] = R(-1.5, 1.5); }
        for (const k of ['iA', 'iB']) { const at = spray.geometry.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; } spray.geometry.instanceCount = n;
      }
    };

    async function picture(name, anis) {
      const url = stamped(new URL('../textures/helion/' + name + '.webp', SCRIPT || location.href).href), r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
      t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anis; t.name = name; t.needsUpdate = true; return t;
    }
    function load() {
      if (loading) return loading;
      return loading = (async () => {
        const small = quality === 'low', s = small ? 512 : 1024, a = small ? 2 : 8;
        const [foam, normal, deep] = await Promise.all([picture('sea_foam/f-' + s, a), picture('sea_foam/n-' + s, a), picture('sea_deep/d-' + (small ? 2048 : 4096), a)]);
        deep.wrapT = THREE.ClampToEdgeWrapping; pictures = { foam, normal, deep };
        table = await coast(); if (gone) { self.free(); return; }   // (left before it was there)
        const lines = Math.ceil(startOf(LEVELS) / WIDE), data = new Float32Array(WIDE * lines * 3 * 4);
        for (let i = 0; i < startOf(LEVELS); i++) for (let k = 0; k < 3; k++) { const to = ((Math.floor(i / WIDE) * 3 + k) * WIDE + i % WIDE) * 4; for (let c = 0; c < 4; c++) data[to + c] = table[i * 12 + k * 4 + c]; }
        coastTex = new THREE.DataTexture(data, WIDE, lines * 3, THREE.RGBAFormat, THREE.FloatType); coastTex.magFilter = coastTex.minFilter = THREE.NearestFilter; coastTex.generateMipmaps = false; coastTex.needsUpdate = true;
        ARC = rowsOf[(ROWS - 1) * PER + 4].z; mats = materials(); const m = mats[tier.full];
        for (const [k, t] of Object.entries(TIERS)) if (k === quality) ribbons[k] = ribbonShape(t);
        ribbon = mesh('ribbon', ribbons[quality], m.ribbon, 820); cleft = mesh('cleft', cleftShape(), m.cleft, 815);
        near = mesh('claws', slots(claws(true).done(THREE), 40), m.grown, 810); far = mesh('claws-far', slots(claws(false).done(THREE), 128), m.grown, 812); spikes = mesh('thorns', slots(thorns().done(THREE), 32), m.grown, 805);
        const drop = new THREE.IcosahedronGeometry(1, 1), at = drop.attributes.position, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', at);
        for (let i = 0; i < at.count; i++) { const y = at.getY(i); if (y > 0) { const k = Math.pow(1 - y * .96, .8); at.setXYZ(i, at.getX(i) * k, y * 2.1, at.getZ(i) * k); } }   // (a falling drop, its tail up)
         g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); spray = mesh('spray', slots(g, drops), m.spray, 806);
        spray.visible = tier.spray > 0; warm = 3; loaded = true; s0 = -1;
      })();
    }

    const O = new THREE.Vector2(1e9, 1e9);
    function light(night) {
      const r = env.sky && env.sky.recipe ? env.sky.recipe(night) : DUSK, h = r.hemi, s = r.sun;
      U.sky.value.setRGB(h.sky[0] * h.intensity, h.sky[1] * h.intensity, h.sky[2] * h.intensity); U.ground.value.setRGB(h.ground[0] * h.intensity, h.ground[1] * h.intensity, h.ground[2] * h.intensity);
      U.sun.value.setRGB(s.color[0] * s.intensity, s.color[1] * s.intensity, s.color[2] * s.intensity);
      const f = scene.fog ? scene.fog.color : U.sky.value, k = ease((night - .3) / .7) * (1 - ease(state.fall)); U.dusk.value.setRGB(f.r * .25 + .30 * k, f.g * .25 + .045 * k, f.b * .25 + .022 * k);   // (at totality the horizon is evening all round, and that comes through)
    }
    const self = {
      group, state, load, use() {},
      get stats() { return { draws: group.visible && loaded ? group.children.reduce((n, m) => n + (m.visible ? 1 : 0), 0) : 0, columns: used, offshore: Math.round(off) }; },
      setQuality(q) {
        if (q === quality || !TIERS[q]) return; quality = q; tier = TIERS[q]; if (!loaded) return;
        const m = mats[tier.full]; ribbon.geometry = ribbons[q] || (ribbons[q] = ribbonShape(tier)); ribbon.material = m.ribbon; cleft.material = m.cleft; near.material = far.material = spikes.material = m.grown; spray.material = m.spray; warm = 3; s0 = -1;
      },
      update(eye, dt, night) {
        clock += dt; if (!loaded) return;
        const fall = clamp(state.fall); group.visible = fall < 1; if (!group.visible) return;
        const s = nearest(eye.x, eye.z);
        // (each step of distance doubles the columns' spacing, with some play so that it does not go to and fro)
        let a = fineAt || 4; const want = off / 100; if (want > a * 1.15 || want < a * .45) a = clamp(Math.pow(2, Math.round(Math.log2(Math.max(want, 1) / 1.5))) * 2, 4, 32);
        const snap = Math.round(s / a) * a;
        if (snap !== s0 || a !== fineAt) { s0 = snap; fineAt = a; bend = bendFor(a, tier.columns - 6); columns(); }
        // the local origin steps by whole 256 m: exact in any precision
        const ox = Math.round(eye.x / 256) * 256, oz = Math.round(eye.z / 256) * 256;
        if (ox !== O.x || oz !== O.y) { O.set(ox, oz); U.origin.value.copy(O); for (const m of group.children) { m.position.set(ox, 0, oz); m.updateMatrix(); } }
        U.eye.value.set(eye.x - ox, eye.y, eye.z - oz); U.far.value = camera.far;
        const deep = clamp(state.deep); run = (run + dt * deep * .55) % 1; slow = (slow + dt * deep * .09) % 1; U.uv.value.z = slow;
        const since = clock - joltAt, k = joltK * Math.exp(-since * .45) * 1.5;
        U.move.value.set(clamp(state.lean) * 12, ease(fall), deep, run); U.jolt.value.set(since < 14 ? k : 0, since * 260, since, clock % 1000);
        spray.visible = tier.spray > 0 && (since < 9 || warm > 0); if (warm > 0) warm--;   // (drawn once at the start, too small to see, so that its shader is ready)
        light(night);
      },
      free() {
        gone = true; if (group.parent) group.parent.remove(group); const shapes = new Set([...group.children.map(m => m.geometry), ...Object.values(ribbons)]); for (const g of shapes) g.dispose();
        if (mats) for (const k in mats) for (const n in mats[k]) mats[k][n].dispose(); for (const t of [coastTex, columnTex, ...Object.values(pictures || {})]) if (t && t.isTexture) { if (t.image && t.image.close) t.image.close(); t.dispose(); }
        group.clear(); loaded = false; table = null;
      }
    };
    return self;
  }

  // map.js has a rule of this name already: sea(x, z), how far inside the foot one stands. With numbers it still is that.
  const rule = P.seaRule || (P.seaRule = P.sea);
  P.sea = (a, b) => typeof a === 'number' ? rule(a, b) : make(a);
  P.crest = crest;
  return P;
});
