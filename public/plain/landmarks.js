// The Hollow: the places on the plain of The Eclipse that exist only once: what one steers by. Each is known by its
// outline from a kilometre off in the haze, and tells a small story without a word to whoever walks up to it. Also the
// line of pylons. Contract: docs/ECLIPSE_PLAIN.md; the shapes: scripts/plain/build/landmarks.mjs.
//
//   P.PLACES  [{ id, name, x, z, r, kind }]   for the map (kind: ritual camp fuel ruin tower grove field stones graves bones water)
//   P.PADS    [{ x, z, yaw, id }]             free ground, 6 x 3 m, where a spare pickup may stand
//   P.PUMPS   [{ x, z, id }]                  the ground beside each fuel pump
//   P.BEACONS [{ x, y, z, id }]               where a light may be seen to turn (the lamp of the lighthouse)
//
// The sun stands low in the north, 24 degrees west of the avenue (sky.js), so shadows run south-south-east, nearly four
// times as long as things are high. Two places are built round that: the rose of the cathedral and the dial.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, sqrt, abs, max, min, round } = Math, TAU = PI * 2, lerp = P.lerp;
  const SUN_AZ = 24 * PI / 180;                      // sky.js: AZ
  const PLACES = P.PLACES = [], PADS = P.PADS = [], PUMPS = P.PUMPS = [], BEACONS = P.BEACONS = [];
  const ROAD = Object.fromEntries(P.ROADS.map(r => [r.id, r]));
  // The way something must be turned to look from one point to another.
  const look = (x, z, tx = 0, tz = 0) => atan2(tx - x, tz - z);

  // What build(b) works with: the block's tools, and a few of its own. put() keeps clear of roads and of what stands already.
  function site(b, pads = []) {
    const taken = [], X = b.x0, Z = b.z0;
    for (const [x, z, yaw = 0] of pads) for (const f of [-1.7, 0, 1.7]) taken.push([x + sin(yaw) * f, z + cos(yaw) * f, 2]);
    const gap = (x, z) => P.roadAt(X + x, Z + z).d;
    const free = (x, z, r, verge = 1) => { if (gap(x, z) < r + verge) return false; for (const t of taken) if (hypot(t[0] - x, t[1] - z) < t[2] + r) return false; return true; };
    const keep = (x, z, r) => { taken.push([x, z, r]); };
    const add = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { b.add(name, x, z, yaw, s, y, tx, tz); const r = P.PARTS.get(name).keep * s; if (y <= 0 && r < 7) keep(x, z, r); };   // (large shapes keep their own ground by hand)
    const put = (name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { const r = max(.45, P.PARTS.get(name).keep * s); if (!free(x, z, r)) return false; b.add(name, x, z, yaw, s, y, tx, tz); keep(x, z, r); return true; };
    // A little lean, a little sink: nothing on the plain stands true.
    const lean = (name, x, z, yaw, s = 1, k = .06) => put(name, x, z, yaw + b.rand(-k, k) * 1.5, s * b.rand(.93, 1.07), -b.rand(0, .08), b.rand(-k, k), b.rand(-k, k));
    // n things thrown between two rings (names: one or a list)
    const strew = (names, n, r0, r1, { s = [.85, 1.15], turn = null, tilt = .05, sink = .04, from = 0, to = TAU, x: cx = 0, z: cz = 0 } = {}) => {
      let done = 0; for (let i = 0; i < n * 4 && done < n; i++) { const a = b.rand(from, to), q = sqrt(b.rand(r0 * r0, r1 * r1)), x = cx + sin(a) * q, z = cz + cos(a) * q; if (put(typeof names === 'string' ? names : b.pick(names), x, z, turn === null ? b.rand(0, TAU) : turn === 'in' ? look(x, z, cx, cz) + b.rand(-.2, .2) : turn + b.rand(-.12, .12), b.rand(...s), -b.rand(0, sink), b.rand(-tilt, tilt), b.rand(-tilt, tilt))) done++; }
    };
    // Where the dead come up: only on ground that is free.
    const grave = (x, z) => { if (free(x, z, 1.1, .5)) { b.grave(x, z); keep(x, z, .9); return true; } return false; };
    const graves = (n, r0, r1, o = {}) => { let done = 0; for (let i = 0; i < n * 5 && done < n; i++) { const a = b.rand(o.from ?? 0, o.to ?? TAU), q = sqrt(b.rand(r0 * r0, r1 * r1)); if (grave((o.x || 0) + sin(a) * q, (o.z || 0) + cos(a) * q)) done++; } };
    // A candle burning on the ground or on a ledge; a lantern with its light.
    const candle = (x, z, y = 0, s = 1) => { b.add('candles', x, z, b.rand(0, TAU), s, y); b.lamp(x, y + .32 * s, z, 0, .55 * s); };
    const lantern = (x, z, y = 0, colour = 0) => { b.add('lantern', x, z, b.rand(0, TAU), 1, y); b.lamp(x, y + .28, z, colour, .7); };
    // A lane kept open, or the ground under a long building.
    const lane = (x0, z0, x1, z1, r) => { const n = Math.ceil(hypot(x1 - x0, z1 - z0) / r) || 1; for (let i = 0; i <= n; i++) keep(lerp(x0, x1, i / n), lerp(z0, z1, i / n), r); };
    return { ...b, gap, free, keep, lane, add, put, lean, strew, grave, dig: b.grave, graves, candle, lantern };
  }
  // Declares a place. pads and pumps are given as the place's own coordinates.
  function place({ kind, pads = [], pumps = [], beacons = [], build, ...def }) {
    P.landmark({ ...def, build: b => build(site(b, pads)) });
    PLACES.push(Object.freeze({ id: def.id, name: def.name, x: def.x, z: def.z, r: def.r, kind }));
    for (const [x, z, yaw = 0] of pads) PADS.push(Object.freeze({ x: def.x + x, z: def.z + z, yaw, id: def.id }));
    for (const [x, z] of pumps) PUMPS.push(Object.freeze({ x: def.x + x, z: def.z + z, id: def.id }));
    for (const [x, y, z] of beacons) BEACONS.push(Object.freeze({ x: def.x + x, y, z: def.z + z, id: def.id }));
  }
  // Ground kept open for what the game sets down (a landmark without a name: say nothing on arrival, and not on the map).
  const open = (id, x, z, r, build = () => {}) => P.landmark({ id, name: '', x, z, r, clear: r * .8, grass: .3, build: b => build(site(b)) });

  /* ================================================================ the altar and the camp */
  // Seven stone mourners kneel round the dish, the avenue passing between them; the ranks of the fallen look on.
  place({
    id: 'altar', name: 'The Altar', kind: 'ritual', x: 0, z: 0, r: 20, grass: 0,
    build(b) {
      b.paint('burnt', 0, 0, 13, .85, .7); b.paint('soil', 0, 0, 20, .7, .35);
      b.add('altar', 0, 0, .2);
      const at = [38, 73, 107, 143, -47, -90, -133];
      at.forEach((d, i) => {
        const a = d * PI / 180, q = 14.6, x = sin(a) * q, z = cos(a) * q, yaw = look(x, z);
        if (i === 5) b.add('kneeler', x, z, yaw + .16, 1.25, -.3, .5, .1);       // one has bowed until its hood touched the ground
        else b.add('kneeler', x, z, yaw + b.rand(-.1, .1), b.rand(1.24, 1.42), -b.rand(0, .2), b.rand(0, .08), b.rand(-.06, .06));
        const c = q - 2.2; b.candle(sin(a + .05) * c, cos(a + .05) * c); if (i % 2) b.candle(sin(a - .1) * (c + .3), cos(a - .1) * (c + .3), 0, .8);
        b.strip('burnt', sin(a) * 5, cos(a) * 5, sin(a) * 13, cos(a) * 13, .8, 1, .6);
      });
      for (let i = 0; i < 7; i++) { const a = (i + .5) / 7 * TAU + .2; b.candle(sin(a) * 2.9, cos(a) * 2.9, .3, .9); }
      // war stones in arcs, as if they had come to watch
      for (const [q, n] of [[17.4, 30], [19, 34]]) for (let i = 0; i < n; i++) { const a = (i + (q > 18 ? .5 : 0)) / n * TAU, x = sin(a) * q, z = cos(a) * q; if (abs(x) < 8.2 || b.chance(.12)) continue; if (b.free(x, z, .4, 0)) b.add('war_stone', x, z, look(x, z) + b.rand(-.08, .08), b.rand(.9, 1.08), -b.rand(0, .15), b.rand(-.12, .1), b.rand(-.1, .1)); }
      for (const [x, z] of [[11.6, 12.2], [-11.8, 12.6], [11.4, -12.4], [-12, -11.4]]) { b.pyre(x, z); b.paint('burnt', x, z, 2.6, 1, .6); }
      b.graves(12, 8.5, 12.5); b.graves(6, 15.5, 19.5);
    }
  });
  // Ambulance tents, stretchers in a row, a table of maps: those who set out from here are not coming back for it.
  place({
    id: 'camp', name: 'The Last Camp', kind: 'camp', x: 0, z: 128, r: 16, grass: .1,
    build(b) {
      b.paint('soil', 0, 6, 15, .8, .5); b.paint('track', 0, 0, 12, .7, .6);
      b.add('army_tent', -11.2, 5.6, PI / 2 - .12); b.add('army_tent', 11.4, 8.2, -PI / 2 + .2, .95);
      // the row of the ones that were not carried any further
      for (let i = 0; i < 5; i++) b.add('shroud', -8.6 + i * .06, 11 + i * .92, PI / 2 + b.rand(-.06, .06), b.rand(.94, 1.04));
      b.add('coffin_stack', -13.2, 11.6, .1); b.add('coffin', -10.9, 13.6, 1.5); b.add('coffin_open', 13.6, 2.6, .3);
      b.add('crate', 7.6, 3.4, .2); b.add('crate', 8.5, 3.1, .5, .9); b.add('crate', 8, 3.2, .9, .8, .79); b.add('crate', -7.4, 1.4, .1); b.add('barrel', 7.5, 4.6, 0); b.add('barrel', -7.6, 2.8, 1); b.add('barrel', -7.1, 3.5, 2, .95);
      b.add('bench', 8.6, 13, -2.2); b.add('bench', -7.3, 9.3, .1); b.add('cart', 13, 13.2, 2.5); b.add('hay_bale', 11.2, 12.6, .4);
      b.lantern(-7.4, 1.4, .8); b.lantern(8.1, 3.2, 1.44); b.lantern(-8, 5.6); b.lantern(8.2, 8.4); b.lantern(-10.6, 13.5, .5); b.lamp(-12, 1.6, 5.8, 0, 1.6); b.lamp(12.2, 1.5, 8, 0, 1.6);
      b.add('lamp_post', -7.6, -.8, PI / 2); b.lamp(-7.1, 4.2, -.8, 0, 1.5); b.add('lamp_post', 7.7, .2, -PI / 2, 1, 0, .05); b.lamp(7.2, 4.2, .2, 0, 1.5);
      b.add('sign_post', 7.2, 14.6, .4); b.loot('med', -12.4, 5.6); b.loot('ammo', 9.6, 5);
      b.graves(4, 9, 15);
    }
  });
  // Where the four pickups stand, and the helicopters: bare ground, their ruts already in it.
  open('yard_north', 1, 111, 27, b => { for (const x of [-15, -9.5, 9.5, 15]) for (const f of [-.8, .8]) b.strip('track', x + f, -14, x + f + 2, 16, .4, .9, .6); b.paint('soil', -12, 2, 9, .55, .8); b.paint('soil', 13, 0, 9, .55, .8); });
  open('yard_mid', 1, 77, 27, b => { b.paint('soil', -12, 4, 8, .4, .8); b.paint('soil', 12, 6, 8, .4, .8); });
  open('yard_air', 41, 150, 27, b => { b.add('fuel_pump', 0, 0, PI / 2); b.lamp(0, 1.58, 0, 0, .8); for (const x of [-12.5, 12.5]) { b.paint('soil', x, 0, 11, .75, .4); b.paint('burnt', x, 0, 4, .5, .8); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; b.add('lantern', x + sin(a) * 11.6, cos(a) * 11.6, a); if (i % 2) b.lamp(x + sin(a) * 11.6, .3, cos(a) * 11.6, 1, .5); } } });

  /* ================================================================ north, along the avenue */
  // The bell fell from nowhere. They have knelt round it since; two shear-legs show that somebody once meant to lift it.
  place({
    id: 'bell', name: 'The Bell That Fell', kind: 'ruin', x: 92, z: -236, r: 24,
    build(b) {
      b.paint('soil', 0, 0, 11, 1, .5); b.paint('wet', 1, 2, 7, .7, .6); b.strip('soil', 2, -4, 22, -17, 3, 1, .6);
      b.add('great_bell', 0, 0, -.5, 1.45, -.7, .12, .16);
      b.add('hoist', -8.8, 3, 1.2, 1.9); b.add('hoist', 7.4, 8.4, -.6, 1.8, 0, 0, .06);
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + .3, q = 14 + (i % 3) * .8, x = sin(a) * q, z = cos(a) * q; if (i === 4 || i === 8) continue; b.put('mourner', x, z, look(x, z) + b.rand(-.1, .1), b.rand(.95, 1.15), -b.rand(0, .2), b.rand(0, .08), b.rand(-.05, .05)); if (i % 2) b.candle(x * .9, z * .9); }
      b.strew(['war_stone', 'tomb_a', 'head_a', 'slab_a'], 34, 16.5, 23.4, { turn: 'in' }); b.strew('branches', 4, 13, 22); b.strew('log', 2, 9, 13);
      b.lamp(0, 1.4, 5.4, 2, 1.4); b.loot('ammo', 2.6, 6.4); b.loot('cells', -6, -4.6);
      b.graves(12, 9, 22); b.pyre(-16, -10);
    }
  });
  // Turned so that its axis runs to the sun: from the ring of candles before the great door the black rose at the far
  // end of the nave stands exactly in front of it, and the eclipse one waits for hangs there already.
  place({
    id: 'cathedral', name: 'The Roofless Mother', kind: 'ruin', x: -112, z: -396, r: 60,
    build(b) {
      const S = sin(SUN_AZ), C = cos(SUN_AZ), K = 1.25, at = (x, z) => [(x * C + z * S) * K, (z * C - x * S) * K], put = (n, x, z, yaw = 0, ...o) => b.put(n, ...at(x, z), yaw + SUN_AZ, ...o), add = (n, x, z, yaw = 0, ...o) => b.add(n, ...at(x, z), yaw + SUN_AZ, ...o), lamp = (x, y, z, ...o) => b.lamp(...[at(x, z)].flatMap(p => [p[0], y, p[1]]), ...o);
      add('cathedral', 0, 0, 0, K); for (const f of [-1, 1]) b.lane(...at(f * 9.6, -24), ...at(f * 9.6, 24), 5.4); b.lane(...at(0, -44), ...at(0, 44), 4.4);
      const inside = [-7, 0, 6, 14].map(z => at(b.rand(-2, 2), z)); for (const p of inside) b.dig(...p);
      const strip = (ch, x0, z0, x1, z1, ...o) => b.strip(ch, ...at(x0, z0), ...at(x1, z1), ...o);
      strip('soil', 0, -44, 0, 46, 6, .8, .5); strip('track', -1, -46, -1, 46, 1, .8, .5); strip('track', 1.2, -46, 1.2, 46, 1, .8, .5); strip('grass', 0, -26, 0, 26, 14, .06, .2);
      // where to stand
      const [sx, sz] = at(0, 35); b.paint('burnt', sx, sz, 3.4, .8, .5); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; b.candle(sx + sin(a) * 2.3, sz + cos(a) * 2.3); }
      // pews dragged into rows, a few still facing the light, and those who kept their seats
      for (const [z, rows] of [[-14, 0], [-12, 0], [-10, 0]]) for (const f of [-1, 1]) if (!b.chance(.2)) add('bench', f * 3.9, z + b.rand(-.2, .2), PI + b.rand(-.12, .12), 1.1, 0, 0, b.chance(.15) ? 1.4 : 0);
      for (const [x, z] of [[-4.2, -14.3], [3.5, -12.2], [4.4, -10.2]]) add('mourner', x, z - .9, PI, .82);
      add('sarcophagus', -4, -20, PI / 2); add('candles', -4, -20, 0, 1.2, .85); lamp(-4, 1.2, -20, 0, 1); add('candles', 3.6, -20.6); lamp(3.6, .4, -20.6, 0, .8);
      for (const [x, z] of [[-8.6, -13], [8.6, -13], [-8.6, -6], [8.8, 1]]) { add('candles', x, z); lamp(x, .4, z, 0, .7); }
      lamp(-8.5, 35, 21, 2, 3); lamp(-8, 2, -17, 0, 2.4);
      // its yard: walls, tombs that lean, angels at the corners
      for (const f of [-1, 1]) for (let z = -34; z <= 38; z += 3.3) { if (abs(z - 12) < 5 || b.chance(.22)) continue; put(b.chance(.3) ? 'field_wall_broken' : 'field_wall', f * 27, z, PI / 2 + b.rand(-.03, .03)); }
      for (let i = 0; i < 80; i++) { const f = b.chance(.5) ? -1 : 1, x = f * b.rand(15.5, 25.5), z = round(b.rand(-16, 17)) * 2.1, [wx, wz] = at(x, z); if (b.free(wx, wz, .8)) b.lean(b.pick(['tomb_a', 'tomb_b', 'tomb_c', 'head_a', 'slab_a', 'marble']), wx, wz, SUN_AZ + b.rand(-.1, .1), 1.1, .1); }
      put('angel', -18, 33, 0, 1.15); put('mourning_angel', 17, 34, 0, 1.2); put('crypt', 20, -30, PI / 2 * 3); put('tree_a', -21, -33, 1, 1.1); put('tree_c', 24, 25, 2, .9); put('obelisk', -22, 18, 0);
      const [lx, lz] = at(0, -17); b.loot('cells', lx, lz); const [mx, mz] = at(8.6, 8.4); b.loot('ammo', mx, mz); const [qx, qz] = at(-8.7, 13.8); b.loot('med', qx, qz); b.loot('ammo', ...at(17.5, -22));
      const [p1, p2] = at(9.4, 41); b.pyre(p1, p2); b.pyre(...at(6, -34));
      for (let i = 0; i < 26; i++) b.grave(...at(b.rand(15, 25) * (b.chance(.5) ? -1 : 1), b.rand(-32, 36))); 
    }
  });
  // The square of a village that went on a journey: a table still laid along it, the well, a lamp still lit.
  place({
    id: 'square', name: 'The Waiting Square', kind: 'ruin', x: -74, z: -872, r: 36,
    build(b) {
      b.paint('soil', 0, 0, 20, .8, .5); b.paint('track', 0, 0, 16, .4, .8); b.strip('track', 6, 2, 70, -4, 2, .8, .4);
      b.add('well', 0, 0, .4, 1.1); b.lamp(0, .9, 0, 2, 2);
      b.add('house_a', -4, -22, 0); b.add('house_b', -23, -6, PI / 2); b.add('house_c', -17, 17, 2.4); b.add('house_a', 8, 23.5, PI + .1); b.add('house_b', 22, -21, -.7);
      b.add('chimney', -26, 12, .8); b.add('rubble', -24, 9, 1);
      // the table: crates and boards end to end, benches both sides, a candle at each empty place
      for (let i = 0; i < 6; i++) { const x = 7.4 + i * .22, z = -9 + i * 2.05; b.add('crate', x, z, .1, 1); b.add('coffin', x + .1, z + 1, .1, 1, .8); if (i % 2 === 0) b.candle(x, z + 1, 1.3, .8); for (const f of [-1, 1]) if (!b.chance(.15)) b.add('bench', x + f * 1.5, z + .4, .1 + PI / 2 * f, .95); }
      b.add('mourner', 6.6, -12.4, look(6.6, -12.4, 8, 0), 1.05);
      b.lamp(-4, 1.8, -21, 0, 2.6); b.lamp(8, 1.6, 23, 2, 2); b.add('lamp_post', 3.4, 6, 2.4); b.lamp(3, 4.2, 5.6, 0, 1.6);
      b.strew(['barrel', 'crate'], 7, 12, 20); b.put('cart', -10, 7, 1.9); b.put('cart', 15, 13, -.8); b.put('tree_b', -12, -14, 0, 1.05); b.strew('rail_fence', 6, 27, 34); b.strew(['bush', 'branches'], 8, 18, 34); b.strew(['head_a', 'tomb_b'], 6, 26, 35);
      b.add('sign_post', 27, -6, 1.2);
      b.loot('med', -4, -21.5); b.loot('ammo', 8, 22.6); b.loot('cells', -1.6, 1.9); b.pyre(-9, 13);
      b.graves(16, 5, 34);
    }
  });
  // A filling station. `turn` is which way its canopy's cars drove (yaw of the shop's front).
  function station(b, { graves = 0, lit = true, side = 1 }) {
    // (the avenue lies to the west, toward -x: the canopy stands between it and the shop, the shop looks at the road)
    b.paint('asphalt', 0, 0, 13.5, .85, .25); b.strip('asphalt', -8, -10, -19, -16, 3.4, .9, .3); b.strip('asphalt', -8, 10, -19, 16, 3.4, .9, .3); b.paint('grass', 0, 0, 16, 0, .2);
    b.add('fuel_canopy', 0, 0, PI / 2 * side); for (const z of [-2.1, 2.1]) { b.add('fuel_pump', 0, z, PI / 2); b.lamp(0, 1.58, z, lit ? 0 : 2, .7); }
    b.keep(0, 0, 8.6);
    b.add('fuel_shop', 13.4, 1.4, -PI / 2, 1.05); b.lamp(12.6, 1.7, -.6, 0, 2.6); b.lamp(12.4, 1, 3.4, 0, 1.4);
    b.add('fuel_sign', -13.8, -15.6 * side, PI / 2 + .3, 1.1);
  }
  place({
    id: 'waystation', name: 'The Dry Pumps', kind: 'fuel', x: ROAD.avenue.c(-985) + 27, z: -985, r: 26, clear: 22, pumps: [[-2.6, -2.1], [-2.6, 2.1]], pads: [[3.6, 13.4, PI / 2]],
    build(b) {
      station(b, {});
      // somebody waited for a turn that never came: three cars in a line, doors toward the pumps
      b.add('car', -4.6, 11.6, .2); b.add('car', -8.6, 18.4, .5, 1, 0, 0, .04); b.add('lorry', 7.8, -12.6, 1.9);
      b.strew(['barrel', 'crate'], 6, 9.4, 14, { from: .4, to: 2.7 }); b.add('barrel', 9.6, -3.4, 0); b.add('barrel', 9.1, -4.2, 0, 1, .3, 1.5); b.add('bench', 9.4, 5.6, -PI / 2);
      b.strew(['tomb_a', 'war_stone', 'head_a'], 22, 17, 25, { from: .2, to: 2.9 }); b.strew(['bush', 'branches', 'scree'], 7, 14, 25); b.put('snag', 19, -13, 0); b.put('charred_a', 21, 10, 0);
      b.loot('ammo', 13, -1.1); b.loot('cells', 13.6, 5); b.loot('med', 5.2, 7.8); b.pyre(18, 15); b.graves(10, 10, 25);
    }
  });
  // The tree has more on it each year than it had leaves.
  place({
    id: 'hanging_tree', name: 'The Patient Tree', kind: 'grove', x: 104, z: -1236, r: 32,
    build(b) {
      b.paint('soil', 0, 0, 13, .9, .7); b.paint('grass', 0, 0, 14, .15, .6);
      b.add('gallows_tree', 0, 0, .7, 1.25); hang(b, 0, 0, .7, 1.25);
      for (let i = 0; i < 26; i++) { const a = i * 2.39996, q = 4.6 + sqrt(i) * 2.1, x = sin(a) * q, z = cos(a) * q; if (b.put('shroud', x, z, look(x, z), b.rand(.92, 1.06)) && i % 5 === 0) b.candle(x * .82, z * .82); }
      for (const [x, z] of [[-3.4, 6.2], [6.4, -3.2]]) b.add('bench', x, z, look(x, z)); b.add('cart', 9, 9.5, 2.2);
      b.strew('stump', 8, 15, 30); b.strew('log', 4, 14, 28); b.strew(['pine_dead_a', 'pine_dead_b', 'snag'], 12, 24, 31.5, { tilt: .06 }); b.strew('branches', 9, 5, 26);
      b.lamp(1.35, 5.7, 1.5, 0, 1.2); b.loot('ammo', 2.6, -1.6); b.loot('med', 9.4, 7.2); b.graves(14, 6, 28); b.pyre(-12, -9);
    }
  });
  // Seven lorries nose to tail and one across the road's edge. The coffins got out by themselves.
  place({
    id: 'convoy', name: 'The Convoy That Stopped', kind: 'ruin', x: ROAD.avenue.c(-1590) + 34, z: -1590, r: 34, clear: 20, pads: [[-10, 28, .2]],
    build(b) {
      const at = z => ROAD.avenue.c(b.z0 + z) - b.x0;
      b.strip('soil', at(-30) + 12, -30, at(30) + 12, 30, 6, .8, .6);
      for (let i = 0; i < 6; i++) { const z = 27 - i * 10.4, x = at(z) + 10.6 + b.rand(-.7, 1.4), k = (ROAD.avenue.c(b.z0 + z + 2) - ROAD.avenue.c(b.z0 + z - 2)) / 4, y = PI - atan2(k, 1) * -1; if (i === 3) { b.add('lorry', x + 4.6, z + 1, y - 1.1, 1, .85, 0, 1.5); continue; } b.add('lorry', x, z, y + b.rand(-.22, .22), 1, 0, 0, b.rand(-.03, .06)); b.lamp(x, 1.4, z - 3.2, i % 2 ? 2 : 0, 1.1); }
      // what they carried, in a trail that leads away from the road, the last lids open
      for (let i = 0; i < 17; i++) { const t = i / 16, a = t * 1.5, x = at(3) + 16 + t * 34, z = 4 - sin(a * 1.6) * 13 + b.rand(-1.6, 1.6); b.put(i > 8 ? 'coffin_open' : b.pick(['coffin', 'coffin_open']), x, z, b.rand(0, TAU), 1, 0, 0, b.rand(-.1, .1)); if (i > 9) b.put('pit', x + 1.8, z - 2.4, b.rand(-.3, .3)); }
      b.strew(['crate', 'barrel'], 8, 4, 16, { x: at(0) + 18 }); b.strew(['war_stone', 'war_stone_fallen'], 16, 20, 33, { from: .3, to: 2.8 }); b.strew('charred_a', 4, 22, 32, { from: .3, to: 2.8 }); b.strew(['bush', 'scree'], 6, 14, 32, { from: 0, to: PI });
      b.loot('ammo', at(3) + 15, 1.5); b.loot('ammo', at(-14) + 14.6, -14); b.loot('med', 21, -7); b.pyre(at(8) + 22, 12); b.graves(16, 8, 32, { from: .1, to: 3 });
    }
  });

  /* ================================================================ west and east of the avenue */
  // Horns that turn to whoever speaks; benches in a ring, their sitters gone; one lantern in the middle.
  place({
    id: 'mast', name: 'The Listening Mast', kind: 'tower', x: ROAD['ns-1000'].c(-1330) + 40, z: -1330, r: 34,
    build(b) {
      b.paint('burnt', 0, 0, 18, .6, .7); b.add('radio_mast', 0, 0, .2); b.keep(0, 0, 1.6); for (const k of [1, 3, 5]) b.keep(sin(k * PI / 3 + .2) * 20, cos(k * PI / 3 + .2) * 20, 1.4); b.lamp(0, 58.5, 0, 1, 3.4); b.lamp(0, 30, 0, 1, 1.6); b.lamp(.3, 9, .3, 2, 2);
      for (const [q, n] of [[6.4, 7], [9.6, 11], [12.8, 14]]) for (let i = 0; i < n; i++) { const a = (i + (q > 9 ? .5 : 0)) / n * TAU, x = sin(a) * q, z = cos(a) * q; if (b.chance(.12)) { b.put('coffin', x, z, a + PI / 2); continue; } b.put('bench', x, z, look(x, z) + b.rand(-.12, .12), 1, 0, b.chance(.08) ? 1.5 : 0); if (b.chance(.13)) b.put('mourner', x * 1.14, z * 1.14, look(x, z), .85); }
      b.add('house_c', 20, -16, 2.2); b.add('barrel', 15.6, -14, 0); b.add('crate', 16.4, -12.6, .5); b.lantern(1.6, 1.4);
      b.strew(['charred_a', 'charred_b', 'snag'], 13, 22, 33); b.strew(['scree', 'rock_b', 'branches'], 10, 14, 33);
      b.loot('cells', 1.8, -1.6); b.loot('ammo', 18.6, -14.4); b.graves(12, 8, 32); b.pyre(-17, -14);
    }
  });
  // Thirteen gates in a ring and no wall. In the middle the judge's seat, empty.
  place({
    id: 'circle', name: 'The Court of Stones', kind: 'stones', x: 1002, z: -1486, r: 36,
    build(b) {
      b.paint('dry', 0, 0, 22, 1, .5); b.paint('grass', 0, 0, 7, .05, .5); b.paint('wet', 0, 0, 5, .7, .6);
      const n = 13; for (let i = 0; i < n; i++) { const a = i / n * TAU + SUN_AZ, q = 19, x = sin(a) * q, z = cos(a) * q, yaw = look(x, z); if (i === 3) { b.add('menhir_a', x, z, yaw, 1.3, -.2, .05, .04); b.add('menhir_b', x * 1.12 + 2.5, z * 1.12, yaw + 1, 1.3, .45, 1.5); continue; } if (i === 9) { b.add('menhir_c', x * .93, z * .93, yaw + .5, .95, .45, 1.46); continue; } b.add('trilithon', x, z, yaw + b.rand(-.05, .05), b.rand(1.25, 1.42), -b.rand(0, .3), b.rand(-.03, .05), b.rand(-.02, .02)); }
      for (let i = 0; i < 7; i++) { const a = PI + SUN_AZ + (i - 3) * .42, q = 8.6, x = sin(a) * q, z = cos(a) * q; b.add('menhir_b', x, z, look(x, z), .72 + (i === 3 ? .32 : 0) - abs(i - 3) * .05, -.1, b.rand(-.05, .05), b.rand(-.04, .04)); }
      b.add('sarcophagus', 0, 0, SUN_AZ, 1.25); b.candle(0, 0, 1.06, 1.2); b.lamp(0, 1.6, 0, 2, 3); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.candle(sin(a) * 2.6, cos(a) * 2.6); }
      b.strew(['menhir_b', 'rock_a', 'boulder_b'], 12, 24, 35, { tilt: .1 }); b.strew(['cairn'], 5, 23, 33); b.strew(['scree', 'rock_b'], 8, 6, 34);
      b.loot('cells', 1.8, 1.2); b.loot('ammo', -9.5, 6.4); b.graves(12, 5, 33); b.pyre(0, 13); b.pyre(12, -8);
    }
  });
  // One black blade. The sun comes through its eye and has stopped on one grave of the two hundred.
  place({
    id: 'dial', name: 'The Only Hour', kind: 'graves', x: -878, z: -290, r: 62, clear: 46, grass: .35,
    build(b) {
      const K = 1.35, DX = -20, DZ = -36, sx = sin(SUN_AZ), sz = cos(SUN_AZ);
      b.add('dial', DX, DZ, PI / 2, K); b.keep(DX, DZ, 11); b.keep(DX, DZ - 10, 10); b.keep(DX, DZ + 12, 10);
      // where the eye's light falls: its height over the ground run out along the sun's way
      const L = 19.2 * K / Math.tan(14.5 * PI / 180), ex = DX + sx * L, ez = DZ - 8.2 * K + sz * L;
      b.strip('soil', DX + 1, DZ - 4, ex, ez, 2.6, .75, .7); b.paint('grass', ex, ez, 5, 0, .4); b.paint('soil', ex, ez, 5.5, 1, .4);
      b.add('pit', ex, ez, SUN_AZ, 1.15); b.add('coffin_open', ex + 2.4, ez + .3, SUN_AZ + .2); b.lantern(ex - 1.7, ez - 1.2); b.lantern(ex + 1.2, ez + 2); b.keep(ex, ez, 4.4);
      b.lamp(ex, .3, ez, 0, 2.2);
      // ranks that fan out from the blade's foot like the hours of a dial, all facing it
      for (let h = -5; h <= 6; h++) for (let i = 0; i < 24; i++) { const a = SUN_AZ + h * .165 + (h > 0 ? .02 : -.02), q = 17 + i * 3.6, x = DX + sin(a) * q, z = DZ + cos(a) * q; if (!h || hypot(x, z) > 60) continue; if (b.chance(.07)) { b.grave(x, z); continue; } if (b.free(x, z, .5)) b.add(i % 6 === 5 ? 'slab_b' : b.chance(.1) ? 'war_stone_fallen' : 'war_stone', x, z, a + PI + b.rand(-.05, .05), 1.12, -b.rand(0, .14), b.rand(-.1, .08), b.rand(-.09, .09)); }
      for (const h of [-5.7, 6.7]) { const a = SUN_AZ + h * .165; for (const q of [22, 46]) b.put('obelisk', DX + sin(a) * q, DZ + cos(a) * q, a, 1); }
      b.strew(['cairn', 'boulder_b', 'rock_a'], 8, 14, 24, { x: DX, z: DZ - 6 }); b.strew(['tree_b', 'snag'], 4, 50, 61);
      b.loot('ammo', ex + 3.4, ez - 2.2); b.loot('cells', DX + 5.4, DZ - 2); b.lamp(DX, 19.2 * K, DZ - 8.2 * K, 0, 3.4); b.graves(16, 10, 58); b.pyre(20, -26);
    }
  });
  // They built with what they had most of. The door is open and somebody keeps the light.
  place({
    id: 'chantry', name: 'The Chantry of Long Bones', kind: 'bones', x: 470, z: ROAD['ew-660'].c(470) + 40, r: 30,
    build(b) {
      b.paint('soil', 0, 0, 14, .8, .6); b.strip('soil', 0, 6, 0, 28, 2.6, 1, .5); b.add('chantry', 0, 0, 0, 1.3); b.keep(0, 0, 8.6);
      b.lamp(0, 13.4, 0, 0, 5.4); b.lamp(0, 2.3, -3.2, 0, 2); b.lamp(0, 2.4, 5.4, 0, 1.6); b.add('candles', -.5, -2.9, 0, 1, 1.8); b.candle(2.6, .4); b.candle(-2.8, .9);
      // inside: two of stone kneel to the heap, and what has not been built in yet lies along the walls
      b.add('mourner', -1.5, -.2, PI + .35, .95); b.add('mourner', 1.1, -.7, PI - .3, .9); b.add('bone_pile', -4.4, -1.2, 1, .8); b.add('bone_pile', 4.3, 1.6, 2.2, .7); b.add('long_bone', -4.9, 1.7, 1.3, .55, 0, -.9); b.add('candles', -3.6, -3.6, 1, 1.2); b.lamp(-3.6, .4, -3.6, 0, .8);
      for (let i = 0; i < 5; i++) for (const f of [-1, 1]) { const z = 10 + i * 4.2; b.add('skull_pole', f * 3.4, z, look(f * 3.4, z, 0, z), b.rand(.95, 1.2), 0, b.rand(-.06, .06), b.rand(-.06, .06)); if (i % 2 === 0) b.lamp(f * 3.4, 2.2, z, 0, .7); }
      b.add('rib', -4.9, 27.5, 0, .82); b.add('rib', 4.9, 27.5, PI, .82);
      // the mason's yard: sorted heaps, a cart still loaded
      for (const [x, z, s] of [[-12, 4, 1.2], [-15, .5, 1], [-12.6, -4, 1.3], [13, -6, 1.1], [15.6, -2, 1.25]]) b.add('bone_pile', x, z, b.rand(0, 6), s); b.add('cart', -10.4, 9.6, .8); b.add('bone_pile', -10.4, 9.4, 0, .7, .95); for (const [x, z, y] of [[13, 5, .3], [14.2, 6.4, .3], [13.4, 5.8, .34]]) b.add('long_bone', x, z, y, .7, 0);
      b.strew(['vertebra', 'bone_pile'], 5, 17, 28); b.strew(['head_a', 'slab_a', 'tomb_c'], 20, 16, 29, { turn: 'in' }); b.strew(['snag', 'bush'], 7, 18, 29);
      b.loot('cells', 2.6, -1.4); b.loot('med', -12.6, 7); b.loot('ammo', 15, 3); b.graves(14, 9, 28); b.pyre(8, 15);
    }
  });

  /* ================================================================ south */
  // The second station, going under: the ground has risen to the counter and headstones stand in the queue.
  place({
    id: 'halfway', name: 'The Halfway Light', kind: 'fuel', x: ROAD.avenue.c(544) + 27, z: 544, r: 26, clear: 20, pumps: [[-2.6, -2.1], [-2.6, 2.1]], pads: [[-5, 13.6, .1]],
    build(b) {
      station(b, { side: -1, lit: false }); b.paint('soil', 9, 6, 9, .9, .7); b.paint('soil', 6, -9, 7, .9, .7);
      for (let i = 0; i < 34; i++) { const z = b.rand(-16, 16), x = 6.6 + b.rand(0, 1) * 14, k = b.free(x, z, .5) && !(x > 8.6 && abs(z - 1.4) < 5.4 && x < 18); if (k) b.lean(b.pick(['tomb_a', 'tomb_b', 'war_stone', 'head_a', 'slab_a', 'marble']), x, z, -PI / 2, 1.05, .2); }
      b.add('mound', 4.4, 9.6, .4); b.add('tomb_b', 4.9, 8.3, .4, 1, 0, -.1); b.add('mourning_angel', 9.4, 11, -2.2, 1.1); b.add('car', 4.6, -11.8, 2.2, 1, -.28, .1, -.09); b.add('coffin', 1.6, 9.8, .8, 1, 0, .12);
      b.strew(['bush', 'scree', 'branches'], 8, 12, 25); b.put('tree_b', 21, -12, 0, .9); b.candle(4.9, 8.9); b.candle(12.3, 2.4, 1.02);
      b.loot('med', 13.6, 5); b.loot('ammo', 13, -1.1); b.pyre(17, 14); b.graves(14, 9.5, 25);
    }
  });
  // Every pail of the village stands under it, in line, waiting for a drop.
  place({
    id: 'water_tower', name: 'The Thirsting Tower', kind: 'tower', x: -372, z: ROAD.ew620.c(-372) + 34, r: 26, pads: [[11, -21, PI / 2]],
    build(b) {
      b.paint('dry', 0, 0, 26, 1, .5); b.paint('wet', 0, 0, 4, .8, .5); b.paint('soil', 0, 0, 9, .8, .6); b.add('water_tower', 0, 0, .3, 1.15); b.lamp(0, 17, 0, 2, 2);
      for (let i = 0; i < 30; i++) { const t = i / 29, a = .5 + t * 4.6, q = 4.6 + t * 14.5, x = sin(a) * q, z = cos(a) * q; b.put(i % 7 === 3 ? 'crate' : 'barrel', x, z, b.rand(0, 6), b.rand(.8, 1)); }
      { const a = .5 + 4.72, q = 18.9; b.put('mourner', sin(a) * q, cos(a) * q, look(sin(a) * q, cos(a) * q), .95); }
      b.add('cart', -7.6, 8.8, .6); b.add('house_c', 15.6, 11, -2.2); b.strew(['rail_fence', 'rail_fence_broken'], 9, 21, 25.5); b.strew(['hay_bale', 'scarecrow', 'bush'], 7, 15, 25);
      b.loot('ammo', 1, 1.2); b.loot('med', 14.6, 10); b.graves(8, 8, 25); b.lantern(1.4, -1.2);
    }
  });
  // A sea light, and boats drawn up at its foot as if the water had only gone out for a while.
  place({
    id: 'lighthouse', name: 'The Inland Light', kind: 'tower', x: 742, z: ROAD.ew620.c(742) - 44, r: 34, pads: [[-13, 29.5, PI / 2]], beacons: [[0, 39.8, 0]],
    build(b) {
      b.paint('wet', 0, 8, 24, .55, .8); b.paint('dry', 0, 0, 34, .9, .4); b.paint('soil', 0, 0, 12, .8, .6); b.add('lighthouse', 0, 0, .35, 1.25); b.keep(0, 0, 7.4);
      b.lamp(0, 39.8, 0, 0, 13); b.lamp(2.2, 3, 6.2, 0, 1.6);
      for (let i = 0; i < 9; i++) { const a = -1.5 + i * .5 + (i > 4 ? .3 : 0), q = 14 + (i % 3) * 3.4, x = sin(a) * q, z = cos(a) * q; b.put('boat', x, z, a + b.rand(-.25, .25), b.rand(.95, 1.2), -.05, 0, b.pick([.35, -.3, .2])); if (i % 2) b.put('mooring_post', x * .84, z * .84, 0, 1, 0, b.rand(-.1, .1), b.rand(-.1, .1)); }
      for (let i = 0; i < 6; i++) b.add(i % 3 === 2 ? 'boardwalk_broken' : 'boardwalk', 2.8 + i * 1.36, 9.4 + i * 3.72, .35);
      b.strew(['boulder_a', 'boulder_b', 'rock_a'], 14, 8.4, 15, { from: 1.2, to: 5.4 }); b.strew(['rock_b', 'scree', 'reeds'], 14, 10, 32); b.add('barrel', -5.6, 6, 0); b.add('crate', -6.6, 5.2, .4);
      // those who came down to wait on the shore
      for (const [x, z] of [[17, 22], [18.6, 21.2], [16.6, 24]]) b.put('mourner', x, z, .7 + b.rand(-.1, .1), b.rand(.9, 1.05));
      b.loot('cells', -4.6, 7.8); b.loot('ammo', 12.6, 13.4); b.loot('med', -9.6, 9.6); b.graves(12, 9, 32); b.pyre(20.5, 2);
    }
  });
  // The wheel, the round tent, the wooden horses: five of them have got down and are walking out into the marsh.
  place({
    id: 'carnival', name: 'The Drowned Carnival', kind: 'water', x: -934, z: ROAD.ew620.c(-934) + 62, r: 56, clear: 40, grass: .3, pads: [[22, -49, PI / 2]],
    build(b) {
      b.paint('wet', -6, 6, 46, 1, .5); b.paint('soil', 0, 0, 30, .7, .6);
      b.add('ferris_wheel', -10, -14, .35); b.add('carousel', 16, 2, 0); b.add('tent', -22, 20, 1.1); b.add('tent', 25, 27, -2.3, .62); b.keep(-22, 20, 8);
      const PATH = [[9.4, 8.6, 0], [6.4, 14.8, -.12], [2, 21.4, -.3], [-3.6, 29.2, -.62], [-9.6, 38.6, -1.05]]; PATH.forEach(([x, z, y], i) => { const [nx, nz] = PATH[i + 1] || [-15, 47]; b.add('carousel_horse', x, z, look(x, z, nx, nz), 1.05, y + .02, y < -.2 ? .1 : 0, b.rand(-.06, .06)); b.paint('wet', x, z, 3, 1, .5); });
      // the way in: posts with their bulbs, a booth, boards over the wet
      for (let i = 0; i < 8; i++) { b.add(i % 4 === 2 ? 'boardwalk_broken' : 'boardwalk', 4 + sin(i * .5) * .5, -48 + i * 4, .06 * sin(i)); if (i % 2 === 0) for (const f of [-1, 1]) { b.add('lamp_post', 4 + f * 3, -47 + i * 4, f * PI / 2 + PI, .8, 0, b.rand(-.08, .08), b.rand(-.05, .05)); if ((i + f) % 3) b.lamp(4 + f * 2.7, 3.4, -47 + i * 4, [0, 1, 3, 0][i / 2], 1.1); } }
      b.add('gate_arch', 4, -49.6, 0, 1.15); b.lamp(4, 6, -49.6, 1, 2.2);
      for (let i = 0; i < 5; i++) { const a = .8 + i * .28; b.add('crate', 16 + sin(a) * 10.5, 2 + cos(a) * 10.5, a, 1.3); if (i % 2) b.add('barrel', 16 + sin(a + .12) * 11, 2 + cos(a + .12) * 11, a); }
      b.lamp(16, 4.4, 2, 0, 3.4); b.lamp(-10, 19.4, -14, 1, 3); b.lamp(-22, 3, 20, 3, 4); b.lamp(-13.5, 2.4, -14, 3, 1.2); b.lamp(25, 2, 27, 0, 2);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; if (i % 3 !== 1) b.lamp(-10 + sin(a) * 14 * cos(.35), 19.4 + cos(a) * 14.6, -14 - sin(a) * 14 * sin(.35), i % 2 ? 1 : 0, .9); }
      b.strew('reeds', 26, 18, 54, { s: [.8, 1.3] }); b.strew(['bench', 'barrel', 'crate'], 7, 10, 34); b.strew(['snag', 'mooring_post', 'bush'], 12, 34, 55); b.put('boat', -34, -12, .8, 1, 0, 0, .25); b.put('cart', 30, -14, 2);
      b.loot('ammo', 14.8, 9.6); b.loot('med', -21, 18); b.loot('cells', -10, -9); b.loot('ammo', 24.4, 26); b.graves(22, 9, 52); b.pyre(6, -16); b.pyre(30, 10);
    }
  });
  // It was lit to keep them away from the village. Nobody is left to put it out, and it does not go out.
  place({
    id: 'burning_field', name: 'The Field That Stays Lit', kind: 'field', x: ROAD.avenue.c(1040) + 66, z: 1040, r: 46, clear: 0, pads: [[-39, 14, .1]],
    build(b) {
      b.paint('burnt', 4, 0, 40, 1, .5); b.paint('grass', 4, 0, 36, .25, .5); b.paint('tall', 4, 0, 38, 0, .3);
      for (let i = -3; i <= 3; i++) b.strip('soil', i * 9 + 4, -34, i * 9 - 1, 34, .7, .7, .7);
      b.add('barn', 18, -13, .5); b.lamp(18, 3, -13, 1, 6); b.lamp(17, 7, -14, 1, 5); b.lamp(20, 2, -6, 1, 3); b.keep(18, -13, 9.5);
      // scarecrows walk out of the fire toward the road, one arm on the next one's shoulder
      for (let i = 0; i < 9; i++) { const x = 6 - i * 4.4, z = 5 + sin(i * .7) * 2.4; b.put('scarecrow', x, z, -PI / 2 + b.rand(-.2, .2), b.rand(1, 1.15), 0, b.rand(-.1, .1), b.rand(-.1, .1)); if (i % 3 === 1) b.lamp(x, 1.6, z, 1, .9); }
      for (const [x, z] of [[-8, -18], [6, 20], [24, 14], [-16, 15], [2, -26], [30, -2], [-22, -6]]) b.pyre(x, z); for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 8 + i * 2; b.lamp(4 + sin(a) * q, .3, cos(a) * q, 1, 1.4); }
      b.strew(['charred_a', 'charred_b'], 16, 16, 42, { x: 4 }); b.strew('hay_bale', 9, 10, 38); b.strew(['rail_fence_broken', 'rail_fence'], 12, 36, 43); b.add('cart', 6, -10, 2);
      b.add('windpump', 34, 24, .4); b.keep(34, 24, 3);
      b.loot('ammo', 16.8, -11); b.loot('med', 7, -7.6); b.loot('cells', 30.6, 22); b.graves(14, 8, 42);
    }
  });
  // They dug for as many as they expected. The hoists still hang over the last trench; the last cradle has a passenger.
  place({
    id: 'mass_grave', name: 'The Unfinished Row', kind: 'graves', x: ROAD.ns1050.c(930) - 58, z: 930, r: 46, clear: 38, grass: .15,
    build(b) {
      b.paint('soil', 0, 0, 44, 1, .3); b.paint('wet', -4, 6, 24, .7, .7);
      for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) { const x = -21 + r * 12.4, z = i * 14.6; if (r === 3 && i > 0) continue; b.add('pit_long', x, z, b.rand(-.01, .01)); b.keep(x, z - 4, 2.4); b.keep(x, z, 2.4); b.keep(x, z + 4, 2.4); b.paint('grass', x, z, 7, 0, .3);
        if (r < 2) for (let k = 0; k < 5; k++) { if (b.chance(.2)) continue; b.add('shroud', x + b.rand(-.2, .2) - .5, z - 5.4 + k * 2.4, b.rand(-.2, .2) + (k % 2 ? PI / 2 : 0), 1, .02); if (b.chance(.5)) b.add('shroud', x + .6, z - 4.6 + k * 2.4, PI / 2 + b.rand(-.3, .3), 1, .04); } }
      for (const [x, z, y] of [[3.8, -14.6, 0], [3.8, 0, .05], [16.2, -14.6, 0], [16.2, 0, 0], [16.2, -29.2, .1]]) b.add('hoist', x, z, y + PI / 2 * 0, 1.15); b.add('shroud', 3.75, .4, 0, 1.05, 1.32, -.15, .08);
      for (const [x, z, s] of [[-14.8, -8, 1], [-14.9, 9, 1.1], [-2.4, 20, 1], [10, 10, 1.15], [10.2, -22, .9]]) { b.put('shroud_pile', x, z, b.rand(0, 6), s); }
      for (let i = 0; i < 9; i++) b.put('coffin_stack', 25.4 + (i % 2) * 2, -24 + i * 3.1, PI / 2 + b.rand(-.06, .06)); b.add('lorry', 26, 16, -2.6); b.add('cart', -29, -6, .3); b.add('cart', 9.6, 22, 1.2);
      for (let i = 0; i < 7; i++) { const z = -30 + i * 10; b.put('lamp_post', -28, z, PI / 2, .9, 0, b.rand(-.06, .06)); b.lamp(-27.4, 3.8, z, 0, 1.4); }
      b.lantern(16.4, 7.4); b.lantern(4.9, 5.4); b.lantern(5.6, -8.6);
      b.strew(['mound'], 12, 34, 44); b.strew(['war_stone'], 18, 34, 45, { turn: 0 });
      b.loot('ammo', 22.6, 12.8); b.loot('med', 9.8, 5.8); b.loot('cells', 16.2, 13); b.graves(26, 6, 44); b.pyre(-8.6, -27); b.pyre(10, 32);
    }
  });

  /* ================================================================ far out */
  // Something lay down here long before there were wars. One may drive up its chest.
  place({
    id: 'rib_nave', name: 'The Nave of Ribs', kind: 'bones', x: 2318, z: 1466, r: 46, clear: 24,
    build(b) {
      const A = -.5, S = sin(A), C = cos(A), at = (x, z) => [x * C + z * S, z * C - x * S]; const sp = (ch, x0, z0, x1, z1, ...o) => b.strip(ch, ...at(x0, z0), ...at(x1, z1), ...o);
      sp('soil', 0, -44, 0, 44, 4, .8, .5); sp('track', 0, -44, 0, 44, 1.6, .7, .5);
      for (let i = 0; i < 11; i++) { const z = -34 + i * 6.6, s = 1.62 - abs(i - 5) * .1; for (const f of [-1, 1]) { const x = f * 6.7 * (s / 1.4), gone = i === 3 && f > 0 || i === 8 && f < 0; b.add(gone ? 'rib_broken' : 'rib', ...at(x, z), A + (f > 0 ? PI : 0) + b.rand(-.05, .05), s, -.25, 0, 0); b.keep(...at(x, z), 1.2); } }
      for (let i = 0; i < 9; i++) { const x = 11.5 + (i % 3) * .3, z = -26 + i * 6.6; if (i === 4) continue; b.add('vertebra', ...at(x, z), A + b.rand(-.2, .2), 1.35, -.3, b.rand(-.1, .1), b.rand(-.1, .1)); }
      b.add('altar', ...at(0, -39), A, .8); b.lamp(...[at(0, -39)].flatMap(p => [p[0], 1.6, p[1]]), 0, 3); for (let i = 0; i < 10; i++) { const [x, z] = at((i % 2 ? 1 : -1) * 3.6, -32 + i * 6.8); b.candle(x, z); }
      for (const f of [-1, 1]) for (let i = 0; i < 5; i++) b.add('mourner', ...at(f * 4.4, -31 + i * 3), A + PI, .85);
      b.strew(['bone_pile', 'rib_broken', 'long_bone'], 10, 24, 44); b.strew(['skull_pole'], 7, 20, 40); b.strew(['cairn', 'rock_a'], 6, 26, 45);
      b.loot('cells', ...at(2.6, -37.4)); b.loot('ammo', ...at(9, 2)); b.graves(16, 4, 42); b.pyre(...at(-14, -20)); b.pyre(...at(3, 40));
    }
  });
  // A whole one, on its back, its hands open. It is the breathing one notices last.
  place({
    id: 'sleeper', name: 'The Sleeper', kind: 'bones', x: ROAD['ns-2050'].c(3180) + 62, z: 3180, r: 58, clear: 34, pads: [[-50, 6, 0]],
    build(b) {
      b.paint('soil', 0, 0, 30, .6, .8); b.add('giant_skull', 0, -38, PI, 1.35, -.6, -.5); b.keep(0, -38, 8); b.lamp(-2, 7, -43, 1, 2.4); b.lamp(2.4, 7, -43, 1, 2.4);
      for (let i = 0; i < 17; i++) { const z = -28 + i * 3.5; b.add('vertebra', sin(i * .4) * .7, z, b.rand(-.1, .1), 1.25 - i * .02, -.7, 0, b.rand(-.08, .08)); }
      for (let i = 0; i < 8; i++) for (const f of [-1, 1]) { const s = 1.5 - abs(i - 2.6) * .1; if (i === 5 && f > 0) { b.add('rib_broken', f * 8.4, -22 + i * 4.4, 0, 1.3, -.2); continue; } b.add('rib', f * (8.2 + s), -22 + i * 4.4, (f > 0 ? PI : 0) + b.rand(-.06, .06), s, -.3, 0, 0); }
      for (const f of [-1, 1]) { b.add('long_bone', f * 15, -18, f * .5, 1.7, 0); b.add('long_bone', f * 20.6, -2.6, f * .28, 1.6, 0); b.add('giant_hand', f * 24, 10.5, f * .3, 1.4, -.4); b.lamp(f * 24, 1.8, 11, 2, 2.6); b.add('long_bone', f * 5.4, 36, -f * .14, 1.9, 0); b.add('long_bone', f * 7.4, 50.6, f * .06, 1.75, 0); }
      b.add('vertebra', -3, 31.6, .9, 1.9, -.6, 1.2); b.add('vertebra', 3, 31.6, -.9, 1.9, -.6, 1.2);
      // a small camp between its ribs, over the heart: the fire is still warm
      b.paint('burnt', 3.6, -11, 3, 1, .5); b.pyre(3.6, -11); b.add('bench', 4.6, -7.8, PI); b.add('crate', -3.6, -10.4, .3); b.lantern(-3.6, -10.4, .8); b.add('shroud', -4, -13.4, .3);
      b.strew(['boulder_b', 'rock_a', 'scree', 'bone_pile'], 16, 26, 56); b.strew(['skull_pole', 'cairn'], 7, 30, 54); b.strew(['bush', 'snag'], 9, 30, 57);
      b.loot('ammo', -4.6, -8.6); b.loot('cells', 24, 13.8); b.loot('med', -24, 14); b.graves(18, 12, 54);
    }
  });
  // The same church, once; the marsh has had it up to the sills. The bell in its tower is under water and can be heard.
  place({
    id: 'sunken', name: 'The Sunken Choir', kind: 'water', x: ROAD.avenue.c(3330) - 88, z: 3330, r: 46, clear: 36, grass: .5,
    build(b) {
      b.paint('wet', 0, 0, 46, 1, .4); b.add('cathedral', 0, 0, 2.2, 1, -6.4, .03, -.07); b.keep(0, 0, 27);
      b.lamp(0, 2, 0, 3, 4); b.lamp(8, 2.4, 9, 3, 2.6); b.lamp(-10, 1.6, -8, 3, 3); b.lamp(-6, 1, 22, 3, 2);
      for (let i = 0; i < 12; i++) { const a = .4 + i * .06; b.add(i % 4 === 3 ? 'boardwalk_broken' : 'boardwalk', 44 - i * 1.3, 14 - i * 1.1 + 6, .9, 1); if (i % 3 === 0) { b.add('mooring_post', 44 - i * 1.3 + 1.2, 20 - i * 1.1 + 1.4, 0, 1, 0, b.rand(-.12, .12), b.rand(-.12, .12)); } }
      for (const [x, z, y] of [[31, -14, .5], [26, 24, 2.2], [-30, 10, 1], [-22, -30, .2]]) b.put('boat', x, z, y, 1.05, -.08, 0, b.rand(-.2, .2)); b.add('mourner', 28, 7.6, look(28, 7.6), .95); b.lantern(27.4, 8.8);
      b.strew('reeds', 44, 27, 45, { s: [.8, 1.4] }); b.strew(['tomb_a', 'tomb_c', 'slab_a', 'angel'], 24, 27, 44, { tilt: .26, sink: .5 }); b.strew(['snag', 'mooring_post'], 9, 28, 45);
      b.loot('cells', 28.8, 8.6); b.loot('ammo', 25, 21.6); b.graves(16, 27, 44);
    }
  });
  // One child's stone under the largest tree. Everyone who passed left a light.
  place({
    id: 'smallest_grave', name: 'The Smallest Grave', kind: 'grove', x: ROAD.ns1050.c(2660) + 44, z: 2660, r: 32, pads: [[-28.5, -7, 0]],
    build(b) {
      b.paint('grass', 0, 4, 12, .9, .5); b.paint('dry', 0, 4, 14, 0, .5); b.add('gallows_tree', 0, 0, 2.6, .92);
      for (const p of ropes(0, 0, 2.6, .92).slice(0, 12)) { const y = p[1] - 1.1 - b.rand(0, 2.4); b.add('lantern', p[0], p[2], b.rand(0, 6), 1.3, y); b.lamp(p[0], y + .4, p[2], 0, 1.3); }
      const gx = 2.2, gz = 7.4; b.add('head_a', gx, gz, 0, .72); b.add('mound', gx, gz + .95, 0, .5);
      for (let i = 0; i < 60; i++) { const a = i * 2.39996, q = .95 + sqrt(i) * .72, x = gx + sin(a) * q, z = gz + .5 + cos(a) * q; if (hypot(x, z) < 2.6 || q < 1.2) continue; if (i % 4 === 3) b.add('lantern', x, z, a); else b.add('candles', x, z, a, b.rand(.7, 1.1)); if (i % 3 === 0) b.lamp(x, .3, z, 0, .7); }
      for (const [x, z] of [[-9.6, 13], [13, 12.6], [2.6, 19]]) b.add('mourning_angel', x, z, look(x, z, gx, gz), 1.1); b.add('bench', 6.8, 8.8, look(6.8, 8.8, gx, gz)); b.add('carousel_horse', 3.7, 7.1, .5, .42, 0, 0, .1);
      b.strew(['war_stone', 'war_stone_fallen'], 44, 20, 31, { turn: 'in' }); b.strew(['bush'], 6, 14, 30);
      b.loot('med', 5.4, 6.6); b.loot('med', -8.4, 11.4); b.graves(10, 17, 31);
    }
  });
  // They stand in line for the one lit door. The first of them has been let in.
  place({
    id: 'queue', name: 'The House With One Light', kind: 'ruin', x: ROAD.ns2100.c(4860) + 48, z: 4860, r: 38, pads: [[-34, 11, 0]],
    build(b) {
      b.add('house_a', 6, -16, -.4, 1.05); b.lamp(5.4, 1.8, -14.6, 0, 5); b.lamp(4.6, 1.4, -12.4, 0, 2.2); b.keep(6, -16, 5);
      for (let i = 0; i < 24; i++) { const t = i / 23, x = 4.2 - sin(t * 3.3) * 15 - t * 12, z = -11.4 + t * 38 - sin(t * 6) * 2, u = max(0, i - 1) / 23, px = 4.2 - sin(u * 3.3) * 15 - u * 12, pz = -11.4 + u * 38 - sin(u * 6) * 2; b.strip('soil', x, z, px, pz, 1.4, .9, .6); if (i === 11) { b.add('shroud', x, z, 1); continue; } if (i) b.put('mourner', x, z, look(x, z, px, pz) + b.rand(-.06, .06), i === 17 ? .62 : b.rand(.88, 1.06), 0, .03, b.rand(-.03, .03)); if (i % 6 === 5) b.lantern(x + 1.2, z); }
      b.strew(['rail_fence', 'rail_fence_broken', 'field_wall'], 12, 22, 36); b.put('tree_a', 17, -8, 0, 1.1); b.put('well', 16, 4, 0); b.strew(['bush', 'hay_bale'], 9, 14, 36); b.strew(['orchard_a', 'orchard_b'], 6, 22, 36, { from: .4, to: 2.6 }); b.put('chimney', 24, -20, .4); b.put('cart', 12, -2, 1);
      b.loot('ammo', 6.6, -16.6); b.loot('med', 15, 6.4); b.graves(12, 6, 35); b.pyre(18, 18);
    }
  });
  // Five iron mills round a dry well, their vanes all turned to it.
  place({
    id: 'mills', name: 'The Five Thirsts', kind: 'field', x: ROAD['ns-2050'].c(1490) - 56, z: 1490, r: 42, clear: 20, pads: [[39, 6, 0]],
    build(b) {
      b.paint('dry', 0, 0, 42, 1, .3); b.paint('soil', 0, 0, 12, .9, .6); b.add('well', 0, 0, .2, 1.25); b.lamp(0, .8, 0, 1, 2.4);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3, q = 24 + (i % 2) * 4, x = sin(a) * q, z = cos(a) * q; b.add('windpump', x, z, look(x, z) + b.rand(-.1, .1), b.rand(.95, 1.15), 0, 0, i === 3 ? .12 : 0); b.keep(x, z, 3); b.strip('soil', 0, 0, x, z, .9, .7, .6); for (let k = 1; k < 5; k++) if (b.chance(.6)) b.put('barrel', x * k / 5.4 + b.rand(-1, 1), z * k / 5.4 + b.rand(-1, 1), 0, .9); }
      b.add('hoist', 0, 0, .6, 1.1); for (const [x, z] of [[2.6, 1.6], [-2.4, 2.2], [-.6, -3]]) b.add('mourner', x * 1.2, z * 1.2, look(x, z), .9); b.strew(['scarecrow', 'hay_bale'], 9, 14, 40); b.strew('rail_fence', 8, 34, 41);
      b.loot('cells', 1.9, -2); b.loot('ammo', -3.8, 0); b.graves(10, 8, 40); b.pyre(14, 4);
    }
  });
  // Forty angels in rows, all looking at the one who raises an arm to begin.
  place({
    id: 'choir', name: 'The Silent Choir', kind: 'graves', x: ROAD['ns-1000'].c(4490) + 46, z: 4490, r: 38,
    build(b) {
      b.paint('grass', 0, 0, 34, .4, .4); b.paint('soil', 0, 12, 8, .8, .6); b.add('marble', 0, 14, PI, 1.2); b.add('candles', 0, 15.2, 0, 1.2); b.lamp(0, .5, 15.2, 0, 1.2);
      for (let r = 0; r < 5; r++) { const q = 13 + r * 5.2, n = 6 + r * 2; for (let i = 0; i < n; i++) { const a = PI + (i - (n - 1) / 2) * (.235 - r * .012), x = sin(a) * q, z = 14 + cos(a) * q; if (b.chance(.06)) { b.add('rubble', x, z, a); continue; } b.add((r + i) % 3 ? 'mourning_angel' : 'angel', x, z, look(x, z, 0, 14) + b.rand(-.05, .05), .92 + r * .08, -b.rand(0, .15), b.rand(-.03, .06), b.rand(-.04, .04)); if ((i + r) % 3 === 0) b.candle(x * .97, z + 1.5); } }
      b.strew(['obelisk'], 4, 32, 37); b.strew(['tomb_a', 'slab_b'], 16, 16, 37, { from: -1.3, to: 1.3, z: 0 }); b.strew(['tree_b'], 3, 30, 37, { from: -1.4, to: 1.4 });
      b.lamp(0, 4, -4, 2, 3); b.loot('cells', 1.6, 13); b.loot('ammo', -9, 18); b.graves(16, 6, 36); b.pyre(12, 24);
    }
  });
  // Every trunk lies pointing away from one spot, where a black disc stands on its edge in the ground, still burning in its
  // cracks. Before it, on the only grass that is left, somebody has put a bench.
  place({
    id: 'second_sun', name: 'Where the Sun Came Down', kind: 'field', x: ROAD.avenue.c(5690) + 70, z: 5690, r: 50, clear: 50, grass: 0, pads: [[-46, 8, .1]],
    build(b) {
      b.paint('burnt', 0, 0, 50, 1, .2); b.paint('soil', 0, 0, 12, .7, .5);
      b.add('fallen_sun', 0, 0, -PI / 2 + .35, 1.15); b.keep(0, 0, 8.4); b.lamp(-1.7, 3.7, .7, 1, 2.6); b.lamp(1.6, 4, -.6, 1, 2); b.paint('grass', -15, 5.5, 3, .9, .4);
      b.add('bench', -15, 5.5, PI / 2 + .35); b.lantern(-15.4, 7); b.keep(-15, 5.5, 3);
      for (let i = 0; i < 46; i++) { const a = i * 2.39996 + b.rand(-.1, .1), q = 12 + i * .8, x = sin(a) * q, z = cos(a) * q, lies = i < 30 ? b.put(b.pick(['charred_a', 'charred_b', 'pine_dead_c']), x, z, a, b.rand(.9, 1.1), .25, 1.44 + b.rand(-.05, .04)) : b.put(b.pick(['charred_a', 'charred_b']), x, z, a, b.rand(.9, 1.2), 0, lerp(.9, .18, (q - 36) / 12)); if (lies && i % 5 === 0) b.lamp(x * 1.04, .35, z * 1.04, 1, .9); }
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; b.strip('burnt', sin(a) * 6, cos(a) * 6, sin(a) * 46, cos(a) * 46, 1.4, 1, .4); }
      b.strew(['rock_a', 'boulder_b', 'scree'], 14, 10, 46); b.strew('stump', 10, 12, 40);
      b.loot('cells', -13.4, 4.2); b.loot('ammo', 14, -6); b.graves(16, 8, 46); b.pyre(-20, 12); b.pyre(18, 20);
    }
  });
  // Seven gates one behind the other in open country, each a little lower, and at the end a hole one's own size.
  place({
    id: 'seven_gates', name: 'The Seven Gates', kind: 'graves', x: ROAD.ns1050.c(6350) + 48, z: 6350, r: 42, clear: 14, pads: [[-38, -8, 0]],
    build(b) {
      b.strip('soil', 0, 38, 0, -36, 2.2, 1, .5); for (let i = 0; i < 7; i++) { const z = 34 - i * 10.4, s = 1.5 - i * .13; b.add('gate_arch', 0, z, b.rand(-.03, .03), s, 0, 0, b.rand(-.02, .02)); b.keep(-2.5 * s, z, 1); b.keep(2.5 * s, z, 1); for (const f of [-1, 1]) { b.candle(f * 1.7 * s, z + 1); for (let k = 0; k < 2; k++) b.put('iron_fence', f * (3 * s + 1.7 + k * 2.95), z, 0); } }
      b.add('pit', 0, -36.5, 0, .95); b.add('coffin_open', 2, -36.4, .1); b.add('slab_b', 0, -38.6, 0, 1.2); b.lantern(-1.3, -35.6); b.lamp(0, .3, -36.5, 2, 2.4);
      b.strew(['tomb_a', 'tomb_b', 'head_a', 'marble', 'slab_a'], 60, 9, 41, { turn: 0 }); b.strew(['tree_b', 'tree_a'], 5, 24, 40); b.strew('obelisk', 4, 20, 40);
      b.loot('ammo', -1.8, -33); b.loot('med', 9, 6); b.graves(20, 5, 40); b.pyre(13, -8);
    }
  });
  // Two hands out of the ground, either side of the avenue, held as one holds a bird. The road goes through.
  place({
    id: 'hands', name: 'The Open Hands', kind: 'bones', x: ROAD.avenue.c(7430), z: 7430, r: 28, clear: 12, grass: 0, pads: [[-13, 21, 0]],
    build(b) {
      for (const f of [-1, 1]) { b.paint('soil', f * 12.4, 0, 7, 1, .5); b.add('giant_hand', f * 13.4, 0, -f * PI / 2, 2.3, -.8); b.keep(f * 13.4, 0, 5); b.lamp(f * 12.6, 4, 0, 1, 5); b.pyre(f * 16, -12); for (let i = 0; i < 9; i++) { const z = -20 + i * 5; b.put('skull_pole', f * 8.4, z, -f * PI / 2, 1.1); if (i % 2) b.lamp(f * 8.4, 2.3, z, 1, .8); } b.add('long_bone', f * 20, 5, f * .9, 1.5); }
      b.keep(-14.4, 18.5, 2.2); b.keep(-13, 24.5, 2.2); b.strew(['bone_pile', 'boulder_b', 'cairn', 'rock_a'], 16, 10, 25.5); b.loot('ammo', 9.6, 3); b.loot('med', -9.6, -3); b.graves(12, 9, 25);
    }
  });
  // Streets, corners, a square: a town with no windows. In one of the houses someone has left the light on.
  place({
    id: 'white_city', name: 'The Town Without Windows', kind: 'graves', x: ROAD['ns-4100'].c(930) + 62, z: 930, r: 52, clear: 46, grass: .2,
    build(b) {
      for (let i = -2; i <= 2; i++) { b.strip('soil', i * 17 + 8.5, -44, i * 17 + 8.5, 44, 3, .8, .4); b.strip('soil', -44, i * 17 + 8.5, 44, i * 17 + 8.5, 3, .8, .4); }
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = i * 17, z = j * 17; if (hypot(x, z) > 45 || !i && !j) continue; const yaw = [0, PI / 2, PI, -PI / 2][(i * 3 + j * 5 + 30) % 4]; if ((i + j + 6) % 3) { b.add('mausoleum', x, z, yaw, b.rand(.95, 1.12), -b.rand(0, .3), 0, b.rand(-.02, .02)); b.keep(x, z, 6); } else for (const [dx, dz] of [[-3, -3], [3, 3], [3, -3], [-3, 3]]) { b.add('crypt', x + dx, z + dz, yaw, b.rand(.9, 1), -b.rand(0, .25), 0, b.rand(-.03, .03)); b.keep(x + dx, z + dz, 3); } if ((i * 7 + j * 3 + 40) % 5 === 0) b.lamp(x + sin(yaw) * 5.6, 1.8, z + cos(yaw) * 5.6, 2, 2); }
      b.add('angel', 0, 0, .3, 1.7); b.keep(0, 0, 3); for (let i = 0; i < 6; i++) b.candle(sin(i) * 3, cos(i) * 3); for (const [x, z] of [[8.5, 8.5], [-8.5, 8.5], [8.5, -8.5], [-8.5, -8.5]]) { b.put('lamp_post', x + 2, z + 2, 2); b.lamp(x + 1.8, 4.2, z + 1.8, 0, 1.4); }
      b.lamp(17, 2, 5.4, 0, 4); b.strew(['marble', 'mourner', 'bench'], 14, 6, 44); b.strew('bush', 8, 40, 51); b.strew(['tree_b', 'pine_dead_b'], 7, 42, 51);
      b.loot('cells', 3.4, 2); b.loot('ammo', 8.5, 25.5); b.loot('med', -25.5, 8.5); b.graves(26, 6, 44); b.pyre(-8.5, -25.5);
    }
  });
  // Rank upon rank they came as far as this; the first of them has gone down on his knees.
  place({
    id: 'long_march', name: 'The Long March', kind: 'stones', x: 3660, z: ROAD.ew3600.c(3660) + 52, r: 48, clear: 0, pads: [[0, -46, PI / 2]],
    build(b) {
      const A = -.7, S = sin(A), C = cos(A), at = (x, z) => [x * C + z * S, z * C - x * S]; for (let r = -3; r <= 3; r++) for (let i = 0; i < 12; i++) { const x = r * 6.4 + b.rand(-.5, .5), z = -30 + i * 6 + abs(r) * 2.2 + b.rand(-.6, .6), [wx, wz] = at(x, z); if (hypot(wx, wz) > 46 || b.chance(.07)) continue; b.put(i > 8 ? 'menhir_b' : b.pick(['menhir_a', 'menhir_b', 'menhir_a', 'menhir_c']), wx, wz, A + PI + b.rand(-.2, .2), b.rand(.8, 1.05) * (1 - i * .018), -b.rand(0, .5), b.rand(-.02, .12), b.rand(-.07, .07)); }
      const [kx, kz] = at(0, -39); b.add('kneeler', kx, kz, A + PI, 1.5); b.paint('soil', kx, kz, 6, .9, .5); for (let i = 0; i < 5; i++) b.candle(...at(-2 + i, -42.4)); b.lamp(kx, 4, kz, 2, 2.6);
      b.strew(['rock_a', 'scree', 'boulder_b'], 14, 12, 47); b.loot('cells', ...at(2.6, -41)); b.loot('ammo', ...at(3.2, 2)); b.graves(16, 6, 45); b.pyre(...at(-16, -34));
    }
  });
  // Three silos and the last of the grain, burning from the inside.
  place({
    id: 'granary', name: 'The Granary', kind: 'tower', x: ROAD.ns2100.c(-1270) + 58, z: -1270, r: 36, pads: [[-34, -8, 0]],
    build(b) {
      b.paint('burnt', 0, 0, 34, .9, .5); for (const [x, z, s, t] of [[-7, -6, 1.15, 0], [2.4, -9, 1.3, 0], [10.6, -4.4, 1.1, .07]]) { b.add('silo', x, z, b.rand(0, 6), s, 0, 0, t); b.keep(x, z, 3.6); } b.lamp(2.4, 17, -9, 1, 6); b.lamp(-7, 1.6, -2.8, 1, 2.4); b.lamp(10.6, 1.4, -1.4, 1, 2.4);
      b.add('barn', -16, 12, 2.2); b.keep(-16, 12, 9); b.add('house_c', 18, 14, -2); b.add('lorry', 4, 6, 1.2); b.add('hoist', 2.4, -3.2, PI / 2, 1.2); for (let i = 0; i < 12; i++) b.put(b.pick(['hay_bale', 'crate', 'barrel']), b.rand(-10, 14), b.rand(-2, 12), b.rand(0, 6)); for (let i = 0; i < 8; i++) b.put('shroud', -5 + i * 1.2, 15.4 + (i % 2) * .2, b.rand(-.1, .1));
      b.strew(['charred_a', 'charred_b', 'snag'], 13, 20, 35); b.strew('rail_fence_broken', 7, 24, 34); b.loot('ammo', 5.8, 8.6); b.loot('med', -14.6, 10.4); b.loot('cells', 16.6, 12.4); b.graves(12, 8, 34); b.pyre(12, 20); b.pyre(-6, 24);
    }
  });

  /* ---------- where a rope may be tied in the gallows tree ---------- */
  // (the undersides of its level limbs, as scripts/plain/build/trees.mjs worked them out; TELL=1 prints them again)
  const LIMBS = [[-5.53, 6.62, 1.82], [5.57, 6.71, .49], [-4.08, 6.89, 1.11], [.24, 7.67, 4.29], [-.43, 7.71, -5.95], [8.87, 8.21, .96], [-.15, 7.95, -3.28], [1.16, 7.23, 6.16], [-8.76, 8.5, 1.58], [.07, 9.14, -8.46], [.91, 8.83, 8.54], [2.89, 9.79, -2.22]];
  function ropes(x, z, yaw, s = 1) { const c = cos(yaw), n = sin(yaw); return LIMBS.map(p => [x + (p[0] * c + p[2] * n) * s, p[1] * s, z + (p[2] * c - p[0] * n) * s]); }
  // The dead hang from it on ropes of their own lengths, some low enough to brush the grass.
  function hang(b, x, z, yaw, s = 1) { for (const [px, py, pz] of ropes(x, z, yaw, s)) { const k = b.rand(1.2, 1.7); b.add('shroud_hung', px, pz, b.rand(0, 6), k, py - b.rand(0, .1)); } }

  /* ================================================================ the line of pylons */
  // It comes out of the rock in the north-west and goes into the rock in the east, and crosses the avenue about z -700.
  const LINE = (() => {
    const A = 22.5 * PI / 180, ux = cos(A), uz = sin(A), x0 = 48, z0 = -700; let best = null;
    // the footing of every pylon must miss the roads: slide the whole line until it does
    for (let k = 0; k < 50; k++) { const list = []; let worst = 1e9; for (let i = -60; i <= 70; i++) { const d = i * 100 + 20 + k * 1.2, x = x0 + ux * d, z = z0 + uz * d; if (P.crownDepth(x, z) < 26) continue; list.push({ x, z, i }); worst = min(worst, P.roadAt(x, z).d, ...PLACES.map(p => (hypot(p.x - x, p.z - z) - p.r) * .5)); } if (!best || worst > best.worst) best = { worst, list }; }
    return { ...best, yaw: atan2(ux, uz), ux, uz };
  })();
  P.PYLONS = Object.freeze(LINE.list.map(p => Object.freeze({ x: p.x, z: p.z })));
  P.fixed(f => {
    const { list, yaw, ux, uz } = LINE, bent = new Set(), cut = new Set(); let near = 0, d = 1e9; list.forEach((p, k) => { const q = hypot(p.x - 48, p.z + 700); if (q < d) { d = q; near = k; } });
    // which ones are bent, and which spans are down: always where one meets them, elsewhere by their numbers
    for (const k of [near + 2, near - 6]) bent.add(k); list.forEach((p, k) => { if (P.hash(p.i, 3, 611, 5) < .09 && abs(k - near) > 3) bent.add(k); if (P.hash(p.i, 4, 611, 5) < .14) cut.add(k); });
    list.forEach((p, k) => {
      f.add(bent.has(k) ? 'pylon_bent' : 'pylon', p.x, p.z, yaw + (P.hash(p.i, 1, 611, 5) - .5) * .06 + (bent.has(k) && P.hash(p.i, 2, 611, 5) < .5 ? PI : 0), 1, 0, 0, (P.hash(p.i, 5, 611, 5) - .5) * .03);
      if (k + 1 < list.length && !bent.has(k) && !bent.has(k + 1)) { if (cut.has(k)) f.add('wire', p.x + ux * 50, p.z + uz * 50, yaw, 1, -13, -.26); else f.add('wire', p.x + ux * 50, p.z + uz * 50, yaw); }
    });
    // the one beside the avenue has been put to use
    const p = list[near], c = cos(yaw), s = sin(yaw); const at = (x, z) => [p.x + x * c + z * s, p.z + z * c - x * s];
    // (a row of them from the beam, black against the sky, the rest from the girders under the waist)
    for (const [x, y, z, k] of [[-5.3, 28.5, 0, 1.7], [-4, 28.35, .4, 2.3], [-2.5, 28.35, -.4, 1.9], [-1.3, 28.35, .4, 1.6], [1.6, 28.35, -.4, 2.2], [2.9, 28.35, .4, 1.7], [4.3, 28.35, -.4, 2.5], [5.5, 28.5, 0, 1.6], [-2.3, 8.7, 2.3, 1.4], [.4, 8.7, 2.3, 1.25], [2.3, 8.7, -1.2, 1.35], [-2.3, 8.7, -.8, 1.25], [1.7, 12, 1.2, 1.3]])
      f.add('shroud_hung', ...at(x, z), P.hash(round(x * 10), round(y * 10), 3, 5) * 6, k, y);
  });
  Object.freeze(PLACES); Object.freeze(PADS); Object.freeze(PUMPS); Object.freeze(BEACONS);
  return P;
});
