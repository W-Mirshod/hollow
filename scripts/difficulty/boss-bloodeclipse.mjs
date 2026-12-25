// The Eclipsed by itself, against the survivors of player.mjs, at the altar of the real city: the map sends nobody,
// so the only Shades are those that the boss calls. The whole level is measured by measure.mjs.
//   node scripts/difficulty/boss-bloodeclipse.mjs [--runs 40] [--players 2] [--skill expert] [--low] [--json]
//   --tier 3 (0: the game as it was) and --fight duel or lens: only that one, so that several can run side by side
// It knows where the boss is as people do, LATE seconds late: a move that is over before one can answer it must be seen coming.
//   duel   at totality, until it falls for the first time
//   lens   the lens is lit and must burn through, with the Eclipsed coming when it comes: to the freed sun
import { D, need } from './game.mjs';
import { party, SKILLS } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
const B = need('./bloodeclipse.js'), P = need('./helion/map.js');
const args = process.argv.slice(2), value = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : args[i + 1]; }, runs = +value('runs', 40), players = +value('players', 1), low = args.includes('--low'), only = +value('tier', -1), which = value('fight', ''), skill = SKILLS[value('skill', 'middling')];
const LATE = .35, DT = 1 / 20, TOO_LONG = 400, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), AREA = { x0: -140, x1: 140, z0: -140, z1: 140 };

const worlds = new Map();
export function fight({ tier = D.PLAIN, seed = 1, players = 1, low = false, lens = false, skill }) {
  const clock = storyClock();
  try {
    const at = 1 + seed % 4; let world = worlds.get(at), us = null; if (!world) worlds.set(at, world = P.world(at)); const count = { come: -1, falls: 0, first: null, called: 0, blows: 0, second: 0, rush: 0, most: 0 };
    const it = B.play({ low: () => low, tier: () => tier, born: e => { if (!e.boss) count.called++; }, moment: ev => { if (ev.type === 'boss' && ev.what === 'come' && count.come < 0) count.come = us.t; if (ev.type === 'boss' && ev.what === 'down') { count.falls++; count.first ??= us.t - count.come - B.ECLIPSED.falls; } } });
    it.build(seed, 'start', world); const st = it.st; st.mirrors.fill(1); st.clock = -1e6; if (lens) { st.k = .7; st.stage = 2; it.light(); } else { st.k = 1; st.stage = 3; }
    us = party({ tier, seed, players, skill, some: .5, supplies: { ...B.SUPPLIES, tins: B.TINS }, at: i => world.resolve({ x: i * 2, z: 13 }, .35) }); for (const b of us.bots) b.t = 60;
    const o = { way: ways(world, (x, z) => it.nav.open(x, z, .4), AREA), sees: (a, b) => it.sees(a.x, a.z, b.x, b.z), hit: (e, d) => it.hit(e, d), blast: (x, z, r) => it.laser(x, z, r), hold: { x: 0, z: 0, r: lens ? B.ALTAR.r : 60 }, race: false,
      walk(p, to, far) { const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } }, seen = new Map(), foes = [], was = [];
    while (us.t < TOO_LONG && !us.over && !(lens ? st.free : count.falls)) {
      clock.tick(DT); st.next = 1e9; foes.length = 0; let up = 0; for (const e of it.bodies) if (!e.dead && e.state !== 'descend') { if (!e.boss) up++; if (e.state !== 'rise') { const at = { x: e.pos.x, z: e.pos.z, e, boss: e.boss }; if (e.boss) { was.push(at); foes.push(was.length > LATE / DT ? was.shift() : was[0]); } else foes.push(at); } } count.most = Math.max(count.most, up);
      for (const b of us.bots) { const fallen = us.fallen(b); if (fallen) us.lift(b, fallen, DT); b.act(DT, fallen || { x: 0, z: 11 }, fallen ? 1.4 : 5, foes, o); }
      it.update(DT, { targets: us.targets, players, pace: tier.speed, tier });
      for (const e of it.bodies) { if (e.attackN === (seen.get(e) || 0)) continue; seen.set(e, e.attackN); if (!e.dead) for (const b of us.targets) if (dist(b, e.pos) < (e.boss ? B.ECLIPSED : B.SHADE).reach + .55 && b.blow(e.stats.damage, e.type) && e.boss) { count.blows++; if (e.state === 'again') count.second++; if (e.state === 'rush') count.rush++; } }
      us.step(DT, up, it.cap(), true, !!it.boss);
    }
    return { won: us.standing.length > 0 && !!(lens ? st.free : count.falls), seconds: us.t, ...count, health: us.bots[0].health };
  } finally { clock.end(); }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const rows = [], random = Math.random;
  for (const lens of [false, true]) for (const tier of [D.PLAIN, ...D.TIERS]) {
    if (only >= 0 && tier.place !== only || which && which !== (lens ? 'lens' : 'duel')) continue;
    const all = []; for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(fight({ tier, seed, players, low, lens, skill })); } finally { Math.random = random; } }
    const mean = (f, list = all) => list.length ? +(list.reduce((n, r) => n + f(r), 0) / list.length).toFixed(1) : null;
    rows.push({ fight: lens ? 'lens' : 'duel', level: tier.place, 'won %': Math.round(mean(r => r.won ? 100 : 0)), seconds: mean(r => r.seconds), 'first fall s': mean(r => r.first, all.filter(r => r.first !== null)), falls: mean(r => r.falls), blows: mean(r => r.blows), 'of them second': mean(r => r.second), 'of them rushes': mean(r => r.rush), called: mean(r => r.called), 'most Shades': mean(r => r.most), 'health left': mean(r => r.health, all.filter(r => r.won)) });
  }
  if (args.includes('--json')) console.log(JSON.stringify(rows)); else console.table(rows);
}
