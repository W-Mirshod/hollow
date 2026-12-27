// How hard each level is: the same test survivors (player.mjs) through every map's story, without a picture, many seeds.
//   node scripts/difficulty/measure.mjs                       every map at the place it has in the run
//   node scripts/difficulty/measure.mjs heart --tiers         one map at all four tiers, and as it was (tier 0)
//   --plain          the game as it was, on every map         --tier 3       one tier, whatever the map's place
//   --players 1,2,4  one line for each number of survivors    --skill both   middling (as it is without), expert, or both
//   --runs 40        seeds a line (default 24)                --low          a phone's caps
//   --run            the whole run, level after level: what one carries on is what one arrives with, and a level that is lost
//                    is tried again from its start, as in the game (won: part of the tries)
//   --kits <file>    with --run: writes down what everybody carried into each level; without it: a level is played with that
//   --old            without the score store (?store=0): guns, rounds and medicine lying about, as before it
//   --what-if '{"armor":1500,"shade":80,"purse":4000,"3":{"tempo":1.5}}'   other prices, bounties, points to start with, or
//                    numbers of a tier (difficulty.js), by its place
//   --ref <branch>   another branch's public/, fetched into a folder of its own        --json     --where   where they fall
// A map's own file, scripts/difficulty/<map>.mjs, exports
//   run({ tier, seed, players, low, skill }) -> what party().result() returns, and got: how far they came
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { existsSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os'; import path from 'node:path';
const ORDER = ['eclipse', 'city', 'bloodeclipse', 'heart'];      // the run, level 1 to 4

if (!isMainThread) {
  // One run at a time, each with a dice of its own: the same seed is the same run, whoever plays it.
  const { SKILLS } = await import('./player.mjs'), { D } = await import('./game.mjs'), dice = Math.random;
  const other = JSON.parse(process.env.HOLLOW_WHATIF || '{}'), tierAt = place => Object.freeze({ ...(place ? D.at(place) : D.PLAIN), ...other[place] });
  parentPort.on('message', async ({ n, map, place, seed, players, low, skill, whole, kit = null }) => {
    let s = seed * 48271; Math.random = () => (s = s * 48271 % 2147483647) / 2147483647;
    if (whole) try {
      const tries = [];
      for (let k = 0; k < ORDER.length; k++) for (let t = 0; ; t++) {
        const { run } = await import(`./${ORDER[k]}.mjs`), r = await run({ tier: tierAt(k + 1), seed: seed + t * 1000, players, low, skill: SKILLS[skill], kit }), b = r.bots[0], next = b.kit, guns = kit ? kit.guns.map(g => g[0]) : [];
        tries.push({ map: ORDER[k], won: r.won, kit, came: guns, purse: kit ? kit.purse : 0, armor: kit ? kit.armor : 0, earned: b.count.earned, seconds: r.seconds, kills: b.count.kills, plates: b.count.plates, boxes: b.count.boxes, bursts: b.count.bursts, damage: b.count.damage, got: r.won ? '' : `${r.got} (${b.by || 'time'})` }); if (r.won || t > 5) { kit = next; break; }
      }
      parentPort.postMessage({ n, r: { tries } }); return;
    } catch (error) { parentPort.postMessage({ n, error: `run ${seed}: ${error.stack}` }); return; } finally { Math.random = dice; }
    try {
      const { run } = await import(`./${map}.mjs`), r = await run({ tier: tierAt(place), seed, players, low, skill: SKILLS[skill], kit }), sum = k => r.bots.reduce((t, b) => t + b.count[k], 0);
      const { bots, ...rest } = r; parentPort.postMessage({ n, r: { ...rest, out: bots.filter(b => b.out).length, by: bots.map(b => b.by).filter(Boolean).pop() || '', damage: sum('damage'), healed: sum('healed'), tins: sum('tins'), boxes: sum('boxes'), earned: sum('earned'), paid: sum('paid'), worth: sum('worth'), dry: sum('dry'), shots: sum('shots'), stuck: sum('stuck'), downs: sum('downs'), burst: Math.max(...bots.map(b => b.count.burst)) } });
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
  const whole = flag('run'), maps = whole ? ['eclipse'] : ORDER.filter(m => !args.some(a => ORDER.includes(a)) || args.includes(m)), runs = Number(value('runs', 24)), low = flag('low'), lines = [], jobs = [], book = value('kits', ''), kits = book && !whole ? JSON.parse(readFileSync(book, 'utf8')) : {};
  for (const map of maps) {
    if (!existsSync(path.join(here, map + '.mjs'))) { console.error(`${map}: not measured yet`); continue; }
    for (const place of flag('tiers') ? [0, 1, 2, 3, 4] : flag('plain') ? [0] : [Number(value('tier', ORDER.indexOf(map) + 1))])
      for (const players of value('players', '1').split(',').map(Number)) for (const skill of value('skill', 'middling') === 'both' ? ['middling', 'expert'] : [value('skill', 'middling')]) {
        const line = { map, place, players, skill, all: [] }; lines.push(line); for (let seed = 1; seed <= runs; seed++) jobs.push({ line, map, place, players, low, skill, seed, whole, kit: kits[map]?.[(seed - 1) % kits[map].length] });
      }
  }
  // (the long ones first, so that the last machine is not left alone with one)
  jobs.sort((a, b) => b.players - a.players).forEach((j, n) => { j.n = n; }); let next = 0, failed = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Number(value('jobs', os.availableParallelism()))) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { env: { ...process.env, HOLLOW_ROOT: root, ...(flag('old') ? { HOLLOW_OLD: '1' } : {}), HOLLOW_WHATIF: value('what-if', process.env.HOLLOW_WHATIF || '{}') }, workerData: 1 }), give = () => { if (next >= jobs.length) { w.terminate(); done(); return; } const { line, ...job } = jobs[next++]; w.postMessage(job); };
    w.on('message', ({ n, r, error }) => { if (error) { failed++; if (failed < 4) console.error(error); } else jobs[n].line.all[jobs[n].seed - 1] = r; give(); }); w.on('error', fail); give();
  })));
  if (whole && book) writeFileSync(book, JSON.stringify(Object.fromEntries(ORDER.slice(1).map(m => [m, lines[0].all.filter(Boolean).map(r => r.tries.find(t => t.map === m)?.kit).filter(Boolean)]))));
  if (whole) for (const { players, skill, all } of lines) console.table(ORDER.map((map, k) => {
    const tries = all.filter(Boolean).flatMap(r => r.tries.filter(t => t.map === map)), first = all.filter(Boolean).map(r => r.tries.find(t => t.map === map)).filter(Boolean), mean = (l, f) => Math.round(l.reduce((t, r) => t + f(r), 0) / Math.max(1, l.length)), names = {};
    for (const t of first) for (const g of t.came) names[g] = (names[g] || 0) + 1;
    return { map, level: k + 1, players, skill, tries: tries.length, 'won %': mean(tries, t => t.won ? 100 : 0), 'at once %': mean(first, t => t.won ? 100 : 0), minutes: +(mean(tries, t => t.seconds) / 60).toFixed(1), 'purse on arrival': mean(first, t => t.purse), armor: mean(first, t => t.armor), earned: mean(tries.filter(t => t.won), t => t.earned), kills: mean(tries.filter(t => t.won), t => t.kills), armours: +(tries.filter(t => t.won).reduce((n, t) => n + t.plates, 0) / Math.max(1, tries.filter(t => t.won).length)).toFixed(1), boxes: mean(tries.filter(t => t.won), t => t.boxes), damage: mean(tries.filter(t => t.won), t => t.damage), guns: Object.entries(names).map(([g, n]) => `${g} ${Math.round(100 * n / first.length)}%`).join(' ') };
  }));
  const rows = whole ? [] : lines.map(({ map, place, players, skill, all }) => {
    all = all.filter(Boolean); const mean = f => all.reduce((t, r) => t + f(r), 0) / Math.max(1, all.length), min = mean(r => r.seconds) / 60, fights = all.filter(r => r.fightT > 5), felled = all.filter(r => r.boss), lost = all.filter(r => !r.won), round = (v, k = 0) => +v.toFixed(k);
    const where = {}; for (const r of lost) { const k = `${r.got} (${r.by || 'time'})`; where[k] = (where[k] || 0) + 1; }
    const row = { map, level: place, players, skill, won: round(100 * mean(r => r.won ? 1 : 0)), minutes: round(min, 1), most: round(mean(r => r.most), 1), met: round(mean(r => r.met)),
      'new/min': fights.length ? round(60 * fights.reduce((t, r) => t + r.fightMet, 0) / fights.reduce((t, r) => t + r.fightT, 0), 1) : null, peaks: round(mean(r => r.waves), 1), 'nearest m': round(Math.min(...all.map(r => r.near))),
      'damage/min': round(mean(r => r.damage) / players / min), 'worst 3 s': round(mean(r => r.burst)), healed: round(mean(r => r.healed) / players), ...(flag('old') ? { tins: round(mean(r => r.tins) / players, 1) } : { earned: round(mean(r => r.earned) / players), 'in guns': round(mean(r => r.worth) / players), spent: round(mean(r => r.paid) / players) }), boxes: round(mean(r => r.boxes) / players, 1), 'dry %': round(100 * mean(r => r.dry / Math.max(1, r.shots))), 'stuck s': round(mean(r => r.stuck) / players),
      'boss s': felled.length ? round(felled.reduce((t, r) => t + r.boss, 0) / felled.length) : null, 'boss felled %': round(100 * felled.length / Math.max(1, all.length)), ...(players > 1 ? { downs: round(mean(r => r.downs), 1), out: round(mean(r => r.out), 1) } : {}) };
    Object.defineProperty(row, 'where', { value: where }); return row;
  });
  if (whole) { /* told above */ } else if (flag('json')) console.log(JSON.stringify(rows.map(r => ({ ...r, where: r.where })))); else {
    console.table(rows); if (flag('where')) for (const r of rows) if (r.won < 100) console.log(`${r.map} level ${r.level}, ${r.players} ${r.skill}: lost at ${Object.entries(r.where).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join(', ')}`);
  }
  if (failed) { console.error(`${failed} runs failed`); process.exitCode = 1; }
}
