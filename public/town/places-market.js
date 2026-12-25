// The Folded Town: the market square, where the story ends. Where everything on it stands; shapes and sizes: parts-market.js,
// build/market.mjs. The two main roads run through its middle with their own kerbs and lamps (street.js); between them and the
// fronts lie four quarters of wet setts:
//   north-west   the mast on its slab, sandbags round it (the first strong point), warehouses and tall shops behind
//   north-east   the town hall and its clock, a forecourt of flags, an empty plinth, two planes
//   south-east   the landing; past it the dry fountain (the second strong point), stalls, shops
//   south-west   the market hall along the west side, stalls under tarpaulins, the weighing house at the corner
// Each side has a face of its own, and three ways lead out between houses beside the four streets. Within 7 m of the landing
// nothing stands. Coordinates are the world's.
//
// For the story: P.spot 'mast' (the switch panel, on the mast's axis), 'pad', 'flare' x 3, 'stand' (town hall, weighing house). For life.js:
// P.spot 'hands' x 4: a clock face each, { x, y, z, yaw (it looks along), hour, minute, still }. The hands stand at ten past two
// for as long as nobody puts out the lamp `still` (world.setLamp(still, 0)); then P.stream's move() may show the parts `hour`
// and `minute` there, each turned by tz = -(its angle, clockwise from twelve).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-market.js'), require('./parts-high.js'), require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { BLOCK, MARKET: M, SPOTS } = P, PI = Math.PI, Q = PI / 2, WARM = [1, .66, .3], SODIUM = [1, .52, .14], RED = [1, .07, .03], EDGE = 46, KERB = 8.6;
  const MAST = SPOTS.mast, PAD = SPOTS.pad, HALL = { x: 30, z: -58, yaw: 0 }, ARCADE = { x: -51, z: 28.4, yaw: Q }, WEIGH = { x: -14.4, z: 15.4, yaw: 0 }, FOUNTAIN = { x: 31.5, z: 30.5 }, PLINTH = { x: 30, z: -30 };

  /* ---------------------------------------------------------------- the story's places */
  P.spot('mast', { x: MAST.x, z: MAST.z, y: 1.2, yaw: 0, top: M.MAST.lamps[0][0], place: 'the mast in the square' });
  P.spot('pad', { x: PAD.x, z: PAD.z, yaw: PI, place: 'the landing' });
  for (const [x, z] of M.PAD.flares) P.spot('flare', { x: PAD.x + x, z: PAD.z + z, place: 'the landing' });
  P.spot('stand', { x: HALL.x, z: HALL.z + 5.9, yaw: 0, place: 'the town hall', lamp: 'mark:hall' }); P.spot('stand', { x: WEIGH.x + .5, z: WEIGH.z - .3, yaw: PI, place: 'the weighing house', lamp: 'mark:weigh' });
  const T = M.TOWER, FACES = [0, 1, 2, 3].map(i => { const a = i * Q, d = T.out + .02; return { x: HALL.x + T.x + Math.sin(a) * d, z: HALL.z + T.z + Math.cos(a) * d, y: T.y + T.face, yaw: a }; });
  for (const f of FACES) P.spot('hands', { ...f, hour: 'mark_clock_hour', minute: 'mark_clock_min', still: 'mark:hands', place: 'the town hall' });

  /* ---------------------------------------------------------------- the fronts round it */
  // A row of houses from a corner on: [x, z] where it begins, `yaw` the way they look; they follow one another to the left of
  // whoever looks at them (or, `back`, to the right). Every house as street.js sets it: rooms, doors, lamps.
  // [id, lit, what stands before it (part, x, z of its own, turn)]; a number is a gap in metres.
  const ROWS = [
    // north, west half: tall shops, nearly all dark; they stand behind the mast
    { at: [-KERB, -EDGE], yaw: 0, back: true, list: [['high_dress', 0], ['high_tv', 1, 'a'], ['high_book', 0], ['high_grocer', 0], ['high_shoe', 0]] },
    // west, north half: warehouses, one with a lamp; a passage between them
    { at: [-EDGE, -KERB], yaw: Q, list: [['high_ware', 0], ['high_arch', 1], ['high_ware', 1, 'a'], ['high_ware', 0]] },
    // south, west half: the bank at the corner, small lit shops
    { at: [-KERB, EDGE], yaw: PI, list: [['high_bank', 1, 'a'], ['high_hard', 0], ['high_cafe', 1, 'a'], ['high_barber', 0], ['high_chem', 0]] },
    // south, east half
    { at: [KERB, EDGE], yaw: PI, back: true, list: [['high_tv', 0], ['high_laund', 1, 'a'], ['high_dress', 0], ['high_arch', 0], ['high_chip', 1, 'a']] },
    // east, south half
    { at: [EDGE, KERB], yaw: -Q, list: [['high_grocer', 1, 'b'], ['high_toy', 0], ['high_barber', 1, 'a'], ['high_pawn', 0], ['high_smoke', 0]] },
    // east, north half: the parade of 1964
    { at: [EDGE, -KERB], yaw: -Q, back: true, list: [['high_par', 1, 'a'], ['high_par_b', 0], ['high_par', 0, 'b'], ['high_par_b', 0], ['high_par', 1, 'b']] }
  ];
  // What P.put needs of a block that a landmark has not: everything here has a place of its own already.
  const tools = b => ({ ...b, bx: 'market', bz: 0, free: () => true, reserve() { } });
  function fronts(b) {
    const t = tools(b); let n = 0;
    for (const R of ROWS) {
      const c = Math.cos(R.yaw), s = Math.sin(R.yaw), way = R.back ? -1 : 1; let u = 0;        // (along: the front's own +x, from the left end to the right)
      for (const [id, lit, v] of R.list) { const H = P.HOUSES.get(id), m = (u + H.w / 2) * way, x = R.at[0] + m * c - H.d / 2 * s, z = R.at[1] - m * s - H.d / 2 * c; u += H.w; P.put(t, id, x, z, R.yaw, { force: true, lit: lit ? 1 : 0, shut: .45, v: v || null, name: 'mark:' + n++ }); }
    }
  }

  /* ---------------------------------------------------------------- the ground */
  // Setts from front to front (map.js lays them over the crossing too), flags along the houses and before the hall, a drain's
  // fall of wet toward the kerbs.
  function ground(b) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const at = (x, z) => [sx * x, sz * z], strip = (ch, x0, x1, z, r, v, soft, set) => b.strip(ch, ...at(x0, z), ...at(x1, z), r, v, soft, set);
      for (const z of [15, 27, 39]) { strip('yard', 15, 41, z, 8.5, 0, .3, true); strip('grass', 14, 44, z, 9, 0, .4, true); strip('mud', 14, 44, z, 9, 0, .4, true); }
      for (const z of [12.4, 17.4, 22.4, 27.4, 32.4, 37.4, 41.6]) strip('cobble', 12.4, 41.6, z, 3.9, 1, .35);
      // Up to the pavements' edge, and round the corners of the crossing where the street has put its own surface.
      b.strip('cobble', ...at(10, 10), ...at(10, 43), 2, 1, .25); b.strip('cobble', ...at(10, 10), ...at(43, 10), 2, 1, .25);
      for (const [ch, v, g] of [['asphalt', 0, .5], ['cobble', 1, 0]]) { b.paint(ch, ...at(5.2, 5.2), 2.1 + g, v, .4, !v); b.strip(ch, ...at(4.6, 4.7), ...at(8 + g, 4.7), 1.7 + g, v, .4, !v); b.strip(ch, ...at(4.7, 4.6), ...at(4.7, 8 + g), 1.7 + g, v, .4, !v); }
      b.strip('pave', ...at(10, 44.6), ...at(45, 44.6), 1.9, 1, .4); b.strip('pave', ...at(44.6, 10), ...at(44.6, 45), 1.9, 1, .4);
    }
    for (const z of [-47.6, -44.8, -42]) b.strip('pave', 14, z, 45, z, 2, 1, .3); b.strip('cobble', 15, -44.4, 45, -44.4, 3.4, 0, .4, true);
    for (const z of [-66, -58, -50]) { b.strip('grass', 18, z, 42, z, 5, 0, .3, true); b.strip('yard', 12, z, 47, z, 5, 1, .3); }
    // Water stands where the setts have sunk: not evenly, not everywhere.
    for (const [x, z, r] of [[-30, -13, 5.2], [-15.5, -33, 4], [-38, -30, 4.6], [-18, -14.6, 2.6], [22, -20.5, 5.6], [35.5, -14, 3.2], [40, -36, 4.4], [16, -36, 3.4], [24.4, 17, 3.2], [13.6, 24.4, 4.2], [36, 19.5, 4.6], [23.6, 36, 3.6], [39, 40, 3], [-22.4, 25, 5.4], [-36, 14, 4], [-15, 37.4, 4.4], [-39, 33.6, 3.6], [-27, 41, 2.8]]) b.paint('wet', x, z, r, .95, .8);
    for (const [x0, z0, x1, z1] of [[-9, -40, -9, -12], [-12, 9.4, -40, 9.4], [9.4, 24, 9.4, 42], [12, -9.4, 40, -9.4], [-42, -12, -42, -40]]) b.strip('wet', x0, z0, x1, z1, 1.1, .8, .8);
  }

  /* ---------------------------------------------------------------- the square */
  function square(b) {
    const add = (part, x, z, yaw = 0, y = 0, s = 1) => b.add(part, x, z, yaw, s, y);
    ground(b); fronts(b);
    /* ---------- the mast ---------- */
    const mx = MAST.x, mz = MAST.z; add('mark_mast', mx, mz); add('mark_mast_glow', mx, mz); add('mark_base', mx, mz); b.whileLit('mark:mast', 'mark_base_glow', mx, mz);
    b.lamp(mx, 52.2, mz, RED, 3, { id: 'mark:mast', reach: 3, power: .01 }); b.lamp(mx, 40.4, mz, RED, 2, { id: 'mark:mast', reach: 3, power: .01 }); b.lamp(mx, 27, mz, RED, 1.8, { id: 'mark:mast', reach: 3, power: .01 }); b.lamp(mx, 14.6, mz, RED, 1.4, { id: 'mark:mast', reach: 3, power: .01 });
    b.lamp(mx + .3, 3.1, mz + 1.2, RED, 0, { id: 'mark:mast', reach: 15, power: .9 });                         // what comes down of it on the slab
    b.lamp(mx + M.CABIN.x, 2.3, mz + M.CABIN.z + .3, WARM, .3, { id: 'mark:mast', reach: 9, power: .8 });
    // Sandbags in a broken ring: in from the south, from the west and from the road.
    for (const [a, d] of [[-.62, 7.2], [-.24, 7], [.36, 7], [.74, 7.2], [1.12, 7.6], [2.05, 7.4], [2.42, 7.2], [-2.42, 6.6], [-2.8, 6.4]]) add('sandbags', mx + Math.sin(a) * d, mz + Math.cos(a) * d * .96, a + b.rand(-.05, .05));
    for (const [x, z, yaw] of [[-11.6, 3.2, .3], [-12.2, .8, 1.4], [9.6, 4.6, -.7]]) add('fence_sheet', mx + x, mz + z, yaw);
    add('drum_b', mx + 9.2, mz - 4.2, 1); add('box_wood', mx - 4, mz - 6.2, .4); add('box_wood', mx - 3.1, mz - 6.4, 1.3); add('van_b', mx + 4.4, mz - 10.4, Q + .1);
    /* ---------- the landing ---------- */
    add('mark_pad', PAD.x, PAD.z);
    /* ---------- the hall's forecourt ---------- */
    add('mark_plinth', PLINTH.x, PLINTH.z); lamps(b, [[24.6, -35.6, 1], [35.4, -35.6, 1], [24.6, -24.4, 0], [35.4, -24.4, 1]], 'p');
    for (const [x, z, yaw] of [[24, -30, Q], [36, -30, -Q], [27, -24.6, PI], [33, -24.6, PI]]) add('bench', x, z, yaw);
    add('tree_plane_a', 14.6, -26.5, 1.2); add('tree_plane_b', 41.4, -21.6, 4); for (const [x, z] of [[14.6, -26.5], [41.4, -21.6]]) b.paint('mud', x, z, 1.4, .9, .5);
    for (const x of [17, 20.4, 39.6, 43]) add('bollard', x, -41.6); add('planter', 24.2, -44.6, .3); add('planter', 36, -44.6, 1); add('car_saloon_a', 40.6, -44.8, Q + .04); add('phone_box', 12, -44, .5);
    add('bus_shelter', 27.4, -6.25, 0); add('bus_stop', 30, -5.6, Q); add('bin_street', 24.9, -5.8); add('mark_barrow', 21.4, -13.4, .5); add('mark_barrow', 17.7, -17.2, -2.2);
    /* ---------- the fountain, the stalls of the east side ---------- */
    add('mark_fountain', FOUNTAIN.x, FOUNTAIN.z, .39); lamps(b, [[25.4, 25.2, 1], [38, 36.4, 1]], 'f'); add('sandbags', 26.4, 34.6, -2.2); add('sandbags', 37.4, 25.8, .85);
    for (const [part, x, z, yaw] of [['mark_stall', 38.6, 12.6, -Q], ['mark_stall_b', 38.8, 17, -Q - .08], ['high_stall', 38.4, 21.2, -Q + .1], ['mark_stall', 33.4, 14.6, Q + .06], ['high_stall_up', 33.2, 19, Q], ['mark_stall', 22.4, 40, PI + .1], ['high_stall', 17.8, 40.2, PI], ['mark_barrow', 13, 36.2, 2.6]]) add(part, x, z, yaw);
    /* ---------- the market ---------- */
    add('mark_arcade', ARCADE.x, ARCADE.z, ARCADE.yaw); b.whileLit('mark:arcade', 'mark_arcade_glow', ARCADE.x, ARCADE.z, ARCADE.yaw);
    for (const u of [-12, 0, 12]) b.lamp(ARCADE.x + 2.7, 3.2, ARCADE.z - u, WARM, .6, { id: 'mark:arcade', group: 'street', reach: 19, power: 5.6, live: u > 0 ? 1 : 0 });
    add('mark_weigh', WEIGH.x, WEIGH.z, WEIGH.yaw); b.whileLit('mark:weigh', 'mark_weigh_glow', WEIGH.x, WEIGH.z, WEIGH.yaw);
    b.lamp(WEIGH.x, 2.4, WEIGH.z + .2, WARM, .5, { id: 'mark:weigh', group: 'house', reach: 11, power: 1, house: [WEIGH.x, WEIGH.z, WEIGH.yaw, M.WEIGH.w / 2, M.WEIGH.d / 2] });
    // Two lanes of stalls, room for a car between them; the row by the hall was struck, the others were left as they stood.
    for (const [part, x, z, yaw] of [['mark_stall', -27.4, 17.6, 0], ['mark_stall_b', -31.8, 17.4, .06], ['mark_stall', -36.4, 17.8, PI], ['mark_stall', -23.2, 23.6, PI + .08], ['high_stall_up', -28, 23.8, PI], ['mark_stall', -33, 23.4, .05], ['high_stall', -37.6, 23.8, PI - .1], ['mark_stall_b', -24.4, 31.4, .1], ['mark_stall', -29.2, 31.6, -.05], ['high_stall', -34, 31.4, .04], ['mark_stall', -20, 38, PI], ['high_stall', -25, 38.2, PI + .1], ['high_stall', -30.4, 37.8, PI]]) add(part, x, z, yaw);
    lamps(b, [[-25.6, 27.6, 1], [-36, 28, 1], [-13.4, 28.6, 0]], 's'); add('mark_barrow', -18, 31.6, .9); add('high_crates', -30.6, 20.6, .4); add('box_wood', -21, 26.2, .8); add('pallet', -26.2, 34.6, .2); add('litter', -28, 27.6, 1); add('litter', -33.6, 34.6, 3); add('bin_bags', -39.4, 38.4, 1); add('trolley', -21.4, 34.8, 2);
    add('car_estate_a', -14.6, 41.6, Q + .05); add('van_a', 26.6, 41.8, -Q + .06); add('car_small_b', 14.6, -14.4, .15);
    /* ---------- bulbs from pole to pole ---------- */
    const POLES = [[-11.4, 26], [11.6, 28.6], [-34.6, 21], [-31.4, 41.6], [22.4, 44], [-11.6, -35.6], [12, -33.4], [-12, -11.2], [12, -11.2], [-11.4, 10.2]];
    for (const [x, z] of POLES) add('mark_pole', x, z);
    // (the last one hangs there dead)
    [[0, 1], [0, 2], [0, 3], [5, 6], [7, 8], [7, 9], [1, 4]].forEach(([i, j], n) => {
      const [x0, z0] = POLES[i], [x1, z1] = POLES[j], x = (x0 + x1) / 2, z = (z0 + z1) / 2, id = 'mark:bulbs' + n, how = [Math.atan2(-(z1 - z0), x1 - x0), Math.hypot(x1 - x0, z1 - z0) / 24, 6.78];
      add('mark_string', x, z, how[0], how[2], how[1]); if (n > 5) return; b.whileLit(id, 'mark_string_glow', x, z, ...how); b.lamp(x, 4.9, z, WARM, 0, { id, group: 'street', reach: 15, power: .7 });
    });
    /* ---------- who comes, and what helps ---------- */
    for (const [x, z] of [[-42, -43], [-41, -11.4], [-12, -43], [12.4, -43.6], [44, -42.6], [43, -11.4], [43.6, 42.6], [42.6, 24], [12, 43], [-12.6, 43.4], [-41, 11.6], [-42.6, 24], [-42.6, 41], [-3, -52], [3, 52], [50, 3], [-52, -3]]) b.grave(x, z);
    b.loot('ammo', mx + M.CABIN.x + .6, mz + M.CABIN.z + .2); b.loot('ammo', FOUNTAIN.x + 2.4, FOUNTAIN.z - 1); b.loot('cells', WEIGH.x + 1.2, WEIGH.z - 1.2); b.loot('med', ARCADE.x - 2, ARCADE.z + 1);
  }
  // Cast-iron lamps: [x, z, whether it burns].
  const lamps = (b, list, key) => list.forEach(([x, z, on], i) => { b.add('lamp_old', x, z, (i * 1.3) % 1.57); if (!on) return; const id = `mark:${key}${i}`; b.lamp(x, 3.6, z, SODIUM, .85, { id, group: 'street', reach: 16, power: 1.5 }); b.whileLit(id, 'lamp_old_glow', x, z, (i * 1.3) % 1.57); });

  /* ---------------------------------------------------------------- the town hall */
  function hall(b) {
    const t = tools(b), h = P.put(t, 'mark_hall', 0, 0, HALL.yaw, { force: true, lit: 1, shut: .5, v: 'a', name: 'mark:hall' }), at = h.at;
    // One leaf of its great door stands open, the other can be moved.
    { const p = at(-1.21, 9.02), q = at(1.21, 9.02); b.add('leaf_double', p[0], p[1], HALL.yaw - 1.75); b.door('mark:hall/m', 'leaf_double', q[0], q[1], HALL.yaw + PI); }
    { const p = at(T.x, T.z); b.add('mark_tower', p[0], p[1], HALL.yaw, 1, T.y); b.add('mark_clock_glow', p[0], p[1], HALL.yaw, 1, T.y); }
    for (const f of FACES) { b.whileLit('mark:hands', 'mark_clock_hands', f.x - HALL.x, f.z - HALL.z, f.yaw, 1, f.y); }
    b.lamp(FACES[0].x - HALL.x, FACES[0].y, FACES[0].z - HALL.z + .4, [1, .74, .4], 2.6, { reach: 3, power: .01 }); b.lamp(FACES[3].x - HALL.x - .4, FACES[3].y, FACES[3].z - HALL.z, [1, .74, .4], 2.2, { reach: 3, power: .01 });
    // Behind it: its own yard, coal, bins, a wall to the backs of the houses.
    b.add('high_wall', 2, 13 - 26.4, 0); b.add('high_wall', -13, 13 - 26.4, 0); b.add('bin_wheel', 8.6, -9.8, 1); b.add('bin_open', 9.4, -9.9, 2); b.add('rubble_s', 3, -10.6, 1); b.add('lamp_wall', 12.1, -9.02, PI, 1, 2.75);
    b.lamp(12.1, 3.1, -9.5, SODIUM, .7, { id: 'mark:yard', group: 'street', reach: 11, power: .7, live: 1 }); b.whileLit('mark:yard', 'lamp_wall_glow', 12.1, -9.02, PI, 1, 2.75);
    b.grave(-17.6, -3); b.grave(16.8, -6); b.grave(-5, -11.4); b.loot('med', 12.6, 3.6); b.loot('ammo', -10.6, -7.4);
  }

  P.landmark({ id: 'market', name: 'Market square', x: 0, z: 0, r: 58, build: square });
  P.landmark({ id: 'hall', name: 'The town hall', x: HALL.x, z: HALL.z, r: 20, build: hall });
  // The corners behind the fronts: only so that no yard of the blocks round it grows into them.
  for (const [id, x, z] of [['market_nw', -45, -45], ['market_sw', -42, 47], ['market_se', 45, 45]]) P.landmark({ id, name: 'Market square', x, z, r: 19, build() { } });
  void BLOCK;
  return P;
});
