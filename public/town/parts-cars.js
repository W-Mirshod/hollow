// The Folded Town: cars, vans and what else was left standing in its streets. Shapes: scripts/town/build/cars.mjs. Front toward +z.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  P.part('car_saloon_a', { size: [1.75, 1.42, 4.3], far: 240, solid: { hx: 0.85, hz: 2.1, h: 1.35 } });
  P.part('car_saloon_b', { size: [1.75, 1.42, 4.3], far: 240, solid: { hx: 0.85, hz: 2.1, h: 1.35 } });
  P.part('car_saloon_c', { size: [1.75, 1.42, 4.3], far: 240, solid: { hx: 0.85, hz: 2.1, h: 1.35 } });
  P.part('car_estate_a', { size: [1.75, 1.48, 4.5], far: 240, solid: { hx: 0.85, hz: 2.2, h: 1.4 } });
  P.part('car_estate_b', { size: [1.75, 1.48, 4.5], far: 240, solid: { hx: 0.85, hz: 2.2, h: 1.4 } });
  P.part('car_small_a', { size: [1.5, 1.38, 3.3], far: 240, solid: { hx: 0.74, hz: 1.6, h: 1.3 } });
  P.part('car_small_b', { size: [1.5, 1.38, 3.3], far: 240, solid: { hx: 0.74, hz: 1.6, h: 1.3 } });
  P.part('car_small_c', { size: [1.5, 1.38, 3.3], far: 240, solid: { hx: 0.74, hz: 1.6, h: 1.3 } });
  P.part('van_a', { size: [1.95, 2.2, 4.8], far: 280, solid: { hx: 0.95, hz: 2.35, h: 2.1 } });
  P.part('van_b', { size: [1.95, 2.2, 4.8], far: 280, solid: { hx: 0.95, hz: 2.35, h: 2.1 } });
  P.part('lorry', { size: [2.5, 3.4, 8.4], far: 340, solid: { hx: 1.25, hz: 4.1, h: 3.2 } });
  P.part('milk_float', { size: [1.7, 2.1, 4], far: 240, solid: { hx: 0.85, hz: 1.95, h: 2 } });
  P.part('car_burnt', { size: [1.75, 1.3, 4.3], far: 240, solid: { hx: 0.85, hz: 2.1, h: 1.2 } });
  P.part('car_crushed', { size: [1.9, .95, 4.4], far: 240, solid: { hx: 0.9, hz: 2.1, h: 0.9 } });
  P.part('caravan', { size: [2.1, 2.5, 5], far: 260, solid: { hx: 1.05, hz: 2.4, h: 2.4 } });
  P.part('bus', { size: [2.5, 4.35, 9.2], far: 380, solid: { hx: 1.25, hz: 4.55, h: 4.2 } });
  P.part('boat_row', { size: [1.4, .6, 3.6], far: 160, solid: { hx: 0.6, hz: 1.6, h: 0.5 } });
  return P;
});
