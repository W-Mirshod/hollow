// The Hollow: Blood Eclipse, level 3: its rules, its creatures and what partners are told. A white city on the floor of a
// sea that stood up and never fell (the realm HollowHelion, public/helion). Its priests stopped the sun over it; now the moon
// is sliding over that stopped sun. One comes down the Pilgrims' Stair in the south, turns three great mirrors home (loud,
// and they wind back when left), and lights the lens over the altar: the sun's own light cuts the moon loose, for as long as
// somebody stays within the Wheel. Then it is day, the sea begins to fall, and there is one way: north, through the Sun Gate.
//
//   the rules    pure numbers: how the moon comes on, what can be used, how a step changes the state
//   play(o)      a run without a picture of it: the state, the creatures' minds, the frames between partners. It runs in
//                node (tests/bloodeclipse.test.js)
//   create(env)  blows, voices, words on the screen; the country is stage.js's, the bodies are story-figures.js's
//
// The Shades fear light in earnest: none sets foot where a lamp or a mirror's light falls on it (P.lightAt). The lanterns die
// with the stages, a street that a mirror woke stays lit for good, and for two breaths after each hiccup every lamp falters.
// The weeping ones move only when nobody looks. The great bell, shot or struck, draws every Shade within earshot to itself.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./helion/all.js'); require('./plain/light.js'); require('./plain/nav.js');
    module.exports = factory(require('./helion/map.js'), require('./creature-ai.js'));
  } else root.HollowBloodEclipse = factory(root.HollowHelion, root.HollowCreatureAI);
})(typeof self !== 'undefined' ? self : this, function (P, AI) {
  'use strict';
  const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const gap = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return Math.sqrt(x * x + z * z); }, dist = (a, b) => gap(a.x, a.z, b.x, b.z);
  const angle = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };
  const NOBODY = Object.freeze([]);

  /* ================================================================ where the story's things are */
  const { START, PLACES } = P;
  const MIRRORS = Object.freeze(P.MIRRORS.map((m, i) => Object.freeze({ ...m, id: i, name: ['the Bell Square mirror', 'the chapel mirror', 'the observatory mirror'][i] })));
  const ALTAR = Object.freeze({ x: PLACES.altar.x, z: PLACES.altar.z, r: PLACES.wheel.r, dais: PLACES.altar.dais }), GATE = Object.freeze({ x: PLACES.gate.x, z: PLACES.gate.z });
  // Back from the level after: just inside the gate, the whole city ahead.
  const BACK_ENTRY = Object.freeze({ x: GATE.x, z: GATE.z + 12, yaw: Math.PI });
  // Out: up the stair between the walls of water, as far as the gate's ground reaches.
  const SUN_GATE = P.GATES.find(g => g.id === 'sun'), EXIT = Object.freeze({ x: GATE.x, z: Math.max(GATE.z - SUN_GATE.deep + 4, (P.STAIR ? P.STAIR.head : -1e6) + 4) });
  const BELL = Object.freeze({ x: PLACES.bell.x, z: PLACES.bell.z, y: 5.2, r: 1.5 }), bellAt = () => P.BELL || BELL;      // (core.js says where it hangs)
  // What the game lays out, should the pages of the core not say it: boxes of ammunition, laser charges, pickups.
  const beside = (p, a, r) => [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r];
  const OWN = Object.freeze({
    supplies: Object.freeze({ ammo: Object.freeze([[-4, 396], [4, 300], [-4, 210], ...MIRRORS.flatMap(m => [beside(m, 1, 15), beside(m, 4, 17)]), beside(ALTAR, .4, 24), beside(ALTAR, 2.7, 26), beside(ALTAR, 4.6, 25), beside(PLACES.hours, 2, 30), [3, -190], [-3, -330], [3, -410]]), lasers: Object.freeze([beside(MIRRORS[1], 2.4, 18), beside(MIRRORS[2], 5.4, 19), beside(ALTAR, 3.6, 34)]) }),
    pads: Object.freeze([[14, 421, 0], [-15.5, 424, 0]].map(([x, z, yaw]) => Object.freeze({ x, z, yaw })))
  });

  // Names of places, short; else the land's own.
  const NAMED = P.LANDMARKS.filter(l => l.name && !l.quiet && !/^aqueduct/.test(l.id)), CORE = new Set([...Object.keys(PLACES), 'machines', 'wheel']), FAR = NAMED.filter(l => !CORE.has(l.id) && Math.hypot(l.x, l.z) > 560);
  const NAMES = new Map(NAMED.map(l => [l, l.name.toUpperCase()]));
  function areaAt(x, z) {
    if (gap(x, z, 0, 0) < ALTAR.r + 8) return 'THE SUN ALTAR'; if (gap(x, z, GATE.x, GATE.z) < PLACES.gate.r) return 'THE SUN GATE';
    if (Math.abs(x) < 13 && z > 100 && z < 402) return 'THE WEEPING AVENUE';
    for (let i = 0; i < NAMED.length; i++) { const l = NAMED[i]; if (gap(x, z, l.x, l.z) < l.r + 4) return NAMES.get(l); }
    const land = P.LANDS.get(P.landAt(x, z)); return land && land.name ? land.name.toUpperCase() : 'HELION';
  }
  // The town, where the dead walk in numbers; beyond it lie ten kilometres with few.
  const inTown = (x, z) => Math.abs(x) < 640 && z < 740;
  const floorAt = (x, z) => P.stairHeight ? P.stairHeight(x, z) : 0;

  /* ================================================================ the rules */
  // How far the moon has come decides the stage. The numbers of the clock, in seconds: from first contact to totality with
  // nothing done; what each mirror that is home holds it back by, and the burning lens; and back off the sun at dawn. Lit early, the
  // lens first draws the moon to itself (`rush`: so much of the way a second, until the world turns): the end is never fought by day.
  const STAGES = Object.freeze(['partial', 'deep', 'turning', 'totality', 'dawn']), STAGE_AT = Object.freeze([.34, .67, 1]);
  const ECLIPSE = Object.freeze({ time: 780, first: .02, mirror: .1, burning: .35, rush: .06, held: .015, slip: .012, dawn: 1 / 14 });
  const TURN = 9, TURN_REACH = 6, UNWIND = 34;       // a mirror: seconds for one survivor, from how near, and seconds until one that was let go has wound all the way back
  const BURN = 50;                                   // seconds the lens needs, with one survivor within the Wheel
  const DAWN = Object.freeze({ time: 26, bolts: 2.5, opens: 7 });      // seconds until it is full day; until the gate's bolts go, and it stands open
  const BLINK = 2.2;                                 // seconds every lamp falters after a hiccup
  const FEAR = .2;                                   // lamplight (P.lightAt) a Shade will not set foot in: some 5 m round a street lantern
  const SCORCH = FEAR * 1.15;                        // and what burns it: between the two it stands at the edge and waits
  const BEAM = Object.freeze({ foot: 9, flare: 30, blind: 70 });       // metres: the light at the foot of a mirror that is home; and what it does to Shades the moment it catches
  const RING = Object.freeze({ reach: 150, last: 12, again: 5 });      // the great bell: how far Shades follow it, for how long, and how soon it may be struck again
  const NOISE = Object.freeze({ shot: 75, run: 18, walk: 7, crouch: 2, drive: 45, mirror: 70, lens: 130, laser: 60 });      // metres of open ground
  const stageOf = (k, free) => free ? 4 : k >= STAGE_AT[2] ? 3 : k >= STAGE_AT[1] ? 2 : k >= STAGE_AT[0] ? 1 : 0;
  // Of the whole way, a second (below nought: back off the sun).
  const eclipseRate = (home, burning, dawn) => dawn ? -ECLIPSE.dawn : 1 / ECLIPSE.time * (1 - home * ECLIPSE.mirror) * (burning ? ECLIPSE.burning : 1);
  // Two hold the light better than one; against a whole moon it is harder.
  const burnRate = (on, totality) => on > 0 ? (on >= 2 ? 1.6 : 1) / BURN * (totality ? .7 : 1) : 0;
  const turnRate = near => near >= 2 ? 1.7 / TURN : near > 0 ? 1 / TURN : -1 / UNWIND;
  function near(list, x, z, r) { let n = 0; for (let i = 0; i < list.length; i++) if (!list[i].hidden && gap(list[i].x, list[i].z, x, z) < r) n++; return n; }
  const homeOf = st => { let n = 0; for (let i = 0; i < 3; i++) if (st.mirrors[i] >= 1) n++; return n; };
  // At a mirror's crank, and at the altar. slack: how much further a partner may seem (their place reaches the host late).
  const canTake = (m, p, slack = 0) => !!m && dist(p, m.crank || m) < 3 + slack;
  const atGate = (p, slack = 0) => gap(p.x, p.z, ALTAR.x, ALTAR.z) < ALTAR.dais + 4 + slack;
  const inWheel = p => !!p && gap(p.x, p.z, ALTAR.x, ALTAR.z) < ALTAR.r + 2;
  function noiseOf(t) {
    if (!t || t.hidden) return 0; const vx = t.vx || 0, vz = t.vz || 0; if (vx * vx + vz * vz > 81) return NOISE.drive;
    return !t.moving ? 0 : t.crouching ? NOISE.crouch : t.running ? NOISE.run : NOISE.walk;
  }
  // 'forward': through the gate and up the stair; 'back': into the dark of the arrival tower's arch, against the rockfall.
  function leaving(p, st) {
    if (st.gate >= .6 && Math.abs(p.x - EXIT.x) < SUN_GATE.half + .5 && p.z < EXIT.z) return 'forward';
    return Math.abs(p.x - PLACES.stair.x) < 2.4 && p.z > PLACES.stair.z - 1.7 && p.z < PLACES.stair.z + 8 ? 'back' : null;
  }
  // Light that burns them whatever the lamps do: at the foot of a mirror that is home.
  function inBeam(st, x, z) { for (let i = 0; i < 3; i++) if (st.mirrors[i] >= 1 && gap(x, z, MIRRORS[i].x, MIRRORS[i].z) < BEAM.foot) return true; return false; }

  // The state: first what the stones and the picture need (docs/HELION.md), then what only the rules do.
  //   engaged: this crank has been set going     lit: the lens burns     free: the sun is free, `since` so many seconds ago
  //   blink: seconds the lamps still falter      next: seconds to the next hiccup
  //   slips: hiccups so far     byMirror: the last of them came of a mirror that caught
  function initialState(seed, from = 'start') {
    const back = from === 'back', st = { k: back ? 0 : ECLIPSE.first, stage: back ? 4 : 0, dawn: back ? 1 : 0, mirrors: back ? [1, 1, 1] : [0, 0, 0], burn: back ? 1 : 0, up: {}, gate: back ? 1 : 0, bell: 999,
      seed: seed | 0 || 1, clock: 0, engaged: [false, false, false], alone: [false, false, false], lit: back, held: true, free: back, since: back ? 60 : 0, blink: 0, next: 24, slips: 0, byMirror: false };
    refit(st); return st;
  }
  // Which slabs stand now (machines.js works it out from the stage, the mirrors and the seed).
  function refit(st) { st.up = {}; if (P.slabsUp) for (const id of P.slabsUp(st.stage, st.mirrors, st.seed)) st.up[id] = true; }
  function toStage(st, s, out) { st.stage = s; refit(st); out.push({ type: 'stage', n: s }); }
  // Time slips: the moon jumps and the lamps falter. By itself late in the eclipse; and a mirror that catches holds the moon
  // back by as much, without harm to any lamp.
  function slip(st, out, by) {
    st.slips++; st.byMirror = !!by; if (!by) st.blink = BLINK;
    if (st.stage < 3) st.k = by ? Math.max(st.stage ? STAGE_AT[st.stage - 1] : 0, st.k - ECLIPSE.held) : Math.min(1, st.k + ECLIPSE.slip);
    out.push({ type: 'hiccup', n: st.slips, by: !!by });
  }
  function freed(st, out) {
    st.free = true; st.lit = true; st.burn = 1; st.since = 0; st.blink = 0; st.mirrors.fill(1); st.engaged.fill(false); st.stage = 4; refit(st); out.push({ type: 'freed' });
  }
  // One step of the rules. ctx: { dt, targets: the living survivors }. What happened is added to `out` as { type, ... }.
  function step(st, ctx, out = []) {
    const dt = ctx.dt, list = ctx.targets || NOBODY;
    st.clock += dt; st.bell = Math.min(999, st.bell + dt); st.blink = Math.max(0, st.blink - dt);
    if (st.free) {
      const was = st.gate; st.since += dt; st.dawn = Math.min(1, st.dawn + dt / DAWN.time); st.k = Math.max(0, st.k + eclipseRate(3, true, true) * dt);
      st.gate = Math.max(was, clamp01((st.since - DAWN.bolts) / DAWN.opens)); if (was < 1 && st.gate >= 1) out.push({ type: 'open' }); return out;
    }
    st.k = clamp01(st.k + (st.lit && st.stage < 2 ? ECLIPSE.rush : eclipseRate(homeOf(st), st.lit, false)) * dt);
    // A crank that was set going turns while somebody stays with it, and winds back when they go.
    for (let i = 0; i < 3; i++) {
      if (st.mirrors[i] >= 1 || !st.engaged[i]) continue;
      const by = near(list, MIRRORS[i].crank.x, MIRRORS[i].crank.z, TURN_REACH), was = st.mirrors[i], now = st.mirrors[i] = clamp01(was + turnRate(by) * dt);
      if (!by) { if (!st.alone[i]) { st.alone[i] = true; out.push({ type: 'slip', id: i }); } if (now <= 0) st.engaged[i] = st.alone[i] = false; continue; }
      st.alone[i] = false; if (now < 1) { if (Math.floor(now * 6) !== Math.floor(was * 6)) out.push({ type: 'tick', id: i }); continue; }
      st.engaged[i] = false; refit(st); out.push({ type: 'catch', id: i, n: homeOf(st) }); slip(st, out, true);
    }
    // The lens burns while somebody is within the Wheel.
    if (st.lit) {
      const on = near(list, ALTAR.x, ALTAR.z, ALTAR.r + 2), was = st.burn; st.burn = Math.min(1, was + burnRate(on, st.stage === 3) * dt);
      if (on > 0 !== st.held) { st.held = on > 0; out.push({ type: st.held ? 'hold' : 'lose' }); }
      if (st.burn >= 1) { freed(st, out); return out; }
      if (Math.floor(st.burn * 10) !== Math.floor(was * 10)) out.push({ type: 'flare' });
    }
    const s = stageOf(st.k, false); if (s > st.stage) toStage(st, s, out);
    if (st.stage >= 2 && (st.next -= dt * (st.lit ? 2 : 1)) <= 0) { st.next = rand(18, 30); slip(st, out, false); }
    return out;
  }
  // Somebody (whom canTake let) puts a crank in motion; somebody at the altar lights the lens; a shot rings the great bell.
  function take(st, i, out = []) { if (i === 0 || i === 1 || i === 2) if (!st.free && st.mirrors[i] < 1 && !st.engaged[i]) { st.engaged[i] = true; st.alone[i] = false; out.push({ type: 'turn', id: i }); } return out; }
  function light(st, out = []) { if (!st.lit && !st.free && homeOf(st) === 3) { st.lit = true; st.held = true; st.burn = 0; out.push({ type: 'lit' }); } return out; }
  function ring(st, out = []) { if (st.bell >= RING.again) { st.bell = 0; out.push({ type: 'bell' }); } return out; }

  /* ---------- who walks here ---------- */
  // Speeds in m/s, times in seconds. blow: when the arm lands, and when it is over.
  const SHADE = Object.freeze({ name: 'A Shade', hp: 4.5, walk: 1.5, hunt: 5.1, circle: 2.3, reach: 1.45, stand: 1.3, damage: 22, cooldown: 1.25, radius: .4, height: 2.3, head: 2.05, vision: 26, hearing: 1, burn: 2.5, scorch: 1.1, dawn: .5, rise: 1.8, blow: Object.freeze([.5, 1.1]), line: 'A Shade pulled you down into the long shadows.' });
  const ECLIPSED = Object.freeze({ name: 'The Eclipsed', hp: 70, speed: 3.3, rage: 4.4, reach: 2.6, stand: 2.35, damage: 52, cooldown: 1.8, radius: .75, height: 3.4, head: 2.95, down: 22, laser: 25, falls: 5, rise: 2.5, blow: Object.freeze([.7, 1.6]), line: 'The Eclipsed put out your light.' });
  const MOURNER = Object.freeze({ name: 'The Mourner', speed: 3.9, fast: 5.2, reach: 1.3, damage: 34, cooldown: 1.4, turns: 1.3, weeps: 4, radius: .4, height: 2.2, head: 1.95, reform: 24, skip: 2.6, near: 70, line: 'The Mourner wept over you until your light went out.' });
  const KINDS = Object.freeze({ shade: SHADE, eclipsed: ECLIPSED }), KIND_IDS = Object.keys(KINDS);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'search', 'attack', 'burn', 'down', 'descend', 'gone']), POSES = 4;
  // How many at once. want: Shades round one survivor in town by the stage (and `more` while the lens burns); far out in the
  // country; the run at dawn. woke: weeping ones by the stage.
  const MANY = Object.freeze({ solo: 12, coop: 18, few: 8, fewCoop: 12, want: Object.freeze([4, 6, 8, 9]), more: 4, out: Object.freeze([0, 1, 1, 2]), run: 5, woke: Object.freeze([1, 2, 4, 6]), late: 3, stones: 12 });
  const FIRST = 20;                                  // seconds of quiet for whoever has just arrived

  /* ---------- the weeping ones' places ---------- */
  // Those of the avenue stand on their plinths (P.STATUES). A few more have wandered: to the mirrors, up the last street, and
  // out into the country, to its landmarks. Their exact ground is looked for when somebody first comes near.
  function plinths() {
    const all = (P.STATUES || NOBODY).map(s => ({ x: s.x, z: s.z, yaw: s.yaw, y: s.y || 0, sure: true })), put = (x, z, tx, tz) => { if (!all.some(s => gap(s.x, s.z, x, z) < 9)) all.push({ x, z, yaw: Math.atan2(tx - x, tz - z), y: 0, sure: false }); };
    for (const m of MIRRORS) for (const a of [.9, 3.1, 5]) { const [x, z] = beside(m, a + m.id, 19); put(x, z, m.x, m.z); }
    for (const a of [.8, 2.5, 4.4]) { const [x, z] = beside(PLACES.hours, a, 34); put(x, z, PLACES.hours.x, PLACES.hours.z); }
    for (let k = 0; k < 6; k++) put(k & 1 ? 8.6 : -8.6, -136 - k * 46, 0, -136 - k * 46);
    for (const [i, l] of FAR.entries()) for (const a of i % 3 ? [i * 2.4] : [i * 2.4, i * 2.4 + 2.6]) { const [x, z] = beside(l, a, l.r * .8 + 5); put(x, z, l.x, l.z); }
    return all;
  }

  /* ================================================================ a run of it, without a picture */
  // Everything here is said to whoever shows it through o, all of it optional:
  //   moment(ev, quiet)   something happened (step, take, light and ring say what; and of the creatures: 'rise' 'hiss' 'ash'
  //                       'tear' 'stone' 'crumble' 'behind', and 'boss' with what: come, lands, roar, down, up, gone)
  //   born(e), gone(e)    a Shade or the Eclipsed came or went
  //   voice(kind, cue, x, y, z, volume), low() (a weak machine), scares() (may the level frighten on its own?)
  //   point(x, z)         what a creature keeps its place in         kill(e)  one that this machine had shot is dead on the host
  const LOST = 92, CAMP_LOST = 210;                  // metres from everybody at which one of them is given up; and one of a landmark's own
  const MOST = 20;                                   // bodies a frame carries at most
  // How near a wall one of them comes: the field (P.nav) leads through whatever a man's hips pass, so shoulders may brush.
  const girth = r => r > .5 ? .74 : .27;

  // Their way over the ground: whoever hunts within the field's reach walks it, round everything; one that only goes about, or
  // is on its way from far off, feels its way, straight on and along whatever is met.
  function guide(world) {
    const nav = P.nav(world), way = { x: 0, z: 0, far: 0 }, to = { x: 0, z: 0 };
    return {
      nav,
      steer(e, x, z, r, hunting, dt) {
        const dx = x - e.pos.x, dz = z - e.pos.z, d = Math.sqrt(dx * dx + dz * dz);
        // (taken up well inside the field's edge and kept up to it: the way round a wall may first lead outward)
        e.led = !!hunting && Math.max(Math.abs(dx), Math.abs(dz)) < nav.reach - (e.led ? 1 : 8);
        if (e.led) { to.x = x; to.z = z; nav.steer(e.pos, to, r, way); if (way.far < Infinity) return way; }
        if ((e.feelT -= dt) > 0 && gap(e.feelX, e.feelZ, e.pos.x, e.pos.z) > .5) { way.x = e.feelX; way.z = e.feelZ; return way; }
        const go = Math.min(d, 2.4), a = Math.atan2(dx, dz); e.feelT = .25; way.x = x; way.z = z;
        for (let i = 0; i < 12; i++) {
          const turn = Math.ceil(i / 2) * .5 * (i % 2 === e.side ? 1 : -1), nx = e.pos.x + Math.sin(a + turn) * go, nz = e.pos.z + Math.cos(a + turn) * go;
          if (!nav.open(nx, nz, r) || !nav.open((nx + e.pos.x) / 2, (nz + e.pos.z) / 2, r)) continue;
          if (i > 2) e.side = turn > 0 ? i % 2 : 1 - i % 2; way.x = nx; way.z = nz; break;
        }
        e.feelX = way.x; e.feelZ = way.z; return way;
      }
    };
  }

  function play(o = {}) {
    const bodies = [], stones = [], awake = [], foes = [], EV = [], camps = FAR.map(l => ({ x: l.x, z: l.z, r: l.r, met: false })), shots = new Map(), dealt = new Map(), applied = new Map(), RULE = { dt: 0, targets: NOBODY };
    const say = (e, cue, volume) => { if (o.voice) o.voice(e.voiceKind, cue, e.pos.x, e.stats.head, e.pos.z, volume, e.type); }, tell = (ev, quiet = false) => { if (o.moment) o.moment(ev, quiet); };
    let world = null, way = null, nav = null, machines = null, st = initialState(1), host = true, players = 1, rush = 1, targets = NOBODY, boss = null, baseline = false, fresh = true, entered = 'start';
    let frameN = 0, nextId = 1, clock = 0, noiseT = 0, spawnT = 0, wakeT = 0, campT = 0, waveA = 0, behindT = 60, behindN = 0;
    const keyOf = t => t.id || (t.local ? 'me' : 'x');
    // The great bell as a shot meets it: it bleeds nothing and never dies.
    const GREAT = { id: 0, type: 'bell', kind: 'bell', bell: true, eclipse: true, stats: { name: 'The Great Bell', damage: 0, head: 9, radius: 1.5, height: 3.4 }, pos: o.point ? o.point(BELL.x, BELL.z) : { x: BELL.x, y: 0, z: BELL.z }, state: 'hang', dead: false, yaw: 0 };
    const cap = () => { const low = o.low && o.low(); return players > 1 ? low ? MANY.fewCoop : MANY.coop : low ? MANY.few : MANY.solo; };
    function nearestTo(p) { let d = Infinity; for (let i = 0; i < targets.length; i++) d = Math.min(d, dist(targets[i], p)); return d; }
    const upright = e => e.state !== 'down' && e.state !== 'gone';
    function count(type) { let n = 0; for (let i = 0; i < bodies.length; i++) if (bodies[i].type === type && upright(bodies[i])) n++; return n; }

    /* ---------- light, and who looks ---------- */
    // Lamplight on a point, as the Shades feel it: none at all while the lamps falter.
    const lamplight = (x, z) => st.blink > 0 ? 0 : P.lightAt(world, x, z);
    const bright = (x, z) => inBeam(st, x, z) || lamplight(x, z) > FEAR;
    const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, sees = (ax, az, bx, bz) => { _a.x = ax; _a.z = az; _b.x = bx; _b.z = bz; return nav.sees(_a, _b, 1.4); };
    // Does anybody see something as wide as a statue there? (one whose shoulder shows is seen)
    function observed(p, reach = 90) {
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i], d = dist(t, p); if (t.hidden || d > reach) continue; if (d < 1) return true; if (AI.outOfView(t.x, t.z, t.yaw || 0, p.x, p.z)) continue;
        if (sees(t.x, t.z, p.x, p.z)) return true; const sx = (p.z - t.z) / d * .5, sz = (t.x - p.x) / d * .5; if (sees(t.x, t.z, p.x + sx, p.z + sz) || sees(t.x, t.z, p.x - sx, p.z - sz)) return true;
      }
      return false;
    }
    const room = (p, r) => world.clear(p.x, p.z, r) && nav.open(p.x, p.z, r) && floorAt(p.x, p.z) === 0;

    /* ---------- a Shade or the Eclipsed comes, changes, goes ---------- */
    function spawn(type, x, z, state = 'rise', id = nextId++) {
      const K = KINDS[type], e = { id, type, kind: 'warden', voiceKind: 'warden', eclipse: true, ossuary: true, boss: type === 'eclipsed', stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height }, deathLine: K.line,
        pos: o.point ? o.point(x, z) : { x, y: 0, z }, yaw: rand(0, TAU), hp: K.hp, max: K.hp, state: '', t: 0, dead: false, attackN: 0, seenAttack: 0, struck: false, cool: 1, voiceT: rand(2, 6), hitAt: -9, owed: 0, still: false,
        prey: null, eyeT: 0, lost: 99, heard: false, hx: 0, hz: 0, goal: false, gx: x, gz: z, wanderT: 0, home: null, lure: 0, light: 0, beam: false, lightT: 0, edgeT: 0, held: false, holdT: 0, ex: 0, ez: 0, awayT: 0,
        led: false, side: id & 1, feelT: 0, feelX: x, feelZ: z, stuck: 0, tx: x, tz: z, tyaw: 0, vx: 0, vz: 0, age: 0 };
      bodies.push(e); if (e.boss) boss = e; if (o.born) o.born(e); enter(e, state); return e;
    }
    // Every change of what one of them does goes through here, on the host and on whoever is shown it.
    function enter(e, state) {
      if (e.state === state) return; const was = e.state, x = e.pos.x, z = e.pos.z; e.state = state; e.t = 0; e.struck = false; e.dead = state === 'down' || state === 'gone';
      if (e.boss) {
        if (state === 'descend') { say(e, 'howl', 1); tell({ type: 'boss', what: 'come', x, z, again: !!was }); } else if (state === 'down') { say(e, 'death', 1); tell({ type: 'boss', what: 'down', x, z }); }
        else if (state === 'rise') { say(e, 'wake', 1); tell({ type: 'boss', what: 'up', x, z }); } else if (state === 'gone') { say(e, 'death', 1); tell({ type: 'boss', what: 'gone', x, z }); } else if (was === 'descend') tell({ type: 'boss', what: 'lands', x, z }); else if (state === 'attack') say(e, 'attack', 1);
      } else if (state === 'rise') { say(e, 'wake', .6); tell({ type: 'rise', x, z }); } else if (state === 'burn') { say(e, 'scream', .7); tell({ type: 'hiss', x, z }); }
      else if (state === 'down') { say(e, 'death', .9); if (was === 'burn' || st.free) tell({ type: 'ash', x, z }); } else if (state === 'attack') say(e, 'attack', 1); else if (state === 'hunt' && (was === 'roam' || was === 'search')) say(e, 'scream', .85);
    }
    function drop(i) { const e = bodies[i]; bodies.splice(i, 1); if (e === boss) boss = null; if (o.gone) o.gone(e); }
    const clear = () => { while (bodies.length) drop(bodies.length - 1); for (const s of awake) rest(s); awake.length = 0; };

    // Where one may come up, `from` to `to` metres round a place (toward: only on that side of it): out of a grave in the salt,
    // out of the shadow behind a column, or simply out of the ground. In the dark, never close to anybody, and where nobody
    // looks if that can be had.
    function comeUp(x, z, from, to, r, toward, dark = true) {
      let best = -1, found = null;
      for (let i = 0; i < 14 && best < 3; i++) {
        const a = toward === undefined ? rand(0, TAU) : toward + rand(-.9, .9), d = rand(from, to), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, g = world.grave(px, pz, 9), c = g ? null : columnBy(px, pz, r);
        const p = g ? { x: g[0], z: g[1] } : c || world.resolve({ x: px, z: pz }, r); if (nearestTo(p) < Math.min(14, from) || !room(p, r) || dark && !st.free && bright(p.x, p.z)) continue;
        const score = (g ? 1 : c ? .8 : 0) + (observed(p, 60) ? 0 : 2); if (score > best) { best = score; found = p; }
      }
      return found;
    }
    // The foot of the shadow of a column near a point (the sun stands in the north, so shadows fall south).
    function columnBy(x, z, r) {
      const b = world.at(x, z), s = b.solids; let best = 64, at = null;
      for (let k = 0; k < s.length; k += 9) { const w = s[k + 2]; if (w < .3 || w > 2.4 || s[k + 7] > .5 || s[k + 8] < 3) continue; const cx = b.x0 + s[k], cz = b.z0 + s[k + 1] + w + r + .5, d = (cx - x) ** 2 + (cz - z) ** 2; if (d < best) { best = d; at = { x: cx, z: cz }; } }
      return at;
    }
    function riser(x, z, from, to, toward) { if (count('shade') >= cap()) return null; const p = comeUp(x, z, from, to, SHADE.radius, toward); return p && spawn('shade', p.x, p.z); }

    /* ---------- how many, and where ---------- */
    function direct(dt) {
      // Whom everybody has left behind is not there any more, once nobody can see it go.
      for (let i = bodies.length - 1; i >= 0; i--) {
        const e = bodies[i]; if (e.boss) { if (e.state === 'gone' && e.t > 3) drop(i); continue; } if (e.state === 'down') { if (e.t > 4.5) drop(i); continue; }
        const d = nearestTo(e.pos), far = e.home ? CAMP_LOST : LOST; if (d > far && (d > far + 60 || !observed(e.pos, 200))) drop(i);
      }
      if (!targets.length || st.clock < FIRST && entered === 'start' && !st.free) return;
      if ((spawnT -= dt) <= 0) {
        // the survivor with the fewest about them
        let t = null, about = 1e9; for (const q of targets) { let n = 0; for (const e of bodies) if (!e.boss && upright(e) && dist(e.pos, q) < LOST) n++; if (n < about) { about = n; t = q; } }
        const town = inTown(t.x, t.z), s = Math.min(3, st.stage), burning = st.lit && !st.free;
        spawnT = (st.free ? 2.6 : burning ? 3.4 : !town ? rand(50, 85) : s === 0 ? 9 : 6.5) / Math.sqrt(players);
        if (st.free) {
          // The run: they come out of the ground beside whoever runs, and the day eats them as they come.
          if (st.since > 4 && entered === 'start' && town && t.z < 90 && about < MANY.run + players - 1) riser(t.x, t.z, 17, 34, Math.atan2(GATE.x - t.x, GATE.z - t.z) + rand(-.5, .5));
        } else if (about < (town ? MANY.want[s] + (burning && inWheel(t) ? MANY.more : 0) : MANY.out[s])) {
          // While the lens burns they come wave on wave, each from another side.
          // Whoever is on the move mostly meets them ahead; those left behind would never be seen again.
          if (burning) waveA += 2.1; const n = burning ? 1 + (players > 1) + (Math.random() < .4) : 1, side = burning ? waveA : t.moving && Math.random() < .65 ? (t.yaw || 0) + Math.PI : undefined; for (let k = 0; k < n; k++) riser(t.x, t.z, 24, burning ? 48 : 52, side);
        }
      }
      // Something keeps each landmark far out; it is there when somebody comes, and there again another time.
      if ((campT -= dt) <= 0) {
        campT = .6; if (st.free) return; if (spawnT > 13) for (const t of targets) if (inTown(t.x, t.z)) spawnT = 13;
        for (const c of camps) { const d = nearestTo(c); if (c.met) { if (d > c.r + 420) c.met = false; continue; } if (d > c.r + 75) continue; c.met = true; for (let n = 1 + (st.stage > 0) + (players > 1); n > 0; n--) { const e = riser(c.x, c.z, 3, c.r + 6); if (e) { e.home = c; if (nearestTo(e.pos) > 45) enter(e, 'roam'); } } }
      }
    }

    /* ---------- how they go ---------- */
    const face = (e, x, z, k) => { e.yaw = angle(e.yaw, Math.atan2(x - e.pos.x, z - e.pos.z), Math.min(1, k)); };
    // A step toward a point. fears: not a foot into the light: it looks a stride ahead, and where that is bright goes along the
    // edge instead, now one way round, now the other.
    function walk(e, x, z, speed, dt, K, hunting, fears) {
      const to = way.steer(e, x, z, K.radius, hunting, dt), dx = to.x - e.pos.x, dz = to.z - e.pos.z, d = Math.sqrt(dx * dx + dz * dz); if (d < .05) return 0; let ux = dx / d, uz = dz / d, go = Math.min(d, speed * dt);
      if (fears) {
        if ((e.edgeT -= dt) <= 0) { e.edgeT = .12; edge(e, ux, uz, x, z, K.radius); }
        if (e.held) { if ((e.holdT -= dt) < 0) { e.holdT = rand(3, 7); e.side = 1 - e.side; } if (e.ex === 0 && e.ez === 0) { e.still = true; face(e, x, z, dt * 6); return 0; } ux = e.ex; uz = e.ez; go = Math.min(speed, K.circle * rush) * dt; }
      }
      const ox = e.pos.x, oz = e.pos.z; e.pos.x += ux * go; e.pos.z += uz * go;
      for (let i = 0; i < bodies.length; i++) { const q = bodies[i]; if (q === e || !upright(q) || !e.stats) continue; const ax = e.pos.x - q.pos.x, az = e.pos.z - q.pos.z, a = Math.sqrt(ax * ax + az * az), min = (q.stats.radius + K.radius) * .9; if (a < min && a > 1e-4) { e.pos.x += ax / a * (min - a) * .5; e.pos.z += az / a * (min - a) * .5; } }
      world.resolve(e.pos, girth(K.radius)); if (machines) machines.push(e.pos, girth(K.radius)); e.pos.y = floorAt(e.pos.x, e.pos.z);
      const moved = gap(e.pos.x, e.pos.z, ox, oz); e.stuck = moved < go * .2 ? e.stuck + dt : 0; if (e.stuck > 1.6) { e.stuck = 0; e.side = 1 - e.side; e.feelT = 0; e.goal = false; }
      if (e.held && hunting) face(e, x, z, dt * 6); else face(e, ox + ux * 4, oz + uz * 4, dt * 7); return moved;
    }
    const EDGE = 1.15, ROUND = [.6, 1.05, 1.5, 1.95];
    function edge(e, ux, uz, x, z, r) {
      const ax = e.pos.x + ux * EDGE, az = e.pos.z + uz * EDGE; if (!bright(ax, az)) { e.held = false; return; }
      if (!e.held) { e.held = true; e.holdT = rand(3, 7); } e.ex = e.ez = 0; const a = Math.atan2(x - e.pos.x, z - e.pos.z);
      for (let k = 0; k < 8; k++) { const turn = ROUND[k & 3] * ((k < 4) === (e.side === 1) ? 1 : -1), sx = Math.sin(a + turn), sz = Math.cos(a + turn), px = e.pos.x + sx * EDGE, pz = e.pos.z + sz * EDGE; if (!nav.open(px, pz, r) || bright(px, pz)) continue; if (k > 3) e.side = 1 - e.side; e.ex = sx; e.ez = sz; return; }
    }
    // Caught in the light it makes for the dark, wherever that is nearest.
    function flee(e, dt) {
      if ((e.edgeT -= dt) <= 0) {
        e.edgeT = .25; let best = 1e9; e.ex = e.ez = 0; const a0 = rand(0, TAU);
        for (let ring = 2.4; ring < 9 && best > FEAR; ring *= 1.7) for (let k = 0; k < 8; k++) { const a = a0 + k * TAU / 8, sx = Math.sin(a), sz = Math.cos(a), x = e.pos.x + sx * ring, z = e.pos.z + sz * ring; if (!nav.open(x, z, SHADE.radius) || !nav.open(e.pos.x + sx, e.pos.z + sz, SHADE.radius)) continue; const l = (inBeam(st, x, z) ? 3 : 0) + lamplight(x, z) + ring * .001; if (l < best) { best = l; e.ex = sx; e.ez = sz; } }
      }
      e.pos.x += e.ex * SHADE.hunt * rush * dt; e.pos.z += e.ez * SHADE.hunt * rush * dt; world.resolve(e.pos, girth(SHADE.radius)); face(e, e.pos.x + e.ex, e.pos.z + e.ez, dt * 8);
    }

    /* ---------- what goes on in a Shade ---------- */
    // The nearest it can see; kept by name, since the list of survivors is a new one every frame.
    function look(e, vision) {
      let best = null, bd = Infinity;
      for (let i = 0; i < targets.length; i++) { const t = targets[i], d = dist(t, e.pos); if (d >= bd || t.hidden || d > vision * (t.crouching ? .5 : 1)) continue; if (d < 2.5 || sees(e.pos.x, e.pos.z, t.x, t.z)) { best = t; bd = d; } }
      e.prey = best ? keyOf(best) : null;
    }
    function preyOf(e) { if (e.prey !== null) for (let i = 0; i < targets.length; i++) if (keyOf(targets[i]) === e.prey) return targets[i]; return null; }
    function strike(e, K) { if (!e.struck && e.t > K.blow[0]) { e.struck = true; e.attackN++; } return e.t > K.blow[1]; }
    function shade(e, dt) {
      const K = SHADE; e.t += dt; e.cool -= dt; e.voiceT -= dt; e.still = false; if (e.state === 'down') return;
      if (e.state === 'rise') { if (e.t > K.rise) enter(e, 'roam'); return; }
      if (st.free) { e.hp -= K.dawn * dt * (e.state === 'burn' ? 4 : 1); if (e.hp <= 0) { enter(e, 'down'); return; } if (e.state === 'burn') { flee(e, dt); if (e.t > 1.5) enter(e, 'search'); return; } }
      else {
        if ((e.lightT -= dt) <= 0) { e.lightT = .12; e.beam = inBeam(st, e.pos.x, e.pos.z); e.light = e.beam ? 9 : lamplight(e.pos.x, e.pos.z); }
        if (e.light > SCORCH || e.state === 'burn' && e.t < .5) { e.hp -= (e.beam ? K.burn : K.scorch) * dt; if (e.hp <= 0) { enter(e, 'burn'); enter(e, 'down'); return; } if (e.state !== 'burn') { enter(e, 'burn'); e.edgeT = 0; } flee(e, dt); return; }
        if (e.state === 'burn') { enter(e, 'search'); e.lost = 0; }
      }
      if ((e.eyeT -= dt) <= 0) { e.eyeT = .2; look(e, K.vision); }
      const prey = preyOf(e), pd = prey ? dist(prey, e.pos) : Infinity;
      if (e.state === 'attack') { if (prey) face(e, prey.x, prey.z, dt * 5); if (strike(e, K)) { enter(e, prey ? 'hunt' : 'search'); e.cool = K.cooldown; } return; }
      // The great bell: nothing else matters to it, unless one stands in its very way.
      if (e.lure > 0) {
        e.lure -= dt; const b = bellAt(), a = e.id * 2.4, x = b.x + Math.sin(a) * 4, z = b.z + Math.cos(a) * 4;
        if (!(pd < 3)) { if (e.state !== 'search') enter(e, 'search'); e.gx = x; e.gz = z; e.goal = true; e.lost = 0; if (gap(x, z, e.pos.x, e.pos.z) < 1.6) { e.still = true; face(e, b.x, b.z, dt * 4); } else walk(e, x, z, K.hunt * rush, dt, K, true, true); return; }
      }
      // Sight first, then sound.
      if (prey) { e.gx = prey.x; e.gz = prey.z; e.goal = true; e.lost = 0; if (e.state !== 'hunt') enter(e, 'hunt'); }
      else { e.lost += dt; if (e.heard) { e.gx = e.hx; e.gz = e.hz; e.goal = true; e.lost = 0; if (e.state === 'roam') enter(e, 'search'); } else if (e.state === 'hunt') enter(e, 'search'); if (e.state === 'search' && (e.lost > 11 || gap(e.gx, e.gz, e.pos.x, e.pos.z) < 1.3)) { enter(e, 'roam'); e.goal = false; } }
      e.heard = false;
      if (e.voiceT <= 0) { e.voiceT = rand(5, 10); say(e, e.state === 'roam' ? 'moan' : 'growl', .6); }
      if (prey && pd < K.reach && e.cool <= 0) { enter(e, 'attack'); return; }
      if (prey && pd < K.stand) { face(e, prey.x, prey.z, dt * 8); return; }   // near enough to strike: it waits there, not inside you
      if (e.state === 'roam' && ((e.wanderT -= dt) <= 0 || !e.goal || gap(e.gx, e.gz, e.pos.x, e.pos.z) < 1.5)) stroll(e);
      walk(e, e.gx, e.gz, (e.state === 'hunt' ? K.hunt * (st.stage === 3 ? 1.12 : 1) : e.state === 'search' ? K.hunt * .7 : K.walk) * rush, dt, K, e.state !== 'roam', !st.free);
    }
    // About, and by and by nearer to somebody; one of a landmark's own round that.
    function stroll(e) {
      let near = null, nd = Infinity; for (let i = 0; i < targets.length; i++) { const d = dist(targets[i], e.pos); if (d < nd) { nd = d; near = targets[i]; } }
      const h = e.home, pull = h || !near || nd < 18 ? 0 : Math.min(1, 10 / nd); _b.x = h ? h.x + rand(-1, 1) * h.r * .8 : e.pos.x + rand(-14, 14) + (near ? (near.x - e.pos.x) * pull : 0); _b.z = h ? h.z + rand(-1, 1) * h.r * .8 : e.pos.z + rand(-14, 14) + (near ? (near.z - e.pos.z) * pull : 0);
      const p = world.resolve(_b, SHADE.radius); e.gx = p.x; e.gz = p.z; e.goal = true; e.wanderT = rand(8, 15);
    }

    /* ---------- the Eclipsed ---------- */
    // It floats, it does not stop, light is nothing to it, and it only falls for a while.
    function eclipsed(e, dt) {
      const K = ECLIPSED; e.t += dt; e.cool -= dt; e.voiceT -= dt; if (e.state === 'gone') return; if (st.free) { enter(e, 'gone'); return; }
      if (e.state === 'descend') { if (e.t > K.falls) enter(e, 'hunt'); return; }
      if (e.state === 'down') { if (e.t > K.down) { e.hp = e.max; enter(e, 'rise'); } return; }
      if (e.state === 'rise') { if (e.t > K.rise) enter(e, 'hunt'); return; }
      let t = null, d = Infinity; for (let i = 0; i < targets.length; i++) { const q = targets[i], n = dist(q, e.pos); if (!q.hidden && n < d) { d = n; t = q; } } if (!t) return;
      if (e.state === 'attack') { if (strike(e, K)) { enter(e, 'hunt'); e.cool = K.cooldown; } return; }
      if (d < K.reach && e.cool <= 0) { face(e, t.x, t.z, 1); enter(e, 'attack'); return; }
      // Whoever leaves it far behind finds that it has gone back into the sun, and comes down again nearer.
      e.awayT = d > 58 ? e.awayT + dt : 0;
      if (e.awayT > 9) { e.awayT = 4; const p = comeUp(t.x, t.z, 24, 42, K.radius, undefined, false); if (p) { e.pos.x = e.tx = p.x; e.pos.z = e.tz = p.z; e.awayT = 0; e.led = false; e.state = 'gone'; enter(e, 'descend'); return; } }
      // (it stops at arm's length: any nearer and one would see nothing but its robe)
      if (d > K.stand || !sees(e.pos.x, e.pos.z, t.x, t.z)) walk(e, t.x, t.z, (e.hp < e.max / 2 ? K.rage : K.speed) * rush, dt, K, true, false); face(e, t.x, t.z, dt * 4);
      if (e.voiceT <= 0) { e.voiceT = rand(4, 8); const roars = Math.random() < .5; say(e, roars ? 'howl' : 'growl', 1); if (roars) tell({ type: 'boss', what: 'roar', x: e.pos.x, z: e.pos.z }); }
    }

    /* ---------- the weeping ones ---------- */
    function carve() {
      stones.length = 0; awake.length = 0;
      for (const [i, home] of plinths().entries()) stones.push({ i, id: 5000 + i, type: 'mourner', kind: 'shrieker', voiceKind: 'shrieker', eclipse: true, ossuary: true, stats: { name: MOURNER.name, damage: MOURNER.damage, head: MOURNER.head, radius: MOURNER.radius, height: MOURNER.height }, deathLine: MOURNER.line, state: 'stone',
        home, ready: home.sure, awake: false, pos: o.point ? o.point(home.x, home.z) : { x: home.x, y: 0, z: home.z }, yaw: home.yaw, pose: i * 7 % POSES, crumbled: 0, dead: false, attackN: 0, seenAttack: 0, cool: 0, seen: true, wasSeen: true, lurkT: 0, moved: 0, awayT: 0, lookT: 0, goal: false,
        led: false, side: i & 1, feelT: 0, feelX: 0, feelZ: 0, stuck: 0, edgeT: 0, held: false, tx: home.x, tz: home.z, tyaw: home.yaw });
      for (const s of stones) stand(s);
    }
    const stand = s => { s.pos.y = gap(s.pos.x, s.pos.z, s.home.x, s.home.z) < .7 ? s.home.y : floorAt(s.pos.x, s.pos.z); };
    // Its ground, looked for when somebody first comes near: free, and the same on every machine.
    function settle(s) { const p = world.resolve({ x: s.home.x, z: s.home.z }, .55); s.ready = true; if (gap(p.x, p.z, s.home.x, s.home.z) > 6) { s.crumbled = 1e6; return; } s.home.x = s.pos.x = s.tx = p.x; s.home.z = s.pos.z = s.tz = p.z; }
    function wake(s) { if (s.awake) return; s.awake = true; s.awayT = 0; s.wasSeen = true; s.cool = .6; awake.push(s); tell({ type: 'tear', x: s.pos.x, y: s.pos.y + MOURNER.head, z: s.pos.z, id: s.i }); }
    function rest(s) { s.awake = false; s.crumbled = s.crumbled > 1e5 ? s.crumbled : 0; s.dead = false; s.lurkT = 0; s.pos.x = s.tx = s.home.x; s.pos.z = s.tz = s.home.z; s.yaw = s.tyaw = s.home.yaw; stand(s); }
    function sleep(s) { const i = awake.indexOf(s); if (i >= 0) awake.splice(i, 1); rest(s); }
    const wokeMost = () => Math.min(MANY.stones, st.free ? MANY.late : MANY.woke[Math.min(3, st.stage)] + (players - 1));
    function upStones() { let n = 0; for (let i = 0; i < awake.length; i++) if (!(awake[i].crumbled > 0)) n++; return n; }
    function stir(dt) {
      if ((wakeT -= dt) > 0) return; wakeT = .5; const may = targets.length > 0 && (st.clock > FIRST || st.free) && upStones() < wokeMost(); let pick = null, best = 1e9;
      for (let i = 0; i < stones.length; i++) {
        const s = stones[i]; if (!s.ready) { if (nearestTo(s.home) < 170) settle(s); continue; } if (s.awake || s.crumbled > 0 || !may) continue;
        const d = nearestTo(s.pos); if (d > 46 || d < 9) continue; const score = d + rand(0, 26); if (score < best && !observed(s.pos)) { best = score; pick = s; }
      }
      if (pick) { wake(pick); wakeT = rand(2.5, 5); }
    }
    function mourn(s, dt, skip) {
      const K = MOURNER; s.cool -= dt; if (s.crumbled > 0) { s.crumbled -= dt; if (s.crumbled <= 0) { s.crumbled = 0; if (st.free || !observed(s.home)) sleep(s); else s.crumbled = 1; } return; }
      const d = nearestTo(s.pos);
      // (from far off it is only looked at now and then)
      if (d > K.near) { if ((s.awayT += dt) > 6 && !observed(s.pos, 160) && !observed(s.home, 160)) sleep(s); return; } s.awayT = 0;
      if (d > 30 && (s.lookT -= dt) > 0 && s.seen) return; s.lookT = .1; s.seen = observed(s.pos); if (s.seen) { s.wasSeen = true; return; }
      // Put behind somebody it stands there a few breaths first, so that they can hear it and turn.
      if (s.lurkT > 0) { s.lurkT -= dt; return; }
      let t = null, td = Infinity; for (let i = 0; i < targets.length; i++) { const q = targets[i], n = dist(q, s.pos); if (!q.hidden && n < td) { td = n; t = q; } } if (!t) return;
      if (s.wasSeen) { s.wasSeen = false; s.pose = (s.pose + 1 + (Math.random() * (POSES - 1) | 0)) % POSES; }
      if (td < K.reach) { face(s, t.x, t.z, 1); if (s.cool <= 0) { s.cool = K.cooldown; s.lurkT = K.weeps; s.attackN++; for (let i = 0; i < awake.length; i++) if (awake[i] !== s && gap(awake[i].pos.x, awake[i].pos.z, t.x, t.z) < 4) awake[i].cool = Math.max(awake[i].cool, K.turns); } return; }   // (it weeps a while over whom it struck; and never two at a time)
      const speed = (st.stage >= 2 ? K.fast : K.speed) * rush; let left = skip || speed * dt, moved = 0; while (left > 1e-3 && dist(t, s.pos) > K.reach * .9) { const part = Math.min(left, .5); moved += walk(s, t.x, t.z, part / dt, dt, K, true, false); left -= part; }
      for (let i = 0; i < awake.length; i++) { const q = awake[i]; if (q === s || q.crumbled > 0) continue; const x = s.pos.x - q.pos.x, z = s.pos.z - q.pos.z, a = Math.sqrt(x * x + z * z); if (a < .8 && a > 1e-4) { s.pos.x += x / a * (.8 - a); s.pos.z += z / a * (.8 - a); world.resolve(s.pos, girth(K.radius)); } }
      face(s, t.x, t.z, 1); stand(s); if ((s.moved += moved) > 1.6) { s.moved = 0; tell({ type: 'stone', x: s.pos.x, z: s.pos.z, id: s.i }); }
    }
    function crumble(s, secs) { if (s.crumbled > 0) return; if (!s.awake) wake(s); s.crumbled = secs; s.dead = true; tell({ type: 'crumble', x: s.pos.x, z: s.pos.z }); }
    // Behind you: now and then one of the far ones is simply there, a few metres behind somebody's back, its face to them.
    function behindYou(dt, force = false) {
      if (!force && ((behindT -= dt) > 0 || st.free || st.stage < 1 || o.scares && !o.scares()) || !targets.length) return false;
      const t = targets[Math.random() * targets.length | 0]; behindT = 8; if (t.hidden || !force && awake.some(s => !(s.crumbled > 0) && dist(s.pos, t) < 10)) return false;
      const some = stones.filter(s => s.ready && !(s.crumbled > 0) && dist(s.pos, t) > 12 && !observed(s.pos, 200)), s = some.sort((a, b) => b.awake - a.awake || dist(a.pos, t) - dist(b.pos, t))[0]; if (!s) return false;
      for (const [x, z] of AI.behindSpots(t.x, t.z, t.yaw || 0, frameN + behindN)) {
        const p = world.resolve({ x, z }, MOURNER.radius); if (dist(p, t) < 4.5 || !room(p, MOURNER.radius) || !AI.inPlainSight(sees, t.x, t.z, p.x, p.z, .6) || observed(p)) continue;
        wake(s); s.pos.x = s.tx = p.x; s.pos.z = s.tz = p.z; s.yaw = s.tyaw = Math.atan2(t.x - p.x, t.z - p.z); s.wasSeen = true; s.lurkT = rand(3.5, 5); s.moved = 0; behindN++; stand(s); behindT = rand(70, 120); tell({ type: 'behind', near: t, x: p.x, z: p.z }); return true;
      }
      return false;
    }

    /* ---------- what the story wakes ---------- */
    function noise(x, z, r) { for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (!e.boss && gap(x, z, e.pos.x, e.pos.z) < r * SHADE.hearing) { e.heard = true; e.hx = x; e.hz = z; } } }
    // The host's (or theirs who play alone): the noise a thing makes, who comes for it, and what light does to them.
    function answer(ev) {
      const t = ev.type, m = ev.id !== undefined && t !== 'bell' ? MIRRORS[ev.id] : null;
      if (t === 'turn' || t === 'tick') { noise(m.crank.x, m.crank.z, NOISE.mirror); if (t === 'turn' || Math.random() < .4 + .12 * st.stage) riser(m.x, m.z, 22, 42); }
      else if (t === 'catch') { spawnT = Math.max(spawnT, 5); for (const e of bodies) if (!e.boss && upright(e)) { const d = dist(e.pos, m); if (d < BEAM.flare) { enter(e, 'burn'); e.hp = 0; enter(e, 'down'); } else if (d < BEAM.blind) enter(e, 'burn'); } }
      else if (t === 'lit') { noise(ALTAR.x, ALTAR.z, NOISE.lens); spawnT = 3; waveA = rand(0, TAU); }
      else if (t === 'flare') noise(ALTAR.x, ALTAR.z, 80);
      else if (t === 'hiccup' && !ev.by) { for (let i = 0; i < awake.length; i++) mourn(awake[i], .05, MOURNER.skip); }
      else if (t === 'bell') { const b = bellAt(); for (const e of bodies) if (!e.boss && dist(e.pos, b) < RING.reach) { e.lure = RING.last + rand(0, 1.5); e.goal = false; } }
      else if (t === 'freed') { for (const e of bodies) if (!e.boss && upright(e)) { enter(e, 'burn'); if (dist(e.pos, ALTAR) < 110) e.hp = Math.min(e.hp, 1.2); } for (const s of awake.slice()) crumble(s, 1e5); spawnT = 6; }
    }
    function happen(list) { for (let i = 0; i < list.length; i++) { if (host) answer(list[i]); tell(list[i]); } const any = list.length > 0; list.length = 0; return any; }
    // It comes down at the altar at totality, or once the lens has burnt half through the moon.
    function descent() {
      if (boss || st.free || !targets.length || !(st.stage === 3 || st.lit && st.burn >= .5)) return;
      let t = targets[0]; for (const q of targets) if (dist(q, ALTAR) < dist(t, ALTAR)) t = q; const a = Math.atan2(t.x - ALTAR.x, t.z - ALTAR.z), p = world.resolve({ x: ALTAR.x + Math.sin(a + 2.4) * 15, z: ALTAR.z + Math.cos(a + 2.4) * 15 }, ECLIPSED.radius);
      const e = spawn('eclipsed', p.x, p.z, 'descend'); e.max = e.hp = Math.round(ECLIPSED.hp * (1 + .4 * (players - 1))); e.yaw = a;
    }

    /* ---------- a frame ---------- */
    const smooth = age => age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25));
    // ctx: { targets: the living survivors [{ x, z, yaw, moving, running, crouching, hidden, local, id, shots }], authoritative, players, pace }
    function update(dt, ctx = {}) {
      frameN++; clock += dt; targets = ctx.targets || NOBODY; host = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1);
      rush = 1; if (Number.isFinite(ctx.pace) && ctx.pace > 0) rush *= ctx.pace;            // (a Blood Moon's: game.js)
      if (host) {
        noiseT -= dt;
        for (let i = 0; i < targets.length; i++) { const t = targets[i], k = keyOf(t), n = t.shots || 0; if (n > (shots.has(k) ? shots.get(k) : n)) noise(t.x, t.z, NOISE.shot); shots.set(k, n); if (noiseT <= 0) { const r = noiseOf(t); if (r > 0) noise(t.x, t.z, r); } }
        if (noiseT <= 0) noiseT = .25;
        RULE.dt = dt; RULE.targets = targets; step(st, RULE, EV); happen(EV); descent(); direct(dt); stir(dt);
        // One far from everybody thinks every third frame.
        for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; e.owed += dt; if ((frameN + e.id) % 3 && upright(e) && !e.boss && nearestTo(e.pos) > 45) continue; const owed = Math.min(.2, e.owed); e.owed = 0; if (e.boss) eclipsed(e, owed); else shade(e, owed); }
        for (let i = awake.length - 1; i >= 0; i--) mourn(awake[i], dt, 0); behindYou(dt);
      } else {
        // Shown: between two frames everything goes on as it went.
        st.clock += dt; st.bell = Math.min(999, st.bell + dt); if (st.free) st.since += dt;
        for (let i = 0; i < bodies.length; i++) { const e = bodies[i], k = Math.min(1, dt * 10), go = upright(e) ? smooth(e.age += dt) : 0; e.t += dt; e.pos.x += (e.tx + e.vx * go - e.pos.x) * k; e.pos.z += (e.tz + e.vz * go - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k); }
        // (a weeping one that this survivor looks at stands still for them, wherever the host has it)
        for (let i = 0; i < stones.length; i++) { const s = stones[i]; if (!s.ready) { if ((frameN + i) % 20 === 0 && nearestTo(s.home) < 170) settle(s); continue; } if (!s.awake || s.tx === s.pos.x && s.tz === s.pos.z || s.crumbled > 0) continue; if (mine(s.pos)) continue; const d = gap(s.tx, s.tz, s.pos.x, s.pos.z); s.pos.x = s.tx; s.pos.z = s.tz; s.yaw = s.tyaw; if (s.nextPose !== undefined) s.pose = s.nextPose; stand(s); if ((s.moved += d) > 1.6) { s.moved = 0; tell({ type: 'stone', x: s.pos.x, z: s.pos.z, id: s.i }); } }
      }
      if (machines) { hold(); machines.set(st, dt); }
      const open = st.gate >= .5 ? 'sun' : false; if (world.gateOpen !== open) world.gateOpen = open;
    }
    function mine(p) { for (let i = 0; i < targets.length; i++) { const t = targets[i]; if (!t.local) continue; return dist(t, p) < 90 && !AI.outOfView(t.x, t.z, t.yaw || 0, p.x, p.z) && sees(t.x, t.z, p.x, p.z); } return false; }
    // A slab on its way up waits for whoever stands on it.
    function hold() { const list = machines.slabs; if (list) for (let i = 0; i < list.length; i++) { const s = list[i]; if (!s.on || s.goal !== 1) { if (s.held) machines.hold(s.id, false); continue; } let on = false; for (let k = 0; k < targets.length && !on; k++) on = machines.over(targets[k].x, targets[k].z, .5) === s; if (on !== s.held) machines.hold(s.id, on); } }

    /* ---------- hurt ---------- */
    function wound(e, damage) {
      if (e.bell) { happen(ring(st, EV)); return false; } if (e.type === 'mourner') { if (damage >= 5) crumble(e, MOURNER.reform); return false; }     // (stone: only what would stop a car breaks it)
      if (!upright(e) || e.state === 'descend') return false; e.hp -= damage; e.hitAt = clock;
      if (e.hp > 0) { if (!e.boss && (e.state === 'roam' || e.state === 'search')) { let t = null; for (const q of targets) if (!t || dist(q, e.pos) < dist(t, e.pos)) t = q; if (t) { e.gx = t.x; e.gz = t.z; e.goal = true; e.lost = 0; enter(e, 'search'); } } return false; }
      e.hp = 0; enter(e, 'down'); return true;
    }
    // A shot of this machine's own: a guest keeps the sum of what it did to each, and tells the host.
    function hit(e, damage) { if (!e || e.dead) return false; if (host) return wound(e, damage); e.hitAt = clock; dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
    // The burst of a laser: stone crumbles for a while, Shades burn away, the Eclipsed is cut. Returns whom it felled.
    function laser(x, z, range) {
      const down = []; for (const s of awake.slice()) if (!(s.crumbled > 0) && gap(s.pos.x, s.pos.z, x, z) < range && sees(x, z, s.pos.x, s.pos.z)) crumble(s, MOURNER.reform);
      if (host) { for (const e of bodies) if (upright(e) && gap(e.pos.x, e.pos.z, x, z) < range && sees(x, z, e.pos.x, e.pos.z) && wound(e, e.boss ? ECLIPSED.laser : 99)) down.push(e); noise(x, z, NOISE.laser); } return down;
    }
    const report = () => dealt.size ? [...dealt].slice(-8).map(([id, total]) => [id, Math.round(total * 10)]) : null;
    const byId = id => id === 0 ? GREAT : id >= 5000 && id < 5000 + stones.length ? stones[id - 5000] : bodies.find(q => q.id === id);
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the level over (adopt) only says where their sums stand: the host
      // before already counted those hits.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue; const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total); if (first) continue; const e = byId(v[0]); if (e && !e.dead) wound(e, extra);
      }
    }

    /* ---------- partners ---------- */
    // Host to guests, ten times a second: [k*1e4, stage, mirrors*100 [3], bits (engaged 1 2 4, lit 8, free 16, held 32), burn*1000, dawn*1000,
    //   gate*100, bell*10, hiccups (below 0: the last came of a mirror), clock*10, bodies [[id, kind, x*10, z*10, yaw*100, state, attacks, hp*10]],
    //   the weeping ones that are awake [[place, x*10, z*10, yaw*100, pose, crumbled, attacks]]]
    const tenths = v => Math.round(v * 10), cents = v => Math.round(v * 100);
    function frame() {
      const who = []; for (const e of bodies) if (who.length < MOST) who.push([e.id, e.boss ? 1 : 0, tenths(e.pos.x), tenths(e.pos.z), cents(e.yaw), STATES.indexOf(e.state), e.attackN, tenths(e.hp)]);
      return [Math.round(st.k * 1e4), st.stage, st.mirrors.map(v => v >= 1 ? 100 : Math.min(99, cents(v))), (st.engaged[0] ? 1 : 0) | (st.engaged[1] ? 2 : 0) | (st.engaged[2] ? 4 : 0) | (st.lit ? 8 : 0) | (st.free ? 16 : 0) | (st.held ? 32 : 0), Math.round(st.burn * 1000), Math.round(st.dawn * 1000), cents(st.gate),
        tenths(Math.min(99, st.bell)), st.byMirror ? -st.slips : st.slips, tenths(st.clock), who, awake.slice(0, MANY.stones + 4).map(s => [s.i, tenths(s.pos.x), tenths(s.pos.z), cents(s.yaw), s.pose, s.crumbled > 0 ? 1 : 0, s.attackN])];
    }
    const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    // ts: the host's clock at this frame, in seconds (NaN: unknown).
    function apply(d, ts) {
      if (!Array.isArray(d) || d.length < 12 || !nums(d[2], 3) || !Array.isArray(d[10]) || !Array.isArray(d[11]) || ![0, 1, 3, 4, 5, 6, 7, 8, 9].every(i => Number.isFinite(d[i]))) return;
      // What changed is told as it happened on the host; to one who joins late, all of it at once and quietly.
      const ev = [], put = (type, more) => ev.push({ type, ...more }), on = bit => !!(d[3] & bit), was = homeOf(st), quiet = fresh && (d[9] > 60 || on(16)); fresh = false;
      st.k = clamp01(d[0] / 1e4); st.held = on(32); st.clock = Math.max(st.clock - .5, d[9] / 10); st.burn = clamp01(d[4] / 1000); st.dawn = clamp01(d[5] / 1000); let fit = false;
      for (let i = 0; i < 3; i++) {
        const old = st.mirrors[i], now = clamp01(d[2][i] / 100), going = on(1 << i); st.mirrors[i] = now; if (now >= 1 && old < 1) { fit = true; put('catch', { id: i, n: 0 }); } else if (going && !st.engaged[i]) put('turn', { id: i }); else if (going && now < 1 && Math.floor(now * 6) > Math.floor(old * 6)) put('tick', { id: i }); st.engaged[i] = going;
      }
      let n = was; for (const e of ev) if (e.type === 'catch') e.n = ++n;
      const slips = Math.abs(d[8]) | 0; if (slips > st.slips) { put('hiccup', { n: slips, by: d[8] < 0 }); if (d[8] > 0) st.blink = BLINK; } st.slips = slips; st.byMirror = d[8] < 0;
      if (on(8) && !st.lit) put('lit'); st.lit = on(8); const stage = Math.max(0, Math.min(4, d[1] | 0)); if (stage !== st.stage) { fit = true; if (stage < 4) put('stage', { n: stage }); st.stage = stage; } if (on(16) && !st.free) { st.since = 0; put('freed'); } st.free = on(16);
      const gate = clamp01(d[6] / 100); if (gate >= 1 && st.gate < 1) put('open'); st.gate = gate; const bell = d[7] / 10; if (bell < st.bell - 1) put('bell'); st.bell = bell >= 99 ? Math.max(99, st.bell) : bell; if (fit) refit(st);
      for (const e of ev) tell(e, quiet);
      const here = new Set();
      for (const v of d[10].slice(0, MOST)) {
        if (!nums(v, 8) || !KIND_IDS[v[1]]) continue; const x = v[2] / 10, z = v[3] / 10, state = STATES[v[5]] || 'roam'; here.add(v[0]);
        let e = bodies.find(q => q.id === v[0]); if (!e) { e = spawn(KIND_IDS[v[1]], x, z, state, v[0]); e.seenAttack = v[6]; e.yaw = v[4] / 100; if (e.boss) e.max = Math.max(e.max, v[7] / 10); }
        reckon(e, x, z, ts); e.tyaw = v[4] / 100; if (state !== e.state) { if (state === 'down' && clock - e.hitAt < 1.6 && o.kill) o.kill(e); enter(e, state); } e.attackN = v[6]; e.hp = v[7] / 10;
      }
      for (let i = bodies.length - 1; i >= 0; i--) if (!here.has(bodies[i].id)) drop(i);
      here.clear();
      for (const v of d[11].slice(0, MANY.stones + 4)) {
        const s = nums(v, 7) && stones[v[0]]; if (!s) continue; here.add(s); if (!s.ready) settle(s); if (!s.awake) { wake(s); s.seenAttack = v[6]; s.crumbled = 0; }
        s.tx = v[1] / 10; s.tz = v[2] / 10; s.tyaw = v[3] / 100; s.nextPose = Math.max(0, Math.min(POSES - 1, v[4] | 0)); s.attackN = v[6]; if (v[5] && !(s.crumbled > 0)) crumble(s, 1e5); else if (!v[5]) { s.crumbled = 0; s.dead = false; }
      }
      for (let i = awake.length - 1; i >= 0; i--) if (!here.has(awake[i]) && !(targets.length && mine(awake[i].pos) && !(awake[i].crumbled > 0))) sleep(awake[i]);
    }
    // How fast it goes on the host, so that between two frames it can go on. A leap (it came down elsewhere) is taken at once.
    function reckon(e, x, z, ts) {
      if (gap(x, z, e.tx, e.tz) > 9) { e.pos.x = e.tx = x; e.pos.z = e.tz = z; e.hostTs = undefined; }
      if (!Number.isFinite(ts) || !Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      else if (ts > e.hostTs) { const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && vx * vx + vz * vz < 144; e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; }
      e.hostTs = ts; e.age = 0; e.tx = x; e.tz = z;
    }
    // This machine takes the level over from a host who left: new creatures get numbers past those it knows, and partners' sums
    // are taken as already counted.
    function adopt() {
      for (const e of bodies) { nextId = Math.max(nextId, e.id + 1); e.seenAttack = e.attackN; e.goal = false; e.eyeT = 0; } dealt.clear(); applied.clear(); baseline = host = true; st.next = rand(14, 24); st.alone.fill(false); spawnT = 4;
      for (const s of awake) { s.seenAttack = s.attackN; if (s.crumbled > 0) s.crumbled = st.free ? 1e5 : MOURNER.reform; }
    }

    // from: 'start', or 'back' from the level after: the sun is free, the gate stands open, the mirrors are home.
    function build(seed, from = 'start', onto) {
      clear(); world = onto || P.world(seed | 0 || 1); way = guide(world); nav = way.nav; machines = P.machines ? P.machines(world) : null; entered = from === 'back' ? 'back' : 'start'; st = initialState(seed, entered); world.gateOpen = st.free ? 'sun' : false;
      for (const m of [dealt, applied, shots]) m.clear(); for (const c of camps) c.met = false; baseline = false; fresh = true; nextId = 1; clock = 0; spawnT = 6; wakeT = 2; campT = 0; behindT = rand(45, 75); behindN = 0; EV.length = 0;
      carve(); const b = bellAt(); GREAT.pos.x = b.x; GREAT.pos.z = b.z; if (machines) machines.set(st); return world;
    }
    return {
      build, clear, spawn, noise, hit, wound, laser, report, applyHits, frame, apply, adopt, sees, observed, bright, lamplight, behindYou, crumble, cap,
      update(dt, ctx) { update(dt, ctx); },
      take: i => host && happen(take(st, i, EV)), light: () => host && happen(light(st, EV)), ring: () => host && happen(ring(st, EV)), free: () => { if (host && !st.free) { freed(st, EV); happen(EV); } },
      enemies() { foes.length = 0; for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (upright(e) && e.state !== 'descend') foes.push(e); } for (let i = 0; i < awake.length; i++) if (!(awake[i].crumbled > 0)) foes.push(awake[i]); return foes; },
      wake(s) { wake(s); }, guest(on) { host = !on; },            // (before the first step says who runs the level)
      get st() { return st; }, get world() { return world; }, get machines() { return machines; }, get bodies() { return bodies; }, get stones() { return stones; }, get awake() { return awake; }, get boss() { return boss; }, get great() { return GREAT; },
      get host() { return host; }, get targets() { return targets; }, get clock() { return clock; }, get nav() { return nav; }, get entered() { return entered; }
    };
  }

  /* ================================================================ on the game's own scene */
  function create(env) {
    const quality = () => env.quality ? env.quality() : 'high', local = () => env.local && env.local(), THREE = env.THREE;
    const stage = P.stage ? P.stage(env) : null, figures = P.figures(Object.assign(Object.create(env), { quality })), sound = P.sound ? P.sound(env) : null;
    // What is told to the sound (sound.js knows these by name): the picture tells it turn, catch, beam, burn, slab, hiccup, gate, freed
    // and sea-fall as they are seen; from here come bell, tear, mourner, shade-rise, shade-hiss, boss-come, boss-roar, boss-down, step.
    const hear = (what, x, y, z, more) => { if (sound && sound.on) sound.on(what, x, y, z, more); };
    if (stage) { stage.hear = hear; stage.group.add(figures.group); }
    const it = play({ moment, born: figures.born, gone: figures.gone, voice: env.voice, low: () => quality() === 'low', scares: env.scareAuto, point: (x, z) => new THREE.Vector3(x, 0, z), kill: e => env.onKill && env.onKill(e, false) });
    let shown = false, loading = null, loaded = false, frameN = 0, torch = 1, slipped = 0, warned = false;
    const close = [];                                // the weeping ones that stand near enough to stop a shot or a step
    function load() {
      return loading || (loading = Promise.all([stage && stage.load(it.entered === 'back' ? BACK_ENTRY : START), figures.load(), sound && sound.load && sound.load()]).then(() => { loaded = true; })
        .catch(error => { console.warn('[The Hollow] blood eclipse: loading failed:', error); loading = null; }));
    }

    /* ---------- the story, told ---------- */
    const banner = (title, kicker, tone = 'warn', duration = 3.4) => { if (env.banner) env.banner(title, { tone, kicker, duration }); };
    const msg = text => { if (env.msg) env.msg(text); }, shake = k => { if (env.shake && k > .02) env.shake(k); }, flash = () => { if (env.flash) env.flash(); }, burst = (x, z, size, kind) => { if (stage) stage.burst(x, z, size, kind); };
    const nearby = (x, z, r) => { const me = local(); return me ? clamp01(1 - gap(me.x, me.z, x, z) / r) : 0; };
    const cap = s => s[0].toUpperCase() + s.slice(1);
    const TURNS = [null, ['THE SHADOWS LENGTHEN', 'The lanterns are failing. Shades walk where the light dies'], ['THE WORLD TURNS', 'The carved walls are moving. Time is slipping']];
    const TELL = {
      turn(ev) { msg(`Turning ${MIRRORS[ev.id].name}: stay with it`); },
      slip(ev) { const me = local(); if (me && gap(me.x, me.z, MIRRORS[ev.id].x, MIRRORS[ev.id].z) < 60) msg('The mirror is winding back'); },
      catch(ev) {
        const m = MIRRORS[ev.id]; shake(.2 + .4 * nearby(m.x, m.z, 60));
        if (ev.n < 3) banner(`SUN MIRROR ${ev.n} OF 3`, `${cap(m.name)} throws its light. The moon slows`, 'objective'); else banner('ALL THREE SUN MIRRORS', 'Light the lens at the Sun Altar', 'objective', 4);
      },
      lit() { banner('THE LENS IS BURNING', 'Stay inside the Wheel \u00b7 together it burns faster', 'danger', 3.8); shake(.4); flash(); },
      lose() { msg('The lens falters. Back inside the Wheel'); },
      stage(ev) { if (ev.n === 3) banner('TOTALITY', it.st.lit ? 'Hold the altar. The Eclipsed is coming down' : 'The Eclipsed is coming down. Burn the moon off the sun', 'danger', 3.8); else if (TURNS[ev.n] && !it.st.lit) banner(...TURNS[ev.n], 'danger', 3.8); shake(.45); },
      hiccup(ev) { slipped = 1; if (stage) stage.hiccup(ev.by ? .8 : 1); shake(ev.by ? .3 : .5); if (ev.by) return; flash(); if (!warned) { warned = true; msg('Time slipped. The lanterns faltered'); } },
      freed() { banner('THE SUN IS FREE', 'The sea is falling. Run north, through the Sun Gate', 'objective', 4.4); flash(); shake(.6); },
      open() { msg('The Sun Gate stands open'); },
      bell() { const b = bellAt(); hear('bell', b.x, b.y || 5.2, b.z); shake(.25 * nearby(b.x, b.z, 40)); if (!TELL.rung && nearby(b.x, b.z, 90) > 0) { TELL.rung = true; msg('Every Shade in earshot turns to the bell'); } },
      tear(ev) { hear('tear', ev.x, ev.y, ev.z); }, stone(ev) { hear('mourner', ev.x, 1, ev.z); },
      rise(ev) { hear('shade-rise', ev.x, .4, ev.z); burst(ev.x, ev.z, 1, 'salt'); }, hiss(ev) { hear('shade-hiss', ev.x, 1.6, ev.z); }, ash(ev) { burst(ev.x, ev.z, .9, 'stone'); },
      crumble(ev) { burst(ev.x, ev.z, 1.3, 'stone'); if (env.debris) env.debris(ev.x, 1, ev.z); },
      behind(ev) { if (ev.near.local && env.caption) env.caption('[Stone grinding, close behind you.]'); if (ev.near.local) hear('mourner', ev.x, 1, ev.z); },
      boss(ev) {
        const { what, x, z } = ev;
        if (what === 'come') { hear('boss-come', x, 3, z, 4.5); if (!ev.again) banner('THE ECLIPSED', 'It came down out of the black sun', 'danger', 3); } else if (what === 'lands') { shake(.6 * nearby(x, z, 70)); burst(x, z, 2.4, 'salt'); }
        else if (what === 'roar') hear('boss-roar', x, 3, z); else if (what === 'down') { hear('boss-down', x, 2, z); banner('THE ECLIPSED FALLS', `It will rise again in ${ECLIPSED.down} seconds`, 'objective', 2.6); }
      }
    };
    // quiet: a guest who joined late is told of everything at once; the picture is set to it without a word.
    function moment(ev, quiet) { if (!quiet && TELL[ev.type]) TELL[ev.type](ev); }

    /* ---------- every frame ---------- */
    const EAR = { x: 0, y: 1.7, z: 0, yaw: 0, wind: null };
    function blow(e, reach, damage, me) { if (e.attackN === e.seenAttack) return; e.seenAttack = e.attackN; if (me && !e.dead && gap(me.x, me.z, e.pos.x, e.pos.z) < reach + .55 && env.hurt) env.hurt(e, damage); }
    // ctx: { targets, authoritative, players, pace, viewer: the camera's place, local: the survivor here (none: dead or watching), moving: in a car }
    function update(dt, ctx = {}) {
      if (!shown || !it.world) return; dt = Math.min(dt, .1); frameN++;
      const me = ctx.local || null, eye = ctx.viewer || me || START, bodies = it.bodies, stones = it.stones, st = it.st; it.update(dt, ctx);
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      for (let i = 0; i < bodies.length; i++) blow(bodies[i], bodies[i].boss ? ECLIPSED.reach : SHADE.reach, bodies[i].stats.damage, me); for (let i = 0; i < it.awake.length; i++) blow(it.awake[i], MOURNER.reach, MOURNER.damage, me);
      if (frameN % 8 === 1) { close.length = 0; for (let i = 0; i < stones.length; i++) { const s = stones[i]; if (s.ready && gap(s.pos.x, s.pos.z, eye.x, eye.z) < 56) close.push(s); } figures.nearFirst(eye); }
      figures.tick(); for (let i = 0; i < bodies.length; i++) figures.show(bodies[i], dt, eye, st.free); figures.stones(stones, eye, dt, null, it.sees);
      slipped = Math.max(0, slipped - dt / 3.2); torch += ((slipped > .5 ? .2 + .8 * Math.abs(Math.sin(frameN * .6)) : 1) - torch) * Math.min(1, dt * 10);
      if (stage) { stage.casting = ctx.moving ? 1 : figures.casts ? 2 : 0; stage.update(eye, null, dt, st); }
      if (sound && sound.update) { const at = me || local() || eye; EAR.x = at.x; EAR.y = (at.y || 0) + 1.7; EAR.z = at.z; EAR.yaw = at.yaw || 0; EAR.wind = stage && stage.life ? stage.life.wind || null : null; if (sound.setIndoors && it.world) sound.setIndoors(it.world.under(at.x, at.z) ? 1 : 0); sound.update(dt, st, EAR); }
    }

    /* ---------- the game's questions ---------- */
    // The nearest thing a shot meets within `max` that can answer it, a creature or the great bell: { e, distance, y, head }. The
    // weeping ones are stone: blocks() stops the shot.
    function trace(from, d, max) {
      const a = d.x * d.x + d.z * d.z; if (a < 1e-5) return null; let best = null, near = max;
      const meets = (x, z, r, y0, y1) => { const ox = from.x - x, oz = from.z - z, b = 2 * (ox * d.x + oz * d.z), disc = b * b - 4 * a * (ox * ox + oz * oz - r * r); if (disc < 0) return -1; let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a); const y = from.y + d.y * t; return t < 0 || t >= near || y < y0 || y > y1 ? -1 : t; };
      for (const e of it.bodies) {
        if (e.dead || e.state === 'descend' || e.state === 'rise' && e.t < .4) continue; const y0 = (e.pos.y || 0) + (e.boss ? .4 : 0), t = meets(e.pos.x, e.pos.z, e.stats.radius, y0, y0 + e.stats.height); if (t < 0) continue;
        near = t; best = { e, distance: t, y: from.y + d.y * t, head: from.y + d.y * t > y0 + e.stats.height * .82 };
      }
      const b = bellAt(), t = gap(from.x, from.z, b.x, b.z) < max + 2 ? meets(b.x, b.z, 1.35, 2, 5.4) : -1; return t < 0 ? best : { e: it.great, distance: t, y: from.y + d.y * t, head: false };
    }
    function hit(e, damage, dir) {
      if (!e || !e.eclipse || e.dead) return false; if (e.type !== 'bell' && e.type !== 'mourner' && env.blood) env.blood(e.pos.x, (e.pos.y || 0) + e.stats.height * .6, e.pos.z, dir, Math.min(2, damage * .5)); return it.hit(e, damage);
    }
    function blocks(x, y, z) {
      if (!it.world) return false; if (it.world.blocks(x, y, z)) return true;
      for (let i = 0; i < close.length; i++) { const s = close[i]; if (!(s.crumbled > 0) && y > s.pos.y && y < s.pos.y + MOURNER.height && (x - s.pos.x) ** 2 + (z - s.pos.z) ** 2 < .12) return true; } return false;
    }
    function bodyBlocks(from, to, r) {
      const stops = (p, min) => { const now = dist(to, p); return now < min && now < dist(from, p); };
      for (const e of it.bodies) if (!e.dead && e.state !== 'rise' && e.state !== 'descend' && stops(e.pos, r + e.stats.radius * .8)) return true;
      for (const s of close) if (!(s.crumbled > 0) && s.pos.y < .5 && stops(s.pos, r + MOURNER.radius * .8)) return true; return false;
    }
    // Out of the walls, and off the slab that is just coming up.
    function resolve(p, r) { if (!it.world) return p; it.world.resolve(p, r); if (it.machines && it.machines.push(p, r)) it.world.resolve(p, r); return p; }

    /* ---------- on, off, given back ---------- */
    // from: 'start', or 'back' from the level after it.
    function build(seed, from = 'start') { const world = it.build(seed, from); figures.forget(); close.length = 0; slipped = 0; warned = false; TELL.rung = false; if (sound && sound.stop) sound.stop(); if (stage) stage.use(world); load(); return world; }
    function setShown(on) { if (on === shown) return; shown = on; if (stage) stage[on ? 'show' : 'hide'](); if (!on) { it.clear(); if (sound && sound.stop) sound.stop(); } }
    // Before a compile pass (game.js warmLevel): all the picture may ever draw, and one body of each kind. Returns the way back.
    function prewarm() {
      if (!shown) return () => {}; const camera = env.camera, undo = stage ? stage.prewarm(camera) : null, back = figures.prewarm(camera ? camera.position : START); return () => { back(); if (undo) undo(); };
    }

    // For the HUD and for partners' screens. (One object, filled anew: it is asked for several times a frame.)
    const STATUS = { relics: 0, mirrors: [false, false, false], turning: [0, 0, 0], engaged: [false, false, false], gate: 0, burn: 0, left: 0, eclipse: 0, k: 0, stage: 0, stageName: '', dawn: 0, hiccups: 0, eclipsed: 'none', bossHp: 0, shades: 0, mourners: 0, entered: 'start', loaded: false, run: 0 };
    function status(p = local()) {
      const st = it.st, S = STATUS, b = it.boss; S.relics = homeOf(st); for (let i = 0; i < 3; i++) { S.mirrors[i] = st.mirrors[i] >= 1; S.turning[i] = st.mirrors[i]; S.engaged[i] = st.engaged[i]; }
      S.gate = st.free ? 2 : st.lit ? 1 : 0; S.burn = st.burn; S.left = Math.ceil((1 - st.burn) * BURN); S.eclipse = Math.round(st.k * 100); S.k = st.k; S.stage = st.stage; S.stageName = STAGES[st.stage]; S.dawn = st.dawn; S.hiccups = st.slips; S.eclipsed = b ? b.state : 'none'; S.bossHp = b ? b.hp / b.max : 0;
      S.shades = 0; for (const e of it.bodies) if (!e.boss && !e.dead) S.shades++; S.mourners = 0; for (const s of it.awake) if (!(s.crumbled > 0)) S.mourners++; S.entered = it.entered; S.loaded = loaded; S.run = p ? Math.max(0, Math.round(gap(p.x, p.z, EXIT.x, EXIT.z))) : 0; return S;
    }
    const RED = '#df6f4d', GOLD = '#f3cf7a', WAY = '#96eac5';
    function mapMarks({ mark }) {
      const st = it.st; if (st.free) { mark(GATE.x, GATE.z, WAY, 6); return; } const all = homeOf(st) === 3;
      for (const m of MIRRORS) mark(m.crank.x, m.crank.z, st.mirrors[m.id] >= 1 ? GOLD : RED, st.mirrors[m.id] >= 1 ? 3.5 : 5); mark(ALTAR.x, ALTAR.z, all ? WAY : RED, all ? 6 : 3.5); mark(GATE.x, GATE.z, RED, 3);
    }
    // What a step sounds like: crusts of salt and sand give, a harbour has its planks; elsewhere stone. (The lanes answer late: sound.js.)
    const SOFT = { salt: 'grass', reef: 'grass', kneeling: 'grass', orchard: 'grass', harbour: 'wood', market: 'carpet' };
    function footing(x, z) { const me = local(); hear('step', x, me ? me.y || 0 : 0, z, .5); return Math.abs(x) < 7 && Math.abs(z) < 700 || gap(x, z, 0, 0) < 108 ? 'metal' : SOFT[P.landAt(x, z)] || 'metal'; }
    // QA and screenshots, for the host or who plays alone: on to a moment of the story.
    function qa(o = {}) {
      const st = it.st; if (!it.host) return status(); if (Array.isArray(o.mirrors)) for (let i = 0; i < 3; i++) if (o.mirrors[i] !== undefined) { st.mirrors[i] = o.mirrors[i] ? Math.min(1, +o.mirrors[i]) : 0; st.engaged[i] = false; }
      if (Number.isFinite(o.k)) { st.k = clamp01(o.k); st.stage = st.free ? 4 : stageOf(st.k, false); } refit(st); if (o.gate === 1 || o.burn !== undefined && !st.free) it.light(); if (Number.isFinite(o.burn) && st.lit && !st.free) st.burn = clamp01(o.burn); if (o.gate === 2 || o.dawn !== undefined) it.free();
      if (Number.isFinite(o.dawn)) { st.dawn = clamp01(o.dawn); st.since = st.dawn * DAWN.time; st.gate = clamp01((st.since - DAWN.bolts) / DAWN.opens); st.k = Math.max(0, 1 - st.since * ECLIPSE.dawn); } if (Number.isFinite(o.bell)) st.bell = o.bell;
      if (it.machines) it.machines.set(st); return status();
    }
    function qaSpawn(type, x, z, how) {
      if (!it.host || !it.world) return null; if (type !== 'mourner') return KINDS[type] ? it.spawn(type, x, z, how || (type === 'shade' ? 'roam' : 'hunt')) : null;
      const s = it.stones.filter(q => q.ready && !q.awake).sort((a, b) => gap(a.pos.x, a.pos.z, x, z) - gap(b.pos.x, b.pos.z, x, z))[0]; if (!s) return null; it.wake(s); s.pos.x = s.tx = x; s.pos.z = s.tz = z; s.pos.y = 0; const me = local(); if (me) s.yaw = s.tyaw = Math.atan2(me.x - x, me.z - z); return s;
    }
    const RELIC = [false, false, false];
    return {
      // What the game asks of an open world (docs/REALMS.md).
      open: P, drives: true, sight: 60, weather: Object.freeze({ rain: false, sky: false, shelter: 1, flash: 0, cloud: 0, thunder: 0, start: 'calm' }), mapNear: 130, mapWide: 1150, get darkness() { const st = it.st; return st.free ? .3 * (1 - st.dawn) : .22 + .6 * st.k; },
      get nav() { return it.nav; }, startle(x, z, r) { it.noise(x, z, r); if (stage) stage.startle(x, z, r); }, footing, mapMarks, ahead: () => stage ? stage.ahead() : Promise.resolve(), get life() { return stage && stage.life || null; },
      load, build, update, trace, hit, blocks, bodyBlocks, resolve, floorAt, prewarm, status, qa, qaSpawn, frameHead: e => { if (e && e.g) figures.frameHead(e); }, prepare: (x, z) => stage && stage.prepare(x, z),
      laser: (x, z, range) => it.laser(x, z, range), frame: it.frame, apply: it.apply, report: it.report, applyHits: it.applyHits, noise: it.noise, adopt: it.adopt, clearEnemies: it.clear, guest: it.guest, stopSound() { if (sound && sound.stop) sound.stop(); },
      show: () => setShown(true), hide: () => setShown(false), keepSky() { if (shown && stage) stage.keepSky(); },     // (the game sets its own sky for every floor it enters; this takes it back)
      // Gives everything of the country back: when the level is left for good.
      free() { setShown(false); if (sound && sound.free) sound.free(); if (stage) stage.free(); loading = null; loaded = false; },
      // Which mirror (0..2) a survivor at p could turn now, or -1.
      relicAt(p, slack = 0) { const st = it.st; if (!st.free) for (let i = 0; i < 3; i++) if (st.mirrors[i] < 1 && canTake(MIRRORS[i], p, slack)) return i; return -1; },
      take: i => it.take(i), canStart: (p, slack = 0) => !it.st.lit && !it.st.free && homeOf(it.st) === 3 && atGate(p, slack), atGate, start: () => it.light(), leaving: p => leaving(p, it.st), wade: () => 1, areaAt,
      enemies: it.enemies, creep: () => it.host && it.behindYou(0, true), lit: (x, z) => !!it.world && it.bright(x, z), ring: () => it.ring(),
      get relics() { for (let i = 0; i < 3; i++) RELIC[i] = it.st.mirrors[i] >= 1; return RELIC; }, get gateOpen() { return it.st.free; }, get torch() { return torch; }, get story() { return it.st; },
      get world() { return it.world; }, get stage() { return stage; }, get loaded() { return loaded; }, get dressed() { return loaded; }, get shown() { return shown; }
    };
  }

  return Object.freeze({
    START, BACK_ENTRY, EXIT, GATE, ALTAR, MIRRORS, RELICS: MIRRORS, get SUPPLIES() { return P.SUPPLIES || OWN.supplies; }, get PADS() { return P.PADS || OWN.pads; },
    TURN, TURN_REACH, UNWIND, BURN, ECLIPSE, DAWN, BLINK, FEAR, SCORCH, BEAM, RING, NOISE, STAGES, STAGE_AT, MANY, SHADE, ECLIPSED, MOURNER, STATES, LOST,
    stageOf, eclipseRate, burnRate, turnRate, canTake, atGate, inWheel, noiseOf, leaving, inBeam, areaAt, inTown, floorAt, initialState, step, take, light, ring, plinths, girth, guide, play, create
  });
});
