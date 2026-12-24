// The Folded Town: the railway and the motorway, stretch by stretch. P.rail(b, side), P.motorway(b, side).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  P.rail = () => {}; P.motorway = () => {};
  return P;
});
