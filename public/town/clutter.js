// The Folded Town: what lies about: parked cars, bins, litter, wires. P.clutter(b, side, opts), P.parked(b, side, opts).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  P.clutter = () => {}; P.parked = () => {};
  return P;
});
