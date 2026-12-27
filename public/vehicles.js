/* The pickup and the helicopters for The Eclipse.
   One car kind on purpose: the pickup's open bed seats two riders in the open air, where they see (and shoot) all
   round. The pure part: the kinds (KINDS, in ORDER), where they stand when the
   level is built (PARKED), the heavy-gun armoury beside them (ARMORY), one car step (stepCar) and one helicopter step
   (stepHeli). Both take the level's `resolve(p, r)` (pushes a circle out of graves, trees, fences and buildings) and
   `blocks(x, y, z)`, and report how hard they hit something this step.
   The effect: each vehicle is built at once from simple shapes, then dressed in its real model (models/vehicles/<kind>.glb,
   credits in models/eclipse/CREDITS.html) when that has loaded; the shapes stay as the stand-in if it never does. Either
   way it is kept in step with its state: wheels turn and steer, rotors spin, the driven car's lamps light the road, a
   wreck smokes. Each model file carries its moving parts as named nodes on their pivots
   (wheel_FL, wheel_FR, wheel_RL, wheel_RR; rotor*, tail), front toward -Z, ground at y = 0, at the kind's length.
   HollowVehicles.create({ THREE, scene, quality }) returns
     spawn(list) list() get(id) nearest(p, range) drive(id, input, dt, world) apply(id, pose) pose(id) seat(id, i)
     (seat 0 drives; the rest carry teammates: pickSeat and nextSeat choose one, given the seats others hold)
     damage(id, amount) touches(id, x, z, r) clear() snapshot() dispose(),
     deliver(spec) (one more, out of the sky: update's land(v) is told when it is down), stock() (one of each kind ready
     for it, out of sight) and spares().
   A vehicle's state: { id, kind, x, y, z, yaw, speed, vx, vy, vz, steer, rotor, hp, fuel, wreck, driver, pitch, roll }.
   yaw: the direction it faces, the camera's convention: forward is (-sin yaw, -cos yaw). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowVehicles = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  // Each model under its own content stamp (prepaint.js), else this script's.
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const finite = (v, d) => Number.isFinite(v) ? v : d;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const approach = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

  // type 'car' | 'heli'. top: top speed m/s (reverse: a third of it). accel, brake: m/s². turn: rad/s at speed.
  // hp: how much it takes before it is a wreck. fuel: seconds at full throttle (a car burns only while it pulls,
  // a helicopter while its rotor turns). length, width, height: m. seats: [x right, y up, z back] in its own frame,
  // the first is the driver's. eyes (optional): eye height over each seat. climb (helicopters): m/s up or down. gun: the pilot's
  // gun (the scout's door gun, the gunship's nose gun), fired where the pilot looks; mount: its muzzle in the own frame.
  // rockets: the gunship's pods (count, seconds between two, pods in the own frame). fuel: seconds of full throttle.
  const KINDS = Object.freeze({
    pickup: Object.freeze({ type: 'car', name: 'Pickup truck', top: 24, accel: 8, brake: 15, turn: 1.7, hp: 280, fuel: 400, length: 5.3, width: 2, height: 1.85,
      color: 0x6a2c20, trim: 0x3a3a38, seats: Object.freeze([[-.42, .78, -.6], [.42, .78, -.6], [-.5, .9, 1.5], [.5, .9, 1.5]]),
      // Riders in the open bed kneel up at the roll bar: their eyes clear the cab roof, so they see (and shoot) all round.
      eyes: Object.freeze([.62, .74, 1.32, 1.32]) }),
    scout: Object.freeze({ type: 'heli', name: 'Scout helicopter', top: 34, accel: 7, turn: 1.6, hp: 230, fuel: 200, climb: 7.5, length: 8.6, width: 2, height: 2.8,
      rotor: 4.6, color: 0x2a3236, trim: 0x9a9080, seats: Object.freeze([[-.35, .75, -1.1], [.35, .75, -1.1], [-.4, .75, .1], [.4, .75, .1]]),
      gun: Object.freeze({ damage: 1.8, interval: .1, heat: .04, cool: .34, spread: .022, range: 140, mount: Object.freeze([1.12, .95, -.7]), sound: 'rifle' }) }),
    gunship: Object.freeze({ type: 'heli', name: 'Gunship', top: 30, accel: 6, turn: 1.4, hp: 380, fuel: 200, climb: 6.2, length: 10.4, width: 2.2, height: 3,
      rotor: 5.4, color: 0x2e3324, trim: 0x55594a, seats: Object.freeze([[0, .95, -1.9], [0, 1.25, -.55], [-.45, .85, .7], [.45, .85, .7]]),
      gun: Object.freeze({ damage: 2.6, interval: .075, heat: .035, cool: .32, spread: .018, range: 160, mount: Object.freeze([0, .55, -4.1]), sound: 'minigun' }),
      rockets: Object.freeze({ count: 8, interval: .55, pods: Object.freeze([Object.freeze([-1.6, 1, -.9]), Object.freeze([1.6, 1, -.9])]) }) })
  });
  const ORDER = Object.freeze(['pickup', 'scout', 'gunship']);
  // In the ruts of the yard ahead of the start (0, 128), either side of the avenue, their noses to the north, where the
  // road runs past the altar to the gate; the helicopters on their two rings of lanterns, east of the camp. The plain
  // keeps all of it open (public/plain/landmarks.js: yard_north, yard_mid, yard_air).
  const PARKED = Object.freeze([
    Object.freeze({ id: 1, kind: 'pickup', x: -8.5, z: 106, yaw: 0 }),
    Object.freeze({ id: 2, kind: 'pickup', x: -14, z: 103, yaw: 0 }),
    Object.freeze({ id: 3, kind: 'pickup', x: 10.5, z: 106, yaw: 0 }),
    Object.freeze({ id: 4, kind: 'pickup', x: 16, z: 103, yaw: 0 }),
    Object.freeze({ id: 7, kind: 'scout', x: 28.5, z: 150, yaw: 0 }),
    Object.freeze({ id: 8, kind: 'gunship', x: 53.5, z: 150, yaw: 0 })
  ]);
  // The heavy guns stand on their cases along both sides of the avenue, on the way from the start to the altar.
  const ARMORY = Object.freeze([
    Object.freeze({ gun: 'auto', x: -4.4, z: 114 }), Object.freeze({ gun: 'minigun', x: 4.4, z: 114 }),
    Object.freeze({ gun: 'barrett', x: -4.4, z: 108.5 }), Object.freeze({ gun: 'launcher', x: 4.4, z: 108.5 }),
    Object.freeze({ gun: 'rpg', x: -4.4, z: 103 }), Object.freeze({ gun: 'flamer', x: 4.4, z: 103 })
  ]);
  // Grenade crates: which kinds, and where.
  const CRATES = Object.freeze([
    Object.freeze({ x: 3.6, z: 121, kinds: Object.freeze(['frag', 'fire', 'smoke']) }),
    Object.freeze({ x: -3.6, z: 121, kinds: Object.freeze(['flash', 'sticky', 'holy']) })
  ]);
  // The fuel pump between the two helicopters: anything stopped beside it fills up (and the gunship's pods are
  // reloaded). reach: m from the pump to the vehicle's middle; rate: share of a full tank a second.
  const PUMPS = Object.freeze([Object.freeze({ x: 41, z: 150, yaw: 0 })]);
  // Pumps the level itself has along its roads (fuelStops).
  let stops = [];
  function fuelStops(list) { stops = (list || []).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.z)); }
  const PUMP = Object.freeze({ reach: 6.5, rate: .16, low: .25, critical: .08 });
  const ENTER = 3.4;   // how close a survivor must stand to get in (from the vehicle's middle, plus half its length)
  const MAX_ALT = 75;
  const SIGHT = 380;   // m from the eye at which one is no longer drawn (update's eye)
  const GLASS = /glass|vitre|cabine/i;   // see-through: drawn from afar too
  // A delivered one falls for DROP seconds, faster and faster (FALL: metres at a second), and rocks on its wheels as it lands.
  const DROP = .85, FALL = 30, SHAKE = .6;
  const FAR = Object.freeze({ low: 28, medium: 40, high: 48 });   // m from which one standing still is one small shape, one draw instead of a dozen

  function make(spec) {
    const K = KINDS[spec.kind];
    if (!K) return null;
    return { id: spec.id, kind: spec.kind, x: finite(spec.x, 0), y: finite(spec.y, 0), z: finite(spec.z, 0), yaw: finite(spec.yaw, 0),
      speed: 0, vx: 0, vy: 0, vz: 0, steer: 0, rotor: 0, hp: K.hp, fuel: K.fuel, wreck: false, driver: null, pitch: 0, roll: 0,
      wheel: 0, rotorAngle: 0, airborne: false, heat: 0, rockets: K.rockets ? K.rockets.count : 0, fall: 0, landed: 0 };
  }

  // Two circles along the body: the front and the back, each the body's width across.
  function circles(v, K) {
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), r = K.width / 2, off = Math.max(0, K.length / 2 - r);
    return [{ x: v.x + fx * off, z: v.z + fz * off, r }, { x: v.x - fx * off, z: v.z - fz * off, r }];
  }
  // Push the body out of whatever it overlaps. Returns how far it had to move.
  function settle(v, K, resolve) {
    if (typeof resolve !== 'function') return 0;
    let mx = 0, mz = 0;
    for (const c of circles(v, K)) {
      const p = { x: c.x, z: c.z }; resolve(p, c.r);
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) > Math.abs(mx)) mx = dx;
      if (Math.abs(dz) > Math.abs(mz)) mz = dz;
    }
    v.x += mx; v.z += mz;
    return Math.hypot(mx, mz);
  }

  // One car step. input: { throttle -1..1 (back..forward), steer -1..1 (left..right), brake (handbrake) }.
  // Returns the speed lost against something solid (m/s; 0 for a clean step).
  function stepCar(v, input, dt, resolve) {
    const K = KINDS[v.kind], h = clamp(finite(dt, 0), 0, .1);
    if (!K || K.type !== 'car' || h <= 0) return 0;
    const inp = input || {};
    let throttle = v.wreck || v.fuel <= 0 ? 0 : clamp(finite(inp.throttle, 0), -1, 1);
    const steer = v.wreck ? 0 : clamp(finite(inp.steer, 0), -1, 1);
    if (throttle > 0 && v.speed < -.5) { v.speed = Math.min(0, v.speed + K.brake * throttle * h); throttle = 0; }
    else if (throttle < 0 && v.speed > .5) { v.speed = Math.max(0, v.speed + K.brake * throttle * h); throttle = 0; }
    v.speed += K.accel * throttle * h * (throttle < 0 ? .6 : 1) * (1 - .45 * Math.abs(v.speed) / K.top);
    if (throttle) v.fuel = Math.max(0, v.fuel - Math.abs(throttle) * h);
    // Rolling and air drag, harder when coasting; the handbrake bites.
    v.speed -= v.speed * (.12 + (throttle ? 0 : .5) + (inp.brake ? 2.2 : 0)) * h;
    if (Math.abs(v.speed) < .05 && !throttle) v.speed = 0;
    v.speed = clamp(v.speed, -K.top / 3, K.top);
    v.steer = approach(v.steer, steer, 5, h);
    // Steering bites with speed and less at the top end; backing up turns the other way, as a car does.
    const grip = clamp(Math.abs(v.speed) / 5, 0, 1) * (1 - .4 * Math.min(1, Math.abs(v.speed) / K.top));
    const yawRate = -v.steer * K.turn * grip * Math.sign(v.speed);
    v.yaw += yawRate * h;
    const before = v.speed;
    v.x += -Math.sin(v.yaw) * v.speed * h; v.z += -Math.cos(v.yaw) * v.speed * h;
    const moved = settle(v, K, resolve);
    if (moved > .015) v.speed *= Math.max(.2, 1 - moved / Math.max(.05, Math.abs(v.speed) * h + .02) * .8);
    v.wheel += v.speed * h / .36;
    v.pitch = approach(v.pitch, clamp(-throttle * .025 + (inp.brake ? .03 : 0), -.05, .05), 6, h);
    v.roll = approach(v.roll, clamp(yawRate * v.speed * .006, -.07, .07), 6, h);
    v.y = 0; v.vx = -Math.sin(v.yaw) * v.speed; v.vz = -Math.cos(v.yaw) * v.speed; v.vy = 0;
    return Math.max(0, Math.abs(before) - Math.abs(v.speed));
  }

  // One helicopter step. input: { forward -1..1, strafe -1..1, lift -1..1 (down..up), yaw (where the pilot looks) }.
  // The rotor spools up while someone is at the controls and there is fuel; it lifts only once it is up to speed.
  // Out of fuel, it comes down under a slowing rotor. Returns the speed lost against something (m/s).
  function stepHeli(v, input, dt, resolve, blocks) {
    const K = KINDS[v.kind], h = clamp(finite(dt, 0), 0, .1);
    if (!K || K.type !== 'heli' || h <= 0) return 0;
    const inp = input || {}, flying = !!inp.pilot && !v.wreck && v.fuel > 0;
    v.rotor = flying ? Math.min(1, v.rotor + h / 2.6) : Math.max(0, v.rotor - h / (v.y > .2 ? 7 : 4));
    if (v.rotor > .05) v.fuel = Math.max(0, v.fuel - h * (flying ? 1 : 0));
    const power = v.rotor >= .85 && !v.wreck && v.fuel > 0;
    const fwd = power ? clamp(finite(inp.forward, 0), -1, 1) : 0, str = power ? clamp(finite(inp.strafe, 0), -1, 1) : 0;
    // Nearly dry, the engine coughs: it can hold height but no longer climb hard.
    const dry = v.fuel < K.fuel * PUMP.critical ? .3 : 1;
    const lift = power ? Math.min(dry, clamp(finite(inp.lift, 0), -1, 1)) : -1;
    // Turn toward where the pilot looks, at the helicopter's own rate.
    if (power && Number.isFinite(inp.yaw) && v.y > .3) {
      let d = inp.yaw - v.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      v.yaw += clamp(d, -K.turn * h, K.turn * h);
    }
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
    const airborne = v.y > .25;
    const tvx = airborne ? (fx * fwd * K.top + rx * str * K.top * .55) : 0, tvz = airborne ? (fz * fwd * K.top + rz * str * K.top * .55) : 0;
    const k = airborne ? K.accel / K.top : 6;
    v.vx = approach(v.vx, tvx, k, h); v.vz = approach(v.vz, tvz, k, h);
    // Climb or sink; with no power it sinks, slowed by the turning rotor (autorotation).
    const tvy = power ? lift * K.climb : -(2 + 5 * (1 - v.rotor));
    v.vy = approach(v.vy, tvy, power ? 2.2 : 1.2, h);
    const before = Math.hypot(v.vx, v.vy, v.vz);
    const nx = v.x + v.vx * h, ny = v.y + v.vy * h, nz = v.z + v.vz * h;
    // Buildings, trees and statues stop it; the graves only once it is down among them.
    let hit = false;
    if (typeof blocks === 'function') {
      const r = K.width * .6, l = K.length * .4;
      for (const [ox, oz] of [[0, 0], [fx * l, fz * l], [-fx * l, -fz * l], [rx * r, rz * r], [-rx * r, -rz * r]])
        if (blocks(nx + ox, ny + .6, nz + oz)) { hit = true; break; }
    }
    if (hit) { v.vx *= -.25; v.vz *= -.25; v.vy = Math.min(v.vy, 0) * .5; }
    else { v.x = nx; v.z = nz; }
    v.y = hit ? v.y : ny;
    if (v.y <= 0) { v.y = 0; v.vy = Math.max(0, v.vy); }
    if (v.y > MAX_ALT) { v.y = MAX_ALT; v.vy = Math.min(0, v.vy); }
    if (v.y < .6) settle(v, K, resolve);
    v.airborne = v.y > .25;
    if (!v.airborne) { v.vx *= Math.exp(-6 * h); v.vz *= Math.exp(-6 * h); }
    v.rotorAngle += v.rotor * 42 * h;
    const lf = v.vx * fx + v.vz * fz, ls = v.vx * rx + v.vz * rz;
    v.pitch = approach(v.pitch, airborne ? clamp(-lf / K.top * .28, -.3, .3) : 0, 3, h);
    v.roll = approach(v.roll, airborne ? clamp(-ls / K.top * .32, -.3, .3) : 0, 3, h);
    v.speed = Math.hypot(v.vx, v.vz);
    return hit ? before : 0;
  }

  // Where a survivor in seat `i` sits, in the world: { x, y, z } (the base of the seat; the eye is above it).
  function seatAt(v, i) {
    const K = KINDS[v.kind], s = K && K.seats[Math.max(0, Math.min(K.seats.length - 1, i | 0))];
    if (!s) return { x: v.x, y: v.y, z: v.z };
    const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
    // own frame: x right, z back. right = (cos yaw, -sin yaw), back = (sin yaw, cos yaw).
    return { x: v.x + s[0] * c + s[2] * sn, y: v.y + s[1], z: v.z - s[0] * sn + s[2] * c };
  }
  // Seats: 0 is the driver's (or pilot's), the rest ride along. `taken` lists the seats someone else holds (an array,
  // a Set, or anything with includes/has). pickSeat: the wheel if it is free, else the first free seat; -1 when full.
  // nextSeat: the next free seat after `from`, going round (`from` itself when every other seat is taken).
  const holds = (taken, i) => !!taken && (typeof taken.has === 'function' ? taken.has(i) : typeof taken.includes === 'function' && taken.includes(i));
  function seatCount(kind) { const K = KINDS[kind]; return K ? K.seats.length : 0; }
  function pickSeat(kind, taken) {
    const n = seatCount(kind);
    for (let i = 0; i < n; i++) if (!holds(taken, i)) return i;
    return -1;
  }
  function nextSeat(kind, taken, from) {
    const n = seatCount(kind), f = (from | 0);
    for (let k = 1; k < n; k++) { const i = (f + k) % n; if (!holds(taken, i)) return i; }
    return n ? f : -1;
  }
  // Does a moving vehicle run into (or over) a body of radius r at (x, z)? 0: no. Otherwise which side of its middle
  // the body is on, 1 right or -1 left. A car hits with its whole footprint, save what it is already pulling away from.
  function touches(v, x, z, r) {
    const K = KINDS[v && v.kind]; if (!K) return 0;
    const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
    const right = dx * c - dz * sn, ahead = -(dx * sn + dz * c) * Math.sign(v.speed || 1), side = right < 0 ? -1 : 1;
    if (K.type === 'heli') return Math.hypot(dx, dz) <= K.width + r ? side : 0;
    return Math.abs(right) <= K.width / 2 + r * .7 && ahead <= K.length / 2 + r * .7 && ahead >= -K.length * .3 ? side : 0;
  }
  // What a knock at `speed` (m/s) does. foe: { hp (at full health), r, boss }. Returns null when it is too slow to hurt,
  // else { kills, damage (to the body), hull (to the vehicle), speed (what is left of the vehicle's) }. The dead go under
  // the wheels; a boss, or one as big, takes a heavy blow, stays up and throws the car back.
  const RAM = Object.freeze({ slow: 3, tough: 20, kill: 30, blow: .8, dent: 2.5, bounce: -.25 });
  function ram(speed, foe) {
    const s = Math.abs(finite(speed, 0)), f = foe || {};
    if (s < RAM.slow) return null;
    if (f.boss || f.hp >= RAM.tough) return { kills: false, damage: s * RAM.blow, hull: s * RAM.dent, speed: speed * RAM.bounce };
    const heavy = f.hp >= 6;
    return { kills: true, damage: RAM.kill, hull: heavy ? 3.5 : 1.5, speed: speed * (heavy ? .92 : .97) };
  }

  // A point in the vehicle's own frame ([x right, y up, z back]) in the world: { x, y, z }.
  function pointAt(v, m) {
    const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
    return { x: v.x + m[0] * c + m[2] * sn, y: v.y + m[1], z: v.z - m[0] * sn + m[2] * c };
  }
  // The pump a vehicle is stopped beside (on the ground, barely moving), or null.
  function pumpFor(v) {
    if (!v || v.wreck || v.y > .6 || Math.abs(finite(v.speed, 0)) > 1.5) return null;
    for (const p of PUMPS) if (Math.hypot(p.x - v.x, p.z - v.z) <= PUMP.reach) return p;
    for (const p of stops) if (Math.hypot(p.x - v.x, p.z - v.z) <= PUMP.reach) return p;
    return null;
  }
  // One step of filling up at a pump: fuel, then the gunship's rockets. Returns true while something went in.
  function refuel(v, dt) {
    const K = KINDS[v && v.kind], h = clamp(finite(dt, 0), 0, .5);
    if (!K || !pumpFor(v) || h <= 0) return false;
    let added = false;
    if (v.fuel < K.fuel) { v.fuel = Math.min(K.fuel, v.fuel + K.fuel * PUMP.rate * h); added = true; }
    if (K.rockets && v.rockets < K.rockets.count) { v.reload = finite(v.reload, 0) + h; if (v.reload >= .5) { v.reload = 0; v.rockets++; } added = true; }
    return added;
  }

  /* ---------- the effect ---------- */
  function create(options) {
    const o = options || {}, THREE = o.THREE, scene = o.scene;
    if (!THREE || !scene) throw new Error('HollowVehicles.create needs THREE and a scene');
    let quality = o.quality || 'high', disposed = false, time = 0;
    const owned = [], own = x => { if (x) owned.push(x); return x; };
    const root = new THREE.Group(); root.name = 'vehicles'; scene.add(root);
    const vehicles = new Map();
    const mats = {};
    const mat = (key, make) => mats[key] || (mats[key] = own(make()));
    const std = (color, rough = .6, metal = .3, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra || {}));
    const glass = () => mat('glass', () => std(0x0c1014, .15, .6, { transparent: true, opacity: .78 }));
    const tyre = () => mat('tyre', () => std(0x111111, .95, 0));
    const rim = () => mat('rim', () => std(0x77736a, .4, .8));
    const lampOff = () => mat('lampOff', () => std(0x9a958a, .3, .2, { emissive: 0xfff0d0, emissiveIntensity: 0 }));
    const lampOn = () => mat('lampOn', () => std(0xfffbe8, .3, .2, { emissive: 0xfff0d0, emissiveIntensity: 3 }));
    const tail = () => mat('tail', () => std(0x5a0c0a, .4, .2, { emissive: 0xff2010, emissiveIntensity: .6 }));
    const dark = () => mat('dark', () => std(0x1a1a1a, .8, .3));
    const burnt = () => mat('burnt', () => std(0x161412, 1, .1));
    const boxGeo = own(new THREE.BoxGeometry(1, 1, 1)), wheelGeo = own(new THREE.CylinderGeometry(.36, .36, .28, 14).rotateZ(Math.PI / 2));
    const hubGeo = own(new THREE.CylinderGeometry(.2, .2, .3, 8).rotateZ(Math.PI / 2)), cylGeo = own(new THREE.CylinderGeometry(.5, .5, 1, 12));
    const sphereGeo = own(new THREE.SphereGeometry(.5, 16, 12)), coneGeo = own(new THREE.ConeGeometry(.5, 1, 12));
    const smokeTex = (() => {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); if (!x) return null;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return own(t);
    })();
    const box = (parent, material, w, h, d, x, y, z, rx = 0) => {
      const m = new THREE.Mesh(boxGeo, material); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.x = rx;
      m.castShadow = quality !== 'low'; m.receiveShadow = true; parent.add(m); return m;
    };
    // One shared headlight for whichever car is driven.
    const headlight = new THREE.SpotLight(0xfff2d8, 0, 48, .5, .45, 1.2); headlight.castShadow = false; root.add(headlight); root.add(headlight.target);

    function buildCar(v, K) {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
      const paint = mat('paint' + v.kind, () => std(K.color, .45, .45)), trim = mat('trim' + v.kind, () => std(K.trim, .55, .5));
      const L = K.length, W = K.width, H = K.height, clear = .32;
      // Chassis and lower body, cabin, glass, bumpers.
      box(body, paint, W, .62, L, 0, clear + .31, 0);
      box(body, trim, W + .04, .16, .22, 0, clear + .2, -L / 2 + .06);
      box(body, trim, W + .04, .16, .22, 0, clear + .2, L / 2 - .06);
      const lampL = box(body, lampOff(), .32, .14, .05, -W / 2 + .3, clear + .5, -L / 2 - .01), lampR = box(body, lampOff(), .32, .14, .05, W / 2 - .3, clear + .5, -L / 2 - .01);
      box(body, tail(), .3, .12, .05, -W / 2 + .26, clear + .5, L / 2 + .01); box(body, tail(), .3, .12, .05, W / 2 - .26, clear + .5, L / 2 + .01);
      const cabinH = H - clear - .62;
      {   // the pickup: cab, glass, and the open bed behind it
        box(body, paint, W - .08, cabinH, L * .34, 0, clear + .62 + cabinH / 2, -L * .08);
        box(body, glass(), W - .04, cabinH * .55, .08, 0, clear + .62 + cabinH * .55, -L * .25);
        box(body, glass(), W - .02, cabinH * .5, L * .26, 0, clear + .62 + cabinH * .55, -L * .08);
        // The bed: sides and a tailgate.
        box(body, paint, .08, .5, L * .44, -W / 2 + .04, clear + .87, L * .27); box(body, paint, .08, .5, L * .44, W / 2 - .04, clear + .87, L * .27);
        box(body, paint, W, .5, .08, 0, clear + .87, L / 2 - .04);
        box(body, trim, 1.2, .06, .06, 0, clear + .62 + cabinH + .05, -L * .08);
      }
      // Wheels: front pair steer.
      v.wheels = [];
      const wz = L / 2 - .78;
      for (const [sx, sz, front] of [[-1, -wz, true], [1, -wz, true], [-1, wz, false], [1, wz, false]]) {
        const pivot = new THREE.Group(); pivot.position.set(sx * (W / 2 - .12), .36, sz); body.add(pivot);
        const spin = new THREE.Group(); pivot.add(spin);
        const t = new THREE.Mesh(wheelGeo, tyre()); t.castShadow = quality !== 'low'; spin.add(t);
        spin.add(new THREE.Mesh(hubGeo, rim()));
        v.wheels.push({ pivot, spin, front });
      }
      v.lamps = [lampL, lampR];
      v.body = body;
      return g;
    }

    function buildHeli(v, K) {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
      const paint = mat('paint' + v.kind, () => std(K.color, .55, .4)), trim = mat('trim' + v.kind, () => std(K.trim, .6, .5));
      const gun = v.kind === 'gunship';
      // The cabin: a stretched sphere with a glass nose.
      const cabin = new THREE.Mesh(sphereGeo, paint); cabin.scale.set(K.width, 2.1, gun ? 5 : 4); cabin.position.set(0, 1.35, gun ? -.9 : -.4); cabin.castShadow = quality !== 'low'; body.add(cabin);
      const nose = new THREE.Mesh(sphereGeo, glass()); nose.scale.set(K.width * .86, 1.5, gun ? 2 : 2.2); nose.position.set(0, gun ? 1.45 : 1.5, gun ? -2.6 : -1.8); body.add(nose);
      if (gun) { const canopy = new THREE.Mesh(sphereGeo, glass()); canopy.scale.set(1.1, 1, 1.8); canopy.position.set(0, 2.15, -1.2); body.add(canopy); }
      // The tail boom, fin and tail rotor.
      const tl = K.length * .5;
      const boom = new THREE.Mesh(cylGeo, paint); boom.rotation.x = Math.PI / 2; boom.scale.set(.32, tl, .32); boom.position.set(0, 1.55, tl / 2 + 1.1); body.add(boom);
      box(body, paint, .1, 1.3, .9, 0, 2.1, tl + 1.1);
      box(body, paint, 1.6, .08, .55, 0, 1.6, tl + .5);
      const tailRotor = new THREE.Group(); tailRotor.position.set(.14, 2.15, tl + 1.2); body.add(tailRotor);
      box(tailRotor, dark(), .04, 1.4, .12, 0, 0, 0); box(tailRotor, dark(), .04, .12, 1.4, 0, 0, 0);
      // Skids.
      for (const sx of [-1, 1]) {
        const skid = new THREE.Mesh(cylGeo, trim); skid.rotation.x = Math.PI / 2; skid.scale.set(.09, K.length * .45, .09); skid.position.set(sx * (K.width * .55), .06, -.2); body.add(skid);
        box(body, trim, .07, .6, .07, sx * K.width * .5, .35, -1.3); box(body, trim, .07, .6, .07, sx * K.width * .5, .35, .8);
      }
      // The mast and the main rotor.
      const mast = new THREE.Mesh(cylGeo, dark()); mast.scale.set(.14, .6, .14); mast.position.set(0, 2.75, -.3); body.add(mast);
      const rotor = new THREE.Group(); rotor.position.set(0, 3.08, -.3); body.add(rotor);
      const blades = gun ? 4 : 3, bladeMat = mat('blade', () => std(0x1a1c1c, .7, .3));
      for (let i = 0; i < blades; i++) { const b = new THREE.Mesh(boxGeo, bladeMat); b.scale.set(.32, .04, K.rotor); b.position.z = K.rotor / 2; const arm = new THREE.Group(); arm.rotation.y = i / blades * Math.PI * 2; arm.add(b); rotor.add(arm); }
      // The blur disc that shows when the rotor is up to speed.
      const disc = new THREE.Mesh(own(new THREE.CircleGeometry(K.rotor, 32).rotateX(-Math.PI / 2)), mat('disc', () => new THREE.MeshBasicMaterial({ color: 0x202224, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })));
      rotor.add(disc);
      if (gun) {
        // Stub wings with rocket pods, and the nose gun.
        box(body, paint, 3.6, .12, .8, 0, 1.2, .2);
        for (const sx of [-1, 1]) { const pod = new THREE.Mesh(cylGeo, trim); pod.rotation.x = Math.PI / 2; pod.scale.set(.32, 1.3, .32); pod.position.set(sx * 1.6, 1.0, .1); body.add(pod);
          const tip = new THREE.Mesh(coneGeo, dark()); tip.rotation.x = -Math.PI / 2; tip.scale.set(.3, .3, .3); tip.position.set(sx * 1.6, 1.0, -.65); body.add(tip); }
        const turret = new THREE.Group(); turret.position.set(0, .55, -3.3); body.add(turret);
        const ball = new THREE.Mesh(sphereGeo, dark()); ball.scale.setScalar(.55); turret.add(ball);
        const barrel = new THREE.Mesh(cylGeo, dark()); barrel.rotation.x = Math.PI / 2; barrel.scale.set(.08, 1.3, .08); barrel.position.z = -.7; turret.add(barrel);
        v.turret = turret;
      }
      else if (K.gun && K.gun.mount) {
        // The scout's door gun on its arm, out of the right-hand door.
        const m = K.gun.mount; box(body, dark(), .5, .08, .08, m[0] - .3, m[1] - .1, m[2] + .5);
        const barrel = new THREE.Mesh(cylGeo, dark()); barrel.rotation.x = Math.PI / 2; barrel.scale.set(.07, 1.1, .07); barrel.position.set(m[0], m[1], m[2] + .2); body.add(barrel);
        const breech = box(body, dark(), .16, .2, .42, m[0], m[1], m[2] + .75); breech.castShadow = false;
      }
      // Landing light under the nose.
      v.lamps = [box(body, lampOff(), .25, .08, .25, 0, .6, gun ? -2.8 : -2)];
      v.rotor3d = rotor; v.tail3d = tailRotor; v.disc = disc; v.body = body;
      return g;
    }

    /* ---------- the real models ---------- */
    const models = new Map(), smalls = new Map(), wantModels = o.models !== false && typeof document !== 'undefined' && typeof URL === 'function';
    let modelsLoading = null;
    // Starts (once) the download of every kind's model; resolves when all have arrived or failed. Each vehicle is
    // dressed the moment its kind's model is in.
    function load() {
      if (!wantModels || disposed) return Promise.resolve(false);
      if (modelsLoading) return modelsLoading;
      modelsLoading = (async () => {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
        const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
        const base = new URL('models/vehicles/', SCRIPT || location.href);
        await Promise.all(Object.keys(KINDS).map(async kind => {
          try {
            const gltf = await loader.loadAsync(stamped(new URL(kind + '.glb', base).href));
            if (disposed) return;
            gltf.scene.updateMatrixWorld(true);
            const small = gltf.scene.getObjectByName('far'); if (small) { small.removeFromParent(); small.traverse(m => { if (m.isMesh) { m.material = afar(m.material); m.receiveShadow = true; } }); smalls.set(kind, small); }
            gltf.scene.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = true; if (m.material && m.material.map) m.material.map.anisotropy = 4; age(m); } });
            models.set(kind, gltf.scene);
            for (const v of vehicles.values()) if (v.kind === kind) dress(v);
            if (spares.has(kind)) dress(spares.get(kind));
          } catch (error) { console.warn('[The Hollow] vehicle model unavailable, keeping the stand-in:', kind, error); }
        }));
        return models.size > 0;
      })().catch(error => { console.warn('[The Hollow] vehicle models unavailable:', error); return false; });
      return modelsLoading;
    }
    // These have stood out on the plain: no showroom gloss and no bare chrome (with nothing to mirror, both are black holes in
    // the picture). The pickup's paint is an old green gone chalky, rusting through, mud to the sills, ash on whatever looks up.
    const glow = new THREE.Color(0, 0, 0), lit = [], T = o.TSL || (typeof window !== 'undefined' && window.TSL) || null, fill = T && T.uniform ? T.uniform(new THREE.Color(0, 0, 0)) : null;
    function age(mesh) {
      const m = mesh.material; if (!m || m.transparent || !m.isMeshStandardMaterial || m.userData.aged) return; m.userData.aged = true;
      m.metalnessMap = m.roughnessMap = null; m.metalness = Math.min(.12, m.metalness); m.roughness = .74; m.color.multiplyScalar(.6);
      if (m.map || !fill || !THREE.MeshStandardNodeMaterial || m.color.getHex() !== 0) { if (m.map) m.emissiveMap = m.map; lit.push(m); shine(m); return; }
      const { positionLocal, positionWorld, normalWorld, vec3, sin, smoothstep, mix } = T, e = mesh.matrixWorld.elements, size = k => Math.hypot(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]);
      const p = positionLocal.mul(vec3(size(0), size(1), size(2))), wave = (a, b, c) => sin(p.x.mul(a).add(sin(p.y.mul(b)).mul(1.7)).add(sin(p.z.mul(c)).mul(2.1)));
      const n = wave(3.1, 5.3, 2.3).add(wave(8.7, 11.9, 6.1).mul(.55)).add(wave(23, 31, 19).mul(.3)).mul(.54);   // -1..1, cheap
      const rust = smoothstep(.42, .62, n), mud = smoothstep(1.02, .42, positionWorld.y.add(n.mul(.16))), ash = smoothstep(.55, .95, normalWorld.y).mul(n.mul(.25).add(.5));
      const paint = mix(mix(mix(vec3(.058, .083, .068).mul(n.mul(.16).add(1)), vec3(.115, .046, .02), rust), vec3(.13, .095, .057), mud.mul(.8)), vec3(.17, .152, .118), ash);
      const old = own(new THREE.MeshStandardNodeMaterial({ roughness: .62, metalness: 0, side: m.side })); old.userData.aged = true;
      old.colorNode = paint; old.emissiveNode = paint.mul(fill); mesh.material = old;
    }
    // The small shapes: one picture, tinted in their corners. They take the light as the big ones do.
    function afar(old) {
      const map = own(old.map); old.dispose(); if (map) map.anisotropy = 4;
      if (!fill || !THREE.MeshStandardNodeMaterial) { const m = own(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .74, metalness: .08 })); m.color.setScalar(.6); return m; }
      const m = own(new THREE.MeshStandardNodeMaterial({ roughness: .74, metalness: .08 })), c = T.attribute('color', 'vec3').mul(.6);
      m.colorNode = map ? T.texture(map).rgb.mul(c) : c; m.emissiveNode = m.colorNode.mul(fill); return m;
    }
    // Light from nowhere on their own colours, for a level where they stand against the sun. null: none.
    function light(color) {
      if (color ? glow.equals(color) : !glow.getHex()) return; if (color) glow.copy(color); else glow.setRGB(0, 0, 0);
      if (fill) fill.value.copy(glow).multiplyScalar(.6); lit.forEach(shine);
    }
    function shine(m) { m.emissive.copy(glow).multiplyScalar(.6); if (!m.map) m.emissive.multiply(m.color); }
    // Swaps a vehicle's stand-in shapes for its model: the model's wheels and rotors take over the turning.
    function dress(v) {
      const model = models.get(v.kind);
      if (!model || !v.g || v.shape) return;
      const K = KINDS[v.kind], shape = model.clone(true);
      shape.name = 'model-' + v.kind;
      const shadow = quality !== 'low';
      // Glass, lamps and plates throw no shadow of their own: the body's is there already.
      shape.traverse(m => { if (m.isMesh) m.castShadow = shadow && !m.material.transparent && (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) > 900; });
      for (const c of v.body.children) c.visible = false;
      v.body.add(shape); v.shape = shape;
      const part = name => shape.children.find(c => c.name === name);
      if (K.type === 'car') {
        const wheels = [];
        for (const [name, front] of [['wheel_FL', true], ['wheel_FR', true], ['wheel_RL', false], ['wheel_RR', false]]) {
          const w = part(name); if (!w) continue;
          const pivot = new THREE.Group(), spin = new THREE.Group();
          pivot.position.copy(w.position); w.position.set(0, 0, 0); pivot.add(spin); spin.add(w); shape.add(pivot);
          wheels.push({ pivot, spin, front });
        }
        if (wheels.length) v.wheels = wheels;
      } else {
        const blades = shape.children.filter(c => /^rotor/.test(c.name));
        if (blades.length) {
          const hub = new THREE.Group(); hub.position.copy(blades[0].position);
          for (const b of blades) { b.position.sub(hub.position); hub.add(b); }
          shape.add(hub);
          const size = new THREE.Box3().setFromObject(hub).getSize(new THREE.Vector3());
          hub.add(v.disc); v.disc.position.set(0, 0, 0); v.disc.visible = true; v.disc.scale.setScalar(Math.max(size.x, size.z) / 2 / K.rotor);
          v.rotor3d = hub;
        }
        const tail = part('tail'); if (tail) v.tail3d = tail;
      }
      for (const c of v.body.children.slice()) if (!c.visible) v.body.remove(c);   // the stand-in is not needed again
      const small = smalls.get(v.kind);   // (both are there until the first update, so that a level's warm-up meets both)
      if (small) { v.small = small.clone(true); v.small.traverse(m => { if (m.isMesh) m.castShadow = shadow; }); v.body.add(v.small); v.whole = undefined; v.shell = []; shape.traverse(m => { if (m.isMesh && !(m.material.transparent && GLASS.test(m.material.name))) v.shell.push(m); }); }
      v.burnt = false;   // a wreck dressed late burns again on its next update
      place(v);
    }

    function build(v) {
      const K = KINDS[v.kind];
      const g = K.type === 'car' ? buildCar(v, K) : buildHeli(v, K);
      g.name = 'vehicle-' + v.kind;
      // Smoke from a wreck (and from a badly hurt engine).
      if (smokeTex) {
        v.smoke = [];
        for (let i = 0; i < 8; i++) {
          const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: smokeTex, color: 0x262422, transparent: true, depthWrite: false, opacity: 0 })));
          s.visible = false; root.add(s); v.smoke.push({ s, t: Math.random() * 3, life: 3 });
        }
      }
      root.add(g); v.g = g;
      place(v);
      dress(v);
    }
    function place(v) {
      if (!v.g) return;
      v.g.position.set(v.x, v.y + FALL * v.fall * v.fall, v.z);
      v.g.rotation.set(0, v.yaw, 0);
      const k = v.landed / SHAKE, rock = k > 0 ? k * k * Math.sin((1 - k) * 15) : 0;
      v.body.rotation.set(v.pitch - rock * .05, 0, v.roll + rock * .03); v.body.position.y = -Math.abs(rock) * .12;
    }

    function spawn(list) {
      clear();
      load();
      for (const spec of list || PARKED) { const v = make(spec); if (v) { vehicles.set(v.id, v); build(v); } }
      return [...vehicles.values()];
    }
    // One of each kind stands ready out of sight, so that nothing has to be made while somebody waits for it in a fight.
    const spares = new Map();
    function stock() {
      load();
      for (const kind of ORDER) if (!spares.has(kind)) { const v = make({ id: 0, kind }); build(v); v.g.visible = false; spares.set(kind, v); return true; }
      return false;
    }
    // Sets one more down at spec { id, kind, x, z, yaw }: out of the sky (fall), or as if it had stood there. Null: that id is taken.
    function deliver(spec, fall = true) {
      if (disposed || !KINDS[spec.kind] || vehicles.has(spec.id)) return null;
      let v = spares.get(spec.kind); if (v) { spares.delete(spec.kind); Object.assign(v, make(spec)); v.g.visible = true; } else { load(); v = make(spec); }
      if (fall) { v.fall = DROP; if (KINDS[v.kind].type === 'heli') v.rotor = 1; }
      vehicles.set(v.id, v); if (v.g) place(v); else build(v); return v;
    }
    function clear() {
      for (const v of vehicles.values()) {
        if (v.g) root.remove(v.g);
        if (v.smoke) for (const p of v.smoke) { root.remove(p.s); }
      }
      vehicles.clear();
      headlight.intensity = 0;
    }

    // The driven vehicle steps; the rest settle (a helicopter left in the air comes down).
    // input: { throttle, steer, brake, forward, strafe, lift, yaw, pilot }. world: { resolve, blocks }.
    // Returns { impact (m/s lost), landing (m/s on touchdown) }.
    function drive(id, input, dt, world) {
      const v = vehicles.get(id); if (!v) return { impact: 0 };
      const K = KINDS[v.kind], w = world || {};
      const vyBefore = v.vy, wasUp = v.airborne;
      const impact = K.type === 'car' ? stepCar(v, input, dt, w.resolve) : stepHeli(v, Object.assign({ pilot: true }, input), dt, w.resolve, w.blocks);
      const landing = K.type === 'heli' && wasUp && !v.airborne ? -vyBefore : 0;
      return { impact, landing };
    }
    function idle(v, dt, world) {
      const K = KINDS[v.kind];
      if (K.type === 'car') { if (Math.abs(v.speed) > .01) stepCar(v, { throttle: 0, steer: 0, brake: true }, dt, world.resolve); }
      else if (v.rotor > 0 || v.y > 0) stepHeli(v, { pilot: false }, dt, world.resolve, world.blocks);
    }

    // A partner drives this one: their pose { x, y, z, yaw, pitch, roll, speed, rotor, steer, hp, fuel }.
    function apply(id, pose, driver) {
      const v = vehicles.get(id); if (!v || !pose) return;
      // How fast it was going between the last two reports: the glide below runs that far ahead of the last one, so a
      // passenger riding a partner's vehicle moves smoothly between reports instead of stepping toward each.
      const was = v.net, gap = was ? finite(v.netT, 0) : 0;
      if (was && gap > .02 && gap < .6 && Number.isFinite(pose.x) && Number.isFinite(pose.z)) {
        const k = .5;
        was.vx = finite(was.vx, 0) * (1 - k) + (pose.x - was.x) / gap * k;
        was.vy = finite(was.vy, 0) * (1 - k) + (finite(pose.y, was.y) - was.y) / gap * k;
        was.vz = finite(was.vz, 0) * (1 - k) + (pose.z - was.z) / gap * k;
      } else if (!was) { pose = Object.assign({}, pose, { vx: 0, vy: 0, vz: 0 }); }
      v.net = Object.assign(v.net || {}, pose); v.netT = 0; v.driver = driver == null ? v.driver : driver;
      if (Number.isFinite(pose.hp)) { v.hp = pose.hp; if (v.hp <= 0) v.wreck = true; }
      if (Number.isFinite(pose.fuel)) v.fuel = pose.fuel;
    }
    function pose(id) {
      const v = vehicles.get(id); if (!v) return null;
      return { x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch, roll: v.roll, speed: v.speed, rotor: v.rotor, steer: v.steer, hp: v.hp, fuel: v.fuel };
    }

    // Per frame. ctx: { driven: id | null, world: { resolve, blocks }, night (lamps on), eye (the camera's place) }.
    function update(dt, ctx) {
      if (disposed) return;
      const c = ctx || {}, h = Math.max(0, finite(dt, 0)), world = c.world || {};
      time += h;
      let lit = null;
      for (const v of vehicles.values()) {
        const K = KINDS[v.kind];
        if (v.fall > 0) { v.fall = Math.max(0, v.fall - h); if (!v.fall) { v.landed = SHAKE; if (c.land) c.land(v); } } else if (v.landed > 0) v.landed = Math.max(0, v.landed - h);
        if (v.fall > 0) v.rotorAngle += v.rotor * 42 * h;
        else if (v.net && v.id !== c.driven) {
          // A partner's vehicle glides to where they say it is.
          // Toward where it should be now: the last report carried on at its speed for up to a quarter second.
          const n = v.net, k = 1 - Math.exp(-h * 12), ahead = Math.min(.25, finite(v.netT, 0) + h);
          const tx = n.x + finite(n.vx, 0) * ahead, ty = Math.max(0, n.y + finite(n.vy, 0) * ahead), tz = n.z + finite(n.vz, 0) * ahead;
          v.x += (tx - v.x) * k; v.y += (ty - v.y) * k; v.z += (tz - v.z) * k;
          let d = n.yaw - v.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; v.yaw += d * k;
          v.pitch += (finite(n.pitch, 0) - v.pitch) * k; v.roll += (finite(n.roll, 0) - v.roll) * k;
          v.speed = finite(n.speed, 0); v.rotor = finite(n.rotor, v.rotor); v.steer = finite(n.steer, 0);
          v.wheel += v.speed * h / .36; v.rotorAngle += v.rotor * 42 * h;
          v.netT = (v.netT || 0) + h;
          if (v.netT > 3) { v.net = null; v.driver = null; }
        } else if (v.id !== c.driven) idle(v, h, world);
        // One too far off to be made out is neither drawn nor turned.
        if (c.eye) {
          const far = (v.x - c.eye.x) ** 2 + (v.z - c.eye.z) ** 2 > SIGHT * SIGHT;
          if (v.g && v.g.visible === far) { v.g.visible = !far; if (far && v.smoke) for (const p of v.smoke) p.s.visible = false; }
          if (far) continue;
        }
        // From afar one that stands still is its small shape.
        if (v.small) {
          const still = c.eye && v.id !== c.driven && !(v.net && v.driver != null) && !(v.rotor > .01) && Math.abs(v.speed || 0) < .1, from = (FAR[quality] || FAR.high) * (v.whole ? 1 : .92);
          const small = !!still && (v.x - c.eye.x) ** 2 + (v.y - c.eye.y) ** 2 + (v.z - c.eye.z) ** 2 > from * from;
          if (v.whole !== !small) { v.small.visible = small; v.whole = !small; for (const m of v.shell) m.visible = !small; }
        }
        // Wheels, rotors, lamps.
        if (v.wheels) for (const wh of v.wheels) { wh.spin.rotation.x = -v.wheel; wh.pivot.rotation.y = wh.front ? -v.steer * .55 : 0; }
        if (v.rotor3d) { v.rotor3d.rotation.y = v.rotorAngle; v.tail3d.rotation.x = v.rotorAngle * 2.3; v.disc.material.opacity = Math.max(0, v.rotor - .4) * .35; }
        const on = !v.wreck && (v.id === c.driven || (v.net && v.driver != null));
        if (v.lamps) for (const l of v.lamps) l.material = on ? lampOn() : lampOff();
        if (on && K.type === 'car' && !lit) lit = v;
        if (v.turret && v.id === c.driven && Number.isFinite(c.aimPitch)) v.turret.rotation.x = clamp(c.aimPitch - v.pitch, -.6, .3);
        // Smoke: thick from a wreck, a thin trail from a badly hurt one.
        if (v.smoke) {
          const hurt = v.wreck ? 1 : Math.max(0, .35 - v.hp / K.hp) / .35;
          for (const p of v.smoke) {
            p.t += h;
            if (p.t > p.life) { p.t = 0; p.life = 2 + Math.random() * 2; p.x = v.x + (Math.random() - .5); p.z = v.z + (Math.random() - .5); }
            const k = p.t / p.life, show = hurt > .02 && quality !== 'low';
            p.s.visible = show;
            if (show) { p.s.position.set(p.x != null ? p.x : v.x, v.y + 1.4 + k * 6, p.z != null ? p.z : v.z); p.s.scale.setScalar(.8 + k * 4 * hurt); p.s.material.opacity = .55 * hurt * (1 - k) * Math.min(1, k * 5); }
          }
        }
        if (v.wreck && !v.burnt) { v.burnt = true; v.g.traverse(m => { if (m.isMesh && m.material !== glass() && m !== v.disc) m.material = burnt(); }); v.body.rotation.z = .08; }
        place(v);
        if (v.wreck) v.body.rotation.set(.05, 0, .1);
      }
      if (lit && quality !== 'low') {
        const fx = -Math.sin(lit.yaw), fz = -Math.cos(lit.yaw);
        headlight.position.set(lit.x + fx * KINDS[lit.kind].length * .5, .9, lit.z + fz * KINDS[lit.kind].length * .5);
        headlight.target.position.set(lit.x + fx * 20, 0, lit.z + fz * 20); headlight.target.updateMatrixWorld();
        headlight.intensity = c.night ? 60 : 25;
      } else headlight.intensity = 0;
    }

    function nearest(p, range) {
      let best = null, bd = Infinity;
      for (const v of vehicles.values()) {
        if (v.wreck || v.fall > 0) continue;
        const K = KINDS[v.kind], d = Math.hypot(v.x - p.x, v.z - p.z) - K.length / 2;
        if (Math.abs((p.y || 0) - v.y) > 3) continue;
        if (d < finite(range, ENTER) && d < bd) { bd = d; best = v; }
      }
      return best;
    }
    // Hurts the vehicle; returns true the moment it becomes a wreck.
    function damage(id, amount) {
      const v = vehicles.get(id); if (!v || v.wreck) return false;
      v.hp = Math.max(0, v.hp - Math.max(0, finite(amount, 0)));
      if (v.hp <= 0) { v.wreck = true; v.speed = 0; v.rotor = 0; return true; }
      return false;
    }
    function snapshot() {
      return [...vehicles.values()].map(v => ({ id: v.id, kind: v.kind, x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(2), yaw: +v.yaw.toFixed(3),
        speed: +v.speed.toFixed(2), rotor: +v.rotor.toFixed(2), hp: Math.round(v.hp), fuel: Math.round(v.fuel), wreck: v.wreck, driver: v.driver }));
    }
    function dispose() {
      if (disposed) return;
      clear(); spares.clear(); disposed = true; if (root.parent) root.parent.remove(root);
      for (const x of owned) if (x && typeof x.dispose === 'function') x.dispose();
      owned.length = 0;
      for (const m of models.values()) m.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const mm of [].concat(o.material)) { for (const k in mm) if (mm[k] && mm[k].isTexture) mm[k].dispose(); mm.dispose(); } });
      models.clear();
    }
    return Object.freeze({
      spawn, clear, stock, deliver, spares: () => [...spares.values()], drive, apply, pose, update, nearest, damage, snapshot, dispose,
      list: () => [...vehicles.values()], get: id => vehicles.get(id) || null,
      seat: (id, i) => { const v = vehicles.get(id); return v ? seatAt(v, i) : null; },
      touches: (id, x, z, r) => { const v = vehicles.get(id); return v ? touches(v, x, z, r) : 0; },
      setQuality: q => { if (q) quality = q; }, root, load, light,
      dressed: () => [...vehicles.values()].filter(v => v.shape).map(v => v.kind)
    });
  }

  return Object.freeze({ create, make, stepCar, stepHeli, seatAt, seatCount, pickSeat, nextSeat, touches, ram, RAM, pointAt, pumpFor, refuel, fuelStops, KINDS, ORDER, PARKED, ARMORY, CRATES, PUMPS, PUMP, ENTER, DROP, MAX_ALT });
});
