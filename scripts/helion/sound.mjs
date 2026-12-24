// Listening to Helion by numbers, for whoever has no ears: pictures and measures of its voices, and of the whole mix as the
// game's own code plays it, rendered faster than life.
//
//   node scripts/helion/sound.mjs voices <outdir> [name ...] [--lite]    each voice by itself: loudness, peak, seams, bands
//   node scripts/helion/sound.mjs scene <outdir> <scene ...> [--lite]    the mix: a scene of SCENES (below), or land:<name>, or
//                                                                        abyss:<land>, The Hollow Heart's for comparison
//        --chrome   in a headless Chrome instead of in node (sound-ear.mjs): the real thing, with the voices made in its worker
// Writes a WAV and a spectrogram (ffmpeg) for each. Loudness as ITU-R BS.1770 has it: I over all of it, M the loudest 0.4 s.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { Ear, fft } from './sound-ear.mjs';
const REPO = path.resolve(new URL('../..', import.meta.url).pathname), require = createRequire(path.join(REPO, 'package.json'));
const args = process.argv.slice(2), lite = args.includes('--lite'), short = +process.env.SHORT || 0, [mode, out, ...names] = args.filter(a => !a.startsWith('--'));

/* ---------------------------------------------------------------- measuring */
// The two filters of BS.1770, worked out for any rate.
function weigh(x, rate) {
  const run = (b0, b1, b2, a0, a1, a2, x) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  let A = Math.pow(10, 3.999843853973347 / 40), w = 2 * Math.PI * 1681.974450955533 / rate, c = Math.cos(w), al = Math.sin(w) / (2 * .7071752369554196), q = 2 * Math.sqrt(A) * al;
  const y = run(A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q, x);
  w = 2 * Math.PI * 38.13547087602444 / rate; c = Math.cos(w); al = Math.sin(w) / (2 * .5003270373238773); return run(1, -2, 1, 1 + al, -2 * c, 1 - al, y);
}
export function loudness(ch, rate) {
  const w = ch.map(c => weigh(c, rate)), size = Math.round(.4 * rate), hop = Math.round(.1 * rate), blocks = []; let peak = 0, dc = 0;
  for (const c of ch) { let s = 0; for (const v of c) { peak = Math.max(peak, Math.abs(v)); s += v; } dc = Math.max(dc, Math.abs(s / c.length)); }
  for (let i = 0; i === 0 || i + size <= w[0].length; i += hop) { let s = 0; for (const c of w) for (let j = i; j < Math.min(c.length, i + size); j++) s += c[j] * c[j]; blocks.push(s / size); }
  const db = p => -.691 + 10 * Math.log10(p + 1e-12), mean = l => l.reduce((a, b) => a + b, 0) / (l.length || 1); let gate = blocks.filter(p => db(p) > -70); gate = gate.filter(p => db(p) > db(mean(gate)) - 10);
  return { I: db(mean(gate)), M: Math.max(...blocks.map(db)), peak, dc, blocks: blocks.map(db) };
}
// How loud it is in each octave, in dB.
const OCTAVES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000];
function bands(x, rate) {
  const n = 4096, sum = new Float64Array(OCTAVES.length + 1), re = new Float64Array(n), im = new Float64Array(n);
  for (let at = 0; at + n <= Math.max(x.length, n); at += n) {
    for (let i = 0; i < n; i++) { re[i] = (x[at + i] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / n)); im[i] = 0; } fft(re, im);
    for (let i = 1; i < n / 2; i++) { const k = Math.round(Math.log2(i * rate / n / 31.25)); if (k >= 0 && k < OCTAVES.length) sum[k] += re[i] ** 2 + im[i] ** 2; }
  }
  const all = sum.reduce((a, b) => a + b, 1e-20); return OCTAVES.map((_, i) => Math.round(10 * Math.log10(sum[i] / all + 1e-9)));
}
// A click is a step far greater than the steps around it. Here at the seam of a loop; elsewhere at its ends.
function seam(x) { let near = 0; const n = x.length; for (let i = 1; i < 400; i++) near = Math.max(near, Math.abs(x[i] - x[i - 1]), Math.abs(x[n - i] - x[n - i - 1])); return Math.abs(x[0] - x[n - 1]) / (near + 1e-9); }
function wav(file, ch, rate) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * ch.length * 4); b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(ch.length, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * ch.length * 4, 28); b.writeUInt16LE(ch.length * 4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * ch.length * 4, 40);
  for (let i = 0, o = 44; i < n; i++) for (const c of ch) { b.writeFloatLE(c[i], o); o += 4; } fs.writeFileSync(file, b);
}
const picture = (from, to, more = '') => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-lavfi', `showspectrumpic=s=900x380:legend=0:scale=log:fscale=log:gain=3:drange=90${more}`, '-frames:v', '1', to]);
const f1 = v => v.toFixed(1).padStart(6);

