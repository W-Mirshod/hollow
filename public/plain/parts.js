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
    ['tomb_a', [.78, 1.6, .36], box(.37, .15, 1.6)], ['tomb_b', [.8, 1.62, .22], box(.39, .11, 1.6)], ['tomb_c', [1.05, 1.42, .42], box(.51, .2, 1.4)],
    ['head_a', [.66, 1.06, .1], box(.31, .08, 1.05)], ['slab_a', [.82, 1.1, .12], box(.4, .08, 1.08)], ['slab_b', [1.12, 1.12, .16], box(.55, .09, 1.1)],
    ['marble', [.92, 1.86, .21], box(.45, .11, 1.8)], ['war_stone', [.5, .95, .13], box(.25, .08, .95)], ['war_stone_fallen', [.55, .18, 1.05], undefined],
    ['sarcophagus', [1.5, .95, 2.3], [box(.5, 1.05, .8), box(.2, .95, .95, { x: .66, y0: .55 })]], ['mourner', [1, 2.1, 1], round(.5, 2.1)], ['gargoyle', [1, 1.7, .76], box(.43, .36, 1.7)]
  ], (size, solid) => ({ size, solid, far: 190 }));
  T([
    ['angel', [3.33, 4.2, 1.71], box(.54, .52, 4)], ['mourning_angel', [1.87, 3.4, 1.52], box(.82, .7, 3.3)], ['obelisk', [1.1, 5.4, 1.1], box(.55, .55, 5.4)]
  ], (size, solid) => ({ size, solid, far: 260 }));
  P.part('crypt', { size: [4.35, 5.25, 5.4], solid: box(2.16, 2.42, 5, { z: -.1 }), far: 340 });   // two low steps before its door, toward +z
  P.part('mausoleum', { size: [8.6, 8.6, 9], solid: box(3.95, 4.4, 8), far: 420 });
  T([
    ['coffin', [.78, .5, 2.05], box(.36, 1, .5)], ['coffin_open', [1.45, .62, 2.15], box(.5, 1.03, .5, { x: .16 })], ['coffin_stack', [1.6, 1.5, 2.15], box(.75, 1.05, 1.5)],
    ['mound', [1.1, .84, 2.2], undefined], ['pit', [1.7, .36, 2.75], undefined], ['pit_long', [3.5, 1.2, 14.1], undefined],
    ['shroud', [.52, .36, 1.95], undefined], ['shroud_pile', [2.2, .8, 2.1], round(1, .75)], ['candles', [.55, .3, .55], undefined], ['lantern', [.3, .5, .3], undefined]
  ], (size, solid) => ({ size, solid, far: 130, shadow: size[1] > .3 }));
  P.part('shroud_hung', { size: [.6, 2.2, .6], far: 170, keep: .3, hangs: true });             // origin where the rope is tied; hangs down 2.2 m
  T([['iron_fence', [2.9, 1.95, .13], 1.45, 1.95], ['iron_fence_broken', [3.05, 1.95, .62], 1.45, 1.2], ['iron_post', [.4, 2.4, .4], .2, 2.4]],
    (size, hx, h) => ({ size, solid: box(hx, .1, h), far: 150 }));
  P.part('gate_arch', { size: [6.1, 5.2, 1.35], solid: [box(.5, .45, 5.4, { x: -2.5 }), box(.5, .45, 5.4, { x: 2.5 })], far: 300 });  // the cemetery's own small gate, 4 m clear

  /* ---------- trees and what is left of them ---------- */
  T([
    ['tree_a', [12, 10.8, 9.4], .52, 3.2, 330], ['tree_b', [8.2, 9.3, 5.7], .44, 2.6, 330], ['tree_c', [11, 13.3, 7], .52, 4.4, 360],   // tree_b leans to +x: its foot is the origin
    ['pine_dead_a', [4, 19.2, 4], .32, 19, 340], ['pine_dead_b', [3.6, 15.8, 3.7], .3, 15.6, 340], ['pine_dead_c', [2.8, 13.2, 3.5], .26, 13, 320],
    ['orchard_a', [5.1, 4.8, 4.9], .36, 1.7, 240], ['orchard_b', [5.1, 4.8, 3.7], .35, 1.6, 240],
    ['snag', [2, 6.2, 1.6], .38, 4.8, 260], ['charred_a', [1.6, 7.5, 2], .35, 7, 280], ['charred_b', [2.1, 5, 1.5], .33, 4.8, 250],
    ['stump', [1.67, .67, 1.66], .56, .65, 130], ['roots', [3.25, 1.3, 2.6], 1.1, 1.2, 170]
  ], (size, r, h, far) => ({ size, solid: round(r, h), far, keep: Math.max(.8, r * 1.6) }));
  P.part('log', { size: [.58, .53, 5], solid: box(.27, 2.4, .53), far: 150 });
  P.part('bush', { size: [1.65, 1.3, 1.2], far: 130, keep: .6 });
  P.part('branches', { size: [2.1, .35, 1.3], far: 90, keep: .6, shadow: false });

  /* ---------- stone ---------- */
  T([
    ['boulder_a', [3.2, 2.1, 2.7], box(1.5, 1.28, 2)], ['boulder_b', [2.4, 1.48, 2.2], round(1.12, 1.4)], ['boulder_c', [4.6, 3.1, 3.85], box(2.1, 1.75, 3)], ['rock_a', [1.2, .63, .88], round(.52, .6)], ['rock_b', [.93, .42, .85], round(.42, .4)]
  ], (size, solid) => ({ size, solid, far: size[1] > 1 ? 280 : 130, keep: Math.min(size[0], size[2]) / 2 }));
  P.part('scree', { size: [2.3, .26, 2.42], far: 90, keep: .4, shadow: false });
  T([
    ['menhir_a', [1.7, 5.4, 1.1], box(.8, .5, 5.4)], ['menhir_b', [1.4, 4.2, 1], box(.66, .46, 4.2)], ['menhir_c', [2.2, 7, 1.4], box(1.05, .65, 7)],
    ['trilithon', [5.4, 5.8, 1.5], [box(.75, .65, 4.7, { x: -1.9 }), box(.75, .65, 4.7, { x: 1.9 }), box(2.7, .7, 5.8, { y0: 4.7 })]], ['cairn', [2, 2, 2], round(.9, 1.7)]
  ], (size, solid) => ({ size, solid, far: 340 }));

  /* ---------- farms and villages ---------- */
  T([
    ['rail_fence', [3, 1.2, .28], box(1.5, .08, 1.15)], ['rail_fence_broken', [3, 1, .7], box(.7, .08, .75, { x: -.8 })],
    ['field_wall', [4, 1.15, .6], box(2, .3, 1.15)], ['field_wall_broken', [4, 1.2, 1.6], [box(.65, .3, .9, { x: -1.35 }), box(.65, .3, .9, { x: 1.35 })]],
    ['hay_bale', [1.7, 1.35, 1.9], round(.76, 1.3)], ['scarecrow', [1.3, 2, .5], round(.22, 1.9)], ['cart', [1.9, 1.7, 3.6], [box(.9, 1.1, 1.4, { z: -.7 }), box(.42, .5, .6, { z: .8 })]],
    ['well', [2.1, 2.7, 2.1], round(.95, 1)], ['barrel', [.64, .9, .65], round(.32, .9)], ['crate', [.96, .8, .97], box(.46, .46, .8)], ['bench', [1.85, .85, .7], box(.9, .28, .5)],
    ['car', [1.84, 1.3, 4.38], [box(.9, 2.15, .85), box(.7, .95, 1.28, { z: -.45, y0: .85 })]], ['rubble', [3, 1.15, 2.8], round(1.1, .8)], ['lamp_post', [.95, 4.35, .45], round(.15, 4.3)], ['sign_post', [.9, 2.6, .5], round(.1, 2.6)]
  ], (size, solid) => ({ size, solid, far: size[1] > 2 ? 260 : 170 }));
  // Houses, as scripts/plain/build/village.mjs builds them. One wall along x (at depth z) or along z (at x), from a to b:
  // each hole [middle, width, sill, head] is open to light, bullets and, when it starts at the ground, to survivors.
  const wall = (axis, at, a, b, h, t, holes = []) => {
    const out = [], put = (m, half, y1, y0 = 0) => { if (half > .01) out.push(axis === 'x' ? box(half, t / 2, y1, { x: m, z: at, y0 }) : box(t / 2, half, y1, { x: at, z: m, y0 })); };
    let from = a;
    for (const c of [...new Set(holes.map(q => q[0]))].sort((p, q) => p - q)) {
      const l = holes.filter(q => q[0] === c).sort((p, q) => p[2] - q[2]), w = l[0][1] / 2; put((from + c - w) / 2, (c - w - from) / 2, h); from = c + w;
      let y = 0; for (const q of l) { if (q[2] > y) put(c, w, q[2], y); y = q[3]; } if (y < h) put(c, w, h, y);
    }
    put((from + b) / 2, (b - from) / 2, h);
    return out;
  };
  const post = (r, h, x, z) => ({ r, h, x, z });
  P.part('house_a', { size: [8.1, 6.7, 8.1], far: 420, keep: 6, solid: [                               // cottage, half its roof gone; a hearth, a partition, a ladder to the loft
    ...wall('x', 3.02, -4, 4, 3, .36, [[0, 1.3, 0, 2.1], [-2.45, .95, .95, 2.05], [2.45, .95, .95, 2.05]]), ...wall('x', -3.02, -4, 4, 3, .36, [[-1.75, .95, .95, 2.05], [2.35, 2.1, 1.3, 3]]),
    ...wall('z', -3.82, -2.84, 2.84, 3, .36), ...wall('z', 3.82, -2.84, 2.84, 3, .36), box(.18, 1.6, 4.7, { x: -3.82, y0: 3 }), box(.18, 1, 4.7, { x: 3.82, z: .8, y0: 3 }),
    box(.37, .86, 3.2, { x: 3.27, z: .1 }), box(.36, .46, 6.4, { x: 3.5, z: .1, y0: 3.2 }), box(.09, 1.06, 2.5, { x: 1.02, z: -1.78 }), box(.4, .26, 2.7, { x: -2.4, z: -2.28 }), post(.16, .8, 1.92, -.82), post(.16, 1.5, 2.4, -1.3)] });
  P.part('house_b', { size: [6.6, 7.4, 8.8], far: 420, keep: 6.4, solid: [                           // two floors, burnt out, no roof; a back door, the stub of a stair
    ...wall('x', 4.13, -3.2, 3.2, 5.2, .34, [[0, 1.3, 0, 2.2], [-2.05, .95, .9, 2.15], [-2.05, .95, 3.95, 5.1], [2.05, .95, .9, 2.15], [2.05, .95, 3.95, 5.1]]), ...wall('x', -4.13, -3.2, 3.2, 5.4, .34, [[-1.35, 1.1, 0, 2.1], [1.3, .95, .9, 2.15], [1.3, .95, 3.95, 5.1]]),
    ...wall('z', -3.03, -3.96, 3.96, 5.4, .34, [[2.1, .95, .9, 2.15], [2.1, .95, 3.95, 5.1], [-2.1, .95, 3.95, 5.1]]), ...wall('z', 3.03, -.6, 3.96, 5.2, .34, [[2.1, .95, .9, 2.15], [2.1, .95, 3.95, 5.1]]), ...wall('z', 3.03, -3.96, -.6, 2.7, .34, [[-2.1, .95, .9, 2.15]]),
    box(.45, .95, 1.1, { x: -2.41, z: .8 }), post(.75, .5, 2.35, 3.1), post(.18, .8, 1.62, -1.08), post(.18, 1.6, 1.25, -1.56), post(.17, .8, 1.05, 1.88), post(.17, 1.5, 1.5, 1.55)] });
  P.part('house_c', { size: [9.4, 3.5, 7.4], far: 340, keep: 6.4, solid: [                           // three broken walls and a doorway standing alone
    ...wall('x', -3.3, -4.5, 4.5, 2.7, .34, [[1.7, 1, .95, 2.1], [-2.1, 1, .95, 2.1]]), ...wall('z', -4.33, -3.1, -.5, 2.1, .34), ...wall('z', -4.33, -.5, 3.1, .9, .34), ...wall('x', 3.3, -4.5, -1.85, 1, .34), ...wall('x', 3.3, -.35, 2.55, 2.9, .34, [[1.1, 1.15, 0, 2.1]]), post(.15, .7, -1.7, .95), post(.15, 1.4, -2.4, .4), post(.13, .7, -2.35, -.4), post(.13, 1.4, -2.95, -1.1), post(.4, .5, 4.3, -2.5)] });
  P.part('barn', { size: [10.6, 8.7, 15.5], far: 460, keep: 9.4, solid: [                            // plank barn: its big door open (4 m wide, 3.9 high), a gap in its left wall, a hay loft at the back
    ...wall('x', 7.4, -5, 5, 5, .24, [[0, 4.04, 0, 3.9]]), ...wall('x', -7.4, -5, 5, 5, .24), ...wall('z', -4.86, -7.3, 7.3, 5, .4, [[-1.5, 1.5, 0, 2.4]]), ...wall('z', 4.86, -7.3, 7.3, 5, .4), box(2.8, .12, 7.4, { z: 7.4, y0: 5 }), box(2.8, .12, 7.4, { z: -7.4, y0: 5 }),
    box(1, .25, 3.4, { x: 3.4, z: 7.75 }), post(.14, 2.9, -1.95, -3.1), post(.14, 2.9, 1.95, -3.1), box(4.7, 2.1, 3, { z: -5.2, y0: 2.8 }), box(.32, .6, 3.4, { x: -3.27, z: -2.55 }), box(.1, 1.75, 1.3, { x: 3.03, z: -1.17 }), post(.85, .7, -3.6, 5.6), post(.8, .5, 3.9, -5.9)] });
  P.part('chimney', { size: [2.3, 6.5, 1.7], solid: box(.86, .6, 6.4), far: 340 });                  // all that is left of a house
  P.part('windpump', { size: [4, 13.6, 4], solid: [...[-1, 1].flatMap(x => [-1, 1].map(z => post(.14, 3, x * 1.24, z * 1.24))), post(.58, .9, 0, 0)], far: 700, macro: true });
  P.part('silo', { size: [5.8, 12.7, 5.6], solid: round(2.5, 12), far: 620, macro: true });

  /* ---------- the mire ---------- */
  P.part('boardwalk', { size: [1.8, .35, 4], far: 170, keep: .1 });                                   // walked across: the plain is flat, it is only there to see
  P.part('boardwalk_broken', { size: [1.8, .5, 4], far: 170, keep: .1 });
  P.part('mooring_post', { size: [.36, 1.7, .34], solid: round(.16, 1.7), far: 170 });
  P.part('boat', { size: [1.5, .9, 4.2], solid: box(.7, 1.9, .8), far: 200 });
  P.part('reeds', { size: [1.2, 1.9, 1.2], far: 110, keep: .3, shadow: false });

  /* ---------- the bones of older giants ---------- */
  T([
    // ribs: the origin is the FOOT, the blade bends over toward +x (4.4 m out at 8.9 m up). A nave: rib at -5.2 yaw 0, rib at +5.2 yaw PI
    ['rib', [5.3, 9, 1.9], .5, 6], ['rib_broken', [3.4, 4.6, 1.9], .5, 4.4], ['vertebra', [2.8, 2.4, 2.9], 1.1, 2.2], ['giant_hand', [5.2, 5, 4.7], 1.1, 4], ['long_bone', [1.8, 1.3, 8.9], .7, 1.2]
  ], (size, r, h) => ({ size, solid: name(size, r, h), far: size[1] > 4 ? 480 : 300 }));
  function name(size, r, h) { return size[2] > 8 ? box(.6, 4.2, h) : round(r, h); }
  // the skull gapes: one can walk in between the halves of the lower jaw (2.8 m apart), under the teeth (2 m), and stand in its mouth
  P.part('giant_skull', { size: [10.2, 8.5, 13.6], solid: [box(3.4, 2.1, 7.8, { z: -1.7 }), box(2.5, 1, 7, { z: -4.7 }), box(3, 2.4, 7.8, { z: 2.8, y0: 2 }), ...[-1, 1].flatMap(f => [box(.7, 2.1, 2.2, { x: f * 3.45, z: 2.4 }), box(.85, .8, 2, { x: f * 2.25 + .15, z: 5.2 })])], far: 620, macro: true });
  P.part('bone_pile', { size: [2.3, .75, 2.4], solid: round(.9, .7), far: 170 });
  P.part('skull_pole', { size: [.64, 2.3, .62], solid: round(.1, 2.2), far: 170 });

  /* ---------- the line of pylons ---------- */
  // Four legs to a waist, then two horns that hold a beam between them (never a cross); the bent one hangs its head toward +z.
  const feet = (x, z0, z1, r, h) => [[-x, z0], [x, z0], [-x, z1], [x, z1]].map(([x, z]) => ({ r, h, x, z }));
  P.part('pylon', { size: [13, 34, 7], solid: [...feet(3, -3, 3, .3, 9), box(1, 1, 20, { y0: 9 }), box(5, .6, 32, { y0: 20 })], far: 1100, macro: true });
  P.part('pylon_bent', { size: [13, 16.4, 23], solid: [...feet(3, -4.5, 1.5, .3, 9), box(4.4, 5, 15, { z: 9, y0: 6 })], far: 1100, macro: true });
  P.part('wire', { size: [12.2, 34, 100], far: 640, macro: true, shadow: false, skyline: false });                   // five sagging lines along z, 100 m long, at their true height: put at y = 0 half way between two pylons 100 m apart

  /* ---------- the Crown ---------- */
  T([
    ['crown_a', [38, 96, 23]], ['crown_b', [32, 78, 22]], ['crown_c', [48, 112, 29]], ['crown_d', [40, 62, 27]]
  ], size => ({ size, far: 1000, macro: true, shadow: false }));
  // What is carved on some of them: each stands exactly where its stone does (same place, turn, size and lean).
  T([['crown_carving_a', [28.8, 11.4, 3.7]], ['crown_carving_b', [25.4, 14, 4]], ['crown_carving_c', [19, 18, 4.7]], ['crown_carving_d', [11, 21.6, 8.7], box(5.4, 1.4, 6, { x: -6, z: 13.2, yaw: .1 })]], (size, solid) => ({ size, solid, far: 340, macro: true, shadow: false, skyline: false }));
  P.part('crown_foot', { size: [18, 9, 12.3], solid: [{ r: 4.1, h: 6, z: -.6 }, { r: 3.1, h: 3.6, x: 4.8, z: -.3 }, { r: 3, h: 3.2, x: -4.9, z: .1 }], far: 520, macro: true, shadow: false, skyline: false });  // broken stone heaped at its foot
  P.part('colossus_mourner', { size: [46, 91, 41], far: 1700, macro: true, shadow: false });          // a hooded figure of stone, bowed, its hands joined, one shoulder fallen (at +x); ember eyes (emissive) that light in the dark
  P.part('colossus_mourner_b', { size: [44, 90, 43], far: 1700, macro: true, shadow: false });        // the same, both hands over its face, a slab gone from its flank (at -x); the eyes burn between the fingers

  /* ---------- landmarks (landmarks.js) ---------- */
  T([
    ['gatehouse', [31, 44, 16], [box(5.7, 6.8, 26, { z: -.2, y0: 17.5 }), box(3.6, 4.9, 17.5, { z: -2.2, y0: 8 }), ...[-1, 1].flatMap(e => [box(4.85, 6.8, 40, { x: e * 10.55, z: -.2 }), box(4.95, .35, 5, { x: e * 10.45, z: 6.9 }), box(1.05, 4.9, 18, { x: e * 4.65, z: -2.2 }), box(.7, .65, 18, { x: e * 5, z: 3.35 }), box(.35, .65, 18, { x: e * 5.35, z: 4.65 }), box(.95, 1.3, 16, { x: e * 6.1, z: 6.7 }), box(.95, 1.3, 16, { x: e * 14.1, z: 6.7 })])], 1200],  // the way out: 7 m clear between two towers, a stepped arch before it
    ['gate_door', [3.6, 8, .93], undefined, 700],                                                  // one leaf, hinge at x = 0; stone and iron
    // The hanging tree. Rope points, on the undersides of its limbs (its own space, before yaw and scale; a shroud_hung put at one ends at least 4.3 m up):
    //   [-5.53, 6.62, 1.82] [5.57, 6.71, .49] [-4.08, 6.89, 1.11] [.24, 7.67, 4.29] [-.43, 7.71, -5.95] [8.87, 8.21, .96] [-.15, 7.95, -3.28] [1.16, 7.23, 6.16] [-8.76, 8.5, 1.58] [.07, 9.14, -8.46] [.91, 8.83, 8.54] [2.89, 9.79, -2.22]
    // Its trunk is hollow, open toward +z: a lamp belongs at [0, 1.1, .1] (the walls inside already glow, more by night), another may leak from the knot-hole at [1.1, 4.6, 1.2].
    ['gallows_tree', [24, 26, 24], round(1.8, 9), 1000], ['great_bell', [8.6, 6.4, 8.4], round(3.1, 6.2), 620]
  ], (size, solid, far) => ({ size, solid, far, macro: far >= 600 }));

  // The unique places' own shapes (scripts/plain/build/landmarks.mjs). `macro` ones are seen from a kilometre.
  const put = (o, x, z) => ({ ...o, x, z }), sides = [-1, 1];
  T([
    // A roofless nave along z one can drive through: in by the great door (+z, 7 m clear), out by the breach in the end wall.
    ['cathedral', [27, 46.4, 51], [
      box(.9, 20.7, 4.2, { x: -11, z: -2.3 }), box(.9, 6.2, 4.2, { x: 11, z: -16.8 }), box(.9, 3.7, 1.4, { x: 11, z: -6.9 }), box(.9, 10.8, 4.2, { x: 11, z: 7.6 }),
      ...[-22, -16.1, -9.5, -2.9, 3.7, 10.3, 16.9].map((z, i) => box(.9, i ? 1.95 : 1, [17, 17, 12, 12, 13, 15, 17][i], { x: -11, z })), ...[[-22, 13], [-16.1, 9], [3.7, 12], [10.3, 17], [16.9, 17]].map(([z, h]) => box(.9, 1.5, h, { x: 11, z })),
      ...[-22.7, -16.1, -9.5, -2.9, 3.7, 10.3, 16.9].flatMap(z => sides.map(f => box(.75, .62, z > -10 && z < 0 && f > 0 ? 1.4 : 10, { x: f * 12.4, z }))),
      ...sides.map(f => box(4.35, .9, 17, { x: f * 7.65, z: -24 })), box(3.3, .9, 11.5, { z: -24, y0: 7 }), box(3.3, .9, 27, { z: -24, y0: 21.7 }), box(2.4, .5, 19, { z: -24, y0: 14 }),
      ...sides.map(f => box(.9, 1, f < 0 ? 22 : 12, { x: f * 4.4, z: 24 })), box(3.5, 1, 18, { z: 24, y0: 9.6 }), box(3.8, 3.8, 42, { x: -8.5, z: 21.2 }), box(3.8, 3.8, 14, { x: 8.5, z: 21.2 }),
      ...[-17, -10.4, -3.8, 2.8, 9.4].flatMap((z, k) => sides.map((f, i) => put(round(1, [[13.6, 13.6, 13.6, 5.2, 2.4], [13.6, 13.6, 1.6, 7.4, 13.6]][i][k]), f * 6.1, z))),
      ...[[-4.6, 6.6, 1.1], [-6.4, 11.6, 1.1], [4.7, -2, 1.1], [-8, 5.4, 2.2], [8.1, -5.6, 2.5], [7.6, 13.4, 1.6], [-8.3, -19.6, 1.6], [13, -7.4, 1.6], [5.9, -21, 1.4]].map(([x, z, r]) => put(round(r, 1.3), x, z))], 1200],
    // Eight walls of bones round a room one can enter (+z, 1.7 m), under a closed hand of ribs with a light in it.
    ['chantry', [12, 19, 12], [...[1, 2, 3, 4, 5, 6, 7].map(k => box(2.3, .55, 5.6, { x: Math.sin(k * Math.PI / 4) * 5.2, z: Math.cos(k * Math.PI / 4) * 5.2, yaw: k * Math.PI / 4 })), ...sides.map(f => box(.8, .55, 5.6, { x: f * 1.68, z: 5.2 })), box(.9, .5, 5.6, { z: 5.2, y0: 2.8 }), put(round(1.35, 1.6), 0, -2.7)], 900],
    ['lighthouse', [10, 38, 11], [round(4.9, 1), round(3.9, 29), { r: 2.8, h: 37, y0: 28 }, box(1.3, .5, 3.4, { z: 4.4 })], 1300],
    ['ferris_wheel', [31, 34.6, 9.4], [...feet(7.1, -3, 3, .75, 2), ...feet(5.4, -2.8, 2.8, .7, 8), box(15, 1.4, 34, { y0: 4.2 }), put(round(1.05, 1.8), 9.4, -1), put(round(1.05, .4), 12.3, 4.6)], 1200],
    ['carousel', [11.5, 7.1, 11], [round(5.3, .55), round(1.5, 4.2), { r: 5.2, h: 6.4, y0: 4 }], 700],
    ['tent', [16, 9.8, 12], [put(round(.2, 9), -3.4, 0), put(round(.2, 7), 3.4, 0), box(1.6, 4.6, 1.3, { x: 6.2, z: 1.2, yaw: .5 })], 700],
    ['water_tower', [8, 24.2, 8], [...feet(2.5, -2.5, 2.5, .28, 15), round(.26, 15), { r: 3.3, h: 23, y0: 15 }], 1000],
    ['radio_mast', [37, 62, 32], [round(.8, 62), ...[1, 3, 5].map(k => put(round(.75, 1), Math.sin(k * Math.PI / 3) * 20, Math.cos(k * Math.PI / 3) * 20))], 1400],
    ['fuel_canopy', [13, 5.9, 9], [put(round(.4, 5), -4.4, 0), put(round(.4, 5), 4.4, 0), box(6.2, 4.4, 5.3, { y0: 4.4 })], 800], ['fuel_pump', [.84, 1.72, .58], box(.4, .3, 1.7), 200],
    // One may walk into the shop: door at x -2.3 in its front (+z), a broken window right of it.
    ['fuel_shop', [10, 3.6, 7.4], [box(.73, .12, 3.2, { x: -3.77, z: 2.88 }), box(.48, .12, 3.2, { x: -1.07, z: 2.88 }), box(2.1, .12, .75, { x: 1.5, z: 2.88 }), box(.45, .12, 3.2, { x: 4.05, z: 2.88 }), box(4.5, .12, 3.2, { z: 2.88, y0: 2.35 }), box(4.5, .12, 3.2, { z: -2.88 }), ...sides.map(f => box(.12, 3, 3.2, { x: f * 4.38 })), box(1.35, .35, 1, { x: 1.6, z: -1.4 }), box(1.5, .2, 1.8, { x: 1.8, z: -2.5 }), box(4.9, 3.4, 3.6, { y0: 3.2 })], 700],
    ['fuel_sign', [2.9, 9.8, .7], [round(.2, 8), box(1.3, .15, 9.8, { x: 1, y0: 7 })], 900],
    ['dial', [28.6, 26, 6.2], [box(9.3, 2.9, 1, { x: -4.6 }), box(3.2, 1.2, 8, { x: -11 }), box(3, 1.2, 13, { x: -5 }), box(3.4, .9, 18, { x: 1.4, y0: 5 }), box(4, .7, 26, { x: 8.8, y0: 14 })], 1100],
    // A black disc fallen on its edge, bitten and cracked, half in the ground, leaning back from +z; its rays reach 4 m further.
    ['fallen_sun', [19.6, 15.4, 8.8], [box(4.9, .95, 6, { z: .2 }), box(3, .8, 8.6, { x: -1, z: -1.4, y0: 5 }), box(6.6, 2.7, .9, { z: .7 })], 1000],
    ['altar', [7.4, 1.4, 7.4], round(1.25, 1.2), 420]
  ], (size, solid, far) => ({ size, solid, far, macro: far >= 600 }));
  T([
    ['kneeler', [1.9, 3.4, 2.5], round(.95, 3.3), 300],                                           // a kneeling stone, half menhir, half mourner
    ['carousel_horse', [.42, 2.15, 1.95], box(.2, .8, 1.9), 190],
    ['lorry', [2.5, 2.9, 6.4], box(1.1, 3.1, 2.6), 280],                                          // a lorry of the old war, front toward +z
    ['hoist', [4, 5.5, 5.3], [...feet(1.7, -2.1, 2.1, .16, 5), box(.45, 1.2, 1.4, { z: .35, y0: .9 })], 300],   // shear-legs over an open grave
    ['army_tent', [7.2, 3.2, 7.1], [...sides.map(f => box(.14, 3.2, 1.3, { x: f * 2.35 })), box(2.35, .12, 2.6, { z: -3.15 }), box(.7, .12, 2.2, { x: -1.65, z: 3.1 }), box(.45, .2, 2, { x: 1.85, z: 3.15 }), put(round(.06, 3), 0, 3.08)], 280]   // open toward +z: one may walk in
  ], (size, solid, far) => ({ size, solid, far }));
  return P;
});
