// The Eclipsed by itself, against the middling survivor of player.mjs, at the altar of the real city: the map sends nobody,
// so the only Shades are those that the boss calls. The whole level is measured by measure.mjs.
//   node scripts/difficulty/boss-bloodeclipse.mjs [--runs 40] [--players 2] [--low] [--json]
//   --tier 3 (0: the game as it was) and --fight duel or lens: only that one, so that several can run side by side
//   duel   at totality, until it falls for the first time
//   lens   the lens is lit and must burn through, with the Eclipsed coming when it comes: to the freed sun
import { createRequire } from 'node:module';
import { player } from './player.mjs';
const require = createRequire(import.meta.url), D = require('../../public/difficulty.js'), B = require('../../public/bloodeclipse.js'), P = require('../../public/helion/map.js');
const args = process.argv.slice(2), value = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : Number(args[i + 1]); }, runs = value('runs', 40), players = value('players', 1), low = args.includes('--low'), only = value('tier', -1), which = args.includes('--fight') ? args[args.indexOf('--fight') + 1] : '';
const DT = 1 / 20, TOO_LONG = 400, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), toward = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

// It backs away while it shoots, sees a raised arm .3 to .9 s late (the arm lands after .7) and then runs, keeps to the Wheel, and looks for a tin
// when it is hurt and the boss is not close.
const LIKES = { eye: 24, near: 4, back: 3, late: [.3, .9], sprint: 1.3 };
function mind(p, it, boxes, lens) {
  let seen = 0, late = .6, run = 0, turn = 1, stuck = 0;
  const go = (x, z, speed) => { const l = Math.hypot(x, z) || 1, ox = p.x, oz = p.z; p.x += x / l * speed * DT; p.z += z / l * speed * DT; p.moving = true; p.running = speed > 5; it.world.resolve(p, .35); if (Math.hypot(p.x - ox, p.z - oz) < speed * DT * .3) { if ((stuck += DT) > .3) { stuck = 0; turn = -turn; } } };
  // Away from it, curving so as to stay by the altar.
  const leave = (q, speed) => { const l = gap(p, q) || 1, r = Math.hypot(p.x, p.z), wide = Math.max(0, r - 22) / 10; let x = (p.x - q.x) / l, z = (p.z - q.z) / l; const sx = -z * turn, sz = x * turn; go(x + sx * .7 - p.x / (r + 1) * wide, z + sz * .7 - p.z / (r + 1) * wide, speed); };
  return () => {
    p.step(DT); p.moving = p.running = false; run -= DT; let foe = null, fd = LIKES.eye, boss = null;
    for (const e of it.bodies) { if (e.dead || e.state === 'descend' || e.state === 'rise') continue; if (e.boss) boss = e; const d = gap(e.pos, p) + (e.boss ? 3 : 0); if (d < fd && it.sees(p.x, p.z, e.pos.x, e.pos.z)) { fd = d; foe = e; } }
    const arm = boss && (boss.state === 'attack' || boss.state === 'again') && gap(boss.pos, p) < 6; if (arm && !seen) late = LIKES.late[0] + Math.random() * (LIKES.late[1] - LIKES.late[0]); seen = arm ? seen + DT : 0; if (seen > late && run < -.4) run = LIKES.sprint;
    const threat = foe && gap(foe.pos, p) < (foe.boss ? 9 : LIKES.near) ? foe : null;
    if (run > 0 && boss) { leave(boss.pos, 6.8); return; }
    if (foe) { const d = p.shoot(toward(p, foe.pos)); if (d) it.hit(foe, d); }
    const tin = p.wants(30); if (tin && gap(tin, p) < 1) p.tin(tin); let box = null; for (let i = boxes.length - 1; i >= 0; i--) { const d = gap(boxes[i], p); if (d < 1.4) { boxes.splice(i, 1); p.box(); } else if (d < 40 && p.rounds < 40 && (!box || d < gap(box, p))) box = boxes[i]; }
    if (tin && !(boss && gap(boss.pos, p) < 5)) { go(tin.x - p.x, tin.z - p.z, 5); return; } if (box && !threat) { go(box.x - p.x, box.z - p.z, 5); return; }
    if (threat) { leave(threat.pos, LIKES.back); return; } if (Math.hypot(p.x, p.z) > (lens ? 14 : 20)) go(-p.x, -p.z, 4);
  };
}

