// The Hollow: everything that can stand on the plain of The Eclipse, by name: its size, what of it is solid, and how
// far off it is still drawn. The shapes themselves come from models/plain/kit.glb (scripts/plain); a part whose shape is
// missing is drawn as a plain block of its size. Fields: see part() in world.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const round = (r, h) => ({ r, h }), box = (hx, hz, h, more) => ({ hx, hz, h, ...more });
  const T = (list, make) => { for (const row of list) { const [name, ...rest] = row; P.part(name, make(...rest)); } };

  /* ---------- the graves ---------- */
  T([
    // name, size [w, h, d], solid
    ['tomb_a', [.95, 1.35, .3], box(.45, .16, 1.35)], ['tomb_b', [.95, 1.4, .3], box(.45, .16, 1.4)], ['tomb_c', [.95, 1.45, .32], box(.45, .16, 1.45)],
    ['head_a', [.6, 1.05, .2], box(.3, .12, 1.05)], ['slab_a', [.8, 1.1, .2], box(.4, .12, 1.1)], ['slab_b', [.75, 1.15, .2], box(.38, .12, 1.15)],
    ['marble', [.8, 1.9, .8], round(.42, 1.9)], ['war_stone', [.5, .95, .13], box(.25, .08, .95)], ['war_stone_fallen', [.5, .16, .95], undefined],
    ['sarcophagus', [1, .85, 2.1], box(.5, 1.05, .85)], ['mourner', [1, 2.1, 1], round(.5, 2.1)], ['gargoyle', [.9, 1.7, 1], round(.45, 1.7)]
  ], (size, solid) => ({ size, solid, far: 190 }));
  T([
    ['angel', [1.9, 4.2, 1.6], round(.75, 4.2)], ['mourning_angel', [1.6, 3.4, 1.6], round(.75, 3.4)], ['obelisk', [1.1, 5.4, 1.1], box(.55, .55, 5.4)]
  ], (size, solid) => ({ size, solid, far: 260 }));
  P.part('crypt', { size: [4.4, 5, 5], solid: box(2.1, 2.4, 5), far: 340 });
  P.part('mausoleum', { size: [8, 8.4, 9], solid: box(3.9, 4.4, 8), far: 420 });
  T([
    ['coffin', [.72, .5, 2.05], box(.36, 1, .5)], ['coffin_open', [.9, .62, 2.1], box(.42, 1.02, .6)], ['coffin_stack', [1.5, 1.6, 2.15], box(.75, 1.05, 1.6)],
    ['mound', [1.1, .38, 2.2], undefined], ['pit', [1.6, .3, 2.7], undefined], ['pit_long', [3.4, .5, 14], undefined],
    ['shroud', [.62, .42, 1.95], undefined], ['shroud_pile', [2.6, .95, 2.6], round(1.1, .95)], ['candles', [.5, .3, .5], undefined], ['lantern', [.3, .5, .3], undefined]
  ], (size, solid) => ({ size, solid, far: 130, shadow: size[1] > .3 }));
  P.part('shroud_hung', { size: [.6, 2.2, .6], far: 170, keep: .3 });             // origin where the rope is tied; hangs down 2.2 m
  T([['iron_fence', [2.9, 1.9, .12], 1.45, 1.9], ['iron_fence_broken', [2.9, 1.6, .5], 1.45, 1.2], ['iron_post', [.4, 2.4, .4], .2, 2.4]],
    (size, hx, h) => ({ size, solid: box(hx, .1, h), far: 150 }));
  P.part('gate_arch', { size: [5.6, 5.4, .9], solid: [box(.5, .45, 5.4, { x: -2.5 }), box(.5, .45, 5.4, { x: 2.5 })], far: 300 });  // the cemetery's own small gate, 4 m clear

  /* ---------- trees and what is left of them ---------- */
  T([
    ['tree_a', [9, 11, 9], .38, 11, 330], ['tree_b', [8, 9, 8], .34, 9, 330], ['tree_c', [10, 13, 10], .42, 13, 360],
    ['pine_dead_a', [3.4, 19, 3.4], .26, 19, 340], ['pine_dead_b', [3, 16, 3], .24, 16, 340], ['pine_dead_c', [2.6, 13, 2.6], .22, 13, 320],
    ['orchard_a', [5.4, 4.8, 5.4], .3, 3, 240], ['orchard_b', [5, 4.4, 5], .28, 3, 240],
    ['snag', [1.6, 6, 1.6], .35, 6, 260], ['charred_a', [1.8, 7.5, 1.8], .32, 7, 280], ['charred_b', [1.4, 5, 1.4], .28, 5, 250],
    ['stump', [1.3, .8, 1.3], .5, .8, 130], ['roots', [3, 1.6, 2.6], 1, 1.5, 170]
  ], (size, r, h, far) => ({ size, solid: round(r, h), far, keep: Math.max(.8, r * 1.6) }));
  P.part('log', { size: [.6, .55, 5], solid: box(.26, 2.3, .55), far: 150 });
  P.part('bush', { size: [1.5, 1.2, 1.5], far: 130, keep: .6 });
  P.part('branches', { size: [2, .35, 1.6], far: 90, keep: .6, shadow: false });

  /* ---------- stone ---------- */
  T([
    ['boulder_a', [3.2, 2.1, 2.7], 1.35, 2], ['boulder_b', [2.4, 1.5, 2.2], 1.05, 1.4], ['boulder_c', [4.6, 3.1, 3.8], 1.95, 3], ['rock_a', [1.2, .7, 1], .5, .7], ['rock_b', [.9, .5, .9], .4, .5]
  ], (size, r, h) => ({ size, solid: round(r, h), far: size[1] > 1 ? 280 : 130 }));
  P.part('scree', { size: [2.6, .3, 2.6], far: 90, keep: .4, shadow: false });
  T([
    ['menhir_a', [1.7, 5.4, 1.1], box(.8, .5, 5.4)], ['menhir_b', [1.4, 4.2, 1], box(.66, .46, 4.2)], ['menhir_c', [2.2, 7, 1.4], box(1.05, .65, 7)],
    ['trilithon', [5.4, 5.8, 1.5], [box(.75, .65, 4.7, { x: -1.9 }), box(.75, .65, 4.7, { x: 1.9 }), box(2.7, .7, 5.8, { y0: 4.7 })]], ['cairn', [2, 1.7, 2], round(.9, 1.7)]
  ], (size, solid) => ({ size, solid, far: 340 }));

  /* ---------- farms and villages ---------- */
  T([
    ['rail_fence', [3, 1.2, .14], box(1.5, .08, 1.15)], ['rail_fence_broken', [3, 1, .7], undefined],
    ['field_wall', [4, 1.15, .6], box(2, .3, 1.15)], ['field_wall_broken', [4, .8, .8], box(1.2, .3, .7)],
    ['hay_bale', [1.5, 1.35, 1.3], round(.72, 1.35)], ['scarecrow', [1.7, 2.3, .4], round(.16, 2.3)], ['cart', [1.9, 1.7, 3.6], box(.9, 1.5, 1.4)],
    ['well', [2.1, 2.9, 2.1], round(.95, 1)], ['barrel', [.62, .9, .62], round(.31, .9)], ['crate', [.9, .8, .9], box(.45, .45, .8)], ['bench', [1.8, .85, .6], box(.9, .28, .5)],
    ['car', [1.9, 1.5, 4.4], box(.95, 2.15, 1.45)], ['rubble', [3, .9, 2.6], round(1.1, .8)], ['lamp_post', [.9, 4.6, .5], round(.14, 4.6)], ['sign_post', [1.2, 2.6, .2], round(.1, 2.6)]
  ], (size, solid) => ({ size, solid, far: size[1] > 2 ? 260 : 170 }));
  // Houses: walls that stand, a doorway and windows. hx, hz are half the footprint; one gap in the front wall (toward +z) is the door.
  const shell = (w, d, h, t = .3, door = 1.3) => {
    const x = w / 2 - t / 2, z = d / 2 - t / 2, side = (w - door) / 2;
    return [box(w / 2, t / 2, h, { z: -z }), box(t / 2, d / 2, h, { x: -x }), box(t / 2, d / 2, h, { x }),
      box(side / 2, t / 2, h, { x: -(door + side) / 2, z }), box(side / 2, t / 2, h, { x: (door + side) / 2, z }), box(door / 2, t / 2, h, { z, y0: 2.2 })];
  };
  P.part('house_a', { size: [8, 6.6, 6.4], solid: shell(8, 6.4, 3.2), far: 420, keep: 6 });          // cottage, half its roof gone
  P.part('house_b', { size: [6.4, 7.4, 8.6], solid: shell(6.4, 8.6, 5.2), far: 420, keep: 6.4 });    // two floors, burnt out, no roof
  P.part('house_c', { size: [9, 3.4, 7], solid: [box(4.5, .16, 2.8, { z: -3.3 }), box(.16, 3.5, 2.2, { x: -4.3 }), box(1.2, .16, 1.6, { x: -3, z: 3.3 })], far: 340, keep: 6.4 }); // three broken walls
  P.part('barn', { size: [10, 8.6, 15], solid: shell(10, 15, 5, .24, 4), far: 460, keep: 9.4 });     // plank barn, its big door open
  P.part('chimney', { size: [1.6, 6.4, 1.3], solid: box(.75, .6, 6.4), far: 340 });                  // all that is left of a house
  P.part('windpump', { size: [4, 14, 4], solid: [round(.12, 12), box(1.1, 1.1, .9)], far: 700, macro: true });
  P.part('silo', { size: [5, 13, 5], solid: round(2.5, 13), far: 620, macro: true });

  /* ---------- the mire ---------- */
  P.part('boardwalk', { size: [1.8, .35, 4], far: 170, keep: .1 });                                   // walked across: the plain is flat, it is only there to see
  P.part('boardwalk_broken', { size: [1.8, .5, 4], far: 170, keep: .1 });
  P.part('mooring_post', { size: [.3, 1.7, .3], solid: round(.16, 1.7), far: 170 });
  P.part('boat', { size: [1.5, .9, 4.2], solid: box(.7, 1.9, .8), far: 200 });
  P.part('reeds', { size: [1.2, 1.9, 1.2], far: 110, keep: .3, shadow: false });

  /* ---------- the bones of older giants ---------- */
  T([
    ['rib', [4.6, 9, 1.1], .5, 9], ['rib_broken', [3, 4.6, 1], .5, 4.6], ['vertebra', [2.8, 2.2, 2], 1.1, 2.2], ['giant_hand', [5.6, 3.4, 6], 1.7, 2.6], ['long_bone', [1.6, 1.5, 9], .7, 1.4]
  ], (size, r, h) => ({ size, solid: name(size, r, h), far: size[1] > 4 ? 480 : 300 }));
  function name(size, r, h) { return size[2] > 8 ? box(.6, 4.2, h) : round(r, h); }
  P.part('giant_skull', { size: [9, 8, 11], solid: [box(3.6, 4, 7.4, { z: -1 }), box(2.4, 1.2, 4, { z: 4.2 })], far: 620, macro: true });
  P.part('bone_pile', { size: [2.6, .8, 2.4], solid: round(.9, .7), far: 170 });
  P.part('skull_pole', { size: [.4, 2.2, .4], solid: round(.1, 2.2), far: 170 });

  /* ---------- the line of pylons ---------- */
  P.part('pylon', { size: [13, 34, 8], solid: [round(.35, 8), ...[-1, 1].flatMap(x => [-1, 1].map(z => ({ r: .35, h: 8, x: x * 3, z: z * 3 })))], far: 1100, macro: true });
  P.part('pylon_bent', { size: [16, 24, 8], solid: [-1, 1].flatMap(x => [-1, 1].map(z => ({ r: .35, h: 8, x: x * 3, z: z * 3 }))), far: 1100, macro: true });
  P.part('wire', { size: [.1, 5, 100], far: 520, macro: true, shadow: false });                      // three sagging lines along z, 100 m long: scale to the span

  /* ---------- the Crown ---------- */
  T([
    ['crown_a', [34, 96, 20]], ['crown_b', [28, 78, 18]], ['crown_c', [40, 112, 24]], ['crown_d', [30, 64, 22]]
  ], size => ({ size, far: 1500, macro: true, shadow: false }));
  P.part('crown_foot', { size: [18, 9, 12], far: 900, macro: true, shadow: false });                 // broken stone heaped at its foot
  P.part('colossus_mourner', { size: [44, 92, 38], far: 1700, macro: true, shadow: false });          // a hooded figure of stone, bowed, its hands joined; ember eyes (emissive) that light in the dark

  /* ---------- landmarks (landmarks.js) ---------- */
  T([
    ['gatehouse', [30, 40, 14], [box(5.8, 6.5, 40, { x: -9.4 }), box(5.8, 6.5, 40, { x: 9.4 })], 1200],  // the way out: 7 m clear between two towers, a great arch over it
    ['gate_door', [3.6, 8, .5], undefined, 700],                                                  // one leaf, hinge at x = 0; stone and iron
    ['cathedral', [26, 46, 54], [box(1, 24, 18, { x: -11 }), box(1, 24, 18, { x: 11 }), box(11, 1, 22, { z: -24 }), box(4, 1, 26, { x: -7.5, z: 24 }), box(4, 1, 26, { x: 7.5, z: 24 }), box(3.4, 3.4, 46, { x: -8.4, z: 21.6 })], 1200], // a roofless nave you can drive into, one tower still up
    ['chantry', [12, 19, 12], round(5.4, 19), 900],
    ['lighthouse', [11, 38, 11], round(4.4, 34), 1300],
    ['ferris_wheel', [32, 36, 7], [box(1, 2.6, 4, { x: -7 }), box(1, 2.6, 4, { x: 7 })], 1200], ['carousel', [11, 7, 11], round(4.6, 5), 620], ['tent', [16, 9, 12], undefined, 620],
    ['water_tower', [8, 24, 8], [-1, 1].flatMap(x => [-1, 1].map(z => ({ r: .35, h: 15, x: x * 2.6, z: z * 2.6 }))), 1000], ['radio_mast', [6, 62, 6], round(1.1, 62), 1400],
    ['fuel_canopy', [13, 5.6, 9], [round(.3, 5), round(.3, 5)].map((s, i) => ({ ...s, x: i ? 4.4 : -4.4 })), 520], ['fuel_pump', [.8, 1.7, .6], box(.4, .3, 1.7), 200], ['fuel_shop', [9, 3.8, 6], box(4.5, 3, 3.8), 460],
    ['gallows_tree', [24, 26, 24], round(1.7, 10), 1000], ['great_bell', [6.4, 7, 6.4], round(2.9, 7), 620], ['dial', [30, 26, 6], box(1.2, 2.6, 26, { x: -2 }), 1100],
    ['altar', [7.4, 1.4, 7.4], round(1.25, 1.2), 420]
  ], (size, solid, far) => ({ size, solid, far, macro: far >= 600 }));
  return P;
});