/* ---------------------------------------------------------------- one voice at a time */
function voices() {
  require(path.join(REPO, 'public/helion/map.js')); require(path.join(REPO, 'public/helion/sound.js')); const S = require(path.join(REPO, 'public/helion/map.js')).sound, pictures = [];
  console.log('voice        s    I      M      peak   dc      seam  ends          31  62 125 250 500  1k  2k  4k  8k');
  for (const name of names.length ? names : Object.keys(S.VOICES)) S.bake(name, 11, lite, (n, i, rate, ch) => {
    const l = loudness(ch, rate), x = ch[0], file = path.join(out, `${n}-${i}.wav`); wav(file, ch, rate); picture(file, file.replace('.wav', '.png')); pictures.push(file.replace('.wav', '.png'));
    console.log(`${(n + ' ' + i).padEnd(11)}${(x.length / rate).toFixed(1).padStart(4)} ${f1(l.I)} ${f1(l.M)} ${l.peak.toFixed(2).padStart(6)} ${l.dc.toExponential(0).padStart(6)} ${seam(x).toFixed(2).padStart(6)}  ${x[0].toFixed(3)} ${x[x.length - 1].toFixed(3)} ${bands(x, rate).map(v => String(v).padStart(4)).join('')}`);
  });
  if (pictures.length > 1) sheet(pictures, path.join(out, 'voices.png'));
}
function sheet(files, to) {
  const cols = 4; execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex', files.map((f, i) => `[${i}]scale=450:190,drawtext=text='${path.basename(f, '.png')}':fontcolor=white:fontsize=18:x=6:y=4[a${i}]`).join(';') + ';' + files.map((_, i) => `[a${i}]`).join('') + (files.length > 1 ? `xstack=inputs=${files.length}:fill=black:layout=${files.map((_, i) => `${i % cols * 450}_${(i / cols | 0) * 190}`).join('|')}` : 'null'), '-frames:v', '1', to]);
}

