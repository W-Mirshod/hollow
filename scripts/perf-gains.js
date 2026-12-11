#!/usr/bin/env node
'use strict';

/* Before-vs-now gains for the co-op freeze and load work. Compares two checkouts of the game: --before <dir> (for
 * example a `git worktree` of an older commit) and --after <dir> (default: this checkout).
 *
 *   node scripts/perf-gains.js --before ../hollow-old                 # simulation and byte counts only (seconds)
 *   node scripts/perf-gains.js --before ../hollow-old --browser       # also a short headless profile (a few minutes)
 *
 * 1. Network stalls, simulated: a creature walking at 3 m/s, 30 snapshots a second, a stall of G seconds, then the
 *    held snapshots all at once. Each checkout's own public/netsmooth.js draws it with the settings game.js uses.
 * 2. Bytes a returning player downloads after an update that changes one script, counted from the files on disk.
 * 3. --browser: headless Chrome (SwiftShader WebGPU, so milliseconds show direction, not a real device's numbers).
 *    Time to the menu, and the longest frame after: arriving at the Eclipse, a co-op partner's avatar hidden (they go
 *    down), and auto quality dropping a tier mid-play. No game source is edited: a probe is added to game.js in the
 *    browser's route only. Writes artifacts/perf-gains.json.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const BEFORE = path.resolve(opt('--before') || '');
const AFTER = path.resolve(opt('--after') || ROOT);
const BROWSER = args.includes('--browser');
if (!opt('--before') || !fs.existsSync(path.join(BEFORE, 'public', 'netsmooth.js'))) {
  console.error('Usage: node scripts/perf-gains.js --before <checkout> [--after <checkout>] [--browser]');
  process.exit(2);
}
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/* ---------- 1. stalls ---------- */
function loadNet(dir) {
  const file = path.join(dir, 'public', 'netsmooth.js');
  delete require.cache[require.resolve(file)];
  return require(file);
}
// How each checkout's game.js sets up a partner's clock and the creature tracks, and how far it lets them run on.
function setupOf(dir) {
  const game = fs.readFileSync(path.join(dir, 'public', 'game.js'), 'utf8');
  const extrapolate = Number((game.match(/createClock\(\{extrapolate:([.\d]+)\}\)/) || [])[1]) || null;
  const capacity = Number((game.match(/monTracks=Array\.from\(\{length:MAX_MON\},\(\)=>HollowNet\.createTrack\(\{capacity:(\d+)\}\)\)/) || [])[1]) || 16;
  const runOn = Number((game.match(/R\.monTracks\[i\]\.sample\(R\.rt,sm,([.\d]+)\)/) || [])[1]) || .1;
  return { extrapolate, capacity, runOn };
}
function stall(Net, setup, gap) {
  const clock = Net.createClock(setup.extrapolate ? { extrapolate: setup.extrapolate } : undefined);
  const track = Net.createTrack({ capacity: setup.capacity }), out = {}, pos = { x: 0 };
  const speed = 3, lat = .05, fps = 60;
  let sent = 0, seen = false, prev = null, frozen = 0, frozenAfter = 0, current = null;
  const send = s => { if (clock.observe(s, s + lat)) track.push(s, s * speed, 0, 0, 0, 0); };
  const stallFrom = 3, stallTo = stallFrom + gap;
  for (let f = 0; f < fps * (stallTo + 8); f++) {
    const now = f / fps;
    while (sent + lat <= now && (sent < stallFrom || now >= stallTo + lat)) { send(sent); sent += 1 / 30; }
    const t = clock.time(now);
    if (t === null || !track.sample(t, out, setup.runOn)) continue;
    if (!seen) { seen = true; pos.x = out.x; }
    const k = Net.ease(28, 1 / fps); pos.x += (out.x - pos.x) * k;     // the ease game.js puts on top
    if (now >= stallFrom) {
      const still = prev !== null && Math.abs(pos.x - prev) < .002;   // under 0.12 m/s: standing still on screen
      if (still) { frozen += 1 / fps; if (now > stallTo + lat) frozenAfter += 1 / fps; }
      // Current again: drawn within 0.35 s of where it really is, once the stall is over.
      if (now > stallTo + lat && current === null && Math.abs(now * speed - pos.x) / speed < lat + .35) current = now - (stallTo + lat);
    }
    prev = pos.x;
  }
  return { frozen: round(frozen), frozenAfterResume: round(frozenAfter), currentAfter: current === null ? null : round(current) };
}

