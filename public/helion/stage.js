// The Hollow: Helion put together, the whole picture of the level in one hand: the streamed city, the sky with its black sun, the
// ground, everything that moves in the air, the Standing Sea, the towers on the horizon, and their light on the game's own
// lamps. It knows no rules. It is handed the story in numbers (`state`: docs/HELION.md) and shows it; the machines
// (machines.js) stand as the same numbers say.
//
// P.stage(env) -> S
//   env     what a level gets from the game (docs/REALMS.md): THREE, TSL, renderer, scene, camera, sky, lights { hemi, sun },
//           quality() (or a name), setLight(light, intensity), lightBodies(color or null), landscape
//   load(at)                  makes everything and fetches it, then the blocks round `at` (P.START): a promise
//   ahead()                   only fetches the files, while the level before is played
//   use(world)                the world of a run (P.world(seed)); before load() or after it
//   prewarm(camera, draw)     everything the level may ever draw, stood before the camera at once: dawn, every kind of burst, the lens lit,
//                             the falls of water, the claws of the wave. With `draw` (how the game draws one frame) it is drawn here and all is put
//                             back; without, it returns the way back, to be called once the game has compiled and drawn
//   show(), hide()            into the scene and out of it; keepSky() after the game has set its own light for a floor
//   free()                    everything given back; load() and show() bring it again
//   setQuality(q)             by itself when env.quality() changes
//   update(eye, forward, dt, state)   a frame. eye: { x, y, z }. The machines move too, unless whoever has the rules moved them
//   recipe(k)                 how light, fog and exposure stand (sky.js)
//   hiccup(k)                 time slips: the sky lurches, the wave shivers and drops spray, the gulls go up
//   startle(x, z, r), burst(x, z, size, kind), splash(x, z, size)    life.js
//   casting                   set each frame by the rules: does something that casts a shadow move near by? 0 no, 1 yes, 2 every other frame
//   hear                      set it to fn(what, x, y, z, more), and it is told what happens, in the words of sound.js (stage.hear = sound.on will do):
//                             'slab' { seconds, up }, 'catch', 'beam', 'burn', 'gate', 'hiccup', 'freed', 'sea-fall', and life.js's own
//   machines                  P.machines(world): what stands, what rises, what is on its way
//   plain, sky, ground, life, sea, horizon    the pieces, once load() has begun
//   stats                     { js, draws, triangles, shadowTriangles, instances, ... } of the last frame
// A piece that fails is left out and said once in the console: the level can be played without it.
//
// On the low quality there is: no shadow map, no claws, thorns or falling spray on the wave, the plain sky (one cloud picture instead of
// two, no bars of cloud over the horizon), a quarter of the dust, mist and birds, the coarse shapes of everything, shorter sight, and
// things that move far off move in fewer steps. Nothing one steers by is missing: beams, slabs, mirrors, lens, towers, lanterns.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./machines.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  const FAR = 2600;                                  // metres the eye reaches (sea.js and horizon.js place what is farther before that)
  const SHADOW = { high: [2048, 56, 40], medium: [1024, 44, 30] };      // the shadow map, metres to each side of the survivor it holds, and up its own picture
  const REST = Object.freeze({ k: 0, stage: 0, dawn: 0, mirrors: Object.freeze([0, 0, 0]), burn: 0, up: Object.freeze({}), gate: 0, bell: 1e9 });
  const LENS = [P.PLACES.altar.x, P.PLACES.altar.lens, P.PLACES.altar.z], ALTAR = P.MACHINES.altar;

  // The budget (docs/HELION.md: 700 thousand triangles on high, 140 on low, shadows and all) is for the whole picture: what sea, sky, air and
  // horizon draw comes off what the city may, so that its shapes give way a little sooner.
  const BESIDE = { high: 1.15e5, medium: .9e5, low: .3e5 }; let shared = null;
  const share = () => { if (P.TIERS && P.TIERS !== shared) P.TIERS = shared = Object.freeze(Object.fromEntries(Object.entries(P.TIERS).map(([q, t]) => [q, Object.freeze({ ...t, most: t.most - (BESIDE[q] || 0) })]))); };

  // What the pieces beside the stream load, from the page's own folder.
  P.FILES_BESIDE = q => {
    const lo = q === 'low', t = 'textures/helion/', g = lo ? 512 : 1024;
    return [...(lo ? ['sky_drain/veil-2048', 'sky_drain/bank-1024'] : ['sky_drain/veil-4096', 'sky_drain/bank-2048']), 'sky_corona/corona-2048', ...['sea_foam/f-', 'sea_foam/n-'].map(f => f + (lo ? 512 : 1024)), 'sea_deep/d-' + (lo ? 2048 : 4096),
      ...['salt', 'ash', 'coral', 'mud', 'track', 'paved', 'sand'].flatMap(n => [`g_${n}/c-${g}`, `g_${n}/n-512`])].map(f => t + f + '.webp').concat('textures/sky/helion-outlines.json', 'textures/sky/helion-outlines.webp');
  };

  P.stage = function stage(env) {
    const { THREE, TSL, scene } = env, group = new THREE.Group(), facing = new THREE.Vector3(0, 0, -1), sunward = new THREE.Vector3(...P.SUN).normalize(); group.name = 'helion'; group.matrixAutoUpdate = false;
    const quality = () => (typeof env.quality === 'function' ? env.quality() : env.quality) || 'high', land = () => env.landscape || env.land || typeof self !== 'undefined' && self.HollowLandscape && self.HollowLandscape.kit || null;
    const body = new THREE.Color(), pieces = {}, order = [], stats = { js: 0, machines: 0, sky: 0, life: 0, sea: 0, ground: 0, stream: 0, horizon: 0 };
    let plain = null, world = null, M = null, tier = '', loading = null, loaded = false, shown = false, gone = 0, began = false;
    const failed = what => error => console.warn('[The Hollow] helion:', what, 'skipped:', error);
    const each = fn => { for (const name of order) if (pieces[name]) fn(pieces[name], name); };

    /* ---------- made once, when the level is first loaded ---------- */
    function raise() {
      if (plain || !land()) return;
      const own = { THREE, TSL, renderer: env.renderer, scene, camera: env.camera, land: land(), quality: tier = quality(), live: P.live ? P.live(TSL) : undefined }, fog = scene.fogNode;
      share(); own.plain = plain = P.stream(own); group.add(plain.group);
      for (const name of [...P.scenery, 'horizon']) if (P[name]) try { const piece = own[name] = pieces[name] = name === 'horizon' ? horizon(own) : P[name](own); order.push(name); if (piece.group) group.add(piece.group); } catch (error) { failed(name)(error); }
      if (!shown) scene.fogNode = fog || null;       // (the sky puts its air into a scene that has none: not before the level is there)
      if (pieces.life) { pieces.life.hear = tell; pieces.life.beams.floor = ALTAR.table; }
      if (world) use(world);
    }
    // The towers far off, in the air of this sky, and lit as the real ones are: against the sun only their edges, away from it all of them.
    let towers = null;
    function horizon(own) {
      const { uniform, attribute, normalize, smoothstep, mix, cameraPosition } = TSL; towers = { shade: uniform(new THREE.Color(.1, .1, .1)), sunlit: uniform(new THREE.Color(.4, .2, .1)) };
      const h = P.horizon(own, { air: P.air ? d => P.air(own, d) : null }), toward = normalize(attribute('hA', 'vec4').xy.sub(cameraPosition.xz)).y;
      h.look.lit = mix(towers.shade, towers.sunlit, smoothstep(-.35, .8, toward)); return h;
    }
    function load(at = P.START) {
      raise(); const mine = gone;
      return loading || (loading = Promise.all([['shapes', plain], ...order.map(n => [n, pieces[n]])].map(([name, piece]) => piece && piece.load && Promise.resolve(piece.load()).catch(failed(name))))
        .then(() => { if (mine !== gone) return; loaded = true; if (world && pieces.horizon) pieces.horizon.use(world); return prepare(at.x, at.z); }));
    }
    const prepare = (x, z) => plain && loaded && world ? plain.prepare(x, z).catch(failed('blocks')) : Promise.resolve();
    function use(w) {
      world = w; M = P.machines(w); M.lend(true); began = spent = false; smokes.length = 0; last.dawn = last.stage = -1; sets = -1;
      if (!plain) return;
      plain.use(w); each(piece => piece.use && piece.use(w)); if (pieces.life) pieces.life.beams.floor = ALTAR.table; plain.move(M.movers); if (loaded) prepare(P.START.x, P.START.z);
    }

    /* ---------- what is told on ---------- */
    let mute = false;
    function tell(what, x, y, z, more) { if (S.hear && !mute) S.hear(what, x, y, z, more); }

    /* ---------- the story, shown ---------- */
    const last = { dawn: -1, stage: -1 }, BEAM = [0, 0, 0]; let sets = -1, clock = 0, sinceMove = 0;
    const smokes = [];                               // slabs on their way, each with the time of its next breath of dust
    // The shaft leaves the glass itself, a hand before the pivot.
    function shaft(i, k, now) { const a = P.aim(i); BEAM[0] = a.x + a.nx * .45; BEAM[1] = a.y + a.ny * .45; BEAM[2] = a.z + a.nz * .45; pieces.life.beams.set(i, k, BEAM, LENS, now); }
    function follow(eye, dt, st) {
      const { life, sky, sea } = pieces, first = !began;
      // (the first look at a state, by one who comes late too, finds everything where it belongs)
      if (M.sets === sets || first) M.set(st, first ? undefined : dt); sets = M.sets; began = true;
      for (const e of M.events) {
        if (e.what === 'grind') { smokes.push({ t: M.slabs.find(s => s.id === e.id), next: 0 }); tell('slab', e.x, 0, e.z, { seconds: 5, up: e.k > 0 }); }
        else if (e.what === 'home') { const i = smokes.findIndex(s => s.t.id === e.id); if (i >= 0) smokes.splice(i, 1); if (life && Math.hypot(e.x - eye.x, e.z - eye.z) < 90) foot(M.slabs.find(s => s.id === e.id), eye, 7); }
        else if (e.what === 'caught') tell('catch', e.x, e.y, e.z); else if (e.what === 'lens') { tell('burn', e.x, e.y, e.z); if (life) life.burst(0, 0, 3.4, 'gold'); }
        else if (e.what === 'gate') { tell('gate', e.x, e.y, e.z); if (life) { dust(-4.4, P.PLACES.gate.z + 1, 5); dust(4.4, P.PLACES.gate.z + 1, 5); } }
      }
      // Stone on stone smokes as long as it moves, along the foot of the slab.
      // (the air holds only so many clouds: the more slabs move near by, the slower each of them breathes)
      let close = 0; for (const s of smokes) if (Math.hypot(s.t.x - eye.x, s.t.z - eye.z) < 70) close++; else s.next = 0;
      if (life && close) for (const s of smokes) if (Math.hypot(s.t.x - eye.x, s.t.z - eye.z) < 70 && (s.next -= dt) <= 0) { s.next = 1.1 * close; foot(s.t, eye, 5); }
      // What moves is drawn anew each time it has moved a step; far off, in fewer and larger ones.
      if (M.moved) moving = true; if (moving) { sinceMove++; if (sinceMove >= stride(eye)) { moving = false; sinceMove = 0; plain.move(M.movers); } }

      const dawn = clamp01(st.dawn || 0), day = ease(.05, .7, dawn), k = clamp01(st.k || 0);
      if (sky) sky.dawn = dawn;
      if (life) {
        life.stage = st.stage; life.beams.power = 1 - .62 * day + .35 * clamp01(st.burn || 0) * (1 - day);
        for (let i = 0; i < 3; i++) { const on = M.mirror(i) >= 1; if (on !== (lit[i] > 0) || first) { lit[i] = on ? 1 : 0; shaft(i, lit[i], first); } }
        // (the lens throws the sun back at the moon only while there is a moon to cut loose)
        if (day >= .9 && !spent) { spent = true; life.beams.set(4, 0); }
      }
      if (sea) { sea.state.deep = ease(.30, .46, k) * (1 - day); sea.state.lean = ease(.62, 1, k) * (1 - ease(0, .3, dawn)); sea.state.fall = ease(.10, .95, dawn); }
      // The stage turns, and time slips; the sun is free, and gold comes down over everything.
      if (last.stage >= 0 && st.stage > last.stage && st.stage < 4) hiccup(.55 + .15 * st.stage); last.stage = st.stage;
      if (last.dawn >= 0 && last.dawn <= 0 && dawn > 0) { tell('freed', 0, LENS[1], 0); if (sea) sea.state.shiver(1.6); if (life) life.burst(eye.x + facing.x * 6, eye.z + facing.z * 6, 2.6, 'gold'); }
      if (last.dawn >= 0 && last.dawn < .1 && dawn >= .1) tell('sea-fall', 0, 60, P.PLACES.gate.z - 20); last.dawn = dawn;
    }
    const lit = [0, 0, 0]; let spent = false, moving = false;
    const dust = (x, z, wide) => { mute = true; pieces.life.burst(x, z, wide, 'stone'); mute = false; };      // (its sound is the slab's own)
    // (before the slab, on the side one sees: within the stone nobody would see it. Every other time on the far side, for the light through it)
    let side = 1; function foot(t, eye, wide) {
      const c = Math.cos(t.yaw), n = Math.sin(t.yaw), near = (eye.x - t.x) * n + (eye.z - t.z) * c < 0 ? -1 : 1, u = (Math.random() - .5) * Math.max(0, t.hx * 2 - wide), v = near * side * (t.hz + .75); side = side > 0 && Math.random() < .3 ? -1 : 1;
      dust(t.x + u * c + v * n, t.z - u * n + v * c, wide);
    }
    function stride(eye) { let d = 1e9; for (const t of M.slabs) if (t.on) d = Math.min(d, Math.hypot(t.x - eye.x, t.z - eye.z)); for (let i = 0; i < 3; i++) { const a = P.aim(i); d = Math.min(d, Math.hypot(a.x - eye.x, a.z - eye.z)); } d = Math.min(d, Math.hypot(eye.x, eye.z - P.PLACES.gate.z)); return (d < 70 ? 1 : d < 180 ? 2 : 3) * (tier === 'low' && d > 40 ? 2 : 1); }
    function hiccup(k = 1) { if (pieces.sky) pieces.sky.hiccup(k); if (pieces.sea) pieces.sea.state.shiver(k); if (pieces.life) pieces.life.startle(env.camera.position.x, env.camera.position.z, 90 + 120 * k); tell('hiccup', 0, 0, 0, k); }

    /* ---------- light ---------- */
    let before = null, shade = null, shadeX = 1e9, shadeZ = 1e9, shadeLists = -1, shadeN = 0;
    const put = (light, k) => { if (env.setLight) env.setLight(light, k / (light.userData.scale || 1)); else light.intensity = k; };
    function keepSky() {
      shadeX = 1e9;                                    // (the game has put its own moon where the sun stood: the light takes its place again)
      if (!before) { before = { map: scene.environment, exposure: env.renderer.toneMappingExposure, far: env.camera.far, sky: env.sky ? env.sky.visible : false }; env.camera.far = FAR; env.camera.updateProjectionMatrix(); }
      scene.environment = null; if (env.sky) env.sky.visible = false; env.lights.sun.visible = true;
    }
    function giveBack() {
      if (!before) return;
      scene.environment = before.map; env.renderer.toneMappingExposure = before.exposure; if (env.sky) env.sky.visible = before.sky; env.camera.far = before.far; env.camera.updateProjectionMatrix(); before = null;
    }
    function useShadow(on) {
      const { sun } = env.lights, spec = on && land() ? SHADOW[quality()] : null; sun.castShadow = !!spec; shadeX = 1e9;
      if (spec) { shade = shade || land().sunShadow(sun, { distance: 210, far: 430 }); shade.set(...spec); sun.shadow.bias = -.0004; sun.shadow.normalBias = spec[0] > 1024 ? .05 : .08; }
      else { sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld(); }
      sun.shadow.autoUpdate = !spec; sun.shadow.needsUpdate = !!spec; sun.shadow.filterNode = spec && plain && plain.thrift ? plain.thrift() : null;
    }
    // The shadows are drawn anew when the survivor has moved on, when the list of things was made anew, and while something near moves.
    function light(eye, k) {
      const r = recipe(k), { hemi, sun } = env.lights; if (!r) return;
      hemi.color.setRGB(r.hemi.sky[0], r.hemi.sky[1], r.hemi.sky[2]); hemi.groundColor.setRGB(r.hemi.ground[0], r.hemi.ground[1], r.hemi.ground[2]); put(hemi, r.hemi.intensity);
      sun.color.setRGB(r.sun.color[0], r.sun.color[1], r.sun.color[2]); put(sun, r.sun.intensity);
      scene.fog.color.setRGB(r.fog.color[0], r.fog.color[1], r.fog.color[2]); scene.fog.density = r.fog.density; env.renderer.toneMappingExposure = r.exposure;
      if (env.lightBodies) env.lightBodies(body.setRGB(r.body[0], r.body[1], r.body[2]));
      if (towers) {
        // (stone of a middling white, as the engine would light it: from all round, and by the sun where it falls square on it)
        const a = .36 / Math.PI, h = r.hemi, s = r.sun, all = h.intensity * a, straight = s.intensity * a * .8, look = pieces.horizon.look;
        towers.shade.value.setRGB((h.sky[0] * .62 + h.ground[0] * .38) * all, (h.sky[1] * .62 + h.ground[1] * .38) * all, (h.sky[2] * .62 + h.ground[2] * .38) * all);
        towers.sunlit.value.copy(towers.shade.value); towers.sunlit.value.r += s.color[0] * straight; towers.sunlit.value.g += s.color[1] * straight; towers.sunlit.value.b += s.color[2] * straight;
        look.stone.value.copy(towers.shade.value).multiplyScalar(.8); look.thin.value = r.fog.density * r.fog.thin; look.far.value.set(.55, 1 / 4200);
      }
      if (!sun.castShadow || !shade) { sun.target.position.set(eye.x, 0, eye.z); sun.position.copy(sunward).multiplyScalar(60).add(sun.target.position); sun.target.updateMatrixWorld(); return; }
      if ((eye.x - shadeX) ** 2 + (eye.z - shadeZ) ** 2 > 2.25) { shade.follow(eye.x, 0, eye.z, sunward); shadeX = eye.x; shadeZ = eye.z; shadeLists = -1; }
      const lists = plain ? plain.stats.refills : 0, every = +S.casting || 0; shadeN++; if (lists !== shadeLists || every && shadeN % every === 0) { shadeLists = lists; sun.shadow.needsUpdate = true; }
    }
    const recipe = k => pieces.sky ? pieces.sky.recipe(k) : P.skyRecipe ? P.skyRecipe(k) : null;

    /* ---------- a frame ---------- */
    function setQuality(q) { if (q === tier || !plain) return; tier = q; plain.setQuality(q); each(piece => piece.setQuality && piece.setQuality(q)); if (shown) useShadow(true); }
    const timed = (name, t) => { const now = performance.now(); stats[name] += (now - t - stats[name]) * .05; return now; };
    function update(eye, forward, dt, state = REST) {
      if (!world || !plain || !loaded) return; const t0 = performance.now(); let t = t0; clock += dt; if (typeof env.quality === 'function') setQuality(quality());
      if (forward) facing.copy(forward); else env.camera.getWorldDirection(facing);
      follow(eye, dt, state); t = timed('machines', t);
      const k = clamp01(state.k || 0); plain.night.value = k * (1 - .8 * clamp01(state.dawn || 0)); plain.update(eye, facing, dt); t = timed('stream', t);
      for (const name of order) { const piece = pieces[name]; if (!piece || !piece.update) continue; try { piece.update(eye, dt, k); } catch (error) { failed(name)(error); if (piece.group) group.remove(piece.group); pieces[name] = null; } t = timed(name, t); }
      // When time slips every lamp gutters for a breath or two, and lights nobody's way meanwhile (bloodeclipse.js, lamplight).
      if (state.blink > 0 && plain.lamps && plain.lamps.gain) plain.lamps.gain.value *= .1 + .6 * Math.max(0, Math.sin(clock * 17) * Math.sin(clock * 7.3)) ** 2;
      light(eye, k); stats.js = performance.now() - t0;
    }

    /* ---------- everything drawn once ---------- */
    // Shaders are built when a thing is first drawn, so all that shows only at some moment of the story is stood before the eye together: a
    // burst of each kind, the shafts, the lens in both its states, a dish of each kind, the wave with its claws, thorns and falls. Behind the curtain.
    function prewarm(camera = env.camera, draw = null) {
      if (!plain || !loaded || !world) return draw ? undefined : () => {};
      const eye = camera.position, was = [], { life, sea, sky } = pieces, at = camera.getWorldDirection(facing), x = eye.x + at.x * 8, z = eye.z + at.z * 8; mute = true;
      plain.move([...M.movers.filter(t => !/^(lens|dish|dull)/.test(t.id)), ...['lens_glass', 'lens_glass_lit', 'helio_dish', 'helio_dish_dull'].map(part => ({ part, x: LENS[0], y: LENS[1], z: LENS[2] }))]);
      plain.fill(eye, facing); const dawn = sky ? sky.dawn : 0;
      if (life) { for (const kind of ['salt', 'stone', 'gold']) life.burst(x, z, 1.4, kind); life.splash(x, z, 1.6); for (let i = 0; i < 5; i++) life.beams.set(i, 1, null, null, true); life.update(eye, 1 / 30, .5); }
      if (sea) { sea.state.shiver(1); sea.update(eye, 1 / 30, .5); } if (sky) { sky.dawn = .4; sky.update(eye, 0, 1); }
      group.traverse(o => { if (o.visible === false) { o.visible = true; was.push(o); } }); if (sea && sea.group) sea.group.visible = true; shadeLists = -1; if (env.lights.sun.castShadow) env.lights.sun.shadow.needsUpdate = true;
      const back = () => {
        for (const o of was) o.visible = false; if (sky) sky.dawn = dawn; mute = false;
        if (life) { life.beams.release(); if (life.still) life.still(); lit.fill(-1); spent = false; }
        if (M) { plain.move(M.movers); plain.fill(eye, facing); } shadeLists = -1; began = false;
      };
      if (!draw) return back; try { draw(); draw(); } finally { back(); }
    }

    /* ---------- on, off, given back ---------- */
    function show() { if (shown) return; shown = true; scene.add(group); keepSky(); useShadow(true); if (pieces.sky) scene.fogNode = pieces.sky.air; }
    function hide() { if (!shown) return; shown = false; scene.remove(group); useShadow(false); giveBack(); if (pieces.sky && scene.fogNode === pieces.sky.air) scene.fogNode = null; if (env.lightBodies) env.lightBodies(null); }
    function free() {
      hide(); gone++; each((piece, name) => { try { if (piece.free) piece.free(); } catch (error) { failed(name)(error); } if (piece.group) group.remove(piece.group); }); if (plain) { group.remove(plain.group); plain.free(); }
      for (const k in pieces) delete pieces[k]; order.length = 0; if (M) M.lend(false); plain = world = M = loading = towers = null; loaded = false; smokes.length = 0; tier = '';
    }
    const S = {
      group, load, use, prepare, prewarm, show, hide, keepSky, free, setQuality, update, recipe, hiccup, hear: null, casting: 0,
      ahead: () => P.ahead(quality(), P.FILES_BESIDE(quality())),
      startle(x, z, r) { if (pieces.life) pieces.life.startle(x, z, r); }, burst(x, z, size, kind) { if (pieces.life) pieces.life.burst(x, z, size, kind); }, splash(x, z, size) { if (pieces.life) pieces.life.splash(x, z, size); },
      get world() { return world; }, get machines() { return M; }, get loaded() { return loaded; }, get shown() { return shown; }, get plain() { return plain; },
      get sky() { return pieces.sky || null; }, get ground() { return pieces.ground || null; }, get life() { return pieces.life || null; }, get sea() { return pieces.sea || null; }, get horizon() { return pieces.horizon || null; },
      get stats() { return plain ? Object.assign(stats, plain.stats) : stats; }
    };
    return S;
  };
  return P;
});
