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

  /* Stop-motion: a stalking body does not move smoothly. Its pose is held for a beat and then jumps on, like a film
     with frames cut out of it, and now and then it holds dead still for longer before the next jerk. r: a 0..1 random
     draw. Returns how long (s) to hold the current frame. */
  const STUTTER = Object.freeze({ min: .06, max: .17, freeze: .14, freezeMin: .35, freezeMax: .8 });
  function stutterHold(r, r2) {
    r = clamp(finite(r, .5), 0, 1); r2 = clamp(finite(r2, .5), 0, 1);
    if (r < STUTTER.freeze) return STUTTER.freezeMin + (STUTTER.freezeMax - STUTTER.freezeMin) * r2;
    return STUTTER.min + (STUTTER.max - STUTTER.min) * r2;
  }

  /* "One stopped every time I stopped." A stalker that is not being looked at keeps pace with its prey: it walks when
     they walk and stops a moment after they stop, and its last step lands just after theirs. Returns
     { move, lateStep, still }: whether it may move this step, whether to play the one late footstep now, and the new
     still-timer to keep. still: seconds the prey has stood still (the caller keeps it); watched: it is being looked at. */
  const MIRROR = Object.freeze({ stop: .3, rush: 3.1, rushFrom: 5 });
  function mirrorStep(still, preyMoving, dt, watched) {
    still = Math.max(0, finite(still, 0)); dt = Math.max(0, finite(dt, 0));
    if (preyMoving) return { move: !watched, lateStep: false, still: 0 };
    const next = still + dt;
    return { move: !watched && next < MIRROR.stop, lateStep: !watched && still < MIRROR.stop && next >= MIRROR.stop, still: next };
  }
  // Behind someone's back (facing away and not looking), it closes faster than it walks: you turn round and it is nearer.
  function behindBack(px, pz, pyaw, mx, mz) {
    const dx = mx - px, dz = mz - pz, d = Math.hypot(dx, dz);
    if (d < 1e-3) return false;
    // Survivor forward is (-sin yaw, -cos yaw).
    return (-Math.sin(pyaw) * dx - Math.cos(pyaw) * dz) / d < -.2;
  }

  /* The scare director's "behind you": places to put a creature where the survivor is not looking, a few metres
     behind them, so that when they turn round it is standing there. Survivor at (px, pz) facing yaw. Returns
     candidate [x, z] points, best first (straight behind, then fanning out, nearer and further); the caller checks
     each is open floor with a clear line to the survivor and out of everyone's sight. */
  const SCARE = Object.freeze({ first: [45, 75], gap: [70, 120], retry: 6, far: 14, hold: .45, close: 4.2, wait: 7, breath: [.6, 1.3] });
  function behindSpots(px, pz, yaw, seed) {
    const r = seeded(finite(seed, 7) | 0), out = [], bx = Math.sin(yaw), bz = Math.cos(yaw);
    const side = r() < .5 ? -1 : 1;
    for (const d of [7.5, 6.5, 9, 5.5]) {
      for (const a of [0, .3 * side, -.3 * side, .62 * side, -.62 * side]) {
        const c = Math.cos(a), s = Math.sin(a), x = bx * c - bz * s, z = bx * s + bz * c;
        out.push([px + x * d, pz + z * d]);
      }
    }
    return out;
  }
  // Is a point out of a survivor's view (behind the edge of their sight, which reaches a little past the screen edge)?
  function outOfView(px, pz, pyaw, x, z) {
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d < 1e-3) return false;
    return (-Math.sin(pyaw) * dx - Math.cos(pyaw) * dz) / d < Math.cos(1.45);
  }

  /* Eyeshine: eyes catch a torch like an animal's at night, only when the beam is on them and they face it. Returns
     0..1. Survivor at (px, pz) facing pyaw with the torch on; creature at (mx, mz) facing myaw (forward sin/cos). */
  function eyeshine(px, pz, pyaw, torch, mx, mz, myaw) {
    if (!torch) return 0;
    const dx = mx - px, dz = mz - pz, d = Math.hypot(dx, dz);
    if (d < 2.5 || d > 26) return 0;
    const beam = (-Math.sin(pyaw) * dx - Math.cos(pyaw) * dz) / d; // 1: dead centre of the beam
    const faces = -(Math.sin(myaw) * dx + Math.cos(myaw) * dz) / d; // 1: looking straight back down it
    if (beam < .9 || faces < .55) return 0;
    const near = clamp((d - 2.5) / 3, 0, 1), far = clamp((26 - d) / 8, 0, 1);
    return clamp((beam - .9) / .08, 0, 1) * clamp((faces - .55) / .3, 0, 1) * near * far;
  }

  // Is a survivor looking at a point: in front of them, within the torch's reach (or a few metres in the dark)?
  function looking(px, pz, pyaw, torch, x, z) {
    const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d < 1e-3) return true;
    return d < (torch ? 21 : 7) && (-Math.sin(pyaw) * dx - Math.cos(pyaw) * dz) / d > .68;
  }

  // Is a whole body (radius r, at b) in plain sight from a: the line to its middle and to either side of it clear?
  // seen(ax, az, bx, bz) is the level's line of sight. A thing half behind a door jamb is not "standing behind you".
  function inPlainSight(seen, ax, az, bx, bz, r) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 1, px = -dz / d * r, pz = dx / d * r;
    return seen(ax, az, bx, bz) && seen(ax, az, bx + px, bz + pz) && seen(ax, az, bx - px, bz - pz);
  }

  /* Caught in a look: a hunter that is looked at stands stock still for a while (its budget of stillness), then comes on
     again in a lurch, faster for a moment. s: what the caller kept from last time ({ budget, lurch, still }); returns
     the same shape. The budget refills slowly while no one looks; lurch counts down the burst. */
  const CAUGHT = Object.freeze({ budget: 1.6, refill: .25, lurch: .7, speed: 1.6 });
  function caughtStep(s, watched, dt, budgetMax) {
    s = s || {}; dt = Math.max(0, finite(dt, 0));
    const max = finite(budgetMax, CAUGHT.budget);
    let budget = clamp(finite(s.budget, max), 0, max), lurch = Math.max(0, finite(s.lurch, 0) - dt), still = false;
    if (watched && budget > 0) { budget = Math.max(0, budget - dt); still = true; }
    else {
      if (!watched) budget = Math.min(max, budget + dt * CAUGHT.refill);
      if (s.still) lurch = CAUGHT.lurch;
    }
    return { still, budget, lurch };
  }

  /* For the levels that keep their own creatures (Blood Eclipse, the Heart): the stop-motion hold and the eyeshine, on THREE objects.
     THREE comes in from the level, so this file still loads in node. */
  function createDread(THREE) {
    let tex = null;
    function texture() {
      if (tex) return tex;
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
    }
    // Stop-motion: hold `obj` where it last stood for a beat, then let it catch up at once. Returns how far to advance
    // the body's animation this frame (0 while held, the whole held span on the frame it lets go), so limbs jerk too.
    function hold(e, obj, dt, on) {
      const s = e.dread || (e.dread = { acc: 0, hold: 0, held: false, pos: new THREE.Vector3(), q: new THREE.Quaternion() });
      if (!on) { s.acc = 0; s.held = false; return dt; }
      s.acc += dt;
      if (s.held && s.acc < s.hold && obj.position.distanceToSquared(s.pos) < 1.44) { obj.position.copy(s.pos); obj.quaternion.copy(s.q); return 0; }
      const out = s.acc; s.acc = 0; s.hold = stutterHold(Math.random(), Math.random());
      s.pos.copy(obj.position); s.q.copy(obj.quaternion); s.held = true; return out;
    }
    // Two points of eyeshine on `head` (spec: { at: [half the eye spacing, up, forward], size, color }).
    function glintOf(e, head, spec) {
      if (e.glint !== undefined) return e.glint;
      if (!head || typeof document === 'undefined') return (e.glint = null);
      const mat = new THREE.SpriteMaterial({ map: texture(), color: spec.color, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
      const grp = new THREE.Group(); grp.name = 'eyeshine'; grp.visible = false;
      for (const side of [-1, 1]) {
        const sp = new THREE.Sprite(mat); sp.position.set(side * spec.at[0], spec.at[1], spec.at[2]); sp.scale.setScalar(spec.size);
        sp.raycast = () => {}; grp.add(sp);
      }
      head.add(grp); return (e.glint = { grp, mat });
    }
    // Eyes catch the viewer's torch (v: { x, z, yaw, torch }); `seen(ax, az, bx, bz)` is the level's line of sight.
    // boost: harder when the thing is fixed on them; 0 hides the eyes (lying down, rising, gone).
    function shine(e, v, spec, boost, seen) {
      let k = 0;
      if (v && boost > 0) k = eyeshine(v.x, v.z, v.yaw || 0, !!v.torch, e.pos.x, e.pos.z, e.yaw) * boost;
      if (k > 0 && seen && !seen(v.x, v.z, e.pos.x, e.pos.z)) k = 0;
      if (k <= 0 && !e.glint) return;
      const gl = glintOf(e, e.g && e.g.userData.head, spec); if (!gl) return;
      gl.mat.opacity = Math.min(1, k); gl.grp.visible = gl.mat.opacity > .01;
    }
    return Object.freeze({ hold, shine });
  }

  return Object.freeze({ createMotor, cornerAhead, hearRange, searchPlan, flankPoint, dodge, stutterHold, mirrorStep, behindBack,
    behindSpots, outOfView, eyeshine, looking, inPlainSight, caughtStep, createDread, BODIES, HEARING, SEARCH, STUTTER, MIRROR, SCARE, CAUGHT });
});
