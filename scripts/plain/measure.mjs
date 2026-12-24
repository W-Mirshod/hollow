// How smooth is the plain? Drives the viewer page along routes with a fixed step of 1/60 s and reports, for each quality:
// the JavaScript of a frame (updating the world, and handing it to the GPU), blocks made, lists refilled, bytes sent,
// draws and triangles with and without shadows, garbage, pipelines built on the way, and how far off the nearest
// missing block ever was. Nothing here depends on how fast this machine's GPU is: only every Nth frame is drawn.
//
//   node scripts/plain/measure.mjs [--q high,medium,low] [--routes walk,pickup,offroad,helicopter,turns,teleport,prepared] [--gl] [--every 40]
//        [--seconds 1] [--seed 7] [--json file] [--size 640x360] [--nodraw]
//   PLAIN_KIT, PLAIN_SRC, PLAIN_EXTRA as in view.mjs. --seconds scales every route's length. It takes the browser slot.
import fs from 'node:fs';
import { serve, launch, open, once } from './view.mjs';

const argv = process.argv.slice(2), flag = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; return v && !v.startsWith('--') ? v : true; };
const tiers = String(flag('q', 'high,medium,low')).split(','), every = +flag('every', 40), scale = +flag('seconds', 1), gl = flag('gl', false), wanted = flag('routes', null);
// (In another world the same routes run from its own start, drawn in until they lie inside its border.)
// A route: seconds, and where the eye is at time t: [x, y, z, yaw, pitch]. The walk looks about, the machine flies high.
const ROUTES = {
  walk: [10, t => [0, 1.68, 128 - 5 * t, Math.sin(t * .9) * .9, Math.sin(t * .4) * .12]],
  pickup: [10, t => [2, 2.1, -40 - 24 * t, Math.sin(t * 1.3) * .35, -.03]],
  offroad: [7, t => [-300 - 17 * t, 2.1, 300 + 17 * t, 2.35 + Math.sin(t) * .3, 0]],
  helicopter: [10, t => [200 + 32 * t, 38 + 14 * Math.sin(t * .3), 200 - 32 * t, -.78 + Math.sin(t * .5) * .3, -.35]],
  // half a second at rest, then 120 degrees in a quarter of a second, there and back
  turns: [4.5, t => { const k = Math.floor(t / .75), f = Math.min(1, (t % .75) / .25), e = f * f * (3 - 2 * f); return [-60, 1.68, 40, (k % 2 ? 1 - e : e) * 2.0944 + k * .01, 0]; }],
  // three jumps, as they come; and three more, each with prepare() called for the place beforehand
  teleport: [3, t => { const k = Math.floor(t); return [[-1040, 1.68, -290], [2210, 1.68, 1600], [300, 1.68, 7300]][k % 3].concat(t, 0); }],
  prepared: [3, t => { const k = Math.floor(t); return [[2040, 1.68, 3290], [-3210, 1.68, 1600], [-700, 1.68, 5300]][k % 3].concat(t, 0); }, true]
};
const names = wanted ? String(wanted).split(',') : Object.keys(ROUTES);

