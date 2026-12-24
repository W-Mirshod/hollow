// The Folded Town: the Fold's pieces and the lines along which its paper is bent (P.FOLDING), read by the workshop that
// shapes them (scripts/town/build/fold.mjs), by whoever stands them round the town (fold.js) and by the rules.
//
// A piece's own middle is the point of the foot (the line P.foldDepth = 0) it stands at; its front, +z, looks into the town.
// All of them begin BEGIN metres inside the foot, flat, and rise slowly there: that is the street one can still walk up.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  // A line of paper seen from its side. turns: [[metres along it, degrees it has turned up from flat], ...], smooth between;
  // from: the z it begins at. at(u) -> { y, z, turn } (the object is used again).
  function profile(turns, from) {
    const top = turns[turns.length - 1][0], STEP = .5, n = Math.round(top / STEP), Y = new Float64Array(n + 1), Z = new Float64Array(n + 1), T = new Float64Array(n + 1), o = { y: 0, z: 0, turn: 0 };
    // (slopes at the corners as a steady curve wants them, so that it never turns back)
    const K = turns.length, d = [], m = []; for (let i = 0; i + 1 < K; i++) d.push((turns[i + 1][1] - turns[i][1]) / (turns[i + 1][0] - turns[i][0]));
    for (let i = 0; i < K; i++) m.push(i === 0 ? d[0] : i === K - 1 ? d[K - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
    const turn = u => { let i = 0; while (i < K - 2 && u > turns[i + 1][0]) i++; const h = turns[i + 1][0] - turns[i][0], t = Math.min(1, Math.max(0, (u - turns[i][0]) / h)), a = t * t * (3 - 2 * t), b = t * (1 - t) * (1 - t), c = t * t * (t - 1); return (turns[i][1] * (1 - a) + turns[i + 1][1] * a + (m[i] * b + m[i + 1] * c) * h) * Math.PI / 180; };
    Z[0] = from; T[0] = turn(0); for (let i = 1; i <= n; i++) { T[i] = turn(i * STEP); const a = (T[i] + T[i - 1]) / 2; Y[i] = Y[i - 1] + Math.sin(a) * STEP; Z[i] = Z[i - 1] - Math.cos(a) * STEP; }
    function at(u) {
      if (u <= 0) { o.y = 0; o.z = from - u; o.turn = 0; return o; }
      const k = Math.min(n - 1e-6, u / STEP), i = Math.floor(k), f = k - i; o.y = Y[i] + (Y[i + 1] - Y[i]) * f; o.z = Z[i] + (Z[i + 1] - Z[i]) * f; o.turn = T[i] + (T[i + 1] - T[i]) * f; return o;
    }
    // How high it lies over the flat ground at z, on its way up (0 before it begins).
    function rise(z) { if (z >= from) return 0; let i = 1; while (i < n && Z[i] > z && T[i] < 1.4) i++; const f = Math.min(1, Math.max(0, (Z[i - 1] - z) / (Z[i - 1] - Z[i] || 1))); return Y[i - 1] + (Y[i] - Y[i - 1]) * f; }
    return Object.freeze({ at, rise, top, from });
  }
  // The Fold: upright 34 m beyond its beginning and 34 m up, then over like a breaking wave.
  const PROFILE = profile([[0, 0], [8, 14], [30, 52], [52, 86], [72, 93], [104, 101], [140, 125], [176, 152]], 8);
  // The first quarter: it is being turned like a page, stands a little back from upright and curls over at its edge.
  const FIRST = profile([[0, 0], [8, 13], [30, 54], [48, 84], [70, 95], [96, 93], [122, 97], [146, 112]], 36);

  // Where the lamps of each piece burn: x, y, z in decimetres, colour, height; written by the workshop (fold.mjs), not by hand.
  const LAMPS = {"fold_main":[35,93,-10,0,8,-34,169,-115,0,8,35,286,-168,0,8,-34,442,-177,0,8,35,605,-169,0,8,-34,769,-149,0,8,35,926,-116,0,8,-34,1068,-59,0,8,35,1194,28,0,8,-34,1298,140,0,8],"fold_street":[23,82,-14,0,6,-22,149,-113,0,6,23,252,-172,0,6,-22,384,-188,0,6,23,529,-186,0,6,-22,675,-174,0,6,23,819,-153,0,6,23,1082,-65,0,6,-22,1195,13,0,6,23,1291,111,0,6],"fold_closes":[23,82,-14,0,6,-22,174,-134,0,6,23,319,-184,0,6,23,684,-173,0,6,-22,866,-143,0,6,23,1033,-90,0,6,-22,1181,1,0,6,23,1302,125,0,6],"fold_lane":[18,65,-21,0,5,-17,137,-126,0,5,18,247,-190,0,5,-17,384,-206,0,5,18,530,-204,0,5,-17,677,-192,0,5,18,822,-170,0,5,-17,962,-137,0,5,18,1091,-81,0,5,-17,1207,-1,0,5,18,1305,100,0,5],"fold_works":[27,97,-9,0,8,-27,196,-129,0,8,27,357,-171,0,8,-27,557,-168,0,8,27,759,-146,0,8,-27,951,-104,0,8,27,1120,-23,0,8,-27,1261,100,0,8],"fold_park":[82,63,-22,0,4,153,191,-169,0,4,59,393,-208,0,4,-25,618,-200,0,4,-105,841,-169,0,4,-34,1050,-104,0,4,11,1229,16,0,4],"fold_rail":[-50,101,-40,0,7,50,319,-179,0,7,-50,645,-171,0,7,50,963,-111,0,7,-50,1225,48,0,7],"fold_motorway":[36,127,-4,0,11,-36,218,-108,0,11,36,367,-142,0,11,-36,564,-138,0,11,-36,950,-73,0,11,36,1111,7,0,11,-36,1244,127,0,11],"fold_in_flats":[-192,239,-161,0,7,192,432,-182,0,7,-192,645,-170,0,7,192,855,-139,0,7,-192,1047,-76,0,7,192,1211,36,0,7,17,79,-15,0,6],"fold_in_rows":[-85,307,-187,0,6,121,307,-187,0,6,-95,745,-168,0,6,121,745,-168,0,6,-97,1144,-31,0,6,126,1144,-31,0,6],"fold_in_green":[-128,98,-81,0,5,128,345,-204,0,5,-128,667,-192,0,5,128,979,-130,0,5,-128,1241,31,0,5],"fold_in_yards":[-198,100,-24,0,8,188,248,-158,0,8,-198,490,-175,1,8,188,750,-151,0,8,-198,995,-92,0,8,188,1201,34,0,8],"fold_bent_street":[23,82,-14,0,6,-23,149,-113,0,6,23,252,-172,0,6,-23,384,-188,0,6,23,529,-186,0,6,-23,675,-174,0,6,23,819,-153,0,6,-23,956,-119,0,6,23,1082,-65,0,6,-22,1195,13,0,6,22,1291,111,0,6],"fold_bent_closes":[23,82,-14,0,6,-23,174,-134,0,6,23,319,-184,0,6,-23,500,-187,0,6,23,684,-173,0,6,23,1033,-90,0,6,-22,1181,1,0,6],"fold_bent_park":[82,63,-21,0,4,157,191,-167,0,4,61,393,-208,0,4,-26,618,-200,0,4,-108,841,-168,0,4,-34,1050,-104,0,4,11,1229,16,0,4],"fold_bent_in_flats":[-197,239,-158,0,7,197,432,-179,0,7,-197,645,-167,0,7,196,855,-136,0,7,-194,1047,-73,0,7,191,1211,39,0,7,17,79,-15,0,6],"fold_bent_in_rows":[-89,307,-186,0,6,117,307,-186,0,6,-98,745,-168,0,6,115,745,-167,0,6,-85,1144,-30,0,6,107,1144,-30,0,6],"fold_bent_slim":[104,103,-56,0,6,-106,301,-182,0,6,106,587,-181,0,6,-105,875,-141,0,6,104,1129,-36,0,6],"fold_first_mid":[35,82,290,0,8,-34,134,193,0,8,35,223,131,0,8,-34,343,111,0,8,35,479,115,0,8,-34,624,127,0,8,35,770,136,0,8,35,1053,160,0,8,-34,1183,188,0,8],"fold_first_west":[-487,75,271,0,6,-532,133,177,0,6,-532,347,99,0,6,-487,480,103,0,6,-487,761,124,0,6,-532,899,132,0,6,-487,1035,145,0,6],"fold_first_east":[598,63,258,0,5,570,122,165,0,5,535,328,84,0,5,535,452,85,0,5,453,581,96,0,5,456,712,105,0,5,394,841,112,0,5,432,969,122,0,5],"fold_in_square":[-101,96,-82,0,5,101,163,-150,0,5,-101,247,-191,0,5,101,345,-206,0,5,-101,452,-208,0,5,123,772,-164,0,6,-183,772,-164,0,6,-94,1100,-59,0,6,17,1165,-15,0,6,94,1100,-59,0,6]};
  P.FOLDING = Object.freeze({ PROFILE, FIRST, LAMPS, WIDE: 64, LOW: 80, SLIM: 32 });
  // The Fold: straight pieces, then those bent to the corner's round. 64 m ones lie over the 80 m ones between them.
  const wall = (name, w, more) => P.part(name, { size: [w, 150, 62], far: 1150, macro: true, shadow: false, keep: 0, ...more });
  for (const n of ['main', 'street', 'closes', 'lane', 'works', 'park', 'rail', 'motorway']) wall('fold_' + n, 64);
  for (const n of ['flats', 'rows', 'green', 'yards', 'square']) wall('fold_in_' + n, 80);
  for (const n of ['street', 'closes', 'park']) wall('fold_bent_' + n, 64);
  for (const n of ['flats', 'rows']) wall('fold_bent_in_' + n, 80);
  wall('fold_bent_slim', 32);
  // Where it folded first: four pieces that stand at one point, so that they change their detail together. The last is what it
  // was torn from, with the bank of earth at its back; it holds what is solid.
  for (const n of ['mid', 'west', 'east']) P.part('fold_first_' + n, { size: [184, 130, 60], far: 2300, macro: true, shadow: false, keep: 0 });
  P.part('fold_watcher', { size: [1.3, 2.4, 1], far: 420, macro: true, shadow: false, keep: 0 });
  P.part('fold_rope', { size: [1.2, 31, 1], far: 420, macro: true, skyline: false, keep: 0 });
  P.part('fold_ladders', { size: [.6, 15.4, .4], far: 260, macro: true, skyline: false, keep: .5, solid: [{ x: 0, z: 0, r: .35, h: 2 }] });
  const slab = (z0, z1, y0, h, hx = 90, x = 0) => ({ x, z: (z0 + z1) / 2, hx, hz: (z1 - z0) / 2, y0, h });
  P.part('fold_first_under', { size: [202, 130, 72], far: 2300, macro: true, shadow: false, keep: 0, solid: [
    slab(-25, 26.5, 0, 3.4), slab(-14, 24, 3.4, 9), slab(-6, 17, 9, 28, 86), slab(-2, 15, 28, 70, 82), slab(0, 17, 70, 124, 72), ...[-1, 1].flatMap(e => [slab(-19, 10, 0, 2.4, 3.5, e * 93.5), slab(26.5, 33, 0, 1, .7, e * 87.4)])
  ] });
  return P;
});
