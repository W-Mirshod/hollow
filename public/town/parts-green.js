// The Folded Town: trees, hedges and weeds for every land. Shapes: scripts/town/build/green.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  P.part('tree_plane_a', { size: [8, 11, 8], far: 380, solid: { r: .32, h: 6 }, keep: 1 });
  P.part('tree_plane_b', { size: [6.7, 9, 5], far: 380, solid: { r: .28, h: 6 }, keep: 1 });
  P.part('tree_bare_a', { size: [5.8, 8.5, 5.8], far: 360, solid: { r: .24, h: 6 }, keep: 1 });
  P.part('tree_bare_b', { size: [7.4, 10.6, 7.4], far: 360, solid: { r: .3, h: 6 }, keep: 1 });
  P.part('tree_poplar', { size: [2.8, 16, 3.1], far: 380, solid: { r: .3, h: 8 }, keep: 1 });
  P.part('tree_willow', { size: [8.5, 8, 8.5], far: 380, solid: { r: .4, h: 5 }, keep: 1.2 });
  P.part('tree_yew', { size: [4.5, 6, 4.5], far: 340, solid: { r: 1.1, h: 5 } });
  P.part('bush_a', { size: [2, 1.4, 1.8], far: 160, solid: { r: .7, h: 1.2 } });
  P.part('bush_b', { size: [1.3, .9, 1.2], far: 130 });
  P.part('hedge', { size: [2.4, 1.55, .82], far: 220, solid: { hx: 1.2, hz: 0.3, h: 1.5 } });
  P.part('hedge_low', { size: [2.4, .8, .62], far: 160, solid: { hx: 1.2, hz: 0.22, h: 0.75 } });
  P.part('hedge_wild', { size: [2.5, 2.55, 1.6], far: 240, solid: { hx: 1.2, hz: 0.42, h: 1.7 } });
  P.part('ivy', { size: [2.6, 3, .3], far: 160 });
  P.part('weeds', { size: [1.6, .55, 1.4], far: 60 });
  P.part('reeds', { size: [2.65, 1.75, 2.45], far: 150 });
  P.part('leaves', { size: [2.6, .1, 2.2], far: 50, keep: 0, shadow: false });
  P.part('log', { size: [3.5, .6, .75], far: 120, solid: { hx: 1.65, hz: 0.24, h: 0.45 } });
  return P;
});
