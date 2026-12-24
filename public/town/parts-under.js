// The Folded Town: what its tunnels are built of: bores of four kinds (brick sewer, concrete gallery, tiled subway, the
// culvert of the buried river), halls and rooms of bays and panels, and what was left standing in them.
// Shapes: scripts/town/build/under.mjs, cut from the same numbers. Where it all goes: under.js.
//
//   P.BORES     how wide (w: half, clear) and high a bore is and how it bends (R)
//   P.TUN       the sizes everything is joined by: a mouth is the doorway between a bore and a hall
// A bore runs along its own z and is the same from either end, so each of its pieces may be turned about; its bend turns
// 45 degrees toward +x, seen from its -z end, and the other way when it is turned about. Walls are half a metre of earth and
// brick, closed all round; roofs keep the light of the sky out.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const FAR = 78, SMALL = 46, T = .5, EIGHTH = Math.PI / 4;
  const TUN = Object.freeze({ T, mouth: 1.1, mouthTop: 2.35, oct: 4.4, octH: 4.3, side: 4.4 * 2 * Math.tan(EIGHTH / 2), panel: 4, cellar: 2.62, bay: 5, vault: 4.5, FAR });
  const BORES = Object.freeze({
    sew: Object.freeze({ w: 1.5, h: 2.9, R: 4, bench: .55 }),       // brick horseshoe, black water down its middle
    gal: Object.freeze({ w: 1.3, h: 2.45, R: 3.6 }),                // concrete, pipes in its upper corners
    sub: Object.freeze({ w: 1.5, h: 2.6, R: 4 }),                   // glazed tiles, for people on foot, once
    riv: Object.freeze({ w: 4.5, h: 4.4, R: 9, bench: 2.7 })        // stone arch, the river, a ledge on either side
  });

  // No sun comes down here: nothing needs drawing a second time for its shadow.
  const part = (name, def) => P.part(name, { shadow: false, ...def });

  /* ---------------------------------------------------------------- bores */
  // (a hand's breadth longer than they are, so that no crack is left between two of them)
  const walls = (w, h, L, x = 1) => [...[-x, x].map(s => ({ x: s * (w + T / 2), hx: T / 2, hz: L / 2 + .06, h })), { hx: w + T, hz: L / 2 + .06, y0: h, h: h + .5 }];
  const over = (w, h, L) => ({ hx: w + T, hz: L / 2 + .3, h: h + .1 });
  const straight = (name, w, h, L, solid = [], more = {}) => part(name, { size: [w * 2 + .3, h, L], far: FAR, keep: 0, solid: [...walls(w, h, L), ...solid], roof: over(w, h, L), ...more });
  // A wall with a dark hole in it: the pieces beside the hole, and its back a metre and a half further in.
  const pocket = (w, h, L, side, half, deep) => [
    { x: -side * (w + T / 2), hx: T / 2, hz: L / 2 + .06, h }, { hx: w + T, hz: L / 2 + .06, y0: h, h: h + .5 },
    ...[-1, 1].map(s => ({ x: side * (w + T / 2), z: s * (L / 4 + half / 2), hx: T / 2, hz: (L / 2 - half) / 2 + .03, h })),
    ...[-1, 1].map(s => ({ x: side * (w + deep / 2), z: s * (half + .15), hx: deep / 2, hz: .15, h })), { x: side * (w + deep + .15), hx: .15, hz: half + .3, h }
  ];
  function bend(name, w, h, R) {
    const solid = [], roof = [], N = 4;
    for (let i = 0; i < N; i++) {
      const a = (i + .5) / N * EIGHTH - EIGHTH / 2, c = Math.cos(a), s = Math.sin(a), put = (r, hx, hz, more) => ({ x: R - r * c, z: r * s, yaw: a, hx, hz, ...more }), arc = r => r * Math.tan(EIGHTH / N / 2) + .05;
      solid.push(put(R - w - T / 2, T / 2, arc(R - w), { h }), put(R + w + T / 2, T / 2, arc(R + w + T), { h }), put(R, w + T, arc(R + w), { y0: h, h: h + .5 })); roof.push(put(R, w + T, arc(R + w + T), { h: h + .1 }));
    }
    part(name, { size: [w * 2 + 1, h, 2 * (R + w) * Math.sin(EIGHTH / 2)], far: FAR, keep: 0, solid, roof });
  }
  for (const [id, { w, h, R }] of Object.entries(BORES)) {
    straight(`tun_${id}_a`, w, h, 8); straight(`tun_${id}_4`, w, h, 4); bend(`tun_${id}_k`, w, h, R);
    straight(`tun_${id}_r`, w - .1, h - .1, 4);                     // a strengthening ring, a little narrower: it hides where a length does not come out even
    if (id === 'riv') continue;
    part(`tun_${id}_b`, { size: [w * 2 + 1.8, h, 8], far: FAR, keep: 0, solid: pocket(w, h, 8, 1, .6, 1.3), roof: [over(w, h, 8), { x: w + .8, hx: 1, hz: 1, h: h + .1 }] });   // with a niche on its +x side
    straight(`tun_${id}_l`, w, h, 4, [{ x: w - .12, hx: .12, hz: .3, h: 2.4 }], { size: [w * 2 + .3, 4.55, 4] });      // rungs up a shaft on its +x side
  }
  straight('tun_sew_g', 1.5, 2.9, 4, [], { size: [3.3, 4.4, 4] });                               // a grating overhead
  straight('tun_riv_l', 4.5, 4.4, 4, [{ x: 4.36, hx: .14, hz: .3, h: 3.6 }]);
  straight('tun_riv_b', 4.5, 4.4, 8, [{ x: -3.6, z: 1.2, r: .5, h: .7 }]);       // outfalls, what the water brought
  // The river's bay with a mouth in its +x wall, and its ends: a screen of bars the water goes through, a mouth beside it.
  const jambs = (at, half, h) => [-1, 1].map(s => ({ ...at(s * (TUN.mouth + (half - TUN.mouth) / 2)), h }));
  part('tun_riv_p', { size: [10, 4.4, 8], far: FAR, keep: 0, roof: over(4.5, 4.4, 8), solid: [{ x: -4.75, hx: T / 2, hz: 4.06, h: 4.4 }, { hx: 5, hz: 4.06, y0: 4.4, h: 4.9 }, ...jambs(u => ({ x: 4.75, z: u, hx: T / 2, hz: (4.06 - TUN.mouth) / 2 }), 4.06, 4.4), { x: 4.75, hx: T / 2, hz: 1.2, y0: 2.1, h: 4.4 }] });
  part('tun_riv_e', { size: [10, 4.4, 2.2], far: FAR, keep: 0, solid: [{ x: -1.7, hx: 3.3, hz: T / 2, h: 4.4 }, { x: 4.55, hx: .45, hz: T / 2, h: 4.4 }, { x: 2.85, hx: 1.3, hz: T / 2, y0: 2.1, h: 4.4 }] });

  /* ---------------------------------------------------------------- mouths, halls, rooms */
  const S = TUN.side / 2;
  const mouth = (name, half, h, more = {}) => part(name, { size: [half * 2, h, T + .1], far: FAR, keep: 0, solid: [...jambs(u => ({ x: u, hx: (half - TUN.mouth) / 2 + .01, hz: T / 2 }), half, h), { hx: TUN.mouth, hz: T / 2, y0: 2.1, h }], roof: { hx: half, hz: T / 2 + .3, h: 2.6 }, ...more });
  const panel = (name, half, h, solid = [], more = {}, deep = T) => part(name, { size: [half * 2, h, deep], far: FAR, keep: 0, solid: [{ hx: half + .02, hz: T / 2, h }, ...solid], ...more });
  // The eight-sided hall every way meets in. Its sides are parts of their own: mouths, or one of the shut ones.
  for (const v of ['a', 'b']) part('tun_oct_' + v, { size: [9.4, TUN.octH, 9.4], far: FAR, keep: 0, solid: [...Array.from({ length: 8 }, (_, i) => { const a = (i + .5) * EIGHTH, r = TUN.oct / Math.cos(EIGHTH / 2) + .12; return { x: Math.sin(a) * r, z: Math.cos(a) * r, r: .34, h: TUN.octH }; }), { hx: 4.4, hz: 4.4, y0: TUN.octH, h: TUN.octH + .5 }], roof: [0, EIGHTH].map(yaw => ({ hx: 4.9, hz: 2.05, h: 4.4, yaw })).concat([EIGHTH * 2, EIGHTH * 3].map(yaw => ({ hx: 4.9, hz: 2.05, h: 4.4, yaw }))) });
  mouth('tun_mouth', S, 3.5);
  panel('tun_side_brick', S, 3.5);                                  // bricked up, long ago, in a hurry
  panel('tun_side_gate', S, 3.5);                                   // bars, and the dark behind them
  panel('tun_side_pipe', S, 3.5, [{ z: .5, hx: .75, hz: .3, h: .5 }], {}, 1.12);           // an outfall, running
  panel('tun_side_door', S, 3.5, [{ z: .32, hx: .62, hz: .1, h: .14 }], {}, .84);          // somebody's front door
  part('tun_side_niche', { size: [TUN.side, 3.5, 1.9], far: FAR, keep: 0, solid: [...[-1, 1].map(s => ({ x: s * (.75 + (S - .75) / 2), hx: (S - .75) / 2 + .01, hz: T / 2, h: 3.5 })), { hx: .75, hz: T / 2, y0: 2, h: 3.5 }, ...[-1, 1].map(s => ({ x: s * .9, z: -.95, hx: .15, hz: .75, h: 2.4 })), { z: -1.75, hx: 1, hz: .15, h: 2.4 }], roof: { z: -.8, hx: 1, hz: 1, h: 2.4 } });
  // Cellars of 4 m bays: a ceiling of brick between iron joists, walls of panels. The pump house is one too.
  const HC = TUN.cellar;
  part('tun_cel_bay', { size: [4, .4, 4], far: FAR, keep: 0, solid: { hx: 2.02, hz: 2.02, y0: HC, h: HC + .5 }, roof: { hx: 2.3, hz: 2.3, h: HC + .1 } });
  // (their walls in three skins: limewashed brick, two paints on plaster (_p), glazed tiles (_t))
  for (const k of ['', '_p', '_t']) for (const v of ['a', 'b', 'c']) panel('tun_cel_' + v + k, 2, 3.5, v === 'b' ? [{ z: .42, hx: 1.3, hz: .22, h: 1.9 }] : [], {}, v === 'b' ? .92 : .7);
  for (const k of ['', '_p', '_t']) { mouth('tun_cel_port' + k, 2, 3.5); part('tun_cel_corner' + k, { size: [.6, 3.5, .6], far: FAR, keep: 0, solid: { hx: .3, hz: .3, h: 3.5 } }); }
  part('tun_cel_post', { size: [.34, HC, .34], far: FAR, keep: .3, solid: { r: .15, h: HC } });
  // The reservoir under the market: piers in rows, arches from pier to pier along x, a barrel vault over each lane.
  part('tun_vlt_bay', { size: [5, 4.6, 5.7], far: FAR, keep: 0, solid: { hx: 2.52, hz: 2.52, y0: TUN.vault, h: 5 }, roof: { hx: 2.8, hz: 2.8, h: 4.6 } });
  part('tun_vlt_arch', { size: [5, 3.3, .7], far: FAR, keep: 0 }); part('tun_vlt_pier', { size: [.95, 1.75, .95], far: FAR, keep: .7, solid: { hx: .4, hz: .4, h: 4 } });
  part('tun_vlt_long', { size: [5, 3.4, .88], far: FAR, keep: 0, solid: { hx: 2.53, hz: T / 2, h: 4.6 } }); part('tun_vlt_end', { size: [5, 4.6, .6], far: FAR, keep: 0, solid: { hx: 2.53, hz: T / 2, h: 4.6 } });
  mouth('tun_vlt_port', 2.5, 4.6); mouth('tun_vlt_door', 2.5, 4.6, { size: [5, 4.6, .95] });                 // (a mouth in its end wall, and in its long one)
  // The shelter: bays of 8 m, seven wide, under ribbed iron. The dead platform: a bay of rails and a bay of platform side by side.
  part('tun_shl_a', { size: [7.4, 2.6, 8], far: FAR, keep: 0, solid: walls(3.5, 2.6, 8), roof: over(3.5, 2.6, 8) });
  part('tun_shl_p', { size: [7.4, 2.6, 8], far: FAR, keep: 0, solid: [{ x: -3.75, hx: T / 2, hz: 4.06, h: 2.6 }, { hx: 4, hz: 4.06, y0: 2.6, h: 3.1 }, ...jambs(u => ({ x: 3.75, z: u, hx: T / 2, hz: (4.06 - TUN.mouth) / 2 }), 4.06, 3.4), { x: 3.75, hx: T / 2, hz: 1.2, y0: 2.1, h: 3.4 }], roof: over(3.5, 2.6, 8) });
  mouth('tun_shl_end', 3.8, 3.4); panel('tun_shl_shut', 3.8, 3.4); part('tun_shl_wall', { size: [4.2, 2.6, .4], far: FAR, keep: 0, solid: { hx: 2.1, hz: .2, h: 2.6 } });
  const platform = [{ x: 2.45, hx: 1.65, hz: 4.06, h: .95 }];
  for (const v of ['a', 'b', 'c']) part('tun_pla_' + v, { size: [8.4, 4.4, 8], far: FAR, keep: 0, solid: [...walls(4.1, 4.4, 8), ...platform, ...(v === 'b' ? [{ x: 3.5, hx: .5, hz: 1.4, h: 2.9 }] : [])], roof: over(4.1, 4.4, 8) });
  part('tun_pla_end', { size: [9.2, 4.4, .6], far: FAR, keep: 0, solid: [{ x: -3.95, hx: .65, hz: T / 2, h: 4.5 }, { x: 2.2, hx: 2.4, hz: T / 2, h: 4.5 }, { x: -1.7, hx: 1.6, hz: T / 2, y0: 2.1, h: 4.5 }], roof: { x: -1.7, hx: 2, hz: .6, h: 2.6 } });

  /* ---------------------------------------------------------------- lamps */
  part('tun_lamp', { size: [.3, .62, .2], far: 60, keep: 0 });     // its back at z = 0, 2.1 m up, looks along +z
  for (const c of ['green', 'rust', 'blue']) part('tun_glow_' + c, { size: [.3, .3, .2], far: 70, keep: 0 });
  part('tun_moon', { size: [1, 4.2, 1], far: 60, keep: 0 });   // the slots of a grating with the night in them, and drops falling
  part('tun_door_glow', { size: [1, 1.2, .3], far: 60, keep: 0 }); part('tun_window', { size: [1.5, .04, 2.3], far: 50, keep: 0 });

  /* ---------------------------------------------------------------- what stands there */
  const thing = (name, size, solid, far = SMALL, more = {}) => part(name, { size, far, solid, ...more });
  thing('tun_fuse', [.62, 1.35, .6], null, 50, { keep: 0 });                        // the wall box a fuse sits in, 1.05 to 1.9 m up, back at z = 0
  thing('tun_steps', [1.4, 2.6, 2.6], { z: -.15, hx: .68, hz: 1.15, h: 2 }, 60);    // brick steps up to a flap that lets the night in; their foot at +z
  thing('tun_bunk', [2, 2, .85], { hx: .98, hz: .4, h: 1.8 }); thing('tun_bunk_b', [2, 2, .85], { hx: .98, hz: .4, h: 1.8 });      // three high; b: somebody still in it, under the blanket
  thing('tun_bench', [2.4, .5, .4], { hx: 1.15, hz: .18, h: .5 }); thing('tun_table', [5.2, 1, 1.05], { hx: 2.55, hz: .5, h: .8 }, 60); thing('tun_chairs', [5.2, .95, 3], [-1, 1].map(s => ({ z: s * 1.02, hx: 2.3, hz: .22, h: .9 })), 60);
  thing('tun_shoes', [3.6, .2, .42], null); thing('tun_coats', [3.4, 2, .4], { z: .12, hx: 1.6, hz: .12, h: 1.95 }, 60); thing('tun_tally', [2.6, 1.5, .03], null, 40, { keep: 0 });
  thing('tun_boiler', [2.3, 2.5, 4.2], { hx: 1.1, hz: 2, h: 2.5 }, 60); thing('tun_pump', [2.6, 2.4, 3.4], [{ hx: 1.1, hz: 1.5, h: 1.2 }, { z: -.6, r: .7, h: 2.4 }], 60); thing('tun_gurney', [.75, 1, 2.1], { hx: .33, hz: 1, h: .9 });
  thing('tun_coal', [2.6, .9, 2.2], [{ r: .95, h: .7 }]); thing('tun_crates', [1.7, 1.3, 1], { hx: .8, hz: .45, h: 1 }); thing('tun_rubble', [2.2, .6, 1.4], { r: .55, h: .5 }); thing('tun_pram', [.7, 1.1, 1.3], { hx: .3, hz: .5, h: .9 });
  thing('tun_reels', [2, 1.3, .9], { hx: .7, hz: .45, h: 1.2 }); thing('tun_seats', [2.4, .95, .7], { hx: 1.15, hz: .3, h: .9 });

  /* ---------------------------------------------------------------- the ways down, in the streets */
  thing('tun_hatch_man', [2.8, 1.15, 2.8], [{ z: -1.12, hx: .85, hz: .06, h: 1 }, { x: -1.05, z: -.1, hx: .06, hz: .8, h: 1 }, { x: 1.05, z: -.1, hx: .06, hz: .8, h: 1 }], 160, { shadow: true, keep: 1.6 });
  thing('tun_hatch_flap', [2.1, .75, 2.35], [{ x: -.98, hx: .07, hz: .75, h: 1 }, { x: .98, hx: .07, hz: .75, h: 1 }], 160, { shadow: true, keep: 1.4 });
  thing('tun_hatch_trap', [1.9, 1.5, 1.9], [{ z: -.72, hx: .7, hz: .1, h: 1.3 }], 160, { shadow: true, keep: 1.2 });
  return Object.assign(P, { TUN, BORES });
});
