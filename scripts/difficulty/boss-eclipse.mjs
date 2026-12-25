// The Congregation alone, for the ruler: the real create(env) of The Eclipse without a picture (tests/helpers/eclipse-stage.js),
// from the moment it breaks out of the ground, against the test survivor (player.mjs).
//   node scripts/difficulty/boss-eclipse.mjs [--runs 24] [--players 2] [--low] [--expert] [--crowd]
// Only it and those it calls are met; --crowd leaves the map's own risers in as well.
import { fileURLToPath } from 'node:url';
import { D, need } from './game.mjs';
import { party, SKILLS } from './player.mjs';
const { stage } = need('../tests/helpers/eclipse-stage.js'), E = need('./eclipse.js');
const DT = 1 / 20, TOO_LONG = 400, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// What lies round the altar (game.js, where it lays out The Eclipse).
const AMMO = [...Array.from({ length: 10 }, (_, i) => { const a = (i + .3) / 10 * Math.PI * 2; return [Math.sin(a) * 12.5, Math.cos(a) * 12.5]; }), ...[28, 48, 70, 96].map(d => [d % 3 - 1, d]), [-30, 0], [30, 0], [0, -34], [-45, -43], [48, -43], [-45, 47], [45, 47]];
const LASERS = [[0, 26], [-23, -2], [23, -2]];

export async function run({ tier = D.PLAIN, seed = 1, players = 1, low = false, skill, crowd = false }) {
  const it = await stage({ seed, tier: tier.most ? tier : null, low, players }), world = it.level, seen = new Map(), own = new Set(), foes = [], count = { blows: 0, called: 0, under: 0 };
  const START = { x: 0, z: 40 }, us = party({ tier, seed, players, skill, armor: E.ARMOR, some: .34, supplies: { ammo: AMMO, lasers: LASERS }, at: i => ({ x: START.x + i * 2, z: START.z }) });
  const o = { sees: () => true, hit: (e, d) => world.hit(e, d, null), blast: (x, z, r) => world.laser(x, z, r),
    walk(p, to, far) { const d = gap(p, to) || 1; p.x += (to.x - p.x) / d * far; p.z += (to.z - p.z) / d * far; world.resolve(p, .35); } };
  world.activate(); it.step(DT, us.targets); world.skip(E.RITUAL); it.step(DT, us.targets); world.skip(E.WAVES[2]); world.clearEnemies();
  for (const b of us.bots) b.t = tier.grace;
  let boss = null, was = '', fell = 0;
  while (us.t < TOO_LONG && !us.over && !fell) {
    it.step(DT, us.targets);
    for (const e of [...world.enemies()]) {
      if (e.K.boss) { boss = e; continue; } if (own.has(e)) continue;
      if (crowd || boss && boss.called && tier.tricks && count.called < boss.turns * tier.group) { own.add(e); count.called++; us.born(e.pos.x, e.pos.z, false, true); } else e.hp = 0, e.dead = true;
    }
    if (boss && boss.dead) { fell = us.t; break; }
    if (boss) { if (boss.state === 'under' && was !== 'under') count.under++; was = boss.state; }
    foes.length = 0; let up = 0;
    for (const e of world.enemies()) {
      if (e.dead) continue; up++; if (e.state === 'rise' && e.t < e.K.rise * .3) continue;
      foes.push({ e, x: e.pos.x, z: e.pos.z, boss: e.K.boss });
    }
    for (const b of us.bots) {
      // (how near the giant is, is how near its body is, not the middle of it)
      for (const f of foes) if (f.boss) { const d = gap(f.e.pos, b) || 1, r = Math.min(d - .1, f.e.K.r); f.x = f.e.pos.x + (b.x - f.e.pos.x) / d * r; f.z = f.e.pos.z + (b.z - f.e.pos.z) / d * r; }
      const fallen = us.fallen(b); if (fallen) us.lift(b, fallen, DT);
      // Anybody runs from a giant that has come close, once they notice, until they have room or are out of breath.
      const d = boss && boss.state !== 'rise' && boss.state !== 'under' ? gap(b, boss.pos) : 99;
      if (d > 15 || b.spentOut) b.away = false; else if (d < 7 && (b.look = (b.look || 0) - DT) <= 0) { b.look = .5; if (Math.random() < .6) b.away = true; }
      o.race = !!b.away; const flee = b.away && { x: b.x + (b.x - boss.pos.x) / d * 9, z: b.z + (b.z - boss.pos.z) / d * 9 };
      b.act(DT, flee || fallen || (boss ? boss.pos : START), flee ? .1 : fallen ? 1.4 : 14, foes, o);
    }
    for (const e of world.enemies()) { const n = seen.get(e) || 0; if (e.attackN === n) continue; seen.set(e, e.attackN); if (!e.dead) for (const b of us.targets) if (gap(b, e.pos) < e.K.r + (e.K.boss ? 3 : 1.7) + (e.K.neck || 0) && b.blow(e.stats.damage, e.type) && e.K.boss) count.blows++; }
    us.step(DT, up, 99, true, !!boss);
  }
  return us.result(!!fell, { fell, ...count, left: boss ? Math.max(0, boss.hp / boss.maxHp) : 1 });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), flag = n => args.includes('--' + n), value = (n, or) => { const i = args.indexOf('--' + n); return i < 0 ? or : Number(args[i + 1]); };
  const runs = value('runs', 24), players = value('players', 1), rows = [], random = Math.random;
  for (const tier of [D.PLAIN, ...D.TIERS]) {
    const all = []; for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(await run({ tier, seed, players, low: flag('low'), skill: flag('expert') ? SKILLS.expert : undefined, crowd: flag('crowd') })); } finally { Math.random = random; } }
    const mean = f => +(all.reduce((n, r) => n + f(r), 0) / all.length).toFixed(1), won = all.filter(r => r.won).map(r => r.fell).sort((a, b) => a - b);
    rows.push({ tier: tier.place, 'won %': Math.round(100 * won.length / all.length), 'seconds until it falls': won.length ? Math.round(won.reduce((n, v) => n + v, 0) / won.length) : null, from: Math.round(won[0] || 0), to: Math.round(won.at(-1) || 0), 'its blows': mean(r => r.blows), 'most at once': mean(r => r.most), called: mean(r => r.called), 'went under': mean(r => r.under), 'health left %': mean(r => 100 * r.left), dry: mean(r => r.bots.reduce((n, b) => n + b.count.dry, 0)) });
  }
  console.table(rows);
}
