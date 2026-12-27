// The Hollow: the country of The Hollow Heart, put together: the streamed ground and all that stands on it, the vault, the
// Heart, the air, their light on the game's own lamps; and what the story moves in it. The rules and the creatures are
// heart.js's; it hands over the state of its story each frame, and nothing here changes it. Contract: docs/ABYSS.md.
//
// P.stage(env) -> { group, load(at), use(world), update(eye, dt, st, now), moment(ev, quiet), show(on), keepSky(), prewarm(),
//                   prepare(x, z), lampsNear(x, z), drop(x, z, size), strokes (of the Heart so far), ajar (0..1, the bronze door), stats, free() }
//   env     what a level gets from the game (eclipse.js): THREE, TSL, renderer, scene, camera, sky, lights { hemi, sun },
//           quality(), setLight, lightBodies; and hear(what, x, y, z, k), for what the air lets fall
//   st      heart.js's state (initialState there), read only
//   now     { rate: beats of the Heart a minute, run: metres from the eye to the front of the fall (Infinity: none),
//             vent(i): how far a vent is through its burst (air.js), casting: does something near move? }
//
// The pieces beside the stream are P.scenery's, by name and in that order: each P.<name>(env) -> { group, load?(), use?(world),
// update?(eye, dt, night, state), setQuality?(q), free?() }, where env also has the pieces made before it, and state is
//   { beat 0..1 how hard the Heart beats at this moment, red 0..1 its light on the country, dead 0..1 it has burst, crack 0..1 daylight on the Stair }
// A piece that is not there, or fails, is left out: the level can be played without it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const FAR = 2600;                                  // metres the eye reaches: the towers and the Climb stand in the haze to there
  const OPENS = 7;                                   // seconds the bronze door takes
  const TEARS = 2.5;                                 // seconds from the last altar to the moment the Heart gives
  const SHADOW = { high: [1536, 46, 46], medium: [1024, 38, 38] };   // the shadow map, and metres to each side of the survivor it holds
  const RED = ['heart', 'artery0', 'artery1', 'artery2', 'artery3'];   // the lamps that burn with its light

  // What the story sets about the country beside the doors its pages have: a flame on every altar ('flame0' ..), the two bells
  // by the water ('bell2', 'bell3'), in every niche of the Whispers' tower each of the four signs, of which one is shown
  // ('order0eye' ..), and the edge of the lake ('shore'), no higher than its wall, that lets nobody in where its leaves stand.
  P.part('shore', { size: [.02, .02, .02], far: .01, shadow: false, keep: .1, solid: { hx: 3.7, hz: .3, y0: 1.25, h: 1.5 } });
  P.landmark({
    id: 'story', quiet: true, x: 0, z: 0, r: 1,
    build(b) {
      for (const a of P.ALTARS) b.door('flame' + a.id, 'altar_flame', a.x, a.z, 0, 1, P.ALTAR_BOWL.y);
      P.BELLS_WATER.forEach((v, i) => b.door('bell' + (i + 2), 'bell_great', v.x, v.z, v.yaw, 1, v.y));
      P.ORDER_SLOTS.forEach((v, n) => { for (const sign of P.SIGNS) b.door('order' + n + sign, 'sign_' + sign, v.x, v.z, v.yaw, 1, v.y); });
      const rim = P.LAKE.rim; for (let i = 1; i < rim.length; i++) { const [x0, z0] = rim[i - 1], [x1, z1] = rim[i]; b.door('shore', 'shore', (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0)); }
    }
  });

  // What the pieces beside the stream load, from the page's own folder: the game fetches it while the level before is played.
  P.FILES = q => {
    const lo = q === 'low', high = q === 'high', t = 'textures/abyss/', n = lo ? 512 : 1024, skin = lo ? ['lo-c-1024', 'lo-n-1024', 'lo-t-512'] : high ? ['c-2048', 'n-2048', 't-1024'] : ['c-1024', 'n-1024', 't-512'];
    return ['models/abyss/heart' + (lo ? '_lo' : '') + '.glb', ...skin.map(f => t + 'heart/' + f + '.webp'), ...['c', 'n'].map(f => `${t}heart/wall-${f}-${n}.webp`), ...(lo ? [] : [t + 'heart/grain-512.webp']), ...P.vaultFiles(q).map(f => `${t}vault/${f}.webp`),
      ...['wax', 'blood', 'ash', 'bone', 'flags', 'skin', 'loam', 'silt', 'rock'].flatMap(g => [`${t}g_${g}/c-${n}.webp`, `${t}g_${g}/n-512.webp`]), ...['ringer', 'drowned', 'ashen', 'mother'].map(f => `models/creatures/${f}${lo ? '_lo' : ''}.glb`)];
  };

  P.stage = function stage(env) {
    const { THREE, TSL, scene } = env, group = new THREE.Group(), facing = new THREE.Vector3(0, 0, -1); group.name = 'abyss';
    const land = env.landscape || self.HollowLandscape && self.HollowLandscape.kit || null, body = new THREE.Color();
    const state = { beat: undefined, red: 1, dead: 0, crack: 0 };
    let plain = null, pieces = {}, world = null, tier = '', loading = null, loaded = false, shown = false, lake = null, clock = 0, ajar = 0, torn = false, gain = 1, lampT = 0, lamps = 0, strokes = 0, carved = '', stands = {}, warm = false;
    const swings = new Map();
    const failed = what => error => console.warn('[The Hollow] heart:', what, 'skipped:', error);
    const each = fn => { for (const k in pieces) fn(pieces[k], k); };

    /* ---------- made once, when the level is first loaded ---------- */
    function raise() {
      if (plain || !land) return;
      const own = { THREE, TSL, renderer: env.renderer, scene, camera: env.camera, land, quality: tier = env.quality(), live: P.live ? P.live(TSL) : undefined };
      own.plain = plain = P.stream(own); group.add(plain.group); gain = plain.lamps ? plain.lamps.gain.value : 1;
      for (const name of P.scenery) if (P[name]) try { const piece = own[name] = pieces[name] = P[name](own); if (piece.group) group.add(piece.group); } catch (error) { failed(name)(error); }
      if (pieces.heart) pieces.heart.onBeat = n => { if (n === 0) strokes++; };
      group.add(lake = pool(own));
      if (world) use(world);
    }
    // at: where the survivors begin; the blocks round it are made too, in the worker, so that the first frame finds them.
    function load(at) {
      raise();
      return loading || (loading = Promise.all([['shapes', plain], ...Object.entries(pieces)].map(([name, piece]) => piece && piece.load && piece.load().catch(failed(name))))
        .then(() => { loaded = true; return prepare(at.x, at.z); }));
    }
    const prepare = (x, z) => plain && loaded && world ? plain.prepare(x, z).catch(failed('blocks')) : Promise.resolve();
    function use(w) {
      world = w; ajar = 0; torn = false; stands = {}; carved = ''; swings.clear();
      for (let k = 0; k < 4; k++) gold(k, false); P.BELLS_WATER.forEach((v, i) => w.door('bell' + (i + 2), { tx: v.tilt }));
      if (!plain) return;
      plain.use(w); each(piece => piece.use && piece.use(w)); if (pieces.heart) pieces.heart.alive.fill(1); if (pieces.air) pieces.air.hear = env.hear;
      if (loaded) prepare(P.START.x, P.START.z);
    }
    // The lake, blood as still as glass to its rim, with the vault in it.
    function pool({ vault }) {
      const { vec2, vec3, vec4, float, sin, pow, normalize, positionWorld: p, cameraPosition, cameraViewMatrix, time } = TSL, l = P.LAKE;
      const shape = new THREE.Shape(l.rim.map(([x, z]) => new THREE.Vector2(x - l.x, l.z - z))), m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .09 });
      const rip = vec2(sin(p.x.mul(1.9).add(p.z.mul(.8)).add(time.mul(.7))), sin(p.z.mul(2.3).sub(p.x.mul(.6)).sub(time.mul(.9)))).mul(.012), n = normalize(vec3(rip.x, 1, rip.y)), to = normalize(p.sub(cameraPosition)), ray = to.sub(n.mul(to.dot(n).mul(2)));
      m.name = 'abyss-lake'; m.colorNode = vec3(.017, .003, .0026); m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz;
      if (vault && vault.mirror) m.emissiveNode = vault.mirror(p, ray).mul(pow(float(1).sub(to.y.abs()), 5).mul(.88).add(.035));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), m); mesh.name = 'abyss-lake'; mesh.position.set(l.x, l.level, l.z); mesh.receiveShadow = true; return mesh;
    }

    /* ---------- what the story moves ---------- */
    const gold = (k, on) => world.door('gold' + k, { gone: !on });
    // quiet: it happened before this survivor came; the country is simply so.
    function moment(ev, quiet) {
      if (!world) return; const air = pieces.air, i = ev.id;
      if (ev.type === 'key' || ev.type === 'door') world.door('narthexKey', { gone: true });
      if (ev.type === 'door' && quiet) ajar = .999;
      // (the drowned bell lies where it fell)
      if (!quiet && ev.type === 'bell' && i !== 2) swing('bell' + i, .3, .42, 17); if (!quiet && (ev.type === 'chime' || ev.type === 'wrong')) swing('chime' + i, .42, .85, 8);
      if (ev.type === 'bell') { gold(i, true); const b = P.BELFRIES[i]; if (air && !quiet) { air.toll(b.x, 0, b.z, 1); air.flare(b.x, 46, b.z, 2); } }
      if (ev.type === 'kindle' && air) { const a = P.ALTARS[i]; air.flare(a.x, P.ALTAR_BOWL.y, a.z, 1); }
      if (ev.type === 'escape' && quiet) torn = true;
    }
    // Struck, it swings: so far, so many times a second, until so many seconds later it hangs still.
    const swing = (id, far, per, rest) => swings.set(id, { t: 0, far, per, rest });
    // One of the story's numbers, and what stands as it says. It goes there at its own pace, so that a partner, who is told ten
    // times a second, sees it turn as evenly as the host. What does not move costs nothing.
    function go(name, to, pace, set) { const was = stands[name] ?? NaN; if (was === to) return; set(stands[name] = Math.abs(to - was) > pace ? was + Math.sign(to - was) * pace : to); }
    function machines(dt, st) {
      const { door } = world;
      st.winches.forEach((v, i) => go('winch' + i, v, dt * .3, k => door('winch' + i, { tz: k * 9 })));
      // Each of the first two winches lets the bell down a step; the last step it takes by itself when the third is home.
      go('bell1', Math.min(2, st.winches.reduce((a, v) => a + v, 0)) + st.lowered, dt * .6, k => { const h = P.BELL_DROP, n = Math.min(2, Math.floor(k)); for (const [id, how] of P.hang(h[n] + (h[n + 1] - h[n]) * (k - n))) door(id, how); });
      go('sluice', st.drain > 0 ? 1 : 0, dt * .25, k => { door(P.SLUICE.wheel, { yaw: k * 8 }); door(P.SLUICE.gate, { y: P.SLUICE.lift * ease(.15, 1, k) }); });
      go('lake', st.water, dt * .2, k => {
        const l = P.LAKE; if (lake) { lake.position.y = l.level * k; lake.visible = k > .02; } if (pieces.floor) pieces.floor.drain(l.x, l.z, l.r, 1 - k);
        for (const id of l.leaves) door(id, { y: -l.sink * (1 - ease(.3, .6, k)) });
      });
      for (const a of P.ALTARS) go('flame' + a.id, st.altars[a.id] > 0 ? 1 : 0, 1, k => door('flame' + a.id, { gone: !k }));
      const order = st.order.join(''); if (order !== carved) { carved = order; st.order.forEach((k, n) => P.SIGNS.forEach((sign, i) => door('order' + n + sign, { gone: i !== k }))); }
      for (const [id, s] of swings) { s.t += dt; const k = Math.max(0, 1 - s.t / s.rest); door(id, { tx: s.far * k * k * Math.sin(s.t * s.per * Math.PI * 2) }); if (!k) swings.delete(id); }
    }
    function follow(eye, dt, st, now) {
      machines(dt, st);
      if (st.door && ajar < 1) { ajar = Math.min(1, ajar + dt / OPENS); const k = ease(0, 1, ajar) * P.LEAVES; world.door('narthexL', { yaw: k }); world.door('narthexR', { yaw: -k }); }
      const over = st.stage === 'escape', since = over ? 99 : st.stage === 'rupture' ? st.since : 0, { heart, air } = pieces;
      state.dead = ease(TEARS - .1, TEARS + 1.6, since); state.red = 1 - state.dead; state.crack = over ? ease(3, 10, st.since) : 0;
      if (since >= TEARS && !torn) { torn = true; for (const name of RED) world.setLamp(name, 0); if (air) air.rupture(P.HEART.x, P.HEART.y, P.HEART.z); }
      if (heart) {
        // An artery dies from its belfry back to the Heart.
        for (let k = 0; k < 4; k++) heart.alive[k] = Math.max(st.towers[k] ? 0 : 1, heart.alive[k] - dt / 6);
        if (now.rate) heart.rate = now.rate; heart.burst = clamp01(since / TEARS); state.beat = heart.beat * state.red;
      }
      if (!air) return;
      air.vents(now.vent); air.crack = state.crack; air.front(eye.z + now.run, over && st.since > 1 ? 1 : 0);
    }

    // One great piece of the vault comes down here, in so many seconds.
    const drop = (x, z, size) => pieces.air ? pieces.air.fall(x, z, size) : 0;

    /* ---------- light ---------- */
    // The vault says how the game's lights, its fog and exposure stand (vault.js recipe). Image lighting from the game's own
    // room is off down here; so is its sky.
    let before = null, shade = null, shadeX = 1e9, shadeZ = 1e9, shadeLists = -1;
    function keepSky() {
      shadeX = 1e9;                                    // (the game has put its own moon where this light stood: it takes its place again)
      if (!before) { before = { map: scene.environment, exposure: env.renderer.toneMappingExposure, far: env.camera.far, sky: env.sky.visible }; env.camera.far = FAR; env.camera.updateProjectionMatrix(); }
      scene.environment = null; env.sky.visible = false; env.lights.sun.visible = true;
    }
    function giveBack() {
      if (!before) return;
      scene.environment = before.map; env.renderer.toneMappingExposure = before.exposure; env.sky.visible = before.sky; env.camera.far = before.far; env.camera.updateProjectionMatrix(); before = null;
    }
    function useShadow(on) {
      const sun = env.lights.sun, spec = on && land ? SHADOW[env.quality()] : null; sun.castShadow = !!spec; shadeX = 1e9;
      if (spec) { shade = shade || land.sunShadow(sun, { distance: 210, far: 430 }); shade.set(...spec); sun.shadow.bias = -.0004; sun.shadow.normalBias = spec[0] > 1024 ? .05 : .08; }
      else { sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld(); }
      sun.shadow.autoUpdate = !spec; sun.shadow.needsUpdate = !!spec; sun.shadow.filterNode = spec && plain && plain.thrift ? plain.thrift() : null;
    }
    // The shadows are drawn anew when the survivor has moved on, and every frame while something near moves.
    function light(eye, now) {
      const r = pieces.vault ? pieces.vault.recipe(0) : P.recipe ? P.recipe(0, state, tier) : null, { hemi, sun } = env.lights; if (!r) return;
      // Round the Heart and on the street that leads to it the cold light stands back a fifth, so that candles and flesh rule there.
      const ax = Math.abs(eye.x), hush = Math.max(1 - ease(110, 190, Math.hypot(eye.x, eye.z)), (1 - ease(45, 110, ax)) * (1 - ease(290, 330, eye.z)) * ease(-200, -120, eye.z)), cold = 1 - .22 * hush;
      hemi.color.setRGB(...r.hemi.sky); hemi.groundColor.setRGB(...r.hemi.ground); env.setLight(hemi, r.hemi.intensity * cold / (hemi.userData.scale || 1));
      sun.color.setRGB(...r.sun.color); env.setLight(sun, r.sun.intensity * cold / (sun.userData.scale || 1));
      const choke = pieces.air && pieces.air.choke || 0; scene.fog.color.setRGB(...r.fog.color); scene.fog.density = r.fog.density * (1 + choke * 5); env.renderer.toneMappingExposure = r.exposure * (1 - .1 * hush);
      if (env.lightBodies) env.lightBodies(body.setRGB(...r.body));
      // The wind that runs before the falling vault puts the candles out.
      if (plain && plain.lamps) plain.lamps.gain.value = (r.lamps || gain) * (.12 + .88 * ease(4, 75, now.run));
      const dir = facing.set(...r.sun.dir);
      if (!sun.castShadow) { sun.target.position.set(eye.x, 0, eye.z); sun.position.copy(dir).multiplyScalar(60).add(sun.target.position); sun.target.updateMatrixWorld(); return; }
      if ((eye.x - shadeX) ** 2 + (eye.z - shadeZ) ** 2 > 2.25) { shade.follow(eye.x, 0, eye.z, dir); shadeX = eye.x; shadeZ = eye.z; shadeLists = -1; }
      const lists = plain ? plain.stats.refills : 0; if (lists !== shadeLists || now.casting) { shadeLists = lists; sun.shadow.needsUpdate = true; }
    }

    /* ---------- a frame ---------- */
    function update(eye, dt, st, now) {
      if (!world) return; clock += dt;
      const q = env.quality(); if (q !== tier && plain) { tier = q; plain.setQuality(q); each(piece => piece.setQuality && piece.setQuality(q)); useShadow(true); }
      follow(eye, dt, st, now); light(eye, now); if (!plain) return;
      if (pieces.air && pieces.air.moved) plain.move(pieces.air.movers);
      env.camera.getWorldDirection(facing); plain.night.value = 0; plain.update(eye, facing, dt);
      each((piece, name) => { if (piece.update) try { piece.update(eye, dt, 0, state); } catch (error) { failed(name)(error); if (piece.group) group.remove(piece.group); delete pieces[name]; } });
      // In the Narthex, before the bronze door gives, nothing of the country outside can be seen: it is not drawn.
      const open = !(warm && ajar === 0 && Math.abs(eye.x) < 8 && eye.z > P.DOOR.z + 1.6 && eye.z < 357);
      for (const o of [pieces.vault && pieces.vault.group, pieces.heart && pieces.heart.group, pieces.floor && pieces.floor.group, lake]) if (o) o.visible = open;
    }
    // Flames within twelve metres (their crackle: sound.js), counted a few times a second.
    function lampsNear(x, z) {
      if (clock < lampT || !world) return lamps; lampT = clock + .4;
      return lamps = world.spots('lamps', x, z, 12).reduce((n, l) => n + (Math.hypot(l.x - x, l.z - z) < 12 && !Array.isArray(l.color) ? world.strength(l) : 0), 0);
    }
    // Before a compile pass: everything that may be drawn is drawn once. Returns the undo.
    function prewarm() {
      const hidden = []; if (plain && loaded) plain.fill(env.camera.position, env.camera.getWorldDirection(facing));
      group.traverse(o => { if (o.visible === false) { o.visible = true; hidden.push(o); } }); shadeLists = -1;
      warm = false; return () => { for (const o of hidden) o.visible = false; warm = true; };
    }
    function show(on) {
      if (on === shown) return; shown = on;
      if (on) { scene.add(group); keepSky(); useShadow(true); } else { scene.remove(group); useShadow(false); giveBack(); if (env.lightBodies) env.lightBodies(null); }
    }
    function free() {
      show(false); each(piece => { if (piece.group) group.remove(piece.group); if (piece.free) piece.free(); }); if (plain) { group.remove(plain.group); plain.free(); }
      if (lake) { group.remove(lake); lake.geometry.dispose(); lake.material.dispose(); }
      pieces = {}; plain = world = loading = lake = null; loaded = false;
    }
    return { group, state, load, use, update, moment, show, keepSky, prewarm, prepare, lampsNear, drop, free, get strokes() { return strokes; }, get pieces() { return pieces; }, get plain() { return plain; }, get ajar() { return ajar; }, get stats() { return plain ? plain.stats : null; } };
  };
  // For the map: every place that has a name.
  let named = null; Object.defineProperty(P, 'PLACES', { get: () => named || (named = Object.freeze(P.LANDMARKS.filter(l => l.name && !l.quiet).map(l => Object.freeze({ id: l.id, name: l.name, x: l.x, z: l.z, r: l.r, kind: 'ruin' })))) });
  return P;
});
