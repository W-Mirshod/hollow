// The Hollow: The Last Train. Out of the dead town on the night train north, the last one: six cars of sleeping
// passengers, a dining car laid for a dinner nobody finished, a mail van stacked with crates and an engine whose
// driver is dead at the brake. The train does not stop. Something got on at the back.
// The way through, in stages: find the conductor's key in the sleepers; throw the galley breaker to bring the lights
// back (and wake everything behind you); reach the cab, where the brake will not hold; run back and uncouple the dead
// carriages while the Conductor comes down the corridor with his lantern; then stop the train at Cathedral Halt with
// the brake, by the distant signal, and step off onto the platform. Miss the halt and you ride on to the next one.
// The top half is pure rules (the train's plan, collision, sight, the brake) and runs in node for tests/train.test.js;
// create() builds the train, the night outside, the passengers and the sound on the game's own scene.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowTrain = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  // The train runs north along z (the engine at z ~2, the tail at z ~101), down the middle of the game's 35 x 35 grid
  // of 3 m cells. x is across the train: X0 the west wall, X1 the east wall (the platform side).
  const N = 35, CELL = 3, H = 2.6;
  const XC = 52.5, HALF = 1.6, X0 = XC - HALF, X1 = XC + HALF, DOOR = .55;
  const CARS = Object.freeze([
    Object.freeze({ id: 'engine', name: 'THE ENGINE', z0: 2, z1: 10 }),
    Object.freeze({ id: 'tender', name: 'THE TENDER', z0: 10.8, z1: 17.6 }),
    Object.freeze({ id: 'mail', name: 'THE MAIL VAN', z0: 18.4, z1: 34.6 }),
    Object.freeze({ id: 'dining', name: 'THE DINING CAR', z0: 35.4, z1: 51.6 }),
    Object.freeze({ id: 'kestrel', name: 'SLEEPER · KESTREL', z0: 52.4, z1: 70.6 }),
    Object.freeze({ id: 'wren', name: 'SLEEPER · WREN', z0: 71.4, z1: 89.6 }),
    Object.freeze({ id: 'brake', name: 'THE GUARD’S VAN', z0: 90.4, z1: 97.6 })
  ]);
  const BOILER = 6.2;                    // the cab's front: the boiler's backhead
  const TAIL = 100.6;                    // the end of the rear platform (its railing)
  const CUT = 51.6;                      // where the train ends once the dead carriages are uncoupled
  const REAR_CAR = 4;                    // the first car that falls away with the coupling
  // Doors in the cars' front walls between the cars (gangway i joins car i to car i + 1). lock: 'power' opens with the
  // lights, 'key' with the conductor's key.
  const DOORS = Object.freeze([
    Object.freeze({ i: 1, z: 18.4, lock: null }),
    Object.freeze({ i: 2, z: 35.4, lock: 'power' }),
    Object.freeze({ i: 3, z: 52.4, lock: 'key' }),
    Object.freeze({ i: 4, z: 71.4, lock: null }),
    Object.freeze({ i: 5, z: 90.4, lock: null })
  ]);
  // The stages of the level, in order.
  const STAGES = Object.freeze(['key', 'power', 'engine', 'uncouple', 'brake', 'off']);
  const STAGE = Object.freeze({ KEY: 0, POWER: 1, ENGINE: 2, UNCOUPLE: 3, BRAKE: 4, OFF: 5 });
  const COUPLING = Object.freeze({ x: 53.55, z: 51.15 });
  const BREAKER = Object.freeze({ x: 53.5, z: 35.95 });
  const BRAKE = Object.freeze({ x: 51.55, z: 7.3 });
  const CAB_DOOR = Object.freeze({ z0: 7.1, z1: 8.7, z: 7.9 });
  const PLATFORM = Object.freeze({ x0: X1, x1: 61, z0: .6, z1: 45.5 });
  const EXIT = Object.freeze({ x0: 56.6, x1: 60.4, z: 2.2 });            // the halt's way out (north end of the platform)
  const RAMP = Object.freeze({ x0: 56, x1: 60.6, z: 43.6 });             // the ramp down to the line (south end)
  const START = Object.freeze({ x: XC, z: 99.3, yaw: 0 });               // on the rear platform, jumped aboard
  const BACK_ENTRY = Object.freeze({ x: 58.4, z: 4.6, yaw: Math.PI });   // back from the level after: at the way out
  const RAMP_ENTRY = Object.freeze({ x: 58.3, z: 41.2, yaw: 0 });        // up the ramp again from the level before
  const GUNS = Object.freeze([
    Object.freeze({ id: 'marksman', name: 'M24 · Marksman rifle', x: 51.35, z: 32.9, y: .78, car: 2, lock: 'eclipse-shard' }),
    Object.freeze({ id: 'magnum', name: '.44 · Revolver', x: 53.75, z: 93.1, y: .9, car: 6 })
  ]);
  // Ammunition boxes and laser charges (x, z).
  const AMMO = Object.freeze([[52.2, 96.5], [53.6, 80.2], [53.6, 62.1], [52.4, 45.1], [53.5, 29.3], [51.6, 19.7], [52.5, 8.9], [51.9, 36.9]]
    .map(([x, z]) => Object.freeze({ x, z })));
  const LASERS = Object.freeze([[53.6, 76.4], [52.5, 42.4], [52.5, 13.9]].map(([x, z]) => Object.freeze({ x, z })));

  // The track. The train cruises at SPEED; the brake takes BRAKING m/s off a second. A station stands DISTANCE ahead of
  // the cab when the brake stage begins; stopped within WINDOW metres of it, the train is at the platform.
  const TRACK = Object.freeze({ SPEED: 24, BRAKING: 1.1, PULL: .35, DISTANCE: 1150, WINDOW: Object.freeze([-35, 25]), NEXT: 1350, REF_Z: CAB_DOOR.z,
    TUNNEL_EVERY: 1900, TUNNEL_AT: 520, TUNNEL_LENGTH: 260, JOINT: 18 });
  // The first halt stands above the cathedral where L5 begins; overrun it and the train runs on to the others.
  const HALTS = Object.freeze(['CATHEDRAL HALT', 'HOLLOW END', 'SALT MARSH', 'THE LAST STOP']);
  // The levels are one journey: the survivor boards at the old siding where L3 (Blood Eclipse) ends, carries the
  // conductor's key on to L5 (it opens the cathedral gate), and a shard of the red eclipse brought from L3 opens the
  // strongroom cage in the mail van. These are the ids of those carried things (the game's kit items).
  const KEY_ITEM = 'conductor-key', SHARD_ITEM = 'eclipse-shard', SIDING = 'ECLIPSE SIDING';
  const UNCOUPLE_TIME = 7, BREAKER_TIME = 2.5;
  const NOISE = Object.freeze({ shot: 22, run: 6, walk: 3, door: 9, breaker: 60, lever: 40, brake: 30, laser: 18 });

  const PASSENGER = Object.freeze({ name: 'Passenger', hp: 4.5, walk: 1.35, chase: 2.7, reach: 1.15, damage: 18, cooldown: 1.3, radius: .36, height: 1.8, head: 1.6, rise: 1.4 });
  const CRAWLER = Object.freeze({ name: 'Crawling thing', hp: 3.5, chase: 4.6, reach: 1.05, damage: 12, cooldown: 1.1, radius: .45, height: .9, head: .55, rise: .9 });
  const CONDUCTOR = Object.freeze({ name: 'The Conductor', hp: 45, walk: 1.9, hunt: 4.4, reach: 1.6, damage: 52, cooldown: 1.8, radius: .52, height: 2.35, head: 2.1, down: 14, hearing: 22, sight: 15 });
  const KINDS = Object.freeze({ passenger: PASSENGER, crawler: CRAWLER, conductor: CONDUCTOR });
  const STATES = Object.freeze(['sleep', 'rise', 'chase', 'roam', 'attack', 'down', 'climb', 'hunt']);
  const TYPES = Object.freeze(['passenger', 'crawler', 'conductor']);

  // A seeded stream (mulberry32): the same seed builds the same train for every survivor in a co-op round.
  function stream(seed) {
    let a = (seed | 0) || 1;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // The twelve sleeping compartments, Kestrel's six (front to back) then Wren's. Each opens off the east corridor.
  const COMPARTMENTS = Object.freeze((() => {
    const out = [];
    for (const ci of [4, 5]) {
      const car = CARS[ci], za = car.z0 + 1.4, len = (car.z1 - car.z0 - 2.8) / 6;
      for (let k = 0; k < 6; k++) out.push(Object.freeze({ i: out.length, car: ci, n: k + 1, x0: X0, x1: 52.95, z0: za + k * len, z1: za + (k + 1) * len, doorZ: za + (k + .5) * len }));
    }
    return out;
  })());
  // What is in each compartment for this seed: the conductor (with his key) lies in one of the compartments far from
  // the rear door; passengers sleep in four others; the rest are empty, or hold supplies.
  function stock(seed) {
    const r = stream((seed | 0) ^ 0x5eed), out = new Array(12).fill('empty');
    const keyAt = [1, 2, 3, 4, 5, 7][Math.floor(r() * 6)];
    out[keyAt] = 'key';
    const free = () => { let i; do { i = Math.floor(r() * 12); } while (out[i] !== 'empty'); return i; };
    for (let k = 0; k < 4; k++) out[free()] = 'sleeper';
    for (let k = 0; k < 2; k++) out[free()] = 'bag';
    return out;
  }

  // The fixed solids, as boxes {x0, x1, z0, z1, h, car, kind}: end walls with their door gaps, the sleeper corridors and
  // partitions, berths, tables and benches, the galley, crates, the guard's van fittings, the tender's coal and the
  // gangways' bellows.
  function buildBoxes() {
    const b = [];
    const carOf = z => { for (let i = CARS.length - 1; i >= 0; i--) if (z >= CARS[i].z0 - .5) return i; return 0; };
    const add = (x0, x1, z0, z1, h = H + .2, kind = 'wall') => b.push(Object.freeze({ x0, x1, z0, z1, h, kind, car: carOf((z0 + z1) / 2) }));
    const end = z => { add(X0 - .2, XC - DOOR, z - .07, z + .07); add(XC + DOOR, X1 + .2, z - .07, z + .07); };
    // gangways: bellows narrow the way between the cars
    for (let i = 0; i < CARS.length - 1; i++) { const z0 = CARS[i].z1, z1 = CARS[i + 1].z0; add(X0 - .2, XC - .62, z0, z1); add(XC + .62, X1 + .2, z0, z1); }
    // the tender: coal heaped either side of a footway
    add(X0 - .2, XC - .82, 10.8, 17.6, 1.05, 'coal'); add(XC + .82, X1 + .2, 10.8, 17.6, 1.05, 'coal');
    // the mail van: three stacks of crates, a coffin, sorting racks
    end(18.4); end(34.6);
    add(X0, 52.35, 21, 23, 1.95, 'crate'); add(52.65, X1, 25, 27, 1.95, 'crate'); add(X0, 52.35, 29, 31, 1.95, 'crate');
    add(X0, X0 + .62, 32.0, 34.2, .72, 'coffin'); add(X1 - .32, X1, 19.2, 23.6, 2, 'rack'); add(X1 - .32, X1, 28.2, 33.8, 2, 'rack');
    // the dining car: the galley at the front, behind a partition, then the tables
    end(35.4); end(40.2); end(51.6);
    add(X0, X0 + .62, 35.6, 40.0, .95, 'counter'); add(X1 - .62, X1, 36.7, 40.0, .95, 'counter');
    for (const zc of [41.6, 43.8, 46.0, 48.2]) for (const [a, c] of [[X0, X0 + .92], [X1 - .92, X1]]) {
      add(a, c, zc - .42, zc + .42, .78, 'table'); add(a, c, zc - 1.05, zc - .7, 1.05, 'seat'); add(a, c, zc + .7, zc + 1.05, 1.05, 'seat');
    }
    // the sleepers: a corridor down the east side, six compartments off it, a vestibule at each end
    for (const ci of [4, 5]) {
      const car = CARS[ci];
      end(car.z0); end(car.z1);
      const cs = COMPARTMENTS.filter(c => c.car === ci);
      let z = cs[0].z0;
      for (const c of cs) { add(52.9, 53.0, z, c.doorZ - .42); z = c.doorZ + .42; add(X0, 53.0, c.z0 - .04, c.z0 + .04); add(X0, X0 + .7, c.z0 + .08, c.z1 - .08, .52, 'berth'); }
      add(52.9, 53.0, z, cs[5].z1); add(X0, 53.0, cs[5].z1 - .04, cs[5].z1 + .04);
    }
    // the guard's van: stove, desk, the hand-brake column
    end(90.4); end(97.6);
    add(X0, X0 + .62, 90.9, 91.7, 1.2, 'stove'); add(X1 - .72, X1, 92.4, 93.8, .86, 'desk'); add(X1 - .5, X1 - .14, 96.7, 97.4, 1.25, 'wheel');
    // the cab: the fireman's seat and the driver's
    add(X1 - .65, X1, 8.9, 9.7, .6, 'seat'); add(X0, X0 + .6, 8.9, 9.7, .6, 'seat');
    return Object.freeze(b);
  }
  const BOXES = buildBoxes();
  // Boxes by 2 m slice of z, for quick lookups.
  const SLICE = 2, SLICES = Math.ceil(110 / SLICE);
  const BUCKETS = (() => {
    const out = Array.from({ length: SLICES }, () => []);
    for (const bx of BOXES) for (let s = Math.max(0, Math.floor((bx.z0 - 1) / SLICE)); s <= Math.min(SLICES - 1, Math.floor((bx.z1 + 1) / SLICE)); s++) out[s].push(bx);
    return out;
  })();
  const near = z => BUCKETS[Math.max(0, Math.min(SLICES - 1, Math.floor(z / SLICE)))];
  const carAt = z => { for (let i = CARS.length - 1; i >= 0; i--) if (z >= CARS[i].z0 - .4) return i; return 0; };
  const compAt = (x, z) => { if (x > 52.95 || x < X0) return -1; for (const c of COMPARTMENTS) if (z > c.z0 && z < c.z1) return c.i; return -1; };

  // The state the rules read: {doors: [open 0..1 per DOORS], comps: [open 0..1 per compartment], rear: still coupled,
  // stopped: at a platform, unlocked: {key, power}}.
  const defaultState = () => ({ doors: [0, 0, 0, 0, 0], comps: new Array(12).fill(0), rear: true, stopped: false });
  function doorBox(i) { const d = DOORS[i]; return { x0: XC - DOOR, x1: XC + DOOR, z0: d.z - .05, z1: d.z + .05, h: H + .2 }; }
  function compDoorBox(i) { const c = COMPARTMENTS[i]; return { x0: 52.9, x1: 53.0, z0: c.doorZ - .42, z1: c.doorZ + .42, h: H + .2 }; }
  // Where a point is: 'platform', 'train' or null (nowhere one can stand).
  function onPlatform(st, x, z) { return !!st && st.stopped && x > X1 + .02 && x < PLATFORM.x1 && z > PLATFORM.z0 - 1 && z < PLATFORM.z1 + 1.5; }
  function inTrainBounds(st, x, z) {
    const tail = st && !st.rear ? CUT : TAIL + .7;
    return z > BOILER && z < tail && x > X0 - .01 && x < X1 + .01;
  }
  function pushBox(p, r, bx) {
    const nx = Math.max(bx.x0, Math.min(bx.x1, p.x)), nz = Math.max(bx.z0, Math.min(bx.z1, p.z)), ex = p.x - nx, ez = p.z - nz, d = Math.hypot(ex, ez);
    if (d >= r) return;
    if (d > 1e-6) { p.x = nx + ex / d * r; p.z = nz + ez / d * r; return; }
    const out = [[p.x - bx.x0, -1, 0], [bx.x1 - p.x, 1, 0], [p.z - bx.z0, 0, -1], [bx.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0];
    p.x += out[1] * (out[0] + r); p.z += out[2] * (out[0] + r);
  }
  // A circle of radius r pushed back into where it may stand (in place). Returns p.
  function resolve(st, p, r) {
    st = st || defaultState();
    for (let it = 0; it < 3; it++) {
      if (onPlatform(st, p.x, p.z) && !(p.z > CAB_DOOR.z0 && p.z < CAB_DOOR.z1 && p.x < X1 + r)) {
        p.x = Math.min(PLATFORM.x1 - r, Math.max(X1 + r, p.x));
        p.z = Math.max(PLATFORM.z0, Math.min(PLATFORM.z1 + 1, p.z));
        // the station building along the back of the platform at its north end
        pushBox(p, r, { x0: 59.4, x1: 62, z0: 4, z1: 13 });
        continue;
      }
      const tail = st.rear ? (Math.abs(p.x - XC) < .55 ? TAIL + .7 : TAIL) : CUT;
      const door = st.stopped && p.z > CAB_DOOR.z0 + r * .5 && p.z < CAB_DOOR.z1 - r * .5;
      p.x = Math.max(X0 + r, Math.min(door ? PLATFORM.x1 - r : X1 - r, p.x));
      p.z = Math.max(BOILER + r, Math.min(tail - r, p.z));
      for (const bx of near(p.z)) if (st.rear || bx.car < REAR_CAR) pushBox(p, r, bx);
      for (let i = 0; i < DOORS.length; i++) if ((st.doors[i] || 0) < .6 && Math.abs(p.z - DOORS[i].z) < r + .3) pushBox(p, r, doorBox(i));
      for (let i = 0; i < 12; i++) if ((st.comps[i] || 0) < .6 && Math.abs(p.z - COMPARTMENTS[i].doorZ) < r + .6) pushBox(p, r, compDoorBox(i));
    }
    return p;
  }
  // Is (x, y, z) solid for a bullet or a glance?
  function blocks(st, x, y, z) {
    st = st || defaultState();
    if (y < 0) return true;
    if (onPlatform(st, x, z)) return y < 3.6 && x > 59.4 && z > 4 && z < 13;
    if (z > (st.rear ? TAIL : CUT) || z < BOILER - 30) return false;   // open air past the tail
    const tender = z > CARS[1].z0 && z < CARS[1].z1;
    if (!tender && y > H) return true;
    if (z < BOILER) return true;
    if (x < X0 || x > X1) return !(st.stopped && z > CAB_DOOR.z0 && z < CAB_DOOR.z1 && y < 2.1);
    for (const bx of near(z)) if ((st.rear || bx.car < REAR_CAR) && y < bx.h && x >= bx.x0 && x <= bx.x1 && z >= bx.z0 && z <= bx.z1) return true;
    for (let i = 0; i < DOORS.length; i++) { const d = DOORS[i]; if ((st.doors[i] || 0) < .6 && Math.abs(z - d.z) < .06 && Math.abs(x - XC) < DOOR) return true; }
    for (let i = 0; i < 12; i++) { const c = COMPARTMENTS[i]; if ((st.comps[i] || 0) < .6 && x >= 52.9 && x <= 53 && Math.abs(z - c.doorZ) < .42) return true; }
    return false;
  }
  // A clear line at chest height between a and b (tables and berths do not hide anyone; crates and walls do).
  function clear(st, ax, az, bx, bz, y = 1.45) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / .25));
    for (let i = 1; i < steps; i++) { const k = i / steps; if (blocks(st, ax + (bx - ax) * k, y, az + (bz - az) * k)) return false; }
    return true;
  }
  // The way down the train: x along the walkway for any z (the sleepers' corridor, round the crates, the aisle).
  const SPINE = Object.freeze([[XC, 6.4], [XC, 18.4], [53.32, 20.2], [53.32, 23.8], [51.7, 24.25], [51.7, 27.75], [53.32, 28.2], [53.32, 31.8], [XC, 33.6],
    [XC, 53.1], [53.55, 53.9], [53.55, 69.1], [XC, 69.9], [XC, 72.1], [53.55, 72.9], [53.55, 88.1], [XC, 88.9], [XC, TAIL]].map(v => Object.freeze(v)));
  function spineX(z) {
    if (z <= SPINE[0][1]) return SPINE[0][0];
    for (let i = 1; i < SPINE.length; i++) { const [x1, z1] = SPINE[i], [x0, z0] = SPINE[i - 1]; if (z <= z1) return z1 > z0 ? x0 + (x1 - x0) * (z - z0) / (z1 - z0) : x1; }
    return SPINE[SPINE.length - 1][0];
  }
  // The rooms off the walkway, for paths: a compartment, or the platform once the train has stopped. door: the point in
  // the doorway's mouth on the walkway side; inside: a step in.
  function roomOf(st, x, z) { if (onPlatform(st, x, z) && x > X1 + .25) return 'P'; const c = compAt(x, z); return c >= 0 ? c : null; }
  function roomDoor(room) {
    if (room === 'P') return { door: { x: X1 - .55, z: CAB_DOOR.z }, inside: { x: X1 + .9, z: CAB_DOOR.z } };
    const c = COMPARTMENTS[room]; return { door: { x: 53.5, z: c.doorZ }, inside: { x: 52.3, z: c.doorZ } };
  }
  // Where a body at p walking to target t should head next (a point to walk straight to).
  function pathStep(st, p, t) {
    const rp = roomOf(st, p.x, p.z), rt = roomOf(st, t.x, t.z);
    if (rp !== null && rp !== rt) { const d = roomDoor(rp); return Math.hypot(p.x - d.inside.x, p.z - d.inside.z) > .7 && rp !== 'P' ? (p.x < 52.6 ? d.inside : d.door) : d.door; }
    if (rt !== null && rp !== rt) {
      const d = roomDoor(rt);
      if (Math.abs(p.z - d.door.z) < .55) return d.inside;
      if (clear(st, p.x, p.z, d.door.x, d.door.z)) return d.door;
      const z2 = p.z + Math.sign(d.door.z - p.z) * Math.min(1.6, Math.abs(d.door.z - p.z));
      return { x: spineX(z2), z: z2 };
    }
    if (clear(st, p.x, p.z, t.x, t.z)) return t;
    const z2 = p.z + Math.sign(t.z - p.z) * Math.min(1.6, Math.abs(t.z - p.z) + .01);
    return { x: spineX(z2), z: z2 };
  }
  // The brake: metres to a stop from v m/s; whether the train is at the platform when stopped `distance` metres short
  // of the halt (negative: past it).
  const stopDistance = v => v * v / (2 * TRACK.BRAKING);
  const atPlatform = distance => distance >= TRACK.WINDOW[0] && distance <= TRACK.WINDOW[1];
  const overran = distance => distance < TRACK.WINDOW[0] - 25;
  // Is track position `pos` inside a tunnel? (tunnels repeat every TUNNEL_EVERY metres.)
  const tunnelAt = pos => { const k = ((pos - TRACK.TUNNEL_AT) % TRACK.TUNNEL_EVERY + TRACK.TUNNEL_EVERY) % TRACK.TUNNEL_EVERY; return k < TRACK.TUNNEL_LENGTH; };
  // A halt never stands in a tunnel: the first track position at or after `pos` with no tunnel within 160 m of it.
  const clearOfTunnels = pos => { for (let i = 0; i < 80; i++) { let near = false; for (let d = -160; d <= 160; d += 20) if (tunnelAt(pos + d)) { near = true; break; } if (!near) return pos; pos += 40; } return pos; };
  // Where the level is left: 'forward' through the halt's way out, 'back' off the rear platform (while the train still
  // has its tail) or down the ramp at the platform's south end; or null.
  function leaving(st, p) {
    if (!p) return null;
    if (st.stopped && p.x > EXIT.x0 && p.x < EXIT.x1 && p.z < EXIT.z) return 'forward';
    if (st.stopped && p.x > RAMP.x0 && p.x < RAMP.x1 && p.z > RAMP.z) return 'back';
    if (st.rear && p.z > TAIL + .25 && Math.abs(p.x - XC) < .6) return 'back';
    return null;
  }
  // The game's grid (1: solid): the cells under the train are open, the platform's once the train stands at it.
  function grid(st) {
    const g = Array.from({ length: N }, () => new Array(N).fill(1));
    const tail = st && !st.rear ? CUT : TAIL;
    for (let cz = Math.floor(BOILER / CELL); cz <= Math.min(N - 1, Math.floor(tail / CELL)); cz++) for (let cx = 16; cx <= 18; cx++) g[cz][cx] = 0;
    if (st && st.stopped) for (let cz = 0; cz <= Math.floor(PLATFORM.z1 / CELL); cz++) for (let cx = 18; cx <= 20; cx++) g[cz][cx] = 0;
    return g;
  }
  const near2 = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
  const canKey = (st, p, comp, slack = 0) => comp >= 0 && (st.comps[comp] || 0) > .5 && near2(p, { x: 51.95, z: COMPARTMENTS[comp].doorZ }, 1.7 + slack);
  const canBreaker = (p, slack = 0) => near2(p, BREAKER, 1.5 + slack);
  const canLever = (p, slack = 0) => near2(p, COUPLING, 1.7 + slack);
  const canBrake = (p, slack = 0) => near2(p, BRAKE, 1.6 + slack);
  const canComp = (p, i, slack = 0) => near2(p, { x: 53.4, z: COMPARTMENTS[i].doorZ }, 1.25 + slack);

  /* ================================================================ the world */
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  // The creature files (eclipse's): the frames of each clip in the one take, at 30 a second.
  const RIGS = Object.freeze({
    passenger: { file: 'zombie', src: 2.6, clips: { idle: [.4, 4.2], walk: [4.55, 7.0] } },
    crawler: { file: 'crawler', src: 1.5, clips: { walk: [0, 5.1] } },
    conductor: { file: 'ghoul', src: 3.15, clips: { idle: [.7, 4.6], walk: [29.46, 30.24], attack: [9.8, 10.85], hit: [7.0, 7.65], death: [8.85, 9.62] } }
  });

  function create(env) {
    const THREE = env.THREE, scene = env.scene;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    const makeCanvas = env.canvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
    const low = () => !!(env.quality && env.quality() === 'low');

    const group = new THREE.Group(); group.name = 'train';
    const front = new THREE.Group(), rear = new THREE.Group(), outside = new THREE.Group();
    group.add(front, rear, outside);
    let shown = false, authoritative = true, players = 1, seed = 1, entered = 'start', guestBuild = false;
    let stage = 0, power = false, keyTaken = false, breakerT = 0, lever = 0, braking = false, stopped = false, rearOn = true, rearOff = 0;
    let boardAt = -1e9, speed = TRACK.SPEED, track = 0, halt = 0, haltAt = Infinity, junctionAt = -1e9, clock = 0, frameN = 0, nextId = 1;
    let brakeFails = 0, creep = 0, spawnT = 20, faceT = 18, roofT = 25, paT = 0, verdictShown = '';
    const st = defaultState();
    let contents = stock(1);
    const enemies = [], dealt = new Map(), applied = new Map(), shotSeen = new Map(), heard = [];
    let conductor = null, lastTargets = [], torchK = 1;
    // The creepier creatures (creature-ai.js): stop-motion, stillness under a torch, eyes in the beam, the sleeper who is
    // suddenly standing in the aisle behind you.
    const CAI = typeof self !== 'undefined' && self.HollowCreatureAI && self.HollowCreatureAI.createDread ? self.HollowCreatureAI : null;
    const dread = CAI ? CAI.createDread(THREE) : null;
    const creepy = () => !env.creepy || !!env.creepy();
    const sees = (ax, az, bx, bz) => clear(st, ax, az, bx, bz, 1.5);
    const EYES = Object.freeze({
      passenger: Object.freeze({ at: [.045, 0, .08], size: .055, color: 0xe4ecd6 }),
      crawler: Object.freeze({ at: [.05, 0, .12], size: .05, color: 0xd6f2c4 }),
      conductor: Object.freeze({ at: [.06, 0, .1], size: .07, color: 0xffd98a })
    });
    let behindT = 40, behindN = 0;
    // Is anyone looking at e right now (in front of them, in reach of the torch or close in the dark, nothing between)?
    const lookedAt = (e, list, torchOnly) => list.some(t => !t.hidden && (!torchOnly || t.torch) && CAI.looking(t.x, t.z, t.yaw || 0, !!t.torch, e.pos.x, e.pos.z) && clear(st, t.x, t.z, e.pos.x, e.pos.z, 1.5));

    /* ---------- textures, drawn once ---------- */
    function tex(c, repeat, srgb) {
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    }
    const canvas = (w, h) => { const c = makeCanvas(w, h); return [c, c.getContext('2d')]; };
    function speckle(ctx, w, h, amt) {
      const img = ctx.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      ctx.putImageData(img, 0, 0);
    }
    const blob = (ctx, x, y, r, inner, outer) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, inner); g.addColorStop(1, outer); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    // Mahogany panelling: framed panels, the grain running up them, the varnish worn where hands went.
    function woodTex() {
      const [c, x] = canvas(512, 512);
      x.fillStyle = '#4a2416'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) { const px = rand(0, 512), w = rand(1, 3); x.strokeStyle = `rgba(${Math.random() < .5 ? '20,8,4' : '110,60,36'},${rand(.06, .22)})`; x.lineWidth = w; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + rand(-8, 8), 170, px + rand(-8, 8), 340, px + rand(-6, 6), 512); x.stroke(); }
      for (const [y0, y1] of [[18, 236], [276, 494]]) for (const [x0, x1] of [[18, 236], [276, 494]]) {
        x.strokeStyle = 'rgba(18,6,2,.75)'; x.lineWidth = 6; x.strokeRect(x0, y0, x1 - x0, y1 - y0);
        x.strokeStyle = 'rgba(160,96,58,.28)'; x.lineWidth = 2; x.strokeRect(x0 + 5, y0 + 5, x1 - x0 - 10, y1 - y0 - 10);
      }
      for (let i = 0; i < 14; i++) blob(x, rand(0, 512), rand(0, 512), rand(20, 70), 'rgba(10,4,2,.35)', 'rgba(10,4,2,0)');
      speckle(x, 512, 512, 14);
      return tex(c);
    }
    function velvetTex(base, line) {
      const [c, x] = canvas(256, 256);
      x.fillStyle = base; x.fillRect(0, 0, 256, 256);
      x.strokeStyle = line; x.lineWidth = 2;
      for (let i = -256; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke(); x.beginPath(); x.moveTo(i + 256, 0); x.lineTo(i, 256); x.stroke(); }
      for (let i = 0; i < 10; i++) blob(x, rand(0, 256), rand(0, 256), rand(10, 40), 'rgba(0,0,0,.3)', 'rgba(0,0,0,0)');
      speckle(x, 256, 256, 18);
      return tex(c);
    }
    function carpetTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#3d0d10'; x.fillRect(0, 0, 256, 256);
      x.strokeStyle = 'rgba(170,120,60,.3)'; x.lineWidth = 3; x.strokeRect(20, -4, 216, 264);
      for (let y = 0; y < 256; y += 32) { x.fillStyle = 'rgba(160,110,50,.18)'; x.beginPath(); x.moveTo(128, y + 4); x.lineTo(140, y + 16); x.lineTo(128, y + 28); x.lineTo(116, y + 16); x.fill(); }
      for (let i = 0; i < 18; i++) blob(x, rand(0, 256), rand(0, 256), rand(6, 34), `rgba(${Math.random() < .3 ? '40,4,2' : '12,6,4'},.5)`, 'rgba(0,0,0,0)');
      speckle(x, 256, 256, 20);
      return tex(c);
    }
    function planksTex() {
      const [c, x] = canvas(256, 256);
      for (let i = 0; i < 8; i++) { const v = 52 + Math.random() * 22; x.fillStyle = `rgb(${v | 0},${v * .82 | 0},${v * .64 | 0})`; x.fillRect(i * 32, 0, 32, 256); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(i * 32, 0, 2, 256); }
      for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(rand(0, 256) | 0, rand(0, 256) | 0, 3, 3); }
      for (let i = 0; i < 10; i++) blob(x, rand(0, 256), rand(0, 256), rand(10, 40), 'rgba(10,6,4,.4)', 'rgba(0,0,0,0)');
      speckle(x, 256, 256, 18);
      return tex(c);
    }
    function ceilingTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#b9ab8a'; x.fillRect(0, 0, 256, 256);
      x.fillStyle = 'rgba(70,52,30,.5)'; for (const y of [0, 128]) x.fillRect(0, y, 256, 4);
      for (let i = 0; i < 12; i++) blob(x, rand(0, 256), rand(0, 256), rand(14, 60), 'rgba(110,80,30,.35)', 'rgba(110,80,30,0)');
      speckle(x, 256, 256, 20);
      return tex(c);
    }
    function paintTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#3e0f0f'; x.fillRect(0, 0, 256, 256);
      x.fillStyle = 'rgba(200,160,80,.5)'; x.fillRect(0, 60, 256, 3); x.fillRect(0, 196, 256, 3);
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '90,40,20' : '10,4,4'},${rand(.2, .5)})`; x.fillRect(rand(0, 256), rand(0, 256), rand(2, 8), rand(10, 60)); }
      speckle(x, 256, 256, 16);
      return tex(c);
    }
    function coalTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#060606'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 500; i++) { const v = 10 + Math.random() * 40; x.fillStyle = `rgb(${v | 0},${v | 0},${v * 1.05 | 0})`; x.beginPath(); x.ellipse(rand(0, 256), rand(0, 256), rand(2, 8), rand(2, 6), rand(0, 3), 0, Math.PI * 2); x.fill(); }
      return tex(c, [2, 2]);
    }
    // Grime on the glass: a film, streaks of rain, and here and there the print of a hand from outside.
    function glassTex(hand) {
      const [c, x] = canvas(256, 256);
      x.fillStyle = 'rgba(30,36,40,.55)'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) { const px = rand(0, 256); x.strokeStyle = `rgba(160,170,175,${rand(.03, .1)})`; x.lineWidth = rand(1, 3); x.beginPath(); x.moveTo(px, rand(0, 100)); x.lineTo(px + rand(-6, 6), rand(140, 256)); x.stroke(); }
      if (hand) {
        const hx = rand(60, 190), hy = rand(70, 170);
        x.fillStyle = 'rgba(190,190,180,.16)';
        x.beginPath(); x.ellipse(hx, hy, 22, 28, 0, 0, Math.PI * 2); x.fill();
        for (let f = 0; f < 5; f++) { x.beginPath(); x.ellipse(hx - 22 + f * 11, hy - 38 - (f === 0 ? -12 : Math.abs(2 - f) * -4), 4.5, 16, (f - 2) * .12, 0, Math.PI * 2); x.fill(); }
        x.fillStyle = 'rgba(190,190,180,.06)'; x.fillRect(hx - 18, hy + 20, 36, 60);
      }
      return tex(c);
    }
    function groundTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#0d120c'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1200; i++) { const v = 10 + Math.random() * 26; x.fillStyle = `rgb(${v * .8 | 0},${v | 0},${v * .7 | 0})`; x.fillRect(rand(0, 256), rand(0, 256), rand(1, 3), rand(2, 7)); }
      return tex(c, [24, 120]);
    }
    function ballastTex() {
      const [c, x] = canvas(128, 256);
      x.fillStyle = '#1b1a18'; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 700; i++) { const v = 25 + Math.random() * 45; x.fillStyle = `rgb(${v | 0},${v * .96 | 0},${v * .9 | 0})`; x.fillRect(rand(0, 128), rand(0, 256), 3, 3); }
      for (let y = 0; y < 256; y += 64) { x.fillStyle = '#21160f'; x.fillRect(6, y + 10, 116, 22); x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(6, y + 30, 116, 3); }
      return tex(c, [1, 60]);
    }
    function brickTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#120d0b'; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 16; r++) for (let k = -1; k < 9; k++) { const v = 28 + Math.random() * 22; x.fillStyle = `rgb(${v | 0},${v * .7 | 0},${v * .55 | 0})`; x.fillRect(k * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14); }
      for (let i = 0; i < 16; i++) { const px = rand(0, 256); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px, 0, rand(8, 30), 256); }
      return tex(c, [40, 3]);
    }
    function signTex(text, sub, color = '#e8dcc0', bg = '#1a1410', w = 512, h = 128) {
      const [c, x] = canvas(w, h);
      x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = color; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16);
      x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `bold ${sub ? 46 : 58}px Georgia, serif`; x.fillText(text, w / 2, sub ? h * .4 : h / 2, w - 40);
      if (sub) { x.font = '24px Georgia, serif'; x.globalAlpha = .7; x.fillText(sub, w / 2, h * .76, w - 40); x.globalAlpha = 1; }
      speckle(x, w, h, 12);
      return tex(c);
    }
    function faceTex() {
      const [c, x] = canvas(256, 256);
      x.clearRect(0, 0, 256, 256);
      blob(x, 128, 120, 92, 'rgba(205,200,188,.95)', 'rgba(205,200,188,0)');
      x.fillStyle = 'rgba(8,6,6,.95)';
      for (const s of [-1, 1]) { x.beginPath(); x.ellipse(128 + s * 30, 108, 15, 21, 0, 0, Math.PI * 2); x.fill(); }
      x.beginPath(); x.ellipse(128, 176, 14, 30, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(10,6,6,.5)'; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(rand(70, 186), rand(40, 80)); x.lineTo(rand(60, 196), rand(150, 230)); x.stroke(); }
      return tex(c);
    }

    let mats = null;
    function materials() {
      if (mats) return mats;
      const std = o => new THREE.MeshStandardMaterial(o);
      const vel = velvetTex('#173126', 'rgba(150,130,70,.22)'), rose = velvetTex('#4a1418', 'rgba(170,120,70,.2)');
      mats = {
        wood: std({ map: woodTex(), roughness: .55, metalness: 0, vertexColors: true }),
        velvet: std({ map: vel, roughness: .95, metalness: 0, vertexColors: true }),
        rose: std({ map: rose, roughness: .95, metalness: 0, vertexColors: true }),
        carpet: std({ map: carpetTex(), roughness: .98, metalness: 0 }),
        planks: std({ map: planksTex(), roughness: .9, metalness: 0, vertexColors: true }),
        ceiling: std({ map: ceilingTex(), roughness: .9, metalness: 0, vertexColors: true }),
        paint: std({ map: paintTex(), roughness: .65, metalness: .2, vertexColors: true }),
        iron: std({ color: 0x24221f, roughness: .6, metalness: .7, vertexColors: true }),
        brass: std({ color: 0xb08a3e, roughness: .32, metalness: .9, vertexColors: true }),
        linen: std({ color: 0xcfc6b2, roughness: .9, metalness: 0, vertexColors: true }),
        coal: std({ map: coalTex(), roughness: .7, metalness: .1, vertexColors: true }),
        crate: std({ map: planksTex(), roughness: .9, metalness: 0, vertexColors: true, color: 0xb59a78 }),
        glass: new THREE.MeshStandardMaterial({ map: glassTex(false), color: 0x6c7a82, roughness: .08, metalness: .6, transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide }),
        glassHand: new THREE.MeshStandardMaterial({ map: glassTex(true), color: 0x6c7a82, roughness: .08, metalness: .6, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }),
        lamp: new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffc27a, emissiveIntensity: .05, roughness: .3 }),
        red: new THREE.MeshStandardMaterial({ color: 0x220303, emissive: 0xff2410, emissiveIntensity: 1.2, roughness: .4 }),
        fire: new THREE.MeshBasicMaterial({ color: 0xff7a26 }),
        skin: std({ color: 0x9f978a, roughness: .7, metalness: 0, vertexColors: true }),
        cloth: std({ color: 0x23242a, roughness: .95, metalness: 0, vertexColors: true }),
        ground: std({ map: groundTex(), roughness: 1, metalness: 0, color: 0x9aa59a }),
        ballast: std({ map: ballastTex(), roughness: 1, metalness: 0 }),
        rail: std({ color: 0x5b5855, roughness: .35, metalness: .9 }),
        tree: std({ color: 0x0a120d, roughness: 1, metalness: 0, vertexColors: true }),
        brick: std({ map: brickTex(), roughness: .95, metalness: 0, side: THREE.BackSide }),
        stone: std({ color: 0x4a4744, roughness: .95, metalness: 0, vertexColors: true }),
        window: new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: .85 }),
        signal: new THREE.MeshBasicMaterial({ color: 0x40ff7a }),
        face: new THREE.MeshBasicMaterial({ map: faceTex(), transparent: true, depthWrite: false, opacity: 0 })
      };
      return mats;
    }
    // The same look for a mesh of its own (no per-vertex colour).
    const soloCache = new Map();
    function solo(key) {
      if (!soloCache.has(key)) { const m = materials()[key].clone(); m.vertexColors = false; soloCache.set(key, m); }
      return soloCache.get(key);
    }

    /* ---------- geometry ---------- */
    function merge(parts) {
      let count = 0; const flat = parts.map(p => { const geo = p.geo.index ? p.geo.toNonIndexed() : p.geo; count += geo.attributes.position.count; return { ...p, geo }; });
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0;
      for (const p of flat) {
        const P = p.geo.attributes.position, Nn = p.geo.attributes.normal, U = p.geo.attributes.uv; nm.getNormalMatrix(p.m);
        const us = p.uv || 1;
        for (let i = 0; i < P.count; i++, o++) {
          v.set(P.getX(i), P.getY(i), P.getZ(i));
          const c = p.c || [1, 1, 1];
          v.applyMatrix4(p.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
          if (Nn) { n.set(Nn.getX(i), Nn.getY(i), Nn.getZ(i)).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
          if (U) { uv[o * 2] = U.getX(i) * (Array.isArray(us) ? us[0] : us); uv[o * 2 + 1] = U.getY(i) * (Array.isArray(us) ? us[1] : us); }
          col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    // Collects parts by material for one car; finish() merges them into one mesh a material.
    function builder() {
      const by = new Map();
      const api = {
        part(mat, geo, m, c, uv) { if (!by.has(mat)) by.set(mat, []); by.get(mat).push({ geo, m, c, uv }); return api; },
        // A box from corner to corner (texture scaled to metres / tile).
        box(mat, x0, x1, y0, y1, z0, z1, c, tile = 1.2) {
          const w = Math.max(.001, x1 - x0), h = Math.max(.001, y1 - y0), d = Math.max(.001, z1 - z0);
          return api.part(mat, new THREE.BoxGeometry(w, h, d), M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c, [Math.max(w, d) / tile, h / tile]);
        },
        finish(parent, shadow) {
          const m = materials();
          for (const [key, parts] of by) { const mesh = new THREE.Mesh(merge(parts), m[key]); mesh.receiveShadow = true; mesh.castShadow = !!shadow && !key.startsWith('glass'); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); parent.add(mesh); }
          by.clear();
        }
      };
      return api;
    }

    /* ---------- the train ---------- */
    const lamps = [];                    // {x, y, z, car, kind: 'ceil' | 'emergency' | 'fire' | 'stove' | 'table'}
    let compDoors = [], gangDoors = [], keyMesh = null, leverMesh = null, breakerMesh = null, brakeMesh = null, gunCases = [], faceMesh = null;
    const lights = [];
    let fireLight = null, lanternLight = null, stationLight = null;
    // A carriage side wall with window openings: rects [z0, z1, y0, y1] of wall, and the windows [z0, z1].
    function wallRects(z0, z1, windows, sill = .95, head = 1.85) {
      const rects = [[z0, z1, 0, sill], [z0, z1, head, H]];
      let z = z0;
      for (const [a, b] of windows) { if (a > z) rects.push([z, a, sill, head]); z = b; }
      if (z < z1) rects.push([z, z1, sill, head]);
      return rects;
    }
    function windowsFor(car, side) {
      const out = [], add = (zc, w) => out.push([zc - w / 2, zc + w / 2]);
      if (car.id === 'kestrel' || car.id === 'wren') {
        if (side < 0) for (const c of COMPARTMENTS.filter(c => CARS[c.car] === car)) add((c.z0 + c.z1) / 2, 1.3);
        else for (let z = car.z0 + 2.2; z < car.z1 - 1.5; z += 2.5) add(z, 1.1);
      } else if (car.id === 'dining') { for (const zc of [41.6, 43.8, 46.0, 48.2]) add(zc, 1.5); add(37.6, .8); }
      else if (car.id === 'mail') { for (const zc of [20.5, 26, 33]) add(zc, .7); }
      else if (car.id === 'brake') { add(92.2, .8); add(95.6, .8); }
      return out;
    }
    function buildCar(ci) {
      const car = CARS[ci], b = builder(), target = ci >= REAR_CAR ? rear : front, z0 = car.z0, z1 = car.z1;
      const sleeper = car.id === 'kestrel' || car.id === 'wren', dining = car.id === 'dining', mail = car.id === 'mail', brake = car.id === 'brake';
      const floorMat = sleeper || dining ? 'carpet' : 'planks', wallMat = mail || brake ? 'planks' : 'wood';
      // floor, ceiling (with a clerestory step), the sides with their windows, inside and out
      b.box(floorMat, X0, X1, -.12, 0, z0, z1, [1, 1, 1], 2.4);
      b.box('ceiling', X0, X1, H, H + .08, z0, z1, [1, 1, 1], 2);
      b.box('ceiling', XC - .7, XC + .7, H + .08, H + .34, z0 + .3, z1 - .3, [.85, .82, .76], 2);
      b.box('iron', X0 - .17, X1 + .17, H + .08, H + .2, z0, z1, [.55, .5, .5]);
      b.box('iron', XC - .78, XC + .78, H + .34, H + .42, z0 + .25, z1 - .25, [.55, .5, .5]);
      for (const side of [-1, 1]) {
        const x = side < 0 ? X0 : X1, wins = windowsFor(car, side);
        for (const [a, c, y0, y1] of wallRects(z0, z1, wins)) {
          b.box(wallMat, x - .04, x + .04, y0, y1, a, c, y0 < .5 ? [.7, .66, .62] : [1, 1, 1]);
          b.box('paint', side < 0 ? x - .16 : x + .04, side < 0 ? x - .04 : x + .16, y0 - (y0 < .1 ? .9 : 0), y1 + (y1 > H - .1 ? .35 : 0), a, c);
        }
        for (const [a, c] of wins) {
          const gx = x + side * .02;
          b.part(Math.round(a * 7) % 5 === 2 ? 'glassHand' : 'glass', new THREE.PlaneGeometry(c - a, .9), M(gx, 1.4, (a + c) / 2, 0, Math.PI / 2, 0));
          b.box('brass', x - .05, x + .05, .93, .97, a - .03, c + .03); b.box('brass', x - .05, x + .05, 1.83, 1.87, a - .03, c + .03);
          if (sleeper || dining) for (const e of [a, c]) b.box(dining ? 'rose' : 'velvet', x - side * .12, x - side * .02, .9, 2.2, e - .18, e + .18, [.8, .8, .8]);
        }
        if (sleeper && side > 0) b.box('brass', x - .14, x - .1, 1.02, 1.06, z0 + 1.6, z1 - 1.6);
        // the exterior lining and the car's name, on the platform side
        if (side > 0 && (dining || sleeper || mail)) {
          const name = car.id === 'kestrel' ? 'KESTREL' : car.id === 'wren' ? 'WREN' : dining ? 'DINING' : 'ROYAL MAIL';
          const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .5), new THREE.MeshStandardMaterial({ map: signTex(name, null, '#c9a35c', '#2a0a0a'), roughness: .6 }));
          plate.position.set(X1 + .17, 2.15, (z0 + z1) / 2); plate.rotation.y = Math.PI / 2; target.add(plate);
        }
      }
      // end walls with their doorways (a transom over each)
      for (const z of [z0, z1]) {
        b.box(wallMat, X0, XC - DOOR, 0, H, z - .06, z + .06); b.box(wallMat, XC + DOOR, X1, 0, H, z - .06, z + .06);
        b.box(wallMat, XC - DOOR, XC + DOOR, 2.08, H, z - .06, z + .06, [.8, .78, .74]);
        b.box('paint', X0 - .16, X1 + .16, -.9, H + .35, z - (z === z0 ? .2 : -.06), z - (z === z0 ? .06 : -.2));
      }
      // lamps along the ceiling
      const lampZ = [];
      if (sleeper) { for (let z = z0 + 2; z < z1 - 1; z += 3.1) lampZ.push([53.55, z]); for (const c of COMPARTMENTS.filter(c => CARS[c.car] === car)) lampZ.push([51.9, (c.z0 + c.z1) / 2]); }
      else for (let z = z0 + 1.8; z < z1 - 1; z += 3.2) lampZ.push([XC, z]);
      for (const [lx, lz] of lampZ) {
        b.part('brass', new THREE.CylinderGeometry(.09, .12, .06, 10), M(lx, H - .03, lz));
        const globe = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * .6), materials().lamp); globe.position.set(lx, H - .07, lz); globe.rotation.x = Math.PI; target.add(globe);
        lamps.push({ x: lx, y: H - .25, z: lz, car: ci, kind: 'ceil', flick: rand(0, 9) });
      }
      // emergency lamps at the vestibules: dim red, on when the power is out
      for (const z of [z0 + .5, z1 - .5]) { b.part('red', new THREE.SphereGeometry(.05, 8, 6), M(XC + .9, 2.2, z)); lamps.push({ x: XC + .8, y: 2.1, z, car: ci, kind: 'emergency', flick: rand(0, 9) }); }
      if (sleeper) furnishSleeper(car, ci, b);
      if (dining) furnishDining(b);
      if (mail) furnishMail(b);
      if (brake) furnishBrake(b);
      b.finish(target, false);
    }
    function corpse(b, x, y, z, yaw, lying, scale = 1) {
      // A dead passenger as decoration: coat, head, hands (one merged figure).
      const base = M(x, y, z, 0, yaw, 0, scale);
      const at = m => base.clone().multiply(m);
      if (lying) {
        b.part('cloth', new THREE.CapsuleGeometry(.2, 1.0, 4, 8), at(M(0, .2, 0, Math.PI / 2)), [.6, .58, .6]);
        b.part('skin', new THREE.SphereGeometry(.13, 10, 8), at(M(0, .24, -.78)), [.8, .76, .7]);
        b.part('skin', new THREE.BoxGeometry(.08, .04, .16), at(M(.28, .1, -.2, 0, .4, 0)), [.75, .7, .64]);
      } else {
        b.part('cloth', new THREE.CapsuleGeometry(.2, .45, 4, 8), at(M(0, .62, .05, .5)), [.6, .58, .6]);
        b.part('skin', new THREE.SphereGeometry(.12, 10, 8), at(M(0, .78, -.36)), [.8, .76, .7]);
        b.part('cloth', new THREE.CapsuleGeometry(.07, .4, 4, 6), at(M(-.2, .76, -.28, 1.4)), [.5, .48, .5]);
        b.part('cloth', new THREE.CapsuleGeometry(.07, .4, 4, 6), at(M(.2, .76, -.28, 1.4)), [.5, .48, .5]);
      }
    }
    function furnishSleeper(car, ci, b) {
      const cs = COMPARTMENTS.filter(c => c.car === ci);
      for (const c of cs) {
        // berths: the lower made up, the upper folded down; a washstand under the window; a number on the door
        b.box('velvet', X0, X0 + .7, .3, .52, c.z0 + .08, c.z1 - .08);
        b.box('linen', X0 + .02, X0 + .66, .52, .6, c.z0 + .14, c.z1 - .5, [.95, .93, .9]);
        b.box('linen', X0 + .05, X0 + .5, .55, .66, c.z1 - .48, c.z1 - .14, [1, 1, 1]);
        b.box('wood', X0, X0 + .7, 1.45, 1.52, c.z0 + .08, c.z1 - .08, [.8, .8, .8]);
        b.box('velvet', X0, X0 + .68, 1.52, 1.64, c.z0 + .12, c.z1 - .12, [.7, .7, .7]);
        b.box('brass', X0 + .66, X0 + .7, 1.64, 2.0, c.z0 + .14, c.z0 + .18);
        b.box('wood', X0 + .72, X0 + 1.0, .75, .8, c.z0 + .15, c.z0 + .6, [.9, .9, .9]);
        b.box('wood', 52.9, 53.0, 0, H, c.z0 - .04, c.z0 + .04);
        b.box('wood', X0 + .05, X0 + .65, 2.05, 2.12, c.z0 + .2, c.z1 - .2, [.7, .7, .7]);
        const content = contents[c.i];
        if (content === 'bag') { b.box('rose', X0 + .1, X0 + .55, 2.12, 2.4, c.z0 + .4, c.z0 + .95, [.5, .4, .3]); b.box('iron', X0 + .75, X0 + 1.1, 0, .35, c.z1 - .6, c.z1 - .2, [.5, .4, .3]); }
        if (content === 'key') corpse(b, X0 + .38, .5, (c.z0 + c.z1) / 2, Math.PI, true, 1.05);
      }
      // the corridor wall between the doors
      let z = cs[0].z0;
      for (const c of cs) { b.box('wood', 52.9, 53.0, 0, H, z, c.doorZ - .42); b.box('wood', 52.9, 53.0, 2.06, H, c.doorZ - .42, c.doorZ + .42, [.8, .8, .8]); z = c.doorZ + .42; }
      b.box('wood', 52.9, 53.0, 0, H, z, cs[5].z1); b.box('wood', X0, 53.0, 0, H, cs[5].z1 - .04, cs[5].z1 + .04);
      // compartment doors (each its own mesh: they slide), with a number and a little window
      for (const c of cs) {
        const door = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.BoxGeometry(.06, 2.04, .84), solo('wood')); panel.position.y = 1.02; panel.castShadow = true; door.add(panel);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(.4, .55), materials().glass); pane.position.set(.035, 1.5, 0); pane.rotation.y = Math.PI / 2; door.add(pane);
        const num = new THREE.Mesh(new THREE.PlaneGeometry(.18, .12), new THREE.MeshStandardMaterial({ map: signTex(String(c.n), null, '#d9b46a', '#120804', 128, 96), roughness: .5 }));
        num.position.set(.035, 1.95, 0); num.rotation.y = Math.PI / 2; door.add(num);
        door.position.set(52.95, 0, c.doorZ); (ci >= REAR_CAR ? rear : front).add(door);
        compDoors[c.i] = door;
      }
    }
    function furnishDining(b) {
      // the galley: counters, a range with a hood, pans; the breaker cabinet on the front wall
      b.box('iron', X0, X0 + .62, 0, .95, 35.6, 40.0, [.6, .6, .62]); b.box('iron', X1 - .62, X1, 0, .95, 36.7, 40.0, [.6, .6, .62]);
      b.box('iron', X0, X0 + .55, 1.7, 2.3, 36.0, 39.5, [.45, .45, .47]);
      for (const z of [36.4, 37.3, 38.6]) b.part('iron', new THREE.CylinderGeometry(.14, .12, .14, 12), M(X0 + .3, 1.02, z), [.5, .48, .45]);
      b.box('iron', X1 - .3, X1, 1.0, 1.8, 35.5, 36.4, [.35, .36, .38]);
      // the saloon: tables laid for dinner, benches back to back
      for (const zc of [41.6, 43.8, 46.0, 48.2]) for (const side of [-1, 1]) {
        const a = side < 0 ? X0 : X1 - .92, c = side < 0 ? X0 + .92 : X1, mid = (a + c) / 2;
        b.box('linen', a, c, .72, .78, zc - .42, zc + .42); b.box('iron', mid - .04, mid + .04, 0, .72, zc - .04, zc + .04);
        for (const dz of [-1, 1]) {
          b.box('rose', a, c, .4, .52, zc + dz * .875 - .175, zc + dz * .875 + .175); b.box('rose', a, c, .52, 1.05, dz < 0 ? zc - 1.05 : zc + .95, dz < 0 ? zc - .95 : zc + 1.05, [.8, .8, .8]);
          b.part('linen', new THREE.CylinderGeometry(.11, .09, .02, 14), M(mid, .79, zc + dz * .22), [1, 1, 1]);
          b.part('glass', new THREE.CylinderGeometry(.03, .025, .12, 8), M(mid + .2 * side * -1, .84, zc + dz * .1));
        }
        // a table lamp, its shade red
        b.part('brass', new THREE.CylinderGeometry(.015, .03, .3, 6), M(c - (side < 0 ? .15 : .77), .93, zc));
        b.part('rose', new THREE.ConeGeometry(.11, .14, 10, 1, true), M(c - (side < 0 ? .15 : .77), 1.12, zc), [1.4, .6, .5]);
        lamps.push({ x: c - (side < 0 ? .15 : .77), y: 1.2, z: zc, car: 3, kind: 'table', flick: rand(0, 9) });
      }
      // the diners who did not get up: slumped over two of the tables
      corpse(b, X0 + .5, .1, 43.0, 0, false); corpse(b, X1 - .5, .1, 47.4, 0, false);
    }
    function furnishMail(b) {
      const crate = (x0, x1, z0, z1, h) => {
        let y = 0, k = 0;
        while (y < h - .05) { const t = Math.min(h - y, rand(.55, .8)); b.box('crate', x0 + rand(0, .06), x1 - rand(0, .06), y, y + t, z0 + rand(0, .1), z1 - rand(0, .1), [1 - k * .08, 1 - k * .08, 1 - k * .1], .8); y += t; k++; }
      };
      crate(X0, 52.35, 21, 23, 1.95); crate(52.65, X1, 25, 27, 1.95); crate(X0, 52.35, 29, 31, 1.95);
      // the coffin, lid nailed down, with a shipping label
      b.box('wood', X0, X0 + .62, 0, .72, 32.0, 34.2, [.4, .35, .32]); b.box('wood', X0 - .02, X0 + .64, .72, .78, 31.95, 34.25, [.32, .28, .25]);
      for (const z of [32.4, 33.8]) b.box('brass', X0 + .62, X0 + .66, .38, .45, z - .1, z + .1);
      // sorting racks, sacks
      for (const [z0, z1] of [[19.2, 23.6], [28.2, 33.8]]) { b.box('wood', X1 - .32, X1, 0, 2, z0, z1, [.7, .65, .6]); for (let y = .4; y < 2; y += .4) b.box('wood', X1 - .34, X1 - .3, y, y + .03, z0, z1, [.5, .45, .4]); }
      for (let i = 0; i < 12; i++) b.part('linen', new THREE.SphereGeometry(.3, 8, 6), M(i % 2 ? X1 - .6 : X0 + .55, .2, 19.6 + i * 1.2 + rand(-.2, .2), 0, rand(0, 3), 0, 1, .55, 1.2), [.55, .5, .4]);
      // a cage, its door torn open from the inside
      for (let i = 0; i < 9; i++) b.part('iron', new THREE.CylinderGeometry(.015, .015, 1.6, 5), M(X1 - .45 - (i % 3) * .3, .8, 24.9 + Math.floor(i / 3) * .9 + (i % 2) * .02), [.6, .6, .6]);
    }
    function furnishBrake(b) {
      b.part('iron', new THREE.CylinderGeometry(.28, .3, 1.15, 12), M(X0 + .32, .58, 91.3), [.5, .5, .5]);
      b.part('iron', new THREE.CylinderGeometry(.05, .05, 1.4, 6), M(X0 + .32, 1.8, 91.3), [.5, .5, .5]);
      b.box('wood', X1 - .72, X1, .8, .86, 92.4, 93.8, [.8, .7, .6]); b.box('wood', X1 - .7, X1 - .66, 0, .8, 92.45, 93.75, [.6, .5, .4]);
      b.part('iron', new THREE.TorusGeometry(.28, .03, 6, 18), M(X1 - .32, 1.25, 97.05, 0, 0, 0), [.7, .6, .5]);
      b.part('iron', new THREE.CylinderGeometry(.04, .04, 1.25, 6), M(X1 - .32, .62, 97.05), [.7, .6, .5]);
      for (let i = 0; i < 6; i++) b.box('crate', X0 + .1, X0 + .7, i % 3 * .35, i % 3 * .35 + .32, 94 + Math.floor(i / 3) * .7, 94.6 + Math.floor(i / 3) * .7, [.9, .85, .8], .6);
      lamps.push({ x: X0 + .32, y: .9, z: 91.3, car: 6, kind: 'stove', flick: 0 });
      // the rear platform: floor, railing with its gate gap, the red tail lamps
      b.box('planks', X0, X1, -.12, 0, 97.6, TAIL, [.8, .8, .8], 2);
      for (const s of [-1, 1]) {
        b.box('brass', s < 0 ? X0 : XC + .55, s < 0 ? XC - .55 : X1, 1.0, 1.05, TAIL - .03, TAIL + .03);
        b.box('brass', s < 0 ? X0 : XC + .55, s < 0 ? XC - .55 : X1, .5, .53, TAIL - .02, TAIL + .02);
        b.box('brass', s < 0 ? X0 - .03 : X1 - .03, s < 0 ? X0 + .03 : X1 + .03, 0, 1.05, 97.6, TAIL);
        b.part('brass', new THREE.CylinderGeometry(.025, .025, 1.05, 6), M(s < 0 ? XC - .55 : XC + .55, .52, TAIL));
        b.part('red', new THREE.SphereGeometry(.09, 10, 8), M(XC + s * 1.3, .6, TAIL + .05));
      }
      // a canopy over the platform
      b.box('paint', X0 - .1, X1 + .1, H, H + .06, 97.6, TAIL + .1);
      for (let i = 0; i < 4; i++) b.box('iron', XC - .5, XC + .5, -.1 - i * .2, -.04 - i * .2, TAIL + .05 + i * .25, TAIL + .25 + i * .25, [.6, .6, .6]);
    }
    function buildTender() {
      const b = builder(), z0 = CARS[1].z0, z1 = CARS[1].z1;
      b.box('iron', X0 - .1, X1 + .1, -.9, 0, z0, z1, [.5, .5, .5]);
      b.box('planks', XC - .82, XC + .82, -.02, 0, z0, z1, [.6, .6, .6]);
      for (const s of [-1, 1]) {
        b.box('paint', s < 0 ? X0 - .1 : X1 - .04, s < 0 ? X0 + .04 : X1 + .1, -.9, 1.5, z0, z1);
        // coal: lumps heaped against the sides
        for (let i = 0; i < 60; i++) { const z = rand(z0 + .3, z1 - .3), x = s < 0 ? rand(X0 + .2, XC - .9) : rand(XC + .9, X1 - .2);
          b.part('coal', new THREE.IcosahedronGeometry(rand(.18, .4), 0), M(x, rand(.3, .95), z, rand(0, 3), rand(0, 3), rand(0, 3), 1, rand(.6, 1), 1), [rand(.6, 1), rand(.6, 1), rand(.6, 1)]); }
        b.box('coal', s < 0 ? X0 : XC + .82, s < 0 ? XC - .82 : X1, 0, .85, z0, z1, [.8, .8, .8]);
      }
      b.box('iron', XC - .4, XC + .4, 1.05, 1.15, 16.2, 17.0, [.5, .5, .5]);
      // the cab's back: the roof over the footplate ends here
      b.finish(front, false);
    }
    function buildEngine() {
      const b = builder(), z0 = BOILER, z1 = CARS[0].z1;
      b.box('planks', X0, X1, -.12, 0, z0, z1 + .8, [.5, .45, .4], 1.6);
      // the backhead: the boiler's end, the firebox door, gauges and pipes
      b.box('iron', X0, X1, 0, H, z0 - .4, z0, [.55, .48, .4]);
      b.box('iron', XC - .45, XC + .45, .55, 1.1, z0 - .02, z0 + .05, [.3, .3, .3]);
      b.part('fire', new THREE.PlaneGeometry(.62, .34), M(XC, .82, z0 + .06));
      for (const [gx, gy] of [[XC - .6, 1.9], [XC + .6, 1.9], [XC, 2.15]]) { b.part('brass', new THREE.CylinderGeometry(.11, .11, .06, 14), M(gx, gy, z0 + .05, Math.PI / 2)); b.part('linen', new THREE.CircleGeometry(.085, 14), M(gx, gy, z0 + .085), [1, .95, .8]); }
      for (const [px, py0, py1] of [[X0 + .3, .2, 2.4], [X1 - .3, .2, 2.4], [XC - .9, 1.2, 2.5]]) b.part('brass', new THREE.CylinderGeometry(.035, .035, py1 - py0, 8), M(px, (py0 + py1) / 2, z0 + .12));
      b.box('brass', XC - .9, XC + .9, 2.3, 2.34, z0 + .1, z0 + .14);
      // the cab: sides with a spectacle window each side of the boiler, the side openings, the roof
      for (const s of [-1, 1]) {
        const x = s < 0 ? X0 : X1;
        b.box('paint', x - .08, x + .08, 0, 1.0, z0, CAB_DOOR.z0); b.box('paint', x - .08, x + .08, 0, H, CAB_DOOR.z1, z1);
        b.box('paint', x - .08, x + .08, 2.15, H, CAB_DOOR.z0, CAB_DOOR.z1);
        if (s < 0) b.box('brass', x - .05, x + .05, .95, 1.0, CAB_DOOR.z0, CAB_DOOR.z1);
        b.box('paint', x - .08, x + .08, 1.0, H, z0, CAB_DOOR.z0);
      }
      b.box('paint', X0 - .1, X1 + .1, H, H + .1, z0 - .4, z1 - .6);
      for (const s of [-1, 1]) b.part('glass', new THREE.CircleGeometry(.28, 16), M(XC + s * 1.05, 2.0, z0 - .42));
      // the seats; the driver, dead in his, one hand still on the brake
      b.box('wood', X1 - .65, X1, .45, .6, 8.9, 9.7); b.box('wood', X0, X0 + .6, .45, .6, 8.9, 9.7);
      corpse(b, X1 - .35, .05, 9.1, Math.PI * 1.15, false, 1.05);
      // the boiler forward of the cab, seen through the spectacles: smokebox, chimney, dome
      b.part('paint', new THREE.CylinderGeometry(1.05, 1.05, 9.4, 20), M(XC, 1.6, BOILER - 5.1, Math.PI / 2), [.35, .3, .3]);
      b.part('iron', new THREE.CylinderGeometry(.32, .38, 1.1, 12), M(XC, 3.0, BOILER - 8.6), [.4, .4, .4]);
      b.part('brass', new THREE.SphereGeometry(.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(XC, 2.62, BOILER - 4.2), [.7, .7, .7]);
      b.box('iron', X0 - .1, X1 + .1, -.9, .25, BOILER - 10, BOILER, [.3, .3, .3]);
      b.finish(front, false);
      lamps.push({ x: XC, y: .9, z: BOILER + .6, car: 0, kind: 'fire', flick: 0 });
      // the brake handle (it moves)
      brakeMesh = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .7, 8), solo('brass')); shaft.position.y = .35; brakeMesh.add(shaft);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), materials().red); knob.position.y = .72; brakeMesh.add(knob);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(.25, 1.0, .25), solo('iron')); stand.position.y = -.5; brakeMesh.add(stand);
      brakeMesh.position.set(BRAKE.x, 1.0, BRAKE.z); front.add(brakeMesh);
    }
    // The gangways between the cars: a floor plate, the bellows either side and a roof over them.
    function gangways(rearOnly) {
      for (let i = 0; i < CARS.length - 1; i++) {
        const b = builder(), z0 = CARS[i].z1, z1 = CARS[i + 1].z0;
        if (rearOnly && z0 < CUT - .01) continue;
        b.box('iron', XC - .7, XC + .7, -.1, 0, z0 - .05, z1 + .05, [.7, .7, .7]);
        for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) b.box('cloth', XC + sx * .62 - (sx < 0 ? .1 : 0), XC + sx * .62 + (sx > 0 ? .1 : 0), 0, 2.12, z0 + k * (z1 - z0) / 4, z0 + (k + .55) * (z1 - z0) / 4, [.5, .48, .46]);
        b.box('cloth', XC - .72, XC + .72, 2.12, 2.24, z0, z1, [.45, .43, .42]);
        b.finish(z0 >= CUT - .01 ? rear : front);
      }
    }
    function buildFittings() {
      const m = materials();
      gangways(false);
      // gangway doors (sliding, each its own mesh)
      gangDoors = DOORS.map(d => {
        const g = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.06, .05), d.lock === 'power' ? solo('iron') : solo('wood')); panel.position.y = 1.03; panel.castShadow = true; g.add(panel);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(.5, .6), m.glass); pane.position.set(0, 1.5, .03); g.add(pane);
        const label = d.lock === 'key' ? signTex('CONDUCTOR', 'NO PASSAGE', '#d7b36a', '#1a0d08', 512, 128) : d.lock === 'power' ? signTex('MAIL VAN', 'STAFF ONLY · ELECTRIC LOCK', '#d7b36a', '#101214', 512, 128) : null;
        if (label) { const s = new THREE.Mesh(new THREE.PlaneGeometry(.8, .2), new THREE.MeshStandardMaterial({ map: label, roughness: .5 })); s.position.set(0, 1.12, .035); g.add(s);
          const s2 = s.clone(); s2.position.z = -.035; s2.rotation.y = Math.PI; g.add(s2); }
        g.position.set(XC, 0, d.z); (d.z > CUT ? rear : front).add(g); return g;
      });
      // the coupling lever (on the dining car's back wall) and the breaker cabinet
      leverMesh = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.06, .8, .06), solo('iron')); arm.position.y = .4; leverMesh.add(arm);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .28, 8), m.red); grip.rotation.z = Math.PI / 2; grip.position.y = .82; leverMesh.add(grip);
      leverMesh.position.set(COUPLING.x, .5, CUT - .2); front.add(leverMesh);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .16), new THREE.MeshStandardMaterial({ map: signTex('UNCOUPLE', null, '#ffcf7a', '#2a0505', 512, 128), roughness: .5 }));
      plate.position.set(COUPLING.x, 1.55, CUT - .08); plate.rotation.y = Math.PI; front.add(plate);
      breakerMesh = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.BoxGeometry(.05, .4, .05), solo('brass')); handle.position.y = .2; breakerMesh.add(handle);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), solo('iron')); ball.position.y = .42; breakerMesh.add(ball);
      breakerMesh.position.set(BREAKER.x - .05, 1.3, 35.52); breakerMesh.rotation.x = .9; front.add(breakerMesh);
      const cab = new THREE.Mesh(new THREE.PlaneGeometry(.5, .14), new THREE.MeshStandardMaterial({ map: signTex('MAIN BREAKER', null, '#e7d6a8', '#14161a', 512, 128), roughness: .5 }));
      cab.position.set(BREAKER.x - .05, 1.85, 35.55); front.add(cab);
      // the conductor's key, glinting on his body
      keyMesh = new THREE.Group();
      const keyMat = new THREE.MeshStandardMaterial({ color: 0xc9a050, emissive: 0xffc060, emissiveIntensity: .6, roughness: .3, metalness: .9 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 6, 14), keyMat); keyMesh.add(ring);
      const bit = new THREE.Mesh(new THREE.BoxGeometry(.02, .14, .02), keyMat); bit.position.y = -.11; keyMesh.add(bit); keyMesh.userData.mat = keyMat;
      keyMesh.visible = false; rear.add(keyMesh);
      // gun cases
      gunCases = GUNS.map(g0 => {
        const gr = new THREE.Group();
        const caseM = new THREE.Mesh(new THREE.BoxGeometry(g0.id === 'marksman' ? .3 : .28, .09, g0.id === 'marksman' ? 1.15 : .4), solo('iron')); gr.add(caseM);
        const gun = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, g0.id === 'marksman' ? 1.0 : .28), solo('brass')); gun.position.y = .07; gr.add(gun); gr.userData.gun = gun;
        if (g0.lock) {
          // the strongroom cage over it: an iron grille, padlocked, with a red eclipse painted on the plate
          const cage = new THREE.Group(), iron = solo('iron');
          for (let i = 0; i <= 6; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.018, .5, .018), iron); bar.position.set(-.2 + (i % 2) * .4, .25, -.62 + i * .207); cage.add(bar); }
          for (const y of [.02, .5]) { const rim = new THREE.Mesh(new THREE.BoxGeometry(.44, .03, 1.3), iron); rim.position.y = y; cage.add(rim); }
          const plate = new THREE.Mesh(new THREE.CircleGeometry(.07, 16), new THREE.MeshBasicMaterial({ color: 0xb0180c })); plate.position.set(.225, .3, 0); plate.rotation.y = Math.PI / 2; cage.add(plate);
          gr.add(cage); gr.userData.cage = cage;
        }
        gr.position.set(g0.x, g0.y + .05, g0.z); (g0.car >= REAR_CAR ? rear : front).add(gr); return gr;
      });
      // a face at the glass, for a moment, in the tunnels
      faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(.55, .62), m.face); faceMesh.visible = false; group.add(faceMesh);
    }

    /* ---------- the night outside ---------- */
    const LOOP = 420;
    let trees = null, poles = null, treeBase = [], poleBase = [], groundMeshes = [], ballast = null, tunnel = null, junction = null, haltGroup = null, haltSign = null, signalPost = null;
    function buildOutside() {
      const m = materials();
      for (const s of [-1, 1]) {
        const g = new THREE.Mesh(new THREE.PlaneGeometry(160, LOOP), m.ground.clone()); g.material.map = m.ground.map.clone(); g.material.map.needsUpdate = true;
        g.rotation.x = -Math.PI / 2; g.position.set(XC + s * 82.2, -1.15, 50); outside.add(g); groundMeshes.push(g);
      }
      ballast = new THREE.Mesh(new THREE.PlaneGeometry(4.4, LOOP), m.ballast); ballast.rotation.x = -Math.PI / 2; ballast.position.set(XC, -1.05, 50); outside.add(ballast);
      for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.08, .14, LOOP), m.rail); r.position.set(XC + s * .72, -.95, 50); outside.add(r); }
      // pines, black against the sky, and telegraph poles with their wires
      const tb = builder();
      for (let k = 0; k < 4; k++) tb.part('tree', new THREE.ConeGeometry(1.6 - k * .32, 2.4, 7), M(0, 2.2 + k * 1.6, 0), [1 - k * .05, 1, 1 - k * .05]);
      tb.part('tree', new THREE.CylinderGeometry(.12, .16, 2.4, 5), M(0, 1.2, 0), [.6, .5, .4]);
      const tg = new THREE.Group(); tb.finish(tg); const treeGeo = tg.children[0].geometry;
      const count = low() ? 90 : 170;
      trees = new THREE.InstancedMesh(treeGeo, m.tree, count); trees.frustumCulled = false;
      for (let i = 0; i < count; i++) { const s = i % 2 ? 1 : -1, d = Math.random() < .25 ? rand(5, 12) : rand(12, 70); treeBase.push({ x: XC + s * (2.2 + d), z: rand(0, LOOP), y: -1.15, k: rand(.7, 1.6), r: rand(0, 6) }); }
      outside.add(trees);
      const pb = builder();
      pb.part('iron', new THREE.CylinderGeometry(.09, .12, 7, 6), M(0, 2.4, 0), [.45, .38, .3]);
      pb.part('iron', new THREE.BoxGeometry(1.4, .08, .08), M(0, 5.4, 0), [.45, .38, .3]);
      const pg = new THREE.Group(); pb.finish(pg);
      poles = new THREE.InstancedMesh(pg.children[0].geometry, m.iron, 12); poles.frustumCulled = false;
      for (let i = 0; i < 12; i++) poleBase.push({ x: XC - 4.6, z: i * (LOOP / 12) });
      outside.add(poles);
      for (const dx of [-.6, .6]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.015, .015, LOOP), solo('iron')); w.position.set(XC - 4.6 + dx, 5.35, 50); outside.add(w); }
      // the tunnel: a long bore of sooted brick, the train inside it
      tunnel = new THREE.Group();
      // a half cylinder (theta pi/2 to 3pi/2 is the upper half once it is turned to run along z)
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, TRACK.TUNNEL_LENGTH, 18, 1, true, Math.PI / 2, Math.PI), m.brick);
      bore.rotation.x = Math.PI / 2; bore.position.y = -1.2; tunnel.add(bore);
      const portalB = builder(); portalB.part('stone', new THREE.TorusGeometry(5.5, .5, 6, 18, Math.PI), M(0, -1.2, TRACK.TUNNEL_LENGTH / 2), [.8, .8, .8]);
      portalB.part('stone', new THREE.TorusGeometry(5.5, .5, 6, 18, Math.PI), M(0, -1.2, -TRACK.TUNNEL_LENGTH / 2), [.8, .8, .8]);
      portalB.finish(tunnel); tunnel.position.x = XC; tunnel.visible = false; outside.add(tunnel);
      buildJunction(); buildHalt(); buildSiding(); buildSkyline();
      // the distant signal before the halt
      signalPost = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 5, 6), solo('iron')); post.position.y = 1.4; signalPost.add(post);
      const head = new THREE.Mesh(new THREE.BoxGeometry(.4, .7, .3), solo('iron')); head.position.y = 4; signalPost.add(head);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), m.signal); lamp.position.set(0, 4.1, .16); signalPost.add(lamp);
      signalPost.rotation.y = Math.PI; signalPost.position.x = XC - 2.8; signalPost.visible = false; outside.add(signalPost);
    }
    // A ghost station the train runs through: a lit platform, a sign, and the people waiting on it.
    function buildJunction() {
      const b = builder();
      junction = new THREE.Group();
      b.box('stone', 0, 6, -1.15, -.1, -40, 40, [.7, .7, .7]);
      for (let z = -36; z <= 36; z += 12) { b.part('iron', new THREE.CylinderGeometry(.06, .06, 3.2, 6), M(4.8, 1.5, z), [.5, .5, .5]); b.part('lamp', new THREE.SphereGeometry(.16, 8, 6), M(4.8, 3.1, z)); }
      for (let i = 0; i < 26; i++) { const z = rand(-34, 34), x = rand(1.2, 4.6); b.part('cloth', new THREE.CapsuleGeometry(.2, .8, 4, 8), M(x, .5, z), [.4, .4, .45]); b.part('skin', new THREE.SphereGeometry(.12, 8, 6), M(x, 1.15, z), [.85, .82, .78]); }
      b.finish(junction);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, .7), new THREE.MeshStandardMaterial({ map: signTex('HOLLOW JUNCTION', 'THIS TRAIN DOES NOT STOP'), roughness: .6, emissive: 0x332211 }));
      sign.position.set(5.5, 2.6, 0); sign.rotation.y = -Math.PI / 2; junction.add(sign);
      junction.position.x = X1 + .5; junction.visible = false; outside.add(junction);
    }
    // The halt where the train is stopped: a long platform, lamps, a small station building and the way out at its
    // north end, a ramp down to the line at the south.
    function buildHalt() {
      const b = builder();
      haltGroup = new THREE.Group();
      const L = PLATFORM.z1 - PLATFORM.z0;
      b.box('stone', 0, PLATFORM.x1 - X1 + 1, -1.15, 0, -CAB_DOOR.z + PLATFORM.z0, -CAB_DOOR.z + PLATFORM.z1, [.75, .74, .72], 2);
      b.box('stone', 0, .3, -.02, 0, -CAB_DOOR.z + PLATFORM.z0, -CAB_DOOR.z + PLATFORM.z1, [1, .95, .7]);
      const zr = z => z - CAB_DOOR.z, xr = x => x - X1;
      // the building: brick-red walls, lit windows, a canopy
      b.box('paint', xr(59.4), xr(62), 0, 3.6, zr(4), zr(13), [.8, .7, .7]);
      b.box('iron', xr(57.2), xr(62), 3.6, 3.7, zr(3.5), zr(13.5), [.6, .6, .6]);
      for (const z of [6, 8.5, 11]) b.part('window', new THREE.PlaneGeometry(.9, 1.1), M(xr(59.38), 1.6, zr(z), 0, -Math.PI / 2, 0));
      // the way out: an arch with a lamp
      for (const x of [56.8, 60.2]) b.box('iron', xr(x) - .08, xr(x) + .08, 0, 2.8, zr(1.4), zr(1.6), [.6, .6, .6]);
      b.box('iron', xr(56.8), xr(60.2), 2.7, 2.95, zr(1.4), zr(1.6), [.6, .6, .6]);
      // lamps along it, benches
      for (let z = 4; z < L; z += 9) { b.part('iron', new THREE.CylinderGeometry(.06, .07, 3.2, 6), M(xr(60.6), 1.6, zr(z)), [.5, .5, .5]); b.part('lamp', new THREE.SphereGeometry(.17, 8, 6), M(xr(60.6), 3.2, zr(z))); }
      for (const z of [17, 30]) { b.box('wood', xr(59.8), xr(60.4), .4, .48, zr(z), zr(z + 1.8)); b.box('wood', xr(60.3), xr(60.4), .48, 1, zr(z), zr(z + 1.8)); }
      // the ramp at the south end
      b.part('stone', new THREE.BoxGeometry(4.6, .2, 4), M(xr(58.3), -.55, zr(46.8), -.27, 0, 0), [.7, .7, .7]);
      b.finish(haltGroup);
      haltSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, .75), new THREE.MeshStandardMaterial({ map: signTex(HALTS[0], 'WAY OUT ↑'), roughness: .6, emissive: 0x2a1a0a }));
      haltSign.position.set(xr(59.35), 2.6, zr(22)); haltSign.rotation.y = -Math.PI / 2; haltGroup.add(haltSign);
      const out = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .4), new THREE.MeshBasicMaterial({ map: signTex('WAY OUT', null, '#ffe2a0', '#1a1208', 512, 128) }));
      out.position.set(xr(58.5), 3.2, zr(1.5)); out.rotation.y = Math.PI; haltGroup.add(out);
      haltGroup.position.set(X1, 0, CAB_DOOR.z); haltGroup.visible = false; outside.add(haltGroup);
    }
    // The old siding where the survivor jumped aboard (where L3 ends): a broken platform falling behind at the start.
    let siding = null, cathedral = null, eclipse = null;
    function buildSiding() {
      const b = builder();
      siding = new THREE.Group();
      b.box('stone', 0, 5, -1.15, -.15, -30, 30, [.55, .52, .5], 2);
      for (let z = -27; z <= 27; z += 9) b.part('iron', new THREE.CylinderGeometry(.06, .07, 3, 6), M(4.2, 1.35, z, z % 18 ? .18 : 0, 0, 0), [.45, .4, .38]);
      for (let i = 0; i < 6; i++) { const x = rand(.8, 3.6), z = rand(-26, 24); b.box('wood', x, x + .35, -.15, -.05, z, z + 2.4, [.5, .45, .4]); }
      b.finish(siding);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, .7), new THREE.MeshStandardMaterial({ map: signTex(SIDING, 'NO SERVICE'), roughness: .7, emissive: 0x220808 }));
      sign.position.set(4.6, 2.4, 6); sign.rotation.y = -Math.PI / 2; siding.add(sign);
      siding.position.x = X1 + .5; siding.visible = false; outside.add(siding);
    }
    // Far off and drawn without fog: ahead, the cathedral on its hill (where the line ends, and L5 begins), its windows
    // lit red; behind, low over the line the train came along, the red eclipse.
    function buildSkyline() {
      const dark = new THREE.MeshBasicMaterial({ color: 0x040509, fog: false }), lit = new THREE.MeshBasicMaterial({ color: 0xb02a14, fog: false });
      cathedral = new THREE.Group();
      const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); cathedral.add(o); return o; };
      add(new THREE.BoxGeometry(22, 26, 60), dark, 0, 13, 0);
      add(new THREE.CylinderGeometry(0, 15.5, 14, 4, 1), dark, 0, 33, 0).rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(12, 46, 12), dark, 0, 23, 34);
      add(new THREE.CylinderGeometry(0, 6, 44, 8), dark, 0, 68, 34);
      for (const x of [-9, 9]) { add(new THREE.BoxGeometry(5, 34, 5), dark, x, 17, -30); add(new THREE.CylinderGeometry(0, 3, 14, 6), dark, x, 41, -30); }
      for (let i = 0; i < 7; i++) { add(new THREE.PlaneGeometry(1.8, 6), lit, -11.05, 12, -24 + i * 8).rotation.y = -Math.PI / 2; }
      add(new THREE.CircleGeometry(3.2, 20), lit, 0, 30, 40.1);
      add(new THREE.BoxGeometry(160, 22, 120), dark, 0, -12, 0);   // the hill
      cathedral.rotation.y = .35; outside.add(cathedral);
      eclipse = new THREE.Group();
      const corona = new THREE.Mesh(new THREE.RingGeometry(26, 46, 48), new THREE.MeshBasicMaterial({ color: 0x8a0e06, fog: false, transparent: true, opacity: .55, depthWrite: false }));
      const rim = new THREE.Mesh(new THREE.RingGeometry(24, 27, 64), new THREE.MeshBasicMaterial({ color: 0xff3a1a, fog: false }));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(24.5, 48), new THREE.MeshBasicMaterial({ color: 0x050102, fog: false }));
      corona.position.z = -.2; eclipse.add(corona, rim, disc);
      eclipse.position.set(XC - 140, 75, 620); eclipse.rotation.y = Math.PI + .2; outside.add(eclipse);
    }
    let haltSignFor = 0;
    function setHaltSign() {
      if (!haltSign || haltSignFor === halt) return;
      haltSignFor = halt; haltSign.material.map.dispose(); haltSign.material.map = signTex(HALTS[halt % HALTS.length], 'WAY OUT ↑'); haltSign.material.needsUpdate = true;
    }

    /* ---------- creatures ---------- */
    let rigs = null, loading = null, cloneSkinned = null;
    function cut(rig, clip, name, from, to) {
      const tracks = [], up = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), base = new THREE.Vector3();
      for (const track of clip.tracks) {
        const size = track.getValueSize(), interpolant = track.createInterpolant();
        const count = Math.max(2, Math.round((to - from) * 30) + 1), times = new Float32Array(count), values = new Float32Array(count * size);
        for (let i = 0; i < count; i++) { times[i] = (to - from) * i / (count - 1); const s = interpolant.evaluate(from + times[i]); for (let k = 0; k < size; k++) values[i * size + k] = s[k]; }
        const parsed = THREE.PropertyBinding.parseTrackName(track.name);
        if (name !== 'death' && parsed.propertyName === 'position' && /hips|pelvis|root/i.test(parsed.nodeName)) {
          const node = rig.getObjectByName(parsed.nodeName);
          if (node && node.parent) {
            node.parent.getWorldQuaternion(q); up.set(0, 1, 0).applyQuaternion(q.invert()).normalize(); base.copy(node.position);
            for (let i = 0; i < count; i++) { v.fromArray(values, i * 3).sub(base); const lift = v.dot(up); v.copy(up).multiplyScalar(lift).add(base).toArray(values, i * 3); }
          }
        }
        tracks.push(new track.constructor(track.name, times, values));
      }
      return new THREE.AnimationClip(name, to - from, tracks);
    }
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined') { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const [{ GLTFLoader }, skeleton] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        cloneSkinned = skeleton.clone;
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const out = {};
        await Promise.all(Object.entries(RIGS).map(async ([type, R]) => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL('models/eclipse/' + R.file + '.glb', SCRIPT || location.href).href));
            gltf.scene.updateMatrixWorld(true);
            const clips = {};
            for (const [name, [a, c]] of Object.entries(R.clips)) clips[name] = cut(gltf.scene, gltf.animations[0], name, a, c);
            const tint = type === 'conductor' ? 0x5a5866 : type === 'crawler' ? 0x8f877c : 0x9c958a;
            gltf.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; const src = o.material; o.material = new THREE.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, color: tint, roughness: .55, metalness: 0 }); } });
            out[type] = { scene: gltf.scene, clips, src: R.src };
          } catch (error) { console.warn('[The Hollow] train: model skipped:', R.file, error); }
        }));
        rigs = out;
        for (const e of enemies) dress(e);
      })().catch(error => { console.warn('[The Hollow] train: creature models unavailable, using stand-ins:', error); });
      return loading;
    }
    function standIn(type) {
      const b = builder(), K = KINDS[type];
      if (type === 'crawler') {
        b.part('skin', new THREE.CapsuleGeometry(.2, .8, 4, 8), M(0, .35, 0, Math.PI / 2), [.7, .66, .6]);
        b.part('skin', new THREE.SphereGeometry(.15, 10, 8), M(0, .45, .55), [.8, .75, .7]);
        for (const s of [-1, 1]) for (const k of [-1, 1]) b.part('skin', new THREE.CapsuleGeometry(.05, .5, 4, 6), M(s * .3, .25, k * .3, 0, 0, s * .9), [.7, .66, .6]);
      } else {
        const h = K.height;
        b.part('cloth', new THREE.CapsuleGeometry(.22 * h / 1.8, .7 * h / 1.8, 4, 10), M(0, h * .55, 0), type === 'conductor' ? [.25, .26, .32] : [.5, .5, .52]);
        b.part('skin', new THREE.SphereGeometry(.14 * h / 1.8, 10, 8), M(0, h * .9, .05), [.82, .78, .72]);
        for (const s of [-1, 1]) { b.part('cloth', new THREE.CapsuleGeometry(.06, .6 * h / 1.8, 4, 6), M(s * .25 * h / 1.8, h * .6, .18, -1.2), [.45, .45, .48]);
          b.part('cloth', new THREE.CapsuleGeometry(.08, .6 * h / 1.8, 4, 6), M(s * .12, h * .22, 0), [.35, .35, .38]); }
        if (type === 'conductor') { b.part('cloth', new THREE.CylinderGeometry(.16, .17, .12, 12), M(0, h * .98, .05), [.15, .15, .2]); b.part('brass', new THREE.BoxGeometry(.24, .02, .12), M(0, h * .94, .17)); }
      }
      const g = new THREE.Group(); b.finish(g, true); return g;
    }
    function dress(e) {
      e.inner.clear(); e.mixer = null; e.actions = {}; e.headBone = null; e.current = null;
      const R = rigs && rigs[e.type];
      if (R && cloneSkinned) {
        const model = cloneSkinned(R.scene); e.inner.add(model); e.inner.scale.setScalar(e.stats.height / R.src);
        e.mixer = new THREE.AnimationMixer(model);
        model.traverse(o => { if (!e.headBone && o.isBone && /head/i.test(o.name)) e.headBone = o; });
        for (const [name, clip] of Object.entries(R.clips)) e.actions[name] = e.mixer.clipAction(clip);
        if (e.type === 'conductor' && e.headBone) {
          // his cap, on whatever is left of his head
          const cap = new THREE.Group();
          const crown = new THREE.Mesh(new THREE.CylinderGeometry(.13, .14, .1, 12), solo('cloth')); crown.position.y = .1; cap.add(crown);
          const peak = new THREE.Mesh(new THREE.BoxGeometry(.2, .015, .1), solo('iron')); peak.position.set(0, .06, .12); cap.add(peak);
          const badge = new THREE.Mesh(new THREE.BoxGeometry(.06, .04, .01), solo('brass')); badge.position.set(0, .11, .14); cap.add(badge);
          model.updateMatrixWorld(true); const s = new THREE.Vector3(); e.headBone.getWorldScale(s); cap.scale.setScalar(1 / Math.max(.001, s.x) * e.inner.scale.x);
          e.headBone.add(cap);
        }
      } else e.inner.add(standIn(e.type));
    }
    function play(e, name, once) {
      const a = e.actions[name]; if (!a || e.current === name) return;
      const prev = e.current && e.actions[e.current];
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play();
      if (prev) a.crossFadeFrom(prev, .25, false);
      e.current = name;
    }
    function spawn(type, x, z, state, id, extra) {
      const K = KINDS[type], gr = new THREE.Group(), inner = new THREE.Group(); gr.add(inner); group.add(gr);
      const head = new THREE.Object3D(); head.position.set(0, K.head, .12); gr.add(head); gr.userData.head = head; gr.userData.headHeight = K.head;
      const kind = type === 'conductor' ? 'warden' : type === 'crawler' ? 'crawler' : 'stalker';
      const e = Object.assign({ id: id || nextId++, kind, voiceKind: kind, type, train: true, eclipse: true, g: gr, inner,
        stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height },
        pos: new THREE.Vector3(x, 0, z), yaw: Math.PI, hp: K.hp, state: state || 'chase', t: 0, cool: 0, attackN: 0, seenAttack: 0, dead: false,
        tx: x, tz: z, tyaw: Math.PI, wake: 0, pose: 'stand', spd: 0, step: null, stepT: 0, voiceT: rand(2, 6), rest: null, mixer: null, actions: {}, current: null,
        pace: type === 'passenger' ? rand(.75, 1.15) : 1 }, extra || {});
      dress(e); enemies.push(e);
      if (type === 'conductor') conductor = e;
      return e;
    }
    function removeEnemy(e) { group.remove(e.g); const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); if (conductor === e) conductor = null; }
    function clearEnemies() { for (const e of enemies.slice()) removeEnemy(e); conductor = null; }

    /* ---------- sound ---------- */
    const audio = () => env.audio && env.audio();
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a) return;
      const n = a.ac.currentTime + delay, o = a.ac.createOscillator(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + Math.min(.04, dur / 4)); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      o.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      o.start(n); o.stop(n + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = audio(); if (!a || !a.noise) return;
      const n = a.ac.currentTime + delay, s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + dur * .15); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      s.connect(f); f.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      s.start(n); s.stop(n + dur + .05);
    }
    // The steam whistle: two pipes a little out of tune, rising and falling away.
    function whistle(delay = 0, v = .05) { for (const [f, k] of [[392, 1], [466, .8], [587, .5]]) { tone('sine', f * .97, f, 2.4, v * k, delay); tone('triangle', f * .985, f * .995, 2.4, v * k * .3, delay); } whoosh(1200, 2.4, v * .5, delay, 2, 900); }
    const chime = () => { tone('sine', 660, 660, .9, .05); tone('sine', 523, 523, 1.2, .05, .45); };
    function place(x, z, range) {
      const me = env.local && env.local(); if (!me) return [0, 0];
      const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), yaw = me.yaw || 0, right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      return [clamp01(1 - d / range), d > .1 ? right / d : 0];
    }
    // The run of the train: a low rumble (louder outside and in the tunnels), wind over the tender.
    let rumble = null, jointT = 0;
    function startRumble() {
      const a = audio(); if (!a || rumble || !a.noise) return;
      const s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), gn = a.ac.createGain(), w = a.ac.createBufferSource(), wf = a.ac.createBiquadFilter(), wg = a.ac.createGain();
      s.buffer = a.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 160; gn.gain.value = .0001; s.connect(f); f.connect(gn); gn.connect(a.out); s.start();
      w.buffer = a.noise; w.loop = true; wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = .5; wg.gain.value = .0001; w.connect(wf); wf.connect(wg); wg.connect(a.out); w.start();
      rumble = { s, f, g: gn, w, wf, wg, ac: a.ac };
    }
    function stopSound() {
      if (!rumble) return;
      const n = rumble.ac.currentTime;
      for (const gn of [rumble.g, rumble.wg]) { gn.gain.cancelScheduledValues(n); gn.gain.setValueAtTime(gn.gain.value, n); gn.gain.linearRampToValueAtTime(0, n + .3); }
      for (const s of [rumble.s, rumble.w]) try { s.stop(n + .4); } catch (e) { /* stopped */ }
      rumble = null;
    }
    function soundStep(dt, me) {
      startRumble();
      if (!rumble) return;
      const v = speed / TRACK.SPEED, inTunnel = tunnelAt(track), outdoors = me && (me.z > CARS[1].z0 && me.z < CARS[1].z1 || me.z > CARS[6].z1 || onPlatform(st, me.x, me.z));
      const n = rumble.ac.currentTime;
      rumble.g.gain.setTargetAtTime((.02 + .05 * v) * (inTunnel ? 1.9 : 1) * (outdoors ? 1.4 : 1), n, .3);
      rumble.f.frequency.setTargetAtTime(110 + 130 * v + (inTunnel ? 120 : 0), n, .3);
      rumble.wg.gain.setTargetAtTime(outdoors ? .03 * v + .002 : .002 * v, n, .4);
      // the rail joints: a double knock each eighteen metres
      if (speed > .5) { jointT -= dt * speed; if (jointT <= 0) { jointT += TRACK.JOINT; const k = .025 + .03 * v; whoosh(90, .12, k, 0, 1.4, 60); whoosh(90, .12, k * .85, .11 + .04 / Math.max(.3, v), 1.4, 60); if (env.shake && v > .4) env.shake(.03 * v); } }
      if (braking && speed > .5 && frameN % 20 === 0) whoosh(2600, .5, .02 + .03 * v, 0, 6, 2300);
    }
    function ambience(dt, me) {
      roofT -= dt;
      if (roofT <= 0 && me) {
        // something walks on the roof, from the back to the front, over the survivor
        roofT = rand(28, 50);
        for (let i = 0; i < 6; i++) { const [vol, pan] = place(me.x + rand(-.5, .5), me.z + 6 - i * 2.4, 14); whoosh(140, .18, .08 * Math.max(.3, vol), i * .55, 1.6, 70, pan); }
      }
    }

    /* ---------- lights ---------- */
    // The game's setLight scales a level by the light's userData.scale (none would give NaN and a black frame).
    function setL(l, k) { if (l.userData.scale === undefined) l.userData.scale = 1; if (env.setLight) env.setLight(l, k); else l.intensity = k; }
    function makeLights() {
      const count = low() ? 3 : 5;
      for (let i = 0; i < count; i++) { const l = new THREE.PointLight(0xffc98a, 0, 7.5, 1.6); group.add(l); lights.push(l); }
      fireLight = new THREE.PointLight(0xff7a2a, 0, 6, 1.8); fireLight.position.set(XC, 1, BOILER + .5); front.add(fireLight);
      lanternLight = new THREE.PointLight(0xff5a20, 0, 7, 1.7); group.add(lanternLight);
      stationLight = new THREE.PointLight(0xffd090, 0, 16, 1.4); outside.add(stationLight);
    }
    let lampLevel = 0, emergency = 1;
    function lightStep(dt, viewer) {
      const inTunnel = tunnelAt(track), vx = viewer ? viewer.x : XC, vz = viewer ? viewer.z : 50;
      lampLevel += ((power ? 1 : 0) - lampLevel) * Math.min(1, dt * (power ? 1.2 : 6));
      const flick = inTunnel ? (Math.sin(clock * 23) * Math.sin(clock * 7.3) > .35 ? .25 : 1) : 1;
      materials().lamp.emissiveIntensity = .05 + 2.2 * lampLevel * flick;
      const pool = [];
      for (const l of lamps) {
        if (l.car >= REAR_CAR && !rearOn) continue;
        const d = Math.hypot(l.x - vx, l.z - vz); if (d > 14) continue;
        let k = 0;
        if (l.kind === 'ceil') k = 1.6 * lampLevel * flick;
        else if (l.kind === 'table') k = 1.0 * lampLevel * flick;
        else if (l.kind === 'emergency') k = .5 * (1 - lampLevel) * (.75 + .25 * Math.sin(clock * 3 + l.flick));
        else if (l.kind === 'stove') k = 1.4 * (.8 + .2 * Math.sin(clock * 9));
        if (k > .02) pool.push([l, d, k]);
      }
      pool.sort((a, b) => a[1] - b[1]);
      lights.forEach((L, i) => {
        const p = pool[i]; if (!p) { setL(L, 0); return; }
        L.position.set(p[0].x, p[0].y, p[0].z + (p[0].car >= REAR_CAR ? rearOff : 0));
        L.color.setHex(p[0].kind === 'emergency' ? 0xff3a2a : p[0].kind === 'stove' ? 0xff8a40 : 0xffc98a);
        setL(L, p[2]);
      });
      setL(fireLight, 2.2 * (.8 + .2 * Math.sin(clock * 11) * Math.sin(clock * 4.1)));
      if (conductor && !conductor.dead) { lanternLight.position.set(conductor.pos.x + Math.sin(conductor.yaw) * .4, 1.1, conductor.pos.z + Math.cos(conductor.yaw) * .4); setL(lanternLight, 1.8 * (.85 + .15 * Math.sin(clock * 13))); }
      else setL(lanternLight, 0);
      emergency = 1 - lampLevel;
      torchK += (1 - torchK) * Math.min(1, dt * 6);
    }

    /* ---------- the run ---------- */
    function noise(x, z, r) { heard.push({ x, z, r }); }
    // The train's place on the line and the scenery that passes it.
    function trackStep(dt) {
      const limit = TRACK.SPEED;
      if (stopped) speed = 0;
      else if (braking) speed = Math.max(0, speed - TRACK.BRAKING * dt);
      else speed = Math.min(limit, speed + TRACK.PULL * dt);
      track += speed * dt;
      if (stage === STAGE.BRAKE && !stopped) {
        const d = haltAt - track;
        if (speed <= 0 && braking) {
          if (atPlatform(d)) { stopped = true; creep = d; arriveHalt(); }
          else if (d > TRACK.WINDOW[1] && verdictShown !== 'short') { verdictShown = 'short'; if (env.banner) env.banner('SHORT OF THE PLATFORM', { tone: 'danger', kicker: `${Math.round(d)} m to go · let the brake off, then brake again`, duration: 3.2 }); }
          else if (d < TRACK.WINDOW[0] && verdictShown !== 'past') { verdictShown = 'past'; nextHalt(); }
        }
        if (overran(d) && verdictShown !== 'past') { verdictShown = 'past'; nextHalt(); }
      }
      // the last metres to the mark, crept up slowly
      if (stopped && Math.abs(creep) > .01) { const k = Math.sign(creep) * Math.min(Math.abs(creep), dt * 3); track += k; creep -= k; }
    }
    function nextHalt() {
      halt++; haltAt = clearOfTunnels(track + TRACK.NEXT); braking = false; setHaltSign();
      if (env.banner) env.banner(`PAST ${HALTS[(halt - 1) % HALTS.length]}`, { tone: 'danger', kicker: `Next: ${HALTS[halt % HALTS.length]} · brake at the green signal`, duration: 3.6 });
      whistle(.3);
    }
    function arriveHalt() {
      stopped = true; st.stopped = true; braking = true; if (env.gridChanged) env.gridChanged();
      if (env.banner) env.banner(HALTS[halt % HALTS.length], { tone: 'objective', kicker: 'The train stands at the platform. Step off by the cab door.', duration: 4 });
      setStage(STAGE.OFF); whistle(0, .04); whoosh(400, 3, .06, 0, .5, 60);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), eu = new THREE.Euler();
    function scenery(dt) {
      const zOf = b => ((b + track) % LOOP + LOOP) % LOOP - 160, e = eu;
      // No tree grows through a platform: those close in on the east side are left out where a halt, the junction or
      // the siding stands (their spans in z, from where they are on the line).
      const spans = [];
      if (haltGroup.visible) spans.push(TRACK.REF_Z - (haltAt - track) - 12, TRACK.REF_Z - (haltAt - track) + PLATFORM.z1 + 12);
      if (junction.visible) { const jz = TRACK.REF_Z - (junctionAt - track); spans.push(jz - 46, jz + 46); }
      if (siding.visible) { const sz = TRACK.REF_Z - (boardAt - track); spans.push(sz - 36, sz + 36); }
      treeBase.forEach((t, i) => {
        const z = zOf(t.z); let k = t.k;
        if (t.x > X1 && t.x < X1 + 16) for (let j = 0; j < spans.length; j += 2) if (z > spans[j] && z < spans[j + 1]) { k = 0; break; }
        v.set(t.x, t.y, z); q.setFromEuler(e.set(0, t.r, 0)); s.setScalar(k); trees.setMatrixAt(i, m4.compose(v, q, s));
      });
      trees.instanceMatrix.needsUpdate = true;
      poleBase.forEach((p, i) => { v.set(p.x, -1.15, zOf(p.z)); q.identity(); s.setScalar(1); poles.setMatrixAt(i, m4.compose(v, q, s)); });
      poles.instanceMatrix.needsUpdate = true;
      for (const g of groundMeshes) g.material.map.offset.y = -track / LOOP * g.material.map.repeat.y;
      ballast.material.map.offset.y = -track / (LOOP / 60) % 1;
      // the tunnels: where the next one's bore is
      const k = ((track - TRACK.TUNNEL_AT) % TRACK.TUNNEL_EVERY + TRACK.TUNNEL_EVERY) % TRACK.TUNNEL_EVERY;
      // the tunnel last entered (its centre behind or around the cab) or the next one ahead
      const L = TRACK.TUNNEL_LENGTH, zLast = TRACK.REF_Z + k - L / 2, zNext = TRACK.REF_Z - (TRACK.TUNNEL_EVERY - k + L / 2);
      const zc = k < L + 320 ? zLast : zNext;
      tunnel.position.z = zc; tunnel.visible = zc - TRACK.TUNNEL_LENGTH / 2 < 220 && zc + TRACK.TUNNEL_LENGTH / 2 > -180;
      // the ghost junction and the halt, where they are on the line
      const jz = TRACK.REF_Z - (junctionAt - track); junction.position.z = jz; junction.visible = jz > -260 && jz < 320;
      const hz = TRACK.REF_Z - (haltAt - track); haltGroup.position.z = hz; haltGroup.visible = stage >= STAGE.BRAKE && hz > -300 && hz < 360;
      signalPost.position.z = TRACK.REF_Z - (haltAt - stopDistance(TRACK.SPEED) - 8 - track); signalPost.visible = haltGroup.visible || stage === STAGE.BRAKE && signalPost.position.z > -300 && signalPost.position.z < 200;
      const lz = haltGroup.visible ? hz + 8 : jz;
      stationLight.position.set(X1 + 5, 3, lz); setL(stationLight, (haltGroup.visible || junction.visible) && lz > -40 && lz < 140 ? 3.2 : 0);
      // the siding the survivor boarded at, falling behind; the cathedral nearing as the halt does
      const sz = TRACK.REF_Z - (boardAt - track); siding.position.z = sz; siding.visible = sz > -60 && sz < 420;
      const toHalt = Number.isFinite(haltAt) ? Math.max(0, haltAt - track) : 1600;
      cathedral.position.set(X1 + 70 + Math.min(1, toHalt / 1600) * 90, -2, TRACK.REF_Z - 150 - Math.min(1, toHalt / 1600) * 330);
      cathedral.visible = halt === 0 || stopped;
      // the rear cars, once they are cut loose, fall behind into the dark
      if (!rearOn) { rearOff += dt * Math.max(0, speed) * .55 + rearOff * dt * .5; rear.position.z = rearOff; rear.visible = rearOff < 260; }
    }
    function setStage(s) { if (s <= stage) return; stage = s; spawnT = Math.min(spawnT, 8); }
    function takeKey() {
      if (keyTaken || stage !== STAGE.KEY) return false;
      keyTaken = true; setStage(STAGE.POWER);
      if (env.banner) env.banner('THE CONDUCTOR’S KEY', { tone: 'objective', kicker: 'It opens the dining car. Keep it: the cathedral gate takes the same key.', duration: 3.6 });
      tone('triangle', 1400, 1100, .3, .04); tone('triangle', 1800, 1500, .3, .03, .12);
      noise(keyAt().x, keyAt().z, 8);
      return true;
    }
    function throwBreaker() {
      if (power || stage !== STAGE.POWER) return false;
      power = true; setStage(STAGE.ENGINE); junctionAt = track + 520;
      // The lights come on, front to back; the PA chimes; the sleepers get up; something boards at the back.
      noise(BREAKER.x, BREAKER.z, NOISE.breaker);
      for (const e of enemies) if (e.state === 'sleep' && e.type === 'passenger') { e.wake = 1; e.wakeDelay = rand(1.5, 9); }
      if (authoritative && !conductor) spawn('conductor', XC, 95.2, 'roam');
      if (env.banner) env.banner('POWER RESTORED', { tone: 'objective', kicker: 'The mail van’s lock is open. Get to the engine.', duration: 3.6 });
      chime(); paT = 1.6; whoosh(120, 2.4, .06, 0, .6, 40); if (env.shake) env.shake(.25);
      return true;
    }
    function pullBrake() {
      if (stage === STAGE.ENGINE) {
        brakeFails++; setStage(STAGE.UNCOUPLE);
        if (env.banner) env.banner('THE BRAKE WON’T HOLD', { tone: 'danger', kicker: 'The dead carriages are dragging the line open. Uncouple them behind the dining car.', duration: 4.4 });
        whoosh(1800, 1.4, .05, 0, 2, 400); tone('sawtooth', 70, 50, 1.2, .04);
        noise(BRAKE.x, BRAKE.z, NOISE.brake);
        return true;
      }
      if (stage !== STAGE.BRAKE || stopped) return false;
      braking = !braking; verdictShown = '';
      if (braking) { whoosh(900, 1.6, .06, 0, 1, 200); if (env.banner) env.banner('BRAKE ON', { tone: 'objective', kicker: `${Math.max(0, Math.round(haltAt - track))} m to ${HALTS[halt % HALTS.length]}`, duration: 2 }); }
      else { whoosh(300, .8, .04, 0, 1, 900); }
      noise(BRAKE.x, BRAKE.z, NOISE.brake);
      return true;
    }
    function startLever() { if (stage !== STAGE.UNCOUPLE || !rearOn) return false; if (lever <= 0) { lever = .001; noise(COUPLING.x, COUPLING.z, NOISE.lever); if (conductor && conductor.state !== 'down') { conductor.state = 'hunt'; conductor.heardAt = { x: COUPLING.x, z: COUPLING.z }; } whoosh(500, 1, .05, 0, 2, 200); } return true; }
    function uncouple() {
      rearOn = false; rearOff = .01; lever = UNCOUPLE_TIME; st.rear = false; setStage(STAGE.BRAKE);
      haltAt = clearOfTunnels(track + TRACK.DISTANCE); halt = 0; setHaltSign();
      if (env.gridChanged) env.gridChanged();
      // whatever is behind the coupling goes with the dead carriages
      for (const e of enemies.slice()) if (e.pos.z > CUT) { e.gone = true; e.rel = e.pos.z; }
      if (env.banner) env.banner('UNCOUPLED', { tone: 'objective', kicker: `The dead carriages fall away. Get back to the cab and stop at ${HALTS[0]}.`, duration: 4.4 });
      tone('square', 60, 40, .6, .06); whoosh(200, 2.6, .07, 0, .6, 50); if (env.shake) env.shake(.6);
      whistle(1.2);
      return true;
    }
    const keyAt = () => { const i = contents.indexOf('key'); const c = COMPARTMENTS[Math.max(0, i)]; return { x: X0 + .38, z: (c.z0 + c.z1) / 2 }; };
    function toggleComp(i, by) {
      if (!(i >= 0 && i < 12) || COMPARTMENTS[i].car >= REAR_CAR && !rearOn) return false;
      const open = st.comps[i] > .5; st.comps[i] = open ? 0 : 1;
      const c = COMPARTMENTS[i]; noise(53.2, c.doorZ, NOISE.door);
      const [v, pan] = place(53, c.doorZ, 16); whoosh(open ? 500 : 700, .4, .05 * Math.max(.2, v), 0, 3, open ? 300 : 400, pan);
      // a sleeper in there stirs at the door
      if (!open) for (const e of enemies) if (e.state === 'sleep' && e.room === i) e.wake = Math.max(e.wake, .6);
      return true;
    }

    /* ---------- the creatures' life ---------- */
    function targetsOf(list) { return list.filter(t => !t.hidden); }
    function nearestTarget(e, list) {
      let best = null, bd = Infinity;
      for (const t of list) { const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z) + (Math.abs(t.z - e.pos.z) > 6 ? 0 : 0); if (d < bd) { bd = d; best = t; } }
      return [best, bd];
    }
    function walk(e, goal, sp, dt) {
      sp *= rush; // a Blood Moon's pace (game.js)
      const now = clock;
      if (!e.step || now - e.stepT > .22 || Math.hypot(e.step.x - e.pos.x, e.step.z - e.pos.z) < .35) { e.step = pathStep(st, e.pos, goal); e.stepT = now; }
      const dx = e.step.x - e.pos.x, dz = e.step.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < .01) return;
      const k = Math.min(d, sp * dt);
      e.pos.x += dx / d * k; e.pos.z += dz / d * k;
      // bodies open the compartment door between them and where they are going
      const rp = roomOf(st, e.pos.x, e.pos.z), rt = roomOf(st, goal.x, goal.z);
      const want = rp === rt ? -1 : Number.isInteger(rt) ? rt : Number.isInteger(rp) ? rp : -1;
      if (want >= 0 && st.comps[want] < .5 && Math.abs(e.pos.z - COMPARTMENTS[want].doorZ) < 1.1 && Math.abs(e.pos.x - 52.95) < 1.1) toggleComp(want);
      resolve(st, e.pos, e.stats.radius);
      for (const o of enemies) if (o !== e && !o.dead && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < .6) { e.pos.x -= dx / d * k * .7; e.pos.z -= dz / d * k * .7; }
      e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6)); e.spd = k / Math.max(dt, 1e-4);
    }
    function attackCheck(e, t, d, K) {
      if (t && d < K.reach && e.cool <= 0 && e.state !== 'attack' && Math.abs((t.y || 0)) < 1.5) {
        e.state = 'attack'; e.t = 0; e.struck = false; e.yaw = Math.atan2(t.x - e.pos.x, t.z - e.pos.z);
        if (env.voice) env.voice(e.kind, 'attack', e.pos.x, e.stats.height, e.pos.z, 1);
        return true;
      }
      return false;
    }
    function updateEnemy(e, dt, list) {
      const K = KINDS[e.type];
      e.t += dt; e.cool = Math.max(0, e.cool - dt); e.voiceT -= dt;
      if (e.gone) return;
      if (e.state === 'down') { if (e.type === 'conductor' && e.t > CONDUCTOR.down) { e.state = 'rise'; e.t = 0; e.hp = CONDUCTOR.hp; e.dead = false; if (env.voice) env.voice('warden', 'wake', e.pos.x, 2, e.pos.z, 1); } return; }
      if (e.state === 'sleep') {
        // disturbed by light, footsteps, a shot, or the lights coming on
        for (const t of list) {
          const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z); if (d > 9) continue;
          const seen = clear(st, t.x, t.z, e.pos.x, e.pos.z, 1.0);
          if (d < 1.6) e.wake = 1;
          else if (seen && t.torch) { const fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw); if ((fx * (e.pos.x - t.x) + fz * (e.pos.z - t.z)) / d > .9 && d < 6) e.wake += dt * .45; }
          if (seen && t.moving && !t.crouching && d < (t.running ? 6 : 3)) e.wake += dt * (t.running ? .8 : .35);
        }
        for (const n of heard) if (Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < n.r) e.wake = Math.max(e.wake, n.r >= NOISE.shot ? 1 : e.wake + .25);
        if (e.wakeDelay !== undefined) { e.wakeDelay -= dt; if (e.wakeDelay <= 0) e.wake = 1; }
        if (e.wake >= 1) { e.state = 'rise'; e.t = 0; if (env.voice) env.voice(e.kind, 'wake', e.pos.x, 1, e.pos.z, .9); }
        else e.wake = Math.max(0, e.wake - dt * .05);
        return;
      }
      if (e.state === 'rise' || e.state === 'climb') { if (e.t > (e.state === 'climb' ? 1.3 : K.rise)) { e.state = e.type === 'conductor' ? 'roam' : 'chase'; e.t = 0; e.pose = 'stand'; } return; }
      const [t, d] = nearestTarget(e, targetsOf(list));
      if (e.state === 'attack') {
        if (!e.struck && e.t > (e.type === 'conductor' ? .6 : .4)) { e.struck = true; e.attackN++; }
        if (e.t > (e.type === 'conductor' ? 1.25 : .9)) { e.state = e.type === 'conductor' ? 'hunt' : 'chase'; e.t = 0; e.cool = K.cooldown; }
        return;
      }
      if (!t) return;
      if (attackCheck(e, t, d + (e.type === 'conductor' ? 0 : .0), K)) { e.lurkT = 0; e.still = false; return; }
      e.still = false;
      if (CAI && e.lurkT > 0) {
        // Stood up in the aisle behind someone: it moves only while no one looks, and only once it is close does it run.
        e.lurkT -= dt; e.yaw = angle(e.yaw, Math.atan2(t.x - e.pos.x, t.z - e.pos.z), Math.min(1, dt * 4));
        if (d < 2.6 || e.hitAt > clock - 1) { e.lurkT = 0; if (env.voice) env.voice(e.kind, 'scream', e.pos.x, e.stats.height, e.pos.z, 1); }
        else if (lookedAt(e, list, false)) { e.still = true; e.spd = 0; return; }
        else { walk(e, t, 1.15, dt); return; }
      }
      if (CAI && e.type !== 'crawler' && (e.type === 'passenger' || e.state === 'hunt')) {
        // Caught in a torch down the corridor: it stands stock still and stares back, then comes on in a lurch.
        e.caught = CAI.caughtStep(e.caught, d > (e.type === 'conductor' ? 8 : 4) && lookedAt(e, list, true), dt, e.type === 'conductor' ? 1.1 : CAI.CAUGHT.budget);
        if (e.caught.still) { e.still = true; e.spd = 0; e.yaw = angle(e.yaw, Math.atan2(t.x - e.pos.x, t.z - e.pos.z), Math.min(1, dt * 8)); return; }
      }
      const lurch = e.caught && e.caught.lurch > 0 ? CAI.CAUGHT.speed : 1;
      if (e.type === 'conductor') {
        // He walks forward down the train, lantern up; he hears shots and the coupling, and runs at what he sees.
        for (const n of heard) if (Math.hypot(n.x - e.pos.x, n.z - e.pos.z) < CONDUCTOR.hearing + n.r * .5) { e.heardAt = { x: n.x, z: n.z }; if (e.state !== 'hunt') { e.state = 'hunt'; e.t = 0; if (env.voice) env.voice('warden', 'scream', e.pos.x, 2.3, e.pos.z, 1); } }
        if (d < CONDUCTOR.sight && clear(st, e.pos.x, e.pos.z, t.x, t.z)) { e.heardAt = { x: t.x, z: t.z }; if (e.state !== 'hunt') { e.state = 'hunt'; e.t = 0; if (env.voice) env.voice('warden', 'howl', e.pos.x, 2.3, e.pos.z, 1); } }
        const goal = e.state === 'hunt' && e.heardAt ? (d < 20 ? t : e.heardAt) : t;
        if (e.state === 'hunt' && e.heardAt && goal === e.heardAt && Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) < 1) { e.state = 'roam'; e.heardAt = null; }
        walk(e, goal, (e.state === 'hunt' ? CONDUCTOR.hunt : CONDUCTOR.walk) * lurch, dt);
      } else {
        const sp = (e.type === 'crawler' ? CRAWLER.chase : PASSENGER.chase * e.pace) * (d > 18 ? .8 : 1) * lurch;
        walk(e, t, sp, dt);
      }
      if (e.voiceT <= 0 && env.voice) { e.voiceT = rand(4, 9); env.voice(e.kind, e.type === 'conductor' ? 'breath' : 'moan', e.pos.x, e.stats.height, e.pos.z, .7); }
    }
    // More of them come as the night goes on: crawlers in through the mail van's windows and over the tender.
    function spawner(dt, list) {
      spawnT -= dt;
      if (spawnT > 0 || stage < STAGE.ENGINE || stage >= STAGE.OFF) return;
      const live = enemies.filter(e => !e.dead && !e.gone).length, cap = 6 + stage + (players - 1) * 2;
      spawnT = stage === STAGE.BRAKE ? rand(6, 9) : rand(10, 15);
      if (live >= Math.min(12, cap)) return;
      const spots = stage === STAGE.BRAKE ? [[XC, 12.2], [XC, 16.4], [53.3, 19.8]] : [[53.3, 20.4], [51.7, 26.4], [53.3, 32.2], [XC, 14]];
      const free = spots.filter(([x, z]) => list.every(t => Math.hypot(t.x - x, t.z - z) > 5));
      const [x, z] = (free.length ? free : spots)[Math.random() * (free.length || spots.length) | 0];
      const e = spawn('crawler', x, z, 'climb'); e.t = 0;
      const [v, pan] = place(x, z, 24); whoosh(1300, .5, .07 * Math.max(.25, v), 0, 3, 500, pan); tone('square', 120, 60, .2, .03 * v);
    }
    // Behind you: one of the sleepers you walked past is standing in the aisle a few metres behind your back, facing you.
    // It comes on only while no one is looking (or it gets up from nowhere, if no sleeper is behind).
    function behindYou(dt, list, force) {
      if (!CAI) return false;
      if (!force) {
        behindT -= dt;
        if (behindT > 0 || stage >= STAGE.OFF || (env.scareAuto && !env.scareAuto())) return false;
      }
      const live = targetsOf(list).filter(t => !onPlatform(st, t.x, t.z)), t = live[Math.random() * live.length | 0];
      if (!t || (!force && enemies.some(e => !e.dead && !e.gone && e.state !== 'sleep' && Math.hypot(e.pos.x - t.x, e.pos.z - t.z) < 7))) { behindT = 6; return false; }
      const unseen = (x, z) => live.every(o => CAI.outOfView(o.x, o.z, o.yaw || 0, x, z) || !clear(st, o.x, o.z, x, z, 1.5));
      const spot = (z) => { const p = { x: spineX(z), z }; resolve(st, p, PASSENGER.radius); return p; };
      // A sleeper behind them, near enough to have been walked past.
      const back = Math.cos(t.yaw || 0) > 0 ? 1 : -1;  // which way along the train is behind them (forward is -cos yaw)
      let e = enemies.find(o => o.type === 'passenger' && o.state === 'sleep' && (o.pos.z - t.z) * back > 3 && Math.abs(o.pos.z - t.z) < 14);
      let p = null;
      for (const dz of e ? [e.pos.z - t.z] : [6.5, 5.5, 8, 9.5].map(v => v * back)) {
        const q = spot(t.z + dz);
        if (Math.hypot(q.x - t.x, q.z - t.z) < 4.5 || !inTrainBounds(st, q.x, q.z) || !CAI.inPlainSight(sees, t.x, t.z, q.x, q.z, .3) || !unseen(q.x, q.z)) continue;
        p = q; break;
      }
      if (!p) { behindT = 6; return false; }
      if (!e) {
        if (enemies.filter(o => !o.dead && !o.gone).length >= 12) { behindT = 8; return false; }
        e = spawn('passenger', p.x, p.z, 'chase');
      }
      e.state = 'chase'; e.t = 0; e.pose = 'stand'; e.rest = null; e.wake = 0;
      e.pos.x = e.tx = p.x; e.pos.z = e.tz = p.z; e.yaw = e.tyaw = Math.atan2(t.x - p.x, t.z - p.z);
      e.lurkT = rand(8, 12); behindN++; behindT = rand(60, 100);
      if (t.local) {
        const [v, pan] = place(p.x, p.z, 10); tone('sine', 70, 52, .7, .05 * Math.max(.4, v), 0, pan); whoosh(420, .5, .05 * Math.max(.4, v), 0, 3, 200, pan);
        if (env.caption) env.caption('[A seat creaks behind you.]');
      }
      return true;
    }
    function scares(dt, me) {
      faceT -= dt;
      if (faceMesh.visible) { faceMesh.userData.t -= dt; faceMesh.material.opacity = clamp01(faceMesh.userData.t * 4) * .9; if (faceMesh.userData.t <= 0) faceMesh.visible = false; }
      if (faceT > 0 || !me || !tunnelAt(track) || me.z < CARS[2].z0) return;
      // a pale face at the next window along, outside, gone as you look
      const side = Math.random() < .5 ? -1 : 1, car = CARS[carAt(me.z)], wins = car ? windowsFor(car, side) : [];
      const ahead = wins.map(([a, b]) => (a + b) / 2).filter(z => z < me.z - 1.2 && z > me.z - 6)[0];
      if (ahead === undefined) { faceT = 2; return; }
      faceT = rand(26, 44);
      faceMesh.position.set(side < 0 ? X0 - .25 : X1 + .25, 1.45, ahead); faceMesh.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      faceMesh.visible = true; faceMesh.userData.t = .55;
      const [v, pan] = place(faceMesh.position.x, ahead, 8); whoosh(260, .25, .1 * Math.max(.4, v), 0, 2, 120, pan); tone('sawtooth', 230, 90, .35, .03);
    }

    /* ---------- every frame ---------- */
    let rush = 1; // creature pace from the game (a Blood Moon speeds them up)
    function update(dt, ctx) {
      if (!shown) return;
      clock += dt; frameN++;
      const list = ctx.targets || [];
      lastTargets = list; authoritative = ctx.authoritative !== false; players = ctx.players || 1;
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1;
      const me = ctx.local;
      if (authoritative) {
        trackStep(dt);
        // noise: shots and feet
        for (const t of list) {
          const key = t.id || (t.local ? 'me' : 'x'), shots = t.shots || 0, was = shotSeen.has(key) ? shotSeen.get(key) : shots;
          if (shots > was) noise(t.x, t.z, NOISE.shot);
          shotSeen.set(key, shots);
          if (t.moving && t.running && frameN % 15 === 0) noise(t.x, t.z, NOISE.run);
        }
        // the breaker: held for a moment
        if (breakerT > 0 && !power) { breakerT += dt; if (breakerT >= BREAKER_TIME) throwBreaker(); }
        // the coupling: while someone holds the lever, and only with everyone in front of it
        if (stage === STAGE.UNCOUPLE && rearOn && lever > 0) {
          const holding = list.some(t => canLever(t)), behind = list.some(t => t.z > CUT - .1);
          if (holding && !behind) { lever += dt; if (Math.floor(lever) !== Math.floor(lever - dt)) whoosh(180, .4, .04, 0, 3, 120); }
          if (lever >= UNCOUPLE_TIME) uncouple();
        }
        for (const e of enemies) updateEnemy(e, dt, list);
        behindYou(dt, list, false);
        heard.length = 0;
        spawner(dt, list);
        for (const e of enemies.slice()) if (e.gone && rearOff > 140) removeEnemy(e);
      } else {
        // a guest: bodies glide to the host's places
        const k = Math.min(1, dt * 10);
        for (const e of enemies) { e.pos.x += (e.tx - e.pos.x) * k; e.pos.z += (e.tz - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k); }
        if (!stopped) track += speed * dt;
      }
      // doors: the gangway doors slide for anyone near them; the compartment doors as they were left
      for (let i = 0; i < DOORS.length; i++) {
        const d = DOORS[i], locked = d.lock === 'key' && !keyTaken || d.lock === 'power' && !power, cut = d.z > CUT && !rearOn;
        let want = 0;
        if (!locked && !cut) { for (const t of list) if (Math.abs(t.z - d.z) < 1.9 && Math.abs(t.x - XC) < 1.4) want = 1; if (me && Math.abs(me.z - d.z) < 1.9 && Math.abs(me.x - XC) < 1.4) want = 1; for (const e of enemies) if (!e.dead && !e.gone && e.state !== 'sleep' && Math.abs(e.pos.z - d.z) < 1.6) want = 1; }
        const was = st.doors[i]; st.doors[i] += (want - st.doors[i]) * Math.min(1, dt * 7);
        if ((was < .1) !== (st.doors[i] < .1) && me) { const [v, pan] = place(XC, d.z, 12); if (v > .05) whoosh(want ? 900 : 600, .35, .04 * v, 0, 3, want ? 500 : 300, pan); }
      }
      show(dt, ctx);
    }
    function show(dt, ctx) {
      const me = ctx.local, viewer = ctx.viewer || (env.local && env.local());
      scenery(dt); lightStep(dt, viewer); soundStep(dt, me); ambience(dt, me); scares(dt, me);
      if (paT > 0) { paT -= dt; if (paT <= 0 && env.banner) env.banner('“HOLLOW JUNCTION. THIS TRAIN DOES NOT STOP.”', { tone: 'danger', kicker: 'The sleepers behind you are getting up. Something got on at the back.', duration: 4.2 }); }
      // doors
      gangDoors.forEach((g, i) => { g.position.x = XC + st.doors[i] * 1.05; });
      compDoors.forEach((g, i) => { if (g) g.position.z = COMPARTMENTS[i].doorZ - st.comps[i] * .82; });
      // the key, the lever, the breaker, the brake
      const ka = keyAt(); keyMesh.position.set(ka.x + .25, .82, ka.z + .1); keyMesh.visible = !keyTaken; keyMesh.rotation.y += dt;
      keyMesh.userData.mat.emissiveIntensity = .4 + .5 * Math.max(0, Math.sin(clock * 4));
      leverMesh.rotation.x = -clamp01(lever / UNCOUPLE_TIME) * 1.2;
      breakerMesh.rotation.x = power ? -.9 : .9 - clamp01(breakerT / BREAKER_TIME) * 1.8;
      brakeMesh.rotation.z = braking || stopped ? .8 : 0;
      gunCases.forEach((g, i) => { g.userData.gun.visible = !(env.owns && env.owns(GUNS[i].id)); });
      // creatures
      const eye = me ? { x: me.x, z: me.z, yaw: me.yaw, torch: me.torch && !(env.torchOut && env.torchOut()) } : null;
      for (const e of enemies) {
        if (e.gone) { e.g.position.set(e.pos.x, 0, e.rel + rearOff); e.g.visible = rear.visible; if (e.mixer) e.mixer.update(dt); continue; }
        e.g.visible = true; e.g.position.set(e.pos.x, 0, e.pos.z); e.g.rotation.y = e.yaw;
        const s = e.state, awake = s === 'chase' || s === 'roam' || s === 'hunt' || s === 'attack';
        // Stop-motion down the corridor; eyes that hold the torch.
        const far = !eye || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > 4.5;
        const mdt = dread ? dread.hold(e, e.g, dt, creepy() && far && (s === 'chase' || s === 'roam' || s === 'hunt')) : dt;
        if (dread) dread.shine(e, eye, EYES[e.type], awake ? (s === 'roam' ? .6 : 1) : 0, sees);
        if (s === 'sleep') {
          const r = e.rest || { y: 0, pitch: 0 };
          e.inner.rotation.x = r.pitch; e.inner.position.y = r.y + (e.wake > .3 ? Math.sin(clock * 30) * .01 * e.wake : 0);
        } else if (s === 'rise') { const k = clamp01(e.t / KINDS[e.type].rise), r = e.rest || { y: 0, pitch: 0 }; e.inner.rotation.x = r.pitch * (1 - k); e.inner.position.y = r.y * (1 - k); }
        else if (s === 'climb') { const k = clamp01(e.t / 1.3); e.inner.position.y = (1 - k) * .9; e.inner.rotation.x = (1 - k) * -.8; }
        else if (s === 'down') { e.inner.rotation.x = e.mixer && e.actions.death ? 0 : -1.4; e.inner.position.y = e.mixer && e.actions.death ? 0 : .3; }
        else { e.inner.rotation.x = 0; e.inner.position.y = e.mixer ? 0 : Math.abs(Math.sin(clock * 7 + e.id)) * .03; }
        if (e.mixer) {
          const moving = s === 'chase' || s === 'roam' || s === 'hunt';
          play(e, s === 'down' ? (e.actions.death ? 'death' : 'idle') : s === 'attack' ? (e.actions.attack ? 'attack' : 'walk') : moving ? 'walk' : (e.actions.idle ? 'idle' : 'walk'), s === 'down' || s === 'attack');
          if (e.actions.walk) e.actions.walk.timeScale = e.still ? 0 : moving ? Math.max(.5, (e.spd || 1) / (e.type === 'crawler' ? 2 : 1.3)) : .3;
          e.mixer.update(s === 'sleep' ? 0 : mdt);
        }
      }
      // blows land on whoever is in reach when they fall, judged on each survivor's own screen
      if (me) for (const e of enemies) if (e.attackN !== e.seenAttack) {
        e.seenAttack = e.attackN;
        if (!e.gone && Math.hypot(me.x - e.pos.x, me.z - e.pos.z) < KINDS[e.type].reach + .5) { env.hurt && env.hurt(e, KINDS[e.type].damage); }
        whoosh(700, .3, .05, 0, 2, 200);
      }
    }

    /* ---------- survivors' guns ---------- */
    function trace(o, d, max) {
      let best = null;
      for (const e of enemies) {
        if (e.dead || e.gone || e.state === 'down') continue;
        const K = KINDS[e.type], ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue;
        const r = K.radius, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
        if (t < 0 || t >= max || best && t >= best.distance) continue;
        const lying = e.state === 'sleep', top = lying ? .9 : K.height, y = o.y + d.y * t; if (y < 0 || y > top) continue;
        best = { e, distance: t, y, head: !lying && y > top * (e.type === 'crawler' ? .55 : .82) };
      }
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || !e.train || e.dead || e.state === 'down') return false;
      e.hitAt = clock;
      if (env.blood) env.blood(e.pos.x, e.stats.height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      return wound(e, damage);
    }
    function wound(e, damage) {
      e.hp -= damage;
      if (e.state === 'sleep') { e.wake = 1; }
      if (e.type === 'conductor' && e.state !== 'attack') { const me = lastTargets[0]; if (me) { e.heardAt = { x: me.x, z: me.z }; e.state = 'hunt'; } }
      if (e.hp > 0) return false;
      e.hp = 0; e.dead = true; e.state = 'down'; e.t = 0;
      if (env.voice) env.voice(e.kind, 'death', e.pos.x, e.stats.height * .8, e.pos.z, 1);
      return true;
    }
    function laser(x, z, range) {
      const out = [];
      for (const e of enemies) if (!e.dead && !e.gone && Math.hypot(e.pos.x - x, e.pos.z - z) < range && clear(st, x, z, e.pos.x, e.pos.z, 1) && wound(e, e.type === 'conductor' ? 20 : 99)) out.push(e);
      noise(x, z, NOISE.laser);
      return out;
    }
    function bodyBlocks(from, to, r) {
      for (const e of enemies) {
        if (e.dead || e.gone || e.state === 'down' || e.state === 'sleep') continue;
        const min = r + e.stats.radius * .8, now = Math.hypot(to.x - e.pos.x, to.z - e.pos.z);
        if (now < min && now < Math.hypot(from.x - e.pos.x, from.z - e.pos.z)) return true;
      }
      return false;
    }
    function frameHead(e) {
      if (!e || !e.headBone) return;
      e.g.updateMatrixWorld(true); const head = e.g.userData.head;
      e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten a second: [stage, flags, breaker*10, lever*10, speed*10, track, haltAt, halt, clock*10,
    //   compartments bits, rearOff*10, enemies [[id, type, x*10, z*10, yaw*100, state, attacks, hp*10, gone]]]
    function frame() {
      const flags = (power ? 1 : 0) | (keyTaken ? 2 : 0) | (rearOn ? 4 : 0) | (braking ? 8 : 0) | (stopped ? 16 : 0);
      return [stage, flags, Math.round(breakerT * 10), Math.round(lever * 10), Math.round(speed * 10), Math.round(track), Number.isFinite(haltAt) ? Math.round(haltAt) : -1, halt, Math.round(clock * 10),
        st.comps.reduce((b, v, i) => b | (v > .5 ? 1 << i : 0), 0), Math.round(rearOff * 10),
        enemies.slice(0, 20).map(e => [e.id, TYPES.indexOf(e.type), Math.round(e.pos.x * 10), Math.round((e.gone ? e.rel : e.pos.z) * 10), Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10), e.gone ? 1 : 0])];
    }
    function apply(data) {
      if (!Array.isArray(data) || data.length < 12 || !Array.isArray(data[11])) return;
      const num = v => Number.isFinite(v) ? v : 0, flags = num(data[1]) | 0;
      const was = stage, wasPower = power, wasKey = keyTaken, wasRear = rearOn, wasStopped = stopped, wasHalt = halt;
      if ((flags & 2) && !wasKey) { stage = Math.max(stage, STAGE.KEY); takeKeyShown(); }
      if ((flags & 1) && !wasPower) { stage = Math.max(stage, STAGE.POWER); power = false; throwBreaker(); }
      stage = Math.max(stage, Math.max(0, Math.min(5, num(data[0]) | 0)));
      if (stage >= STAGE.UNCOUPLE && was < STAGE.UNCOUPLE && env.banner) env.banner('THE BRAKE WON’T HOLD', { tone: 'danger', kicker: 'Uncouple the dead carriages behind the dining car.', duration: 4.4 });
      breakerT = num(data[2]) / 10; lever = num(data[3]) / 10; speed = num(data[4]) / 10;
      if (Math.abs(num(data[5]) - track) > 3) track = num(data[5]);
      haltAt = num(data[6]) >= 0 ? num(data[6]) : Infinity; halt = num(data[7]) | 0; if (halt !== wasHalt) setHaltSign();
      clock = Math.max(clock, num(data[8]) / 10 - 1);
      braking = !!(flags & 8);
      if (!(flags & 4) && wasRear) { rearOn = false; st.rear = false; rearOff = Math.max(.01, num(data[10]) / 10); if (env.gridChanged) env.gridChanged(); if (env.banner) env.banner('UNCOUPLED', { tone: 'objective', kicker: 'The dead carriages fall away. Back to the cab.', duration: 4 }); }
      if (!rearOn) rearOff = Math.max(rearOff, num(data[10]) / 10);
      stopped = !!(flags & 16); st.stopped = stopped;
      if (stopped && !wasStopped) { if (env.gridChanged) env.gridChanged(); arriveHalt(); }
      const bits = num(data[9]) | 0; for (let i = 0; i < 12; i++) st.comps[i] = bits & (1 << i) ? 1 : 0;
      const seen = new Set();
      for (const v of data[11].slice(0, 20)) {
        if (!Array.isArray(v) || v.length < 9 || !v.every(Number.isFinite)) continue;
        seen.add(v[0]);
        let e = enemies.find(o => o.id === v[0]);
        const type = TYPES[v[1]] || 'passenger', state = STATES[v[5]] || 'chase';
        if (!e) { e = spawn(type, v[2] / 10, v[3] / 10, state, v[0]); e.seenAttack = v[6]; if (state === 'sleep') e.rest = restFor(e.pos.x, e.pos.z); }
        e.tx = v[2] / 10; e.tz = v[3] / 10; e.tyaw = v[4] / 100;
        if (state !== e.state) { if (state === 'down' && clock - (e.hitAt || -9) < 1.6 && env.onKill) env.onKill(e, false); e.state = state; e.t = 0; e.dead = state === 'down'; }
        e.attackN = v[6]; e.hp = v[7] / 10;
        if (v[8] && !e.gone) { e.gone = true; e.rel = v[3] / 10; }
      }
      for (const e of enemies.slice()) if (!seen.has(e.id)) removeEnemy(e);
    }
    function takeKeyShown() { if (keyTaken) return; stage = STAGE.KEY; keyTaken = false; takeKey(); }
    function report() { if (!dealt.size) return null; return [...dealt].slice(-8).map(([id, total]) => [id, Math.round(total * 10)]); }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      let done = applied.get(peer); if (!done) applied.set(peer, done = new Map());
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total);
        const e = enemies.find(o => o.id === v[0]); if (e && !e.dead) wound(e, extra);
      }
    }
    // A survivor's request at position p (the host checks where they stand). action: 'comp', 'key', 'breaker',
    // 'lever', 'brake'. Returns whether it did anything.
    function act(action, arg, p, slack = 0) {
      if (!authoritative || !p) return false;
      if (action === 'comp') return Number.isInteger(arg) && arg >= 0 && arg < 12 && canComp(p, arg, slack) && toggleComp(arg);
      if (action === 'key') return canKey(st, p, contents.indexOf('key'), slack) && takeKey();
      if (action === 'breaker') { if (stage !== STAGE.POWER || power || !canBreaker(p, slack)) return false; if (breakerT <= 0) { breakerT = .001; whoosh(300, .6, .05, 0, 2, 120); noise(BREAKER.x, BREAKER.z, 12); } return true; }
      if (action === 'lever') return canLever(p, slack) && startLever();
      if (action === 'brake') return canBrake(p, slack) && pullBrake();
      return false;
    }
    // What a survivor at p could do here with E, or null: {type, arg, ready}.
    function interaction(p) {
      if (!p) return null;
      if (stage === STAGE.POWER && canBreaker(p) && !power) return { type: 'breaker', ready: true };
      if ((stage === STAGE.ENGINE || stage === STAGE.BRAKE && !stopped) && canBrake(p)) return { type: 'brake', ready: true };
      if (stage === STAGE.UNCOUPLE && rearOn && canLever(p)) return { type: 'lever', ready: true };
      for (let i = 0; i < GUNS.length; i++) {
        const g = GUNS[i]; if (!((g.car < REAR_CAR || rearOn) && !(env.owns && env.owns(g.id)) && near2(p, g, 1.3))) continue;
        if (g.lock && !cageOpen) return env.has && env.has(g.lock) ? { type: 'cage', ready: true } : { type: 'locked', arg: 'shard', ready: false };
        return { type: 'gun', arg: g.id, ready: true };
      }
      const ki = contents.indexOf('key');
      if (!keyTaken && canKey(st, p, ki)) return { type: 'key', ready: true };
      if (p.x > 52.4 && p.x < 54.2) { let best = -1, bd = 1.3; for (let i = 0; i < 12; i++) { if (COMPARTMENTS[i].car >= REAR_CAR && !rearOn) continue; const d = Math.abs(p.z - COMPARTMENTS[i].doorZ); if (d < bd && canComp(p, i)) { bd = d; best = i; } } if (best >= 0) return { type: 'comp', arg: best, ready: true }; }
      if (stage === STAGE.KEY && Math.abs(p.z - DOORS[2].z) < 1.6 && p.z > DOORS[2].z) return { type: 'locked', arg: 'key', ready: false };
      if (stage <= STAGE.POWER && Math.abs(p.z - DOORS[1].z) < 1.6 && p.z > DOORS[1].z && keyTaken) return { type: 'locked', arg: 'power', ready: false };
      return null;
    }

    // The strongroom cage opens for a survivor who carries the shard (on their own screen: it only guards the rifle).
    let cageOpen = false;
    function openCage() {
      const g = GUNS.find(o => o.lock); if (cageOpen || !g || !(env.has && env.has(g.lock))) return false;
      cageOpen = true; const c = gunCases[GUNS.indexOf(g)]; if (c && c.userData.cage) c.userData.cage.visible = false;
      tone('square', 300, 160, .25, .04); whoosh(700, .4, .05, 0, 2, 300);
      if (env.banner) env.banner('THE STRONGROOM CAGE', { tone: 'objective', kicker: 'The red shard from the eclipse turns the lock.', duration: 3 });
      return true;
    }

    /* ---------- building ---------- */
    let built = false;
    function architecture() {
      if (built) return; built = true;
      for (let ci = 2; ci < CARS.length; ci++) buildCar(ci);
      buildTender(); buildEngine(); buildFittings(); buildOutside(); makeLights();
    }
    // Where a sleeping body lies: on a berth, slumped at a table, or curled by the stove.
    function restFor(x, z) {
      if (compAt(x, z) >= 0) return { y: .62, pitch: -Math.PI / 2 };
      return { y: .14, pitch: -Math.PI / 2 };
    }
    // from: 'start' (onto the rear platform from the level before) or 'done' (the train already stands at the halt:
    // back from the level after, or come again after it was stopped).
    function build(worldSeed, from = 'start') {
      clearEnemies(); stopSound();
      seed = worldSeed | 0 || 1; entered = from;
      contents = stock(seed);
      if (!built) architecture();
      else rebuildCompartmentDressing();
      stage = 0; power = false; keyTaken = false; breakerT = 0; lever = 0; braking = false; stopped = false; rearOn = true; rearOff = 0; speed = TRACK.SPEED;
      track = (seed % 997) * 3; halt = 0; haltAt = Infinity; junctionAt = -1e9; clock = 0; nextId = 1; brakeFails = 0; creep = 0; verdictShown = '';
      spawnT = 20; behindT = rand(35, 60); behindN = 0; faceT = rand(8, 16); roofT = rand(14, 24); paT = 0; lampLevel = 0; boardAt = from === 'done' ? -1e9 : track - (TAIL - TRACK.REF_Z) + 4;
      cageOpen = false; gunCases.forEach(c => { if (c.userData.cage) c.userData.cage.visible = true; });
      Object.assign(st, defaultState());
      rear.position.z = 0; rear.visible = true;
      dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0;
      if (from === 'done') {
        stage = STAGE.OFF; power = true; keyTaken = true; rearOn = false; st.rear = false; rearOff = 400; rear.visible = false; stopped = true; st.stopped = true;
        track = clearOfTunnels(track); speed = 0; haltAt = track; lampLevel = 1; setHaltSign();
      }
      if (!guestBuild) {
        if (from === 'done') { spawn('passenger', XC, 44, 'chase'); spawn('crawler', XC, 14, 'chase'); }
        else {
          // sleepers in their berths, diners at their tables, one by the guard's stove
          contents.forEach((c, i) => { if (c === 'sleeper') { const C = COMPARTMENTS[i], e = spawn('passenger', X0 + .38, (C.z0 + C.z1) / 2 + .85, 'sleep'); e.room = i; e.rest = restFor(e.pos.x, e.pos.z); e.yaw = 0; } });
          // diners fallen in the aisle between the tables
          for (const [x, z, yaw] of [[52.3, 43.5, .2], [52.7, 47.6, -.15], [52.4, 50.4, Math.PI * .9]]) { const e = spawn('passenger', x, z, 'sleep'); e.rest = restFor(x, z); e.yaw = yaw; }
          const g = spawn('passenger', 52.0, 94.6, 'sleep'); g.rest = restFor(52.0, 94.6); g.yaw = Math.PI / 2;
        }
      }
      load();
      return grid(st);
    }
    function rebuildCompartmentDressing() {
      // The dressing of the compartments (who lies where) follows the seed: rebuild those two cars.
      const keep = new Set([keyMesh, ...gangDoors, ...gunCases]);
      for (const o of rear.children.slice()) { rear.remove(o); if (!keep.has(o)) o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
      for (let i = lamps.length - 1; i >= 0; i--) if (lamps[i].car >= REAR_CAR) lamps.splice(i, 1);
      for (let ci = REAR_CAR; ci < CARS.length; ci++) buildCar(ci);
      gangways(true);
      DOORS.forEach((d, i) => { if (d.z > CUT && gangDoors[i]) rear.add(gangDoors[i]); });
      rear.add(keyMesh); gunCases.forEach((g, i) => { if (GUNS[i].car >= REAR_CAR) rear.add(g); });
    }
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) scene.add(group); else { scene.remove(group); stopSound(); }
    }
    const status = () => ({ stage: STAGES[stage], stageIndex: stage, power, key: keyTaken, cage: cageOpen, rear: rearOn, braking, stopped, speed, track, halt: HALTS[halt % HALTS.length],
      toHalt: Number.isFinite(haltAt) ? Math.round(haltAt - track) : null, lever: lever / UNCOUPLE_TIME, breaker: breakerT / BREAKER_TIME, entered,
      tunnel: tunnelAt(track), enemies: enemies.filter(e => !e.dead && !e.gone).length, conductor: conductor ? conductor.state : 'none', contents: contents.slice() });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, clearEnemies, stopSound, act, interaction, openCage,
      show: () => setShown(true), hide: () => setShown(false),
      guest(on) { guestBuild = !!on; },
      // QA and screenshots: stand a sleeper up in the aisle behind the survivors now (host or solo).
      creep: () => authoritative ? behindYou(0, lastTargets, true) : false,
      grid: () => grid(st),
      resolve: (p, r) => resolve(st, p, r),
      blocks: (x, y, z) => blocks(st, x, y, z),
      noise,
      leaving: p => leaving(st, p),
      enemies: () => enemies.filter(e => !e.dead && !e.gone && e.state !== 'sleep'),
      sleepers: () => enemies.filter(e => e.state === 'sleep'),
      status,
      // QA: jump the run to a stage, as if the ones before it were done.
      skipTo(name) {
        const s = STAGES.indexOf(name); if (s < 0 || !authoritative) return status();
        if (s > STAGE.KEY && !keyTaken) takeKey();
        if (s > STAGE.POWER && !power) throwBreaker();
        if (s > STAGE.ENGINE && stage === STAGE.ENGINE) pullBrake();
        if (s > STAGE.UNCOUPLE && rearOn) uncouple();
        if (s > STAGE.BRAKE && !stopped) { track = clearOfTunnels(track); haltAt = track; speed = 0; braking = true; stopped = true; st.stopped = true; if (env.gridChanged) env.gridChanged(); arriveHalt(); }
        return status();
      },
      get state() { return st; },
      get torch() { return torchK; },
      get dark() { return emergency; },
      get loaded() { return !!rigs || !loading; },
      get shown() { return shown; }
    };
  }

  return Object.freeze({
    KEY_ITEM, SHARD_ITEM, SIDING, N, CELL, H, XC, X0, X1, CARS, DOORS, STAGES, STAGE, COUPLING, BREAKER, BRAKE, CAB_DOOR, PLATFORM, EXIT, RAMP, START, BACK_ENTRY, RAMP_ENTRY, GUNS, AMMO, LASERS,
    TRACK, HALTS, UNCOUPLE_TIME, BREAKER_TIME, NOISE, PASSENGER, CRAWLER, CONDUCTOR, KINDS, STATES, TYPES, COMPARTMENTS, BOXES, SPINE, CUT, TAIL, BOILER, REAR_CAR,
    stream, stock, defaultState, resolve, blocks, clear, spineX, pathStep, roomOf, compAt, carAt, stopDistance, atPlatform, overran, tunnelAt, clearOfTunnels, leaving, grid,
    canKey, canBreaker, canLever, canBrake, canComp, onPlatform, create
  });
});
