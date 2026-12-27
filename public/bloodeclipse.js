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
// The great bell, shot or struck, draws every Shade within earshot to itself.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    require('./helion/all.js'); require('./plain/light.js'); require('./plain/nav.js');
    module.exports = factory(require('./helion/map.js'), require('./creature-ai.js'), require('./difficulty.js'));
  } else root.HollowBloodEclipse = factory(root.HollowHelion, root.HollowCreatureAI, root.HollowDifficulty);
})(typeof self !== 'undefined' ? self : this, function (P, AI, D) {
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
    if (Math.abs(x) < 13 && z > 100 && z < 402) return 'THE AVENUE OF KINGS';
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
  // By the level's place in the run (tier.place; first: as it was without one): the later, the sooner and longer the light fails.
  // The rest is set so that the wins measured by scripts/difficulty fall in each place's band (docs/DIFFICULTY.md): it is not
  // always more at a later place, where the groups themselves are larger.
  // turn: a mirror's seconds; from: the stage from which time slips by itself; every: seconds
  // from one time to the next (half that once the lens burns); last: how long the lamps falter then; haste: how much
  // faster a Shade runs that has seen somebody; lunge: how fast (m/s) it comes on while its arm is raised, so that a step back is
  // not enough: one has to run, or to go round it. (By day half of that, and no haste.)
  const TASK = Object.freeze([[TURN, 2, 18, 30, BLINK, 1, 0], [8, 2, 26, 40, 1.8, 1, 0], [16, 2, 18, 30, 2.2, 1.2, 5.9], [13, 1, 15, 25, 2.6, 1.08, 2.6], [10, 1, 11, 19, 3, 1.02, 1.1]].map(([turn, from, a, b, last, haste, lunge]) => Object.freeze({ haste, lunge, turn, from, every: Object.freeze([a, b]), last }))), task = tier => TASK[tier ? tier.place : 0] || TASK[0];
  const OMEN = .5;                                   // seconds before it that those who wait together hiss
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
  const turnRate = (near, turn = TURN) => near >= 2 ? 1.7 / turn : near > 0 ? 1 / turn : -1 / UNWIND;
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
  function slip(st, out, by, last = BLINK) {
    st.slips++; st.byMirror = !!by; if (!by) st.blink = last;
    if (st.stage < 3) st.k = by ? Math.max(st.stage ? STAGE_AT[st.stage - 1] : 0, st.k - ECLIPSE.held) : Math.min(1, st.k + ECLIPSE.slip);
    out.push({ type: 'hiccup', n: st.slips, by: !!by });
  }
  function freed(st, out) {
    st.free = true; st.lit = true; st.burn = 1; st.since = 0; st.blink = 0; st.mirrors.fill(1); st.engaged.fill(false); st.stage = 4; refit(st); out.push({ type: 'freed' });
  }
  // One step of the rules. ctx: { dt, targets: the living survivors, tier }. What happened is added to `out` as { type, ... }.
  function step(st, ctx, out = []) {
    const dt = ctx.dt, list = ctx.targets || NOBODY;
    st.clock += dt; st.bell = Math.min(999, st.bell + dt); st.blink = Math.max(0, st.blink - dt);
    if (st.free) {
      const was = st.gate; st.since += dt; st.dawn = Math.min(1, st.dawn + dt / DAWN.time); st.k = Math.max(0, st.k + eclipseRate(3, true, true) * dt);
      st.gate = Math.max(was, clamp01((st.since - DAWN.bolts) / DAWN.opens)); if (was < 1 && st.gate >= 1) out.push({ type: 'open' }); return out;
    }
    st.k = clamp01(st.k + (st.lit && st.stage < 2 ? ECLIPSE.rush : eclipseRate(homeOf(st), st.lit, false)) * dt);
    const how = task(ctx.tier);
    // A crank that was set going turns while somebody stays with it, and winds back when they go.
    for (let i = 0; i < 3; i++) {
      if (st.mirrors[i] >= 1 || !st.engaged[i]) continue;
      const by = near(list, MIRRORS[i].crank.x, MIRRORS[i].crank.z, TURN_REACH), was = st.mirrors[i], now = st.mirrors[i] = clamp01(was + turnRate(by, how.turn) * dt);
      if (!by) { if (!st.alone[i]) { st.alone[i] = true; out.push({ type: 'slip', id: i }); } if (now <= 0) st.engaged[i] = st.alone[i] = false; continue; }
      st.alone[i] = false; if (now < 1) { if (Math.floor(now * 6) !== Math.floor(was * 6)) out.push({ type: 'tick', id: i }); continue; }
      st.engaged[i] = false; refit(st); out.push({ type: 'catch', id: i, n: homeOf(st) }); slip(st, out, true);
    }
    // The lens burns while somebody is within the Wheel.
    if (st.lit) {
      const on = near(list, ALTAR.x, ALTAR.z, ALTAR.r + 2), was = st.burn; st.burn = Math.min(1, was + burnRate(on, st.stage === 3) * (st.shadow || 1) * dt);
      if (on > 0 !== st.held) { st.held = on > 0; out.push({ type: st.held ? 'hold' : 'lose' }); }
      if (st.burn >= 1) { freed(st, out); return out; }
      if (Math.floor(st.burn * 10) !== Math.floor(was * 10)) out.push({ type: 'flare' });
    }
    const s = stageOf(st.k, false); if (s > st.stage) toStage(st, s, out);
    if (st.stage >= how.from && (st.next -= dt * (st.lit ? 2 : 1)) <= 0) { st.next = rand(how.every[0], how.every[1]); slip(st, out, false, how.last); }
    return out;
  }
  // Somebody (whom canTake let) puts a crank in motion; somebody at the altar lights the lens; a shot rings the great bell.
  function take(st, i, out = []) { if (i === 0 || i === 1 || i === 2) if (!st.free && st.mirrors[i] < 1 && !st.engaged[i]) { st.engaged[i] = true; st.alone[i] = false; out.push({ type: 'turn', id: i }); } return out; }
  function light(st, out = []) { if (!st.lit && !st.free && homeOf(st) === 3) { st.lit = true; st.held = true; st.burn = 0; out.push({ type: 'lit' }); } return out; }
  function ring(st, out = []) { if (st.bell >= RING.again) { st.bell = 0; out.push({ type: 'bell' }); } return out; }

  /* ---------- who walks here ---------- */
  // Speeds in m/s, times in seconds. blow: when the arm lands, and when it is over.
  const SHADE = Object.freeze({ name: 'A Shade', hp: 4.5, walk: 1.5, hunt: 5.1, circle: 2.3, round: 4.2, rush: 6.4, reach: 1.45, stand: 1.3, damage: 22, cooldown: 1.25, radius: .4, height: 2.3, head: 2.05, vision: 26, hearing: 1, burn: 2.5, scorch: 1.1, dawn: .5, rise: 1.8, blow: Object.freeze([.5, 1.1]), line: 'A Shade pulled you down into the long shadows.' });
  const ECLIPSED = Object.freeze({ name: 'The Eclipsed', hp: 70, speed: 3.3, rage: 4.4, reach: 2.6, stand: 2.35, damage: 52, cooldown: 1.8, radius: .75, height: 3.4, head: 2.95, down: 22, laser: 25, falls: 5, rise: 2.5, blow: Object.freeze([.7, 1.6]), line: 'The Eclipsed put out your light.',
    // From tier 3 it rushes: it stops `near` to `far` metres away, howls and raises its arms for `wind` seconds, then slides, in `slide`
    // seconds, to where its prey stood at that moment, and strikes. Whoever runs is gone from there, and a pillar stops it.
    rush: Object.freeze({ near: 4, far: 9.5, wind: .75, slide: .5, blow: Object.freeze([1.35, 2.2]), every: 4.7 }),
    // In a rage, from tier 3: a second blow from the other side, `after` seconds after the first, for which it glides after its prey.
    // (sooner than game.js lets another blow land: no one is ever hit by both, it is for whoever stepped back from the first)
    again: Object.freeze({ after: .1, glide: .4, speed: 5.6, blow: Object.freeze([.62, 1.42]) }),
    // It calls Shades: how long it stands there, when the first comes up and the seconds between them, how far from its prey; tier 4 calls again after `every`.
    call: Object.freeze({ time: 2.2, first: .9, next: .25, near: 16, far: 32, every: 32 }),
    desperate: .75,                                  // so much of the lens burnt, and it is in a rage whatever its health
    shadow: Object.freeze([.4, .6]) });                                   // from tier 3 its shadow lies on the lens while it stands within the Wheel: the lens burns at this part of its speed (tier 4: it comes sooner, so that it is about a minute there too)
  const KINDS = Object.freeze({ shade: SHADE, eclipsed: ECLIPSED }), KIND_IDS = Object.keys(KINDS);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'search', 'attack', 'burn', 'down', 'descend', 'gone', 'again', 'call', 'rush']);
  // How many at once. want: Shades round one survivor in town by the stage (and `more` while the lens burns); far out in the
  // country; the run at dawn.
  const MANY = Object.freeze({ solo: 12, coop: 18, few: 8, fewCoop: 12, want: Object.freeze([4, 6, 8, 9]), more: 4, out: Object.freeze([0, 1, 1, 2]), run: 5,
    part: Object.freeze([.5, .65, .8, .9]), full: .25 });      // (told its tier: which part of all it may be round one survivor in town, by the stage; and more while the lens burns)
  // Together (tier.tricks): how far from somebody in the light they still count to those round them, how close to the light's
  // edge they stand, how far apart (radians, seen from the survivor), and for how long the front stays the front.
  const POST = Object.freeze({ reach: 34, near: 4.5, off: .7, apart: .5, turns: 9, tries: 12 });
  // And in the dark: nobody goes alone. From how far to how near they gather, how long the first waits for the others at most, and
  // for how long a pack that has set out is a pack.
  const GATHER = Object.freeze({ from: 27, to: 17, stand: 21, wait: 7, go: 9 });
  const FIRST = 20;                                  // seconds of quiet for whoever has just arrived

  /* ================================================================ a run of it, without a picture */
  // Everything here is said to whoever shows it through o, all of it optional:
  //   moment(ev, quiet)   something happened (step, take, light and ring say what; and of the creatures: 'rise' 'hiss' 'ash',
  //                       and 'boss' with what: come, lands, roar, call, down, up, gone)
  //   born(e), gone(e)    a Shade or the Eclipsed came or went
  //   voice(kind, cue, x, y, z, volume), low() (a weak machine)
  //   point(x, z)         what a creature keeps its place in         kill(e)  one that this machine had shot is dead on the host
  const LOST = 92, CAMP_LOST = 210;                  // metres from everybody at which one of them is given up; and one of a landmark's own
  const MOST = 28, REPORT = 24;                      // bodies a frame carries at most; creatures a partner's hits are told of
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
    const bodies = [], foes = [], EV = [], camps = FAR.map(l => ({ x: l.x, z: l.z, r: l.r, met: false })), shots = new Map(), dealt = new Map(), applied = new Map(), RULE = { dt: 0, targets: NOBODY, tier: D.PLAIN };
    const say = (e, cue, volume) => { if (o.voice) o.voice(e.voiceKind, cue, e.pos.x, e.stats.head, e.pos.z, volume, e.type); }, tell = (ev, quiet = false) => { if (o.moment) o.moment(ev, quiet); };
    let world = null, way = null, nav = null, machines = null, st = initialState(1), host = true, players = 1, rush = 1, targets = NOBODY, boss = null, baseline = false, fresh = true, entered = 'start';
    let tier = D.PLAIN;            // how hard, by the level's place in the run (difficulty.js)
    let tide = D.tide(tier), tideOf = tier, wants = 1, postT = 0, omens = 0, omened = false;
    let frameN = 0, nextId = 1, clock = 0, noiseT = 0, spawnT = 0, campT = 0, waveA = 0;
    const keyOf = t => t.id || (t.local ? 'me' : 'x');
    // The great bell as a shot meets it: it bleeds nothing and never dies.
    const GREAT = { id: 0, type: 'bell', kind: 'bell', bell: true, eclipse: true, stats: { name: 'The Great Bell', damage: 0, head: 9, radius: 1.5, height: 3.4 }, pos: o.point ? o.point(BELL.x, BELL.z) : { x: BELL.x, y: 0, z: BELL.z }, state: 'hang', dead: false, yaw: 0 };
    const cap = () => { const low = o.low && o.low(); return D.crowd(tier, players > 1 ? low ? MANY.fewCoop : MANY.coop : low ? MANY.few : MANY.solo, !!low, players); };
    function nearestTo(p) { let d = Infinity; for (let i = 0; i < targets.length; i++) d = Math.min(d, dist(targets[i], p)); return d; }
    const upright = e => e.state !== 'down' && e.state !== 'gone';
    function count(type) { let n = 0; for (let i = 0; i < bodies.length; i++) if (bodies[i].type === type && upright(bodies[i])) n++; return n; }

    /* ---------- light, and who looks ---------- */
    // Lamplight on a point, as the Shades feel it: none at all while the lamps falter.
    const lamplight = (x, z) => st.blink > 0 ? 0 : P.lightAt(world, x, z);
    const bright = (x, z) => inBeam(st, x, z) || lamplight(x, z) > FEAR;
    const _a = { x: 0, z: 0 }, _b = { x: 0, z: 0 }, sees = (ax, az, bx, bz) => { _a.x = ax; _a.z = az; _b.x = bx; _b.z = bz; return nav.sees(_a, _b, 1.4); };
    // Does anybody see something as wide as a body there? (one whose shoulder shows is seen)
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
        led: false, side: id & 1, feelT: 0, feelX: x, feelZ: z, stuck: 0, tx: x, tz: z, tyaw: 0, vx: 0, vz: 0, age: 0,
        post: null, behind: false, pa: 0, pr: 0, postX: 0, postZ: 0, postT: 0, loose: 0, dash: 0, offs: 0, back: 0, waits: false, waited: 0, go: 0 };
      if (!e.boss) e.hp = e.max = K.hp * tier.health; else { const b = D.boss(tier, K, players); e.hp = e.max = b.hp; e.stats.damage = b.damage; e.raged = false; e.sinceCall = 0; e.toCome = 0; e.ways = NOBODY; e.rushT = 4; }
      bodies.push(e); if (e.boss) boss = e; if (o.born) o.born(e); enter(e, state); return e;
    }
    // Every change of what one of them does goes through here, on the host and on whoever is shown it.
    function enter(e, state) {
      if (e.state === state) return; const was = e.state, x = e.pos.x, z = e.pos.z; e.state = state; e.t = 0; e.struck = false; e.dead = state === 'down' || state === 'gone';
      if (e.boss) {
        if (state === 'descend') { say(e, 'howl', 1); tell({ type: 'boss', what: 'come', x, z, again: !!was }); } else if (state === 'down') { say(e, 'death', 1); tell({ type: 'boss', what: 'down', x, z, lies: Math.round(lies()) }); }
        else if (state === 'rise') { e.raged = false; say(e, 'wake', 1); tell({ type: 'boss', what: 'up', x, z, calls: tier.tricks >= 1 }); } else if (state === 'call') { if (!host) e.raged = true; say(e, 'howl', 1); tell({ type: 'boss', what: 'call', x, z }); } else if (state === 'rush') { say(e, 'howl', 1); tell({ type: 'boss', what: 'roar', x, z }); } else if (state === 'gone') { say(e, 'death', 1); tell({ type: 'boss', what: 'gone', x, z }); } else if (was === 'descend') tell({ type: 'boss', what: 'lands', x, z, shades: tier.tricks >= 2 }); else if (state === 'attack' || state === 'again') say(e, 'attack', 1);
      } else if (state === 'rise') { say(e, 'wake', .6); tell({ type: 'rise', x, z }); } else if (state === 'burn') { say(e, 'scream', .7); tell({ type: 'hiss', x, z }); }
      else if (state === 'down') { say(e, 'death', .9); if (was === 'burn' || st.free) tell({ type: 'ash', x, z }); } else if (state === 'attack') say(e, 'attack', 1); else if (state === 'hunt' && (was === 'roam' || was === 'search')) say(e, 'scream', .85);
    }
    function drop(i) { const e = bodies[i]; bodies.splice(i, 1); if (e === boss) boss = null; if (o.gone) o.gone(e); }
    const clear = () => { while (bodies.length) drop(bodies.length - 1); };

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
    const mates = () => tier.group > 1 ? Math.min(3, players - 1) : 0;       // (one more in every group for each partner)
    // A group, all at once, from as many sides as the level has; the first of them from `a`.
    function group(x, z, n, from, to, a = rand(0, TAU)) { const ways = D.sides(tier, n, a), d = rand(from, Math.max(from, to - 8)); for (let i = 0; i < n; i++) riser(x, z, d, d + 8, ways[i]); }

    /* ---------- how many, and where ---------- */
    function direct(dt) {
      // Whom everybody has left behind is not there any more, once nobody can see it go.
      for (let i = bodies.length - 1; i >= 0; i--) {
        const e = bodies[i]; if (e.boss) { if (e.state === 'gone' && e.t > 3) drop(i); continue; } if (e.state === 'down') { if (e.t > 4.5) drop(i); continue; }
        const d = nearestTo(e.pos), far = e.home ? CAMP_LOST : LOST; if (d > far && (d > far + 60 || !observed(e.pos, 200))) drop(i);
      }
      if (!targets.length || st.clock < FIRST && entered === 'start' && !st.free) return;
      const graded = tier.place > 0, flows = !graded || tide.step(dt, count('shade') / Math.min(cap(), wants)) > 0 || st.free || st.lit;
      if ((spawnT -= dt) <= 0) {
        // the survivor with the fewest about them
        let t = null, about = 1e9; for (const q of targets) { let n = 0; for (const e of bodies) if (!e.boss && upright(e) && dist(e.pos, q) < LOST) n++; if (n < about) { about = n; t = q; } }
        const town = inTown(t.x, t.z), s = Math.min(3, st.stage), burning = st.lit && !st.free;
        spawnT = (st.free ? 2.6 : burning ? 3.4 : !town ? rand(50, 85) : s === 0 ? 9 : 6.5) / Math.sqrt(players);
        if (graded) {
          // By the level's place: fewer or more of them, in groups, with a rest after every fight (where a weak
          // machine shows fewer, the next come sooner). Whoever is on the move mostly
          // meets the first of a group ahead; in the Wheel each group turns its sides a little further.
          const want = Math.max(1, Math.round(tier.most * (st.free ? .4 : town ? MANY.part[s] + (burning && inWheel(t) ? MANY.full : 0) : MANY.out[s] / MANY.solo)));
          const n = Math.min(want - about, (tier.group > 1 && Math.random() < .35 ? tier.group - 1 : tier.group) + mates()), size = Math.max(1, n); wants = want * players; spawnT *= (size + 1) / 2 / tier.tempo * Math.min(1, cap() / (tier.most + 5 * (players - 1)));
          if (st.free) { if (n > 0 && st.since > 4 && entered === 'start' && town && t.z < 90) for (let k = 0; k < n; k++) riser(t.x, t.z, 17, 34, Math.atan2(GATE.x - t.x, GATE.z - t.z) + rand(-.5, .5)); }
          else if (!flows) spawnT = Math.min(spawnT, 1); else if (n > 0 && (town || MANY.out[s])) { if (burning) waveA += 2.1; group(t.x, t.z, n, 24, burning ? 48 : 52, burning ? waveA : t.moving && Math.random() < .65 ? (t.yaw || 0) + Math.PI : undefined); }
        } else if (st.free) {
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
        if (e.held) { if ((e.holdT -= dt) < 0) { e.holdT = rand(3, 7); e.side = 1 - e.side; } if (e.ex === 0 && e.ez === 0) { e.still = true; face(e, x, z, dt * 6); return 0; } ux = e.ex; uz = e.ez; go = Math.min(speed, (e.post !== null ? K.round : K.circle) * rush) * dt; }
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

    /* ---------- together ---------- */
    // Round somebody who stands in the light (tier.tricks): from the first trick on some hold them from the front while the others
    // go round the lit ground and close the way behind, each at a place of their own at its edge; from the second on they hiss
    // together just before the lamps falter, and run together when they do. post: whom one of them stands round; pa, pr: where,
    // seen from there; postX, postZ: that place on the ground.
    const pack = [], fronts = new Map(), wrapped = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, bySide = (a, b) => a.back - b.back || a.offs - b.offs, byFront = (a, b) => Math.abs(a.offs) - Math.abs(b.offs);
    function surround(dt) {
      if (tier.tricks < 1 || (postT -= dt) > 0 || st.blink > 0) return; postT = .4;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i], k = keyOf(t), lit = !st.free && bright(t.x, t.z); let near = null, nd = Infinity; pack.length = 0;
        for (let j = 0; j < bodies.length; j++) {
          const e = bodies[j]; if (e.boss || e.prey !== k) continue; const d = dist(e.pos, t); if (!lit || e.state !== 'hunt' || e.lure > 0 || e.loose > clock || d > POST.reach) { e.post = null; continue; }
          pack.push(e); if (d < nd) { nd = d; near = e; }
        }
        if (!lit && tier.tricks > 1 && !st.free) muster(t, k); if (pack.length < 2) { if (pack.length) pack[0].post = null; continue; }
        // Where the nearest stood is the front, for a while. (Those behind do not become the front by standing nearer.)
        let f = fronts.get(k); if (!f) fronts.set(k, f = { a: 0, till: -1 }); if (clock > f.till) { const a = Math.atan2(near.pos.x - t.x, near.pos.z - t.z); if (f.till < 0 || Math.abs(wrapped(a - f.a)) < 2) f.a = a; f.till = clock + POST.turns; }
        for (let j = 0; j < pack.length; j++) { const e = pack[j]; e.offs = wrapped(Math.atan2(e.pos.x - t.x, e.pos.z - t.z) - f.a); } pack.sort(byFront);
        const front = Math.ceil(pack.length / 2); for (let j = 0; j < pack.length; j++) { const e = pack[j]; e.back = j < front ? 0 : 1; if (e.back) e.offs = wrapped(e.offs - Math.PI); } pack.sort(bySide);
        part(t, k, f.a, 0, front, false); part(t, k, f.a + Math.PI, front, pack.length, true);
      }
    }
    // Where no light holds them off they still come together: whoever is there first waits, just out of reach, until there are
    // enough of them; then they hiss and run. Come too near and they do not wait.
    function muster(t, k) {
      let n = 0, some = 0, long = 0; for (let j = 0; j < bodies.length; j++) { const e = bodies[j]; if (e.boss || e.prey !== k || e.state !== 'hunt') { e.waits = false; continue; } if (e.go > clock) continue; const d = dist(e.pos, t); e.waits = d > GATHER.to && d < GATHER.from; if (e.waits) { n++; long = Math.max(long, e.waited += .4); } else if (d <= GATHER.to) some++; }
      if (!n || !some && n < Math.min(4, tier.group + 1) + mates() && long < GATHER.wait) return;
      for (let j = 0; j < bodies.length; j++) { const e = bodies[j]; if (e.prey === k && e.waits) { e.waits = false; e.waited = 0; e.go = clock + GATHER.go; } } if (n > 1) { omens++; hiss(); }
    }
    // Places for those of the pack from i0 to i1, side by side round the bearing a.
    function part(t, k, a, i0, i1, behind) {
      for (let j = i0; j < i1; j++) {
        const e = pack[j], at = a + (j - (i0 + i1 - 1) / 2) * POST.apart, sx = Math.sin(at), sz = Math.cos(at); let r = POST.near; for (; r < POST.reach - 4; r += 1.5) if (!bright(t.x + sx * r, t.z + sz * r) && nav.open(t.x + sx * (r + POST.off), t.z + sz * (r + POST.off), SHADE.radius) && !bright(t.x + sx * (r + POST.off), t.z + sz * (r + POST.off))) break;
        if (r >= POST.reach - 4) { e.post = null; continue; }
        if (e.post !== k || e.behind !== behind) { e.postT = 0; if (behind) say(e, 'growl', .8); } e.post = k; e.behind = behind; e.pa = at; e.pr = r + POST.off; e.postX = t.x + sx * e.pr; e.postZ = t.z + sz * e.pr;
      }
    }
    // To its place, round the survivor and never through the light; there it stands and waits.
    function stand(e, prey, pd, dt) {
      const K = SHADE; if (gap(e.postX, e.postZ, e.pos.x, e.pos.z) < 1.2) { e.still = true; e.postT = 0; face(e, prey.x, prey.z, dt * 6); return; }
      if ((e.postT += dt) > POST.tries) { e.post = null; e.loose = clock + 4; return; }          // (no way there: it does as it would alone)
      const now = Math.atan2(e.pos.x - prey.x, e.pos.z - prey.z), off = wrapped(e.pa - now); let x = e.postX, z = e.postZ;
      if (Math.abs(off) > .6) { const a = now + Math.sign(off) * .6, r = Math.max(pd - 2.5, e.pr) + .5; x = prey.x + Math.sin(a) * r; z = prey.z + Math.cos(a) * r; e.side = off > 0 ? 1 : 0; }
      walk(e, x, z, K.round * rush, dt, K, false, true);
    }
    // Half a breath before the lamps falter those who wait hiss, all of them; when they do, they run.
    function omen() {
      if (tier.tricks < 2 || st.free || st.blink > 0 || st.stage < task(tier).from || st.next > OMEN * (st.lit ? 2 : 1)) { omened = false; return; } if (omened) return; omened = true;
      let n = 0; for (let i = 0; i < bodies.length; i++) if (bodies[i].post !== null) n++; if (n > 1) { omens++; hiss(); }
    }
    function hiss() { let n = 0; for (let i = 0; i < bodies.length && n < 4; i++) { const e = bodies[i]; if (e.boss || !upright(e) || e.state === 'roam' || nearestTo(e.pos) > POST.reach) continue; tell({ type: 'omen', x: e.pos.x, z: e.pos.z, n: n++ }); } }
    function dash() { if (tier.tricks < 2) return; for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (e.post !== null) { e.dash = clock + st.blink; e.eyeT = 0; } } }

    /* ---------- what goes on in a Shade ---------- */
    // The nearest it can see; kept by name, since the list of survivors is a new one every frame.
    function look(e, vision) {
      let best = null, bd = Infinity;
      for (let i = 0; i < targets.length; i++) { const t = targets[i], d = dist(t, e.pos); if (d >= bd || t.hidden || d > vision * (t.crouching ? .5 : 1)) continue; if (d < 2.5 || sees(e.pos.x, e.pos.z, t.x, t.z)) { best = t; bd = d; } }
      if (best || e.post === null) e.prey = best ? keyOf(best) : null;                         // (on its way round it keeps in mind whom it goes round)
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
      if ((e.eyeT -= dt) <= 0) { e.eyeT = .2; look(e, K.vision * tier.senses); }
      const prey = preyOf(e), pd = prey ? dist(prey, e.pos) : Infinity;
      if (e.state === 'attack') { if (prey) { face(e, prey.x, prey.z, dt * 5); const on = task(tier).lunge * (1 + .4 * mates()) * (st.free ? .5 : 1); if (on && !e.struck && pd > K.stand) walk(e, prey.x, prey.z, on * rush, dt, K, true, true); } if (strike(e, K)) { enter(e, prey ? 'hunt' : 'search'); e.cool = K.cooldown * tier.react; } return; }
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
      if (e.waits && prey && pd > GATHER.to && pd < GATHER.stand) { e.still = true; face(e, prey.x, prey.z, dt * 6); return; }
      if (e.post !== null && prey && st.blink <= 0) { stand(e, prey, pd, dt); return; }
      const v = (e.state === 'hunt' ? K.hunt * (st.stage === 3 ? 1.12 : 1) : e.state === 'search' ? K.hunt * .7 : K.walk) * rush;
      walk(e, e.gx, e.gz, e.state === 'hunt' && tier.place && !st.free ? Math.max(v, Math.min(K.rush, v * (e.dash > clock || e.go > clock ? 1.25 : task(tier).haste))) : v, dt, K, e.state !== 'roam', !st.free);     // (whoever runs is still faster)
    }
    // About, and by and by nearer to somebody; one of a landmark's own round that.
    function stroll(e) {
      let near = null, nd = Infinity; for (let i = 0; i < targets.length; i++) { const d = dist(targets[i], e.pos); if (d < nd) { nd = d; near = targets[i]; } }
      const h = e.home, pull = h || !near || nd < 18 ? 0 : Math.min(1, 10 / nd); _b.x = h ? h.x + rand(-1, 1) * h.r * .8 : e.pos.x + rand(-14, 14) + (near ? (near.x - e.pos.x) * pull : 0); _b.z = h ? h.z + rand(-1, 1) * h.r * .8 : e.pos.z + rand(-14, 14) + (near ? (near.z - e.pos.z) * pull : 0);
      const p = world.resolve(_b, SHADE.radius); e.gx = p.x; e.gz = p.z; e.goal = true; e.wanderT = rand(8, 15);
    }

    /* ---------- the Eclipsed ---------- */
    // It floats, it does not stop, light is nothing to it, and it only falls for a while. What more it does goes by the level's
    // place in the run: from tier 2 Shades come up with it when it rises; from tier 3 its shadow slows the lens, it rushes whoever
    // keeps away, and at half its health, or three
    // quarters through the lens, it calls Shades once more and strikes twice from there on; at tier 4 it comes sooner, calls again and again, and only the full day takes it.
    const lies = () => ECLIPSED.down * tier.rests, comesAt = () => tier.tricks >= 3 ? .25 : .5, raging = e => tier.tricks >= 2 && (e.hp < e.max / 2 || st.lit && !st.free && st.burn > ECLIPSED.desperate);
    // One after the other, each from its own side of whoever is nearest, no nearer than any other Shade would come up.
    function gather(e, K) {
      if (!e.struck) { e.struck = true; e.sinceCall = 0; const t = closest(e); if (!t) return; e.toCome = tier.group; e.ways = D.sides(tier, tier.group, Math.atan2(e.pos.x - t.x, e.pos.z - t.z)); }
      const i = e.ways.length - e.toCome; if (e.toCome <= 0 || e.t < K.first + i * K.next) return; e.toCome--;
      const t = closest(e), s = t && riser(t.x, t.z, K.near, K.far, e.ways[i]); if (s) { s.heard = true; s.hx = t.x; s.hz = t.z; }
    }
    function closest(e) { let t = null, d = Infinity; for (let i = 0; i < targets.length; i++) { const q = targets[i], n = dist(q, e.pos); if (!q.hidden && n < d) { d = n; t = q; } } return t; }
    function glide(e, dt) {
      const A = ECLIPSED.again, t = e.t < A.glide ? closest(e) : null; if (!t) return;
      if (dist(t, e.pos) > ECLIPSED.stand) walk(e, t.x, t.z, A.speed * rush, dt, ECLIPSED, true, false); face(e, t.x, t.z, dt * 9);
    }
    // To the place it has set its mind on, straight, and no further than the first wall.
    function rushes(e, dt) {
      const R = ECLIPSED.rush; if (e.t < R.wind) { const t = closest(e); if (t) { face(e, t.x, t.z, dt * 8); e.gx = t.x; e.gz = t.z; } return; } if (e.t > R.wind + R.slide) return;
      const x = e.gx - e.pos.x, z = e.gz - e.pos.z, d = Math.sqrt(x * x + z * z), left = Math.max(dt, R.wind + R.slide - e.t + dt), go = Math.min(R.far / R.slide * rush * dt, Math.max(0, d - 2) * dt / left);
      if (go > 0) { e.pos.x += x / d * go; e.pos.z += z / d * go; world.resolve(e.pos, girth(ECLIPSED.radius)); if (machines) machines.push(e.pos, girth(ECLIPSED.radius)); e.pos.y = floorAt(e.pos.x, e.pos.z); }
    }
    function eclipsed(e, dt) {
      const K = ECLIPSED; e.t += dt; e.cool -= dt; e.voiceT -= dt; e.sinceCall += dt; e.rushT -= dt; if (e.state === 'gone') return;
      if (st.free && (tier.tricks < 3 || st.dawn >= 1 || e.state === 'down' || e.state === 'descend')) { enter(e, 'gone'); return; }
      if (e.state === 'descend') { if (e.t > K.falls) enter(e, 'hunt'); return; }
      if (e.state === 'down') { if (e.t > lies()) { e.hp = e.max; enter(e, 'rise'); } return; }
      if (e.state === 'rise') { if (tier.tricks >= 1) gather(e, K.call); if (e.t > K.rise) enter(e, 'hunt'); return; }
      if (e.state === 'call') { gather(e, K.call); const t = closest(e); if (t) face(e, t.x, t.z, dt * 3); if (e.t > K.call.time) enter(e, 'hunt'); return; }
      if (e.state === 'again') {
        glide(e, dt); if (strike(e, K.again)) { enter(e, 'hunt'); e.cool = K.cooldown * tier.react; } return;
      }
      const t = closest(e); if (!t) return; const d = dist(t, e.pos);
      if (e.state === 'attack' || e.state === 'rush') {
        const W = e.state === 'rush' ? K.rush : K; if (W !== K) rushes(e, dt);
        if (strike(e, W)) { enter(e, 'hunt'); e.cool = K.cooldown * tier.react; } else if (e.t > W.blow[0] + K.again.after && raging(e)) enter(e, 'again'); return;
      }
      if (!st.free && (raging(e) && !e.raged || tier.tricks >= 3 && e.sinceCall > K.call.every)) { e.raged = e.raged || raging(e); enter(e, 'call'); return; }
      if (d < K.reach && e.cool <= 0) { face(e, t.x, t.z, 1); enter(e, 'attack'); return; }
      if (tier.tricks >= 2 && e.rushT <= 0 && e.cool <= 0 && d > K.rush.near && d < K.rush.far && sees(e.pos.x, e.pos.z, t.x, t.z)) { e.rushT = K.rush.every; enter(e, 'rush'); return; }
      // Whoever leaves it far behind finds that it has gone back into the sun, and comes down again nearer.
      e.awayT = d > 58 && !st.free ? e.awayT + dt : 0;
      if (e.awayT > 9) { e.awayT = 4; const p = comeUp(t.x, t.z, 24, 42, K.radius, undefined, false); if (p) { e.pos.x = e.tx = p.x; e.pos.z = e.tz = p.z; e.awayT = 0; e.led = false; e.state = 'gone'; enter(e, 'descend'); return; } }
      // (it stops at arm's length: any nearer and one would see nothing but its robe)
      if (d > K.stand || !sees(e.pos.x, e.pos.z, t.x, t.z)) walk(e, t.x, t.z, (e.hp < e.max / 2 || raging(e) ? K.rage : K.speed) * rush, dt, K, true, false); face(e, t.x, t.z, dt * 4);
      if (e.voiceT <= 0) { e.voiceT = rand(4, 8); const roars = Math.random() < .5; say(e, roars ? 'howl' : 'growl', 1); if (roars) tell({ type: 'boss', what: 'roar', x: e.pos.x, z: e.pos.z }); }
    }

    /* ---------- what the story wakes ---------- */
    function noise(x, z, r) { for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (!e.boss && gap(x, z, e.pos.x, e.pos.z) < r * SHADE.hearing * tier.senses) { e.heard = true; e.hx = x; e.hz = z; } } }
    // The host's (or theirs who play alone): the noise a thing makes, who comes for it, and what light does to them.
    function answer(ev) {
      const t = ev.type, m = ev.id !== undefined && t !== 'bell' ? MIRRORS[ev.id] : null;
      if (t === 'turn' || t === 'tick') { noise(m.crank.x, m.crank.z, NOISE.mirror); if (t === 'turn' && tier.place) { tide.wake(); group(m.x, m.z, tier.group + mates(), 22, 42); } else if (t === 'turn' || Math.random() < (.4 + .12 * st.stage) * tier.tempo) { if (tier.group > 1) group(m.x, m.z, (tier.group > 3 ? 2 : tier.group) + mates(), 22, 42); else riser(m.x, m.z, 22, 42); } }
      else if (t === 'catch') { spawnT = Math.max(spawnT, 5); for (const e of bodies) if (!e.boss && upright(e)) { const d = dist(e.pos, m); if (d < BEAM.flare) { enter(e, 'burn'); e.hp = 0; enter(e, 'down'); } else if (d < BEAM.blind) enter(e, 'burn'); } }
      else if (t === 'lit') { noise(ALTAR.x, ALTAR.z, NOISE.lens); spawnT = 3; waveA = rand(0, TAU); tide.wake(); }
      else if (t === 'flare') noise(ALTAR.x, ALTAR.z, 80);
      else if (t === 'hiccup') { if (!ev.by) dash(); }
      else if (t === 'bell') { const b = bellAt(); for (const e of bodies) if (!e.boss && dist(e.pos, b) < RING.reach) { e.lure = RING.last + rand(0, 1.5); e.goal = false; } }
      else if (t === 'freed') { for (const e of bodies) if (!e.boss && upright(e)) { enter(e, 'burn'); if (dist(e.pos, ALTAR) < 110) e.hp = Math.min(e.hp, 1.2); } spawnT = 6; }
    }
    function happen(list) { for (let i = 0; i < list.length; i++) { if (host) answer(list[i]); tell(list[i]); } const any = list.length > 0; list.length = 0; return any; }
    // It comes down at the altar at totality, or once the lens has burnt half through the moon (a quarter, at tier 4).
    function descent() {
      st.shadow = tier.tricks >= 2 && boss && upright(boss) && boss.state !== 'descend' && inWheel(boss.pos) ? ECLIPSED.shadow[tier.tricks - 2] : 1;
      if (boss || st.free || !targets.length || !(st.stage === 3 || st.lit && st.burn >= comesAt())) return;
      let t = targets[0]; for (const q of targets) if (dist(q, ALTAR) < dist(t, ALTAR)) t = q; const a = Math.atan2(t.x - ALTAR.x, t.z - ALTAR.z), p = world.resolve({ x: ALTAR.x + Math.sin(a + 2.4) * 15, z: ALTAR.z + Math.cos(a + 2.4) * 15 }, ECLIPSED.radius);
      spawn('eclipsed', p.x, p.z, 'descend').yaw = a;
    }

    /* ---------- a frame ---------- */
    const smooth = age => age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25));
    // ctx: { targets: the living survivors [{ x, z, yaw, moving, running, crouching, hidden, local, id, shots }], authoritative, players, pace }
    function update(dt, ctx = {}) {
      frameN++; clock += dt; targets = ctx.targets || NOBODY; host = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1);
      tier = ctx.tier || (o.tier ? o.tier() : D.PLAIN);
      if (tier !== tideOf) { tideOf = tier; tide = D.tide(tier); }
      rush = 1; if (Number.isFinite(ctx.pace) && ctx.pace > 0) rush *= ctx.pace;            // (a Blood Moon's: game.js)
      if (host) {
        noiseT -= dt;
        for (let i = 0; i < targets.length; i++) { const t = targets[i], k = keyOf(t), n = t.shots || 0; if (n > (shots.has(k) ? shots.get(k) : n)) noise(t.x, t.z, NOISE.shot); shots.set(k, n); if (noiseT <= 0) { const r = noiseOf(t); if (r > 0) noise(t.x, t.z, r); } }
        if (noiseT <= 0) noiseT = .25;
        RULE.dt = dt; RULE.targets = targets; RULE.tier = tier; step(st, RULE, EV); happen(EV); omen(); descent(); direct(dt); surround(dt);
        // One far from everybody thinks every third frame.
        for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; e.owed += dt; if ((frameN + e.id) % 3 && upright(e) && !e.boss && nearestTo(e.pos) > 45) continue; const owed = Math.min(.2, e.owed); e.owed = 0; if (e.boss) eclipsed(e, owed); else shade(e, owed); }
      } else {
        // Shown: between two frames everything goes on as it went.
        st.clock += dt; st.bell = Math.min(999, st.bell + dt); if (st.free) st.since += dt;
        for (let i = 0; i < bodies.length; i++) { const e = bodies[i], k = Math.min(1, dt * 10), go = upright(e) ? smooth(e.age += dt) : 0; e.t += dt; e.pos.x += (e.tx + e.vx * go - e.pos.x) * k; e.pos.z += (e.tz + e.vz * go - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k); }
      }
      if (machines) { hold(); machines.set(st, dt); }
      const open = st.gate >= .5 ? 'sun' : false; if (world.gateOpen !== open) world.gateOpen = open;
    }
    // A slab on its way up waits for whoever stands on it.
    function hold() { const list = machines.slabs; if (list) for (let i = 0; i < list.length; i++) { const s = list[i]; if (!s.on || s.goal !== 1) { if (s.held) machines.hold(s.id, false); continue; } let on = false; for (let k = 0; k < targets.length && !on; k++) on = machines.over(targets[k].x, targets[k].z, .5) === s; if (on !== s.held) machines.hold(s.id, on); } }

    /* ---------- hurt ---------- */
    function wound(e, damage) {
      if (e.bell) { happen(ring(st, EV)); return false; }
      if (!upright(e) || e.state === 'descend') return false; e.hp -= damage; e.hitAt = clock;
      if (e.hp > 0) { if (e.post !== null) { e.post = null; e.loose = clock + 2.5; } if (!e.boss && (e.state === 'roam' || e.state === 'search')) { let t = null; for (const q of targets) if (!t || dist(q, e.pos) < dist(t, e.pos)) t = q; if (t) { e.gx = t.x; e.gz = t.z; e.goal = true; e.lost = 0; enter(e, 'search'); } } return false; }
      e.hp = 0; enter(e, 'down'); return true;
    }
    // A shot of this machine's own: a guest keeps the sum of what it did to each, and tells the host.
    function hit(e, damage) { if (!e || e.dead) return false; if (host) return wound(e, damage); e.hitAt = clock; const sum = (dealt.get(e.id) || 0) + damage; dealt.delete(e.id); dealt.set(e.id, sum); return false; }
    // The burst of a laser: Shades burn away, the Eclipsed is cut. Returns whom it felled.
    function laser(x, z, range) {
      const down = [];
      if (host) { for (const e of bodies) if (upright(e) && gap(e.pos.x, e.pos.z, x, z) < range && sees(x, z, e.pos.x, e.pos.z) && wound(e, e.boss ? ECLIPSED.laser : 99)) down.push(e); noise(x, z, NOISE.laser); } return down;
    }
    const report = () => dealt.size ? [...dealt].slice(-REPORT).map(([id, total]) => [id, Math.round(total * 10)]) : null;
    const byId = id => id === 0 ? GREAT : bodies.find(q => q.id === id);
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the level over (adopt) only says where their sums stand: the host
      // before already counted those hits.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, REPORT)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue; const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total); if (first) continue; const e = byId(v[0]); if (e && !e.dead) wound(e, extra);
      }
    }

    /* ---------- partners ---------- */
    // Host to guests, ten times a second: [k*1e4, stage, mirrors*100 [3], bits (engaged 1 2 4, lit 8, free 16, held 32), burn*1000, dawn*1000,
    //   gate*100, bell*10, hiccups (below 0: the last came of a mirror), clock*10, bodies [[id, kind, x*10, z*10, yaw*100, state, attacks, hp*10]],
    //   how often those who wait have hissed]
    const tenths = v => Math.round(v * 10), cents = v => Math.round(v * 100);
    function frame() {
      const who = []; for (const up of [true, false]) for (const e of bodies) if (upright(e) === up && who.length < MOST) who.push([e.id, e.boss ? 1 : 0, tenths(e.pos.x), tenths(e.pos.z), cents(e.yaw), STATES.indexOf(e.state), e.attackN, tenths(e.hp)]);
      return [Math.round(st.k * 1e4), st.stage, st.mirrors.map(v => v >= 1 ? 100 : Math.min(99, cents(v))), (st.engaged[0] ? 1 : 0) | (st.engaged[1] ? 2 : 0) | (st.engaged[2] ? 4 : 0) | (st.lit ? 8 : 0) | (st.free ? 16 : 0) | (st.held ? 32 : 0), Math.round(st.burn * 1000), Math.round(st.dawn * 1000), cents(st.gate),
        tenths(Math.min(99, st.bell)), st.byMirror ? -st.slips : st.slips, tenths(st.clock), who, omens];
    }
    const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    // ts: the host's clock at this frame, in seconds (NaN: unknown).
    function apply(d, ts) {
      if (!Array.isArray(d) || d.length < 11 || !nums(d[2], 3) || !Array.isArray(d[10]) || ![0, 1, 3, 4, 5, 6, 7, 8, 9].every(i => Number.isFinite(d[i]))) return;
      // What changed is told as it happened on the host; to one who joins late, all of it at once and quietly.
      const ev = [], put = (type, more) => ev.push({ type, ...more }), on = bit => !!(d[3] & bit), was = homeOf(st), quiet = fresh && (d[9] > 60 || on(16)); fresh = false;
      st.k = clamp01(d[0] / 1e4); st.held = on(32); st.clock = Math.max(st.clock - .5, d[9] / 10); st.burn = clamp01(d[4] / 1000); st.dawn = clamp01(d[5] / 1000); let fit = false;
      for (let i = 0; i < 3; i++) {
        const old = st.mirrors[i], now = clamp01(d[2][i] / 100), going = on(1 << i); st.mirrors[i] = now; if (now >= 1 && old < 1) { fit = true; put('catch', { id: i, n: 0 }); } else if (going && !st.engaged[i]) put('turn', { id: i }); else if (going && now < 1 && Math.floor(now * 6) > Math.floor(old * 6)) put('tick', { id: i }); st.engaged[i] = going;
      }
      let n = was; for (const e of ev) if (e.type === 'catch') e.n = ++n;
      const slips = Math.abs(d[8]) | 0; if (slips > st.slips) { put('hiccup', { n: slips, by: d[8] < 0 }); if (d[8] > 0) st.blink = task(tier).last; } st.slips = slips; st.byMirror = d[8] < 0;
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
      if (Number.isFinite(d[11])) { if (d[11] > omens && !quiet) hiss(); omens = d[11]; }
    }
    // How fast it goes on the host, so that between two frames it can go on. A leap (it came down elsewhere) is taken at once.
    function reckon(e, x, z, ts) {
      if (gap(x, z, e.tx, e.tz) > 9) { e.pos.x = e.tx = x; e.pos.z = e.tz = z; e.hostTs = undefined; }
      if (!Number.isFinite(ts) || !Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      else if (ts > e.hostTs) { const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && vx * vx + vz * vz < (e.boss ? 400 : 144); e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; }
      e.hostTs = ts; e.age = 0; e.tx = x; e.tz = z;
    }
    // This machine takes the level over from a host who left: new creatures get numbers past those it knows, and partners' sums
    // are taken as already counted.
    function adopt() {
      for (const e of bodies) { nextId = Math.max(nextId, e.id + 1); e.seenAttack = e.attackN; e.goal = false; e.eyeT = 0; e.post = null; } dealt.clear(); applied.clear(); baseline = host = true; st.next = rand(14, 24); st.alone.fill(false); spawnT = 4;
    }

    // from: 'start', or 'back' from the level after: the sun is free, the gate stands open, the mirrors are home.
    function build(seed, from = 'start', onto) {
      clear(); world = onto || P.world(seed | 0 || 1); way = guide(world); nav = way.nav; machines = P.machines ? P.machines(world) : null; entered = from === 'back' ? 'back' : 'start'; st = initialState(seed, entered); world.gateOpen = st.free ? 'sun' : false;
      for (const m of [dealt, applied, shots]) m.clear(); for (const c of camps) c.met = false; baseline = false; fresh = true; nextId = 1; clock = 0; spawnT = 6; campT = 0; EV.length = 0;
      tier = o.tier ? o.tier() : D.PLAIN; tide = D.tide(tier); tideOf = tier; wants = 1; postT = 0; omens = 0; omened = false; fronts.clear();
      const b = bellAt(); GREAT.pos.x = b.x; GREAT.pos.z = b.z; if (machines) machines.set(st); return world;
    }
    return {
      build, clear, spawn, noise, hit, wound, laser, report, applyHits, frame, apply, adopt, sees, observed, bright, lamplight, cap,
      update(dt, ctx) { update(dt, ctx); },
      take: i => host && happen(take(st, i, EV)), light: () => host && happen(light(st, EV)), ring: () => host && happen(ring(st, EV)), free: () => { if (host && !st.free) { freed(st, EV); happen(EV); } },
      enemies() { foes.length = 0; for (let i = 0; i < bodies.length; i++) { const e = bodies[i]; if (upright(e) && e.state !== 'descend') foes.push(e); } return foes; },
      guest(on) { host = !on; },            // (before the first step says who runs the level)
      get st() { return st; }, get world() { return world; }, get machines() { return machines; }, get bodies() { return bodies; }, get boss() { return boss; }, get great() { return GREAT; },
      get host() { return host; }, get targets() { return targets; }, get clock() { return clock; }, get nav() { return nav; }, get entered() { return entered; }
    };
  }

  /* ================================================================ on the game's own scene */
  function create(env) {
    const quality = () => env.quality ? env.quality() : 'high', local = () => env.local && env.local(), THREE = env.THREE;
    const stage = P.stage ? P.stage(env) : null, figures = P.figures(Object.assign(Object.create(env), { quality })), sound = P.sound ? P.sound(env) : null;
    // What is told to the sound (sound.js knows these by name): the picture tells it turn, catch, beam, burn, slab, hiccup, gate, freed
    // and sea-fall as they are seen; from here come bell, shade-rise, shade-hiss, boss-come, boss-roar, boss-down, step.
    const hear = (what, x, y, z, more) => { if (sound && sound.on) sound.on(what, x, y, z, more); };
    if (stage) { stage.hear = hear; stage.group.add(figures.group); }
    const it = play({ moment, born: figures.born, gone: figures.gone, voice: env.voice, low: () => quality() === 'low', tier: () => env.tier ? env.tier() : D.PLAIN, point: (x, z) => new THREE.Vector3(x, 0, z), kill: e => env.onKill && env.onKill(e, false) });
    let shown = false, loading = null, loaded = false, frameN = 0, torch = 1, slipped = 0, warned = false;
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
      rise(ev) { hear('shade-rise', ev.x, .4, ev.z); burst(ev.x, ev.z, 1, 'salt'); }, hiss(ev) { hear('shade-hiss', ev.x, 1.6, ev.z); }, omen(ev) { hear('shade-hiss', ev.x, 1.6, ev.z); if (!ev.n && !TELL.hissed && env.caption) { TELL.hissed = true; env.caption('[They hiss, all at once. The lamps are about to fail.]'); } }, ash(ev) { burst(ev.x, ev.z, .9, 'stone'); },
      boss(ev) {
        const { what, x, z } = ev;
        if (what === 'come') { hear('boss-come', x, 3, z, 4.5); if (!ev.again) { banner('THE ECLIPSED', 'It came down out of the black sun', 'danger', 3); env.onBoss?.('comes', 'eclipsed'); } } else if (what === 'lands') { shake(.6 * nearby(x, z, 70)); burst(x, z, 2.4, 'salt'); if (ev.shades) msg('While it stands, its shadow is on the lens'); }
        else if (what === 'roar' || what === 'up' && ev.calls) hear('boss-roar', x, 3, z); else if (what === 'call') { hear('boss-roar', x, 3, z); shake(.35 * nearby(x, z, 60)); msg('It is calling the Shades'); } else if (what === 'down') { hear('boss-down', x, 2, z); banner('THE ECLIPSED FALLS', `It will rise again in ${ev.lies} seconds`, 'objective', 2.6); env.onBoss?.('falls', 'eclipsed'); }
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
      const me = ctx.local || null, eye = ctx.viewer || me || START, bodies = it.bodies, st = it.st; it.update(dt, ctx);
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      for (let i = 0; i < bodies.length; i++) blow(bodies[i], bodies[i].boss ? ECLIPSED.reach : SHADE.reach, bodies[i].stats.damage, me);
      if (frameN % 8 === 1) figures.nearFirst(eye);
      figures.tick(); for (let i = 0; i < bodies.length; i++) figures.show(bodies[i], dt, eye, st.free);
      slipped = Math.max(0, slipped - dt / 3.2); torch += ((slipped > .5 ? .2 + .8 * Math.abs(Math.sin(frameN * .6)) : 1) - torch) * Math.min(1, dt * 10);
      if (stage) { stage.casting = ctx.moving ? 1 : figures.casts ? 2 : 0; stage.update(eye, null, dt, st); }
      if (sound && sound.update) { const at = me || local() || eye; EAR.x = at.x; EAR.y = (at.y || 0) + 1.7; EAR.z = at.z; EAR.yaw = at.yaw || 0; EAR.wind = stage && stage.life ? stage.life.wind || null : null; if (sound.setIndoors && it.world) sound.setIndoors(it.world.under(at.x, at.z) ? 1 : 0); sound.update(dt, st, EAR); }
    }

    /* ---------- the game's questions ---------- */
    // The nearest thing a shot meets within `max` that can answer it, a creature or the great bell: { e, distance, y, head }.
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
      if (!e || !e.eclipse || e.dead) return false; if (e.type !== 'bell' && env.blood) env.blood(e.pos.x, (e.pos.y || 0) + e.stats.height * .6, e.pos.z, dir, Math.min(2, damage * .5)); return it.hit(e, damage);
    }
    const blocks = (x, y, z) => !!it.world && it.world.blocks(x, y, z);
    function bodyBlocks(from, to, r) {
      const stops = (p, min) => { const now = dist(to, p); return now < min && now < dist(from, p); };
      for (const e of it.bodies) if (!e.dead && e.state !== 'rise' && e.state !== 'descend' && stops(e.pos, r + e.stats.radius * .8)) return true;
      return false;
    }
    // Out of the walls, and off the slab that is just coming up.
    function resolve(p, r) { if (!it.world) return p; it.world.resolve(p, r); if (it.machines && it.machines.push(p, r)) it.world.resolve(p, r); return p; }

    /* ---------- on, off, given back ---------- */
    // from: 'start', or 'back' from the level after it.
    function build(seed, from = 'start') { const world = it.build(seed, from); slipped = 0; warned = false; TELL.rung = TELL.hissed = false; if (sound && sound.stop) sound.stop(); if (stage) stage.use(world); load(); return world; }
    function setShown(on) { if (on === shown) return; shown = on; if (stage) stage[on ? 'show' : 'hide'](); if (!on) { it.clear(); if (sound && sound.stop) sound.stop(); } }
    // Before a compile pass (game.js warmLevel): all the picture may ever draw, and one body of each kind. Returns the way back.
    function prewarm() {
      if (!shown) return () => {}; const camera = env.camera, undo = stage ? stage.prewarm(camera) : null, back = figures.prewarm(camera ? camera.position : START); return () => { back(); if (undo) undo(); };
    }

    // For the HUD and for partners' screens. (One object, filled anew: it is asked for several times a frame.)
    const STATUS = { relics: 0, mirrors: [false, false, false], turning: [0, 0, 0], engaged: [false, false, false], gate: 0, burn: 0, left: 0, eclipse: 0, k: 0, stage: 0, stageName: '', dawn: 0, hiccups: 0, eclipsed: 'none', bossHp: 0, shades: 0, entered: 'start', loaded: false, run: 0 };
    function status(p = local()) {
      const st = it.st, S = STATUS, b = it.boss; S.relics = homeOf(st); for (let i = 0; i < 3; i++) { S.mirrors[i] = st.mirrors[i] >= 1; S.turning[i] = st.mirrors[i]; S.engaged[i] = st.engaged[i]; }
      S.gate = st.free ? 2 : st.lit ? 1 : 0; S.burn = st.burn; S.left = Math.ceil((1 - st.burn) * BURN); S.eclipse = Math.round(st.k * 100); S.k = st.k; S.stage = st.stage; S.stageName = STAGES[st.stage]; S.dawn = st.dawn; S.hiccups = st.slips; S.eclipsed = b ? b.state : 'none'; S.bossHp = b ? b.hp / b.max : 0;
      S.shades = 0; for (const e of it.bodies) if (!e.boss && !e.dead) S.shades++; S.entered = it.entered; S.loaded = loaded; S.run = p ? Math.max(0, Math.round(gap(p.x, p.z, EXIT.x, EXIT.z))) : 0; return S;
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
      return it.host && it.world && KINDS[type] ? it.spawn(type, x, z, how || (type === 'shade' ? 'roam' : 'hunt')) : null;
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
      enemies: it.enemies, lit: (x, z) => !!it.world && it.bright(x, z), ring: () => it.ring(),
      get relics() { for (let i = 0; i < 3; i++) RELIC[i] = it.st.mirrors[i] >= 1; return RELIC; }, get gateOpen() { return it.st.free; }, get torch() { return torch; }, get story() { return it.st; },
      get world() { return it.world; }, get stage() { return stage; }, get loaded() { return loaded; }, get dressed() { return loaded; }, get shown() { return shown; }
    };
  }

  return Object.freeze({
    START, BACK_ENTRY, EXIT, GATE, ALTAR, MIRRORS, RELICS: MIRRORS, get SUPPLIES() { return P.SUPPLIES || OWN.supplies; }, get PADS() { return P.PADS || OWN.pads; },
    TURN, TURN_REACH, UNWIND, BURN, ECLIPSE, DAWN, BLINK, TASK, OMEN, FEAR, SCORCH, BEAM, RING, NOISE, STAGES, STAGE_AT, MANY, SHADE, ECLIPSED, STATES, LOST,
    stageOf, eclipseRate, burnRate, turnRate, canTake, atGate, inWheel, noiseOf, leaving, inBeam, areaAt, inTown, floorAt, initialState, step, take, light, ring, girth, guide, play, create
  });
});
