// The Hollow: where the three giants of Helion lie, and the ground, the lights and the finds about them. Their parts:
// parts-giants.js. Contract: docs/ECLIPSE_PLAIN.md, docs/HELION.md, P.landmark in public/plain/world.js.
//
//   Fallen Helios  (900, 640)     He looked at the sun, and it put him on his back: the feet are nearest to it, the head is the
//                                 first one comes to from the road in the south. In by the breach behind, out by the mouth.
//   The Whale      (-1250, 1500)  It lies along a street, its mouth toward the road in the east: the doorway of a chapel.
//   Leviathan      (-4755, 2700)  At the foot of the Standing Sea (which is at x -4834 there), coming out of it eastward.
//
// Everything about a giant is written in the giant's own metres, as its builder made it (its front to +z), and put in its
// place by body().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-giants.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, sqrt } = Math, TAU = PI * 2, CANDLE = 0, EMBER = [1, .36, .1];

  // A giant's own space: (x, z) as in its builder, laid down at (X, Z), turned by `yaw` and K times as large. (Candles and
  // lamps keep their own size and height.)
  function body(b, X, Z, yaw, K = 1) {
    const c = cos(yaw) * K, n = sin(yaw) * K, at = (x, z) => [X + x * c + z * n, Z - x * n + z * c];
    return {
      at,
      add: (name, x, z, turn = 0, s = 1, y = 0, tx = 0, tz = 0) => b.add(name, ...at(x, z), yaw + turn, s * K, y * K, tx, tz),
      // Candles in their own wax; with a size, one of their flames gives light.
      candles: (x, z, s = 1, size = 0, more = {}, y = 0) => { const [u, v] = at(x, z); b.add('giants_candles', u, v, x * 3 + z, s, y); if (size) b.lamp(u, y + .34 * s, v, CANDLE, size, more); },
      lamp: (x, y, z, color, size, more) => { const [u, v] = at(x, z); b.lamp(u, y, v, color, size, more); },
      loot: (kind, x, z) => b.loot(kind, ...at(x, z)), grave: (x, z) => b.grave(...at(x, z)),
      paint: (ch, x, z, ...more) => b.paint(ch, ...at(x, z), ...more), strip: (ch, x0, z0, x1, z1, ...more) => b.strip(ch, ...at(x0, z0), ...at(x1, z1), ...more)
    };
  }
  // Which ground is taken, so that nothing strewn stands in a way or in something else.
  function ground(b) {
    const taken = [], keep = (x, z, r) => { taken.push([x, z, r]); };
    const free = (x, z, r) => P.roadAt(b.x0 + x, b.z0 + z).d > r + 1 && !taken.some(t => hypot(t[0] - x, t[1] - z) < t[2] + r);
    const way = (pts, half, ch, v = .85) => pts.slice(1).forEach((q, i) => {
      const p = pts[i], n = Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / half);
      if (ch) b.strip(ch, ...p, ...q, half, v, .6);
      for (let k = 0; k <= n; k++) keep(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n, half + .8);
    });
    // n times something in the ring r0..r1 round (x, z), where it is free: make(x, z) puts it down.
    const strew = (n, x, z, r0, r1, r, make) => { for (let i = 0, k = 0; k < n && i < n * 6; i++) { const a = b.rand(0, TAU), q = sqrt(b.rand(r0 * r0, r1 * r1)), u = x + sin(a) * q, v = z + cos(a) * q; if (free(u, v, r)) { make(u, v); keep(u, v, r); k++; } } };
    return { keep, free, way, strew };
  }
  const has = name => P.PARTS.has(name), first = (...names) => names.find(has);
  const KNEEL = ['kneel_a', 'kneel_b', 'kneel_c', 'kneel_d', 'kneel_e', 'kneel_g', 'kneel_h'];

  /* ================================================================ Fallen Helios */
  P.landmark({
    id: 'helios', name: 'Fallen Helios', x: 900, z: 640, r: 70,
    build(b) {
      const g = ground(b);
      b.paint('salt', 0, 0, 72, .8, .5); b.paint('sand', 6, 30, 44, .5, .6); b.paint('paved', -3, -42, 15, 1, .25);
      // where he struck: the ground is dark about the pieces that went deepest
      for (const [x, z, r, v] of [[0, 27, 9, .55], [-3, 3, 12, .5], [23, 6, 6, .6], [-7, -18, 9, .45], [-23, 14, 8, .4]]) b.paint('mud', x, z, r, v, .7);
      // from the road to his nape, through his head, along his breast and between his legs to the plinth
      g.way([[14, 145], [6, 92], [0, 60], [-.5, 35]], 2.4, 'track'); g.way([[-.5, 35], [-.5, 31], [.6, 18], [-2, 12], [-3, -6], [1, -15], [2, -28]], 1.7, 'track', .5);

      // the head, on its neck again, turned to the sun; the mouth is the door toward his own feet
      const head = body(b, 0, 27, PI + .06); head.add('helios_head', 0, 0); head.add('helios_skull', 0, 0); g.keep(0, 27, 7);
      head.candles(-1.2, -1.12, .9, 1.4, { reach: 9, power: 1.2, id: 'helios_head' }, 2.4);      // on what is left of the pillar
      head.candles(1.05, -2.1, 1.1, .7, { reach: 5, group: 'helios' }); head.candles(-1.62, -.1, .8);
      head.loot('cells', -1.15, -2.0); head.loot('ammo', 1.35, -.6);

      // the breast, the arms and what is left of the legs
      const chest = body(b, -3, 3, PI + .1); chest.add('helios_chest', 0, 0); g.keep(-3, 3, 9.5);
      chest.candles(3.6, 1.6, 1.2, 1, { reach: 8, power: 1.1, group: 'helios' }); chest.candles(3.2, 2.5, .8); chest.candles(-3.7, -2, 1); chest.loot('med', 3.7, .2);
      b.add('helios_hand', 23, 6, -2.45); g.keep(23, 6, 5);
      b.add('helios_shin', -8.5, -19, PI / 2 + .34); g.keep(-11, -12, 4); g.keep(-8.5, -19, 4); g.keep(-6, -26, 4);
      b.add('helios_shin', 14, -19, PI / 2 - .5, .92, -.7, .05); g.keep(10.5, -25, 4); g.keep(14, -19, 4); g.keep(17.5, -13, 4);
      b.add('helios_shin', -24, 15, .5, .62, -.35, 0, -.06); g.keep(-24, 15, 5);      // a forearm; its hand went into the salt
      b.add('helios_foot', -3, -42, .05); g.keep(-3, -42, 11.5);

      // rays of the crown, stuck where they came down, and plates of his skin
      for (const [x, z, yaw, s, tx, tz] of [[-9.5, 33, .4, 1.25, .1, .2], [9, 37.5, 2.3, 1, -.1, .1], [13, 22, 4, .8, .3, 0], [-15, 44, 5.1, 1.5, .1, -.2]]) { b.add('helios_ray', x, z, yaw, s, -.3 * s, tx, tz); g.keep(x, z, 1.6 * s); }
      for (const [x, z, yaw, s] of [[8, 16.5, .3, 1.2], [-13, 2, 2, 1.4], [12, 3, 1.1, 1], [-4, -30.5, 3, 1.1], [28, 16, 4.4, 1.3], [-17, 26, 5.2, 1], [18, 33, 2.6, .9], [-20, -34, 1.2, 1.2]]) { b.add('helios_plates', x, z, yaw, s); g.keep(x, z, 2.3 * s); }
      if (has('salt_boulder')) g.strew(9, 0, 0, 24, 66, 1.4, (x, z) => b.add('salt_boulder', x, z, b.rand(0, TAU), b.rand(.7, 1.3), -.1));

      // Those who still pray to him kneel behind his head, in rows, the lane between them kept open.
      if (has('kneel_a')) for (let r = 0; r < 4; r++) for (const f of [-1, 1]) for (let i = 0; i < 4 - (r >> 1); i++) {
        if (b.chance(.16)) continue; const x = f * (4.6 + i * 1.75 + r * .3) + b.rand(-.2, .2), z = 43.5 + r * 2.7 + b.rand(-.25, .25);
        if (g.free(x, z, .45)) b.add(b.pick(KNEEL.filter(has)), x, z, PI + b.rand(-.14, .14), b.rand(.94, 1.06));
      }
      g.keep(0, 48, 13); g.strew(10, 0, 0, 20, 64, 1.1, (x, z) => b.grave(x, z));
    }
  });

  /* ================================================================ the Whale */
  P.landmark({
    id: 'whale', name: 'The Whale', x: -1250, z: 1500, r: 45,
    build(b) {
      const g = ground(b), W = body(b, 0, 0, PI / 2);          // its head to the east (+z of its own), its open flank to the north
      // the street it fell into, from the road in the east on and out in the west; and the mess it made of it
      b.strip('paved', 120, 0, -62, 0, 5.4, 1, .15); b.strip('track', 136, -2, 40, 0, 2.3, .8, .6);
      b.paint('salt', 0, 0, 40, .55, .6); b.paint('mud', 1, 0, 13, .8, .5); b.paint('sand', -8, 6, 16, .5, .6); b.paint('ash', 13, -11, 7, .5, .6);
      g.way([[62, 0], [20, 0], [-4, 0]], 3.2); g.keep(0, 0, 9); g.keep(12, 0, 7); g.keep(-12, 1.6, 9);

      W.add('whale_ribs', 0, 1.4); W.add('whale_skin', 0, 1.9); W.add('whale_head', 0, 11.6); W.add('whale_tail', -1.6, -10.2);
      W.add('whale_shrine', -.2, -3); W.lamp(-.2, 1.5, -3, CANDLE, 1.7, { reach: 12, power: 1.3, id: 'whale_shrine' });
      // candles on both sides of the nave, fewer toward the mouth; the last on its tongue
      for (const [x, z, s, light] of [[-1.7, -.4, 1.1], [1.5, -.9, 1, .8], [-2, 1.7, .9, .8], [1.9, 2.1, 1.1], [-1.9, 4.4, 1, .7], [1.75, 6, .8], [-1.3, 7.9, .9, .6]]) W.candles(x, z, s, light, { reach: 6, group: 'whale' });
      W.loot('cells', 1.35, -3.3); W.loot('med', -1.75, -1.7); W.loot('ammo', 1.2, 9.4);

      // the houses under it and beside it: their corners still stand up out of the heap; the open flank in the north stays in sight
      for (const [n, x, z, yaw, s, y] of [['whale_wall', 11.4, -7.4, .22, 1.15, -.1], ['whale_wall', -9.6, -5.6, -.2, 1, 0], ['whale_wall', 3, 6.4, 3.3, 1.2, -.1], ['whale_wall', -12.5, 7.4, 2.8, 1.1, 0], ['whale_wall', 18, 7.4, 3.2, 1, -.2],
        ['whale_rubble', 5.6, -6.4, .3, 1.2, -.05], ['whale_rubble', -3.6, -6.4, 1.8, 1, 0], ['whale_rubble', 9.6, 6.6, 2.6, 1.4, -.05], ['whale_rubble', 15.8, -9, 4, 1.2, 0], ['whale_rubble', -4.4, 6.8, .9, 1.35, 0], ['whale_rubble', -17, -4.6, 5.2, 1.2, 0], ['whale_rubble', -11, -8.2, 3.8, 1, 0]]) { b.add(n, x, z, yaw, s, y); g.keep(x, z, 2.6 * s); }
      // what is left of the street at both ends (8 m houses, their fronts to the paving); without the city's parts, my corners
      const ruin = first('house_ruin', 'whale_wall'), heap = first('house_rubble', 'whale_rubble');
      for (const [n, x, z, yaw] of [[first('house_h', ruin), 27, -11.4, 0], [ruin, 28, 11.6, PI], [first('house_c', ruin), 37, 13.4, PI], [ruin, 36.4, -11.6, 0], [heap, 17.6, -12.4, .1], [heap, 19, 13.4, 3], [ruin, -27, -11.4, .04], [heap, -36, -11, 1.6], [first('house_j', ruin), -29, 12.4, PI], [heap, -19.6, 13.4, .2], [ruin, -38, 12, PI]]) { b.add(n, x, z, yaw); g.keep(x, z, 6); }
      if (has('amphora_broken')) g.strew(10, 4, 0, 9, 30, .8, (x, z) => b.add(b.pick(['amphora_broken', 'amphora']), x, z, b.rand(0, TAU), b.rand(.85, 1.1)));
      g.strew(9, 0, 0, 12, 43, 1.1, (x, z) => b.grave(x, z));
    }
  });

  /* ================================================================ Leviathan */
  // The foot of the sea is 79 m west of the middle: two thirds of the ground here are kept empty before it, to stand and look.
  const FOOT = -79;
  P.landmark({
    id: 'leviathan', name: 'Leviathan', x: -4755, z: 2700, r: 90,
    build(b) {
      const g = ground(b), L = body(b, FOOT - 4, 0, PI / 2, 1.5);      // out of the wave to the east; its own +x is north, toward the sun
      b.paint('sand', -20, 0, 84, .7, .4); b.paint('salt', 10, 0, 70, .55, .7); b.paint('wet', FOOT + 6, 0, 52, 1, .5); b.paint('mud', FOOT + 34, 0, 36, .75, .6);
      for (const z of [-66, 66]) b.paint('wet', FOOT + 2, z, 24, 1, .5);
      // the furrows of the fingers: it has slid forward and held on
      for (const [x, z, yaw, len] of [[-18.7, 7.8, .14, .5], [18.6, 25.2, -.3, 1.3]]) for (const q of [-.62, -.32, -.04, .26, .58]) L.strip('mud', x + sin(yaw + q) * 12, z + cos(yaw + q) * 12, x + sin(yaw + q * .4) * -10 * len, z - 13 * len, 1.4, 1, .7);
      // from the road, six hundred metres off, straight at the open mouth, and through it
      g.way([[596, -14], [330, 4], [140, -5], [60, 0], [-6, 0]], 2.6, 'track'); g.way([[-6, 0], [-60, 0]], 4.6); b.strip('track', -6, 0, -58, 0, 2.6, .5, .7);

      L.add('leviathan_neck', 0, -8.5); L.add('leviathan_head', 0, 32); L.add('leviathan_jaw', 0, 30); L.add('leviathan_arm', -18.5, -9); L.add('leviathan_reach', 18.5, -.5);
      // where it broke the skin of the sea, twenty to fifty metres up, the water it tore out still stands round it
      L.add('leviathan_crown', 0, -22, 0, 1.06, 22.9, -.1); L.add('leviathan_crown', -14.7, -24.2, 0, .6, 21.9, -.12, .4); L.add('leviathan_crown', 13.6, -21.4, 0, .6, 22.1, -.12, 2.2);
      for (const [x, z, r] of [[-7, 34, 8], [7, 34, 8], [-18.7, 12, 14], [17.5, 30, 15]]) g.keep(...L.at(x, z), r);
      // and the spray it struck out of the sea on the ground
      for (const [x, z, yaw, s] of [[-8, 5, .2, 1.4], [8, 6.5, -.3, 1.7], [-27, 6, -.6, 1.5], [28, 7, .5, 1.7], [-26, 14, -.7, .8], [29, 24, .8, .9], [-36, 5, -.2, .9], [39, 5.5, .3, 1.1], [8.4, 39.5, .4, .5], [-11, 21, -.9, .6]]) { L.add('leviathan_spray', x, z, yaw, s, -.05); g.keep(...L.at(x, z), 3.4 * s); }

      // They came to look, and did not turn away again: the only ones in this land who kneel and do not face the sun.
      if (has('kneel_a')) g.strew(16, 14, 0, 5, 19, 1, (x, z) => b.add(b.pick(KNEEL.filter(has)), x, z, Math.atan2(FOOT + 60 - x, -z) + b.rand(-.1, .1), b.rand(.94, 1.06)));
      for (const [x, z] of [[-3.4, 41], [3.7, 38.6], [-3.7, 31.5], [3.6, 28], [-3.5, 21]]) L.candles(x, z, 1.4, 1, { reach: 8, group: 'leviathan' });
      L.lamp(0, 11, 22, [.45, .72, 1], .05, { reach: 24, power: 18, id: 'leviathan_throat' });      // what light the sea lets through its cheeks; no flame to be seen
      L.loot('cells', -3.1, 23); L.loot('ammo', 3.2, 33.2); L.loot('med', -18.4, 23);
      for (const [n, x, z, yaw, s, y, tx] of [['wreck_ribs', 34, -44, .7, 1, 0, 0], ['boat_broken', 8, 26, 1.1, 1, 0, 0], ['boat_upturned', 24, -24, 2.3, 1, 0, 0], ['boat_broken', -30, 62, .3, 1.1, 0, .1]]) if (has(n) && g.free(x, z, 4)) { b.add(n, x, z, yaw, s, y, tx); g.keep(x, z, 5); }
      if (has('salt_boulder')) g.strew(12, 10, 0, 20, 74, 1.4, (x, z) => { if (x > FOOT + 14) b.add('salt_boulder', x, z, b.rand(0, TAU), b.rand(.6, 1.2), -.1); });
      g.strew(12, 6, 0, 18, 74, 1.1, (x, z) => { if (x > FOOT + 20) b.grave(x, z); });
    }
  });
  return P;
});
