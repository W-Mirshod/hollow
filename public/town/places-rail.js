// The Folded Town: the station, and the services on the motorway. Parts: parts-rail.js; the lines they lie on: lines.js.
//
// The station stands south of the railway: forecourt, house, canopy, platform, and at it a train with its doors open, whose
// lights nobody has turned off. In the waiting room the fire burns; in the parcels office hangs one of the four places where
// the story may have left its second fuse. Every clock says eight minutes to two.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lines.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const PI = Math.PI, E = PI / 2, W = -PI / 2, SODIUM = [1, .52, .14], WARM = [1, .64, .29], GAS = [1, .78, .42], RED = [1, .08, .035];
  // Tools in a place's own metres: u to its right, v to where its front looks.
  function frame(b, x0, z0, yaw) {
    const c = Math.cos(yaw), n = Math.sin(yaw), X = (u, v) => x0 + u * c + v * n, Z = (u, v) => z0 + v * c - u * n;
    return {
      at: (u, v) => [X(u, v), Z(u, v)], add: (part, u, v, turn = 0, y = 0, s = 1) => b.add(part, X(u, v), Z(u, v), yaw + turn, s, y), glow: (id, part, u, v, turn = 0, y = 0, s = 1) => b.whileLit(id, part, X(u, v), Z(u, v), yaw + turn, s, y),
      lamp: (u, y, v, color, size, more) => b.lamp(X(u, v), y, Z(u, v), color, size, more), car: (name, u, v, turn, o) => P.car(b, name, X(u, v), Z(u, v), yaw + turn, o), grave: (u, v) => b.grave(X(u, v), Z(u, v)), loot: (kind, u, v) => b.loot(kind, X(u, v), Z(u, v)),
      paint: (ch, u, v, ...r) => b.paint(ch, X(u, v), Z(u, v), ...r), strip: (ch, u, v, u1, v1, ...r) => b.strip(ch, X(u, v), Z(u, v), X(u1, v1), Z(u1, v1), ...r),
      // One of the houses of plans.js with its rooms, its lamps all of one id, its doors: open[i] how far that leaf stands open (null: shut, a door of the rules).
      house(plan, u, v, id, open) {
        const H = P.HOUSES.get(plan), q = (px, pz) => [X(u + px, v + pz), Z(u + px, v + pz)]; b.add(plan, X(u, v), Z(u, v), yaw); b.add(`${plan}_in_a`, X(u, v), Z(u, v), yaw); b.whileLit(id, `${plan}_lit_a`, X(u, v), Z(u, v), yaw);
        H.doors.forEach((d, i) => { const [x, z] = q(d.x, d.z), t = yaw + (d.yaw || 0), leaf = d.leaf || 'leaf_house'; if (open[i] === null) b.door(`${id}/${i}`, leaf, x, z, t); else b.add(leaf, x, z, t - open[i]); });
        const r = H.rooms[0], [hx, hz] = q(r.x, r.z); H.lamps.forEach((l, i) => { const [x, z] = q(l.x, l.z); b.lamp(x, l.y, z, l.color || [1, .66, .3], l.size ?? .5, { id, group: 'house', reach: l.reach, power: l.power, live: l.live || 0, ...(i ? {} : { house: [b.x0 + hx, b.z0 + hz, yaw, r.hx + .4, r.hz + .6] }) }); });
      },
      // Both faces of a dial on its bracket, and their hands.
      clock(id, u, y, v, turn) { this.add('rail_clock', u, v, turn, y); this.glow(id, 'rail_clock_glow', u, v, turn, y); for (const e of [1, -1]) this.add('rail_clock_hands', u + Math.sin(turn) * .134 * e, v + Math.cos(turn) * .134 * e, turn + (e > 0 ? 0 : PI), y); }
    };
  }

  /* ================================================================ the station */
  const AT = P.SPOTS.station, HOUSE = -7.7, EDGE = -20.25, TRAIN = -24 + P.RAILWAY.track, CANOPY = HOUSE - 4.3;     // (z of each from the station's middle; the line's own is -24)
  P.spot('fuse', { x: AT.x + P.RAILWAY.WEST + .3, y: 1.42, z: AT.z + HOUSE - 1.4, yaw: E, place: 'The station' });
  P.spot('stand', { x: AT.x + 7.9, z: AT.z + HOUSE - .9, yaw: 0, place: 'the waiting room at the station', lamp: 'station' });
  // The way in from the High Street: ground nobody else builds on.
  P.landmark({ id: 'station_road', name: AT.name, x: 19, z: -221, r: 9, clear: 6, grass: 0, build(b) {
    b.strip('cobble', -13, 0, 12, 0, 3.6, 1, .3); b.strip('pave', -10, -5, 10, -5, 1.3, 1, .3); b.strip('pave', -10, 5, 10, 5, 1.3, 1, .3); b.strip('wet', -9, 1.4, 6, 1.9, 1.1, .9, 1);
    b.add('kerb', -4, -3.7, 0); b.add('kerb', 4, -3.7, 0); b.add('kerb', -4, 3.7, PI); b.add('kerb', 4, 3.7, PI); b.add('sign_round_b', -8.2, 5.4, W); b.add('bollard', -8.6, -4.6, 0); b.add('litter', 1, -2.4, 1); b.add('bin_street', 6.4, 5, PI); b.grave(2, 5);
    b.add('lamp_old', 1.6, -4.5, 0); b.lamp(1.6, 3.6, -4.5, SODIUM, .85, { id: 'station_road', group: 'street', reach: 15, power: 1.4 }); b.whileLit('station_road', 'lamp_old_glow', 1.6, -4.5, 0);
  } });
  P.landmark({ id: 'station', name: AT.name, x: AT.x, z: AT.z, r: 36, clear: 30, build(b) {
    const f = frame(b, 0, 0, 0), night = { id: 'station:lamps', group: 'street' };
    /* the ground: setts before it, flags along its front, on the platform and through the two gaps beside it */
    for (const v of [-16.3, -8, 4, 12]) f.strip('grass', -30, v, 30, v, 6, 0, .4); f.strip('pave', -32, -16.4, 32, -16.4, 4.3, 1, .25); for (const u of [-20, 20]) f.strip('pave', u, -13, u, -1, 2.4, 1, .4); f.strip('pave', -24, -2.1, 26, -2.1, 1.7, 1, .25);
    f.strip('cobble', -37, 11, 25, 11, 3.5, 1, .3); for (const v of [2.4, 7]) f.strip('cobble', -25, v, 25, v, 3.2, 1, .3); f.strip('yard', -28, -8, -18, -8, 3.6, .8, .5); f.strip('yard', 18, -8, 30, -8, 3.6, .8, .5);
    for (const [u, v, r] of [[-7, 3.4, 2.6], [5, 8.6, 3.2], [15, 2.6, 2], [-19, 9, 2.4], [-22, -16.6, 1.7], [23.6, -17.2, 2], [3, -19.2, 1.5]]) f.paint('wet', u, v, r, .95, 1);
    for (const u of [-16, 0, 16]) f.add('kerb_long', u, -.4, 0); for (const u of [-24, -8, 8, 24]) f.add('rail_edge', u, EDGE, PI);

    /* the house and what hangs on it */
    f.house('rail_station', 0, HOUSE, 'station', [null, 1.9, 1.75]); f.add('tun_fuse', P.RAILWAY.WEST + .08, HOUSE - 1.4, E); f.add('rail_canopy', 0, CANOPY); f.glow(night.id, 'rail_canopy_lit', 0, CANOPY);
    for (const [u, live] of [[-13.5, 0], [-4.4, 0], [3.4, 1], [13.5, 0]]) f.lamp(u, 2.6, CANOPY - 3, GAS, .5, { ...night, reach: 12, power: 1.05, live });
    for (const e of [1, -1]) f.add('rail_clock_hands', -.5, HOUSE + e * 4.352, e > 0 ? 0 : PI, 5.25, 1.75); f.clock('station:clock', 9.2, 2.62, CANOPY - 3.1, E); f.lamp(9.2, 2.62, CANOPY - 3.1, [1, .86, .6], 0, { id: 'station:clock', group: 'station', reach: 5, power: .3 });

    /* the train: three coaches, the last one dark; the middle one's lights are going */
    [-P.RAILWAY.pitch, 0, P.RAILWAY.pitch].forEach((u, i) => { f.add('rail_coach', u, TRAIN); f.add('rail_coach_in', u, TRAIN); if (i === 2) return; const id = 'station:train' + i; f.glow(id, 'rail_coach_lit', u, TRAIN); for (const e of [-5.2, 5.2]) f.lamp(u + e, 2.3, TRAIN + .1, WARM, 0, { id, group: 'rail', reach: 12, power: .95, live: i }); });
    // On the platform: what they had with them, and how fast they went.
    f.add('rail_barrow', -8.6, -14.4, .12); f.add('rail_barrow', 20.8, -13.5, 1.3); f.add('luggage_open', -10.4, -18.3, .7); f.add('luggage_a', 1.4, -18.9, .4); f.add('stuff_suitcase', 6.9, -17.6, 1.9); f.add('stuff_suitcase', 12.4, -18.6, .3); f.add('cap_dropped', 11.2, -18.9, 1); f.add('umbrella', 3.3, -17.8, 2.2); f.add('pram', -15.2, -17.9, 1.2); f.add('litter', -3, -17.5, 2); f.add('litter_b', 14.5, -14, 1); f.add('bin_street', 5.4, -12.5, PI); f.add('bench', 22.6, -11.6, PI); f.add('bench', -20.6, -14.6, PI); f.add('leaves', -26, -15, .6);
    for (const u of [-25.4, 25.2]) { f.add('lamp_old', u, -14.2, PI); f.lamp(u, 3.6, -14.2, SODIUM, .85, { ...night, reach: 15, power: 1.3 }); f.glow(night.id, 'lamp_old_glow', u, -14.2, PI); }
    // Walls to either side, an opening in each; over the line one more, with a way out to the north.
    for (const u of [-27, 26.6]) f.add('rail_wall', u, -8.4, 0); f.add('rail_wall', 18.95, -8.4, E, 0, .5); for (const u of [-17, -9, 6, 14]) f.add('rail_wall', u, -30.7, 0); f.add('weeds', -2, -30.4, 1); f.add('bush_b', 11, -31.6, 2); f.add('weeds', 19, -30.2, 0);

    /* the forecourt: two taxis, one with its door open; a round bed with a tree; the last bus stopped here */
    f.car('car_saloon_c', -6.6, 1.3, E, { lights: true, id: 'station:taxi' }); f.car('car_saloon_a', 1.0, 1.25, E); f.car('van_a', 13.8, 1.35, E + .05); f.car('car_small_c', -17.5, 14.6, W - .08);
    for (const a of [0, 1, 2, 3]) f.add('kerb_corner', 4 + Math.cos(a * E + .785) * 1.41, 8.6 - Math.sin(a * E + .785) * 1.41, a * E + E); f.paint('grass', 4, 8.6, 1.9, .9, .3); f.add('tree_bare_b', 4, 8.6, 1); f.add('bench', 4, 11.6, 0); f.add('leaves', 6.6, 7, 2);
    f.add('phone_box', -11.6, -2.4, 0); f.glow('station:phone', 'phone_box_glow', -11.6, -2.4); f.lamp(-11.6, 2, -2.2, [1, .8, .42], .3, { id: 'station:phone', group: 'street', reach: 7, power: .4, live: 1 }); f.add('post_box', 3.1, -1.3, 0); f.add('bin_bags', 10.8, -2.7, .2); f.add('bus_shelter', 19.6, 14.2, PI); f.add('bus_stop', 16.8, 14, W); f.add('planter', -3.1, -2.5, 0); f.add('planter', 1.9, -2.5, 1); f.add('drain', -2, -.3, 0); f.add('manhole', 11, 6, 1);
    for (const [u, v] of [[-15.8, -1.1], [8.4, -1.1], [-9, 15.4]]) { f.add('lamp_old', u, v, 0); const id = 'station:f' + u; f.lamp(u, 3.6, v, SODIUM, .9, { id, group: 'street', reach: 16, power: 1.5, live: u === 8.4 ? 1 : 0 }); f.glow(id, 'lamp_old_glow', u, v); }
    f.add('tree_bare_a', 26.6, 7, 2); f.add('tree_bare_b', -24.6, 16.6, .4, 0, .9); f.add('bush_a', 27.6, 2, 1); f.add('bush_a', 24.8, 17.4, 2); f.add('bush_b', 27, 12, 1); f.add('litter', -12, 6, 1); f.add('litter_b', 9.6, 4, 2);

    f.loot('med', 14.6, HOUSE - 1.6); f.loot('cells', -15.1, HOUSE + 2.4); f.loot('ammo', P.RAILWAY.pitch + 1.6, TRAIN); if (b.chance(.6)) f.loot('med', -P.RAILWAY.pitch - 3, TRAIN);
    for (const [u, v] of [[-14, HOUSE + .6], [14.6, HOUSE - .4], [-.4, HOUSE + 1.4], [24, -16], [-24, -17.4], [12.6, 5.6], [-13, 10], [22, 8], [-22, -3.6], [23, -3.8], [8, -27.4], [-12, -27.6]]) f.grave(u, v);
  } });

  /* ================================================================ the services */
  // On the east side of the southward road, five hundred metres and more from the railway: pumps under a slab, a long room of glass.
  const S = { x: -2000, z: 312 };
  for (const [id, z] of [['services_in', 279], ['services_out', 345]]) P.landmark({ id, x: -2033.4, z, r: 7.4, clear: 3, build() {} });
  P.landmark({ id: 'services', name: 'The services', x: S.x, z: S.z, r: 31, clear: 24, grass: 0, build(b) {
    const f = frame(b, 0, 0, W), street = { group: 'street' };       // u: south, v: west, to the road
    f.strip('asphalt', -40, 35.4, -20, 23, 3.6, 1, .3); f.strip('asphalt', 20, 23, 40, 35.4, 3.6, 1, .3); for (const v of [21, 14, 7, 0]) f.strip('asphalt', -22, v, 22, v, 4.2, 1, .3); f.strip('yard', -20, -8, 20, -8, 6, .9, .4); f.strip('yard', -18, -18, 18, -18, 6, .8, .7); f.strip('pave', -10, -2.4, 16, -2.4, 1.5, 1, .3);
    for (const [u, v, r] of [[-8, 18, 3], [6, 21, 2.4], [-14, 4, 2.6], [12, 6, 2], [0, 12, 1.6]]) f.paint('wet', u, v, r, .95, 1);
    f.house('road_canteen', 3, -8.4, 'services', [1.9]);
    f.add('road_pumps', 1, 12.6); f.glow('services:pumps', 'road_pumps_lit', 1, 12.6); for (const [u, v, power, live] of [[-2, 14.7, .5, 1], [4, 12.6, 1.5, 0]]) f.lamp(u, 4.1, v, [.84, 1, .82], 0, { id: 'services:pumps', ...street, reach: 15, power, live });
    f.car('car_saloon_b', 1.6, 16.6, W + .03); f.car('car_estate_a', -1.8, 8.9, E, { lights: true, id: 'services:car' }); f.car('lorry', -16.4, 1.2, .1); f.car('caravan', -20.6, .4, .06); f.car('car_small_a', 9.8, 1.8, PI + .04); f.car('car_small_b', 13, 1.7, PI - .05); f.car('car_burnt', 19.4, 9.6, .8);
    f.add('bin_bags', 14.6, -13, .4); f.add('drum', 14, -14.6, 0); f.add('box_wood', 12.9, -14.4, .3); f.add('pallet', -5.4, -14.6, .2); f.add('bench', -5.6, -2.6, 0); f.add('bin_street', -2.6, -2.8, 0); f.add('phone_box', 13.6, -3, 0); f.add('litter', 3, 4, 1); f.add('litter_b', -6, 20, 1); f.add('luggage_open', -4.8, 10, .6); f.add('leaves', -9, -4, 1); f.add('cone', 17, 7.4, 1); f.add('cone', 21.6, 8, 2); f.add('stuff_tyre', 17.8, 12, 1); f.add('hoarding', -14, -11.6, .2);
    for (const [u, v] of [[-13.5, 21], [16, 20.5]]) { const id = 'services:l' + u; f.add('lamp_tall', u, v, PI); f.lamp(u, 9.1, v - 2.34, SODIUM, 1.7, { id, ...street, reach: 27, power: 5.2, live: u < 0 ? 0 : 1 }); f.glow(id, 'lamp_tall_glow', u, v, PI); }
    for (let i = 0; i < 6; i++) f.add('tree_poplar', -20 + i * 7.4, -23.5 - (i % 2) * 1.6, i, 0, .85 + (i % 3) * .1); for (const [u, v] of [[-24, -10], [24, -9], [22, -17], [-23, 9]]) f.add('bush_a', u, v, u);
    f.loot('med', 9.6, -6.2); f.loot('ammo', -3.4, -11); if (b.chance(.5)) f.loot('cells', 11, -10); for (const [u, v] of [[-3, -7.6], [10, -5.4], [-18, -8], [16, -9], [-8, 14.6], [8, 9.4], [20, 2]]) f.grave(u, v);
  } });
  return P;
});
