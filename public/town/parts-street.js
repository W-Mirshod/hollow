// The Folded Town: what stands along its streets. Shapes: scripts/town/build/street.mjs. The names are used by every land.
// Everything looks to +z: a lamp's arm, a kerb's road side, a box's door. What to know before setting one down:
//   lamps      '<lamp>_glow' goes at the same place, whileLit(the lamp's id). P.LAMPS (street.js) says where its light hangs.
//              lamp_wall and its glow have the wall at z = 0 and their foot at y = 0: place them at y 2.6
//   kerbs      the road's edge at z = .1 (kerb 8 m, kerb_long 16, kerb_short 2, kerb_drop 3.6, dropped for a gateway).
//              kerb_corner turns round a corner of 2 m, kerb_corner_wide of 4: the road to +x and +z, the pavement to -x and -z,
//              and (0, 0) is R / 2 from either edge
//   walls      2.4 m, in a row at 2.4: wall_low (stone coping, stubs of railings), _b (broken down in the middle), _c (render);
//              wall_high (broken glass on top), _b; piers for their ends and gateways: wall_pier, wall_high_pier
//   gates      gate_garden is one leaf, 1 m, its hinge at x = -.5: turn it to stand open. gate_yard is shut (solid),
//              gate_yard_open has its left leaf standing inward (-z) and 1.5 m free
//   wires      wire_span hangs from its ends (x -16 and 16) at y 1.4, 1 m lower in the middle: y = 6.7 between two pole_wire
//              32 m apart, turned along the row; wire_drop 12 m, for a house
//   leaning    bicycle, mattress_up lean toward -z
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const ground = { keep: 0, shadow: false };
  /* ---------- kerbs, lamps ---------- */
  P.part('kerb', { size: [8, .12, .86], far: 90, ...ground });
  P.part('kerb_long', { size: [16, .12, .86], far: 96, ...ground });
  P.part('kerb_short', { size: [2, .12, .86], far: 80, ...ground });
  P.part('kerb_drop', { size: [3.6, .12, .86], far: 80, ...ground });
  P.part('kerb_corner', { size: [2.34, .12, 2.34], far: 90, ...ground });
  P.part('kerb_corner_wide', { size: [4.34, .12, 4.34], far: 90, ...ground });
  const lamp = (name, h, z, r, far) => {
    P.part(name, { size: [.46, h, z], far, keep: .4, solid: { r, h: h - .2 } });
    P.part(name + '_glow', { size: [.46, h, z], far: far + 40, keep: 0, shadow: false, hangs: true });
  };
  lamp('lamp_post', 6.2, 1.9, .14, 340); lamp('lamp_steel', 6.15, 1.85, .11, 340); lamp('lamp_tall', 9.4, 3.2, .16, 380); lamp('lamp_old', 4.3, .5, .15, 300);
  P.part('lamp_post_dead', { size: [.4, 6.2, 1.9], far: 340, keep: .4, solid: { r: .14, h: 6 } });
  P.part('lamp_steel_dead', { size: [.4, 6.15, 1.85], far: 340, keep: .4, solid: { r: .11, h: 6 } });
  P.part('lamp_wall', { size: [.44, .96, .65], far: 200, keep: .4, hangs: true });
  P.part('lamp_wall_glow', { size: [.44, .96, .65], far: 240, keep: 0, shadow: false, hangs: true });
  /* ---------- bins, boxes ---------- */
  P.part('bin_wheel', { size: [.6, .84, .56], far: 90, solid: { r: .28, h: .8 } });            // a dustbin with its lid on
  P.part('bin_askew', { size: [.66, .9, .58], far: 90, solid: { r: .28, h: .8 } });            // so full that the lid will not shut
  P.part('bin_open', { size: [.9, .74, .64], far: 90, solid: { r: .28, h: .7 } });             // the lid leans on it
  P.part('bin_down', { size: [1.36, .58, 1.1], far: 90, solid: { x: -.12, hx: .36, hz: .26, h: .5 } });
  P.part('bin_street', { size: [.5, 1.1, .5], far: 90, solid: { r: .25, h: 1.05 } });
  P.part('bin_bags', { size: [1.45, .84, 1.1], far: 80, solid: { r: .5, h: .6 } });
  P.part('bin_bag', { size: [.65, .66, .6], far: 70 });
  P.part('pallet', { size: [1.2, .15, 1], far: 70 });
  P.part('box_wood', { size: [.94, .7, .6], far: 90, solid: { hx: .4, hz: .3, h: .65 } });
  P.part('drum', { size: [.6, .9, .6], far: 110, solid: { r: .3, h: .9 } });
  P.part('drum_b', { size: [.6, .9, .6], far: 110, solid: { r: .3, h: .9 } });
  P.part('skip', { size: [3.6, 2, 1.95], far: 220, solid: { hx: 1.8, hz: .9, h: 1.3 } });
  /* ---------- the street's own furniture ---------- */
  P.part('bench', { size: [1.8, .86, .56], far: 90, solid: { hx: .9, hz: .27, h: .8 } });
  P.part('bench_b', { size: [1.8, .86, .56], far: 90, solid: { hx: .9, hz: .27, h: .8 } });
  P.part('phone_box', { size: [.96, 2.42, 1.12], far: 220, solid: { hx: .47, hz: .47, h: 2.4 } });
  P.part('phone_box_glow', { size: [.96, 2.42, .96], far: 260, keep: 0, shadow: false, hangs: true });
  P.part('post_box', { size: [.52, 1.6, .52], far: 160, solid: { r: .25, h: 1.6 } });
  P.part('hydrant', { size: [.32, .78, .34], far: 80, solid: { r: .15, h: .75 } });
  P.part('bus_shelter', { size: [3.7, 2.52, 1.56], far: 220, solid: [{ z: -.7, hx: 1.8, hz: .06, h: 2.4 }, { x: -1.76, z: -.2, hx: .05, hz: .52, h: 2.4 }, { x: .1, z: -.42, hx: 1.5, hz: .16, h: .48 }], roof: { hx: 1.8, hz: .75, h: 2.35 } });
  P.part('bus_stop', { size: [.55, 2.76, .18], far: 140, solid: { r: .06, h: 2.7 } });
  P.part('bollard', { size: [.26, 1, .26], far: 90, solid: { r: .13, h: 1 } });
  P.part('junction_box', { size: [1.1, 1.4, .42], far: 120, solid: { hx: .54, hz: .21, h: 1.4 } });
  P.part('planter', { size: [1.4, .9, 1.4], far: 120, solid: { r: .68, h: .62 } });
  P.part('traffic_light', { size: [.46, 3.38, .42], far: 240, solid: { r: .09, h: 3.3 } });
  P.part('traffic_light_glow', { size: [.46, 3.38, .42], far: 340, keep: 0, shadow: false, hangs: true });
  P.part('sign_round', { size: [.62, 2.56, .16], far: 140, solid: { r: .05, h: 2.5 } });        // a red ring
  P.part('sign_round_b', { size: [.62, 2.56, .2], far: 140, solid: { r: .05, h: 2.5 } });       // plain blue, its pole knocked askew
  P.part('sign_street', { size: [1.2, .94, .1], far: 90, solid: { hx: .56, hz: .05, h: .9 } });
  P.part('manhole', { size: [.85, .03, .85], far: 60, ...ground });
  P.part('drain', { size: [.5, .03, .4], far: 45, ...ground });
  /* ---------- walls, fences, gates ---------- */
  const run = (name, h, d, far, solid = d / 2) => P.part(name, { size: [2.42, h, d + .06], far, solid: { hx: 1.2, hz: solid, h: h - .04 } });
  run('railing', 1.18, .06, 130, .05); run('railing_b', 1.18, .07, 130, .05); run('fence_panel', 1.84, .12, 200, .06); run('fence_sheet', 2.14, .24, 220, .08);
  run('wall_low', .92, .23, 160, .12); run('wall_low_c', .88, .23, 160, .12); run('wall_high', 2.22, .27, 260, .13);
  P.part('fence_panel_b', { size: [2.42, 1.84, .26], far: 200, solid: { hx: 1.2, hz: .07, h: 1.7 } });
  P.part('wall_low_b', { size: [2.42, .92, 1.7], far: 160, solid: { hx: 1.2, hz: .12, h: .5 } });
  P.part('wall_high_b', { size: [2.42, 2.16, 1.6], far: 260, solid: [{ x: -.95, hx: .25, hz: .13, h: 2.1 }, { x: 1.03, hx: .17, hz: .13, h: 2.1 }, { x: .1, hx: .8, hz: .13, h: .5 }] });
  P.part('wall_pier', { size: [.45, 1.06, .45], far: 160, solid: { hx: .18, hz: .18, h: 1 } });
  P.part('wall_high_pier', { size: [.5, 2.3, .5], far: 260, solid: { hx: .2, hz: .2, h: 2.2 } });
  P.part('gate_garden', { size: [1, 1.06, .08], far: 90 });
  P.part('gate_yard', { size: [3.3, 2.26, .2], far: 200, solid: { hx: 1.62, hz: .07, h: 2.15 } });
  P.part('gate_yard_open', { size: [3.3, 2.26, 1.8], far: 200, solid: [{ x: -1.56, hx: .08, hz: .08, h: 2.2 }, { x: 1.56, hx: .08, hz: .08, h: 2.2 }, { x: -1.4, z: -.75, yaw: 1.45, hx: .73, hz: .04, h: 2.1 }, { x: .76, hx: .74, hz: .06, h: 2.1 }] });
  P.part('hoarding', { size: [6.4, 4.3, .56], far: 340, solid: { hx: 3.15, hz: .16, h: 4.2 } });    // a face, its eyes scratched out
  P.part('hoarding_b', { size: [6.4, 4.3, .56], far: 340, solid: { hx: 3.15, hz: .16, h: 4.2 } });  // a smile, the rest torn away
  /* ---------- works in the road ---------- */
  P.part('cone', { size: [.4, .7, .4], far: 70 });
  P.part('barrier_road', { size: [2.2, 1.25, .52], far: 140, solid: { hx: 1.1, hz: .2, h: 1 } });
  P.part('barrier_road_glow', { size: [2.2, 1.25, .52], far: 160, keep: 0, shadow: false, hangs: true });
  P.part('sandbags', { size: [2.55, .78, .76], far: 140, solid: { hx: 1.2, hz: .34, h: .72 } });
  P.part('manhole_open', { size: [1.7, 1, 1.26], far: 120, solid: [{ z: -.6, hx: .72, hz: .03, h: 1 }, { x: -.72, hx: .03, hz: .6, h: 1 }] });
  P.part('burst_main', { size: [3.1, .84, 3.1], far: 140, solid: { r: 1, h: .5 } });
  /* ---------- poles and wires ---------- */
  P.part('pole_wire', { size: [.5, 8.6, .56], far: 300, solid: { r: .15, h: 8 } });
  P.part('wire_span', { size: [32, 1.6, .5], far: 240, keep: 0, hangs: true, shadow: false });
  P.part('wire_drop', { size: [12, 1.5, .2], far: 150, keep: 0, hangs: true, shadow: false });
  /* ---------- left standing, left lying ---------- */
  P.part('trolley', { size: [.56, 1.05, .96], far: 90, solid: { hx: .27, hz: .46, h: 1 } });
  P.part('bicycle', { size: [1.72, 1.02, .6], far: 90 });
  P.part('pram', { size: [.52, 1.18, 1.12], far: 110, solid: { hx: .24, hz: .5, h: 1.1 } });
  P.part('telly_out', { size: [.63, .63, .4], far: 80 });
  P.part('sofa_out', { size: [2.26, .82, 1.06], far: 110, solid: { hx: 1.08, hz: .45, h: .78 } });
  P.part('mattress', { size: [1.92, .26, 1.32], far: 90 });
  P.part('mattress_up', { size: [1.92, 1.32, .56], far: 100, solid: { hx: .95, hz: .2, h: 1.2 } });
  P.part('rubble_s', { size: [2.3, .48, 1.9], far: 110 });
  P.part('rubble_l', { size: [5, 1.9, 4.1], far: 220, solid: { r: 1.7, h: 1.1 } });
  P.part('litter', { size: [2.9, .06, 2.4], far: 45, ...ground });                             // wet papers
  P.part('litter_b', { size: [2.9, .06, 2.4], far: 45, ...ground });                           // leaves
  P.part('clothes_line', { size: [5, 1.88, .5], far: 110, hangs: true });
  P.part('clothes_line_b', { size: [5, 1.88, .5], far: 110, hangs: true });
  return P;
});
