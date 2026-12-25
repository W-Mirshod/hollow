// Does a harder level stay fast? The game as it was against the game as it is, side by side in one go: numbers taken
// apart from each other swing far more than what is looked for here.
//   node scripts/difficulty/speed.mjs --roots ../hollow-main,.                  all four maps on low quality, both parts
//   node scripts/difficulty/speed.mjs heart --q high --draw                     one map, only the pictures
//   --q low|high     --size 844x390   --n 24 (pictures of each)     --seconds 120 (of the fight)    --players 1
//   --bodies 6,6     how many stand in the picture, was and is (default: the most that the fight had; without a fight what CAPS says)
//   --tier 4         the tier of the new one (default: the map's place in the run)       --shots dir     --json file
// Both roots are checkouts with node_modules (a link will do). Run nothing else on the machine meanwhile.
//
//   fight   the main fight of the map without a picture, a sixtieth of a second at a time, somebody shooting the nearest
//           every few seconds: how many live at once, how many bodies lie or stand in the scene with the dead among them,
//           how many had to be made in the middle of it and what that took, and what the level's own update costs.
//   draw    so many bodies stood up in front of the survivor, the same places in both games: what a picture takes (wall),
//           and how much work it is for all the processors together (work: far steadier on a machine without a graphics card).
//           Then a few more come one by one (arrive): what the first picture of a new body takes on top.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

// Where the main fight is and how to have it at once. at: the survivor; most: today's most for [low, high], and the tier's place.
const MAPS = {
  eclipse: { place: 1, at: [0, 14, 0], caps: { low: [12, 12], high: [18, 18] } },
  horde: { place: 1, at: [0, 14, 0], caps: { low: [100, 60], high: [100, 60] } },
  city: { place: 2, at: [-24, -16, 0], caps: { low: [6, 6], high: [8, 10] } },
  bloodeclipse: { place: 3, at: [0, 9, 0], caps: { low: [8, 8], high: [12, 13] } },
  heart: { place: 4, at: [0, 20, 0], caps: { low: [6, 6], high: [8, 16] } }
};
const args = process.argv.slice(2), flag = n => args.includes('--' + n), value = (n, or) => { const i = args.indexOf('--' + n); return i < 0 ? or : args[i + 1]; };
const maps = Object.keys(MAPS).filter(m => !args.some((a, i) => MAPS[a] && !args[i - 1]?.startsWith('--')) || args.includes(m));
const q = value('q', 'low'), [width, height] = value('size', '844x390').split('x').map(Number), N = +value('n', 24), SECONDS = +value('seconds', 120), PLAYERS = +value('players', 1);
const roots = value('roots', '../hollow-main,.').split(',').map(r => path.resolve(r)), both = !flag('fight') && !flag('draw'), shots = value('shots', ''), PORT = +value('port', 3470);
const CHROME = ['--no-sandbox', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--enable-features=Vulkan'];
const middle = l => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };

