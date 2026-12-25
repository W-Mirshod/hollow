// The Hollow Mother alone against one survivor, on the ground of the real country: how long until she falls for the first
// time, and how often the survivor lives to see it.
//   node scripts/difficulty/boss-heart.mjs [--runs 24] [--tier 4] [--low] [--players 2]
//   ... --run    the race to the last stair with her behind, from under the Heart, whole and with the map's own creatures
//   stands   shoots from where it stands           middling, expert   the survivors of player.mjs: a part of the blows misses them
//   reads    a middling shot who watches her arm: out of reach when it comes up (.35 s to see it), back in when it has landed
// The map's own waves stay away: only she comes, and those she calls. The vault holds.
import fs from 'node:fs';
import path from 'node:path';
import { D, need, ROOT } from './game.mjs';
import { party, SKILLS, toward } from './player.mjs';
import { ways, storyClock } from './ways.mjs';
const H = need('./heart.js'), P = need('./abyss/map.js'), args = process.argv.slice(2), value = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : Number(args[i + 1]); };
for (const f of fs.readdirSync(path.join(ROOT, 'public/abyss')).sort()) if (f.endsWith('.js')) need('./abyss/' + f);
const DT = 1 / 20, TOO_LONG = 420, runs = value('runs', 24), players = value('players', 1), low = args.includes('--low'), SEES = .35, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), M = H.KINDS.mother;
const AREA = { x0: -120, x1: 120, z0: -420, z1: 120 }, world = P.world(1);

