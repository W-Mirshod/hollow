// The Folded Town's lands (a first, plain version: each is written anew in its own file).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  for (const [id, name] of [['high', 'The High Street'], ['terrace', 'The Terraces'], ['court', 'The Old Courts'], ['closes', 'The Closes'], ['estate', 'The Estate'], ['works', 'The Works'], ['park', 'The Park'], ['allot', 'The Allotments'], ['flood', 'The Drowned Streets']]) P.land(id, {
    name, ground: { grass: id === 'park' || id === 'allot' ? .9 : .5, mud: .15, wet: .3, yard: id === 'works' || id === 'high' ? .8 : 0 },
    make(b) { for (const s of P.sides(b)) { P.pave(b, s); P.clutter(b, s); if (s.kind === 'rail') P.rail(b, s); if (s.kind === 'motorway') P.motorway(b, s); if (id !== 'park' && id !== 'allot' && s.kind && s.kind !== 'rail' && s.kind !== 'motorway') P.row(b, s, { pick: () => 'terr_a', setback: 1.5 }); } }
  });
  P.land('under', { name: 'Under the town', ground: { yard: 1, grass: 0, wet: .4 }, make() {} });
  return P;
});
