// The Hollow: the Climb, where the country of The Hollow Heart ends: a cliff 115 to 130 m high all round it, made of the
// petrified dead who climbed over one another toward a light that was not there. Life-size at the foot, giants at the top,
// their hands against the vault. And the Stair at (0, -700), the cleft in it, the one way out.
//
// Its line is where P.edge is 0 (map.js); a survivor is stopped two metres inside it. Worked out once, when first asked:
//   P.climb = { length, at(s) -> { x, z, inX, inZ }     its line, s metres eastward from the Stair, and the way in there
//               slabs, feet, loose: [{ part, x, z, y, yaw, s }], shrines: [{ x, z, y, reach }] }   (shrines: the lamps along it)
//   P.stairHeight(x, z)   metres the ground stands above 0 in the cleft (0 everywhere else): the story lifts whoever walks there
//   P.CRACK               { x, y, z, w, h }: the split at the head of the stair: the middle of its foot, its width and height; it
//                         faces south. Dark rock stands 4 m behind it: whoever makes the day puts it at z.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { STAIR, edge } = P;
  const SLABS = { a: [52, 125, 33], b: [60, 118, 43], c: [55, 126, 28], d: [53, 125, 34], e: [57, 122, 43], f: [55, 126, 29], g: [57, 126, 29], h: [53, 126, 45], i: [56, 121, 34], j: [59, 122, 36] };
  const FEET = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (const k in SLABS) P.part('climb_slab_' + k, { size: SLABS[k], macro: true, far: 2800, shadow: false });
  for (const k of FEET) P.part('climb_foot_' + k, { size: [12.5, 7.7, 3.9], far: 220, shadow: false });
  P.part('climb_gate', { size: [55, 134, 22], macro: true, far: 2800, shadow: false });
  P.part('climb_cleft', { size: [50, 95, 9.6], macro: true, far: 1400, shadow: false });
  P.part('climb_crack', { size: [13, 84, 7.4], macro: true, far: 1400, shadow: false });
  P.part('climb_stair', { size: [11.5, 16.6, 51], far: 260, shadow: false });
  P.part('climb_fallen_a', { size: [.95, .5, 2.3], solid: { hx: .24, hz: .8, h: .4 }, far: 80 });
  P.part('climb_fallen_b', { size: [2.7, .75, 2.4], solid: { hx: .7, hz: .8, h: .5 }, far: 90 });
  P.part('climb_hand_a', { size: [1.8, 4, 2.8], solid: { r: .7, h: 3.6 }, far: 160 });
  P.part('climb_hand_b', { size: [1.5, 2.7, 4.8], solid: { z: -.2, hx: .65, hz: 2.2, h: 1.6 }, far: 150 });
  P.part('climb_head', { size: [2.8, 3.3, 3.2], solid: { r: 1.35, h: 3.2 }, far: 170 });

  /* ---------------------------------------------------------------- the stair */
  // Forty metres of steps, 14 m up, then a landing; rounded at both ends so that nobody jolts. (scripts/abyss/build/climb.mjs
  // builds them to the same measures.)
  const RISE = 14, FOOT = STAIR.z - 2, HEAD = STAIR.z - 42, ROUND = .05;
  function stairHeight(x, z) {
    if (z >= FOOT || Math.abs(x - STAIR.x) > 6 || z < STAIR.z - 60) return 0;
    const t = Math.min(1, (FOOT - z) / (FOOT - HEAD)), r = ROUND, k = 2 * r * (1 - r);
    return RISE * (t < r ? t * t / k : t > 1 - r ? 1 - (1 - t) * (1 - t) / k : (t - r / 2) / (1 - r));
  }
  const CRACK = Object.freeze({ x: STAIR.x, y: RISE, z: STAIR.z - 48.6, w: 3.2, h: 44 });

  /* ---------------------------------------------------------------- the line */
  const STEP = 8;
  function walk() {
    const X = [], Z = [], U = [], V = []; let x = STAIR.x, z = STAIR.z;
    for (let k = 0; k < 20000; k++) {
      const d = edge(x, z), gx = edge(x + .5, z) - d, gz = edge(x, z + .5) - d, l = Math.sqrt(gx * gx + gz * gz), u = gx / l, v = gz / l;
      x -= u * d; z -= v * d; if (k > 100 && Math.abs(x - STAIR.x) < STEP * .6 && z < 0) break;
      X.push(x); Z.push(z); U.push(u); V.push(v); x += v * STEP; z -= u * STEP;
    }
    const n = X.length, mix = (A, i, j, k) => A[i] + (A[j] - A[i]) * k;
    return { length: n * STEP, at(s) { const f = ((s / STEP) % n + n) % n, i = Math.floor(f), j = (i + 1) % n, u = mix(U, i, j, f - i), v = mix(V, i, j, f - i), l = Math.sqrt(u * u + v * v); return { x: mix(X, i, j, f - i), z: mix(Z, i, j, f - i), inX: u / l, inZ: v / l }; } };
  }
  let round = null; const rim = () => round || (round = walk());
  // (so that the map can draw it: plain/chart.js)
  Object.defineProperties(P.EDGE, { length: { get: () => rim().length }, at: { value: s => rim().at(s) } });
  // The lights people left there: a part of ours, what wax stands on and round it, and where the light is; all in its own space.
  const LIGHTS = {
    palm: { part: 'climb_hand_b', inside: 7.7, turn: .9, reach: 9.5, lamp: [.4, 1.3, .1], wax: [['candles_few', .45, .58, -.35], ['candles_few', .4, .7, .2], ['candles_many', -1.2, 0, -.7], ['candles_few', -1, 0, .5]] },
    mouth: { part: 'climb_head', inside: 6.4, turn: .35, reach: 10, lamp: [0, .95, 1.6], wax: [['candles_few', 0, .34, .74], ['candles_many', -1.1, 0, 1.8], ['candles_few', .9, 0, 1.7], ['candles_few', .2, 0, 2.1]] },
    wrist: { part: 'climb_hand_a', inside: 5.9, turn: 1.5, reach: 9, lamp: [0, .8, 1.1], wax: [['candles_many', .2, 0, 1.2], ['candles_few', -.9, 0, .7], ['candles_few', 1, 0, .2]] },
    feet: { inside: 2.65, turn: .1, reach: 9, lamp: [0, .8, .3], wax: [['candle_bank', 0, 0, 0], ['candles_many', 2, 0, .5], ['candles_few', -2.1, 0, .4], ['candles_few', 1.1, 0, 1.3]] }
  };
  function lay() {
    const { length, at } = rim(), rnd = P.stream(0x434c494d), rand = (a, b) => a + rnd() * (b - a), slabs = [], feet = [], loose = [], shrines = [];
    // A thing at `s` metres along, `inside` metres in from the line, turned `turn` from facing in.
    const stand = (list, part, s, inside, turn, size, y = 0) => { const p = at(s), o = { part, x: p.x + p.inX * inside, z: p.z + p.inZ * inside, y, yaw: Math.atan2(p.inX, p.inZ) + turn, s: size }; list.push(o); return o; };
    // None of them comes back before `apart` others have been.
    const deck = (names, apart) => { const last = []; return () => { let n; do n = names[Math.floor(rnd() * names.length)]; while (last.includes(n)); last.push(n); if (last.length > apart) last.shift(); return n; }; };
    const slab = deck(Object.keys(SLABS), 4), foot = deck(FEET, 2);
    // The great slabs, shoulder to shoulder, each a fifth of its width behind or before the next; the skyline rises and sinks.
    const row = (first, put) => { for (let s = first; s < length - first; s += put(s)); put(length - first); };      // from one side of the cleft round to the other
    row(37, s => {
      // (never an even hedge: long rises to where the vault meets them, and saddles through which the haze behind them shows)
      const size = Math.min(1.3, Math.max(.72, 1 + (P.noise(s / 340, 0, 811) - .5) * 1.1 + (P.noise(s / 90, 3, 811) - .5) * .35 + rand(-.05, .05)));
      stand(slabs, 'climb_slab_' + slab(), s, rand(-2.2, -.6), rand(-.07, .07), size, -rand(0, 6) * size); return 48 * size * rand(.76, .84);
    });
    // Its foot, as large as life.
    row(13.6, s => { const size = rand(.94, 1.1); stand(feet, 'climb_foot_' + foot(), s, rand(-.12, .06), rand(-.05, .05), size, -rand(.02, .2)); return 12.4 * size * rand(.8, .87); });
    // What fell lies before it, off the roads, with room to go round behind it (a car needs 2.6 m). And every hundred paces
    // or so somebody has left a light: in a giant's open hand, in the mouth of one who sank to the chin, round a hand that
    // came up through the ground, or only before their feet.
    const open = (p, r) => !P.ROADS.some(w => Math.abs((w.axis === 'z' ? p.x : p.z) - w.at) < 200 && P.toRoad(w, p.x, p.z) <= r) && Math.hypot(p.x - STAIR.x, p.z - STAIR.z) > 15 + r;
    const kind = deck(Object.keys(LIGHTS), 1), lit = [];
    for (let s = 25, k = 0; s < length - 20; k++) {
      const name = k < 1 ? 'palm' : kind(), L = LIGHTS[name], p = at(s), x = p.x + p.inX * L.inside, z = p.z + p.inZ * L.inside; if (open({ x, z }, 5)) {
        const yaw = Math.atan2(p.inX, p.inZ) + rand(-L.turn, L.turn), size = rand(.92, 1.12), c = Math.cos(yaw), n = Math.sin(yaw), on = ([a, y, b]) => [x + (a * c + b * n) * size, z + (b * c - a * n) * size, y * size];
        if (L.part) loose.push({ part: L.part, x, z, y: -.03, yaw, s: size });
        for (const [part, ...q] of L.wax) { const [a, b, y] = on(q); loose.push({ part, x: a, z: b, y, yaw: rand(-3.14, 3.14), s: rand(.85, 1.1) }); }
        const [a, b, y] = on(L.lamp); shrines.push({ x: a, z: b, y, reach: L.reach }); lit.push(s);
      }
      s += rand(95, 190);
    }
    for (let s = 22, k = 0; s < length - 22; s += rand(9, 34)) {
      while (k < lit.length && lit[k] < s - 7) k++; if (k < lit.length && lit[k] < s + 7) continue;
      const inside = rand(6, 10), p = at(s); if (open({ x: p.x + p.inX * inside, z: p.z + p.inZ * inside }, 2)) stand(loose, rnd() < .62 ? 'climb_fallen_a' : 'climb_fallen_b', s, inside, rand(-3.14, 3.14), rand(.94, 1.08), -.02);
    }
    return Object.freeze({ length, at, slabs, feet, loose, shrines });
  }
  let made = null; const get = () => made || (made = lay());

  P.fixed(f => { const c = get(); for (const l of [c.slabs, c.feet, c.loose]) for (const o of l) f.add(o.part, o.x, o.z, o.yaw, o.s, o.y); });
  P.landmark({
    id: 'stair', name: 'The Stair', x: STAIR.x, z: STAIR.z, r: 14,
    build(b) {
      b.add('climb_gate', 0, 0); b.add('climb_stair', 0, 0); b.add('climb_crack', 0, -48.6);
      for (const e of [-1, 1]) b.add('climb_cleft', e * 5.2, -27.2, -e * Math.PI / 2);
      for (const l of get().shrines) b.lamp(l.x - STAIR.x, l.y, l.z - STAIR.z, 0, 1, { reach: l.reach, power: 1 });
      // the cold breath: it comes from above and from the end of it, never enough to see by, always enough to see that there is a way
      b.lamp(0, 7, -9, [.35, .95, .85], .1, { reach: 15, power: .42, id: 'stair_cold' }); b.lamp(0, 14, -26, [.35, .95, .85], .1, { reach: 16, power: .42, id: 'stair_cold' }); b.lamp(0, 21, -43, [.35, .95, .85], .1, { reach: 17, power: .7, id: 'stair_cold' });
    }
  });
  Object.defineProperty(P, 'climb', { get });
  return Object.assign(P, { stairHeight, CRACK });
});