/* ---------------------------------------------------------------- the whole mix */
// A scene: { seconds, start: [x, z, yaw], state, at(t, state, ear, on, dt) }, where at() may walk, tell the story and call on().
// (Also handed to the page as text: nothing outside is used here.)
function SCENES(H, A) {
  const M = H.MIRRORS, quiet = () => ({ k: 0, stage: 0, dawn: 0, mirrors: [0, 0, 0], burn: 0, up: {}, gate: 0, bell: 1e9 });
  const clamp = v => Math.max(0, Math.min(1, v));
  // A place well inside a land, far from the wave.
  function inside(W, land, wide, ok) { let best = [0, 0], top = 0; for (let i = 0; i < 9000 && top < .98; i++) { const x = (i * 733.7 % (2 * wide)) - wide, z = (i * 397.3 % (2 * wide)) - (W === H ? -200 : wide), m = {}; if (!ok(x, z)) continue; W.landAt(x, z, m); if ((m[land] || 0) > top) { top = m[land]; best = [x, z]; } } return best; }
  const S = {
    start: { seconds: 40, start: [0, 418, 0] },
    foot: { seconds: 40, start: [120, -400, 0], state: { stage: 1, k: .4 } },
    lane: { seconds: 20, start: [-190, 330, .4], at(t, s, e, on, dt) { if (t < 12) { e.z -= dt * 1.9; const n = Math.floor(t / .48); if (n !== this.n) { this.n = n; on('step', e.x, 0, e.z, .6); } } } },
    mirror: { seconds: 34, start: [M[0].crank.x + 1.2, M[0].crank.z + 1, .8], at(t, s, e, on) { s.mirrors[0] = clamp((t - 3) / 9); if (t >= 12 && !this.done) { this.done = 1; on('catch', M[0].x, 24, M[0].z); } if (t > 18) { e.x = M[0].x + (t - 18) * 7; e.z = M[0].z - (t - 18) * 5; } } },
    three: { seconds: 40, start: [0, 30, 0], state: { stage: 2, k: .7, mirrors: [1, 0, 0] }, at(t, s, e, on) { for (const [i, w] of [[1, 8], [2, 20]]) if (t >= w && !s.mirrors[i]) { s.mirrors[i] = 1; on('catch', M[i].x, 24, M[i].z); } } },
    unwind: { seconds: 16, start: [M[2].crank.x + 1.2, M[2].crank.z + 1, .8], at(t, s) { s.mirrors[2] = t < 5 ? clamp((t - 1) / 9) : Math.max(0, .444 - (t - 5) / 34); } },
    bell: { seconds: 28, start: [-232, 190, 0], at(t, s) { s.bell = t < 2 ? 1e9 : t - 2; } },
    bellfar: { seconds: 28, start: [560, 700, 0], at(t, s) { s.bell = t < 2 ? 1e9 : t - 2; } },
    hiccup: { seconds: 14, start: [-190, 190, 0], at(t, s, e, on) { s.bell = t < 2 ? 1e9 : t - 2; if (t >= 5 && !this.a) { this.a = 1; on('hiccup', 0, 0, 0); } } },
    slab: { seconds: 14, start: [0, 200, 0], at(t, s, e, on) { if (t >= 2 && !this.a) { this.a = 1; on('slab', 4, 0, 192, 3.5); } if (t >= 8 && !this.b) { this.b = 1; on('slab', -30, 0, 180, { seconds: 3, up: false }); } } },
    shades: { seconds: 20, start: [-232, 300, 0], state: { stage: 1, k: .5 }, at(t, s, e, on) { const l = [['shade-rise', 2, 6, -8], ['shade-hiss', 5, -4, 3], ['shade-hiss', 8, 9, 1], ['mourner', 10, 3, -6], ['tear', 12, -2, -2], ['tear', 13, 1, -2], ['mourner', 15, -5, 3], ['shade-rise', 16, -12, -12]], i = this.i || 0; if (l[i] && t >= l[i][1]) { this.i = i + 1; on(l[i][0], e.x + l[i][2], 1, e.z + l[i][3]); } } },
    totality: { seconds: 80, start: [0, 60, 0], state: { stage: 2, k: .95, mirrors: [1, 1, 0] }, at(t, s) { if (t > 8) { s.stage = 3; s.k = 1; } } },
    boss: { seconds: 26, start: [0, 40, 0], state: { stage: 3, k: 1, mirrors: [1, 1, 1] }, at(t, s, e, on) { const l = [['boss-come', 2, 4.5], ['boss-roar', 9], ['boss-roar', 14], ['boss-down', 19]], i = this.i || 0; if (l[i] && t >= l[i][1]) { this.i = i + 1; on(l[i][0], 0, 3, 12, l[i][2]); } } },
    dawn: { seconds: 110, start: [0, 14, 0], state: { stage: 2, k: .9, mirrors: [1, 1, 1] }, at(t, s, e, on) {
      s.burn = clamp((t - 4) / 20); const l = [['burn', 4], ['freed', 24], ['sea-fall', 32], ['gate', 40]], i = this.i || 0; if (l[i] && t >= l[i][1]) { this.i = i + 1; on(l[i][0], 0, l[i][0] === 'burn' ? 22 : 8, l[i][0] === 'gate' ? -440 : 0); }
      if (t > 24) { s.stage = 4; s.dawn = clamp((t - 24) / 40); } s.gate = clamp((t - 44) / 10); if (t > 36) e.z = 14 - Math.min(400, (t - 36) * 9); } }
  };
  // -> { sound, step(t), seconds }: the level's own code on this audio context, and one frame of it.
  return function prepare(name, ac, lite) {
    const a = { ac, out: ac.destination }, dt = 1 / 60;
    if (name.startsWith('abyss:')) { const land = name.slice(6), [x, z] = inside(A, land, 2500, () => true), sound = A.sound(() => a, { lite }); return { sound, seconds: 40, step: () => sound.update({ x, z, yaw: 0, land, rate: 44, stage: 'towers' }) }; }
    const land = name.startsWith('land:') && name.slice(5), scene = Object.assign({}, land ? { seconds: 40, start: [...inside(H, land, 4000, (x, z) => H.sea(x, z) > 900), .3] } : S[name]); if (!scene.seconds) throw new Error('no scene ' + name);
    const sound = H.sound({ audio: () => a, quality: () => lite ? 'low' : 'high', creepy: () => true }), s = Object.assign(quiet(), scene.state && JSON.parse(JSON.stringify(scene.state))), e = { x: scene.start[0], y: 1.68, z: scene.start[1], yaw: scene.start[2] }, L = ac.listener;
    return { sound, seconds: scene.seconds, step(t) { if (scene.at) scene.at(t, s, e, sound.on, dt); L.positionX.value = e.x; L.positionY.value = e.y; L.positionZ.value = e.z; L.forwardX.value = -Math.sin(e.yaw); L.forwardZ.value = -Math.cos(e.yaw); L.forwardY.value = 0; sound.update(dt, s, e); } };
  };
}
// Runs one and says what it cost and what was heard. (In the page as well.)
function watch(it) {
  const w = { worst: 0, sum: 0, n: 0, most: 0, nodes: 0, heard: new Set(), step(t) { const b = performance.now(); it.step(t); const d = performance.now() - b; if (w.n > 20) w.worst = Math.max(w.worst, d); w.sum += d; w.n++; const q = it.sound.snapshot(), names = [...q.beds, ...(Array.isArray(q.voices) ? q.voices : [])]; w.most = Math.max(w.most, q.beds.length + (q.voices.length ?? q.voices)); w.nodes = Math.max(w.nodes, q.nodes); for (const n of names) w.heard.add(n); } }; return w;
}
// In the page.
function page() {
  window.RENDER = async (name, lite, short) => {
    const p = SCENES(HollowHelion, window.HollowAbyss), rate = 48000, seconds = short || p(name, new OfflineAudioContext(2, 1, rate), lite).seconds, ac = new OfflineAudioContext(2, rate * seconds, rate), it = p(name, ac, lite), w = watch(it), t0 = performance.now();
    // (an offline context that must fetch its model of a head in the middle of a render stands still for ever: it has one before)
    const o = ac.createOscillator(), head = ac.createPanner(), none = ac.createGain(); head.panningModel = 'HRTF'; none.gain.value = 0; o.connect(head); head.connect(none); none.connect(ac.destination); o.start();
    await it.sound.load(); const loaded = performance.now() - t0; let broke = null; console.log(name, 'voices ready in', loaded | 0, 'ms');
    for (let i = 0, t = 0; t < seconds - .02; t = ++i / 60) ac.suspend(t).then(() => { try { if (!broke) w.step(t); } catch (e) { broke = e; } ac.resume(); });
    const t1 = performance.now(), buf = await ac.startRendering(), took = performance.now() - t1; it.sound.free(); if (broke) throw broke;
    for (let c = 0; c < 2; c++) await fetch(`/save/${c}`, { method: 'POST', body: buf.getChannelData(c) });
    return { seconds, loaded, took, ...w, heard: [...w.heard].join(' ') };
  };
}
function report(name, ch, r) {
  const l = loudness(ch, 48000), file = path.join(out, name.replace(':', '-') + (lite ? '-lite' : '') + '.wav'); wav(file, ch, 48000); picture(file, file.replace('.wav', '.png'));
  console.log(`${name}: I ${l.I.toFixed(1)} M ${l.M.toFixed(1)} peak ${l.peak.toFixed(2)} dc ${l.dc.toExponential(0)} | voices ${r.most}, nodes ${r.nodes}, frame ${(r.sum / r.n).toFixed(3)} ms (worst ${r.worst.toFixed(2)}), ready in ${r.loaded | 0} ms, ${(r.seconds * 1000 / r.took).toFixed(1)} x life\n  octaves ${bands(ch[0], 48000).join(' ')}\n  each second ${Array.from({ length: Math.floor(l.blocks.length / 10) }, (_, i) => Math.round(Math.max(...l.blocks.slice(i * 10, i * 10 + 10)))).join(' ')}\n  heard ${r.heard}`);
}
async function here() {
  const at = f => path.join(REPO, 'public', f), H = require(at('helion/map.js')); require(at('helion/all.js')); let A = null; if (names.some(n => n.startsWith('abyss:'))) A = require(at('abyss/all.js')); const p = SCENES(H, A);
  for (const name of names) { const ac = new Ear(48000), it = p(name, ac, lite), t0 = performance.now(); await it.sound.load(); const loaded = performance.now() - t0, w = watch(it), t1 = performance.now(), ch = ac.render(short || it.seconds, w.step), took = performance.now() - t1; report(name, ch, { seconds: short || it.seconds, loaded, took, ...w, heard: [...w.heard].join(' ') }); }
}
async function chrome() {
  const list = [], add = dir => { const all = fs.readFileSync(path.join(REPO, 'public', dir, 'all.js'), 'utf8'); for (const [, l] of all.matchAll(/^\/\/= (.+)$/gm)) for (const f of l.trim().split(/\s+/)) if (/^(map|sound)\.js$/.test(f) || dir === 'abyss' && !/^(vault|floor|air|glint|stage)\.js$/.test(f)) list.push(`${dir}/${f}`); };
  list.push('plain/world.js'); add('helion'); if (names.some(n => n.startsWith('abyss:'))) add('abyss');
  let kept = []; const server = http.createServer((rq, rs) => {
    rs.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); rs.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    if (rq.url === '/') { rs.setHeader('content-type', 'text/html'); return rs.end(`<!doctype html><title>sound</title>${list.map(f => `<script src="/${f}"></script>`).join('')}<script>${SCENES};${watch};(${page})()</script>`); }
    if (rq.url.startsWith('/save/')) { const b = []; rq.on('data', d => b.push(d)); rq.on('end', () => { const d = Buffer.concat(b); kept[+rq.url.slice(6)] = new Float32Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.length)); rs.end(); }); return; }
    fs.readFile(path.join(REPO, 'public', path.normalize(rq.url.split('?')[0])), (e, d) => { if (e) { rs.statusCode = 404; return rs.end(); } rs.setHeader('content-type', 'text/javascript'); rs.end(d); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const { chromium } = require('@playwright/test'), exe = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(f => f && fs.existsSync(f)), browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    const tab = await browser.newPage(); tab.on('pageerror', e => console.log('PAGE ERROR', e.message)); tab.on('console', m => console.log('  page:', m.text())); await tab.goto(`http://127.0.0.1:${server.address().port}/`);
    for (const name of names) { kept = []; const r = await tab.evaluate(([n, l, s]) => RENDER(n, l, s), [name, lite, short]); report(name, kept, r); }
  } finally { await browser.close(); server.close(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  if (!out || !['voices', 'scene'].includes(mode)) { console.error('voices <outdir> [name ...] | scene <outdir> <scene ...>'); process.exit(2); }
  fs.mkdirSync(out, { recursive: true }); if (mode === 'voices') voices(); else if (args.includes('--chrome')) await chrome(); else await here();
}
