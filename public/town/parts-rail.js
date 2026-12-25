// The Folded Town: the railway and the motorway, their things and sizes. Shapes: scripts/town/build/rail.mjs. Who sets them
// down: lines.js (stretch by stretch, for every land), places-rail.js (the station, the services on the motorway).
//
// Everything along a line has the line on its +z hand: put at side.at(t, d) with that yaw it looks at the rails or the road.
// So its +x is the way the traffic of its own half goes (one drives on the left here).
//   rail_track     16 m of one track, (0, 0) between its rails: 2.2 m from the middle of the line
//   rail_deck      4.8 m of a level crossing's boards over one track, same middle; +z runs on to the middle of the line
//   rail_run       16 m of cable trough, one lid off, and signal wires on their stakes
//   rail_gate      a crossing's gate from its post at x = 0 to x = 4.2; its lamp hangs at x 2.1, y 1.44 (rail_gate_glow)
//   rail_bridge    half a footbridge, from the middle of the line (z = 0) to z = -8.4; its stairs come down to x = 8.6 and
//                  end at a wall: whoever stands on the other side of the line puts the other half
//   rail_coach     21 m from one gangway to the next: put them 20.2 m apart. It has sunk to its floor, so that one steps in from
//                  the ground. Doors: both on +z, on -z the one at x = -8.7. rail_coach_in, rail_coach_lit go with it.
//   rail_wagon van tank shunter      along x, over the buffers 7 m, 7.6, 7.4, 9.4
//   road_mid       16 m of the strip between the carriageways with its rail, (0, 0) on the middle of the line
//   road_gantry    half a gantry, from the middle of the line to its leg at z = -12.4; blank signs that look to -x
//   road_jack      a lorry folded up across its carriageway, going to +x; its load lies behind it
// Signs bear nothing. Gates, signals, lamps reach to one side of their post only.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, { stuff: S, backto: B, with: W, onto } = P, ground = { keep: 0, shadow: false };

  /* ---------------------------------------------------------------- along the rails */
  P.part('rail_track', { size: [16, .14, 2.6], far: 330, ...ground });
  P.part('rail_deck', { size: [4.8, .13, 5.1], far: 130, ...ground });
  P.part('rail_run', { size: [16, .42, 1.1], far: 80, ...ground });
  P.part('rail_fence', { size: [8, 1.75, .5], far: 210, solid: { hx: 3.95, hz: .11, h: 1.45 } });               // old sleepers set on end, no two as high
  P.part('rail_wall', { size: [8, 1.5, .5], far: 210, solid: { hx: 3.98, hz: .15, h: 1.4 } });                    // engine brick, a rounded coping
  P.part('rail_signal', { size: [1.7, 7.5, 1], far: 340, keep: .5, solid: { r: .15, h: 7 } });                    // its arm out to +x at danger, over the post
  P.part('rail_signal_glow', { size: [.3, 7.5, .3], far: 420, keep: 0, shadow: false, hangs: true });
  P.part('rail_box', { size: [2.2, 1.6, 1], far: 120, solid: { x: .1, hx: .9, hz: .25, h: 1.5 } });              // relays, a door ajar; a telephone on its post
  P.part('rail_gate', { size: [4.4, 1.95, .5], far: 170, keep: 0, solid: [{ r: .15, h: 1.9 }, { x: 2.2, hx: 2.05, hz: .07, h: 1.25 }] });
  P.part('rail_gate_glow', { size: [4.4, 1.95, .3], far: 260, keep: 0, shadow: false, hangs: true });
  P.part('rail_bell', { size: [.62, 2.9, .45], far: 140, solid: { r: .12, h: 2.8 } });
  P.part('rail_bridge', { size: [10.6, 6.3, 8.8], far: 340, keep: 1, solid: [{ x: -1, z: -6.3, r: .13, h: 4.6 }, { x: 1, z: -6.3, r: .13, h: 4.6 }, { x: -1, z: -8.3, r: .13, h: 4.6 }, { x: 6.7, z: -7.3, hx: 1.95, hz: .85, h: 3 }, { z: -4.2, hx: 1.1, hz: 4.2, y0: 4.5, h: 5.9 }] });

  /* ---------------------------------------------------------------- what was running on them */
  P.part('rail_wagon', { size: [7, 2.95, 2.5], far: 280, keep: 2, solid: { hx: 3.2, hz: 1.2, h: 2.6 } });           // sixteen tons of wet coal
  P.part('rail_van', { size: [7.6, 3.6, 2.7], far: 290, keep: 2, solid: { hx: 3.5, hz: 1.22, h: 3.5 } });             // its door slid back on something under a sheet
  P.part('rail_tank', { size: [7.4, 3.4, 2.4], far: 290, keep: 2, solid: { hx: 3.4, hz: 1.12, h: 3.2 } });
  P.part('rail_shunter', { size: [9.4, 3.75, 2.7], far: 300, keep: 2.2, solid: { hx: 4.4, hz: 1.24, h: 3.4 } });
  P.part('rail_shunter_glow', { size: [9.4, 3.75, 2.7], far: 380, keep: 0, shadow: false, hangs: true });
  const COACH = Object.freeze({ half: 9.7, side: 1.36, doors: [-8.7, 8.7], windows: [-6.72, -4.8, -2.88, -.96, .96, 2.88, 4.8, 6.72] });
  {
    const pane = u => [u, 1.36, 1.06, 1.86, 'open'], way = u => [u, 1, 0, 2.06, 'arch'], L = COACH.half, W = COACH.side, end = [[0, 1.02, 0, 2.06, 'arch']];
    const out = [['x', W, -L, L, .1, [...COACH.windows.map(pane), way(-8.7), way(8.7)]], ['x', -W, -L, L, .1, [...COACH.windows.map(pane), way(-8.7)]], ['z', -L, -W, W, .1, end], ['z', L, -W, W, .1, end]];
    // (the doors stand out over the platform; the bellows between two coaches have sides)
    const leaves = [-8.7, 8.7].map(u => ({ x: u - .54, z: W + .42, hx: .04, hz: .4, h: 2 })), more = [{ x: -9.24, z: -W - .42, hx: .04, hz: .4, h: 2 }, ...[-1, 1].flatMap(e => [-1, 1].map(f => ({ x: e * 9.95, z: f * .6, hx: .2, hz: .06, h: 2.2 })))];
    P.part('rail_coach', { size: [21, 3.05, 4.4], far: 320, keep: 3, solid: [...out.flatMap(o => P.wallSolids(o, 2.9)), ...leaves, ...more], roof: { hx: 10.1, hz: 1.3, h: 2.5 } });
    P.part('rail_coach_in', { size: [20.8, 2.6, 2.7], far: 65, keep: 0, shadow: false, solid: [{ z: .95, hx: 7.55, hz: .35, h: .39 }, { z: -.95, hx: 7.55, hz: .35, h: .39 }, ...[-1, 1].flatMap(e => [-1, 1].map(f => ({ x: e * 8.05, z: f * .95, hx: .05, hz: .39, h: 2.3 })))] });
    P.part('rail_coach_lit', { size: [20.8, 2.6, 2.7], far: 360, keep: 0, shadow: false, hangs: true });
  }

  /* ---------------------------------------------------------------- huts and cabins */
  // The gang's hut: tarred sleepers, a stove, four men's mugs.
  P.house('rail_hut', {
    w: 4.2, d: 3.2, h: 2.2, storeys: 1, size: [4.8, 4.1, 3.8], far: 260, out: [['x', 1.5, -2.1, 2.1, .2, [[.9, .95, 0, 2.02, 'door']]], ['x', -1.5, -2.1, 2.1, .2, []], ['z', -2, -1.4, 1.4, .2, [[.1, .7, 1, 1.65, 'open']]], ['z', 2, -1.4, 1.4, .2, []]],
    doors: [{ x: .43, z: 1.5, yaw: 0, open: -1.9, leaf: 'leaf_plank' }], lamps: [{ x: -.6, y: 1.85, z: .1, power: .7, reach: 8 }], rooms: [{ id: 'hut', x: 0, z: 0, hx: 1.6, hz: 1.1 }], finds: [[-1.3, -.7], [.9, -.6]], lits: ['a'],
    insides: { a: [B('bench', 'x', -1.4, -.6, 1, { w: 1.7 }), W('table_small', -.75, .85, 0, ['cups', 0, 0], ['newspapers', .1, .2])[0], onto(S('table_small', -.75, .85, 0), 'cups', 0, 0), B('coat_hooks', 'z', 1.9, .3, -1), S('tools', 1.45, .95, .4), S('shoes', .25, -1.12, 0)], b: [B('workbench', 'x', -1.4, -.8, 1, { w: 1.6 }), S('bucket', .5, -1.1, 0), S('crate', -1.5, 1.05, .2), S('mattress', -1.0, .35, PI / 2, { soft: true }), S('boxes', 1.35, -.95, .1)] }
  });
  // The signal cabin by a crossing: the frame's rods below; above, behind glass, whoever has the night turn.
  P.house('rail_cabin', {
    w: 6.8, d: 3.9, h: 2.5, storeys: 2, tall: 4.9, eaves: 4.9, size: [9.6, 7.8, 4.9], far: 360,
    out: [['x', 1.8, -3.4, 3.4, .3, [[-1.7, 1, .95, 1.8, 'pane'], [.1, 1, .95, 1.8, 'pane'], [2.4, .95, 0, 2.05, 'door']]], ['x', -1.8, -3.4, 3.4, .3, [[1.2, .9, 1, 1.8, 'boards']]], ['z', -3.25, -1.65, 1.65, .3, []], ['z', 3.25, -1.65, 1.65, .3, []]],
    extra: [{ x: 4.05, z: -.55, hx: .55, hz: 1.35, h: 2.6 }], doors: [{ x: 1.93, z: 1.8, yaw: 0, open: -2, leaf: 'leaf_plank' }], lamps: [{ x: 0, y: 2.15, z: .2, power: .8, reach: 10 }], rooms: [{ id: 'cabin', x: .8, z: .4, hx: 1.6, hz: .8 }], finds: [[2.5, -1.2], [-2.6, 1.1]], lits: ['a'],
    insides: { a: [{ x: -1.4, z: -.95, hx: 1.55, hz: .42, h: 2.4 }, B('workbench', 'x', -1.65, 1.6, 1, { w: 1.5 }), S('tools', 1.4, -1.35, .1, { y: .88 }), S('chair', 2.55, .2, -1.9), S('bucket', .9, .95, 0)] }
  });

  /* ---------------------------------------------------------------- the station */
  // From west to east: lamp room, parcels office, ticket hall, waiting room, the master's office. Its back (-z) is the platform's side.
  const WEST = -13, PARCELS = -5.2, HALL = 4.2, WAIT = 11.6;
  P.house('rail_station', {
    w: 34, d: 8.6, h: 3.3, storeys: 1, cell: -2.6, tall: 3.9, eaves: 3.9, size: [35, 9.6, 10.4], far: 420, farIn: 100,
    out: [
      ['x', 4.15, -17, 17, .3, [[-15, .9, 1.2, 2.3, 'pane'], [-10.6, 1.7, 0, 2.5, 'arch'], [-7.2, 1.15, .95, 2.6, 'pane'], [-3.5, 1.15, .95, 2.6, 'open'], [-.5, 1.9, 0, 2.6, 'arch'], [2.5, 1.15, .95, 2.6, 'open'], [6.3, 1.15, .95, 2.6, 'open'], [9.3, 1.15, .95, 2.6, 'open'], [14.3, 1.15, .95, 2.6, 'pane']]],
      ['x', -4.15, -17, 17, .3, [[-15, .95, 0, 2.05, 'door'], [-11.5, 1.15, .95, 2.6, 'pane'], [-8.6, 1.5, 0, 2.4, 'arch'], [-3.5, 1.15, .95, 2.6, 'open'], [-.5, 1.9, 0, 2.6, 'arch'], [2.5, 1.15, .95, 2.6, 'open'], [5.5, 1, 0, 2.1, 'door'], [7.7, 1.15, .95, 2.6, 'open'], [10, 1.15, .95, 2.6, 'open'], [12.8, .95, 0, 2.05, 'door'], [15.2, 1.15, .95, 2.6, 'pane']]],
      ['z', -16.85, -4, 4, .3, []], ['z', 16.85, -4, 4, .3, [[.4, 1.1, .95, 2.4, 'pane']]]],
    in: [['z', WEST, -4, 4, .16, []], ['z', PARCELS, -4, 4, .16, [[-2.6, .95, 0, 2.05, 'arch'], [.4, .8, 1.05, 1.8, 'open'], [1.9, .8, 1.05, 1.8, 'open']]], ['z', HALL, -4, 4, .16, [[-2.4, 1.1, 0, 2.2, 'arch']]], ['z', WAIT, -4, 4, .16, []]],
    zones: [['lamps', -17, -4.3, WEST, 4.3], ['parcels', WEST, -4.3, PARCELS, 4.3], ['hall', PARCELS, -4.3, HALL, 4.3], ['wait', HALL, -4.3, WAIT, 4.3], ['master', WAIT, -4.3, 17, 4.3]],
    doors: [{ x: -14.525, z: -4.15, yaw: PI, open: 1.9 }, { x: 6.0, z: -4.15, yaw: PI, open: 2.2, leaf: 'leaf_glazed' }, { x: 13.275, z: -4.15, yaw: PI, open: 1.7 }],
    lamps: [{ x: 7.9, y: 2.75, z: .6, power: 1.1, reach: 13 }, { x: 10.6, y: .5, z: .7, power: .75, reach: 7, color: [1, .36, .1], live: 1, size: .01, bare: true }, { x: -.5, y: 2.85, z: .2, power: 1.05, reach: 13 }, { x: -9.2, y: 2.75, z: .4, power: 1.05, reach: 12 }],
    rooms: [{ id: 'wait', x: 7.9, z: 0, hx: 3.2, hz: 3.4 }, { id: 'hall', x: -.5, z: 0, hx: 4, hz: 3.4 }, { id: 'parcels', x: -9.2, z: 0, hx: 3.4, hz: 3.4 }, { id: 'lamps', x: -15, z: 0, hx: 1.4, hz: 3.2 }, { id: 'master', x: 14.2, z: 0, hx: 1.8, hz: 3.2 }], finds: [[-15.9, .6], [15.4, 2.2]], lits: ['a'],
    insides: { a: [
      // the lamp room: shelves of hand lamps (drawn in build/rail.mjs)
      { x: -16.45, z: .3, hx: .24, hz: 3, h: 2 }, B('workbench', 'z', -13.1, 1.4, -1, { w: 2.2 }), S('bucket', -14.0, 3.5, 0), S('barrel', -16.2, -3.4, 0),
      // parcels: a counter with its gap, sacks, the scales; the wall cabinet hangs at (-12.9, -1.4)
      S('counter', -8.4, .3, 0, { w: 4.2 }), S('scales', -9.4, .3, 0, { y: .96 }), S('crates', -12.1, 1.9, PI / 2), S('sacks', -6.3, 3.4, .1), S('boxes', -11.9, 3.4, .1), S('sacks', -11.9, -3.5, .2), S('trolley', -6.4, 1.7, .3), B('shelves_bare', 'z', PARCELS - .08, -.55, -1, { w: 1.6 }), S('suitcase', -7.4, .35, .2, { y: .96 }),
      // the ticket hall: a bench round it, the board over the way to the trains
      B('bench_back', 'x', 4, -3.5, -1, { w: 1.9 }), B('bench_back', 'x', 4, 2.6, -1, { w: 1.9 }), { x: 2.6, z: -3.72, hx: .9, hz: .24, h: 1.1 }, B('clock_wall', 'z', HALL - .08, -2.4, -1, { y: 2.55 }), S('suitcase', -2.6, 2.7, 1.2), S('bench_back', 1.9, .5, -PI / 2, { w: 2.4 }), S('bench_back', 2.52, .5, PI / 2, { w: 2.4 }), S('suitcase', 1.0, 1.2, .4), S('suitcase', 1.15, -.2, 1.5),
      // the waiting room: chairs drawn up to a fire somebody has fed not an hour ago
      { x: 11.28, z: .7, hx: .26, hz: 1, h: 1.4 }, B('bench_back', 'x', 4, 6.3, -1, { w: 2.4 }), B('bench_back', 'x', 4, 9.3, -1, { w: 2.4 }), B('bench_back', 'x', -4, 8.85, 1, { w: 2.6 }), S('table_long', 7.4, .9, .06, { w: 1.6 }), S('armchair', 9.75, 1.95, 2.0), S('chair', 9.7, -.7, 1.2), S('teapot', 7.2, .9, .3, { y: .74 }), S('cups', 7.7, .95, 0, { y: .74 }), S('rug', 9.6, .7, PI / 2, { w: 2.2 }), B('pictures', 'z', HALL + .08, 1.4, 1), S('newspapers', 6.3, 3.7, 0, { y: .43 }), S('suitcase', 5.0, 3.3, PI / 2), S('pictures', 11.42, .7, -PI / 2, { y: 1.75 }),
      // the master's office
      S('desk_office', 14.5, 1.6, PI), S('telephone', 14.1, 1.6, 0, { y: .76 }), S('desk_lamp', 15, 1.7, 0, { y: .76 }), S('chair_office', 14.5, .8, .4), B('safe', 'z', 16.7, 3.4, -1), B('filing', 'z', WAIT + .08, 1.2, 1, { w: .96 }), B('coat_hooks', 'z', WAIT + .08, -1.2, 1), B('bench', 'z', 16.7, -2.2, -1, { w: 1.3 })
    ] }
  });
  const posts = [-16.2, -10.8, -5.4, 0, 5.4, 10.8, 16.2];
  // Over the platform: its front to -z like the building's back; the wall at z = 0, the columns at z = -4.2. What stands against the wall under it is its own.
  P.part('rail_canopy', { size: [34.6, 4.7, 6.3], far: 340, keep: 0, solid: [...posts.map(x => ({ x, z: -4.2, r: .13, h: 3.4 })), { x: -5.9, z: -.32, hx: .3, hz: .28, h: 1.7 }, { x: -12.9, z: -.34, hx: .9, hz: .3, h: .84 }], roof: { z: -3, hx: 17.2, hz: 3, h: 3.3 } });
  P.part('rail_canopy_lit', { size: [34.6, 4.7, 6.3], far: 380, keep: 0, shadow: false, hangs: true });
  P.part('rail_edge', { size: [16, .12, .9], far: 170, ...ground });                              // the platform's edge: worn stone, a white line; the track at +z
  P.part('rail_barrow', { size: [2.6, 1.55, 1.3], far: 110, solid: { hx: 1.1, hz: .5, h: 1.1 } });  // a luggage trolley, loaded, nobody at its handle
  // A dial of .9 m on a bracket, two-faced: hands at z = +-.13; the big one in the gable is the building's own (its hands: scale 1.75).
  P.part('rail_clock', { size: [1.02, 1.5, .4], far: 150, keep: 0, hangs: true });
  P.part('rail_clock_glow', { size: [.9, .9, .3], far: 220, keep: 0, shadow: false, hangs: true });
  P.part('rail_clock_hands', { size: [.5, .7, .02], far: 150, keep: 0, shadow: false, hangs: true });      // (0, 0, 0) the dial's middle; eight minutes to two

  /* ---------------------------------------------------------------- the motorway */
  P.part('road_mid', { size: [16, .86, 2.3], far: 200, keep: 0, solid: { hx: 8, hz: .22, h: .78 } });
  P.part('road_rail', { size: [16, .78, .5], far: 170, keep: 0, solid: { hx: 7.9, hz: .13, h: .72 } });
  P.part('road_gantry', { size: [1.7, 8.8, 12.9], far: 400, keep: 1, solid: [{ z: -12.4, r: .3, h: 6.4 }, { z: -6.2, hx: .4, hz: 6.2, y0: 5.7, h: 8.6 }] });
  P.part('road_phone', { size: [.5, 1.75, .5], far: 170, solid: { r: .2, h: 1.7 } });
  P.part('road_phone_glow', { size: [.5, 1.75, .5], far: 260, keep: 0, shadow: false, hangs: true });
  // Tractor at its trailer's flank. (0, 0) is where they are joined.
  P.part('road_jack', { size: [17, 3.9, 8.2], far: 360, keep: 5, solid: [{ x: -3.85, z: .62, yaw: .16, hx: 5.4, hz: 1.24, h: 3.7 }, { x: .76, z: -1.63, yaw: 1.137, hx: 2.7, hz: 1.2, h: 2.9 }] });
  P.part('road_jack_lights', { size: [17, 3.9, 8.2], far: 420, keep: 0, shadow: false, hangs: true });

  /* ---------------------------------------------------------------- the services */
  // One long room under a folded roof, glass to the road, built in the year everybody was to have a car.
  P.house('road_canteen', {
    w: 19, d: 9.4, h: 3, storeys: 1, cell: -2.6, tall: 3.3, eaves: 3.3, size: [20.6, 5.2, 11.4], far: 380, farIn: 70,
    out: [
      ['x', 4.55, -9.5, 9.5, .3, [[-7.6, 2.5, .5, 2.5, 'open'], [-4.8, 2.5, .5, 2.5, 'open'], [-2.3, 1.5, 0, 2.4, 'arch'], [.2, 2.5, .5, 2.5, 'open'], [3, 2.5, .5, 2.5, 'open'], [6.9, 1.2, 1.1, 2.4, 'pane']]],
      ['x', -4.55, -9.5, 9.5, .3, [[-6.4, 1.6, 1.3, 2.4, 'pane'], [.4, 1.6, 1.3, 2.4, 'pane'], [7.6, .95, 0, 2.05, 'door']]], ['z', -9.35, -4.4, 4.4, .3, [[1.6, 2.4, .5, 2.5, 'open'], [-2.6, 1, 0, 2.1, 'arch']]], ['z', 9.35, -4.4, 4.4, .3, [[1.2, 1.2, 1.2, 2.2, 'pane']]]],
    in: [['z', 4.9, -4.4, 4.4, .14, [[-3.2, .95, 0, 2.05, 'arch'], [.6, 2.2, 1, 2, 'open']]]], zones: [['eat', -9.5, -4.7, 4.9, 4.7], ['cook', 4.9, -4.7, 9.5, 4.7]],
    doors: [{ x: 8.075, z: -4.55, yaw: PI, open: 1.9, leaf: 'leaf_steel' }], lamps: [{ x: -5.6, y: 2.8, z: .3, color: [.86, 1, .82], power: 1, reach: 11, live: 1, bare: true }, { x: 1.4, y: 2.8, z: .3, color: [.86, 1, .82], power: 1.05, reach: 11, bare: true }, { x: 7.2, y: 2.8, z: .2, color: [.86, 1, .82], power: .6, reach: 8, bare: true }],
    rooms: [{ id: 'eat', x: -2.4, z: 0, hx: 6.2, hz: 3.8 }, { id: 'cook', x: 7.2, z: 0, hx: 1.6, hz: 3.4 }], finds: [[3.6, -3.4], [8.5, 2.9]], lits: ['a'],
    insides: { a: [B('counter_glass', 'x', -3.1, .4, 1, { w: 6 }), S('till', 2.9, -2.8, 0, { y: 1.16 }), S('teapot', -1.4, -2.8, .4, { y: 1.16 }), B('shelves_jars', 'x', -4.4, -1.6, 1, { w: 2.4 }), B('shelves_tins', 'x', -4.4, 2.6, 1, { w: 2.4 }),
      ...[[-7.6, 3.1], [-4.9, 3.3], [.3, 3.2], [2.9, 3.0], [-6.4, .2], [1.2, .4]].flatMap(([x, z], i) => [S('cafe_table', x, z, i * .3), S(i === 3 ? 'chair_down' : 'chair', x - .72, z + .05, PI / 2 + .15 * (i % 3 - 1), { soft: true }), S('chair', x + .7, z - .04, -PI / 2 + .2 * (i % 2), { soft: true }), S(i % 2 ? 'plates' : 'cups', x, z, i, { y: .74 })]), B('jukebox', 'z', -9.2, -.6, 1), S('box', -8.6, -3.6, .3),
      B('cooker', 'z', 9.2, -1.6, -1), B('cooker', 'z', 9.2, -.9, -1), B('fridge', 'z', 9.2, 3.2, -1), B('sink', 'z', 9.2, 1.2, -1), B('unit', 'z', 4.97, .6, 1, { w: 2.4 }), S('pans', 5.3, .8, 1.5, { y: .9 }), S('sacks', 5.6, 3.6, .2), S('crates', 8.4, 3.9, 0) ] }
  });
  // Two islands with two pumps each under a slab on four thin legs, and beside it a tall sign that shows nothing.
  P.part('road_pumps', { size: [17.5, 9.4, 8.6], far: 400, keep: 5, roof: { hx: 6.6, hz: 4, h: 4.4 }, solid: [...[-1, 1].flatMap(e => [-1, 1].map(f => ({ x: e * 4.6, z: f * 2.1, r: .13, h: 4.4 }))), ...[-1, 1].map(f => ({ z: f * 2.1, hx: 1.7, hz: .36, h: 1.7 })), { x: 9.6, z: 0, r: .2, h: 9 }] });
  P.part('road_pumps_lit', { size: [17.5, 9.4, 8.6], far: 440, keep: 0, shadow: false, hangs: true });
  P.RAILWAY = Object.freeze({ COACH, posts, pitch: 20.2, track: 2.2, WEST, PARCELS, HALL, WAIT });
  return P;
});
