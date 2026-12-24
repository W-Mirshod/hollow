// The Hollow: Helion's Dry Harbour, by name: ships on their sides, quays seen from the bottom of the sea, chains as thick as a
// man. The shapes come from scripts/helion/build/harbour.mjs. Fields: see part() in public/plain/world.js.
//
// The ground is flat at y = 0 everywhere and it is the sea floor: quays are walls one walks below, nobody walks on them.
// Long things lie along x (bow to +x); prow, stern, ribs, slipway and crane look toward +z. Pieces of 8 m (quay_*, pier*,
// chain_run) join end to end along x every 8 m.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h, x = 0, z = 0, more) => ({ r, h, x, z, ...more }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  // A side of a hull: a wall through points [x, z] on the ground, 2 * t thick, from y0 up to h.
  const side = (h, t, points, y0 = 0) => points.slice(1).map((b, k) => { const a = points[k], dx = b[0] - a[0], dz = b[1] - a[1]; return box(Math.hypot(dx, dz) / 2 + t * .5, t, h, { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-dz, dx), y0 }); });

  /* ---------- ships of the city ---------- */
  // Thrown on her side, the deck toward +z. Between x -5 and 3 her hold is open: a cave 5 m deep and 6 m high, with deck beams
  // for columns. Her mast lies broken before it, the sail on it.
  P.part('wreck_cog', { size: [26, 7.6, 14.6], far: 520, keep: 11, roof: { x: -1, z: -3.6, hx: 5, hz: 2.4, h: 5 }, solid: [
    ...side(6, .45, [[-9.2, -4.8], [-4, -5.5], [0, -6], [4, -5.6], [6.8, -4.4]]), box(2.3, 2.2, 5, { x: -8, z: -2.7 }), box(1.1, .7, 1.4, { x: -10, z: -.4 }), box(2.6, 1.55, 5, { x: 6.2, z: -2.7 }), box(1.3, .5, 1.6, { x: 7.6, z: -.9 }),
    ...[[-3.9, -2.6], [-4.4, -1.4], [-1.4, -2.5], [-.2, -1], [1.1, -2.75], [2.1, -2.75]].map(([x, z]) => round(.2, 4, x, z)),
    ...side(2.4, .16, [[.55, 3.2], [1.6, 5], [2.9, 7.2]])] });
  // Upright, her back broken. One walks through between the halves (4 m clear), and 3 m into either hold, under the deck.
  P.part('wreck_barge', { size: [34, 11.7, 11.3], far: 560, keep: 13, roof: [{ x: -4.6, z: -.8, hx: 1.6, hz: 3.4, h: 2.3 }, { x: 3.3, z: -.7, hx: 1.6, hz: 3.4, h: 2.3 }], solid: [
    ...side(3.4, .3, [[-16.2, .1], [-12.5, 1.8], [-9.5, 2.6], [-6, 3.05], [-3.5, 3.2]]), ...side(3.4, .3, [[-16.2, -.4], [-14, -2], [-11.5, -3.9], [-8, -4.75], [-3.1, -4.95]]), box(3.8, 2.7, 1.5, { x: -10.6, z: -.7 }), box(1.1, 3.6, 3.3, { x: -7, z: -.7, y0: 2.2 }),
    ...side(3.6, .3, [[2, 3.6], [5.5, 4], [9.5, 3.2], [12.5, 2], [15, .3]]), ...side(3.6, .3, [[1.6, -4.5], [6, -4.25], [9.5, -3.1], [12.5, -1.6], [15, -.2]]), box(3.2, 2.9, 1.5, { x: 8.6, z: -.6 }), box(1.8, 3.6, 3.3, { x: 4.4, z: -.6, y0: 2.2 })] });
  // Keel and ribs, 18 m along z, the stem toward +z. One walks inside, down the middle; in between the ribs (1 m clear) or
  // where they are broken: on the -x side near z = -1.5, on the +x side near z = 2.
  const RIBS = [[-6.7, -.95, 0], [-6.7, 0, .7], [-5.5, -1.95, -.8], [-5.5, .5, 1.6], [-4.25, -2.75, -1.7], [-4.25, 1.2, 2.35], [-3, -3.2, -2.45], [-3.05, 1.7, 2.8], [-.5, -3.45, -2.85], [-1.8, 2, 3.05], [-.6, 2, 3.1], [.76, -3.4, -2.75], [.6, 2, 3.05], [1.97, -3.2, -2.4], [3.16, -2.75, -1.75], [3.04, 1.1, 2.3], [4.27, -2, -.8], [4.24, .5, 1.6], [5.36, -.95, 0], [5.36, 0, .7]];
  P.part('wreck_ribs', { size: [7.4, 8.3, 18.7], far: 380, keep: 5, solid: [...RIBS.map(([z, a, b]) => box((b - a) / 2, .17, 4, { x: (a + b) / 2, z })), box(.24, .8, 6, { z: 7.2 }), box(.24, .5, 4, { x: .1, z: -8 })] });
  // A prow that rises out of the ground, its bronze sun 10 m up, toward +z.
  P.part('wreck_bow', { size: [11, 10.3, 12.6], far: 480, keep: 6, solid: [box(4, .95, 2.4, { x: -.3, z: -.7 }), box(3.5, .9, 3.6, { x: -.1, z: .9 }), box(2.4, 1, 5, { x: -.1, z: 2.6 }), box(1, .9, 7, { x: 0, z: 4.3 })] });
  // The carved stern: gallery, sleeping sun, servants of the sun. Front +z. From behind (-z) one walks in under her deck, 6 m.
  P.part('wreck_stern', { size: [8.6, 8.7, 10.6], far: 460, keep: 6, roof: { z: -.6, x: 0, hx: 2.4, hz: 3, h: 3 }, solid: [
    ...side(6.5, .3, [[-3.25, -4.6], [-3.1, -1.4], [-2.4, 1.2], [-1.2, 2.9]]), ...side(6.5, .3, [[3.1, -4.6], [3.1, -1], [2.8, 1.4], [1.7, 2.9]]), box(2.5, .75, 8, { z: 3.7 }), box(3.2, .55, 2.7, { z: 4.7, y0: 1.4 }), box(.25, .8, 1.6, { x: -.2, z: 5.2 })] });

  /* ---------- what the sea carried here from elsewhere: use each once or twice in the world ---------- */
  // 46 m of rusted iron, leaning to +z. The plates are gone amidships: one walks through her between x 2 and 7, and the whole
  // hold is open inside, 34 m long, a rusted hall under the deck with holes for light.
  P.part('steamer_a', { size: [46.4, 14.3, 13.5], far: 900, macro: true, keep: 15, roof: { x: .5, z: .6, hx: 16, hz: 3.4, h: 3 }, solid: [
    ...side(4.4, .3, [[-19.6, 1.2], [-17.4, 2.8], [-14, 4], [-8, 4.8], [1.4, 5]]), ...side(4.4, .3, [[7.4, 5], [12, 4.6], [16.6, 3.4], [20, 2], [22.4, .4]]), ...side(5, .3, [[-19.6, -.6], [-16.6, -1.8], [-13, -2.7], [-7, -3.3], [1.4, -3.6]]), ...side(5, .3, [[7.4, -3.5], [12, -3], [16, -2.2], [20, -.9], [22.4, .1]]),
    box(1.9, .4, 2, { x: -21.3, z: .9 }), round(.35, 14, 9.9, .8), box(4.8, 3.4, 9.5, { x: -4.2, z: .4, y0: 3 })] });
  // A fishing steamer, 28 m, upright on her keel: amidships only frames are left, and one walks between them right through her.
  P.part('steamer_b', { size: [28, 12.1, 8.2], far: 760, macro: true, keep: 9, roof: { x: -.5, hx: 9, hz: 2.4, h: 2.4 }, solid: [
    ...side(3.6, .25, [[-13.6, .3], [-11.6, 1.2], [-8.4, 2.1], [-3.4, 2.6]]), ...side(3.6, .25, [[-13.6, -.3], [-11.6, -1.7], [-8.4, -2.8], [-3.4, -3.3]]), ...side(4.6, .25, [[4.8, 2.2], [7.4, 1.5], [9.6, .6], [11.6, -.2]]), ...side(4.6, .25, [[4.8, -2.8], [7.6, -2.1], [9.8, -1.1], [11.6, -.4]]),
    ...[-2.15, -.1, 1.95, 4].flatMap(x => [box(.12, .3, 3, { x, z: 2.1 }), box(.12, .3, 3, { x, z: -3 })]), box(3.4, 2.1, 6.4, { x: -7, y0: 2.6 })] });

  /* ---------- small boats, 4.7 m, bow to +x ---------- */
  P.part('boat_row', { size: [4.9, 1.75, 1.7], far: 170, keep: 1.8, solid: box(2.1, .68, .7) });
  P.part('boat_upturned', { size: [5.1, 1.25, 2.3], far: 170, keep: 1.8, solid: box(2, .75, .85) });
  P.part('boat_broken', { size: [4.9, 1.75, 4.2], far: 170, keep: 1.8, solid: box(1.3, .7, .65, { x: .95, z: .15 }) });
  P.part('boat_stack', { size: [5.2, 2.75, 3.65], far: 210, keep: 2.2, solid: box(2.05, 1.35, 1.6) });

  /* ---------- quays: walls 3.4 m high and 2 m thick, both faces dressed, 8 m long ---------- */
  // Rows run on every 8 m along x. The stair stands out 1.4 m before the +z face. A corner, or a clean end, or a branch: quay_corner
  // (a round bastion, 4 m across) with the wall's end at its middle: walls may leave it at any angle. quay_end falls apart to +x.
  P.part('quay_wall', { size: [8, 3.45, 3.6], far: 320, solid: box(4, 1, 3.4) });
  P.part('quay_corner', { size: [6.6, 3.45, 6.3], far: 320, solid: round(2, 3.4) });
  P.part('quay_stair', { size: [8, 3.6, 5.5], far: 320, solid: [box(4, 1, 3.4), ...[[-2.65, 1.25, 3.1, 0], [-.85, .55, 2.1, 0], [.4, .7, 1.5, 0]].map(([x, hx, h, y0]) => box(hx, .72, h, { x, z: 1.65, y0 }))] });
  P.part('quay_end', { size: [8.4, 3.45, 5], far: 320, solid: [box(1.15, 1, 3.4, { x: -2.85 }), box(1.4, 1, 1.9, { x: -.3 }), box(.75, 1, .9, { x: 1.8 }), box(1.1, 1, .75, { x: 3, z: .4 })] });
  // A stone for ropes: on the ground, or on a quay with y = 3.4.
  P.part('bollard', { size: [.95, 1, 1.2], far: 110, keep: .5, solid: round(.42, 1) });

  /* ---------- timber ---------- */
  // 8 m of pier, 4 m wide, its boards at 3.4 m; one walks under it, between trestles 2.67 m apart. Joins every 8 m along x.
  P.part('pier', { size: [8, 3.7, 4.5], far: 300, keep: 3, solid: [...[-2.667, 0, 2.667].flatMap(x => [round(.2, 3, x, 1.75), round(.2, 3, x, -1.75)]), box(4, 2, 3.4, { y0: 2.95 })] });
  // The same, come down: joins a pier at -x, lies on the ground at +x. One passes under its high end.
  P.part('pier_fallen', { size: [8.1, 3.6, 6.7], far: 300, keep: 3, solid: [round(.2, 3, -2.8, 1.75), round(.2, 3, -2.8, -1.75), box(2.05, 1.95, 1.45, { x: 1.6 }), box(.55, 1.95, 3.3, { x: -2.1, y0: 2.1 }), box(.6, 1.95, 2.7, { x: -.95, y0: 1.4 }), round(.24, 1.9, .6, 2.3), round(.24, 1.3, 2.35, -2.2)] });
  P.part('mooring_post', { size: [2.3, 4.7, 2.4], far: 260, keep: 1, solid: round(.55, 4.4) });
  // Two greased ways flat on the ground (one steps over them) toward +z; at the back the ribs of a ship never launched.
  P.part('slipway', { size: [7, 4.3, 12.7], far: 280, keep: 5, solid: [box(.75, 2.6, 2, { z: -4.2 }), box(2.2, .16, 3.6, { z: -6.2 }), box(2.2, .16, 3.6, { z: -4 }), box(2, .16, 1.8, { z: -1.8 })] });

  /* ---------- chains and anchors ---------- */
  // Links 2 m long. chain_run joins every 8 m along x. chain_up rises 12 m out of the ground, drawn tight by nothing one can see;
  // the next piece goes at y = 12, turned by PI / 2, or its top stands against a hull.
  P.part('chain_run', { size: [8.6, .9, 2.4], far: 210, keep: 1.4, solid: box(4, .5, .85) });
  P.part('chain_heap', { size: [6.5, 1.75, 4.4], far: 230, keep: 2.2, solid: [round(1.6, 1.4, -1.2, -.4), box(1.7, .5, .8, { x: 1.9, z: .5, yaw: -.35 }), box(1.4, .45, .6, { x: -.5, z: 1.2 })] });
  P.part('chain_up', { size: [1.9, 12.4, 1.8], far: 560, keep: 1.2, solid: round(.5, 12) });
  P.part('anchor', { size: [4.3, 1.65, 2.5], far: 200, keep: 1.6, solid: [box(.55, 1, 1.4, { x: -1.1, yaw: .12 }), box(1.4, .28, .85, { x: .5, z: .1, yaw: .12 })] });

  /* ---------- gear ---------- */
  P.part('net_poles', { size: [7.6, 3.25, .85], far: 200, keep: 1.4, solid: [[-2.5, 1.05], [-.75, .85], [2.75, .8]].map(([x, hx]) => box(hx, .12, 2.4, { x })) });      // one steps through at x = 1
  P.part('net_heap', { size: [3, .9, 2.2], far: 120, keep: 1.2, solid: round(1, .6) });
  // 11 m, its beak over +z; the hook hangs at (0, 2.9, 5). Built for a quay's edge or the sea floor; one passes under the beak.
  P.part('harbour_crane', { size: [5.1, 11.1, 8.5], far: 560, keep: 3.4, solid: [box(1.75, .3, 6, { z: 1.7 }), box(1.75, .35, 6, { z: -2.5 }), box(1.7, 2, 5.2, { z: -.5 }), box(.45, .5, 11, { y0: 6, z: 1 })] });
  P.part('capstan', { size: [3.2, 1.35, 2.9], far: 130, keep: 1, solid: round(.6, 1.35) });
  P.part('barrels_tarred', { size: [2.5, .95, 2.1], far: 130, keep: 1, solid: [round(.34, .9, -.62, -.15), box(.45, .34, .65, { x: .3, z: .55, yaw: -.6 }), round(.42, .6, .72, -.35)] });
  P.part('buoy_bell', { size: [2.8, 2.4, 2.6], far: 230, keep: 1.1, solid: [round(.82, .6), round(.5, 2.2, .2, .1)] });
  P.part('lobster_pots', { size: [2.3, 1, 1.9], far: 110, keep: .9, solid: box(1, .42, .8, { z: .05 }) });
  P.part('oars', { size: [3.8, 2.8, 1.2], far: 150, keep: 1.6, solid: box(1.65, .12, 2.4) });                                           // seven planted in a row: a grave of sailors
  P.part('figurehead', { size: [3.9, 1.45, 2.35], far: 180, keep: 1.6, solid: box(1.6, .5, .95) });                                            // a carved servant of the sun, asleep on her side: head and rays to +x, the face toward +z
  // The stern lantern of a ship on what is left of its post. The flame is at (.42, 2.62, 0) in the part's own space:
  //   b.add('lantern_ship', x, z, yaw);   b.lamp(x + .42 * cos(yaw), 2.62, z - .42 * sin(yaw), 0, 1.2, { reach: 9, id });
  //   b.whileLit(id, 'lantern_ship_lit', x, z, yaw);      the flame itself: same place, yaw and scale
  P.part('lantern_ship', { size: [1.36, 3.3, 1.2], far: 200, keep: .4, solid: round(.17, 3.1) });
  P.part('lantern_ship_lit', { size: [.4, .46, .4], far: 420, hangs: true, keep: .1, shadow: false });
  return P;
});
