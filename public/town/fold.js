// The Folded Town: the wall the town is folded into, all round it, and the quarter that folded first.
//
//   P.foldLine() -> [{ part, s, x, z, yaw }]    every piece of the Fold: s metres along its foot (P.foldAt)
//   P.fold(env) -> scenery                      the glow round the lamps on it and the cloud at its top (map.js: scenery)
//   P.foldRise(x, z) -> metres                  how high the street under a point lies over the flat ground, near the foot: a
//                                               survivor who walks to the end of a street is seen to go a few steps up it.
//                                               The level gives it as its floorAt; 0 nearly everywhere, and quick to say so
// Pieces and the lines they are bent along: parts-fold.js. Shapes: scripts/town/build/fold.mjs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./street.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { FOLD, FOLD_LENGTH: ROUND, foldAt, hash, BLOCK } = P, { PROFILE, FIRST, WIDE, LOW, SLIM } = P.FOLDING;
  const LINES = FOLD.half / BLOCK, LEG = FOLD.half - FOLD.corner, ARC = Math.PI / 2 * FOLD.corner, SIDE = 2 * LEG + ARC;       // half a straight side, a corner, both

  /* ---------------------------------------------------------------- where each piece stands */
  // Where a street line meets the foot: along the side `k` (0 north, 1 east, 2 south, 3 west), and what street it is there.
  function arrival(side, n) {
    const axis = side % 2 ? 'x' : 'z', sign = side === 0 || side === 3 ? -1 : 1; let t = sign * FOLD.half, at = 0;
    for (let i = 0; i < 6; i++) { at = P.line(axis, n)(t); const off = Math.abs(at) - LEG; t = sign * (off > 0 ? LEG + Math.sqrt(Math.max(0, FOLD.corner * FOLD.corner - off * off)) : FOLD.half); }
    // metres along the foot: turned back to the north side, where they are its x
    const [x, z] = side === 0 ? [at, t] : side === 1 ? [at, -t] : side === 2 ? [-at, -t] : [-at, t], off = Math.abs(x) - LEG, s = off > 0 ? Math.sign(x) * (LEG + Math.atan2(off, -z - LEG) * FOLD.corner) : x;
    return { s: ((side * SIDE + s) % ROUND + ROUND) % ROUND, street: P.street(axis, n, Math.floor((t - sign * 12) / BLOCK)) };
  }
  const isRound = s => { const t = ((s + LEG) % SIDE + SIDE) % SIDE; return t > 2 * LEG + 10 && t < SIDE - 10; };
  const landBy = s => { const p = foldAt(s); return P.landNear(p.x + p.inX * 40, p.z + p.inZ * 40); };
  function pieceFor(street, s, round) {
    const kind = street && street.kind, land = landBy(s), r = hash(Math.round(s), 3, 71, 5);
    if (round) return !kind ? 'fold_bent_park' : land === 'closes' || r < .35 ? 'fold_bent_closes' : 'fold_bent_street';
    if (!kind) return 'fold_park';
    if (kind !== 'street') return 'fold_' + kind;
    return land === 'closes' ? r < .8 ? 'fold_closes' : 'fold_street' : land === 'works' ? 'fold_works' : r < .12 ? 'fold_closes' : 'fold_street';
  }
  // What lies between two streets, by the land before it, never the same twice running.
  const BETWEEN = { works: ['yards', 'rows', 'yards', 'flats'], estate: ['flats', 'green', 'square'], allot: ['green', 'rows', 'green', 'square'], park: ['green', 'square', 'flats'], closes: ['green', 'square', 'flats', 'rows'], terrace: ['rows', 'flats', 'square', 'yards', 'green'], court: ['rows', 'square', 'yards'], high: ['square', 'rows', 'flats'], flood: ['rows', 'green', 'yards'] };
  let line = null;
  function foldLine() {
    if (line) return line; const l = [], out = [];
    for (let side = 0; side < 4; side++) for (let n = 1 - LINES; n < LINES; n++) l.push(arrival(side, n));
    l.sort((a, b) => a.s - b.s);
    // (in each corner two streets meet right on the foot: one piece for both)
    const on = []; for (const a of l) { const b = on[on.length - 1]; if (b && a.s - b.s < 40) { b.s = (a.s + b.s) / 2; b.street = b.street || a.street; } else on.push({ ...a }); }
    const add = (part, s) => { const p = foldAt(s); out.push(Object.freeze({ part, s, x: p.x, z: p.z, yaw: Math.atan2(p.inX, p.inZ) })); };
    let last = '';
    on.forEach((a, i) => {
      const b = on[(i + 1) % on.length]; add(pieceFor(a.street, a.s, isRound(a.s)), a.s);
      let from = a.s + WIDE / 2, to = (b.s < a.s ? b.s + ROUND : b.s) - WIDE / 2;
      for (let k = 0; to - from > LOW + 1 && k < 3; k++) { if (k % 2) { add('fold_bent_slim', to - SLIM / 2); to -= SLIM; } else { add('fold_bent_slim', from + SLIM / 2); from += SLIM; } }
      const s = (from + to) / 2, round = isRound(s), list = round ? ['flats', 'rows'] : BETWEEN[landBy(s)] || BETWEEN.terrace; let pick = Math.floor(hash(Math.round(s), 9, 73, 5) * list.length); if (list[pick] === last) pick = (pick + 1) % list.length; last = list[pick];
      add((round ? 'fold_bent_in_' : 'fold_in_') + last, s);
    });
    return line = Object.freeze(out.sort((a, b) => a.s - b.s));
  }
  P.fixed(f => { for (const p of foldLine()) f.add(p.part, p.x, p.z, p.yaw); });

  /* ---------------------------------------------------------------- where it folded first */
  // The High Street and the quarter round it, turned up like a page. Its four pieces stand at one point: where the page would
  // meet the ground if it had no curve. It begins to rise `FIRST.from` metres south of that.
  const AT = P.SPOTS.firstFold, PAGES = ['fold_first_under', 'fold_first_mid', 'fold_first_west', 'fold_first_east'];
  P.fixed(f => { for (const n of PAGES) f.add(n, AT.x, AT.z); });
  // The two blocks it stands in have no houses: they are up there. (No land may build on them, so every land's make() is
  // asked for its block here first: the lands are all written after this file.)
  const land = P.land, HERE = b => b.bz === -4 && (b.bx === -1 || b.bx === 0);
  P.land = (id, d) => land(id, { ...d, make(b) { if (HERE(b)) quarter(b); else d.make(b); } });

  const MESS = ['rubble_s', 'rubble_l', 'rubble_s', 'bin_bags', 'box_wood', 'pallet', 'mattress', 'bin_down'];
  function quarter(b) {
    const e = b.bx < 0 ? -1 : 1, X = x => x - b.x0, Z = z => z - b.z0, [n, east, so, west] = P.sides(b), out = e < 0 ? west : east, high = e < 0 ? east : west, set = (name, x, z, yaw = b.rand(0, 6.3), ...more) => b.add(name, X(x), Z(z), yaw, ...more);
    // The streets round it are as they were. The High Street stops: its pavement goes up with it, and comes back behind the pit.
    for (const s of [n, out, so]) { P.pave(b, s, { dead: .2 }); P.clutter(b, s); } P.parked(b, out); P.parked(b, n);
    P.pave(b, { ...high, from: Z(-405.5), to: high.to }, { lamp: null }); P.pave(b, { ...high, to: Z(-476) }, { lamp: null });
    // Where the quarter lay there is a bed of torn earth now, with water in it and no road.
    b.strip('asphalt', X(0), Z(-412), X(0), Z(-468), 11, 0, .3, true); b.strip('mud', X(e * 6), Z(-470), X(e * 92), Z(-466), 15, 1, .6); b.strip('mud', X(0), Z(-440), X(e * 98), Z(-440), 26, 1, .4); b.strip('grass', X(0), Z(-448), X(e * 98), Z(-448), 30, 0, .3, true);
    for (let i = 0; i < 9; i++) b.paint('wet', X(e * b.rand(4, 96)), Z(b.rand(-486, -470)), b.rand(2, 6), b.rand(.7, 1), .5);
    b.strip('yard', X(e * 12), Z(-396), X(e * 104), Z(-396), 8, .8, .5);
    // Before it: cars that braked, things carried out of houses, chairs someone put down to look at it.
    const cars = e < 0 ? [['car_saloon_a', -2.6, -396, 3.3], ['car_estate_b', -3, -389.6, 3.02], ['van_a', -40, -391, 1.3]] : [['car_small_b', 2.7, -393.5, 2.7], ['milk_float', 31, -392, 1.9], ['car_burnt', 70, -394, .8]];
    for (const [name, x, z, yaw] of cars) set(name, x, z, yaw); for (const [x, z] of e < 0 ? [[-12, -390], [-13.3, -390.4], [-14.7, -389.8], [-60, -391]] : [[12.4, -390.2], [15, -391]]) set('stuff_chair', x, z, b.rand(2.9, 3.4)); set(e < 0 ? 'sofa_out' : 'telly_out', e * 18.5, -391.6, e < 0 ? 3.1 : .1); set('phone_box', e < 0 ? -94 : 9.4, -393, e < 0 ? 0 : -Math.PI / 2);
    for (let i = 0; i < 4; i++) set('barrier_road', e * (i < 2 ? 1.6 + i * 2.8 : 40 + i * 9), -387 - b.rand(0, 1), b.rand(-.3, .3)); set('cone', e * 7.4, -386.8); set('cone', e * 9, -392.4);
    // Round its ends: what fell off it.
    for (let i = 0; i < 16; i++) { const x = e * b.rand(101, 113), z = b.rand(-486, -396); if (i % 4) set(b.pick(MESS), x, z); else set(b.pick(['rubble_l', 'log', 'weeds']), x, z); }
    for (let i = 0; i < 22; i++) { const x = e * b.rand(8, 100), z = b.rand(-497, -478); set(b.pick(['rubble_s', 'weeds', 'rubble_l', 'weeds', 'stuff_crate', 'litter', 'reeds']), x, z); } set('burst_main', e * 34, -481); set('manhole_open', e * 57, -484); if (e > 0) set('bicycle', 22, -474.5, 1, 1, 0, 0, 1.2);
    for (let i = 0; i < 5; i++) { b.paint('wet', X(e * b.rand(8, 100)), Z(b.rand(-400, -390)), b.rand(1.5, 4), .9, .6); b.grave(X(e * b.rand(10, 100)), Z(i < 2 ? -389 : b.rand(-496, -476))); }
    b.loot('ammo', X(e * 16.5), Z(-390.5)); b.loot(e < 0 ? 'med' : 'cells', X(e * 72), Z(-483));
    // Its lamps still burn, and light what stands at its foot.
    for (const x of e < 0 ? [-6, -51, -86] : [6, 53, 88]) b.lamp(X(x), 5.5, Z(-399), [1, .52, .14], .01, { id: 'first' + x, group: 'first', reach: 24, power: 1.5 });
  }

  /* ---------------------------------------------------------------- the ends of streets, and who stands beyond them */
  // A thing on the paper itself, upright to the paper: u metres up it, x across, at the piece that stands at (px, pz).
  function onPaper(f, part, line, px, pz, yaw, x, u) { const q = line.at(u), c = Math.cos(yaw), n = Math.sin(yaw); f.add(part, px + x * c + q.z * n, pz + q.z * c - x * n, yaw, 1, q.y + .06 * Math.cos(q.turn), q.turn, 0); }
  P.fixed(f => {
    onPaper(f, 'fold_watcher', FIRST, AT.x, AT.z, 0, 1.7, 51.5);
    // (one more behind the end of every fourth main street or so: hardly anybody sees him at once)
    for (const p of foldLine()) if (p.part === 'fold_main' && (p.x === 0 || hash(Math.round(p.s), 12, 71, 5) < .4) || p.part === 'fold_lane' && hash(Math.round(p.s), 12, 71, 5) < .12) onPaper(f, 'fold_watcher', PROFILE, p.x, p.z, p.yaw, p.part === 'fold_lane' ? .4 : 1.6, p.x === 0 ? 46.5 : 40 + hash(Math.round(p.s), 13, 71, 5) * 26);
    // The north end of the High Street: a rope of sheets from the third lamp, and ladders.
    const q = PROFILE.at(42), top = q.y + 7.6 * Math.cos(q.turn), z = q.z + 7.6 * Math.sin(q.turn); f.add('fold_rope', -3.4, -FOLD.half + z, .3, 1, top - 31.5);
    const foot = 2.5, low = PROFILE.rise(foot), l = PROFILE.at(21); f.add('fold_ladders', 3.1, -FOLD.half + foot, 0, 1, low, -Math.atan2(foot - l.z, l.y - low), 0);
  });
  const END = -FOLD.half;
  P.landmark({
    id: 'street_end', x: 0, z: END + 26, r: 13, clear: 4, build(b) {
      // People brought chairs. Their cars stand as they stopped, and a few suitcases, as if one only had to wait for something.
      for (const [part, x, z, yaw] of [['car_saloon_c', -2.7, 4, Math.PI + .1], ['car_estate_a', 2.8, 9.5, Math.PI - .16], ['car_small_a', 3, -4.6, Math.PI + .5], ['stuff_chair', -1.4, -6.4, 3], ['stuff_chair', -.5, -6.9, 3.2], ['stuff_armchair', .8, -6.5, 3.3], ['stuff_chair_down', 1.8, -7.4, 1], ['stuff_suitcase', -2.1, -7, .5], ['stuff_suitcase', -2.5, -6.2, 1.7], ['stuff_suitcase', 1.4, -8.6, 2.6], ['pram', -4.3, -8, 2.4], ['stuff_shoes', -3.1, -13.5, 2.9], ['sandbags', 6.7, -4, 1.5], ['barrier_road', -3.2, 12.5, .2], ['barrier_road', .6, 13, -.1], ['cone', 4.4, 12.6, 0]]) b.add(part, x, z, yaw);
      b.lamp(3.6, 7, -10, [1, .5, .14], .01, { id: 'street_end', group: 'fold', reach: 22, power: 1.4 }); b.grave(-6.5, -3); b.grave(6.4, 5); b.loot('ammo', -1.2, -5.2);
      for (const [x, z, r] of [[-3, -9, 3], [2, -2, 2.4], [0, 8, 3.4]]) b.paint('wet', x, z, r, 1, .5);
    }
  });
  // Where the motorway goes up: what stopped on it came down again.
  P.landmark({
    id: 'motorway_end', x: P.MOTORWAY.z * BLOCK, z: END + 18, r: 15, clear: 2, build(b) {
      const heap = [['car_crushed', 4, -9, .3, 0, 0, 0], ['car_burnt', 6.4, -8.2, 1.4, 0, .06, 0], ['car_crushed', 8.6, -9.4, 2.4, 0, 0, .05], ['car_saloon_b', 5.2, -9.4, 1.9, 1.02, .3, 2.7], ['van_b', 8.2, -6.6, .5, .1, 0, -.12], ['car_estate_b', 7.6, -10.2, -.5, 1.35, -.5, .3], ['car_small_c', 3.1, -5.2, 2.5, 0, 0, 0], ['car_saloon_a', 6, -11, .9, 2.1, .9, .2], ['car_burnt', 2, -8.6, 2.8, .3, .2, -.25], ['lorry', -6.4, -3.6, .2, 0, 0, 0], ['car_saloon_c', -3.4, 4, 3.3, 0, 0, 0], ['car_estate_a', 4.4, 6.5, 2.7, 0, 0, 0]];
      for (const [part, x, z, yaw, y, tx, tz] of heap) b.add(part, x, z, yaw, 1, y, tx, tz); for (const [part, x, z] of [['stuff_tyre', 1.2, -4], ['stuff_tyre', 9.6, -2.8], ['stuff_suitcase', 1.6, 1], ['rubble_s', 5.4, -5.4], ['cone', -1.2, 7], ['cone', 1, 8]]) b.add(part, x, z, b.rand(0, 6));
      b.lamp(0, 8, -6, [1, .5, .14], .01, { id: 'motorway_end', group: 'fold', reach: 26, power: 1.7 }); b.grave(-9, 2); b.grave(9, 3); b.loot('med', 2.2, -1.5); b.paint('wet', 6, -3, 5, 1, .5);
    }
  });

  function foldRise(x, z) {
    const d = P.foldDepth(x, z); if (d < PROFILE.from) return PROFILE.rise(d);
    // (and on the first ten steps of the quarter that folded first)
    const w = z - AT.z; return w < FIRST.from && w > FIRST.from - 11 && Math.abs(x - AT.x) < 84 ? FIRST.rise(w) : 0;
  }
  /* ---------------------------------------------------------------- the light round its lamps, the cloud at its top */
  // P.fold(env) -> scenery (map.js names it): a soft glow on every lamp of the wall near one and of the first quarter, and
  // slow cloud where the wall goes up out of sight. Two draws. What glows is chosen anew each STEP metres walked, so a frame
  // costs two numbers; the lamps' places come from the workshop's list (P.FOLDING.LAMPS).
  const STEP = 40, SEEN = 1150, GLOWS = 900, CLOUDS = 130, COLORS = [[1, .47, .11], [.55, .82, 1], [1, .6, .26]];
  function fold(env) {
    const { THREE, TSL } = env, { attribute, uniform, uv, vec2, vec3, vec4, float, positionGeometry, varying, length, exp, sin, max, min, mix, smoothstep, mat3, cameraViewMatrix } = TSL;
    const group = new THREE.Group(); group.name = 'town-fold'; if (env.scene) env.scene.add(group);
    const eyeU = uniform(new THREE.Vector3()), nightU = uniform(1), darkU = uniform(0), clock = uniform(0); let ex = 1e9, ez = 1e9, cloudy = env.quality !== 'low';
    // (what is round is drawn on eight sides, not on a square with four empty corners: the wide hazes lie many deep)
    const eight = () => { const t = Math.SQRT2 / 2 - .5, at = [[.5, t], [t, .5], [-t, .5], [-.5, t], [-.5, -t], [-t, -.5], [t, -.5], [.5, -t]], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x, y, 0]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x + .5, y + .5]), 2)); g.setIndex([1, 2, 5, 1, 5, 6, 0, 1, 6, 0, 6, 7, 2, 3, 4, 2, 4, 5]); return g; };
    const sheet = (n, order, more, round = false) => {
      const g = new THREE.InstancedBufferGeometry(), q = round ? eight() : new THREE.PlaneGeometry(1, 1), data = new THREE.InstancedInterleavedBuffer(new Float32Array(n * 8), 8, 1); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(data, 4, 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, ...more }), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; mesh.visible = false; group.add(mesh);
      return { g, m, mesh, a: data.array, data, n: 0, max: n };
    };
    const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), from = A.xyz.sub(eyeU), D = length(from), view = mat3(cameraViewMatrix);
    // iA: where, how wide; iB: its colour, and 1 for a lamp that goes out with the town's
    const glow = sheet(GLOWS, 4, { blending: THREE.AdditiveBlending }, true), r = uv().sub(.5).length().mul(2), soft = float(1).sub(r).max(0), near = smoothstep(A.w.mul(.7), A.w.mul(3), D);
    const soft2 = soft.mul(soft), tight = soft2.mul(soft2).mul(soft2).mul(soft), wide = soft2.mul(soft.mul(soft.mul(-.2363).add(.8406)).add(.3942));      // to the seventh, and to the power of 2.4 (within .0015)
    glow.m.setupPositionView = () => view.mul(from.mul(float(1).sub(min(A.w.mul(A.w).mul(.011).add(.5), D.mul(.05)).div(D)))).add(vec3(positionGeometry.xy.mul(max(A.w, D.mul(.0125))), 0));
    const air = max(exp(D.mul(.00095).pow(2).negate()), exp(D.div(-2500)).mul(.4)), beat = sin(clock.mul(7).add(A.x.mul(3.1))).mul(.05).add(.95);
    glow.m.colorNode = varying(B.xyz.mul(air).mul(beat).mul(near).mul(float(1).sub(B.w.mul(darkU).mul(.8))).mul(nightU), 'vFoldGlow').mul(tight.mul(1.9).add(wide.mul(.3)));
    // iA: where, how wide; iB: how high, how thick, its own number, how much of the town's light is in it
    const cloud = sheet(CLOUDS, 3, {}), drift = sin(clock.mul(.05).add(B.z)).mul(7);
    cloud.m.setupPositionView = () => view.mul(from.add(vec3(drift, 0, drift.mul(.6)))).add(vec3(positionGeometry.x.mul(A.w), positionGeometry.y.mul(B.x), 0));
    const w = uv().sub(.5).mul(2), torn = sin(w.x.mul(5).add(B.z)).mul(sin(w.y.mul(4).add(B.z.mul(1.7)).add(w.x.mul(2)))).mul(.16), body = smoothstep(float(0), float(1), float(1).sub(length(vec2(w.x, w.y.mul(1.05))).add(torn)));
    cloud.m.colorNode = vec4(mix(vec3(.044, .064, .073), vec3(.086, .074, .058), varying(B.w)).mul(uv().y.mul(.5).add(.72)), 1); cloud.m.opacityNode = body.mul(varying(B.y.mul(smoothstep(18, 90, D)).mul(smoothstep(1150, 820, D)), 'vFoldCloud'));
    const put = (s, a, b, c, d, e, f, g, h) => { if (s.n >= s.max) return; const o = s.n++ * 8, l = s.a; l[o] = a; l[o + 1] = b; l[o + 2] = c; l[o + 3] = d; l[o + 4] = e; l[o + 5] = f; l[o + 6] = g; l[o + 7] = h; };
    // The lamps of the part `name` that stands at (x, z) turned by yaw.
    function light(name, x, z, yaw, gain, goes) { const l = P.FOLDING.LAMPS[name], c = Math.cos(yaw), n = Math.sin(yaw), broad = name === 'fold_main' || name === 'fold_motorway'; if (l) for (let i = 0; i < l.length; i += 5) { const px = l[i] / 10, pz = l[i + 2] / 10, k = COLORS[l[i + 3]], v = gain * (goes ? Math.min(1, Math.max(.12, (150 - l[i + 1] / 10) / 70)) : 1), X = x + px * c + pz * n, Y = l[i + 1] / 10, Z = z + pz * c - px * n;
      put(glow, X, Y, Z, (3 + l[i + 4] * .5) * (goes ? 1 : 1.25), k[0] * v, k[1] * v, k[2] * v, goes);
      // (a wide haze as well round the first quarter's, to be seen from the market, and up the main roads)
      if (cloudy && (!goes || broad)) { const h = goes ? .34 * v / gain : .5; put(glow, X, Y, Z, 34, k[0] * h, k[1] * h, k[2] * h, goes); }
    } }
    function fill(x, z) {
      ex = x; ez = z; glow.n = cloud.n = 0;
      for (const n of PAGES) light(n, AT.x, AT.z, 0, 2.8, 0);
      const f = Math.hypot(x - AT.x, z - AT.z); if (cloudy && f < 1200) for (let i = 0; i < 9; i++) { const a = hash(i, 5, 61, 5), b = hash(i, 6, 61, 5); put(cloud, AT.x + (i - 4) * 27 + a * 12, i < 5 ? 5 + b * 5 : 118 + b * 14, AT.z + (i < 5 ? -46 - a * 14 : 22 + a * 8), 62 + a * 30, i < 5 ? 17 : 22, i < 5 ? .55 : .34, i * 1.7, i < 5 ? .5 : .25); }
      if (P.foldDepth(x, z) < SEEN) for (const p of foldLine()) {
        const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > SEEN * SEEN) continue; light(p.part, p.x, p.z, p.yaw, 1.6, 1);
        if (!cloudy) continue;
        // the cloud: one bank along the frayed edge, one thinner lower down, one that comes out over the town
        const ix = Math.sin(p.yaw), iz = Math.cos(p.yaw), a = hash(Math.round(p.s), 7, 61, 5), b = hash(Math.round(p.s), 8, 61, 5), at = (into, along, y, w2, h2, v, k, lit = .2) => put(cloud, p.x + ix * into + iz * along, y, p.z + iz * into - ix * along, w2, h2, v, a * 9 + k, lit);
        at(16 + a * 7, -14, 137 + b * 9, 118, 58, .92, 0); at(20 + b * 8, 26, 146 + a * 8, 120, 54, .85, 2); if (b < .55) at(19 + a * 8, (a - .5) * 40, 92 + b * 34, 74 + a * 30, 22 + b * 16, .34, 4, .7);
      }
      for (const s of [glow, cloud]) { s.data.needsUpdate = true; s.g.instanceCount = s.n; s.mesh.visible = s.n > 0; }
    }
    return {
      group, update(eye, dt, night = 1) { eyeU.value.copy(eye); clock.value = (clock.value + dt) % 6283; nightU.value = .25 + .75 * night; darkU.value = env.sky && env.sky.dark || 0; if (Math.abs(eye.x - ex) > STEP || Math.abs(eye.z - ez) > STEP) fill(eye.x, eye.z); },
      setQuality(q) { cloudy = q !== 'low'; ex = 1e9; },
      free() { for (const s of [glow, cloud]) { s.g.dispose(); s.m.dispose(); } }
    };
  }
  return Object.assign(P, { foldLine, foldRise, fold });
});