// Counts what reaches the GPU, whatever the engine does (runs before the page's own scripts).
const spy = () => {
  const c = window.SPY = { pipelines: 0, bytes: 0, writes: 0, textures: 0 }, wrap = (o, k, f) => { if (!o || !o[k]) return; const was = o[k]; o[k] = function (...a) { f.apply(this, a); return was.apply(this, a); }; };
  const size = v => v && v.byteLength || 0;
  if (window.GPUDevice) {
    wrap(GPUDevice.prototype, 'createRenderPipeline', () => c.pipelines++); wrap(GPUDevice.prototype, 'createRenderPipelineAsync', () => c.pipelines++);
    wrap(GPUDevice.prototype, 'createTexture', d => { const s = d.size, w = s.width ?? s[0], h = s.height ?? s[1] ?? 1, l = s.depthOrArrayLayers ?? s[2] ?? 1, f = String(d.format), b = /32float/.test(f) ? (/rgba/.test(f) ? 16 : 4) : /16float/.test(f) && /rgba/.test(f) ? 8 : /^r8/.test(f) ? 1 : 4; let n = 0; for (let m = 0; m < (d.mipLevelCount || 1); m++) n += Math.max(1, w >> m) * Math.max(1, h >> m) * b * l; c.textures += n; });
    wrap(GPUQueue.prototype, 'writeBuffer', (b, o, d, at, n) => { c.writes++; c.bytes += n !== undefined ? n * (d.BYTES_PER_ELEMENT || 1) : size(d); }); wrap(GPUQueue.prototype, 'writeTexture', (t, d) => { c.writes++; c.bytes += size(d); });
  }
  const G = WebGL2RenderingContext.prototype;
  wrap(G, 'linkProgram', () => c.pipelines++);
  wrap(G, 'bufferSubData', (t, o, d, at, n) => { c.writes++; c.bytes += n ? n * d.BYTES_PER_ELEMENT : size(d); }); wrap(G, 'bufferData', (t, d) => { c.writes++; c.bytes += typeof d === 'number' ? 0 : size(d); });
  for (const k of ['texSubImage2D', 'texSubImage3D', 'texImage2D']) wrap(G, k, (...a) => { const d = a[a.length - 1]; c.writes++; c.bytes += size(d); });
};
// One route, inside the page. Frames in between only update the world, as a frame of the game would; time stands still
// for the maker's thread meanwhile, so each frame yields once to let its answers in.
const drive = async ({ id, body, seconds, every, ahead }) => {
  const at = eval('(' + body + ')'), plain = VIEW.plain, cam = VIEW.camera, r = VIEW.renderer, info = r.info, N = Math.round(seconds * 60), S = plain.stats, js = [], hand = [], draws = [], tris = [], shadowTris = [], shadowDraws = [], inst = [], drops = [];
  const W = VIEW.P, S0 = W.START || { x: 0, z: 128 }, place = (x, z) => { x -= 0; z -= 128; for (let k = 0; k < 8 && !(W.edgeDepth(S0.x + x, S0.z + z) > 30); k++) { x *= .6; z *= .6; } return [S0.x + x, S0.z + z]; };
  const channel = new MessageChannel(); let go = null; channel.port1.onmessage = () => go(); const breathe = () => new Promise(ok => { go = ok; channel.port2.postMessage(0); });
  const refills0 = S.refills, c0 = { ...SPY }, heap = () => performance.memory ? performance.memory.usedJSHeapSize : 0; let garbage = 0, lack = 1e9, late = 0, made = 0, maxRefill = 0, maxMake = 0, seen = new Set(plain.active), pipelines = 0, last = 0;
  const casts = VIEW.scene.children.filter(o => o.isDirectionalLight && o.castShadow);
  for (let i = 0; i < N; i++) {
    const [x0, y, z0, yaw, pitch] = at(i / 60), [x, z] = place(x0, z0); cam.position.set(x, y, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld();
    if (ahead && i % 60 === 0) await plain.prepare?.(x, z);
    const h0 = heap(), t0 = performance.now(); VIEW.tick(1 / 60); const t1 = performance.now(), h1 = heap();
    js.push(t1 - t0); if (h1 > h0) garbage += h1 - h0;
    maxRefill = Math.max(maxRefill, S.refillMs || 0); maxMake = Math.max(maxMake, S.makeMs || 0);
    if (S.missing !== undefined) lack = Math.min(lack, S.missing);
    for (const b of plain.active) if (!seen.has(b)) { seen.add(b); made++; }
    if (every && i % every === every - 1) {
      await new Promise(requestAnimationFrame);          // (the engine redraws the sun's shadows once an animation frame)
      const p0 = SPY.pipelines, t2 = performance.now(); r.render(VIEW.scene, cam); hand.push(performance.now() - t2); pipelines += SPY.pipelines - p0; if (SPY.pipelines - p0) last = i;
      await r.backend.device?.queue.onSubmittedWorkDone(); if (r.backend.gl) { const p = new Uint8Array(4); r.backend.gl.readPixels(0, 0, 1, 1, r.backend.gl.RGBA, r.backend.gl.UNSIGNED_BYTE, p); }
    }
    draws.push(S.draws); tris.push(S.triangles); inst.push(S.instances); if (S.shadowTriangles !== undefined) { shadowTris.push(S.shadowTriangles); shadowDraws.push(S.shadowDraws); }
    await breathe();
  }
  const q = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; }, three = l => [q(l, 0), q(l, .5), q(l, 1)], round = v => +v.toFixed(3), n = hand.length || 1;
  return { id, frames: N, js: [q(js, .5), q(js, .99), q(js, 1)].map(round), hand: [q(hand, .5), q(hand, 1)].map(round), made, refills: S.refills - refills0, refill: round(maxRefill), make: round(maxMake),
    uploadKB: round((SPY.bytes - c0.bytes) / 1024 / n), writes: round((SPY.writes - c0.writes) / n), instances: three(inst), draws: three(draws), triangles: three(tris), shadowDraws: shadowDraws.length ? three(shadowDraws) : null, shadowTriangles: shadowTris.length ? three(shadowTris) : null,
    engine: [info.render.drawCalls, info.render.triangles], garbageKB: round(garbage / 1024 / N), pipelines, lastPipeline: last, missing: lack > 1e8 ? null : Math.round(lack), clipped: S.clipped };
};

