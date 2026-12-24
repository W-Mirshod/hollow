// The Folded Town's terraces: plans of the houses that share their walls. Shapes: scripts/town/build/terrace.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  // Two houses side by side, mirrored: a front room and a hall with the stairs to the street, a kitchen behind.
  const half = s => ({
    front: [[s * 4.6, 1.5, .75, 2.1, s > 0 ? 'open' : 'pane'], [s * 1.35, .95, 0, 2.05, 'door']],
    back: [[s * 4.4, 1.2, .95, 2.05, 'pane'], [s * 1.6, .95, 0, 2.05, 'door']],
    in: [['z', s * 2.35, .3, 4.1, .12, [[1.2, .9, 0, 2.05, 'arch']]], ['x', .3, Math.min(s * .1, s * 6.4), Math.max(s * .1, s * 6.4), .12, [[s * 1.3, .9, 0, 2.05, 'arch'], [s * 4.9, .9, 0, 2.05, 'arch']]]]
  }), L = half(-1), R = half(1);
  P.house('terr_a', {
    w: 13, d: 8.8, h: 2.6, storeys: 2, size: [13.1, 8.4, 9.4],
    out: [['x', 4.25, -6.5, 6.5, .3, [...L.front, ...R.front]], ['x', -4.25, -6.5, 6.5, .3, [...L.back, ...R.back]], ['z', -6.38, -4.1, 4.1, .24, []], ['z', 6.38, -4.1, 4.1, .24, []]],
    up: [[0, -4.6, 1.3, 3.4, 4.75], [0, -1.35, .8, 3.4, 4.75], [0, 1.35, .8, 3.4, 4.75], [0, 4.6, 1.3, 3.4, 4.75], [1, -4.4, 1.1, 3.5, 4.7], [1, 4.4, 1.1, 3.5, 4.7]],
    in: [['z', 0, -4.1, 4.1, .2, []], ...L.in, ...R.in],
    doors: [{ x: -1.8, z: 4.3, yaw: 0 }, { x: .9, z: 4.3, yaw: 0 }, { x: -1.15, z: -4.3, yaw: Math.PI }, { x: 2.05, z: -4.3, yaw: Math.PI }],
    lamps: [{ x: 4.3, y: 2.1, z: 2.2 }, { x: -4.3, y: 2.1, z: -2 }],
    rooms: [{ id: 'front', x: 4.3, z: 2.2, hx: 1.9, hz: 1.8 }, { id: 'front', x: -4.3, z: 2.2, hx: 1.9, hz: 1.8 }, { id: 'kitchen', x: 3.2, z: -1.9, hx: 3, hz: 2 }, { id: 'kitchen', x: -3.2, z: -1.9, hx: 3, hz: 2 }],
    insides: { a: [], b: [] }, finds: [[5.6, 1.4], [-5.6, -2.8]]
  });
  return P;
});
