// The Hollow: the great machinery of Helion. Eight slabs that rise and sink in the gateways of the Wheel, their plain sisters
// in the streets, three mirrors on their towers with the capstans that turn them, the lens, the Sun Gate, the great bell, and
// every lantern of the city. Pure rules, no three.js: the story runs them in node, the game on its own world. Everything is
// worked out from `state` (docs/HELION.md, "How the story reaches the stones") and nothing else, so that a partner who
// comes late and one who was there from the start stand before the same stones.
//
//   P.slabsUp(stage, mirrors, seed) -> ids      which slabs stand out of the ground: 'wheel-0' .. 'wheel-7' and the ids of P.SLABS.
//       Stage 0: one gateway of the Wheel or none, one street or none. Stages 1 to 3: the Wheel turns, other three or four each
//       time, and again whenever a mirror is home. Dawn (4): none. Whatever stands, every mirror, the altar and the gate can be
//       reached (tests/helion-machines.test.js walks there).
//   P.aim(i) -> { x, y, z, yaw, tilt, nx, ny, nz }   how mirror i stands when it throws the sun at the lens: its pivot, the turn of its yoke,
//       the tip of its dish (as the parts want them), and the way it looks
//   P.machines(world) -> M, one for each world, whoever asks:
//     set(state, dt)      moves everything on by dt seconds toward what `state` says. The first call, and one without dt, puts
//                         it there at once and in silence. Whoever holds the rules calls it once a frame; the stage does when
//                         nobody did.
//     events              what the last set() began or ended: [{ what, id, x, y, z, k }]: 'grind' a slab sets out (k 1 up, -1 down),
//                         'home' it has arrived; 'turn' a mirror moves again after a rest, 'caught' it burns; 'lens' the lens lights;
//                         'gate' the leaves begin to move, 'open' they stand open; 'lamp' lanterns went out (k -1) or woke (k 1)
//     rising(id)          a slab on its way up that is not solid yet: { id, x, z, yaw, hx, hz, up } (up: metres out of the ground), or null
//     over(x, z, r)       the rising slab on whose place somebody stands, or null
//     push(p, r)          moves p out of the way of a rising slab, to the side it is on; returns whether it had to
//     hold(id, on)        a slab that is held stops short of being solid until it is let go
//     lend(on)            the stage draws what moves by itself (movers, for stream.move): the world is then told only what is solid.
//     movers, moved       those things, [{ part, x, y, z, yaw, tx, id }], and whether any of them moved in the last set()
//     mirror(i)           how far mirror i is home, as it is seen (0..1; it follows the state a little behind); lit: does the lens burn?
//   P.lantern gets each lamp a name of its own piece of street or town ('street-0:3', 'lamps-2:5'), by which it wakes or goes out.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { require('./parts-temple.js'); require('./parts-machines.js'); module.exports = factory(require('./lamps.js')); }
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const TAU = Math.PI * 2, clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k;
  const { hash, MACHINES: { heliostat: H, gate: G }, PLACES: { altar: ALTAR, gate: GATE, bell: BELL } } = P, LENS = [ALTAR.x, ALTAR.lens, ALTAR.z];

  /* ---------------------------------------------------------------- which slabs stand */
  const WHEEL = 8, NEAR = [-1, 0, 1], turn = k => (k % WHEEL + WHEEL) % WHEEL;
  // The gateway that looks toward each mirror.
  const TOWARD = P.MIRRORS.map(m => turn(Math.round(Math.atan2(m.x, m.z) / TAU * WHEEL)));
  // Every way three or four of the eight can be shut, as bits. From wherever one comes there is an open one close by: never
  // three side by side.
  const SHUT = []; for (let s = 0; s < 256; s++) { let n = 0; for (let k = 0; k < 8; k++) n += s >> k & 1; if ((n === 3 || n === 4) && !NEAR3(s)) SHUT.push(s); }
  function NEAR3(s) { for (let k = 0; k < 8; k++) if (NEAR.every(d => s >> turn(k + d) & 1)) return true; return false; }
  const bits = s => { let n = 0; for (; s; s &= s - 1) n++; return n; };
  // Toward a mirror that still waits one of the two gateways beside the straight one is open as well, whether that is or not.
  const fair = (s, turned) => TOWARD.every((g, i) => turned >> i & 1 || !(s >> turn(g - 1) & 1 && s >> turn(g + 1) & 1));
  function wheel(stage, turned, seed) {
    // (at the start the south gateway, which one sees first, stands open)
    if (stage <= 0) return hash(turned, 3, 701, seed) < .5 ? 0 : 1 << 1 + Math.floor(hash(turned, 5, 702, seed) * 7);
    const was = wheel(stage - 1, turned, seed); let best = 9, pick = 0, luck = 2;
    for (const s of SHUT) { if (!fair(s, turned)) continue; const same = bits(s & was), l = hash(s, stage * 8 + turned, 703, seed); if (same < best || same === best && l < luck) { best = same; pick = s; luck = l; } }
    return pick;
  }
  // The streets: about two in five, never two within APART metres of each other, not the ones that stood last, and at no place
  // two at once: P.WAYS says between which places each of them shuts the way (the avenue has none and is always open), and
  // whoever comes to a stone finds the next way round it open.
  const APART = 105, SHARE = .4, OPEN = new Set(['avenue', 'stair']);
  const ends = s => (P.WAYS && P.WAYS[s.way] || []).filter(p => !OPEN.has(p)), clash = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < APART || ends(a).some(p => ends(b).includes(p));
  function streets(stage, turned, seed) {
    const all = P.SLABS || [], up = []; if (!all.length) return up;
    const was = stage > 0 ? new Set(streets(stage - 1, turned, seed)) : new Set(), most = stage <= 0 ? hash(turned, 7, 704, seed) < .5 ? 0 : 1 : Math.max(1, Math.round(all.length * SHARE));
    const order = all.map((s, i) => [was.has(s) ? 2 : hash(i, stage * 8 + turned, 705, seed), s]).sort((a, b) => a[0] - b[0]);
    for (const [k, s] of order) if (k < 2 && up.length < most && !up.some(o => clash(o, s))) up.push(s);
    return up;
  }
  const bitsOf = mirrors => { let b = 0; for (let i = 0; i < 3; i++) if (mirrors && mirrors[i] >= 1) b |= 1 << i; return b; };
  P.slabsUp = (stage, mirrors, seed) => {
    if (stage >= 4) return []; seed = seed | 0 || 1; const turned = bitsOf(mirrors), w = wheel(stage, turned, seed), ids = []; for (let k = 0; k < WHEEL; k++) if (w >> k & 1) ids.push('wheel-' + k);
    for (const s of streets(stage, turned, seed)) ids.push(s.id); return ids;
  };

  /* ---------------------------------------------------------------- how a mirror stands */
  // Its face looks half way between the sun and the lens: only so does the one lie in the other.
  const AIMS = P.MIRRORS.map(m => {
    const l = [LENS[0] - m.x, LENS[1] - m.dish, LENS[2] - m.z], d = Math.hypot(...l), n = l.map((v, i) => v / d + P.SUN[i]), k = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= k;
    return Object.freeze({ x: m.x, y: m.dish, z: m.z, yaw: Math.atan2(n[0], n[2]), tilt: Math.max(H.up, Math.min(H.down, -Math.asin(n[1]))), nx: n[0], ny: n[1], nz: n[2] });
  });
  P.aim = i => AIMS[i];
  // Turned `m` of the way: it raises its head first, then comes about, tooth by tooth, and overshoots a hair before it catches.
  const TEETH = 26, notch = (m, n) => { const v = m * n, f = Math.floor(v); return lerp(m, (f + ease(0, .55, v - f)) / n, .55); };
  const yawAt = (i, m) => AIMS[i].yaw * notch(ease(.06, .97, m), TEETH), tiltAt = (i, m) => { const k = notch(ease(0, .82, m), TEETH); return lerp(H.down * .94, AIMS[i].tilt, k) - .035 * Math.sin(k * Math.PI) * ease(.8, .95, m) * (1 - ease(.95, 1, m)); };

  /* ---------------------------------------------------------------- what the story sets beside the stones */
  // Open, the leaves of the gate lie along the sides of the way through; what stops one moves only by standing or not
  // standing there, so each side has a stop of its own that is there while its leaf is.
  P.part('gate_stop', { size: [.02, .02, .02], far: .01, shadow: false, keep: .1, solid: { hx: .3, hz: 2.2, h: 12 } });
  P.landmark({ id: 'machines', quiet: true, x: GATE.x, z: GATE.z, r: 1, build(b) { for (const s of [-1, 1]) b.door(s < 0 ? 'gate-stop-w' : 'gate-stop-e', 'gate_stop', s * (G.hinge - .32), G.door - 2.25); } });

  /* ---------------------------------------------------------------- the lanterns, piece by piece */
  // A whole district is one group (lamps.js), and to put out a group is to put it out in one moment. So each lamp also has the
  // name of its piece: along a street, how far it is from where the light comes; in the town, which of BANDS it stands in as the dark
  // comes over the city from the sea, unevenly, so that no line is seen.
  const PIECES = 10, BANDS = 10, BAND = 58;          // pieces of a street; bands of the dark, and metres of each
  const LONG = P.STREETS.map(s => s.slice(1).reduce((d, q, i) => d + Math.hypot(q[0] - s[i][0], q[1] - s[i][1]), 0));
  function along(street, x, z) {                     // metres from the street's beginning to the point of it nearest (x, z)
    const s = P.STREETS[street]; let best = 1e9, at = 0, sum = 0;
    for (let k = 1; k < s.length; k++) {
      const [ax, az] = s[k - 1], vx = s[k][0] - ax, vz = s[k][1] - az, l = Math.hypot(vx, vz), t = clamp01(((x - ax) * vx + (z - az) * vz) / (l * l)), d = Math.hypot(x - ax - vx * t, z - az - vz * t);
      if (d < best) { best = d; at = sum + t * l; } sum += l;
    }
    return at;
  }
  function pointOn(street, k) {                      // the point `k` of the way from where the light comes from
    const s = P.STREETS[street]; let d = (street === 3 ? 1 - k : k) * LONG[street];
    for (let i = 1; ; i++) { const l = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (d <= l || i === s.length - 1) return [lerp(s[i - 1][0], s[i][0], d / l), lerp(s[i - 1][1], s[i][1], d / l)]; d -= l; }
  }
  P.lampPiece = (group, x, z) => {
    const m = /^(street|lamps)-(\d)$/.exec(group); if (!m) return undefined;
    if (m[1] === 'lamps') return group + ':' + ((Math.floor((z + (P.noise(x / 40, z / 40, 641) - .5) * 90) / BAND) % BANDS + BANDS) % BANDS);
    // (the last street leads from the altar to the gate, but is written the other way)
    const i = +m[2], k = along(i, x, z) / LONG[i]; return group + ':' + Math.min(PIECES - 1, Math.floor((i === 3 ? 1 - k : k) * PIECES));
  };
  const plainly = P.lantern;
  P.lantern = (b, part, x, z, yaw, y, o = {}) => {
    if (o.id || o.dead) return plainly(b, part, x, z, yaw, y, o); const X = b.x0 + x, Z = b.z0 + z, group = o.group || P.lampGroup(X, Z);
    return plainly(b, part, x, z, yaw, y, { ...o, group, id: P.lampPiece(group, X, Z) });
  };

  /* ---------------------------------------------------------------- one world's machines */
  const RISE = 5, SOLID = 1, STAND = .9;             // seconds a slab takes; metres up at which nobody gets through any more, and to which a held one comes
  const GOES = 18, WAKES = 7;                        // seconds in which a district goes dark, and in which a street wakes
  const LANDS = 1.15;                                // seconds the light runs from a mirror to the lens (life.js)
  // Stone on stone: for a second it only strains and lifts its edge (whoever stands on it has that long to step off), then it
  // comes in fits, six of them, and stops hard.
  const EDGE = .22, judder = h => { if (h <= EDGE) return h / EDGE * .05; const u = (h - EDGE) / (1 - EDGE), v = u * 6, f = Math.min(5, Math.floor(v)); return .05 + .95 * lerp(u, (f + ease(.12, .8, v - f)) / 6, .7); };
  // Struck, the bell swings for half a minute; seconds since -> its lean.
  const swing = t => t < 34 ? .4 * Math.exp(-t / 9) * (1 - t / 34) * Math.sin(t * TAU / 3.1) * ease(0, .5, t) : 0;
  const near = (a, b) => Math.abs(a - b) < 1e-5;

  const all = new WeakMap();
  P.machines = world => { let m = all.get(world); if (!m) all.set(world, m = machines(world)); return m; };
  function machines(world) {
    const things = new Map(), movers = [], events = [], WALL = -4.96; let lent = false, begun = false, quiet = false;
    // A thing that moves: where it was put down (x, y, z, yaw) and how it stands now.
    const thing = (id, part, x, y, z, yaw = 0, gone = false) => { const t = { id, part, x, y, z, yaw, tx: 0, s: 1, home: { y, yaw }, gone, solid: true }; things.set(id, t); return t; };
    const say = (what, id, x, y, z, k = 1) => { if (!quiet) events.push({ what, id, x, y, z, k }); };
    // Everything goes through here: what has not changed costs nothing.
    function put(t, y = 0, yaw = 0, tx = 0, gone = false) {
      const Y = t.home.y + y, W = t.home.yaw + yaw; if (near(t.y, Y) && near(t.yaw, W) && near(t.tx, tx) && t.gone === gone) return;
      const flip = t.gone !== gone; t.y = Y; t.yaw = W; t.tx = tx; t.gone = gone; self.moved = true;
      if (lent) { if (flip) listed(); } else world.door(t.id, { y, yaw, tx, gone });
    }
    const block = (t, on) => { if (t.solid === on) return; t.solid = on; world.door(t.id, { solid: on }); };
    function listed() { movers.length = 0; for (const t of things.values()) if (!t.gone) movers.push(t); }

    /* ---------- put down ---------- */
    // (the lens first: stream.js measures what moves from the first of them, and the altar is in the middle of it all)
    const lens = thing('lens', 'lens_glass', ...LENS), burning = thing('lens-lit', 'lens_glass_lit', ...LENS);
    const dishes = P.MIRRORS.map((m, i) => ({ i, m: 0, at: 0, still: 9, caught: false, burnt: 0, x: m.x, z: m.z,
      yoke: thing('yoke-' + i, 'helio_yoke', m.x, H.yoke, m.z), dull: thing('dull-' + i, 'helio_dish_dull', m.x, m.dish, m.z), dish: thing('dish-' + i, 'helio_dish', m.x, m.dish, m.z), crank: thing('crank-' + i, 'helio_crank', m.crank.x, H.crank, m.crank.z, m.crank.yaw) }));
    const leaves = [thing('gate-w', 'gate_leaf', GATE.x - G.hinge, 0, GATE.z + G.door), thing('gate-e', 'gate_leaf', GATE.x + G.hinge, 0, GATE.z + G.door, Math.PI)], stops = ['gate-stop-w', 'gate-stop-e'].map(id => ({ id, solid: true }));
    // (P.BELL says where the bell hangs; while the core does not say it, the block it hangs in is asked)
    const hung = P.BELL || world.block(Math.floor(BELL.x / P.BLOCK), Math.floor(BELL.z / P.BLOCK)).doors.find(d => d.id === 'bell') || BELL;
    const bell = thing('bell', 'bell_great', hung.x, hung.y ?? 5.2, hung.z), slabs = [];
    const slab = (id, part, x, z, yaw, hx, hz, deep) => { const t = thing(id, part, x, 0, z, yaw); slabs.push(Object.assign(t, { hx, hz, deep, h: 1, goal: 1, up: -deep, held: false, on: false })); };
    P.WHEEL.gates.forEach((g, k) => slab('wheel-' + k, g.slab, g.x, g.z, g.yaw, 4, .55, P.WHEEL.sunk));
    for (const s of P.SLABS || []) slab(s.id, s.part || 'glyph_wall_' + (s.wide || 6), s.x, s.z, s.yaw || 0, (s.wide || 6) / 2, .42, WALL);

    /* ---------- lanterns ---------- */
    // Each group's pieces, how far along it is (0..PIECES), and which way: a town goes out, a street wakes.
    const lamps = [...[1, 2, 3].map(n => ({ name: 'lamps-' + n, n: BANDS, wake: false, time: GOES })), ...[0, 1, 2, 3].map(i => ({ name: 'street-' + i, n: PIECES, wake: true, time: WAKES }))].map(l => ({ ...l, run: 0, done: -1 }));
    function light(l, on, dt) {
      const was = l.done; l.run = on ? Math.min(1, l.run + dt / l.time) : 0; const to = on ? Math.min(l.n, Math.floor(l.run * l.n + 1e-6) + (l.run < 1 ? 1 : 0)) : 0; if (to === was) return; l.done = to;
      // (a street is dark until it wakes: the first look at it says so)
      if (was < 0) for (let k = 0; k < l.n; k++) only(l.name + ':' + k, k < to === l.wake); else for (let k = Math.min(was, to); k < Math.max(was, to); k++) world.setLamp(l.name + ':' + k, on === l.wake);
      // (a lamp that has no piece of its own goes with the first of its street, or the last of its town)
      only(l.name, l.wake ? to > 0 : to < l.n);
      if (on && was >= 0) { const [x, z] = l.wake ? pointOn(+l.name.slice(-1), (to - .5) / l.n) : [0, 0]; say('lamp', l.name + ':' + (to - 1), x, 3, z, l.wake ? 1 : -1); }
    }
    const only = (name, on) => { if ((world.lit.get(name) ?? 1) !== (on ? 1 : 0)) world.setLamp(name, on); };

    /* ---------- a step ---------- */
    let gate = 0, shutWas = true;
    function set(state, dt) {
      events.length = 0; self.moved = false; self.sets++; quiet = !begun || dt === undefined; const at = quiet ? 1e9 : Math.max(0, dt), follow = 1 - Math.exp(-Math.min(at, 9) * 11); begun = true;
      const { mirrors = [0, 0, 0], up = {}, stage = 0 } = state;

      for (const d of dishes) {
        const to = clamp01(mirrors[d.i] || 0), was = d.m; d.m = Math.abs(to - d.m) < .0008 || quiet ? to : d.m + (to - d.m) * follow;
        if (d.m !== was) { if (d.still > .7) say('turn', d.crank.id, d.crank.x, 1, d.crank.z); d.still = 0; } else d.still += at;
        const yaw = yawAt(d.i, d.m), tilt = tiltAt(d.i, d.m), lit = d.m >= 1; if (lit && !d.caught) say('caught', d.dish.id, d.x, d.dish.home.y, d.z); d.caught = lit; d.burnt = lit ? d.burnt + at : 0;
        put(d.yoke, 0, yaw); put(d.dull, 0, yaw, tilt, lit); put(d.dish, 0, yaw, tilt, !lit); put(d.crank, 0, d.m * TAU * 3.25);
      }
      const lit = dishes.every(d => d.burnt > LANDS) || state.burn > 0 || state.dawn > 0; if (lit && !self.lit) say('lens', 'lens', ...LENS); self.lit = lit; put(lens, 0, 0, 0, lit); put(burning, 0, 0, 0, !lit);

      const wide = clamp01(state.gate || 0), was = gate; gate = Math.abs(wide - gate) < .0008 || quiet ? wide : gate + (wide - gate) * follow;
      if (gate > 0 && was === 0) say('gate', 'gate', GATE.x, 6, GATE.z); if (gate >= 1 && was < 1) say('open', 'gate', GATE.x, 6, GATE.z);
      // (they stick, give, and swing; the west one a breath before the east one)
      leaves.forEach((t, i) => put(t, 0, (i ? -1 : 1) * G.open * ease(i ? .08 : 0, i ? 1 : .93, gate))); const shut = gate < .5; leaves.forEach(t => block(t, shut)); stops.forEach(t => block(t, !shut));

      put(bell, 0, 0, swing(Math.max(0, state.bell ?? 1e9)));

      for (const t of slabs) {
        t.goal = up[t.id] ? 1 : 0; const from = t.h; if (t.h !== t.goal) {
          const step = at / RISE, goes = Math.sign(t.goal - t.h); let h = Math.abs(t.goal - t.h) <= step ? t.goal : t.h + goes * step;
          if (goes > 0 && t.held && t.up < SOLID && -t.deep * judder(h) > STAND) h = t.h;
          if (!t.on && h !== from) { t.on = true; say('grind', t.id, t.x, 0, t.z, goes); } t.h = h; t.goes = goes; if (h === t.goal) { t.on = false; say('home', t.id, t.x, 0, t.z, goes); }
        }
        const y = t.deep * (1 - judder(t.h)); t.up = y - t.deep; put(t, y); block(t, t.up >= SOLID);
      }

      // Lanterns: which districts the night has reached (once it is day again, the count of the eclipse remembers it).
      const k = state.k || 0, dusk = stage < 4 ? stage : k >= .999 ? 3 : k > .67 ? 2 : k >= .34 ? 1 : 0;
      for (let i = 0; i < 3; i++) { light(lamps[i], dusk > i, at); light(lamps[3 + i], dishes[i].burnt > LANDS, at); } light(lamps[6], stage >= 4, at); only('gate', gate > 0);
    }

    const self = {
      set, events, movers, moved: false, lit: false, sets: 0, slabs,
      mirror: i => dishes[i].m, get gate() { return gate; },
      // (0..1) how far its light has run since it caught, for whoever wants to know when the lens is struck
      struck: i => clamp01(dishes[i].burnt / LANDS),
      rising(id) { const t = things.get(id); return t && t.on && t.goal === 1 && t.up < SOLID ? t : null; },
      hold(id, on = true) { const t = things.get(id); if (t) t.held = !!on; },
      over(x, z, r = .4) { for (const t of slabs) if (t.on && t.goal === 1 && t.up < SOLID && inside(t, x, z, r)) return t; return null; },
      push(p, r = .4) {
        const t = self.over(p.x, p.z, r); if (!t) return false; const c = Math.cos(t.yaw), n = Math.sin(t.yaw), dx = p.x - t.x, dz = p.z - t.z, v = dx * n + dz * c, by = (v < 0 ? -1 : 1) * (t.hz + r + .02) - v;
        p.x += by * n; p.z += by * c; return true;
      },
      lend(on = true) { if (lent === on) return; lent = on; for (const t of things.values()) world.door(t.id, on ? { gone: true } : { y: t.y - t.home.y, yaw: t.yaw - t.home.yaw, tx: t.tx, gone: t.gone }); listed(); self.moved = true; },
      get lent() { return lent; }
    };
    const inside = (t, x, z, r) => { const c = Math.cos(t.yaw), n = Math.sin(t.yaw), dx = x - t.x, dz = z - t.z; return Math.abs(dx * c - dz * n) < t.hx + r && Math.abs(dx * n + dz * c) < t.hz + r; };
    return self;
  }
  return P;
});
