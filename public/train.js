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

  // The real models the cars are dressed with (models/train/<file>.glb, credited in models/train/CREDITS.html).
  const PROPS = Object.freeze({ suitcase: 'suitcase', suitcase2: 'suitcase2', handlamp: 'handlamp', crate: 'crate' });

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
    // The painted stand-ins (no landscape kit, and in node for the tests): mahogany, velvet, carpet, planks, paint, coal.
    function woodTex() {
      const [c, x] = canvas(512, 512);
      x.fillStyle = '#4a2416'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) { const px = rand(0, 512), w = rand(1, 3); x.strokeStyle = `rgba(${Math.random() < .5 ? '20,8,4' : '110,60,36'},${rand(.06, .22)})`; x.lineWidth = w; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + rand(-8, 8), 170, px + rand(-8, 8), 340, px + rand(-6, 6), 512); x.stroke(); }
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
      for (let i = 0; i < 18; i++) blob(x, rand(0, 256), rand(0, 256), rand(6, 34), `rgba(${Math.random() < .3 ? '40,4,2' : '12,6,4'},.5)`, 'rgba(0,0,0,0)');
      speckle(x, 256, 256, 20);
      return tex(c);
    }
    function planksTex() {
      const [c, x] = canvas(256, 256);
      for (let i = 0; i < 8; i++) { const v = 52 + Math.random() * 22; x.fillStyle = `rgb(${v | 0},${v * .82 | 0},${v * .64 | 0})`; x.fillRect(i * 32, 0, 32, 256); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(i * 32, 0, 2, 256); }
      for (let i = 0; i < 10; i++) blob(x, rand(0, 256), rand(0, 256), rand(10, 40), 'rgba(10,6,4,.4)', 'rgba(0,0,0,0)');
      speckle(x, 256, 256, 18);
      return tex(c);
    }
    function plainTex(base, amt) { const [c, x] = canvas(128, 128); x.fillStyle = base; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 8; i++) blob(x, rand(0, 128), rand(0, 128), rand(10, 40), 'rgba(40,30,20,.3)', 'rgba(0,0,0,0)'); speckle(x, 128, 128, amt); return tex(c); }
    function coalTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#060606'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 500; i++) { const v = 10 + Math.random() * 40; x.fillStyle = `rgb(${v | 0},${v | 0},${v * 1.05 | 0})`; x.beginPath(); x.ellipse(rand(0, 256), rand(0, 256), rand(2, 8), rand(2, 6), rand(0, 3), 0, Math.PI * 2); x.fill(); }
      return tex(c, [2, 2]);
    }
    // Grime on the glass: a film, streaks of rain, and here and there the print of a hand from outside.
    function glassTex(hand) {
      const [c, x] = canvas(256, 256);
      x.fillStyle = 'rgba(30,36,40,.5)'; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 26; i++) blob(x, rand(0, 256), rand(120, 256), rand(20, 70), 'rgba(52,48,40,.35)', 'rgba(52,48,40,0)');
      for (let i = 0; i < 70; i++) { const px = rand(0, 256); x.strokeStyle = `rgba(160,170,175,${rand(.03, .1)})`; x.lineWidth = rand(1, 3); x.beginPath(); x.moveTo(px, rand(0, 100)); x.lineTo(px + rand(-6, 6), rand(140, 256)); x.stroke(); }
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
      return tex(c, [20, 52.5]);
    }
    function ballastTex() {
      const [c, x] = canvas(128, 256);
      x.fillStyle = '#1b1a18'; x.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 700; i++) { const v = 25 + Math.random() * 45; x.fillStyle = `rgb(${v | 0},${v * .96 | 0},${v * .9 | 0})`; x.fillRect(rand(0, 128), rand(0, 256), 3, 3); }
      return tex(c, [2, 210]);
    }
    function brickTex() {
      const [c, x] = canvas(256, 256);
      x.fillStyle = '#120d0b'; x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 16; r++) for (let k = -1; k < 9; k++) { const v = 28 + Math.random() * 22; x.fillStyle = `rgb(${v | 0},${v * .7 | 0},${v * .55 | 0})`; x.fillRect(k * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14); }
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
    // Blood, four ways in one image (2 x 2): a pool, a drag mark, a spatter and a smeared hand. Dark and wet.
    const BLOOD = Object.freeze({ pool: 0, drag: 1, spatter: 2, hand: 3 });
    function bloodTex() {
      const [c, x] = canvas(512, 512);
      x.clearRect(0, 0, 512, 512);
      const red = a => `rgba(${62 + Math.random() * 30 | 0},${3 + Math.random() * 5 | 0},${3 + Math.random() * 4 | 0},${a})`;
      const splash = (cx, cy, r, a, n = 18) => { x.fillStyle = red(a); x.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, k = r * (.7 + Math.random() * .45); i ? x.lineTo(cx + Math.cos(t) * k, cy + Math.sin(t) * k * .85) : x.moveTo(cx + Math.cos(t) * k, cy + Math.sin(t) * k * .85); } x.closePath(); x.fill(); };
      // 0: a pool, darker where it is deep
      for (let i = 0; i < 9; i++) splash(128 + rand(-40, 40), 128 + rand(-34, 34), rand(30, 62), .55);
      splash(128, 128, 70, .75, 26); blob(x, 124, 130, 60, 'rgba(22,1,1,.9)', 'rgba(22,1,1,0)');
      for (let i = 0; i < 30; i++) { const a = rand(0, 6.28), r = rand(78, 118); splash(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, rand(2, 7), .8, 8); }
      // 1: a body dragged: a broad smear fading along, its edges streaked
      for (let i = 0; i < 46; i++) { const t = i / 46, y = 492 - t * 450, w = 70 * (1 - t * .55); x.fillStyle = red(.7 * (1 - t * .8)); x.beginPath(); x.ellipse(384 + Math.sin(t * 5) * 10, y * .5 + 4, w * .5, 9, 0, 0, Math.PI * 2); x.fill(); }
      for (let i = 0; i < 14; i++) { const px = 384 + rand(-30, 30); x.strokeStyle = red(rand(.25, .55)); x.lineWidth = rand(1, 4); x.beginPath(); x.moveTo(px, rand(170, 240)); x.lineTo(px + rand(-6, 6), rand(10, 90)); x.stroke(); }
      // 2: a spatter on a wall: a burst, droplets and runs
      splash(128, 384, 26, .85, 16);
      for (let i = 0; i < 80; i++) { const a = rand(0, 6.28), r = rand(20, 110), s = rand(1, 6); splash(128 + Math.cos(a) * r, 384 + Math.sin(a) * r, s, .85, 7); }
      for (let i = 0; i < 9; i++) { const px = 128 + rand(-40, 40), py = 384 + rand(-10, 30); x.strokeStyle = red(.75); x.lineWidth = rand(2, 5); x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-2, 2), py + rand(30, 110)); x.stroke(); }
      // 3: a hand, slid down a door
      for (let k = 0; k < 7; k++) {
        const hx = 384 + k * 2, hy = 330 + k * 16, a = .6 - k * .07;
        x.fillStyle = red(a); x.beginPath(); x.ellipse(hx, hy, 24, 30, 0, 0, Math.PI * 2); x.fill();
        for (let f = 0; f < 5; f++) { x.beginPath(); x.ellipse(hx - 24 + f * 12, hy - 40 + Math.abs(2 - f) * 5 + (f === 0 ? 16 : 0), 5, 17, (f - 2) * .14, 0, Math.PI * 2); x.fill(); }
      }
      return tex(c);
    }
    // Brass number plates for the compartment doors, 1 to 6 in one image.
    function numbersTex() {
      const [c, x] = canvas(512, 96);
      for (let i = 0; i < 6; i++) {
        const g = x.createLinearGradient(0, 0, 0, 96); g.addColorStop(0, '#b38b45'); g.addColorStop(.5, '#7c5a26'); g.addColorStop(1, '#5a3f18');
        x.fillStyle = g; x.fillRect(i * 85 + 2, 2, 81, 92); x.strokeStyle = '#2a1a08'; x.lineWidth = 4; x.strokeRect(i * 85 + 8, 8, 69, 80);
        x.fillStyle = '#1a0f06'; x.font = 'bold 60px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), i * 85 + 42, 52);
      }
      speckle(x, 512, 96, 16);
      return tex(c);
    }
    // A pressure gauge's dial: cream enamel, the scale to 200, a red line near the top, the needle hard against it.
    function gaugeTex() {
      const [c, x] = canvas(256, 256), a0 = Math.PI * .75, span = Math.PI * 1.5;
      x.fillStyle = '#1a140c'; x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#d6cbb0'; x.beginPath(); x.arc(128, 128, 122, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#1a140c';
      for (let i = 0; i <= 40; i++) { const a = a0 + i / 40 * span, r0 = i % 5 ? 100 : 88; x.lineWidth = i % 5 ? 2 : 4; x.beginPath(); x.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); x.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); x.stroke(); }
      x.strokeStyle = '#9a1a10'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 106, a0 + span * .82, a0 + span); x.stroke();
      x.fillStyle = '#1a140c'; x.font = 'bold 20px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let i = 0; i <= 8; i++) { const a = a0 + i / 8 * span; x.fillText(String(i * 25), 128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); }
      x.font = '13px Georgia, serif'; x.fillText('LBS. ON SQ. IN.', 128, 176);
      const a = a0 + .86 * span; x.strokeStyle = '#0a0806'; x.lineWidth = 5; x.beginPath(); x.moveTo(128 - Math.cos(a) * 22, 128 - Math.sin(a) * 22); x.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); x.stroke();
      x.fillStyle = '#0a0806'; x.beginPath(); x.arc(128, 128, 11, 0, Math.PI * 2); x.fill();
      for (let i = 0; i < 6; i++) blob(x, rand(30, 226), rand(30, 226), rand(20, 60), 'rgba(40,28,12,.28)', 'rgba(40,28,12,0)');
      speckle(x, 256, 256, 14);
      return tex(c);
    }

    /* ---------- surfaces ---------- */
    // Photo-scanned PBR sets (Poly Haven, CC0) through the game's landscape kit (landscape.mjs), when it has one: varnished
    // mahogany, worn carpet and linoleum, damask and leather, tarnished brass and blackened steel, coal and ballast. Without
    // it (and in node, for the tests) the painted canvases above stand in. Every builder material takes per-vertex colour, so
    // one material serves many tones and each car draws one mesh a material.
    const KIT = typeof self !== 'undefined' && self.TSL && self.HollowLandscape && self.HollowLandscape.kit && self.HollowLandscape.kit.surface ? self.HollowLandscape.kit : null;
    const TSLX = KIT ? self.TSL : null;
    // The sets' mean linear luminance (measured from the packed colour maps): recolouring keeps a set's grain and wear and
    // gives it a new mean colour.
    const MEAN = Object.freeze({ wood_varnish: .040, planks_old: .069, carpet_worn: .015, lino_old: .257, damask_red: .064, leather_worn: .053, tread_plate: .029, steel_dark: .066,
      paint_metal: .056, plaster_ceiling: .141, gravel: .048, brick_dark: .067, hessian: .175, meadow: .102, mud: .069, asphalt: .069 });
    // The level's clock and the lamps' power for the shaders (one uniform each, shared by every lamp material).
    const U = TSLX ? { clock: TSLX.uniform(0), level: TSLX.uniform(0), emergency: TSLX.uniform(1), moon: TSLX.uniform(1), track: TSLX.uniform(0), blur: TSLX.uniform(0) } : null;
    function kitMat(set, o = {}) {
      const T = TSLX, target = o.recolor !== undefined ? new THREE.Color(o.recolor) : null, mean = MEAN[set] || .08, grime = o.grime || 0, noisy = !low();
      const m = KIT.surface(set, { mapping: o.mapping || 'box', scale: o.scale || 1.5, repeat: o.repeat, rough: o.rough, normal: o.normal ?? 1, metal: o.metal || 0, tint: o.tint, bright: o.bright, side: o.side,
        color: c => {
          let out = c;
          if (target) {
            // the set's own light and shade, on the colour wanted (contrast < 1 calms a loud grain)
            const l = T.dot(c, T.vec3(.2126, .7152, .0722)).div(mean);
            out = T.vec3(target.r, target.g, target.b).mul(o.contrast !== undefined ? l.sub(1).mul(o.contrast).add(1) : l);
          }
          if (grime) {
            // dirt and shadow gather towards the floor; on medium and high, blotches of old smoke and handling
            out = out.mul(T.mix(T.float(1 - grime), T.float(1), T.smoothstep(T.float(0), T.float(.8), T.positionWorld.y)));
            if (noisy) out = out.mul(T.mx_noise_float(T.positionWorld.mul(1.4)).mul(grime * .55).add(1 - grime * .2));
          }
          return o.post ? o.post(out, T) : out;
        } });
      m.vertexColors = o.vertex !== false;
      if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? 1; m.depthWrite = false; }
      return m;
    }
    // The lamps' glass: lit by the level's power (or always, for oil and fire), each lamp guttering in its own time. The
    // vertex colour carries the lamp's phase (r), how faulty it is (g) and whether it runs off the mains (b).
    function lampFlick(phase, fault, t) {
      const p = phase * 40, s = Math.sin(t * 7.3 + p) * Math.sin(t * 2.9 + p * 1.7) * Math.sin(t * .63 + p * .37);
      const e = Math.min(1, Math.max(0, (s - .22) / .2)), dip = e * e * (3 - 2 * e) * fault;
      return Math.max(0, 1 - dip * .85 + Math.sin(t * 91 + p) * .04 * fault);
    }
    function glowMat(hex, gain) {
      if (!TSLX) return new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: hex, emissiveIntensity: .05, roughness: .3 });
      const T = TSLX, a = T.attribute('color', 'vec3'), p = a.x.mul(40), t = U.clock, col = new THREE.Color(hex);
      const s = T.sin(t.mul(7.3).add(p)).mul(T.sin(t.mul(2.9).add(p.mul(1.7)))).mul(T.sin(t.mul(.63).add(p.mul(.37))));
      const k = T.float(1).sub(T.smoothstep(T.float(.22), T.float(.42), s).mul(a.y).mul(.85)).add(T.sin(t.mul(91).add(p)).mul(.04).mul(a.y)).max(0);
      const power = T.mix(T.float(1), U.level, a.z);
      const m = new THREE.MeshStandardNodeMaterial({ roughness: .25, metalness: 0 });
      m.colorNode = T.vec3(.09, .08, .07);
      m.emissiveNode = T.vec3(col.r, col.g, col.b).mul(k.mul(power).mul(gain).add(.015));
      return m;
    }

    let mats = null;
    function materials() {
      if (mats) return mats;
      const std = o => new THREE.MeshStandardMaterial(o);
      const vel = velvetTex('#173126', 'rgba(150,130,70,.22)'), rose = velvetTex('#4a1418', 'rgba(170,120,70,.2)'), planks = planksTex();
      mats = {
        wood: std({ map: woodTex(), roughness: .55, metalness: 0, vertexColors: true }),
        velvet: std({ map: vel, roughness: .95, metalness: 0, vertexColors: true }),
        rose: std({ map: rose, roughness: .95, metalness: 0, vertexColors: true }),
        carpet: std({ map: carpetTex(), roughness: .98, metalness: 0, vertexColors: true }),
        planks: std({ map: planks, roughness: .9, metalness: 0, vertexColors: true }),
        ceiling: std({ map: plainTex('#b9ab8a', 20), roughness: .9, metalness: 0, vertexColors: true }),
        paint: std({ map: plainTex('#3e0f0f', 16), roughness: .65, metalness: .2, vertexColors: true }),
        iron: std({ color: 0x24221f, roughness: .6, metalness: .7, vertexColors: true }),
        brass: std({ color: 0xb08a3e, roughness: .32, metalness: .9, vertexColors: true }),
        linen: std({ color: 0xcfc6b2, roughness: .9, metalness: 0, vertexColors: true }),
        coal: std({ map: coalTex(), roughness: .7, metalness: .1, vertexColors: true }),
        crate: std({ map: planks, roughness: .9, metalness: 0, vertexColors: true, color: 0xb59a78 }),
        glass: new THREE.MeshStandardMaterial({ map: glassTex(false), color: 0x56626a, roughness: .12, metalness: .1, envMapIntensity: .22, transparent: true, opacity: .4, depthWrite: false, side: THREE.DoubleSide }),
        glassHand: new THREE.MeshStandardMaterial({ map: glassTex(true), color: 0x56626a, roughness: .12, metalness: .1, envMapIntensity: .22, transparent: true, opacity: .48, depthWrite: false, side: THREE.DoubleSide }),
        lamp: glowMat(0xffc27a, 5.5),
        shade: glowMat(0xff5a2a, 3.2),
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
        face: new THREE.MeshBasicMaterial({ map: faceTex(), transparent: true, depthWrite: false, opacity: 0 }),
        blood: new THREE.MeshStandardMaterial({ map: bloodTex(), color: 0xffffff, roughness: .18, metalness: .05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        plates: new THREE.MeshStandardMaterial({ map: numbersTex(), roughness: .4, metalness: .6 }),
        mirror: new THREE.MeshStandardMaterial({ color: 0x5a6266, roughness: .12, metalness: .95 }),
        enamel: std({ map: plainTex('#8c8672', 14), roughness: .5, metalness: .1, vertexColors: true }),
        livery: std({ color: 0x1b1a19, roughness: .45, metalness: .4, vertexColors: true }),
        bellows: std({ color: 0x161514, roughness: .8, metalness: 0, vertexColors: true }),
        china: std({ color: 0xd9d3c4, roughness: .22, metalness: 0, vertexColors: true }),
        bottle: new THREE.MeshStandardMaterial({ color: 0x1d2b1c, roughness: .08, metalness: .3, transparent: true, opacity: .82 }),
        gauge: new THREE.MeshStandardMaterial({ map: gaugeTex(), color: 0x9a9282, roughness: .35, metalness: 0 }),
        tail: new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff2a10, emissiveIntensity: 2.4, roughness: .3 }),
        emerg: new THREE.MeshStandardMaterial({ color: 0x220303, emissive: 0xff2410, emissiveIntensity: 1.2, roughness: .4 }),
        needles: std({ color: 0x18261b, roughness: .95, metalness: 0, vertexColors: true })
      };
      // the new parts reuse the painted looks when there is no kit
      Object.assign(mats, { lino: mats.planks, leather: mats.rose, steel: mats.iron, tread: mats.iron, roof: mats.iron, sack: mats.linen, wool: mats.velvet, bark: mats.tree, brickWall: mats.stone });
      if (KIT) {
        const k = kitMat;
        Object.assign(mats, {
          // varnished mahogany panelling: deep red, satin, darker and dirtier towards the floor
          wood: k('wood_varnish', { scale: .8, recolor: 0x4a2a1e, contrast: .6, rough: [.32, .66], normal: .5, grime: .45 }),
          velvet: k('damask_red', { scale: .45, recolor: 0x23402f, rough: [.75, 1], normal: .9 }),
          rose: k('damask_red', { scale: .45, recolor: 0x5a1a1b, rough: [.7, 1], normal: .9 }),
          wool: k('hessian', { scale: .6, recolor: 0x2c3a3c, rough: [.85, 1], normal: .7 }),
          linen: k('damask_red', { scale: .35, recolor: 0xc9bea6, rough: [.75, .95], normal: .5 }),
          leather: k('leather_worn', { scale: .9, recolor: 0x4a1a14, rough: [.3, .7], normal: .8 }),
          carpet: k('carpet_worn', { scale: 1.1, recolor: 0x4e1416, rough: [.85, 1], normal: .8, grime: .2 }),
          lino: k('lino_old', { scale: 1.6, recolor: 0x5c4a34, rough: [.35, .85], normal: .6, grime: .25 }),
          planks: k('planks_old', { scale: 1.5, recolor: 0x4a3426, rough: [.6, 1], grime: .35 }),
          crate: k('planks_old', { scale: 1.1, recolor: 0x4c3a2a, contrast: 1.2, rough: [.6, 1], grime: .5 }),
          ceiling: k('plaster_ceiling', { scale: 1.6, recolor: 0x9c8a66, rough: [.7, 1], normal: .7 }),
          paint: k('paint_metal', { scale: 2.2, recolor: 0x3c1010, rough: [.35, .8], normal: .6, metal: .3, grime: .35 }),
          roof: k('steel_dark', { scale: 2.5, recolor: 0x1a1a1b, rough: [.5, .95], metal: .4 }),
          iron: k('steel_dark', { scale: 1.2, recolor: 0x2e2b28, rough: [.35, .85], metal: .65, normal: .8 }),
          steel: k('steel_dark', { scale: 1.6, recolor: 0x3a3632, rough: [.3, .8], metal: .55 }),
          brass: k('steel_dark', { scale: .9, recolor: 0x6a5226, rough: [.3, .68], metal: .85, normal: .4 }),
          tread: k('tread_plate', { scale: .5, bright: 1.6, rough: [.3, .75], metal: .6 }),
          coal: k('gravel', { scale: .9, recolor: 0x121212, rough: [.2, .55], normal: 1.4, metal: .15 }),
          sack: k('hessian', { mapping: 'uv', repeat: [3, 3], recolor: 0x5e4c34, rough: [.8, 1], normal: .9 }),
          ground: k('meadow', { mapping: 'uv', repeat: [20, 52.5], recolor: 0x33452e, rough: [.8, 1], vertex: false }),
          // the ballast, and the sleepers laid in it: a pattern fixed to the ground, smeared by the train's speed
          ballast: k('gravel', { mapping: 'uv', repeat: [2, 210], recolor: 0x5a554c, rough: [.8, 1], vertex: false, post: (out, T) => {
            const s = T.fract(T.positionWorld.z.sub(U.track).div(.68)), b = U.blur.max(.04), d = .37;
            const pulse = T.smoothstep(b.mul(-.5).add(.5 - d / 2), b.mul(.5).add(.5 - d / 2), s).mul(T.float(1).sub(T.smoothstep(b.mul(-.5).add(.5 + d / 2), b.mul(.5).add(.5 + d / 2), s)));
            const k2 = T.mix(pulse, T.float(d), T.clamp(b.mul(1.1), 0, 1)).mul(T.float(1).sub(T.smoothstep(T.float(1.22), T.float(1.34), T.abs(T.positionWorld.x.sub(XC)))));
            return T.mix(out, T.vec3(.03, .022, .016), k2.mul(.92));
          } }),
          brick: k('brick_dark', { mapping: 'uv', repeat: [8, 130], side: THREE.BackSide, bright: .8, vertex: false }),
          stone: k('asphalt', { scale: 2.5, recolor: 0x45423e, rough: [.6, 1], grime: .2 }),
          bark: k('planks_old', { scale: 1.2, recolor: 0x15110d, rough: [.7, 1] }),
          enamel: k('paint_metal', { scale: 1.4, recolor: 0x7a7462, rough: [.3, .7], metal: .1, normal: .5, grime: .5 }),
          livery: k('paint_metal', { scale: 2.0, recolor: 0x171716, rough: [.25, .6], metal: .4, normal: .5, grime: .4 }),
          bellows: k('leather_worn', { scale: .8, recolor: 0x171615, rough: [.5, .9], normal: 1 }),
          brickWall: k('brick_dark', { scale: 2.2, bright: .9, rough: [.7, 1], grime: .3 })
        });
        // the metal fittings mirror less of the sky's glow: in a dark car they shine where a lamp or the torch finds them
        for (const key of ['brass', 'iron', 'steel']) mats[key].envMapIntensity = .45;
      }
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
      let count = 0; const flat = parts.map(p => { const tmp = p.geo.index ? p.geo.toNonIndexed() : null, geo = tmp || p.geo; count += geo.attributes.position.count; return { ...p, geo, tmp }; });
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0;
      for (const p of flat) {
        const P = p.geo.attributes.position, Nn = p.geo.attributes.normal, Uv = p.geo.attributes.uv; nm.getNormalMatrix(p.m);
        const us = p.uv || 1, su = Array.isArray(us) ? us[0] : us, sv = Array.isArray(us) ? us[1] : us, ou = p.uvo ? p.uvo[0] : 0, ov = p.uvo ? p.uvo[1] : 0;
        const c = p.c || [1, 1, 1];
        for (let i = 0; i < P.count; i++, o++) {
          v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(p.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
          if (Nn) { n.set(Nn.getX(i), Nn.getY(i), Nn.getZ(i)).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
          if (Uv) { uv[o * 2] = Uv.getX(i) * su + ou; uv[o * 2 + 1] = Uv.getY(i) * sv + ov; }
          col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
        }
        if (p.tmp) p.tmp.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    // Nothing that glows, glints through or lies flat on a surface throws a shadow.
    const NO_SHADOW = new Set(['glass', 'glassHand', 'lamp', 'shade', 'red', 'fire', 'blood', 'ground', 'ballast', 'brick', 'window', 'face', 'plates', 'mirror', 'tail']);
    // Collects parts by material; finish() merges them into one mesh a material, instanced() into one instanced mesh a
    // material (the twelve compartments are one of each, repeated).
    function builder() {
      const by = new Map();
      const api = {
        part(mat, geo, m, c, uv, uvo) { if (!by.has(mat)) by.set(mat, []); by.get(mat).push({ geo, m, c, uv, uvo }); return api; },
        // A box from corner to corner (texture scaled to metres / tile).
        box(mat, x0, x1, y0, y1, z0, z1, c, tile = 1.2) {
          const w = Math.max(.001, x1 - x0), h = Math.max(.001, y1 - y0), d = Math.max(.001, z1 - z0);
          return api.part(mat, new THREE.BoxGeometry(w, h, d), M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c, [Math.max(w, d) / tile, h / tile]);
        },
        // A box turned about y (yaw) around its centre.
        rbox(mat, x, y, z, w, h, d, yaw, c, pitch = 0, roll = 0) { return api.part(mat, new THREE.BoxGeometry(w, h, d), M(x, y, z, pitch, yaw, roll), c, [Math.max(w, d) / 1.2, h / 1.2]); },
        // A round bar or drum along x, y or z.
        cyl(mat, x, y, z, r, len, axis = 'y', c, seg = 10, r2 = r) {
          const g = new THREE.CylinderGeometry(r2, r, len, seg);
          return api.part(mat, g, axis === 'x' ? M(x, y, z, 0, 0, Math.PI / 2) : axis === 'z' ? M(x, y, z, Math.PI / 2) : M(x, y, z), c, [1, len / 1.2]);
        },
        // A flat decal (blood, labels) facing +y unless turned; cell: [u0, v0, size u, size v] of its texture.
        decal(mat, x, y, z, w, d, yaw = 0, cell = [0, 0, 1, 1], rx = -Math.PI / 2) { return api.part(mat, new THREE.PlaneGeometry(w, d), M(x, y, z, rx, yaw, 0), [1, 1, 1], [cell[2], cell[3]], [cell[0], cell[1]]); },
        finish(parent, shadow) {
          const m = materials(), out = [];
          for (const [key, parts] of by) { const mesh = new THREE.Mesh(merge(parts), m[key]); mesh.name = key; mesh.receiveShadow = !NO_SHADOW.has(key); mesh.castShadow = !!shadow && !NO_SHADOW.has(key); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); parent.add(mesh); out.push(mesh); }
          by.clear();
          return out;
        },
        instanced(parent, matrices, shadow) {
          const m = materials(), out = [];
          for (const [key, parts] of by) {
            const mesh = new THREE.InstancedMesh(merge(parts), m[key], matrices.length); mesh.name = key + '*';
            matrices.forEach((mx, i) => mesh.setMatrixAt(i, mx)); mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
            mesh.receiveShadow = !NO_SHADOW.has(key); mesh.castShadow = !!shadow && !NO_SHADOW.has(key); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); parent.add(mesh); out.push(mesh);
          }
          by.clear();
          return out;
        }
      };
      return api;
    }
    const jitter = (k = .08) => { const v = 1 + (Math.random() - .5) * 2 * k; return [v, v, v]; };
    const C3 = (r, g = r, b = g) => [r, g, b];

    /* ---------- the train ---------- */
    const lamps = [];                    // {x, y, z, car, kind: 'ceil' | 'table' | 'bulb' | 'oil' | 'emergency' | 'fire' | 'stove', phase, fault}
    let gangDoors = [], keyMesh = null, leverMesh = null, breakerMesh = null, brakeMesh = null, gunCases = [], faceMesh = null;
    const lights = [], carGroups = [], dressing = [];
    let fireLight = null, lanternLight = null, stationLight = null;
    const WIN = Object.freeze({ sill: .95, head: 1.85 });
    // A carriage side wall with window openings: rects [z0, z1, y0, y1] of wall, and the windows [z0, z1] (in order).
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
      return out.sort((p, q) => p[0] - q[0]);
    }
    // A lamp: its fitting merged into the car, its glass glowing by the lamp material, and its place in the list the
    // lights are pooled from. fault: how badly it gutters (most hardly at all, one in five badly).
    function lamp(b, kind, x, y, z, ci, o = {}) {
      const phase = Math.random(), fault = o.fault ?? (Math.random() < .22 ? rand(.55, 1) : rand(0, .12)), mains = kind === 'oil' || kind === 'stove' ? 0 : 1;
      const glow = [phase, fault, mains];
      if (kind === 'ceil') {
        b.cyl('brass', x, y + .035, z, .085, .03, 'y', C3(.9), 14);
        b.cyl('brass', x, y - .005, z, .012, .06, 'y', C3(.8), 6);
        b.part('lamp', new THREE.SphereGeometry(.12, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(x, y - .03, z), glow);
        b.part('brass', new THREE.TorusGeometry(.12, .01, 5, 18), M(x, y - .03, z, Math.PI / 2), C3(.9));
      } else if (kind === 'bulb') {
        b.cyl('iron', x, y + .02, z, .03, .12, 'y', C3(.7), 6);
        b.part('lamp', new THREE.SphereGeometry(.05, 10, 8), M(x, y - .08, z), glow);
        for (let i = 0; i < 4; i++) b.part('iron', new THREE.TorusGeometry(.075, .005, 4, 12, Math.PI), M(x, y - .08, z, 0, i * Math.PI / 4, 0), C3(.6));
      } else if (kind === 'table') {
        b.cyl('brass', x, y - .2, z, .055, .025, 'y', C3(.9), 12);
        b.cyl('brass', x, y - .07, z, .009, .26, 'y', C3(.9), 6);
        b.part('shade', new THREE.CylinderGeometry(.06, .11, .13, 14, 1, true), M(x, y + .08, z), glow);
      } else if (kind === 'oil') {
        // a guard's hand lamp hung from a hook: a brass cage round a glass chimney
        b.cyl('iron', x, y + .26, z, .004, .2, 'y', C3(.6), 4);
        b.cyl('brass', x, y + .14, z, .07, .05, 'y', C3(.9), 12, .045);
        b.part('lamp', new THREE.CylinderGeometry(.045, .055, .14, 12), M(x, y + .04, z), glow);
        b.cyl('brass', x, y - .06, z, .075, .05, 'y', C3(.8), 12);
        for (let i = 0; i < 4; i++) b.cyl('brass', x + Math.cos(i * 1.57) * .068, y + .04, z + Math.sin(i * 1.57) * .068, .006, .16, 'y', C3(.8), 4);
      }
      lamps.push({ x, y: kind === 'ceil' ? y - .3 : kind === 'bulb' ? y - .2 : y, z, car: ci, kind, phase, fault, flick: phase * 9, k: o.k ?? 1, room: o.room ?? -1 });
    }
    // The emergency lamp over a vestibule: a small red glass in a cage, lit while the power is out.
    function emergencyLamp(b, x, y, z, ci) {
      b.box('iron', x - .07, x + .07, y + .06, y + .09, z - .05, z + .05, C3(.6));
      b.part('emerg', new THREE.SphereGeometry(.045, 10, 6, 0, Math.PI * 2, 0, Math.PI * .6), M(x, y + .03, z, Math.PI), [1, 1, 1]);
      lamps.push({ x, y: y - .1, z, car: ci, kind: 'emergency', phase: 0, fault: 0, flick: rand(0, 9) });
    }
    // A pleated curtain hung from a rail: a strip of cloth folded in waves, gathered at the bottom when tied back.
    function curtain(b, mat, x, dir, z0, z1, y0, y1, tied, c) {
      const w = z1 - z0, folds = Math.max(3, Math.round(w / .07)), g = new THREE.PlaneGeometry(w, y1 - y0, folds * 2, 4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) + w / 2) / w, vv = (p.getY(i) + (y1 - y0) / 2) / (y1 - y0);
        const squeeze = tied ? 1 - .55 * Math.sin(Math.PI * Math.min(1, Math.max(0, (.62 - vv) / .62 * 1.4))) * (tied > 0 ? u : 1 - u) : 1;
        p.setX(i, (u - .5) * w * squeeze + (tied ? (tied > 0 ? 1 - squeeze : squeeze - 1) * w * .5 : 0));
        p.setZ(i, Math.sin(u * folds * Math.PI) * .022 + (tied ? .02 * (1 - squeeze) : 0));
      }
      g.computeVertexNormals();
      b.part(mat, g, M(x + dir * .05, (y0 + y1) / 2, (z0 + z1) / 2, 0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0), c || C3(.9));
    }
    // A carriage's long side seen from inside: panelled mahogany (or bare planks in the vans), a dado rail and skirting, a
    // heating pipe, brass-framed windows with sills, a frieze and a cornice up to the curved ceiling.
    function panelSide(b, ci, side, z0, z1, wins, o = {}) {
      const x = side < 0 ? X0 : X1, dir = -side, xi = x + dir * .04, wall = o.mat || 'wood', plank = wall === 'planks';
      const strip = (mat, y0, y1, a, c, d, col) => b.box(mat, Math.min(xi, xi + dir * d), Math.max(xi, xi + dir * d), y0, y1, a, c, col);
      for (const [a, c, y0, y1] of wallRects(z0, z1, wins)) b.box(wall, x - .04, x + .04, y0, y1, a, c, y0 < .5 ? C3(.82, .78, .74) : C3(1));
      // skirting, heating pipe, dado rail
      strip(plank ? 'wood' : wall, 0, .14, z0, z1, .02, C3(.45, .4, .38));
      if (!o.noPipe) b.cyl(o.pipe || 'brass', xi + dir * .07, .08, (z0 + z1) / 2, .022, z1 - z0, 'z', C3(.55), 8);
      strip('wood', .86, .9, z0, z1, .032, C3(1.3, 1.15, 1));
      if (!plank && !o.plain) {
        // framed panels under the dado
        strip('wood', .18, .21, z0, z1, .012, C3(.72, .66, .62)); strip('wood', .79, .82, z0, z1, .012, C3(.72, .66, .62));
        for (let z = z0 + .3; z < z1 - .1; z += .62) strip('wood', .21, .79, z - .022, z + .022, .012, C3(.72, .66, .62));
      } else if (plank) for (let z = z0 + .5; z < z1; z += 1.25) strip('wood', 0, H, z - .05, z + .05, .05, C3(.55, .5, .45));   // the vans' timber framing
      for (const [a, c] of wins) {
        const gx = x + side * .005;
        b.part(Math.round(a * 7) % 5 === 2 ? 'glassHand' : 'glass', new THREE.PlaneGeometry(c - a, WIN.head - WIN.sill), M(gx, (WIN.sill + WIN.head) / 2, (a + c) / 2, 0, Math.PI / 2, 0));
        strip('wood', WIN.sill - .05, WIN.sill + .01, a - .06, c + .06, .085, C3(1.2, 1.08, .95));                 // the sill
        b.box('brass', x - .045, x + .045, WIN.head - .035, WIN.head, a, c, C3(.85));                         // the brass frame
        b.box('brass', x - .045, x + .045, WIN.sill, WIN.sill + .03, a, c, C3(.85));
        b.box('brass', x - .045, x + .045, WIN.sill, WIN.head, a, a + .03, C3(.85)); b.box('brass', x - .045, x + .045, WIN.sill, WIN.head, c - .03, c, C3(.85));
        b.box('brass', x - .03, x + .03, WIN.sill + .42, WIN.sill + .45, a, c, C3(.75));                       // the drop light's bar
        if (o.bars) for (let k = 1; k < 4; k++) b.cyl('iron', x + dir * .06, (WIN.sill + WIN.head) / 2, a + (c - a) * k / 4, .012, WIN.head - WIN.sill, 'y', C3(.6), 6);
        if (o.curtains) {
          curtain(b, o.curtains, xi, dir, a - .2, a + .08, WIN.sill - .25, WIN.head + .18, 1, o.curtainTone);
          curtain(b, o.curtains, xi, dir, c - .08, c + .2, WIN.sill - .25, WIN.head + .18, -1, o.curtainTone);
          b.cyl('brass', xi + dir * .07, WIN.head + .2, (a + c) / 2, .01, c - a + .5, 'z', C3(.85), 6);           // the curtain rail
        }
      }
      // frieze and cornice
      strip('wood', WIN.head + .02, WIN.head + .06, z0, z1, .025, C3(1.15, 1.05, .95));
      if (!plank) strip('wood', 2.28, 2.31, z0, z1, .018, C3(.75, .7, .66));
      strip('wood', 2.36, 2.44, z0, z1, .06, C3(.55, .5, .48));
      // the ceiling's cove: two facets from the cornice to the ceiling
      const cove = (x0, y0, x1, y1) => { const len = Math.hypot(x1 - x0, y1 - y0); b.part('ceiling', new THREE.BoxGeometry(len, .02, z1 - z0), M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, Math.atan2(y1 - y0, x1 - x0)), C3(.92)); };
      cove(xi, 2.44, xi + dir * .14, 2.55); cove(xi + dir * .14, 2.55, xi + dir * .42, H + .01);
    }
    // The ceiling between the coves, with its carlines (the ribs across it) every so often.
    function ceilingOf(b, z0, z1, x0 = X0 + .4, x1 = X1 - .4, ribs = 1.3, mat = 'ceiling') {
      b.box(mat, x0, x1, H, H + .03, z0, z1, C3(mat === 'ceiling' ? 1 : .6));
      for (let z = z0 + .6; z < z1 - .2; z += ribs) b.box('wood', X0 + .1, X1 - .1, H - .025, H, z - .025, z + .025, C3(.6, .55, .5));
    }
    // An end wall seen from inside, with its doorway (a transom over it), architraves and panels. face: +1 if the room is
    // on the +z side of the wall.
    function endWall(b, z, face, o = {}) {
      const wall = o.mat || 'wood', th = o.th || .06, zi = z + face * th, strip = (x0, x1, y0, y1, d, col) => b.box('wood', x0, x1, y0, y1, Math.min(zi, zi + face * d), Math.max(zi, zi + face * d), col);
      b.box(wall, X0, XC - DOOR, 0, H, z - th, z + th); b.box(wall, XC + DOOR, X1, 0, H, z - th, z + th);
      b.box(wall, XC - DOOR, XC + DOOR, 2.08, H, z - th, z + th, C3(.8, .78, .74));
      // the architrave round the doorway, skirting, dado
      strip(XC - DOOR - .07, XC - DOOR, 0, 2.15, .03, C3(1.2, 1.1, 1)); strip(XC + DOOR, XC + DOOR + .07, 0, 2.15, .03, C3(1.2, 1.1, 1));
      strip(XC - DOOR - .07, XC + DOOR + .07, 2.08, 2.15, .03, C3(1.2, 1.1, 1));
      strip(X0, XC - DOOR - .07, 0, .14, .02, C3(.45, .4, .38)); strip(XC + DOOR + .07, X1, 0, .14, .02, C3(.45, .4, .38));
      strip(X0, XC - DOOR - .07, .86, .9, .03, C3(1.3, 1.15, 1)); strip(XC + DOOR + .07, X1, .86, .9, .03, C3(1.3, 1.15, 1));
      if (wall === 'wood') for (const [a, c] of [[X0 + .15, XC - DOOR - .2], [XC + DOOR + .2, X1 - .15]]) {
        strip(a, c, 1.05, 1.08, .012, C3(.72, .66, .62)); strip(a, c, 1.98, 2.01, .012, C3(.72, .66, .62));
        strip(a, a + .03, 1.05, 2.01, .012, C3(.72, .66, .62)); strip(c - .03, c, 1.05, 2.01, .012, C3(.72, .66, .62));
      }
    }
    // The car's outside: lined crimson panels round its windows, the waist and cant rails, a curved roof, the ends with the
    // gangway's opening, the underframe and the name on the platform side. Into the always-drawn shell (ext).
    function shell(x, car, ci) {
      const z0 = car.z0, z1 = car.z1;
      for (const side of [-1, 1]) {
        const xs = side < 0 ? X0 : X1, o0 = xs + side * .04, o1 = xs + side * .16, wins = windowsFor(car, side);
        for (const [a, c, y0, y1] of wallRects(z0, z1, wins)) x.box('paint', Math.min(o0, o1), Math.max(o0, o1), y0 - (y0 < .1 ? .38 : 0), y1 + (y1 > H - .1 ? .16 : 0), a, c);
        const rail = (y0, y1, mat = 'paint', col = C3(.7)) => x.box(mat, Math.min(o1, o1 + side * .025), Math.max(o1, o1 + side * .025), y0, y1, z0 + .05, z1 - .05, col);
        rail(.88, .93, 'brass', C3(.6)); rail(WIN.head + .04, WIN.head + .09, 'brass', C3(.6)); rail(2.62, 2.7); rail(-.3, -.24, 'iron');
        // the footboard
        x.box('wood', Math.min(o1, o1 + side * .22), Math.max(o1, o1 + side * .22), -.52, -.48, z0 + .4, z1 - .4, C3(.4));
      }
      // the roof: a low arc of tarred steel
      const arc = 6;
      for (let i = 0; i < arc; i++) {
        const a0 = Math.PI * i / arc, a1 = Math.PI * (i + 1) / arc, r = HALF + .2;
        const p0 = [XC - Math.cos(a0) * r, H + .16 + Math.sin(a0) * .34], p1 = [XC - Math.cos(a1) * r, H + .16 + Math.sin(a1) * .34];
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        x.part('roof', new THREE.BoxGeometry(len + .02, .05, z1 - z0 + .1), M((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (z0 + z1) / 2, 0, 0, Math.atan2(p1[1] - p0[1], p1[0] - p0[0])), C3(1));
      }
      // ventilators along the roof
      for (let z = z0 + 1.6; z < z1 - 1; z += 3.2) x.cyl('roof', XC + (Math.round(z) % 2 ? .4 : -.4), H + .56, z, .09, .16, 'y', C3(1.3), 10, .12);
      // the ends: crimson round the gangway's opening
      for (const [z, f] of [[z0, -1], [z1, 1]]) {
        const za = z + f * .06, zb = z + f * .2;
        x.box('paint', X0 - .16, XC - .62, -.38, H + .3, Math.min(za, zb), Math.max(za, zb)); x.box('paint', XC + .62, X1 + .16, -.38, H + .3, Math.min(za, zb), Math.max(za, zb));
        x.box('paint', XC - .62, XC + .62, 2.12, H + .3, Math.min(za, zb), Math.max(za, zb));
        // buffers either side of the gangway
        for (const s of [-1, 1]) { x.cyl('iron', XC + s * 1.25, -.2, z + f * .45, .09, .5, 'z', C3(.7), 10); x.cyl('iron', XC + s * 1.25, -.2, z + f * .7, .2, .04, 'z', C3(.8), 14); }
      }
      // the underframe: solebars, the floor's underside, battery boxes and a gas cylinder between the bogies
      x.box('iron', X0 - .1, X0 + .06, -.38, -.12, z0, z1, C3(.7)); x.box('iron', X1 - .06, X1 + .1, -.38, -.12, z0, z1, C3(.7));
      x.box('iron', X0, X1, -.2, -.12, z0, z1, C3(.5));
      const zm = (z0 + z1) / 2;
      x.box('iron', X0 + .3, X0 + 1.0, -.72, -.22, zm - 1.4, zm - .2, C3(.6)); x.box('iron', X1 - 1.0, X1 - .3, -.72, -.22, zm + .3, zm + 1.5, C3(.6));
      x.cyl('iron', XC, -.48, zm, .22, 2.2, 'z', C3(.55), 12);
      // the name, on the platform side
      if (car.id === 'dining' || car.id === 'kestrel' || car.id === 'wren' || car.id === 'mail') {
        const name = car.id === 'kestrel' ? 'KESTREL' : car.id === 'wren' ? 'WREN' : car.id === 'dining' ? 'DINING' : 'ROYAL MAIL';
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .42), new THREE.MeshStandardMaterial({ map: signTex(name, null, '#c9a35c', '#2a0a0a'), roughness: .5, metalness: .3 }));
        plate.position.set(X1 + .175, 2.33, zm); plate.rotation.y = Math.PI / 2; (ci >= REAR_CAR ? rear : front).add(plate);
      }
    }
    // A bogie: a frame on two wheelsets, springs, brake blocks. One shape, instanced under every car.
    function bogieShape(b) {
      for (const s of [-1, 1]) {
        b.box('iron', XC + s * .82 - .06, XC + s * .82 + .06, -.62, -.4, -1.45, 1.45, C3(.6));
        for (const dz of [-1.2, 1.2]) {
          b.cyl('iron', XC + s * .72, -.45, dz, .44, .1, 'x', C3(.55), 18);
          b.cyl('steel', XC + s * .72, -.45, dz, .3, .12, 'x', C3(.7), 12);
          b.box('iron', XC + s * .86, XC + s * .98, -.62, -.3, dz - .14, dz + .14, C3(.5));
        }
        for (const dz of [-.55, .55]) b.cyl('iron', XC + s * .82, -.3, dz, .07, .22, 'y', C3(.5), 8);
      }
      for (const dz of [-1.2, 1.2]) b.cyl('steel', XC, -.45, dz, .06, 1.6, 'x', C3(.5), 8);
      b.box('iron', XC - .9, XC + .9, -.5, -.38, -.2, .2, C3(.55));
    }
    // A framed panel (four mouldings) on a wall's face: along z on a wall at x = at, or along x on a wall at z = at; the
    // mouldings stand out towards dir.
    function moulding(b, alongZ, at, dir, u0, u1, y0, y1, col = C3(.72, .66, .62), d = .012, w = .03) {
      const lo = Math.min(at, at + dir * d), hi = Math.max(at, at + dir * d);
      const s = (a0, a1, b0, b1) => alongZ ? b.box('wood', lo, hi, b0, b1, a0, a1, col) : b.box('wood', a0, a1, b0, b1, lo, hi, col);
      s(u0, u1, y0, y0 + w); s(u0, u1, y1 - w, y1); s(u0, u0 + w, y0, y1); s(u1 - w, u1, y0, y1);
    }
    // Blood from the atlas: its cell (pool, drag, spatter, hand) as [u0, v0, su, sv].
    const bloodCell = k => [(k % 2) * .5, k < 2 ? .5 : 0, .5, .5];
    const floorBlood = (b, k, x, z, w, d, yaw = rand(0, 6.28), y = .008) => b.decal('blood', x, y, z, w, d, yaw, bloodCell(k));
    // on a wall: at x (facing dir along x) or at z (facing dir along z)
    const wallBlood = (b, k, x, y, z, w, h, alongZ, dir) => b.decal('blood', x, y, z, w, h, alongZ ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI), bloodCell(k), 0);
    // Shapes turned on a lathe, made once: china, glasses, bottles, the guard's stove.
    const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), low() ? Math.max(6, Math.round(seg * .6)) : seg);
    const SHAPES = {
      plate: () => lathe([[0, 0], [.075, .004], [.112, .016], [.1, .016], [.07, .008], [0, .008]], 12),
      stack: () => lathe([[0, 0], [.075, 0], [.112, .012], [.106, .07], [.112, .072], [.07, .068], [0, .068]], 12),
      tumbler: () => lathe([[0, 0], [.03, 0], [.034, .1], [.031, .1], [.027, .006], [0, .006]], 10),
      bottle: () => lathe([[0, 0], [.037, 0], [.037, .2], [.03, .24], [.013, .27], [.013, .335], [0, .335]], 10),
      cup: () => lathe([[0, 0], [.035, 0], [.045, .07], [.041, .07], [.03, .006], [0, .006]], 12),
      pot: () => lathe([[0, 0], [.15, 0], [.16, .02], [.16, .2], [.17, .21], [0, .21]], 16),
      pan: () => lathe([[0, 0], [.11, 0], [.12, .06], [0, .06]], 14),
      stove: () => lathe([[0, 0], [.2, 0], [.22, .06], [.17, .12], [.25, .3], [.28, .55], [.26, .78], [.2, .92], [.22, .97], [.13, 1.02], [.1, 1.12], [0, 1.12]], 18),
      kettle: () => lathe([[0, 0], [.09, 0], [.11, .08], [.09, .15], [.03, .17], [.035, .2], [0, .2]], 14),
      ink: () => lathe([[0, 0], [.03, 0], [.03, .05], [.012, .06], [.012, .075], [0, .075]], 8)
    };
    const GEO = {};
    const geo = name => GEO[name] || (GEO[name] = SHAPES[name]());
    // A dead body as part of the car. Lying: on its back along z, the head towards -z (yaw turns it). Sitting: hips on a
    // seat at y + .5, the body folded forward (+z) over a table, the head on the cloth, one arm hanging.
    function corpse(b, x, y, z, yaw, lying, scale = 1, coat = C3(.5, .5, .54)) {
      const base = M(x, y, z, 0, yaw, 0, scale), skin = C3(.5, .47, .42), legs = C3(.32, .31, .34), up = new THREE.Vector3(0, 1, 0);
      const limb = (mat, r, a, c, col) => {
        const A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(c[0], c[1], c[2]), d = B.clone().sub(A), len = d.length();
        const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, 1, 1));
        b.part(mat, new THREE.CapsuleGeometry(r, Math.max(.02, len - r), low() ? 2 : 3, low() ? 6 : 8), base.clone().multiply(m), col);
      };
      const ball = (mat, r, p, col, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => b.part(mat, new THREE.SphereGeometry(r, r > .08 && !low() ? 12 : 8, r > .08 && !low() ? 9 : 6), base.clone().multiply(M(p[0], p[1], p[2], rx, 0, rz, sx, sy, sz)), col);
      if (lying) {
        b.part('cloth', new THREE.CapsuleGeometry(.16, .42, 3, 10), base.clone().multiply(M(0, .13, -.14, Math.PI / 2, 0, 0, 1.15, 1, .72)), coat);
        for (const s of [-1, 1]) {
          limb('cloth', .07, [s * .1, .1, .16], [s * .14, .09, .9], legs);
          b.part('cloth', new THREE.BoxGeometry(.1, .11, .24), base.clone().multiply(M(s * .15, .1, .98, 0, s * .25, 0)), C3(.16));
        }
        limb('cloth', .055, [-.2, .14, -.42], [-.5, .07, -.6], coat); ball('skin', .05, [-.56, .05, -.64], skin, 1, .6, 1.3);   // one arm flung up
        limb('cloth', .055, [.2, .13, -.42], [.3, .06, .02], coat); ball('skin', .05, [.31, .05, .08], skin, 1, .6, 1.3);       // the other by his side
        ball('skin', .105, [.04, .14, -.74], skin, .95, 1, 1.12);
        b.part('cloth', new THREE.SphereGeometry(.112, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), base.clone().multiply(M(.04, .15, -.77, -1.3)), C3(.14));
      } else {
        for (const s of [-1, 1]) { limb('cloth', .075, [s * .11, .5, 0], [s * .12, .52, .42], legs); limb('cloth', .065, [s * .12, .5, .42], [s * .13, .07, .48], legs); }
        b.part('cloth', new THREE.CapsuleGeometry(.16, .36, 3, 10), base.clone().multiply(M(0, .74, .2, .95, 0, .1, 1.12, 1, .8)), coat);
        ball('skin', .1, [.06, .87, .62], skin, .95, 1, 1.1, .3, .6);
        b.part('cloth', new THREE.SphereGeometry(.107, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), base.clone().multiply(M(.04, .89, .58, .9, 0, .5)), C3(.14));
        limb('cloth', .055, [-.2, .9, .36], [-.24, .8, .76], coat); ball('skin', .05, [-.24, .79, .82], skin, 1, .6, 1.4);
        limb('cloth', .055, [.22, .9, .32], [.3, .46, .3], coat); ball('skin', .05, [.31, .4, .3], skin, 1, 1.4, .7);
      }
    }

    /* ---------- the cars ---------- */
    let extFront = null, extRear = null;
    const doorSets = [], doorAt = new Array(12).fill(-1);
    // The real models (PROPS: suitcases, crates, the hand lamp), placed once they have loaded: {ci, name, m}.
    const props = [];
    const prop = (ci, name, x, y, z, yaw = 0, s = 1, pitch = 0, roll = 0) => props.push({ ci, name, m: M(x, y, z, pitch, yaw, roll, s) });
    function carGroup(ci) {
      const g = new THREE.Group(); g.name = CARS[ci].id; carGroups[ci] = g; (ci >= REAR_CAR ? rear : front).add(g); return g;
    }
    function buildCar(ci) {
      const car = CARS[ci], g = carGroup(ci), b = builder();
      shell(ci >= REAR_CAR ? extRear : extFront, car, ci);
      if (car.id === 'kestrel' || car.id === 'wren') sleeperCar(b, car, ci, g);
      else if (car.id === 'dining') diningCar(b, car, ci);
      else if (car.id === 'mail') mailVan(b, car, ci);
      else guardsVan(b, car, ci);
      b.finish(g, !low());
      moonlight(car, ci, g);
    }
    // The moonlight through the east windows (the moon stands east of the line, game.js MOON_DIR): each window's shape
    // thrown on what it falls on (a floor, a table, a counter, the corridor wall), cut to that surface, drawn over it in
    // its own look lit by the moon, with the shadows of the trees and poles going by sweeping across it.
    const MOON = new THREE.Vector3(.6, .45, .65).normalize();
    const moonMats = new Map(), MOON_GAIN = { linen: .8, carpet: 2.4, lino: 2.0, planks: 2.4, wood: 3.6 };   // lifted on the dark floors and panelling so the shapes still read
    function moonMat(key, bars) {
      const id = key + (bars ? ':bars' : '');
      if (moonMats.has(id)) return moonMats.get(id);
      let m;
      if (!TSLX) m = new THREE.MeshBasicMaterial({ color: 0x141a26 });
      else {
        const T = TSLX, st = T.uv(), u = st.x, v = st.y, one = T.float(1);
        let k = T.smoothstep(0, .07, u).mul(T.smoothstep(0, .07, one.sub(u))).mul(T.smoothstep(0, .05, v)).mul(T.smoothstep(0, .05, one.sub(v)));
        k = k.mul(one.sub(T.smoothstep(.44, .47, v).mul(one.sub(T.smoothstep(.5, .53, v))).mul(.8)));                    // the drop light's bar
        if (bars) for (const c of [.25, .5, .75]) k = k.mul(one.sub(one.sub(T.smoothstep(.012, .04, T.abs(u.sub(c)))).mul(.85)));
        // harmonics of 68 m, so the pattern loops with U.track
        const z = T.positionWorld.z.sub(U.track).mul(2 * Math.PI / 68);
        const pass = T.sin(z.mul(3)).mul(.5).add(T.sin(z.mul(7).add(1.3)).mul(.35)).add(T.sin(z.mul(17).add(.4)).mul(.25));
        k = k.mul(one.sub(T.smoothstep(.3, .85, pass).mul(.85))).mul(U.moon);
        m = new THREE.MeshBasicNodeMaterial();
        // by moonlight the colours drain: the surface's own look, half way to grey, in the moon's blue
        const c = materials()[key].colorNode;
        m.colorNode = T.mix(c, T.vec3(T.dot(c, T.vec3(.2126, .7152, .0722))), .45).mul(T.vec3(.55, .66, 1).mul(k.mul(MOON_GAIN[key] || 2)));
      }
      Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      moonMats.set(id, m); return m;
    }
    // One window [a, c] (its rows v0..v1) thrown on the plane where axis ('x'|'y'|'z') = at, cut to each rect
    // [min, max, min, max] of the plane's other two axes; the pieces go into out[key].
    function moonThrow(out, key, a, c, v0, v1, axis, at, rects) {
      const ax = { x: 0, y: 1, z: 2 }[axis], o = [0, 1, 2].filter(i => i !== ax), dir = [MOON.x, MOON.y, MOON.z];
      const ys = WIN.sill + .03, yh = WIN.head - .035, xw = X1 - .04;
      const corner = (u, v) => {
        const w = [xw, ys + (yh - ys) * v, a + .03 + (c - a - .06) * u], t = (w[ax] - at) / dir[ax];
        return [w[0] - dir[0] * t, w[1] - dir[1] * t, w[2] - dir[2] * t, u, v];
      };
      const clip = (poly, i, lim, below) => {
        const res = [];
        for (let k = 0; k < poly.length; k++) {
          const p = poly[k], q = poly[(k + 1) % poly.length], pin = below ? p[i] <= lim : p[i] >= lim, qin = below ? q[i] <= lim : q[i] >= lim;
          if (pin) res.push(p);
          if (pin !== qin) { const t = (lim - p[i]) / (q[i] - p[i]); res.push(p.map((s, j) => s + (q[j] - s) * t)); }
        }
        return res;
      };
      const quad = [corner(0, v0), corner(1, v0), corner(1, v1), corner(0, v1)];
      for (const r of rects) {
        let poly = quad;
        poly = clip(poly, o[0], r[0], false); poly = clip(poly, o[0], r[1], true); poly = clip(poly, o[1], r[2], false); poly = clip(poly, o[1], r[3], true);
        if (poly.length < 3) continue;
        const list = out[key] || (out[key] = { pos: [], uv: [], nor: [], bars: false }), n = [0, 0, 0]; n[ax] = 1;
        for (let k = 1; k < poly.length - 1; k++) for (const p of [poly[0], poly[k], poly[k + 1]]) {
          list.pos.push(p[0] + n[0] * .004, p[1] + n[1] * .004, p[2] + n[2] * .004); list.uv.push(p[3], p[4]); list.nor.push(...n);
        }
      }
    }
    function moonlight(car, ci, g) {
      const out = {}, wins = windowsFor(car, 1), lo = low();
      if (car.id === 'dining') {
        const G = 40.2;
        for (const [a, c] of wins) {
          if (a > G) {
            const zc = (a + c) / 2;
            if (!lo) moonThrow(out, 'linen', a, c, 0, .5, 'y', .757, [[X1 - .9, X1 - .01, zc - .43, zc + .43]]);   // the tablecloth under it
            moonThrow(out, 'carpet', a, c, .5, 1, 'y', 0, [[X0 + .04, X1 - .04, G + .07, car.z1 - .06]]);
          } else {
            if (!lo) moonThrow(out, 'planks', a, c, 0, .49, 'y', .952, [[X1 - .63, X1 - .01, 36.69, 40.01]]);      // the galley's counter
            moonThrow(out, 'lino', a, c, .49, 1, 'y', 0, [[X0 + .63, X1 - .63, car.z0 + .07, G - .07]]);
          }
        }
      } else if (car.id === 'kestrel' || car.id === 'wren') {
        // the corridor wall between the compartment doors; past the last compartment, the vestibule's floor
        const cs = COMPARTMENTS.filter(c => c.car === ci), za = cs[0].z0, zb = cs[5].z1, rects = [];
        let z = za + .05;
        for (const cc of cs) { rects.push([z, cc.doorZ - .5, .14, 2.04]); z = cc.doorZ + .5; }
        rects.push([z, zb - .05, .14, 2.04]);
        for (const [a, c] of wins) {
          moonThrow(out, 'wood', a, c, 0, 1, 'x', 53.0, rects);
          moonThrow(out, 'lino', a, c, 0, 1, 'y', 0, [[X0 + .05, X1 - .05, car.z0 + .07, za - .06], [X0 + .05, X1 - .05, zb + .06, car.z1 - .07]]);
        }
      } else if (car.id === 'brake') {
        for (const [a, c] of wins) moonThrow(out, 'planks', a, c, 0, 1, 'y', 0, [[X0 + .65, X1 - .75, car.z0 + .07, car.z1 - .07]]);
        if (out.planks) out.planks.bars = true;
      }
      for (const key of Object.keys(out)) {
        const l = out[key], geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(l.uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(l.nor, 3));
        const mesh = new THREE.Mesh(geo, moonMat(key, l.bars)); mesh.name = 'moonlight'; mesh.renderOrder = 2; g.add(mesh);
      }
    }
    // A compartment's partition (from the outer wall to the corridor), panelled on both faces.
    function partition(b, z) {
      b.box('wood', X0, 52.9, 0, H, z - .04, z + .04, C3(.95));
      for (const f of [-1, 1]) {
        const zf = z + f * .04, lo = d => Math.min(zf, zf + f * d), hi = d => Math.max(zf, zf + f * d);
        b.box('wood', X0, 52.9, 0, .14, lo(.02), hi(.02), C3(.45, .4, .38));
        b.box('wood', X0 + .72, 52.9, .86, .9, lo(.03), hi(.03), C3(1.3, 1.15, 1));
        moulding(b, false, zf, f, X0 + .82, 52.78, .2, .8); moulding(b, false, zf, f, X0 + .82, 52.78, 1.0, 1.95);
      }
    }
    // The sleeping cars: six compartments down the west side (one of them repeated six times), the corridor on the east.
    function sleeperCar(b, car, ci, g) {
      const z0 = car.z0, z1 = car.z1, cs = COMPARTMENTS.filter(c => c.car === ci), L = cs[0].z1 - cs[0].z0, za = cs[0].z0, zb = cs[5].z1, mid = L / 2;
      b.box('carpet', X0, 52.95, -.12, 0, za, zb, C3(.9));
      b.box('lino', 52.95, X1, -.12, 0, za, zb); b.box('lino', X0, X1, -.12, 0, z0, za); b.box('lino', X0, X1, -.12, 0, zb, z1);
      b.box('carpet', 53.14, X1 - .1, 0, .01, z0 + .25, z1 - .25, C3(.8));
      for (const xx of [53.14, X1 - .1]) b.box('brass', xx - .012, xx + .012, 0, .014, z0 + .25, z1 - .25, C3(.55));
      panelSide(b, ci, -1, z0, z1, windowsFor(car, -1), { curtains: 'velvet', curtainTone: C3(.8) });
      panelSide(b, ci, 1, z0, z1, windowsFor(car, 1), { curtains: 'velvet', curtainTone: C3(.65) });
      b.cyl('brass', X1 - .09, 1.05, (z0 + z1) / 2, .016, z1 - z0 - 3.4, 'z', C3(.8), 8);          // the corridor's hand rail
      for (let z = z0 + 2; z < z1 - 1.6; z += 2.5) b.box('brass', X1 - .09, X1 - .04, 1.04, 1.06, z - .015, z + .015, C3(.7));
      ceilingOf(b, z0, z1);
      endWall(b, z0, 1); endWall(b, z1, -1);
      partition(b, zb);
      // the vestibules: the outside doors' frames and handles either side
      for (const zz of [z0 + .72, z1 - .72]) for (const side of [-1, 1]) {
        const x = side < 0 ? X0 + .04 : X1 - .04;
        moulding(b, true, x, -side, zz - .4, zz + .4, .03, 2.02, C3(1.15, 1.05, .95), .02, .05);
        b.box('brass', Math.min(x, x - side * .06), Math.max(x, x - side * .06), 1.0, 1.04, zz + .26, zz + .34, C3(.9));
      }
      for (let z = z0 + 2; z < z1 - 1; z += 3.1) lamp(b, 'ceil', 53.55, H, z, ci);
      for (const c of cs) lamp(b, 'ceil', 51.95, H, (c.z0 + c.z1) / 2, ci, { room: c.i });
      emergencyLamp(b, XC + .9, 2.2, z0 + .5, ci); emergencyLamp(b, XC + .9, 2.2, z1 - .5, ci);
      for (const c of cs) b.decal('plates', 53.013, 2.24, c.doorZ, .15, .17, Math.PI / 2, [((c.n - 1) * 85 + 2) / 512, 0, 81 / 512, 1], 0);
      // one compartment, repeated: its partition, the corridor wall round its door, the berth made up for the night, the
      // upper berth folded away over the window, a washstand and mirror by the door, the luggage rack over the corridor
      const t = builder();
      partition(t, 0);
      t.box('wood', 52.9, 53.0, 0, H, .04, mid - .42); t.box('wood', 52.9, 53.0, 0, H, mid + .42, L - .04);
      t.box('wood', 52.9, 53.0, 2.06, H, mid - .42, mid + .42, C3(.8));
      for (const f of [-1, 1]) {
        const xf = f < 0 ? 52.9 : 53.0, lo = d => Math.min(xf, xf + f * d), hi = d => Math.max(xf, xf + f * d);
        t.box('wood', lo(.025), hi(.025), 0, 2.13, mid - .5, mid - .42, C3(1.2, 1.1, 1)); t.box('wood', lo(.025), hi(.025), 0, 2.13, mid + .42, mid + .5, C3(1.2, 1.1, 1));
        t.box('wood', lo(.025), hi(.025), 2.05, 2.13, mid - .5, mid + .5, C3(1.2, 1.1, 1));
        t.box('wood', lo(.02), hi(.02), 0, .14, .04, mid - .5, C3(.45, .4, .38)); t.box('wood', lo(.02), hi(.02), 0, .14, mid + .5, L - .04, C3(.45, .4, .38));
        t.box('wood', lo(.03), hi(.03), .86, .9, .04, mid - .5, C3(1.3, 1.15, 1)); t.box('wood', lo(.03), hi(.03), .86, .9, mid + .5, L - .04, C3(1.3, 1.15, 1));
        if (f > 0) for (const [a, c] of [[.12, mid - .6], [mid + .6, L - .12]]) { moulding(t, true, xf, 1, a, c, .2, .8); moulding(t, true, xf, 1, a, c, 1.0, 1.98); }
      }
      t.box('wood', X0 + .02, X0 + .72, 0, .3, .1, L - .1, C3(.55, .5, .46));
      t.box('wood', X0 + .7, X0 + .74, .04, .33, .1, L - .1, C3(1.15, 1.05, .95));
      t.box('velvet', X0 + .02, X0 + .7, .3, .44, .12, L - .12, C3(.9));
      t.box('linen', X0 + .03, X0 + .69, .44, .47, .55, L - .14, C3(.78, .76, .7));
      t.box('linen', X0 + .03, X0 + .69, .47, .5, .55, .85, C3(.82, .8, .74));                              // the sheet turned down
      t.part('linen', new THREE.CapsuleGeometry(.09, .34, 3, 8), M(X0 + .36, .51, L - .34, 0, 0, Math.PI / 2, .55, 1, 1.5), C3(.85, .83, .78));
      t.box('wool', X0 + .04, X0 + .68, .44, .53, .16, .5, C3(.9));                                       // a grey blanket folded at the foot
      t.box('wood', X0 + .04, X0 + .13, 1.98, 2.4, .14, L - .14, C3(.85, .8, .75));
      for (const zz of [.45, L - .45]) t.box('brass', X0 + .13, X0 + .15, 2.12, 2.22, zz - .03, zz + .03, C3(.8));
      moulding(t, true, X0 + .13, 1, .3, L - .3, 2.04, 2.34, C3(1.1, 1, .9), .01, .025);
      t.box('wood', 52.56, 52.89, 0, .8, .05, .5, C3(.8, .75, .7)); moulding(t, true, 52.56, -1, .1, .45, .1, .72);
      t.box('enamel', 52.54, 52.9, .8, .83, .045, .52, C3(1.55, 1.5, 1.42));
      t.part('enamel', new THREE.CylinderGeometry(.13, .08, .07, 14, 1, true), M(52.73, .85, .28), C3(1.5, 1.45, 1.38));
      t.cyl('brass', 52.84, .92, .28, .012, .16, 'y', C3(.9), 6); t.cyl('brass', 52.8, .99, .28, .01, .1, 'x', C3(.9), 6);
      t.decal('mirror', 52.72, 1.38, .046, .3, .46, 0, [0, 0, 1, 1], 0);
      moulding(t, false, .045, 1, 52.55, 52.89, 1.13, 1.63, C3(.85), .018, .025);
      for (const xx of [52.5, 52.84]) t.cyl('brass', xx, 2.14, mid, .012, L - .4, 'z', C3(.85), 6);   // the luggage rack, over the corridor wall
      for (const zz of [.25, mid, L - .25]) t.box('brass', 52.48, 52.9, 2.08, 2.14, zz - .01, zz + .01, C3(.75));
      for (let zz = .35; zz < L - .3; zz += .12) t.cyl('brass', 52.67, 2.135, zz, .004, .36, 'x', C3(.6), 4);
      for (const zz of [.7, 1.0]) t.box('brass', X0 + .06, X0 + .1, 1.55, 1.62, zz - .01, zz + .01, C3(.85));   // coat hooks
      t.instanced(g, cs.map(c => M(0, 0, c.z0)), !low());
      // the doors, instanced as well: they slide into the wall towards the front of the car
      const d = builder();
      d.box('wood', -.03, .03, 0, 2.04, -.42, -.35); d.box('wood', -.03, .03, 0, 2.04, .35, .42);
      d.box('wood', -.03, .03, 0, .16, -.35, .35); d.box('wood', -.03, .03, .93, 1.04, -.35, .35); d.box('wood', -.03, .03, 1.94, 2.04, -.35, .35);
      d.box('wood', -.016, .016, .16, .93, -.35, .35, C3(.85));
      for (const f of [-1, 1]) moulding(d, true, f * .016, f, -.3, .3, .22, .87, C3(1.1, 1, .9), .01, .025);
      d.part('glassHand', new THREE.PlaneGeometry(.7, .9), M(0, 1.49, 0, 0, Math.PI / 2, 0));
      for (const f of [-1, 1]) { d.box('brass', Math.min(f * .03, f * .05), Math.max(f * .03, f * .05), .97, 1.15, .3, .335, C3(.95)); d.box('brass', Math.min(f * .03, f * .036), Math.max(f * .03, f * .036), .02, .15, -.34, .34, C3(.7)); }
      doorSets[ci] = { cs, meshes: d.instanced(g, cs.map(c => M(52.95, 0, c.doorZ)), !low()) };
      cs.forEach(c => { doorAt[c.i] = -1; });
      // who was in each: their luggage, and in one, the conductor (dead, his key on him)
      for (const c of cs) {
        const content = contents[c.i], zc = (c.z0 + c.z1) / 2;
        prop(ci, 'suitcase', 52.67, 2.15, c.z0 + rand(.5, .9), Math.PI / 2 + rand(-.1, .1), .95);
        if (!low() && Math.random() < .6) prop(ci, 'suitcase2', 52.68, 2.15, c.z1 - rand(.5, .8), Math.PI / 2 + rand(-.1, .1), .9);
        if (content === 'bag') {
          prop(ci, 'suitcase', 52.3, 0, zc - .6, rand(-.4, .4), 1.05);
          prop(ci, 'suitcase2', X0 + .36, .47, zc - .55, Math.PI / 2 + rand(-.2, .2), .95, 0, .06);
        }
        if (content === 'key') {
          corpse(b, X0 + .38, .46, zc, Math.PI, true, 1.05, C3(.22, .23, .3));
          for (let k = 0; k < 5; k++) b.part('brass', new THREE.SphereGeometry(.012, 6, 4), M(X0 + .38 + rand(-.05, .05), .64, zc + .15 + k * .07), C3(1));
          b.part('cloth', new THREE.CylinderGeometry(.11, .12, .09, 12), M(52.2, .045, zc - .7, 0, 0, 1.4), C3(.2, .2, .26));   // his cap on the floor
          floorBlood(b, BLOOD.pool, 52.15, zc + .2, 1.2, 1.2);
          wallBlood(b, BLOOD.spatter, X0 + .55, 1.25, c.z1 - .045, .85, .85, false, -1);
          wallBlood(b, BLOOD.hand, 53.016, 1.1, c.doorZ + .62, .36, .5, true, 1);
          floorBlood(b, BLOOD.drag, 53.6, c.doorZ - 1.1, .7, 2.2, rand(-.1, .1), .014);
        }
        if (content === 'empty' && Math.random() < .5) b.box('linen', X0 + .2, X0 + .5, .47, .49, zc - .3, zc + .1, C3(.8, .78, .7));   // a newspaper
      }
      // something dragged down the corridor
      floorBlood(b, BLOOD.drag, 53.62, rand(z0 + 4, z1 - 4), .6, 2.4, Math.PI + rand(-.1, .1), .014);
    }
    // A dining table for two either side, its cloth laid, a lamp by the window, benches back to back with the next.
    function diningTable(b, ci, side, zc) {
      const a = side < 0 ? X0 : X1 - .92, c = side < 0 ? X0 + .92 : X1, mid = (a + c) / 2, aisle = side < 0 ? c : a;
      b.cyl('iron', mid + side * .1, .37, zc, .045, .72, 'y', C3(.6), 8); b.cyl('iron', mid + side * .1, .015, zc, .2, .03, 'y', C3(.5), 14);
      b.box('wood', a + .03, c - .03, .7, .74, zc - .4, zc + .4, C3(.8));
      b.box('linen', a + .02, c - .01, .74, .755, zc - .43, zc + .43, C3(1.05, 1.02, .97));
      b.box('linen', Math.min(aisle, aisle - side * .012), Math.max(aisle, aisle - side * .012), .5, .755, zc - .43, zc + .43, C3(.92));
      for (const e of [-1, 1]) b.box('linen', a + .02, c - .01, .56, .755, zc + e * .43 - .006, zc + e * .43 + .006, C3(.92));
      for (const dz of [-1, 1]) {
        const s0 = zc + dz * .7, s1 = zc + dz * 1.05, lo = Math.min(s0, s1), hi = Math.max(s0, s1), back = dz > 0 ? [hi - .09, hi] : [lo, lo + .09];
        b.box('wood', a + .02, c - .02, 0, .36, lo + .03, hi - .03, C3(.55));
        b.box('leather', a + .03, c - .03, .36, .49, lo + .01, hi - .01, C3(1));
        b.box('leather', a + .03, c - .03, .49, 1.0, back[0], back[1], C3(.95));
        b.box('wood', a + .01, c - .01, 1.0, 1.06, back[0] - .01, back[1] + .01, C3(1.1, 1, .9));
        b.box('wood', Math.min(aisle, aisle - side * .04), Math.max(aisle, aisle - side * .04), 0, 1.03, lo, hi, C3(.9, .85, .8));
        // the places laid: a plate, a glass, the cutlery's glint
        const px = mid - side * .1, pz = zc + dz * .23;
        b.part('china', geo('plate'), M(px, .757, pz), C3(1));
        if (Math.random() < .7) b.part('glass', geo('tumbler'), M(px + side * .18, .757, pz - dz * .06));
        else b.part('glass', geo('tumbler'), M(px + side * .12, .79, pz - dz * .02, 1.4, rand(0, 3), 0));
        b.box('steel', px - .13 - .01, px - .13 + .01, .757, .761, pz - .08, pz + .08, C3(1.3)); b.box('steel', px + .13 - .01, px + .13 + .01, .757, .761, pz - .08, pz + .08, C3(1.3));
      }
      if (Math.random() < .6) b.part('bottle', geo('bottle'), M(mid + side * .05, .757, zc + rand(-.05, .05)));
      lamp(b, 'table', side < 0 ? X0 + .16 : X1 - .16, .96, zc, ci);
    }
    function diningCar(b, car, ci) {
      const z0 = car.z0, z1 = car.z1, G = 40.2;
      b.box('lino', X0, X1, -.12, 0, z0, G); b.box('carpet', X0, X1, -.12, 0, G, z1, C3(.95));
      for (const side of [-1, 1]) {
        const w = windowsFor(car, side);
        panelSide(b, ci, side, z0, G, w.filter(p => p[0] < G), { mat: 'enamel', plain: true, noPipe: true });
        panelSide(b, ci, side, G, z1, w.filter(p => p[0] > G), { curtains: 'rose', curtainTone: C3(.85) });
      }
      ceilingOf(b, z0, G, undefined, undefined, 1.3, 'enamel'); ceilingOf(b, G, z1);
      endWall(b, z0, 1, { mat: 'enamel' }); endWall(b, z1, -1);
      endWall(b, G - .03, -1, { mat: 'enamel', th: .03 }); endWall(b, G + .03, 1, { th: .03 });
      // the galley: enamelled cupboards under scrubbed tops, the range and its hood, shelves of china, a sink
      const counter = (x0, x1, za, zb, s) => {
        b.box('enamel', x0, x1, 0, .88, za, zb, C3(1.05));
        for (let z = za + .05; z < zb - .3; z += .55) { moulding(b, true, s < 0 ? x1 : x0, -s, z, Math.min(zb - .05, z + .5), .1, .8, C3(.9), .012, .03); b.box('brass', s < 0 ? x1 : x0 - .025, s < 0 ? x1 + .025 : x0, .7, .73, z + .4, z + .46, C3(.9)); }
        b.box('planks', x0 - .01, x1 + .01, .88, .95, za - .01, zb + .01, C3(1.2, 1.1, 1));
      };
      counter(X0, X0 + .62, 37.5, 40.0, -1); counter(X1 - .62, X1, 36.7, 40.0, 1);
      b.box('iron', X0, X0 + .62, 0, .92, 35.6, 37.5, C3(.55));                                            // the range
      for (const z of [35.75, 36.6]) { b.box('iron', X0 + .62, X0 + .64, .15, .62, z, z + .75, C3(.4)); b.box('steel', X0 + .64, X0 + .66, .5, .54, z + .1, z + .65, C3(1.2)); }
      b.box('steel', X0, X0 + .62, .92, .95, 35.6, 37.5, C3(.9));
      b.box('iron', X0, X0 + .58, 1.72, 2.25, 35.6, 37.5, C3(.4)); b.box('iron', X0 + .5, X0 + .6, 1.65, 1.75, 35.6, 37.5, C3(.5));     // its hood
      b.part('steel', geo('pot'), M(X0 + .3, .95, 36.1), C3(.9));
      b.part('steel', geo('pan'), M(X0 + .32, .95, 36.95), C3(.8));
      b.box('steel', X0 + .3, X0 + .34, .99, 1.0, 36.95, 37.25, C3(.8));
      for (const [x0, x1, za, zb] of [[X0 + .04, X0 + .32, 38.2, 40.0], [X1 - .32, X1 - .04, 38.2, 40.0], [X1 - .32, X1 - .04, 36.5, 37.0]]) for (const y of [1.5, 1.95]) {
        b.box('wood', x0, x1, y, y + .03, za, zb, C3(.8));
        for (let z = za + .1; z < zb - .1; z += rand(.12, .3)) {
          const r = Math.random(), xm = (x0 + x1) / 2;
          if (r < .45) b.part('china', geo('stack'), M(xm, y + .03, z), C3(.95));
          else if (r < .75) b.part('bottle', geo('bottle'), M(xm + rand(-.05, .05), y + .03, z));
          else b.part('china', geo('cup'), M(xm, y + .03, z), C3(.95));
        }
      }
      b.box('steel', X1 - .55, X1 - .1, .82, .9, 38.6, 39.4, C3(.8)); b.cyl('brass', X1 - .08, 1.02, 39.0, .012, .22, 'y', C3(.9), 6);   // the sink
      // the breaker cabinet on the front wall, its conduit up to the roof; the switchboard beside it
      b.box('iron', 53.15, 53.85, .98, 1.72, z0 + .06, z0 + .09, C3(.5));
      for (const xx of [53.15, 53.82]) b.box('iron', xx, xx + .03, .98, 1.72, z0 + .06, z0 + .24, C3(.45));
      for (const yy of [.98, 1.69]) b.box('iron', 53.15, 53.85, yy, yy + .03, z0 + .06, z0 + .24, C3(.45));
      b.part('iron', new THREE.BoxGeometry(.68, .72, .02), M(53.85, 1.35, z0 + .24, 0, 1.88, 0).multiply(M(-.34, 0, 0)), C3(.5));
      b.cyl('iron', 53.75, 2.15, z0 + .1, .025, .86, 'y', C3(.4), 6);
      b.box('iron', X1 - .26, X1 - .02, 1.0, 1.8, 35.5, 36.4, C3(.45));
      for (let k = 0; k < 6; k++) b.box('enamel', X1 - .27, X1 - .26, 1.1 + (k % 3) * .2, 1.18 + (k % 3) * .2, 35.62 + (k > 2 ? .4 : 0), 35.86 + (k > 2 ? .4 : 0), C3(1.4));
      lamp(b, 'bulb', XC, H, 36.9, ci); lamp(b, 'bulb', XC, H, 39.0, ci);
      emergencyLamp(b, XC + .9, 2.2, z0 + .5, ci); emergencyLamp(b, XC + .9, 2.2, z1 - .5, ci);
      // the saloon
      for (const zc of [41.6, 43.8, 46.0, 48.2]) for (const side of [-1, 1]) diningTable(b, ci, side, zc);
      for (const z of [42.7, 47.1, 50.4]) lamp(b, 'ceil', XC, H, z, ci);
      // the coupling lever's bracket on the back wall, and its plate
      b.box('iron', COUPLING.x - .12, COUPLING.x + .12, .3, .7, z1 - .2, z1 - .06, C3(.45));
      // the diners who did not get up, and what was dragged towards the sleepers
      corpse(b, X0 + .46, 0, 42.98, 0, false);
      corpse(b, X1 - .46, 0, 47.3, 0, false, 1, C3(.42, .36, .34));
      floorBlood(b, BLOOD.pool, X1 - .5, 47.9, .9, .9, rand(0, 6), .772);
      floorBlood(b, BLOOD.pool, 52.9, 47.7, 1.3, 1.3);
      wallBlood(b, BLOOD.spatter, X0 + .046, 1.45, 43.6, 1.0, 1.0, true, 1);
      floorBlood(b, BLOOD.drag, 52.6, 49.6, .75, 2.6, Math.PI + .08, .014);
      floorBlood(b, BLOOD.drag, 52.55, 44.8, .6, 1.8, Math.PI - .15, .014);
      wallBlood(b, BLOOD.hand, 52.0, 1.2, z1 - .064, .4, .55, false, -1);
    }
    // The mail van: crates to the roof, a coffin, the sorting racks, sacks, and the cage someone broke out of.
    function crates(b, x0, x1, z0, z1, h) {
      let y = 0, k = 0;
      while (y < h - .05) {
        const t = Math.min(h - y, rand(.55, .8)), ax = x0 + rand(0, .06), bx = x1 - rand(0, .06), az = z0 + rand(0, .1), bz = z1 - rand(0, .1), col = C3(1 - k * .06);
        b.box('crate', ax, bx, y, y + t, az, bz, col, .8);
        for (const f of [.18, .82]) { const zz = az + (bz - az) * f; b.box('iron', ax - .008, bx + .008, y + .004, y + t + .006, zz - .022, zz + .022, C3(.55)); }
        for (const [xa, za] of [[ax, az], [ax, bz], [bx, az], [bx, bz]]) b.box('crate', xa - .025, xa + .025, y, y + t, za - .025, za + .025, C3(.8 - k * .05));
        y += t; k++;
      }
    }
    function coffin(b, x0, x1, z0, z1) {
      const cx = (x0 + x1) / 2, len = z1 - z0 - .1, w = x1 - x0;
      for (const zz of [z0 + .45, z1 - .45]) { b.box('wood', x0 + .03, x1 - .03, .25, .3, zz - .06, zz + .06, C3(.5)); for (const xx of [x0 + .06, x1 - .06]) b.box('wood', xx - .025, xx + .025, 0, .25, zz - .03, zz + .03, C3(.45)); }
      const sh = new THREE.Shape(); sh.moveTo(-w * .34, 0); sh.lineTo(w * .34, 0); sh.lineTo(w * .5, len * .26); sh.lineTo(w * .3, len); sh.lineTo(-w * .3, len); sh.lineTo(-w * .5, len * .26); sh.closePath();
      b.part('wood', new THREE.ExtrudeGeometry(sh, { depth: .4, bevelEnabled: false }), M(cx, .3, z1 - .05, -Math.PI / 2), C3(.42, .36, .32));
      b.part('wood', new THREE.ExtrudeGeometry(sh, { depth: .045, bevelEnabled: true, bevelSize: .015, bevelThickness: .01, bevelSegments: 1 }), M(cx, .7, z1 - .05, -Math.PI / 2, 0, 0, 1.03, 1.01, 1), C3(.34, .29, .26));
      for (const zz of [z0 + .55, (z0 + z1) / 2, z1 - .7]) for (const s of [-1, 1]) b.box('brass', s < 0 ? x0 - .015 : x1 - .005, s < 0 ? x0 + .005 : x1 + .015, .46, .5, zz - .1, zz + .1, C3(.7));
      b.decal('linen', cx + .05, .772, z0 + .7, .16, .1, .2, [0, 0, 1, 1]);
    }
    function racks(b, z0, z1) {
      const x0 = X1 - .32, x1 = X1 - .03;
      b.box('wood', x0, x1, 0, .4, z0, z1, C3(.55)); b.box('wood', x1 - .02, x1 + .02, .4, 2, z0, z1, C3(.6));
      for (let y = .4; y <= 2.01; y += .32) b.box('wood', x0, x1, y, y + .02, z0, z1, C3(.75));
      for (let z = z0; z <= z1 + .01; z += .31) b.box('wood', x0, x1, .4, 2.02, z - .01, z + .01, C3(.7));
      for (let y = .42; y < 1.9; y += .32) for (let z = z0 + .02; z < z1 - .3; z += .31) if (Math.random() < .55) {
        const h = rand(.06, .24), d = rand(.15, .26), tint = rand(.6, 1);
        b.box(Math.random() < .3 ? 'sack' : 'linen', x1 - .02 - d, x1 - .02, y, y + h, z + .03, z + rand(.18, .27), C3(tint, tint * .96, tint * .86));
      }
    }
    // A mail sack: heavy at the bottom, gathered and tied at the neck (one shape, used everywhere).
    function sackGeometry() {
      return GEO.sack || (GEO.sack = (() => {
        const g = new THREE.SphereGeometry(.3, 14, 12), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = (y + .3) / .6, k = t < .3 ? 1.12 : 1.12 - (t - .3) * 1.15;
          x *= k; z *= k * .82; if (y < -.17) y = -.17 - (y + .17) * .2;
          const n = Math.sin(x * 19 + y * 13) * Math.sin(z * 15 - y * 9) * .02;
          p.setXYZ(i, x + n, y * 1.12, z + n * .7);
        }
        g.computeVertexNormals(); return g;
      })());
    }
    function sack(b, x, z, yaw, s = 1, lean = 0) {
      const m = M(x, .19 * s, z, lean, yaw, rand(-.12, .12), s);
      b.part('sack', sackGeometry(), m, jitter(.1));
      b.part('sack', new THREE.CylinderGeometry(.05, .07, .12, 8), m.clone().multiply(M(0, .38, 0, rand(-.3, .3))), C3(.9));
      b.part('wool', new THREE.TorusGeometry(.055, .012, 4, 10), m.clone().multiply(M(0, .35, 0, Math.PI / 2)), C3(.7));
    }
    function mailVan(b, car, ci) {
      const z0 = car.z0, z1 = car.z1;
      b.box('planks', X0, X1, -.12, 0, z0, z1, C3(.85));
      for (const side of [-1, 1]) panelSide(b, ci, side, z0, z1, windowsFor(car, side), { mat: 'planks', bars: true, pipe: 'iron' });
      ceilingOf(b, z0, z1, X0 + .4, X1 - .4, 1.25, 'planks');
      endWall(b, z0, 1, { mat: 'planks' }); endWall(b, z1, -1, { mat: 'planks' });
      crates(b, X0, 52.35, 21, 23, 1.95); crates(b, 52.65, X1, 25, 27, 1.95); crates(b, X0, 52.35, 29, 31, 1.95);
      coffin(b, X0, X0 + .62, 32.0, 34.2);
      racks(b, 19.2, 23.6); racks(b, 28.2, 33.8);
      for (const [x, z, yaw, s, lean] of [[X0 + .32, 23.6, .3, 1, 0], [X0 + .3, 24.3, 2, .9, .2], [X0 + .7, 23.9, 1, .85, 1.3], [X0 + .32, 27.8, -.4, 1, 0], [X0 + .34, 28.5, 1.2, .95, .1],
        [X1 - .35, 24.4, .6, .9, 0], [X1 - .32, 27.6, 2.4, 1, .15], [X1 - .34, 18.85, -.2, .8, 0], [X0 + .72, 28.2, 2.2, .8, 1.35]]) sack(b, x, z, yaw, s, lean);
      // the strongroom cage round the crates on the east side, its door wrenched outwards from the inside
      const cx = 52.6, ca = 24.86, cb = 27.14;
      for (const y of [.03, 1.0, 1.97]) { b.box('iron', cx - .015, cx + .015, y - .015, y + .015, ca, 25.55); b.box('iron', cx - .015, cx + .015, y - .015, y + .015, 26.5, cb); for (const zz of [ca, cb]) b.box('iron', cx, X1, y - .015, y + .015, zz - .015, zz + .015); }
      for (let z = ca; z <= cb + .001; z += .135) if (z < 25.56 || z > 26.49) b.cyl('iron', cx, 1.0, z, .01, 1.97, 'y', C3(.6), 5);
      for (let x = cx + .135; x < X1; x += .135) for (const zz of [ca, cb]) b.cyl('iron', x, 1.0, zz, .01, 1.97, 'y', C3(.6), 5);
      const hinge = M(cx, 0, 25.56, 0, -1.15, 0);
      for (let k = 0; k < 7; k++) b.part('iron', new THREE.CylinderGeometry(.01, .01, 1.97, 5), hinge.clone().multiply(M(0, .99, .02 + k * .135, rand(-.08, .08), 0, rand(-.15, .2))), C3(.6));
      for (const y of [.03, 1.0, 1.97]) b.part('iron', new THREE.BoxGeometry(.03, .03, .95), hinge.clone().multiply(M(0, y, .47)), C3(.55));
      wallBlood(b, BLOOD.hand, 52.64, 1.25, 25.4, .45, .6, true, -1);
      floorBlood(b, BLOOD.drag, 52.4, 23.9, .7, 2.6, -.35, .014);
      floorBlood(b, BLOOD.pool, 53.4, 26.0, .9, .9);
      for (const z of [21.8, 26.8, 31.8]) lamp(b, 'bulb', XC, H, z, ci);
      prop(ci, 'handlamp', 52.25, .072, 24.35, 1.1, 1, 0, Math.PI / 2);
      prop(ci, 'crate', X1 - .55, 0, 33.95, rand(-.1, .1) + Math.PI / 2, .6); prop(ci, 'suitcase', X0 + .33, .77, 33.75, Math.PI / 2 + rand(-.15, .15), .85);
      emergencyLamp(b, XC + .9, 2.2, z0 + .5, ci); emergencyLamp(b, XC + .9, 2.2, z1 - .5, ci);
    }
    // The guard's van: his stove, his desk, the hand brake; his lamp still burning; and the platform at the back.
    function guardsVan(b, car, ci) {
      const z0 = car.z0, z1 = car.z1;
      b.box('planks', X0, X1, -.12, 0, z0, z1, C3(.8));
      for (const side of [-1, 1]) panelSide(b, ci, side, z0, z1, windowsFor(car, side), { mat: 'planks', bars: side > 0, pipe: 'iron' });
      ceilingOf(b, z0, z1, X0 + .4, X1 - .4, 1.25, 'planks');
      endWall(b, z0, 1, { mat: 'planks' }); endWall(b, z1, -1, { mat: 'planks' });
      // the stove on its iron plate, its flue up through the roof, the fire showing through its door
      const sx = X0 + .31, sz = 91.3;
      b.box('iron', X0 + .02, X0 + .62, 0, .04, 90.92, 91.68, C3(.45));
      b.part('iron', geo('stove'), M(sx, .04, sz), C3(.5));
      b.cyl('iron', sx, 1.85, sz, .06, 1.5, 'y', C3(.4), 10);
      b.part('fire', new THREE.CircleGeometry(.075, 12), M(sx + .275, .5, sz, 0, Math.PI / 2, 0, 1, 1.25, 1));
      b.part('china', geo('kettle'), M(sx - .02, 1.16, sz + .02), C3(.55, .5, .45));
      lamps.push({ x: X0 + .32, y: .9, z: 91.3, car: ci, kind: 'stove', phase: Math.random(), fault: 0, flick: 0 });
      // the desk: drawers, a sloped top, the ledger left open
      b.box('wood', X1 - .72, X1, 0, .78, 92.42, 93.78, C3(.7)); b.box('wood', X1 - .74, X1, .78, .84, 92.4, 93.8, C3(.85));
      for (const z of [92.55, 93.2]) moulding(b, true, X1 - .72, -1, z, z + .5, .12, .7, C3(.9));
      b.part('linen', new THREE.BoxGeometry(.32, .02, .46), M(X1 - .36, .855, 92.75, 0, .1, .05), C3(.9, .86, .75));
      b.part('china', geo('ink'), M(X1 - .2, .84, 93.6), C3(.2));
      // the hand brake's column and wheel by the back door
      b.cyl('iron', X1 - .32, .62, 97.05, .05, 1.24, 'y', C3(.5), 10);
      b.part('iron', new THREE.TorusGeometry(.26, .025, 6, 22), M(X1 - .32, 1.25, 97.05, Math.PI / 2), C3(.6));
      for (let k = 0; k < 3; k++) b.part('iron', new THREE.BoxGeometry(.5, .02, .03), M(X1 - .32, 1.25, 97.05, 0, k * Math.PI / 3, 0), C3(.55));
      b.cyl('iron', X1 - .32, 1.3, 97.05, .04, .1, 'y', C3(.6), 8);
      // parcels and a crate or two; coats on their pegs; the guard's lamp on its hook by the door
      prop(ci, 'crate', X0 + .36, 0, 94.38, Math.PI / 2 + rand(-.05, .05), .56); prop(ci, 'crate', X0 + .36, 0, 95.08, Math.PI / 2 + rand(-.05, .05), .56);
      prop(ci, 'crate', X0 + .37, .336, 94.72, Math.PI / 2 + rand(-.15, .15), .54);
      prop(ci, 'handlamp', X1 - .5, .84, 93.55, rand(0, 6)); prop(ci, 'suitcase2', X1 - .45, 0, 96.1, rand(-.3, .3), 1);
      sack(b, X0 + .4, 95.8, .7, .85); sack(b, X0 + .5, 96.95, 2.1, .8, 1.3);
      for (const z of [94.5, 94.85]) { b.box('brass', X1 - .1, X1 - .04, 1.7, 1.74, z - .01, z + .01, C3(.8)); b.part('cloth', new THREE.CapsuleGeometry(.14, .7, 3, 8), M(X1 - .16, 1.2, z, 0, 0, .04, 1, 1, .6), C3(.3, .3, .28)); }
      lamp(b, 'oil', XC + .62, 2.05, 96.9, ci);
      lamp(b, 'bulb', XC, H, 93.6, ci);
      emergencyLamp(b, XC + .9, 2.2, z0 + .5, ci);
      // the guard: dragged from his desk towards the stove
      wallBlood(b, BLOOD.spatter, X1 - .045, 1.35, 94.1, .9, .9, true, -1);
      floorBlood(b, BLOOD.pool, 53.4, 93.95, 1.1, 1.1);
      floorBlood(b, BLOOD.drag, 52.6, 92.9, .7, 2.0, -.9, .014);
      rearPlatform(b, ci);
    }
    // The open platform at the tail: boards, a railing with its gate, the tail lamps, a canopy, the coupling hanging.
    function rearPlatform(b, ci) {
      const z0 = 97.6, z1 = TAIL;
      b.box('planks', X0, X1, -.12, 0, z0, z1, C3(.75));
      b.box('livery', X0 - .05, X1 + .05, -.42, -.12, z1 - .1, z1 + .06, C3(.8));
      b.box('livery', X0 - .05, X0 + .05, -.42, -.12, z0, z1, C3(.8)); b.box('livery', X1 - .05, X1 + .05, -.42, -.12, z0, z1, C3(.8));
      const post = (x, z) => { b.cyl('iron', x, .55, z, .025, 1.1, 'y', C3(.55), 8); b.part('brass', new THREE.SphereGeometry(.035, 8, 6), M(x, 1.11, z), C3(.85)); };
      for (const [xa, xb] of [[X0, XC - .55], [XC + .55, X1]]) {
        post(xa, z1 - .03); post(xb, z1 - .03);
        b.cyl('brass', (xa + xb) / 2, 1.05, z1 - .03, .02, xb - xa, 'x', C3(.85), 8);
        b.cyl('iron', (xa + xb) / 2, .55, z1 - .03, .012, xb - xa, 'x', C3(.55), 6);
        for (let x = xa + .1; x < xb - .05; x += .1) b.cyl('iron', x, .3, z1 - .03, .007, .5, 'y', C3(.5), 4);
      }
      for (const s of [-1, 1]) {
        const x = s < 0 ? X0 : X1;
        post(x, z0 + 1.3);
        b.cyl('brass', x, 1.05, (z0 + 1.3 + z1) / 2, .02, z1 - z0 - 1.3, 'z', C3(.85), 8); b.cyl('iron', x, .55, (z0 + 1.3 + z1) / 2, .012, z1 - z0 - 1.3, 'z', C3(.55), 6);
        b.cyl('brass', x + s * .06, 1.2, z0 + .15, .018, 1.4, 'y', C3(.85), 8);        // the grab handle by the door
        b.box('iron', x - .2, x + .2, -.62, -.58, z0 + .35, z0 + .95, C3(.5)); b.box('iron', x - .02, x + .02, -.62, -.12, z0 + .35, z0 + .38, C3(.5));   // the step
        // the tail lamps: red, oil-lit, on their brackets
        const lx = XC + s * 1.25, lz = z1 + .08;
        b.box('livery', lx - .09, lx + .09, .45, .72, lz - .08, lz + .08, C3(.9)); b.cyl('livery', lx, .76, lz, .05, .08, 'y', C3(.9), 8, .03);
        b.part('tail', new THREE.CircleGeometry(.06, 14), M(lx, .6, lz + .082), C3(1));
        lamps.push({ x: lx, y: .6, z: lz + .2, car: ci, kind: 'tail', phase: Math.random(), fault: .2, flick: 0 });
      }
      for (let i = 0; i < 4; i++) b.box('iron', XC - .05, XC + .05, -.25 - i * .09, -.2 - i * .09, z1 + .1 + i * .07, z1 + .16 + i * .07, C3(.5));   // the coupling's chain
      for (const s of [-1, 1]) { b.cyl('iron', XC + s * 1.25, -.25, z1 + .25, .08, .4, 'z', C3(.6), 10); b.cyl('iron', XC + s * 1.25, -.25, z1 + .46, .19, .04, 'z', C3(.7), 14); }
      b.box('roof', X0 - .12, X1 + .12, H + .1, H + .15, z0, z1 + .12, C3(1));
      for (const s of [-1, 1]) b.cyl('iron', XC + s * 1.45, H - .1, z1 - .3, .02, .5, 'y', C3(.5), 6);
    }
    // The gangways between the cars: fall plates, bellows of rubbered canvas either side and overhead, their frames.
    function gangways(rearOnly) {
      for (let i = 0; i < CARS.length - 1; i++) {
        const z0 = CARS[i].z1, z1 = CARS[i + 1].z0;
        if (rearOnly && z0 < CUT - .01) continue;
        const b = builder(), parent = carGroups[i + 1] || (z0 >= CUT - .01 ? rear : front);
        b.box('tread', XC - .66, XC + .66, -.08, 0, z0 - .05, z1 + .05, C3(.85));
        if (i > 0) {
          const folds = 6, step = (z1 - z0) / folds;
          for (let k = 0; k < folds; k++) {
            const za = z0 + k * step, zb = za + step, o = k % 2 ? .05 : 0, col = C3(k % 2 ? .75 : 1);
            b.box('bellows', XC - .76 - o, XC - .62, 0, 2.2, za, zb, col); b.box('bellows', XC + .62, XC + .76 + o, 0, 2.2, za, zb, col);
            b.box('bellows', XC - .76, XC + .76, 2.14, 2.26 + o, za, zb, col);
          }
          for (const zz of [z0 + .03, z1 - .03]) { b.box('iron', XC - .8, XC - .62, 0, 2.28, zz - .03, zz + .03, C3(.5)); b.box('iron', XC + .62, XC + .8, 0, 2.28, zz - .03, zz + .03, C3(.5)); b.box('iron', XC - .8, XC + .8, 2.14, 2.28, zz - .03, zz + .03, C3(.5)); }
        }
        b.finish(parent);
      }
    }
    // A wheel on its axle across x: tyre and flange, a hub, spokes, the crank pin.
    function wheel(b, x, y, z, r, spokes = 8, pin = 0) {
      b.part('steel', lathe([[r - .07, -.055], [r, -.055], [r, .035], [r + .045, .05], [r + .045, .065], [r - .07, .065], [r - .07, -.055]], 26), M(x, y, z, 0, 0, Math.PI / 2), C3(.75));
      b.cyl('livery', x, y, z, r * .2, .14, 'x', C3(.9), 12);
      for (let k = 0; k < spokes; k++) b.rbox('livery', x, y, z, .05, (r - .06) * 2, .07, 0, C3(.85), k * Math.PI / spokes);
      if (pin) b.cyl('steel', x + pin * .1, y + r * .45, z, .05, .14, 'x', C3(.9), 8);
    }
    // A low arched roof from side to side.
    function roofArc(b, mat, z0, z1, y0, rise, half, col = C3(1)) {
      for (let i = 0; i < 6; i++) {
        const a0 = Math.PI * i / 6, a1 = Math.PI * (i + 1) / 6, p0 = [XC - Math.cos(a0) * half, y0 + Math.sin(a0) * rise], p1 = [XC - Math.cos(a1) * half, y0 + Math.sin(a1) * rise];
        b.part(mat, new THREE.BoxGeometry(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + .02, .05, z1 - z0), M((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (z0 + z1) / 2, 0, 0, Math.atan2(p1[1] - p0[1], p1[0] - p0[0])), col);
      }
    }
    // The engine: the cab, its backhead all gauges and brass, the fire showing at the firehole; ahead of it the boiler, the
    // dome, smokebox and chimney, running boards and the big driving wheels; blackened steel lined in brass.
    function buildEngine() {
      const ci = 0, g = carGroup(ci), b = builder(), z0 = BOILER, z1 = CARS[0].z1, zf = z0 - .08;
      b.box('planks', X0, X1, -.12, 0, z0, z1 + .8, C3(.6));
      b.box('tread', XC - .95, XC + .95, 0, .012, z0, z0 + 1.1, C3(.8));
      for (let i = 0; i < (low() ? 14 : 30); i++) b.part('coal', new THREE.IcosahedronGeometry(rand(.025, .07), 0), M(XC + rand(-.8, .8), .02, rand(z1 - .4, z1 + .75), rand(0, 3), rand(0, 3), 0, 1, .6, 1), jitter(.2));
      // the cab's front plate, two round spectacle glasses in it over the firebox's shoulders
      const sh = new THREE.Shape(); sh.moveTo(X0 - XC - .08, -.5); sh.lineTo(X1 - XC + .08, -.5); sh.lineTo(X1 - XC + .08, H + .05); sh.lineTo(X0 - XC - .08, H + .05); sh.closePath();
      for (const s of [-1, 1]) { const hole = new THREE.Path(); hole.absarc(s * .98, 2.02, .22, 0, Math.PI * 2, true); sh.holes.push(hole); }
      b.part('livery', new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false, curveSegments: 18 }), M(XC, 0, zf), C3(.8));
      for (const s of [-1, 1]) { b.part('glass', new THREE.CircleGeometry(.22, 18), M(XC + s * .98, 2.02, zf + .03)); b.part('brass', new THREE.TorusGeometry(.225, .022, 6, 22), M(XC + s * .98, 2.02, zf + .065), C3(.9)); }
      // the backhead: the firebox's end with the firehole, its door swung open on the fire
      const fb = new THREE.Shape(); fb.moveTo(-.78, 0); fb.lineTo(.78, 0); fb.lineTo(.78, 1.45); fb.absarc(0, 1.45, .78, 0, Math.PI, false); fb.lineTo(-.78, 0);
      const hole = new THREE.Path(); hole.absellipse(0, .8, .26, .19, 0, Math.PI * 2, true); fb.holes.push(hole);
      b.part('iron', new THREE.ExtrudeGeometry(fb, { depth: .1, bevelEnabled: false, curveSegments: 16 }), M(XC, 0, zf + .06), C3(.8));
      b.part('fire', new THREE.CircleGeometry(.27, 16), M(XC, .8, zf + .08, 0, 0, 0, 1, .74, 1));
      b.part('iron', new THREE.TorusGeometry(.27, .03, 6, 20), M(XC, .8, zf + .165, 0, 0, 0, 1, .74, 1), C3(.6));
      b.part('iron', new THREE.BoxGeometry(.56, .42, .04), M(XC + .3, .8, zf + .19, 0, -1.1, 0).multiply(M(.28, 0, 0)), C3(.55));
      b.cyl('steel', XC + .28, .8, zf + .45, .015, .2, 'y', C3(.9), 6);
      const face = zf + .16;
      // the gauges (steam, brake, steam chest), the water glasses, the regulator, valve wheels, the pipes up to the manifold
      for (const [gx, gy, r] of [[XC - .36, 1.98, .12], [XC + .36, 1.96, .11], [XC - .62, 1.25, .075]]) {
        b.cyl('brass', gx, gy, face + .035, r + .022, .07, 'z', C3(.9), 20);
        b.part('gauge', new THREE.CircleGeometry(r, 20), M(gx, gy, face + .072));
        b.part('glass', new THREE.CircleGeometry(r, 16), M(gx, gy, face + .076));
        b.cyl('brass', gx, gy - r - .12, face + .02, .012, .24, 'y', C3(.85), 6);
      }
      for (const s of [-1, 1]) {
        const gx = XC + s * .5;
        b.cyl('glass', gx, 1.22, face + .05, .02, .42, 'y', C3(1), 8);
        b.box('brass', gx - .04, gx + .04, .98, 1.04, face, face + .09, C3(.9)); b.box('brass', gx - .04, gx + .04, 1.4, 1.46, face, face + .09, C3(.9));
        b.cyl('brass', gx + s * .06, 1.43, face + .08, .012, .1, 'x', C3(.9), 6);
        const vx = XC + s * .66, vy = 1.62;
        b.part('paint', new THREE.TorusGeometry(.07, .012, 5, 16), M(vx, vy, face + .09), C3(1.2));
        for (let k = 0; k < 2; k++) b.part('paint', new THREE.BoxGeometry(.13, .012, .012), M(vx, vy, face + .09, 0, 0, k * Math.PI / 2), C3(1.2));
        b.cyl('brass', vx, vy, face + .04, .018, .1, 'z', C3(.85), 6);
        b.cyl('brass', XC + s * .95, 1.15, zf + .1, .028, 2.3, 'y', C3(.8), 8);
      }
      b.box('brass', XC - .16, XC + .16, 2.26, 2.4, zf + .06, zf + .16, C3(.85)); b.cyl('brass', XC, 2.33, zf + .11, .028, 1.9, 'x', C3(.8), 8);
      b.cyl('brass', XC, 1.94, face + .05, .05, .1, 'z', C3(.9), 12);
      b.part('brass', new THREE.BoxGeometry(.62, .045, .03), M(XC, 1.94, face + .11, 0, 0, -.35).multiply(M(.31, 0, 0)), C3(.95));
      b.cyl('wood', XC + .58, 1.73, face + .13, .025, .14, 'z', C3(.8), 8);
      b.box('brass', XC + .82, XC + 1.02, 1.55, 1.8, zf + .06, zf + .16, C3(.8)); b.part('glass', new THREE.PlaneGeometry(.14, .16), M(XC + .92, 1.67, zf + .165));   // the lubricator
      // the reverser on the driver's side; the seats; a shovel
      b.cyl('iron', X0 + .32, .55, z0 + .45, .045, 1.1, 'y', C3(.5), 10);
      b.part('iron', new THREE.TorusGeometry(.16, .018, 5, 18), M(X0 + .32, 1.12, z0 + .45, Math.PI / 2 - .3), C3(.6));
      for (const [xa, xb] of [[X0, X0 + .6], [X1 - .65, X1]]) {
        b.box('wood', xa + .02, xb - .02, .48, .56, 8.92, 9.68, C3(.75)); b.box('iron', (xa + xb) / 2 - .03, (xa + xb) / 2 + .03, 0, .48, 9.27, 9.33, C3(.5));
        b.box('iron', xa + .02, xb - .02, .4, .48, 9.25, 9.35, C3(.5));
      }
      b.part('steel', new THREE.BoxGeometry(.26, .02, .3), M(XC + .78, .55, z1 - .2, -1.25, .2, 0), C3(.7)); b.cyl('wood', XC + .78, .95, z1 - .02, .02, .8, 'y', C3(.8), 6);
      prop(ci, 'handlamp', XC - .78, 0, z1 - .15, 2.4);
      // the cab: its sides with the doorways (open on the platform side, a bar across the other), handrails, the roof
      for (const s of [-1, 1]) {
        const x = s < 0 ? X0 : X1, a = x - .06, c = x + .06;
        b.box('livery', a, c, -.5, H, z0, CAB_DOOR.z0, C3(.85)); b.box('livery', a, c, -.5, H, CAB_DOOR.z1, z1, C3(.85));
        b.box('livery', a, c, 2.15, H, CAB_DOOR.z0, CAB_DOOR.z1, C3(.85));
        b.box('brass', Math.min(x + s * .06, x + s * .075), Math.max(x + s * .06, x + s * .075), 1.0, 1.03, z0, CAB_DOOR.z0, C3(.7)); b.box('brass', Math.min(x + s * .06, x + s * .075), Math.max(x + s * .06, x + s * .075), 1.0, 1.03, CAB_DOOR.z1, z1, C3(.7));
        for (const zz of [CAB_DOOR.z0 + .05, CAB_DOOR.z1 - .05]) b.cyl('brass', x + s * .1, 1.05, zz, .018, 1.5, 'y', C3(.85), 8);
        if (s < 0) b.cyl('brass', x, .98, CAB_DOOR.z, .02, CAB_DOOR.z1 - CAB_DOOR.z0, 'z', C3(.85), 8);
        b.box('iron', Math.min(x, x + s * .25), Math.max(x, x + s * .25), -.55, -.5, CAB_DOOR.z0 + .3, CAB_DOOR.z1 - .3, C3(.5));   // the step
      }
      roofArc(b, 'livery', z0 - .15, z1 - .35, H, .28, HALF + .12, C3(.75));
      lamp(b, 'oil', XC + .55, 2.32, z0 + .35, ci, { k: .6, fault: .3 });                              // the gauge lamp
      // the fireman, fallen at the brake
      corpse(b, X0 + .32, .01, 7.25, 0, true, 1.02, C3(.3, .32, .36));
      floorBlood(b, BLOOD.pool, X0 + .5, 6.85, 1.0, 1.0, rand(0, 6), .016);
      wallBlood(b, BLOOD.spatter, XC - 1.25, 1.55, zf + .065, .8, .8, false, 1);
      // ahead of the cab: the firebox, the barrel and its bands, dome, safety valves, smokebox, chimney
      const yb = 1.65, rb = .9;
      b.box('livery', XC - .82, XC + .82, .3, yb, zf - 2.3, zf, C3(.85));
      b.cyl('livery', XC, yb, zf - 4.3, rb, 8.6, 'z', C3(.85), 28);
      for (const zz of [zf - .3, zf - 2.3, zf - 4.3, zf - 6.3, zf - 8.4]) b.part('brass', new THREE.TorusGeometry(rb + .006, .02, 5, 36), M(XC, yb, zz), C3(.8));
      b.cyl('roof', XC, yb, zf - 9.4, rb + .06, 1.6, 'z', C3(.8), 28);
      b.cyl('roof', XC, yb, zf - 10.22, rb - .06, .06, 'z', C3(.9), 28);
      b.part('brass', new THREE.TorusGeometry(rb - .07, .025, 5, 32), M(XC, yb, zf - 10.26), C3(.8));
      for (const yy of [yb + .45, yb - .45]) b.box('steel', XC - .5, XC + .2, yy - .03, yy + .03, zf - 10.29, zf - 10.25, C3(.8));
      b.cyl('brass', XC, yb, zf - 10.3, .05, .08, 'z', C3(.9), 10);
      b.part('roof', lathe([[.36, 0], [.27, .12], [.24, .3], [.24, .78], [.3, .86], [.33, .94], [.27, .96], [.2, .96], [.2, .5], [0, .5]], 20), M(XC, yb + rb - .12, zf - 9.5), C3(.8));
      b.part('brass', lathe([[.46, 0], [.42, .05], [.39, .28], [.32, .45], [.16, .54], [0, .56]], 22), M(XC, yb + rb - .1, zf - 5.0), C3(.95));
      b.box('brass', XC - .2, XC + .2, yb + rb - .05, yb + rb + .08, zf - .9, zf - .4, C3(.8));
      for (const s of [-1, 1]) b.cyl('brass', XC + s * .09, yb + rb + .2, zf - .65, .055, .26, 'y', C3(.95), 10);
      b.cyl('brass', XC + .3, yb + rb + .12, zf - .25, .04, .3, 'y', C3(.95), 10);
      // handrails, running boards and their valances, the frames, the cylinders and rods, the wheels, the buffer beam
      for (const s of [-1, 1]) {
        const xs = XC + s * .98;
        b.cyl('brass', xs, 2.05, zf - 5.0, .016, 9.4, 'z', C3(.85), 6);
        for (let zz = zf - .6; zz > zf - 9.8; zz -= 2.2) b.cyl('steel', XC + s * .93, 2.05, zz, .01, .12, 'x', C3(.8), 4);
        b.box('iron', Math.min(XC + s * .92, XC + s * 1.5), Math.max(XC + s * .92, XC + s * 1.5), .4, .45, zf - 10.6, zf, C3(.7));
        b.box('livery', Math.min(XC + s * 1.48, XC + s * 1.52), Math.max(XC + s * 1.48, XC + s * 1.52), .18, .45, zf - 10.6, zf, C3(.85));
        b.box('brass', Math.min(XC + s * 1.52, XC + s * 1.53), Math.max(XC + s * 1.52, XC + s * 1.53), .3, .32, zf - 10.4, zf - .2, C3(.7));
        b.box('livery', Math.min(XC + s * .58, XC + s * .63), Math.max(XC + s * .58, XC + s * .63), -.5, .4, zf - 10.6, zf + 1.0, C3(.75));
        for (const [zz, k] of [[zf - 1.5, 1], [zf - 3.4, 1], [zf - 5.3, 1]]) wheel(b, XC + s * .72, -.03, zz, .85, 8, s * k);
        wheel(b, XC + s * .72, -.43, zf - 7.6, .45, 6, 0);
        b.box('steel', Math.min(XC + s * .84, XC + s * .9), Math.max(XC + s * .84, XC + s * .9), .33, .43, zf - 5.4, zf - 1.4, C3(.85));   // the coupling rod
        b.cyl('livery', XC + s * 1.02, .05, zf - 8.6, .3, 1.2, 'z', C3(.85), 16);                                       // the cylinder
        b.part('brass', new THREE.TorusGeometry(.3, .02, 5, 18), M(XC + s * 1.02, .05, zf - 9.2), C3(.8));
        b.box('steel', Math.min(XC + s * .98, XC + s * 1.04), Math.max(XC + s * .98, XC + s * 1.04), .02, .1, zf - 8.0, zf - 6.4, C3(.85));   // slide bars
        b.part('steel', new THREE.BoxGeometry(.05, .09, 3.3), M(XC + s * .95, .2, zf - 5.6, .08, 0, 0), C3(.85));                // connecting rod
        b.cyl('iron', XC + s * 1.12, -.25, zf - 10.75, .09, .4, 'z', C3(.6), 10); b.cyl('iron', XC + s * 1.12, -.25, zf - 10.97, .2, .04, 'z', C3(.7), 14);
        // the headlamps on the buffer beam (oil, white)
        b.box('livery', XC + s * .7 - .1, XC + s * .7 + .1, .25, .52, zf - 10.86, zf - 10.66, C3(.9));
        b.part('lamp', new THREE.CircleGeometry(.07, 14), M(XC + s * .7, .38, zf - 10.87, 0, Math.PI, 0), [Math.random(), .05, 0]);
      }
      b.box('paint', XC - 1.5, XC + 1.5, -.38, .2, zf - 10.75, zf - 10.6, C3(1.2));
      b.finish(g, !low());
      lamps.push({ x: XC, y: .9, z: BOILER + .6, car: 0, kind: 'fire', phase: 0, fault: 0, flick: 0 });
      // the brake handle (it moves): the driver's brake valve on its pedestal
      brakeMesh = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, .7, 8), solo('brass')); shaft.position.y = .35; brakeMesh.add(shaft);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), materials().red); knob.position.y = .72; brakeMesh.add(knob);
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .16, 14), solo('brass')); valve.position.y = -.06; brakeMesh.add(valve);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(.07, .12, .92, 10), solo('iron')); stand.position.y = -.58; brakeMesh.add(stand);
      brakeMesh.traverse(o => { o.castShadow = !low(); });
      brakeMesh.position.set(BRAKE.x, 1.0, BRAKE.z); g.add(brakeMesh);
    }
    // The tender: coal heaped either side of the footway, the tank's top and filler at the back, blackened sides lined in
    // brass and red, the frames, springs and wheels below.
    function buildTender() {
      const ci = 1, car = CARS[1], g = carGroup(ci), b = builder(), z0 = car.z0, z1 = car.z1, zt = 16.0;
      b.box('tread', XC - .84, XC + .84, -.06, 0, z0, z1, C3(.8));
      for (const s of [-1, 1]) {
        const xo = s < 0 ? X0 - .1 : X1 + .1, xi = s < 0 ? X0 + .03 : X1 - .03, lo = Math.min(xo, xi), hi = Math.max(xo, xi);
        b.box('livery', lo, hi, -.12, 1.5, z0, z1, C3(.85));
        b.part('livery', new THREE.BoxGeometry(.05, .2, z1 - z0), M(xo - s * .02, 1.58, (z0 + z1) / 2, 0, 0, -s * .55), C3(.8));
        b.box('brass', Math.min(xo, xo + s * .012), Math.max(xo, xo + s * .012), 1.28, 1.31, z0 + .1, z1 - .1, C3(.7));
        b.box('paint', Math.min(xo, xo + s * .01), Math.max(xo, xo + s * .01), 1.2, 1.22, z0 + .2, z1 - .2, C3(1.4));
        b.box('brass', Math.min(xo, xo + s * .012), Math.max(xo, xo + s * .012), .02, .05, z0 + .1, z1 - .1, C3(.7));
        if (!low()) for (let z = z0 + .15; z < z1 - .1; z += .22) for (const y of [1.42, .1]) b.part('livery', new THREE.SphereGeometry(.014, 5, 3, 0, Math.PI * 2, 0, Math.PI / 2), M(xo, y, z, 0, 0, -s * Math.PI / 2), C3(.9));
        // the frames, axleboxes and springs; the wheels on the rails
        b.box('livery', Math.min(XC + s * 1.02, XC + s * 1.08), Math.max(XC + s * 1.02, XC + s * 1.08), -.48, -.12, z0 + .2, z1 - .2, C3(.75));
        for (const zz of [11.7, 14.2, 16.7]) {
          wheel(b, XC + s * .72, -.33, zz, .55, 6, 0);
          b.box('iron', Math.min(XC + s * 1.06, XC + s * 1.2), Math.max(XC + s * 1.06, XC + s * 1.2), -.5, -.2, zz - .14, zz + .14, C3(.6));
          for (let k = 0; k < 4; k++) b.box('steel', Math.min(XC + s * 1.08, XC + s * 1.18), Math.max(XC + s * 1.08, XC + s * 1.18), -.2 + k * .025, -.18 + k * .025, zz - .5 + k * .06, zz + .5 - k * .06, C3(.6));
        }
        // the coal: heaped against the sides, held back from the footway by a board, lumps tumbled over it
        const xa = s < 0 ? X0 + .03 : XC + .86, xb = s < 0 ? XC - .86 : X1 - .03;
        const heap = (x, z) => {
          const u = clamp01(s < 0 ? (XC - .86 - x) / (XC - .86 - X0) : (x - XC - .86) / (X1 - XC - .86)), v = (z - z0) / (zt - z0);
          return .5 + .6 * Math.pow(u, .55) + .2 * Math.sin(Math.min(1, v) * Math.PI) - .35 * Math.max(0, .2 - v) * 5 + Math.sin(x * 7.1 + z * 3.3) * .05 + Math.sin(z * 9.7 - x * 4.2) * .035;
        };
        const nx = low() ? 7 : 12, nz = low() ? 12 : 24, pg = new THREE.PlaneGeometry(xb - xa, zt - z0, nx, nz); pg.rotateX(-Math.PI / 2);
        const p = pg.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (xa + xb) / 2, z = p.getZ(i) + (z0 + zt) / 2; p.setY(i, heap(x, z) + rand(-.03, .03)); }
        pg.computeVertexNormals();
        b.part('coal', pg, M((xa + xb) / 2, 0, (z0 + zt) / 2), C3(1));
        for (let i = 0; i < (low() ? 40 : 110); i++) { const x = rand(xa + .05, xb - .05), z = rand(z0 + .2, zt - .1), r = rand(.035, .09); b.part('coal', new THREE.IcosahedronGeometry(r, 0), M(x, heap(x, z) + r * .3, z, rand(0, 3), rand(0, 3), rand(0, 3), 1, rand(.6, 1), 1), jitter(.25)); }
        for (let i = 0; i < 10; i++) { const r = rand(.03, .07); b.part('coal', new THREE.IcosahedronGeometry(r, 0), M(XC + s * rand(.45, .78), r * .4, rand(z0 + .3, zt - .3), rand(0, 3), rand(0, 3), 0, 1, .6, 1), jitter(.2)); }
        b.box('livery', Math.min(XC + s * .84, XC + s * .87), Math.max(XC + s * .84, XC + s * .87), 0, .55, z0, z1, C3(.7));
        // the tank's top behind the coal, the bulkhead between, the front plate by the cab
        b.box('livery', Math.min(xa, xb), Math.max(xa, xb), .95, 1.05, zt, z1, C3(.8));
        b.box('livery', Math.min(xa, xb), Math.max(xa, xb), 0, 1.25, zt - .04, zt + .02, C3(.75));
        b.box('livery', Math.min(xa, xb), Math.max(xa, xb), 0, .95, z0, z0 + .06, C3(.8));
        b.box('livery', Math.min(xa, xb), Math.max(xa, xb), 0, 1.5, z1 - .06, z1, C3(.8));
      }
      b.cyl('livery', X0 + .75, 1.1, 16.85, .25, .12, 'y', C3(.8), 18); b.part('brass', new THREE.TorusGeometry(.25, .02, 5, 20), M(X0 + .75, 1.16, 16.85, Math.PI / 2), C3(.8));
      b.box('iron', X1 - 1.0, X1 - .4, 1.05, 1.35, 16.3, 16.8, C3(.55)); b.box('brass', X1 - .72, X1 - .68, 1.2, 1.26, 16.28, 16.3, C3(.9));
      for (const s of [-1, 1]) b.cyl('livery', XC + s * .62, .75, z1 - .03, .025, 1.5, 'y', C3(.8), 6);
      b.finish(g, !low());
    }

    /* ---------- the fittings that move ---------- */
    function buildFittings() {
      const m = materials();
      gangways(false);
      // gangway doors: framed, glazed above, a panel below, brass kick plates and handles (each slides on its own)
      gangDoors = DOORS.map(d => {
        const g = new THREE.Group(), b = builder(), mat = d.lock === 'power' ? 'steel' : 'wood';
        b.box(mat, -.55, -.45, 0, 2.06, -.025, .025); b.box(mat, .45, .55, 0, 2.06, -.025, .025);
        b.box(mat, -.45, .45, 0, .14, -.025, .025); b.box(mat, -.45, .45, .96, 1.06, -.025, .025); b.box(mat, -.45, .45, 1.96, 2.06, -.025, .025);
        b.box(mat, -.45, .45, .14, .96, -.014, .014, C3(.85));
        if (mat === 'wood') for (const f of [-1, 1]) moulding(b, false, f * .014, f, -.38, .38, .2, .9, C3(1.1, 1, .9), .01, .025);
        b.part(d.lock === 'key' ? 'glassHand' : 'glass', new THREE.PlaneGeometry(.9, .9), M(0, 1.51, 0));
        for (const f of [-1, 1]) {
          b.box('brass', .36, .44, 1.0, 1.04, Math.min(f * .025, f * .06), Math.max(f * .025, f * .06), C3(.95));
          b.box('brass', -.44, .44, .02, .14, Math.min(f * .025, f * .031), Math.max(f * .025, f * .031), C3(.7));
        }
        b.finish(g, !low());
        const label = d.lock === 'key' ? signTex('CONDUCTOR', 'NO PASSAGE', '#d7b36a', '#1a0d08', 512, 128) : d.lock === 'power' ? signTex('MAIL VAN', 'STAFF ONLY · ELECTRIC LOCK', '#d7b36a', '#101214', 512, 128) : null;
        if (label) {
          const s = new THREE.Mesh(new THREE.PlaneGeometry(.8, .2), new THREE.MeshStandardMaterial({ map: label, roughness: .5, metalness: .3 })); s.position.set(0, 1.12, .036); g.add(s);
          const s2 = s.clone(); s2.position.z = -.036; s2.rotation.y = Math.PI; g.add(s2);
        }
        g.position.set(XC, 0, d.z); (carGroups[d.i + 1] || (d.z > CUT ? rear : front)).add(g); return g;
      });
      // the coupling lever (on the dining car's back wall) and the breaker (in its cabinet at the galley's front)
      leverMesh = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.06, .8, .06), solo('iron')); arm.position.y = .4; leverMesh.add(arm);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .28, 8), m.red); grip.rotation.z = Math.PI / 2; grip.position.y = .82; leverMesh.add(grip);
      leverMesh.position.set(COUPLING.x, .5, CUT - .2); carGroups[3].add(leverMesh);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .16), new THREE.MeshStandardMaterial({ map: signTex('UNCOUPLE', null, '#ffcf7a', '#2a0505', 512, 128), roughness: .5 }));
      plate.position.set(COUPLING.x, 1.55, CUT - .07); plate.rotation.y = Math.PI; carGroups[3].add(plate);
      breakerMesh = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.BoxGeometry(.05, .4, .05), solo('brass')); handle.position.y = .2; breakerMesh.add(handle);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), solo('iron')); ball.position.y = .42; breakerMesh.add(ball);
      breakerMesh.position.set(BREAKER.x - .05, 1.3, 35.52); breakerMesh.rotation.x = .9; carGroups[3].add(breakerMesh);
      const cab = new THREE.Mesh(new THREE.PlaneGeometry(.5, .14), new THREE.MeshStandardMaterial({ map: signTex('MAIN BREAKER', null, '#e7d6a8', '#14161a', 512, 128), roughness: .5 }));
      cab.position.set(BREAKER.x - .05, 1.86, 35.47); carGroups[3].add(cab);
      // the conductor's key, glinting on his body
      keyMesh = new THREE.Group();
      const keyMat = new THREE.MeshStandardMaterial({ color: 0xc9a050, emissive: 0xffc060, emissiveIntensity: .6, roughness: .3, metalness: .9 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 6, 14), keyMat); keyMesh.add(ring);
      const bit = new THREE.Mesh(new THREE.BoxGeometry(.02, .14, .02), keyMat); bit.position.y = -.11; keyMesh.add(bit); keyMesh.userData.mat = keyMat;
      keyMesh.visible = false; rear.add(keyMesh);
      // gun cases: a wooden case lined in baize, the gun in it
      gunCases = GUNS.map(g0 => {
        const gr = new THREE.Group(), long = g0.id === 'marksman', w = long ? .3 : .28, len = long ? 1.15 : .4, b = builder();
        b.box('wood', -w / 2, w / 2, -.045, .02, -len / 2, len / 2, C3(.65));
        b.box('velvet', -w / 2 + .02, w / 2 - .02, .02, .028, -len / 2 + .02, len / 2 - .02, C3(.55));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('brass', sx * w / 2 - .02, sx * w / 2 + .02, -.046, .024, sz * len / 2 - .02, sz * len / 2 + .02, C3(.85));
        b.finish(gr);
        const gun = new THREE.Group(), gb = builder();
        if (long) {
          gb.cyl('steel', 0, .02, -.15, .012, .72, 'z', C3(.6), 8); gb.box('wood', -.025, .025, -.03, .04, .16, .48, C3(.9)); gb.box('wood', -.02, .02, -.01, .03, -.2, .16, C3(.85));
          gb.cyl('iron', 0, .07, .02, .02, .3, 'z', C3(.6), 10); gb.box('steel', -.012, .012, -.04, .0, .1, .14, C3(.6));
        } else {
          gb.cyl('steel', 0, .02, -.06, .011, .16, 'z', C3(.7), 8); gb.cyl('steel', 0, .02, .04, .028, .05, 'z', C3(.7), 8); gb.box('wood', -.016, .016, -.02, .03, .07, .13, C3(.9), .3);
        }
        gb.finish(gun); gun.position.y = .03; gr.add(gun); gr.userData.gun = gun;
        if (g0.lock) {
          // the strongroom cage over it: an iron grille, padlocked, with a red eclipse painted on the plate
          const cage = new THREE.Group(), cb = builder();
          for (let i = 0; i <= 6; i++) cb.box('iron', -.2 + (i % 2) * .4 - .009, -.2 + (i % 2) * .4 + .009, 0, .5, -.62 + i * .207 - .009, -.62 + i * .207 + .009, C3(.7));
          for (const y of [.02, .5]) cb.box('iron', -.22, .22, y - .015, y + .015, -.65, .65, C3(.7));
          for (let z = -.6; z <= .61; z += .1) cb.box('iron', -.21, .21, .49, .51, z - .006, z + .006, C3(.6));
          cb.finish(cage);
          const plate2 = new THREE.Mesh(new THREE.CircleGeometry(.07, 16), new THREE.MeshBasicMaterial({ color: 0xb0180c })); plate2.position.set(.225, .3, 0); plate2.rotation.y = Math.PI / 2; cage.add(plate2);
          gr.add(cage); gr.userData.cage = cage;
        }
        gr.position.set(g0.x, g0.y + .05, g0.z); carGroups[g0.car].add(gr); return gr;
      });
      // a face at the glass, for a moment, in the tunnels
      faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(.55, .62), m.face); faceMesh.visible = false; group.add(faceMesh);
    }
    // Sliding the compartment doors (instanced) to where the state has them.
    function doorStep() {
      for (const ds of doorSets) {
        if (!ds) continue;
        let dirty = false;
        ds.cs.forEach((c, k) => {
          const o = st.comps[c.i]; if (doorAt[c.i] === o) return;
          doorAt[c.i] = o; dirty = true;
          const mx = M(52.95, 0, c.doorZ - o * .82); for (const mesh of ds.meshes) mesh.setMatrixAt(k, mx);
        });
        if (dirty) for (const mesh of ds.meshes) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
      }
    }
    // Only the cars near the one looking are drawn inside (from outside, on the platform, all of them).
    function cullCars(viewer) {
      const vz = viewer ? viewer.z : 50, out = !!viewer && (viewer.x > X1 + .35 || viewer.x < X0 - .35);
      carGroups.forEach((g, ci) => {
        if (!g) return;
        const off = ci >= REAR_CAR ? rearOff : 0, car = CARS[ci], d = Math.max(car.z0 + off - vz, vz - car.z1 - off - (ci === CARS.length - 1 ? 3 : 0), 0);
        g.visible = d < (out ? 70 : ci <= 1 ? 26 : 19);
      });
    }

    /* ---------- the real models ---------- */
    // Suitcases, crates and the guard's hand lamp: glTF files (models/train, see CREDITS.html there), each
    // drawn instanced once per car where the builders placed it. Without them (in node, or if one fails) the car goes
    // without.
    let propModels = null, propsLoading = null;
    const propMeshes = [];
    function loadProps() {
      if (propsLoading) return propsLoading;
      if (typeof window === 'undefined') { propsLoading = Promise.resolve(); return propsLoading; }
      propsLoading = (async () => {
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const out = {};
        await Promise.all(Object.entries(PROPS).map(async ([name, file]) => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL('models/train/' + file + '.glb', SCRIPT || location.href).href));
            gltf.scene.updateMatrixWorld(true);
            const parts = [];
            gltf.scene.traverse(o => { if (o.isMesh) { const mt = o.material; if (mt.color) mt.color.multiplyScalar(.85); parts.push({ geo: o.geometry, mat: mt, m: o.matrixWorld.clone() }); } });
            out[name] = parts;
          } catch (error) { console.warn('[The Hollow] train: prop skipped:', file, error); }
        }));
        propModels = out;
        placeProps(0);
      })().catch(error => { console.warn('[The Hollow] train: props unavailable:', error); });
      return propsLoading;
    }
    function placeProps(fromCar) {
      if (!propModels) return;
      for (let i = propMeshes.length - 1; i >= 0; i--) if (propMeshes[i].userData.car >= fromCar) { const o = propMeshes[i]; if (o.parent) o.parent.remove(o); o.dispose && o.dispose(); propMeshes.splice(i, 1); }
      const groups = new Map();
      for (const p of props) { if (p.ci < fromCar || !propModels[p.name] || !carGroups[p.ci]) continue; const k = p.ci + ':' + p.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
      for (const list of groups.values()) {
        const { ci, name } = list[0];
        for (const part of propModels[name]) {
          const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length), mx = new THREE.Matrix4();
          list.forEach((p, i) => mesh.setMatrixAt(i, mx.multiplyMatrices(p.m, part.m)));
          mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere();
          mesh.castShadow = !low(); mesh.receiveShadow = true; mesh.userData.car = ci; mesh.name = 'prop:' + name;
          carGroups[ci].add(mesh); propMeshes.push(mesh);
        }
      }
    }
    /* ---------- the night outside ---------- */
    const LOOP = 420, FENCE = 2.8, TILE = 8, BALLAST_TILE = 2;
    let trees = [], poles = [], fence = null, treeBase = [], poleBase = [], groundMeshes = [], ballast = null, tunnel = null, junction = null, haltGroup = null, haltSign = null, signalPost = null;
    // A pine: a trunk and tiers of ragged boughs; a dead tree, its branches bare; a clump of scrub. Each one geometry
    // (vertex-coloured), drawn instanced many times over.
    function treeGeometry(kind) {
      const b = builder();
      if (kind === 0) {
        b.cyl('needles', 0, 3.5, 0, .2, 7, 'y', C3(.32, .24, .18), 7, .06);
        const tiers = low() ? 5 : 7;
        for (let k = 0; k < tiers; k++) {
          const t = k / (tiers - 1), r = 2.2 * (1 - t) + .3, h = 1.5 - t * .45, y = 1.7 + t * 6.0;
          const cone = new THREE.ConeGeometry(r, h * 1.15, low() ? 7 : 9, 1), p = cone.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
            if (rr > .01 && yy < h / 2 - .01) { const a = Math.atan2(z, x), j = 1 + .3 * Math.sin(a * 5 + k * 1.7) + .2 * Math.sin(a * 11 + k * 3.1); p.setXYZ(i, x * j, yy - (yy < 0 ? .3 * Math.max(0, j - .85) : 0), z * j); }
          }
          cone.computeVertexNormals();
          b.part('needles', cone, M(0, y, 0, 0, k * 1.3, 0), C3(.75 + t * .35, .9 + t * .25, .78 + t * .25));
        }
      } else if (kind === 1) {
        b.cyl('needles', 0, 3, 0, .24, 6, 'y', C3(.3, .26, .22), 7, .07);
        for (let k = 0; k < 8; k++) {
          const y = 1.8 + k * .5, a = k * 2.4, len = 2.4 - k * .2;
          b.part('needles', new THREE.CylinderGeometry(.025, .08, len, 5), M(0, y, 0, 0, a, 0).multiply(M(0, 0, 0, 0, 0, .8 + (k % 3) * .2)).multiply(M(0, len / 2, 0)), C3(.3, .26, .22));
        }
      } else {
        for (let k = 0; k < 4; k++) b.part('needles', new THREE.IcosahedronGeometry(rand(.5, .8), 0), M(rand(-.5, .5), .3, rand(-.5, .5), 0, rand(0, 3), 0, 1, rand(.5, .8), 1), C3(rand(.7, 1), rand(.85, 1.1), rand(.7, .9)));
      }
      const g = new THREE.Group(); b.finish(g); return g.children[0].geometry;
    }
    function buildOutside() {
      const m = materials();
      // the fields either side; the ballast bed with its sleepers (drawn into it); the rails on top
      for (const s of [-1, 1]) {
        const g = new THREE.Mesh(new THREE.PlaneGeometry(160, LOOP), m.ground); g.rotation.x = -Math.PI / 2; g.position.set(XC + s * 82.2, -1.15, 50); outside.add(g); groundMeshes.push(g);
      }
      const bg = new THREE.PlaneGeometry(5.2, LOOP, 4, 1); bg.rotateX(-Math.PI / 2);
      const bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const x = Math.abs(bp.getX(i)); bp.setY(i, x > 2.5 ? -.13 : x > 1.2 ? -.03 : 0); }
      bg.computeVertexNormals();
      ballast = new THREE.Mesh(bg, m.ballast); ballast.position.set(XC, -1.0, 50); outside.add(ballast);
      const rb = builder();
      for (const s of [-1, 1]) { const x = XC + s * .72; rb.box('rail', x - .07, x + .07, -1.0, -.98, -160, 260); rb.box('rail', x - .012, x + .012, -.98, -.92, -160, 260); rb.box('rail', x - .036, x + .036, -.93, -.88, -160, 260); }
      rb.finish(outside);
      // pines black against the sky, a few dead trees, scrub along the cutting
      const counts = low() ? [60, 10, 40] : [130, 22, 90];
      trees = [0, 1, 2].map(kind => { const t = new THREE.InstancedMesh(treeGeometry(kind), m.needles, counts[kind]); t.frustumCulled = false; outside.add(t); return t; });
      counts.forEach((n, kind) => {
        for (let i = 0; i < n; i++) {
          const s = i % 2 ? 1 : -1, d = kind === 2 ? rand(1.5, 14) : Math.random() < .25 ? rand(8, 14) : rand(14, 70);
          treeBase.push({ kind, i, x: XC + s * (2.6 + d), z: rand(0, LOOP), y: -1.15 - rand(0, .2), k: kind === 2 ? rand(.6, 1.4) : rand(.7, 1.6), r: rand(0, 6) });
        }
      });
      // telegraph poles along the west side, their wires sagging from one to the next
      const span = LOOP / 12, pb = builder();
      pb.cyl('bark', 0, 3.6, 0, .11, 7.4, 'y', C3(.9), 8, .085);
      const arms = [[6.85, 1.5], [6.25, 1.2]];
      for (const [y, w] of arms) { pb.box('bark', -w / 2, w / 2, y - .05, y + .05, -.06, .06, C3(.8)); for (let k = 0; k < 4; k++) pb.cyl('china', -w / 2 + .1 + k * (w - .2) / 3, y + .11, 0, .03, .12, 'y', C3(.6), 6, .02); }
      for (const [y, w] of low() ? arms.slice(0, 1) : arms) for (let k = 0; k < 4; k++) {
        const x = -w / 2 + .1 + k * (w - .2) / 3, pts = [];
        for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector3(x, y + .17 - Math.sin(t * Math.PI) * .6, t * span)); }
        pb.part('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low() ? 6 : 8, .014, 3), M(), C3(.5));
      }
      const pg = new THREE.Group(); pb.finish(pg);
      poles = pg.children.map(mesh => { const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, 12); im.frustumCulled = false; outside.add(im); return im; });
      for (let i = 0; i < 12; i++) poleBase.push({ x: XC - 4.6, z: i * span });
      // a lineside fence on the west: posts and three strands of wire
      const fb = builder();
      fb.box('bark', -.05, .05, 0, 1.25, -.05, .05, C3(.8));
      const fg = new THREE.Group(); fb.finish(fg);
      const nf = Math.ceil(260 / FENCE);
      fence = new THREE.InstancedMesh(fg.children[0].geometry, m.bark, nf); fence.frustumCulled = false;
      for (let i = 0; i < nf; i++) fence.setMatrixAt(i, M(XC - 3.5, -1.15, -110 + i * FENCE, 0, rand(-.05, .05), rand(-.04, .04)));
      fence.instanceMatrix.needsUpdate = true; outside.add(fence);
      const wb = builder(); for (const y of [-.55, -.25, .02]) wb.box('iron', XC - 3.51, XC - 3.49, y - .006, y + .006, -110, 150, C3(.45)); wb.finish(outside);
      // the tunnel: a long bore of sooted brick, the train inside it
      tunnel = new THREE.Group();
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, TRACK.TUNNEL_LENGTH, 18, 1, true, Math.PI / 2, Math.PI), m.brick);
      bore.rotation.x = Math.PI / 2; bore.position.y = -1.2; tunnel.add(bore);
      const portalB = builder(); portalB.part('stone', new THREE.TorusGeometry(5.5, .5, 6, 18, Math.PI), M(0, -1.2, TRACK.TUNNEL_LENGTH / 2), C3(.8));
      portalB.part('stone', new THREE.TorusGeometry(5.5, .5, 6, 18, Math.PI), M(0, -1.2, -TRACK.TUNNEL_LENGTH / 2), C3(.8));
      portalB.finish(tunnel); tunnel.position.x = XC; tunnel.visible = false; outside.add(tunnel);
      buildJunction(); buildHalt(); buildSiding(); buildSkyline();
      // the distant signal before the halt
      signalPost = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 5, 6), solo('iron')); post.position.y = 1.4; signalPost.add(post);
      const head = new THREE.Mesh(new THREE.BoxGeometry(.4, .7, .3), solo('iron')); head.position.y = 4; signalPost.add(head);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), m.signal); glow.position.set(0, 4.1, .16); signalPost.add(glow);
      signalPost.rotation.y = Math.PI; signalPost.position.x = XC - 2.8; signalPost.visible = false; outside.add(signalPost);
    }
    const outdoorLamp = () => [Math.random(), .05, 0];
    // A ghost station the train runs through: a lit platform, a sign, and the people waiting on it.
    function buildJunction() {
      const b = builder();
      junction = new THREE.Group();
      b.box('stone', 0, 6, -1.15, -.1, -40, 40, C3(.7)); b.box('stone', 0, .3, -.12, -.1, -40, 40, C3(1.3, 1.25, 1.1));
      for (let z = -36; z <= 36; z += 12) { b.part('iron', new THREE.CylinderGeometry(.06, .06, 3.2, 6), M(4.8, 1.5, z), C3(.5)); b.part('lamp', new THREE.SphereGeometry(.16, 8, 6), M(4.8, 3.1, z), outdoorLamp()); }
      for (let i = 0; i < 26; i++) { const z = rand(-34, 34), x = rand(1.2, 4.6); b.part('cloth', new THREE.CapsuleGeometry(.2, .8, 4, 8), M(x, .5, z), C3(.4, .4, .45)); b.part('skin', new THREE.SphereGeometry(.12, 8, 6), M(x, 1.15, z), C3(.85, .82, .78)); }
      b.finish(junction);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, .7), new THREE.MeshStandardMaterial({ map: signTex('HOLLOW JUNCTION', 'THIS TRAIN DOES NOT STOP'), roughness: .6, emissive: 0x332211 }));
      sign.position.set(5.5, 2.6, 0); sign.rotation.y = -Math.PI / 2; junction.add(sign);
      junction.position.x = X1 + .5; junction.visible = false; outside.add(junction);
    }
    // The halt where the train is stopped: a long platform, lamps, a small brick station building and the way out at its
    // north end, a ramp down to the line at the south.
    function buildHalt() {
      const b = builder();
      haltGroup = new THREE.Group();
      const L = PLATFORM.z1 - PLATFORM.z0;
      b.box('stone', 0, PLATFORM.x1 - X1 + 1, -1.15, 0, -CAB_DOOR.z + PLATFORM.z0, -CAB_DOOR.z + PLATFORM.z1, C3(.75, .74, .72), 2);
      b.box('stone', 0, .32, -.02, .004, -CAB_DOOR.z + PLATFORM.z0, -CAB_DOOR.z + PLATFORM.z1, C3(1.5, 1.42, 1.1));
      const zr = z => z - CAB_DOOR.z, xr = x => x - X1;
      b.box('brickWall', xr(59.4), xr(62), 0, 3.6, zr(4), zr(13), C3(.9, .8, .75));
      b.box('iron', xr(57.2), xr(62), 3.6, 3.7, zr(3.5), zr(13.5), C3(.6));
      for (const z of [6, 8.5, 11]) { b.part('window', new THREE.PlaneGeometry(.9, 1.1), M(xr(59.38), 1.6, zr(z), 0, -Math.PI / 2, 0)); b.box('wood', xr(59.36), xr(59.4), 1.0, 2.2, zr(z) - .5, zr(z) + .5, C3(.5)); }
      for (const x of [56.8, 60.2]) b.box('iron', xr(x) - .08, xr(x) + .08, 0, 2.8, zr(1.4), zr(1.6), C3(.6));
      b.box('iron', xr(56.8), xr(60.2), 2.7, 2.95, zr(1.4), zr(1.6), C3(.6));
      for (let z = 4; z < L; z += 9) { b.part('iron', new THREE.CylinderGeometry(.06, .07, 3.2, 6), M(xr(60.6), 1.6, zr(z)), C3(.5)); b.part('lamp', new THREE.SphereGeometry(.17, 8, 6), M(xr(60.6), 3.2, zr(z)), outdoorLamp()); }
      for (const z of [17, 30]) { b.box('wood', xr(59.8), xr(60.4), .4, .48, zr(z), zr(z + 1.8)); b.box('wood', xr(60.3), xr(60.4), .48, 1, zr(z), zr(z + 1.8)); }
      b.part('stone', new THREE.BoxGeometry(4.6, .2, 4), M(xr(58.3), -.55, zr(46.8), -.27, 0, 0), C3(.7));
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
      b.box('stone', 0, 5, -1.15, -.15, -30, 30, C3(.55, .52, .5), 2);
      for (let z = -27; z <= 27; z += 9) b.part('iron', new THREE.CylinderGeometry(.06, .07, 3, 6), M(4.2, 1.35, z, z % 18 ? .18 : 0, 0, 0), C3(.45, .4, .38));
      for (let i = 0; i < 6; i++) { const x = rand(.8, 3.6), z = rand(-26, 24); b.box('wood', x, x + .35, -.15, -.05, z, z + 2.4, C3(.5, .45, .4)); }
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
      const add = (g, mat, x, y, z) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); cathedral.add(o); return o; };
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
      for (let i = 0; i < count; i++) { const l = new THREE.PointLight(0xffc98a, 0, 8.5, 1.7); group.add(l); lights.push(l); }
      fireLight = new THREE.PointLight(0xff7a2a, 0, 7.5, 1.6); fireLight.position.set(XC, .9, BOILER + .55); front.add(fireLight);
      lanternLight = new THREE.PointLight(0xff5a20, 0, 7, 1.7); group.add(lanternLight);
      stationLight = new THREE.PointLight(0xffd090, 0, 16, 1.4); outside.add(stationLight);
    }
    let lampLevel = 0, emergency = 1;
    // The pooled lights: the lamps nearest the one looking each lend one of the few real lights, flickering with its glass.
    const LAMP_COLOR = Object.freeze({ ceil: 0xffc58a, bulb: 0xffcf98, table: 0xff9c60, oil: 0xffa45a, tail: 0xff2412, emergency: 0xff3a2a, stove: 0xff8a40 });
    const LAMP_POWER = Object.freeze({ ceil: 4.0, bulb: 2.8, table: 1.2 });
    function lightStep(dt, viewer) {
      const inTunnel = tunnelAt(track), vx = viewer ? viewer.x : XC, vz = viewer ? viewer.z : 50;
      lampLevel += ((power ? 1 : 0) - lampLevel) * Math.min(1, dt * (power ? 1.2 : 6));
      const flick = inTunnel ? (Math.sin(clock * 23) * Math.sin(clock * 7.3) > .35 ? .25 : 1) : 1, m = materials();
      if (U) { U.clock.value = clock; U.level.value = lampLevel * flick; U.emergency.value = 1 - lampLevel; U.moon.value = inTunnel ? 0 : 1; }
      else { m.lamp.emissiveIntensity = .05 + 2.2 * lampLevel * flick; m.shade.emissiveIntensity = .05 + 1.6 * lampLevel * flick; }
      m.emerg.emissiveIntensity = .15 + 1.8 * (1 - lampLevel) * (.75 + .25 * Math.sin(clock * 3));
      // the compartment the one looking stands in (-1: the corridor or elsewhere); a lamp behind a shut door counts as farther
      let here = -1;
      if (vx < 52.9) for (const c of COMPARTMENTS) if (vz > c.z0 && vz < c.z1 && (c.car < REAR_CAR || rearOn)) here = c.i;
      const pool = [];
      for (const l of lamps) {
        if (l.car >= REAR_CAR && !rearOn) continue;
        let d = Math.hypot(l.x - vx, l.z + (l.car >= REAR_CAR ? rearOff : 0) - vz); if (d > 14) continue;
        if (l.room !== here) d += (st.comps[l.room >= 0 ? l.room : here] || 0) < .5 ? 6 : 2;
        const f = lampFlick(l.phase || 0, l.fault || 0, clock) * (l.k ?? 1);
        let k = 0;
        if (LAMP_POWER[l.kind]) k = LAMP_POWER[l.kind] * lampLevel * flick * f;
        else if (l.kind === 'oil') k = 1.7 * f * (.92 + .08 * Math.sin(clock * 9 + l.flick));
        else if (l.kind === 'tail') k = .55 * f;
        else if (l.kind === 'emergency') k = .7 * (1 - lampLevel) * (.75 + .25 * Math.sin(clock * 3 + l.flick));
        else if (l.kind === 'stove') k = 1.6 * (.8 + .2 * Math.sin(clock * 9));
        if (k > .02) pool.push([l, d, k]);
      }
      pool.sort((a, b) => a[1] - b[1]);
      lights.forEach((L, i) => {
        const p = pool[i]; if (!p) { setL(L, 0); return; }
        L.position.set(p[0].x, p[0].y, p[0].z + (p[0].car >= REAR_CAR ? rearOff : 0));
        L.color.setHex(LAMP_COLOR[p[0].kind] || 0xffc98a);
        setL(L, p[2]);
      });
      setL(fireLight, 3.2 * (.8 + .2 * Math.sin(clock * 11) * Math.sin(clock * 4.1)));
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
      treeBase.forEach(t => {
        const z = zOf(t.z); let k = t.k;
        if (t.x > X1 && t.x < X1 + 16) for (let j = 0; j < spans.length; j += 2) if (z > spans[j] && z < spans[j + 1]) { k = 0; break; }
        v.set(t.x, t.y, z); q.setFromEuler(e.set(0, t.r, 0)); s.setScalar(k); trees[t.kind].setMatrixAt(t.i, m4.compose(v, q, s));
      });
      for (const t of trees) t.instanceMatrix.needsUpdate = true;
      poleBase.forEach((p, i) => { v.set(p.x, -1.15, zOf(p.z)); q.identity(); s.setScalar(1); m4.compose(v, q, s); for (const pm of poles) pm.setMatrixAt(i, m4); });
      for (const pm of poles) pm.instanceMatrix.needsUpdate = true;
      // the fields, the ballast and the fence run past by whole tiles of their patterns (so they never jump)
      const along = (period) => (track % period + period) % period;
      for (const g of groundMeshes) g.position.z = 50 + along(TILE);
      ballast.position.z = 50 + along(BALLAST_TILE); fence.position.z = along(FENCE);
      if (U) { U.track.value = along(68); U.blur.value = Math.min(1, Math.abs(speed) / 60 / .68 * 1.2); }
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
      doorStep(); cullCars(viewer);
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
    // The bogies under the coaches: one shape, instanced.
    function bogies(parent, cis) {
      const b = builder(); bogieShape(b);
      const list = []; for (const ci of cis) for (const z of [CARS[ci].z0 + 2.5, CARS[ci].z1 - 2.5]) list.push(M(0, 0, z));
      b.instanced(parent, list, false);
    }
    function architecture() {
      if (built) return; built = true;
      extFront = builder(); extRear = builder();
      for (let ci = 2; ci < CARS.length; ci++) buildCar(ci);
      extFront.finish(front); extRear.finish(rear);
      bogies(front, [2, 3]); bogies(rear, [4, 5, 6]);
      buildTender(); buildEngine(); buildFittings(); buildOutside(); makeLights();
      loadProps();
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
      const keep = [keyMesh, ...gangDoors, ...gunCases];
      for (const o of keep) if (o && o.parent) o.parent.remove(o);
      for (const o of rear.children.slice()) { rear.remove(o); o.traverse(c => { if (c.geometry && !c.name.startsWith('prop:')) c.geometry.dispose(); }); }
      for (let i = lamps.length - 1; i >= 0; i--) if (lamps[i].car >= REAR_CAR) lamps.splice(i, 1);
      for (let i = props.length - 1; i >= 0; i--) if (props[i].ci >= REAR_CAR) props.splice(i, 1);
      extRear = builder();
      for (let ci = REAR_CAR; ci < CARS.length; ci++) buildCar(ci);
      extRear.finish(rear); bogies(rear, [4, 5, 6]);
      gangways(true);
      DOORS.forEach((d, i) => { if (gangDoors[i]) carGroups[d.i + 1].add(gangDoors[i]); });
      rear.add(keyMesh); gunCases.forEach((g, i) => carGroups[GUNS[i].car].add(g));
      placeProps(REAR_CAR);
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
    canKey, canBreaker, canLever, canBrake, canComp, onPlatform, create, PROPS
  });
});
