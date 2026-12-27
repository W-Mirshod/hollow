// The Hollow: The Hollow Heart, the last level: its rules, its creatures and what partners are told. Under the hill lies the
// inside of something that never quite died: ten kilometres of dark country (the realm HollowAbyss, public/abyss) round a
// heart as high as a church. Four arteries run from it to four belfries. Ring the four bells (each guards itself its own
// way: fire, chains, water, a whispered order) and the arteries die one by one. Then kindle the four altars at once
// (partners hold an altar alight by standing on it; alone, each burns a while after one leaves it) and the Heart bursts.
// What lived in it comes out, the vault comes down, and there is one way: seven hundred metres north, up the last stair.
//
//   the rules    pure numbers: where the story's things are, what can be used, how a step changes the state
//   play(o)      an evening in the country without a picture of it: the state, the creatures' minds, the frames between
//                partners. It runs in node (tests/heart.test.js)
//   create(env)  bodies, blows, voices, words on the screen; the country itself is stage.js's
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    // (the pages that say where the story's things stand)
    for (const page of ['nave', 'belfry-fire', 'belfry-water', 'narthex', 'climb', 'stage']) require('./abyss/' + page + '.js');
    require('./plain/nav.js');
    module.exports = factory(require('./abyss/map.js'), require('./creature-ai.js'), require('./difficulty.js'));
  } else root.HollowHeart = factory(root.HollowAbyss, root.HollowCreatureAI, root.HollowDifficulty);
})(typeof self !== 'undefined' ? self : this, function (P, AI, D) {
  'use strict';
  const { START, DOOR, HEART, STAIR, BELFRIES, ALTARS, PADS } = P;
  const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a), clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const angle = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };

  /* ================================================================ where the story's things are */
  // Every place is told by the page that built it (public/abyss: P.KEY, P.VENTS, P.WINCHES ...).
  const [ASH, CHAINS, DROWNED, WHISPERS] = BELFRIES;
  // r: from how far off one can use it.
  const spots = (list, r) => Object.freeze(list.map((v, id) => Object.freeze({ x: v.x ?? v[0], z: v.z ?? v[1], r: r || v.r, phase: v.phase, id })));
  let kept = null;
  function sites() {
    if (kept) return kept;
    const one = (v, r) => spots([v], r)[0];
    return kept = Object.freeze({
      key: one(P.KEY, 2), door: one(DOOR, 4), vents: spots(P.VENTS), winches: spots(P.WINCHES, 2.4), chimes: spots(P.CHIMES, 2.4),
      sluice: one(P.SLUICE, 2.6), lake: one(P.LAKE), bells: spots([P.BELL_ASH, P.BELL_DROP, ...P.BELLS_WATER], 3.4), exit: EXIT
    });
  }
  // Out: near the top of the last stair, in the light.
  const EXIT = Object.freeze({ x: STAIR.x, z: STAIR.z - 38.5 });
  // What the game lays out: boxes of ammunition and laser charges, at the start, by every belfry on the side one comes from,
  // round the Heart and along the run. [x, z] in metres; the game sets each clear of what stands there. One marked `true` lies there however hard the level is (difficulty.js).
  const beside = (b, side) => { const d = Math.hypot(b.x, b.z), out = b.r + 9; return [b.x - b.x / d * out - b.z / d * side, b.z - b.z / d * out + b.x / d * side]; };
  const SUPPLIES = Object.freeze({
    ammo: Object.freeze([[-3.4, 336], [4, 306], ...BELFRIES.flatMap(b => [beside(b, 5), beside(b, -9)]), [-20, 5, true], [20, -5, true], [-9, -96], [7, -240], [-6, -400], [6, -560], [-3, -676]]),
    lasers: Object.freeze([[5, 312], beside(CHAINS, 12), beside(WHISPERS, 12), [16, -88], [5, -480]])
  });
  // Before the ritual, by the Heart: medicine that is always there, however little the level leaves elsewhere.
  const TINS = Object.freeze([Object.freeze({ x: -21.5, z: 3 }), Object.freeze({ x: 21.5, z: -3 })]);
  // Where a point is, by the story's names: 'narthex', a belfry's id, 'heart', 'stair', or '' in the open country.
  function areaOf(x, z) {
    if (Math.abs(x) < 17 && z > DOOR.z && z < DOOR.z + 46) return 'narthex';
    if (Math.abs(x - ASH.x) < 11 && z > ASH.z && z < ASH.z + 72) return 'ash';   // (its hall)
    for (const b of BELFRIES) if (Math.hypot(x - b.x, z - b.z) < b.r + 12) return b.id;
    return Math.hypot(x, z) < HEART.ring + 6 ? 'heart' : Math.abs(x) < 26 && z < STAIR.z + 34 ? 'stair' : '';
  }
  // How high the ground lies: nought everywhere but on the last stair.
  const floorAt = (x, z) => z < STAIR.z && Math.abs(x) < STAIR.half + 1 ? P.stairHeight(x, z) : 0;

  /* ================================================================ the rules */
  // The Belfry of Ash: a vent is quiet (0), glows (1: about to burst) or bursts (2). Each has its own moment, so that the
  // fire goes through the hall in waves and there is always a way for whoever waits for it.
  const VENT = Object.freeze({ period: 4.2, warn: .9, burst: 1.25, damage: 30 });
  function ventPhase(v, clock) {
    const t = momentOf(v, clock); return t < VENT.burst ? 2 : t > VENT.period - VENT.warn ? 1 : 0;
  }
  const momentOf = (v, clock) => (((clock / VENT.period + (v.phase ?? v.x * .0575 + v.z * .1525)) % 1 + 1) % 1) * VENT.period;   // seconds since its last burst began
  // The same as air.js draws it: 0 at rest, sparks up to `fire`, the flame up to `out`, then smoke until 1.
  function ventShown(v, clock) {
    const t = momentOf(v, clock), { fire, out: ends } = P.VENT, sparks = t - VENT.period + VENT.warn;
    return sparks > 0 ? sparks / VENT.warn * fire : t < VENT.burst ? fire + t / VENT.burst * (ends - fire) : t < VENT.burst + 1.3 ? ends + (t - VENT.burst) / 1.3 * (1 - ends) : 0;
  }
  const WIND = 6;                        // the Belfry of Chains: seconds somebody must stand at each of the three winches
  const DRAIN = 16;                      // the Drowned Belfry: seconds until the lake has run out
  // The Belfry of Whispers: in which order the four chimes want to be rung. It is carved on the tower.
  function chimeOrder(seed) {
    let s = (seed | 0) ^ 0x5bd1e995; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); return ((s ^ s >>> 15) >>> 0) / 4294967296; };
    const out = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  // The ritual. kindle: seconds on an altar to light it. burn: how long it burns once left (alone, all four must be lit
  // within it; a partner holds one by standing on it).
  const RITUAL = Object.freeze({ kindle: 3, burnSolo: 34, burnCoop: 24, reach: 2.3 });
  // How long the flames and how far off the vault are, by the level's place in the run. The race stays one that can be won.
  const SLACK = Object.freeze([1, 1.1, 1, .93, .86]), slack = tier => SLACK[tier.place] || 1;
  const burnFor = (players, tier = D.PLAIN) => (players > 1 ? RITUAL.burnCoop : RITUAL.burnSolo) * slack(tier);
  // Three or four have an altar each and would be done in one breath: on the harder levels the flame then takes longer to catch.
  const kindleFor = (players, tier = D.PLAIN) => RITUAL.kindle * (1 + tier.tricks * .55 * Math.min(1.5, Math.max(0, players - 2)));
  // The run. The vault comes down from behind. Its front is a circle round the way out, told as metres of z where it crosses
  // the Processional; what lies further out than it is under stone. It starts `lead` metres behind the last survivor,
  // wherever they are, and keeps to them: it creeps when it is close, hurries when it is far behind, and comes in heaves,
  // so that one on foot can stop for breath and nobody can stay. `grace`: metres inside it before it is the end.
  const RUN = Object.freeze({ rupture: 5, wait: 5, lead: 62, slow: 2.2, fast: 8, heave: 11, grace: 24, blow: 34, every: 16 });
  const out = p => dist(p, EXIT);
  const paceOf = (gap, tier = D.PLAIN) => Math.min(RUN.fast, Math.max(RUN.slow, 1.1 + gap * .045)) / slack(tier);
  // Metres between a survivor and the front (below 0: it has them).
  const ahead = (st, p) => st.stage === 'escape' ? st.front - EXIT.z - out(p) : Infinity;
  const STAGES = Object.freeze(['towers', 'ritual', 'rupture', 'escape']);

  // The things that live here. Speeds in m/s; model: the creature it is drawn as (creatures.js); size: metres tall.
  const KINDS = Object.freeze({
    ringer: Object.freeze({ name: 'Bellringer', model: 'ringer', kind: 'stalker', hp: 6.5, walk: 1.3, chase: 4.15, reach: 1.7, damage: 26, cooldown: 1.5, radius: .45, height: 2.25, head: 1.95, size: 2.25, vision: 17, hearing: 1 }),
    drowned: Object.freeze({ name: 'The Drowned', model: 'drowned', kind: 'crawler', hp: 3.6, walk: 1.6, chase: 5.3, reach: 2.1, damage: 16, cooldown: 1.15, radius: .5, height: 1.15, head: .75, size: 1.15, vision: 11, hearing: 1.2 }),
    ashen: Object.freeze({ name: 'The Ashen', model: 'ashen', kind: 'shrieker', hp: 4.6, walk: 2, chase: 5.9, reach: 1.5, damage: 20, cooldown: 1.25, radius: .42, height: 1.85, head: 1.62, size: 1.85, vision: 15, hearing: 1 }),
    mother: Object.freeze({ name: 'The Hollow Mother', model: 'mother', kind: 'warden', hp: 170, walk: 2.2, chase: 4.7, reach: 3.2, damage: 58, cooldown: 2.1, radius: 1.15, height: 5.6, head: 4.85, size: 5.6, vision: 60, hearing: 3, boss: true, down: 11, blows: Object.freeze([.7, 1.7]), twice: Object.freeze([.7, 1.7, 2.7]) })
  });
  const KIND_IDS = Object.keys(KINDS);
  // A blow's timing, seconds from its start: when the arm lands, and last when it is over (a kind's own `blows` instead).
  const BLOWS = Object.freeze([.3, .9]);
  const STATES = Object.freeze(['rise', 'roam', 'hunt', 'attack', 'down', 'dead', 'toll', 'call', 'sink']);   // (the last two: the Mother's)
  // What the Mother has in hand, by the tricks awake (difficulty.js): 1 a group comes up with her each time she rises again;
  // 2 half dead, she stands and calls one; 3 she calls again and again, her second blow follows the first (her `twice`), she
  // cuts off whoever is `lost` metres ahead of her in the run, and with the third
  // altar lit she breaks out for `out` seconds and goes under again.
  //   call: seconds she stands calling: the moment to shoot    sink: seconds until she is under    every: seconds between two calls
  //   from, to: metres from the hunted at which those she calls come up    flank: how near the way out she only comes from the side
  //   step: metres she comes with each blow, by the tricks awake
  //   back: how much of her health she has when she gets up    held: seconds she stands before what she cannot get past
  const MOTHER = Object.freeze({ call: 2.2, sink: 2.6, every: 40, out: 30, step: Object.freeze([0, 0, .5, .75]), from: 24, to: 40, lost: 58, flank: 80, back: .45, held: 4 });
  const riseOf = e => e.boss ? 2.6 : 1.5;
  // The bell carries (the first trick): a Bellringer that catches sight of somebody stands and swings its bell for `time`
  // seconds; then all within `reach` metres come. A hit before that, and it does not ring. `again`: seconds until it may.
  const TOLL = Object.freeze({ time: 1.8, reach: 60, again: 30 });
  // Out of the ground (the second): in the ritual one wave is a feint, and as many seconds later others come up behind.
  const FEINT = 3;
  // How far things are heard, in metres of open country.
  const NOISE = Object.freeze({ shot: 85, run: 20, walk: 8, crouch: 2, water: 2, drive: 45, bell: 170, chime: 34, wrong: 90, winch: 45, door: 40, laser: 60 });
  function noiseOf(t, water) {
    if (!t || t.hidden) return 0;
    if (Math.hypot(t.vx || 0, t.vz || 0) > 9) return NOISE.drive;
    return t.moving ? (t.crouching ? NOISE.crouch : t.running ? NOISE.run : NOISE.walk) * (inWater(t.x, t.z, water) ? NOISE.water : 1) : 0;
  }
  const inWater = (x, z, level) => { const l = sites().lake; return level > .05 && Math.hypot(x - l.x, z - l.z) < l.r; };

  // What a survivor at p could use now: 'key', 'door', 'bell:0'..'bell:3', 'winch:0'..'winch:2', 'sluice', 'chime:0'..'chime:3',
  // or null. slack: how much further a partner may seem (their place reaches the host a little late).
  function usable(st, p, slack = 0) {
    if (st.stage !== 'towers') return null;
    const s = sites(), near = o => dist(p, o) < o.r + slack;
    if (!st.door) return !st.key && near(s.key) ? 'key' : near(s.door) ? 'door' : null;
    if (!st.towers[0] && near(s.bells[0])) return 'bell:0';
    if (!st.towers[1] && st.lowered >= 1 && near(s.bells[1])) return 'bell:1';
    if (!st.towers[2] && st.water <= 0 && near(s.bells[2])) return 'bell:2';
    for (const w of s.winches) if (st.winches[w.id] < 1 && st.winding[w.id] === null && near(w)) return 'winch:' + w.id;
    if (st.drain === 0 && near(s.sluice)) return 'sluice';
    if (!st.towers[3]) for (const c of s.chimes) if (near(c)) return 'chime:' + c.id;
    return null;
  }
  // Why a bell cannot be rung yet ('chains', 'water': asked at the lake's edge too), or ''.
  function locked(st, p) {
    if (st.stage !== 'towers' || !st.door) return '';
    const { bells: b, lake: l } = sites();
    return !st.towers[1] && st.lowered < 1 && dist(p, b[1]) < b[1].r + 1 ? 'chains' : !st.towers[2] && !st.drain && dist(p, l) < l.r + 3 ? 'water' : '';
  }
  // The altar somebody at p stands at, or -1.
  const altarAt = (p, slack = 0) => ALTARS.findIndex(a => dist(p, a) < RITUAL.reach + slack);
  // 'forward': up the last stair and out.
  const leaving = (p, stage) => stage === 'escape' && Math.abs(p.x - EXIT.x) < STAIR.half + .5 && p.z < EXIT.z + .5 ? 'forward' : null;

  function initialState(seed) {
    return { stage: 'towers', clock: 0, seed: seed | 0, key: false, door: false, towers: [false, false, false, false], winches: [0, 0, 0], winding: [null, null, null], lowered: 0,
      water: 1, drain: 0, chimes: [], order: chimeOrder(seed), wrongs: 0, altars: [0, 0, 0, 0], kindle: [0, 0, 0, 0], since: 0, front: 0 };
  }
  // One step of the rules. ctx: { dt, players, targets: the living survivors, tier, held: the flames do not burn down }. Returns what happened, as a list of { type, ... }.
  function step(st, ctx) {
    const dt = ctx.dt, ev = [], list = ctx.targets || [], tier = ctx.tier || D.PLAIN, burn = burnFor(ctx.players || 1, tier), catches = kindleFor(ctx.players || 1, tier), s = sites();
    st.clock += dt;
    if (st.stage === 'towers') {
      // A winch that was started turns while somebody stands at it; it stops when left and keeps what it has.
      for (const w of s.winches) if (st.winding[w.id] !== null && st.winches[w.id] < 1) {
        if (!list.some(t => dist(t, w) < w.r + .6)) continue;
        const was = st.winches[w.id], now = st.winches[w.id] = Math.min(1, was + dt / WIND);
        if (now >= 1) ev.push({ type: 'winchDone', id: w.id }); else if (Math.floor(now * WIND) > Math.floor(was * WIND)) ev.push({ type: 'winchTick', id: w.id });
      }
      if (st.lowered < 1 && st.winches.every(v => v >= 1)) { st.lowered = Math.min(1, st.lowered + dt / 3.5); if (st.lowered >= 1) ev.push({ type: 'lowered' }); }
      if (st.drain > 0 && st.water > 0) { st.water = Math.max(0, st.water - dt / DRAIN); if (st.water <= 0) ev.push({ type: 'drained' }); }
      if (st.towers.every(Boolean)) { st.stage = 'ritual'; ev.push({ type: 'ritual' }); }
    } else if (st.stage === 'ritual') {
      for (const a of ALTARS) {
        const i = a.id, on = list.some(t => dist(t, a) < RITUAL.reach);
        if (st.altars[i] > 0) { st.altars[i] = on ? burn : ctx.held ? st.altars[i] : Math.max(0, st.altars[i] - dt); if (st.altars[i] <= 0) ev.push({ type: 'gutter', id: i }); }
        else if (!on) st.kindle[i] = Math.max(0, st.kindle[i] - dt * 2);
        else if ((st.kindle[i] += dt) >= catches) { st.kindle[i] = 0; st.altars[i] = burn; ev.push({ type: 'kindle', id: i }); }
      }
      if (st.altars.every(v => v > 0)) { st.stage = 'rupture'; st.since = 0; ev.push({ type: 'rupture' }); }
    } else {
      st.since += dt;
      const last = list.reduce((far, t) => Math.max(far, out(t)), 0);
      if (st.stage === 'rupture') {
        if (st.since >= RUN.rupture) { st.stage = 'escape'; st.since = 0; st.front = EXIT.z + (last || dist(HEART, EXIT)) + RUN.lead * slack(tier); ev.push({ type: 'escape' }); }
      } else if (st.since > RUN.wait) {
        const was = st.front, gap = last ? was - EXIT.z - last : 0;
        st.front = Math.max(EXIT.z, was - dt * paceOf(gap, tier) * (1 - .7 * Math.cos(st.since / RUN.heave * TAU)));
        if (Math.floor(was / RUN.every) !== Math.floor(st.front / RUN.every)) ev.push({ type: 'fall', z: st.front });
      }
    }
    return ev;
  }
  // A use by somebody (whom usable() let): changes st, returns what happened.
  function use(st, id) {
    const ev = [], [what, n] = String(id).split(':'), i = n | 0;
    if (st.stage !== 'towers') return ev;
    if (what === 'key' && !st.key) { st.key = true; ev.push({ type: 'key' }); }
    else if (what === 'door' && !st.door) { if (st.key) st.door = true; ev.push({ type: st.door ? 'door' : 'locked' }); }
    else if (what === 'bell' && st.towers[i] === false) { st.towers[i] = true; ev.push({ type: 'bell', id: i }); }
    else if (what === 'winch' && st.winches[i] < 1 && st.winding[i] === null) { st.winding[i] = st.clock; ev.push({ type: 'winch', id: i }); }
    else if (what === 'sluice' && st.drain === 0) { st.drain = st.clock || .001; ev.push({ type: 'sluice' }); }
    else if (what === 'chime' && !st.towers[3] && i < 4) {
      if (i !== st.order[st.chimes.length]) { st.chimes = []; st.wrongs++; ev.push({ type: 'wrong', id: i }); return ev; }
      st.chimes.push(i); ev.push({ type: 'chime', id: i, n: st.chimes.length });
      if (st.chimes.length === 4) { st.towers[3] = true; ev.push({ type: 'bell', id: 3 }); }
    }
    return ev;
  }

  /* ================================================================ an evening of it, without a picture */
  // Everything here is said to whoever shows it through o, all of it optional:
  //   moment(ev, quiet)   something happened (step and use say what; and 'down', 'rises', 'behind' of the creatures)
  //   born(e), gone(e)    a creature came or went
  //   voice(kind, cue, x, y, z, volume), low() (a weak machine), creepy(), scares() (may the level frighten on its own?)
  //   point(x, z)         what a creature keeps its place in
  //   tier()              how hard the level is (difficulty.js); every update says it too
  const LOST = 78;                       // metres from every survivor at which one of them is given up
  const POST = 150, POST_LOST = 205;     // a belfry's own Bellringer is there while somebody is this near, and gone beyond that
  const SIGHT = 1.75;                    // in the open they see so much further than in the corridors their eyes were made for
  const MOST = 28;                       // bodies a frame carries at most
  // Their way over the ground and their sight are the engine's (P.nav, public/plain/nav.js): whoever hunts somebody within its
  // reach walks its field, round everything. A field is spread for the hunted, not for each hunter's whims; so one that only
  // goes about, or is on its way from far off, feels its way: straight on, and along whatever is met.
  // girth: how near a wall one of them comes. The field leads through whatever a man's hips pass, so shoulders may brush.
  const girth = radius => radius > .5 ? .74 : .27;
  function guide(world) {
    const nav = P.nav(world), way = { x: 0, z: 0, far: 0 };
    return {
      nav,
      steer(e, x, z, r, hunting) {
        const d = Math.hypot(x - e.pos.x, z - e.pos.z);
        // (taken up well inside the field's edge and kept up to it: the way round a wall may first lead outward)
        e.led = !!hunting && Math.max(Math.abs(x - e.pos.x), Math.abs(z - e.pos.z)) < nav.reach - (e.led ? 1 : 8);
        if (e.led) { nav.steer(e.pos, { x, z }, r, way); if (way.far < Infinity) return way; }
        const go = Math.min(d, 2.2), a = Math.atan2(x - e.pos.x, z - e.pos.z);
        for (let i = 0; i < 12; i++) {
          const turn = Math.ceil(i / 2) * .5 * (i % 2 === (e.side || 0) ? 1 : -1), nx = e.pos.x + Math.sin(a + turn) * go, nz = e.pos.z + Math.cos(a + turn) * go;
          if (!world.clear(nx, nz, r) || !world.clear((nx + e.pos.x) / 2, (nz + e.pos.z) / 2, r)) continue;
          if (i > 2) e.side = turn > 0 ? i % 2 : 1 - i % 2; way.x = nx; way.z = nz; return way;
        }
        way.x = x; way.z = z; return way;
      },
      sees: (ax, az, bx, bz) => nav.sees({ x: ax, z: az }, { x: bx, z: bz }, 1.35)
    };
  }
  function play(o = {}) {
    const say = (e, cue, volume) => { if (o.voice) o.voice(e.voiceKind, cue, e.pos.x, KINDS[e.type].head, e.pos.z, volume, e.type); };
    const tell = (ev, quiet = false) => { if (o.moment) o.moment(ev, quiet); };
    const bodies = [], queue = [], shots = new Map(), dealt = new Map(), applied = new Map();
    let world = null, nav = null, st = initialState(1), host = true, players = 1, rush = 1, targets = [], mother = null, baseline = false;
    let frameN = 0, nextId = 1, clock = 0, noiseT = 0, spawnT = 0, waveT = 0, waveA = 0, winched = false, shallow = false, wrongs = 0, behindT = 45, opening = 0, toldAt = NaN, creeps = 0;
    let tier = D.PLAIN, tide = D.tide(tier), feint = false;
    const posts = [0, 0, 0, 0];          // seconds until a belfry has its Bellringer again
    const keyOf = t => t.id || (t.local ? 'me' : 'x');
    const alive = () => bodies.filter(e => e.state !== 'dead');
    const own = () => (o.low && o.low() ? 6 : 8) + Math.min(2, players - 1), cap = () => D.crowd(tier, own(), !!(o.low && o.low()), players);
    function setTier(t) { if (t && t !== tier) { tier = t; tide = D.tide(t); } }
    const nearestTo = p => { let d = Infinity; for (const t of targets) d = Math.min(d, dist(t, p)); return d; };
    const sees = (ax, az, bx, bz) => nav.sees(ax, az, bx, bz);
    const watched = (p, reach = 60) => targets.some(t => { const d = dist(t, p); return d < reach && !AI.outOfView(t.x, t.z, t.yaw || 0, p.x, p.z) && sees(t.x, t.z, p.x, p.z); });
    const room = (p, r) => world.clear(p.x, p.z, r) && areaOf(p.x, p.z) !== 'narthex' && ahead(st, p) > 12;

    // A tenth more health is a whole shot more for every one of them: what makes this place hard are the many, not the tough.
    const tough = () => Math.min(1, tier.health);
    // Until the Heart tears they are no keener or quicker than they ever were; that comes with the race.
    const calm = () => st.stage === 'towers' || st.stage === 'ritual', keen = () => calm() ? Math.min(1, tier.senses) : tier.senses, quick = () => calm() ? Math.min(1, 1 / tier.speed) : 1;

    /* ---------- who is there ---------- */
    function spawn(type, x, z, state = 'rise', id = nextId++) {
      const K = KINDS[type], e = { id, type, kind: K.kind, voiceKind: K.kind, heart: true, boss: !!K.boss, stats: { name: K.name, damage: K.damage, head: K.head, radius: K.radius, height: K.height },
        pos: o.point ? o.point(x, z) : { x, y: 0, z }, yaw: rand(0, TAU), hp: K.hp * tough(), max: K.hp * tough(), state, t: 0, dead: false, deadT: 0, goal: null, wander: null, wanderT: 0, lost: 99, prey: null, heard: null, eyeT: 0, home: null, owed: 0,
        attackN: 0, seenAttack: 0, struck: 0, saw: false, tollAt: 0, sent: false, cool: 1, voiceT: rand(2, 6), stuck: 0, hitAt: -9, still: false, lurkT: 0, lurkSeen: 0, tx: x, tz: z, tyaw: 0 };
      bodies.push(e); if (e.boss) mother = crown(e); if (o.born) o.born(e);
      if (state === 'rise') say(e, 'wake', e.boss ? 1 : .7);
      return e;
    }
    function drop(i) { const e = bodies[i]; bodies.splice(i, 1); if (e === mother) mother = null; if (o.gone) o.gone(e); }
    const clear = () => { while (bodies.length) drop(bodies.length - 1); queue.length = 0; };
    // Where one may come up, `from` to `to` metres round a place (toward: only on that side of it): out of a grave if there is
    // one, never close to anybody, and where nobody is looking if that can be had.
    function comeUp(at, from, to, r, toward) {
      let found = null, best = -1;
      for (let i = 0; i < 12 && best < 3; i++) {
        const a = toward === undefined ? rand(0, TAU) : toward + rand(-.8, .8), d = rand(from, to), x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d;
        const g = world.grave(x, z, 9), p = g && room({ x: g[0], z: g[1] }, r) ? { x: g[0], z: g[1] } : world.resolve({ x, z }, r);
        if (nearestTo(p) < Math.min(14, from) || !room(p, r)) continue;
        const score = (g ? 1 : 0) + (watched(p) ? 0 : 2); if (score > best) { best = score; found = p; }
      }
      return found;
    }
    // One more, if there is room for one. `must`: the story wants it, so whoever is furthest from everybody makes way.
    function riser(type, at, from, to, toward, must = false) {
      const up = alive();
      if (up.length >= cap()) {
        const far = must && up.filter(e => !e.boss && e.state === 'roam').sort((a, b) => nearestTo(b.pos) - nearestTo(a.pos))[0];
        if (!far || nearestTo(far.pos) < 30) return null; drop(bodies.indexOf(far));
      }
      const p = comeUp(at, from, to, KINDS[type].radius, toward); return p && spawn(type, p.x, p.z);
    }
    const later = (t, ...who) => queue.push({ t, who });
    // `n` together round a place, from as many sides as the level has, the first from `a`; `wait` seconds from now. They come one
    // after the other (a body a moment, never all in one frame) and know where to go.
    function group(n, kind, at, from, to, a = rand(0, TAU), wait = 0, sides = D.sides(tier, n, a)) { for (let i = 0; i < n; i++) later(wait + i * .15, kind(at), at, from, to, sides[i]); }

    // Who lives where: the marsh gives up its drowned, burnt ground its burnt; ringers anywhere.
    const NATIVE = { marsh: 'drowned', wax: 'ashen', teeth: 'ashen', organ: 'ashen' };
    const native = p => { const k = NATIVE[P.landAt(p.x, p.z)]; return k && Math.random() < .6 ? k : Math.random() < .7 ? 'ringer' : 'ashen'; };
    // By the tricks awake: how many at most are about one on the way through the country, how much longer it is until the next,
    // and at how many still standing the ritual holds its next wave back (two more for each survivor);
    // last, how much longer it is in the race until the next, where at the end of the run the Mother calls so many herself. Partners come to the Heart fresher, having shared the way: for each of them (more) every wave,
    // there and in the race, has one more.
    const WAY = [[5, 1, 5, 1], [5, 1, 5, 1], [4, 1.3, 2, .9], [3, 1.5, 1, 1.5]];
    const more = () => tier.place ? players - 1 : 0;
    function direct(dt) {
      for (let i = queue.length - 1; i >= 0; i--) if ((queue[i].t -= dt) <= 0) { const e = riser(...queue.splice(i, 1)[0].who); if (e) e.sent = tier.group > 1 && st.stage !== 'towers'; }
      if (!st.door || !targets.length) return;
      // Whoever everybody has left behind is not there any more, once nobody can see it go; stone buries the rest.
      for (let i = bodies.length - 1; i >= 0; i--) {
        const e = bodies[i], d = nearestTo(e.pos), far = e.home === null ? LOST : POST_LOST;
        if (e.state === 'dead' ? e.deadT > 7 : !e.boss && (ahead(st, e.pos) < -4 || d > far && (d > far + 60 || !watched(e.pos, 200)))) drop(i);
      }
      // As many as there may be are for the ritual and the race. On the way through the country come fewer, in small groups who
      // have to find whom they hunt, with real rests: whoever gets to the Heart has come a long way with little.
      const up = alive(), rung = st.towers.filter(Boolean).length, way = st.stage === 'towers' ? Math.min(2 + rung, WAY[tier.tricks][0]) : cap(), flow = tide.step(dt, up.length / way); spawnT -= dt;
      if (st.stage === 'towers') {
        const guards = 1;
        // Every belfry whose bell still hangs has a Bellringer walking round it.
        BELFRIES.forEach((b, k) => {
          posts[k] -= dt; if (st.towers[k] || posts[k] > 0 || nearestTo(b) > POST || up.filter(e => e.home === k).length >= guards) return;
          const e = riser('ringer', b, b.r, b.r + 22); posts[k] = !e ? 5 : up.filter(q => q.home === k).length + 1 < guards ? 1 : 75 / tier.tempo; if (e) { e.home = k; if (nearestTo(e.pos) > 45) e.state = 'roam'; }
        });
        // And round every survivor a few come up, more with each bell.
        if (spawnT > 0 || !flow) return;
        spawnT = rand(13, 22) * WAY[tier.tricks][1] / (1 + rung * .25) / Math.sqrt(players);
        const apart = targets.reduce((n, t, i) => n + (targets.slice(0, i).every(q => dist(q, t) > 90) ? 1 : 0), 0), want = Math.min(way, Math.floor(cap() / apart));
        const around = t => up.filter(e => dist(e.pos, t) < LOST).length, t = targets.slice().sort((a, b) => around(a) - around(b))[0];
        if (areaOf(t.x, t.z) === 'narthex' || around(t) >= want) return;
        if (tier.group > 1) group(Math.min(1 + (Math.random() < .35), want - around(t)), native, t, 30, 62); else riser(native(t), t, 30, 62);
      } else if (st.stage === 'ritual') {
        // They come wave on wave, each from another side: on a harder level not before somebody is there, or they would stand waiting.
        if (mother) { waveT = Math.max(waveT, 8); }        // (once she has gone under there is a breath)
        if (tier.place && (mother || nearestTo(HEART) > 60 || up.length > WAY[tier.tricks][2] + 2 * players + 2 * more())) return;
        if ((waveT -= dt) > 0 || !flow) return;
        waveT = (rand(14, 19) - (players - 1) * 2) / Math.sqrt(tier.tempo); waveA += TAU * .38;
        const n = (tier.tricks === 1 ? 2 : Math.min(2, tier.group)) + (players > 1) + more() + (players > 2 && tier.place ? 1 : 0) + (Math.random() < .5), some = () => Math.random() < .55 ? 'ringer' : 'ashen';
        if (tier.group < 2) { for (let i = 0; i < n; i++) riser(some(), HEART, 25, 46, waveA); return; }
        // Every other wave of a harder level is a feint: all from one side, and then others behind whoever turned to them.
        if (!(feint = !feint && tier.tricks > 1)) group(n, some, HEART, 25, 46, waveA);
        else { group(n, some, HEART, 25, 46, 0, 0, Array(n).fill(waveA)); const m = Math.ceil(n / 3); group(m, () => Math.random() < .5 ? 'drowned' : 'ashen', HEART, 25, 40, 0, FEINT, Array(m).fill(waveA + Math.PI)); }
      } else if (st.stage === 'escape') {
        // The burnt ones come out of the ground beside whoever runs. (She who is never long out of it: matron.)
        if (spawnT <= 0) {
          spawnT = rand(8, 13) * WAY[tier.tricks][3] / Math.sqrt(1 + more()); const t = targets[Math.random() * targets.length | 0], n = (tier.tricks === 1 && Math.random() < .5 ? 2 : 1) + more() + (players > 2), way = () => Math.atan2(EXIT.x - t.x, EXIT.z - t.z) + rand(-.9, .9);
          if (n < 2) riser('ashen', t, 24, 44, way()); else group(n, () => 'ashen', t, 24, 44, 0, 0, Array.from({ length: n }, way));
        }
      }
    }

    /* ---------- what goes on in one of them ---------- */
    function noise(x, z, r) { for (const e of bodies) if (Math.hypot(x - e.pos.x, z - e.pos.z) < r * KINDS[e.type].hearing * keen()) e.heard = { x, z }; }
    const lookedAt = (e, reach = 24) => targets.some(t => { const d = dist(t, e.pos); return !t.hidden && d < reach && (-Math.sin(t.yaw || 0) * (e.pos.x - t.x) - Math.cos(t.yaw || 0) * (e.pos.z - t.z)) / (d || 1) > .68 && sees(t.x, t.z, e.pos.x, e.pos.z); });
    const face = (e, p, k) => { e.yaw = angle(e.yaw, Math.atan2(p.x - e.pos.x, p.z - e.pos.z), Math.min(1, k)); };
    function hunt(e, at, cue = 'spot') { e.goal = { x: at.x, z: at.z }; if (e.state === 'roam') { e.state = 'hunt'; say(e, cue, .9); } }
    // Sent for somebody, it knows where they were.
    function comeFor(e) { let best = null; for (const t of targets) if (!t.hidden && (!best || dist(t, e.pos) < dist(best, e.pos))) best = t; e.sent = false; if (best) { hunt(e, best); e.lost = -6; } }
    // A Bellringer's bell has been heard.
    function toll(e, prey) {
      e.state = 'hunt'; e.t = 0; tell({ type: 'tolled', x: e.pos.x, z: e.pos.z });
      for (const q of bodies) if (!q.boss && dist(q.pos, e.pos) < TOLL.reach) { q.tollAt = clock + TOLL.again; if (q !== e && (q.state === 'roam' || q.state === 'hunt' && q.prey === null) && !(q.lurkT > 0)) { hunt(q, prey); q.lost = -14; } }
      if (st.stage === 'towers') { spawnT = Math.min(spawnT, 6); tide.wake(); }
    }
    function think(e, dt) {
      const K = KINDS[e.type]; e.t += dt; e.cool -= dt; e.voiceT -= dt; e.still = false;
      if (e.state === 'dead') { e.deadT += dt; return; }
      if (e.state === 'down') { if (e.t > K.down * tier.rests) { e.state = 'rise'; e.t = 0; e.hp = Math.round(e.max * MOTHER.back); e.dead = false; say(e, 'wake', 1); tell({ type: 'rises' }); if (tier.tricks >= 1) summon(e); } return; }
      if (e.state === 'rise') { if (e.t > riseOf(e)) { e.state = 'roam'; e.t = 0; if (e.sent) comeFor(e); } return; }
      if (e.boss && rage(e, dt)) return;
      if (e.stun > 0) { e.stun -= dt; e.still = true; return; }
      let near = null, nd = Infinity; for (const t of targets) { const d = t.hidden && !e.boss ? Infinity : dist(t, e.pos); if (d < nd) { nd = d; near = t; } }
      if (e.lurkT > 0) {
        // Put behind somebody: it stands quite still, its face to them. Seen for a breath, or come too close to, it screams.
        e.lurkT -= dt; if (near) face(e, near, dt * 4);
        e.lurkSeen = near && lookedAt(e) ? e.lurkSeen + dt : 0;
        if (near && nd > 3 && e.hitAt < clock - 1 && e.lurkT > 0 && e.lurkSeen < .5) { e.still = true; return; }
        e.lurkT = 0; e.lost = 0; e.saw = true; if (near) { hunt(e, near); tell({ type: 'turns', near }); }
      }
      // Its eyes, five times a second: the nearest it can see (she always knows where the nearest is).
      if ((e.eyeT -= dt) <= 0) {
        e.eyeT = .2; let best = null, bd = Infinity;
        for (const t of targets) { const d = dist(t, e.pos); if (d < bd && (e.boss || !t.hidden && d < K.vision * SIGHT * keen() * (t.crouching ? .5 : 1) && (d < 2.5 || sees(e.pos.x, e.pos.z, t.x, t.z)))) { bd = d; best = t; } }
        e.prey = best && keyOf(best);
      }
      const prey = e.prey === null ? null : targets.find(t => keyOf(t) === e.prey) || null, pd = prey ? dist(prey, e.pos) : Infinity;
      if (e.state === 'toll') { e.goal = prey ? { x: prey.x, z: prey.z } : e.goal; face(e, e.goal, dt * 5); if (e.t > TOLL.time) toll(e, e.goal); return; }
      if (e.type === 'ringer' && tier.tricks > 0) {
        if (prey && !e.saw && pd > 5 && clock > e.tollAt && clock - e.hitAt > 4 && e.state !== 'attack') { e.saw = true; e.state = 'toll'; e.t = 0; e.goal = { x: prey.x, z: prey.z }; say(e, 'spot', .9); tell({ type: 'toll', x: e.pos.x, z: e.pos.z }); return; }
        e.saw = !!prey || e.saw && e.lost < 6;
      }
      if (prey) { e.lost = 0; hunt(e, prey); }
      else {
        e.lost += dt; if (e.heard) { hunt(e, e.heard); e.lost = Math.min(e.lost, 2); }
        if (e.state === 'hunt' && (e.lost > 9 || e.lost > 1 && dist(e.goal, e.pos) < 1.4)) { e.state = 'roam'; e.wander = null; }
      }
      e.heard = null;
      if (e.state === 'attack') {
        const blows = e.blows || K.blows || BLOWS;
        if (e.struck < blows.length - 1 && e.t >= blows[e.struck]) { e.struck++; e.attackN++; }
        if (e.t > blows[blows.length - 1]) { e.state = prey ? 'hunt' : 'roam'; e.t = 0; }
      }
      if (prey && pd < K.reach) {
        face(e, prey, dt * 10);
        if (e.cool <= 0) { e.cool = K.cooldown * (calm() ? Math.max(1, tier.react) : tier.react); e.struck = 0; e.state = 'attack'; e.t = 0; say(e, 'attack', .9); }
        return;
      }
      if (e.state === 'attack') return;
      if (e.voiceT <= 0) { e.voiceT = rand(4, 9); say(e, e.state === 'hunt' ? 'chase' : 'idle', .6); }
      // Where to: the survivor or the noise. Otherwise round its belfry, or about, and by and by nearer to somebody.
      let goal = e.state === 'hunt' ? e.goal : e.wander;
      if (e.state !== 'hunt' && ((e.wanderT -= dt) <= 0 || !goal || dist(goal, e.pos) < 1.6)) {
        const b = e.home === null ? null : BELFRIES[e.home], pull = near && nd > 24 ? 9 / nd : 0;
        const x = b ? b.x + Math.sin(e.wanderA = (e.wanderA ?? Math.atan2(e.pos.x - b.x, e.pos.z - b.z)) + rand(.3, .8)) * (b.r + rand(-4, 8)) : e.pos.x + rand(-15, 15) + (near ? (near.x - e.pos.x) * pull : 0);
        const z = b ? b.z + Math.cos(e.wanderA) * (b.r + rand(-4, 8)) : e.pos.z + rand(-15, 15) + (near ? (near.z - e.pos.z) * pull : 0);
        e.wander = goal = world.resolve({ x, z }, K.radius); e.wanderT = rand(9, 16);
      }
      const way = nav.steer(e, goal.x, goal.z, K.radius, e.state === 'hunt'), dx = way.x - e.pos.x, dz = way.z - e.pos.z, d = Math.hypot(dx, dz); if (d < .05) return;
      const wading = e.type !== 'drowned' && inWater(e.pos.x, e.pos.z, st.water), speed = (e.state === 'hunt' ? K.chase : K.walk) * (wading ? .7 : 1) * (st.stage === 'escape' && !e.boss ? haste(K) : 1) * rush * (e.boss ? 1 : quick());
      const k = Math.min(d, speed * dt), ox = e.pos.x, oz = e.pos.z; e.pos.x += dx / d * k; e.pos.z += dz / d * k;
      for (const q of bodies) if (q !== e && q.state !== 'dead') {
        const ex = e.pos.x - q.pos.x, ez = e.pos.z - q.pos.z, gap = Math.hypot(ex, ez), min = (KINDS[q.type].radius + K.radius) * .9;
        if (gap < min && gap > 1e-4) { e.pos.x += ex / gap * (min - gap) * .5; e.pos.z += ez / gap * (min - gap) * .5; }
      }
      world.resolve(e.pos, girth(K.radius));
      e.stuck = Math.hypot(e.pos.x - ox, e.pos.z - oz) < k * .2 ? e.stuck + dt : 0; if (e.stuck > 2) { e.wander = null; e.stuck = 0; }
      face(e, way, dt * 8);
    }
    // In the run they are quicker, but never as quick as one who runs (6.8 m/s; `rush` has the level's own speed in it).
    const haste = K => tier.place ? Math.max(1, Math.min(1.08, 6.6 / (K.chase * tier.speed))) : 1.08;
    // Behind you: a Bellringer from far off is simply standing a few metres behind a survivor's back.
    function behindYou(dt, force = false) {
      if (!force && ((behindT -= dt) > 0 || !st.door || st.stage === 'rupture' || st.stage === 'escape' || o.scares && !o.scares())) return false;
      const some = targets.filter(t => !t.hidden && areaOf(t.x, t.z) !== 'narthex'), t = some[Math.random() * some.length | 0]; behindT = 8;
      if (!t || !force && bodies.some(e => e.state !== 'dead' && !e.boss && dist(e.pos, t) < 11)) return false;
      for (const [x, z] of AI.behindSpots(t.x, t.z, t.yaw || 0, frameN)) {
        const p = world.resolve({ x, z }, .45);
        if (dist(p, t) < 4.5 || !room(p, .45) || !AI.inPlainSight(sees, t.x, t.z, p.x, p.z, .9) || watched(p)) continue;
        const e = bodies.find(q => q.type === 'ringer' && q.state === 'roam' && nearestTo(q.pos) > 18 && !watched(q.pos)) || (alive().length < cap() ? spawn('ringer', p.x, p.z, 'roam') : null); if (!e) return false;
        Object.assign(e, { tx: p.x, tz: p.z, yaw: Math.atan2(t.x - p.x, t.z - p.z), lurkT: rand(7, 10), lurkSeen: 0, goal: null, wander: null, home: null }); e.pos.x = p.x; e.pos.z = p.z; e.tyaw = e.yaw;
        behindT = rand(70, 110); tell({ type: 'behind', near: t, x: p.x, z: p.z }); return true;
      }
      return false;
    }

    /* ---------- what the story wakes ---------- */
    // The host's (or theirs who play alone): the noise a thing makes, and who comes for it.
    function wake(ev) {
      const s = sites(), t = ev.type, at = t === 'bell' ? s.bells[ev.id] : t.startsWith('winch') ? s.winches[ev.id] : t === 'chime' || t === 'wrong' ? s.chimes[ev.id] : t === 'door' ? DOOR : null;
      if (at) noise(at.x, at.z, { winchDone: NOISE.winch, winchTick: NOISE.winch * .6 }[t] || NOISE[t]);
      if (t === 'bell') {
        spawnT = Math.min(spawnT, 5); const b = BELFRIES[ev.id];
        if (ev.id === 0) { later(.8, 'ashen', b, b.r - 6, b.r + 12, undefined, true); later(2.4, 'ashen', b, b.r - 6, b.r + 12, undefined, true); }
        else later(1.4, ev.id === 3 ? 'ashen' : 'ringer', b, b.r - 4, b.r + 16, undefined, true);
        if (tier.group > 1) { if (tier.tricks > 1) group(1, native, b, b.r, b.r + 22, rand(0, TAU), 3); tide.wake(); }
      } else if (t === 'winch') { later(2, 'ringer', CHAINS, CHAINS.r, CHAINS.r + 26, undefined, true); if (!winched) later(5, 'ringer', CHAINS, CHAINS.r, CHAINS.r + 26, undefined, true); winched = true; }
      else if (t === 'sluice') for (let i = 0; i < 2 + Math.min(2, players); i++) later(3 + i * 3, 'drowned', s.lake, 5, s.lake.r - 3, undefined, true);
      else if (t === 'wrong' && ++wrongs < 3) later(1.5, 'ringer', WHISPERS, 22, 40, undefined, true);
      else if (t === 'door') spawnT = 9;
      else if (t === 'ritual') { waveT = 7; waveA = rand(0, TAU); feint = false; tide.wake(); }
      else if (t === 'kindle') { if (tier.tricks > 1) tide.wake(); }
      else if (t === 'escape') { if (mother) drop(bodies.indexOf(mother)); const m = spawn('mother', HEART.x, HEART.z + 3); m.yaw = 0; m.eyeT = 0; spawnT = 5; }
    }
    // What the doors, the gate and the lamps of the world owe to the story: said again whenever it moved on.
    const ARTERY = [0, 1, 2, 3].map(k => 'artery' + k), LIGHT = [0, 1, 2, 3].map(k => 'bell' + k), FLAME = [0, 1, 2, 3].map(k => 'altar' + k);
    function dressWorld() {
      const gone = st.stage === 'escape';
      world.setLamp('heart', gone ? 0 : 1);
      for (let k = 0; k < 4; k++) { world.setLamp(ARTERY[k], st.towers[k] || gone ? 0 : 1); world.setLamp(LIGHT[k], st.towers[k] ? 1 : 0); world.setLamp(FLAME[k], st.altars[k] > 0 ? 1 : 0); }
      if (gone && world.gateOpen !== 'stair') world.gateOpen = 'stair';
    }

    /* ---------- the Mother ---------- */
    let broke = false, outT = 0, left = 1;          // has she broken out in the ritual; for how much longer; what is left of her health since
    function crown(e) {
      const K = KINDS[e.type], b = D.boss(tier, K, tier.boss ? players : 1);
      e.hp = e.max = b.hp; e.stats.damage = b.damage; e.blows = tier.tricks >= 3 ? K.twice : K.blows; e.callT = MOTHER.every; e.halved = false; e.jam = 0; e.jamX = e.pos.x; e.jamZ = e.pos.z;
      if (st.stage === 'ritual') { broke = true; outT = MOTHER.out; } else { e.hp = Math.round(e.max * left); left = 1; }
      return e;
    }
    // Others come up for her: round whoever she is after, the first on her own side.
    function summon(e) {
      let t = null, d = Infinity; for (const q of targets) if (dist(q, e.pos) < d) { d = dist(q, e.pos); t = q; }
      if (t) group(tier.group, () => Math.random() < .5 ? 'ringer' : 'ashen', t, MOTHER.from, MOTHER.to, Math.atan2(e.pos.x - t.x, e.pos.z - t.z), .8);
    }
    // What she does besides hunting; true: nothing else now.
    function rage(e, dt) {
      if (e.state === 'sink') return true;
      if (e.state === 'call') {
        const t = targets.find(q => keyOf(q) === e.prey); if (t) face(e, t, dt * 4);
        if (e.t > MOTHER.call) { e.state = 'hunt'; e.t = 0; e.goal = e.goal || { x: e.pos.x, z: e.pos.z }; } return true;
      }
      if (st.stage === 'escape' && tier.tricks >= 3) e.callT -= dt;
      if (e.state === 'attack' && e.t <= e.blows[e.blows.length - 1]) {
        e.cool = Math.max(e.cool, .01);          // (none begins before the last is over)
        // On the harder levels she steps into her blow: whoever only backs away is still in its reach, whoever runs is not.
        const far = e.struck < e.blows.length - 1 ? MOTHER.step[tier.tricks] || 0 : 0, from = e.struck ? e.blows[e.struck - 1] : 0, over = Math.min(.7, e.blows[e.struck] - from);
        const t = far && e.t - from < over && targets.find(q => keyOf(q) === e.prey), d = t ? dist(t, e.pos) : 0;
        if (t) face(e, t, dt * 6);
        if (d > 1.9) { const k = Math.min(d - 1.9, far / over * dt); e.pos.x += (t.x - e.pos.x) / d * k; e.pos.z += (t.z - e.pos.z) / d * k; world.resolve(e.pos, girth(KINDS[e.type].radius)); }
        return false;
      }
      if (tier.boss) {
        // Nobody is safe in a corner she does not fit into: held up, she strikes from a little further off, or (matron) goes round.
        if (e.state !== 'hunt' || Math.hypot(e.pos.x - e.jamX, e.pos.z - e.jamZ) > 1) { e.jam = 0; e.jamX = e.pos.x; e.jamZ = e.pos.z; } else e.jam += dt;
        const t = e.jam > .7 && e.cool <= 0 && targets.find(q => keyOf(q) === e.prey), K = KINDS[e.type];
        if (t && dist(t, e.pos) < K.reach + .5) { e.cool = K.cooldown * tier.react; e.struck = 0; e.state = 'attack'; e.t = 0; e.jam = 0; face(e, t, 1); say(e, 'attack', .9); return true; }
      }
      const half = tier.tricks >= 2 && !e.halved && e.hp < e.max * .5; if (half) e.halved = true; else if (e.callT > 0) return false;
      e.callT = MOTHER.every; e.state = 'call'; e.t = 0; say(e, 'spot', 1); tell({ type: 'calls' }); summon(e); return true;
    }
    // When she comes and goes. The host's, once a frame.
    function matron(dt) {
      if (!targets.length) return;
      const m = mother;
      // Up out of the ground somewhere else, `from` to `to` metres from t, on the given side. (before: in plain sight, in their way)
      const inTheWay = (t, from, to, side) => { for (let i = 0; i < 10; i++) { const a = side + rand(-.35, .35), d = rand(from, to), p = world.resolve({ x: t.x + Math.sin(a) * d, z: t.z + Math.cos(a) * d }, 1.15); if (nearestTo(p) >= from && room(p, 1.15)) return p; } return null; };
      const breaks = (t, from, to, side, before) => { const p = before && inTheWay(t, from, to, side) || comeUp(t, from, to, 1.15, side); if (p) { m.pos.x = m.tx = p.x; m.pos.z = m.tz = p.z; m.state = 'rise'; m.fell = false; m.t = m.jam = 0; say(m, 'wake', 1); tell({ type: 'breaks', x: p.x, z: p.z }); } };
      if (!m) {
        if (st.stage !== 'ritual' || broke || tier.tricks < 3 || st.altars.reduce((n, v) => n + (v > 0), 0) < 3) return;
        const mid = { x: HEART.x, z: HEART.z + 3 }, p = nearestTo(mid) > 12 ? mid : comeUp(HEART, 14, 26, KINDS.mother.radius);
        if (p) { spawn('mother', p.x, p.z); tell({ type: 'early' }); } return;
      }
      if (m.state === 'sink') { if (m.t > MOTHER.sink) drop(bodies.indexOf(m)); return; }
      if (m.jam > MOTHER.held && m.state === 'hunt') { const t = targets.find(q => keyOf(q) === m.prey); m.jam = 0; if (t) breaks(t, 14, 24); return; }
      if (st.stage === 'ritual' || st.stage === 'rupture') {
        // Out before her time: she goes under when it is up, when she is brought down, and when the Heart tears.
        if (m.state === 'rise') return; outT -= dt;
        if (st.stage === 'ritual' && (m.state === 'down' ? m.t < 4 : outT > 0 || m.state === 'attack')) return;
        left = Math.max(MOTHER.back, m.hp / m.max); m.fell = m.state === 'down'; m.state = 'sink'; m.t = 0; tell({ type: 'sinks' }); return;
      }
      // In the run she is never long out of it: left behind, she breaks out beside them again, or, nearly impossible, before them.
      const cuts = tier.tricks >= 3;
      if (st.stage === 'escape' && (m.state === 'roam' || m.state === 'hunt' || m.state === 'attack') && (ahead(st, m.pos) < 0 || nearestTo(m.pos) > (cuts ? MOTHER.lost : 95))) {
        const t = targets.slice().sort((a, b) => out(b) - out(a))[0], before = cuts && out(t) > MOTHER.flank, aside = before ? .35 : 1.5, side = Math.atan2(EXIT.x - t.x, EXIT.z - t.z) + (Math.random() < .5 ? aside : -aside);
        breaks(t, 26, 40, side, before);
      }
    }

    /* ---------- a frame ---------- */
    const smooth = age => age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25));
    // ctx: { targets: the living survivors [{ x, z, yaw, moving, running, crouching, hidden, local, id, shots }], authoritative, players, pace, tier }
    function update(dt, ctx = {}) {
      setTier(ctx.tier);
      frameN++; clock += dt; targets = ctx.targets || []; host = ctx.authoritative !== false; players = Math.max(1, ctx.players || 1);
      rush = Number.isFinite(ctx.pace) && ctx.pace > 0 ? ctx.pace : 1;                       // (a Blood Moon's: game.js)
      if (host) {
        noiseT -= dt;
        for (const t of targets) {
          const k = keyOf(t), n = t.shots || 0; if (n > (shots.has(k) ? shots.get(k) : n)) noise(t.x, t.z, NOISE.shot); shots.set(k, n);
          if (noiseT <= 0) { const r = noiseOf(t, st.water); if (r > 0) noise(t.x, t.z, r); }
        }
        if (noiseT <= 0) noiseT = .25;
        happen(step(st, { dt, targets, players, tier, held: !!mother }));
        direct(dt);
        matron(dt);
        // One far from everybody thinks every third frame.
        for (const e of bodies) { e.owed += dt; if ((frameN + e.id) % 3 && e.state !== 'dead' && nearestTo(e.pos) > 45) continue; think(e, Math.min(.2, e.owed)); e.owed = 0; }
        behindYou(dt);
      } else {
        st.clock += dt; if (st.stage === 'rupture' || st.stage === 'escape') { st.since += dt; st.front -= creeps * dt; }
        for (const e of bodies) {
          e.t += dt; if (e.state === 'dead') { e.deadT += dt; continue; }
          const k = Math.min(1, dt * 10), go = e.state === 'down' ? 0 : smooth(e.age = (e.age || 0) + dt);
          e.pos.x += (e.tx + (e.vx || 0) * go - e.pos.x) * k; e.pos.z += (e.tz + (e.vz || 0) * go - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k);
        }
      }
      // The leaves of the bronze door stop nobody once they have swung out of the way, nor the lake's edge once it is shallow.
      if (st.door && opening < 1.8 && (opening += dt) >= 1.8) for (const id of ['narthexL', 'narthexR']) world.door(id, { solid: false });
      if (!shallow && st.water < .3) { shallow = true; world.door('shore', { solid: false }); }
    }
    function happen(list) { for (const ev of list) { wake(ev); tell(ev); } if (list.length) dressWorld(); return list.length > 0; }

    /* ---------- hurt ---------- */
    function wound(e, damage) {
      e.hp -= damage; e.hitAt = clock;
      const from = targets.slice().sort((a, b) => dist(a, e.pos) - dist(b, e.pos))[0];
      if (from && (e.state === 'roam' || e.state === 'hunt')) { hunt(e, from); e.lost = 0; }
      if (e.hp > 0) { if (e.state === 'toll') { e.state = 'hunt'; e.t = 0; e.lost = 0; e.tollAt = clock + TOLL.again; } return false; }
      e.hp = 0; e.t = 0; e.dead = true; e.state = e.boss ? 'down' : 'dead'; e.deadT = 0; say(e, 'death', e.boss ? 1 : .9);
      if (e.boss) tell({ type: 'down' });
      return true;
    }
    const REPORT = 22;
    // A shot of this machine's own: a guest keeps the sum of what it did to each, and tells the host.
    function hit(e, damage) {
      if (!e || e.state === 'dead' || e.state === 'down') return false;
      if (host) return wound(e, damage);
      e.hitAt = clock; const sum = (dealt.get(e.id) || 0) + damage; dealt.delete(e.id); dealt.set(e.id, sum); return false;
    }
    // (the last ones it hit: enough for all that a blast may reach)
    const report = () => dealt.size ? [...dealt].slice(-REPORT).map(([id, total]) => [id, Math.round(total * 10)]) : null;
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      // The first report from each partner after taking the level over (adopt) only says where their sums stand: the host
      // before already counted those hits.
      let done = applied.get(peer), first = false; if (!done) { applied.set(peer, done = new Map()); first = baseline; }
      for (const v of list.slice(0, REPORT)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total); if (first) continue;
        const e = bodies.find(q => q.id === v[0]); if (e && e.state !== 'dead' && e.state !== 'down') wound(e, extra);
      }
    }

    /* ---------- partners ---------- */
    // Host to guests, ten times a second: [stage, clock*10, towers | key 16 | door 32, winches*100, winding bits, lowered*100, water*100,
    //   draining, chimes, order, altars*10, kindle*10, since*10, front*10, wrongs, bodies [[id, kind, x*10, z*10, yaw*100, state, attacks, hp*10]]]
    const bits = list => list.reduce((b, v, i) => b | (v ? 1 << i : 0), 0), tenths = v => Math.round(v * 10), cents = v => Math.round(v * 100);
    function frame() {
      let near = bodies.filter(e => !(e.state === 'dead' && e.deadT > 5)); if (near.length > MOST) near = [...near.filter(e => e.state !== 'dead'), ...near.filter(e => e.state === 'dead')].slice(0, MOST);
      return [STAGES.indexOf(st.stage), tenths(st.clock), bits(st.towers) | (st.key ? 16 : 0) | (st.door ? 32 : 0), st.winches.map(cents), bits(st.winding.map(v => v !== null)), cents(st.lowered), cents(st.water),
        st.drain > 0 ? 1 : 0, st.chimes.slice(), st.order.slice(), st.altars.map(tenths), st.kindle.map(tenths), tenths(st.since), tenths(st.front), st.wrongs,
        near.map(e => [e.id, KIND_IDS.indexOf(e.type), tenths(e.pos.x), tenths(e.pos.z), cents(e.yaw), STATES.indexOf(e.state), e.attackN, tenths(e.hp)])];
    }
    const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    // ts: the host's clock at this frame, in seconds (NaN: unknown).
    function apply(d, ts) {
      if (!Array.isArray(d) || d.length < 16 || !Array.isArray(d[15]) || !nums(d[3], 3) || !Array.isArray(d[8]) || !nums(d[9], 4) || !nums(d[10], 4) || !nums(d[11], 4) || ![0, 1, 2, 4, 5, 6, 7, 12, 13, 14].every(i => Number.isFinite(d[i]))) return;
      const was = st, on = (n, i) => !!(n >> i & 1), order = d[9].map(v => v | 0);
      const now = { stage: STAGES[d[0]] || was.stage, clock: Math.max(was.clock - .5, d[1] / 10), seed: was.seed, key: on(d[2], 4), door: on(d[2], 5), towers: [0, 1, 2, 3].map(i => on(d[2], i)), winches: d[3].map(v => clamp01(v / 100)),
        winding: [0, 1, 2].map(i => on(d[4], i) ? was.winding[i] ?? was.clock : null), lowered: clamp01(d[5] / 100), water: clamp01(d[6] / 100), drain: d[7] ? was.drain || was.clock || .001 : 0, chimes: d[8].filter(v => v >= 0 && v < 4).slice(0, 4),
        order: order.slice().sort().join() === '0,1,2,3' ? order : was.order, wrongs: d[14], altars: d[10].map(v => v / 10), kindle: d[11].map(v => v / 10), since: d[12] / 10, front: d[13] / 10 };
      // (between two frames the front goes on as fast as it came)
      creeps = was.stage === 'escape' && ts > toldAt ? Math.min(16, Math.max(0, creeps + (was.front - now.front) / Math.max(.05, ts - toldAt))) : 0; toldAt = ts;
      st = now;
      // What changed is told as it happened on the host; to one who joins late, all of it at once and quietly.
      const ev = [], put = (type, more) => ev.push({ type, ...more });
      if (now.key && !was.key && !now.door) put('key');
      if (now.door && !was.door) put('door');
      for (let i = 0; i < 3; i++) {
        if (now.winding[i] !== null && was.winding[i] === null) put('winch', { id: i });
        if (now.winches[i] >= 1 && was.winches[i] < 1) put('winchDone', { id: i }); else if (Math.floor(now.winches[i] * WIND) > Math.floor(was.winches[i] * WIND)) put('winchTick', { id: i });
      }
      if (now.lowered >= 1 && was.lowered < 1) put('lowered');
      if (now.drain && !was.drain) put('sluice');
      if (now.water <= 0 && was.water > 0) put('drained');
      for (let n = was.chimes.length; n < now.chimes.length; n++) put('chime', { id: now.chimes[n], n: n + 1 });
      if (now.wrongs > was.wrongs) put('wrong', { id: was.chimes.length ? was.chimes[was.chimes.length - 1] : 0 });
      for (let i = 0; i < 4; i++) if (now.towers[i] && !was.towers[i]) put('bell', { id: i });
      for (let i = 0; i < 4; i++) if (now.altars[i] > 0 && !(was.altars[i] > 0)) put('kindle', { id: i }); else if (!(now.altars[i] > 0) && was.altars[i] > 0 && now.stage === 'ritual') put('gutter', { id: i });
      for (let i = STAGES.indexOf(was.stage) + 1; i <= STAGES.indexOf(now.stage); i++) if (i > 0) put(STAGES[i]);
      if (now.stage === 'escape' && was.stage === 'escape' && Math.floor(now.front / RUN.every) !== Math.floor(was.front / RUN.every)) put('fall', { z: now.front });
      const quiet = ev.length > 5; for (const e of ev) tell(e, quiet);
      if (ev.length) dressWorld();
      const seen = new Set();
      for (const v of d[15].slice(0, MOST)) {
        if (!nums(v, 8) || !KIND_IDS[v[1]]) continue;
        const x = v[2] / 10, z = v[3] / 10, state = STATES[v[5]] || 'roam'; seen.add(v[0]);
        let e = bodies.find(q => q.id === v[0]); if (!e) { e = spawn(KIND_IDS[v[1]], x, z, state, v[0]); e.seenAttack = v[6]; e.yaw = v[4] / 100; if (e.boss && state === 'rise' && now.stage === 'ritual') tell({ type: 'early' }); }
        reckon(e, x, z, ts); e.tyaw = v[4] / 100;
        if (state !== e.state) { e.dead = state === 'dead' || state === 'down'; if (e.dead && clock - e.hitAt < 1.6 && o.kill) o.kill(e); if (state === 'down') tell({ type: 'down' }); else if (state === 'call') tell({ type: 'calls' }); else if (state === 'sink') { e.fell = e.state === 'down'; tell({ type: 'sinks' }); } else if (e.state === 'down') tell({ type: 'rises' }); else if (state === 'toll') tell({ type: 'toll', x, z }); else if (e.state === 'toll' && !e.dead && e.t > TOLL.time - .4) tell({ type: 'tolled', x, z }); if (state === 'rise' && e.state !== 'down') e.fell = false; e.state = state; e.t = 0; e.deadT = 0; }
        e.attackN = v[6]; e.hp = v[7] / 10; if (e.boss) e.max = Math.max(e.max, e.hp);
      }
      for (let i = bodies.length - 1; i >= 0; i--) if (!seen.has(bodies[i].id)) drop(i);
    }
    // How fast it goes on the host, so that between two frames it can go on. A leap (she broke out elsewhere) is taken at once.
    function reckon(e, x, z, ts) {
      if (Math.hypot(x - e.tx, z - e.tz) > 9) { e.pos.x = e.tx = x; e.pos.z = e.tz = z; e.hostTs = undefined; }
      if (!Number.isFinite(ts)) { e.vx = e.vz = 0; }
      else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
      else if (ts > e.hostTs) { const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12; e.vx = ok ? vx : 0; e.vz = ok ? vz : 0; }
      e.hostTs = ts; e.age = 0; e.tx = x; e.tz = z;
    }
    // This machine takes the level over from a host who left: new creatures get numbers past those it knows, and partners' sums
    // are taken as already counted.
    function adopt() {
      nextId = Math.max(nextId, ...bodies.map(e => e.id + 1)); dealt.clear(); applied.clear(); baseline = host = true;
      for (const e of bodies) { e.seenAttack = e.attackN; e.wander = null; e.eyeT = 0; }
    }

    function build(seed, onto) {
      clear(); setTier(o.tier ? o.tier() : D.PLAIN); tide = D.tide(tier); feint = false; world = onto || P.world(seed | 0 || 1); nav = guide(world); st = initialState(seed | 0 || 1); world.gateOpen = false;
      for (const m of [dealt, applied, shots]) m.clear(); baseline = false; nextId = 1; clock = 0; opening = creeps = 0; toldAt = NaN; winched = shallow = false; wrongs = 0; spawnT = 9; behindT = rand(40, 70); posts.fill(0);
      broke = false; outT = 0; left = 1;
      dressWorld(); return world;
    }
    return {
      build, update, clear, spawn, noise, hit, wound, report, applyHits, frame, apply, adopt, sees, behindYou,
      use: id => host && happen(use(st, id)),
      guest(on) { host = !on; },         // (before the first step says who runs the level)
      get st() { return st; }, get world() { return world; }, get bodies() { return bodies; }, get mother() { return mother; }, get host() { return host; }, get targets() { return targets; }, get clock() { return clock; }, get nav() { return nav && nav.nav; }, get tier() { return tier; }, cap
    };
  }

  /* ================================================================ on the game's own scene */
  function create(env) {
    const THREE = env.THREE, HC = self.HollowCreatures, CR = HC ? HC.create(THREE) : null, dread = AI.createDread(THREE);
    const quality = () => env.quality ? env.quality() : 'high', local = () => env.local && env.local();
    const sound = P.sound ? P.sound(env.audio, { lite: quality() === 'low', calm: () => !!env.creepy && !env.creepy() }) : null;
    // (what the air lets fall is heard where it strikes)
    const live = new THREE.Group(), rigs = new Map(), stage = P.stage(Object.assign(Object.create(env), { hear(what, x, y, z, k) { if (what === 'slab') once('fall', x, z, clamp01(k / 3)); else if (what === 'grit') once('split', x, z, .5 * k); } })); live.name = 'heart'; stage.group.add(live);
    let shown = false, loading = null, loaded = false, frameN = 0, seen = [], warned = false;
    const it = play({ moment, born, gone, voice: env.voice, low: () => quality() === 'low', tier: () => env.tier ? env.tier() : D.PLAIN, scares: env.scareAuto, point: (x, z) => new THREE.Vector3(x, 0, z), kill: e => env.onKill && env.onKill(e, false) });

    /* ---------- bodies ---------- */
    // How each looks down here: a tint over its own painted skin; and where the mark of its head rides on the head bone.
    const LOOK = { ringer: { tint: [.78, .76, .73], rough: .7, head: [.06, 0, .08] }, drowned: { tint: [.76, .8, .8], rough: .45, head: [.05, 0, .12] }, ashen: { tint: [.64, .6, .56], rough: .9, head: [.05, 0, .08] }, mother: { tint: [.64, .63, .66], rough: .5, head: [.15, 0, .2] } };
    // Their bodies are made behind the curtain (prewarm) and worn again: whoever is gone leaves its own to the next of its kind.
    const spare = Object.fromEntries(KIND_IDS.map(type => [type, []]));
    function make(type, rig) { const b = CR.body(rig); CR.paint(b, LOOK[type], 'heart:' + type); return b; }
    function wear(type, rig) {
      const b = spare[type].pop(); if (!b) return make(type, rig);
      b.mixer.stopAllAction(); if (b.mark) { b.mark.removeFromParent(); b.mark = null; } b.model.removeFromParent(); return b;
    }
    function load() {
      return loading || (loading = Promise.all([
        ...(CR ? KIND_IDS : []).map(async type => {
          const name = KINDS[type].model;
          try { rigs.set(name, await CR.load(name, quality() === 'low' ? 'low' : 'high')); } catch (error) { console.warn('[The Hollow] heart: creature skipped, using a stand-in:', name, error); }
        }), stage.load(START), sound && sound.load()
      ]).then(() => { loaded = true; for (const e of it.bodies) dress(e); }).catch(error => { console.warn('[The Hollow] heart: loading failed:', error); loading = null; }));
    }
    // A plain grey figure, for as long as a model has not come.
    let grey = null;
    function standIn(K) {
      if (!grey) grey = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: .8 });
      const low = K.height < 1.4, body = new THREE.Mesh(new THREE.CapsuleGeometry(.24, low ? .9 : 1.25, 4, 10), grey); body.position.y = low ? .4 : .9; if (low) body.rotation.x = Math.PI / 2;
      const g = new THREE.Group(); g.add(body); g.scale.setScalar(low ? 1 : K.size / 1.8); return g;
    }
    function dress(e) {
      const K = KINDS[e.type], rig = rigs.get(K.model), head = e.g.userData.head;
      if (e.cr) spare[e.type].push(e.cr);
      e.inner.clear(); Object.assign(e, { mixer: null, actions: {}, headBone: null, current: null, cr: null, rig: null });
      if (head.parent !== e.g) { e.g.add(head); head.position.set(0, K.head, .075 * K.size); head.quaternion.identity(); head.scale.setScalar(1); }
      if (!rig || !CR) { e.inner.scale.setScalar(1); e.inner.add(standIn(K)); return; }
      const b = wear(e.type, rig); b.mark = head; e.inner.add(b.model); e.inner.scale.setScalar(K.size / rig.src);
      Object.assign(e, { cr: b, rig, mixer: b.mixer, actions: b.actions, headBone: b.headBone }); CR.anchor(b, e.g, head, LOOK[e.type].head); e.mixer.update(rand(0, 2));
    }
    function born(e) {
      const K = KINDS[e.type]; e.g = new THREE.Group(); e.inner = new THREE.Group(); e.g.add(e.inner); live.add(e.g);
      const head = new THREE.Object3D(); head.position.set(0, K.head, .075 * K.size); e.g.add(head); e.g.userData.head = head; e.g.userData.headHeight = K.head; dress(e);
    }
    // (the kill camera may still look at the one who is gone: its body is only undone when the next one wears it)
    function gone(e) { live.remove(e.g); if (e.cr) { spare[e.type].push(e.cr); e.cr = null; } }
    function pose(e, name, once) {
      const a = e.actions[name], prev = e.current && e.actions[e.current]; if (!a || e.current === name) return;
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play(); if (prev) a.crossFadeFrom(prev, .25, false); e.current = name;
    }
    // The nearest few wear their full shape, the rest the light one; so many cast shadows; one too far to be made out is not drawn.
    function nearFirst(eye) {
      if (!CR) return;
      const q = quality(), reach = HC.farAt(q), most = HC.nearMax(q); seen = it.bodies.filter(e => e.cr); for (const e of seen) e.away = dist(e.pos, eye) - (e.boss ? 1e3 : 0);
      seen.sort((a, b) => a.away - b.away).forEach((e, i) => {
        CR.setFar(e.cr, i >= most || e.away >= reach); const cast = q === 'high' && i < 8 && e.away < 40; if (e.cr.casts === cast) return;
        e.cr.casts = cast; for (const m of e.cr.near) m.castShadow = cast && !e.cr.far.length; for (const m of e.cr.far) m.castShadow = cast;
      });
    }
    function show(e, dt, eye) {
      const K = KINDS[e.type], s = e.state, f = e.g, away = dist(e.pos, eye), has = n => !!e.actions[n], going = s === 'roam' || s === 'hunt';
      f.visible = away < 280 && !(s === 'dead' && e.deadT > 6.5); if (!f.visible) return;
      f.position.set(e.pos.x, floorAt(e.pos.x, e.pos.z), e.pos.z); f.rotation.y = e.yaw;
      // How fast it really goes (a guest's bodies move by the host's word).
      const moved = e.px === undefined ? 0 : Math.hypot(e.pos.x - e.px, e.pos.z - e.pz) / Math.max(dt, 1e-3); e.px = e.pos.x; e.pz = e.pos.z; e.spd = (e.spd || 0) + (Math.min(moved, 12) - (e.spd || 0)) * (1 - Math.exp(-dt * 6));
      // At a distance they move as if held and let go, again and again; far off only every third frame.
      let step = dread.hold(e, f, dt, (!env.creepy || env.creepy()) && away > (e.boss ? 9 : 5) && (s === 'hunt' || s === 'roam' && e.type !== 'drowned')); e.due = (e.due || 0) + step;
      if (going && away > 60 && (frameN + e.id) % 3) return; step = e.due; e.due = 0;
      if (e.mixer) {
        const gait = going ? HC.gait(e.rig, K.size, Math.max(e.spd, s === 'hunt' ? 1 : .3), e.id % 2 ? 'walk2' : 'walk', e.current, e.boss ? .25 : .3) : null;
        const idle = e.id % 2 && has('idle2') ? 'idle2' : 'idle', stands = going && has(idle) && e.spd < (e.current === idle ? .3 : .12);
        if (s === 'dead' || s === 'down') pose(e, has('death') ? 'death' : 'walk', has('death'));
        else if (s === 'sink') { if (!e.fell && has('rise') && e.current !== 'rise') { pose(e, 'rise', true); e.actions.rise.time = e.actions.rise.getClip().duration; } }   // (as she came, backwards)
        else if (s === 'call') pose(e, has('scream') ? 'scream' : 'idle', has('scream'));
        else if (s === 'attack' && e.blows && e.blows.length > 2) { const second = e.t > e.blows[1] - .72; pose(e, second === (e.id % 2 > 0) ? 'attack' : 'attack2', true); }   // (one arm, then both, or the other way about)
        else if (s === 'attack') pose(e, has('attack') ? e.id % 2 && has('attack2') ? 'attack2' : 'attack' : 'walk', has('attack'));
        else if (s === 'toll') pose(e, has('scream') ? 'scream' : 'idle', has('scream'));
        else if (s === 'rise') pose(e, has('rise') ? 'rise' : has('scream') ? 'scream' : 'idle', has('rise'));
        else pose(e, stands ? idle : gait.clip);
        const now = e.actions[e.current]; if (now) now.timeScale = e.still ? 0 : stands ? 1 : gait ? gait.rate : s === 'sink' ? e.fell ? 1 : -now.getClip().duration / MOTHER.sink : s === 'rise' && e.current === 'rise' ? now.getClip().duration / riseOf(e) : s === 'toll' && e.current === 'scream' ? now.getClip().duration / (TOLL.time + .5) : 1;
        e.mixer.update(s === 'dead' && !has('death') ? 0 : step);
      }
      // Without a death of its own it falls over; the dead sink away; whoever rises comes up out of the ground the first time,
      // and once brought down gets up from where it lies.
      const lay = (s === 'dead' || s === 'down') && !has('death') ? Math.min(1, e.t * 2 + e.deadT) : 0; e.inner.rotation.z = lay * 1.45; e.inner.position.x = lay * K.size * .25;
      if (s === 'down') e.fell = true;
      f.position.y -= s === 'dead' ? Math.max(0, (e.deadT - 4) * .4) : s === 'rise' && !e.fell && !(e.cr && e.cr.info.deep) ? Math.max(0, 1 - e.t / (riseOf(e) * .85)) * K.size * (has('rise') ? .54 : 1) : s === 'sink' ? clamp01(1 - (MOTHER.sink - e.t) / (MOTHER.sink * .85)) * K.size * .54 : 0;
    }

    /* ---------- the story, told ---------- */
    const banner = (title, kicker, tone = 'warn', duration = 3) => { if (env.banner) env.banner(title, { tone, kicker, duration }); };
    const msg = text => { if (env.msg) env.msg(text); }, shake = k => { if (env.shake) env.shake(k); }, once = (name, ...at) => { if (sound) sound.once[name](...at); };
    const BELL = ['THE BELL OF ASH', 'THE BELL OF CHAINS', 'THE DROWNED BELL', 'THE BELL OF WHISPERS'];
    // quiet: a guest who joined late is told of everything at once; the country is set to it without a word.
    function moment(ev, quiet) {
      const s = sites(), st = it.st, i = ev.id, near = p => { const me = local(); return me ? clamp01(1 - dist(me, p) / 60) : 0; };
      stage.moment(ev, quiet); if (quiet) return;
      const TELL = {
        key() { once('key', s.key.x, s.key.z); msg('The conductor\'s key. It fits the bronze door.'); },
        locked() { once('locked'); msg('Locked. The conductor has the key. He is still holding it.'); },
        door() { once('door'); banner('THE HOLLOW HEART', 'Ring the four bells to wither it', 'warn', 4.4); shake(.3); },
        winch() { msg('The chain grinds. Stay at the winch to wind it.'); }, winchTick() {},
        winchDone() { const n = st.winches.filter(w => w >= 1).length; once('clang', s.winches[i].x, s.winches[i].z, .7); if (n === 3) once('run'); msg(n < 3 ? `Chain ${n} of 3 wound tight.` : 'All three chains are wound. The bell is coming down.'); },
        lowered() { once('clang', s.bells[1].x, s.bells[1].z, 1.4); shake(.4 * near(s.bells[1])); msg('The bell is down. Strike it.'); },
        sluice() { once('sluice', s.sluice.x, s.sluice.z, DRAIN); banner('THE SLUICE OPENS', 'The lake is running out. What lay in it is getting up'); },
        drained() { msg('The bell lies dry. Ring it.'); },
        chime() { once('chime', i, s.chimes[i].x, s.chimes[i].z); msg(`${ev.n} of 4`); },
        wrong() { once('wrong', s.chimes[i].x, s.chimes[i].z); msg('Wrong. Something heard that. Read the tower again.'); },
        bell() { const n = st.towers.filter(Boolean).length; once('bell', i); shake(.15 + .35 * near(s.bells[i])); banner(BELL[i] + ' RINGS', n < 4 ? `${n} of 4 · an artery of the Heart withers` : 'The last artery dies. The Heart lies open', n < 4 ? 'warn' : 'danger', 3.4); },
        ritual() { banner('THE HEART LIES OPEN', 'Light all four altars and keep them burning', 'danger', 4.2); },
        kindle() { once('altar', i); const n = st.altars.filter(v => v > 0).length; msg(n < 4 ? `Altar ${n} of 4 alight.` : 'All four altars burn.'); },
        gutter() { once('gutter', i); msg('An altar has gone out. Light it again.'); },
        rupture() { once('burst'); banner('THE HEART TEARS', 'Something is coming out of it', 'danger', 3.4); shake(.7); env.onBoss?.('comes', 'mother'); },
        escape() { banner('RUN', 'North, up the last stair, before the vault comes down', 'danger', 4); shake(1); },
        fall() { const me = local(); if (me) shake(.5 * clamp01(1 - ahead(st, me) / 90)); },
        breaks() { shake(.35 * near(ev)); }, down() { banner('SHE FALLS', 'Not for long. Run', 'objective', 2.4); env.onBoss?.('falls', 'mother'); }, rises() { banner('SHE RISES AGAIN', env.tier && env.tier().tricks ? 'And not alone. Keep running' : 'Keep running', 'danger', 2.2); },
        early() { once('burst'); banner('SHE CANNOT WAIT', 'The Mother is out. Light the last altar', 'danger', 3.4); shake(.6); env.onBoss?.('comes', 'mother'); }, sinks() { shake(.3); if (st.stage === 'ritual') msg('She goes under again. Light the altars.'); },
        calls() { shake(.35); msg('The Mother stands still and calls the others.'); },
        behind() { if (ev.near.local && env.caption) env.caption('[A bell rope creaks, close behind you.]'); }, turns() { if (ev.near.local && env.glitch) env.glitch(); },
        toll() { const k = near(ev); if (k <= 0) return; once('pawl', ev.x, ev.z); if (!warned) { warned = true; msg('A Bellringer has seen you. Shoot it before it rings.'); } },
        tolled() { const k = near(ev); once('clang', ev.x, ev.z, 1.2); shake(.12 * k); if (k > 0 && env.caption) env.caption('[A hand bell rings. Others answer it.]'); }
      };
      TELL[ev.type]();
    }
    // The Heart's strokes: faster with every bell and every altar, racing before it tears; then none.
    const bpm = st => st.stage === 'towers' ? 44 + st.towers.filter(Boolean).length * 7 : st.stage === 'ritual' ? 78 + st.altars.filter(v => v > 0).length * 6 : st.stage === 'rupture' ? 150 : 0;

    /* ---------- the country's own dangers, judged on each survivor's screen ---------- */
    let burnT = 0, stoneT = 0, pieceT = 6, under = 0, lost = false;
    const falling = [];                  // great pieces on their way down: { x, z, r, t }
    function dangers(dt, me) {
      burnT -= dt; stoneT -= dt; if (!me || !env.harm) return;
      const st = it.st;
      if (areaOf(me.x, me.z) === 'ash') for (const v of sites().vents) if (burnT <= 0 && dist(me, v) < v.r && ventPhase(v, st.clock) === 2) { burnT = .85; env.harm(VENT.damage, 'fire', v.x, v.z); }
      // Behind the front stone falls on whoever is there; a few breaths, or a few metres, and it is over.
      const gap = ahead(st, me); under = gap < 0 ? under + dt : 0;
      if (gap < 0 && !lost && stoneT <= 0) {
        lost = gap < -RUN.grace || under > 9; stoneT = 1.15; shake(.6); once('fall', me.x + rand(-3, 3), me.z + rand(0, 4), 1);
        env.harm(lost ? 999 : RUN.blow, lost ? 'buried' : 'rock', me.x + rand(-2, 2), me.z + 2);
      }
      // And before it, now and then, one great piece comes down near whoever runs, its shadow first.
      if (st.stage === 'escape' && gap > 0 && (pieceT -= dt) <= 0) {
        pieceT = rand(3.4, 7); const a = Math.atan2(EXIT.x - me.x, EXIT.z - me.z) + rand(-.7, .7), d = rand(5, 16), r = rand(1.3, 2), x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d, t = stage.drop(x, z, r * 2);
        if (t) falling.push({ x, z, r: r + .4, t });
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i]; if ((f.t -= dt) > 0) continue; falling.splice(i, 1);
        shake(.5 * clamp01(1 - dist(f, me) / 26)); if (dist(f, me) < f.r) env.harm(RUN.blow, 'rock', f.x, f.z);
      }
    }

    /* ---------- every frame ---------- */
    const vent = i => { const v = sites().vents[i]; return v ? ventShown(v, it.st.clock) : 0; };
    const EAR = { x: 0, z: 0, yaw: 0, beat: 0, rate: 0, stage: '', rung: null, inside: 0, front: null, lamps: 0 }, ventWas = new Uint8Array(64);
    // ctx: { targets, authoritative, players, pace, viewer: the camera's place, local: the survivor here (none: dead or watching) }
    function update(dt, ctx = {}) {
      if (!shown || !it.world) return;
      dt = Math.min(dt, .1); frameN++;
      const me = ctx.local || null, eye = ctx.viewer || me || START;
      it.update(dt, ctx);
      const st = it.st, rate = bpm(st);
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      for (const e of it.bodies) if (e.attackN !== e.seenAttack) { e.seenAttack = e.attackN; const K = KINDS[e.type]; if (me && e.state !== 'dead' && e.state !== 'down' && dist(me, e.pos) < K.reach + .55 && env.hurt) env.hurt(e, e.stats.damage); }
      dangers(dt, me);
      stage.update(eye, dt, st, { rate, run: ahead(st, eye), vent, casting: seen.length > 0 && seen[0].away < 40 || !!ctx.moving });
      if (frameN % 6 === 0) nearFirst(eye);
      for (const e of it.bodies) show(e, dt, eye);
      if (!sound) return;
      const ear = local() || eye, indoors = areaOf(ear.x, ear.z) === 'narthex';
      Object.assign(EAR, { x: ear.x, z: ear.z, yaw: ear.yaw || 0, beat: stage.strokes, rate, stage: st.stage, rung: st.towers, inside: indoors ? 1 - stage.ajar : 0, front: st.stage === 'escape' ? ear.z + ahead(st, ear) : null, lamps: stage.lampsNear(ear.x, ear.z) }); sound.update(EAR);
      for (const w of sites().winches) sound.set.winch(w.id, st.winding[w.id] !== null && st.winches[w.id] < 1 && it.targets.some(t => dist(t, w) < w.r + .6) ? 1 : 0, w.x, w.z);
      if (dist(ear, ASH) < 110) sites().vents.forEach((v, i) => { const p = ventPhase(v, st.clock); if (p === 1 && ventWas[i] !== 1) once('vent', v.x, v.z); ventWas[i] = p; });
    }

    /* ---------- the game's questions ---------- */
    // The nearest creature a ray meets within `max`: { e, distance, y, head }.
    function trace(from, d, max) {
      let best = null;
      for (const e of it.bodies) {
        if (e.state === 'dead' || e.state === 'down' || e.state === 'rise' && e.t < .4) continue;
        // (one on all fours is hit in the face where its face is)
        if (e.type === 'drowned' && e.cr) { const t = CR.headAt(e.cr, e.rig, from, d, best ? best.distance : max); if (t >= 0) { best = { e, distance: t, y: from.y + d.y * t, head: true }; continue; } }
        const K = KINDS[e.type], ox = from.x - e.pos.x, oz = from.z - e.pos.z, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), disc = b * b - 4 * a * (ox * ox + oz * oz - K.radius * K.radius); if (a < 1e-5 || disc < 0) continue;
        let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a); if (t < 0 || t >= max || best && t >= best.distance) continue;
        const y = from.y + d.y * t - e.g.position.y; if (y >= 0 && y <= K.height) best = { e, distance: t, y: from.y + d.y * t, head: y > K.height * .82 };
      }
      return best;
    }
    function hit(e, damage, dir) {
      if (!e || !e.heart || e.state === 'dead' || e.state === 'down') return false;
      if (env.blood) env.blood(e.pos.x, e.g.position.y + KINDS[e.type].height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      return it.hit(e, damage);
    }
    function laser(x, z, range) {
      const down = it.bodies.filter(e => e.state !== 'dead' && e.state !== 'down' && Math.hypot(e.pos.x - x, e.pos.z - z) < range && it.sees(x, z, e.pos.x, e.pos.z)).filter(e => it.wound(e, e.boss ? 14 : 99));
      it.noise(x, z, NOISE.laser); return down;
    }
    const bodyBlocks = (from, to, r) => it.bodies.some(e => { if (e.state === 'dead' || e.state === 'down') return false; const now = dist(to, e.pos); return now < r + KINDS[e.type].radius * .8 && now < dist(from, e.pos); });
    function frameHead(e) {
      const head = e && e.heart && e.g.userData.head; if (!head || !e.headBone || head.parent !== e.g) return;   // (it rides on the head bone already)
      e.g.updateMatrixWorld(true); e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- on, off, given back ---------- */
    function build(seed) {
      warned = false; const world = it.build(seed); burnT = stoneT = under = 0; lost = false; falling.length = 0; if (sound) sound.stop();
      stage.use(world); load(); return world;
    }
    function setShown(on) { if (on === shown) return; shown = on; stage.show(on); if (!on) { it.clear(); if (sound) sound.stop(); } }
    // Before a compile pass (game.js warmLevel): the country round the eye, and bodies of each kind deep under the ground,
    // near shape and far, so that nothing is built for the first time in play; as many of each as a harder level sends at once. Returns the undo.
    function prewarm() {
      if (!shown) return () => {};
      const eye = env.camera ? env.camera.position : START, undo = stage.prewarm(), staged = [];
      const n = it.tier.place ? it.cap() : 0, ready = { ringer: Math.ceil(n * .5), ashen: Math.ceil(n * .5), drowned: Math.ceil(n * .3) };
      for (const type of KIND_IDS) {
        const K = KINDS[type], rig = rigs.get(K.model); if (!rig) continue; const have = spare[type].splice(0); while (have.length < (ready[type] || 1)) have.push(make(type, rig));
        for (const b of have) {
          const g = new THREE.Group(); CR.cull(b, false); for (const m of [...b.near, ...b.far]) { m.visible = true; m.castShadow = quality() === 'high'; }
          g.position.set(eye.x, -40, eye.z); g.scale.setScalar(K.size / rig.src); g.add(b.model); live.add(g); staged.push({ type, b, g });
        }
      }
      return () => { undo(); for (const { type, b, g } of staged) { live.remove(g); CR.cull(b, true); b.isFar = true; CR.setFar(b, false); b.casts = undefined; spare[type].push(b); } };
    }

    // For the HUD: one line of what to do, and where one is.
    function status(p = local()) {
      const st = it.st, n = st.towers.filter(Boolean).length, lit = st.altars.filter(v => v > 0).length, m = it.mother, left = p ? Math.max(0, Math.round(out(p))) : 0;
      return { stage: st.stage, key: st.key, door: st.door, towers: n, rung: st.towers.slice(), winches: st.winches.slice(), lowered: st.lowered, water: st.water, chimes: st.chimes.length, order: st.order.slice(), altars: lit, burning: st.altars.slice(), kindle: st.kindle.slice(),
        since: st.since, front: st.front, ahead: p ? ahead(st, p) : Infinity, left, mother: m ? m.state : 'none', motherHp: m ? m.hp / m.max : 0, enemies: it.bodies.filter(e => e.state !== 'dead').length, loaded,
        line: st.stage === 'towers' ? st.door ? `${n} / 4` : st.key ? 'DOOR' : 'KEY' : st.stage === 'ritual' ? `${lit} / 4` : st.stage === 'escape' ? `RUN · ${left} m` : '', pips: st.stage === 'ritual' ? lit : st.stage === 'towers' && st.door ? n : -1, place: p ? placeName(p) : '' };
    }
    function placeName(p) {
      const id = areaOf(p.x, p.z), b = BELFRIES.find(q => q.id === id), l = id ? null : P.LANDMARKS.find(q => !q.quiet && q.name && Math.hypot(q.x - p.x, q.z - p.z) < q.r);
      return (b ? b.name : id === 'narthex' ? 'The Narthex' : id === 'heart' ? 'The Rib Cathedral' : id === 'stair' ? 'The Last Stair' : l ? l.name : (P.LANDS.get(P.landAt(p.x, p.z)) || {}).name || 'The Hollow Heart').toUpperCase();
    }
    // For the map: what is worth walking to now, in metres: [{ x, z, color, r (pixels) }].
    const RED = '#df6f4d', GOLD = '#f3cf7a', WAY = '#96eac5';
    function marks() {
      const st = it.st, s = sites(), at = (p, color, r) => ({ x: p.x, z: p.z, color, r });
      if (st.stage === 'escape' || st.stage === 'rupture') return [at(EXIT, WAY, 6)];
      if (st.stage === 'ritual') return ALTARS.map(a => at(a, st.altars[a.id] > 0 ? GOLD : RED, 4));
      if (!st.door) return [st.key ? at(DOOR, WAY, 5) : at(s.key, GOLD, 4)];
      return [...BELFRIES.map((b, k) => at(b, st.towers[k] ? GOLD : RED, 5)), ...(st.towers[1] ? [] : s.winches.filter(w => st.winches[w.id] < 1).map(w => at(w, RED, 2.5))), ...(st.drain ? [] : [at(s.sluice, RED, 2.5)]), ...(st.towers[3] ? [] : s.chimes.map(c => at(c, RED, 2.5)))];
    }

    // What a step sounds like: dry flesh, ash and earth are soft, the narthex has its boards; elsewhere stone.
    const SOFT = { silk: 'carpet', broods: 'carpet', roots: 'grass', marsh: 'grass' };
    return {
      // What the game asks of an open world (docs/REALMS.md).
      get tins() { return it.tier.place ? TINS : []; },
      open: P, drives: true, darkness: 1, sight: 44, mapNear: 120, mapWide: 1150,
      get nav() { return it.nav; }, startle: (x, z, r) => it.noise(x, z, r), footing: (x, z) => areaOf(x, z) ? 'metal' : SOFT[P.landAt(x, z)] || 'metal',
      mapMarks({ mark }) { if (it.world) for (const m of marks()) mark(m.x, m.z, m.color, m.r); },
      ahead: () => P.ahead(quality(), P.FILES ? P.FILES(quality()) : []),
      get life() { return stage.pieces.glint || null; },
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, prewarm, status, marks,
      frame: it.frame, apply: (data, ts) => it.apply(data, ts), report: it.report, applyHits: it.applyHits, noise: it.noise, use: it.use,
      adopt: it.adopt, clearEnemies: it.clear, stopSound() { if (sound) sound.stop(); },
      show: () => setShown(true), hide: () => setShown(false), guest: it.guest,
      // Gives everything of the country back: when the level is left for good.
      free() { setShown(false); if (sound) sound.free(); stage.free(); loading = null; loaded = false; for (const type of KIND_IDS) spare[type].length = 0; },
      // The game sets the sky and the moon for every floor it enters; this takes them back.
      keepSky() { if (shown) stage.keepSky(); },
      prepare: (x, z) => stage.prepare(x, z),
      resolve: (p, r) => it.world && it.world.resolve(p, r), blocks: (x, y, z) => !!it.world && it.world.blocks(x, y, z), floorAt,
      wade: p => inWater(p.x, p.z, it.st.water) ? .72 : 1,
      usable: (p, slack) => usable(it.st, p, slack), locked: p => locked(it.st, p), altarAt: p => it.st.stage === 'ritual' ? altarAt(p) : -1, leaving: p => leaving(p, it.st.stage),
      enemies: () => it.bodies.filter(e => e.state !== 'dead' && e.state !== 'down'),
      // QA and screenshots, for the host or who plays alone: a Bellringer behind the survivors; one of them, here; on with the story.
      creep: () => it.host && it.behindYou(0, true), qaSpawn: (type, x, z, state = 'roam') => it.host && KINDS[type] ? it.spawn(type, x, z, state) : null,
      cheat(what) {
        if (!it.host) return; const run = (...ids) => { for (const id of ids) it.use(id); }, st = it.st;
        if (!st.door) run('key', 'door'); if (what === 'door') return;
        st.winches.fill(1); st.lowered = 1; st.drain = st.drain || .001; st.water = 0; run('bell:0', 'bell:1', 'bell:2', 'bell:3'); if (what === 'towers') return;
        if (st.stage === 'towers') it.update(.01, { targets: it.targets }); if (what === 'ritual') return;
        if (what === 'third') { st.altars.fill(burnFor(2), 0, 3); return; }
        st.altars.fill(burnFor(2)); it.update(.01, { targets: it.targets }); st.since = RUN.rupture;
      },
      get mother() { return it.mother; }, get world() { return it.world; }, get stage() { return stage; }, get loaded() { return loaded; }, get shown() { return shown; }
    };
  }

  return Object.freeze({
    START, EXIT, DOOR, PADS, SUPPLIES, TINS, ALTARS, BELFRIES, get TOWERS() { return BELFRIES.map((b, id) => ({ id, key: b.id, name: b.name, bell: sites().bells[id] })); }, get SITES() { return sites(); },
    VENT, WIND, DRAIN, RITUAL, RUN, TOLL, FEINT, STAGES, KINDS, KIND_IDS, MOTHER, STATES, NOISE, LOST, areaOf, ventPhase, chimeOrder, burnFor, kindleFor, paceOf, ahead, noiseOf, inWater, usable, locked, altarAt, leaving, floorAt, initialState, step, use, guide, girth, play, create
  });
});
