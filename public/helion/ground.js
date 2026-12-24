// The Hollow: the ground of Helion. Dry sea floor, salt pans and the flags of a holy city, laid by the eight masks of
// map.js over one another and lit by the sun and the lamps (public/plain/floor.js does the work; this says of what).
//
//   P.ground(env) -> what P.floor returns: { group, load(), use(world), update(eye, dt, night), setQuality(q), free(), ... }
//
// Everything here is pale, so shape and way are told by what is less pale: cracked mud along the edge of a road, wet salt,
// ash. Surfaces: scripts/helion/surfaces.mjs (metres a repeat and mean colours are its own).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const layer = (name, tile, mean, more) => ({ set: 'helion/g_' + name, mask: name, tile, mean, ...more });
  const LAYERS = [
    layer('salt', 6, [.474, .459, .427], { at: [.3, .62], rag: .7, bump: 1.25, rough: [.35, .95], soaks: .7, lie: .5 }),
    layer('ash', 4, [.147, .145, .138], { at: [.3, .65], rag: .6, rough: [.6, 1] }),
    layer('coral', 3, [.353, .328, .287], { at: [.32, .6], rag: .7, bump: 1.3, rough: [.5, 1] }),
    layer('mud', 3.2, [.216, .204, .182], { at: [.32, .62], rag: .6, bump: 1.2, rough: [.45, 1] }),
    layer('track', 4, [.322, .309, .283], { at: [.3, .6], rag: .5, turned: 0, rough: [.45, 1] }),
    layer('paved', 6, [.405, .398, .384], { at: [.36, .62], rag: .35, turned: 0, bump: .85, rough: [.25, .95], soaks: .6, lie: .35 }),
    layer('sand', 4, [.318, .306, .280], { rough: [.5, 1] })
  ];
  P.ground = env => {
    const bands = P.bands && P.bands(env);
    return P.floor(env, {
      layers: LAYERS, lie: .34, swell: .3, stain: .3,
      // Brine: clear, so it is as dark as the wet salt under it, and still as glass.
      water: { mask: 'wet', level: 0, hollows: .55, color: [.045, .044, .042], ripple: .35 },
      // The shadow bands that crawl over everything white just before the last of the sun goes (sky.js).
      dress: ({ col }) => { if (bands) col.mulAssign(bands); }
    });
  };
  return P;
});
