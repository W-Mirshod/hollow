// The Folded Town: the drowned streets and the waterworks. Shapes: scripts/town/build/flood.mjs. How they are set out, the
// depth of the water and the waterworks' ground: lands-flood.js.
//
// The streets need few shapes of their own: they are the terraces' houses, let down into the water (the ground IS its
// surface: y 0). What the water did to them is a skin of its own, set over the house at the same place:
//   floo_tide_a b e shop pub    slime and scum up to the tide mark, on the walls of terr_a.. and c.. (a), b.., e.., shop.., high_pub
//   floo_sheet                  6.4 x 8.6 m of black water for a room (the open ground mirrors the sky; a room must not)
// Afloat, their y 0 the water's surface:  floo_drift_a (a kitchen's things), _b (a parlour's), floo_rope (from a door to a
// boat's nose: part 'boat_row' at y -.12), floo_lantern (on its pole in a boat's stern) and its _glow
//   floo_plank     4.8 m of gangway along a front, knee high over the water      floo_raft    6 m of pontoon, ropes on both sides
//   floo_rail      8 m of the railing round deep water                           floo_pump    a fire pump and its hoses
//   floo_weir      a sill, a gantry, and the water held up behind it
//
// The waterworks. Everything of the engine house is in its own metres, its front door toward +z:
//   wat_hall, wat_hall_in, wat_hall_lit     34 x 15 m, and the valve room at its flank (+x, far end)
//   wat_engine       what stands still of a beam engine. What moves are parts by themselves, their (0, 0, 0) the point they
//                    turn about: wat_beam (its bearing), wat_flywheel (its shaft), wat_rod (hangs from the beam's end, 3.7 m
//                    down to the crank pin), wat_lever (the switch on the board: 0 off, tilted 1.9 in)
//   P.WATERWORKS (lands-flood.js) says where they are in the world, and how they stand at any moment.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-terrace.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, { stuff: S, backto: B, onto } = P, w1 = (x, z, hx, hz, h, more) => ({ x, z, hx, hz, h, ...more });

  /* ---------------------------------------------------------------- the drowned streets */
  const skin = (id, w, d) => P.part('floo_tide_' + id, { size: [w, 1.5, d], far: 190, keep: 0, shadow: false });
  skin('a', 13.1, 8.9); skin('b', 13.1, 10); skin('e', 6.6, 8.9); skin('shop', 9.7, 9.7); skin('pub', 13.1, 11.7);
  P.part('floo_sheet', { size: [6.4, .02, 8.6], far: 60, keep: 0, shadow: false });
  P.part('floo_drift_a', { size: [3.4, .6, 2.8], far: 70, keep: 1.2, shadow: false }); P.part('floo_drift_b', { size: [3.4, .6, 2.8], far: 70, keep: 1.2, shadow: false });
  P.part('floo_rope', { size: [.2, .8, 2.2], far: 60, keep: 0, shadow: false, hangs: true });
  P.part('floo_lantern', { size: [.3, 1.6, .3], far: 90, keep: 0 }); P.part('floo_lantern_glow', { size: [.3, 1.6, .3], far: 160, keep: 0, shadow: false, hangs: true });
  P.part('floo_plank', { size: [4.8, .6, .6], far: 110, solid: { hx: 2.4, hz: .26, h: .5 } });
  P.part('floo_raft', { size: [6, 1.1, 2.6], far: 150, keep: 0, solid: [{ z: -1.2, hx: 3, hz: .06, h: .95 }, { z: 1.2, hx: 3, hz: .06, h: .95 }] });
  P.part('floo_rail', { size: [8, .95, .3], far: 170, keep: 0, solid: { hx: 4, hz: .1, h: .85 } });
  P.part('floo_pump', { size: [3.4, 1.6, 3.2], far: 130, solid: { x: 0, z: 0, hx: 1.25, hz: .55, h: 1.3 } });
  P.part('floo_weir', { size: [14, 2.9, 8], far: 260, keep: 7.4, solid: [{ z: -1.2, hx: 7, hz: 2.8, h: .9 }, { x: -6.7, z: .6, hx: .35, hz: 3.4, h: 1.3 }, { x: 6.7, z: .6, hx: .35, hz: 3.4, h: 1.3 }] });

  /* ---------------------------------------------------------------- the engine house */
  // Walls of brick two feet thick, round-headed windows (their solid hole goes up to the crown), the valve room at the flank.
  const HX = 7.5, HZ = 17, EAVES = 8.4, SPAN = [-13.2, -7.9, -2.6, 2.7, 8, 13.3], tall = u => [u, 1.9, 1.75, 6.6, 'pane'], moon = u => [u, 1.9, 5.05, 6.9, 'pane'];
  const HALL = {
    w: HX * 2, d: HZ * 2, h: EAVES, eaves: EAVES, storeys: 1, up: [],
    out: [
      ['x', 16.75, -7.5, 7.5, .5, [[0, 2.4, 0, 2.3, 'door'], [-4.75, 1.7, 1.75, 6.3, 'pane'], [4.75, 1.7, 1.75, 6.3, 'pane']]], ['x', -16.75, -7.5, 7.5, .5, [[-5.3, 1.5, 2.6, 6.3, 'pane'], [5.3, 1.5, 2.6, 6.3, 'pane']]],
      ['z', -7.25, -16.5, 16.5, .5, SPAN.map(tall)], ['z', 7.25, -16.5, 16.5, .5, [[-11.5, 1.3, 0, 2.3, 'arch'], ...SPAN.map((u, i) => i < 2 ? moon(u) : tall(u))]]
    ],
    // the valve room, x 7.5 to 14.5
    side: [['x', -16.35, 7.5, 14.5, .3, [[11, 1.5, 1.3, 3, 'pane']], { side: -1, top: 3.7 }], ['x', -6.65, 7.5, 14.5, .3, [[11, 1.5, 1.3, 3, 'pane']], { side: 1, top: 3.7 }], ['z', 14.35, -16.2, -6.8, .3, [[-9.2, 1.14, 0, 2.17, 'door'], [-13.4, 1.6, 1.3, 3, 'pane']], { side: 1, top: 3.7 }]],
    posts: [-10.5, -5.25, 0, 5.35, 10.7], postX: 5.55, engines: [{ x: -.35, z: 7.4 }, { x: -.35, z: -5.4 }], board: { z: -15.9, w: 5.6, h: 2.9 }, lever: { x: 0, y: 1.42, z: -15.55 }
  };
  P.part('wat_hall', { size: [15, 14.4, 34], far: 420, keep: 18, roof: [{ hx: 7.4, hz: 16.9, h: 8.3 }, { x: 11, z: -11.5, hx: 3.4, hz: 4.8, h: 3.5 }], solid: [...HALL.out.flatMap(o => P.wallSolids(o, EAVES)), ...HALL.side.flatMap(o => P.wallSolids(o, 3.7))] });
  P.part('wat_hall_in', { size: [21, 8.4, 33], far: 80, keep: 0, shadow: false, solid: [
    ...HALL.posts.flatMap(z => [-1, 1].map(e => ({ x: e * HALL.postX, z, r: .1, h: 4.3 }))), w1(0, HALL.board.z - .1, HALL.board.w / 2 + .1, .28, 2.9), w1(-6.75, .2, .24, 1.7, 1.1), w1(6.72, 5.35, .26, 1.1, .5), w1(6.7, 10.6, .3, 1.2, .9),
    // valve room: the header main along the far wall and its three risers, a bench of tools by the window
    w1(11.2, -15.45, 2.9, .42, 1.6), w1(9.2, -14.6, .4, .45, 1.5), w1(11.2, -14.6, .4, .45, 1.5), w1(13.2, -14.6, .4, .45, 1.5), w1(9.3, -7.15, 1.1, .32, .9)
  ] });
  P.part('wat_hall_lit', { size: [15, 7, 34], far: 420, keep: 0, shadow: false, hangs: true });
  P.part('wat_engine', { size: [3.6, 5.7, 9.6], far: 85, shadow: false, solid: [w1(0, .1, 1.2, 4.4, 5), w1(1.62, -3.3, .42, 2.5, 3.6)] });
  P.part('wat_beam', { size: [.6, 1.3, 7.2], far: 85, keep: 0, shadow: false, hangs: true }); P.part('wat_flywheel', { size: [.5, 4.7, 4.7], far: 85, keep: 0, shadow: false, hangs: true });
  P.part('wat_rod', { size: [.4, 4, .4], far: 85, keep: 0, shadow: false, hangs: true }); P.part('wat_lever', { size: [.4, .75, .3], far: 60, keep: 0, shadow: false, hangs: true });
  P.part('wat_lamp', { size: [.7, 3.4, .7], far: 90, keep: 0, shadow: false, hangs: true }); P.part('wat_lamp_glow', { size: [.7, .5, .7], far: 160, keep: 0, shadow: false, hangs: true });

  /* ---------------------------------------------------------------- its grounds */
  P.part('wat_tower', { size: [7, 31, 7], far: 1500, macro: true, keep: 4, solid: { hx: 3, hz: 3, h: 26 } });
  P.part('wat_bed', { size: [16, .9, 13], far: 220, keep: 0, solid: [w1(0, -6.2, 8, .3, .5), w1(0, 6.2, 8, .3, .5), w1(-7.7, 0, .3, 6, .5), w1(7.7, 0, .3, 6, .5), w1(5.2, 6.2, .3, .3, .9)] });
  P.part('wat_fence', { size: [8, 2.1, .4], far: 220, keep: 0, solid: { hx: 4, hz: .14, h: 2 } });
  P.part('wat_gate', { size: [5.6, 3.9, 3], far: 240, keep: 0, solid: [w1(-2.45, 0, .36, .36, 3), w1(2.45, 0, .36, .36, 3), w1(-2, -1.1, .06, 1.05, 2, { yaw: .2 })] });
  P.part('wat_pipes', { size: [4.2, 1.3, 2.4], far: 140, solid: { hx: 2, hz: 1.05, h: 1.1 } });

  /* ---------------------------------------------------------------- the superintendent's office */
  // One room and a lobby; he kept the books of the town's water, and left the lamp on.
  {
    const w = 7.4, d = 5.8, X = w / 2 - .15, Z = d / 2 - .15;
    P.house('wat_office', {
      w, d, h: 2.8, storeys: 1, tall: 3.2, eaves: 3.2, size: [7.9, 6.2, 6.4], far: 420, up: [],
      out: [['x', Z, -w / 2, w / 2, .3, [[-2.35, .95, 0, 2.05, 'door'], [1.2, 1.9, .85, 2.3, 'open']]], ['x', -Z, -w / 2, w / 2, .3, [[1.6, 1.1, 1, 2.2, 'pane']]], ['z', -X, -Z + .15, Z - .15, .3, [[-.6, 1, 1, 2.2, 'pane']]], ['z', X, -Z + .15, Z - .15, .3, []]],
      in: [['z', -1.35, -Z + .15, Z - .15, .12, [[.7, .95, 0, 2.05, 'arch']]]], zones: [['lobby', -w / 2, -d / 2, -1.35, d / 2], ['room', -1.35, -d / 2, w / 2, d / 2]],
      doors: [{ x: -2.8, z: Z, yaw: 0, leaf: 'terr_leaf_green', open: -1.9 }], lamps: [{ x: 1.15, y: 2.2, z: .1, reach: 11, power: 1 }], rooms: [{ id: 'room', x: .4, z: .2, hx: 1.2, hz: 1.4 }], finds: [[2, 1.1]],
      insides: { a: [
        S('desk_office', 1.35, 1.0, PI), S('chair_office', 1.4, 1.85, PI + .3), B('fireplace', 'z', X - .15, -.4, -1), onto(B('fireplace', 'z', X - .15, -.4, -1), 'clock', 0, 0),
        B('shelves_files', 'x', -Z + .15, .1, 1, { w: 1.8 }), B('filing', 'x', -Z + .15, 2.75, 1, { w: .96 }), S('armchair', 2.6, -1.3, -2.1), B('safe', 'z', -1.29, -1.9, 1), B('pictures', 'z', -1.29, -.55, 1), S('rug', 1.5, -.2, .05),
        B('coat_hooks', 'z', -X + .15, 1.1, 1), S('umbrella_stand', -3.2, .3, 0), B('sink', 'x', -Z + .15, -2.5, 1), B('unit', 'z', -X + .15, -1.4, 1, { w: .7 }), onto(B('unit', 'z', -X + .15, -1.4, 1, { w: .7 }), 'kettle', 0, 0), S('shoes', -1.65, 2.2, -PI / 2)
      ] }, lits: ['a']
    });
  }
  P.WAT = Object.freeze({ HALL, HX, HZ, EAVES, PIVOT: 5.25, SHAFT: 1.55, ARM: 3.3, CRANK: .8 });
  return P;
});
