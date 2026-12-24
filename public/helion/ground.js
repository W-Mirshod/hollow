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
    layer('mud', 3.2, [.262, .254, .236], { at: [.32, .62], rag: .6, bump: 1.2, rough: [.45, 1] }),
    layer('track', 4, [.342, .333, .312], { at: [.3, .6], rag: .5, turned: 0, rough: [.45, 1] }),
    layer('paved', 6, [.405, .398, .384], { at: [.36, .62], rag: .35, turned: 0, bump: .85, rough: [.25, .95], soaks: .6, lie: .35 }),
    layer('sand', 4, [.352, .342, .318], { rough: [.5, 1] })
  ];
  // What still water shows (the game has no reflections to lend): the sky of the hour in few strokes. The haze low down and the
  // dark above it, the sun's ember and its disc, or the corona round the black one, and to the north the wave, red and tall.
  const DISC = Math.cos(6.6 * Math.PI / 180), SHORE = P.SEA.z - P.SEA.halfZ;
  function mirrored(env) {
    const { THREE, TSL } = env, { uniform, vec3, mix, exp, smoothstep, dot } = TSL, color = () => uniform(new THREE.Color()), U = { zen: color(), low: color(), band: color(), warm: color(), disc: color(), wave: color(), corona: uniform(0), near: uniform(0) };
    const SUN = vec3(...P.SUN); let told = -1, dawnWas = -1, foam = 1;
    return {
      sky(d) {
        const c = dot(d, SUN).toVar(), haze = P.air ? P.air(env, d) : TSL.reference('color', 'color', env.scene.fog), low = mix(U.low, haze, exp(d.y.mul(-26)));
        const sky = mix(U.zen, low.mul(1.1), exp(d.y.mul(-5))).add(U.band.mul(exp(d.y.mul(-8)))).add(U.warm.mul(exp(c.sub(1).mul(9)))).add(vec3(1.0, .98, .95).mul(U.corona).mul(exp(c.sub(DISC).mul(60)).min(1))).toVar();
        sky.assign(mix(sky, U.disc, smoothstep(DISC - .0008, DISC + .0008, c)));
        const tall = d.z.negate().mul(U.near).sub(d.y).toVar();                           // (how far under the wave's lip one looks: it is 170 m high there)
        return mix(sky, U.wave.mul(smoothstep(.0, .25, d.y).mul(.7).add(.5)), smoothstep(0, .02, tall));
      },
      update(eye, night) {
        const sky = env.sky, dawn = sky && sky.dawn || 0, off = eye.z - SHORE; foam = Math.max(0, 1 - dawn * 1.6); U.near.value = off > 20 && off < 4200 ? 170 * foam / off : 0;
        if (Math.abs(night - told) < .004 && Math.abs(dawn - dawnWas) < .01 || !P.SKY_HOURS) return; told = night; dawnWas = dawn;
        const h = P.SKY_HOURS.at(night, dawn), k = h.sunK / 5.9; U.zen.value.setRGB(...h.zen); U.low.value.setRGB(...h.low); U.band.value.setRGB(...h.band); U.warm.value.setRGB(...h.warm); U.corona.value = (h.corona || 0) * .8; U.disc.value.setRGB(...h.disc).multiplyScalar(1 - (h.corona || 0));      // (at totality the disc is the black one) U.wave.value.setRGB(.15 * k + .05, .011, .013);
      }
    };
  }
  P.ground = env => {
    const bands = P.bands && P.bands(env), shown = mirrored(env);
    const floor = P.floor(env, {
      layers: LAYERS, lie: .34, swell: .3, stain: .3,
      // Brine: clear, so it has the grey of the wet salt under it, and still as glass.
      water: { mask: 'wet', level: 0, hollows: .55, color: [.175, .170, .158], ripple: .35 },
      sky: d => shown.sky(d),
      // The shadow bands that crawl over everything white just before the last of the sun goes (sky.js).
      dress: ({ col }) => { if (bands) col.mulAssign(bands); }
    });
    const update = floor.update; floor.update = (eye, dt, night) => { shown.update(eye, night || 0); update(eye, dt, night); };
    return floor;
  };
  return P;
});