const worlds = new Map();
export function fight({ tier = D.PLAIN, seed = 1, players = 1, low = false, lens = false }) {
  const real = performance.now, clock = { t: 0 }; performance.now = () => clock.t += .02;       // (the creatures' way-finding goes by the story's clock)
  try {
    let world = worlds.get(seed % 4); if (!world) worlds.set(seed % 4, world = P.world(1 + seed % 4)); const count = { come: -1, falls: 0, first: null, called: 0, blows: 0, second: 0 }; let t = 0, most = 0;
    const it = B.play({ low: () => low, tier: () => tier, born: e => { if (!e.boss) count.called++; }, moment: ev => { if (ev.type === 'boss' && ev.what === 'come' && count.come < 0) count.come = t; if (ev.type === 'boss' && ev.what === 'down') { count.falls++; count.first ??= t - count.come - B.ECLIPSED.falls; } } });
    it.build(seed, 'start', world); const st = it.st; st.mirrors.fill(1); st.clock = -1e6; st.next = 1e9; if (lens) { st.k = .7; st.stage = 2; it.light(); } else { st.k = 1; st.stage = 3; }
    const bots = Array.from({ length: players }, (_, i) => player({ tier, seed, hash: P.hash, some: .5, id: i ? 'p' + i : 'me', x: 11 * Math.cos(i * 2), z: 11 * Math.sin(i * 2) })), boxes = D.share(P.SUPPLIES.ammo, tier.ammo).map(([x, z]) => ({ x, z })), minds = bots.map(p => mind(p, it, boxes, lens)), seen = new Map(); for (const p of bots) p.t = 60;
    for (; t < TOO_LONG && !bots.every(b => b.dead) && !(lens ? st.free : count.falls); t += DT) {
      clock.t += DT * 1000; const up = bots.filter(b => !b.dead); bots.forEach((b, i) => { if (!b.dead) minds[i](); }); st.next = 1e9; it.update(DT, { targets: up, players, pace: tier.speed, tier }); most = Math.max(most, it.bodies.filter(e => !e.dead && !e.boss).length);
      for (const e of it.bodies) { if (e.attackN === (seen.get(e) || 0)) continue; seen.set(e, e.attackN); if (e.dead) continue; const reach = (e.boss ? B.ECLIPSED : B.SHADE).reach + .55; for (const b of up) if (gap(b, e.pos) < reach && b.blow(e.stats.damage) && e.boss) { count.blows++; if (e.state === 'again') count.second++; } }
    }
    return { won: bots.some(b => !b.dead) && !!(lens ? st.free : count.falls), seconds: t, most, ...count, health: bots[0].health, dry: bots[0].count.dry };
  } finally { performance.now = real; }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const rows = [], random = Math.random;
  for (const lens of [false, true]) for (const tier of [D.PLAIN, ...D.TIERS]) {
    if (only >= 0 && tier.place !== only || which && which !== (lens ? 'lens' : 'duel')) continue;
    const all = []; for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(fight({ tier, seed, players, low, lens })); } finally { Math.random = random; } }
    const mean = (f, list = all) => list.length ? +(list.reduce((n, r) => n + f(r), 0) / list.length).toFixed(1) : null;
    rows.push({ fight: lens ? 'lens' : 'duel', level: tier.place, 'won %': Math.round(mean(r => r.won ? 100 : 0)), seconds: mean(r => r.seconds), 'first fall s': mean(r => r.first, all.filter(r => r.first !== null)), falls: mean(r => r.falls), blows: mean(r => r.blows), 'of them second': mean(r => r.second), called: mean(r => r.called), 'most Shades': mean(r => r.most), 'health left': mean(r => r.health, all.filter(r => r.won)) });
  }
  if (args.includes('--json')) console.log(JSON.stringify(rows)); else console.table(rows);
}
