// The Folded Town: factories, sheds, the gasworks: what they are put together from. Shapes: scripts/town/build/works.mjs.
//
// A hall is a chain of bays, 8 m long and 18 deep, that runs along its own x and looks to +z; at either end a wall that is a
// part of its own. lands-works.js puts them together (P.workHall).
//   work_shed _d _e     saw-tooth shed: a bay with high windows; one with a sliding door 2.8 m wide in its front; the end wall
//                       (it runs along its own x, looks to +z, and has a doorway in its middle)
//   work_mill _d _e _t  mill of four storeys, its ground floor open to all; _t the hoist tower that stands before a _d
//   work_ware _d _e     corrugated warehouse; the doorway in its end lets a lorry in
//   <hall>_lit          what glows in the windows of one bay while its lamps burn
// What stands in a hall comes in lengths of 16 m (two bays), any of them in any hall: the way along the middle is 2.8 m wide,
// columns stand 4.4 m either side of it, and to the doors of the front (4 m either way of its middle) nothing is in the way.
//   work_looms          machines under dust sheets, shafts and belts · work_forge (its fire: work_forge_lit) · work_bottling ·
//   work_slaughter      tiled stalls, aprons on their pegs; work_hooks: 4 m of overhead rail with empty hooks that sway · work_racks
// For whoever makes things move: work_hooks (hangs from y 3.1), work_bell (the gasholder's bell: may rise and sink by 3 m within
// work_holder), work_crane's load, P.WORKS.VENTS: where parts let off steam, P.WORKS.WHERE: where fires burn in them, in their own metres.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./parts-stuff.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, BAY = 8, DEEP = 18, T = .36, Z = DEEP / 2 - T / 2, FAR = 420, IN = 90, { stuff: S, backto: B, onto } = P;
  const box = (x, z, hx, hz, h, y0) => y0 ? { x, z, hx, hz, h, y0 } : { x, z, hx, hz, h };
  const part = (name, size, solid, o = {}) => P.part(name, { size, solid, far: FAR, ...o }), ground = { keep: 0, shadow: false };

  /* ---------------------------------------------------------------- halls */
  // Holes as in plans.js: [middle, width, sill, head, kind]. Everything the builder cuts and the rules let through is written here.
  const SHED = { top: 4.4, tooth: 1.75, inside: 4.1, wide: [[-2, 1.7, 1.9, 3.55, 'pane'], [2, 1.7, 1.9, 3.55, 'pane']], door: [0, 2.8, 0, 3.1, 'arch'], beside: [[-2.85, 1.1, 1.9, 3.55, 'pane']], end: [0, 1.7, 0, 2.5, 'arch'], endWide: [[-5.6, 1.7, 1.9, 3.55, 'pane'], [5.6, 1.7, 1.9, 3.55, 'pane']] };
  const FLOORS = [4.2, 8, 11.8, 15.6], MILL = { top: 15.6, floors: FLOORS, wide: [[-2.6, 1.5, 1.25, 3.4, 'pane'], [0, 1.5, 1.25, 3.4, 'pane'], [2.6, 1.5, 1.25, 3.4, 'pane']], door: [0, 2.4, 0, 2.9, 'arch'], beside: [[-2.6, 1.5, 1.25, 3.4, 'pane'], [2.6, 1.5, 1.25, 3.4, 'pane']], end: [0, 1.7, 0, 2.5, 'arch'], endWide: [[-6.2, 1.5, 1.25, 3.4, 'pane'], [6.2, 1.5, 1.25, 3.4, 'pane']] };
  const WARE = { top: 5.2, ridge: 8.3, foot: .95, wide: [], door: [0, 3, 0, 3.7, 'arch'], beside: [], end: [0, 4, 0, 4.1, 'arch'], endWide: [] };
  const posts = (xs, z = 4.4, r = .13, h = 4.1) => xs.flatMap(x => [-z, z].map(q => ({ x, z: q, r, h })));
  function hall(name, plan, columns, roofed, tall) {
    const wall = (z, holes) => P.wallSolids(['x', z, -BAY / 2, BAY / 2, T, holes], plan.top), roof = { hx: BAY / 2 + .06, hz: DEEP / 2 - .05, h: roofed };
    part(name, [BAY, tall, DEEP + .5], [...wall(Z, plan.wide), ...wall(-Z, plan.wide), ...columns], { keep: 0, roof });
    part(name + '_d', [BAY + .9, tall, DEEP + .5], [...wall(Z, [plan.door, ...plan.beside]), ...wall(-Z, plan.wide), ...columns], { keep: 0, roof });
    part(name + '_e', [DEEP + .2, name === 'work_mill' ? 18.4 : tall, name === 'work_mill' ? 1.65 : .6], P.wallSolids(['x', 0, -DEEP / 2, DEEP / 2, T, [plan.end, ...plan.endWide]], plan.top), { keep: 0 });
    part(name + '_lit', [BAY, plan.top, DEEP + .5], null, ground);
  }
  hall('work_shed', SHED, posts([-4]), 7, 6.4); hall('work_mill', MILL, posts([-4, 0]), 15.5, 17.4); hall('work_ware', WARE, [], 8.8, 8.5);
  // The hoist tower: one walks through its foot into the mill. Its back stands against the mill's front.
  part('work_mill_t', [7.2, 24, 8.9], [...P.wallSolids(['x', 3, -3.2, 3.2, .4, [[0, 2.4, 0, 3, 'arch']]], 21), box(-3, 0, .2, 3.2, 21), box(3, 0, .2, 3.2, 21)], { keep: 0, macro: true, far: 700, roof: { hx: 3.1, hz: 3.3, h: 20 } });

  /* ---------------------------------------------------------------- what stands in them */
  const inside = (name, h, solid, o = {}) => part(name, [16, h, 17.2], solid, { far: IN, keep: 0, shadow: false, ...o });
  // (front rows leave the way to the doors at x = -4 and 4 free)
  const FRONT = [[-6.9, .85], [0, 2.4], [6.9, .85]], BACK = [[-4, 3.3], [4, 3.3]], rows = (zf, zb, hz, h) => [...zf.flatMap(z => FRONT.map(([x, hx]) => box(x, z, hx, hz, h))), ...zb.flatMap(z => BACK.map(([x, hx]) => box(x, z, hx, hz, h)))];
  inside('work_looms', 3.9, rows([2.6, 6.6], [-2.6, -6.6], .62, 1.45));
  inside('work_racks', 3.9, rows([2.5, 6.6], [-2.5, -6.6], .62, 3.4));
  inside('work_bottling', 4.1, [box(0, -2.7, 7, .4, 1.1), box(0, -6.2, 7, .4, 1.1), { x: 5.6, z: -4.45, r: 1.35, h: 2.1 }, box(0, 2.9, 2.2, 1, 1.5), box(0, 6.6, 2.4, 1.1, 2.1), box(-6.9, 6.4, .85, 1.5, 2.1), box(6.9, 3.2, .85, .9, 1.2)]);
  inside('work_forge', 7.2, [box(-4.9, -6.6, 1.9, 1.6, 4), box(1, -6.9, 1.3, 1.2, 2.2), box(5.6, -5.4, .9, .8, 2.9), box(-4.6, -2.6, .3, .3, .8), box(-1.6, -3.4, .3, .3, .8), box(1.6, -3, 1, .45, .75), box(0, 6.9, 2.4, .5, .95), { x: -.4, z: 2.7, r: .75, h: 1.6 }, box(6.9, 6.2, .8, 1.6, 1), box(-7, 3.4, .75, .7, 1.7)]);
  part('work_forge_lit', [16, 2, 17.2], null, { ...ground, far: IN + 40 });
  inside('work_slaughter', 3.9, [...[-6.6, -2.2, 2.2, 6.6].map(x => box(x, -6.9, .09, 1.7, 1.95)), box(0, 6.1, 1.3, .6, .95), box(-7, 5.9, .7, 1, 1.1), box(6.9, 5.2, .7, 1.1, 1.95)]);
  part('work_hooks', [4, 1.3, .5], null, { far: 70, keep: 0, shadow: false });
  part('work_lamp', [.42, 1.5, .42], null, { far: 90, ...ground }); part('work_lamp_lit', [.42, .4, .42], null, { far: 140, ...ground });
  const WHERE = { work_forge: [{ x: -4.9, y: 1.1, z: -4.2 }], work_boiler: [{ x: -.18, y: 1.3, z: 1.5 }] };

  /* ---------------------------------------------------------------- small houses */
  // The gatehouse: one goes in from the street and out into the works, past the clock and the rack with everybody's card.
  P.house('work_gatehouse', {
    w: 5.6, d: 4.6, h: 2.7, storeys: 1, tall: 2.9, far: 340, size: [6, 4.4, 5],
    out: [['x', 2.15, -2.65, 2.65, .3, [[1.35, 1.7, .95, 2.15, 'open'], [-1.5, 1, 0, 2.05, 'door']]], ['x', -2.15, -2.65, 2.65, .3, [[-1.5, 1, 0, 2.05, 'door'], [1.4, 1.2, .95, 2.1, 'pane']]], ['z', -2.65, -2, 2, .3], ['z', 2.65, -2, 2, .3, [[0, 1.5, .95, 2.15, 'open']]]],
    doors: [{ x: -1.98, z: 2, yaw: 0, open: -1.8, leaf: 'leaf_glazed' }, { x: -1.02, z: -2, yaw: PI, open: -1.8, leaf: 'leaf_plank' }],
    lamps: [{ x: .6, y: 2.15, z: .1, reach: 10, power: .85 }], rooms: [{ id: 'room', x: 0, z: 0, hx: 2, hz: 1.5 }], finds: [[1.2, .6]], lits: ['a'],
    insides: { a: [B('table_long', 'x', 2, 1.35, -1, { w: 1.7 }), onto(B('table_long', 'x', 2, 1.35, -1, { w: 1.7 }), 'telephone', .5, 0), onto(B('table_long', 'x', 2, 1.35, -1, { w: 1.7 }), 'cups', -.4, 0), S('chair', 1.3, 1.05, .2, { soft: true }), B('filing', 'z', 2.5, -1.35, -1, { w: .96 }), B('clock_wall', 'x', -2, .2, 1), B('coat_hooks', 'x', 2, -.1, -1, { w: 1 })] }
  });
  // The weighbridge: a hut with glass on three sides beside its plate (its own +z side). Out by the back door, too.
  P.house('work_weigh', {
    w: 3.6, d: 2.8, h: 2.5, storeys: 1, tall: 2.6, far: 340, size: [8, 3, 7.4], roof: { hx: 1.75, hz: 1.35, h: 2.5 },
    out: [['x', 1.3, -1.7, 1.7, .2, [[-.55, 1.9, .95, 2.1, 'open'], [1.1, .95, 0, 2.05, 'door']]], ['x', -1.3, -1.7, 1.7, .2, [[1.1, .95, 0, 2.05, 'door']]], ['z', -1.7, -1.2, 1.2, .2, [[0, 1.4, .95, 2.1, 'open']]], ['z', 1.7, -1.2, 1.2, .2]],
    doors: [{ x: .64, z: 1.2, yaw: 0, open: -1.7, leaf: 'leaf_house' }], lamps: [{ x: -.2, y: 2.05, z: 0, reach: 9, power: .85 }], rooms: [{ id: 'room', x: 0, z: 0, hx: 1.2, hz: .8 }], finds: [[-.9, 0]], lits: ['a'],
    insides: { a: [S('table_small', -1.2, .75, 0), onto(S('table_small', -1.2, .75, 0), 'scales', 0, 0), S('stool', -.7, .2, 0, { soft: true }), onto(S('table_small', -1.2, .75, 0), 'newspapers', .1, .25), S('bucket', -1.3, -.95, 0)] }
  });

  /* ---------------------------------------------------------------- steam, gas, coal */
  part('work_boiler', [13.4, 9.6, 10.6], [...P.wallSolids(['x', 5, -6.5, 6.5, .36, [[-3.6, 2.4, 0, 2.9, 'arch'], [2.6, 1.6, 1.4, 3.2, 'pane']]], 5.6), ...P.wallSolids(['x', -5, -6.5, 6.5, .36, []], 5.6), ...P.wallSolids(['z', 6.5, -5, 5, .36, [[3, 1.5, 0, 2.3, 'arch']]], 5.6), ...P.wallSolids(['z', -6.5, -5, 5, .36, [[2.4, 1.6, 1.4, 3.2, 'pane']]], 5.6), box(1.4, -2.2, 4.4, 2.6, 3), box(-5.4, -3.4, .8, 1.3, 1)], { roof: { hx: 6.6, hz: 5.1, h: 8.4 } });
  part('work_chimney', [4.6, 38, 4.6], [box(0, 0, 2.3, 2.3, 5), { r: 1.9, h: 37.8 }], { far: 1500, macro: true });
  part('work_holder', [30.4, 22, 30.4], { r: 14.9, h: 1.3 }, { far: 1300, macro: true });
  part('work_bell', [27, 11, 27], { r: 13.5, h: 11 }, { far: 1300, macro: true });
  part('work_hopper', [21, 11, 5.4], [...[[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]].map(([x, z]) => box(x - 6.6, z, .2, .2, 5)), box(-6.6, 0, 2.5, 2.5, 10, 3.6), ...[1.6, 6.4].flatMap(x => [-1.05, 1.05].map(z => box(x, z, .12, .12, 3))), box(9.4, 0, 1, 1.3, 1.6)], { far: 700, macro: true });
  part('work_coal', [8.6, 2.6, 6.4], [box(0, -3, 4.3, .16, 2), box(-4.15, 0, .15, 3, 2), box(4.15, 0, .15, 3, 2), box(0, -1.1, 3.9, 1.6, 1.4)]);
  part('work_tanks', [19, 9.4, 10], [{ x: -4.6, r: 3.55, h: 8.2 }, { x: 4.6, r: 3.55, h: 8.2 }, box(0, 4.75, 9.3, .14, .9), box(0, -4.75, 9.3, .14, .9), box(-9.3, 0, .14, 4.8, .9), box(9.3, 0, .14, 4.8, .9)], { far: 700, macro: true });
  part('work_tank', [7.4, 3.5, 2.6], box(0, 0, 3.6, 1.15, 3.3));
  part('work_pumps', [9, 4.7, 5], [box(-4.1, 0, .16, .16, 4.4), box(4.1, 0, .16, .16, 4.4), box(0, 0, 2.6, .5, 1.5)], { roof: { hx: 4.4, hz: 2.4, h: 4.6 } });
  part('work_pipes', [16.4, 6.6, 2.15], [-7.2, 7.2].flatMap(x => [-.72, .72].map(z => box(x, z, .13, .13, 4.8))).concat(box(0, 0, 8.1, .8, 6.6, 4.8)), { keep: 0 });

  /* ---------------------------------------------------------------- yards */
  part('work_wall', [8.1, 2.85, .5], box(0, 0, 4.02, .15, 2.7), { far: 340 });
  part('work_gate', [8.3, 5.6, 3.5], [box(-3.55, 0, .5, .4, 3.2), box(3.55, 0, .5, .4, 3.2), box(-2.95, -1.5, .05, 1.35, 2.3), box(2.95, -1.5, .05, 1.35, 2.3), box(0, 0, 3.4, .1, 5.5, 4.5)], { far: 380 });
  part('work_dock', [17, 5.4, 3.7], [box(0, -.3, 8, 1.4, 1.15), box(0, .2, 8, 1.6, 4.5, 4)], { roof: { hx: 8, hz: 1.7, h: 4.2 } });
  part('work_crane', [4, 14.6, 15.5], [box(0, -3.2, 1.5, 2.4, 2.9), box(0, 5.9, .7, .7, 5.4, 4.6)], { far: 700, macro: true });
  part('work_scrap', [7, 2.9, 5.4], [{ x: -1.2, r: 2, h: 1.7 }, { x: 1.7, z: .3, r: 1.5, h: 1.3 }], { far: 260 });
  part('work_timber', [6.1, 1.75, 1.5], box(0, 0, 3, .7, 1.7), { far: 260 });
  part('work_kiln', [11, 7.2, 11], [], { far: 420, solid: [...Array.from({ length: 16 }, (_, i) => i).filter(i => i % 8 !== 0).map(i => ({ x: Math.sin(i / 16 * PI * 2) * 4.55, z: Math.cos(i / 16 * PI * 2) * 4.55, yaw: i / 16 * PI * 2, hx: .97, hz: .62, h: 4 })), ...[-1, 1].flatMap(s => [-1, 1].map(e => box(e * .92, s * 4.7, .24, .75, 4))), ...[-1, 1].map(s => box(0, s * 4.6, .7, .6, 4, 2.2)), box(-2.4, 0, .5, 1.5, 1.5), box(2.4, 0, .5, 1.5, 1.9)], roof: { hx: 3.6, hz: 3.6, h: 6.6 } });
  part('work_bricks', [4.2, 1.45, 1.6], box(0, 0, 2.05, .55, 1.35), { far: 200 });
  part('work_siding', [16, .3, 2.6], null, { far: 160, ...ground });

  const VENTS = { work_boiler: [{ x: 4.6, y: 9.6, z: -2.2 }], work_pipes: [{ x: 2.6, y: 5.3, z: .8 }], work_chimney: [{ x: 0, y: 38, z: 0, smoke: true }], work_kiln: [{ x: 0, y: 7.2, z: 0, smoke: true }], work_bottling: [{ x: 5.6, y: 2.2, z: -4.45 }] };
  P.WORKS = Object.freeze({ BAY, DEEP, T, Z, SHED, MILL, WARE, VENTS: Object.freeze(VENTS), WHERE, HOLDER: { r: 14.2, columns: 14, h: 21, bell: 13.4 } });
  return P;
});
