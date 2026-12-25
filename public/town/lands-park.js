// The Folded Town: the park (land 'park') and the allotments (land 'allot'). Their things: parts-park.js.
//
// The one place in the town where one sees far. A block of park is a lawn with mist on it, one thing in the middle that
// somebody left as it was, a path that comes in from every side and runs round it, old lamps along the path, and trees and
// bushes only at its borders: from every lawn there are lit windows behind the railings.
//   P.palmhouse(b, x, z, yaw, { lit })     the glasshouse whole: shell, palms, lamps, glowing panes, its floor and roof
//   P.lampAt(b, x, z, yaw, { id, dead, live, part })   one old lamp with its light and its glow
//   P.lanternAt(b, x, z, y, { id, reach, power })      a hurricane lamp put down somewhere (y: on what), alight
// What comes back from one block to the next: a path crosses a border without a street where hash() of that border says.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./clutter.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, BLOCK } = P, PI = Math.PI, TAU = PI * 2, GAS = [1, .66, .3], FLAME = [1, .5, .16];
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ================================================================ what both lands use */
  function lampAt(b, x, z, yaw = 0, { id = `p${b.bx}:${b.bz}:${Math.round(x * 2)}:${Math.round(z * 2)}`, dead = false, live = 0, part = 'lamp_old', color = GAS, power = 1.7, reach = 17 } = {}) {
    const L = P.LAMPS[part], a = P.lean(b, x, z) * .22, [tx, tz] = a ? P.tilt(b, x, z, yaw, a) : [0, 0]; b.add(part, x, z, yaw, 1, 0, tx, tz); b.reserve(x, z, .5); if (dead) return null;
    b.lamp(x + Math.sin(yaw) * L.out, L.y, z + Math.cos(yaw) * L.out, color, L.size, { id, group: 'park', reach, power, live }); b.whileLit(id, part + '_glow', x, z, yaw, 1, 0, tx, tz); return id;
  }
  function lanternAt(b, x, z, y = 0, { id = `n${b.bx}:${b.bz}:${Math.round(x * 4)}:${Math.round(z * 4)}`, reach = 8, power = .7, live = 1 } = {}) {
    const yaw = b.rand(0, 6.2); b.add('park_lantern', x, z, yaw, 1, y); b.lamp(x, y + .32, z, FLAME, .22, { id, group: 'lantern', reach, power, live }); b.whileLit(id, 'park_lantern_glow', x, z, yaw, 1, y); return id;
  }
  // A place of its own coordinates: `set` puts things in it by its own x and z (its front is +z), whatever way it is turned.
  function place(b, x, z, yaw) {
    const c = Math.cos(yaw), n = Math.sin(yaw), at = (px, pz) => [x + px * c + pz * n, z + pz * c - px * n];
    const put = (name, px, pz, r = 0, s = 1, y = 0, ...t) => { const q = at(px, pz); b.add(name, q[0], q[1], yaw + r, s, y, ...t); return q; };
    const houses = []; return { x, z, yaw, at, houses, set: put,
      house: (id, px, pz, r, o) => { const q = at(px, pz), H = P.put(b, id, q[0], q[1], yaw + r, o); if (H) houses.push(q); return H; },
      paint: (ch, px, pz, r, v = 1, soft = .5, set) => { const q = at(px, pz); b.paint(ch, q[0], q[1], r, v, soft, set); },
      strip: (ch, ax, az, bx, bz, half, v = 1, soft = .5, set) => { const q = at(ax, az), w = at(bx, bz); b.strip(ch, q[0], q[1], w[0], w[1], half, v, soft, set); },
      lamp: (px, pz, r = 0, o) => { const q = at(px, pz); return lampAt(b, q[0], q[1], yaw + r, o); }, lantern: (px, pz, y, o) => { const q = at(px, pz); return lanternAt(b, q[0], q[1], y, o); },
      light: (px, y, pz, color, size, o) => { const q = at(px, pz); b.lamp(q[0], y, q[1], color, size, o); }, glow: (id, name, px = 0, pz = 0, r = 0) => { const q = at(px, pz); b.whileLit(id, name, q[0], q[1], yaw + r); },
      grave: (px, pz) => { const q = at(px, pz); grave(b, q[0], q[1]); }, loot: (kind, px, pz) => { const q = at(px, pz); b.loot(kind, q[0], q[1]); }, keep: (px, pz, r) => { const q = at(px, pz); b.reserve(q[0], q[1], r); } };
  }
  const IN = 3;                                      // (graves stay this far from a block's border: what stands beyond it is another's)
  const grave = (b, x, z) => { if (x > IN && z > IN && x < BLOCK - IN && z < BLOCK - IN && b.roadGap(x, z) > .5) b.grave(x, z); };
  // Sown by chance, each only where there is room: pick() names it; keep: metres of its own; from, to: how far from the border.
  function sow(b, n, pick, { keep = 1.5, tries = 3, on = null, from = 4, scale = [.9, 1.12], lean = 0, each = null } = {}) {
    let made = 0; for (let i = 0; i < n * tries && made < n; i++) {
      const q = on ? on() : [b.rand(from, BLOCK - from), b.rand(from, BLOCK - from)]; if (!b.free(q[0], q[1], keep, 1.6)) continue; const name = pick(), s = b.rand(scale[0], scale[1]), yaw = b.rand(0, TAU), a = lean + P.lean(b, q[0], q[1]) * .2, t = a > .01 ? P.tilt(b, q[0], q[1], yaw, a) : [0, 0];
      b.add(name, q[0], q[1], yaw, s, 0, t[0], t[1]); b.reserve(q[0], q[1], keep * .8); made++; if (each) each(q[0], q[1], name);
    } return made;
  }
  const TREES = ['tree_bare_b', 'tree_bare_b', 'tree_bare_a', 'tree_plane_a', 'tree_poplar', 'tree_yew', 'tree_willow'];

  // The four borders. Where a street runs, its pavement and an edge behind it with a way in at `gate`; where none does, nothing:
  // the lawn goes on. -> [{ side, x, z, yaw (into the block), street, open }], one way in for each border one can cross.
  function borders(b, { edge, gate, wide }) {
    const ways = [];
    for (const s of P.sides(b)) {
      const m = s.along === 'x' ? b.bx : b.bz, t = 40 + hash(s.line, m, s.along === 'x' ? 611 : 612, 5) * 48;
      if (s.kind === 'rail') { P.rail(b, s); continue; } if (s.kind === 'motorway') { P.motorway(b, s); continue; }
      if (s.kind) {
        P.pave(b, s, { dead: .16, drops: [] }); P.clutter(b, s); if (b.rnd() < .6) P.parked(b, s, { share: .35 });
        edge(s, t, wide); const g = s.at(t, s.edge + .5); ways.push({ side: s, x: g.x, z: g.z, yaw: g.yaw + PI, street: true }); gate(s, t);
      } else { const g = s.at(t, 0); ways.push({ side: s, x: g.x, z: g.z, yaw: g.yaw + PI, street: false }); }
    }
    return ways;
  }
  // Lengths of `long` metres from the corner to the way in, and on from there to the other corner. (None under the Fold's paper.)
  function along(b, s, t, wide, long, off, put) {
    for (const [a, e] of [[s.from + .3, t - wide / 2], [t + wide / 2, s.to - .3]]) { const n = Math.max(1, Math.round((e - a) / long)), l = (e - a) / n; for (let i = 0; i < n; i++) { const p = s.at(a + (i + .5) * l, s.edge + off); if (P.foldDepth(b.x0 + p.x, b.z0 + p.z) > 0) put(p.x, p.z, p.yaw, i, l / long); } }
  }
  const curve = (a, m, c, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * c[0], u * u * a[1] + 2 * u * t * m[1] + t * t * c[1]]; };
  // A path: a curve from a to c that bows out at m, laid in strips; at(i) of its points for what stands along it.
  function path(b, a, m, c, { mask = 'gravel', half = 1.5, wet = .3, keep = half + .3 } = {}) {
    const far = Math.hypot(a[0] - m[0], a[1] - m[1]) + Math.hypot(c[0] - m[0], c[1] - m[1]), n = Math.max(2, Math.round(far / 7)), pts = [];
    for (let i = 0; i <= n; i++) { const q = curve(a, m, c, i / n); pts.push(q); if (!i) continue; const p = pts[i - 1]; b.strip(mask, p[0], p[1], q[0], q[1], half, 1, .35); b.strip('grass', p[0], p[1], q[0], q[1], half * .8, 0, .6, true); b.reserve(lerp(p[0], q[0], .5), lerp(p[1], q[1], .5), Math.max(keep, far / n / 2)); if (b.rnd() < wet) b.strip('wet', p[0], p[1], q[0], q[1], b.rand(.4, half), b.rand(.6, 1), .8); }
    return pts;
  }

  /* ================================================================ the park */
  // Along a path: lamps on one side and the other, now and then a bench under one, its bin, hoops of iron where a bed was.
  function alongPath(b, pts, { every = 3, off = 2.1, dead = .22, first = 1, bench = .5 } = {}) {
    for (let i = first, k = 0; i < pts.length - 1; i += every, k++) {
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, e = k % 2 ? 1 : -1, nx = -(q[1] - p[1]) / l * e, nz = (q[0] - p[0]) / l * e, x = p[0] + nx * off, z = p[1] + nz * off, yaw = Math.atan2(-nx, -nz); if (b.roadGap(x, z) < 3 || x < 0 || z < 0 || x > BLOCK || z > BLOCK) continue;
      const r = b.rnd(); lampAt(b, x, z, yaw, { dead: r < dead, live: r > .93 ? 1 : 0 });
      if (b.rnd() < bench) { const sx = (q[0] - p[0]) / l * 1.9, sz = (q[1] - p[1]) / l * 1.9; b.add(b.pick(['bench', 'bench_b']), x + nx * .2 + sx, z + nz * .2 + sz, yaw); b.reserve(x + sx, z + sz, 1.1); if (b.rnd() < .4) b.add('bin_street', x + nx * .2 - sx * .7, z + nz * .2 - sz * .7, yaw); if (b.rnd() < .12) b.add(b.pick(['stuff_shoes', 'stuff_newspapers', 'stuff_suitcase', 'pram']), x + sx * 1.9 - nx * .5, z + sz * 1.9 - nz * .5, yaw + b.rand(-.5, .5)); }
      if (b.rnd() < .3) for (const u of [-1, 1]) b.add('park_hoops', x + (q[0] - p[0]) / l * 3.3 * u + nx * -.35, z + (q[1] - p[1]) / l * 3.3 * u + nz * -.35, yaw);
    }
  }
  // The glasshouse. Its floor is flags; two lamps hang over the beds and whitewash glows with them.
  function palmhouse(b, x, z, yaw, { lit = true, id = `g${b.bx}:${b.bz}` } = {}) {
    const g = place(b, x, z, yaw), { lamps } = P.PALMS; g.set('park_palmhouse', 0, 0); g.set('park_palmhouse_in', 0, 0); g.strip('grass', 0, -6, 0, 6, 5.4, 0, .4, true); g.strip('pave', 0, -4.2, 0, 4.2, 4.6, 1, .3); g.keep(0, -4, 6); g.keep(0, 4, 6);
    if (lit) { lamps.forEach(([px, pz], i) => g.light(px, 3.6, pz, [1, .78, .42], .5, { id, group: 'park', reach: 15, power: 2.6, live: i ? 1 : 0 })); g.glow(id, 'park_palmhouse_lit'); }
    for (const [px, pz] of [[-2.6, -6.4], [2.7, 0], [-2.4, 5.6]]) g.grave(px, pz); return g;
  }

  // What stands in the middle: each builds at (0, 0) of its place, whose front (+z) looks at the way in one comes by.
  // r: how far it reaches; ring: the path round it (its radius, 0: the paths come right up); alone: no trees sown near.
  const LAWNS = {
    // The band has gone, the lamps are lit, forty chairs wait in rows. One is turned round.
    bandstand: { r: 21, ring: 0, make(b, g) {
      const id = `band${b.bx}:${b.bz}`; g.paint('gravel', 0, 3, 16, 1, .3); g.paint('grass', 0, 3, 15, 0, .4, true); g.set('park_bandstand', 0, 0); g.set('park_band', 0, -.6, 0, 1, .15);
      g.light(0, 3.2, 0, [1, .68, .32], .9, { id, group: 'park', reach: 21, power: 2.8 }); g.glow(id, 'park_bandstand_glow');
      for (let r = 0; r < 4; r++) for (const x of [-4.3, -1.75, 1.75, 4.3]) { const q = b.rnd(), a = -x * .05; if (q < .1) g.set('park_chair_down', x, 7.4 + r * 1.75, b.rand(0, 6)); else if (q > .17) g.set('park_chairs', x + b.rand(-.1, .1), 7.2 + r * 1.75 + Math.abs(x) * -.12 + b.rand(-.08, .08), PI + a); }
      g.set('park_chair', b.rand(-.3, .3), 14.6, b.rand(-.2, .2)); for (const [x, z] of [[-11.5, 6], [11.5, 6]]) g.lamp(x, z, 0, { dead: b.rnd() < .3 }); for (const [x, z] of [[-3, 9], [5, 12]]) g.set('litter', x, z, b.rand(0, 6));
      for (const [x, z] of [[0, -6.5], [-8, 0], [8.5, -2], [-11, 14], [11, 14]]) g.grave(x, z); if (b.rnd() < .2) g.loot('ammo', 2.4, 1.8);
    } },
    // The boating pond. The swans are tied up for the winter but one, and that one lies in the middle and looks this way.
    pond: { r: 24.5, ring: 22.6, make(b, g) {
      const blobs = [[0, 0, 12], [8, 4, 9], [-9, -3, 9.5]]; for (const [x, z, r] of blobs) { g.paint('grass', x, z, r + 1.2, 0, .3, true); g.paint('mud', x, z, r + 1.4, 1, .4); } for (const [x, z, r] of blobs) g.paint('wet', x, z, r + .4, 1, .12);
      const rim = t => { let m = 0; for (const [x, z, r] of blobs) { const u = x * Math.sin(t) + z * Math.cos(t), v = x * Math.cos(t) - z * Math.sin(t); if (Math.abs(v) < r) m = Math.max(m, u + Math.sqrt(r * r - v * v)); } return m; };
      // stone where one walks, reeds where one does not
      const stage = .5; for (let t = -1.55; t < 1.75;) { const r = rim(t), dt = 2.44 / r, a = t + dt / 2, m = rim(a), p = rim(a - .04), q = rim(a + .04), slope = Math.atan2(q - p, .08 * m); if (Math.abs(a - stage) > 1.5 / m) g.set('park_rim', Math.sin(a) * (m + .2), Math.cos(a) * (m + .2), a - slope); t += dt / Math.max(.6, Math.cos(slope)); }
      for (let i = 0; i < 13; i++) { const t = 2 + i * .22 + b.rand(-.07, .07), m = rim(t) + b.rand(-1.4, .3); g.set('reeds', Math.sin(t) * m, Math.cos(t) * m, b.rand(0, 6), b.rand(.85, 1.2)); }
      const m = rim(stage), sx = Math.sin(stage), cz = Math.cos(stage); g.set('park_stage', sx * (m - 2.2), cz * (m - 2.2), stage + PI);
      for (const [d, off, a] of [[-3.3, 2.2, .1], [-5.4, 2.3, -.12], [-3.6, -2.25, 3.3]]) g.set('park_swan', sx * (m + d) + cz * off, cz * (m + d) - sx * off, stage + PI / 2 + a, 1, -.06); g.set('park_swan', -3.5, -1.5, b.rand(-.25, .25), 1, -.06); g.set(b.rnd() < .5 ? 'park_swan_down' : 'park_swan', -11, -6, 2.2, 1, -.1);
      g.lamp(sx * (m + 1.7) + cz * 2.2, cz * (m + 1.7) - sx * 2.2, stage + PI, { id: `pond${b.bx}:${b.bz}`, power: 1.15 }); g.lamp(-14, 9.5, 0, { dead: b.rnd() < .4 });
      const w = g.at(-14.6, -13.2); b.add('tree_willow', w[0], w[1], b.rand(0, 6), 1.05); b.reserve(w[0], w[1], 4); const v = g.at(6.5, -13.6); b.add('tree_willow', v[0], v[1], b.rand(0, 6), .85); b.reserve(v[0], v[1], 3);
      g.house('park_kiosk', sx * 27 - cz * 6, cz * 27 + sx * 6, stage + PI, { lit: .75, force: true }); for (const [x, z] of [[19.5, 3], [-18.5, 1]]) g.set('bench', x, z, x > 0 ? -PI / 2 : PI / 2);
      for (const [x, z] of [[0, 16.2], [-17, 8.5], [18.6, -5], [-4, -17], [12, 17.5]]) g.grave(x, z); if (b.rnd() < .2) g.loot('cells', sx * (m - 4.6), cz * (m - 4.6));
    } },
    // Swings, a slide, a rocket. The hard ground under them is worn hollow and full of rain.
    playground: { r: 21, ring: 0, make(b, g) {
      g.paint('yard', 0, 0, 15, 1, .25); g.paint('grass', 0, 0, 14, 0, .3, true); const S = P.SWING, sw = [-6.5, -5, .25], y = g.yaw + sw[2], base = g.at(sw[0], sw[1]), q = place(b, base[0], base[1], y); q.set('park_swings', 0, 0);
      const loose = Math.floor(b.rnd() * 4); S.x.forEach((x, i) => q.set(i === loose ? 'park_swing_loose' : 'park_swing_seat', x, 0, i === loose ? .3 : 0, 1, S.y)); for (const x of S.x) q.paint('wet', x, 0, .8, 1, .5);
      g.set('park_slide', 5.5, -5.5, -.7); g.set('park_rocket', 9, 3.5, .4); g.set('park_roundabout', 0, 4, b.rand(0, 6)); g.set('park_seesaw', -8, 4.5, .9); g.paint('wet', 0, 4, 2.6, .9, .4); g.paint('wet', 4.2, -3.2, 1.6, 1, .4);
      g.set('bench', -3.5, 11.6, PI); g.set('bench_b', 3.5, 11.8, PI); g.set('pram', 5.6, 11.4, b.rand(1.6, 2.4)); g.set('bin_street', 0, 12, 0); g.set('stuff_rocking_horse', 11.6, -4, 2); g.set('park_fountain', -12.5, 0, 0);
      g.lamp(-1.2, -9.4, 0, { id: `play${b.bx}:${b.bz}`, power: 1.2 }); g.lamp(12.6, 9, 0, { dead: b.rnd() < .4 }); g.lamp(-12, 9.5, 0, { dead: b.rnd() < .4 });
      if (b.rnd() < .7) { const p = g.at(-21, -13); if (b.free(p[0], p[1], 6.6)) { b.add('park_pool', p[0], p[1]); b.paint('grass', p[0], p[1], 7.4, 0, .3, true); b.paint('yard', p[0], p[1], 7.6, 1, .2); b.reserve(p[0], p[1], 7); } }
      for (const [x, z] of [[-6.5, -10.5], [9.5, -10], [12.5, 0], [-12, -6], [0, 8.6], [-9, 9.5]]) g.grave(x, z); if (b.rnd() < .2) g.loot('med', 7.6, 5.4);
    } },
    // The bowling green, cut close, a ditch round it. The last woods lie where they stopped, and the club's lamp shines on them.
    bowls: { r: 25, ring: 24, make(b, g) {
      const R = 13.5; for (const [ax, az, bx, bz] of [[-R, -R, R, -R], [R, -R, R, R], [R, R, -R, R], [-R, R, -R, -R]]) { g.strip('grass', ax, az, bx, bz, .8, 0, .3, true); g.strip('mud', ax, az, bx, bz, .9, 1, .3); g.strip('wet', ax, az, bx, bz, .55, .95, .4); }
      const h = R + 2.1; for (let i = 0; i < 12; i++) { const t = -h + 1.2 + i * 2.42; if (i > 8 || i < 3) continue; g.set('hedge_low', h, t, PI / 2); g.set('hedge_low', -h, t, PI / 2); } for (const e of [-1, 1]) { g.set('hedge_low', e * 11.2, h, 0); g.set('hedge_low', e * 13.6, h, 0); g.set('park_bed', e * 6.4, h + .4, 0); }
      const H = g.house('park_pavilion', 0, -R - 5.6, 0, { lit: .85, shut: .2 }); g.set('park_woods', b.rand(-1.5, 1.5), -9.4, b.rand(-.15, .15)); g.lamp(-6.2, -R - 1.3, 0, { power: 1.9, dead: false }); g.set('park_chair', 5.6, -R - 1.2, .3); g.set('park_chair_down', 7, -R - 1.1, 1); for (const e of [-1, 1]) g.set('bench', e * (h - 1.1), 8.4 * e, -e * PI / 2);
      if (H) g.lantern(-3.2, -R - 2.6, 0, { reach: 9, power: .8 }); g.lamp(-h - .9, 13, 0, { dead: b.rnd() < .3 }); g.lamp(h + .9, -5, 0, { dead: b.rnd() < .5 }); for (const [x, z] of [[-5, 3], [6, 7], [-9, -9], [10, -8], [0, 17.8], [-7.5, -R - 9]]) g.grave(x, z); if (b.rnd() < .2) g.loot('ammo', 1.2, -R - 1.6);
    } },
    // Planes in two rows, and half way down them a stone nobody stands on any more. Wet feet lead away from it.
    avenue: { r: 9, ring: 7.5, avenue: true, make(b, g) {
      g.paint('gravel', 0, 0, 8.6, 1, .3); g.paint('grass', 0, 0, 7.8, 0, .4, true); g.set('park_plinth', 0, 0); g.set('park_prints', .2, 4.4, .04); g.set('park_prints', .55, 10.2, .1); for (const [x, z, y] of [[-5.6, 3.6, 2.15], [5.6, 3.6, -2.15], [-5.6, -3.6, 1], [5.6, -3.6, -1]]) g.set(b.pick(['bench', 'bench_b']), x, z, y);
      const id = `ston${b.bx}:${b.bz}`; g.lamp(-4.6, 6.2, 0, { id, power: 1.15 }); g.lamp(4.6, -6.2, 0, { dead: b.rnd() < .4 }); for (const [x, z] of [[-3, 0], [3.4, 1], [0, -4], [7, 7]]) g.grave(x, z); if (b.rnd() < .2) g.loot('med', -5, 5);
    } },
    // The palm house, lit from inside and warm in there, and the clock of flowers before it.
    palms: { r: 22, ring: 21, make(b, g) {
      const lit = b.rnd() < .85, h = g.at(0, -8.5); palmhouse(b, h[0], h[1], g.yaw, { lit }); g.strip('gravel', 0, 0, 0, 21, 2.4, 1, .3); g.strip('grass', 0, 0, 0, 21, 2, 0, .5, true); g.paint('gravel', 0, 12.6, 7, 1, .3); g.paint('grass', 0, 12.6, 6, 0, .5, true); g.set('park_clock', 0, 11.6);
      for (const e of [-1, 1]) { for (let i = 0; i < 3; i++) { g.set('park_bed', e * 8.6, -13 + i * 5.4, PI / 2); if (i) g.set('park_hoops', e * 7.2, -13 + i * 5.4 - 2.6, PI / 2); } g.lamp(e * 5, 2.6, 0, { dead: b.rnd() < .25 }); g.set('planter', e * 2.4, 1.2, 0); g.set('bench', e * 7.6, 12.6, -e * PI / 2); }
      if (b.rnd() < .5) g.set('park_barrow', 3.4, 2.4, b.rand(0, 6)); g.set('stuff_chair', -1.9, 1.9, b.rand(-.6, .6)); for (const [x, z] of [[-6.8, -4], [6.9, -12], [0, -18.6], [-8, 8], [8, 16.5]]) g.grave(x, z); if (b.rnd() < .28) g.loot('med', 2.5, -10.5);
    } },
    // A lawn, and nothing on it but a lamp no path goes to, and a chair under it.
    lawn: { r: 5, ring: 0, open: 34, make(b, g) {
      g.lamp(0, 0, 0, { id: `lone${b.bx}:${b.bz}`, power: 1.25, reach: 19, live: b.rnd() < .5 ? 1 : 0 }); g.set('park_chair', 1.2, 1.1, b.rand(-.4, .4) + .8); if (b.rnd() < .5) g.set('stuff_shoes', 1.6, 1.9, .6); g.paint('grass', 1, 1, 2.4, .35, .9, true); g.paint('mud', 1.2, 1.4, 1.6, .8, .8);
      for (let i = 0; i < 6; i++) g.paint('wet', b.rand(-26, 26), b.rand(-26, 26), b.rand(3, 7), b.rand(.75, .95), .9); const t = g.at(b.rand(-17, -13), b.rand(-20, -14)); if (b.free(t[0], t[1], 2)) { b.add('tree_bare_b', t[0], t[1], b.rand(0, 6), 1.25); b.reserve(t[0], t[1], 4); b.add('leaves', t[0] + 1.6, t[1] + .5, 1); b.add('leaves', t[0] - 1.2, t[1] - 1.4, 4); }
      for (const [x, z] of [[-9, 5], [8, -7], [14, 12], [-14, -10], [3, 19], [-20, 14]]) g.grave(x, z); if (b.rnd() < .24) g.loot('cells', .3, 1.6);
    } },
    // Yews and rhododendrons where the path goes down. The cage in there was for birds; a lamp was hung in it.
    dell: { r: 9, ring: 7, dark: true, make(b, g) {
      g.paint('gravel', 0, 0, 5.4, .9, .6); g.paint('mud', 0, 0, 9, .7, .8); g.set('park_aviary', 0, 0); const id = `cage${b.bx}:${b.bz}`; g.lantern(.35, -.1, .24, { id, reach: 11, power: 1.05 });
      g.set('bench_b', -4.3, 2.6, 2.1); for (const [x, z] of [[4.4, -3.6], [-5, -3.6], [5.2, 3.8], [0, 6.2]]) g.grave(x, z); if (b.rnd() < .28) g.loot('ammo', -.4, 3.6);
    }, after(b, g) {                                   // the thicket, wherever the paths leave room for it
      for (const [r, n] of [[10.4, 15], [14.2, 19], [18.4, 17]]) for (let i = 0; i < n; i++) {
        const t = (i + b.rand(-.25, .25)) / n * TAU, d = r + b.rand(-.8, .8), q = g.at(Math.sin(t) * d, Math.cos(t) * d), yew = b.rnd() < (r > 14 ? .34 : .2); if (!b.free(q[0], q[1], yew ? 1.7 : 1.1, 2)) continue;
        const s = yew ? b.rand(.8, 1.15) : b.rand(1.3, 2); b.add(yew ? 'tree_yew' : b.rnd() < .72 ? 'bush_a' : 'bush_b', q[0], q[1], b.rand(0, TAU), s); b.reserve(q[0], q[1], yew ? 1.7 : 1.1);
      }
    } },
    // Three rings of hedge nobody has cut for years, a way through each, and somebody's lantern at the heart of them.
    maze: { r: 19, ring: 17.5, make(b, g) {
      g.paint('gravel', 0, 0, 16, .8, .5); g.paint('grass', 0, 0, 14.5, .2, .6, true); g.paint('mud', 0, 0, 14, .7, .8);
      let from = b.rand(-.5, .5); for (const r of [14.4, 10, 5.6]) { const n = Math.floor(TAU * r / 2.36), gap = r > 12 ? 1.5 : 1.35, step = (TAU - 2 * gap / r * 1.35) / n; for (let i = 0; i < n; i++) { const t = from + gap / r * 1.35 + (i + .5) * step; g.set('hedge_wild', Math.sin(t) * r, Math.cos(t) * r, t, 1); } from += PI + b.rand(-.7, .7); }
      g.set('bench', -1.2, -1.6, .4); g.lantern(.9, -.7, 0, { id: `heart${b.bx}:${b.bz}`, reach: 9, power: .9 }); g.set('stuff_suitcase', 1.7, -1.2, 1); g.set('stuff_newspapers', .2, 1.3, 2); g.loot(b.pick(['ammo', 'med', 'cells']), .4, .4);
      for (let i = 0; i < 7; i++) { const t = b.rand(0, TAU), r = i % 2 ? 12.2 : 7.8; g.grave(Math.sin(t) * r, Math.cos(t) * r); } g.lamp(0, 17, PI, { dead: b.rnd() < .3 });
    } }
  };
  const OFTEN = ['bandstand', 'lawn', 'pond', 'avenue', 'maze', 'palms', 'dell', 'playground', 'bowls', 'lawn', 'avenue'];

  function park(b) {
    const ways = borders(b, { wide: 5.4,
      edge(s, t, wide) { along(b, s, t, wide, 8, .35, (x, z, yaw, i, k) => { const r = b.rnd(), a = P.lean(b, x, z) * .1, [tx, tz] = a > .01 ? P.tilt(b, x, z, yaw, a) : [0, 0]; b.add(r < .09 ? 'park_rail_gap' : 'park_rail', x, z, yaw + (r < .09 && r > .05 ? PI : 0), k, 0, tx, tz); if (b.rnd() < .22) { const w = s.at(i * 7 + 12, s.edge + 1.2); b.add('weeds', w.x, w.z, b.rand(0, 6)); } }); },
      gate(s, t) { const p = s.at(t, s.edge + .35), id = `gate${b.bx}:${b.bz}${s.id}`; const { x, z, yaw } = p; b.add('park_gate', x, z, yaw); b.reserve(x, z, 3.4); if (b.rnd() < .75) { b.lamp(x, 3.6, z, GAS, .5, { id, group: 'park', reach: 13, power: .9, live: b.rnd() < .15 ? 1 : 0 }); b.whileLit(id, 'park_gate_glow', x, z, yaw); } if (b.rnd() < .5) { const n = s.at(t + 5.2, s.edge + 1.3); b.add('park_notice', n.x, n.z, n.yaw + PI); } } });
    // Which lawn: no two neighbours the same, and another round of them in another night.
    const turn = Math.floor(hash(b.seed, 5, 613, 1) * OFTEN.length), name = OFTEN[(((b.bx * 3 + b.bz * 4 + turn) % OFTEN.length) + OFTEN.length) % OFTEN.length];
    let L = LAWNS[name], cx = 64, cz = 64, found = false; for (let i = 0; i < 9 && !found; i++) { cx = 64 + [0, -8, 8, 0, 0, -14, 14, 0, 0][i]; cz = 64 + [0, 0, 0, -8, 8, 0, 0, -14, 14][i]; found = b.free(cx, cz, L.r + 1, 2); } if (!found) { L = LAWNS.lawn; cx = 64; cz = 64; found = b.free(cx, cz, 5, 1); }
    // It looks at the gate one comes in by; the paths run from every way in to the round about it.
    const first = ways.find(w => w.street) || ways[0], yaw = first ? Math.atan2(first.x - cx, first.z - cz) : b.rand(0, TAU), g = place(b, cx, cz, yaw), R = L.ring || Math.min(L.r - 5, 13);
    const away = w => first ? ((w.x - cx) * (first.x - cx) + (w.z - cz) * (first.z - cz)) / (Math.hypot(w.x - cx, w.z - cz) * Math.hypot(first.x - cx, first.z - cz) || 1) : 0;      // -1: straight across from the first
    // (a lawn left alone: its paths keep to the outside of it)
    const lined = !L.avenue ? [] : [first, ways.filter(w => w !== first).sort((p, q) => away(p) - away(q))[0]].filter(Boolean), runs = [], houses = g.houses, open = L.open && ways.length > 1; if (found) { L.make(b, g); b.reserve(cx, cz, open ? 12 : L.r - 1); } const apart = pts => pts.every(p => houses.every(h => Math.hypot(h[0] - p[0], h[1] - p[1]) > 4.6));
    if (open) for (let i = 0; i < ways.length; i++) { const w = ways[i], v = ways[(i + 1) % ways.length]; if (ways.length === 2 && i) break; const mx = (w.x + v.x) / 2, mz = (w.z + v.z) / 2, d = Math.hypot(mx - cx, mz - cz) || 1, k = Math.min(1.5, Math.max(1, 30 / d)); runs.push(path(b, [w.x, w.z], [cx + (mx - cx) * k, cz + (mz - cz) * k], [v.x, v.z])); }
    else for (const w of ways) { const d = Math.hypot(w.x - cx, w.z - cz), ux = (w.x - cx) / d, uz = (w.z - cz) / d, bow0 = !L.avenue ? b.rand(7, 17) * (b.rnd() < .5 ? -1 : 1) : lined.includes(w) ? 0 : 24, c = [cx + ux * R, cz + uz * R], bend = bow => [cx + ux * d * .6 - uz * bow, cz + uz * d * .6 + ux * bow]; let bow = bow0; for (const o of [bow0, -bow0, 22, -22, 28, -28]) { const m = bend(o); if (apart([.2, .4, .6, .8].map(t => curve([w.x, w.z], m, c, t)))) { bow = o; break; } } const m = bend(bow); runs.push(path(b, [w.x, w.z], m, c, { half: lined.includes(w) ? 2 : 1.5, mask: L.avenue || name === 'palms' ? 'gravel' : 'pave' })); }
    if (L.ring && found) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, c = (i + 1) / 14 * TAU; b.strip('gravel', cx + Math.sin(a) * R, cz + Math.cos(a) * R, cx + Math.sin(c) * R, cz + Math.cos(c) * R, 1.3, 1, .4); b.strip('grass', cx + Math.sin(a) * R, cz + Math.cos(a) * R, cx + Math.sin(c) * R, cz + Math.cos(c) * R, 1, 0, .6, true); }
    runs.forEach((p, i) => alongPath(b, p, { first: 1 + (i % 2), dead: L.dark ? .7 : .22, every: L.avenue ? 4 : 3 }));
    // The way in from the street has planes along it, whatever it leads to.
    if (!L.avenue && !L.dark && !L.open && runs.length && b.rnd() < .7) { const p = runs[Math.max(0, ways.indexOf(first))]; for (let i = 1; i + 1 < p.length; i++) for (const e of [-1, 1]) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) || 1, x = p[i][0] - (p[i + 1][1] - p[i][1]) / l * e * 4.6, z = p[i][1] + (p[i + 1][0] - p[i][0]) / l * e * 4.6; if (!b.free(x, z, 1, 1.2)) continue; b.add(b.rnd() < .5 ? 'tree_plane_a' : 'tree_plane_b', x, z, b.rand(0, 6), b.rand(.9, 1.05)); b.reserve(x, z, 1.6); if (b.rnd() < .5) b.add('leaves', x + b.rand(-1.5, 1.5), z + b.rand(-1.5, 1.5), b.rand(0, 6)); } }
    if (L.after && found) L.after(b, g);
    if (L.avenue) for (const w of lined) { const d = Math.hypot(w.x - cx, w.z - cz), ux = (w.x - cx) / d, uz = (w.z - cz) / d; for (let s = 11.5; s < d - 4; s += 7.4) for (const e of [-1, 1]) { const x = cx + ux * s - uz * e * 5, z = cz + uz * s + ux * e * 5; if (!b.free(x, z, .8, 1)) continue; const a = P.lean(b, x, z) * .2, r = b.rand(0, 6), [tx, tz] = a > .01 ? P.tilt(b, x, z, r, a) : [0, 0]; b.add(b.rnd() < .6 ? 'tree_plane_a' : 'tree_plane_b', x, z, r, b.rand(.92, 1.08), 0, tx, tz); b.reserve(x, z, 1.4); if (b.rnd() < .5) b.add('leaves', x + b.rand(-1.6, 1.6), z + b.rand(-1.6, 1.6), b.rand(0, 6)); } }
    // Off the paths: a house by the gate, a shelter in the grass.
    const by = (w, side, off, into) => { const c = Math.cos(w.yaw), n = Math.sin(w.yaw); return [w.x + c * side + n * into, w.z - n * side + c * into, off]; };
    if (first && first.street && (name === 'lawn' || name === 'playground' || b.rnd() < .22)) { const e = b.rnd() < .5 ? -1 : 1, q = by(first, e * 9.5, 0, 6); if (b.free(q[0], q[1], 4)) { const H = P.put(b, 'park_wc', q[0], q[1], first.yaw, { lit: .7, shut: .3 }); if (H) { const p = by(first, e * 9.5, 0, 9.6), o = by(first, 0, 0, 8); b.strip('pave', p[0], p[1], o[0], o[1], 1.2, 1, .3); grave(b, ...by(first, e * 9.5, 0, 1.8).slice(0, 2)); } } }
    if (name !== 'maze' && b.rnd() < .5) for (let i = 0; i < 6; i++) { const q = [b.rand(16, 112), b.rand(16, 112)]; if (!b.free(q[0], q[1], 3.4, 3)) continue; const r = Math.atan2(cx - q[0], cz - q[1]); b.add('park_shelter', q[0], q[1], r); b.paint('grass', q[0], q[1], 3, .1, .5, true); b.paint('yard', q[0], q[1], 2.7, .9, .3); b.reserve(q[0], q[1], 3.2); if (b.rnd() < .4) lanternAt(b, q[0] + Math.sin(r) * .5 + Math.cos(r) * .8, q[1] + Math.cos(r) * .5 - Math.sin(r) * .8, .48); grave(b, q[0] - Math.sin(r) * 3.6, q[1] - Math.cos(r) * 3.6); break; }
    // Trees and bushes at its borders only, so that one sees across; dead leaves under them.
    const rim = () => { const t = b.rand(6, 122), d = 5 + b.rnd() ** 1.6 * 17; return b.pick([[t, d], [t, BLOCK - d], [d, t], [BLOCK - d, t]]); };
    const under = (x, z) => { if (b.rnd() < .6) b.add('leaves', x + b.rand(-1.5, 1.5), z + b.rand(-1.5, 1.5), b.rand(0, 6), b.rand(.9, 1.2)); if (b.rnd() < .3) grave(b, x + b.rand(1.8, 2.4), z + b.rand(1.8, 2.4)); };
    sow(b, L.avenue ? 6 : L.dark ? 20 : 13, () => L.dark && b.rnd() < .5 ? 'tree_yew' : b.pick(TREES), { on: rim, keep: 3, each: under }); sow(b, L.dark ? 26 : 12, () => b.pick(['bush_a', 'bush_a', 'bush_b']), { on: rim, keep: 1.6, scale: [.9, 1.7] }); sow(b, 3, () => b.pick(['weeds', 'log', 'weeds']), { on: rim, keep: 1.8 });
    if (b.rnd() < .35) for (let i = 0; i < 5; i++) { const q = rim(); if (b.free(q[0], q[1], 1.6)) { b.add(b.pick(['stuff_suitcase', 'bicycle', 'pram', 'trolley', 'mattress']), q[0], q[1], b.rand(0, 6)); break; } }
    for (let i = 0; i < 5; i++) b.paint('wet', b.rand(8, 120), b.rand(8, 120), b.rand(3, 8), b.rand(.6, .85), 1); for (let i = 0; i < 3; i++) b.paint('mud', b.rand(8, 120), b.rand(8, 120), b.rand(3, 6), .55, 1);
    for (let i = 0, n = 0; i < 24 && n < 4; i++) { const x = b.rand(8, 120), z = b.rand(8, 120); if (b.free(x, z, 1.6, 2)) { grave(b, x, z); n++; } }
  }

  /* ================================================================ the allotments */
  // One plot is 11 m by 8; (0, 0) is its middle, its front (+z) lies on the path. What grows, or grew, in it:
  const bed = (g, x, z, w = 4.6, d = 1.5) => { g.strip('mud', x - w / 2 + d / 2, z, x + w / 2 - d / 2, z, d / 2 + .2, 1, .4); g.strip('grass', x - w / 2 + d / 2, z, x + w / 2 - d / 2, z, d / 2, 0, .5, true); };
  const PLOTS = {
    beans(b, g) { for (const [x, z] of [[-2.5, -1.8], [-2.5, 0], [2.5, -1.8]]) { bed(g, x, z); g.set(b.rnd() < .22 ? 'park_beans_down' : 'park_beans', x, z, b.rand(-.03, .03)); } bed(g, 2.5, .3); g.set('park_cabbages', 2.5, .3); bed(g, 0, 2.4, 8, 1.3); g.set('park_sprouts', b.rand(-2, 2), 2.4); g.grave(0, 1.3); },
    cabbages(b, g) { bed(g, 0, -1, 9.4, 4.2); for (const x of [-2.35, 2.35]) for (const z of [-2.4, -1.2, 0]) if (b.rnd() < .86) g.set(b.rnd() < .28 ? 'park_sprouts' : 'park_cabbages', x, z, b.rnd() < .5 ? PI : 0); if (b.rnd() < .5) g.set('park_barrow', b.rand(-3, 3), 2.2, b.rand(0, 6)); else g.set('park_pots', b.rand(-3, 3), 2.2, b.rand(0, 6)); },
    dug(b, g) { for (const z of [-2.2, -.5]) for (const x of [-2.3, 2.3]) if (b.rnd() < .8) { bed(g, x, z, 4.8, 1.7); g.set('park_dug', x, z); } g.set('park_spade', 1.2, .9, b.rand(0, 6)); if (b.rnd() < .5) g.set('stuff_bucket', 2.6, 1.6); if (b.rnd() < .4) g.set('stuff_shoes', .2, 1.7, .4); g.grave(-3, 1.8); },
    frames(b, g) { for (const x of [-3, -.9, 1.2]) g.set('park_frame', x, -2, b.rand(-.05, .05)); g.set('park_pots', 3.6, -1.8, 1); bed(g, 0, .6, 8, 1.5); for (const x of [-2.3, 2.3]) g.set('park_cabbages', x, .6); g.set('park_butt', -4.7, -2.2, 0); },
    glass(b, g) { g.set('park_glass', -2.6, -1.4, b.rand(-.05, .05)); g.paint('yard', -2.6, -1.4, 1.6, .7, .5); g.keep(-2.6, -1.4, 2.4); g.set('park_butt', -.7, -2.8, 0); bed(g, 2.4, -1.6); g.set('park_beans', 2.4, -1.6); bed(g, 2.4, .5); g.set('park_sprouts', 2.4, .5); g.grave(.2, 1.6); },
    hens(b, g) { g.set('park_hens', 0, -1.4, b.rand(-.06, .06)); g.paint('mud', .6, -1.4, 2.6, 1, .6); g.paint('grass', .6, -1.4, 2.2, .1, .6, true); g.set('stuff_bucket', 3.2, .2); if (b.rnd() < .5) g.set('stuff_sacks', -3.6, -1.2, 1); g.grave(-3.6, 1.2); },
    hives(b, g) { for (const x of [-3, -1.6, -.2]) g.set('park_hive', x, -1.9 + b.rand(-.2, .2), b.rand(-.2, .2)); g.set('bush_a', 2.8, -2.2, b.rand(0, 6), 1.1); g.set('weeds', .8, -1.4); },
    compost(b, g) { g.set('park_compost', -2.6, -2.2, 0); g.set('park_tank', .4, -2.4, .1); g.set('stuff_sacks', 2, -2.2, 1.4); g.set('park_barrow', -2.2, .5, 2.7); bed(g, 2.4, .2); g.set('park_dug', 2.4, .2); g.grave(-.3, 1.4); },
    fallow(b, g) { g.paint('mud', b.rand(-2, 2), -1, 3, .6, .9); for (let i = 0; i < 3; i++) g.set(b.pick(['weeds', 'weeds', 'bush_b', 'park_sprouts']), b.rand(-3.8, 3.8), b.rand(-2.8, 1.2), b.rand(0, 6)); if (b.rnd() < .3) g.set('park_beans_down', 0, -1.4, b.rand(-.1, .1)); g.grave(b.rand(-3, 3), 2.4); },
    // A shed, its butt under the gutter, a bed before it.
    shed(b, g, { lit = .24, w = null } = {}) {
      const id = b.pick(['park_shed_a', 'park_shed_b']), e = b.rnd() < .5 ? -1 : 1, q = g.at(e * 2.8, -1.7), H = P.put(b, id, q[0], q[1], g.yaw + b.rand(-.06, .06), { lit, v: w, shut: .3 }); g.paint('grass', e * 2.8, -1.7, 2, 0, .4, true); g.paint('yard', e * 2.8, -1.5, 2, .8, .3);
      g.set('park_butt', e * 2.8 - 2.15, -2.6, 0); g.set(b.pick(['park_pots', 'stuff_crates', 'park_pots', 'stuff_sacks']), e * 2.8 + (e > 0 ? 1.8 : 1.7), 1.1, b.rand(0, 6)); bed(g, -e * 2.4, -2); g.set(b.pick(['park_beans', 'park_dug', 'park_cabbages', 'park_beans_down']), -e * 2.4, -2); bed(g, -e * 2.4, .1); g.set(b.pick(['park_cabbages', 'park_sprouts', 'park_dug']), -e * 2.4, .1); if (H && b.rnd() < .5) g.set('stuff_chair', e * 2.8 + (id === 'park_shed_a' ? .75 : -1.3), .75, b.rand(-.5, .5)); g.grave(e * 2.8 - .2, 2.5); g.grave(e * 2.8 - .3, -4.7); return H;
    }
  };
  const USUAL = ['shed', 'beans', 'cabbages', 'dug', 'shed', 'frames', 'compost', 'beans', 'glass', 'fallow', 'cabbages', 'hens', 'hives'];

  // What the block has besides plots: r: its room at the block's middle; plots: which, instead of the usual; share: how many
  // plots are worked at all; make(b, g): the thing itself, at the middle, looking down the cinder path.
  const YARDS = {
    // A fire that has burnt down to its red heart, chairs round it, and one who was made for it, sat in the best of them.
    bonfire: { r: 9.5, share: .62, make(b, g) {
      const id = `fire${b.bx}:${b.bz}`; g.paint('grass', 0, 0, 7.5, .15, .8, true); g.paint('mud', 0, 0, 7, .9, .7); g.set('park_bonfire', 0, 0); g.set('park_guy', 1.1, 3.6, PI + .3); for (const [x, z, y, n] of [[-1.7, 3.5, PI - .45, 'stuff_chair'], [-3.6, 1.6, PI / 2 + .3, 'park_chair'], [-3.4, -1.6, 1.1, 'stuff_stool'], [3.7, .9, -PI / 2, 'stuff_crate'], [3, -2.6, -.8, 'park_chair_down']]) g.set(n, x, z, y);
      g.light(0, .85, 0, [1, .34, .07], .9, { id, group: 'fire', reach: 17, power: 2.8, live: 1 }); g.glow(id, 'park_bonfire_glow'); if (b.rnd() < .3) { const q = g.at(.2, 0); b.pyre(q[0], q[1]); } g.set('pallet', -5, -3.8, .6); g.set('stuff_bottles', -2.7, 3.1); for (const [x, z] of [[-6, 3], [6.2, -3], [0, -6.5], [6, 5]]) g.grave(x, z); if (b.rnd() < .28) g.loot('ammo', -2.4, 2.2);
    } },
    // Glasshouses in two rows, one of them with a light in it.
    glasshouses: { r: 13, share: .5, make(b, g) {
      g.strip('gravel', 0, -11, 0, 11, 1.2, 1, .4); const on = b.pick([1, 2, 4]); for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1, z = -7 + Math.floor(i / 2) * 6.4, x = e * 4.2; g.set('park_glass', x, z, -e * PI / 2 + b.rand(-.04, .04)); g.paint('grass', x, z, 2.2, .1, .4, true); g.paint('yard', x, z, 1.7, .8, .3); if (i === on) g.lantern(x + e * .35, z + .86, .72, { id: `glas${b.bx}:${b.bz}`, reach: 9, power: 1 }); if (b.rnd() < .6) g.set(b.pick(['park_butt', 'park_tank', 'park_pots']), x + e * 2.7, z + 1.4, 0); }
      g.set('park_barrow', .6, 1.6, .3); for (const [x, z] of [[0, -9.5], [0, 9.8], [-8.6, 0], [8.8, -5]]) g.grave(x, z); if (b.rnd() < .24) g.loot('med', 0, -3);
    } },
    // Sheds side by side like a street: people came to live here when the town began to turn. Two still have a light.
    village: { r: 15, share: .42, make(b, g) {
      g.strip('gravel', 0, -14, 0, 14, 1.7, 1, .5); g.strip('wet', .3, -8, -.2, 4, .8, .9, .7); let lit = 0; for (let i = 0; i < 8; i++) { const e = i % 2 ? 1 : -1, z = -11.5 + Math.floor(i / 2) * 7 + (e > 0 ? 1.6 : 0), q = g.at(e * 5.2, z), on = lit < 3 && (i === 2 || i === 5 || b.rnd() < .2), H = P.put(b, i % 3 ? 'park_shed_a' : 'park_shed_b', q[0], q[1], g.yaw - e * PI / 2 + b.rand(-.09, .09), { lit: on ? 1 : 0, shut: .25, v: 'b' }); if (H && H.lit) lit++; g.paint('grass', e * 5.2, z, 2.4, 0, .4, true); g.paint('yard', e * 5, z, 2, .7, .4); g.set(b.pick(['stuff_chair', 'park_butt', 'stuff_crates', 'stuff_armchair', 'park_pots', 'pram']), e * 2.9, z + e * 1.9, -e * PI / 2 + b.rand(-.4, .4)); g.grave(e * 8.4, z); }
      g.set('clothes_line', 0, 12.6, 0); g.set('stuff_table', .3, 5.4, .2); g.set('stuff_chair_down', 1.2, 6.2, 1); g.lantern(.3, 5.4, .77, { reach: 10, power: .85 }); if (b.rnd() < .28) g.loot('med', -.5, 6.4);
    } },
    // Old apple trees in rows, never picked; hives under them, white in the dark.
    orchard: { r: 15, share: .4, plots: ['shed', 'fallow', 'compost', 'hives', 'cabbages', 'beans'], make(b, g) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if (i === 1 && j === 1) continue; const s = b.rand(.42, .56), x = -11 + i * 7.2 + b.rand(-.5, .5), z = -8 + j * 7.6 + b.rand(-.5, .5); g.set('tree_bare_b', x, z, b.rand(0, 6), s); if (b.rnd() < .5) g.set('leaves', x + .5, z + .3, b.rand(0, 6), .8); } for (let i = 0; i < 5; i++) g.set('park_hive', -8.4 + i * 1.5, -.4 + b.rand(-.15, .15), b.rand(-.15, .15)); g.set('park_hive', -.6, 1.4, 1.2, 1, .16, 1.35);
      g.set('park_barrow', 3.6, 3, 2); g.lantern(-5.6, 1.1, 0, { reach: 9, power: .8 }); g.set('stuff_stool', -5, 1.6, 0); for (const [x, z] of [[-3, 4], [6.4, -4], [-12, 3.6], [10, 4.2]]) g.grave(x, z); if (b.rnd() < .24) g.loot('cells', -4.6, 2.4);
    } },
    // Given up: the drains broke, reeds stand where the beans did, and somebody's sofa looks at the water.
    drowned: { r: 14, share: .4, plots: ['fallow', 'fallow', 'shed', 'fallow', 'dug', 'glass'], make(b, g) {
      for (const [x, z, r] of [[0, -2, 8], [6, 3, 5.5], [-6, 1, 6]]) { g.paint('grass', x, z, r + .6, 0, .4, true); g.paint('mud', x, z, r + 1.6, 1, .7); g.paint('wet', x, z, r, 1, .25); } for (let i = 0; i < 9; i++) { const t = i * .7 + b.rand(-.2, .2), r = 9.6 + b.rand(-2.6, 1); g.set('reeds', Math.sin(t) * r, Math.cos(t) * r - 1, b.rand(0, 6), b.rand(.9, 1.2)); } g.set('park_beans_down', -2, -3, .2); g.set('park_beans', 2.6, -4.4, .1); g.set('park_tank', 5, 0, .5, 1, -.1, .12, .1);
      g.set('sofa_out', 0, 11, PI); g.lantern(1.6, 11.1, 0, { reach: 10, power: .9 }); for (const [x, z] of [[-9.5, 7], [9.8, 8], [0, 13.4], [-3, 9]]) g.grave(x, z); if (b.rnd() < .24) g.loot('cells', -1.6, 11.6);
    } },
    // The poultry club: houses for hens in a ring, wire torn, and in the middle a bucket under a lamp.
    poultry: { r: 13, share: .5, make(b, g) {
      g.paint('mud', 0, 0, 11, .9, .7); g.paint('grass', 0, 0, 8, .2, .8, true); for (let i = 0; i < 5; i++) { const t = .75 + i * 1.18; g.set('park_hens', Math.sin(t) * 8.6, Math.cos(t) * 8.6, t + PI + b.rand(-.1, .1)); } g.lamp(0, -1.2, 0, { id: `hens${b.bx}:${b.bz}`, power: 1.05, live: 1 }); g.set('stuff_bucket', .5, .2); g.set('stuff_sacks', -1.4, -.8, .6); g.set('stuff_barrel', 1.7, -1.2); for (const [x, z] of [[0, 4], [-4.4, 1], [4.6, -1], [0, -11.4], [0, 11.4]]) g.grave(x, z); if (b.rnd() < .24) g.loot('ammo', -.6, 1);
    } },
    // Nothing but plots, all of them worked till the last day, and a table with the scales and the biggest cabbage on it.
    show: { r: 5.5, share: .8, make(b, g) {
      g.paint('gravel', 0, 0, 5, .9, .5); g.paint('grass', 0, 0, 4.4, .1, .6, true); g.set('stuff_table', 0, -.6, 0); g.set('park_sprouts', 0, -.6, 0, .3, .76); g.set('stuff_crates', 2, -1, .4); g.set('park_butt', -2.6, -2.2); for (const x of [-1.5, 0, 1.4]) g.set('park_chair', x, 1.7, PI + b.rand(-.3, .3)); g.lantern(-.5, -.5, .77, { id: `show${b.bx}:${b.bz}`, reach: 11, power: .95 }); g.grave(3.6, 2.4); g.grave(-3.8, 1); if (b.rnd() < .24) g.loot('med', .9, .4);
    } }
  };
  const YARD = Object.keys(YARDS);

  function allot(b) {
    const mode = hash(b.bx, b.bz, 614, b.seed), ways = borders(b, { wide: 3.4,
      // Hedge along one street, doors and bedsteads along the next, a gap where they fell.
      edge(s, t, wide) { const r = hash(s.line, s.along === 'x' ? b.bx : b.bz, 615, 5); if (r < .4) along(b, s, t, wide, 8, .35, (x, z, yaw, i, k) => b.add(b.rnd() < .16 ? 'park_rail_gap' : 'park_rail', x, z, yaw, k)); else along(b, s, t, wide, 7.3, .4, (x, z, yaw, i) => { const q = b.rnd(); if (q < .1) { b.add('weeds', x, z, yaw); b.add('bush_b', x + 1, z, yaw); return; } if (q < .26) { for (const u of [-2.42, 0, 2.42]) b.add('hedge_wild', x + Math.cos(yaw) * u, z - Math.sin(yaw) * u, yaw, 1); return; } const a = P.lean(b, x, z) * .12, [tx, tz] = a > .01 ? P.tilt(b, x, z, yaw, a) : [0, b.rand(-.02, .02)]; b.add('park_fence_long', x, z, yaw + (b.rnd() < .5 ? PI : 0), 1, 0, tx, tz); }); },
      gate(s, t) { const p = s.at(t, s.edge + .4), { x, z, yaw } = p; b.add('gate_yard_open', x, z, yaw); b.reserve(x, z, 2.2); const n = s.at(t + 3.4, s.edge + 1.4), nx = n.x, nz = n.z, ny = n.yaw; b.add('park_notice', nx, nz, ny + PI); if (b.rnd() < .5) { const l = s.at(t - 2.8, s.edge + 1.2); lampAt(b, l.x, l.z, l.yaw, { live: b.rnd() < .3 ? 1 : 0 }); } } });
    const turn = Math.floor(hash(b.seed, 7, 613, 1) * YARD.length), name = YARD[(((b.bx * 2 + b.bz * 3 + turn) % YARD.length) + YARD.length) % YARD.length], Y = YARDS[name];
    let cx = 64, cz = 64, found = false; for (let i = 0; i < 9 && !found; i++) { cx = 64 + [0, -7, 7, 0, 0, -13, 13, 0, 0][i]; cz = 64 + [0, 0, 0, -7, 7, 0, 0, -13, 13][i]; found = b.free(cx, cz, Y.r + 1, 2); }
    // One cinder path right through (u = 0 of the place), and off it a lane every 18 m with plots on both its sides, those
    // to the right half a step on from those to the left (no two ever cross). A way in from the end meets the path, one from
    // the side the lane that lies nearest.
    const down = mode < .5, yaw = down ? (mode < .25 ? 0 : PI) : (mode < .75 ? PI / 2 : -PI / 2), g = place(b, cx, cz, yaw), cinder = { half: .95, wet: .22, keep: 1.1 }, c = Math.cos(yaw), s = Math.sin(yaw), LANE = 18, reach = new Map(), lane = (k, j) => j * LANE + (k > 0 ? LANE / 2 : 0), key = (k, j) => k * 10 + j;
    if (found) { Y.make(b, g); b.reserve(cx, cz, Y.r); } const ends = [-40, 40], far = Y.r * .6;
    for (const w of ways) {
      const u = (w.x - cx) * c - (w.z - cz) * s, v = (w.x - cx) * s + (w.z - cz) * c;
      if (Math.abs(v) > Math.abs(u)) { const e = Math.sign(v), at = e * Math.min(40, Math.abs(v) - 14); ends[e > 0 ? 1 : 0] = at; path(b, [w.x, w.z], g.at(u * .15, lerp(at, v, .45)), g.at(0, at), cinder); }
      else { const e = Math.sign(u), j = Math.max(-2, Math.min(e > 0 ? 1 : 2, Math.round((v - lane(e, 0)) / LANE))), at = e * (Math.abs(u) - 12); path(b, [w.x, w.z], g.at(lerp(at, u, .4), lerp(lane(e, j), v, .15)), g.at(at, lane(e, j)), cinder); reach.set(key(e, j), { k: e, j, to: Math.abs(at) }); }
    }
    for (const e of [0, 1]) { const from = (e ? 1 : -1) * far; if (Math.abs(ends[e]) > far + 2) path(b, g.at(0, ends[e]), g.at((mode * 40 % 1 - .5) * 2.4, (ends[e] + from) / 2), g.at(0, from), cinder); }
    const list = Y.plots || USUAL, k0 = Math.floor(b.rnd() * list.length); let n = 0, sheds = 0; const cells = [], room = 34 - 4 * ways.filter(w => w.street).length;
    for (let i = 0; i < 5; i++) for (let j = -3; j <= 3; j++) for (const e of [-1, 1]) for (const k of [-1, 1]) if (k < 0 || j < 3) cells.push([k * (7.3 + i * 11.5), lane(k, j) + e * 5.4, e > 0 ? PI : 0, k, j]);
    // (from the middle outward, so that what the budget leaves out is at the borders)
    cells.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
    for (const [u, v, turnd, k, j] of cells) {
      if (n >= room) break; const q = g.at(u, v), f = [[0, 0], [-4.6, -3], [4.6, -3], [-4.6, 2.4], [4.6, 2.4]].every(([x, z]) => { const p = g.at(u + x, v + (turnd ? -z : z)); return b.free(p[0], p[1], .4, 2.4) && p[0] > 1 && p[1] > 1 && p[0] < BLOCK - 1 && p[1] < BLOCK - 1; }); if (!f) continue; if (b.rnd() > Y.share) { if (b.rnd() < .22) { b.add(b.pick(['bush_a', 'weeds', 'tree_bare_a', 'weeds', 'log', 'bush_b']), q[0], q[1], b.rand(0, 6)); b.reserve(q[0], q[1], 1.2); } continue; }
      const p = place(b, q[0], q[1], yaw + turnd), kind = list[(k0 + n * 5 + Math.floor(b.rnd() * 2)) % list.length]; if (kind === 'shed' && ++sheds > 7) continue; PLOTS[kind](b, p); p.keep(-2.8, -.6, 2.6); p.keep(2.8, -.6, 2.6); n++;
      const l = reach.get(key(k, j)) || { k, j, to: 0 }; l.to = Math.max(l.to, Math.abs(u) + 4.5); reach.set(key(k, j), l);
    }
    for (const { k, j, to } of reach.values()) { const v = lane(k, j), from = Math.abs(v) < Y.r ? Math.sqrt(Y.r * Y.r - v * v) * .8 : 0; if (to > from + 3) path(b, g.at(k * from, v), g.at(k * (from + to) / 2, v + (mode * (57 + j * 9 + k * 4) % 1 - .5) * 1.6), g.at(k * to, v), { half: .72, wet: .15, keep: .6 }); }
    const rim = () => { const t = b.rand(5, 123), d = 4 + b.rnd() * 9; return b.pick([[t, d], [t, BLOCK - d], [d, t], [BLOCK - d, t]]); };
    sow(b, 5, () => b.pick(['tree_bare_a', 'tree_poplar', 'tree_bare_b', 'tree_willow']), { on: rim, keep: 2.6 }); sow(b, 9, () => b.pick(['bush_a', 'bush_b', 'weeds', 'weeds']), { on: rim, keep: 1.4 }); for (let i = 0; i < 6; i++) b.paint('wet', b.rand(8, 120), b.rand(8, 120), b.rand(2, 5), b.rand(.65, .9), .9);
    for (let i = 0, c = 0; i < 24 && c < 3; i++) { const x = b.rand(8, 120), z = b.rand(8, 120); if (b.free(x, z, 1.6, 2)) { grave(b, x, z); c++; } }
    P.copse(b, { most: 3 });                             // (plots nobody has taken for years)
  }

  P.land('park', { name: 'The Park', ground: { grass: .92, mud: .12, wet: .32 }, make: park });
  P.land('allot', { name: 'The Allotments', ground: { grass: .72, mud: .3, wet: .34 }, make: allot });
  return Object.assign(P, { palmhouse, lampAt, lanternAt });
});
