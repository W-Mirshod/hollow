/* Creature movement and behaviour: how a monster's body moves (a motor with momentum, turning limits and braking) and
   how it hunts once it loses you (hearing by footstep loudness, a search that works outward from where you vanished
   with pauses to listen, pack flanking and a Crawler's dodge from torchlight). Pure math, no THREE and no game state:
   game.js feeds positions in and applies what comes back, so the browser and node tests share one implementation.
   Steps are dt-linear or exact, so 30, 60 and 144 fps agree. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HollowCreatureAI = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
  const finite = (v, d) => typeof v === 'number' && Number.isFinite(v) ? v : d;

  // Body tuning per kind. accel / brake: m/s² gaining or shedding speed. turn: rad/s at a walk, turnRun at full chase
  // (a heavy body cannot swing round at speed). align: the share of its speed a runner keeps while facing 90° away from
  // where it wants to go, so it slows to turn instead of sliding sideways. corner: share of chase speed it keeps
  // through a right-angle corner. heavy bodies lean into the corner late and wide; light ones cut it.
  const BODIES = Object.freeze({
    warden: Object.freeze({ accel: 4.2, brake: 6.5, turn: 2.8, turnRun: 1.7, align: .35, corner: .45 }),
    stalker: Object.freeze({ accel: 11, brake: 14, turn: 7.5, turnRun: 4.2, align: .25, corner: .5 }),
    crawler: Object.freeze({ accel: 16, brake: 19, turn: 9.5, turnRun: 5.5, align: .3, corner: .6 }),
    shrieker: Object.freeze({ accel: 9, brake: 12, turn: 6.5, turnRun: 3.8, align: .3, corner: .5 }),
    gravekeeper: Object.freeze({ accel: 3.2, brake: 5.5, turn: 2.1, turnRun: 1.3, align: .4, corner: .4 })
  });

  /* A creature's motor. step(body, tx, tz, want, dt, opts) moves body ({x, z, yaw}) toward (tx, tz) at up to `want`
     m/s and returns the distance left to the target. opts (all optional):
       burst   - set the speed to `want` at once (a lunge leaves the floor; it does not wind up).
       arrive  - brake to stop on the target (the end of a path walked for its own sake).
       corner  - [angle (rad), distance] of the next path corner, braked for when running.
       face    - true: turn toward the target but do not move (a body that stands its ground).
     The last step lands exactly on the target, as before, so paths of waypoints are still followed precisely. */
  function createMotor(kind, stats) {
    const B = BODIES[kind] || BODIES.stalker, S = stats && typeof stats === 'object' ? stats : {};
    const walk = Math.max(.1, finite(S.walk, 1.4)), chase = Math.max(walk * 1.2, finite(S.chase, 4));
    const m = { speed: 0, used: false, turnRate: 0, body: B };
    function runShare(v) { return clamp((v - walk) / (chase - walk), 0, 1); }
    function reset() { m.speed = 0; m.used = false; m.turnRate = 0; }
    function stop() { m.speed = 0; }
    function step(body, tx, tz, want, dt, opts) {
      m.used = true;
      dt = clamp(finite(dt, 0), 0, .25); want = Math.max(0, finite(want, 0));
      const o = opts || {}, dx = tx - body.x, dz = tz - body.z, d = Math.hypot(dx, dz);
      if (d < 1e-4 || dt <= 0) return d;
      const heading = Math.atan2(dx, dz), yaw = finite(body.yaw, 0);
      // Turn: limited, and slower the faster it already runs.
      const rate = B.turn + (B.turnRun - B.turn) * runShare(m.speed);
      const err = wrap(heading - yaw), turn = clamp(err, -rate * dt, rate * dt);
      body.yaw = yaw + turn; m.turnRate = turn / dt;
      if (o.face) { m.speed = Math.max(0, m.speed - B.brake * dt); return d; }
      // How fast it may go: facing away it slows to turn (at a walk it can turn as it steps); braking for the next
      // corner and for the end of the path, so it decelerates into them rather than stopping dead.
      const left = wrap(heading - body.yaw), a = Math.cos(left);
      let cap = want;
      const running = want > walk * 1.3;
      if (running) cap = Math.max(Math.min(want, walk * 1.05), want * Math.max(B.align, a));
      else if (a < -.2) cap = want * .4; // something behind it: a shuffling turn first
      if (o.corner && running) {
        const ang = clamp(finite(o.corner[0], 0), 0, PI), cd = Math.max(0, finite(o.corner[1], 0));
        const through = Math.max(walk * 1.1, chase * (1 - (1 - B.corner) * ang / (PI / 2)));
        cap = Math.min(cap, Math.sqrt(through * through + 2 * B.brake * cd));
      }
      if (o.arrive) cap = Math.min(cap, Math.max(.35, Math.sqrt(2 * B.brake * d)));
      if (o.burst) m.speed = Math.max(m.speed, want);
      m.speed = m.speed < cap ? Math.min(cap, m.speed + B.accel * dt) : Math.max(cap, m.speed - B.brake * dt);
      const stepLen = m.speed * dt;
      if (stepLen >= d) { body.x = tx; body.z = tz; return 0; }
      // Direction: a runner carries its momentum along where it faces, so corners round off; it always keeps most of
      // its step pointed at the target (no orbiting a waypoint), and close in it steps straight on.
      const ux = dx / d, uz = dz / d, fx = Math.sin(body.yaw), fz = Math.cos(body.yaw);
      const radius = m.speed / Math.max(.5, rate);
      const w = .7 * runShare(m.speed) * clamp(d / (3 * radius + .01) - .34, 0, 1);
      let mx = ux * (1 - w) + fx * w, mz = uz * (1 - w) + fz * w;
      const ml = Math.hypot(mx, mz);
      if (ml < 1e-6 || (mx * ux + mz * uz) / ml < .55) { mx = ux; mz = uz; } else { mx /= ml; mz /= ml; }
      body.x += mx * stepLen; body.z += mz * stepLen;
      return Math.hypot(tx - body.x, tz - body.z);
    }
    function snapshot() { return { speed: m.speed, turnRate: m.turnRate }; }
    return Object.freeze({ step, reset, stop, snapshot, state: m, body: B });
  }

  // The corner at waypoint 0 of a path: [angle between the leg into it and the leg out of it, distance to it], written
  // into out (a reused 2-array, so a frame allocates nothing); null when the path has no corner ahead.
  function cornerAhead(x, z, path, out) {
    if (!path || path.length < 2) return null;
    const ax = path[0][0] - x, az = path[0][1] - z, bx = path[1][0] - path[0][0], bz = path[1][1] - path[0][1];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 1e-4 || lb < 1e-4) return null;
    const o = out || [0, 0];
    o[0] = Math.acos(clamp((ax * bx + az * bz) / (la * lb), -1, 1)); o[1] = la;
    return o;
  }

  /* Hearing: how far a survivor's movement carries to this creature. Sprints carry the creature's full hearing range,
     a walk a little over a third of it, a crouch-walk barely a step or two. A creature standing still to listen hears
     half as far again. Gunshots and alarms are handled by their own noise radius. */
  const HEARING = Object.freeze({ run: 1, walk: .38, crouch: .1, listening: 1.5 });
  function hearRange(stats, c, listening) {
    if (!c || c.hidden || !c.moving) return 0;
    const h = Math.max(0, finite(stats && stats.hearing, 10)) * (listening ? HEARING.listening : 1);
    return c.running ? h : c.crouching ? Math.max(1.2, h * HEARING.crouch) : h * HEARING.walk;
  }

  // Seeded random (mulberry32), so a search plan is repeatable in tests.
  function seeded(seed) {
    let s = seed | 0;
    return () => {
      s = s + 0x6D2B79F5 | 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Where to look after losing someone: first the spot it last saw them, then on along the way they were heading,
     then fanning to either side of that line, then a couple of places around the last sighting. Each stop carries a
     pause to stand and listen. o: { x, z (the creature), lx, lz (last seen), dirX, dirZ (their heading when last seen,
     any length; zero for unknown), seed, kind }. Returns [{ x, z, listen }] for the caller to validate and path to. */
  function searchPlan(o) {
    const r = seeded(finite(o && o.seed, 1) | 0), lx = finite(o.lx, 0), lz = finite(o.lz, 0);
    let hx = finite(o.dirX, 0), hz = finite(o.dirZ, 0);
    const hl = Math.hypot(hx, hz);
    if (hl < 1e-3) {
      // Unknown heading: guess they carried on away from the creature.
      hx = lx - finite(o.x, lx); hz = lz - finite(o.z, lz);
      const l = Math.hypot(hx, hz);
      if (l < 1e-3) { const a = r() * TAU; hx = Math.sin(a); hz = Math.cos(a); } else { hx /= l; hz /= l; }
    } else { hx /= hl; hz /= hl; }
    const px = hz, pz = -hx, side = r() < .5 ? -1 : 1, slow = o.kind === 'warden' || o.kind === 'gravekeeper';
    const pause = (a, b) => a + (b - a) * r();
    const plan = [{ x: lx, z: lz, listen: pause(1, 1.8) }];
    const ahead = pause(4.5, 6.5);
    plan.push({ x: lx + hx * ahead, z: lz + hz * ahead, listen: pause(.7, 1.4) });
    const far = ahead + pause(3, 5), fan = pause(2.5, 4);
    plan.push({ x: lx + hx * far + px * fan * side, z: lz + hz * far + pz * fan * side, listen: pause(.8, 1.6) });
    plan.push({ x: lx + hx * far - px * fan * side, z: lz + hz * far - pz * fan * side, listen: pause(.6, 1.2) });
    for (let i = 0; i < 2; i++) {
      const a = r() * TAU, d = pause(3, 7);
      plan.push({ x: lx + Math.sin(a) * d, z: lz + Math.cos(a) * d, listen: pause(.8, slow ? 2.2 : 1.6) });
    }
    return plan;
  }
  // How long a search lasts before the creature gives up and goes back to wandering (seconds).
  const SEARCH = Object.freeze({ min: 9, max: 16 });

  /* Pack hunting: when several creatures chase the same survivor in the open, only the closest runs straight at
     them; the next cuts across to where they are heading, the one after that comes round the other side. rank: 0 for
     the closest chaser. Returns the point to run at (x, z), or null to run straight. Close in, every one goes straight. */
  function flankPoint(rank, mx, mz, tx, tz, vx, vy, side) {
    if (!(rank > 0)) return null;
    const d = Math.hypot(tx - mx, tz - mz);
    if (d < 6) return null;
    const lead = clamp(d / 8, .4, 1.6);
    const px = tx + finite(vx, 0) * lead, pz = tz + finite(vy, 0) * lead;
    // Perpendicular to the line from the creature to its prey, alternating sides by rank.
    const ux = (tx - mx) / d, uz = (tz - mz) / d, s = (rank % 2 ? 1 : -1) * (side < 0 ? -1 : 1);
    const off = clamp(d * .3, 1.5, 4);
    return [px - uz * off * s, pz + ux * off * s];
  }

  /* A Crawler caught in a torch beam does not run straight down it: it skitters from side to side as it comes, about
     every half second, and stops dodging in the last few metres. Returns a sideways offset (m) to add perpendicular to
     its line of approach. */
  function dodge(t, seed, distance) {
    if (!(distance > 3) || !(distance < 14)) return 0;
    const slot = Math.floor(t / .55 + (seed & 15) * .13);
    const h = Math.sin(slot * 12.9898 + seed * 78.233) * 43758.5453;
    const f = h - Math.floor(h);
    return (slot % 2 ? 1 : -1) * (.9 + .8 * f) * clamp((distance - 3) / 3, 0, 1);
  }

  return Object.freeze({ createMotor, cornerAhead, hearRange, searchPlan, flankPoint, dodge, BODIES, HEARING, SEARCH });
});