/* ---------- in the page ---------- */
// Before the game: its settings, and a hold on its pictures, so that they are drawn one by one when asked for.
function hold(quality) {
  localStorage.setItem('hollow.playerName', 'QA');
  localStorage.setItem('hollow.settings', JSON.stringify({ quality, motion: false, sensitivity: 1, volume: 0 }));
  const next = requestAnimationFrame.bind(window); let held = null, clock = 0, id = 1e6;
  window.requestAnimationFrame = fn => held ? (held.push(fn), ++id) : next(fn);
  window.__hold = () => { held = []; clock = performance.now(); };
  // One picture: every callback of it, then the graphics queue empty. Returns [all of it, the page's own part], milliseconds.
  window.__step = async (dt = 33) => {
    const list = held; held = []; clock += dt; const from = performance.now(); for (const fn of list) fn(clock); const own = performance.now() - from;
    const device = HollowTest.landscape().renderer.backend.device; if (device) await device.queue.onSubmittedWorkDone(); return [performance.now() - from, own];
  };
}
// Once the level stands: the fight, and the bodies for the picture.
function tools({ map, at }) {
  const T = HollowTest, own = map === 'horde' ? 'eclipse' : map === 'bloodeclipse' ? 'ossuary' : map, world = T[own](), CR = HollowCreatures.create(THREE), scene = T.landscape().scene;
  const list = () => [...(world.bodies ? world.bodies() : world.enemies())].filter(e => e.type !== 'mimic'), living = () => list().filter(e => !e.dead && !/^(dead|down|gone)$/.test(e.state));
  const made = { n: 0, ms: 0, worst: 0 }, body = CR.body; CR.body = rig => { const from = performance.now(), b = body(rig), t = performance.now() - from; made.n++; made.ms += t; made.worst = Math.max(made.worst, t); return b; };
  // Bodies in the scene, the dead ones that still lie there too; those put away under the ground or hidden are not.
  const drawn = () => { let n = 0; const walk = o => { if (!o.visible) return; if (o.name.startsWith('creature:')) { n++; return; } for (const c of o.children) walk(c); }; walk(scene); return n; };
  const [x, z, yaw] = at, targets = players => Array.from({ length: players }, (_, i) => ({ id: i ? 'p' + i : 'me', local: !i, x: x + i * 1.2, y: 0, z, yaw, shots: 0, moving: false, running: false, crouching: false, hidden: false, torch: false }));
  const context = players => { const all = targets(players); return { viewer: new THREE.Vector3(x, 1.7, z), targets: all, local: all[0], moving: false, authoritative: true, players, pace: 1, tier: T.tier ? T.tier() : undefined }; };
  // On to the main fight, and kept there (`stay` is called before every step).
  const start = {
    eclipse() { world.activate(); }, horde() { world.activate(); }, city() { world.cheat('call'); }, bloodeclipse() { world.qa({ mirrors: [1, 1, 1], k: .8, gate: 1, burn: 0 }); }, heart() { world.cheat('ritual'); }
  }, stay = {
    eclipse() { if (world.phase === 'ritual') world.skip(1); else if (world.phase === 'night' && world.status({ x, z }).wave < 3) world.skip(.5); },
    horde() { if (world.phase === 'ritual') world.skip(1); else if (world.phase === 'night') { world.skip(2); for (const e of living()) if (e.K.boss) world.hit(e, 1e5); } },
    city() { if (world.state.stage === 'call') world.state.hold = Math.min(world.state.hold, 20); }, bloodeclipse() { world.qa({ burn: .2 }); }, heart() {}
  };
  window.__fight = (seconds, players, every) => {
    const ctx = context(players), times = [], dt = 1 / 60; let most = 0, scene = 0, met = new Set(), shot = every, slowest = 0, sum = 0; start[map]();
    let settle = 60 * 12;                                     // (the way there is not counted)
    made.n = made.ms = made.worst = 0;
    for (let i = -settle; i < seconds * 60; i++) {
      if (i === 0) { made.n = made.ms = made.worst = 0; }
      stay[map](); const from = performance.now(); world.update(dt, ctx); const t = performance.now() - from; if (i < 0) continue;
      times.push(t); sum += t; slowest = Math.max(slowest, t);
      if (i % 15 === 0) { const up = living(); for (const e of up) met.add(e.id); most = Math.max(most, up.length); scene = Math.max(scene, drawn()); }
      if ((shot -= dt * players) <= 0) { shot = every; const e = living().filter(e => !e.boss && !(e.K && e.K.boss) && e.state !== 'rise').sort((a, b) => Math.hypot(a.pos.x - x, a.pos.z - z) - Math.hypot(b.pos.x - x, b.pos.z - z))[0]; if (e) { world.hit(e, 1e5); for (const t of ctx.targets) t.shots++; } }
    }
    times.sort((a, b) => a - b);
    return { most, scene, met: met.size, made: made.n, makes: made.n ? made.ms / made.n : 0, makesWorst: made.worst, update: sum / times.length, slow: times[Math.floor(times.length * .99)], slowest };
  };
  // `n` of them in an arc in front of the survivor, 5 to 17 metres off, where they stay whatever they would rather do.
  const KINDS = { eclipse: ['zombie', 'ghoul', 'burnt', 'crawler'], horde: ['zombie', 'ghoul', 'burnt', 'crawler'], city: ['grinner', 'lurker'], bloodeclipse: ['shade'], heart: ['ringer', 'ashen'] }[map];
  window.__stand = n => {
    T.guard(); T.pose({ x, z, yaw }); const put = [];
    if (map === 'city') world.cheat('calm');
    for (let i = 0; i < n; i++) {
      const kind = KINDS[i % KINDS.length], row = Math.floor(i / 6), a = yaw + ((i % 6) - 2.5) * .17 + (row % 2) * .08, d = 6 + row * 3.4, px = x - Math.sin(a) * d, pz = z - Math.cos(a) * d;
      const e = world.qaSpawn ? world.qaSpawn(kind, px, pz, 'hunt') : world.debug.riser(kind, { x, z, yaw }, 8, 12); if (e) put.push({ e, x: px, z: pz });
    }
    const update = world.update; world.update = (dt, ctx) => {
      for (const e of list()) if (!put.some(p => p.e === e)) { e.pos.x = x; e.pos.z = z + 400; }           // (whoever else comes stands far behind)
      for (const p of put) { const e = p.e; e.pos.x = p.x; e.pos.z = p.z; if (map === 'eclipse' || map === 'horde') { e.state = 'walk'; e.pos.y = 0; } else e.state = 'hunt'; e.hp = 1e5; e.dead = false; }
      return update(dt, ctx);
    };
    return put.length;
  };
  // `n` more come at once: what their first picture takes, beside the one without anybody new just before it.
  window.__arrive = async (n, turn) => {
    const [wall, own] = await __step(), from = performance.now();
    for (let i = 0; i < n; i++) { const kind = KINDS[(turn + i) % KINDS.length]; if (world.qaSpawn) world.qaSpawn(kind, x + (i - (n - 1) / 2) * 1.5, z - 5, 'hunt'); else world.debug.riser(kind, { x, z, yaw }, 8, 12); }
    const birth = performance.now() - from, [wall2, own2] = await __step(); for (let i = 0; i < 2; i++) await __step(); return [birth + own2 - own, birth + wall2 - wall];
  };
  window.__about = () => { const p = T.snapshot().performance; return { drawn: drawn(), draws: p.drawCalls, triangles: p.triangles, quality: p.quality, scale: p.renderScale }; };
  return { tier: T.tier ? T.tier().place : 0, group: T.tier && T.tier().place ? T.tier().group : { bloodeclipse: 2, heart: 2 }[map] || 1 };
}

