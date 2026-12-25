// The Hollow: the core of Helion, every place of the story from the Pilgrims' Stair to the Sun Gate. This file: what the
// story asks for by name, the tools the core is put together with, the Stair, the Avenue of Kings and the streets. The three
// mirrors and the Hall of Hours are in core-mirrors.js, the Sun Altar and the Sun Gate in core-altar.js. Contract:
// docs/HELION.md, "How the story reaches the stones"; P.landmark in public/plain/world.js.
//
//   P.STATUES   [{ x, z, yaw, y }]            the plinths of the Avenue of Kings: where its stone kings sit, looking across it
//   P.SLABS     [{ id, x, z, yaw, wide, way }]  the stones that rise and sink in streets and lanes. way: which way it shuts
//                                             (P.WAYS: the ways of the core as pairs of places; the lanes beside a square are not among them)
//   P.PADS      [{ x, z, yaw }]               free ground where a pickup stands (yaw as cars have it: 0 looks north)
//   P.SUPPLIES  { ammo: [[x, z]], lasers: [[x, z]] }
//   P.stairHeight(x, z)                       metres underfoot on the stair behind the Sun Gate, 0 elsewhere
//
// The sun stands in the north, so all that kneels has yaw PI, and everything is composed for one who comes from the south.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lamps.js'), require('./aqueducts.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { sin, cos, PI, hypot, atan2, sqrt, abs, max, min, floor, ceil } = Math, TAU = PI * 2;
  const freeze = list => Object.freeze(list.map(Object.freeze));

  /* ================================================================ what the story asks for */
  // The stone kings: every 16 m on both hands, from the Stair to the Wheel. (Two of them sit at the crossing's corners.)
  const OUT = 9.4;                                   // metres from the avenue's middle to a plinth's
  P.STATUES = freeze(Array.from({ length: 38 }, (_, i) => ({ x: i & 1 ? OUT : -OUT, z: 400 - (i >> 1) * 16, yaw: i & 1 ? -PI / 2 : PI / 2, y: 1.1 })));

  // The ways of the core, and the stones that may shut them. A street's stone stands between two piers and closes it for
  // cars; the 4 m ones close a lane beside a square.
  P.WAYS = Object.freeze({
    'market-west': ['bell', 'avenue'], 'market-east': ['chapel', 'avenue'], west: ['bell', 'observatory'], east: ['chapel', 'hours'],
    'north-west': ['observatory', 'gate'], 'north-east': ['hours', 'gate'], 'west-south': ['bell', 'stair'], 'east-south': ['chapel', 'stair']
  });
  const NS = 0, EW = PI / 2;                         // NS: across a street that runs north and south
  P.SLABS = freeze([
    ['market-west', -124, 168, EW, 6], ['market-east', 124, 168, EW, 6], ['west', -232, 20, NS, 6], ['east', 240, 20, NS, 6],
    ['north-west', -124, -192, EW, 6], ['north-east', 124, -192, EW, 6], ['west-south', -232, 306, NS, 6], ['east-south', 240, 306, NS, 6],
    ['bell-lane', -213, 143, NS, 4], ['bell-lane', -257, 153, EW, 4], ['bell-lane', -207, 183, EW, 4]
  ].map(([way, x, z, yaw, wide], i) => ({ id: 'slab-' + i, x, z, yaw, wide, way })));

  // Behind the gate the stair goes up through the parted sea, two steps in five, straight at the sun.
  const FOOT = -444.5, HEAD = -624.5, RISE = .4;
  P.STAIR = Object.freeze({ foot: FOOT, head: HEAD, rise: RISE, half: 4.4 });
  P.stairHeight = (x, z) => abs(x) > 5.6 || z >= FOOT ? 0 : (FOOT - max(z, HEAD)) * RISE;

  // Pickups: two at the stair's foot, then where one comes to on foot out there.
  const arena = P.ARENA.pads[0];
  P.PADS = freeze([
    { x: 15.6, z: 428.8, yaw: .86 }, { x: -16.8, z: 429.4, yaw: -.88 }, { x: arena.x, z: arena.z, yaw: arena.yaw },
    { x: 1659, z: 888, yaw: 0 }, { x: 2709, z: 2227, yaw: .1 }, { x: 23.5, z: 1000, yaw: -.12 }
  ]);
  // What lies ready: along the run, and at each mirror more than one can carry at once.
  P.SUPPLIES = Object.freeze({
    ammo: freeze([[-6.4, 421.5], [8.2, 336], [-8.2, 256], [12.6, 183], [-12.6, 155], [-251.2, 172.4], [-223, 187], [-215, 154], [-300, 170.6], [233, 151], [226, 182], [264, 166], [330, 170.6], [-245, -181], [-222, -207], [-233, -110], [214, -186], [266, -186], [-21, 34], [22, -33], [8.4, -250], [-7.6, -392]]),
    lasers: freeze([[6.4, 414.6], [-8.3, 200], [-242.4, 154.6], [251, 156.4], [-219, -166], [239, -214.6], [36, 24], [7.6, -392]])
  });

  /* ================================================================ the tools */
  // A landmark's tools and a few more. keep(x, z, r): this ground is spoken for; free(x, z, r): it is not. strew: things
  // where the ground is free. crowd: the kneeling, in rows. tuft: a handful of small things round a place.
  const KNEEL = ['kneel_a', 'kneel_e', 'kneel_a', 'kneel_e', 'kneel_d', 'kneel_c'];
  function site(b) {
    const taken = [], keep = (x, z, r) => { taken.push([x, z, r]); };
    const free = (x, z, r) => !taken.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2);
    const lane = (pts, half) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, c] = [pts[i], pts[i + 1]], n = ceil(hypot(c[0] - a[0], c[1] - a[1]) / half); for (let k = 0; k <= n; k++) keep(a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n, half); } };
    // Puts a part down and keeps its ground.
    const set = (part, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) => { b.add(part, x, z, yaw, s, y, tx, tz); keep(x, z, P.PARTS.get(part).keep * s); };
    // names: a part or several; at: () => [x, z]; how: { s: [lo, hi], yaw: fn or number, sink, tilt, r: the room each wants }
    const strew = (names, n, at, { s = [.82, 1.2], yaw, sink = .06, tilt = .07, r } = {}) => {
      let done = 0; for (let i = 0; i < n * 7 && done < n; i++) {
        const [x, z] = at(), name = typeof names === 'string' ? names : b.pick(names), k = b.rand(s[0], s[1]), room = (r ?? P.PARTS.get(name).keep) * k; if (!free(x, z, room)) continue;
        b.add(name, x, z, yaw === undefined ? b.rand(0, TAU) : typeof yaw === 'function' ? yaw(x, z) : yaw + b.rand(-.2, .2), k, -b.rand(0, sink), b.rand(-tilt, tilt), b.rand(-tilt, tilt)); keep(x, z, room); done++;
      } return done;
    };
    const box = (x0, x1, z0, z1) => () => [b.rand(x0, x1), b.rand(z0, z1)], ring = (r0, r1, a0 = 0, a1 = TAU, cx = 0, cz = 0) => () => { const a = b.rand(a0, a1), q = sqrt(b.rand(r0 * r0, r1 * r1)); return [cx + sin(a) * q, cz + cos(a) * q]; };
    // Rows of the kneeling over a field, 1.7 m from one to the next and 2.4 from row to row; full: how many still kneel there
    // (a number or (x, z) => one). Whoever has no room is not there.
    const crowd = (x0, x1, z0, z1, { full = .9, yaw = PI, row = 2.4, step = 1.7, inside = () => true } = {}) => {
      let n = 0; for (let z = z0; z <= z1; z += row) { const off = b.rand(0, step); for (let x = x0 + off; x <= x1; x += step) {
        const px = x + b.rand(-.22, .22), pz = z + b.rand(-.26, .26); if (!inside(px, pz) || b.rnd() > (typeof full === 'function' ? full(px, pz) : full) || !free(px, pz, .5)) continue;
        b.add(b.pick(KNEEL), px, pz, (typeof yaw === 'function' ? yaw(px, pz) : yaw) + b.rand(-.17, .17), b.rand(.9, 1.1), -b.rand(0, .07), b.rand(-.03, .03), b.rand(-.05, .05)); keep(px, pz, .45); n++;
      } } return n;
    };
    // where the dead may climb out
    const graves = (n, at) => { let done = 0; for (let i = 0; i < n * 6 && done < n; i++) { const [x, z] = at(); if (!free(x, z, 1.1)) continue; b.grave(x, z); keep(x, z, .8); done++; } };
    const lantern = (part, x, z, yaw, y, more) => P.lantern(b, part, x, z, yaw, y, more);
    return { ...b, keep, free, lane, set, strew, box, ring, crowd, graves, lantern };
  }
  // A place of the core. The ground of what the story puts down there is kept from the start.
  const place = ({ build, ...def }) => P.landmark({
    name: '', clear: 0, quiet: !def.name, ...def,
    build(b) { const s = site(b); for (const [x, z] of [...P.SUPPLIES.ammo, ...P.SUPPLIES.lasers]) if (hypot(x - b.x0, z - b.z0) < 110) s.keep(x - b.x0, z - b.z0, .75); build(s); }
  });
  // Mirror i on its tower, at the middle of its place; what stops one from standing at the crank is kept off.
  const heliostat = (s, i) => {
    const M = P.MIRRORS[i], x = M.crank.x - M.x, z = M.crank.z - M.z, { yoke, dish, crank } = P.MACHINES.heliostat;
    s.set('helio_tower', 0, 0); s.door('yoke-' + i, 'helio_yoke', 0, 0, 0, 1, yoke); s.door('dish-' + i, 'helio_dish', 0, 0, 0, 1, dish); s.door('dull-' + i, 'helio_dish_dull', 0, 0, 0, 1, dish);
    s.add('helio_block', x, z, M.crank.yaw); s.door('crank-' + i, 'helio_crank', x, z, M.crank.yaw, 1, crank); s.keep(x, z, 11.5); s.keep(0, 0, 8);
    return { x, z };
  };
  // A stone that rises and sinks, in its slot and between its piers.
  const slab = (b, q, x = 0, z = 0) => {
    const c = cos(q.yaw), n = sin(q.yaw), six = q.wide === 6, f = six ? 3.92 : 0;
    b.add('wheel_slot', x, z, q.yaw, six ? .75 : .5); b.door(q.id, six ? 'glyph_wall_6' : 'glyph_wall_4', x, z, q.yaw);
    if (f) for (const e of [-1, 1]) b.add('temple_corner', x + c * f * e, z - n * f * e, q.yaw + (e > 0 ? 0 : PI));
  };
  // (the ground of the pickups far out; those at the Stair stand on its apron, the Arena keeps its own)
  P.PADS.forEach((q, i) => { if (i > 2) place({ id: 'pad-' + i, x: q.x, z: q.z, r: 5, build(s) { s.paint('track', 0, 0, 5, .8, .6); } }); });
  P.CORE = Object.freeze({ site, place, heliostat, slab, KNEEL });

  /* ================================================================ the Pilgrims' Stair */
  // One comes out of the tower's dark and all of it lies before one. So the apron is bare and its middle empty, and what
  // stands there stands to the sides: the lamp, the sandals of thousands, the last who came too late to kneel in a row.
  place({
    id: 'stair', name: 'The Pilgrims\u2019 Stair', x: P.PLACES.stair.x, z: P.PLACES.stair.z, r: 30,
    build(s) {
      s.set('arrival_tower', 0, 0, PI); s.keep(0, 14, 8); s.lane([[0, -34], [0, -6]], 6.4);
      s.paint('salt', 0, -14, 22, 0, .35, true); s.paint('paved', 0, -14, 22, .95, .3); s.paint('salt', -20, -3, 13, .85, .7); s.paint('salt', 21, -4, 12, .85, .7);
      // the wall that ran off from it, down to nothing; a car goes round its ends
      s.set('arrival_wall_a', -11.6, .6); s.set('arrival_wall_b', -20.8, 1, PI); s.set('arrival_wall_b', 11.8, .7); s.set('arrival_wall_b', 25.5, 1.6, PI - .1);
      for (const [x, z] of [[-11.6, -1.8], [-20.5, -1.4], [12, -1.6], [24, -.8]]) s.keep(x, z, 2.2);
      s.set('arrival_bench', 9.6, -3.4, PI + .06); s.set('arrival_bench', -13.4, -2.6, PI - .1);
      const turn = PI + .4; s.set('arrival_lamp', 8, -7.6, turn); s.lamp(8 + sin(turn) * .12, 1.42, -7.6 + cos(turn) * .12, P.AMBER, .8, { reach: 12, power: 1.7, id: 'stair', live: .6 });
      s.keep(15.6, -7.2, 3.3); s.keep(-16.8, -6.6, 3.3); s.lane([[14, -9], [6, -15]], 2.2); s.lane([[-15, -8], [-6, -15]], 2.2);   // the pickups, and their way out
      // where all took off what they had on their feet
      s.set('sandal_pile', -9.2, -9.4, .4); s.set('sandal_pile', -8.6, -5.2, 2.1, .8); s.set('sandal_pile', 9.8, -14.2, 1.2, .9); s.strew('sandals', 12, s.box(-12, 12, -20, -6), { s: [.95, 1.05], sink: 0, tilt: 0, r: .3 });
      s.add('staffs', -7.35, -5.55, PI); s.add('begging_bowls', 9.3, -5.1, .5); s.add('satchel', -12.9, -3.6, 1); s.add('sun_string', 7.1, -9.3, .7);
      // two banners at the avenue's mouth, what is left of a camp, and one who sat down to wait
      s.set('banner_pole', -9.2, -21.5, .25); s.set('banner_pole', 10.4, -23.5, -.1, .94, 0, .05); s.set('survivor_camp', -21.6, -4.4, 1.9); s.loot('ammo', -21.4, -4.6); s.set('dead_seated', 11.4, -16.4, PI + .5);
      s.crowd(-29, 29, -28.6, -6, { full: (x, z) => abs(x) < 9.2 ? 0 : z < -17 ? .92 : .6 * min(1, (4 - z) / 14), inside: (x, z) => hypot(x, z) < 29.4 });
      s.add('one_awake', -8.9, -25.4, PI + .35);
      s.strew(['rubble_m', 'rubble_s', 'rubble_l'], 7, s.ring(9, 27, -1.4, 1.4)); s.graves(6, s.box(-26, 26, -26, -4));
    }
  });

  /* ================================================================ the Avenue of Kings */
  // Sixteen metres at a time, from the Stair to the Wheel. Near the Stair few columns still stand and the field lies open on
  // both hands; toward the Wheel they stand closer, then come the great ones with their cornice. What stands on the left and
  // what on the right is the same in every run, so that the picture from the Stair is; what lies about is not.
  //   a: a column 9 m tall, A: 13 m, b: broken, s: a stump, f: fallen along the avenue, -: nothing
  // On the plinths sit small kings of the sun, stone and nothing else; KINGS, left and right: k: whole, h: its head has come off
  const LEFT = 'asbaAb-abaA-f---a--', RIGHT = 'b-as-aAbf-Ab-a---b-', OF = { a: 'column_a', A: 'column_b', b: 'column_a_broken', s: 'column_a_stump' }, ROW = 13.4;
  const KINGS = ['kkhkkkkhkkkhkkkkhkk', 'khkkkhkkkkkkkhkkkkk'], KING = { k: 'king_seated', h: 'king_headless' }, SMALL = .42;
  for (let k = 0; k < 19; k++) {
    const z = 400 - k * 16, mid = -8, wide = k < 5 ? 22 : 17;   // (the first five reach out to where the fields' own rows begin)
    place({
      id: 'avenue-' + k, x: 0, z, r: wide,
      build(s) {
        s.strip('salt', 0, 9, 0, -9, 9.5, 0, .3, true); s.strip('paved', 0, 8, 0, -8, 12.5, .85, .35); s.lane([[0, 9], [0, -9]], 7);
        for (const f of [-1, 1]) {
          s.set('plinth_weep', f * OUT, 0, f * -PI / 2); s.add(KING[KINGS[f < 0 ? 0 : 1][k]], f * OUT, 0, f * -PI / 2, SMALL, 1.1); s.paint('salt', f * (OUT + 1.6), 1.6, 3.6, .8, .8);
          if (z === 176 || z === 160) s.keep(f * 12, z === 176 ? -8 : 8, 6);
          for (const run of [195, 139]) for (const q of [-6.4, 0, 6.4]) if (abs(run + q - z) < 18) s.keep(f * 17.4, run + q - z, 2);
          const what = (f < 0 ? LEFT : RIGHT)[k], x = f * ROW;
          if (what === 'f') s.set('column_fallen', x, mid, PI / 2 + f * .12); else if (OF[what]) s.set(OF[what], x, mid, s.rand(0, TAU), 1, 0, s.rand(-.012, .012), s.rand(-.012, .012));
        }
        const side = k & 1 ? 1 : -1; if (z !== 176 && z > 112) { s.lantern('lantern_post', side * 7.45, mid, s.rand(0, TAU)); s.keep(side * 7.45, mid, .7); }
        if (k % 4 === 1 && z !== 176) s.set('stele_sun', -side * 8.6, mid, side * PI / 2);
        // The nearest of the kneeling have come up between the columns.
        if (z !== 112) s.crowd(.6 - wide, wide - .6, -13, k ? 3 : 6.4, { full: (x) => abs(x) < 10.6 ? 0 : k < 5 ? .85 : .5, inside: (x, y) => hypot(x, y) < wide - .4 && abs(z + y - 168) > 8.4 && !(abs(x) > 14.4 && (abs(z + y - 195) < 9.6 || abs(z + y - 139) < 9.6)) });   // (not in the burners, not in the great ones)
        // what those who came late let fall; it ends where the next sixteen metres' kneelers and columns begin
        s.strew(['sandals', 'sun_string', 'begging_bowls', 'satchel', 'skull', 'salt_fruit', 'marble_scatter', 'rubble_s'], 3, s.box(-8.4, 8.4, -8, 8), { r: .3, sink: 0, tilt: 0 });
        s.strew(k < 3 ? ['rubble_s', 'staffs'] : ['rubble_s', 'rubble_m', 'column_drum', 'bone_heap'], k < 3 ? 1 : 2, () => { const f = s.chance(.5) ? 1 : -1; return [f * s.rand(10.8, 15), s.rand(-6.4, 2.6)]; }); s.graves(2, () => { const f = s.chance(.5) ? 1 : -1; return [f * s.rand(10.6, 15.5), s.rand(-6.4, 2.6)]; });
      }
    });
  }
  // the great ones, over the crossing and before the Wheel (local: the crossing)
  place({
    id: 'avenue', name: 'The Avenue of Kings', x: 0, z: 168, r: 12,
    build(s) {
      s.add('colonnade_run', -17.4, 27, PI / 2); s.add('colonnade_run', 17.4, 27, -PI / 2); s.add('colonnade_run', -17.4, -29, PI / 2); s.add('colonnade_run', 17.4, -29, -PI / 2);
      for (const [x, z] of [[-17.4, 23.8], [17.4, 30.2], [-17.4, -32.2], [17.4, -25.8]]) s.add('veil_gate', x, z, PI / 2, 1.34, 12.95);
      for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { s.set('temple_burner', x * 11.6, z * 6.4, 0); s.lamp(x * 11.6, 1.95, z * 6.4, [1, .45, .14], 1.3, { reach: 12, power: 1.5, group: x * z > 0 ? 'lamps-2' : 'lamps-3', live: .7 }); }
      // the late ones: they crawl south, away from the sun
      s.add('dead_crawl', -4.9, 58, -.12); s.add('dead_crawl', 5.4, 122, .2); s.add('dead_litter', 5.6, 176, PI + .1); s.add('skeleton_lying', -5.8, 92, .6); s.add('litter', 5.1, 40, .3); s.add('wrapped_long', -5.6, -34, .1);
    }
  });

  /* ================================================================ the streets */
  // A lantern every sixteen metres, now on this hand and now on that, just inside the street's edge: whoever builds beside
  // it has all of his own ground, and a car all of the street's middle. P.lantern gives each its street or its district.
  const SQUARES = [[P.PLACES.bell, 22], [P.PLACES.chapel, 27], [P.PLACES.observatory, 22], [P.PLACES.hours, 62], [P.PLACES.altar, 106]];
  const POSTS = [];
  const street = (axis, at, half, from, to, step = 16) => {
    let k = 0; for (let t = from; axis === 'z' ? t > to : t < to; t += axis === 'z' ? -step : step, k++) {
      const u = at + (k & 1 ? 1 : -1) * half, x = axis === 'z' ? u : t, z = axis === 'z' ? t : u;
      if (SQUARES.some(([q, r]) => hypot(q.x - x, q.z - z) < r) || P.SLABS.some(q => hypot(q.x - x, q.z - z) < 7)) continue;
      if (axis === 'x' ? [0, -232, 240].some(c => abs(x - c) < (c ? 6 : 14)) : [168, -192].some(c => abs(z - c) < 6)) continue;   // the crossings
      POSTS.push([x, z]);
    }
  };
  street('x', 168, 3.9, -552, 552); street('x', -192, 3.9, -424, 424); street('z', -232, 3.9, 552, -180); street('z', 240, 3.9, 552, -130); street('z', 0, 7.45, -112, -370);
  place({ id: 'avenue-north', x: 0, z: -240, r: 1, build(s) { s.strip('salt', 0, 132, 0, -140, 9, .05, .35, true); } });
  place({ id: 'streets', x: 0, z: 0, r: 1, build(s) { for (const [x, z] of POSTS) s.lantern('lantern_post', x, z, s.rand(0, TAU)); } });
  // Where a street runs over open ground, a piece of wall goes off from either pier: else the stone would shut nothing.
  const WINGS = new Set(['slab-2', 'slab-3', 'slab-4', 'slab-5']);
  for (const q of P.SLABS) place({ id: q.id, x: q.x, z: q.z, r: q.wide < 6 ? 1 : WINGS.has(q.id) ? 12 : 7, build(s) {
    slab(s, q); if (q.wide < 6) return; s.paint('paved', 0, 0, 7, .9, .4); s.keep(0, 0, 5);
    if (WINGS.has(q.id)) for (const e of [-1, 1]) { const x = cos(q.yaw) * e * 7.75, z = -sin(q.yaw) * e * 7.75; s.set('temple_wall_broken', x, z, q.yaw + (e > 0 ? 0 : PI)); s.keep(x, z, 3); }
    s.strew(['rubble_s', 'marble_scatter'], 3, s.ring(4, 6.8));
  } });
  return P;
});
