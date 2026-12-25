// How hard each level is: the same test survivors (player.mjs) through every map's story, without a picture, many seeds.
//   node scripts/difficulty/measure.mjs                       every map at the place it has in the run
//   node scripts/difficulty/measure.mjs heart --tiers         one map at all four tiers, and as it was (tier 0)
//   --plain          the game as it was, on every map         --tier 3       one tier, whatever the map's place
//   --players 1,2,4  one line for each number of survivors    --skill both   middling (as it is without), expert, or both
//   --runs 40        seeds a line (default 24)                --low          a phone's caps
//   --ref <branch>   another branch's public/, fetched into a folder of its own        --json     --where   where they fall
// A map's own file, scripts/difficulty/<map>.mjs, exports
//   run({ tier, seed, players, low, skill }) -> what party().result() returns, and got: how far they came
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { existsSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os'; import path from 'node:path';
const ORDER = ['eclipse', 'city', 'bloodeclipse', 'heart'];      // the run, level 1 to 4

if (!isMainThread) {
  // One run at a time, each with a dice of its own: the same seed is the same run, whoever plays it.
  const { SKILLS } = await import('./player.mjs'), { D } = await import('./game.mjs'), dice = Math.random;
  parentPort.on('message', async ({ n, map, place, seed, players, low, skill }) => {
    let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647;
    try {
      const { run } = await import(`./${map}.mjs`), r = await run({ tier: place ? D.at(place) : D.PLAIN, seed, players, low, skill: SKILLS[skill] }), sum = k => r.bots.reduce((t, b) => t + b.count[k], 0);
      const { bots, ...rest } = r; parentPort.postMessage({ n, r: { ...rest, out: bots.filter(b => b.out).length, by: bots.map(b => b.by).filter(Boolean).pop() || '', damage: sum('damage'), healed: sum('healed'), tins: sum('tins'), boxes: sum('boxes'), dry: sum('dry'), shots: sum('shots'), stuck: sum('stuck'), downs: sum('downs'), burst: Math.max(...bots.map(b => b.count.burst)) } });
    } catch (error) { parentPort.postMessage({ n, error: `${map} seed ${seed}: ${error.stack}` }); } finally { Math.random = dice; }
  });
} else {
  const args = process.argv.slice(2), flag = name => args.includes('--' + name), value = (name, or) => { const i = args.indexOf('--' + name); return i < 0 ? or : args[i + 1]; };
  const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../..'), git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
  let root = repo; const ref = value('ref', '');
  if (ref) {
    try { git('fetch', '-q', 'origin', ref); } catch { /* a commit that is already here */ }
    let sha; try { sha = git('rev-parse', 'origin/' + ref); } catch { sha = git('rev-parse', ref); }
    root = path.join(os.tmpdir(), 'hollow-' + sha.slice(0, 10)); if (!existsSync(root)) { git('worktree', 'add', '-q', '--detach', '-f', root, sha); symlinkSync(path.join(repo, 'node_modules'), path.join(root, 'node_modules')); } console.error(`measuring ${ref} at ${sha.slice(0, 10)}`);
  }
  const maps = ORDER.filter(m => !args.some(a => ORDER.includes(a)) || args.includes(m)), runs = Number(value('runs', 24)), low = flag('low'), lines = [], jobs = [];
  for (const map of maps) {
    if (!existsSync(path.join(here, map + '.mjs'))) { console.error(`${map}: not measured yet`); continue; }
    for (const place of flag('tiers') ? [0, 1, 2, 3, 4] : flag('plain') ? [0] : [Number(value('tier', ORDER.indexOf(map) + 1))])
      for (const players of value('players', '1').split(',').map(Number)) for (const skill of value('skill', 'middling') === 'both' ? ['middling', 'expert'] : [value('skill', 'middling')]) {
        const line = { map, place, players, skill, all: [] }; lines.push(line); for (let seed = 1; seed <= runs; seed++) jobs.push({ line, map, place, players, low, skill, seed });
      }
  }
  // (the long ones first, so that the last machine is not left alone with one)
  jobs.sort((a, b) => b.players - a.players).forEach((j, n) => { j.n = n; }); let next = 0, failed = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Number(value('jobs', os.availableParallelism()))) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { env: { ...process.env, HOLLOW_ROOT: root }, workerData: 1 }), give = () => { if (next >= jobs.length) { w.terminate(); done(); return; } const { line, ...job } = jobs[next++]; w.postMessage(job); };
    w.on('message', ({ n, r, error }) => { if (error) { failed++; if (failed < 4) console.error(error); } else jobs[n].line.all[jobs[n].seed - 1] = r; give(); }); w.on('error', fail); give();
  })));
  const rows = lines.map(({ map, place, players, skill, all }) => {
    all = all.filter(Boolean); const mean = f => all.reduce((t, r) => t + f(r), 0) / Math.max(1, all.length), min = mean(r => r.seconds) / 60, fights = all.filter(r => r.fightT > 5), felled = all.filter(r => r.boss), lost = all.filter(r => !r.won), round = (v, k = 0) => +v.toFixed(k);
    const where = {}; for (const r of lost) { const k = `${r.got} (${r.by || 'time'})`; where[k] = (where[k] || 0) + 1; }
    const row = { map, level: place, players, skill, won: round(100 * mean(r => r.won ? 1 : 0)), minutes: round(min, 1), most: round(mean(r => r.most), 1), met: round(mean(r => r.met)),
      'new/min': fights.length ? round(60 * fights.reduce((t, r) => t + r.fightMet, 0) / fights.reduce((t, r) => t + r.fightT, 0), 1) : null, peaks: round(mean(r => r.waves), 1), 'nearest m': round(Math.min(...all.map(r => r.near))),
      'damage/min': round(mean(r => r.damage) / players / min), 'worst 3 s': round(mean(r => r.burst)), healed: round(mean(r => r.healed) / players), tins: round(mean(r => r.tins) / players, 1), boxes: round(mean(r => r.boxes) / players, 1), 'dry %': round(100 * mean(r => r.dry / Math.max(1, r.shots))), 'stuck s': round(mean(r => r.stuck) / players),
      'boss s': felled.length ? round(felled.reduce((t, r) => t + r.boss, 0) / felled.length) : null, 'boss felled %': round(100 * felled.length / Math.max(1, all.length)), ...(players > 1 ? { downs: round(mean(r => r.downs), 1), out: round(mean(r => r.out), 1) } : {}) };
    Object.defineProperty(row, 'where', { value: where }); return row;
  });
  if (flag('json')) console.log(JSON.stringify(rows.map(r => ({ ...r, where: r.where })))); else {
    console.table(rows); if (flag('where')) for (const r of rows) if (r.won < 100) console.log(`${r.map} level ${r.level}, ${r.players} ${r.skill}: lost at ${Object.entries(r.where).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join(', ')}`);
  }
  if (failed) { console.error(`${failed} runs failed`); process.exitCode = 1; }
}
