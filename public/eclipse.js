// The Hollow: level 2, B2 · The Eclipse. A kilometre of open graveyard under a bright sky. At its centre a glowing kit waits;
// taking it rings the survivor with fire, the sun is eaten, and the dead climb out of their graves while things dive
// from the air. Three waves, then the Colossus; when it falls the north gate opens.
// The top half is pure rules (layout, collision, waves, armour) and runs in node for tests/eclipse.test.js; create()
// builds the world, the creatures and the show on the game's own scene.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowEclipse = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SIZE = 1000;
  const CENTRE = Object.freeze({ x: 500, z: 500 });
  const START = Object.freeze({ x: 500, z: 628, yaw: 0 });
  const GATE = Object.freeze({ x: 500, z: 428 });
  // The way back to B1: a stair-head a few steps behind where a survivor first stands.
  const BACK = Object.freeze({ x: 500, z: 632.5 });
  const EDGE = 30;                       // metres of bare grass a survivor may walk past the last grave
  const GRAVE = Object.freeze({ dx: 3.6, dz: 5 });
  const TREE = 17, FENCE = 2.9, LANE = 45;
  // Room to drive: the avenue (half width) and the cross lanes (half width) are kept clear for the cars, the cross
  // lanes' fences stand just off their edge, and graves, trees and fence runs are thinned out across the field.
  const AVENUE = 6, LANE_HALF = 4, FENCE_OFF = LANE_HALF + .4;
  const DENSITY = Object.freeze({ graves: .72, trees: .2, fences: .16 });
  const RITUAL = 14;                     // seconds of the cinematic
  const WAVES = Object.freeze([0, 60, 135]); // night seconds at which waves 1, 2 and 3 begin
  const ARMOR = 100;

  // Co-op guests: dead reckoning between the host's frames (ten a second, and now and then held up on a slow link).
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

  // name, model file, node, weight, collision radius, height, may lean
  const GRAVES = Object.freeze([
    // No crosses: tomb1, tomb5–7, headB, crossA and the Celtic cross are left out.
    ...[2, 3, 4].map(i => ['tomb' + i, 'tombs', 'tomb' + i, 9, .5, 1.4, true]),
    ['headA', 'stones2', 'headA', 6, .35, 1.05, true],
    ['sarcophagus', 'stones2', 'sarcophagus', 3, 1, .8, false],
    ['slabA', 'stones', 'slabA', 4, .45, 1.1, true], ['slabB', 'stones', 'slabB', 4, .42, 1.15, true],
    ['marble', 'headstone', 'marble', 3, .45, 1.9, false],
    ['mourner', 'laurenz', 'mourner', 1.2, .6, 2.1, false],
    ['gargoyle', 'gargoyle', 'gargoyle', .8, .55, 1.7, false]
  ].map(Object.freeze));
  const WEIGHT = GRAVES.reduce((s, g) => s + g[3], 0);

  function hash(a, b, salt, seed) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt | 0, 1274126177) ^ Math.imul(seed | 0, 1103515245);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // The fixed buildings and statues: { model, node, x, z, yaw, scale, r (collision), h }.
  function landmarks(seed) {
    const list = [];
    const add = (model, node, x, z, yaw, r, h, scale = 1) => list.push({ model, node, x, z, yaw, scale, r: r * scale, h: h * scale });
    const face = (x, z) => Math.atan2(CENTRE.x - x, CENTRE.z - z);
    add('ruin', 'chantry', 541, 477, face(541, 477) + Math.PI / 2, 5.6, 19);
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) / 8 * Math.PI * 2, x = CENTRE.x + Math.sin(a) * 37, z = CENTRE.z + Math.cos(a) * 37;
      add('crypt', 'crypt', x, z, face(x, z), 2.5, 5.4);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i + .5) / 6 * Math.PI * 2, x = CENTRE.x + Math.sin(a) * 9.5, z = CENTRE.z + Math.cos(a) * 9.5;
      add(i % 2 ? 'angels' : 'angel', i % 2 ? 'mourningAngel' : 'angel', x, z, face(x, z), .9, i % 2 ? 3.4 : 4.2);
    }
    for (const [x, z, s] of [[372, 338, 1.5], [668, 296, 1.9], [286, 566, 1.3], [724, 612, 1.4], [455, 207, 2.2]])
      add('ruin', 'chantry', x, z, hash(x, z, 3, seed) * 6.28, 5.6, 19, s);
    // Crypts and angels scattered over the whole kilometre.
    for (let ix = 0; ix < 12; ix++) for (let iz = 0; iz < 12; iz++) {
      const x = (ix + .2 + hash(ix, iz, 11, seed) * .6) * SIZE / 12, z = (iz + .2 + hash(ix, iz, 12, seed) * .6) * SIZE / 12;
      if (Math.hypot(x - CENTRE.x, z - CENTRE.z) < 75 || onRoad(x, z, 4) || list.some(l => Math.hypot(l.x - x, l.z - z) < 12)) continue;
      const roll = hash(ix, iz, 13, seed), yaw = (hash(ix, iz, 14, seed) - .5) * .8;
      if (roll < .4) add('crypt', 'crypt', x, z, yaw, 2.5, 5.4);
      else if (roll < .7) add('angel', 'angel', x, z, yaw, .9, 4.2);
      else if (roll < .8) add('angels', 'mourningAngel', x, z, yaw, .9, 3.4);
    }
    add('gate', 'frame', GATE.x, GATE.z, 0, 0, 5.4);
    return list;
  }

  // The avenue and the cross lanes, widened by `margin` metres either side.
  function onRoad(x, z, margin = 0) {
    return Math.abs(x - CENTRE.x) < AVENUE + margin || Math.abs(((z - CENTRE.z) % LANE + LANE * 1.5) % LANE - LANE / 2) < LANE_HALF + margin;
  }
  // Ground kept clear of graves and trees: the altar, the two avenues, the cross lanes, the start and the gate.
  function clearing(x, z) {
    if (Math.hypot(x - CENTRE.x, z - CENTRE.z) < 19) return true;
    if (onRoad(x, z)) return true;
    if (Math.hypot(x - START.x, z - START.z) < 6) return true;
    return Math.abs(x - GATE.x) < 10 && Math.abs(z - GATE.z) < 6;
  }

  function create_layout(seed) {
    const marks = landmarks(seed);
    const blocked = (x, z, margin) => marks.some(l => Math.abs(l.x - x) < l.r + margin && Math.abs(l.z - z) < l.r + margin);
    const graveCache = new Map(), treeCache = new Map();

    function grave(ix, iz) {
      const key = ix * 100003 + iz;
      let g = graveCache.get(key);
      if (g !== undefined) return g;
      g = null;
      let x = (ix + .5) * GRAVE.dx, z = (iz + .5) * GRAVE.dz;
      if (x > 0 && x < SIZE && z > 0 && z < SIZE && hash(ix, iz, 1, seed) < DENSITY.graves) {
        x += (hash(ix, iz, 3, seed) - .5) * .8; z += (hash(ix, iz, 4, seed) - .5) * 1.1;
        if (!clearing(x, z) && !blocked(x, z, 1.4)) {
          let pick = hash(ix, iz, 2, seed) * WEIGHT, v = 0;
          while (v < GRAVES.length - 1 && pick > GRAVES[v][3]) pick -= GRAVES[v++][3];
          const scale = .86 + hash(ix, iz, 7, seed) * .3, lean = GRAVES[v][6];
          g = { v, x, z, yaw: (hash(ix, iz, 5, seed) - .5) * .34, tiltX: lean ? (hash(ix, iz, 6, seed) - .5) * .24 : 0,
            tiltZ: lean ? (hash(ix, iz, 8, seed) - .5) * .18 : 0, scale, r: GRAVES[v][4] * scale, h: GRAVES[v][5] * scale };
        }
      }
      if (graveCache.size > 20000) graveCache.clear();
      graveCache.set(key, g);
      return g;
    }

    function tree(ix, iz) {
      const key = ix * 100003 + iz;
      let t = treeCache.get(key);
      if (t !== undefined) return t;
      t = null;
      const x = (ix + .15 + hash(ix, iz, 21, seed) * .7) * TREE, z = (iz + .15 + hash(ix, iz, 22, seed) * .7) * TREE;
      if (x > 0 && x < SIZE && z > 0 && z < SIZE && hash(ix, iz, 23, seed) < DENSITY.trees && !clearing(x, z) && !blocked(x, z, 2.5))
        t = { x, z, kind: hash(ix, iz, 24, seed) < .45 ? 'tree' : 'snag', yaw: hash(ix, iz, 25, seed) * 6.28, scale: .75 + hash(ix, iz, 26, seed) * .6 };
      treeCache.set(key, t);
      return t;
    }

    // Broken iron fences: short runs along the cross lanes, and the long wings either side of the gate.
    // Segment i of line k spans x in [i, i + 1) * FENCE at z; returns 0 none, 1 whole, 2 or 3 broken.
    const laneZ = k => CENTRE.z + k * LANE + FENCE_OFF;
    function fence(i, k) {
      const x = (i + .5) * FENCE, z = laneZ(k);
      if (x < 0 || x > SIZE || z < 0 || z > SIZE || Math.abs(x - CENTRE.x) < AVENUE + 2.6 || Math.hypot(x - CENTRE.x, z - CENTRE.z) < 22) return 0;
      if (hash(i >> 3, k, 31, seed) > DENSITY.fences) return 0;
      const roll = hash(i, k, 32, seed);
      return roll < .62 ? 1 : roll < .72 ? 2 : roll < .82 ? 3 : 0;
    }
    const wings = [];
    for (const side of [-1, 1]) for (let i = 0; i < 12; i++) {
      const x = GATE.x + side * (7 + FENCE * (i + .5));
      wings.push({ x, z: GATE.z, kind: hash(i, side, 33, seed) < .8 ? 1 : 2 });
    }

    function circle(p, r, x, z, cr) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), limit = cr + r;
      if (d < limit && d > 1e-6) { p.x = x + dx / d * limit; p.z = z + dz / d * limit; }
    }
    function bar(p, r, x, z, half) { // an east-west rail: half length, 0.18 m thick
      if (Math.abs(p.z - z) < r + .09 && Math.abs(p.x - x) < half + r * .5) p.z = z + (p.z < z ? -1 : 1) * (r + .09);
    }

    function resolve(p, r) {
      circle(p, r, CENTRE.x, CENTRE.z, 1.25);   // the altar
      const gx = Math.floor(p.x / GRAVE.dx), gz = Math.floor(p.z / GRAVE.dz);
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
        const g = grave(ix, iz); if (g) circle(p, r, g.x, g.z, g.r * .72);
      }
      const tx = Math.floor(p.x / TREE), tz = Math.floor(p.z / TREE);
      for (let ix = tx - 1; ix <= tx + 1; ix++) for (let iz = tz - 1; iz <= tz + 1; iz++) {
        const t = tree(ix, iz); if (t) circle(p, r, t.x, t.z, .45 * t.scale);
      }
      const k = Math.round((p.z - CENTRE.z - FENCE_OFF) / LANE), i = Math.floor(p.x / FENCE);
      for (let n = i - 1; n <= i + 1; n++) if (fence(n, k)) bar(p, r, (n + .5) * FENCE, laneZ(k), FENCE / 2);
      if (Math.abs(p.z - GATE.z) < 3) {
        for (const w of wings) bar(p, r, w.x, w.z, FENCE / 2);
        for (const side of [-1, 1]) { circle(p, r, GATE.x + side * 2.75, GATE.z, .62); bar(p, r, GATE.x + side * 5.2, GATE.z, 1.85); }
      }
      for (const l of marks) if (l.r && Math.abs(p.x - l.x) < l.r + 2 && Math.abs(p.z - l.z) < l.r + 2) circle(p, r, l.x, l.z, l.r);
      p.x = Math.max(-EDGE, Math.min(SIZE + EDGE, p.x));
      p.z = Math.max(-EDGE, Math.min(SIZE + EDGE, p.z));
      return p;
    }

    // Does a bullet or a glance stop at this point?
    function blocks(x, y, z) {
      if (y < 0) return true;
      if (y < 3) {
        const g = grave(Math.floor(x / GRAVE.dx), Math.floor(z / GRAVE.dz));
        if (g && y < g.h && Math.abs(x - g.x) < g.r * .8 && Math.abs(z - g.z) < g.r * .45) return true;
      }
      if (y < 5) {
        const t = tree(Math.floor(x / TREE), Math.floor(z / TREE));
        if (t && (x - t.x) ** 2 + (z - t.z) ** 2 < (.28 * t.scale) ** 2) return true;
      }
      for (const l of marks) if (l.r && y < l.h && Math.abs(x - l.x) < l.r && Math.abs(z - l.z) < l.r && (x - l.x) ** 2 + (z - l.z) ** 2 < (l.r * .85) ** 2) return true;
      return false;
    }

    return { seed, marks, grave, tree, fence, laneZ, wings, resolve, blocks };
  }

  // Armour takes a blow first. Once gone it stays gone. Returns [armour left, damage that reaches health, broke now].
  function absorb(armor, damage) {
    if (!(armor > 0)) return [0, damage, false];
    const taken = Math.min(armor, damage), left = armor - taken;
    return [left <= 0 ? 0 : left, damage - taken, left <= 0];
  }

  // When the Colossus falls the sun comes back and the horde climbs out round the altar. It stands there until CHARGE
  // seconds into the dawn (30 s once the last of it is up), then runs at the survivors.
  const HORDE = Object.freeze({ count: 100, from: 1.5, charge: 36, speed: 4.4, rise: ['zombie', 'ghoul', 'crawler', 'burnt'] });

  function waveAt(night) { return night >= WAVES[2] ? 3 : night >= WAVES[1] ? 2 : 1; }
  // Per wave: seconds between risers, ground and air caps (one survivor), and what rises.
  const PLAN = Object.freeze([
    Object.freeze({ every: 2.4, ground: 9, air: 2, rise: ['zombie', 'zombie', 'zombie', 'crawler'], fly: ['wraith', 'skull'] }),
    Object.freeze({ every: 1.7, ground: 14, air: 4, rise: ['zombie', 'ghoul', 'ghoul', 'crawler', 'burnt'], fly: ['wraith', 'fiend', 'skull', 'stonewing'] }),
    Object.freeze({ every: 1.9, ground: 13, air: 5, rise: ['zombie', 'ghoul', 'burnt', 'burnt', 'crawler'], fly: ['wraith', 'fiend', 'skull', 'maw', 'stonewing'] })
  ]);
  function caps(wave, players, low) {
    const plan = PLAN[wave - 1], crowd = 1 + .3 * Math.max(0, players - 1), scale = crowd * (low ? .65 : 1);
    return { every: plan.every / crowd, ground: Math.min(24, Math.round(plan.ground * scale)), air: Math.min(8, Math.round(plan.air * scale)) };
  }

  // The creatures (creatures.js, models/creatures): size: metres tall in the world; model: the creature it is drawn as.
  // models: the several it is drawn as, picked by its id (the same one for every player).
  // voice: the existing creature voice it borrows. Kinds are sent by index between co-op players, so only append.
  const KINDS = Object.freeze({
    zombie: { name: 'The Hollowed', model: 'burial', models: Object.freeze(['burial', 'ribcage']), size: 1.85, r: .4, hp: 4.5, speed: 1.4, dmg: 15, voice: 'stalker', rise: 3.4 },
    ghoul: { name: 'The Sow', model: 'sow', size: 2.3, r: .5, hp: 7, speed: 2.5, dmg: 22, voice: 'warden', rise: 2.8 },
    crawler: { name: 'Hell hound', model: 'hound', size: 1.9, r: .65, hp: 3.5, speed: 2.2, dmg: 12, voice: 'crawler', rise: 2.2, climb: 'scream' },
    burnt: { name: 'The Grinner', model: 'grinner', size: 2, r: .4, hp: 4, speed: 5.1, dmg: 20, voice: 'shrieker', rise: 1.6 },
    colossus: { name: 'The Colossus', model: 'beast', size: 8.5, r: 1.6, hp: 100, speed: 2.4, dmg: 45, voice: 'warden', rise: 6, boss: true },
    wraith: { name: 'Pale wraith', model: 'pale', size: 2.5, r: .75, hp: 3.5, speed: 10, dmg: 16, voice: 'shrieker', fly: true, pose: 'idle2' },
    fiend: { name: 'Carrion wasp', model: 'flier', size: 1.9, r: .95, hp: 4, speed: 11, dmg: 15, voice: 'stalker', fly: true },
    skull: { name: 'Wasp drone', model: 'flier', size: .9, r: .6, hp: 1.6, speed: 13, dmg: 8, voice: 'crawler', fly: true },
    maw: { name: 'Carrion queen', model: 'flier', size: 2.8, r: 1.3, hp: 10, speed: 9, dmg: 26, voice: 'warden', fly: true },
    stonewing: { name: 'Ash wasp', model: 'flier', size: 1.7, r: .7, hp: 6, speed: 8, dmg: 18, voice: 'stalker', fly: true }
  });
  const KIND_IDS = Object.freeze(Object.keys(KINDS));
  const modelsOf = kind => KINDS[kind].models || [KINDS[kind].model];
  // The one a creature wears: from its id and the level's seed, so every player sees the same.
  const modelFor = (kind, id, seed) => { const all = modelsOf(kind); return all[Math.floor(hash(id, 13, 59, seed) * all.length)]; };
  // Every body there is, by kind and model: each has its own pool.
  const poolKey = (kind, model) => kind + '/' + model;
  const BODIES = Object.freeze(KIND_IDS.flatMap(kind => modelsOf(kind).map(model => Object.freeze({ kind, model, key: poolKey(kind, model) }))));

  const STATES = Object.freeze(['rise', 'walk', 'attack', 'dead', 'circle', 'warn', 'dive', 'retreat']);

  /* ================================================================ the world and the show */
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  // Each model under its own content stamp (prepaint.js), else this script's.
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;

  function create(env) {
    const THREE = env.THREE, TSL = env.TSL, scene = env.scene;
    const { uv, time, mx_noise_float, positionWorld, positionLocal, vec2, vec3, float, mix, smoothstep, uniform, texture,
      abs, sin, cos, sign, dot, atan, length, exp, clamp, max, pow, cross, normalize, normalView, positionViewDirection } = TSL;
    const lin = env.lin, untone = env.untone;
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const ramp = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
    const rand = (a, b) => a + Math.random() * (b - a);
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };

    const group = new THREE.Group(); group.name = 'eclipse';
    // Where the sun stands: low in the north, 13.14 degrees up, as in the photographed sky (public/textures/sky/dusk).
    const SUN_UP = 13.14 * Math.PI / 180;
    const SUN = new THREE.Vector3(0, Math.sin(SUN_UP), -Math.cos(SUN_UP)).normalize();
    // The landscape kit (landscape.mjs): photo-scanned ground, the photographed sky, image lighting, sun shadow, grass.
    const land = env.landscape || (typeof self !== 'undefined' && self.HollowLandscape && self.HollowLandscape.kit) || null;

    let layout = null, seed = 1, shown = false, authoritative = true;
    let phase = 'day', clock = 0, night = 0, dawn = 0, gateOpen = false, eclipse = 0, boss = null, bossDone = false;
    let hordeUp = 0, frameN = 0, spawnT = 0, airT = 8, nextId = 1, players = 1, ambientT = 3, dirty = true, clockAll = 0, taken = false;
    const enemies = new Map(), pools = new Map();
    const dealt = new Map();             // guest: total damage this player has done to each creature id
    const applied = new Map();           // host: totals already applied, per peer
    let baseline = false;                // host by handoff: a partner's first report sets their totals (adopt)

    /* ---------- sky: one dome that goes from a bright afternoon to a black sun in a red sky ---------- */
    const U = { k: uniform(0), moon: uniform(new THREE.Vector2(-.3, .04)), glow: uniform(0) };
    const C = hex => { const c = untone(hex); return vec3(c.r, c.g, c.b); };
    // 1 below `lo`, 0 above `hi` (smoothstep with its edges reversed is undefined on some GPUs).
    const fall = (lo, hi, x) => float(1).sub(smoothstep(lo, hi, x));
    const skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    // The day sky's grade (photo): how much colour stays, how bright it is. The fog colour is read live, so the horizon
    // melts into whatever the weather and the Blood Moon make of the fog.
    const SKY = { sat: uniform(.72), dim: uniform(.9), haze: uniform(.82), warm: uniform(new THREE.Vector3(1, 1, 1)), curve: uniform(1), halo: uniform(.1) };
    // Phones draw without the post pipeline (postfx.mjs: low renders directly), so without its film grade: there the
    // sky and the fog take a little of its warmth and contrast themselves (show_frame sets these per tier).
    const LOW_WARM = new THREE.Vector3(1.06, 1, .86), NO_WARM = new THREE.Vector3(1, 1, 1);
    const fogColor = TSL.reference('color', 'color', scene.fog);
    // The painted afternoon: drawn until the photograph has arrived (or when there is no kit).
    function paintedDay(d, h) {
      const day = mix(C(0xd9cfae), C(0x3d76bd), pow(h, .45));
      const cloud = mx_noise_float(d.mul(vec3(3.2, 9, 3.2)).add(vec3(time.mul(.012), 0, 0))).add(mx_noise_float(d.mul(vec3(8, 20, 8))).mul(.5));
      return mix(day, C(0xf2eee2), smoothstep(.2, .75, cloud).mul(smoothstep(.02, .3, h)).mul(.65));
    }
    // The photographed afternoon, drained and dimmed a little toward something ominous, its zenith heavier.
    function photoDay(d, h, entry) {
      const photo = land.skyNode(entry, d, SUN), grey = dot(photo, vec3(.2126, .7152, .0722));
      const graded = mix(vec3(grey, grey, grey), photo, SKY.sat).mul(SKY.dim).mul(mix(float(1), float(.78), smoothstep(.25, 1, h)));
      return land.untoneNode(pow(graded.max(0), SKY.curve).mul(SKY.warm));
    }
    function skyColour(day, photo) {
      const d = positionLocal.normalize(), h = d.y.max(0), sun = vec3(SUN.x, SUN.y, SUN.z);
      const dayCloud = day(d, h);
      // Eclipse sky: blood at the horizon, near black overhead, cloud torn into a wheel round the sun.
      const side = normalize(cross(vec3(0, 1, 0), sun)), up = normalize(cross(sun, side));
      const px = dot(d, side), py = dot(d, up), front = smoothstep(-.2, .5, dot(d, sun));
      const rad = length(vec2(px, py)), ang = atan(py, px);
      const swirl = mx_noise_float(vec3(sin(ang.add(rad.mul(7)).sub(time.mul(.05))).mul(2.2), TSL.cos(ang.add(rad.mul(7)).sub(time.mul(.05))).mul(2.2), rad.mul(6).sub(time.mul(.09))));
      const roil = mx_noise_float(d.mul(4.5).add(vec3(0, time.mul(.03), time.mul(.02)))).add(mx_noise_float(d.mul(11).sub(vec3(time.mul(.05), 0, 0))).mul(.45));
      let red = mix(C(0x8e1408), C(0x170103), smoothstep(0, .55, h));
      red = mix(red, C(0x030000), smoothstep(-.05, .55, roil).mul(.75));
      red = red.add(C(0xa82210).mul(smoothstep(.05, .6, swirl).mul(exp(rad.mul(-2.6))).mul(front)));
      const base = mix(dayCloud, red, U.k);
      // The sun and the moon sliding over it. R: the sun's angular radius.
      const R = .085;
      const disc = fall(R * .96, R * 1.04, rad).mul(front);
      const moonD = length(vec2(px, py).sub(U.moon.mul(R)));
      const moon = fall(R * .98, R * 1.06, moonD).mul(front);
      const halo = exp(rad.sub(R).max(0).mul(-26)).mul(front);
      // The photo has its own glow round the sun: only the disc is added to it (and a little glow where no bloom does it).
      const sunLight = C(0xfff2c8).mul(disc.mul(2.4).add(halo.mul(photo ? SKY.halo : .45))).mul(float(1).sub(U.k.mul(.85)));
      // Corona: a ragged burning ring, streaming further downward like something bleeding.
      const rays = mx_noise_float(vec3(sin(ang).mul(7), TSL.cos(ang).mul(7), time.mul(.22))).mul(.5).add(.5);
      const out = rad.sub(R).max(0);
      const ring = exp(out.mul(-62)).mul(1.7).add(exp(out.mul(-13)).mul(rays.mul(rays)).mul(1.3)).mul(smoothstep(R * .98, R * 1.01, rad));
      const drip = mx_noise_float(vec3(px.mul(95), py.mul(5).add(time.mul(.25)), 3)).sub(.2).max(0).mul(fall(-R * 2.4, -R * .6, py)
        .mul(smoothstep(-R * 5.2, -R * 1.6, py))).mul(fall(R * .5, R * 1.5, abs(px))).mul(2.6);
      const corona = mix(C(0xff2a10), C(0xffe3c0), exp(out.mul(-90))).mul(ring.add(drip)).mul(front).mul(U.glow);
      let color = base.add(sunLight.mul(float(1).sub(moon))).add(corona.mul(float(1).sub(moon.mul(fall(R * .95, R, rad)))));
      color = mix(color, vec3(0, 0, 0), moon.mul(smoothstep(.05, .5, U.k)));
      return color;
    }
    // The horizon: haze from the fog, and beyond the last graves a far wood and low hills, the fog's own colour darkened,
    // black against the red at night. Elevations in radians; the band is periodic in the azimuth, so it has no seam.
    // The wood's outline round the whole horizon, baked once: low hills, then tree crowns, ragged and uneven.
    const WOOD = (() => {
      const W = 2048, data = new Uint8Array(W * 4), n = (x, p, salt) => {
        const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f), a = hash(((i % p) + p) % p, 0, salt, 7), b = hash((((i + 1) % p) + p) % p, 0, salt, 7);
        return a + (b - a) * t;
      };
      for (let i = 0; i < W; i++) {
        const u = i / W, hills = n(u * 6, 6, 81) * .012 + n(u * 17, 17, 82) * .006;
        const crowns = Math.abs(n(u * 160, 160, 83) - .5) * .012 + Math.abs(n(u * 640, 640, 84) - .5) * .006;
        const gap = n(u * 40, 40, 85) < .22 ? .3 : 1;   // here and there the wood thins to low scrub
        data[i * 4] = Math.round(255 * Math.min(1, (.002 + hills + crowns * gap) / .04));
      }
      const t = new THREE.DataTexture(data, W, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      return t;
    })();
    function horizon(color, d) {
      const e = TSL.asin(clamp(d.y, -1, 1)), u = TSL.fract(atan(d.z, d.x).div(Math.PI * 2).add(.5));
      const top = texture(WOOD, vec2(u, .5)).level(0).r.mul(.04);
      // (below 1.7 degrees under the horizon the band gives way to fogged ground: seen from a helicopter, say)
      const wood = float(1).sub(smoothstep(top.sub(.0012), top, e)).mul(smoothstep(-.03, -.006, e));
      const hazed = mix(color, fogColor, exp(e.max(0).mul(-26)).mul(SKY.haze));
      return mix(hazed, mix(fogColor.mul(.5), fogColor, .45), wood);
    }
    skyMat.colorNode = horizon(skyColour(paintedDay), positionLocal.normalize());
    // Called once the photograph is in: the same sky, the afternoon from the photo.
    function photoSky(entry) {
      skyMat.colorNode = horizon(skyColour((d, h) => photoDay(d, h, entry), true), positionLocal.normalize());
      skyMat.needsUpdate = true;
    }

    /* ---------- ground, grass, mist ---------- */
    function groundTexture() {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const x = c.getContext('2d');
      x.fillStyle = '#3d4a22'; x.fillRect(0, 0, 512, 512);
      const blot = (px, py, r, col) => { for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
        const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
        g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2); } };
      for (let i = 0; i < 90; i++) blot(Math.random() * 512, Math.random() * 512, rand(20, 70), Math.random() < .5 ? 'rgba(74,55,32,.75)' : 'rgba(96,104,44,.5)');
      for (let i = 0; i < 9000; i++) {
        const px = Math.random() * 512, py = Math.random() * 512;
        x.strokeStyle = `rgba(${rand(70, 160) | 0},${rand(90, 160) | 0},${rand(30, 70) | 0},${rand(.35, .8)})`;
        x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-3, 3), py - rand(3, 8)); x.stroke();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    }
    const groundMap = groundTexture();
    const groundMat = new THREE.MeshStandardNodeMaterial({ roughness: .96, metalness: 0 });
    {
      const w = positionWorld.xz;
      const patch = mx_noise_float(vec3(w.mul(.045), 0)).add(mx_noise_float(vec3(w.mul(.19), 7)).mul(.4));
      const tex = texture(groundMap, w.mul(.19)).rgb;
      const soil = tex.mul(vec3(.85, .62, .5));
      groundMat.colorNode = mix(tex, soil, smoothstep(-.05, .45, patch)).mul(mix(float(.8), float(1.12), smoothstep(-.4, .6, mx_noise_float(vec3(w.mul(.011), 3)))));
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(CENTRE.x, 0, CENTRE.z); ground.receiveShadow = true;
    group.add(ground);

    // The photo-scanned ground (landscape kit): five Poly Haven sets in two array textures, blended by where they lie:
    // cracked asphalt down the avenue with crumbling edges and mud verges, tyre-rutted mud in the cross lanes and the
    // vehicle yard, burnt earth round the altar and where the pyres will burn, dug earth on the grave plots, and the
    // meadow everywhere else, dry or lush in broad patches. Heights from each map's brightness sharpen the blends
    // (grass blades stand above the mud), damp ground darkens and shines.
    const LAYERS = ['meadow', 'mud', 'track', 'asphalt', 'burnt'];
    let terrainLow = false;
    function terrainMaterial(arr) {
      const low = terrainLow = env.quality() === 'low', { color: CA, detail: DA, index: L } = arr, w = positionWorld.xz;
      const m = maskAt(w, false), NZ = land.noise();
      // broad irregularity from the kit's noise texture: nA ~1.5 m blotches, nB ~19 to 37 m swells (-1..1)
      const nzS = texture(NZ, w.div(48)), nzL = texture(NZ, w.div(300).add(.37));
      const nA = nzS.b.mul(2).sub(1), nB = nzL.r.mul(1.2).add(nzL.g.mul(.8)).sub(1);
      const one = float(1);
      // where each ground lies
      const dx = abs(w.x.sub(CENTRE.x)), edge = dx.add(nA.mul(.75));
      const asphalt = one.sub(smoothstep(4.3, 5.4, edge));
      const verge = one.sub(smoothstep(5.4, 7.6, edge.add(nB.mul(.9)))).mul(one.sub(asphalt));
      const lane = one.sub(smoothstep(2.9, 4.3, laneDist(w).add(nA.mul(.6))));
      const altar = one.sub(smoothstep(15, 19.5, length(w.sub(vec2(CENTRE.x, CENTRE.z))).add(nA.mul(1.2)).add(nB.mul(1.6))));
      const notAltar = one.sub(altar);
      const wAs = asphalt.mul(notAltar);
      const wTr = max(lane.mul(one.sub(asphalt)), yardAt(w)).mul(notAltar);
      const wBu = max(altar, m.g);
      const wMu = max(verge, m.r.mul(.95)).mul(one.sub(wAs)).mul(notAltar).mul(one.sub(m.g));
      const sum = wAs.add(wTr).add(wBu).add(wMu), over = max(sum, one);
      const W = [one.sub(sum).max(0), wMu.div(over), wTr.div(over), wAs.div(over), wBu.div(over)];
      // the five samples; normals go to world space on each map's own axes (the ruts run along x in the lanes)
      const at = (name, st) => [texture(CA, st).depth(TSL.int(L[name])), texture(DA, st).depth(TSL.int(L[name]))];
      const bump = (d, k, tx, tz, bx, bz) => {
        const x = d.r.mul(2).sub(1).mul(k), y = d.g.mul(2).sub(1).mul(k), up = TSL.sqrt(max(float(.02), one.sub(x.mul(x)).sub(y.mul(y))));
        return vec3(x.mul(tx).add(y.mul(bx)), up, x.mul(tz).add(y.mul(bz)));
      };
      let [mc, md] = at('meadow', w.div(2.6));
      let mn = bump(md, 1, 1, 0, 0, 1);
      if (!low) {
        // the meadow again, turned and larger, mixed in by a slow noise: no visible tiling across the field
        const r = vec2(w.x.mul(.8).sub(w.y.mul(.6)), w.x.mul(.6).add(w.y.mul(.8))).div(3.9);
        const [mc2, md2] = at('meadow', r), k = smoothstep(-.3, .3, nB);
        mc = mix(mc, mc2, k); md = mix(md, md2, k); mn = mix(mn, bump(md2, 1, .8, -.6, .6, .8), k);
      }
      const [uc, ud] = at('mud', w.div(1.9)), [tc, td] = at('track', vec2(w.y, w.x).div(2.6)), [ac, ad] = at('asphalt', w.div(3.6)), [bc, bd] = at('burnt', w.div(1.7));
      const grey = c => dot(c, vec3(.2126, .7152, .0722));
      // the meadow takes the grass's own colour (lush or dry as the mask says), the photo kept as its light and shade,
      // more so further off where no blades stand, so the edge of the grass is not seen
      const dist = length(w.sub(TSL.cameraPosition.xz));
      const tinted = grassTint(m, float(.5)).mul(grey(mc.rgb).mul(10));
      let meadow = mix(mc.rgb, tinted, mix(float(.5), float(.85), smoothstep(grassReach.mul(.35), grassReach, dist)));
      // Beyond the blades the ground stands for them: a meadow seen with the low sun behind the viewer shows the lit
      // sides of its blades, far brighter than flat ground lit 13 degrees from the horizon would be.
      const toEye = TSL.cameraPosition.xz.sub(w), sunAt = vec2(SUN.x, SUN.z).normalize();
      const behind = max(dot(toEye.div(max(dist, float(.001))), sunAt), float(0));
      meadow = meadow.mul(one.add(behind.mul(behind).mul(CANOPY).mul(smoothstep(grassReach.mul(.5), grassReach, dist))));
      meadow = meadow.mul(low ? one : nB.mul(.14).add(.9));
      // the red-brown ruts drained toward dry churned earth, the burnt ground darkened
      const track = mix(vec3(grey(tc.rgb)), tc.rgb, .5).mul(1.25), mud = uc.rgb.mul(.95), tar = ac.rgb.mul(.8), burnt = bc.rgb.mul(.9);
      const C5 = [meadow, mud, track, tar, burnt], D5 = [md, ud, td, ad, bd];
      const N5 = [mn, bump(ud, 1.1, 1, 0, 0, 1), bump(td, 1.8, 0, 1, 1, 0), bump(ad, .9, 1, 0, 0, 1), bump(bd, 1.1, 1, 0, 0, 1)];
      const R5 = [[.62, 1], [.4, .95], [.35, .9], [.62, 1], [.55, 1]];
      // specular strength: a meadow is a tangle of blades, not a surface, and has no sheen at a grazing look into the sun
      const S5 = [.2, .55, .5, .75, .35];
      // height blend: the brighter (higher) texel of two neighbours wins the edge between them
      const H5 = C5.map((c, i) => W[i].add(grey(c).mul(1.6)));
      let top = H5[0]; for (let i = 1; i < 5; i++) top = max(top, H5[i]);
      const B5 = H5.map((h, i) => max(h.sub(top).add(.22), float(0)).mul(TSL.step(.001, W[i])));
      let bsum = B5[0]; for (let i = 1; i < 5; i++) bsum = bsum.add(B5[i]);
      const K5 = B5.map(b => b.div(max(bsum, float(1e-4))));
      let color = C5[0].mul(K5[0]), rough = mix(float(R5[0][0]), float(R5[0][1]), D5[0].b).mul(K5[0]), n = N5[0].mul(K5[0]), spec = K5[0].mul(S5[0]);
      for (let i = 1; i < 5; i++) {
        color = color.add(C5[i].mul(K5[i]));
        spec = spec.add(K5[i].mul(S5[i]));
        rough = rough.add(mix(float(R5[i][0]), float(R5[i][1]), D5[i].b).mul(K5[i]));
        n = n.add(N5[i].mul(K5[i]));
      }
      // under the blades the ground lies in their shade (near, where they stand; beyond them the ground is the grass)
      const canopy = K5[0].mul(one.sub(m.r.mul(.8))).mul(one.sub(m.g)).mul(one.sub(smoothstep(grassReach.mul(.6), grassReach, dist)));
      color = color.mul(one.sub(canopy.mul(.42)));
      // damp: darker, and wet where it lies on earth rather than on the grass
      const wet = m.a.mul(one.sub(K5[0].mul(.6))).mul(one.sub(K5[3].mul(.5)));
      color = color.mul(one.sub(wet.mul(.38)));
      rough = rough.mul(one.sub(wet.mul(.42)));
      const mat = new THREE.MeshPhysicalNodeMaterial({ roughness: 1, metalness: 0 });
      mat.name = 'eclipse-ground';
      mat.colorNode = color; mat.roughnessNode = rough; mat.normalNode = land.toView(normalize(n));
      mat.specularIntensityNode = mix(spec, float(1), wet.mul(.5));
      return mat;
    }

    // The landscape's pieces arrive with the models (load): the ground's array textures, the photographed sky and the
    // image lighting made from it. Until then (or without the kit) the painted ground and sky stay.
    let landDone = null, landArr = null, skyEntry = null, envMap = null, envSaved = null;
    const dayFog = new THREE.Color().copy(untone(0xa9b6bc));
    function loadLand() {
      if (!land) return Promise.resolve();
      if (landDone) return landDone;
      landDone = (async () => {
        const [arr, sky] = await Promise.all([
          land.layers(LAYERS).catch(error => { console.warn('[The Hollow] eclipse ground unavailable:', error); return null; }),
          land.sky('dusk').ready]);
        if (arr) { landArr = arr; ground.material = terrainMaterial(arr); }
        if (sky) {
          skyEntry = sky; photoSky(sky);
          // the fog takes the photo's horizon, drained like the sky is
          const h = sky.horizon, g = h.r * .2126 + h.g * .7152 + h.b * .0722, k = SKY.sat.value;
          dayFog.setRGB(g + (h.r - g) * k, g + (h.g - g) * k, g + (h.b - g) * k).multiplyScalar(SKY.dim.value * .74);
          envMap = land.skyEnvironment(sky, SUN, { ground: [.035, .032, .024] });
          if (shown) useEnvironment(true);
        }
        dirty = true;
      })().catch(error => console.warn('[The Hollow] eclipse landscape unavailable:', error));
      return landDone;
    }
    // Image lighting from the sky while the level is shown; the game's own environment comes back when it is not.
    function useEnvironment(on) {
      if (on && envMap && !envSaved) { envSaved = { map: scene.environment, level: scene.environmentIntensity ?? 1 }; scene.environment = envMap; }
      else if (!on && envSaved) { scene.environment = envSaved.map; scene.environmentIntensity = envSaved.level; envSaved = null; }
    }
    // The low sun's shadow, following the survivor (medium: 1024 map over 80 m, high: 2048 over 110 m; none on phones).
    const sunShade = land ? land.sunShadow(env.lights.sun, { distance: 210, far: 430 }) : null;
    const SHADOW = { high: [2048, 55], medium: [1024, 40] };
    let shadeTier = '', shadeX = 1e9, shadeZ = 1e9, shadeDirty = true;
    function useShadow(on) {
      const light = env.lights.sun, q = env.quality(), spec = on && sunShade ? SHADOW[q] : null;
      light.castShadow = !!spec;
      if (spec) {
        if (shadeTier !== q) { sunShade.set(spec[0], spec[1], spec[1] * Math.sin(SUN_UP) + 9); shadeTier = q; shadeDirty = true; }
        light.shadow.bias = -.0005; light.shadow.normalBias = q === 'high' ? .05 : .08;
        light.shadow.autoUpdate = false; light.shadow.needsUpdate = true; shadeX = shadeZ = 1e9;
      } else { light.shadow.autoUpdate = true; light.target.position.set(0, 0, 0); light.target.updateMatrixWorld(); if (!on) shadeTier = ''; }
    }

    // What lies where on the ground, one texel a metre (two on phones) over the whole field: r soil (the earth of each
    // grave plot, trodden ground round the tombs), g scorch (where the pyres will burn), b dry grass, a damp ground.
    // Baked from the layout (bakeGround) and read by the terrain and the grass.
    const MASK = { size: env.quality() === 'low' ? 512 : 1024, origin: -12, span: 1024 };
    const maskData = new Uint8Array(MASK.size * MASK.size * 4);
    const maskTex = new THREE.DataTexture(maskData, MASK.size, MASK.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping; maskTex.magFilter = THREE.LinearFilter; maskTex.minFilter = THREE.LinearMipmapLinearFilter;
    maskTex.generateMipmaps = true; maskTex.colorSpace = THREE.NoColorSpace; maskTex.needsUpdate = true;
    const maskAt = (w, level) => { const t = texture(maskTex, w.sub(MASK.origin).div(MASK.span)); return level ? t.level(0) : t; };
    // Value noise for the bake (deterministic per seed), 0..1.
    function vnoise(x, z, salt) {
      const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
      const a = hash(ix, iz, salt, seed), b = hash(ix + 1, iz, salt, seed), c = hash(ix, iz + 1, salt, seed), d = hash(ix + 1, iz + 1, salt, seed);
      return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
    }
    const fbm = (x, z, salt) => vnoise(x, z, salt) * .55 + vnoise(x * 2.1, z * 2.1, salt + 1) * .3 + vnoise(x * 4.3, z * 4.3, salt + 2) * .15;
    function bakeGround() {
      const S = MASK.size, k = S / MASK.span, m = maskData;
      const put = (x, z, ch, v) => {
        const i = Math.floor((x - MASK.origin) * k), j = Math.floor((z - MASK.origin) * k);
        if (i < 0 || j < 0 || i >= S || j >= S) return;
        const o = (j * S + i) * 4 + ch; if (v > m[o]) m[o] = v;
      };
      const disc = (x, z, r, ch, v) => { for (let dz = -r; dz <= r; dz += 1 / k) for (let dx = -r; dx <= r; dx += 1 / k) { const q = Math.hypot(dx, dz) / r; if (q <= 1) put(x + dx, z + dz, ch, v * Math.min(1, (1 - q) * 2.2)); } };
      // dry and damp: slow noise worked out on a 4 m grid and spread smoothly over the texels
      const G = 257, step4 = MASK.span / (G - 1), dryG = new Float32Array(G * G), wetG = new Float32Array(G * G);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const x = MASK.origin + i * step4, z = MASK.origin + j * step4;
        dryG[j * G + i] = Math.min(1, Math.max(0, (fbm(x / 70, z / 70, 71) - .32) * 2.1));
        wetG[j * G + i] = Math.min(1, Math.max(0, (fbm(x / 26, z / 26, 73) - .58) * 5));
      }
      const lerp2 = (a, fx, fz, i, j) => { const o = j * G + i; return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fz) + (a[o + G] * (1 - fx) + a[o + G + 1] * fx) * fz; };
      for (let j = 0; j < S; j++) {
        const gz = (j + .5) / S * (G - 1), jz = Math.min(G - 2, Math.floor(gz)), fz = gz - jz;
        for (let i = 0; i < S; i++) {
          const gx = (i + .5) / S * (G - 1), ix = Math.min(G - 2, Math.floor(gx)), fx = gx - ix, o = (j * S + i) * 4;
          m[o] = 0; m[o + 1] = 0; m[o + 2] = Math.round(255 * lerp2(dryG, fx, fz, ix, jz)); m[o + 3] = Math.round(255 * lerp2(wetG, fx, fz, ix, jz));
        }
      }
      // Each grave's plot lies on its south side (the side a survivor coming up from the start sees), dug earth gone
      // half to weed; the base of every stone is bare.
      for (let iz = 0; iz < Math.ceil(SIZE / GRAVE.dz); iz++) for (let ix = 0; ix < Math.ceil(SIZE / GRAVE.dx); ix++) {
        const g = layout.grave(ix, iz); if (!g) continue;
        const v = 150 + Math.round(105 * hash(ix, iz, 75, seed));
        for (let t = .35; t <= 2.1; t += .5 / k) for (let sx = -.45; sx <= .45; sx += .5 / k) put(g.x + sx + Math.sin(g.yaw) * t, g.z + Math.cos(g.yaw) * t, 0, v);
        disc(g.x, g.z, .9, 0, 170);
      }
      // Trodden earth round the tombs, angels and the ruins.
      for (const l of layout.marks) if (l.r) disc(l.x, l.z, l.r + 2.2, 0, 140);
      // Scorch where the pyres will burn (the same 26 m grid as drawFire).
      for (let ix = 0; ix < 40; ix++) for (let iz = 0; iz < 40; iz++) {
        if (hash(ix, iz, 61, seed) > .42) continue;
        const x = (ix + .2 + hash(ix, iz, 62, seed) * .6) * 26, z = (iz + .2 + hash(ix, iz, 63, seed) * .6) * 26;
        if (Math.hypot(x - CENTRE.x, z - CENTRE.z) > 24) disc(x, z, 2.6 + hash(ix, iz, 64, seed) * 1.4, 1, 255);
      }
      maskTex.needsUpdate = true;
    }

    // Where grass grows: not on the asphalt, thin in the lanes' ruts, not in the altar's burnt ring, sparse on the
    // plots and the scorch, thinner where the ground is wet.
    const laneDist = w => abs(TSL.fract(w.y.sub(CENTRE.z).div(LANE).add(.5)).sub(.5)).mul(LANE);
    // The vehicle yard behind the start: churned mud where the pickups and helicopters stand.
    function yardAt(w) {
      const ax = abs(w.x.sub(CENTRE.x)), az = abs(w.y.sub(657)), n = texture(land.noise(), w.div(40)).level(0).g.mul(4).sub(2);
      return float(1).sub(smoothstep(19, 24, ax.add(n))).mul(float(1).sub(smoothstep(22, 28, az.add(n))));
    }
    function grassDensity(w) {
      const m = maskAt(w, true);
      const road = smoothstep(5.2, 7.4, abs(w.x.sub(CENTRE.x)));
      const lane = mix(float(.1), float(1), smoothstep(3.1, 4.8, laneDist(w)));
      const altar = smoothstep(17.5, 21, length(w.sub(vec2(CENTRE.x, CENTRE.z))));
      const yard = float(1).sub(yardAt(w).mul(.85));
      return road.mul(lane).mul(altar).mul(yard).mul(float(1).sub(m.r.mul(.8))).mul(float(1).sub(m.g)).mul(float(1).sub(m.a.mul(.45))).mul(.95);
    }
    // Grass colour per clump: olive where it is lush, straw where it is dry, dead brown on the plots.
    const LUSH = [.026, .056, .011], STRAW = [.082, .07, .026], DEAD = [.04, .031, .019];
    const grassTint = (m, h) => mix(mix(vec3(...LUSH), vec3(...STRAW), m.b.mul(.62).add(h.mul(.22)).min(1)), vec3(...DEAD), m.r.mul(.55));
    function grassColour(w, h) {
      return grassTint(maskAt(w, true), h).mul(h.mul(.4).add(.8));
    }
    const sunU = { dir: uniform(SUN.clone()), color: uniform(new THREE.Color(0, 0, 0)) };
    // grid side, metres per clump, blades per clump, segments per blade
    const GRASS = { high: [96, .42, 6, 3], medium: [80, .44, 5, 3], low: [64, .42, 5, 2] };
    let field = null;
    const grassReach = uniform(20);
    // How much the far meadow brightens with the sun behind the viewer (show_frame: none once the sun is gone).
    const CANOPY = uniform(1.1);
    function makeGrass(q) {
      if (!land) return null;
      if (field) { group.remove(field.mesh); field.mesh.geometry.dispose(); field.material.dispose(); }
      const [count, cell, blades, segments] = GRASS[q] || GRASS.medium;
      field = land.grass({ count, cell, blades, segments, height: .48, width: q === 'high' ? .018 : .015, spread: .14, density: grassDensity, color: grassColour, sun: sunU, wind: .16 });
      field.quality = q; grassReach.value = field.reach; group.add(field.mesh);
      return field;
    }
    makeGrass(env.quality());

    // The far graves: plain stone blocks with rounded shoulders, each its own shade of weathered grey, stretched to the
    // size of the model it stands in for (farShape), so a grave keeps its outline when it changes at the near ring.
    function tabletGeometry() {
      const s = new THREE.Shape();
      s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .8); s.quadraticCurveTo(.5, 1, 0, 1); s.quadraticCurveTo(-.5, 1, -.5, .8); s.lineTo(-.5, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 3 });
      g.translate(0, 0, -.5); g.deleteAttribute('uv'); return g;
    }
    const farFit = new Map(), _fb = new THREE.Box3(), _fc = new THREE.Vector3(), _fs = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fm = new THREE.Matrix4();
    function farShape(type) {
      const key = type[1] + '/' + type[2], known = farFit.get(key);
      if (known) return known;
      const parts = statics.get(key);
      if (!parts) return _fm.compose(_fc.set(0, 0, 0), _fq.identity(), _fs.set(.62, type[5] * .95, .17));
      _fb.makeEmpty();
      for (const p of parts) { if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); _fb.union(p.geometry.boundingBox); }
      _fb.getCenter(_fc); _fb.getSize(_fs);
      const m = new THREE.Matrix4().compose(_fc.setY(_fb.min.y), _fq.identity(), _fs.multiply(new THREE.Vector3(.9, .97, .85)));
      farFit.set(key, m);
      return m;
    }
    const farMat = new THREE.MeshStandardNodeMaterial({ color: lin(0x45443e), roughness: .95 });
    {
      const shade = TSL.hash(TSL.instanceIndex), lichen = TSL.hash(TSL.instanceIndex.add(TSL.uint(977)));
      farMat.colorNode = TSL.materialColor.mul(shade.mul(shade).mul(.8).add(.45)).mul(mix(vec3(1, 1, 1), vec3(.82, .92, .7), lichen.mul(float(1).sub(smoothstep(.1, .8, positionLocal.y)))));
    }
    const FAR_MAX = 9000;
    const farGraves = new THREE.InstancedMesh(tabletGeometry(), farMat, FAR_MAX);
    farGraves.frustumCulled = false; farGraves.count = 0; group.add(farGraves);

    function softTexture(inner) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, inner); g.addColorStop(.35, inner.replace(/[\d.]+\)$/, '0.35)')); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const mistMat = new THREE.SpriteMaterial({ map: softTexture('rgba(190,120,110,0.9)'), transparent: true, depthWrite: false, opacity: 0 });
    const mists = Array.from({ length: 26 }, (_, i) => {
      const s = new THREE.Sprite(mistMat); s.scale.set(rand(9, 18), rand(1.6, 3.2), 1);
      s.position.set(rand(-35, 35), rand(.3, .9), rand(-35, 35)); s.userData.drift = i % 2 ? rand(.2, .7) : -rand(.2, .7); group.add(s); return s;
    });

    /* ---------- lights ---------- */
    const kitLight = env.physical(new THREE.PointLight(0xffd98a, 0, 24), 5, 1); kitLight.position.set(CENTRE.x, 2.6, CENTRE.z); group.add(kitLight);
    const fireLights = [0, 1, 2, 3].map(() => { const l = env.physical(new THREE.PointLight(0xff6a1c, 0, 30), 6, 1); group.add(l); return l; });

    /* ---------- fire ---------- */
    const flameMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    {
      const u = uv(), w = positionWorld;
      const n = mx_noise_float(vec3(w.x.mul(1.7).add(w.z.mul(1.3)), w.y.mul(1.5).sub(time.mul(3.1)), w.z.mul(.9)));
      const n2 = mx_noise_float(vec3(w.x.mul(4.1), w.y.mul(3.6).sub(time.mul(5.3)), w.z.mul(4.1)));
      const x = u.x.sub(.5).add(n.mul(.2).mul(u.y)).add(n2.mul(.07));
      const width = float(1).sub(u.y).mul(.4).add(.03);
      const shape = float(1).sub(smoothstep(float(0), width, abs(x))).mul(smoothstep(0, .1, u.y)).mul(float(1).sub(smoothstep(.35, 1, u.y.add(n.mul(.28)).add(n2.mul(.12)))));
      flameMat.colorNode = mix(vec3(.55, .035, .004), vec3(1, .36, .035), smoothstep(.35, .95, shape)).mul(shape.mul(1.45));
      flameMat.opacityNode = shape.mul(.82);
    }
    const FLAMES = 260;
    const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), flameMat, FLAMES);
    flames.frustumCulled = false; flames.count = 0; flames.renderOrder = 3; group.add(flames);
    const RING = 190, pyres = [];
    const flameAt = Array.from({ length: FLAMES }, (_, i) => ({ a: i / RING * Math.PI * 2 + rand(-.02, .02), jitter: rand(-.55, .55), h: rand(1.1, 2.7), w: rand(.7, 1.4), phase: rand(0, 9) }));

    const emberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .75, .16), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const EMBERS = 340;
    const embers = new THREE.InstancedMesh(new THREE.PlaneGeometry(.035, .06), emberMat, EMBERS);
    embers.frustumCulled = false; embers.count = 0; group.add(embers);
    const emberAt = Array.from({ length: EMBERS }, () => ({ x: rand(-22, 22), y: rand(0, 9), z: rand(-22, 22), v: rand(.4, 1.7), s: rand(.5, 1.6), p: rand(0, 6) }));

    // Smoke: dark billows over the ring and the pyres, lit orange from below, thinning as it climbs.
    const smokeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    {
      const u = uv(), w = positionWorld;
      const n = mx_noise_float(vec3(u.x.mul(2.6).add(w.x.mul(.07)), u.y.mul(2.6).sub(time.mul(.22)), w.z.mul(.07)))
        .add(mx_noise_float(vec3(u.mul(6.5), time.mul(.15))).mul(.5));
      const soft = float(1).sub(smoothstep(.12, .5, length(u.sub(vec2(.5, .5)))));
      smokeMat.colorNode = mix(vec3(.5, .12, .02), vec3(.022, .016, .014), smoothstep(.4, 4.5, w.y));
      smokeMat.opacityNode = soft.mul(smoothstep(-.3, .55, n)).mul(fall(5, 17, w.y)).mul(smoothstep(.2, 1.4, w.y)).mul(.5);
    }
    const SMOKE = 84, smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), smokeMat, SMOKE);
    smoke.frustumCulled = false; smoke.count = 0; smoke.renderOrder = 2; group.add(smoke);

    /* ---------- the altar and the kit ---------- */
    const altar = new THREE.Group(); altar.position.set(CENTRE.x, 0, CENTRE.z); group.add(altar);
    const stone = new THREE.MeshStandardMaterial({ color: lin(0x45423d), roughness: .9 });
    for (const [r, h, y] of [[3.6, .14, .07], [2.7, .14, .2], [1.15, .75, .62]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .94, r, h, 28), stone); m.position.y = y; m.receiveShadow = true; altar.add(m);
    }
    const kit = new THREE.Group(); kit.position.y = 1.65; altar.add(kit);
    const steel = new THREE.MeshStandardMaterial({ color: lin(0x6d747a), metalness: .75, roughness: .35, emissive: lin(0x3a2c0c) });
    const cloth = new THREE.MeshStandardMaterial({ color: lin(0x3d4230), roughness: .9, emissive: lin(0x1c1606) });
    {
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
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('rgba(255,214,120,0.95)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .35 }));
    glow.scale.set(2.5, 2.5, 1); glow.position.y = 1.9; altar.add(glow);
    const beamMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beamLevel = uniform(1);
    beamMat.colorNode = vec3(1, .8, .4);
    beamMat.opacityNode = float(1).sub(uv().y).pow(1.6).mul(.3).mul(beamLevel).mul(sin(uv().y.mul(40).sub(time.mul(3))).mul(.12).add(.88));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.7, 1.05, 70, 20, 1, true), beamMat); beam.position.y = 35; beam.renderOrder = 2; altar.add(beam);
    const label = env.label('PRESS [E] TO CONTINUE', '#ffe3a0', 2.1); label.position.set(0, 2.95, 0); altar.add(label);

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
    const mounds = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(moundGeo, moundMat); m.visible = false; group.add(m); return m; });
    let moundNext = 0;
    function mound(x, z, s) { const m = mounds[moundNext++ % mounds.length]; m.position.set(x, -.04, z); m.scale.set(s, s * .22, s * 1.5); m.visible = true; }

    /* ---------- assets ---------- */
    const MODELS = ['tombs', 'stones', 'stones2', 'laurenz', 'headstone', 'crypt', 'fence', 'gate', 'tree', 'tree2', 'angel', 'angels', 'ruin', 'gargoyle'];
    // No crosses anywhere on the field: the crypt keeps its spire, cut just below the cross on top (5.6 m model).
    const CROSS_CUT = Object.freeze({ 'crypt/crypt': 4.9 });
    // The creatures come from the shared bestiary (creatures.js): rigged, skinned, animated; phones get the light files.
    const HC = typeof self !== 'undefined' && self.HollowCreatures, CR = HC ? HC.create(THREE) : null;
    const statics = new Map(), rigs = new Map();
    let loading = null, loaded = false, loadedCount = 0;

    // cutAbove: drop every triangle that reaches above this height (the crypt's ringed cross on its spire).
    function bakeParts(node, cutAbove = Infinity) {
      const parts = [];
      node.traverse(o => {
        if (!o.isMesh) return;
        const src = o.geometry, g = new THREE.BufferGeometry();
        for (const name of ['position', 'normal', 'uv']) {
          const a = src.attributes[name]; if (!a) continue;
          const n = a.itemSize, out = new Float32Array(a.count * n);
          for (let i = 0; i < a.count; i++) { out[i * n] = a.getX(i); out[i * n + 1] = a.getY(i); if (n > 2) out[i * n + 2] = a.getZ(i); }
          g.setAttribute(name, new THREE.BufferAttribute(out, n));
        }
        if (src.index) g.setIndex(src.index.clone());
        g.applyMatrix4(o.matrixWorld);
        if (cutAbove < Infinity) {
          const pos = g.attributes.position, index = g.index ? g.index.array : Array.from({ length: pos.count }, (_, i) => i), keep = [];
          for (let i = 0; i + 2 < index.length; i += 3)
            if (Math.max(pos.getY(index[i]), pos.getY(index[i + 1]), pos.getY(index[i + 2])) <= cutAbove) keep.push(index[i], index[i + 1], index[i + 2]);
          g.setIndex(keep);
        }
        g.computeBoundingSphere();
        parts.push({ geometry: g, material: o.material });
      });
      return parts;
    }

    function load() {
      if (loading) return loading;
      loading = (async () => {
        const landReady = loadLand();
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
        const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
        const base = new URL('models/eclipse/', SCRIPT || location.href);
        // The files download together, but the work on each one (baking its parts, cutting its clips) waits for a
        // quiet moment and goes one model at a time: this runs while the floor before is played.
        let gate = Promise.resolve();
        const quiet = () => new Promise(resolve => typeof requestIdleCallback === 'function' ? requestIdleCallback(resolve, { timeout: 250 }) : setTimeout(resolve, 16));
        const turn = () => (gate = gate.then(quiet));
        // Creatures: the phone files on the low tier (one light mesh, small textures), else the full ones.
        const quality = env.quality() === 'low' ? 'low' : 'high', cast = [...new Set(BODIES.map(b => b.model))];
        await Promise.all([...MODELS.map(async name => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL(name + '.glb', base).href));
            await turn();
            gltf.scene.updateMatrixWorld(true);
            for (const child of gltf.scene.children) statics.set(name + '/' + child.name, bakeParts(child, CROSS_CUT[name + '/' + child.name]));
            loadedCount++;
          } catch (error) { console.warn('[The Hollow] eclipse model skipped:', name, error); }
        }), ...(CR ? cast : []).map(async name => {
          try {
            const rig = await CR.load(name, quality);
            await turn();
            rigs.set(name, rig); loadedCount++;
          } catch (error) { console.warn('[The Hollow] eclipse creature skipped:', name, error); }
        })]);
        await landReady;
        loaded = true; dirty = true;
        furnish();
      })().catch(error => { console.warn('[The Hollow] eclipse models unavailable:', error); loaded = true; loading = null; });
      return loading;
    }

    /* ---------- scenery: instanced around the survivor ---------- */
    const instancers = new Map();
    function instancer(key, capacity, shadow) {
      let it = instancers.get(key);
      if (it) return it;
      const parts = statics.get(key); if (!parts) return null;
      let tris = 0;
      const meshes = parts.map(p => {
        const m = new THREE.InstancedMesh(p.geometry, p.material, capacity);
        tris += (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3;
        // Scenery casts the low sun's long shadows (medium and high: the sun casts none on phones).
        m.name = key; m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.castShadow = shadow !== false; group.add(m); return m;
      });
      // A heavy model (a carved headstone of ten thousand triangles) gives way to its stand-in sooner: drawn, and drawn
      // again into the sun's shadow, only in the inner part of the near ring.
      it = { meshes, capacity, count: 0, tris, reach: Math.min(1, Math.max(.45, Math.sqrt(3000 / Math.max(1, tris)))), add(matrix) { if (this.count >= this.capacity) return; for (const m of this.meshes) m.setMatrixAt(this.count, matrix); this.count++; },
        end() { for (const m of this.meshes) { m.count = this.count; m.instanceMatrix.needsUpdate = true; } } };
      instancers.set(key, it);
      return it;
    }

    const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
    const place = (x, y, z, yaw, scale, tx = 0, tz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tx, yaw, tz, 'YXZ')), _s.set(scale, scale, scale));

    // The buildings, the fences by the gate and the gate itself: placed once the models are in.
    let doors = null, furnished = null;
    function furnish() {
      if (!layout || !statics.size) return;
      if (furnished) { group.remove(furnished); }
      furnished = new THREE.Group(); group.add(furnished);
      const mesh = (key, x, y, z, yaw, scale, into = furnished) => {
        const parts = statics.get(key); if (!parts) return null;
        const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; g.scale.setScalar(scale);
        for (const p of parts) { const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = true; m.receiveShadow = true; g.add(m); }
        into.add(g); return g;
      };
      for (const l of layout.marks) { const g = mesh(l.model + '/' + l.node, l.x, 0, l.z, l.yaw, l.scale); if (g) g.userData.skyline = l.model === 'ruin'; }
      doors = mesh('gate/doors', GATE.x, 0, GATE.z, 0, 1);
      for (const w of layout.wings) mesh(w.kind === 1 ? 'fence/fence' : 'fence/brokenL', w.x, 0, w.z, 0, 1);
      for (const side of [-1, 1]) mesh('fence/post', GATE.x + side * (7 + 12 * FENCE), 0, GATE.z, 0, 1);
      // Every kind of scenery made now, not the first time one comes near: a new mesh mid-walk built its pipelines
      // and uploaded its textures in that frame. Sizes as refill() asks for them.
      const cap = env.quality() === 'low' ? 90 : 200;
      for (const type of GRAVES) instancer(type[1] + '/' + type[2], cap);
      instancer('tree/tree', 40); instancer('tree2/snag', 220);
      for (const key of ['fence/fence', 'fence/brokenL', 'fence/brokenR']) instancer(key, 130);
      instancer('fence/post', 60);
      dirty = true;
    }

    // Before a compile pass (game.js warmLevel): everything this level may draw is drawn once, so the engine builds
    // its pipelines in the background now instead of in one frame mid-play: every kind of scenery, the buildings, the
    // fire and the burial mounds, and one body of each kind deep under the ground. Returns the undo.
    const warmedKeys = new Set();
    function prewarm() {
      if (!shown) return () => {};
      const hidden = [], bodies = [];
      group.traverse(o => {
        if (o.visible === false) { o.visible = true; hidden.push(o); }
        if (o.isInstancedMesh && o.count === 0) o.count = 1;
      });
      if (loaded) for (const { kind, model, key } of BODIES) {
        const pool = pools.get(key) || pools.set(key, []).get(key);
        let body = pool.pop();
        if (!body) {
          stocked.set(key, (stocked.get(key) || 0) + 1);
          body = makeBody(kind, model);
          if (!body.ready) continue;
          body.g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.visible = true; } });
        }
        warmedKeys.add(key);
        body.g.visible = true; body.g.position.set(view.x < 1e8 ? view.x : CENTRE.x, -40, view.z < 1e8 ? view.z : CENTRE.z);
        group.add(body.g); bodies.push(body);
      }
      return () => {
        for (const o of hidden) o.visible = false;
        for (const body of bodies) { group.remove(body.g); if (body.cr) { body.cr.isFar = true; CR.setFar(body.cr, false); } pools.get(body.key).push(body); }
        dirty = true;
      };
    }

    const view = { x: 1e9, z: 1e9 };
    let tier = '';
    function refill(x, z) {
      view.x = x; view.z = z; dirty = false; shadeDirty = true;
      const q = env.quality(), near = q === 'low' ? 34 : q === 'medium' ? 46 : 58, far = q === 'low' ? 120 : q === 'medium' ? 170 : 200;
      for (const it of instancers.values()) it.count = 0;
      let farCount = 0;
      const gx = Math.floor(x / GRAVE.dx), gz = Math.floor(z / GRAVE.dz), rx = Math.ceil(far / GRAVE.dx), rz = Math.ceil(far / GRAVE.dz);
      for (let ix = gx - rx; ix <= gx + rx; ix++) for (let iz = gz - rz; iz <= gz + rz; iz++) {
        const d = Math.hypot((ix + .5) * GRAVE.dx - x, (iz + .5) * GRAVE.dz - z);
        if (d > far) continue;
        const g = layout.grave(ix, iz); if (!g) continue;
        const type = GRAVES[g.v];
        const it = d < near && instancer(type[1] + '/' + type[2], q === 'low' ? 90 : 200);
        if (it && d < near * it.reach) { it.add(place(g.x, -.03, g.z, g.yaw, g.scale, g.tiltX, g.tiltZ)); continue; }
        if (farCount < FAR_MAX) farGraves.setMatrixAt(farCount++, place(g.x, -.03, g.z, g.yaw, g.scale, g.tiltX, g.tiltZ).multiply(farShape(type)));
      }
      farGraves.count = farCount; farGraves.instanceMatrix.needsUpdate = true;
      const treeFar = far * .75, tx = Math.floor(x / TREE), tz = Math.floor(z / TREE), tr = Math.ceil(treeFar / TREE);
      for (let ix = tx - tr; ix <= tx + tr; ix++) for (let iz = tz - tr; iz <= tz + tr; iz++) {
        const t = layout.tree(ix, iz); if (!t) continue;
        const d = Math.hypot(t.x - x, t.z - z); if (d > treeFar) continue;
        const it = t.kind === 'tree' && d < near ? instancer('tree/tree', 40) : instancer('tree2/snag', 220);
        if (it) it.add(place(t.x, -.1, t.z, t.yaw, t.scale));
      }
      const k0 = Math.round((z - CENTRE.z) / LANE), i0 = Math.floor(x / FENCE), span = Math.ceil(near * 1.5 / FENCE);
      for (let k = k0 - 2; k <= k0 + 2; k++) for (let i = i0 - span; i <= i0 + span; i++) {
        const kind = layout.fence(i, k); if (!kind) continue;
        const it = instancer(['', 'fence/fence', 'fence/brokenL', 'fence/brokenR'][kind], 130);
        if (it) it.add(place((i + .5) * FENCE, 0, layout.laneZ(k), 0, 1));
        if (layout.fence(i - 1, k) === 0) instancer('fence/post', 60)?.add(place(i * FENCE, 0, layout.laneZ(k), 0, 1));
      }
      for (const it of instancers.values()) it.end();
      // Buildings and statues beyond the fog are not drawn; the towers stay as the skyline.
      if (furnished) for (const o of furnished.children) o.visible = o.userData.skyline || Math.hypot(o.position.x - x, o.position.z - z) < far * .85;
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
    // wet: roughness kept; rim: share of the backlight; glow: embers in the cracks; emit: keeps the model's own glow
    // (the hound's tendrils); ghost: a cold sheen, a little see-through.
    const LOOK = {
      zombie: { tint: [.36, .37, .38], grey: 0, wet: .75, rim: .3 },
      ghoul: { tint: [.82, .74, .72], grey: .2, wet: .5, rim: 1 },
      crawler: { tint: [1.25, 1.18, 1.15], grey: .1, wet: .55, rim: 1.2, emit: 1 },
      burnt: { tint: [.62, .56, .52], grey: .35, wet: .7, rim: .9, glow: 1 },
      colossus: { tint: [.8, .74, .72], grey: .2, wet: .5, rim: 1.4 },
      wraith: { tint: [.7, .72, .76], grey: .75, wet: .8, rim: 1.6, ghost: 1 },
      fiend: { tint: [.78, .68, .62], grey: .3, wet: .55, rim: 1.2 },
      skull: { tint: [.56, .5, .46], grey: .45, wet: .6, rim: 1.2 },
      maw: { tint: [.86, .5, .44], grey: .1, wet: .5, rim: 1.3 },
      stonewing: { tint: [.5, .5, .52], grey: .85, wet: .9, rim: 1.2 }
    };
    // The red sky and the fire behind each silhouette; it is black at noon.
    const RIM = uniform(new THREE.Color(0, 0, 0));
    const skins = new Map();
    function skin(src, kind) {
      const key = src.uuid + kind;
      let m = skins.get(key);
      if (m) return m;
      const K = KINDS[kind], L = LOOK[kind] || LOOK.zombie;
      m = new THREE.MeshStandardNodeMaterial({ map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null,
        aoMap: src.aoMap || null, color: src.color, roughness: .7, metalness: 0, side: K.fly ? THREE.DoubleSide : src.side });
      // Membranes (the wasps' wings) stay see-through.
      if (src.transparent) { m.transparent = true; m.depthWrite = false; m.opacityNode = src.map ? texture(src.map).a.mul(src.opacity) : float(src.opacity); }
      if (src.normalMap) m.normalScale.copy(src.normalScale);
      const raw = src.map ? texture(src.map).rgb.mul(vec3(src.color.r, src.color.g, src.color.b)) : vec3(src.color.r, src.color.g, src.color.b);
      const grey = dot(raw, vec3(.2126, .7152, .0722));
      m.colorNode = mix(raw, vec3(grey), L.grey).mul(vec3(...L.tint));
      // Flesh and stone are never metal; a map's glossiest spots stay a damp sheen, not chrome.
      if (src.roughnessMap) m.roughnessNode = clamp(texture(src.roughnessMap).g, .5, 1).mul(Math.min(1, L.wet + .25));
      else m.roughness = L.wet;
      const facing = clamp(dot(normalView, positionViewDirection), 0, 1), rim = pow(float(1).sub(facing), 3.2).mul(L.rim);
      let glow = RIM.mul(rim);
      if (L.glow) {
        // Cinders still alight in the deepest cracks, breathing.
        const hot = smoothstep(.32, .7, raw.r.sub(raw.g.mul(.7)));
        glow = glow.add(vec3(1.6, .38, .06).mul(hot).mul(sin(time.mul(2.7).add(positionLocal.y.mul(9))).mul(.35).add(.65)));
      }
      if (L.emit && src.emissiveMap) glow = glow.add(texture(src.emissiveMap).rgb.mul(vec3(src.emissive.r, src.emissive.g, src.emissive.b)).mul(1.4));
      if (L.ghost) {
        glow = glow.add(vec3(.16, .2, .22).mul(pow(float(1).sub(facing), 2)));
        m.transparent = true; m.opacity = .88; m.depthWrite = true;
      }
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
      const e = { id, type, K, body, g: body.g, eclipse: true, boss: false, kind: K.voice, voiceKind: K.voice,
        stats: { name: K.name, damage: K.dmg, head: K.fly ? 0 : K.size * .88, radius: K.r, height: K.size },
        pos: new THREE.Vector3(x, y, z), yaw: 0, hp: K.hp * (K.boss ? 1 + .55 * (players - 1) : 1), maxHp: 0, state: K.fly ? 'circle' : 'rise', t: 0,
        dead: false, attackN: 0, seenAttack: 0, cooldown: rand(.2, 1), struck: false, flinch: 0, voiceT: rand(1, 5), stuckT: 0, side: Math.random() < .5 ? -1 : 1,
        orbit: rand(0, 6.28), orbitR: rand(11, 20), height: rand(5, 10), wait: rand(3, 8), vel: new THREE.Vector3(), tx: x, tz: z, ty: y, tyaw: 0, hitAt: -99, sheeted: false,
        // Presentation only: measured speed, gait variety, hit springs, wings, banking, the fall.
        spd: 0, px: x, py: y, pz: z, pyaw: 0, gait: rand(.88, 1.12), kp: 0, kv: 0, kr: 0, kvr: 0, wing: rand(0, 6), wingA: 0, bank: 0, tilt: 0,
        fallA: 0, fallV: 0, fallDir: -1, fallRoll: rand(-.35, .35), lastDir: null, step: 0 };
      e.maxHp = e.hp;
      enemies.set(id, e);
      if (!K.fly) {
        e.g.position.set(x, -K.size, z);
        mound(x, z, K.boss ? 3.4 : 1);
        e.sheeted = type === 'zombie' && hash(id, 3, 51, seed) < .3;
        if (e.sheeted) { const s = new THREE.Mesh(sheetGeo, sheetMat); s.position.set(x, -1.8, z); group.add(s); body.sheet = s; }
        if (body.actions.rise) play(body, 'rise', 0, true, body.actions.rise.getClip().duration / K.rise);
        else play(body, K.climb || (body.actions.idle ? 'idle' : 'walk'), 0, false, K.boss ? .5 : 1);
      } else { e.g.position.copy(e.pos); play(body, K.pose || 'walk', 0, false, 1); }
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
      if (!quiet) env.voice(e.kind, 'death', e.pos.x, e.K.fly ? e.pos.y : e.K.size * .8, e.pos.z, 1);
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
          e.vel.y -= 14 * dt; e.pos.addScaledVector(e.vel, dt);
          if (e.pos.y < .25) { e.pos.y = .25; e.vel.set(0, 0, 0); } else { g.rotation.z += dt * 5; g.rotation.x += dt * 3; }
          g.position.copy(e.pos); g.scale.setScalar(Math.max(.01, 1 - ramp(1.6, 3, e.t)));
          if (b.mixer) b.mixer.update(b.actions.death ? dt : dt * .2);
          if (b.cr) { CR.flap(b.cr, -.45); CR.curl(b.cr, .9 * ramp(0, .6, e.t)); }
          return e.t < 3;
        }
        g.scale.setScalar(1);
        // Wings: slow beats and long glides while circling, frantic before the dive, folded back in it, hard strokes
        // climbing away.
        const glide = e.state === 'circle' && Math.sin(clockAll * .6 + e.id * 1.7) > .35;
        const hz = (e.type === 'skull' ? 11 : 5.5) * (e.state === 'warn' ? 1.7 : e.state === 'retreat' ? 1.45 : 1);
        if (e.state === 'dive' || glide) {
          e.wingA += ((e.state === 'dive' ? .95 : .12) - e.wingA) * (1 - Math.exp(-dt * 7));
        } else {
          e.wing += dt * hz * Math.PI * 2;
          const beat = Math.sin(e.wing);
          // A beat comes down hard and goes up slower.
          e.wingA += (.15 + (beat > 0 ? beat : beat * .75) * (e.state === 'warn' ? .9 : .65) - e.wingA) * (1 - Math.exp(-dt * 30));
        }
        // Bank into turns, nose down when falling on its prey, up when climbing.
        const bankTo = Math.max(-.75, Math.min(.75, -turned * .32)), tiltTo = Math.max(-.6, Math.min(.85, Math.atan2(-climb, Math.max(2, moved))));
        e.bank += (bankTo - e.bank) * (1 - Math.exp(-dt * 3)); e.tilt += (tiltTo - e.tilt) * (1 - Math.exp(-dt * 4));
        // Each wingbeat lifts the body a little.
        const winged = b.cr && b.cr.wings.length > 0;
        const lift = winged && e.state !== 'dive' && !glide ? -Math.sin(e.wing) * .05 * K.size : Math.sin(clockAll * 2.2 + e.id) * .14;
        g.position.copy(e.pos); g.position.y += lift;
        g.rotation.set(e.tilt + e.kp, e.yaw, e.bank + e.kr, 'YXZ');
        // The wraith reaches out of its hover to dive, clawing; a wasp curls its sting under it to strike.
        if (b.actions.attack) play(b, e.state === 'dive' ? 'attack' : e.state === 'warn' ? 'attack2' : K.pose || 'idle', .3, false, e.state === 'dive' ? 1.3 : 1);
        if (b.mixer) b.mixer.update(dt);
        if (b.cr) {
          CR.flap(b.cr, e.state === 'dive' ? .85 : e.wingA * 1.15 - .25);
          const sting = e.state === 'dive' ? 1 : e.state === 'warn' ? .7 : .12 + Math.sin(clockAll * 1.7 + e.id) * .08;
          e.sting = (e.sting || 0) + (sting - (e.sting || 0)) * (1 - Math.exp(-dt * 5));
          CR.curl(b.cr, e.sting);
        }
        return true;
      }
      let y = 0, pitch = 0, roll = 0, look = 0;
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
      if (e.state === 'rise') {
        const k = clamp01(e.t / K.rise);
        if (b.actions.rise) {
          // It lies half sunk in the grave dirt, sits up out of it and gets to its feet.
          y = -K.size * .16 * (1 - ramp(0, .55, k));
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
        if (b.actions.attack) play(b, e.id % 2 ? 'attack' : 'attack2', .12, true, K.boss ? .85 : 1.15);
        else {
          // Lunge: rears back, then throws its weight forward.
          const a = clamp01(e.t / .9);
          pitch = a < .4 ? -ramp(0, .4, a) * .18 : -.18 + ramp(.4, .6, a) * .78 - ramp(.7, 1, a) * .6;
          play(b, 'walk', .1, false, 1.9);
        }
        if (K.boss) pitch = (e.t < .8 ? -ramp(0, .8, e.t) * .3 : .42 * (1 - ramp(1, 1.7, e.t))) * .5;
        look = .5;
      } else {
        // The feet keep pace with the ground: it walks, runs or sprints, the clip as fast as the body moves (the clips
        // carry their own ground speed; half the horde walks the second gait).
        const step = HC ? HC.gait(b.rig, K.size, e.spd, e.alt ? 'walk2' : 'walk', e.gaitClip, K.boss ? .2 : .3) : { clip: 'walk', rate: 1 };
        e.gaitClip = step.clip;
        if (e.hitT > 0) {
          // Struck: it reels from the round, then picks its stride up again.
          e.hitT -= dt; play(b, 'hit', .06, true, 1.3, e.hitNew); e.hitNew = false;
        } else if (phase === 'dawn' && dawn < HORDE.charge && b.actions.idle) play(b, e.alt && b.actions.idle2 ? 'idle2' : 'idle', .3, false, e.gait);
        else play(b, step.clip, .25, false, step.rate * e.gait);
        // The gait leans on its own; a slight lean into turns.
        roll = -Math.max(-.06, Math.min(.06, turned * .03));
        look = .75;
      }
      if (K.boss && e.state === 'walk') {
        // The Colossus: every footfall shakes the ground under the survivor (four a stride, from the clip's own time).
        const a = b.current, stride = a ? Math.sin(a.time / a.getClip().duration * Math.PI * 4) : Math.sin(e.t * 3.1);
        if (Math.sign(stride) !== e.step) {
          e.step = Math.sign(stride);
          const d = watcher ? Math.hypot(watcher.x - e.pos.x, watcher.z - e.pos.z) : 99;
          if (d < 40) { env.shake(.32 * (1 - d / 40)); tone('sine', 58, 32, .5, .16 * (1 - d / 40)); }
          env.debris(e.pos.x + Math.cos(e.yaw) * stride * 1.2, .15, e.pos.z - Math.sin(e.yaw) * stride * 1.2);
        }
      }
      pitch += e.kp * (K.boss ? .2 : 1); roll += e.kr * (K.boss ? .2 : 1);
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
      if (e.voiceT <= 0) { e.voiceT = rand(3.5, 9) * (phase === 'dawn' ? 10 : 1); env.voice(e.kind, K.fly ? 'howl' : best < 6 ? 'snarl' : 'moan', e.pos.x, K.fly ? e.pos.y : K.size * .8, e.pos.z, .8); }
      if (K.fly) {
        e.tstate = (e.tstate || 0) + dt;
        if (e.state === 'circle') {
          e.orbit += dt * e.side * (K.speed / 26);
          const ox = tg.x + Math.cos(e.orbit) * e.orbitR, oz = tg.z + Math.sin(e.orbit) * e.orbitR, k = 1 - Math.exp(-dt * 1.1);
          const dx = (ox - e.pos.x) * k, dz = (oz - e.pos.z) * k;
          e.pos.x += dx; e.pos.z += dz; e.pos.y += (e.height - e.pos.y) * k;
          e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4));
          if (e.tstate > e.wait && phase === 'night') { e.state = 'warn'; e.tstate = 0; env.voice(e.kind, 'scream', e.pos.x, e.pos.y, e.pos.z, 1); tone('sawtooth', 900, 380, .8, .05, 0); }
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
          if (e.tstate > 1.5) { e.state = 'circle'; e.tstate = 0; e.wait = rand(3.5, 9); e.orbit = Math.atan2(e.pos.z - tg.z, e.pos.x - tg.x); }
        }
        e.pos.y = Math.max(.9, e.pos.y);
        return;
      }
      if (e.state === 'rise') {
        e.yaw = to;
        if (e.t >= K.rise) { e.state = 'walk'; e.t = 0; if (phase !== 'dawn' || e.id % 10 === 0) env.voice(e.kind, 'wake', e.pos.x, K.size * .8, e.pos.z, 1); if (K.boss) { boom(0, .5); env.shake(.8); } }
        return;
      }
      // The horde stands and watches until its time.
      if (phase === 'dawn' && dawn < HORDE.charge) { e.yaw = angle(e.yaw, to, Math.min(1, dt * 2)); return; }
      const reach = K.r + (K.boss ? 2.2 : 1.05);
      if (e.state === 'attack') {
        const strike = K.boss ? 1 : .45, end = K.boss ? 1.9 : 1.05;
        if (e.t < strike) e.yaw = angle(e.yaw, to, Math.min(1, dt * 5));
        else if (!e.struck) { e.struck = true; if (best < reach + .55) e.attackN++; if (K.boss) { boom(0, .35); env.shake(Math.max(0, .9 - best / 14)); env.debris(e.pos.x + Math.sin(e.yaw) * 2, .2, e.pos.z + Math.cos(e.yaw) * 2); } }
        if (e.t >= end) { e.state = 'walk'; e.t = 0; e.cooldown = rand(.35, .9); }
        return;
      }
      if (best < reach && e.cooldown <= 0) { e.state = 'attack'; e.t = 0; e.struck = false; env.voice(e.kind, 'attack', e.pos.x, K.size * .8, e.pos.z, 1); return; }
      if (best <= reach * .94) { e.yaw = angle(e.yaw, to, Math.min(1, dt * 6)); return; }
      // Straight at them, sliding off graves; one that stops making ground steps round for a moment.
      let heading = to;
      if (e.stuckT > .5) { heading += e.side * 1.25; if (e.stuckT > 1.5) { e.stuckT = 0; if (Math.random() < .4) e.side = -e.side; } }
      const speed = (phase === 'dawn' ? Math.max(K.speed, HORDE.speed) : K.speed) * (e.flinch > 0 ? .25 : 1) * (best > 30 ? 1.45 : 1) * rush;
      const ox = e.pos.x, oz = e.pos.z;
      e.pos.x += Math.sin(heading) * speed * dt; e.pos.z += Math.cos(heading) * speed * dt;
      if (!K.boss) layout.resolve(e.pos, K.r * .7);
      if (sepGridOn) {
        const cx = Math.floor(e.pos.x * .25), cz = Math.floor(e.pos.z * .25);
        for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
          const cell = sepGrid.get(((cx + ox + 1024) << 11) | (cz + oz + 1024));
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
      // One left far behind sinks away and comes up again nearer.
      if (best > 60 && !K.boss && phase !== 'dawn') release(e);
    }

    /* ---------- the director ---------- */
    function riser(type, target, near = 9, far = 22) {
      // A grave within sight of a survivor, preferring the ones ahead of them.
      const forward = target.yaw == null ? null : Math.atan2(-Math.sin(target.yaw), -Math.cos(target.yaw));
      let spot = null;
      for (let tries = 0; tries < 24 && !spot; tries++) {
        const a = forward != null && tries < 14 ? forward + rand(-1.1, 1.1) : rand(0, Math.PI * 2), d = rand(near, far);
        const x = target.x + Math.sin(a) * d, z = target.z + Math.cos(a) * d;
        const g = layout.grave(Math.floor(x / GRAVE.dx), Math.floor(z / GRAVE.dz));
        const px = g ? g.x : x, pz = g ? g.z + 1.15 : z;
        if (tries < 18 && !g) continue;
        if ([...enemies.values()].some(e => !e.dead && !e.K.fly && Math.hypot(e.pos.x - px, e.pos.z - pz) < 1.6)) continue;
        if (px < -EDGE || px > SIZE + EDGE || pz < -EDGE || pz > SIZE + EDGE) continue;
        spot = [px, pz];
      }
      if (!spot) spot = [target.x + rand(-8, 8), target.z - near];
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

    function direct(dt, targets) {
      if (!targets.length || !loaded) return;
      const wave = waveAt(night), plan = PLAN[wave - 1], cap = caps(wave, players, env.quality() === 'low');
      let walking = 0, flying = 0;
      for (const e of enemies.values()) if (!e.dead) { if (e.K.fly) flying++; else walking++; }
      const target = () => targets[Math.floor(Math.random() * targets.length)];
      spawnT -= dt; airT -= dt;
      if (spawnT <= 0 && walking < cap.ground) {
        spawnT = cap.every * rand(.7, 1.3);
        riser(plan.rise[Math.floor(Math.random() * plan.rise.length)], target());
      }
      if (airT <= 0 && flying < cap.air) {
        airT = rand(3, 6.5);
        flier(plan.fly[Math.floor(Math.random() * plan.fly.length)], target());
      }
      if (wave === 3 && !boss && !bossDone) {
        boss = riser('colossus', target(), 17, 24); boss.boss = false;
        boom(0, .6); bell(.4, .12); env.shake(1);
        env.banner('THE COLOSSUS', { tone: 'danger', kicker: 'Bring it down', duration: 4 });
      }
    }

    // A few each frame, spread in a spiral round the altar.
    function raiseHorde(targets) {
      for (let n = 0; n < 5 && hordeUp < HORDE.count; n++, hordeUp++) {
        const a = hordeUp * 2.39996, r = 5 + 12 * Math.sqrt((hordeUp + .5) / HORDE.count);
        const e = spawn(HORDE.rise[hordeUp % HORDE.rise.length], CENTRE.x + Math.sin(a) * r, CENTRE.z + Math.cos(a) * r, 0, nextId++);
        e.voiceT = rand(2, 60);
        const at = targets[0]; if (at) e.yaw = Math.atan2(at.x - e.pos.x, at.z - e.pos.z);
      }
    }

    /* ---------- phases ---------- */
    let announced = 0, ritual = null;
    function activate() {
      if (phase !== 'day' || !loaded) return false;
      phase = 'ritual'; clock = 0; taken = true;
      begin();
      return true;
    }
    function begin() {
      const me = env.local();
      ritual = { x: me.x, z: me.z, riser: null, beats: new Set() };
      env.onKit();
      chime(); boom(.9, .55); whoosh(220, 3.2, .35, .9, .6, 900);
      startCrackle(); startChoir();
    }
    const beat = (name, at, fn) => { if (ritual && clock >= at && !ritual.beats.has(name)) { ritual.beats.add(name); fn(); } };

    function toNight() {
      phase = 'night'; night = 0; spawnT = 1; airT = 9; announced = 0; ritual = null;
    }
    function toDawn() {
      phase = 'dawn'; dawn = 0; hordeUp = 0;
      for (const e of enemies.values()) die(e, true);
      stopSound(); boom(0, .5); bell(.8, .14); bell(3.2, .1);
      env.banner('THE COLOSSUS FALLS', { tone: 'objective', kicker: 'The sun returns · the north gate is opening', duration: 4.5 });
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

    // Spatial hash for O(N) ground-creature separation (4 m cells, reused arrays).
    const sepGrid = new Map(), sepPool = [];
    let sepGridOn = false;
    function buildSepGrid() {
      for (const arr of sepGrid.values()) { arr.length = 0; sepPool.push(arr); }
      sepGrid.clear();
      sepGridOn = enemies.size > 12;
      if (!sepGridOn) return;
      for (const e of enemies.values()) {
        if (e.dead || e.K.fly) continue;
        const k = ((Math.floor(e.pos.x * .25) + 1024) << 11) | (Math.floor(e.pos.z * .25) + 1024);
        let cell = sepGrid.get(k);
        if (!cell) { cell = sepPool.length ? sepPool.pop() : []; sepGrid.set(k, cell); }
        cell.push(e);
      }
    }

    // Who wears the full mesh: the nearest few within reach (the boss first); the rest, and all on phones, the light one.
    const lodList = [];
    function lodPass(me) {
      if (!CR) return;
      const q = env.quality(), reach = HC.farAt(q), max = HC.nearMax(q);
      lodList.length = 0;
      for (const e of enemies.values()) if (e.body.cr) { e.lodD = Math.hypot(e.pos.x - me.x, e.pos.z - me.z) - (e.K.boss ? 1e3 : 0); lodList.push(e); }
      lodList.sort((a, b) => a.lodD - b.lodD);
      for (let i = 0; i < lodList.length; i++) CR.setFar(lodList[i].body.cr, !(i < max && lodList[i].lodD < reach));
    }

    /* ---------- per frame ---------- */
    // ctx: { targets (living survivors), authoritative, viewer (camera position), local }
    let rush = 1; // creature pace from the game (a Blood Moon speeds them up)
    function update(dt, ctx) {
      if (!shown || !layout) return;
      authoritative = ctx.authoritative !== false;
      players = Math.max(1, ctx.players || 1);
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1; // a Blood Moon's pace (game.js)
      clockAll += dt;
      const me = ctx.viewer;
      watcher = ctx.local || me;
      stockUp(me);
      const q = env.quality();
      if (q !== tier && tier) {
        if (field && field.quality !== q) makeGrass(q);
        useShadow(true);
        // phones drop the ground's second meadow sample and its broad shading (the material is rebuilt once)
        if (landArr && (q === 'low') !== terrainLow) { const old = ground.material; ground.material = terrainMaterial(landArr); old.dispose(); }
      }
      if (dirty || tier !== q || Math.hypot(me.x - view.x, me.z - view.z) > 5) { tier = q; refill(me.x, me.z); }
      if (field) field.update(me.x, me.z);

      if (phase === 'ritual') {
        clock += dt;
        beat('fire', 1, () => { env.flash(); env.shake(.7); env.banner('ARMOUR ON', { tone: 'objective', kicker: 'Health restored · +100 shield', duration: 2.8 }); });
        beat('toll', 3.2, () => { bell(0, .16); bell(2.4, .13); });
        beat('dark', 7.6, () => { boom(0, .7); env.shake(.5); bell(.6, .16); env.voice('warden', 'howl', me.x, 2, me.z - 6, 1); });
        beat('banner', 8.3, () => env.banner('THE ECLIPSE', { tone: 'danger', kicker: 'The dead are rising', duration: 3.6 }));
        beat('rise', 9.2, () => {
          if (!authoritative) return;
          const at = { x: ritual.x, z: ritual.z, yaw: 0 };
          // The first of the dead rises inside the ring, the fire behind it, for the camera.
          const dx = CENTRE.x - ritual.x, dz = CENTRE.z - ritual.z, d = Math.hypot(dx, dz), ux = d > .5 ? dx / d : 0, uz = d > .5 ? dz / d : -1;
          const first = spawn('zombie', CENTRE.x + ux * 12.2, CENTRE.z + uz * 12.2, 0, nextId++);
          first.yaw = Math.atan2(-ux, -uz); ritual.riser = first;
          for (let i = 0; i < 4; i++) riser(i === 3 ? 'ghoul' : 'zombie', at, 8 + i, 16 + i);
          for (let i = 0; i < 2; i++) flier(i ? 'skull' : 'wraith', at);
        });
        if (clock >= RITUAL) toNight();
      } else if (phase === 'night') {
        night += dt;
        const wave = waveAt(night);
        if (wave !== announced) {
          announced = wave;
          if (wave > 1) { bell(0, .14); env.banner(`WAVE ${wave} OF 3`, { tone: 'danger', kicker: wave === 2 ? 'They are faster now' : 'The ground splits open', duration: 3 }); }
        }
        if (authoritative) { direct(dt, ctx.targets); if (bossDone) toDawn(); }
      } else if (phase === 'dawn') {
        const was = dawn;
        dawn += dt;
        if (authoritative && loaded && dawn >= HORDE.from) raiseHorde(ctx.targets);
        if (was < HORDE.from && dawn >= HORDE.from) { boom(0, .6); env.shake(.7); env.banner('THEY ARE NOT DONE', { tone: 'danger', kicker: 'A hundred rise at the altar', duration: 4 }); }
        if (was < HORDE.charge && dawn >= HORDE.charge) { bell(0, .18); env.shake(1); env.voice('shrieker', 'scream', CENTRE.x, 2, CENTRE.z, 1); env.banner('RUN', { tone: 'danger', kicker: 'The horde is coming', duration: 3 }); }
        if (dawn > 4 && !gateOpen) { gateOpen = true; whoosh(180, 3, .25, 0, 2, 70); env.msg('RUN', 3); }
      }

      frameN++;
      if (frameN % 6 === 0) lodPass(me);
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
            const hit = e.K.fly ? Math.hypot(flat, p.y + 1.35 - e.pos.y) < 2.4 : flat < e.K.r + (e.K.boss ? 3 : 1.7) && p.y < (e.type === 'crawler' ? .7 : 1.8);
            if (hit) env.hurt(e, e.K.dmg);
          }
        }
        e.owed = (e.owed || 0) + dt;
        if (enemies.size > 45 && !e.dead && e.state !== 'rise' && (frameN + e.id) % 3 && Math.hypot(e.pos.x - me.x, e.pos.z - me.z) > 14) continue;
        const step = e.owed; e.owed = 0;
        if (!animate(e, step)) release(e);
      }
      show_frame(dt, me, ctx);
    }

    const _fog = new THREE.Color(), _warmFog = new THREE.Color(.95, .9, .8);
    const GRADE = { contrast: 0, saturation: 1, grain: 0, vignette: 0, bloom: 0, shadow: [1, 1, 1], high: [1, 1, 1] };
    function show_frame(dt, me, ctx) {
      // How far gone the sun is: 0 afternoon, 1 totality.
      const goal = phase === 'day' ? 0 : phase === 'ritual' ? ramp(2.5, 8.2, clock) : phase === 'night' ? 1 : 1 - ramp(0, 5, dawn);
      eclipse += (goal - eclipse) * (1 - Math.exp(-dt * 4));
      const k = eclipse;
      U.k.value = ramp(.15, .95, k);
      U.glow.value = ramp(.82, 1, k) * (.92 + .08 * Math.sin(clockAll * 2.3));
      U.moon.value.set(-3.4 * (1 - ramp(0, .96, k)), .5 * (1 - ramp(0, .96, k)));
      const e = env.lights, lit = !!envSaved;
      // Night: almost no fill, so the fire, the torch and the red backlight do the drawing; the far graves are black
      // shapes against a blood horizon rather than everything washed in red. By day with the photographed sky, the sky
      // itself lights the field (image lighting) and the low sun rakes it, warm, with long shadows.
      e.hemi.color.copy(lin(0xb8cbe6)).lerp(lin(0x5a2420), k); e.hemi.groundColor.copy(lin(0x4a4430)).lerp(lin(0x080302), k);
      env.setLight(e.hemi, lit ? .1 - .02 * k : .5 - .36 * k);
      e.sun.color.copy(lin(lit ? 0xffd8ae : 0xffe6c0)).lerp(lin(0xff2c18), ramp(.3, 1, k));
      if (e.sun.castShadow && sunShade) {
        // The sun and all shadow-casting scenery are static: only re-render the 2048px shadow map when the viewer shifts or scenery refills.
        if (shadeDirty || (me.x - shadeX) ** 2 + (me.z - shadeZ) ** 2 > 2.25) {
          sunShade.follow(me.x, 0, me.z, SUN);
          e.sun.shadow.autoUpdate = false; e.sun.shadow.needsUpdate = true;
          shadeX = me.x; shadeZ = me.z; shadeDirty = false;
        }
      } else { e.sun.target.position.set(0, 0, 0); e.sun.position.copy(SUN).multiplyScalar(60); }
      const sunLevel = lit ? 1.75 - 1.4 * ramp(0, .75, k) + .3 * ramp(.85, 1, k) : .7 - .45 * ramp(0, .75, k) + .3 * ramp(.85, 1, k);
      env.setLight(e.sun, sunLevel);
      const phone = env.quality() === 'low';
      SKY.warm.value.copy(phone ? LOW_WARM : NO_WARM); SKY.curve.value = phone ? 1.16 : 1; SKY.halo.value = phone ? .3 : .1;
      if (lit) scene.environmentIntensity = (phone ? .62 : .74) * (1 - ramp(0, .8, k)) + .04;
      sunU.color.value.copy(e.sun.color).multiplyScalar(sunLevel * .5 * (1 - .6 * k));
      CANOPY.value = 1.1 * (1 - ramp(0, .6, k));
      _fog.copy(dayFog); if (phone) _fog.multiply(_warmFog);
      _fog.lerp(untone(0x1c0302), ramp(.1, .9, k));
      scene.fog.color.copy(_fog); scene.fog.density = (lit ? .0049 : .0036) + (lit ? .0095 : .0108) * k;
      farMat.color.copy(lin(0x3a3934)).lerp(lin(0x140908), k);
      RIM.value.setRGB(1.1, .12, .035).multiplyScalar(ramp(.55, 1, k));
      mistMat.opacity = .16 * ramp(.5, 1, k);
      for (const s of mists) {
        s.position.x += s.userData.drift * dt;
        if (s.position.x - me.x > 36) s.position.x -= 72; else if (me.x - s.position.x > 36) s.position.x += 72;
        if (s.position.z - me.z > 36) s.position.z -= 72; else if (me.z - s.position.z > 36) s.position.z += 72;
      }

      // The kit waits until it is taken; its light and pillar are the way in.
      kit.visible = glow.visible = beam.visible = !taken; label.visible = !taken && Math.hypot(me.x - CENTRE.x, me.z - CENTRE.z) < 8;
      label.rotation.y = Math.atan2(me.x - CENTRE.x, me.z - CENTRE.z);
      kit.rotation.y += dt * .8; kit.position.y = 1.65 + Math.sin(clockAll * 1.9) * .08;
      const away = ramp(3, 18, Math.hypot(me.x - CENTRE.x, me.z - CENTRE.z));
      glow.material.opacity = .2 + .22 * away + .08 * Math.sin(clockAll * 3.1);
      beamLevel.value = .12 + .88 * away;
      env.setLight(kitLight, taken ? 0 : .55 + .15 * Math.sin(clockAll * 3.1));

      drawFire(dt, me);
      // The game silences everything now and then; the choir and the fire come back while a survivor stands.
      if (phase !== 'day' && phase !== 'dawn' && ctx.local && !choir) { startChoir(); startCrackle(); }
      if (crackle) {
        const d = Math.abs(Math.hypot(me.x - CENTRE.x, me.z - CENTRE.z) - 15);
        crackle.g.gain.setTargetAtTime(Math.max(.004, .06 - d * .003) * (Math.random() < .12 ? 2.4 : 1), crackle.ac.currentTime, .04);
      }
      if (doors) doors.position.y += ((gateOpen ? -4.2 : 0) - doors.position.y) * Math.min(1, dt * .8);
      if (phase !== 'day') {
        ambientT -= dt;
        if (ambientT <= 0) { ambientT = rand(4, 9); const pick = Math.random(); if (pick < .35) env.voice('shrieker', 'howl', me.x + rand(-30, 30), 3, me.z + rand(-30, 30), .7); else if (pick < .6) bell(0, .05); else whoosh(rand(150, 420), 3.5, .07, 0, 5, rand(90, 600)); }
      }
    }

    // Fire: a ring racing outward round the altar, then pyres burning here and there across the graves.
    function drawFire(dt, me) {
      if (phase === 'day') { flames.count = 0; embers.count = 0; smoke.count = 0; for (const l of fireLights) env.setLight(l, 0); return; }
      const since = phase === 'ritual' ? clock - 1 : 99, grow = ramp(0, 2.6, since), radius = 3.5 + 11.8 * grow, height = ramp(0, .8, since) * (phase === 'dawn' ? 1 - ramp(0, 6, dawn) : 1);
      const low = env.quality() === 'low';
      let n = 0;
      for (let i = 0; i < RING && height > 0; i += low ? 2 : 1) {
        const f = flameAt[i], r = radius + f.jitter, x = CENTRE.x + Math.sin(f.a) * r, z = CENTRE.z + Math.cos(f.a) * r;
        const flick = .8 + .2 * Math.sin(clockAll * 7 + f.phase);
        place(x, -.06, z, Math.atan2(me.x - x, me.z - z), 1); _s.set(f.w * (low ? 1.6 : 1), f.h * height * flick * (1 + (1 - grow) * .8), 1); _m.compose(_p, _q, _s);
        flames.setMatrixAt(n++, _m);
      }
      // Pyres: fixed places on a 26 m grid, the nearest ones alight.
      if (since > 2.5) {
        pyres.length = 0;
        const gx = Math.floor(me.x / 26), gz = Math.floor(me.z / 26);
        for (let ix = gx - 2; ix <= gx + 2; ix++) for (let iz = gz - 2; iz <= gz + 2; iz++) {
          if (hash(ix, iz, 61, seed) > .42) continue;
          const x = (ix + .2 + hash(ix, iz, 62, seed) * .6) * 26, z = (iz + .2 + hash(ix, iz, 63, seed) * .6) * 26;
          if (Math.hypot(x - CENTRE.x, z - CENTRE.z) > 24) pyres.push({ x, z, d: Math.hypot(x - me.x, z - me.z) });
        }
        pyres.sort((a, b) => a.d - b.d);
        for (const p of pyres) for (let j = 0; j < 4 && n < FLAMES; j++) {
          const f = flameAt[RING + (n % (FLAMES - RING))], x = p.x + Math.sin(j * 2.2) * .35, z = p.z + Math.cos(j * 2.2) * .35;
          place(x, -.05, z, Math.atan2(me.x - x, me.z - z), 1); _s.set(1.1, (j ? 1 : 1.8) * (.85 + .15 * Math.sin(clockAll * 8 + f.phase)) * height, 1); _m.compose(_p, _q, _s);
          flames.setMatrixAt(n++, _m);
        }
      }
      flames.count = n; flames.instanceMatrix.needsUpdate = true;
      // Columns of smoke: eight round the ring, then the nearest pyres, each a train of billows.
      let m = 0;
      if (height > 0 && env.quality() !== 'low') {
        const sources = [];
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .3; sources.push([CENTRE.x + Math.sin(a) * radius, CENTRE.z + Math.cos(a) * radius]); }
        for (const p of pyres.slice(0, 6)) sources.push([p.x, p.z]);
        for (let i = 0; i < sources.length && m < SMOKE; i++) for (let j = 0; j < 6 && m < SMOKE; j++) {
          const t = (clockAll * .07 + j / 6 + i * .37) % 1, x = sources[i][0] + t * t * 7, z = sources[i][1] + t * 2.5, y = .6 + t * 15;
          place(x, y, z, Math.atan2(me.x - x, me.z - z), 1, 0, i + j * 1.3); _s.set(2.2 + t * 9, 2.2 + t * 9, 1).multiplyScalar(height); _m.compose(_p, _q, _s);
          smoke.setMatrixAt(m++, _m);
        }
      }
      smoke.count = m; smoke.instanceMatrix.needsUpdate = true;
      // Four lights: the ring's near side, its far sides, and the nearest pyre.
      const toMe = Math.atan2(me.x - CENTRE.x, me.z - CENTRE.z), flick = () => .85 + Math.random() * .3;
      [0, 2.1, -2.1].forEach((off, i) => {
        const l = fireLights[i]; l.position.set(CENTRE.x + Math.sin(toMe + off) * radius, 1.7, CENTRE.z + Math.cos(toMe + off) * radius);
        env.setLight(l, (low && i ? 0 : .85) * height * flick());
      });
      const p = pyres[0]; if (p) fireLights[3].position.set(p.x, 1.8, p.z);
      env.setLight(fireLights[3], p && since > 2.5 && !low ? 1.1 * flick() : 0);
      const count = phase === 'dawn' && dawn > 6 ? 0 : low ? 120 : EMBERS, shownK = ramp(2, 8, since + (phase === 'ritual' ? 0 : 99));
      for (let i = 0; i < count; i++) {
        const m = emberAt[i];
        m.y += m.v * dt; if (m.y > 9) { m.y = 0; m.x = rand(-22, 22); m.z = rand(-22, 22); }
        const x = me.x + m.x + Math.sin(clockAll * .7 + m.p) * .8, z = me.z + m.z + Math.cos(clockAll * .6 + m.p) * .8;
        place(x, m.y, z, Math.atan2(me.x - x, me.z - z), m.s * shownK, 0, Math.sin(m.p + clockAll * 2) * .6);
        embers.setMatrixAt(i, _m);
      }
      embers.count = count; embers.instanceMatrix.needsUpdate = true;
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
      if (e.dead) return false;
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
      if (reel && !e.K.boss && !e.K.fly && e.state === 'walk') { e.hitT = reel.getClip().duration / 1.3 * .8; e.hitNew = true; }
      const y = e.K.fly ? e.pos.y : e.K.size * .62;
      env.blood(e.pos.x, y, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      e.hp -= damage;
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
    // Host to guests, ten times a second: [phase, clock, night, dawn, gate, boss hp, [[id, kind, x, z, y, yaw, state, attacks, hp]]]
    const PHASES = ['day', 'ritual', 'night', 'dawn'];
    function frame() {
      const list = [];
      // Bodies a moment dead are left out: the guest already has them falling.
      for (const e of enemies.values()) if (!e.dead || e.t < 1.2) list.push([e.id, KIND_IDS.indexOf(e.type), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.pos.y * 10),
        Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10)]);
      return [PHASES.indexOf(phase), Math.round(clock * 10), Math.round(night * 10), Math.round(dawn * 10), gateOpen ? 1 : 0, bossDone ? 1 : 0, list.slice(0, 112)];
    }
    // ts: the host's clock when it sent the frame, in seconds (absent from an older page).
    function apply(data, ts) {
      if (!Array.isArray(data) || !Array.isArray(data[6])) return;
      const next = PHASES[data[0]]; if (!next) return;
      if (next !== phase) {
        const was = phase; phase = next;
        if (was === 'day') { taken = true; begin(); }
        if (next === 'night') { ritual = null; announced = 0; }
        if (next === 'dawn') { dawn = 0; stopSound(); env.banner('THE COLOSSUS FALLS', { tone: 'objective', kicker: 'The sun returns · the north gate is opening', duration: 4.5 }); bell(.5, .14); }
      }
      const num = v => Number.isFinite(v) ? v : 0;
      if (phase === 'ritual' && Math.abs(clock - num(data[1]) / 10) > .6) clock = num(data[1]) / 10;
      if (phase === 'night') night = num(data[2]) / 10;
      if (phase === 'dawn') dawn = Math.max(dawn, num(data[3]) / 10);
      gateOpen = !!data[4]; bossDone = !!data[5];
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
          if (type === 'colossus') boss = e;
        }
        reckonFrame(e, x / 10, z / 10, ts);
        e.tx = x / 10; e.tz = z / 10; e.ty = y / 10; e.tyaw = yaw / 100; e.attackN = attacks; e.hp = hp / 10;
        if (state === 'dead') {
          if (!e.dead) { const mine = clockAll - e.hitAt < 1.6; die(e); if (mine) env.onKill(e, false); }
        } else if (state !== e.state && !e.dead) { e.state = state; e.t = 0; }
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
        e.hp -= extra; e.flinch = Math.min(.22, e.flinch + extra * .05); e.kv -= Math.min(4, 1 + extra);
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
    function clearEnemies() { for (const e of [...enemies.values()]) release(e); boss = null; }
    function build(worldSeed) {
      clearEnemies(); stopSound();
      seed = worldSeed | 0 || 1;
      layout = create_layout(seed);
      bakeGround();
      phase = 'day'; clock = night = dawn = 0; gateOpen = false; eclipse = 0; bossDone = false; taken = false; ritual = null; nextId = 1; hordeUp = 0;
      dealt.clear(); applied.clear(); baseline = false; for (const m of mounds) m.visible = false;
      if (doors) doors.position.y = 0;
      view.x = view.z = 1e9; dirty = true;
      if (loaded) furnish();
      load();
      return layout;
    }
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) { scene.add(group); env.sky.material = skyMat; env.lights.sun.visible = true; dirty = true; useEnvironment(true); useShadow(true); }
      else { scene.remove(group); clearEnemies(); stopSound(); useEnvironment(false); useShadow(false); }
    }

    return {
      load, build, update, camera, bodyBlocks, frameHead, trace, hit, laser, frame, apply, report, applyHits, adopt, activate, clearEnemies, prewarm,
      show: () => setShown(true), hide: () => setShown(false), stopSound,
      resolve: (p, r) => layout && layout.resolve(p, r),
      blocks: (x, y, z) => !!layout && layout.blocks(x, y, z),
      // The game sets the sky and moonlight for every floor it enters; this takes them back.
      keepSky() { if (shown) { env.sky.material = skyMat; env.lights.sun.visible = true; useEnvironment(true); } },
      // slack: how much further a partner may seem to be (their position reaches the host a little late).
      canTake(p, slack = 0) { return phase === 'day' && Math.hypot(p.x - CENTRE.x, p.z - CENTRE.z) < 4.4 + slack; },
      escaped(p) { return gateOpen && Math.abs(p.x - GATE.x) < 2.4 && p.z < GATE.z - .5 && p.z > GATE.z - 9; },
      get loaded() { return loaded; },
      get phase() { return phase; },
      // How far the eclipse has gone (0 afternoon .. 1 totality): the art direction's look follows it (looks.js).
      get darkness() { return eclipse; },
      get cinematic() { return phase === 'ritual'; },
      get gateOpen() { return gateOpen; },
      enemies: () => enemies.values(),
      // The film look for the post pipeline: a cleaner afternoon, then a hard, drained, grainy night.
      grade() {
        const k = eclipse, g = GRADE;
        g.contrast = .27 + .17 * k; g.saturation = .92 - .1 * k; g.grain = .32 + .2 * k; g.vignette = .48 + .26 * k; g.bloom = .55 + .35 * k;
        g.shadow[0] = .93 - .07 * k; g.shadow[1] = .97 - .08 * k; g.shadow[2] = 1.05 - .03 * k;
        g.high[0] = 1.07 + .05 * k; g.high[1] = 1 - .05 * k; g.high[2] = .88 - .06 * k;
        return g;
      },
      status(p) {
        let alive = 0, nearest = 99;
        for (const e of enemies.values()) if (!e.dead) { alive++; nearest = Math.min(nearest, Math.hypot(e.pos.x - p.x, e.pos.z - p.z)); }
        return { phase, loaded, models: loadedCount, wave: waveAt(night), left: Math.max(0, Math.ceil((WAVES[waveAt(night)] || WAVES[2]) - night)), alive, nearest, gateOpen,
          toKit: Math.hypot(p.x - CENTRE.x, p.z - CENTRE.z), toGate: Math.hypot(p.x - GATE.x, p.z - GATE.z),
          horde: phase === 'dawn' ? Math.max(0, Math.ceil(HORDE.charge - dawn)) : 0,
          boss: boss && !boss.dead ? { hp: Math.max(0, boss.hp), max: boss.maxHp } : null };
      },
      // A survivor coming back to a level already survived: the Colossus is down, the horde has gone through, the sun is
      // up and the north gate stands open. Nothing hunts here any more.
      settle() {
        clearEnemies(); stopSound();
        phase = 'dawn'; taken = true; bossDone = true; gateOpen = true; eclipse = 0; ritual = null;
        hordeUp = HORDE.count; dawn = HORDE.charge + 60; night = 0; clock = 0;
        if (doors) doors.position.y = -4.2;
        dirty = true;
      },
      // The stair-head just behind the start, down to B1: within reach of a survivor who walks back to it.
      // Not while the ritual or the night is on: the dead do not let anyone leave that way once it has begun.
      atBack(p, slack = 0) { return (phase === 'day' || gateOpen) && Math.hypot(p.x - BACK.x, p.z - BACK.z) < 2.2 + slack; },
      // QA only: jump the clock.
      skip(seconds) { if (phase === 'ritual') clock += seconds; else if (phase === 'night') night += seconds; else if (phase === 'dawn') dawn += seconds; },
      debug: { riser: (type, target, a, b) => riser(type, target, a, b), flier: (type, target) => flier(type, target) }
    };
  }

  return { SIZE, CENTRE, START, GATE, BACK, EDGE, GRAVE, AVENUE, LANE, LANE_HALF, DENSITY, onRoad, GRAVES, RITUAL, WAVES, ARMOR, HORDE, KINDS, KIND_IDS, modelFor, layout: create_layout, absorb, waveAt, caps, hash, create };
});
