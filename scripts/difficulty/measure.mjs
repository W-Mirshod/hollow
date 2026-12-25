// How much each level gives and takes, by the same survivor (player.mjs) through every map's whole story, many seeds.
//   node scripts/difficulty/measure.mjs                       every map at the place it has in the run
//   node scripts/difficulty/measure.mjs heart --tiers         one map at all four tiers, and as it was (tier 0)
//   --runs 40   seeds per line (default 24)     --players 2     --low   a phone's caps     --json
// A map's own file, scripts/difficulty/<map>.mjs, exports
//   run({ tier, seed, players, low }) -> { won, seconds, met, most, waves, boss: seconds the boss took or null, bots }
// met: creatures that came; most: the most about at once; waves: how many times the fight peaked; bots: its players.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const D = createRequire(import.meta.url)('../../public/difficulty.js'), args = process.argv.slice(2);
const flag = name => args.includes('--' + name), value = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : Number(args[i + 1]); };
const ORDER = ['eclipse', 'city', 'bloodeclipse', 'heart'];      // the run, level 1 to 4
const maps = ORDER.filter(m => !args.some(a => ORDER.includes(a)) || args.includes(m)), runs = value('runs', 24), players = value('players', 1), rows = [];
for (const map of maps) {
  const file = new URL(`./${map}.mjs`, import.meta.url); if (!existsSync(file)) { console.error(`${map}: not measured yet`); continue; }
  const { run } = await import(file);
  for (const tier of flag('tiers') ? [D.PLAIN, ...D.TIERS] : [D.at(ORDER.indexOf(map) + 1)]) {
    const all = [], random = Math.random;
    for (let seed = 1; seed <= runs; seed++) { let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647; try { all.push(await run({ tier, seed, players, low: flag('low') })); } finally { Math.random = random; } }
    const mean = f => all.reduce((n, r) => n + f(r), 0) / all.length, sum = (r, k) => r.bots.reduce((n, b) => n + b.count[k], 0), min = mean(r => r.seconds) / 60, boss = all.filter(r => r.boss);
    rows.push({ map, level: tier.place, won: Math.round(mean(r => r.won ? 100 : 0)), minutes: +min.toFixed(1), met: +mean(r => r.met).toFixed(0), most: +mean(r => r.most).toFixed(1), waves: +mean(r => r.waves).toFixed(1),
      'damage/min': +(mean(r => sum(r, 'damage')) / min).toFixed(0), healed: +mean(r => sum(r, 'healed')).toFixed(0), boxes: +mean(r => sum(r, 'boxes')).toFixed(1), 'dry %': +mean(r => 100 * sum(r, 'dry') / Math.max(1, sum(r, 'shots'))).toFixed(0), 'boss s': boss.length ? Math.round(boss.reduce((n, r) => n + r.boss, 0) / boss.length) : null });
  }
}
if (flag('json')) console.log(JSON.stringify(rows)); else console.table(rows);