/* ---------- 2. bytes ---------- */
function walk(dir, prefix = '', out = []) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + item.name, file = path.join(dir, item.name);
    if (item.isDirectory()) walk(file, rel + '/', out); else out.push({ rel, file });
  }
  return out;
}
const COMPRESSED = /\.(html|css|js|mjs|json|svg|txt)$/;
const sizeCache = new Map();
function wire(file) {
  if (sizeCache.has(file)) return sizeCache.get(file);
  const body = fs.readFileSync(file);
  const n = COMPRESSED.test(file) ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }).length : body.length;
  sizeCache.set(file, n); return n;
}
function bytesReport(dir) {
  const pub = path.join(dir, 'public'), files = walk(pub);
  const three = ['three.core.js', 'three.tsl.js', 'three.webgpu.js'].map(f => path.join(ROOT, 'node_modules/three/build', f));
  const pick = re => files.filter(f => re.test(f.rel));
  const menu = [...pick(/^[^/]+\.(m?js|css|html)$/), ...pick(/^fonts\//), ...pick(/^models\/heads\/.*\.glb$/)];
  const voices = pick(/^audio\/creatures\//), eclipse = pick(/^models\/eclipse\/.*\.glb$/);
  const sum = list => list.reduce((a, f) => a + wire(f.file || f), 0);
  return { menu: sum(menu) + sum(three), voices: sum(voices), eclipse: sum(eclipse), gameJs: wire(path.join(pub, 'game.js')), index: wire(path.join(pub, 'index.html')),
    files: { menu: menu.length + 3, voices: voices.length, eclipse: eclipse.length } };
}

/* ---------- 3. browser ---------- */
async function profile(dir, label) {
  const { chromium } = require('@playwright/test');
  const { createGameServer } = require(path.join(dir, 'server.js'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hollow-gains-'));
  const app = createGameServer({ publicDir: path.join(dir, 'public'), dataDir, scoreCooldownMs: 0 });
  const address = await app.listen(0, '127.0.0.1'), origin = `http://127.0.0.1:${address.port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu', '--use-angle=vulkan', '--use-vulkan=swiftshader', '--enable-features=Vulkan'] });
  const out = { label };
  try {
    const settings = () => {
      localStorage.setItem('hollow.playerName', 'Gains QA');
      localStorage.setItem('hollow.settings', JSON.stringify({ quality: 'auto', motion: false, sensitivity: 1, volume: 0, effects: true }));
    };
    // Loading, in a context of its own: intercepting requests (the probe below) switches the browser cache off.
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      await context.addInitScript(settings);
      const page = await context.newPage(), cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      // A player about 190 ms from the server on a 20 Mbit/s line.
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 95, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 });
      let bytes = 0, requests = 0;
      cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; requests++; });
      const toMenu = async () => {
        bytes = 0; requests = 0;
        await page.goto(origin + '/?qa=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
        await page.waitForFunction(() => window.HollowReady && window.HollowTest, null, { timeout: 180000 });
        const ready = await page.evaluate(() => performance.getEntriesByName('hollow:ready')[0]?.startTime || null);
        const atReady = { requests, kb: Math.round(bytes / 1024) };
        await page.waitForTimeout(6000);   // and what the menu fetches while it waits
        return { readyMs: Math.round(ready), toMenuKB: atReady.kb, toMenuRequests: atReady.requests, withMenuIdleKB: Math.round(bytes / 1024) };
      };
      out.cold = await toMenu();
      // An update that changes one script, then a returning visit.
      const gamePath = path.join(dir, 'public', 'game.js'), original = fs.readFileSync(gamePath);
      fs.appendFileSync(gamePath, '\n// perf-gains: a one-file update\n');
      try { await new Promise(r => setTimeout(r, 1200)); out.afterUpdate = await toMenu(); }
      finally { fs.writeFileSync(gamePath, original); }
      await context.close();
    }
    // Stalls: counted as render pipelines built synchronously inside a frame (what freezes it, on any hardware),
    // beside the longest frame (SwiftShader draws a frame or two a second, so that one only shows direction).
    const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
    await context.addInitScript(settings);
    await context.addInitScript(() => {
      window.__frames = []; let last = 0;
      const tick = t => { if (last) window.__frames.push(t - last); last = t; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    // The probe: a few of game.js's own functions, and a count of the pipelines the renderer builds.
    await context.route(/\/game\.js(\?.*)?$/, async route => {
      if (route.request().method() !== 'GET') return route.continue();   // live-update's HEAD checks
      const response = await route.fetch(), body = await response.text();
      const marker = 'window.HollowGame=Object.freeze({snapshot});';
      if (!body.includes(marker)) throw new Error('probe marker missing in game.js');
      await route.fulfill({ response, body: body.replace(marker, marker + 'window.__perf={RIGS,rigLights,eclipse:FLOOR_LIST.findIndex(f=>f.eclipse),renderer};' +
        '(()=>{const b=renderer.backend,make=b.createRenderPipeline.bind(b);window.__pipes={sync:0,async:0};b.createRenderPipeline=(o,p)=>{if(p)__pipes.async++;else __pipes.sync++;return make(o,p);};})();') });
    });
    const page = await context.newPage();
    await page.goto(origin + '/?qa=1', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.HollowReady && window.HollowTest, null, { timeout: 180000 });
    await page.locator('#startDarkBtn').click();
    await page.waitForFunction(() => HollowGame.snapshot().state === 'play', null, { timeout: 120000 });
    await page.evaluate(() => HollowTest.silence());
    const measure = async (action, ms, arg) => {
      await page.waitForTimeout(2500);
      await page.evaluate(() => { window.__frames.length = 0; __pipes.sync = __pipes.async = 0; });
      await page.evaluate(action, arg);
      await page.waitForTimeout(ms);
      const f = await page.evaluate(() => window.__frames.slice()), p = await page.evaluate(() => ({ ...__pipes }));
      return { syncPipelines: p.sync, backgroundPipelines: p.async, worstFrameMs: Math.round(Math.max(0, ...f)), frames: f.length };
    };
    // A co-op partner's avatar, lit as in a round, goes from shown to hidden (they go down, or escape), and back.
    await page.evaluate(() => { const o = __perf.RIGS[0]; __perf.rigLights(true); o.avatar.visible = true; o.spot.intensity = 1; });
    out.partnerDown = await measure(() => { __perf.RIGS[0].avatar.visible = false; }, 3000);
    out.partnerBack = await measure(() => { __perf.RIGS[0].avatar.visible = true; }, 3000);
    await page.evaluate(() => { __perf.rigLights(false); });
    // Auto quality finds frames too slow mid-play and steps down across a tier.
    out.qualityDrop = await measure(() => HollowTest.autoQualityFrames(50, 40), 3000);
    out.qualityDuringPlay = await page.evaluate(() => HollowGame.snapshot().performance.quality);
    // Arriving at the Eclipse, its models loaded during the floor before, as in play.
    const eclipse = await page.evaluate(() => __perf.eclipse);
    await page.evaluate(i => HollowTest.floor(i), Math.max(0, eclipse - 1));
    await page.waitForFunction(() => { const w = HollowTest.eclipse(); return !!w && w.status({ x: 0, z: 0 }).loaded; }, null, { timeout: 180000 });
    out.eclipseArrival = await measure(i => HollowTest.floor(i), 15000, eclipse);
    await context.close();
  } finally {
    await browser.close();
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  return out;
}

(async () => {
  const report = { before: BEFORE, after: AFTER, stalls: [], bytes: {}, browser: null };
  const nets = { before: loadNet(BEFORE), after: loadNet(AFTER) }, setups = { before: setupOf(BEFORE), after: setupOf(AFTER) };
  for (const gap of [.3, .6, 1, 1.5, 2.5]) {
    report.stalls.push({ gap, before: stall(nets.before, setups.before, gap), after: stall(nets.after, setups.after, gap) });
  }
  const b = bytesReport(BEFORE), a = bytesReport(AFTER);
  // Before: one stamp for every file, so an update to one script gives every URL a new stamp.
  // Now: each file has its own stamp, so only the changed script (and the page) come again.
  report.bytes = {
    firstVisitToMenuKB: { before: Math.round(b.menu / 1024), after: Math.round(a.menu / 1024) },
    returnAfterUpdateToMenuKB: { before: 0, after: Math.round((a.index + a.gameJs) / 1024) },
    returnAfterUpdateThroughEclipseKB: { before: Math.round((b.menu + b.voices + b.eclipse) / 1024), after: Math.round((a.index + a.gameJs) / 1024) },
    voicesKB: Math.round(a.voices / 1024), eclipseModelsKB: Math.round(a.eclipse / 1024)
  };
  // three.js has its own version in the URL in both checkouts: not downloaded again after an update.
  const threeKB = ['three.core.js', 'three.tsl.js', 'three.webgpu.js'].reduce((s, f) => s + wire(path.join(ROOT, 'node_modules/three/build', f)), 0) / 1024;
  report.bytes.returnAfterUpdateToMenuKB.before = Math.round(b.menu / 1024 - threeKB);
  report.bytes.returnAfterUpdateThroughEclipseKB.before = Math.round((b.menu + b.voices + b.eclipse) / 1024 - threeKB);
  if (BROWSER) report.browser = { before: await profile(BEFORE, 'before'), after: await profile(AFTER, 'after') };
  const file = path.join(ROOT, 'artifacts', 'perf-gains.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
