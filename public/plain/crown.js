// The Hollow: the Crown, the edge of the plain of The Eclipse. Black basalt 64 to 112 m tall, shoulder to shoulder in a
// ring 37.7 km round, leaning on each other like broken teeth; hooded colossi among them, all facing in; one gate.
// Pure numbers, the same for every world: worked out once, and only when somebody asks.
//
//   HollowPlain.crown = {
//     stones:   [{ part, x, z, y, yaw, s, tx, tz, w, h }]   every great stone; w: half its width, h: its height (metres),
//                                                          for whoever paints the horizon beyond the drawn ones
//     carvings: [{ part, x, z, y, yaw, s, tx, tz }]         what is cut into some of them (a part of its own, seen near by)
//     mourners: [{ part, x, z, y, yaw, s, w, h }]           the colossi
//     feet:     [{ x, z, y, yaw, s }]                       the broken stone heaped before them
//     gate:     { x, z, yaw, doors: [{ x, z, yaw, hinge }], open(k, i) }
//   }
// The gate's leaves are not placed here: the game draws them (part 'gate_door', hinge at its x = 0) at doors[i].x, .z,
// turned by gate.open(k, i), k from 0 (shut) to 1 (wide open, lying back against the passage's walls).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { CROWN_LENGTH: ROUND, GATE, WALL, crownAt, roadAt, stream } = P;
  // Each kind of stone: half its width where it is broad, its height, and the outline of its foot seen from above
  // (part space, below a man's reach; measured from the built shapes), so that every face can be stood exactly at the
  // line where a survivor is stopped.
  const KINDS = {
    crown_a: { half: 17, h: 96, foot: [[-7.7, 11.4], [11.8, 10.6], [16.7, 7], [16.8, 1.2], [15.7, -6.5], [14.2, -9], [3.2, -12], [-17.2, -9.3], [-18.9, -8.2], [-20.2, 3.3], [-20.1, 5], [-18.7, 7.7], [-13.2, 10.9]] },
    crown_b: { half: 14.6, h: 78, foot: [[-4.5, 11.3], [13.7, 8.9], [14.6, 8.2], [16.9, -.1], [16.6, -2], [13.6, -7.7], [9, -10.7], [-10.1, -11.2], [-14.7, -7.9], [-15.8, 7.8], [-11, 10.8]] },
    crown_c: { half: 20.5, h: 112, foot: [[1.4, 14.4], [13.6, 13.4], [22.4, 9.4], [24.4, 1.7], [24.1, -5.6], [19.1, -11.9], [-6.4, -14.5], [-12.4, -13.8], [-24.2, -5.2], [-24.6, -3.5], [-19.9, 9.9], [-13.7, 13.7]] },
    crown_d: { half: 16, h: 62, foot: [[-1.1, 14.1], [13.1, 11.8], [15.4, 10.8], [17.2, -.5], [15.8, -7.8], [14, -9.9], [11, -11.4], [3.9, -13.3], [-14, -12.8], [-15.7, -11.9], [-17.8, -7.3], [-19.7, 5.5], [-16.8, 10.8], [-15.8, 11.7]] },
    colossus_mourner: { half: 20, h: 91, foot: [[1.5, 19.1], [12.6, 17.4], [21.9, 9.3], [22.8, -.9], [-22.2, 2.6], [-21.6, 7.1], [-16.8, 14.4], [-11.2, 17.7]] },
    colossus_mourner_b: { half: 20, h: 90, foot: [[1.6, 19.9], [14.9, 16.4], [20.7, 6.2], [21.2, 2.1], [-23.1, 2], [-22.8, 6.6], [-17.9, 14.9]] }
  };
  const SINK = 1.4;                                  // metres each stone stands in the ground, so a leaning one shows no gap under it

  function build() {
    const rnd = stream(0x43524f57), rand = (a, b) => a + rnd() * (b - a), chance = p => rnd() < p;
    const stones = [], carvings = [], mourners = [], feet = [];
    // A thing at `s` metres round the ring, turned `turn` from facing in, its foremost point `behind` metres beyond the
    // line that stops a survivor.
    const stand = (part, s, behind, size, turn) => {
      const p = crownAt(s), c = Math.cos(turn), n = Math.sin(turn); let reach = -1e9; for (const [x, z] of KINDS[part].foot) reach = Math.max(reach, z * c - x * n);
      const out = reach * size - WALL + behind; return { part, x: p.x - p.inX * out, z: p.z - p.inZ * out, yaw: Math.atan2(p.inX, p.inZ) + turn, s: size };
    };
    // carved: it carries what is cut into its kind.
    const stone = (part, s, behind, size, { turn = 0, tx = 0, tz = 0, carved = false } = {}) => {
      const k = KINDS[part], o = { ...stand(part, s, behind, size, turn), y: -SINK, tx, tz, w: k.half * size, h: k.h * size };
      stones.push(o); if (carved) carvings.push({ ...o, part: part.replace('crown_', 'crown_carving_') }); return o;
    };
    const mourner = (s, size, turn = 0) => { const part = mourners.length % 2 ? 'colossus_mourner_b' : 'colossus_mourner', k = KINDS[part]; mourners.push({ ...stand(part, s, .1, size, turn), y: -.6, w: k.half * size, h: k.h * size }); };
    const heap = (s, inside, size, turn = 0) => { const p = crownAt(s); feet.push({ x: p.x + p.inX * inside, z: p.z + p.inZ * inside, y: -.35 * size, yaw: Math.atan2(p.inX, p.inZ) + turn, s: size }); };

    /* ---------- the gate: its own stones, set by hand ---------- */
    for (const e of [-1, 1]) {
      // shoulders close against the towers, taller ones behind them
      stone(e < 0 ? 'crown_c' : 'crown_a', e * 34, 3.4, 1.04, { turn: e * -.12, tx: .035, tz: e * .05 });
      stone(e < 0 ? 'crown_b' : 'crown_d', e * 26, 15, 1.2, { turn: e * .3, tz: e * -.02 });
      // a mourner on either hand, turned a little toward the road; a stone behind each of its shoulders
      mourner(e * 74, 1, e * -.16);
      stone(e < 0 ? 'crown_d' : 'crown_b', e * 56, 7, 1.16, { turn: e * .2, tx: .03, tz: e * -.05 }); stone(e < 0 ? 'crown_b' : 'crown_d', e * 88, 12, 1.2, { turn: e * -.3 });
      stone(e < 0 ? 'crown_a' : 'crown_c', e * 108, .3, 1.02, { turn: e * .08, tx: .03, tz: e * -.03, carved: true });
      heap(e * 21.6, .6, .6, e * .5); heap(e * 50.5, .8, .8, 1.2); heap(e * 93, 1, .9, 2.8);
      // the cleft beyond the gate: rock on both hands until the haze takes the road
      ['crown_b', 'crown_d', 'crown_a', 'crown_c'].forEach((part, i) => { const p = { part, x: GATE.x + e * (18 + i * 2 + (e > 0 ? 2 : 0)), z: GATE.z - 34 - i * 27 - (e > 0 ? 8 : 0) }, k = KINDS[part]; stones.push({ ...p, y: -SINK, yaw: e * -Math.PI / 2 + rand(-.2, .2), s: 1, tx: .04, tz: rand(-.03, .03), w: k.half, h: k.h }); });
    }

    /* ---------- the ring ---------- */
    // Walked eastward from the gate and back to it. Kinds and heights go by clusters, so the horizon has a rhythm: a rank
    // of low ones, then a sudden tower. Each stone covers the one before by a fifth of its width or more.
    const start = 108 + 17, end = ROUND - 108 - 15;
    let edge = start, colossus = start + rand(260, 420), last = 'crown_c', before = '', lean = 1, left = 0, mood = 0, carved = start + 70, kind = {}, bare = 0;
    while (edge < end) {
      if (edge > colossus && end - edge > 340) {
        const size = rand(.9, 1.12), w = 19 * size; mourner(edge + w - 4, size);
        // a stone behind each shoulder: nothing shows between the colossus and its neighbours
        stone('crown_b', edge - 2, 9, 1.05, { turn: rand(-.3, .3) + (chance(.5) ? Math.PI : 0) }); stone('crown_d', edge + w * 2 - 7, 11, 1.2, { turn: rand(-.3, .3) + (chance(.5) ? Math.PI : 0) });
        heap(edge - 1, .8, rand(.7, .95), rand(-.5, .5)); if (chance(.5)) heap(edge + w * 2 - 6, .8, rand(.6, .9), rand(-.5, .5));
        edge += w * 2 - 7; colossus = edge + rand(330, 540); left = 0; continue;
      }
      if (left-- <= 0) { mood = Math.floor(rnd() * 4); left = Math.floor(rand(3, 9)); lean = chance(.5) ? 1 : -1; }
      const list = [['crown_d', 'crown_b', 'crown_d', 'crown_a'], ['crown_a', 'crown_c', 'crown_b', 'crown_a'], ['crown_b', 'crown_a', 'crown_d', 'crown_c'], ['crown_c', 'crown_a', 'crown_c', 'crown_d']][mood];
      let part = list[Math.floor(rnd() * 4)]; if (part === last && (part === before || chance(.6))) part = list[(list.indexOf(part) + 1) % 4]; before = last; last = part;
      const k = KINDS[part], size = Math.min(1.25, Math.max(.85, (mood === 1 || mood === 3 ? 1.1 : 1.03) + rand(-.16, .15))), w = k.half * size, s = edge + w * rand(.66, .8);
      // Most show the rough side they were split from. Those that face in are carved, or were dressed for it and left.
      let front = chance(.4), cut = false;
      if (s > carved && s - (kind[part] ?? -1e9) > 330) { front = cut = true; kind[part] = s; carved = s + rand(110, 230); }
      stone(part, s, rand(-.3, .4), size, { turn: (front ? rand(-.14, .14) : Math.PI + rand(-.22, .22)), tx: (front ? 1 : -1) * rand(-.005, .07), tz: (front ? 1 : -1) * lean * rand(-.02, .08), carved: cut });
      if (chance(.05)) stone(chance(.5) ? 'crown_a' : 'crown_b', s - w * .8, 14, rand(1, 1.2), { turn: rand(-.4, .4) + (chance(.5) ? Math.PI : 0), tz: rand(-.05, .05) });
      // Heaps lie before the joints, but never twice in the same way.
      bare++; if (chance(.76) || bare > 1) { heap(edge + rand(-3, 3), rand(.2, 1.6), rand(.55, 1.1), rand(-.7, .7)); bare = 0; }
      edge = s + w;
    }
    // What is carved is not buried, and where a track runs up to the rock it stays open: heaps keep off both.
    const clear = feet.filter(o => !carvings.some(c => Math.hypot(c.x - o.x, c.z - o.z) < 13 * c.s + 6 * o.s) && roadAt(o.x, o.z).d > 8.5 * o.s + 1.5);
    return { stones, carvings, mourners, feet: clear };
  }

  let made = null; const get = () => made || (made = build());
  const HOUSE = { x: GATE.x, z: GATE.z - .6 };       // the gatehouse's middle: its leaves then hang right behind the line that stops a survivor
  const doors = Object.freeze([{ x: GATE.x - 3.6, z: HOUSE.z + 2, yaw: 0, hinge: -1 }, { x: GATE.x + 3.6, z: HOUSE.z + 2, yaw: Math.PI, hinge: 1 }].map(Object.freeze));
  P.crown = Object.freeze({
    get stones() { return get().stones; }, get carvings() { return get().carvings; }, get mourners() { return get().mourners; }, get feet() { return get().feet; },
    gate: Object.freeze({
      ...HOUSE, yaw: 0, doors,
      // The yaw of leaf i when the gate is open by k (0..1): they swing away from the plain, heavily, and lie back at the end.
      open: (k, i) => { k = k < 0 ? 0 : k > 1 ? 1 : k; const e = k * k * (3 - 2 * k); return doors[i].yaw + (i ? -1 : 1) * e * 1.545; }
    })
  });
  P.fixed(f => {
    const c = get();
    for (const l of [c.stones, c.carvings]) for (const o of l) f.add(o.part, o.x, o.z, o.yaw, o.s, o.y, o.tx, o.tz);
    for (const o of c.mourners) f.add(o.part, o.x, o.z, o.yaw, o.s, o.y);
    for (const o of c.feet) f.add('crown_foot', o.x, o.z, o.yaw, o.s, o.y);
    f.add('gatehouse', HOUSE.x, HOUSE.z, 0, 1, 0);
  });
  return P;
});
