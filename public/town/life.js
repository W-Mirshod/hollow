// The Folded Town: what still moves in it. A town at rest frightens because small things go on: mist between the lamps, drips,
// moths, a paper that slides a little and stops, a drum that turns in a shut launderette, somebody at an upper window who is
// gone when one looks again.
//
// How it stays cheap: seven instanced draws carry all of it (air, glows, motes, panes, papers, beasts, movers), each with one
// material that is built at load. What drifts or falls is worked out on the GPU from a few numbers a thing; the processor
// only writes what makes up its mind (a figure, a rat, a crow, a lamp that swings). Where things are is read from the blocks,
// each block once (survey), and what is near is chosen anew when one has walked some metres, a slice a frame. The light of
// the lamps comes from the world's own picture of it (plain.light): so mist is warm under a lamp, cold away from it, stops at
// walls, and goes dark by itself when the roll is called.
//
// P.life(env) -> { group, load(), use(world), update(eye, dt, night), setQuality(q), stats, free(),
//     loot              supplies in range that still shine: [{ kind, x, z }], read only
//     collected(x, z)   one was taken: its glint goes out
//     startle(x, z, r)  a noise: crows within r metres lift off, and nothing plays its tricks for a while
//     busy(seconds)     somebody is being hunted or hit: no scare may come before that is over
//     roll(v)           0..1: the roll is called: whoever is at a lit window comes to it and turns, moths scatter. Not needed
//                       where env.sky says it (sky.dark); a number set by hand holds until roll(null)
//     scare(kind, x, z) one of SCARES now, near (x, z) or wherever it fits: true if there was a place for it. 'figure' somebody
//                       at a window · 'dark' a lit window goes out · 'curtain' one stirs · 'door' a front door closes slowly ·
//                       'rat' · 'cat' two eyes · 'crows' · 'paper' one comes along with you
//     hear              set it to fn(what, x, y, z): 'crows' lift off, 'door' begins to close, 'shut' it is, 'light' goes out, 'rat' runs
//     reseed(n)         the clock of scares anew, the same for the same number }
//
// What other builders can use (all in the world's metres, P.spot in map.js):
//   P.spot('steam', { x, z, y, size, dark })              vapour out of a vent, a grating, a chimney (size 1: a manhole's; dark 0..1: smoke)
//   P.spot('drip', { x, z, y, every })                    drops from y, one every so many seconds (1.6), with a ring where it lands
//   P.spot('mist', { x, z, r })                           thicker as one comes nearer than r metres
//   P.spot('turns' | 'swings' | 'spins' | 'hands' | 'rocks' | 'bobs', { x, z, y, yaw, part, glow, lamp, needs, speed, amp, axis, step, pivot, far, move })
//        `part` is drawn there and moves about its own (0, 0, 0): do not add() it as well. HOWS below says how each moves.
//        glow: a part that moves with it and shows only while the lamp `lamp` burns; needs: a lamp or a group of lamps without
//        whose light it stands still ('mains': after the breaker); pivot: metres over its foot where it hangs, if that is not 0;
//        move: { axis, second, angle(t, o, l, s), across, lift }: a motion of one's own, any of these in place of the usual ones
//   P.spot('hands', { x, z, y, yaw, hour, minute, still })   a clock's two hands, that begin to run when the lamp `still` goes out
//   P.MOVES[part] = { how, one, ...the same }             whatever stands in blocks under that name moves when one is near (`one`: only
//                                                         one of those within 9 m of each other)
//   P.live                                                how lamps flicker that are `live` (stream.js, ground.js)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const WINDOW = 1024, TAU = Math.PI * 2, { BLOCK } = P;
  // mist: sheets that lie, banks that stand; columns: steam and smoke; cones: haze under lamp heads; moths: to a lamp, lamps
  // with moths; drips: drops with their rings; panes: windows that do something; papers, flocks of crows, rats; loot: glints;
  // tvs: rooms with a television on; movers: things that turn or swing; seen: metres at which windows are watched.
  const TIERS = Object.freeze({
    high: Object.freeze({ mist: 26, banks: 14, columns: 16, cones: 14, moths: 7, lamps: 8, drips: 48, panes: 32, papers: 72, flocks: 3, rats: 3, embers: 18, loot: 12, tvs: 6, movers: 12, seen: 92, shadow: true }),
    medium: Object.freeze({ mist: 18, banks: 9, columns: 10, cones: 10, moths: 6, lamps: 6, drips: 30, panes: 24, papers: 44, flocks: 2, rats: 2, embers: 12, loot: 12, tvs: 5, movers: 9, seen: 80, shadow: false }),
    low: Object.freeze({ mist: 10, banks: 0, columns: 5, cones: 6, moths: 4, lamps: 4, drips: 12, panes: 14, papers: 0, flocks: 0, rats: 0, embers: 8, loot: 8, tvs: 3, movers: 6, seen: 62, shadow: false })
  });
  const MAX = TIERS.high, FLOCK = 7, BIRDS = MAX.flocks * FLOCK, FIRES = 2;
  const SHEET = 0, BANK = 1, COLUMN = 2;                                           // the air
  const CONE = 0, HALO = 1, THREAD = 2, GLINT = 3, POOL = 4, RING = 5, EYES = 6, FLAME = 7;   // glows
  const MOTH = 0, DROP = 1, EMBER = 2;                                             // motes
  const FIGURE = 0, DARK = 1, FLICK = 2, CURTAIN = 3;                              // panes
  const SCARES = Object.freeze(['dark', 'figure', 'door', 'curtain', 'cat', 'rat', 'crows', 'paper']);

  // How a thing moves: which way it turns (about its own x, y or z), and its angle at a time. t: seconds; o: its spot; l: how
  // tall it is; s: 0..1, its own number.
  const wave = Math.sin, soft = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
  const HOWS = {
    // a washing machine's drum: a while one way, a rest, a while the other. steady: it never rests (a flywheel)
    turns: { axis: 'z', angle(t, o, l, s) { const v = o.speed ?? 4.6; if (o.steady) return t * v % TAU; const T = 19, k = Math.floor(t / T + s), u = (t / T + s - k) * T, run = Math.min(u, 16), a = run < 1.5 ? run * run / 3 : run > 13 ? 12.25 + (run - 13) - (run - 13) ** 2 / 6 : run - .75; return (k % 2 ? -1 : 1) * a * v; } },
    // hanging from its middle, as something swings that was touched a minute ago
    swings: { axis: 'x', second: 'z', angle(t, o, l, s) { const w = Math.sqrt(9.8 / Math.max(.3, l * .8)); return (o.amp ?? .13) * wave(t * w + s * 6) * (.62 + .38 * wave(t * .083 + s * 40)); }, across(t, o, l, s) { return (o.amp ?? .13) * (o.across ?? .35) * wave(t * Math.sqrt(9.8 / Math.max(.3, l * .8)) * .985 + s * 6 + 1.2); } },
    // a roundabout: somebody has just let go of it, again and again
    spins: { axis: 'y', angle(t, o, l, s) { const v = o.speed ?? .7; if (o.steady) return t * v % TAU; const T = 31, u = t / T + s, k = Math.floor(u), f = (u - k) * T; return (k % 97 * 3.35 + 4 * (1 - Math.exp(-Math.max(0, f - 2) / 4)) * soft(f / 4)) * v; } },
    // a clock's hands: a step every so often; now and then it takes one back. stuck: it tries every second, and cannot
    hands: { axis: 'z', angle(t, o, l, s) { if (o.stuck) return .05 * Math.exp(-(t % 1) * 9) * wave((t % 1) * 45); if (o.runs) return -(o.from || 0) + t * o.runs % TAU; const every = o.every ?? 3, step = o.step ?? TAU / 60, k = Math.floor(t / every), f = Math.min(1, (t / every - k) * every / .16), stuck = k % 7 === 5; return -((k - 2 * Math.floor((k + 1) / 7)) * step + (stuck ? -1 : 1) * step * f + (f < 1 ? 0 : .004 * wave(t * 40) * Math.exp(-(t / every - k) * every * 5))); } },
    rocks: { axis: 'x', angle: (t, o, l, s) => (o.amp ?? .1) * wave(t * (o.speed ?? .8) + s * 6) },
    bobs: { axis: 'y', angle: () => 0, lift: (t, o, l, s) => (o.amp ?? .12) * wave(t * (o.speed ?? .5) + s * 6) }
  };
  const MOVES = P.MOVES || {
    park_swing_seat: { how: 'swings', one: true, amp: .3, across: .05 }, park_roundabout: { how: 'spins', speed: .8 }, esta_roundabout: { how: 'spins', speed: .7 },
    cour_well_rope: { how: 'swings', pivot: 1.6, amp: .06 }, work_hooks: { how: 'swings', pivot: 1.27, amp: .1, across: 0 }, rail_clock_hands: { how: 'hands', stuck: true }
  };
  // Lamps that falter: a tremble always, and every so often they catch, fail and catch again; a little later further off, so
  // that no two in sight do it together.
  const live = P.live || (TSL => (at, clock = TSL.time) => {
    const { sin, step, mix, smoothstep, abs, float } = TSL, t = clock.add(at.x.mul(.013)).add(at.z.mul(.019)), slow = sin(t.mul(.41)).add(sin(t.mul(.93).add(1.3))).add(sin(t.mul(.17)).mul(.6)), buzz = sin(t.mul(41)).add(sin(t.mul(27.3)));
    return mix(float(1).sub(abs(buzz).mul(.045)), step(.15, buzz).mul(.8).add(.1), smoothstep(1.15, 1.45, slow));
  });

  // A stream of numbers 0..1 (mulberry32).
  function numbers(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, turnTo = (a, b) => { const d = b - a; return d - Math.round(d / TAU) * TAU; };
  // Keeps the nearest few of whatever it is given, `step` numbers each. Nothing is allocated once it is made.
  function nearest(room, step) {
    const d = new Float32Array(room), v = new Float32Array(room * step), of = new Array(room).fill(null);
    return {
      n: 0, most: room, v, d, of, step,
      clear(most = room) { this.n = 0; this.most = Math.min(room, most); },
      add(far, from, at = 0, what = null) {
        if (!this.most || this.n === this.most && far >= d[this.n - 1]) return; let k = this.n < this.most ? this.n++ : this.n - 1;
        for (; k > 0 && d[k - 1] > far; k--) { d[k] = d[k - 1]; of[k] = of[k - 1]; v.copyWithin(k * step, (k - 1) * step, k * step); }
        d[k] = far; of[k] = what; for (let i = 0; i < step; i++) v[k * step + i] = from[at + i];
      }
    };
  }

  /* ---------------------------------------------------------------- three tileable fields in one picture */
  // r: broad billows, g: fine billows, b: heaped cells (thick vapour), a: filaments.
  function fieldTexture(THREE, size = 128) {
    const rnd = numbers(20779), data = new Uint8Array(size * size * 4), out = new Float32Array(size * size);
    const layer = (period, amp, ridge) => {
      const gx = new Float32Array(period * period), gy = new Float32Array(period * period); for (let i = 0; i < gx.length; i++) { const a = rnd() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * period, v = y / size * period, ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy, jx = (ix + 1) % period, jy = (iy + 1) % period, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = iy * period + ix, b = iy * period + jx, c = jy * period + ix, d = jy * period + jx;
        const n0 = gx[a] * fx + gy[a] * fy, n1 = gx[b] * (fx - 1) + gy[b] * fy, n2 = gx[c] * fx + gy[c] * (fy - 1), n3 = gx[d] * (fx - 1) + gy[d] * (fy - 1), n = n0 + (n1 - n0) * sx + (n2 - n0) * sy + (n0 - n1 - n2 + n3) * sx * sy; out[y * size + x] += (ridge ? 1 - Math.abs(n) * 2.6 : n) * amp;
      }
    };
    const cells = (period, amp) => {
      const px = new Float32Array(period * period), py = new Float32Array(period * period); for (let i = 0; i < px.length; i++) { px[i] = rnd(); py[i] = rnd(); }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * period, v = y / size * period, ix = Math.floor(u), iy = Math.floor(v); let best = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((iy + j + period) % period) * period + (ix + i + period) % period, dx = ix + i + px[k] - u, dy = iy + j + py[k] - v; best = Math.min(best, dx * dx + dy * dy); } out[y * size + x] += (1 - Math.min(1, best)) * amp; }
    };
    const keep = c => { let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) data[i * 4 + c] = (out[i] - lo) / (hi - lo) * 255; out.fill(0); };
    layer(4, 1); layer(8, .5); layer(16, .25); keep(0); layer(9, 1); layer(19, .55); layer(38, .3); keep(1); cells(5, 1); cells(11, .5); cells(21, .25); keep(2); layer(6, 1, true); layer(13, .5, true); layer(27, .25, true); keep(3);
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
  }

  /* ---------------------------------------------------------------- crows and rats in one shape */
  // Both look along +z. limb: how far out along a wing (-1..1 the tips, 0 the body, 2 a leg); 5: a rat's body, 5..6 its tail.
  function beastGeometry(THREE) {
    const pos = [], nor = [], limb = [], idx = [], v = (x, y, z, w = 0, nx = 0, ny = 1, nz = 0) => { pos.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); limb.push(w); return pos.length / 3 - 1; };
    const rings = [[-.15, .034, .028, .005], [.0, .066, .06, 0], [.115, .058, .062, .012], [.175, .034, .036, .036], [.235, .04, .044, .052]].map(([z, w, h, y]) => [v(w, y, z, 0, 1, .1, 0), v(0, y + h, z, 0, 0, 1, 0), v(-w, y, z, 0, -1, .1, 0), v(0, y - h, z, 0, 0, -1, 0)]);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const a = rings[i][k], b = rings[i][(k + 1) % 4], c = rings[i + 1][k], d = rings[i + 1][(k + 1) % 4]; idx.push(a, c, b, b, c, d); }
    const beak = v(0, .034, .365, 0, 0, .4, 1); for (let k = 0; k < 4; k++) idx.push(rings[4][k], beak, rings[4][(k + 1) % 4]);
    const t0 = v(.02, .012, -.13), t1 = v(-.02, .012, -.13), t2 = v(.062, .006, -.33), t3 = v(-.062, .006, -.33), t4 = v(0, .004, -.36); idx.push(t0, t1, t2, t1, t3, t4, t1, t4, t2);
    for (const s of [1, -1]) {
      const a = v(s * .04, .035, .1, .02 * s), b = v(s * .04, .03, -.09, .02 * s), c = v(s * .27, .045, .15, .5 * s), d = v(s * .27, .035, -.1, .5 * s), e = v(s * .53, .04, .06, 1 * s), f = v(s * .47, .035, -.05, .92 * s), g = v(s * .38, .035, -.12, .74 * s);
      idx.push(a, c, b, b, c, d, c, e, d, e, f, d, f, g, d); const l0 = v(s * .02, -.03, .02, 2), l1 = v(s * .032, -.03, .035, 2), l2 = v(s * .028, -.15, .05, 2); idx.push(l0, l1, l2);
    }
    // the rat: a wet back, a snout close to the ground, ears, and a tail as long as itself
    const S = 6, body = [[-.15, .012, .03], [-.12, .031, .036], [-.04, .041, .044], [.05, .033, .038], [.105, .024, .034], [.145, .015, .028], [.18, .005, .022]].map(([z, r, y]) => Array.from({ length: S }, (_, k) => { const a = k / S * TAU; return v(Math.cos(a) * r * .86, Math.max(.004, y + Math.sin(a) * r), z, 5, Math.cos(a), Math.sin(a), 0); }));
    for (let i = 0; i + 1 < body.length; i++) for (let k = 0; k < S; k++) { const a = body[i][k], b = body[i][(k + 1) % S], c = body[i + 1][k], d = body[i + 1][(k + 1) % S]; idx.push(a, b, c, b, d, c); }
    for (const s of [1, -1]) idx.push(v(s * .012, .052, .1, 5), v(s * .03, .052, .097, 5), v(s * .026, .072, .092, 5));
    const tail = Array.from({ length: 6 }, (_, i) => { const u = i / 5, r = .007 * (1 - u * .8), z = -.145 - u * .21, w = 5 + Math.max(.01, u); return [v(r, .02 - u * .012, z, w, 1, .4, 0), v(0, .02 - u * .012 + r * 1.5, z, w), v(-r, .02 - u * .012, z, w, -1, .4, 0)]; });
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const a = tail[i][k], b = tail[i][(k + 1) % 3], c = tail[i + 1][k], d = tail[i + 1][(k + 1) % 3]; idx.push(a, b, c, b, d, c); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1)); g.setIndex(idx); g.instanceCount = 0; return g;
  }

  /* ---------------------------------------------------------------- what a block has for us, read once */
  // Lit upper windows, where steam rises, eaves that drip, seats for crows, televisions, places for papers, doors that stand
  // open. `shapes`: what is known of the houses' own shapes (learn(), below).
  const near2 = (a, b, x, z, r) => (a - x) ** 2 + (b - z) ** 2 < r * r;
  function survey(b, shapes) {
    const windows = [], ofWindow = [], columns = [], ofColumn = [], drips = [], seats = [], tvs = [], papers = [], doors = [], movers = [], homes = [], X0 = b.x0, Z0 = b.z0, h = (k, s) => P.hash(b.bx, b.bz, 900 + k, 3 + s);
    let n = 0; const roomsAt = new Map();
    for (const it of b.items) {
      const name = it.part.name, v = it.data, H = P.HOUSES.get(name), M = P.MOVES[name];
      if (M) for (let i = 0; i < v.length; i += 8) movers.push({ M, part: name, x: X0 + v[i], z: Z0 + v[i + 2], y: v[i + 1], yaw: v[i + 4], s: v[i + 3], b, own: v[i + 7] });
      if (H) for (let i = 0; i < v.length; i += 8) homes.push({ H, x: X0 + v[i], z: Z0 + v[i + 2], yaw: v[i + 4], c: Math.cos(v[i + 4]), n: Math.sin(v[i + 4]), bent: Math.abs(v[i + 5]) + Math.abs(v[i + 6]) > .012, own: v[i + 7] });
      else if (/_in_\w+$/.test(name)) { const at = name.lastIndexOf('_in_'), of = P.HOUSES.get(name.slice(0, at)); if (of) for (let i = 0; i < v.length; i += 8) roomsAt.set(Math.round((X0 + v[i]) * 4) * 100003 + Math.round((Z0 + v[i + 2]) * 4), of.insides && of.insides[name.slice(at + 4)]); }
      else if (name === 'manhole' || name === 'manhole_open') for (let i = 0; i < v.length; i += 8) { if (name === 'manhole' && v[i + 7] > .34) continue; columns.push(X0 + v[i], .03, Z0 + v[i + 2], name === 'manhole' ? .8 + v[i + 7] : 1.5, 0, v[i + 7]); ofColumn.push(null); }
      else if (name === 'park_bonfire') for (let i = 0; i < v.length; i += 8) { columns.push(X0 + v[i], .7, Z0 + v[i + 2], 3.4, 1, v[i + 7]); ofColumn.push('fire'); }
      else if (name === 'wire_span') for (let i = 0; i < v.length; i += 8) {
        const c = Math.cos(v[i + 4]), s = Math.sin(v[i + 4]), k = v[i + 3];
        for (let j = 0; j < 5; j++) { const u = (h(n++, 1) * 2 - 1) * 11, y = v[i + 1] + k * (1.4 - .92 * (1 - (u / 16) ** 2)); if (j < 4) seats.push(X0 + v[i] + (u * c - .19 * s) * k, y + .006, Z0 + v[i + 2] + (-u * s - .19 * c) * k, v[i + 4] + (h(n, 2) < .5 ? 0 : Math.PI)); else drips.push(X0 + v[i] - .19 * s * k, v[i + 1] + k * .47, Z0 + v[i + 2] - .19 * c * k, 2.4 + h(n, 4) * 3); }
      }
      else if (/^lamp_(post|steel|tall|old)$/.test(name)) for (let i = 0; i < v.length; i += 8) if (v[i + 7] < .3) { const L = P.LAMPS[name], c = Math.cos(v[i + 4]), s = Math.sin(v[i + 4]); drips.push(X0 + v[i] + s * L.out, L.y - .12, Z0 + v[i + 2] + c * L.out, 1.6 + v[i + 7] * 5); }
    }
    for (const o of homes) {
      const { H, c, n: s } = o, at = (x, z) => [o.x + x * c + z * s, o.z + z * c - x * s], K = shapes.houses.get(H.id), eave = Math.min(H.tall, H.h * H.storeys) - .12;
      // the gutter over the street: drops where it leaks, and one place where it simply runs
      for (let i = 0; i < 3; i++) { const u = (h(n++, 1) - .5) * (H.w - .6), q = at(u, H.d / 2 + .3); drips.push(q[0], eave, q[1], i || o.own > .3 ? 1.2 + h(n, 2) * 3.4 : .34); }
      if (K) {
        if (!o.bent) for (let i = 0; i < K.tops.length; i += 3) if (h(n++, 1) < (K.tops[i + 2] ? .7 : .35)) { const q = at(K.tops[i] + h(n, 3) * .8 - .4, K.tops[i + 2]); seats.push(q[0], K.tops[i + 1], q[1], o.yaw + (h(n, 2) < .6 ? 0 : Math.PI)); }
        o.K = K;
      }
      const inside = roomsAt.get(Math.round(o.x * 4) * 100003 + Math.round(o.z * 4));
      if (inside) for (const e of inside) if (e.stuff === 'tv_on') {
        const q = at(e.x, e.z), yaw = o.yaw + (e.yaw || 0), Z = (H.zones || []).find(z => e.x >= z[1] && e.x <= z[3] && e.z >= z[2] && e.z <= z[4]), px = e.x + Math.sin(e.yaw || 0) * .95, pz = e.z + Math.cos(e.yaw || 0) * .95;
        const r = Z ? Math.max(.7, Math.min(px - Z[1], Z[3] - px, pz - Z[2], Z[4] - pz) + .1) : 1.4, m = at(px, pz); tvs.push(q[0] + Math.sin(yaw) * .3, q[1] + Math.cos(yaw) * .3, m[0], m[1], Math.min(2, r), H.h, o.own);
      }
      for (const d of H.doors) { const q = at(d.x, d.z); doors.push({ x: q[0], z: q[1], shut: o.yaw + (d.yaw || 0), part: d.leaf || 'leaf_house', open: 0, b }); }
    }
    // only doors nobody shut: their leaf is a thing of the block, turned away from its frame
    const stand = []; for (const it of b.items) if (/leaf_/.test(it.part.name)) for (let i = 0, v = it.data; i < v.length; i += 8) for (const d of doors) if (d.part === it.part.name && near2(d.x, d.z, X0 + v[i], Z0 + v[i + 2], .06) && Math.abs(turnTo(d.shut, v[i + 4])) > .5) { d.open = v[i + 4]; stand.push(d); break; }
    // what glows in windows upstairs, and the smoke of houses with somebody in them
    for (const t of b.tied) {
      const k = t.part.indexOf('_lit_'); if (k < 0) continue; const id = t.part.slice(0, k), H = P.HOUSES.get(id), G = shapes.lits.get(t.part); if (!H) continue; const [x, y, z, , yaw, tx, tz, own] = t.at, c = Math.cos(yaw), s = Math.sin(yaw);
      if (G && Math.abs(tx) + Math.abs(tz) < .012) for (let i = 0; i < G.length; i += 7) { windows.push(X0 + x + G[i] * c + G[i + 2] * s, y + G[i + 1], Z0 + z + G[i + 2] * c - G[i] * s, yaw + G[i + 3], G[i + 4], G[i + 5], G[i + 6], P.hash(Math.round((X0 + x) * 4 + i), Math.round((Z0 + z) * 4), 77, 3)); ofWindow.push(t); }
      const K = shapes.houses.get(id); if (K && K.pot && own < .55) { columns.push(X0 + x + K.pot[0] * c + K.pot[2] * s, K.pot[1], Z0 + z + K.pot[2] * c - K.pot[0] * s, 1.5 + own, .75, own); ofColumn.push(t); }
    }
    // papers and leaves: they lie along the kerbs, where the gutter runs, and a few in the road
    if (!P.isUnder(b.z0 + 64)) for (const s of P.sides(b)) {
      if (!s.kind || s.kind === 'rail' || s.kind === 'motorway') continue; const many = b.id === 'park' || b.id === 'allot' ? 34 : 20;
      for (let i = 0; i < many; i++) { const k = n++, d = h(k, 1) < .7 ? s.half - .15 - h(k, 2) * h(k, 2) * 1.1 : s.half * (h(k, 2) * .8), p = s.at(3 + h(k, 3) * 122, d), kind = h(k, 4) < (many > 20 ? .12 : .4) ? (h(k, 5) < .6 ? 0 : 2) : 1; papers.push(X0 + p.x, Z0 + p.z, h(k, 6) * TAU, h(k, 7), Math.cos(p.yaw), -Math.sin(p.yaw), .3 + h(k, 8) * (kind === 1 ? .8 : 1.7), kind); }
    }
    return { b, windows: Float32Array.from(windows), looked: new Float64Array(windows.length / 8).fill(-99), ofWindow, columns: Float32Array.from(columns), ofColumn, drips: Float32Array.from(drips), seats: Float32Array.from(seats), tvs: Float32Array.from(tvs), papers: Float32Array.from(papers), doors: stand, movers };
  }

  function life(env) {
    const { THREE, TSL, scene, plain } = env;
    const { Fn, If, attribute, property, varyingProperty, positionGeometry, positionLocal, normalLocal, uv, vec2, vec3, vec4, float, int, mix, sin, cos, abs, max, min, exp, sqrt, floor, smoothstep, step, select, texture, textureLevel, varying, uniform, uniformArray, fract, length, reference } = TSL;
    const group = new THREE.Group(); group.name = 'town-life'; if (scene) scene.add(group);
    let quality = TIERS[env.quality] ? env.quality : 'high', tier = TIERS[quality], world = null, loaded = false, loading = null, self = null, rnd = numbers(Date.now()); const R = (a, b) => a + rnd() * (b - a);

    /* ---------- what every shader reads ---------- */
    const vector = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
    const clockV = vector(), eyeV = new THREE.Vector3(), windV = vector(.86, .5), driftV = vector(), airV = vector(), originV = new THREE.Vector3();
    const uClock = uniform(clockV), uEye = uniform(eyeV), uWind = uniform(windV), uDrift = uniform(driftV), uAir = uniform(airV), uOrigin = uniform(originV);   // uClock: seconds, roll 0..1, how far moths scatter; uAir: how thick the mist is, 1 in the tunnels
    const lampV = Array.from({ length: MAX.lamps }, () => vector(0, -9, 0, 0)), lampC = Array.from({ length: MAX.lamps }, () => vector()), fireV = Array.from({ length: FIRES }, () => vector(0, -9, 0, 0)), uLamp = uniformArray(lampV, 'vec4'), uLampC = uniformArray(lampC, 'vec4'), uFire = uniformArray(fireV, 'vec4');
    const T = uClock.x, ROLL = uClock.y, highp = TSL.highpModelViewMatrix || TSL.modelViewMatrix, beat = (P.live || live)(TSL);
    const fogColor = reference('color', 'color', scene.fog), fogDensity = reference('density', 'float', scene.fog), clear = (d, thin = 1) => { const k = d.mul(fogDensity).mul(thin); return exp(k.mul(k).negate()); };
    const fall = (a, b, v) => float(1).sub(smoothstep(a, b, v)), flat = (node, name) => varying(node, name).setInterpolation('flat'), hash1 = v => fract(sin(v).mul(43758.547));
    const field = fieldTexture(THREE), blank = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; })();
    const lightA = plain && plain.light ? plain.light.a : blank, lightB = plain && plain.light ? plain.light.b : blank, maskB = plain && plain.masks ? plain.masks.b : blank;
    // The lamplight on the ground there, as light.js keeps it (its square root, a quarter), as strong as the lit things show it.
    const lamplight = a => a.xyz.mul(a.xyz).mul(36), lampAt = xz => lamplight(textureLevel(lightA, xz.div(WINDOW), 0));
    // Repeats a box of things round the eye: base 0..1, size and what has drifted by in metres. Metres from the eye.
    const round = (base, size, drift) => fract(base.mul(size).add(drift).sub(uEye.xz).div(size).add(.5)).sub(.5).mul(size);
    // A television's light: one picture after another, each with its own brightness, and a restless tremble.
    const screen = s => { const a = T.mul(.9).add(s.mul(31)), cut = hash1(floor(a.add(sin(a.mul(.7)).mul(.8))).add(s.mul(7))), fast = hash1(floor(T.mul(9)).add(s.mul(91))); return cut.mul(.6).add(fast.mul(.16)).add(sin(T.mul(2.3).add(s.mul(40))).mul(.1)).add(.22).max(.06); };
    const tell = (what, x, y, z) => { if (self.hear) self.hear(what, x, y, z); };

    /* ---------- draws ---------- */
    const meshes = [], attr = (g, name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.window = { start: 0, count: 0 }; g.setAttribute(name, a); return a; };
    // Marks elements from .. from + n for upload (one window an attribute: the smallest that holds all that changed).
    function push(a, from, n) {
      if (n <= 0) return; const w = a.window, k = a.itemSize, s = from * k, e = s + n * k;
      if (a.updateRanges.length) { const end = Math.max(w.start + w.count, e); w.start = Math.min(w.start, s); w.count = end - w.start; } else { w.start = s; w.count = e - s; a.updateRanges.push(w); }
      a.needsUpdate = true;
    }
    function draw(name, geometry, material, order) {
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.Mesh(geometry, material); m.name = material.name = 'town-life-' + name; material.customProgramCacheKey = () => 'town-life-' + name; m.raycast = () => {};
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); meshes.push(m);
      m.userData.drawn = false; m.onAfterRender = () => { m.userData.drawn = true; };   // (shown until it has been drawn once, so that its pipeline exists)
      return m;
    }
    const count = (d, n) => { d.n = n; d.mesh.geometry.instanceCount = n; };
    // Colour already carries its own cover (alpha 0 adds light, alpha 1 hides what is behind), so one draw holds both kinds.
    const veil = more => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...more }); m.lights = false; return m; };
    // (0, 0: eight sides round a circle; its uv are the corners of the square round it, two and two the same)
    const eight = () => { const t = Math.SQRT2 / 2 - .5, at = [[.5, t], [t, .5], [-t, .5], [-.5, t], [-.5, -t], [-t, -.5], [t, -.5], [.5, -t]], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x, y, 0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.flatMap(() => [0, 0, 1]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x > 0 ? 1 : 0, y > 0 ? 1 : 0]), 2)); g.setIndex([1, 2, 5, 1, 5, 6, 0, 1, 6, 0, 6, 7, 2, 3, 4, 2, 4, 5]); return g; };
    const card = (nx, ny) => { const g = nx ? new THREE.PlaneGeometry(1, 1, nx, ny) : eight(), o = new THREE.InstancedBufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('uv', g.attributes.uv); o.setIndex(g.index); o.instanceCount = 0; return o; };
    const near = m => { m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz; return m; };
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4');
    const sheet = (name, n, nx, ny, order, material) => { const g = card(nx, ny), a = attr(g, 'iA', n), b = attr(g, 'iB', n), c = attr(g, 'iC', n), d = { a, b, c, A: a.array, B: b.array, C: c.array, n: 0, mesh: null }; d.mesh = draw(name, g, material(g), order); return d; };
    const set = (d, i, a0, a1, a2, a3, b0, b1, b2, b3, c0, c1, c2, c3) => { const o = i * 4, { A, B, C } = d; A[o] = a0; A[o + 1] = a1; A[o + 2] = a2; A[o + 3] = a3; B[o] = b0; B[o + 1] = b1; B[o + 2] = b2; B[o + 3] = b3; C[o] = c0; C[o + 1] = c1; C[o + 2] = c2; C[o + 3] = c3; };
    // The way to the right of somebody who looks at a thing that stands at xz (in the ground's plane).
    const right = xz => { const w = xz.sub(uEye.xz), l = length(w).max(.001); return vec2(w.y.negate(), w.x).div(l); };

    /* ---------- the air: mist, steam, smoke ---------- */
    // iC.x: kind.
    //   sheet   iA: place in its box 0..1, half its length, height over the ground; iB: turn, seed, how wet it must be
    //   bank    iA: place in its box 0..1, half its width, height; iB: -, seed, how wet it must be
    //   column  iA: x, y, z, height; iB: how wide above, seed, how thick, 0 steam .. 1 smoke
    let air = null; const BOX = 104, FAR = 208, AIR = MAX.mist + MAX.banks + MAX.columns;
    function makeAir() {
      air = sheet('air', AIR, 6, 10, 4, () => {
        const m = near(veil()), vP = varyingProperty('vec3', 'vAirAt'), vQ = varyingProperty('vec2', 'vAirIn'), vF = varyingProperty('vec4', 'vAirForm'), vS = varyingProperty('vec3', 'vAirShow'), vT = varyingProperty('vec4', 'vAirTone'), kind = flat(vec2(iC.x, iB.w), 'vAirKind');
        m.positionNode = Fn(() => {
          const u = positionGeometry.x.mul(2), v = uv().y, at = vec3(iA.xyz).toVar(), q = vec2(0).toVar(), form = vec4(0).toVar(), show = vec3(0).toVar();
          If(iC.x.lessThan(1.5), () => {
            const lies = iC.x.lessThan(.5), rel = round(iA.xy, select(lies, float(BOX), float(FAR)), uDrift.xy).toVar(), mid = uEye.xz.add(rel).toVar(), wet = textureLevel(maskB, mid.div(WINDOW), 0);
            // it keeps to water, to grass, and to where the ground lies low by its own number
            const thick = smoothstep(iB.z.sub(.35), iB.z.add(.35), wet.r.mul(.7).add(wet.g.mul(.36)).add(uAir.x)).toVar(), c = cos(iB.x), s = sin(iB.x), far = length(rel);
            const ax = u.mul(iA.z), az = v.sub(.5).mul(iA.z).mul(1.1), r = right(mid);
            at.assign(select(lies, vec3(mid.x.add(ax.mul(c)).add(az.mul(s)), iA.w, mid.y.add(az.mul(c)).sub(ax.mul(s))), vec3(mid.x.add(r.x.mul(u).mul(iA.z)), v.mul(iA.w).sub(.1), mid.y.add(r.y.mul(u).mul(iA.z)))));
            q.assign(select(lies, at.xz.div(17), vec2(u.mul(iA.z).div(17).add(iB.y.mul(9)), v.mul(iA.w).div(8))).add(uDrift.zw));
            form.assign(select(lies, vec4(1.5, .12, .75, 1), vec4(1.35, .16, .9, 0))); show.assign(vec3(thick.mul(select(lies, fall(38, 51, far), fall(76, 98, far).mul(smoothstep(14, 26, far)))), 1, 0));
            at.assign(select(show.x.greaterThan(.002), at, vec3(mid.x, -9, mid.y)));                     // (one that shows nothing is a point under the ground)
          }).Else(() => {
            const t = v.pow(1.25), s = iB.y.mul(17.3), away = length(iA.xz.sub(uEye.xz)), wide = mix(iB.x.mul(.18).add(.1), iB.x, t.pow(.75)), bend = t.pow(1.6).mul(iA.w).mul(.55), sway = sin(t.mul(6).sub(T.mul(.7)).add(s)).mul(t).mul(wide).mul(.35), r = right(iA.xz);
            at.addAssign(vec3(uWind.x.mul(bend).add(r.x.mul(u.mul(wide).add(sway))), t.mul(iA.w), uWind.y.mul(bend).add(r.y.mul(u.mul(wide).add(sway)))));
            q.assign(vec2(u.mul(.24).add(s), TSL.log2(t.mul(9).add(1)).mul(.62).sub(T.mul(mix(float(.24), float(.13), iB.w)))));
            form.assign(vec4(1.9, t.mul(.42).add(.02), .62, 0)); show.assign(vec3(iB.z.mul(smoothstep(0, .08, t)).mul(fall(.35, 1, t)).mul(smoothstep(.8, 3, away)), 0, t));
          });
          vP.assign(at); vQ.assign(q); vF.assign(form); vS.assign(show);
          // its own colour, and how much of that the air before it lets through: both change so slowly that a corner's worth will do
          const cold = fogColor.mul(1.3).add(vec3(.02, .032, .037)); vT.assign(vec4(select(iC.x.greaterThan(1.5), mix(cold.mul(1.5).add(vec3(.02, .03, .034)), vec3(.03, .035, .036), iB.w), cold), clear(length(at.sub(uEye)), .8))); return at;
        })();
        const across = varying(positionGeometry.xy.mul(2), 'vAirAcross');
        // Most of a card shows nothing: its corners, what is too near, what the noise tears away, what a wall cuts off. So each
        // step asks first what the one before has left, and the light's pictures, the dearest, are read for what can be seen only.
        m.colorNode = Fn(() => {
          const p = vP, k = kind.x, column = k.greaterThan(1.5), way = uEye.sub(p).toVar(), dist = length(way).toVar(), slant = abs(way.y).div(dist).toVar(), dx = TSL.dFdx(vQ).toVar(), dy = TSL.dFdy(vQ).toVar(), out = vec4(0).toVar();
          const core = float(1).sub(across.x.mul(across.x)).sub(across.y.mul(across.y).mul(vF.w.max(select(column, float(0), float(.35))))).toVar();
          // lying mist: there is none before one's eyes, and seen from its edge it is no line
          const there = vS.x.mul(select(column, float(1), select(k.lessThan(.5), smoothstep(.006, .075, slant).mul(smoothstep(1.6, 7, dist)).mul(.62), fall(.35, 1, across.y.mul(.5).add(.5)).mul(smoothstep(8, 20, dist)).mul(.3)))).toVar();
          If(core.greaterThan(0).and(there.greaterThan(.002)), () => {
            const big = texture(field, vQ).grad(dx, dy).toVar(), fine = texture(field, vQ.mul(2.6).add(big.r.mul(.22)).sub(uDrift.zw.mul(1.4))).grad(dx.mul(2.7), dy.mul(2.7)).toVar(), n = select(column, big.b.mul(.5).add(fine.b.mul(.5)), big.r.mul(.62).add(fine.g.mul(.38))).toVar();
            const body = smoothstep(0, vF.z, core.mul(1.1).add(n.sub(.6).mul(vF.x)).sub(vF.y)).mul(core.mul(3).clamp(0, 1)).toVar();
            // (it is as thick as the way through it is long)
            const cover = select(k.lessThan(.5), float(1).sub(exp(body.mul(-.1).div(max(slant, .05)))), body).mul(there).toVar();
            If(cover.greaterThan(.003), () => {
              // nothing of it stands in a house: under a roof it ends, and thins out before a wall, or it would be cut off there
              const inB = textureLevel(lightB, p.xz.div(WINDOW), 0).toVar(), ends = y => fall(.1, .9, y.mul(16).sub(p.y));
              If(column.not(), () => { cover.mulAssign(ends(inB.z)); If(cover.greaterThan(.003), () => { const to = way.xz.div(dist), roof = m => ends(textureLevel(lightB, p.xz.sub(to.mul(m)).div(WINDOW), 0).z); cover.mulAssign(roof(.7).add(roof(1.8)).add(roof(3.2)).div(3)); }); });
              If(cover.greaterThan(.003), () => {
                const inA = textureLevel(lightA, p.xz.div(WINDOW), 0).toVar(), falters = float(1).toVar(); If(inB.w.greaterThan(.002), () => { falters.assign(mix(float(1), beat(vec3(p.x, 0, p.z).add(uOrigin)), inB.w)); });
                const above = p.y.sub(inA.w.mul(16)).max(0), lit = lamplight(inA).mul(falters).div(above.mul(above).mul(.6).add(1)).toVar(), tone = vT.rgb.mul(n.mul(.7).add(.65)).toVar(), share = float(.36).toVar();
                // (only smoke and steam rise out of the lamps' reach, and only smoke comes from a fire)
                If(column, () => { const burns = step(.98, kind.y); share.assign(mix(float(.3), float(.09), burns)); lit.mulAssign(fall(6, 11, p.y)); tone.addAssign(vec3(.55, .13, .02).mul(fall(.0, .16, vS.z)).mul(burns)); });
                tone.addAssign(lit.mul(share).mul(n.mul(.5).add(.75)).div(max(max(lit.r, lit.g), lit.b).mul(.6).add(1)));        // (it takes the lamps' colour, never more light than it can hold)
                out.assign(vec4(mix(fogColor, tone, vT.w).mul(cover), cover));
              });
            });
          });
          TSL.Discard(out.a.lessThanEqual(0)); return out;
        })();
        return m;
      });
      const deal = numbers(311);
      for (let i = 0; i < MAX.mist; i++) seeds.push([(i * .7548777 + .13) % 1, (i * .5698403 + .71) % 1, 11 + deal() * 9, .22 + (i % 5) * .19 + deal() * .1, deal() * 3.1, deal(), .3 + (i * .618034 % 1) * .8, 0, SHEET]);
      for (let i = 0; i < MAX.banks; i++) seeds.push([(i * .7548777 + .41) % 1, (i * .5698403 + .27) % 1, 13 + deal() * 10, 2.4 + deal() * 2.4, 0, deal(), .45 + (i * .618034 % 1) * .7, 0, BANK]);
      arrangeAir();
    }
    const seeds = []; let columnsFrom = 0;
    function arrangeAir() {
      let n = 0; const lay = (from, many) => { for (let i = 0; i < many; i++) { const s = seeds[from + i]; set(air, n++, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], 0, 0, 0); } };
      lay(0, tier.mist); lay(MAX.mist, tier.banks); columnsFrom = n; for (let i = 0; i < tier.columns; i++) set(air, n++, 0, -9, 0, 0, 0, 0, 0, 0, COLUMN, 0, 0, 0);
      count(air, n); for (const a of [air.a, air.b, air.c]) push(a, 0, n);
    }

    /* ---------- glows ---------- */
    // Light with no body, all of it added. iA: x, y, z, size; iB: colour, seed; iC: kind and three numbers of its own:
    //   cone: half its width at the foot, how `live`, -      pool: 1 a television's      ring: period, falls for, -
    //   eyes: 0..1 open      flame: its share      halo: 1 a television's
    let glows = null; const GLOWS = MAX.cones + MAX.drips + MAX.loot * 2 + MAX.tvs * 3 + FIRES * 6 + 2; let eyesAt = 0;
    function makeGlows() {
      const wide = down => down.mul(.9).add(.05);      // of a cone: how much of its card the haze takes up, so far below the lamp
      glows = sheet('glows', GLOWS, 0, 0, 5, () => {
        const m = near(veil()), k = iC.x, ROUND = k.greaterThan(.5).and(k.lessThan(1.5)).or(k.greaterThan(2.5).and(k.lessThan(5.5))), away = length(iA.xz.sub(uEye.xz)), flatly = k.greaterThan(3.5).and(k.lessThan(5.5)), what = flat(vec2(k, iB.w), 'vGlowKind'), vL = varyingProperty('vec3', 'vGlowLight');
        // Nothing is laid over the picture that shows nothing: what is round has eight sides, a cone is as wide as its haze is.
        const square = uv().sub(.5), q = select(ROUND, positionGeometry.xy, vec2(square.x.mul(select(k.lessThan(.5), wide(float(.5).sub(square.y)), float(1))), square.y)), place = varying(q.add(.5), 'vGlowAt');
        const age = fract(T.div(iC.y.max(.01)).add(iB.w)).mul(iC.y).sub(iC.z);       // (of a ring: seconds since its drop fell)
        m.positionNode = Fn(() => {
          const at = vec3(iA.xyz).toVar(), r = right(iA.xz), light = vec3(iB.xyz).toVar();
          If(k.lessThan(.5), () => {                 // hangs from the lamp's head, wider below
            at.addAssign(vec3(r.x.mul(q.x).mul(iC.y).mul(2), q.y.mul(iA.w), r.y.mul(q.x).mul(iC.y).mul(2))); light.mulAssign(mix(float(1), beat(vec3(iA.x, 0, iA.z).add(uOrigin)), iC.z).mul(smoothstep(2.2, 7, away)).mul(fall(46, 62, away)).mul(clear(away)));
          }).ElseIf(k.greaterThan(4.5).and(k.lessThan(5.5)), () => {   // a ring runs out over the wet
            const size = sqrt(age.max(0)).mul(.34).add(.02), on = step(0, age).mul(fall(.18, .8, age)); at.addAssign(vec3(q.x.mul(size), 0, q.y.mul(size))); light.assign(lampAt(iA.xz).mul(.05).add(fogColor.mul(.5)).mul(on).mul(fall(14, 24, away)));
          }).ElseIf(flatly, () => { at.addAssign(vec3(q.x.mul(iA.w).mul(2), 0, q.y.mul(iA.w).mul(2))); light.mulAssign(screen(iB.w).mul(clear(away)));
          }).Else(() => {
            const tall = select(k.lessThan(1.5), float(1), select(k.lessThan(2.5), float(3.4), select(k.lessThan(3.5), float(1), select(k.lessThan(6.5), float(.5), float(1.7))))), flick = sin(T.mul(9.1).add(iB.w.mul(40))).mul(.16).add(sin(T.mul(14.7).add(iB.w.mul(70))).mul(.12)).add(.8), burn = select(k.greaterThan(6.5), flick, float(1));
            at.addAssign(vec3(r.x.mul(q.x).mul(iA.w), q.y.add(select(k.greaterThan(6.5), float(.5), float(0))).mul(iA.w).mul(tall).mul(burn), r.y.mul(q.x).mul(iA.w)));
            // (what shines over supplies goes out as one comes up to it: by then one sees the thing itself)
            light.mulAssign(select(k.lessThan(1.5), mix(float(1), screen(iB.w), iC.y), select(k.lessThan(3.5), smoothstep(1.6, 6, away), select(k.lessThan(6.5), iC.y, float(1)))).mul(clear(away)));
          });
          // (one that is out, or gone in the mist, is a point)
          vL.assign(light); return select(max(max(light.x, light.y), light.z).lessThan(1e-4), iA.xyz, at);
        })();
        m.colorNode = Fn(() => {
          const v = place, p = v.sub(.5).mul(2).toVar(), r = length(p), edge = float(1).sub(r).max(0).toVar(), kind = what.x, s = what.y, out = float(0).toVar(), tint = vec3(1).toVar();
          If(kind.lessThan(.5), () => {
            // the air under a lamp: brightest at its head, dust and drizzle slowly turning in it
            const down = float(1).sub(v.y), x = p.x.div(wide(down)), n = textureLevel(field, vec2(p.x.mul(.2).add(s.mul(5)).add(T.mul(.008)), down.mul(.42).sub(T.mul(.02))), 0), body = float(1).sub(x.mul(x)).max(0);
            out.assign(body.mul(body).mul(float(1).div(down.mul(5.5).add(.55))).mul(fall(.35, 1, down)).mul(smoothstep(0, .03, down)).mul(n.r.mul(.8).add(n.g.mul(.5)).add(.25)).mul(.11));
          }).ElseIf(kind.lessThan(1.5), () => { out.assign(edge.mul(edge).mul(.4).add(edge.pow(6)));
          }).ElseIf(kind.lessThan(2.5), () => {      // over supplies: a thread of dust in a light that has no lamp ...
            const motes = textureLevel(field, vec2(p.x.mul(.09).add(s), v.y.mul(.55).sub(T.mul(.03)).add(s)), 0).b; out.assign(float(1).sub(abs(p.x)).max(0).pow(2.4).mul(fall(-.7, 1, p.y)).mul(smoothstep(-1, -.8, p.y)).mul(motes.mul(motes).mul(1.5).add(.2)).mul(.34));
          }).ElseIf(kind.lessThan(3.5), () => {      // ... and a spark that comes and goes: it has no arms
            out.assign(edge.pow(7).mul(1.2).add(edge.pow(2.5).mul(.1)).mul(sin(T.mul(1.9).add(s.mul(30))).max(0).pow(5).add(.14)));
          }).ElseIf(kind.lessThan(4.5), () => { out.assign(float(1).div(r.mul(r).mul(7).add(1)).mul(smoothstep(0, .55, edge)));
          }).ElseIf(kind.lessThan(5.5), () => { out.assign(smoothstep(.62, .84, r).mul(fall(.84, 1, r)).add(smoothstep(.2, .4, r).mul(fall(.4, .56, r)).mul(.4)));
          }).ElseIf(kind.lessThan(6.5), () => {      // a cat's, or whatever sits that low: two discs that hold the light, slit
            const e = vec2(abs(p.x).sub(.56).mul(2.6), p.y.mul(1.3).add(abs(p.x).sub(.56).mul(.5))), l = length(e), slit = fall(.0, .14, abs(e.x)).mul(fall(.35, .75, abs(e.y))); out.assign(fall(.34, .52, l).mul(float(1).sub(slit.mul(.85))).mul(1.4).add(fall(.3, 1.1, l).pow(2).mul(.12)));
          }).Else(() => {
            // a low fire's tongue
            const n = textureLevel(field, vec2(p.x.mul(.16).add(s.mul(7)), v.y.mul(.3).sub(T.mul(.55))), 0), x = p.x.add(n.r.sub(.5).mul(1.6).mul(v.y)), body = float(1).sub(abs(x).div(mix(float(.72), float(.12), smoothstep(0, .95, v.y)))), f = body.add(n.a.sub(.75).mul(v.y.mul(1.5).add(.4))).sub(v.y.mul(v.y).mul(.5)).max(0).mul(smoothstep(0, .12, v.y));
            out.assign(f); tint.assign(mix(vec3(.55, .05, .003), mix(vec3(1.5, .34, .025), vec3(2.6, 1.2, .2), smoothstep(.5, 1, f)), smoothstep(.1, .55, f)));
          });
          return vec4(vL.mul(tint).mul(out), 0);
        })();
        return m;
      });
    }

    /* ---------- small things: moths, drops, embers ---------- */
    // iC.x: kind.  moth  iC.y: which lamp      ember  iC.y: which fire; both: iA, iB eight numbers of its own
    //              drop  iA: x, y, z, phase; iB: period, seconds it falls
    let motes = null; const MOTES = MAX.moths * MAX.lamps + MAX.drips + MAX.embers * FIRES; let dropsFrom = 0;
    function makeMotes() {
      motes = sheet('motes', MOTES, 1, 1, 7, () => {
        const m = veil(), off = property('vec3', 'townMoteOff'), vC = varyingProperty('vec4', 'vMote'), what = flat(iC.x, 'vMoteKind'), pixel = d => d.mul(2).div(TSL.cameraProjectionMatrix.element(int(1)).y.mul(TSL.screenSize.y.max(1)));   // metres one pixel covers at d
        m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz.add(off);
        m.positionNode = Fn(() => {
          const k = iC.x, q = positionGeometry.xy.mul(2), at = vec3(0).toVar(), size = vec2(0).toVar(), col = vec4(0).toVar();
          If(k.lessThan(.5), () => {
            // round and round the lamp; when the roll is called they are thrown off it
            const l = uLamp.element(int(iC.y.add(.5))), c = uLampC.element(int(iC.y.add(.5))), t = T.mul(iB.x.mul(2.2).add(1.7)).add(iA.w.mul(60)), wild = uClock.z, r = iB.y.mul(iB.y).mul(.62).add(.14).mul(wild.mul(5).add(1));
            at.assign(l.xyz.add(vec3(sin(t).add(sin(t.mul(2.7).add(1)).mul(.45)), sin(t.mul(1.31).add(iB.z.mul(9))).mul(.7).sub(.12).add(wild.mul(iB.z).mul(1.5)), cos(t.mul(.87).add(2)).add(cos(t.mul(3.1)).mul(.4))).mul(r)));
            const flap = abs(sin(T.mul(31).add(iA.w.mul(50)))).mul(.8).add(.2), s = iB.w.mul(.013).add(.014), on = l.w.mul(fall(26, 36, length(l.xz.sub(uEye.xz)))); size.assign(vec2(s.mul(flap), s).mul(step(.01, on)));
            col.assign(vec4(c.xyz.mul(float(.9).div(r.mul(r).mul(2.2).add(.5))).add(fogColor.mul(2)).mul(on), on.mul(.9)));
          }).ElseIf(k.lessThan(1.5), () => {
            // it swells under the edge, lets go, falls
            const c = fract(T.div(iB.x).add(iA.w)).mul(iB.x), fell = iB.y, hangs = step(fell, c), swell = smoothstep(iB.x.mul(.55), iB.x, c), speed = c.mul(9.8), away = length(iA.xz.sub(uEye.xz));
            at.assign(vec3(iA.x, select(c.lessThan(fell), iA.y.sub(c.mul(c).mul(4.9)), iA.y), iA.z)); size.assign(mix(vec2(.0045, speed.mul(.008).add(.008)), vec2(.007).mul(swell), hangs).mul(step(away, 26)));
            const light = lampAt(iA.xz).mul(.55).add(fogColor.mul(5)); col.assign(vec4(light, .35).mul(fall(18, 26, away)));
          }).Else(() => {
            const f = uFire.element(int(iC.y.add(.5))), age = fract(T.mul(iB.x.mul(.13).add(.12)).add(iA.w)), a0 = iA.x.mul(6.283), up = age.pow(.85).mul(iB.y.mul(4).add(2)), curl = vec2(sin(up.mul(1.4).add(iB.z.mul(20)).add(T)), cos(up.mul(1.2).add(iB.w.mul(20)).sub(T.mul(.9)))).mul(age.mul(.6).add(.05));
            const xz = f.xz.add(vec2(cos(a0), sin(a0)).mul(iA.y.mul(.8))).add(curl).add(uWind.xy.mul(age.mul(age).mul(2.6))); at.assign(vec3(xz.x, f.y.add(up), xz.y)); size.assign(vec2(iB.w.mul(.007).add(.005)).mul(f.w));
            col.assign(vec4(mix(vec3(9, 3, .5), vec3(2.2, .2, .012), age).mul(fall(.5, 1, age)).mul(smoothstep(0, .05, age)).mul(sin(T.mul(iB.x.mul(20).add(9)).add(iA.w.mul(70))).mul(.3).add(.7)).mul(f.w), .1));
          });
          const view = length(at.sub(uEye)), least = pixel(view).mul(.55), grown = max(size, vec2(least).mul(step(1e-5, size.x))), thin = size.x.mul(size.y).div(grown.x.mul(grown.y).max(1e-9)).clamp(.05, 1);
          off.assign(vec3(q.mul(grown), 0)); vC.assign(col.mul(thin).mul(clear(view)).mul(smoothstep(.35, 1, view))); return at;
        })();
        m.colorNode = Fn(() => {
          const q = uv().mul(2).sub(1), r = q.length(), wing = fall(.7, 1, length(vec2(abs(q.x).sub(.48).mul(1.9), q.y.sub(abs(q.x).mul(.35)).mul(1.35)))); return vC.mul(select(what.lessThan(.5), wing, fall(.35, 1, r)));
        })();
        return m;
      });
      arrangeMotes();
    }
    function arrangeMotes() {
      const deal = numbers(33); let n = 0; const lay = (kind, many, slots) => { for (let i = 0; i < many; i++) set(motes, n++, deal(), deal(), deal(), deal(), deal(), deal(), deal(), deal(), kind, i % slots, 0, 0); };
      lay(MOTH, tier.moths * tier.lamps, tier.lamps); lay(EMBER, tier.embers * FIRES, FIRES); dropsFrom = n; for (let i = 0; i < tier.drips; i++) set(motes, n++, 0, -9, 0, 0, 1, 0, 0, 0, DROP, 0, 0, 0);
      count(motes, n); for (const a of [motes.a, motes.b, motes.c]) push(a, 0, n);
    }

    /* ---------- windows ---------- */
    // A card a finger before what glows in a window. iA: x, y (its sill), z, yaw; iB: width, height, seed, kind; iC:
    //   figure   how much of it is there, how far it has turned, metres out of the middle, how its eyes catch the light
    //   dark     how dark      flick   -      curtain   how far it is drawn aside
    let panes = null;
    function makePanes() {
      panes = sheet('panes', MAX.panes, 1, 1, 3, () => {
        const m = near(veil({ side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 })), c = cos(iA.w), s = sin(iA.w), at = vec2(positionGeometry.x.mul(iB.x), uv().y.mul(iB.y)), off = flat(iC, 'vPaneNow'), own = flat(vec3(iB.zw, iB.y), 'vPaneOwn'), q = varying(at, 'vPaneAt'), wide = flat(iB.x, 'vPaneWide'), away = varying(length(iA.xz.sub(uEye.xz)), 'vPaneAway');
        m.positionNode = vec3(iA.x.add(at.x.mul(c)), iA.y.add(at.y), iA.z.sub(at.x.mul(s)));
        m.colorNode = Fn(() => {
          const kind = own.y, seed = own.x, high = own.z, col = vec3(0).toVar(), cover = float(0).toVar(), px = away.mul(.0011);
          If(kind.lessThan(.5), () => {
            // head and shoulders of somebody who stands a step back from the glass: a shadow, softer the further back
            const top = min(high.sub(.07), float(.99)).add(seed.sub(.5).mul(.09)), y = top.sub(q.y), turn = off.y, thin = sin(turn.mul(3.1416)).mul(.36).oneMinus(), lean = sin(T.mul(.37).add(seed.mul(50))).mul(.011).mul(y.oneMinus().max(0)), x = q.x.sub(off.z).sub(lean).toVar();
            const skull = y.sub(.125).div(.125), head = sqrt(float(1).sub(skull.mul(skull)).max(0)).mul(.083).mul(thin.mul(.3).add(.7)), cap = step(.72, fract(seed.mul(7.7))).mul(smoothstep(.02, .035, y)).mul(fall(.07, .085, y)).mul(.028), s1 = smoothstep(.225, .345, y), trunk = mix(float(.05), float(.2).mul(thin), s1).add(smoothstep(.34, .8, y).mul(.025)).mul(smoothstep(.17, .2, y));
            // (half turned away the face stands before the neck)
            const nose = sin(turn.mul(3.1416)).mul(.03), d = max(head.add(cap).sub(abs(x.sub(nose.mul(fall(.24, .28, y))))), trunk.sub(abs(x))), blur = fract(seed.mul(3.3)).mul(.024).add(.009).max(px);
            cover.assign(smoothstep(blur.negate(), blur, d).mul(off.x).mul(.96)); col.assign(vec3(.011, .009, .007));
            const eyes = fall(.004, float(.009).max(px.mul(.8)), length(vec2(abs(x).sub(.03), y.sub(.115)))); col.addAssign(vec3(1, .86, .6).mul(eyes).mul(off.w).mul(.75));
          }).ElseIf(kind.lessThan(1.5), () => { cover.assign(off.x); col.assign(vec3(.006, .010, .012).mul(q.y.div(high).mul(1.6).add(.6)));
          }).ElseIf(kind.lessThan(2.5), () => { cover.assign(float(1).sub(screen(seed).min(1)).mul(.86).mul(off.x));
          }).Else(() => {
            // two fingers move it from the side, wait, and let it fall
            const side = select(seed.lessThan(.5), float(-1), float(1)), u = q.x.mul(side).add(wide.mul(.5)), hem = wide.mul(.19).add(off.x.mul(wide).mul(.24).mul(sin(q.y.div(high).mul(2.6).add(.3)))).add(sin(q.y.mul(6).add(T.mul(2.4))).mul(.012).mul(off.x)), fold = sin(u.div(hem.max(.05)).mul(19)).mul(.3).add(.7);
            cover.assign(fall(-.006, .006, u.sub(hem)).mul(smoothstep(0, .15, off.y))); col.assign(vec3(.30, .145, .05).mul(fold).mul(q.y.div(high).mul(.5).add(.45)));
          });
          return vec4(mix(fogColor, col, clear(away, .6)).mul(cover), cover);
        })();
        return m;
      });
    }

    /* ---------- papers and leaves ---------- */
    // They lie wet on the road. When a breath of wind comes, a few let go, slide a little, and stop. iA: x, z, turn, seed;
    // iB: the way they slide, how far, kind (0 a sheet of newspaper, 1 a leaf, 2 a wrapper); iC.x: 1: placed by hand (the one that follows).
    let papers = null;
    function makePapers() {
      const g = card(3, 4), a = attr(g, 'iA', MAX.papers + 1), b = attr(g, 'iB', MAX.papers + 1), c = attr(g, 'iC', MAX.papers + 1), m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: .5 });
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
      const kind = iB.w, seed = iA.w, breath = T.mul(.045).add(seed.mul(9)), k = floor(breath), f = fract(breath), moves = smoothstep(0, .045, f), at0 = hash1(k.mul(12.9).add(seed.mul(311))), at1 = hash1(k.add(1).mul(12.9).add(seed.mul(311))), go = select(iC.x.greaterThan(.5), float(0), mix(at0, at1, moves)), lift = select(iC.x.greaterThan(.5), iC.y, sin(moves.mul(3.1416)));
      m.positionNode = Fn(() => {
        const size = select(kind.lessThan(.5), vec2(.40, .56), select(kind.lessThan(1.5), vec2(.085, .13), vec2(.17, .23))).mul(seed.mul(.4).add(.8)), p = positionGeometry.xy.toVar();
        // a leaf comes to a point at either end; paper keeps one corner folded over
        p.x.mulAssign(select(kind.lessThan(1.5).and(kind.greaterThan(.5)), sqrt(float(1).sub(p.y.mul(p.y).mul(3.8)).max(.02)), float(1)));
        const far = p.x.mul(seed.sub(.5).sign()).add(p.y), curl = smoothstep(.35, 1, far).mul(select(kind.lessThan(.5), float(.11), float(.03))).mul(seed.mul(.9).add(.25)), flap = sin(T.mul(13).add(far.mul(5)).add(seed.mul(40))).mul(.5).add(.5).mul(lift).mul(far.add(.6).max(0)).mul(.12);
        const turn = iA.z.add(go.mul(2.4)), c0 = cos(turn), s0 = sin(turn), l = p.mul(size).mul(vec2(1).sub(curl.mul(1.2))), away = length(iA.xy.sub(uEye.xz)), grow = select(iC.x.greaterThan(.5), float(1), fall(34, 40, away)).mul(iC.z);
        const xz = iA.xy.add(iB.xy.mul(iB.z).mul(go.sub(.5))).add(vec2(l.x.mul(c0).add(l.y.mul(s0)), l.y.mul(c0).sub(l.x.mul(s0))).mul(grow));
        normalLocal.assign(vec3(curl.mul(-1.5).mul(c0), 1, curl.mul(1.5).mul(s0)).normalize());
        return vec3(xz.x, seed.mul(.006).add(.012).add(curl.add(flap).mul(grow)).add(lift.mul(.03)), xz.y);
      })();
      const w = varying(vec2(kind, seed), 'vPaper').setInterpolation('flat'), v = uv(), tone = texture(field, v.mul(.7).add(w.y.mul(7)));
      m.colorNode = Fn(() => {
        // columns of worn marks that nobody can read, a headline, a picture; soaked darker in patches
        const line = step(.42, fract(v.y.mul(27))).mul(step(.3, hash1(floor(v.y.mul(27)).mul(3.1).add(floor(v.x.mul(4)).mul(17.7))).add(texture(field, v.mul(vec2(6, .4))).g.mul(.6)))), gap = step(.09, fract(v.x.mul(4))), head = step(.86, v.y).mul(step(v.y, .95)).mul(step(.25, texture(field, vec2(v.x.mul(1.7).add(w.y), .3)).g)), photo = step(.5, v.x).mul(step(.45, v.y)).mul(step(v.y, .74)), ink = max(max(line.mul(gap).mul(.42).mul(step(v.y, .84)), head.mul(.8)), photo.mul(tone.g.mul(.6).add(.25)));
        const news = vec3(.36, .335, .27).mul(float(1).sub(ink.mul(.8))).mul(tone.r.mul(.7).add(.5)), vein = fall(.0, .05, abs(v.x.sub(.5))).mul(.3), leaf = mix(vec3(.11, .052, .018), vec3(.17, .105, .03), fract(w.y.mul(5.3))).mul(tone.g.mul(.8).add(.6)).mul(float(1).sub(vein)), wrap = mix(vec3(.30, .28, .24), mix(vec3(.24, .05, .035), vec3(.07, .15, .12), step(.5, fract(w.y.mul(9.1)))), step(.55, fract(v.y.mul(2.5).add(.2)))).mul(tone.r.mul(.7).add(.5));
        return select(w.x.lessThan(.5), news, select(w.x.lessThan(1.5), leaf, wrap));
      })();
      m.roughnessNode = tone.r.mul(.4).add(.25);
      papers = { a, b, c, A: a.array, B: b.array, C: c.array, n: 0, mesh: draw('papers', g, m, 0) }; papers.mesh.receiveShadow = true;
    }

    /* ---------- crows and rats ---------- */
    // iA: x, y, z, scale; iB: yaw, pitch, bank, beat of the wings (a rat: how fast it runs); iC: how wide they beat, folded 0..1, seed, 1: a rat
    let beasts = null;
    function makeBeasts() {
      const g = beastGeometry(THREE), N = BIRDS + MAX.rats, a = attr(g, 'iA', N), b = attr(g, 'iB', N), c = attr(g, 'iC', N), m = near(new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false })), limb = attribute('limb', 'float'), vN = varyingProperty('vec3', 'vBeastUp'); m.lights = false;
      m.positionNode = Fn(() => {
        const g0 = positionGeometry, w = abs(limb), rat = w.greaterThan(4.5), leg = w.greaterThan(1.5).and(w.lessThan(4.5)), side = TSL.sign(limb), fold = iC.y;
        const angle = sin(iB.w.sub(w.mul(1.15))).mul(iC.x).mul(w.mul(.55).add(.45)).add(.1), out = abs(g0.x), open = vec3(side.mul(out).mul(cos(angle)), g0.y.add(sin(angle).mul(out)), g0.z.sub(abs(sin(angle)).mul(w).mul(.05))), shut = vec3(side.mul(w.mul(.02).add(.052)), g0.y.sub(w.mul(.035)).add(.012), g0.z.mul(.5).sub(w.mul(.25)).add(.02));
        const bow = smoothstep(.13, .2, g0.z).mul(fold).mul(.62), hy = g0.y.sub(.03), hz = g0.z.sub(.16), nod = mix(g0, vec3(g0.x, hy.mul(cos(bow)).sub(hz.mul(sin(bow))).add(.03), hy.mul(sin(bow)).add(hz.mul(cos(bow))).add(.16)), smoothstep(.13, .2, g0.z));
        const p = select(leg, vec3(g0.x, mix(float(-.03), g0.y, fold), g0.z), select(w.greaterThan(.001), mix(open, shut, fold), nod)).toVar();
        // a rat runs in bounds, its tail follows
        const bound = sin(iB.w).mul(iC.x), tail = w.sub(5).max(0); p.assign(select(rat, vec3(g0.x.add(sin(iB.w.mul(.5).add(g0.z.mul(14))).mul(tail.mul(.05).add(.008)).mul(iC.x.mul(.8).add(.25))), g0.y.add(bound.mul(.016).mul(g0.z.mul(9).add(1))).max(.003), g0.z.mul(bound.mul(.07).add(1))), p));
        const cp = cos(iB.y), sp = sin(iB.y), cr = cos(iB.z), sr = sin(iB.z), cy = cos(iB.x), sy = sin(iB.x), turn = (v, upright) => { const r = vec3(v.x.mul(cr).sub(v.y.mul(sr)), v.x.mul(sr).add(v.y.mul(cr)), v.z), t = vec3(r.x, r.y.mul(cp).sub(r.z.mul(sp)), r.y.mul(sp).add(r.z.mul(cp))), h = upright ? select(leg, r, t) : t; return vec3(h.x.mul(cy).add(h.z.mul(sy)), h.y, h.z.mul(cy).sub(h.x.mul(sy))); };
        vN.assign(turn(attribute('normal', 'vec3'), false)); const mine = select(rat, iC.w, float(1).sub(iC.w));
        return turn(p, true).mul(iA.w.mul(select(rat, float(1), fold.mul(-.26).add(1.26)))).mul(mine).add(iA.xyz);
      })();
      // wet fur and feathers: near black, the moon on their backs, the lamps on whatever is low enough
      const away = varying(length(iA.xyz.sub(uEye)), 'vBeastAway'), lamp = varying(lampAt(iA.xz).mul(fall(4, 9, iA.y)), 'vBeastLamp'), rat = varying(iC.w, 'vBeastRat'), up = vN.y.mul(.5).add(.5);
      m.colorNode = mix(fogColor, mix(vec3(.006, .007, .009), vec3(.022, .018, .015), rat).add(vec3(.02, .031, .038).mul(up.pow(3)).mul(mix(float(.6), float(.35), rat))).add(lamp.mul(mix(vec3(.006), vec3(.022, .019, .016), rat)).mul(up.mul(.8).add(.2))), clear(away, .7));
      beasts = { a, b, c, A: a.array, B: b.array, C: c.array, n: 0, mesh: draw('beasts', g, m, 1) };
    }

    /* ---------- things that turn, swing and close ---------- */
    // The kit's own shapes, copied into one small set of buffers whenever another one comes near, each corner with the number of
    // the thing it belongs to; where that stands is three rows of numbers, written every frame. One draw for all of them.
    const ROOM = 26000, SLOTS = MAX.movers * 2 + 2, rows = Array.from({ length: SLOTS * 3 }, () => vector()), uRow = uniformArray(rows, 'vec4'); let gear = null, skin = null, skinOf = null;
    function makeMovers() {
      const one = new THREE.DataArrayTexture(new Uint8Array([90, 90, 90, 190]), 1, 1, 1), two = new THREE.DataArrayTexture(new Uint8Array([128, 128, 220, 255]), 1, 1, 1); one.needsUpdate = two.needsUpdate = true; skin = { color: null, bump: null, one, two };
      const g = new THREE.BufferGeometry(), at = (name, A, k, norm) => { const a = new THREE.BufferAttribute(A, k, norm); a.window = { start: 0, count: 0 }; g.setAttribute(name, a); return a; };
      const p = at('position', new Float32Array(ROOM * 3), 3), n = at('normal', new Int8Array(ROOM * 4), 4, true), t = at('uv', new Float32Array(ROOM * 2), 2), c = at('color', new Uint8Array(ROOM * 4), 4, true), l = at('_layer', new Uint8Array(ROOM * 4), 4, true), idx = new THREE.BufferAttribute(new Uint32Array(ROOM * 2), 1); idx.window = { start: 0, count: 0 }; g.setIndex(idx); g.setDrawRange(0, 3);
      const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 }), layer = attribute('_layer', 'vec4'), of = int(layer.y.mul(255).add(.5)).mul(3), r0 = uRow.element(of), r1 = uRow.element(of.add(1)), r2 = uRow.element(of.add(2));
      m.setupPositionView = () => highp.mul(vec4(positionLocal, 1)).xyz;
      m.positionNode = Fn(() => { const n0 = normalLocal.toVar(), g0 = positionGeometry; normalLocal.assign(vec3(r0.xyz.dot(n0), r1.xyz.dot(n0), r2.xyz.dot(n0))); return vec3(r0.xyz.dot(g0).add(r0.w), r1.xyz.dot(g0).add(r1.w), r2.xyz.dot(g0).add(r2.w)); })();
      const L = int(varying(layer.x.mul(255), 'vMoverLayer').setInterpolation('flat').add(.5)), tint = varying(attribute('color', 'vec4').mul(vec4(2, 2, 2, 1)), 'vMoverTint'); skin.color = texture(one, uv()).depth(L); skin.bump = texture(two, uv()).depth(L);
      const base = skin.color.rgb.mul(tint.rgb), x = skin.bump.r.mul(2).sub(1), y = skin.bump.g.mul(2).sub(1), z = sqrt(max(float(.02), float(1).sub(x.mul(x)).sub(y.mul(y))));
      m.colorNode = base; m.roughnessNode = skin.color.a.mul(.75).add(.25); m.normalNode = TSL.normalMap(vec3(skin.bump.r, skin.bump.g, z.mul(.5).add(.5)), float(1)); m.metalnessNode = varying(layer.w, 'vMoverMetal'); m.emissiveNode = base.mul(tint.a).mul(5.8);
      gear = { p, n, t, c, l, idx, mesh: draw('movers', g, m, 0) }; gear.mesh.receiveShadow = true; gear.mesh.castShadow = tier.shadow; dress();
    }
    // The kit's pictures, taken out of the stream's own material (and again when it has loaded finer ones).
    function dress() {
      const mats = plain && plain.materials ? plain.materials() : null; if (!mats || mats === skinOf) return; skinOf = mats;
      const pick = node => { let t = null; if (node) node.traverse(n => { if (!t && n.isTextureNode && n.value && n.value.isDataArrayTexture) t = n.value; }); return t; }, m = mats.tile[0], c = pick(m.colorNode), d = pick(m.normalNode); skin.color.value = c || skin.one; skin.bump.value = d || skin.two;
    }
    // Turns a thing: yaw about the upright, then `a` about its own axis and `b` about a second one, all round a point `hang` over its foot.
    function place(slot, x, y, z, yaw, axis, a, second, b, s, hang = 0) {
      const ax = axis === 'x' ? a : second === 'x' ? b : 0, ay = axis === 'y' ? a : 0, az = axis === 'z' ? a : second === 'z' ? b : 0, cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az), c2 = Math.cos(yaw + ay), s2 = Math.sin(yaw + ay);
      // Ry * Rx * Rz
      const i = slot * 3, ux = (-c2 * sz + s2 * sx * cz) * s, uy = cx * cz * s, uz = (s2 * sz + c2 * sx * cz) * s;
      rows[i].set((c2 * cz + s2 * sx * sz) * s, ux, s2 * cx * s, x - ux * hang); rows[i + 1].set(cx * sz * s, uy, -sx * s, y + (s - uy) * hang); rows[i + 2].set((-s2 * cz + c2 * sx * sz) * s, uz, c2 * cx * s, z - uz * hang);
    }
    // What may move: { part, glow, o (its spot), how, x, y, z, yaw, s, own, taken (the block it was taken out of) }. cast: those drawn now.
    const spots = [], cast = []; let castKey = '', full = 0;
    const record = (how, part, o, x, y, z, yaw, s, own) => ({ how: o.move ? { ...HOWS[how], ...o.move } : HOWS[how] || HOWS.swings, part, pivot: o.pivot || 0, still: o.still || null, glow: o.glow || null, lamp: o.lamp || null, needs: o.needs || null, o, x, y, z, yaw, s, own, tall: P.PARTS.get(part) ? P.PARTS.get(part).size[1] : 1, far: o.far || (P.PARTS.get(part) ? Math.min(P.PARTS.get(part).far, 160) : 80), t: 0, slot: 0, glowSlot: -1, d: 0, taken: null });
    const levelOf = (part, d) => { const n = plain && plain.batches && plain.batches.get(P.PARTS.get(part)); if (!n) return null; const k = d < 18 && quality !== 'low' ? 0 : d < 55 ? 1 : 2; return n.lods[Math.min(k, n.lods.length - 1)]; };
    const shapeOf = new Map(), meshesOf = level => { let m = shapeOf.get(level); if (!m) { m = level.meshes; level.own = null; shapeOf.set(level, m); } return m; };
    function pour() {
      let V = 0, I = 0; const g = gear, tip = (part, slot, d) => {
        const level = levelOf(part, d); if (!level) return; for (const { geometry: q } of meshesOf(level)) {
          const a = q.attributes, n = a.position.count, ix = q.index.array; if (V + n > ROOM || I + ix.length > ROOM * 2) { full++; continue; }
          g.p.array.set(a.position.array, V * 3); g.n.array.set(a.normal.array, V * 4); g.t.array.set(a.uv.array, V * 2); g.c.array.set(a.color.array, V * 4); g.l.array.set(a._layer.array, V * 4); for (let i = 0; i < n; i++) g.l.array[(V + i) * 4 + 1] = slot; for (let i = 0; i < ix.length; i++) g.idx.array[I + i] = ix[i] + V; V += n; I += ix.length;
        }
      };
      let slot = 0; for (const c of cast) { c.slot = slot++; tip(c.part, c.slot, c.d); c.glowSlot = -1; if (c.glow && P.PARTS.has(c.glow)) { c.glowSlot = slot++; tip(c.glow, c.glowSlot, c.d); } }
      g.mesh.geometry.setDrawRange(0, I); g.mesh.userData.count = I; for (const a of [g.p, g.n, g.t, g.c, g.l]) push(a, 0, V); push(g.idx, 0, I);
    }
    // A thing of a block that we move ourselves is taken out of the block's own drawing (its solid stays), and put back later.
    const NOTHING = [];
    function hide(b, part, x, z, on) {
      const pack = b.drawn, bt = plain.batches && plain.batches.get(P.PARTS.get(part)); if (!pack || !bt) return false; const fx = Math.fround(x - b.x0), fz = Math.fround(z - b.z0), v = pack.v; let done = false;
      for (let i = 0; i < pack.n; i++) if (pack.kind[i] === bt.local && Math.abs(v[i * 8] - fx) < .004 && Math.abs(v[i * 8 + 2] - fz) < .004) { const s = on ? 0 : 1; if (v[i * 8 + 3] !== s) { v[i * 8 + 3] = s; done = true; } }
      if (done) plain.move(NOTHING); return true;   // (tells the stream that its list is to be made anew)
    }
    function release(c) { if (c.taken) { hide(c.taken, c.part, c.x, c.z, false); c.taken = null; } }

    const F64 = n => new Float64Array(n), F32 = n => new Float32Array(n);
    // Whether one sees that place from here: no house, bus or wall stands between (looked at every few metres).
    function sight(x, y, z) {
      const dx = x - last.x, dz = z - last.z, d = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(d / 3.4); if (indoors) return true;
      for (let i = 1; i < n; i++) { const k = (i * 3.4 - 1) / d; if (k * d > d - 1.4) break; const px = last.x + dx * k, pz = last.z + dz * k; if (world.under(px, pz) > 0 || world.blocks(px, 1.6 + (y - 1.6) * k, pz)) return false; }
      return true;
    }

    /* ---------- crows ---------- */
    const cx = F64(BIRDS), cy = F64(BIRDS), cz = F64(BIRDS), cvx = F32(BIRDS), cvy = F32(BIRDS), cvz = F32(BIRDS), cBeat = F32(BIRDS), cAmp = F32(BIRDS), cFold = F32(BIRDS), cYaw = F32(BIRDS), cPitch = F32(BIRDS), cBank = F32(BIRDS), cWait = F32(BIRDS), cGrow = F32(BIRDS), cSeed = F32(BIRDS), cpx = F64(BIRDS), cpy = F64(BIRDS), cpz = F64(BIRDS), cIs = new Uint8Array(BIRDS);
    const NONE = 0, SITS = 1, STARTS = 2, WHEELS = 3, LANDS = 4, fx = F64(MAX.flocks), fz = F64(MAX.flocks), fHigh = F32(MAX.flocks), fWide = F32(MAX.flocks), fTurn = F32(MAX.flocks), fTime = F32(MAX.flocks), fMany = new Uint8Array(MAX.flocks), fIs = new Uint8Array(MAX.flocks);   // 0 nowhere, 1 down, 2 up
    for (let i = 0; i < BIRDS; i++) cSeed[i] = P.hash(i, 5, 611, 3);
    const seats = nearest(140, 4);
    const taken = (x, z) => { for (let i = 0; i < BIRDS; i++) if (cIs[i] && cIs[i] !== WHEELS && Math.abs(cpx[i] - x) < .3 && Math.abs(cpz[i] - z) < .3) return true; return false; };
    function seatNear(x, z, reach, ex, ez, apart) { let best = reach * reach, k = -1; for (let i = 0; i < seats.n; i++) { const sx = seats.v[i * 4], sz = seats.v[i * 4 + 2], d = (sx - x) ** 2 + (sz - z) ** 2; if (d < best && (sx - ex) ** 2 + (sz - ez) ** 2 > apart * apart && !taken(sx, sz)) { best = d; k = i; } } return k; }
    function sit(i, x, y, z) { cpx[i] = cx[i] = x; cpy[i] = y; cy[i] = y + .155; cpz[i] = cz[i] = z; cIs[i] = SITS; cFold[i] = 1; cAmp[i] = 0; }
    function settle(f, ex, ez, from, to) {
      fIs[f] = 0; if (!seats.n) return; let k = -1; for (let j = 0; j < 12 && k < 0; j++) { const i = rnd() * seats.n | 0, d = Math.hypot(seats.v[i * 4] - ex, seats.v[i * 4 + 2] - ez); if (d > from && d < to && (j > 7 || sight(seats.v[i * 4], seats.v[i * 4 + 1], seats.v[i * 4 + 2]))) k = i; } if (k < 0) return;
      const x = seats.v[k * 4], z = seats.v[k * 4 + 2]; fx[f] = x; fz[f] = z; fHigh[f] = 17; fWide[f] = R(9, 16); fTurn[f] = rnd() < .5 ? -1 : 1; fTime[f] = R(25, 70); fMany[f] = R(3, FLOCK + .99) | 0; fIs[f] = 1;
      for (let j = 0; j < FLOCK; j++) { const i = f * FLOCK + j; cIs[i] = NONE; if (j >= fMany[f]) continue; const s = seatNear(x, z, 22, ex, ez, 17); if (s < 0) continue; cGrow[i] = 0; cvx[i] = cvy[i] = cvz[i] = 0; sit(i, seats.v[s * 4], seats.v[s * 4 + 1], seats.v[s * 4 + 2]); cYaw[i] = seats.v[s * 4 + 3] + R(-.3, .3); }
    }
    function rouse(i, wait) { if (cIs[i] !== SITS) return; cIs[i] = STARTS; cWait[i] = wait; const f = i / FLOCK | 0; fIs[f] = 2; fTime[f] = R(14, 30); fx[f] = cx[i]; fz[f] = cz[i]; fHigh[f] = R(15, 22); fWide[f] = R(9, 16); }
    function startle(x, z, r = 60) {
      if (!loaded) return false; let up = 0; if (r > 20) busy(14);
      for (let i = 0; i < BIRDS; i++) { if (!cIs[i]) continue; const d = Math.hypot(cx[i] - x, cz[i] - z); if (d > r) continue; if (cIs[i] === SITS) { if (!up++) tell('crows', cx[i], cy[i], cz[i]); rouse(i, d / 330 + rnd() * .35); } else if (cIs[i] !== STARTS) { cIs[i] = WHEELS; const k = 5 / (d + 2); cvx[i] += (cx[i] - x) * k * .4; cvz[i] += (cz[i] - z) * k * .4; cvy[i] += 3; } }
      return up > 0;
    }
    function fly(dt, ex, ez, n) {
      const ox = origin.x, oz = origin.z, { A, B, C } = beasts, t = clockV.x;
      for (let f = 0; f < MAX.flocks; f++) {
        if (f >= tier.flocks || under) { fIs[f] = 0; fTime[f] = 1; for (let k = 0; k < FLOCK; k++) cIs[f * FLOCK + k] = NONE; continue; }
        fTime[f] -= dt;
        if (!fIs[f]) { if (fTime[f] <= 0) { settle(f, ex, ez, fMany[f] ? 45 : 24, 125); if (!fIs[f]) fTime[f] = 1 + rnd(); fMany[f] = fMany[f] || 1; } continue; }
        if ((fx[f] - ex) ** 2 + (fz[f] - ez) ** 2 > 170 * 170) { fIs[f] = 0; fTime[f] = 0; for (let k = 0; k < FLOCK; k++) cIs[f * FLOCK + k] = NONE; continue; }
        if (fTime[f] > 0) continue; fTime[f] = R(25, 70);
        if (fIs[f] === 2) { for (let k = 0; k < fMany[f]; k++) { const i = f * FLOCK + k; if (cIs[i] !== WHEELS) continue; const s = seatNear(fx[f], fz[f], 70, ex, ez, 24); if (s < 0) break; cpx[i] = seats.v[s * 4]; cpy[i] = seats.v[s * 4 + 1]; cpz[i] = seats.v[s * 4 + 2]; cIs[i] = LANDS; } fIs[f] = 1; } else rouse(f * FLOCK + (rnd() * fMany[f] | 0), 0);
      }
      for (let i = 0; i < BIRDS; i++) {
        const is = cIs[i]; if (!is) continue; const f = i / FLOCK | 0; cGrow[i] = Math.min(1, cGrow[i] + dt * 1.5);
        if (is === SITS || is === STARTS) {
          const dx = cx[i] - ex, dz = cz[i] - ez;
          if (is === SITS) { if (dx * dx + dz * dz < 150) { tell('crows', cx[i], cy[i], cz[i]); rouse(i, rnd() * .12); for (let k = 0; k < FLOCK; k++) { const j = f * FLOCK + k; if (cIs[j] === SITS && (cx[j] - cx[i]) ** 2 + (cz[j] - cz[i]) ** 2 < 700) rouse(j, .1 + rnd() * .6); } } }
          else if ((cWait[i] -= dt) <= 0) { const l = Math.hypot(dx, dz) || 1, k = 3 + rnd() * 2; cIs[i] = WHEELS; cvx[i] = dx / l * k + R(-1.5, 1.5); cvz[i] = dz / l * k + R(-1.5, 1.5); cvy[i] = R(2.6, 4.2); cAmp[i] = 1; cBeat[i] = 1.5; }
          cPitch[i] = -.55 + Math.max(0, Math.sin(t * .8 + cSeed[i] * 40) - .93) * 9; cBank[i] = 0;
        } else {
          let tx, ty, tz, top = 9, ease = 1.5;
          if (is === LANDS) { tx = cpx[i]; ty = cpy[i] + .155; tz = cpz[i]; const d = Math.hypot(tx - cx[i], ty - cy[i], tz - cz[i]); top = Math.min(8, .7 + d * .8); ease = 4; ty += Math.min(3, d * .16); if (d < .22) { const yaw = cYaw[i]; sit(i, cpx[i], cpy[i], cpz[i]); cYaw[i] = yaw; } }
          else { const a = cSeed[i] * TAU + fTurn[f] * t * (.42 + cSeed[i] * .12), r = fWide[f] * (.75 + cSeed[i] * .5); tx = fx[f] + Math.cos(a) * r; tz = fz[f] + Math.sin(a) * r; ty = fHigh[f] + Math.sin(t * .37 + cSeed[i] * 20) * 3 + cSeed[i] * 5; }
          const dx = tx - cx[i], dy = ty - cy[i], dz = tz - cz[i], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, v = Math.min(top, d * 1.4), k = Math.min(1, dt * ease);
          cvx[i] += (dx / d * v - cvx[i]) * k; cvy[i] += (dy / d * v - cvy[i]) * k; cvz[i] += (dz / d * v - cvz[i]) * k; cx[i] += cvx[i] * dt; cy[i] = Math.max(.4, cy[i] + cvy[i] * dt); cz[i] += cvz[i] * dt;
          const flat2 = Math.sqrt(cvx[i] * cvx[i] + cvz[i] * cvz[i]); let turn = 0; if (flat2 > .3) { turn = turnTo(cYaw[i], Math.atan2(cvx[i], cvz[i])); cYaw[i] += turn * Math.min(1, dt * 7); }
          cPitch[i] += (-Math.atan2(cvy[i], flat2 + 2) * .7 - cPitch[i]) * Math.min(1, dt * 5); cBank[i] += (Math.max(-.9, Math.min(.9, -turn * 2.4)) - cBank[i]) * Math.min(1, dt * 3);
          const work = cvy[i] > .5 || is !== WHEELS ? 1 : .16 + .7 * Math.max(0, Math.sin(t * .6 + cSeed[i] * 50)); cAmp[i] += (work * .95 - cAmp[i]) * Math.min(1, dt * 4); cBeat[i] = (cBeat[i] + dt * (cvy[i] > 1.2 ? 27 : 19)) % TAU; cFold[i] = Math.max(0, cFold[i] - dt * 9);
        }
        const o = n++ * 4; A[o] = cx[i] - ox; A[o + 1] = cy[i]; A[o + 2] = cz[i] - oz; A[o + 3] = (1.05 + cSeed[i] * .3) * cGrow[i]; B[o] = cYaw[i] + (cFold[i] > .5 ? Math.sin(t * .6 + cSeed[i] * 30) * .2 : 0); B[o + 1] = cPitch[i]; B[o + 2] = cBank[i]; B[o + 3] = cBeat[i]; C[o] = cAmp[i]; C[o + 1] = cFold[i]; C[o + 2] = cSeed[i]; C[o + 3] = 0;
      }
      return n;
    }

    /* ---------- rats ---------- */
    // One comes out of the gutter, runs along the kerb in darts with a stop to listen between them, and is gone in a drain.
    const rats = Array.from({ length: MAX.rats }, () => ({ on: false, side: null, x0: 0, z0: 0, t: 0, end: 0, dir: 1, v: 0, wait: 0, grow: 0, beat: 0, x: 0, z: 0, yaw: 0, out: 0 })); let ratT = 9;
    function runRat(x, z) {
      const r = rats.find((q, i) => !q.on && i < tier.rats); if (!r || !blocks.length || under) return false;
      const px = x ?? last.x + look.x * 14 + R(-9, 9), pz = z ?? last.z + look.z * 14 + R(-9, 9), b = blocks.find(q => px >= q.b.x0 && px < q.b.x0 + BLOCK && pz >= q.b.z0 && pz < q.b.z0 + BLOCK); if (!b) return false;
      let best = 1e9, found = null, t0 = 0; for (const s of P.sides(b.b)) { if (!s.kind || !s.pave) continue; const t = s.along === 'x' ? px - b.b.x0 : pz - b.b.z0; if (t < s.from + 3 || t > s.to - 3) continue; const q = s.at(t, s.half), d = Math.hypot(q.x + b.b.x0 - px, q.z + b.b.z0 - pz); if (d < best) { best = d; found = s; t0 = t; } }
      if (!found || best > 24) return false; const d = Math.hypot(last.x - px, last.z - pz); if (d < 5) return false;
      const along = found.along === 'x' ? last.x - b.b.x0 : last.z - b.b.z0, dir = t0 > along ? -1 : 1; r.on = true; r.side = found; r.x0 = b.b.x0; r.z0 = b.b.z0; r.t = Math.max(found.from + 1, Math.min(found.to - 1, t0 - dir * 5)); r.dir = Math.abs(t0 - along) < 4 ? (rnd() < .5 ? 1 : -1) : dir; r.end = Math.max(found.from + .5, Math.min(found.to - .5, r.t + r.dir * R(11, 24))); r.v = 0; r.wait = 0; r.grow = 0; r.beat = 0; r.out = R(.16, .4); tell('rat', px, 0, pz); return true;
    }
    function scurry(dt, n) {
      const { A, B, C } = beasts; if ((ratT -= dt) <= 0) { ratT = R(16, 48); if (tier.rats && !under) runRat(); }
      for (const r of rats) {
        if (!r.on) continue; const left = Math.abs(r.end - r.t), done = left < .15;
        if (r.wait > 0) { r.wait -= dt; r.v += (0 - r.v) * Math.min(1, dt * 14); } else { r.v += ((done ? 0 : 3.7) - r.v) * Math.min(1, dt * 9); if (!done && rnd() < dt * .55) r.wait = R(.35, 1.7); }
        r.t += r.dir * r.v * dt; if (Math.abs(r.end - r.t) > left + .001) r.t = r.end; r.grow = done ? r.grow - dt * 5 : Math.min(1, r.grow + dt * 5); if (r.grow <= 0) { r.on = false; continue; }
        const p = r.side.at(r.t, r.side.half - r.out), x = r.x0 + p.x, z = r.z0 + p.z; if (r.v > .1) r.yaw = Math.atan2(x - r.x, z - r.z); r.x = x; r.z = z; r.beat = (r.beat + dt * (r.v * 7 + 1)) % (TAU * 2);
        const o = n++ * 4; A[o] = x - origin.x; A[o + 1] = .004; A[o + 2] = z - origin.z; A[o + 3] = 1.22 * r.grow; B[o] = r.yaw; B[o + 1] = B[o + 2] = 0; B[o + 3] = r.beat; C[o] = Math.min(1, r.v / 3); C[o + 1] = 0; C[o + 2] = 0; C[o + 3] = 1;
      }
      return n;
    }

    /* ---------- people at windows ---------- */
    // Each slot is one window that does something. on: 0 free; age: seconds; seen: seconds it was looked at; away: seconds nobody has looked.
    const slots = Array.from({ length: MAX.panes }, () => ({ on: false, kind: FIGURE, tied: null, x: 0, y: 0, z: 0, yaw: 0, nx: 0, nz: 0, w: 1, h: 1, own: 0, p: 0, want: 1, turn: 0, face: 0, u: 0, uTo: 0, eyes: 0, age: 0, wait: 0, seen: 0, away: 0, roll: false, leaves: false, till: 0 })), left = new Map(); let dirtyPanes = true;
    const keyOf = (x, y, z) => Math.round(x * 4) * 4194304 + Math.round(z * 4) * 32 + Math.round(y) % 32;
    function take(from, o, tied, kind) {
      let s = null; for (let i = 0; i < tier.panes; i++) if (!slots[i].on) { s = slots[i]; break; } if (!s) return null; const v = from;
      s.on = true; s.kind = kind; s.tied = tied; s.x = v[o]; s.y = v[o + 1]; s.z = v[o + 2]; s.yaw = v[o + 3]; s.nx = Math.sin(s.yaw); s.nz = Math.cos(s.yaw); s.w = v[o + 4]; s.h = v[o + 5]; s.own = v[o + 7]; s.p = kind === FLICK ? 1 : 0; s.want = 1; s.turn = 0; s.face = s.own > .5 ? 0 : 1; s.turn = s.face; s.u = s.uTo = (s.own * 7.3 % 1 - .5) * s.w * .5; s.eyes = 0; s.age = s.wait = s.seen = s.away = 0; s.roll = s.leaves = false; s.till = 0; dirtyPanes = true; writeSlot(s); return s;
    }
    const slotAt = (x, y, z) => { for (let i = 0; i < tier.panes; i++) { const s = slots[i]; if (s.on && s.x === x && s.z === z && s.y === y) return s; } return null; };
    function writeSlot(s) { const i = slots.indexOf(s) * 4, { A, B } = panes; A[i] = s.x - origin.x; A[i + 1] = s.y; A[i + 2] = s.z - origin.z; A[i + 3] = s.yaw; B[i] = s.w; B[i + 1] = s.h; B[i + 2] = s.own; B[i + 3] = s.kind; }
    // Which of the windows in range have somebody at them, or a television on: by their own numbers, the same for everybody.
    const facing = (x, z, yaw, ex, ez) => (ex - x) * Math.sin(yaw) + (ez - z) * Math.cos(yaw) > 1;
    function castWindows(ex, ez) {
      const far = tier.seen; for (let i = 0; i < MAX.panes; i++) { const s = slots[i]; if (s.on && (i >= tier.panes || (s.x - ex) ** 2 + (s.z - ez) ** 2 > (far + 14) ** 2)) s.on = false; if (s.on) writeSlot(s); } dirtyPanes = true;
      if (under) return; let looks = 14;
      for (const q of blocks) {
        if (!q.s || farFrom(q.b, ex, ez) > far) continue; const v = q.s.windows, looked = q.s.looked;
        for (let i = 0; i < v.length; i += 8) {
          const d = (v[i] - ex) ** 2 + (v[i + 2] - ez) ** 2, own = v[i + 7], tv = v[i + 6] === 1; if (d > far * far || !tv && (own > .15 || v[i + 6] === 2) && !(rolled && v[i + 6] !== 2)) continue;
          if (!facing(v[i], v[i + 2], v[i + 3], ex, ez) || slotAt(v[i], v[i + 1], v[i + 2]) || world.strength(q.s.ofWindow[i >> 3]) <= 0) continue;
          const k = keyOf(v[i], v[i + 1], v[i + 2]), until = left.get(k); if (!tv && !rolled && (d < 28 * 28 || until && until > clockV.x)) continue;
          // (only windows one can see, a few looked at a time: the others wait for the next round)
          if (clockV.x - looked[i >> 3] < 2.5 && clockV.x >= looked[i >> 3]) continue; if (!looks) { asked = true; return; } looks--; looked[i >> 3] = clockV.x; if (!sight(v[i], v[i + 1] + .6, v[i + 2])) continue;
          if (tv) { take(v, i, q.s.ofWindow[i >> 3], FLICK); continue; }
          const s = take(v, i, q.s.ofWindow[i >> 3], FIGURE); if (!s) return; if (rolled) { s.roll = true; s.wait = own * 2.6; s.u = (own < .5 ? -1 : 1) * (s.w / 2 + .3); s.uTo = (own * 7.3 % 1 - .5) * s.w * .4; s.turn = s.face = 0; } else s.p = 1;
        }
      }
    }
    const COS_SEEN = Math.cos(.42), COS_AWAY = Math.cos(.95);
    function people(dt, ex, ey, ez) {
      const { C } = panes, calm = rollV < .02; let moved = dirtyPanes, most = 0;
      for (let i = 0; i < tier.panes; i++) {
        const s = slots[i], o = i * 4; if (!s.on) { if (C[o]) { C[o] = 0; moved = true; } if (panes.B[o]) { panes.B[o] = 0; dirtyPanes = moved = true; } continue; }
        most = i + 1; s.age += dt; const dx = s.x - ex, dy = s.y + .6 - ey, dz = s.z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, at = (dx * look.x + dy * look.y + dz * look.z) / d;
        if (at > COS_SEEN) { s.seen += dt; s.away = 0; } else if (at < COS_AWAY) s.away += dt;
        if (world.strength(s.tied) <= 0) { s.on = false; continue; }
        if (s.kind === FIGURE) {
          if (s.roll) {                              // called to the window: he comes to the middle of it, and turns
            if ((s.wait -= dt) > 0) continue; if (calm && !s.leaves) { s.leaves = true; s.wait = .6 + s.own * 4; continue; } if (s.leaves) s.uTo = Math.sign(s.u || 1) * (s.w / 2 + .35);
            s.p = 1; s.u += (s.uTo - s.u) * Math.min(1, dt * 1.7); s.face = s.leaves ? .5 : rollV > .5 ? 1 : 0; s.eyes += ((s.leaves ? 0 : rollV) - s.eyes) * Math.min(1, dt * .8); if (s.leaves && Math.abs(s.u) > s.w / 2 + .27) { s.on = false; continue; }
          } else {
            // Looked at once, he is gone when one looks again; come nearer, and he steps aside.
            if (!s.leaves && (s.seen > .7 && s.away > .25 || d < 25)) { s.leaves = true; if (d < 25 && at > COS_AWAY) { s.uTo = (s.u < 0 ? -1 : 1) * (s.w / 2 + .3); s.face = .5; } else s.uTo = NaN; left.set(keyOf(s.x, s.y, s.z), clockV.x + 150 + s.own * 900); if (left.size > 200) left.delete(left.keys().next().value); }
            if (s.leaves) { if (s.uTo !== s.uTo) { s.on = false; continue; } s.u += Math.sign(s.uTo) * dt * .75; if (Math.abs(s.u) > s.w / 2 + .27) { s.on = false; continue; } } else if (s.p < 1) s.p = Math.min(1, s.p + dt * 1.2);
          }
          s.turn += (s.face - s.turn) * Math.min(1, dt * 1.3); C[o] = s.p; C[o + 1] = s.turn; C[o + 2] = s.u; C[o + 3] = s.eyes; moved = true;
        } else if (s.kind === DARK) {
          // it dips, catches once more, and is out; some time later, when nobody looks, it burns again
          const a = s.age, p = a < .07 ? .75 : a < .16 ? .2 : a < .24 ? .9 : a < .3 ? .55 : 1; if (s.p !== p) { s.p = p; moved = true; } C[o] = p; if (a > s.till && s.away > 2 || a > s.till + 240) { s.on = false; }
        } else if (s.kind === CURTAIN) {
          const a = s.age, k = soft(a / .5) * (.55 + .45 * soft((a - 1.1) / .5)) * (1 - soft((a - s.till) / .45)); C[o] = k + (a > s.till ? Math.sin((a - s.till) * 9) * Math.exp(-(a - s.till) * 2.2) * .12 : 0); C[o + 1] = Math.min(1, a / .3, Math.max(0, (s.till + 4 - a) / .5)); moved = true; if (a > s.till + 4) s.on = false;
        } else C[o] = 1;
      }
      if (moved) { count(panes, most); if (dirtyPanes) { push(panes.a, 0, most); push(panes.b, 0, most); dirtyPanes = false; } push(panes.c, 0, most); } stats.windows = most;
    }
    // The best window for a trick: lit, seen from here, no nearer than `from`, no further than `to`, near (x, z) if one is given.
    const pick = { v: null, i: 0, tied: null };
    function findWindow(from, to, x, z, whole, inView) {
      let best = 1e9; pick.v = null; const ex = last.x, ez = last.z;
      for (const q of blocks) { if (!q.s || farFrom(q.b, ex, ez) > to) continue; const v = q.s.windows; for (let i = 0; i < v.length; i += 8) {
        const dx = v[i] - ex, dz = v[i + 2] - ez, d = Math.sqrt(dx * dx + dz * dz); if (d < from || d > to || v[i + 6] === 1 && whole || !facing(v[i], v[i + 2], v[i + 3], ex, ez) || world.strength(q.s.ofWindow[i >> 3]) <= 0) continue; const ahead = (dx * look.x + dz * look.z) / d; if (inView && ahead < .55) continue;
        const cost = x === undefined ? d * .4 + (1 - ahead) * 30 + rnd() * 22 : Math.hypot(v[i] - x, v[i + 2] - z), s = slotAt(v[i], v[i + 1], v[i + 2]); if (cost < best && !(s && s.kind !== FIGURE) && sight(v[i], v[i + 1] + .6, v[i + 2])) { best = cost; pick.v = v; pick.i = i; pick.tied = q.s.ofWindow[i >> 3]; }
      } }
      return !!pick.v;
    }

    /* ---------- a door ---------- */
    // One that nobody shut swings to as one comes into its street, very slowly; whoever walks up to it finds it open again (its
    // solid leaf never moved: the rules know nothing of this).
    const door = { on: false, c: null, open: 0, shut: 0, k: 0, back: false, t: 0 };
    function closeDoor(x, z) {
      if (door.on || !plain || !plain.batches) return false; let best = 1e9, d0 = null;
      for (const q of blocks) { if (!q.s) continue; for (const d of q.s.doors) { const dx = d.x - last.x, dz = d.z - last.z, l = Math.hypot(dx, dz); if (l < 12 || l > 42) continue; const ahead = (dx * look.x + dz * look.z) / l, out = (last.x - d.x) * Math.sin(d.shut) + (last.z - d.z) * Math.cos(d.shut); if (out < 1.5 || ahead < .6) continue; const cost = x === undefined ? (1 - ahead) * 40 + Math.abs(l - 22) + rnd() * 8 : Math.hypot(d.x - x, d.z - z); if (cost < best && sight(d.x + Math.sin(d.shut) * .5, 1.5, d.z + Math.cos(d.shut) * .5)) { best = cost; d0 = d; } } }
      if (!d0 || !hide(d0.b, d0.part, d0.x, d0.z, true)) return false;
      const c = door.c = record('turns', d0.part, {}, d0.x, 0, d0.z, d0.open, 1, 0); c.taken = d0.b; c.door = true; c.far = 90; door.on = true; door.open = d0.open; door.shut = d0.open + turnTo(d0.open, d0.shut) * .985; door.k = 0; door.back = false; door.t = R(0, .4); tell('door', d0.x, 1, d0.z); recast = true; return true;
    }
    function doorStep(dt, ex, ez) {
      const c = door.c, d = Math.hypot(c.x - ex, c.z - ez); door.t += dt; if (d < 7.5) door.back = true; const was = door.k; door.k = door.back ? Math.max(0, door.k - dt / 1.9) : Math.min(1, door.k + dt / 6.5);
      if (door.k === 1 && was < 1) tell('shut', c.x, 1, c.z);
      // (it hangs a moment before it falls to)
      const k = door.back ? soft(door.k) : door.k < .8 ? soft(door.k / .8) * .86 : .86 + .14 * soft((door.k - .8) / .2); c.yaw = door.open + (door.shut - door.open) * k;
      if (door.back && door.k <= 0 || d > 88) { c.yaw = door.open; release(c); door.on = false; door.c = null; recast = true; }
    }

    /* ---------- the paper that comes along, the eyes ---------- */
    const stray = { on: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, lift: 0, gust: 0, rest: 0, left: 0, spin: 0 }, eyes = { on: false, x: 0, z: 0, y: .27, open: 0, t: 0, blink: 2, left: 0 };
    function follow(x, z) { if (under || !papers || !tier.papers) return false; const a = rnd() * TAU; stray.on = true; stray.x = x ?? last.x - look.x * 6 + Math.cos(a) * 2; stray.z = z ?? last.z - look.z * 6 + Math.sin(a) * 2; if (world.under(stray.x, stray.z) || world.blocks(stray.x, .3, stray.z)) { stray.on = false; return false; } stray.vx = stray.vz = 0; stray.left = R(35, 70); stray.rest = 0; stray.gust = 1; stray.yaw = a; return true; }
    function strayStep(dt, ex, ez) {
      const s = stray, o = tier.papers * 4, { A, B, C } = papers; s.left -= dt; const dx = ex - s.x, dz = ez - s.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
      if (d > 45 || s.left < 0 && d > 9) { s.on = false; C[o + 2] = 0; push(papers.c, tier.papers, 1); return; }
      // it only stirs when one walks on, and stops two steps short
      if (s.gust > 0) { s.gust -= dt; const v = d > 3.4 ? Math.min(2.6, d * .5) : 0, k = Math.min(1, dt * 2.4); s.vx += (dx / d * v + Math.sin(clockV.x * 1.7) * .5 - s.vx) * k; s.vz += (dz / d * v + Math.cos(clockV.x * 1.3) * .5 - s.vz) * k; if (s.gust <= 0) s.rest = R(.5, 2.2); } else { const k = Math.exp(-dt * 5); s.vx *= k; s.vz *= k; if ((s.rest -= dt) <= 0 && d > 4.6 && s.left > 0) s.gust = R(.5, 1.5); }
      const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt; if (world.blocks(nx, .25, nz)) { s.vx *= -.3; s.vz *= -.3; } else { s.x = nx; s.z = nz; } const v = Math.sqrt(s.vx * s.vx + s.vz * s.vz); s.lift += (Math.min(1, v * .7) - s.lift) * Math.min(1, dt * 6); s.yaw += (s.vx * .5 - s.vz * .4) * dt;
      A[o] = s.x - origin.x; A[o + 1] = s.z - origin.z; A[o + 2] = s.yaw; A[o + 3] = .82; B[o] = B[o + 1] = B[o + 2] = B[o + 3] = 0; C[o] = 1; C[o + 1] = s.lift; C[o + 2] = 1; push(papers.a, tier.papers, 1); push(papers.b, tier.papers, 1); push(papers.c, tier.papers, 1);
    }
    function watch(x, z) {
      if (under) return false; let best = 1e9, gx = 0, gz = 0;
      if (x === undefined) for (const q of blocks) { if (farFrom(q.b, last.x, last.z) > 30) continue; const g = q.b.graves; for (let i = 0; i < g.length; i += 2) { const dx = g[i] - last.x, dz = g[i + 1] - last.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 11 || d > 27 || (dx * look.x + dz * look.z) / d < .35) continue; const l = P.lightAt ? P.lightAt(world, g[i], g[i + 1]) : 0, cost = l * 60 + Math.abs(d - 17) + rnd() * 6; if (l < .22 && cost < best && !world.under(g[i], g[i + 1])) { best = cost; gx = g[i]; gz = g[i + 1]; } } } else { best = 0; gx = x; gz = z; }
      if (best > 1e8) return false; eyes.on = true; eyes.x = gx; eyes.z = gz; eyes.y = R(.2, .34); eyes.open = 0; eyes.t = 0; eyes.blink = R(1.5, 4); eyes.left = R(9, 22); return true;
    }
    function eyesStep(dt, ex, ez) {
      const e = eyes, d = Math.hypot(e.x - ex, e.z - ez); e.t += dt; e.blink -= dt; if (d < 7 || d > 60) e.left = Math.min(e.left, .1); e.left -= dt; const shut = e.blink < .16; if (e.blink < 0) e.blink = R(2, 6); const want = e.left < 0 || shut ? 0 : 1; e.open += (want - e.open) * Math.min(1, dt * 22); if (e.left < 0 && e.open < .02) { e.on = false; e.open = 0; }
      set(glows, eyesAt, e.x - origin.x, e.y, e.z - origin.z, .105, .42, .72, .30, .3, EYES, e.open, 0, 0); push(glows.a, eyesAt, 1); push(glows.b, eyesAt, 1); push(glows.c, eyesAt, 1);
    }

    /* ---------- the clock of scares ---------- */
    // Long pauses, seeded for each player by himself. Never while something hunts, shoots or calls the roll.
    let scareT = 45, busyT = 0; const deck = SCARES.slice();
    function busy(seconds = 10) { busyT = Math.max(busyT, seconds); }
    function scare(kind, x, z) {
      if (!loaded || !world) return false;
      if (kind === 'figure') { if (!findWindow(27, tier.seen, x, z, true, x === undefined)) return false; const s = slotAt(pick.v[pick.i], pick.v[pick.i + 1], pick.v[pick.i + 2]) || take(pick.v, pick.i, pick.tied, FIGURE); return !!s; }
      if (kind === 'dark' || kind === 'curtain') {
        if (!findWindow(9, kind === 'dark' ? 55 : 34, x, z, true, x === undefined)) return false; const { v, i, tied } = pick, was = slotAt(v[i], v[i + 1], v[i + 2]); if (was) { if (kind === 'curtain') return false; was.on = false; left.set(keyOf(was.x, was.y, was.z), clockV.x + 600); }
        const s = take(v, i, tied, kind === 'dark' ? DARK : CURTAIN); if (!s) return false; s.till = kind === 'dark' ? R(40, 100) : R(2.2, 4); if (kind === 'dark') tell('light', s.x, s.y, s.z); return true;
      }
      if (kind === 'door') return closeDoor(x, z); if (kind === 'rat') return runRat(x, z); if (kind === 'cat') return watch(x, z); if (kind === 'paper') return follow(x, z);
      if (kind === 'crows') { let best = 55, k = -1; for (let i = 0; i < BIRDS; i++) if (cIs[i] === SITS) { const d = Math.hypot(cx[i] - (x ?? last.x), cz[i] - (z ?? last.z)); if (d < best) { best = d; k = i; } } return k >= 0 && startle(cx[k], cz[k], 14); }
      return false;
    }
    function tick(dt) {
      if (busyT > 0) { busyT -= dt; scareT = Math.max(scareT, 12); return; } if (rollV > .02 || under) { scareT = Math.max(scareT, 20); return; }
      if ((scareT -= dt) > 0) return; for (let i = deck.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0, k = deck[i]; deck[i] = deck[j]; deck[j] = k; }
      scareT = 9; for (const k of deck) if (scare(k)) { scareT = R(55, 170); stats.scares++; stats.last = k; break; }
    }

    /* ---------- lists, made anew when one has walked some metres ---------- */
    const origin = { x: 1e9, z: 1e9 }, last = { x: 1e9, z: 1e9, blocks: -1, t: 0, changes: -1 }, look = { x: 0, y: 0, z: -1 }, seen = new WeakMap(), blocks = [], shapes = { houses: new Map(), lits: new Map() }, loot = [], gone = new Set();
    const stats = { draws: 0, triangles: 0, windows: 0, crows: 0, movers: 0, refreshes: 0, refreshMs: 0, worstRefresh: 0, surveyMs: 0, scares: 0, last: '' };
    const columns = nearest(MAX.columns, 6), drips = nearest(MAX.drips, 4), cones = nearest(MAX.cones, 8), moths = nearest(MAX.lamps, 8), tvs = nearest(MAX.tvs, 7), sheets = nearest(MAX.papers, 8), _l = new Float32Array(8), share = { park: 0, allot: 0, flood: 0 };
    let under = false, indoors = false, rolled = false, rollV = 0, byHand = null, extra = 0, slice = 0, fresh = true, asked = false, recast = true, wantN = 0;
    const farFrom = (b, x, z) => { const dx = Math.max(b.x0 - x, 0, x - b.x0 - BLOCK), dz = Math.max(b.z0 - z, 0, z - b.z0 - BLOCK); return Math.sqrt(dx * dx + dz * dz); }, takenLoot = (x, z) => Math.round(x * 2) * 65536 + Math.round(z * 2), dropFalls = y => Math.sqrt(Math.max(.02, y) / 4.9);
    // Blocks within reach. Those not read yet are read one a frame (all at once on arriving somewhere).
    function gather(ex, ez, whole) {
      const active = plain && plain.active ? plain.active : null; blocks.length = 0; wantN = 0; if (!active) return;
      for (let i = 0; i < active.length; i++) { const b = active[i], d = farFrom(b, ex, ez); if (d > 130) continue; let e = seen.get(b); if (!e) seen.set(b, e = { b, s: null, d }); e.d = d; blocks.push(e); if (!e.s) wantN++; }
      if (whole) while (wantN) readOne();
    }
    function readOne() { let e = null; for (const q of blocks) if (!q.s && (!e || q.d < e.d)) e = q; if (!e) { wantN = 0; return; } const t = performance.now(); e.s = survey(e.b, shapes); wantN--; stats.surveyMs = Math.max(stats.surveyMs, performance.now() - t); asked = true; }
    const hasFire = (q, i) => q.s.ofColumn[i] === 'fire';
    function refresh(ex, ez, whole) {
      const t0 = performance.now(); if (whole) slice = 0;
      do {
        if (slice === 0) {
          asked = false; last.x = ex; last.z = ez; last.t = clockV.x; last.changes = world.changes; last.blocks = plain && plain.active ? plain.active.length : 0; under = P.isUnder(ez); indoors = world.under(ex, ez) > 0; gather(ex, ez, whole); P.landAt(ex, ez, share); extra = 0; for (const s of P.MARKED.mist || NOTHING) extra = Math.max(extra, 1 - Math.hypot(s.x - ex, s.z - ez) / (s.r || 40)); castWindows(ex, ez);
        } else if (slice === 1) {                    // steam, smoke, fires, drops with their rings, papers
          columns.clear(tier.columns); drips.clear(tier.drips); sheets.clear(tier.papers); let fires = 0; for (const f of fireV) f.set(0, -99, 0, 0);
          for (const q of blocks) {
            if (!q.s) continue; const c = q.s.columns, r = q.s.drips, w = q.s.papers;
            if (q.d < 90) for (let i = 0; i < c.length; i += 6) { const of = q.s.ofColumn[i / 6], d = Math.hypot(c[i] - ex, c[i + 2] - ez); if (d > 110 || of && of !== 'fire' && world.strength(of) <= 0) continue; columns.add(c[i + 1] > 3 ? d + 25 : d, c, i); if (hasFire(q, i / 6) && fires < FIRES && d < 70) fireV[fires++].set(c[i] - origin.x, .45, c[i + 2] - origin.z, 1); }
            if (q.d < 26) for (let i = 0; i < r.length; i += 4) { const d = (r[i] - ex) ** 2 + (r[i + 2] - ez) ** 2; if (d < 26 * 26) drips.add(d, r, i); }
            if (tier.papers && q.d < 40) for (let i = 0; i < w.length; i += 8) { const d = (w[i] - ex) ** 2 + (w[i + 1] - ez) ** 2; if (d < 40 * 40) sheets.add(d, w, i); }
          }
          for (const s of P.MARKED.steam || NOTHING) { const d = Math.hypot(s.x - ex, s.z - ez); if (d > 90) continue; _l[0] = s.x; _l[1] = s.y; _l[2] = s.z; _l[3] = s.size || 1; _l[4] = s.dark || 0; _l[5] = P.hash(Math.round(s.x * 9), Math.round(s.z * 9), 5, 3); columns.add(d, _l); }
          for (const s of P.MARKED.drip || NOTHING) { const d = (s.x - ex) ** 2 + (s.z - ez) ** 2; if (d > 26 * 26) continue; _l[0] = s.x; _l[1] = s.y; _l[2] = s.z; _l[3] = s.every || 1.6; drips.add(d, _l); }
          for (let i = 0; i < tier.columns; i++) { const v = columns.v, o = i * 6; if (i >= columns.n) set(air, columnsFrom + i, 0, -9, 0, 0, 0, 0, 0, 0, COLUMN, 0, 0, 0); else { const size = v[o + 3], dark = v[o + 4], high = dark > .9 ? 6.5 + size * 2 : dark ? 3.2 + size * 1.9 : 1.6 + size * 1.5; set(air, columnsFrom + i, v[o] - origin.x, v[o + 1], v[o + 2] - origin.z, high, (dark > .9 ? .5 : .42) * size + .2, v[o + 5], dark > .9 ? .5 : dark ? .3 : .5, dark, COLUMN, 0, 0, 0); } }
          for (const a of [air.a, air.b, air.c]) push(a, columnsFrom, tier.columns);
          for (let i = 0; i < tier.drips; i++) { const v = drips.v, o = i * 4, on = i < drips.n, y = v[o + 1], every = Math.max(v[o + 3], .3), falls = dropFalls(y), T0 = Math.max(every, falls + .3), ph = (v[o] * 7.31 + v[o + 2] * 3.77) % 1; set(motes, dropsFrom + i, on ? v[o] - origin.x : 0, on ? y : -9, on ? v[o + 2] - origin.z : 0, Math.abs(ph), T0, falls, 0, 0, DROP, 0, 0, 0); }
          for (const a of [motes.a, motes.b, motes.c]) push(a, dropsFrom, tier.drips);
          if (papers && tier.papers) { for (let i = 0; i < tier.papers; i++) { const v = sheets.v, o = i * 8, on = i < sheets.n ? 1 : 0; set(papers, i, v[o] - origin.x, v[o + 1] - origin.z, v[o + 2], v[o + 3], v[o + 4], v[o + 5], v[o + 6], v[o + 7], 0, 0, on, 0); } if (!stray.on) papers.C[tier.papers * 4 + 2] = 0; count(papers, tier.papers + 1); for (const a of [papers.a, papers.b, papers.c]) push(a, 0, tier.papers + 1); }
          count(motes, dropsFrom + tier.drips);
        } else if (slice === 2) {                    // what glows: haze under lamps, rings, glints, televisions, a fire
          cones.clear(tier.cones); moths.clear(tier.lamps); tvs.clear(tier.tvs); loot.length = 0; let n = 0; const fog = 1;
          for (const q of blocks) {
            if (q.d < 62) for (const l of q.b.lamps) { if (l.house || l.group === 'house' || l.y < 2.3 || !(l.size > .4)) continue; const d = Math.hypot(l.x - ex, l.z - ez); if (d > 62) continue; const k = world.strength(l) * Math.min(1.6, (l.power ?? 1) ** .5); if (k <= 0) continue; const c = P.lampColor(l.color); _l[0] = l.x; _l[1] = l.y; _l[2] = l.z; _l[3] = c[0] * k; _l[4] = c[1] * k; _l[5] = c[2] * k; _l[6] = +l.live || 0; _l[7] = l.size; cones.add(d, _l); if (d < 36) moths.add(d, _l); }
            if (q.d < 90) for (const v of q.b.loot) { const d = Math.hypot(v.x - ex, v.z - ez); if (d > 90 || loot.length >= tier.loot || gone.has(takenLoot(v.x, v.z))) continue; loot.push(v); }
            if (q.s && q.d < 45) for (let i = 0; i < q.s.tvs.length; i += 7) { const d = Math.hypot(q.s.tvs[i] - ex, q.s.tvs[i + 1] - ez); if (d < 45) tvs.add(d, q.s.tvs, i); }
          }
          for (let i = 0; i < cones.n; i++) { const v = cones.v, o = i * 8, y = v[o + 1]; set(glows, n++, v[o] - origin.x, y / 2 + .02, v[o + 2] - origin.z, y - .05, v[o + 3], v[o + 4], v[o + 5], (v[o] * .37 + v[o + 2] * .71) % 1, CONE, y * .47, v[o + 6], fog); }
          // (moonlight, not lamplight, stands over supplies: what is the story's glows warm)
          for (const v of loot) { const s = P.hash(Math.round(v.x * 10), Math.round(v.z * 10), 87, 3); set(glows, n++, v.x - origin.x, 1.45, v.z - origin.z, .8, .30, .52, .66, s, THREAD, 0, 0, 0); set(glows, n++, v.x - origin.x, .72, v.z - origin.z, .5, .62, .95, 1.2, s, GLINT, 0, 0, 0); }
          for (let i = 0; i < tvs.n; i++) { const v = tvs.v, o = i * 7, r = v[o + 4], s = v[o + 6]; set(glows, n++, v[o + 2] - origin.x, v[o + 5] - .05, v[o + 3] - origin.z, r, .10, .19, .30, s, POOL, 0, 0, 0); set(glows, n++, v[o + 2] - origin.x, .05, v[o + 3] - origin.z, r, .05, .10, .16, s, POOL, 0, 0, 0); set(glows, n++, v[o] - origin.x, .92, v[o + 1] - origin.z, 1.5, .10, .19, .29, s, HALO, 1, 0, 0); }
          for (const f of fireV) if (f.w > 0) for (let j = 0; j < 6; j++) { const a = j * 2.4; if (j < 5) set(glows, n++, f.x + Math.cos(a) * .3 * (j % 3), .3, f.z + Math.sin(a) * .3 * (j % 3), .36 + (j * .37 % 1) * .3, .5, .5, .5, j * .217, FLAME, 0, 0, 0); else set(glows, n++, f.x, .7, f.z, 5, .22, .055, .008, .1, HALO, 0, 0, 0); }
          for (let i = 0; i < tier.drips && i < drips.n && n < GLOWS - 2; i++) { const v = drips.v, o = i * 4, falls = dropFalls(v[o + 1]); set(glows, n++, v[o] - origin.x, .02, v[o + 2] - origin.z, 1, 1, 1, 1, Math.abs((v[o] * 7.31 + v[o + 2] * 3.77) % 1), RING, Math.max(Math.max(v[o + 3], .3), falls + .3), falls, 0); }
          eyesAt = n; set(glows, n++, 0, -9, 0, 0, 0, 0, 0, 0, EYES, 0, 0, 0); count(glows, n); for (const a of [glows.a, glows.b, glows.c]) push(a, 0, n);
          for (let i = 0; i < MAX.lamps; i++) { const v = moths.v, o = i * 8; if (i < moths.n) { lampV[i].set(v[o] - origin.x, v[o + 1] + .04, v[o + 2] - origin.z, 1); lampC[i].set(v[o + 3], v[o + 4], v[o + 5], 0); } else lampV[i].set(0, -99, 0, 0); }
        } else {                                     // seats for the crows; what moves near by
          seats.clear(); if (tier.flocks) for (const q of blocks) if (q.s) for (let i = 0, v = q.s.seats; i < v.length; i += 4) { const d = (v[i] - ex) ** 2 + (v[i + 2] - ez) ** 2; if (d > 250) seats.add(d, v, i); } recast = true;
        }
        slice = (slice + 1) % 4;
      } while (whole && slice);
      const ms = performance.now() - t0; stats.refreshes++; stats.refreshMs = ms; if (!whole) stats.worstRefresh = Math.max(stats.worstRefresh, ms);
    }
    // Who is drawn as something that moves: the nearest of the marked spots, of the blocks' own swings and roundabouts, and the door.
    const pool = [];
    function castMovers(ex, ez) {
      recast = false; pool.length = 0; if (door.on) { door.c.d = 0; pool.push(door.c); }
      for (const c of spots) { if (c.still && power(c.still) > 0) continue; c.d = Math.hypot(c.x - ex, c.z - ez); if (c.d < c.far * (quality === 'low' ? .6 : 1)) pool.push(c); }
      for (const q of blocks) { if (!q.s) continue; for (const m of q.s.movers) { const c = m.c || (m.c = Object.assign(record(m.M.how, m.part, m.M, m.x, m.y, m.z, m.yaw, m.s, m.own), { of: m })); c.d = Math.hypot(c.x - ex, c.z - ez); c.lone = !!m.M.one; if (c.d < c.far * (quality === 'low' ? .6 : 1)) pool.push(c); } }
      pool.sort((a, b) => a.d - b.d);
      // of four swings side by side only one moves: the one with the lowest number of its own
      for (let i = pool.length - 1; i >= 0; i--) { const a = pool[i]; if (!a.lone) continue; for (const b of pool) if (b !== a && b.lone && b.part === a.part && near2(a.x, a.z, b.x, b.z, 9) && b.own < a.own) { pool.splice(i, 1); break; } }
      if (pool.length > tier.movers) pool.length = tier.movers;
      for (const c of cast) if (c.of && !pool.includes(c)) release(c);
      let key = ''; for (const c of pool) { if (c.of && !c.taken && hide(c.of.b, c.part, c.x, c.z, true)) c.taken = c.of.b; else if (c.taken) hide(c.taken, c.part, c.x, c.z, true); key += c.part + Math.round(c.x) + ',' + Math.round(c.z) + (c.d < 18 ? 'a' : c.d < 55 ? 'b' : 'c'); }
      if (key === castKey) return; castKey = key; cast.length = 0; for (const c of pool) cast.push(c); pour(); stats.movers = cast.length;
    }
    function moveAll(dt) {
      for (let i = 0; i < cast.length; i++) {
        const c = cast[i], x = c.x - origin.x, z = c.z - origin.z; if (c.door) { place(c.slot, x, c.y, z, c.yaw, 'y', 0, null, 0, 1); continue; }
        if (!c.needs || power(c.needs) > 0) c.t += dt; const H = c.how, o = c.o, a = H.angle(c.t + c.own * 50, o, c.tall, c.own), b = H.across ? H.across(c.t + c.own * 50, o, c.tall, c.own) : 0, y = c.y + (H.lift ? H.lift(c.t, o, c.tall, c.own) : 0), axis = o.axis || H.axis;
        place(c.slot, x, y, z, c.yaw, axis, a, H.second, b, c.s, c.pivot); if (c.glowSlot >= 0) place(c.glowSlot, x, y, z, c.yaw, axis, a, H.second, b, !c.lamp || power(c.lamp) > 0 ? c.s : 0, c.pivot);
      }
    }
    const asLamp = { id: null, group: null }, power = name => { asLamp.id = name; asLamp.group = name; return world.strength(asLamp); };

    /* ---------- what the houses' shapes tell ---------- */
    // Where a house's ridge, the edge over its front and its tallest chimney pot are, and which of its upper windows glow (and how: a television's are blue,
    // some have somebody in them already): read from the kit's own shapes once, at load.
    async function learn() {
      const read = (part, lod, fn) => { const bt = plain.batches.get(P.PARTS.get(part)); if (!bt || !bt.lods.length) return; const l = bt.lods[Math.min(lod, bt.lods.length - 1)], had = l.own; for (const { geometry: g } of l.meshes) fn(g.attributes, g.index.array); l.own = had; };
      let t0 = performance.now(); for (const H of P.HOUSES.values()) {
        if (!P.PARTS.has(H.id)) continue; const R0 = [-.36, -.12, .12, .36, -.36, -.12, .12, .36].map(u => u * H.w), Z0 = R0.map((_, k) => k < 4 ? 0 : H.d / 2 - .07), top = R0.map(() => -1); let py = -1, px = 0, pz = 0, n = 0;
        read(H.id, 1, (a, ix) => {
          const p = a.position.array; for (let i = 0; i < ix.length; i += 3) { const A = ix[i] * 3, B = ix[i + 1] * 3, C = ix[i + 2] * 3, x0 = p[A], z0 = p[A + 2], x1 = p[B], z1 = p[B + 2], x2 = p[C], z2 = p[C + 2]; const D = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0); if (Math.abs(D) < 1e-7) continue; for (let k = 0; k < 8; k++) { const X = R0[k], Z = Z0[k], u = ((X - x0) * (z2 - z0) - (x2 - x0) * (Z - z0)) / D, v = ((x1 - x0) * (Z - z0) - (X - x0) * (z1 - z0)) / D; if (u < -.001 || v < -.001 || u + v > 1.001) continue; top[k] = Math.max(top[k], p[A + 1] * (1 - u - v) + p[B + 1] * u + p[C + 1] * v); } }
          for (let i = 0; i < p.length; i += 3) if (p[i + 1] > py + .001) { py = p[i + 1]; px = p[i]; pz = p[i + 2]; }
        });
        if (py < 0) continue; let sx = 0, sz = 0; read(H.id, 1, a => { const p = a.position.array; for (let i = 0; i < p.length; i += 3) if (p[i + 1] > py - .12 && Math.abs(p[i] - px) < .35 && Math.abs(p[i + 2] - pz) < .35) { sx += p[i]; sz += p[i + 2]; n++; } });
        const roof = Math.min(...top.filter((v, k) => k < 4 && v > 2)); shapes.houses.set(H.id, { tops: R0.flatMap((x, k) => top[k] > 2 ? [x, top[k], Z0[k]] : []), pot: n && py > roof + .35 ? [sx / n, py - .05, sz / n] : null });
        for (const v of H.lits || []) {
          const part = `${H.id}_lit_${v}`; if (!P.PARTS.has(part) || !H.up) continue; const out = [];
          for (const [wi, mid, w, sill, head, kind] of H.up) {
            if (kind === 'boards' || head - sill < .8 || !H.out[wi]) continue; const [axis, at, , , t, , more] = H.out[wi], side = more && more.side || Math.sign(at) || 1, plane = at + side * (t / 2 - .085); let sum = 0, area = 0, red = 0, blue = 0, dark = 0, flat2 = 0;
            read(part, 0, (a, ix) => { const p = a.position.array, c = a.color.array; for (let i = 0; i < ix.length; i += 3) { const A = ix[i], B = ix[i + 1], C = ix[i + 2], u = (axis === 'x' ? p[A * 3] + p[B * 3] + p[C * 3] : p[A * 3 + 2] + p[B * 3 + 2] + p[C * 3 + 2]) / 3, y = (p[A * 3 + 1] + p[B * 3 + 1] + p[C * 3 + 1]) / 3, o = (axis === 'x' ? p[A * 3 + 2] : p[A * 3]) * side - plane * side; if (Math.abs(u - mid) > w / 2 + .02 || y < sill - .02 || y > head + .02 || Math.abs(o) > .16) continue; const g = c[A * 4 + 3]; if (g > 8) { const k = Math.abs((p[B * 3 + 1] - p[A * 3 + 1])) + Math.abs(p[C * 3 + 1] - p[B * 3 + 1]) + .01; sum += g * k; area += k; red += c[A * 4] * k; blue += c[A * 4 + 2] * k; flat2 = Math.max(flat2, o); } else dark++; } });
            if (area < .2) continue; const off = plane * side + Math.min(flat2, .03) + .011, x = axis === 'x' ? mid : off * side, z = axis === 'x' ? off * side : mid, yaw = axis === 'x' ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2; out.push(x, sill + .02, z, yaw, w - .05, head - sill - .04, blue > red ? 1 : dark > 5 ? 2 : 0);
          }
          if (out.length) shapes.lits.set(part, Float32Array.from(out));
        }
        if (performance.now() - t0 > 8) { await new Promise(ok => setTimeout(ok, 0)); t0 = performance.now(); }
      }
    }
    async function load() {
      if (loading) return loading;
      return loading = (async () => {
        if (plain && plain.load) await Promise.resolve(plain.load()).catch(() => {}); if (freed) return;
        makeAir(); makeGlows(); makeMotes(); makePanes(); makePapers(); makeBeasts(); makeMovers(); if (plain && plain.batches) await learn(); if (freed) return;
        spots.length = 0; for (const how in HOWS) for (const o of P.MARKED[how] || NOTHING) {
          const own = P.hash(Math.round(o.x * 10), Math.round(o.z * 10), 57, 3); if (P.PARTS.has(o.part)) spots.push(record(how, o.part, o, o.x, o.y, o.z, o.yaw, o.s || 1, own));
          // (two hands of one clock: from ten past two they run backwards, far too fast)
          for (const [part, from, runs] of [[o.minute, TAU / 6, .42], [o.hour, TAU * 13 / 72, .035]]) if (part && P.PARTS.has(part)) spots.push(record(how, part, { ...o, from, runs }, o.x, o.y, o.z, o.yaw, 1, 0));
        }
        for (const e of blocks) seen.delete(e.b); loaded = true; asked = true; seat();
      })();
    }

    /* ---------- every frame ---------- */
    function seat() { for (const m of meshes) { m.position.set(origin.x < 1e8 ? origin.x : 0, 0, origin.z < 1e8 ? origin.z : 0); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; } }
    const wrap = (v, by) => v - Math.floor(v / by) * by, show = (d, on) => { d.mesh.visible = on && d.n > 0 || !d.mesh.userData.drawn; }, _d = new THREE.Vector3();
    function update(eye, dt) {
      if (!world || !loaded) return; dt = Math.min(dt, .1); clockV.x = (clockV.x + dt) % 86400; const t = clockV.x, ex = eye.x, ez = eye.z;
      const ox = Math.round(ex / WINDOW) * WINDOW, oz = Math.round(ez / WINDOW) * WINDOW, moved = ox !== origin.x || oz !== origin.z; if (moved) { origin.x = ox; origin.z = oz; originV.set(ox, 0, oz); seat(); } eyeV.set(ex - ox, eye.y, ez - oz);
      if (env.camera) { env.camera.getWorldDirection(_d); look.x = _d.x; look.y = _d.y; look.z = _d.z; }
      // the wind goes round a little and comes in long breaths; what floats is carried by the sum of it
      const a = .53 + Math.sin(t * .021) * .35, w = .55 + Math.sin(t * .11) * .16 + Math.sin(t * .037 + 2) * .15; windV.x = Math.cos(a) * w; windV.y = Math.sin(a) * w;
      driftV.x = wrap(driftV.x + windV.x * dt * .28, FAR); driftV.y = wrap(driftV.y + windV.y * dt * .28, FAR); driftV.z = wrap(driftV.z - windV.x * dt * .011, 5); driftV.w = wrap(driftV.w - windV.y * dt * .011, 5);
      const dark = byHand ?? (env.sky ? env.sky.dark || 0 : 0); rollV = dark; clockV.y = rollV; clockV.z += ((rollV > .3 ? 1 : 0) - clockV.z) * Math.min(1, dt * 1.6); if (rolled !== rollV > .3) { rolled = rollV > .3; asked = true; }
      const active = plain && plain.active ? plain.active.length : 0, away = (ex - last.x) ** 2 + (ez - last.z) ** 2;
      if (away > 120 * 120) fresh = true; dress();
      if (fresh || moved) { if (active || !plain) { if (fresh) arrive(); refresh(ex, ez, true); fresh = false; } }
      else if (slice || asked && t - last.t > .25 || away > 36 || active !== last.blocks && t - last.t > .5 || world.changes !== last.changes) refresh(ex, ez, false); else if (wantN) readOne();
      if (recast && !slice) castMovers(ex, ez);
      const thick = under ? -.6 : .52 + (share.park || 0) * .2 + (share.allot || 0) * .15 + (share.flood || 0) * .35 + extra * .5 + rollV * .12; airV.x += (thick - airV.x) * (first ? 1 : Math.min(1, dt * .4)); first = false; airV.y = under ? 1 : 0;
      people(dt, ex, eye.y, ez); let n = 0; if (tier.rats || tier.flocks) { n = scurry(dt, 0); n = fly(dt, ex, ez, n); } count(beasts, n); if (n) { push(beasts.a, 0, n); push(beasts.b, 0, n); push(beasts.c, 0, n); } stats.crows = n;
      if (door.on) doorStep(dt, ex, ez); if (stray.on) strayStep(dt, ex, ez); if (eyes.on) eyesStep(dt, ex, ez); moveAll(dt); tick(dt);
      show(air, true); show(glows, true); show(motes, true); show(panes, true); show(papers, tier.papers > 0); show(beasts, true); gear.mesh.visible = cast.length > 0 || !gear.mesh.userData.drawn;
      let draws = 0, tris = 0; for (let i = 0; i < meshes.length; i++) { const m = meshes[i]; if (!m.visible) continue; const k = m.castShadow ? 2 : 1; draws += k; tris += k * (m === gear.mesh ? (m.userData.count || 3) / 3 : m.geometry.instanceCount * m.geometry.index.count / 3); } stats.draws = draws; stats.triangles = tris;
    }
    let first = true, freed = false;
    // Somewhere else all at once: everybody begins anew there.
    function arrive() { cIs.fill(NONE); fIs.fill(0); fTime.fill(0); fMany.fill(0); for (const s of slots) s.on = false; for (const r of rats) r.on = false; for (const c of cast) release(c); cast.length = 0; castKey = '-'; door.on = false; door.c = null; stray.on = eyes.on = false; first = true; recast = true; }
    function use(w) { world = w; origin.x = origin.z = 1e9; last.x = last.z = 1e9; loot.length = 0; gone.clear(); left.clear(); blocks.length = 0; fresh = true; rnd = numbers(Date.now()); scareT = R(35, 80); busyT = 0; if (loaded) arrive(); }
    function setQuality(q) {
      if (q === quality || !TIERS[q]) return; quality = q; tier = TIERS[q]; asked = true;
      if (loaded) { arrangeAir(); arrangeMotes(); gear.mesh.castShadow = tier.shadow; shapeOf.clear(); castKey = '-'; for (const s of slots) s.on = false; for (const m of cast) if (m.of) m.taken = null; }
    }
    // Gives everything back, when the level is left.
    function free() { freed = true; loaded = false; for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } field.dispose(); blank.dispose(); if (skin) { skin.one.dispose(); skin.two.dispose(); } group.removeFromParent(); }
    // Whatever is only seen now and then is drawn once while the curtain is still down.
    function prewarm() { if (loaded) for (const m of meshes) { m.userData.drawn = false; m.visible = true; } }
    function collected(x, z) { let best = 16, found = null; for (const v of loot) { const d = (v.x - x) ** 2 + (v.z - z) ** 2; if (d < best) { best = d; found = v; } } gone.add(found ? takenLoot(found.x, found.z) : takenLoot(x, z)); asked = true; }
    self = { group, load, use, update, setQuality, stats, free, prewarm, loot, collected, startle, busy, scare, roll(v) { byHand = v == null ? null : clamp01(v); }, reseed(n) { rnd = numbers(n); scareT = R(35, 80); }, hear: null, get shapes() { return shapes; }, get slots() { return slots; } };
    return self;
  }
  return Object.assign(P, { life, live, MOVES, SCARES });
});