/* ---------- both games ---------- */
async function open(games, root, k, map, tier) {
  const M = MAPS[map], port = PORT + k, server = spawn('node', ['scripts/qa-server.js'], { cwd: root, env: { ...process.env, HOLLOW_TEST_PORT: String(port) }, stdio: 'ignore' }), g = games[k] = { server, errors: [] };   // (there at once, so that it is closed whatever happens)
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 100)); }
  g.browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: CHROME });
  const page = g.page = await g.browser.newPage({ viewport: { width, height } }); page.setDefaultTimeout(240000); g.cdp = await g.browser.newBrowserCDPSession();
  page.on('pageerror', e => g.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') g.errors.push(m.text()); });
  await page.addInitScript(hold, q); await page.goto(`http://127.0.0.1:${port}/?qa=1&bloodmoon=off&follower=0${tier ? '&tier=' + tier : ''}`); await page.waitForFunction(() => !!window.HollowTest);
  await page.evaluate(({ map, at }) => {
    const r = HollowTest.route(), F = HollowSystems.FLOORS; HollowTest.floor(map === 'city' ? HollowTest.cityIndex() : map === 'bloodeclipse' ? r.ossuary : F.findIndex(f => f.id === (map === 'heart' ? 'graveyard' : 'hollow')), 7); HollowTest.guard(); HollowTest.pose({ x: at[0], z: at[1], yaw: at[2] });
  }, { map, at: M.at });
  await page.waitForFunction(() => document.getElementById('curtain')?.classList.contains('down'), null, { polling: 50, timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => HollowTest.snapshot().state === 'play' && !document.getElementById('curtain')?.classList.contains('down'), null, { polling: 300 });
  await page.waitForTimeout(2000); await page.evaluate(() => { HollowTest.guard(); __hold(); }); await page.waitForTimeout(300);
  Object.assign(g, await page.evaluate(tools, { map, at: M.at })); return g;
}
const work = async g => { const { processInfo } = await g.cdp.send('SystemInfo.getProcessInfo'); return processInfo.reduce((n, p) => n + p.cpuTime, 0) * 1000; };
const close = async games => { for (const g of games) { await g?.browser?.close(); g?.server?.kill(); } };

const out = [], NAMES = ['was', 'is'], pct = (a, b) => `${b >= a ? '+' : ''}${((b / a - 1) * 100).toFixed(1)} %`;
for (const map of maps) {
  const M = MAPS[map], tier = +value('tier', M.place), row = { map, q, tier, players: PLAYERS }; let games = [];
  try {
    await Promise.all(roots.map((r, k) => open(games, r, k, map, k ? tier : 0)));
    // The pictures first: a fight leaves its dead and its memory behind.
    let bodies = value('bodies', '') ? value('bodies', '').split(',').map(Number) : M.caps[q === 'low' ? 'low' : 'high'];
    if (both || flag('draw')) {
      const t = games.map(() => ({ wall: [], own: [], work: [] })); row.stood = [];
      for (const [k, g] of games.entries()) { row.stood[k] = await g.page.evaluate(n => __stand(n), bodies[k]); for (let i = 0; i < 12; i++) { await g.page.evaluate(() => __step()); await g.page.waitForTimeout(80); } }
      for (let i = 0; i < N; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) {
        const g = games[k], before = await work(g), [wall, own] = await g.page.evaluate(() => __step()); t[k].wall.push(wall); t[k].own.push(own); t[k].work.push(await work(g) - before);
      }
      row.draw = await Promise.all(games.map(async (g, k) => ({ wall: middle(t[k].wall), own: middle(t[k].own), work: middle(t[k].work), ...await g.page.evaluate(() => __about()) })));
      // How far the middle itself may be out: the spread of one game's pictures over the root of how many.
      row.noise = Math.max(...t.map(l => { const m = middle(l.wall); return 1.48 * 1.25 * middle(l.wall.map(v => Math.abs(v - m))) / Math.sqrt(N) / m; }));
      console.log(`${map.padEnd(13)}${q} tier ${tier}  draw   ` + row.draw.map((d, k) => `${NAMES[k]} ${row.stood[k]} bodies (${d.drawn} drawn) ${d.wall.toFixed(0)} ms, work ${d.work.toFixed(0)}, page ${d.own.toFixed(1)}, ${d.draws} draws, ${Math.round(d.triangles / 1e3)}k`).join('  |  ') + `   wall ${pct(row.draw[0].wall, row.draw[1].wall)} (within ${(row.noise * 100).toFixed(1)}), work ${pct(row.draw[0].work, row.draw[1].work)}`);
      // (the page's own part as on a phone, whose processor is about a quarter as quick)
      for (const g of games) { g.slow = await g.page.context().newCDPSession(g.page); await g.slow.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await g.page.evaluate(() => __step()); }
      row.arrive = games.map(() => []); for (let i = 0; i < 5; i++) for (const [k, g] of games.entries()) row.arrive[k].push((await g.page.evaluate(([n, i]) => __arrive(n, i), [g.group, i]))[0]);
      console.log(`${map.padEnd(13)}${q} tier ${tier}  arrive ` + row.arrive.map((own, k) => `${NAMES[k]} ${games[k].group} at once: ${middle(own).toFixed(1)} ms more on a phone's processor, worst ${Math.max(...own).toFixed(1)}`).join('  |  '));
      for (const g of games) await g.slow.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (shots) { fs.mkdirSync(shots, { recursive: true }); for (const [k, g] of games.entries()) { const shot = g.page.screenshot({ path: path.join(shots, `${map}-${q}-${NAMES[k]}.png`) }); for (let i = 0; i < 3; i++) { await g.page.waitForTimeout(60); await g.page.evaluate(() => __step(1)); } await shot; } }
    }
    if (both || flag('fight')) {
      if (both) { await close(games); games = []; await Promise.all(roots.map((r, k) => open(games, r, k, map, k ? tier : 0))); }
      row.fight = []; for (const [k, g] of games.entries()) row.fight[k] = await g.page.evaluate(([s, p, every]) => __fight(s, p, every), [SECONDS, PLAYERS, +value('every', 4)]);
      for (const [k, f] of row.fight.entries()) console.log(`${map.padEnd(13)}${q} ${k ? 'tier ' + tier : 'before'}  fight  ${NAMES[k].padEnd(3)} ${f.most} alive, ${f.scene} in the scene, ${f.met} came, ${f.made} made in the fight (${f.makes.toFixed(1)} ms each, worst ${f.makesWorst.toFixed(1)}), update ${f.update.toFixed(2)} ms, 1 in 100 over ${f.slow.toFixed(1)}, slowest ${f.slowest.toFixed(1)}`);
    }
    row.errors = games.map(g => g.errors.length); for (const [k, g] of games.entries()) for (const e of [...new Set(g.errors)].slice(0, 3)) console.log(`   ${NAMES[k]}: ${e.slice(0, 200)}`);
  } catch (error) { row.failed = String(error.message || error).slice(0, 300); console.log(map, 'failed:', row.failed); } finally { await close(games); }
  out.push(row);
}
if (value('json', '')) fs.writeFileSync(value('json', ''), JSON.stringify(out, null, 1));