await once(async () => {
  const srv = await serve(), all = {}, started = Date.now();
  const b = await launch(['--enable-precise-memory-info', '--js-flags=--expose-gc']);
  try {
    for (const q of tiers) {
      const t0 = Date.now(), page = await open(b, srv.url + '?' + new URLSearchParams({ q, seed: flag('seed', 7), ...(gl ? { gl: 1 } : {}) }), flag('size', '640x360'), spy);
      const first = await page.evaluate(async () => { const t = performance.now(); const S = VIEW.P.START; VIEW.go({ x: S ? S.x : 0, z: S ? S.z : 128, yaw: S && S.yaw || 0 }); await VIEW.plain.warm?.(VIEW.camera); VIEW.tick(1 / 60); const m = performance.now() - t; await VIEW.frames(2); return { ms: Math.round(m), pipelines: SPY.pipelines, textureMB: Math.round(SPY.textures / 1048576), backend: VIEW.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2', memory: VIEW.plain.memory?.() }; });
      console.log(`\n${q} (${first.backend}): ready in ${Date.now() - t0 - first.ms} ms, first place ${first.ms} ms, ${first.pipelines} pipelines, textures ${first.textureMB} MB in all`, first.memory ? JSON.stringify(first.memory) : '');
      const rows = [];
      for (const id of names) {
        await page.evaluate(() => { window.gc?.(); });
        const r = await page.evaluate(drive, { id, body: String(ROUTES[id][1]), seconds: ROUTES[id][0] * scale, every: flag('nodraw', false) ? 0 : every, ahead: !!ROUTES[id][2] }); rows.push(r);
      }
      all[q] = { first, rows };
      const f = l => l ? l.map(v => v >= 1e4 ? Math.round(v / 1e3) + 'k' : v).join(' / ') : '-';
      console.log(['route'.padEnd(11), 'update ms med/p99/worst'.padEnd(25), 'render() ms'.padEnd(17), 'made'.padEnd(5), 'refills (worst ms)'.padEnd(19), 'KB, writes a draw'.padEnd(18), 'draws'.padEnd(17), 'triangles'.padEnd(20), 'shadow draws'.padEnd(15), 'shadow triangles'.padEnd(20), 'garbage'.padEnd(9), 'built', 'nearest gap'].join(' '));
      for (const r of rows) console.log([r.id.padEnd(11), f(r.js).padEnd(25), f(r.hand).padEnd(17), String(r.made).padEnd(5), `${r.refills} (${r.refill})`.padEnd(19), `${r.uploadKB}, ${r.writes}`.padEnd(18), f(r.draws).padEnd(17), f(r.triangles).padEnd(20), f(r.shadowDraws).padEnd(15), f(r.shadowTriangles).padEnd(20), `${r.garbageKB} KB`.padEnd(9), String(r.pipelines).padEnd(5), r.missing === null ? '-' : r.missing + ' m'].join(' '));
      await page.close();
    }
  } finally { await b.close(); srv.close(); }
  if (flag('json', null)) fs.writeFileSync(flag('json'), JSON.stringify(all, null, 1));
  console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s in the browser`);
});
