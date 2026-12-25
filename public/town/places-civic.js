// The Folded Town: cinema, arcade and baths, set down in their streets with their lamps, doors, seats and secrets. Their walls and
// sizes: parts-civic.js; their shapes: scripts/town/build/civic.mjs. All of it lies within a few minutes of the market.
//
//   cinema   north side of Market Street. The blade on its tower burns red on a current nobody pays for ('cinema:sign'); the rest
//            of its front waits for the breaker (group 'mains'). In the hall the picture is still running ('cinema:screen').
//   arcade   from the street z = 128 through to a yard behind the High Street. Under its dome sits the laughing man:
//            P.spot('laughs', { x, y, z, yaw, lamp, fit }), drawn and thrown about by life.js as a spot of the kind 'rocks'. A fit
//            comes over him every fit.every seconds and lasts fit.lasts. The lit place round him is the only 'house' of the three.
//   baths    south side of the street z = 128. The pool is a hand of black water on the bare ground: one may walk on it.
// Lamps: 'cinema:sign' 'cinema:canopy' (mains) 'cinema:foyer' 'cinema:screen' 'cinema:back' 'cinema:exit' 'cinema:yard' | 'arcade:gallery'
// 'arcade:case' (house) 'arcade:machines' 'arcade:shop' 'arcade:mirrors' 'arcade:yard' | 'baths:door' 'baths:hall' 'baths:slip'
// 'baths:boiler' 'baths:work' 'baths:yard'. Groups: each building's own name, but for the yards ('street') and the sign ('sign').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { cinema: C, arcade: A, baths: B } = P.CIVIC, PI = Math.PI, H = PI / 2, RED = [1, .12, .04], WARM = [1, .64, .3], SODIUM = [1, .52, .14], PALE = [.6, .74, .92], FIRE = [1, .3, .07], GAS = [.7, 1, .72];
  // How he laughs: thrown back and shaken, then quite still, upright, until the next one. t: his own clock (it stops with his lamp).
  const FIT = { every: 17, lasts: 7.5 }, ease = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); }, fit = t => { const u = t % FIT.every; return ease(u / .35) * ease((FIT.lasts - u) / 1.6); };
  const LAUGH = { axis: 'x', second: 'z', angle: t => .05 + fit(t) * (-.24 + .13 * Math.sin(t * 10.4) + .05 * Math.sin(t * 3.1)), across: t => fit(t) * .075 * Math.sin(t * 5.2 + 1), lift: t => fit(t) * .012 * Math.abs(Math.sin(t * 10.4)) };
  // A building's own metres to the world's: (0, 0) its middle, yaw the way its front looks.
  const frame = (X, Z, yaw) => { const c = Math.cos(yaw), n = Math.sin(yaw); return (x, z) => ({ x: X + x * c + z * n, z: Z + z * c - x * n }); };
  // What build() gets, in the building's own metres.
  function site(b, yaw) {
    const at = frame(0, 0, yaw), put = (f, x, z, ...r) => { const p = at(x, z); return f(p.x, p.z, ...r); };
    return {
      b, at, add: (part, x, z, turn = 0, y = 0, s = 1, tx = 0, tz = 0) => put((X, Z) => b.add(part, X, Z, yaw + turn, s, y, tx, tz), x, z), lit: (id, part, x, z, turn = 0, y = 0) => put((X, Z) => b.whileLit(id, part, X, Z, yaw + turn, 1, y), x, z),
      lamp: (id, x, y, z, color, power, reach, more) => put((X, Z) => b.lamp(X, y, Z, color, more && more.size || 0, { id, power, reach, ...more }), x, z), door: (id, part, x, z, turn = 0) => put((X, Z) => b.door(id, part, X, Z, yaw + turn), x, z),
      paint: (ch, x, z, r, v, soft) => put((X, Z) => b.paint(ch, X, Z, r, v, soft), x, z), strip: (ch, x0, z0, x1, z1, half, v, soft) => { const p = at(x0, z0), q = at(x1, z1); b.strip(ch, p.x, p.z, q.x, q.z, half, v, soft); }, grave: (x, z) => put((X, Z) => b.grave(X, Z), x, z), loot: (kind, x, z) => put((X, Z) => b.loot(kind, X, Z), x, z)
    };
  }
  // Two leaves in a doorway u wide at x of a wall at z that looks to +z: a, c: how far each stands open (0: shut; more than 0: out; under 0: in).
  function pair(k, id, x, z, a, c, s = 1) { for (const [e, open] of [[-1, a], [1, c]]) { const hx = x + e * s * 1.02, turn = e < 0 ? -open : PI + open; if (open) k.add('civ_leaf', hx, z, turn, 0, s); else k.door(`${id}/${e < 0 ? 0 : 1}`, 'civ_leaf', hx, z, turn); } }

  /* ================================================================ the cinema */
  const CIN = { x: 192, z: -32, yaw: 0 }, cin = frame(CIN.x, CIN.z, CIN.yaw);
  { const p = cin(C.fuse.x, C.fuse.z + .24); P.spot('fuse', { ...p, y: C.fuse.y, yaw: CIN.yaw, place: 'the cinema, behind the screen' }); }
  P.landmark({ id: 'cinema', name: 'The cinema', x: CIN.x, z: CIN.z, r: 29.4, clear: 27, build(b) {
    const k = site(b, CIN.yaw); k.strip('grass', 0, -24, 0, 22, 14.5, 0, 1); k.strip('yard', 0, -28, 0, 21, 15, 1, 1.5); k.strip('pave', -13, 23.4, 13, 23.4, 1, 1, .5);
    k.add('civ_cinema', 0, 0); k.add('civ_cinema_in', 0, 0);
    // The blade: one lamp for the street, and what burns of its tubes. The canopy, the crown and the long window come back with the mains.
    k.lamp('cinema:sign', -9.9, 9.5, 25.9, RED, 5.5, 23, { live: .6, group: 'sign' }); k.lit('cinema:sign', 'civ_sign_glow', 0, 0);
    for (const x of [-3.6, 5.6]) k.lamp('cinema:canopy', x, 2.8, 24.5, WARM, 2.2, 15, { group: 'mains' }); k.lamp('cinema:canopy', 0, 3.6, 17.2, WARM, 2.4, 15, { group: 'mains' }); k.lit('cinema:canopy', 'civ_mains_glow', 0, 0); k.lit('cinema:canopy', 'civ_foyer_glow', 0, 0);
    k.lamp('cinema:foyer', 0, 3.45, 17.2, WARM, 1.5, 14, { group: 'cinema', live: .4 }); k.lamp('cinema:foyer', 0, 1.9, 20.45, WARM, .4, 4, { group: 'cinema', live: .4 });
    // The picture. Its light goes down the hall and finds whoever sits there.
    k.lamp('cinema:screen', 0, 4.4, C.screen.z + 5.6, PALE, 20, 29, { live: .7, group: 'cinema' }); k.lit('cinema:screen', 'civ_screen_glow', 0, C.screen.z + .03, 0, C.screen.y0);
    k.lamp('cinema:back', 3.4, 2.35, -21.7, SODIUM, 4.4, 17, { live: .6, group: 'cinema', size: .3 }); k.lamp('cinema:back', -7.4, 2.6, -20.4, [1, .62, .3], 2.4, 13, { live: .4, group: 'cinema' }); for (const e of [-1, 1]) k.lamp('cinema:exit', e * 10.2, 2.75, -13.6, GAS, .35, 6, { group: 'cinema' });
    k.add('tun_fuse', C.fuse.x, C.fuse.z);
    // Two hundred and forty seats, and those who kept theirs.
    const taken = []; for (const z of C.rows) for (const x of C.blocks) k.add('civ_row', x, z, PI);
    const sit = (i, x, kind, lean = 0) => { const X = C.blocks[x < 0 ? 0 : 1] + (Math.abs(x) - 6.5) * C.seat * Math.sign(x), key = i + ':' + x; if (taken.includes(key)) return; taken.push(key); k.add(kind, X, C.rows[i] + .1, PI + lean, .02); };
    sit(8, -3, 'civ_sitter'); sit(5, 4, 'civ_sitter_b', .1); sit(5, 5, 'civ_sitter'); sit(1, -9, 'civ_sitter_b', -.12); sit(9, 12, 'civ_sitter'); for (let i = 0; i < 5; i++) sit(Math.floor(b.rnd() * 10), (1 + Math.floor(b.rnd() * 12)) * (b.chance(.5) ? 1 : -1), b.chance(.6) ? 'civ_sitter' : 'civ_sitter_b', b.rand(-.12, .12));
    pair(k, 'cinema:left', -3.4, 22.86, 0, 0); pair(k, 'cinema:door', 0, 22.86, -1.5, -1.2); pair(k, 'cinema:right', 3.4, 22.86, 1.45, 0);
    k.add('leaf_steel', 11.02, -13.05, H - 1.2); k.add('leaf_steel', -11.02, -14.15, -H + .4); k.add('leaf_steel', -5.8, -22.86, PI + 1.3);
    // The yard: tins of film, bins, a lamp over the back door.
    k.add('lamp_wall', -4.7, -23.02, PI, 2.4); k.lamp('cinema:yard', -4.7, 2.76, -23.5, SODIUM, .7, 11, { group: 'street', live: 1, size: .7 }); k.lit('cinema:yard', 'lamp_wall_glow', -4.7, -23.02, PI, 2.4);
    k.add('stuff_crates', 2, -24.2, .1); k.add('bin_bags', 5.3, -24.2, .4); k.add('bin_down', -9.4, -24.6, 1.2); k.add('stuff_chair', -2.6, -24.4, 2.6); k.add('bin_open', 13.2, 3.4, H); k.add('stuff_boxes', -12.6, 6.6, .3); k.add('litter', 1, 25, .4); k.add('litter_b', 14, -8, 1.2);
    k.paint('wet', 0, -26, 3.4, .9, 1.6); k.paint('wet', 13.5, 8, 2, .95, 1); k.paint('wet', -13.4, -4, 2.2, .9, 1);
    for (const [x, z] of [[14.2, -2], [-14, -9], [8, -26], [-8, -26.5], [0, 10.4], [9.3, 6], [-9.3, -8], [0, -10], [8, -19.5]]) k.grave(x, z); k.loot(b.pick(['ammo', 'cells']), 9.3, -11.2); k.loot('med', -11.2, 14.4);
  } });

  /* ================================================================ the arcade */
  const ARC = { x: 98, z: 91.9, yaw: 0 }, arc = frame(ARC.x, ARC.z, ARC.yaw), CASE = A.case;
  { const p = arc(1.6, -2.4), q = arc(CASE.x, CASE.z); P.spot('stand', { ...p, yaw: ARC.yaw, place: 'the arcade, under the dome', lamp: 'arcade:case' }); P.spot('laughs', { ...q, y: CASE.y + .06, yaw: ARC.yaw, lamp: 'arcade:case', fit: FIT, place: 'arcade' }); P.spot('rocks', { ...arc(CASE.x, CASE.z - .02), y: CASE.y + .06, yaw: ARC.yaw, part: 'civ_automaton', needs: 'arcade:case', far: 60, move: LAUGH }); }
  P.landmark({ id: 'arcade', name: 'The arcade', x: ARC.x, z: ARC.z, r: 13, clear: 11, build(b) {
    const k = site(b, ARC.yaw); k.strip('grass', 0, -25, 0, 22, 9, 0, 1); k.strip('yard', 0, -27, 0, 21, 8.6, 1, 1.5); k.strip('pave', -7, 23.3, 7, 23.3, 1, 1, .5);
    k.add('civ_arcade', 0, 0); k.add('civ_arcade_in', 0, 0);
    // One globe of three still burns in the gallery, red bulbs round the case, the machines play to themselves.
    k.lamp('arcade:gallery', 0, 4.1, 11, WARM, 3.6, 18, { group: 'arcade', live: .7, size: .5 }); k.lit('arcade:gallery', 'civ_arcade_glow', 0, 0);
    { const p = k.at(0, -4.5); k.lamp('arcade:case', CASE.x, 2.05, CASE.z + 1.1, WARM, 1.5, 12, { group: 'house', house: [ARC.x + p.x, ARC.z + p.z, ARC.yaw, 5, 3.3] }); k.lamp('arcade:case', CASE.x, 2.9, CASE.z - 1.6, [1, .44, .16], .9, 9, { group: 'house' }); k.lit('arcade:case', 'civ_case_glow', 0, 0); }
    for (const z of [10.6, 6.25, 1.9]) { k.add('civ_machines', 6.42, z, -H); k.lit('arcade:machines', 'civ_machines_glow', 6.42, z, -H); } for (const [z, c] of [[8.6, [1, .5, .24]], [3.4, [.55, .8, .72]]]) k.lamp('arcade:machines', 5.2, 1.7, z, c, 1.5, 8, { group: 'arcade', live: .8 });
    k.lamp('arcade:shop', -5.4, 1.7, 14.2, WARM, 1, 9, { group: 'arcade', live: .4 }); k.lamp('arcade:shop', -5, 1.75, 3.5, [1, .74, .42], .8, 8, { group: 'arcade' }); k.lamp('arcade:mirrors', -1.2, 2.6, -15.1, PALE, 2.6, 13, { group: 'arcade', live: 1 }); k.lamp('arcade:mirrors', 3.6, 2.7, -21.4, PALE, .9, 9, { group: 'arcade' });
    for (const [x, z, turn] of [[-2.38, 16.45, H - 1.9], [-2.38, 2.95, H - 1.5], [2.38, 18.25, -H - 1.7]]) k.add('leaf_shop', x, z, turn); k.add('leaf_steel', 4.34, -22.9, PI + 1.25);
    k.add('lamp_wall', 1.6, -23.02, PI, 2.5); k.lamp('arcade:yard', 1.6, 2.86, -23.5, SODIUM, .8, 12, { group: 'street', size: .7 }); k.lit('arcade:yard', 'lamp_wall_glow', 1.6, -23.02, PI, 2.5);
    k.add('stuff_rocking_horse', .9, 21.2, .5); k.add('stuff_crates', -5.6, -24.1, .05); k.add('bin_bags', -2.4, -24.1, .3); k.add('stuff_box', -1.7, 20.4, .5); k.add('litter', .6, 14, 1.1); k.add('glass_spill', .5, 17.2, .7); k.add('glass_spill', -.9, 9.4, 2.2); k.add('stuff_wheelchair', -1.55, -2.2, 2.7);
    k.paint('wet', 0, -26, 2.6, .9, 1.4); for (const [x, z] of [[0, 19.5], [0, 6], [-4.6, 9.4], [4.4, -9.4], [-5, -20.4], [6, -25], [-6, -25.6], [4.6, 16.6]]) k.grave(x, z); k.loot(b.pick(['ammo', 'cells', 'med']), -3.4, 13.4);
  } });
  // (it is long and narrow: two more circles keep the land off its ends)
  for (const [id, z, r] of [['arcade_street', 15.2, 11.2], ['arcade_yard', -16, 11.6]]) { const p = arc(0, z); P.landmark({ id, x: p.x, z: p.z, r, clear: 7, build() {} }); }

  /* ================================================================ the baths */
  const BAT = { x: -192, z: 157, yaw: PI }, bat = frame(BAT.x, BAT.z, BAT.yaw);
  { const p = bat(B.fuse.x, B.fuse.z + .24); P.spot('fuse', { ...p, y: B.fuse.y, yaw: BAT.yaw, place: 'the baths, by the boilers' }); }
  P.landmark({ id: 'baths', name: 'The baths', x: BAT.x, z: BAT.z, r: 29, clear: 26, build(b) {
    const k = site(b, BAT.yaw), W = B.basin; k.strip('grass', 0, -24, 0, 22, 15.5, 0, 1); k.strip('yard', 0, -28, 0, 21, 15.5, 1, 1.5); k.strip('pave', -14, 23.5, 14, 23.5, 1.1, 1, .5); k.strip('wet', 0, W.z0 + 5.2, 0, W.z1 - 5.2, 6, 1, .15);
    k.add('civ_baths', 0, 0); k.add('civ_baths_in', 0, 0);
    for (const z of B.runs) for (const e of [-1, 1]) k.add('civ_cubicles', e * 10.62, z, -e * H);
    // Two green globes at the door; a warm one behind the ticket window; one cold lamp over the water, which holds it twice.
    k.lamp('baths:door', 0, 2.95, 24.1, GAS, 2, 15, { group: 'baths', size: 0 }); for (const e of [-1, 1]) k.lamp('baths:door', e * 2.15, 2.95, 23.7, GAS, .12, 4, { group: 'baths', size: .7 }); k.lit('baths:door', 'civ_baths_glow', 0, 0); k.lamp('baths:door', 0, 2.3, 18.4, WARM, 1, 9, { group: 'baths' });
    k.lamp('baths:hall', 0, 5.6, 4.6, [.72, .9, .82], 7.5, 21, { group: 'baths', size: .9 }); k.lamp('baths:hall', 0, 4.4, -8.6, [.72, .9, .82], 2, 15, { group: 'baths', live: 1, size: .5 });
    k.lamp('baths:slip', -8.4, 2.5, 18, PALE, .7, 8, { group: 'baths', live: 1 });
    k.lamp('baths:boiler', 6.8, 1, -16.5, FIRE, 2.1, 12, { group: 'baths', live: .8 }); k.lit('baths:boiler', 'civ_boiler_glow', 0, 0); k.lamp('baths:work', .9, 2.5, -21.6, WARM, .9, 9, { group: 'baths', live: .3, size: .25 }); k.lamp('baths:work', -6.4, 2.7, -18.6, [1, .72, .4], 2.2, 14, { group: 'baths', size: .3 }); k.lamp('baths:slip', 9.4, 2.7, 18.4, [.78, .9, .8], 1.1, 11, { group: 'baths', size: .3 });
    k.add('tun_fuse', B.fuse.x, B.fuse.z);
    for (const [x, n] of [[-7.2, 0], [-6.3, 1], [5.4, 0]]) k.add(n ? 'civ_sitter_b' : 'civ_sitter', x, 13.65, PI, B.balcony.y + .02);
    pair(k, 'baths:door', 0, 22.86, -1.35, -.5, 1.14); k.add('leaf_steel', -11.52, -12.55, -H - 1.3); k.add('leaf_steel', -6.4, -22.86, PI + 1.5);
    k.add('stuff_wheelchair', -7.6, 11.6, 2.4); k.add('stuff_bucket', 8.2, -5.6, 0); k.add('stuff_shoes', -8.7, 3.2, .4); k.add('stuff_mattress', 2.4, 4.6, .8, .02); k.add('stuff_suitcase', 8.6, 1.2, .5);
    k.add('stuff_barrel', 3.4, -24.4, 0); k.add('drum', 4.6, -24.3, 0); k.add('stuff_crates', -10.4, -24.2, 0); k.add('bin_bag', 13, 9.6, .4); k.add('pallet', 8.8, -24.4, .2); k.add('litter', 1.4, 24.4, .8);
    k.add('lamp_wall', -5.3, -23.02, PI, 2.5); k.lamp('baths:yard', -5.3, 2.86, -23.5, SODIUM, .7, 11, { group: 'street', live: 1, size: .7 }); k.lit('baths:yard', 'lamp_wall_glow', -5.3, -23.02, PI, 2.5);
    k.paint('wet', 0, -26.4, 3, .9, 1.5); k.paint('wet', 7, 11.6, 1.2, .8, .8); for (const [x, z] of [[0, 4], [0, -6], [-7.8, -3], [7.8, 8], [13.6, 2], [-13.4, -6], [-9.6, -17], [0, -26], [9, -26]]) k.grave(x, z); k.loot(b.pick(['med', 'ammo']), -9.4, -19.4);
  } });
  return P;
});
