// The Hollow: level 1, The Eclipse. An open plain ten kilometres across, ringed by the Crown, a wall of standing
// stones nobody has ever passed. At its heart, on the altar, a glowing kit waits; taking it rings the survivor with
// fire, the sun is eaten, and the dead climb out of their graves while things dive from the air. Three waves, then the
// Congregation; when it falls the gate in the Crown opens, two kilometres north, and everything the plain has buried runs
// after whoever makes for it, under a sun that comes back with every hundred metres.
//
// What is where, how it is drawn, the ground, the sky and the air are public/plain/*.js (docs/ECLIPSE_PLAIN.md). Here:
// the story, the creatures and the show. The top half is pure rules (waves, armour, creatures) and runs in node for
// tests/eclipse.test.js; create() plays the level on the game's own scene.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const P = require('./plain/world.js'), D = require('./difficulty.js');
    for (const f of ['parts', 'crown', 'landmarks', 'lands-graves', 'lands-living']) require('./plain/' + f + '.js');
    module.exports = factory(P, D);
  } else root.HollowEclipse = factory(root.HollowPlain, root.HollowDifficulty);
})(typeof self !== 'undefined' ? self : this, function (P, D) {
  'use strict';

  const { SIZE, CENTRE, START, GATE } = P;
  // The way back to B1: a stair-head a few steps behind where a survivor first stands.
  const BACK = Object.freeze({ x: START.x, z: START.z + 4.5 });
  const GATE_HALF = 3.4;                 // half the open gate's width (world.js holds survivors to it)
  const RITUAL = 14;                     // seconds of the cinematic
  const WAVES = Object.freeze([0, 60, 135]); // night seconds at which waves 1, 2 and 3 begin
  const ARMOR = 100;
  // The plain of a seed. The country, its roads and landmarks are the same in every run; what stands between them is
  // the seed's own. One is kept: the game asks for it from several places.
  let kept = null;
  function layout(seed) { seed = seed | 0 || 1; if (!kept || kept.seed !== seed) kept = P.world(seed); return kept; }

  // A creature's target runs on at its speed between the last two frames, easing off, for at most 0.35 s of travel:
  // a frame held up shows as nothing, and one that never comes leaves the body standing, not sliding away.
  function lead(age) { return age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25)); }
  // A frame for body e at (x, z), stamped ts seconds on the host's clock. Before e.tx and e.tz are set to it.
  function reckonFrame(e, x, z, ts) {
    if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
    if (Number.isFinite(e.hostTs) && ts > e.hostTs) {
      const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12;
      e.vx = ok ? vx : 0; e.vz = ok ? vz : 0;
    } else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
    e.hostTs = ts; e.age = 0;
  }


  const hash = P.hash;

  // Armour takes a blow first. Once gone it stays gone. Returns [armour left, damage that reaches health, broke now].
  function absorb(armor, damage) {
    if (!(armor > 0)) return [0, damage, false];
    const taken = Math.min(armor, damage), left = armor - taken;
    return [left <= 0 ? 0 : left, damage - taken, left <= 0];
  }

  // When the Congregation falls the horde climbs out round the altar. It stands there until CHARGE seconds into the dawn
  // (30 s once the last of it is up), then runs at the survivors. The gate is far: whoever is left behind goes back into
  // the earth, and others come up out of the graves ahead. chase: seconds between those, how many may be near one
  // survivor at once (and on phones). stand: how many wait before the gate, and how near it wakes them.
  const HORDE = Object.freeze({ count: 100, from: 1.5, charge: 36, speed: 4.4, rise: ['zombie', 'ghoul', 'crawler', 'burnt'],
    chase: Object.freeze({ every: .55, near: 34, low: 20 }), stand: Object.freeze({ count: 26, low: 14, near: 175 }) });
  // The same by the level's place in the run (difficulty.js): how many, when they charge, how many run after one survivor and
  // how fast others come up ahead, how many wait before the gate, how fast the slow ones run and who they are: on the first level
  // none that outrun a walk by much, so that whoever goes on foot gets there. A phone never meets more than HORDE says.
  const HORDES = Object.freeze([
    Object.freeze({ count: 60, charge: 46, every: 2.4, near: 8, stand: 8, speed: 3.6, rise: Object.freeze(['zombie', 'ghoul', 'zombie', 'crawler']), said: 'Sixty' }),
    Object.freeze({ count: 80, charge: 34, every: .7, near: 28, stand: 18, speed: HORDE.speed, rise: HORDE.rise, said: 'Eighty' }),
    Object.freeze({ count: 100, charge: 30, every: .6, near: 30, stand: 26, speed: HORDE.speed, rise: HORDE.rise, said: 'A hundred' }),
    Object.freeze({ count: 100, charge: 24, every: .45, near: 34, stand: 26, speed: HORDE.speed, rise: HORDE.rise, said: 'A hundred' })
  ]);
  const AS_WAS = Object.freeze({ count: HORDE.count, charge: HORDE.charge, every: HORDE.chase.every, near: HORDE.chase.near, stand: HORDE.stand.count, speed: HORDE.speed, rise: HORDE.rise, said: 'A hundred' });
  const horde = (tier = D.PLAIN) => HORDES[tier.place - 1] || AS_WAS;
  // By day, far from the altar, a few of the dead are already about.
  const STRAYS = Object.freeze({ from: 260, every: 15, most: 3, rise: ['zombie', 'zombie', 'crawler', 'zombie', 'ghoul'] });
  const LOST = 78;                       // metres behind every survivor after which one of the dead sinks away

  function waveAt(night) { return night >= WAVES[2] ? 3 : night >= WAVES[1] ? 2 : 1; }
  // Per wave: seconds between risers, ground and air caps (one survivor), and what rises.
  const PLAN = Object.freeze([
    Object.freeze({ every: 2.4, ground: 9, air: 2, rise: ['zombie', 'zombie', 'zombie', 'crawler'], fly: ['wraith', 'skull'] }),
    Object.freeze({ every: 1.7, ground: 14, air: 4, rise: ['zombie', 'ghoul', 'ghoul', 'crawler', 'burnt'], fly: ['wraith', 'fiend', 'skull', 'stonewing'] }),
    Object.freeze({ every: 1.9, ground: 13, air: 5, rise: ['zombie', 'ghoul', 'burnt', 'burnt', 'crawler'], fly: ['wraith', 'fiend', 'skull', 'maw', 'stonewing'] })
  ]);
  // With a difficulty. EVERY: seconds between two groups, by the level's place, before its tempo (the harder places send larger
  // groups, and a larger group is followed by a longer pause: `gap`). PACE, per wave: that times `pace`, the part of the tier's
  // number that is about (`fill`), and gentler kinds: on the easiest level because they are slow, on the hardest because there
  // the numbers do the work. The two between take PLAN's kinds. AIR: about one in the air to five on the ground.
  // Measured with scripts/difficulty (docs/DIFFICULTY.md has the goals).
  const EVERY = Object.freeze([4, 2, 5.4, 6.75]), AIR = .16;
  const PACE = Object.freeze([
    Object.freeze({ pace: 1.15, fill: .75, rise: ['zombie', 'zombie', 'zombie', 'zombie', 'crawler'], fly: ['wraith', 'skull'] }),
    Object.freeze({ pace: 1, fill: 1, rise: ['zombie', 'zombie', 'ghoul', 'crawler'], fly: ['wraith', 'skull', 'stonewing'] }),
    Object.freeze({ pace: 1, fill: 1, rise: ['zombie', 'zombie', 'ghoul', 'crawler', 'burnt'], fly: ['wraith', 'fiend', 'skull', 'stonewing'] })
  ]);
  const SLOW = Object.freeze(['zombie', 'zombie', 'ghoul']), QUICK = Object.freeze(['burnt', 'crawler']);
  function caps(wave, players, low, tier = D.PLAIN) {
    const plan = PLAN[wave - 1], crowd = 1 + .3 * Math.max(0, players - 1), scale = crowd * (low ? .65 : 1);
    const own = { every: plan.every / crowd, ground: Math.min(24, Math.round(plan.ground * scale)), air: Math.min(8, Math.round(plan.air * scale)) };
    if (!tier.most) return own;
    const all = Math.min(D.crowd(tier, own.ground + own.air, low, players), Math.round(D.crowd(tier, 0, false, players) * PACE[wave - 1].fill)), air = Math.min(own.air, Math.max(1, Math.round(all * AIR)));
    return { every: EVERY[tier.place - 1] * PACE[wave - 1].pace / tier.tempo / crowd, ground: Math.min(own.ground + own.air, all - air), air };
  }
  // Seconds until the next group, after one of n.
  const gap = (every, n) => every * (.6 + .4 * n);
  // What may come in a wave of this tier.
  const cast = (wave, tier) => tier.place === 1 || tier.place === D.TIERS.length ? PACE[wave - 1] : PLAN[wave - 1];

  // The creatures (creatures.js, models/creatures): size: metres tall in the world; model: the creature it is drawn as.
  // models: the several it is drawn as, picked by its id (the same one for every player).
  // neck: how far in front of itself a four-legged one carries its head (it stops and strikes that much sooner).
  // voice: the existing creature voice it borrows. Kinds are sent by index between co-op players, so only append.
  const KINDS = Object.freeze({
    zombie: { name: 'The Hollowed', model: 'burial', models: Object.freeze(['burial', 'ribcage']), size: 1.85, r: .4, hp: 4.5, speed: 1.4, dmg: 15, voice: 'stalker', rise: 3.4 },
    ghoul: { name: 'The Glutton', model: 'glutton', size: 2.3, r: .5, hp: 7, speed: 2.5, dmg: 22, voice: 'warden', rise: 2.8 },
    crawler: { name: 'The Fetch', model: 'fetch', size: 1.9, r: .65, neck: .7, hp: 3.5, speed: 2.2, dmg: 12, voice: 'crawler', rise: 2.2, climb: 'scream' },
    burnt: { name: 'The Cinder', model: 'cinder', size: 2, r: .4, hp: 4, speed: 5.1, dmg: 20, voice: 'shrieker', rise: 1.6 },
    colossus: { name: 'The Congregation', model: 'congregation', size: 8.5, r: 1.6, hp: 100, speed: 2.4, dmg: 45, voice: 'warden', rise: 6, boss: true },
    wraith: { name: 'The Shroud', model: 'shroud', size: 2.5, r: .75, hp: 3.5, speed: 10, dmg: 16, voice: 'shrieker', fly: true },
    fiend: { name: 'The Seraph', model: 'seraph', size: 1.9, r: .95, hp: 4, speed: 11, dmg: 15, voice: 'stalker', fly: true },
    skull: { name: 'The Severed', model: 'severed', size: .9, r: .6, hp: 1.6, speed: 13, dmg: 8, voice: 'crawler', fly: true },
    maw: { name: 'The Choir', model: 'choir', size: 2.8, r: 1.3, hp: 10, speed: 9, dmg: 26, voice: 'warden', fly: true },
    stonewing: { name: 'The Mourner', model: 'mourner', size: 1.7, r: .7, hp: 6, speed: 8, dmg: 18, voice: 'stalker', fly: true }
  });
  const KIND_IDS = Object.freeze(Object.keys(KINDS));
  const modelsOf = kind => KINDS[kind].models || [KINDS[kind].model];
  // The one a creature wears: from its id and the level's seed, so every player sees the same.
  const modelFor = (kind, id, seed) => { const all = modelsOf(kind); return all[Math.floor(hash(id, 13, 59, seed) * all.length)]; };
  // Every body there is, by kind and model: each has its own pool.
  const poolKey = (kind, model) => kind + '/' + model;
  const BODIES = Object.freeze(KIND_IDS.flatMap(kind => modelsOf(kind).map(model => Object.freeze({ kind, model, key: poolKey(kind, model) }))));

  const STATES = Object.freeze(['rise', 'walk', 'attack', 'dead', 'circle', 'warn', 'dive', 'retreat', 'roar', 'under']);

  /* ---------- the Congregation, by the level's place in the run (difficulty.js) ----------
   * It breaks out of the ground, walks up, rears back for `windup` seconds and slams. At each of its `turns` (parts of its
   * health) it stops and roars, sinks, lies under the ground for `rest` seconds and breaks out near its prey, where the
   * ground shakes for `warn` seconds first. From
   * place 2 the roar calls a group out of the graves; from 3 it strides on for the first half of that, and comes back from behind.
   * windup, end, pause and rest are times the tier's `react` and `rests`. Whoever runs (6.8 m/s) always gets away: `top`. */
  const BOSS = Object.freeze({ windup: 1, end: 1.9, roar: 2.5, call: 1.1, sink: 1.6, rest: 7, warn: 1.8, reach: 2.2, over: .55, top: 6,
    guard: .25,                        // the part of a round it feels while it breaks out, roars or sinks
    // By how many of the level's tricks are awake: its turns, its stride, the part of it a round leaves, seconds more between blows.
    turns: Object.freeze([[.5], [.5], [.5], [.5, .25]]), stride: Object.freeze([1, 1.1, 1.3, 1.5]), grit: Object.freeze([.6, .5, .6, .75]), pause: Object.freeze([1.2, .4, 0, 0]) });
  const bossGuard = e => e.state === 'rise' || e.state === 'roar' || e.state === 'under' ? BOSS.guard : 1;
  // How many of its turns are behind it.
  function bossTurns(e, tier) { let n = 0; for (const part of BOSS.turns[tier.tricks]) if (e.hp <= part * e.maxHp) n++; return n; }
  // One step of its mind, on the host. e.t is the time in its state, counted by whoever draws it, below 0 while it lies under the
  // ground. to, best: the way to its prey and how far. Returns 'call' (a group, now), 'up' (give it the place where it will break out) or ''.
  function bossMind(e, dt, tier, to, best, rush = 1) {
    const K = e.K, k = tier.tricks, turn = (aim, by) => { const tau = Math.PI * 2, d = ((aim - e.yaw + Math.PI) % tau + tau) % tau - Math.PI; e.yaw += d * Math.min(1, by); };
    const go = state => { e.state = state; e.t = 0; };
    if (e.turns === undefined) e.turns = bossTurns(e, tier);   // (or taken over from a host who left)
    if (e.state === 'rise') {
      e.yaw = to; if (e.t < -BOSS.warn) { e.deep = true; return ''; }
      if (e.deep) { e.deep = false; return 'up'; }
      if (e.t >= K.rise) { go('walk'); e.cooldown = Math.max(e.cooldown, .8 * tier.react); }
      return '';
    }
    if (e.state === 'roar') {
      turn(to, dt * 3); if (e.t >= BOSS.roar) go('under');
      if (e.called || e.t < BOSS.call) return ''; e.called = true; return k ? 'call' : '';
    }
    if (e.state === 'under') { if (e.t >= BOSS.sink) { e.state = 'rise'; e.t = -BOSS.rest * tier.rests; e.deep = true; } return ''; }
    const turns = bossTurns(e, tier); if (turns > e.turns) { e.turns = turns; e.called = false; go('roar'); return ''; }
    if (best > LOST) { go('under'); return ''; }               // it does not give up: it comes out nearer
    const reach = K.r + BOSS.reach, speed = Math.min(BOSS.top, K.speed * BOSS.stride[k] * (e.flinch > 0 ? BOSS.grit[k] : 1) * (best > 30 ? 1.45 : 1) * rush);
    const walk = () => { e.pos.x += Math.sin(to) * speed * dt; e.pos.z += Math.cos(to) * speed * dt; };
    if (e.state === 'attack') {
      if (e.t < BOSS.windup * tier.react) { turn(to, dt * 5); if (k >= 2 && best > reach * .94 && e.t < BOSS.windup * tier.react * .5) walk(); }
      else if (!e.struck) { e.struck = true; if (best < reach + BOSS.over) e.attackN++; }
      if (e.t >= BOSS.end * tier.react) { go('walk'); e.cooldown = (.35 + Math.random() * .55) * tier.react + BOSS.pause[k]; }
      return '';
    }
    if (best < reach && e.cooldown <= 0) { go('attack'); e.struck = false; return ''; }
    if (best > reach * .94) walk();
    turn(to, dt * 5); return '';
  }


  /* ================================================================ the world and the show */
  function create(env) {
    const THREE = env.THREE, TSL = env.TSL, scene = env.scene;
    const { uv, time, mx_noise_float, positionWorld, positionLocal, vec2, vec3, float, mix, smoothstep, uniform, texture,
      abs, sin, dot, length, clamp, pow, normalView, positionViewDirection } = TSL;
    const lin = env.lin;
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const ramp = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
    const rand = (a, b) => a + Math.random() * (b - a);
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    // 1 below `lo`, 0 above `hi` (smoothstep with its edges reversed is undefined on some GPUs).
    const fall = (lo, hi, x) => float(1).sub(smoothstep(lo, hi, x));

    const group = new THREE.Group(); group.name = 'eclipse';
    // The landscape kit (landscape.mjs): texture arrays and the sun's shadow box.
    const land = env.landscape || (typeof self !== 'undefined' && self.HollowLandscape && self.HollowLandscape.kit) || null;

    let world = null, seed = 1, shown = false, authoritative = true;
    let phase = 'day', clock = 0, night = 0, dawn = 0, gateOpen = false, eclipse = 0, boss = null, bossDone = false, settled = false;
    let hordeUp = 0, frameN = 0, spawnT = 0, airT = 8, nextId = 1, players = 1, ambientT = 3, clockAll = 0, taken = false;
    let chaseT = 0, stood = false, strayT = 6, hordeAt = CENTRE;
    let level = D.PLAIN;                 // how hard it is, by its place in the run (difficulty.js); `tier` below is the picture's quality
    let known = level, HD = horde(level), tide = D.tide(level), pincerT = 0;
    const due = [];                      // those already heard under the ground, not yet up: { t, type, target, x, z }
    function learn() { if (known !== level) { known = level; HD = horde(level); tide = D.tide(level); } }
    const enemies = new Map(), pools = new Map();
    const dealt = new Map();             // guest: total damage this player has done to each creature id
    const applied = new Map();           // host: totals already applied, per peer
    let baseline = false;                // host by handoff: a partner's first report sets their totals (adopt)

    /* ---------- the plain ---------- */
    // Shapes, ground, sky and air (public/plain), made once when the level is first loaded and kept.
    let plain = null, ground = null, sky = null, life = null, tier = '';
    const facing = new THREE.Vector3(0, 0, -1);
    const DOORS = P.crown.gate.doors.map(d => ({ part: 'gate_door', x: d.x, z: d.z, y: 0, yaw: d.yaw, s: 1 }));
    let ajar = 0, ajarWas = -1;          // how far the gate's leaves stand open, 0..1
    function stage() {
      if (plain || !land) return;
      const parts = { THREE, TSL, renderer: env.renderer, scene, camera: env.camera, land, quality: tier = env.quality() };
      plain = P.stream(parts); parts.plain = plain; plain.group.name = 'plain'; plain.move(DOORS);
      ground = P.ground(parts); sky = P.sky(parts); life = P.life(parts);
      life.hear = heard;
      group.add(plain.group, ground.group, sky.group, life.group);
      if (world) for (const part of [plain, ground, sky, life]) part.use(world);
    }
    // One step of the plain: what is near is brought in, what is far is dropped, the sky and the air move on.
    function plainStep(dt, eye) {
      if (!plain) return;
      const q = env.quality();
      if (q !== tier) { tier = q; for (const part of [plain, ground, sky, life]) part.setQuality(q); useShadow(true); }
      env.camera.getWorldDirection(facing);
      plain.night.value = eclipse;
      plain.update(eye, facing, dt); ground.update(eye, dt, eclipse); sky.update(eye, dt, eclipse); life.update(eye, dt, eclipse);
      // The gate's leaves swing when somebody is there to see it.
      if (gateOpen && ajar < 1 && (Math.hypot(eye.x - GATE.x, eye.z - GATE.z) < 150 || settled)) ajar = settled ? 1 : Math.min(1, ajar + dt / 7);
      if (ajar !== ajarWas) {
        if (ajarWas === 0 && !settled) { whoosh(180, 5, .3, 0, 2, 70); tone('sawtooth', 46, 31, 5.5, .1); env.shake(.35); }
        ajarWas = ajar; for (let i = 0; i < 2; i++) DOORS[i].yaw = P.crown.gate.open(ajar, i); plain.move(DOORS);
      }
    }

    /* ---------- light ---------- */
    // The sky says how the sun, the sky light, the fog and the exposure stand at any hour (sky.js recipe). Image lighting
    // from the game's own room is off out here: the sky light does its work. The view reaches the Crown.
    const FAR = 2600;
    let before = null;
    function useLight(on) {
      if (on && !before) {
        before = { map: scene.environment, exposure: env.renderer.toneMappingExposure, far: env.camera.far, sky: env.sky.visible };
        scene.environment = null; env.camera.far = FAR; env.camera.updateProjectionMatrix();
      } else if (!on && before) {
        scene.environment = before.map; env.renderer.toneMappingExposure = before.exposure; env.camera.far = before.far; env.camera.updateProjectionMatrix(); env.sky.visible = before.sky;
        before = null;
      }
      if (on) { env.sky.visible = false; env.lights.sun.visible = true; }
    }
    const SUN = new THREE.Vector3(...P.skyRecipe(0).sun.dir).normalize();
    // The low sun's shadow, following the survivor: metres to each side of it, and up and down its own picture. What
    // stands still is drawn into it when the survivor has moved on; every frame only while something near is moving.
    const sunShade = land ? land.sunShadow(env.lights.sun, { distance: 210, far: 430 }) : null;
    const SHADOW = { high: [2048, 62, 40], medium: [1024, 46, 30] };
    let shadeX = 1e9, shadeZ = 1e9, shadeLists = -1, shadeN = 0, shadeRate = 0, shadeAt = 0;
    function useShadow(on) {
      const light = env.lights.sun, spec = on && sunShade ? SHADOW[env.quality()] : null;
      light.castShadow = !!spec; shadeX = shadeZ = 1e9;
      if (spec) { sunShade.set(...spec); light.shadow.bias = -.0004; light.shadow.normalBias = spec[0] > 1024 ? .05 : .08; light.shadow.autoUpdate = false; light.shadow.needsUpdate = true; light.shadow.filterNode = plain?.thrift?.() || null; }
      else { light.shadow.autoUpdate = true; light.shadow.filterNode = null; light.target.position.set(0, 0, 0); light.target.updateMatrixWorld(); }
    }
    function castShadows(me) {
      const light = env.lights.sun;
      if (!light.castShadow || !sunShade) { light.target.position.set(me.x, 0, me.z); light.position.copy(SUN).multiplyScalar(60).add(light.target.position); light.target.updateMatrixWorld(); return; }
      const lists = plain ? plain.stats.refills : 0; shadeN++;
      if ((me.x - shadeX) ** 2 + (me.z - shadeZ) ** 2 > 2.25) { sunShade.follow(me.x, 0, me.z, SUN); shadeX = me.x; shadeZ = me.z; shadeLists = -1; shadeAt = shadeN; }
      // (and twice more a little later: what a new place brings, crates and all, may come a few pictures after the survivor)
      const since = shadeN - shadeAt;
      if (lists !== shadeLists || since === 20 || since === 90 || shadeRate && shadeN % shadeRate === 0) { shadeLists = lists; light.shadow.needsUpdate = true; }
    }

    function softTexture(inner) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, inner); g.addColorStop(.35, inner.replace(/[\d.]+\)$/, '0.35)')); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }

    // The light round the black sun: nothing where the disc stands, then a hard bright rim and streamers.
    function coronaTexture() {
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [at, color] of [[0, 'rgba(255,190,90,0)'], [.36, 'rgba(255,190,90,0)'], [.4, 'rgba(255,248,226,1)'], [.45, 'rgba(255,220,140,.6)'], [.62, 'rgba(255,178,76,.2)'], [1, 'rgba(255,150,60,0)']]) g.addColorStop(at, color);
      x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) {
        const a = i / 46 * Math.PI * 2 + Math.sin(i * 7.3) * .05, long = 62 + 58 * Math.pow(Math.abs(Math.sin(i * 12.9)), 2), wide = .018 + .02 * Math.abs(Math.sin(i * 4.7)), ray = x.createRadialGradient(128, 128, 50, 128, 128, long);
        ray.addColorStop(0, 'rgba(255,226,160,.42)'); ray.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = ray; x.beginPath(); x.moveTo(128 + Math.cos(a - wide) * 50, 128 + Math.sin(a - wide) * 50); x.lineTo(128 + Math.cos(a) * long, 128 + Math.sin(a) * long); x.lineTo(128 + Math.cos(a + wide) * 50, 128 + Math.sin(a + wide) * 50); x.fill();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }

    // Three lamps for everything the show lights: the kit by day and the ring's near side by night, its far side, and
    // the nearest pyre. (Always there: one more or less would build every lit surface anew.)
    const fireLights = [0xffd98a, 0xff6a1c, 0xff6a1c].map(c => { const l = env.physical(new THREE.PointLight(c, 0, 30), 6, 1); group.add(l); return l; });
    const KIT_GLOW = lin(0xffd98a), FIRE_GLOW = lin(0xff6a1c);

    /* ---------- the kit over the altar ---------- */
    // The altar itself is the plain's (landmarks.js); what floats over its dish is the game's.
    const altar = new THREE.Group(); altar.position.set(CENTRE.x, 0, CENTRE.z); group.add(altar);
    const KIT_Y = 1.95;
    const kit = new THREE.Group(); kit.position.y = KIT_Y; altar.add(kit);
    const steel = new THREE.MeshStandardMaterial({ color: lin(0x6d747a), metalness: .4, roughness: .42, emissive: lin(0x3a2c0c) });
    const cloth = new THREE.MeshStandardMaterial({ color: lin(0x3d4230), roughness: .9, emissive: lin(0x1c1606) });
    // With the score store (env.store) nothing on a map is worth taking: the black sun itself hangs over the dish, and a hand laid
    // on it begins the night.
    const blackSun = env.store ? coronaTexture() : null;
    if (blackSun) { const disc = new THREE.Mesh(new THREE.SphereGeometry(.42, 40, 24), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })); disc.position.y = .25; kit.add(disc); } else {
      const helmet = new THREE.Group(); helmet.position.y = .55;
      helmet.add(new THREE.Mesh(new THREE.SphereGeometry(.27, 20, 12, 0, Math.PI * 2, 0, Math.PI * .56), steel));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.272, .022, 8, 28), steel); rim.rotation.x = Math.PI / 2; rim.position.y = -.05; helmet.add(rim);
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(.275, .018, 6, 24, Math.PI), steel); ridge.rotation.y = Math.PI / 2; helmet.add(ridge);
      kit.add(helmet);
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(.34, .27, .52, 16, 1, false), cloth); chest.scale.z = .62; kit.add(chest);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(.38, .34, .09), steel); plate.position.set(0, .02, .2); kit.add(plate);
      for (const side of [-1, 1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(.11, .12, .36), cloth); strap.position.set(side * .21, .3, 0); kit.add(strap);
        const pad = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel); pad.position.set(side * .38, .2, 0); pad.rotation.z = -side * .6; kit.add(pad);
      }
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: blackSun || softTexture('rgba(255,214,120,0.95)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .35 }));
    glow.scale.setScalar(blackSun ? 2.15 : 2.5); glow.position.y = KIT_Y + .25; altar.add(glow);
    const beamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beamLevel = uniform(1);
    beamMat.colorNode = vec3(1, .8, .4);
    beamMat.opacityNode = float(1).sub(uv().y).pow(1.6).mul(.3).mul(beamLevel).mul(normalView.dot(positionViewDirection).abs().pow(2.5)).mul(sin(uv().y.mul(40).sub(time.mul(3))).mul(.12).add(.88));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.7, 1.05, 70, 20, 1, true), beamMat); beam.position.y = 35; beam.renderOrder = 2; altar.add(beam);
    const label = env.label('PRESS [E] TO CONTINUE', '#ffe3a0', 2.1); label.position.set(0, 3.25, 0); altar.add(label);

    /* ---------- sheets: some of the dead climb out still wrapped ---------- */
    function sheetGeometry() {
      const g = new THREE.ConeGeometry(.55, 1.75, 22, 10, true), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), down = (.875 - y) / 1.75;
        const fold = 1 + Math.sin(a * 7 + y * 3) * .16 * down + Math.sin(a * 13) * .08 * down;
        p.setXYZ(i, x * fold + (y > .7 ? Math.sin(a) * .05 : 0), y + .875, z * fold);
      }
      g.computeVertexNormals(); return g;
    }
    function sheetTexture() {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const x = c.getContext('2d'); x.fillStyle = '#5f5a4e'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${rand(60, 110) | 0},${rand(40, 70) | 0},30,${rand(.08, .3)})`; x.beginPath(); x.arc(rand(0, 256), rand(0, 256), rand(4, 30), 0, 7); x.fill(); }
      for (let i = 0; i < 22; i++) { const px = rand(0, 256), py = rand(0, 120); x.fillStyle = 'rgba(88,6,4,.82)'; x.beginPath(); x.arc(px, py, rand(3, 17), 0, 7); x.fill(); x.fillRect(px - 2, py, rand(2, 5), rand(10, 90)); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const sheetGeo = sheetGeometry(), sheetMat = new THREE.MeshStandardMaterial({ map: sheetTexture(), roughness: .95, side: THREE.DoubleSide });
    const moundGeo = new THREE.SphereGeometry(.8, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), moundMat = new THREE.MeshStandardMaterial({ color: lin(0x0e0804), roughness: 1, flatShading: true });
    {
      const p = moundGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), lump = 1 + Math.sin(x * 17 + z * 5) * .16 + Math.sin(z * 23 - x * 11) * .13;
        p.setXYZ(i, x * lump, y * (lump * 1.5 - .4), z * lump);
      }
      moundGeo.computeVertexNormals();
    }
    const sheetSample = new THREE.Mesh(sheetGeo, sheetMat); sheetSample.visible = false; group.add(sheetSample);   // for prewarm()
    const mounds = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(moundGeo, moundMat); m.visible = false; group.add(m); return m; });
    let moundNext = 0;
    function mound(x, z, s) { const m = mounds[moundNext++ % mounds.length]; m.position.set(x, -.04, z); m.scale.set(s, s * .22, s * 1.5); m.visible = true; }


    /* ---------- assets ---------- */
    // The creatures come from the shared bestiary (creatures.js): rigged, skinned, animated; phones get the light files.
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const rigs = new Map();
    let loading = null, loaded = false, loadedCount = 0;
    function load() {
      if (loading) return loading;
      stage();
      loading = (async () => {
        const failed = what => error => console.warn('[The Hollow] eclipse:', what, 'skipped:', error);
        // The files download together, but the work on each one waits for a quiet moment and goes one at a time: this
        // runs while the menu, or the floor before, is on the screen.
        let gate = Promise.resolve();
        const quiet = () => new Promise(resolve => typeof requestIdleCallback === 'function' ? requestIdleCallback(resolve, { timeout: 250 }) : setTimeout(resolve, 16));
        const turn = () => (gate = gate.then(quiet));
        // Creatures: the phone files on the low tier (one light mesh, small textures), else the full ones.
        const quality = env.quality() === 'low' ? 'low' : 'high', cast = [...new Set(BODIES.map(b => b.model))];
        await Promise.all([
          ...(plain ? [['shapes', plain], ['ground', ground], ['sky', sky], ['air', life]] : []).map(([name, part]) => part.load().then(() => { loadedCount++; }, failed(name))),
          ...(CR ? cast : []).map(async name => {
            try { const rig = await CR.load(name, quality); await turn(); rigs.set(name, rig); loadedCount++; } catch (error) { failed(name)(error); }
          })]);
        // The blocks round the start, made in the worker, so that the first frame finds them.
        if (plain && world) await plain.prepare(START.x, START.z).catch(failed('blocks'));
        loaded = true;
      })().catch(error => { console.warn('[The Hollow] eclipse unavailable:', error); loaded = true; loading = null; });
      return loading;
    }

    const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();

    // Before a compile pass (game.js warmLevel): everything this level may draw is drawn once, so the engine builds
    // its pipelines in the background now instead of in one frame mid-play: the plain, the ring of fire, the burial
    // mounds, and one body of each kind deep under the ground. Returns the undo.
    const warmedKeys = new Set();
    function prewarm() {
      if (!shown) return () => {};
      const hidden = [], bodies = [], eye = env.camera.position;
      if (plain && loaded) plain.fill(eye, env.camera.getWorldDirection(facing));
      group.traverse(o => { if (o.visible === false) { o.visible = true; hidden.push(o); } });
      if (loaded) for (const { kind, model, key } of BODIES) {
        const pool = pools.get(key) || pools.set(key, []).get(key);
        let body = pool.pop();
        if (!body) {
          stocked.set(key, (stocked.get(key) || 0) + 1);
          body = makeBody(kind, model);
          if (!body.ready) continue;
        }
        // Near and far shapes both, wherever they are: for the eye and for the sun's shadow.
        body.g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.visible = true; } });
        if (body.cr) { body.cr.casts = null; for (const m of body.cr.far.length ? body.cr.far : body.cr.near) m.castShadow = env.quality() === 'high'; }   // (as lodPass has them)
        warmedKeys.add(key);
        body.g.visible = true; body.g.position.set(eye.x, -40, eye.z);
        group.add(body.g); bodies.push(body);
      }
      shadeLists = -1;   // and the sun's shadow of it all
      return () => {
        for (const o of hidden) o.visible = false;
        for (const body of bodies) { group.remove(body.g); if (body.cr) { body.cr.isFar = true; CR.setFar(body.cr, false); for (const m of [...body.cr.far, ...body.cr.near]) m.castShadow = false; } pools.get(body.key).push(body); }
      };
    }

    /* ---------- sound ---------- */
    let choir = null, crackle = null;
    const audio = () => env.audio();
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a) return;
      const n = a.ac.currentTime + delay, o = a.ac.createOscillator(), g = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
      g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(peak, n + Math.min(.06, dur / 4)); g.gain.exponentialRampToValueAtTime(.0001, n + dur);
      o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(a.out); } else g.connect(a.out);
      o.start(n); o.stop(n + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq) {
      const a = audio(); if (!a || !a.noise) return;
      const n = a.ac.currentTime + delay, s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), g = a.ac.createGain();
      s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + dur);
      g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(peak, n + dur * .15); g.gain.exponentialRampToValueAtTime(.0001, n + dur);
      s.connect(f); f.connect(g); g.connect(a.out); s.start(n); s.stop(n + dur + .05);
    }
    const bell = (delay, v) => { for (const [f, k] of [[110, 1], [220.6, .55], [293, .35], [441, .2]]) tone('sine', f, f * .995, 4.5, v * k, delay); };
    const boom = (delay, v) => { tone('sine', 90, 28, 2.4, v, delay); whoosh(140, 1.8, v * .8, delay, .7, 50); };
    const chime = () => { [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, f, 1.4, .08, i * .09)); };
    function startChoir() {
      const a = audio(); if (!a || choir) return;
      const g = a.ac.createGain(), f = a.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 3;
      g.gain.value = .0001; g.gain.linearRampToValueAtTime(.05, a.ac.currentTime + 7); f.connect(g); g.connect(a.out);
      const voices = [55, 82.4, 110.3, 130.8, 164.4, 220.9].map((hz, i) => {
        const o = a.ac.createOscillator(), l = a.ac.createOscillator(), d = a.ac.createGain(), v = a.ac.createGain();
        o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = hz; l.frequency.value = .09 + i * .037; d.gain.value = hz * .012; l.connect(d); d.connect(o.frequency);
        v.gain.value = i < 2 ? .5 : .9 / i; o.connect(v); v.connect(f); o.start(); l.start(); return [o, l];
      });
      choir = { g, voices, ac: a.ac };
    }
    function startCrackle() {
      const a = audio(); if (!a || crackle || !a.noise) return;
      const s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), g = a.ac.createGain();
      s.buffer = a.noise; s.loop = true; f.type = 'highpass'; f.frequency.value = 1900; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(a.out); s.start();
      crackle = { s, g, ac: a.ac };
    }
    function stopSound() {
      for (const x of [choir, crackle]) if (x) {
        const n = x.ac.currentTime; x.g.gain.cancelScheduledValues(n); x.g.gain.setValueAtTime(x.g.gain.value, n); x.g.gain.linearRampToValueAtTime(0, n + .4);
        for (const nodes of x.voices || [[x.s]]) for (const node of nodes) try { node.stop(n + .5); } catch (e) { /* already stopped */ }
      }
      choir = crackle = null;
    }

    /* ---------- creatures ---------- */
    // How each kind is dressed over its own textures. tint: multiplies the texture; grey: how much colour is drained;
    // wet: roughness kept; rim: share of the backlight; emit: keeps the model's own glow
    // (the embers in the cinder's cracks), breathing.
    const LOOK = {
      zombie: { tint: [.36, .37, .38], grey: 0, wet: .75, rim: .3 },
      ghoul: { tint: [.46, .44, .44], grey: 0, wet: .65, rim: .4 },
      crawler: { tint: [.6, .57, .55], grey: .05, wet: .6, rim: .6 },
      burnt: { tint: [.9, .87, .87], grey: 0, wet: .75, rim: .6, emit: 1 },
      colossus: { tint: [.5, .47, .46], grey: 0, wet: .6, rim: .5 },
      wraith: { tint: [.38, .38, .4], grey: .2, wet: .6, rim: .45 },
      fiend: { tint: [.4, .39, .39], grey: 0, wet: .65, rim: .5 },
      skull: { tint: [.42, .41, .41], grey: 0, wet: .6, rim: .35 },
      maw: { tint: [.4, .38, .38], grey: 0, wet: .6, rim: .5 },
      stonewing: { tint: [.36, .365, .37], grey: 0, wet: .75, rim: .22 }
    };
    // What stands behind each silhouette once the sun is gone: the corona's cold light over the evening all round. Black by day.
    const RIM = uniform(new THREE.Color(0, 0, 0)), FILL = uniform(new THREE.Color(0, 0, 0));   // FILL: light from nowhere (sky.js `body`)
    const skins = new Map();
    function skin(src, kind) {
      const key = src.uuid + kind;
      let m = skins.get(key);
      if (m) return m;
      const K = KINDS[kind], L = LOOK[kind] || LOOK.zombie;
      m = new THREE.MeshStandardNodeMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null,
        aoMap: src.aoMap || null, color: src.color, roughness: .7, metalness: 0, side: K.fly ? THREE.DoubleSide : src.side });
      if (src.alphaTest) m.alphaTest = src.alphaTest;   // torn cloth and hair, cut out of the texture
      if (src.normalMap) m.normalScale.copy(src.normalScale);
      const raw = src.map ? texture(src.map).rgb.mul(vec3(src.color.r, src.color.g, src.color.b)) : vec3(src.color.r, src.color.g, src.color.b);
      const grey = dot(raw, vec3(.2126, .7152, .0722));
      const own = mix(raw, vec3(grey), L.grey).mul(vec3(...L.tint)); m.colorNode = own;
      // Flesh and stone are never metal; a map's glossiest spots stay a damp sheen, not chrome.
      if (src.roughnessMap) m.roughnessNode = clamp(texture(src.roughnessMap).g, .5, 1).mul(Math.min(1, L.wet + .25));
      else m.roughness = L.wet;
      const facing = clamp(dot(normalView, positionViewDirection), 0, 1), rim = pow(float(1).sub(facing), 3.2).mul(L.rim);
      let glow = RIM.mul(rim).add(own.mul(FILL).mul(Math.min(1, 1.3 / (L.tint[0] + L.tint[1] + L.tint[2]))));   // (the darkest need it most)
      // Cinders still alight in the deepest cracks, breathing.
      if (L.emit && src.emissiveMap) glow = glow.add(texture(src.emissiveMap).rgb.mul(vec3(src.emissive.r, src.emissive.g, src.emissive.b))
        .mul(sin(time.mul(2.7).add(positionLocal.y.mul(9))).mul(.35).add(.75).mul(1.8)));
      m.emissiveNode = glow;
      skins.set(key, m);
      return m;
    }

    function makeBody(kind, model) {
      const K = KINDS[kind], g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
      const body = { kind, key: poolKey(kind, model), g, inner, mixer: null, actions: {}, current: null, ready: false };
      const rig = rigs.get(model); if (!rig || !CR) return body;
      // Its own skeleton and mixer over the shared mesh and clips; dressed for its kind (one model serves several).
      const cr = CR.body(rig);
      cr.model.traverse(o => { if (o.isMesh) o.material = skin(o.material, kind); });
      inner.add(cr.model); inner.scale.setScalar(K.size / rig.src);
      if (K.fly) inner.position.y = -K.size / 2;
      Object.assign(body, { cr, rig, mixer: cr.mixer, actions: cr.actions, headBone: cr.headBone });
      body.sheet = null;
      body.ready = true;
      // Where the face is: the death camera puts it in front of the survivor.
      const head = new THREE.Object3D(); head.position.y = K.fly ? .3 : K.size * .88; g.add(head);
      g.userData.head = head; g.userData.headHeight = head.position.y;
      return body;
    }

    function play(body, name, fade = .18, once = false, speed = 1, again = false) {
      const next = body.actions[name] || body.actions.walk; if (!next) return;
      next.timeScale = speed;
      if (body.current === next) { if (again) next.reset().play(); return; }
      next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = once; next.enabled = true;
      next.play();
      if (body.current) next.crossFadeFrom(body.current, fade, false);
      body.current = next;
    }

    function acquire(kind, model) {
      const key = poolKey(kind, model), pool = pools.get(key) || pools.set(key, []).get(key);
      let body = pool.pop();
      if (!body || !body.ready) body = makeBody(kind, model);
      body.g.visible = true; body.g.rotation.set(0, 0, 0); body.g.rotation.order = 'XYZ'; body.current = null;
      body.mixer?.stopAllAction();
      if (body.cr) { CR.cull(body.cr, true); CR.setFar(body.cr, false); }
      group.add(body.g);
      return body;
    }
    function release(e) {
      if (e.body.sheet) { group.remove(e.body.sheet); e.body.sheet = null; }
      group.remove(e.body.g); pools.get(e.body.key)?.push(e.body); enemies.delete(e.id);
    }

    // One creature. It doubles as the game's idea of a monster (pos, kind, stats, g) for sounds and the death camera.
    function spawn(type, x, z, y, id) {
      const K = KINDS[type];
      const body = acquire(type, modelFor(type, id, seed));
      const made = K.boss ? D.boss(level, { hp: K.hp, damage: K.dmg }, players, level.boss ? .4 : .55) : { hp: K.hp * level.health, damage: K.dmg };
      const e = { id, type, K, body, g: body.g, eclipse: true, boss: false, kind: K.voice, voiceKind: K.voice,
        stats: { name: K.name, damage: made.damage, head: K.fly ? 0 : K.size * .88, radius: K.r, height: K.size },
        pos: new THREE.Vector3(x, y, z), yaw: 0, hp: made.hp, maxHp: 0, state: K.fly ? 'circle' : 'rise', t: 0,
        dead: false, attackN: 0, seenAttack: 0, cooldown: rand(.2, 1), struck: false, flinch: 0, voiceT: rand(1, 5), stuckT: 0, side: Math.random() < .5 ? -1 : 1,
        orbit: rand(0, 6.28), orbitR: rand(11, 20), height: rand(5, 10), wait: rand(3, 8) * level.react, vel: new THREE.Vector3(), tx: x, tz: z, ty: y, tyaw: 0, hitAt: -99, sheeted: false,
        // Presentation only: measured speed, gait variety, hit springs, wings, banking, the fall.
        spd: 0, px: x, py: y, pz: z, pyaw: 0, gait: rand(.88, 1.12), kp: 0, kv: 0, kr: 0, kvr: 0, bank: 0, tilt: 0,
        sink: 0, fallA: 0, fallV: 0, fallDir: -1, fallRoll: rand(-.35, .35), lastDir: null, step: 0 };
      e.maxHp = e.hp;
      enemies.set(id, e);
      if (!K.fly) {
        e.g.position.set(x, -K.size, z);
        mound(x, z, K.boss ? 3.4 : 1); if (life && phase !== 'dawn') life.burst(x, z, K.boss ? 3 : 1);
        e.sheeted = type === 'zombie' && hash(id, 3, 51, seed) < .3;
        if (e.sheeted) { const s = new THREE.Mesh(sheetGeo, sheetMat); s.position.set(x, -1.8, z); group.add(s); body.sheet = s; }
        if (body.actions.rise) play(body, 'rise', 0, true, body.actions.rise.getClip().duration / K.rise);
        else play(body, K.climb || (body.actions.idle ? 'idle' : 'walk'), 0, false, K.boss ? .5 : 1);
      } else { e.g.position.copy(e.pos); play(body, body.actions.fly ? 'fly' : 'idle', 0, false, 1); }
      // Variety in the horde: some walk the second gait, and no two in step.
      e.alt = hash(id, 7, 53, seed) < .5;
      if (body.current && body.current !== body.actions.rise) body.current.time = rand(0, body.current.getClip().duration);
      return e;
    }

    function die(e, quiet) {
      if (e.dead) return;
      e.dead = true; e.state = 'dead'; e.t = 0; e.hp = 0;
      // Shot from behind, it pitches onto its face; otherwise over backwards.
      const d = e.lastDir;
      e.fallDir = d && d.x * Math.sin(e.yaw) + d.z * Math.cos(e.yaw) > .2 ? 1 : -1;
      e.fallA = 0; e.fallV = 0;
      if (e.body.actions.death) play(e.body, 'death', .1, true, 1);
      if (!quiet) env.voice(e.kind, 'death', e.pos.x, e.K.fly ? e.pos.y : e.K.size * .8, e.pos.z, 1, e.type);
      if (e === boss) { boss = null; bossDone = true; }
    }

    const _hq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _ax = new THREE.Vector3(), _hp = new THREE.Vector3();
    let watcher = null;                  // the local survivor: who creatures without a host's target turn their heads to

    // The head turns toward its prey on top of whatever the clip is doing, within what a neck allows.
    function lookHead(e, weight) {
      const bone = e.body.headBone, at = e.prey || watcher;
      if (!bone || !at || weight <= .01) return;
      // Avoid forcing a full skeleton matrixWorld rebuild for distant bodies where subtle neck rotation is sub-pixel.
      const d2 = (at.x - e.pos.x) ** 2 + (at.z - e.pos.z) ** 2;
      if (d2 < .09 || d2 > 324) return;
      e.g.updateMatrixWorld(true);
      bone.getWorldPosition(_hp);
      const dx = at.x - _hp.x, dy = (at.y || 0) + 1.5 - _hp.y, dz = at.z - _hp.z, flat = Math.hypot(dx, dz);
      if (flat < .3 || flat > 20) return;
      let turn = Math.atan2(dx, dz) - e.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      turn = Math.max(-.75, Math.min(.75, turn)) * weight;
      const nod = Math.max(-.45, Math.min(.45, Math.atan2(dy, flat))) * weight;
      _hq.setFromAxisAngle(_ax.set(0, 1, 0), turn);
      _wq.setFromAxisAngle(_ax.set(-Math.cos(e.yaw + turn), 0, Math.sin(e.yaw + turn)), nod);
      _hq.premultiply(_wq);
      bone.getWorldQuaternion(_wq).premultiply(_hq);
      bone.parent.getWorldQuaternion(_pq);
      bone.quaternion.copy(_pq.invert().multiply(_wq));
    }

    // What the Congregation is heard and felt to do, on every player's machine alike (from its state, which guests are told).
    function bossShow(e, dt) {
      const d = watcher ? Math.hypot(watcher.x - e.pos.x, watcher.z - e.pos.z) : 99, near = Math.max(.15, 1 - d / 60), was = e.shown, size = e.K.size * .8;
      if (e.dead) return;
      if (e.state === 'rise') {
        if (e.t < 0) {
          // First a tremor under wherever it is, then the ground lifts where it will come out.
          if (was !== 'deep') { e.shown = 'deep'; e.tremor = .8; }
          if ((e.tremor -= dt) <= 0) {
            const here = e.t >= -BOSS.warn; e.tremor = here ? .3 : 1.6; env.shake((here ? .4 : .22) * near); tone('sine', 52, 30, .7, (here ? .2 : .1) * near);
            if (here) for (let i = 0; i < 3; i++) env.debris(e.pos.x + rand(-2, 2), .12, e.pos.z + rand(-2, 2));
          }
        }
        else if (was === 'deep') { mound(e.pos.x, e.pos.z, 3.4); if (life) life.burst(e.pos.x, e.pos.z, 3); boom(0, .5); env.shake(.7 * near); e.shown = 'rise'; if (e.body.actions.rise) play(e.body, 'rise', 0, true, 1, true); }
        else e.shown = 'rise';
        return;
      }
      if (e.state === 'attack' && !e.slammed && e.t >= BOSS.windup * level.react) {
        e.slammed = true; boom(0, .35); env.shake(Math.max(0, .9 - d / 14)); env.debris(e.pos.x + Math.sin(e.yaw) * 2, .2, e.pos.z + Math.cos(e.yaw) * 2);
      }
      if (e.state === was) return;
      e.shown = e.state;
      if (was === 'rise') { env.voice(e.kind, 'wake', e.pos.x, size, e.pos.z, 1, e.type); boom(0, .5); env.shake(.8 * near); }
      if (e.state === 'attack') { e.slammed = false; env.voice(e.kind, 'attack', e.pos.x, size, e.pos.z, 1, e.type); tone('sawtooth', 48, 96, BOSS.windup * level.react, .12 * near); }
      else if (e.state === 'roar') {
        env.voice(e.kind, 'howl', e.pos.x, size, e.pos.z, 1, e.type); boom(.2, .6); bell(.5, .12); env.shake(near);
        if (level.tricks) env.banner('IT CALLS THE GRAVES', { tone: 'danger', kicker: 'They come to it', duration: 2.6 });
      } else if (e.state === 'under') { boom(0, .4); whoosh(110, 2, .3 * near, 0, 1, 45); mound(e.pos.x, e.pos.z, 3.4); if (life) life.burst(e.pos.x, e.pos.z, 3); }
    }
    function heraldBoss() { boom(0, .6); bell(.4, .12); env.shake(1); env.banner('THE CONGREGATION', { tone: 'danger', kicker: 'Bring it down', duration: 4 }); env.onBoss?.('comes', 'colossus'); }

    // Presentation of one creature, the same for host and guest: pose, rise, topple, fall.
    function animate(e, dt) {
      const K = e.K, g = e.g, b = e.body;
      e.t += dt; e.flinch = Math.max(0, e.flinch - dt);
      // Hit springs: a blow throws the body back and to a side, then it recovers with a sway.
      e.kv += (-95 * e.kp - 10 * e.kv) * dt; e.kp += e.kv * dt;
      e.kvr += (-80 * e.kr - 9 * e.kvr) * dt; e.kr += e.kvr * dt;
      // Measured speed (a guest's creatures move by the host's word).
      const moved = Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3), climb = (e.pos.y - e.py) / Math.max(dt, 1e-3);
      let turned = e.yaw - e.pyaw; turned = Math.atan2(Math.sin(turned), Math.cos(turned)) / Math.max(dt, 1e-3);
      e.px = e.pos.x; e.pz = e.pos.z; e.py = e.pos.y; e.pyaw = e.yaw;
      const k6 = 1 - Math.exp(-dt * 6);
      e.spd += (Math.min(moved, K.speed * 2) - e.spd) * k6;
      if (K.fly) {
        if (e.dead) {
          // It drops out of the air, levelling out: its own death crumples it where it lands, and the ground takes it.
          e.vel.y -= 14 * dt; e.pos.addScaledVector(e.vel, dt);
          const lie = b.actions.death ? K.size / 2 : .25; if (e.pos.y < lie) { e.pos.y = lie; e.vel.set(0, 0, 0); }
          const k5 = Math.exp(-dt * 5); e.bank *= k5; e.tilt *= k5;
          g.position.copy(e.pos); g.position.y -= ramp(2.7, 3.7, e.t) * K.size * .7; g.rotation.set(e.tilt, e.yaw, e.bank, 'YXZ');
          if (b.mixer) b.mixer.update(dt);
          return e.t < 3.7;
        }
        g.scale.setScalar(1);
        const glide = e.state === 'circle' && Math.sin(clockAll * .6 + e.id * 1.7) > .35;
        // Bank into turns, nose down when falling on its prey, up when climbing.
        const bankTo = Math.max(-.75, Math.min(.75, -turned * .32)), tiltTo = Math.max(-.6, Math.min(.85, Math.atan2(-climb, Math.max(2, moved))));
        e.bank += (bankTo - e.bank) * (1 - Math.exp(-dt * 3)); e.tilt += (tiltTo - e.tilt) * (1 - Math.exp(-dt * 4));
        g.position.copy(e.pos); g.position.y += Math.sin(clockAll * 2.2 + e.id) * .1;
        g.rotation.set(e.tilt + e.kp, e.yaw, e.bank + e.kr, 'YXZ');
        // Its own clips: folded in the dive, the threat before it, frantic beats climbing away, long glides, a slow hover.
        const pose = e.state === 'dive' ? 'dive' : e.state === 'warn' ? 'attack2' : glide ? 'glide' : e.state === 'retreat' || e.spd > K.speed * .35 ? 'fly' : 'idle';
        if (e.hitT > 0) { e.hitT -= dt; play(b, 'hit', .06, true, 1.3, e.hitNew); e.hitNew = false; }
        else play(b, b.actions[pose] ? pose : 'idle', e.state === 'dive' ? .16 : .3, false, pose === 'fly' && e.state === 'retreat' ? 1.35 : 1);
        if (b.mixer) b.mixer.update(dt);
        return true;
      }
      let y = 0, pitch = 0, roll = 0, look = 0;
      const ruled = K.boss && level.boss; if (ruled) bossShow(e, dt);
      if (e.dead) {
        if (!b.actions.death) {
          // The legs go first, then it falls like a felled post and bounces once off the ground.
          const buckle = ramp(0, .3, e.t);
          y = -buckle * K.size * .08;
          if (e.t > .15) {
            e.fallV += (16 / K.size) * Math.sin(Math.max(.1, e.fallA)) * dt; e.fallA += e.fallV * dt;
            if (e.fallA > 1.5) { e.fallA = 1.5; e.fallV = Math.abs(e.fallV) > .8 ? -e.fallV * .22 : 0; }
          }
          pitch = e.fallDir * e.fallA + e.kp; roll = e.fallRoll * ramp(0, 1.5, e.fallA);
        }
        y -= ramp(5, 7.5, e.t) * K.size * .7;
        // The clip that was playing winds down rather than stopping dead.
        if (b.mixer) b.mixer.update(b.actions.death ? dt : dt * Math.max(0, 1 - e.t * 1.6));
        g.position.set(e.pos.x, y, e.pos.z); g.rotation.set(pitch, e.yaw, roll, 'YXZ');
        if (b.sheet) b.sheet.visible = false;
        return e.t < 7.5;
      }
      if (ruled && e.state === 'rise' && e.t < 0) {
        y = -K.size * 1.4; play(b, 'idle', 0);                 // it lies under the ground
      } else if (e.state === 'roar') {
        play(b, 'scream', .2, true, 1); look = .3;
      } else if (e.state === 'under') {
        // The grave takes it back, shuddering, dirt flying.
        y = -ramp(0, BOSS.sink, e.t) * K.size * 1.1; roll = Math.sin(e.t * 13) * .03; play(b, 'idle', .3);
        if (Math.random() < dt * 14) env.debris(e.pos.x + rand(-1.6, 1.6), .15, e.pos.z + rand(-1.6, 1.6));
      } else if (e.state === 'rise') {
        const k = clamp01(e.t / K.rise);
        if (b.actions.rise) {
          // It lies half sunk in the grave dirt, sits up out of it and gets to its feet (or its clip climbs out by itself).
          y = b.rig.info.deep ? 0 : -K.size * .16 * (1 - ramp(0, .55, k));
          play(b, 'rise', 0, true, b.actions.rise.getClip().duration / K.rise);
          if (k < .6 && Math.random() < dt * (phase === 'dawn' ? .5 : 7)) env.debris(e.pos.x + rand(-.6, .6), .12, e.pos.z + rand(-.6, .6));
          look = ramp(.8, 1, k) * .8;
        } else {
          // It drags itself up in heaves, bent over the grave's edge, then straightens with a shudder.
          const heave = k + Math.sin(k * Math.PI * 5) * .045 * (1 - k), s = heave * heave * (3 - 2 * heave);
          y = -K.size * (1 - s) * (e.type === 'crawler' ? 1.1 : .96);
          pitch = (1 - s) * (e.type === 'crawler' ? .3 : .95) - Math.sin(ramp(.75, 1, k) * Math.PI) * .12;
          roll = Math.sin(e.t * 11) * .06 * (1 - k) + Math.sin(e.t * 2.3) * .08 * (1 - s);
          if (k < .95 && Math.random() < dt * (phase === 'dawn' ? .5 : 9)) env.debris(e.pos.x + rand(-.6, .6), .12, e.pos.z + rand(-.6, .6));
          const climb = K.climb && b.actions[K.climb];
          play(b, climb ? K.climb : b.actions.idle ? 'idle' : 'walk', .1, false, climb ? climb.getClip().duration / K.rise : .45);
          look = ramp(.6, 1, k) * .8;
        }
      } else if (e.state === 'attack') {
        if (b.actions.attack) play(b, e.id % 2 ? 'attack' : 'attack2', .12, true, K.boss ? .85 / level.react : 1.15);
        else {
          // Lunge: rears back, then throws its weight forward.
          const a = clamp01(e.t / .9);
          pitch = a < .4 ? -ramp(0, .4, a) * .18 : -.18 + ramp(.4, .6, a) * .78 - ramp(.7, 1, a) * .6;
          play(b, 'walk', .1, false, 1.9);
        }
        if (K.boss) { const at = e.t / level.react; pitch = (at < .8 ? -ramp(0, .8, at) * .3 : .42 * (1 - ramp(1, 1.7, at))) * .5; }
        look = .5;
      } else {
        // The feet keep pace with the ground: it walks, runs or sprints, the clip as fast as the body moves (the clips
        // carry their own ground speed; half the horde walks the second gait).
        const step = HC ? HC.gait(b.rig, K.size, e.spd, e.alt ? 'walk2' : 'walk', e.gaitClip, K.boss ? .2 : .3) : { clip: 'walk', rate: 1 };
        e.gaitClip = step.clip;
        e.stands = e.spd < (e.stands ? .3 : .12);   // (between blows it breathes rather than treading on the spot)
        if (e.hitT > 0) {
          // Struck: it reels from the round, then picks its stride up again.
          e.hitT -= dt; play(b, 'hit', .06, true, 1.3, e.hitNew); e.hitNew = false;
        } else if ((phase === 'dawn' && dawn < HD.charge || e.stands) && b.actions.idle) play(b, e.alt && b.actions.idle2 ? 'idle2' : 'idle', .3, false, e.gait);
        else play(b, step.clip, .25, false, step.rate * e.gait);
        // The gait leans on its own; a slight lean into turns.
        roll = -Math.max(-.06, Math.min(.06, turned * .03));
        look = .75;
      }
      if (K.boss && e.state === 'walk' && !e.stands) {
        // The Congregation: every footfall shakes the ground under the survivor (two a stride, from the clip's own time).
        const a = b.current, stride = a ? Math.sin(a.time / a.getClip().duration * Math.PI * 2) : Math.sin(e.t * 3.1);
        if (Math.sign(stride) !== e.step) {
          e.step = Math.sign(stride);
          const d = watcher ? Math.hypot(watcher.x - e.pos.x, watcher.z - e.pos.z) : 99;
          if (d < 40) { env.shake(.32 * (1 - d / 40)); tone('sine', 58, 32, .5, .16 * (1 - d / 40)); }
          env.debris(e.pos.x + Math.cos(e.yaw) * stride * 1.2, .15, e.pos.z - Math.sin(e.yaw) * stride * 1.2);
        }
      }
      pitch += e.kp * (K.boss ? .2 : 1); roll += e.kr * (K.boss ? .2 : 1);
      y -= ramp(0, 1, e.sink) * K.size;
      g.position.set(e.pos.x, y, e.pos.z); g.rotation.set(pitch, e.yaw, roll, 'YXZ');
      // On phones the far ones step their bones less often: nobody reads a stride forty metres off, and a hundred
      // skinned mixers a frame is most of a phone's budget. Near ones, the boss and every other tier run each frame.
      let stepped = true;
      if (b.mixer) {
        const far = !K.boss && watcher && env.quality() === 'low' ? Math.hypot(watcher.x - e.pos.x, watcher.z - e.pos.z) : 0;
        const every = far > 45 ? 3 : far > 22 ? 2 : 1;
        e.animDt = (e.animDt || 0) + dt;
        e.animN = (e.animN === undefined ? e.id % 3 : e.animN) + 1;
        stepped = e.animN >= every;
        if (stepped) { b.mixer.update(e.animDt); e.animDt = 0; e.animN = 0; }
      }
      if (look > 0 && stepped) lookHead(e, look * (e.flinch > 0 ? .3 : 1));
      if (b.sheet) {
        // The shroud comes up with it, then slides off.
        const off = ramp(K.rise * .8, K.rise + 1.2, e.state === 'rise' ? e.t : K.rise + e.t);
        b.sheet.position.set(e.pos.x - Math.sin(e.yaw) * off * .7, y * 1.02 - off * 1.45, e.pos.z - Math.cos(e.yaw) * off * .7);
        b.sheet.rotation.set(-off * 1.2, e.yaw, 0); b.sheet.visible = off < .99;
      }
      return true;
    }

    // Whether one that circles comes down now. On the easiest level only one is on its way at a time. From tier 3 (from above and
    // below) they hold back until the dead on the ground are close round their prey, and then come down together; one that has
    // waited too long comes alone.
    const HOLD = 12, READY = 2.5, CLOSE = 11;
    function mayDive(e, tg) {
      if (level.tricks >= 2) {
        if (e.tstate < READY || e.tstate > e.wait + HOLD) return e.tstate > READY;
        let close = 0; for (const o of enemies.values()) if (!o.dead && !o.K.fly && o.state !== 'rise' && (o.pos.x - tg.x) ** 2 + (o.pos.z - tg.z) ** 2 < CLOSE * CLOSE && ++close >= 2) return true;
        return false;
      }
      if (!(e.tstate > e.wait)) return false;
      if (level.most && level.tricks < 1) for (const o of enemies.values()) if (o !== e && !o.dead && (o.state === 'warn' || o.state === 'dive')) return false;
      return true;
    }

    // The host's (or the solo player's) say in what a creature does. targets: living survivors { x, y, z }.
    function think(e, dt, targets) {
      const K = e.K;
      if (e.dead) return;
      // Blinded by a flash grenade (the game sets e.stun in seconds): it reels where it stands; a flier drifts down a little.
      if (e.stun > 0) { e.stun -= dt; if (K.fly) e.pos.y = Math.max(.9, e.pos.y - dt * .8); return; }
      let tg = null, best = 1e9;
      for (const p of targets) { const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z); if (d < best) { best = d; tg = p; } }
      if (!tg) return;
      e.prey = tg;
      const to = Math.atan2(tg.x - e.pos.x, tg.z - e.pos.z);
      e.cooldown = Math.max(0, e.cooldown - dt);
      e.voiceT -= dt;
      if (e.voiceT <= 0) { e.voiceT = rand(3.5, 9) * (phase === 'dawn' ? 10 : 1); env.voice(e.kind, K.fly ? 'idle' : best < 6 ? 'snarl' : 'moan', e.pos.x, K.fly ? e.pos.y : K.size * .8, e.pos.z, .8, e.type); }
      if (K.fly) {
        e.tstate = (e.tstate || 0) + dt;
        if (e.state === 'circle') {
          e.orbit += dt * e.side * (K.speed / 26);
          const ox = tg.x + Math.cos(e.orbit) * e.orbitR, oz = tg.z + Math.sin(e.orbit) * e.orbitR, k = 1 - Math.exp(-dt * 1.1);
          const dx = (ox - e.pos.x) * k, dz = (oz - e.pos.z) * k;
          e.pos.x += dx; e.pos.z += dz; e.pos.y += (e.height - e.pos.y) * k;
          e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
          if (phase === 'night' && mayDive(e, tg)) { e.state = 'warn'; e.tstate = 0; env.voice(e.kind, 'scream', e.pos.x, e.pos.y, e.pos.z, 1, e.type); tone('sawtooth', 900, 380, .8, .05, 0); }
        } else if (e.state === 'warn') {
          e.yaw = angle(e.yaw, to, Math.min(1, dt * 8)); e.pos.y += dt * .9;
          if (e.tstate > .85) { e.state = 'dive'; e.tstate = 0; whoosh(500, .9, .2, 0, 1.2, 1600); }
        } else if (e.state === 'dive') {
          _p.set(tg.x, tg.y + 1.35, tg.z).sub(e.pos);
          const d = _p.length();
          e.pos.addScaledVector(_p.normalize(), Math.min(d, K.speed * rush * dt)); e.yaw = angle(e.yaw, to, Math.min(1, dt * 10));
          if (d < 1.7 || e.tstate > 3.2) { if (d < 2.1) e.attackN++; e.state = 'retreat'; e.tstate = 0; e.vel.set(Math.sin(e.yaw) * 6 + rand(-3, 3), 5.5, Math.cos(e.yaw) * 6 + rand(-3, 3)); }
        } else {
          e.pos.addScaledVector(e.vel, dt); e.vel.multiplyScalar(Math.exp(-dt * .6));
          if (e.tstate > 1.5) { e.state = 'circle'; e.tstate = 0; e.wait = rand(3.5, 9) * level.react; e.orbit = Math.atan2(e.pos.z - tg.z, e.pos.x - tg.x); }
        }
        e.pos.y = Math.max(.9, e.pos.y);
        return;
      }
      if (K.boss && level.boss) {
        const said = bossMind(e, dt, level, to, best, rush);
        if (said === 'call') { called.push(...D.sides(level, level.group, Math.atan2(e.pos.x - tg.x, e.pos.z - tg.z))); spawnT = Math.max(spawnT, 1); }
        else if (said === 'up') {
          const spot = graveNear(tg, 20, 30, level.tricks >= 2 ? facingOf(tg) + Math.PI : undefined) || [tg.x, tg.z - 22];   // (from place 3 on, behind its prey)
          e.pos.x = spot[0]; e.pos.z = spot[1]; e.yaw = Math.atan2(tg.x - spot[0], tg.z - spot[1]);
        }
        return;
      }
      if (e.state === 'rise') {
        e.yaw = to;
        if (e.t >= K.rise) { e.state = 'walk'; e.t = 0; if (phase !== 'dawn' || e.id % 10 === 0) env.voice(e.kind, 'wake', e.pos.x, K.size * .8, e.pos.z, 1, e.type); if (K.boss) { boom(0, .5); env.shake(.8); } }
        return;
      }
      // The horde stands and watches until its time.
      if (phase === 'dawn' && dawn < HD.charge) { e.yaw = angle(e.yaw, to, Math.min(1, dt * 2)); return; }
      const reach = K.r + (K.boss ? 2.2 : 1.05) + (K.neck || 0);
      if (e.state === 'attack') {
        const strike = K.boss ? 1 : .45, end = K.boss ? 1.9 : 1.05;   // (when the arm lands in its clip, at the rate below)
        if (e.t < strike) e.yaw = angle(e.yaw, to, Math.min(1, dt * 5));
        else if (!e.struck) { e.struck = true; if (best < reach + .55) e.attackN++; if (K.boss) { boom(0, .35); env.shake(Math.max(0, .9 - best / 14)); env.debris(e.pos.x + Math.sin(e.yaw) * 2, .2, e.pos.z + Math.cos(e.yaw) * 2); } }
        if (e.t >= end) { e.state = 'walk'; e.t = 0; e.cooldown = rand(.35, .9) * level.react; }
        return;
      }
      if (best < reach && e.cooldown <= 0) { e.state = 'attack'; e.t = 0; e.struck = false; env.voice(e.kind, 'attack', e.pos.x, K.size * .8, e.pos.z, 1, e.type); return; }
      if (best <= reach * .94) { e.yaw = angle(e.yaw, to, Math.min(1, dt * 6)); return; }
      // Straight at them, sliding off graves; one that stops making ground steps round for a moment.
      let heading = to;
      if (e.stuckT > .5) { heading += e.side * 1.25; if (e.stuckT > 1.5) { e.stuckT = 0; if (Math.random() < .4) e.side = -e.side; } }
      const speed = (phase === 'dawn' ? Math.max(K.speed, HD.speed) : K.speed) * (e.flinch > 0 ? .25 : 1) * (best > 30 ? 1.45 : 1) * rush;
      const ox = e.pos.x, oz = e.pos.z;
      e.pos.x += Math.sin(heading) * speed * dt; e.pos.z += Math.cos(heading) * speed * dt;
      if (!K.boss) world.resolve(e.pos, K.r * .7);
      if (sepGridOn) {
        for (let ox = -4; ox <= 4; ox += 4) for (let oz = -4; oz <= 4; oz += 4) {
          const cell = sepGrid.get(sepKey(e.pos.x + ox, e.pos.z + oz));
          if (!cell) continue;
          for (let j = 0; j < cell.length; j++) {
            const o = cell[j]; if (o === e) continue;
            const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, min = (K.r + o.K.r) * .85, d2 = dx * dx + dz * dz;
            if (d2 < min * min && d2 > 1e-8) { const d = Math.sqrt(d2); e.pos.x += dx / d * (min - d) * .4; e.pos.z += dz / d * (min - d) * .4; }
          }
        }
      } else {
        for (const o of enemies.values()) {
          if (o === e || o.dead || o.K.fly) continue;
          const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, min = (K.r + o.K.r) * .85, d2 = dx * dx + dz * dz;
          if (d2 < min * min && d2 > 1e-8) { const d = Math.sqrt(d2); e.pos.x += dx / d * (min - d) * .4; e.pos.z += dz / d * (min - d) * .4; }
        }
      }
      const made = (e.pos.x - ox) * Math.sin(to) + (e.pos.z - oz) * Math.cos(to);
      e.stuckT = e.stuckT > .5 ? e.stuckT + dt : made < speed * dt * .35 ? e.stuckT + dt : Math.max(0, e.stuckT - dt);
      e.yaw = angle(e.yaw, heading, Math.min(1, dt * 5));
      // One left far behind sinks away, and others come up nearer (direct, chase). The Congregation does not give up: it goes
      // under and breaks out of the ground beside whoever is nearest.
      if (best < LOST || phase === 'dawn' && dawn < HD.charge + 6) { e.sink = Math.max(0, e.sink - dt); return; }
      e.sink += dt * (best > 150 ? 1 : .45);
      if (e.sink < 1) return;
      if (!K.boss) { release(e); return; }
      const spot = graveNear(tg, 20, 30) || [tg.x, tg.z - 22];
      e.pos.x = spot[0]; e.pos.z = spot[1]; e.state = 'rise'; e.t = 0; e.sink = 0; mound(spot[0], spot[1], 3.4); if (life) life.burst(spot[0], spot[1], 3); boom(0, .5);
    }

    /* ---------- the director ---------- */
    const _g = { x: 0, z: 0 };
    const crowded = (x, z) => { for (const e of enemies.values()) if (!e.dead && !e.K.fly && (e.pos.x - x) ** 2 + (e.pos.z - z) ** 2 < 2.6) return true; return false; };
    // How fast each survivor moves, from where they stood: whoever drives meets the dead ahead of them, not behind.
    const paces = [];
    function measure(dt, targets) {
      paces.length = targets.length;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i], p = paces[i] || (paces[i] = { x: t.x, z: t.z, vx: 0, vz: 0 }), vx = (t.x - p.x) / Math.max(dt, .001), vz = (t.z - p.z) / Math.max(dt, .001), ok = vx * vx + vz * vz < 3600, k = 1 - Math.exp(-dt * 3);
        p.vx += ((ok ? vx : 0) - p.vx) * k; p.vz += ((ok ? vz : 0) - p.vz) * k; p.x = t.x; p.z = t.z;
      }
    }
    // A place for one of the dead to climb out, near..far metres from a survivor: a grave if there is one, else open
    // ground. Ahead of whoever is moving, else within sight of them. Null when nothing suits.
    const gapTo = t => Math.hypot(_g.x - t.x, _g.z - t.z);
    function graveNear(target, near, far, toward) {
      const i = targetsNow.indexOf(target), v = paces[i], speed = v ? Math.hypot(v.vx, v.vz) : 0;
      let ahead = target.yaw == null ? null : Math.atan2(-Math.sin(target.yaw), -Math.cos(target.yaw)), wide = 1.1;
      if (speed > 6) { ahead = Math.atan2(v.vx, v.vz); wide = .32; near += speed * 2.6; far += speed * 3.4; }
      else if (toward != null) { ahead = toward; wide = .9; }
      for (let tries = 0; tries < 24; tries++) {
        const a = ahead != null && tries < 16 ? ahead + rand(-wide, wide) : rand(0, Math.PI * 2), d = rand(near, far);
        const x = target.x + Math.sin(a) * d, z = target.z + Math.cos(a) * d, g = tries < 18 ? world.grave(x, z, 6) : null;
        if (tries < 12 && !g) continue;
        _g.x = g ? g[0] : x; _g.z = g ? g[1] : z;
        if (!g) world.resolve(_g, .6); else if (P.crownDepth(_g.x, _g.z) < P.WALL + 1) continue;
        if (Math.hypot(_g.x - target.x, _g.z - target.z) < near * .7 || targetsNow.some(t => t !== target && gapTo(t) < 7) || crowded(_g.x, _g.z)) continue;   // (nor at a partner's feet)
        return [_g.x, _g.z];
      }
      return null;
    }
    let targetsNow = [];
    const called = [];                   // from which ways those the Congregation called are still to come
    function riser(type, target, near = 9, far = 22, toward) {
      const spot = graveNear(target, near, far, toward) || [target.x + rand(-8, 8), target.z - near];
      const e = spawn(type, spot[0], spot[1], 0, nextId++);
      e.yaw = Math.atan2(target.x - spot[0], target.z - spot[1]);
      whoosh(130, 1.4, .1, 0, 1.4, 70);
      return e;
    }
    function flier(type, target) {
      const a = rand(0, Math.PI * 2);
      const e = spawn(type, target.x + Math.sin(a) * rand(28, 42), target.z + Math.cos(a) * rand(28, 42), rand(14, 22), nextId++);
      e.orbit = a;
      return e;
    }
    const pick = list => list[Math.floor(Math.random() * list.length)];

    function direct(dt, targets) {
      if (!targets.length || !loaded) return;
      const wave = waveAt(night), plan = PLAN[wave - 1], cap = caps(wave, players, env.quality() === 'low', level);
      let walking = 0, flying = 0;
      for (const e of enemies.values()) if (!e.dead) { if (e.K.fly) flying++; else walking++; }
      spawnT -= dt; airT -= dt;
      if (level.most) send(dt, targets, wave, cap, walking, flying);
      else if (spawnT <= 0 && walking < cap.ground) { spawnT = cap.every * rand(.7, 1.3); riser(pick(plan.rise), pick(targets)); }
      if (!level.most && airT <= 0 && flying < cap.air) { airT = rand(3, 6.5); flier(pick(plan.fly), pick(targets)); }
      // As the first level's boss it comes alone: nothing else rises any more, and it waits until the last few are down.
      const alone = wave === 3 && level.boss && !level.tricks;
      if (wave === 3 && !boss && !bossDone && !(alone && walking + flying > 2 && night < WAVES[2] + 15)) { boss = riser('colossus', pick(targets), 17, 24); boss.boss = false; heraldBoss(); }
      if (alone) { spawnT = Math.max(spawnT, 1); airT = Math.max(airT, 1); }
      // Those it called come up as soon as there is room for them, before any other.
      if (boss && called.length) { spawnT = Math.max(spawnT, 1); for (; called.length && walking + due.length < cap.ground; walking++) riser(pick(plan.rise), boss.prey || pick(targets), 12, 24, called.shift()); }
    }

    // How they come on a level with a difficulty: in groups of up to tier.group, from as many sides as it has, with a rest after
    // each peak (tide).
    const facingOf = t => Math.atan2(-Math.sin(t.yaw || 0), -Math.cos(t.yaw || 0));
    const riding = t => { const v = paces[targetsNow.indexOf(t)]; return !!v && v.vx * v.vx + v.vz * v.vz > 36; };
    function send(dt, targets, wave, cap, walking, flying) {
      if (boss && boss.state === 'roar') return;   // what it calls comes first (direct)
      for (let i = due.length - 1; i >= 0; i--) if ((due[i].t -= dt) <= 0) climbOut(due.splice(i, 1)[0]);
      const go = tide.step(dt, (walking + flying) / (cap.ground + cap.air)), kinds = cast(wave, level);
      const room = cap.ground - walking - due.length, up = cap.air - flying;
      if (!go) return;
      if (level.tricks >= 1 && (pincerT -= dt) <= 0 && spawnT <= 0 && room >= 3) { const t = pick(targets); if (!riding(t)) { pincer(t, room); return; } }
      if (spawnT <= 0 && room > 0) {
        const n = Math.min(room, 1 + Math.floor(Math.random() * level.group)), t = pick(targets); spawnT = gap(cap.every, n) * rand(.7, 1.3);
        if (n === 1) riser(pick(kinds.rise), t); else for (const way of D.sides(level, n, facingOf(t))) riser(pick(kinds.rise), t, 9, 22, way);
      }
      if (airT <= 0 && up > 0) { airT = cap.every * 4 * rand(.7, 1.3); flier(pick(kinds.fly), pick(targets)); }
    }
    // The pincer (tier 2 on): slow ones climb out before a survivor, and a pair of quick ones behind. The pair is heard under
    // the ground, where it will come up, a moment before.
    const PINCER = 24, HEARD = 1.6;
    function pincer(t, room) {
      const front = facingOf(t), slow = Math.min(room - 2, Math.max(1, level.group - 1));
      pincerT = PINCER / level.tempo * rand(.8, 1.3); spawnT = gap(caps(waveAt(night), players, false, level).every, slow + 2);
      for (let i = 0; i < slow; i++) riser(pick(SLOW), t, 9, 22, front);
      const type = pick(QUICK);
      for (let i = 0; i < 2; i++) {
        const spot = graveNear(t, 12, 20, front + Math.PI + (i ? .5 : -.5)); if (!spot) continue;
        due.push({ t: HEARD + i * .25, type, target: t, x: spot[0], z: spot[1] });
        env.voice(KINDS[type].voice, 'scream', spot[0], .4, spot[1], 1, type); env.debris(spot[0], .1, spot[1]); whoosh(90, HEARD, .16, i * .25, 2, 240);
      }
    }
    function climbOut(d) {
      // (whoever has walked onto that very place meanwhile is not met by one between their feet)
      if (targetsNow.some(t => Math.hypot(t.x - d.x, t.z - d.z) < 7)) { const t = targetsNow.includes(d.target) ? d.target : targetsNow[0]; riser(d.type, t, 12, 20, facingOf(t) + Math.PI); return; }
      const near = targetsNow[0], e = spawn(d.type, d.x, d.z, 0, nextId++); if (near) e.yaw = Math.atan2(near.x - d.x, near.z - d.z);
    }

    // A few each frame, spread in a spiral round the altar (or round the survivors, if they fought far from it).
    function raiseHorde(targets) {
      for (let n = 0; n < 5 && hordeUp < HD.count; n++, hordeUp++) {
        const a = hordeUp * 2.39996, r = 5 + 12 * Math.sqrt((hordeUp + .5) / HD.count) + (hordeAt === CENTRE ? 0 : 16);
        _g.x = hordeAt.x + Math.sin(a) * r; _g.z = hordeAt.z + Math.cos(a) * r; if (hordeAt !== CENTRE) world.resolve(_g, .5);
        const e = spawn(HD.rise[hordeUp % HD.rise.length], _g.x, _g.z, 0, nextId++);
        e.voiceT = rand(2, 60);
        const at = targets[0]; if (at) e.yaw = Math.atan2(at.x - e.pos.x, at.z - e.pos.z);
      }
    }
    // The way out: those outrun go back into the earth (think), and the graves ahead, toward the gate, give up others.
    // Before the gate itself the last of them stand up together.
    function chase(dt, targets) {
      if (!targets.length || settled) return;
      const low = env.quality() === 'low';
      chaseT -= dt;
      if (chaseT <= 0) {
        chaseT = HD.every * rand(.7, 1.3);
        const t = pick(targets); let near = 0;
        for (const e of enemies.values()) if (!e.dead && !e.K.fly && (e.pos.x - t.x) ** 2 + (e.pos.z - t.z) ** 2 < 75 * 75) near++;
        if (near < (low ? Math.min(HORDE.chase.low, HD.near) : HD.near) && enemies.size < 104 && t.z > GATE.z + 40) riser(pick(HD.rise), t, 20, 44, Math.atan2(GATE.x - t.x, GATE.z - t.z));
      }
      if (!stood && targets.some(t => Math.hypot(t.x - GATE.x, t.z - GATE.z) < HORDE.stand.near)) {
        stood = true;
        for (let i = 0, n = low ? Math.min(HORDE.stand.low, HD.stand) : HD.stand; i < n && enemies.size < 110; i++) {
          _g.x = GATE.x + (i % 2 ? 1 : -1) * (2.5 + (i >> 1) * 1.7 + rand(-.5, .5)); _g.z = GATE.z + 24 + (i % 3) * 5 + rand(-1.5, 1.5); world.resolve(_g, .5);
          spawn(HD.rise[i % 4], _g.x, _g.z, 0, nextId++).yaw = 0;
        }
        bell(0, .14); boom(.3, .45);
      }
    }
    // By day, and once it is over: far from the altar one of the dead is about, now and then.
    function wander(dt, targets) {
      if (!loaded || (strayT -= dt) > 0) return;
      strayT = STRAYS.every / level.tempo * rand(.6, 1.5);
      const far = targets.filter(t => Math.hypot(t.x - CENTRE.x, t.z - CENTRE.z) > STRAYS.from && t.z > GATE.z + 60); if (!far.length) return;
      let up = 0; for (const e of enemies.values()) if (!e.dead) up++;
      if (up < STRAYS.most + players) riser(pick(STRAYS.rise), pick(far), 26, 48);
    }

    /* ---------- phases ---------- */
    let announced = 0, ritual = null;
    function activate() {
      if (phase !== 'day' || !loaded) return false;
      phase = 'ritual'; clock = 0; taken = true;
      if (authoritative) for (const e of enemies.values()) die(e, true);
      begin();
      return true;
    }
    function begin() {
      const me = env.local();
      ritual = { x: me.x, z: me.z, riser: null, beats: new Set() };
      env.onKit();
      chime(); boom(.9, .55); whoosh(220, 3.2, .35, .9, .6, 900);
      startCrackle(); startChoir();
      if (life) life.startle(CENTRE.x, CENTRE.z, 200);
    }
    const beat = (name, at, fn) => { if (ritual && clock >= at && !ritual.beats.has(name)) { ritual.beats.add(name); fn(); } };

    function toNight() {
      phase = 'night'; night = 0; spawnT = 1; airT = 9; announced = 0; ritual = null;
      due.length = 0; tide = D.tide(level); pincerT = PINCER * .7;
    }
    const FALLEN = ['THE CONGREGATION FALLS', { tone: 'objective', kicker: 'The gate in the stones is opening · two kilometres north', duration: 5 }];
    function toDawn(targets) {
      phase = 'dawn'; dawn = 0; hordeUp = 0; stood = false; chaseT = 0; due.length = 0;
      const t = targets && targets[0]; hordeAt = t && Math.hypot(t.x - CENTRE.x, t.z - CENTRE.z) > 170 ? { x: t.x, z: t.z } : CENTRE;
      for (const e of enemies.values()) die(e, true);
      stopSound(); boom(0, .5); bell(.8, .14); bell(3.2, .1);
      env.banner(...FALLEN); env.onBoss?.('falls', 'colossus');
    }

    /* ---------- stocking ---------- */
    // The first time a body is made and drawn, the engine builds its skeleton and shaders and the frame stalls: with new
    // kinds arriving each wave, everyone froze about once a minute. So the whole cast is made ahead, one body at a time,
    // drawn for two frames deep under the ground, and kept in the pools.
    // A horde of 100 rises (25 of each ground kind) while the night's dead still lie there (a body returns to its
    // pool 7.5 s after it falls): ten more of each, so none is copied mid-fight.
    // (The zombie's number is for each of its two models: a share of the 35 that chance does not outrun.)
    const STOCK = { zombie: 22, ghoul: 35, crawler: 35, burnt: 35, colossus: 1, wraith: 3, fiend: 3, skull: 3, maw: 2, stonewing: 3 };
    const STOCK_EARLY = { zombie: 6, ghoul: 8, crawler: 8, burnt: 8, colossus: 1, wraith: 3, fiend: 3, skull: 3, maw: 2, stonewing: 3 };
    const stocked = new Map();
    let staged = null;
    function stockUp(me) {
      if (!loaded) return;
      if (staged) {
        if (--staged.frames > 0) return;
        const done = staged.body; staged = null;
        group.remove(done.g); pools.get(done.key).push(done);
        if (done.cr) { done.cr.isFar = true; CR.setFar(done.cr, false); }
      }
      if ((frameN & 3) !== 0) return;
      const goal = phase === 'night' && waveAt(night) >= 2 || phase === 'dawn' ? STOCK : STOCK_EARLY;
      const next = BODIES.find(b => (stocked.get(b.key) || 0) < goal[b.kind]);
      if (!next) return;
      const { kind, model, key } = next;
      stocked.set(key, (stocked.get(key) || 0) + 1);
      if (!pools.has(key)) pools.set(key, []);
      const body = makeBody(kind, model);
      if (!body.ready) return;
      // Only the first instance of each (kind, model) needs an underground draw if prewarm() did not already compile it;
      // copies #2..N share the exact geometry & material and go straight into the pool without rendering 30k tris underground.
      if (!warmedKeys.has(key)) {
        warmedKeys.add(key);
        body.g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.visible = true; } });
        body.g.position.set(me.x, -40, me.z); group.add(body.g);
        staged = { body, frames: 2 };
      } else {
        pools.get(key).push(body);
      }
    }

    // Spatial hash for O(N) ground-creature separation (4 m cells, reused arrays; keys come round again every 8 km).
    const sepGrid = new Map(), sepPool = [], sepKey = (x, z) => ((Math.floor(x * .25) & 2047) << 11) | (Math.floor(z * .25) & 2047);
    let sepGridOn = false;
    function buildSepGrid() {
      for (const arr of sepGrid.values()) { arr.length = 0; sepPool.push(arr); }
      sepGrid.clear();
      sepGridOn = enemies.size > 12;
      if (!sepGridOn) return;
      for (const e of enemies.values()) {
        if (e.dead || e.K.fly) continue;
        const k = sepKey(e.pos.x, e.pos.z);
        let cell = sepGrid.get(k);
        if (!cell) { cell = sepPool.length ? sepPool.pop() : []; sepGrid.set(k, cell); }
        cell.push(e);
      }
    }

    // Who wears the full mesh: the nearest few within reach (the boss first); the rest, and all on phones, the light one.
    // Those few cast shadows on the high tier while there is a sun to cast them. One too far to be made out is not drawn.
    const lodList = [], OUT = 260;
    const nearer = (a, b) => a.lodD - b.lodD;
    function lodPass(me) {
      if (!CR) return;
      const q = env.quality(), reach = HC.farAt(q), max = HC.nearMax(q), shade = q === 'high' && eclipse < .97;
      lodList.length = 0; let casting = 0;
      for (const e of enemies.values()) if (e.body.cr) { e.lodD = Math.hypot(e.pos.x - me.x, e.pos.z - me.z) - (e.K.boss ? 1e3 : 0); e.g.visible = e.lodD < OUT; lodList.push(e); }
      lodList.sort(nearer);
      for (let i = 0; i < lodList.length; i++) {
        const cr = lodList[i].body.cr, full = i < max && lodList[i].lodD < reach; CR.setFar(cr, !full);
        const cast = (wave, tier) => tier.place === 1 || tier.place === D.TIERS.length ? PACE[wave - 1] : PLAN[wave - 1];
        if (cr.casts !== cast) { cr.casts = cast; for (const m of cr.near) m.castShadow = cast && !cr.far.length; for (const m of cr.far) m.castShadow = cast; }
      }
      shadeRate = casting ? 1 : 0;
    }

    /* ---------- per frame ---------- */
    // ctx: { targets (living survivors), authoritative, viewer (camera position), local, moving (a vehicle is near) }
    let rush = 1; // creature pace from the game (a Blood Moon speeds them up)
    function update(dt, ctx) {
      if (!shown || !world) return;
      authoritative = ctx.authoritative !== false;
      players = Math.max(1, ctx.players || 1);
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1; // a Blood Moon's pace (game.js)
      level = ctx.tier || D.PLAIN;
      learn();
      clockAll += dt;
      const me = ctx.viewer;
      watcher = ctx.local || me; targetsNow = ctx.targets;
      stockUp(me);
      if (authoritative) measure(dt, ctx.targets);

      if (phase === 'ritual') {
        clock += dt;
        beat('fire', 1, () => { env.flash(); env.shake(.7); env.banner(...(env.store ? ['THE SUN GOES OUT', { tone: 'danger', kicker: 'Every kill pays', duration: 2.8 }] : ['ARMOUR ON', { tone: 'objective', kicker: 'Health restored · +100 shield', duration: 2.8 }])); });
        beat('toll', 3.2, () => { bell(0, .16); bell(2.4, .13); });
        beat('dark', 7.6, () => { boom(0, .7); env.shake(.5); bell(.6, .16); env.voice('warden', 'howl', me.x, 2, me.z - 6, 1, 'colossus'); });
        beat('banner', 8.3, () => env.banner('THE ECLIPSE', { tone: 'danger', kicker: 'The dead are rising', duration: 3.6 }));
        beat('rise', 9.2, () => {
          if (!authoritative) return;
          const at = { x: ritual.x, z: ritual.z, yaw: 0 };
          // The first of the dead rises inside the ring, the fire behind it, for the camera.
          const dx = CENTRE.x - ritual.x, dz = CENTRE.z - ritual.z, d = Math.hypot(dx, dz), ux = d > .5 ? dx / d : 0, uz = d > .5 ? dz / d : -1;
          const first = spawn('zombie', CENTRE.x + ux * 9.4, CENTRE.z + uz * 9.4, 0, nextId++);
          first.yaw = Math.atan2(-ux, -uz); ritual.riser = first;
          const cap = caps(1, players, env.quality() === 'low', level), few = level.most && level.tricks < 1;
          for (let i = 0, n = few ? 2 : level.most ? Math.min(4, cap.ground - 1) : 4; i < n; i++) riser(i === 3 ? 'ghoul' : 'zombie', at, 8 + i, 16 + i);
          for (let i = 0, n = level.most ? Math.min(2, cap.air) : 2; i < n; i++) flier(i ? 'skull' : 'wraith', at);
        });
        if (clock >= RITUAL) toNight();
      } else if (phase === 'night') {
        night += dt;
        const wave = waveAt(night);
        if (wave !== announced) {
          announced = wave; tide.wake();
          if (wave > 1) { bell(0, .14); env.banner(`WAVE ${wave} OF 3`, { tone: 'danger', kicker: wave === 2 ? 'They are faster now' : 'The ground splits open', duration: 3 }); }
        }
        if (authoritative) { direct(dt, ctx.targets); if (bossDone) toDawn(ctx.targets); }
      } else if (phase === 'dawn') {
        const was = dawn;
        dawn += dt;
        if (authoritative && loaded && dawn >= HORDE.from) raiseHorde(ctx.targets);
        if (was < HORDE.from && dawn >= HORDE.from) { boom(0, .6); env.shake(.7); env.banner('THEY ARE NOT DONE', { tone: 'danger', kicker: HD.said + ' rise behind you', duration: 4 }); env.msg(env.store ? 'A truck from the store outruns them.' : 'A car outruns them.', 5); }
        if (was < HD.charge && dawn >= HD.charge) { bell(0, .18); env.shake(1); env.voice('shrieker', 'scream', hordeAt.x, 2, hordeAt.z, 1, 'colossus'); env.banner('RUN', { tone: 'danger', kicker: 'North, to the gate', duration: 3 }); }
        if (authoritative && dawn >= HD.charge) { if (settled) wander(dt, ctx.targets); else chase(dt, ctx.targets); }
        if (dawn > 4 && !gateOpen) { gateOpen = world.gateOpen = true; whoosh(180, 3, .25, 0, 2, 70); env.msg('RUN', 3); }
      } else if (authoritative) wander(dt, ctx.targets);

      frameN++;
      if (frameN % 6 === 0) lodPass(me);
      if (ctx.moving) shadeRate = 1;
      if (authoritative) buildSepGrid(); else sepGridOn = false;
      for (const e of enemies.values()) {
        if (authoritative) think(e, dt, ctx.targets);
        else if (!e.dead) {
          const k = 1 - Math.exp(-dt * 12), ahead = lead(e.age = (e.age || 0) + dt);
          const gx = e.tx + (e.vx || 0) * ahead, gz = e.tz + (e.vz || 0) * ahead;
          e.pos.x += (gx - e.pos.x) * k; e.pos.z += (gz - e.pos.z) * k; e.pos.y += (e.ty - e.pos.y) * k; e.yaw = angle(e.yaw, e.tyaw, k);
        }
        if (!enemies.has(e.id)) continue;
        // Each survivor's own machine decides whether a blow lands on them.
        if (e.attackN !== e.seenAttack) {
          e.seenAttack = e.attackN;
          const p = ctx.local;
          if (p && !e.dead) {
            const flat = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
            const hit = e.K.fly ? Math.hypot(flat, p.y + 1.35 - e.pos.y) < 2.4 : flat < e.K.r + (e.K.boss ? 3 : 1.7) + (e.K.neck || 0) && p.y < (e.type === 'crawler' ? .7 : 1.8);
            if (hit) env.hurt(e, e.stats.damage);
          }
        }
        // A crowd, and whoever is far off, moves its bones every third frame.
        e.owed = (e.owed || 0) + dt;
        const away = Math.hypot(e.pos.x - me.x, e.pos.z - me.z);
        if (!e.dead && e.state !== 'rise' && (away > 90 || enemies.size > 45 && away > 14) && (frameN + e.id) % 3) continue;
        const step = e.owed; e.owed = 0;
        if (!animate(e, step)) release(e);
      }
      show_frame(dt, me, ctx);
    }

    // How far the sun is gone while the survivors make for the gate: it comes back with every hundred metres.
    const sunward = me => { const k = clamp01((CENTRE.z - me.z) / (CENTRE.z - GATE.z)); return .9 * Math.pow(1 - k, .8); };
    function show_frame(dt, me, ctx) {
      // How far gone the sun is: 0 afternoon, 1 totality.
      const goal = phase === 'day' || settled ? 0 : phase === 'ritual' ? ramp(2.5, 8.2, clock) : phase === 'night' ? 1 : 1 + (sunward(me) - 1) * ramp(1, 9, dawn);
      eclipse += (goal - eclipse) * (1 - Math.exp(-dt * (phase === 'dawn' && dawn > 10 ? .5 : 4)));
      const k = eclipse, r = P.skyRecipe(k), e = env.lights;
      e.hemi.color.setRGB(...r.hemi.sky); e.hemi.groundColor.setRGB(...r.hemi.ground); env.setLight(e.hemi, r.hemi.intensity / (e.hemi.userData.scale || 1));
      e.sun.color.setRGB(...r.sun.color); env.setLight(e.sun, r.sun.intensity / (e.sun.userData.scale || 1));
      scene.fog.color.setRGB(...r.fog.color); scene.fog.density = r.fog.density;
      env.renderer.toneMappingExposure = r.exposure;
      castShadows(me);
      RIM.value.setRGB(.44, .58, .55).multiplyScalar(ramp(.86, 1, k)); FILL.value.setRGB(...r.body); env.lightBodies?.(FILL.value);

      // The kit waits until it is taken; its light and pillar are the way in.
      const off = Math.hypot(me.x - CENTRE.x, me.z - CENTRE.z);
      altar.visible = !taken && off < 1600;
      if (altar.visible) {
        label.visible = off < 8; label.rotation.y = Math.atan2(me.x - CENTRE.x, me.z - CENTRE.z);
        kit.rotation.y += dt * .8; kit.position.y = KIT_Y + Math.sin(clockAll * 1.9) * .08;
        // A thread of light to walk toward from afar, hardly there once one stands before the altar.
        glow.material.opacity = blackSun ? .82 + .12 * Math.sin(clockAll * 2.1) : .2 + .22 * ramp(3, 18, off) + .08 * Math.sin(clockAll * 3.1); if (blackSun) { glow.position.y = kit.position.y + .25; glow.material.rotation = clockAll * .03; }
        beamLevel.value = .1 + 1.1 * ramp(8, 120, off);
      }

      burnRing(me);
      plainStep(dt, me);
      // The game silences everything now and then; the choir and the fire come back while a survivor stands.
      if (phase !== 'day' && phase !== 'dawn' && ctx.local && !choir) { startChoir(); startCrackle(); }
      if (crackle) {
        const d = Math.min(Math.abs(off - 15), pyreAt ? Math.max(0, Math.hypot(pyreAt.x - me.x, pyreAt.z - me.z) - 2) : 99);
        crackle.g.gain.setTargetAtTime(Math.max(.004, .06 - d * .003) * (Math.random() < .12 ? 2.4 : 1), crackle.ac.currentTime, .04);
      }
      if (phase !== 'day' && !settled) {
        ambientT -= dt;
        if (ambientT <= 0) { ambientT = rand(8, 18); const pick = Math.random(); if (pick < .35) env.voice('shrieker', 'howl', me.x + rand(-30, 30), 3, me.z + rand(-30, 30), .7, Math.random() < .5 ? 'maw' : 'zombie'); else if (pick < .6) bell(0, .05); else whoosh(rand(150, 420), 3.5, .07, 0, 5, rand(90, 600)); }
      } else {
        // The plain by day: wind over the grass, and something far away that is not wind.
        ambientT -= dt;
        if (ambientT <= 0) { ambientT = rand(7, 15); whoosh(rand(220, 520), rand(4, 7), .035, 0, 3, rand(160, 380)); if (Math.random() < .16) bell(rand(0, 2), .018); }
      }
      if ((placeT -= dt) <= 0) { placeT = .5; arrive(ctx.local || me); }
    }

    // Where the survivor is: the landmark they stand in, else the land. A landmark says its name the first time.
    let placeT = 0, place = '', placeName = '';
    const seenPlaces = new Set();
    function arrive(at) {
      let found = null; for (const p of P.PLACES) if (p.name && (p.x - at.x) ** 2 + (p.z - at.z) ** 2 < p.r * p.r) { found = p; break; }
      const id = found ? found.id : P.landAt(at.x, at.z); if (id === place) return;
      const first = place === ''; place = id; placeName = found ? found.name : (P.LANDS.get(id) || {}).name || '';
      if (first || !found || seenPlaces.has(id)) { seenPlaces.add(id); return; }
      seenPlaces.add(id);
      if (phase === 'day' || settled) { env.banner(found.name.toUpperCase(), { tone: 'objective', duration: 2.6 }); bell(0, .03); }
    }

    // The ring of fire races outward round the altar and burns through the night; its lamps, and the nearest pyre's.
    let pyreAt = null, pyreT = 0;
    const _near = [];
    function burnRing(me) {
      const since = phase === 'ritual' ? clock - 1 : phase === 'day' || settled ? -1 : 99, grow = ramp(0, 2.6, since), radius = 3.5 + 11.8 * grow;
      const height = ramp(0, .8, since) * (phase === 'dawn' ? 1 - ramp(0, 9, dawn) : 1) * (1 + (1 - grow) * .8), low = env.quality() === 'low';
      if (life) { life.ring.x = CENTRE.x; life.ring.z = CENTRE.z; life.ring.radius = radius; life.ring.height = height; }
      const flick = () => .85 + Math.random() * .3;
      const [a, b, c] = fireLights;
      if (height <= 0) {
        a.color.copy(KIT_GLOW); a.position.set(CENTRE.x, 2.8, CENTRE.z); env.setLight(a, taken ? 0 : .55 + .15 * Math.sin(clockAll * 3.1)); env.setLight(b, 0);
      } else {
        const toMe = Math.atan2(me.x - CENTRE.x, me.z - CENTRE.z);
        a.color.copy(FIRE_GLOW); a.position.set(CENTRE.x + Math.sin(toMe) * radius, 1.7, CENTRE.z + Math.cos(toMe) * radius); env.setLight(a, .85 * height * flick());
        b.position.set(CENTRE.x - Math.sin(toMe) * radius * .7, 1.9, CENTRE.z - Math.cos(toMe) * radius * .7); env.setLight(b, low ? 0 : .8 * height * flick());
      }
      if (life && (pyreT -= 1) <= 0) {
        pyreT = 20; _near.length = 0; life.heaps(me.x, me.z, 60, _near); pyreAt = null; let best = 1e9;
        for (let i = 0; i < _near.length; i += 3) { const d = (_near[i] - me.x) ** 2 + (_near[i + 1] - me.z) ** 2; if (_near[i + 2] > .1 && d < best) { best = d; pyreAt = { x: _near[i], z: _near[i + 1], burning: _near[i + 2] }; } }
      }
      if (pyreAt) c.position.set(pyreAt.x, 2, pyreAt.z);
      env.setLight(c, pyreAt && !low ? 1.2 * pyreAt.burning * flick() : 0);
    }
    // What the plain does that can be heard (life.js).
    function heard(what, x, y, z) {
      const me = watcher, d = me ? Math.hypot(x - me.x, z - me.z) : 40, near = 1 / (1 + d / 18);
      if (what === 'crows') { for (let i = 0; i < 4; i++) whoosh(rand(900, 1500), .16, .06 * near, i * .11 + rand(0, .05), 6, 700); env.voice('crawler', 'snarl', x, y, z, .25 * near, 'skull'); }
      else if (what === 'river') { whoosh(700, 6, .12, 0, 1.2, 1500); whoosh(240, 7, .1, .4, .8, 420); }
      else if (what === 'pyre') whoosh(260, 1.6, .3 * near, 0, .7, 900);
    }

    /* ---------- the cinematic camera ---------- */
    const cine = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), weight: 0, bars: 0 };
    const _eye = new THREE.Vector3(), _look = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _mat = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
    // eye: the survivor's own eye position. Returns null outside the cinematic.
    function camera(eye) {
      if (phase !== 'ritual' || !ritual) return null;
      const c = clock;
      cine.weight = ramp(1.6, 2.8, c) * (1 - ramp(12.9, 13.9, c));
      cine.bars = ramp(.3, 1.2, c) * (1 - ramp(13, 14, c));
      const toAltar = _a.set(CENTRE.x - ritual.x, 0, CENTRE.z - ritual.z); if (toAltar.lengthSq() < .1) toAltar.set(0, 0, -1); toAltar.normalize();
      // 1: rise up behind the survivor over the ring of fire.
      const k1 = ramp(2, 5.2, c);
      _eye.set(CENTRE.x - Math.sin(k1 * .9) * 9, 2.4 + 6.5 * k1, CENTRE.z + 17 + 4 * k1);
      _look.set(CENTRE.x, 1.5, CENTRE.z);
      // 2: look up at the sun while the moon takes it.
      const k2 = ramp(4.6, 6.4, c);
      _b.set(CENTRE.x, 6.5 - 1.5 * ramp(6, 10, c), CENTRE.z + 24); _eye.lerp(_b, k2);
      _a.copy(_eye).addScaledVector(SUN, 60); _a.y -= 5; _look.lerp(_a, k2);
      // 3: down to the first of the dead clawing out.
      if (!ritual.riser) ritual.riser = [...enemies.values()].find(e => !e.K.fly && !e.dead) || null;
      const r = ritual.riser, k3 = r ? ramp(9.8, 10.8, c) : 0;
      if (r) {
        const side = Math.sin(r.yaw), fwd = Math.cos(r.yaw), dist = 3.6 - .9 * ramp(10.5, 13, c);
        _b.set(r.pos.x + side * dist + fwd * .8, .75 + .5 * ramp(10.5, 13, c), r.pos.z + fwd * dist - side * .8);
        if (k3 > .5) { _eye.copy(_b); _look.set(r.pos.x, .9, r.pos.z); }
      }
      cine.position.copy(_eye);
      cine.quaternion.setFromRotationMatrix(_mat.lookAt(_eye, _look, UP));
      return cine;
    }

    /* ---------- the game's questions ---------- */
    // Nearest creature a ray meets within `max`: { e, distance, y, head }.
    function trace(o, d, max) {
      let found = null, distance = max;
      for (const e of enemies.values()) {
        if (e.dead) continue;
        const K = e.K;
        if (K.fly) {
          const ox = o.x - e.pos.x, oy = o.y - e.pos.y, oz = o.z - e.pos.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - K.r * K.r;
          const disc = b * b - c; if (disc < 0) continue;
          const at = -b - Math.sqrt(disc); if (at < 0 || at >= distance) continue;
          distance = at; found = { e, distance: at, y: o.y + d.y * at, head: o.y + d.y * at > e.pos.y + K.r * .35 };
          continue;
        }
        const up = e.state === 'rise' ? clamp01(e.t / K.rise) : 1; if (up < .3) continue;
        // (one on all fours is hit in the face where its face is)
        if (e.type === 'crawler' && CR && e.body) { const at = CR.headAt(e.body.cr, e.body.rig, o, d, distance); if (at >= 0) { distance = at; found = { e, distance: at, y: o.y + d.y * at, head: true }; continue; } }
        const ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue;
        const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - K.r * K.r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        let at = (-b - Math.sqrt(disc)) / (2 * a); if (at < 0) at = (-b + Math.sqrt(disc)) / (2 * a);
        if (at < 0 || at >= distance) continue;
        const y = o.y + d.y * at, top = K.size * up;
        if (y < 0 || y > top) continue;
        distance = at; found = { e, distance: at, y, head: e.type !== 'crawler' ? y > top * .82 : y > top * .55 };
      }
      return found;
    }

    // A walking creature's body is solid: would this step push into one?
    function bodyBlocks(from, to, r) {
      for (const e of enemies.values()) {
        if (e.dead || e.K.fly || e.state === 'rise') continue;
        const min = r + e.K.r * .8, now = Math.hypot(to.x - e.pos.x, to.z - e.pos.z);
        if (now < min && now < Math.hypot(from.x - e.pos.x, from.z - e.pos.z)) return true;
      }
      return false;
    }

    // The marker follows the posed head bone (or the model's height) for the death camera.
    function frameHead(e) {
      const bone = e.body.headBone, head = e.g.userData.head;
      if (!bone || !head) return;
      e.g.updateMatrixWorld(true);
      e.g.worldToLocal(bone.getWorldPosition(head.position));
      head.position.y += .06 * e.K.size / 2;
      e.g.userData.headHeight = head.position.y;
    }

    // A survivor's own hit. Returns true when it killed (solo and host decide; a guest reports and waits).
    function hit(e, damage, dir) {
      if (e.dead || e.state === 'rise' && e.t < 0) return false;   // (nothing reaches the Congregation under the ground)
      e.flinch = Math.min(.22, e.flinch + damage * .05);
      e.hitAt = clockAll;
      // The round's push: along the body pitches it, across it twists it over.
      const push = Math.min(6, 1.6 + damage * 1.3);
      if (dir) {
        const along = dir.x * Math.sin(e.yaw) + dir.z * Math.cos(e.yaw), across = dir.x * Math.cos(e.yaw) - dir.z * Math.sin(e.yaw);
        e.kv += along * push; e.kvr -= across * push * .6; e.lastDir = { x: dir.x, z: dir.z };
      } else e.kv -= push * .7;
      // The body takes the round: a hit reaction (not mid-strike, nor the boss, which only shudders).
      const reel = e.body.actions.hit;
      if (reel && !e.K.boss && e.state !== 'dive' && (e.K.fly || e.state === 'walk')) { e.hitT = reel.getClip().duration / 1.3 * .8; e.hitNew = true; }
      const y = e.K.fly ? e.pos.y : e.K.size * .62;
      env.blood(e.pos.x, y, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      e.hp -= e.K.boss && level.boss ? damage * bossGuard(e) : damage;
      if (e.hp > 0) return false;
      if (e.K.fly && dir) e.vel.set(dir.x * 5, 1.5, dir.z * 5);
      die(e);
      return true;
    }

    // The laser burst: everything within reach on the ground and just over it. Returns the creatures it killed.
    function laser(x, z, range) {
      const killed = [];
      for (const e of enemies.values()) {
        if (e.dead || Math.hypot(e.pos.x - x, e.pos.z - z) > range || e.K.fly && e.pos.y > 4.5) continue;
        if (hit(e, e.K.boss ? 15 : 12, null)) killed.push(e);
      }
      return killed;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [phase, clock, night, dawn, gate, boss down, [[id, kind, x, z, y, yaw, state, attacks, hp]], settled]
    const PHASES = ['day', 'ritual', 'night', 'dawn'];
    function frame() {
      const list = [];
      // Bodies a moment dead are left out: the guest already has them falling.
      for (const e of enemies.values()) if (!e.dead || e.t < 1.2) list.push([e.id, KIND_IDS.indexOf(e.type), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.pos.y * 10),
        Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10)]);
      return [PHASES.indexOf(phase), Math.round(clock * 10), Math.round(night * 10), Math.round(dawn * 10), gateOpen ? 1 : 0, bossDone ? 1 : 0, list.slice(0, 112), settled ? 1 : 0];
    }
    // ts: the host's clock when it sent the frame, in seconds (absent from an older page).
    function apply(data, ts) {
      if (!Array.isArray(data) || !Array.isArray(data[6])) return;
      const next = PHASES[data[0]]; if (!next) return;
      if (next !== phase) {
        const was = phase; phase = next;
        if (was === 'day') { taken = true; begin(); }
        if (next === 'night') { ritual = null; announced = 0; }
        if (next === 'dawn') { dawn = 0; stopSound(); env.banner(...FALLEN); bell(.5, .14); if (was === 'night') env.onBoss?.('falls', 'colossus'); }
      }
      const num = v => Number.isFinite(v) ? v : 0;
      if (phase === 'ritual' && Math.abs(clock - num(data[1]) / 10) > .6) clock = num(data[1]) / 10;
      if (phase === 'night') night = num(data[2]) / 10;
      if (phase === 'dawn') dawn = Math.max(dawn, num(data[3]) / 10);
      gateOpen = !!data[4]; if (world) world.gateOpen = gateOpen; bossDone = !!data[5]; settled = data[7] === 1;
      const seen = new Set();
      // At most eight new bodies a frame: the rest of a crowd that appears at once (the horde) comes on the next ones.
      let fresh = 0;
      for (const v of data[6].slice(0, 112)) {
        if (!Array.isArray(v) || v.length < 9 || v.some(n => !Number.isFinite(n))) continue;
        const type = KIND_IDS[v[1]]; if (!type) continue;
        const [id, , x, z, y, yaw, st, attacks, hp] = v;
        seen.add(id);
        let e = enemies.get(id);
        if (e && e.type !== type) { release(e); e = null; }
        const state = STATES[st] || 'walk';
        if (!e) {
          if (state === 'dead' || fresh >= 8) { seen.delete(id); continue; }
          fresh++;
          e = spawn(type, x / 10, z / 10, y / 10, id); e.yaw = yaw / 100; e.seenAttack = attacks;
          if (state !== 'rise') { e.state = state; e.t = 0; }
          if (type === 'colossus') { boss = e; if (level.boss && state === 'rise') heraldBoss(); }
          else if (state === 'rise' && level.tricks && QUICK.includes(type) && phase === 'night') env.voice(e.kind, 'scream', e.pos.x, .4, e.pos.z, 1, type);   // (the pincer is heard here too)
        }
        reckonFrame(e, x / 10, z / 10, ts);
        e.tx = x / 10; e.tz = z / 10; e.ty = y / 10; e.tyaw = yaw / 100; e.attackN = attacks; e.hp = hp / 10;
        if (state === 'dead') {
          if (!e.dead) { const mine = clockAll - e.hitAt < 1.6; die(e); if (mine) env.onKill(e, false); }
        } else if (state !== e.state && !e.dead) { e.t = e.state === 'under' && state === 'rise' ? -BOSS.rest * level.rests : 0; e.state = state; }
      }
      for (const e of [...enemies.values()]) if (!seen.has(e.id) && !e.dead) release(e);
    }
    function report() {
      if (!dealt.size) return null;
      for (const id of [...dealt.keys()]) if (!enemies.has(id)) dealt.delete(id);
      return [...dealt].slice(-40).map(([id, total]) => [id, Math.round(total * 10)]);
    }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the level over (adopt) only sets where their totals stand:
      // the host before already counted those hits.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, 40)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const e = enemies.get(v[0]), total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0));
        if (first) { done.set(v[0], total); continue; }
        if (extra <= 0) continue;
        done.set(v[0], total);
        if (!e || e.dead) continue;
        e.hp -= e.K.boss && level.boss ? extra * bossGuard(e) : extra; e.flinch = Math.min(.22, e.flinch + extra * .05); e.kv -= Math.min(4, 1 + extra);
        if (e.hp <= 0) die(e);
      }
    }

    // This machine takes the level over from a host who left (co-op): new creatures get ids past the ones it mirrors,
    // and each partner's running hit totals are taken as already counted.
    function adopt() {
      let top = 0; for (const e of enemies.values()) top = Math.max(top, e.id | 0);
      nextId = Math.max(nextId, top + 1); dealt.clear(); applied.clear(); baseline = true; authoritative = true;
    }

    /* ---------- on and off ---------- */
    function clearEnemies() { for (const e of [...enemies.values()]) release(e); boss = null; called.length = 0; }
    function doorsTo(k) { ajar = k; ajarWas = -1; }
    function build(worldSeed) {
      clearEnemies(); stopSound();
      level = env.tier ? env.tier() : D.PLAIN;
      learn(); due.length = 0;
      seed = worldSeed | 0 || 1; world = layout(seed); world.gateOpen = false;
      phase = 'day'; clock = night = dawn = 0; gateOpen = false; settled = false; eclipse = 0; bossDone = false; taken = false; ritual = null; nextId = 1; hordeUp = 0;
      chaseT = 0; stood = false; strayT = 6; hordeAt = CENTRE; paces.length = 0; place = placeName = ''; seenPlaces.clear(); pyreAt = null;
      dealt.clear(); applied.clear(); baseline = false; for (const m of mounds) m.visible = false;
      doorsTo(0);
      stage();
      if (plain) { for (const part of [plain, ground, sky, life]) part.use(world); if (loaded) plain.prepare(START.x, START.z); }
      load();
      return world;
    }
    // The level is left: its shapes, ground, sky and air give their memory back; load() makes them again.
    function free() {
      if (!plain || shown) return;
      if (!loaded) { loading?.then(() => free()); return; }
      for (const part of [life, sky, ground, plain]) part.free();
      plain = ground = sky = life = null; tier = ''; loading = null; loaded = false; loadedCount = 0; ajarWas = -1;
    }
    // Before that, for the level played before this one: only fetches the files.
    const ahead = () => P.ahead(env.quality());
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) { scene.add(group); useLight(true); useShadow(true); }
      else { scene.remove(group); clearEnemies(); stopSound(); useShadow(false); useLight(false); env.lightBodies?.(null); }
    }

    return {
      load, free, ahead, build, update, camera, bodyBlocks, frameHead, trace, hit, laser, frame, apply, report, applyHits, adopt, activate, clearEnemies, prewarm,
      show: () => setShown(true), hide: () => setShown(false), stopSound,
      resolve: (p, r) => world && world.resolve(p, r),
      blocks: (x, y, z) => !!world && world.blocks(x, y, z),
      // The game sets the sky and moonlight for every floor it enters; this takes them back.
      keepSky() { if (shown) { useLight(true); shadeX = 1e9; } },     // (and the game has put its own moon where the sun stood: the light takes its place again)
      // slack: how much further a partner may seem to be (their position reaches the host a little late).
      canTake(p, slack = 0) { return phase === 'day' && Math.hypot(p.x - CENTRE.x, p.z - CENTRE.z) < 4.4 + slack; },
      // Through the gate: past its doors, between its walls.
      escaped(p) { return gateOpen && Math.abs(p.x - GATE.x) < GATE_HALF + .5 && p.z < GATE.z - 5 && p.z > GATE.z - 30; },
      // An open world, as the game knows one (game.js openLevel): its realm; cars and helicopters run here; its marks on the map.
      open: P, drives: true,
      mapMarks({ mark, dot, inside, wide }) {
        for (const e of enemies.values()) if (!e.dead && inside(e.pos.x, e.pos.z)) dot(e.pos.x, e.pos.z, e.type === 'colossus' ? 5 : wide ? 1.3 : 2.2, e.K.fly ? '#ff9a3a' : '#ff3a2a');
        if (phase === 'day') mark(CENTRE.x, CENTRE.z, '#ffd36a', 5); else if (phase === 'dawn') mark(GATE.x, GATE.z, '#96eac5', 5);
      },
      get loaded() { return loaded; },
      get phase() { return phase; },
      // How far the light has gone (0 afternoon .. 1 totality): the art direction's look follows it (looks.js).
      get darkness() { return sky ? sky.gone(eclipse) : eclipse; },
      get cinematic() { return phase === 'ritual'; },
      get gateOpen() { return gateOpen; },
      // The plain, for the game's other systems: the world's numbers, and who hears a shot or feels a wheel.
      get world() { return world; }, get plain() { return plain; }, get life() { return life; }, get ground() { return ground; }, get sky() { return sky; },
      startle(x, z, r) { if (life && shown) life.startle(x, z, r); },
      // Everything round a place made beforehand (a respawn, a partner's side): resolves when arriving there costs nothing.
      prepare: (x, z) => plain && loaded ? plain.prepare(x, z) : Promise.resolve(),
      enemies: () => enemies.values(),
      status(p) {
        let alive = 0, nearest = 99;
        for (const e of enemies.values()) if (!e.dead) { alive++; nearest = Math.min(nearest, Math.hypot(e.pos.x - p.x, e.pos.z - p.z)); }
        return { phase, loaded, models: loadedCount, wave: waveAt(night), left: Math.max(0, Math.ceil((WAVES[waveAt(night)] || WAVES[2]) - night)), alive, nearest, gateOpen, settled, place: placeName,
          toKit: Math.hypot(p.x - CENTRE.x, p.z - CENTRE.z), toGate: Math.hypot(p.x - GATE.x, p.z - GATE.z),
          horde: phase === 'dawn' && !settled ? Math.max(0, Math.ceil(HD.charge - dawn)) : 0,
          boss: boss && !boss.dead ? { hp: Math.max(0, boss.hp), max: boss.maxHp } : null };
      },
      // A survivor coming back to a level already survived: the Congregation is down, the horde has gone through, the sun is
      // up and the gate stands open. Only strays are about.
      settle() {
        clearEnemies(); stopSound();
        phase = 'dawn'; taken = true; bossDone = true; settled = true; gateOpen = true; if (world) world.gateOpen = true; eclipse = 0; ritual = null;
        hordeUp = HD.count; dawn = HD.charge + 60; night = 0; clock = 0; stood = true;
        doorsTo(1);
      },
      // The stair-head just behind the start, down to B1: within reach of a survivor who walks back to it.
      // Not while the ritual or the night is on: the dead do not let anyone leave that way once it has begun.
      atBack(p, slack = 0) { return (phase === 'day' || gateOpen) && Math.hypot(p.x - BACK.x, p.z - BACK.z) < 2.2 + slack; },
      // QA only: jump the clock.
      skip(seconds) { if (phase === 'ritual') clock += seconds; else if (phase === 'night') night += seconds; else if (phase === 'dawn') dawn += seconds; },
      debug: { riser: (type, target, a, b) => riser(type, target, a, b), flier: (type, target) => flier(type, target), get eclipse() { return eclipse; }, get shadeRate() { return shadeRate; } }
    };
  }

  return { SIZE, CENTRE, START, GATE, GATE_HALF, BACK, RITUAL, WAVES, ARMOR, HORDE, horde, STRAYS, LOST, KINDS, KIND_IDS, STATES, BOSS, bossMind, modelFor, layout, absorb, waveAt, caps, hash, create };
});