// One who reads her: where it goes this frame, or null when it may stand and shoot. It lets her come, sees the arm go up, and
// takes whichever of sixteen ways is open and leads furthest from her and from the others, and keeps to the open nave.
function read(b, m, foes, open) {
  b.saw = m.state === 'attack' ? (b.saw || 0) + DT : 0;
  const d = dist(b, m.pos), out = m.state === 'attack' && b.saw > SEES && d < M.reach + 3.4, crowded = foes.some(f => !f.boss && dist(b, f) < 2.6);
  if (!out && !crowded) return null;
  let best = null, most = -1e9;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); let far = 0; while (far < 8 && open(b.x + dx * (far + 1), b.z + dz * (far + 1))) far++; if (far < 2) continue;
    const x = b.x + dx * Math.min(far, 5), z = b.z + dz * Math.min(far, 5); let v = Math.min(7, Math.hypot(b.x + dx * 2 - m.pos.x, b.z + dz * 2 - m.pos.z)) * 1.6 + Math.min(9, dist({ x, z }, m.pos)) * .6 + far * .2 - Math.max(0, Math.abs(x) - 10) * .5 - Math.max(0, Math.abs(z) - 32) * .3 + (b.way ? (dx * b.way.dx + dz * b.way.dz) * .5 : 0);
    for (const f of foes) if (!f.boss) v -= Math.max(0, 5 - dist({ x, z }, f)) * .7; if (v > most) { most = v; best = { x, z, dx, dz, run: out || crowded }; }
  }
  return b.way = best;
}
export function race({ tier, seed, how, players = 1, low = false }) {
  const clock = storyClock();
  try {
    let us = null; const n = { calls: 0, breaks: 0, down: 0 }, it = H.play({ low: () => low, tier: () => tier, born: e => { if (us) us.born(e.pos.x, e.pos.z, e.boss, true); }, scares: () => false, moment: ev => { if (ev.type in n) n[ev.type]++; } });
    it.build(seed, world); it.update(.01, { targets: [], players }); it.use('key'); it.use('door'); it.st.towers.fill(true); it.st.stage = 'rupture'; world.gateOpen = 'stair';
    us = party({ tier, seed, players, skill: SKILLS[how], at: i => ({ x: 9 + i * 2, z: 9 }), supplies: { ammo: H.SUPPLIES.ammo, lasers: H.SUPPLIES.lasers, tins: H.TINS } }); for (const b of us.bots) b.t = 60;   // (long arrived)
    const way = ways(world, (x, z) => it.nav.open(x, z, .4), { x0: -90, x1: 90, z0: -745, z1: 60 }), foes = [], seen = new Map(), goal = { x: H.EXIT.x, z: H.EXIT.z - 1 }; let boss = 0;
    const o = { way, sees: (a, b) => it.sees(a.x, a.z, b.x, b.z), hit: (e, d) => it.hit(e, d), blast: (x, z, r) => { for (const e of it.bodies) if (!e.dead && dist(e.pos, { x, z }) < r && it.sees(x, z, e.pos.x, e.pos.z)) it.wound(e, e.boss ? 14 : 99); }, hold: null, race: true, walk(p, to, far) { const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } };
    while (us.t < 400 && !us.over) {
      clock.tick(DT); foes.length = 0; let up = 0; for (const e of it.bodies) if (!e.dead) { if (!e.boss) up++; if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      for (const b of us.bots) { b.act(DT, goal, .3, foes, o); if (b.stands && H.leaving(b, it.st.stage)) b.out = us.t; else if (H.ahead(it.st, b) < -H.RUN.grace) { b.dead = true; b.by = 'stone'; } }
      it.update(DT, { targets: us.targets, players, pace: tier.speed, tier });
      for (const e of it.bodies) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (!e.dead) for (const b of us.targets) if (dist(b, e.pos) < H.KINDS[e.type].reach + .55) { if (b.blow(e.stats.damage, e.type) && e.boss) boss++; } }
      us.step(DT, up, it.cap(), true, true);
    }
    const sum = k => us.bots.reduce((m, b) => m + b.count[k], 0); return { won: us.bots.some(b => b.out), s: us.t, met: us.book.met, blows: sum('blows'), hers: boss, by: us.bots[0].by, z: us.bots[0].z, ...n };
  } finally { clock.end(); }
}
export function duel({ tier, seed, how, players = 1, low = false }) {
  const clock = storyClock();
  try {
    const skill = { ...(how === 'expert' ? SKILLS.expert : SKILLS.middling) }, dice = skill.dodge; let us = null; const it = H.play({ low: () => low, tier: () => tier, born: e => { if (us) us.born(e.pos.x, e.pos.z, e.boss, true); }, scares: () => false, moment: ev => { if (ev.type === 'calls') calls++; } }); let calls = 0;
    it.build(seed, world); it.update(.01, { targets: [], players }); it.use('key'); it.use('door'); it.st.towers.fill(true); it.st.stage = 'duel'; world.gateOpen = 'stair';
    us = party({ tier, seed, players, skill, at: i => ({ x: i * 2, z: -20 }), supplies: { ammo: H.SUPPLIES.ammo, lasers: H.SUPPLIES.lasers, tins: H.TINS } });
    const way = ways(world, (x, z) => it.nav.open(x, z, .4), AREA), foes = [], seen = new Map(); it.spawn('mother', 0, 3); let fell = 0;
    const o = { way, sees: (a, b) => it.sees(a.x, a.z, b.x, b.z), hit: (e, d) => it.hit(e, d), hold: null, race: false, walk(p, to, far) { const d = dist(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } };
    while (us.t < TOO_LONG && !us.over && !fell) {
      clock.tick(DT); it.st.since = 0; foes.length = 0; let up = 0; const m = it.mother; for (const e of it.bodies) if (!e.dead) { if (!e.boss) up++; if (e.state !== 'rise') foes.push({ x: e.pos.x, z: e.pos.z, e, boss: e.boss }); }
      for (const b of us.bots) {
        if (!b.stands) { b.act(DT, b, 9, foes, o); continue; }
        if (how === 'stands') { b.moving = false; const f = foes.find(q => q.boss) || foes[0]; if (f) { const dmg = b.shoot(toward(b, f), f.e); if (dmg) it.hit(f.e, dmg); } continue; }
        const to = how === 'reads' && read(b, m, foes, (x, z) => it.nav.open(x, z, .4));
        if (!to) { b.act(DT, how === 'reads' ? b : { x: 0, z: -16 }, how === 'reads' ? 9 : 8, foes, how === 'reads' ? { ...o, walk() {} } : o); continue; }
        // on its feet: it runs while it has breath, and shoots only when it walks
        const runs = to.run && !b.spentOut; b.stamina = runs ? Math.max(0, b.stamina - DT / 14) : Math.min(1, b.stamina + DT / 8); if (!b.stamina) b.spentOut = true; else if (b.stamina > .35) b.spentOut = false;
        o.walk(b, to, (runs ? 6.8 : 3) * DT); b.moving = true; b.running = runs;
        const f = !runs && foes.slice().sort((p, q) => dist(p, b) - dist(q, b))[0]; if (f && it.sees(b.x, b.z, f.x, f.z)) { const dmg = b.shoot(toward(b, f), f.e); if (dmg) it.hit(f.e, dmg); }
      }
      it.update(DT, { targets: us.targets, players, pace: tier.speed, tier });
      for (const e of it.bodies) { const was = seen.get(e) || 0; if (e.attackN === was) continue; seen.set(e, e.attackN); if (e.dead) continue; for (const b of us.targets) if (dist(b, e.pos) < H.KINDS[e.type].reach + .55) {
        // (whoever reads her is out of the way or is not; no die is thrown for it)
        skill.dodge = how === 'reads' && e.boss || how === 'stands' ? 0 : dice; b.blow(e.stats.damage, e.type); } }
      if (it.mother.state === 'down') fell = us.t; us.step(DT, up, it.cap(), true, true);
    }
    const sum = k => us.bots.reduce((n, b) => n + b.count[k], 0); return { won: !!fell, s: fell || us.t, calls, met: us.book.met, blows: sum('blows'), dry: sum('dry') / Math.max(1, sum('shots')) };
  } finally { clock.end(); }
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const go = args.includes('--run') ? race : duel, rows = [], mean = (l, f) => l.reduce((n, r) => n + f(r), 0) / (l.length || 1);
  for (const tier of [D.PLAIN, ...D.TIERS].filter(t => !args.includes('--tier') || t.place === value('tier'))) for (const how of go === race ? ['middling', 'expert'] : ['stands', 'middling', 'expert', 'reads']) {
    const all = [], random = Math.random; for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(go({ tier, seed, how, players, low })); } finally { Math.random = random; } }
    const won = all.filter(r => r.won); rows.push({ level: tier.place, how, 'wins %': Math.round(100 * won.length / runs), [go === race ? 'out after s' : 'falls after s']: won.length ? Math.round(mean(won, r => r.s)) : null, 'lives s': all.length > won.length ? Math.round(mean(all.filter(r => !r.won), r => r.s)) : null, calls: +mean(all, r => r.calls).toFixed(1), ...go === race && { 'cuts off': +mean(all, r => r.breaks).toFixed(1), 'her blows': +mean(all, r => r.hers).toFixed(1) }, others: +mean(all, r => r.met).toFixed(1), blows: +mean(all, r => r.blows).toFixed(1), ...go === duel && { 'dry %': Math.round(100 * mean(all, r => r.dry)) } });
  }
  console.table(rows);
}
