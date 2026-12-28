// The night town in the Mac's own Safari: opens the game through safaridriver, walks into the town the way a player on
// "auto" gets it, and keeps what the canvas holds, what the page shows and what the screen shows, with their mean colours.
// node look.mjs <auto|webgl>
import http from 'node:http';
import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
const way = process.argv[2] || 'auto', OUT = 'out', GAME = 3402, FRONT = 3500, DRIVER = 4445, t0 = Date.now();
fs.mkdirSync(OUT, { recursive: true });
const say = (...a) => { const s = [((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a].map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); fs.appendFileSync(OUT + '/log.txt', s + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Goes in front of everything else on the page: keeps what is said on the console, and can keep a frame of the canvas.
function early() {
  const log = window.__log = [], put = (k, a) => { if (log.length < 400) log.push(k + ' ' + a.map(x => x && x.stack ? x.message + ' ' + x.stack.slice(0, 300) : typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch { return String(x); } })() : String(x)).join(' ').slice(0, 700)); };
  for (const k of ['log', 'warn', 'error', 'info']) { const f = console[k]; console[k] = (...a) => { put(k, a); f.apply(console, a); }; }
  addEventListener('error', e => put('PAGE', [e.message, e.filename, e.lineno])); addEventListener('unhandledrejection', e => put('REJECT', [e.reason]));
  // (On these virtual Macs every ImageBitmap reaches WebGL black, the smallest too: .github/probe. A canvas kept in memory
  // arrives as it should, so it stands in for the bitmap and the game is seen as on a real one.)
  const plain = window.createImageBitmap.bind(window);
  if (SHIM) window.createImageBitmap = async (src, ...a) => {
    const o = typeof a[0] === 'object' && a[0] || {}, b = src instanceof Blob ? await plain(src, { ...o, imageOrientation: 'from-image' }) : src, c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true });
    if (o.imageOrientation === 'flipY') { x.translate(0, b.height); x.scale(1, -1); } if (src instanceof ImageData) x.putImageData(src, 0, 0); else x.drawImage(b, 0, 0); if (src instanceof Blob) b.close(); c.close = () => {}; return c;
  };
  const H = window.__H = { frames: 0, grab: null, lost: [] }, raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { const drawn = () => { try { return HollowGame.snapshot().performance.frames; } catch { return 0; } }, had = H.grab ? drawn() : 0; try { cb(t); } finally { H.frames++; if (H.grab && drawn() > had) { const g = H.grab; H.grab = null; try {
    // (these Macs give nothing back for a canvas or a screenshot: the pixels are asked of the graphics library itself)
    const gl = window.HollowRenderer && HollowRenderer.backend.gl; if (!gl) { g('ERR no WebGL'); } else {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readBuffer(gl.BACK); gl.getError(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); const err = gl.getError();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
      const sum = [0, 0, 0]; for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += p[i + k];
      const half = 2, W = w / half | 0, H2 = h / half | 0; let raw = ''; for (let y = H2 - 1; y >= 0; y--) for (let x = 0; x < W; x++) { const i = (y * half * w + x * half) * 4; raw += String.fromCharCode(p[i], p[i + 1], p[i + 2]); }
      g({ mean: sum.map(v => +(v / w / h).toFixed(1)), err, size: [W, H2], raw: btoa(raw) });
    } } catch (e) { g('ERR ' + e); } } } });
  if (window.GPUAdapter) { const was = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...a) { const i = this.info || {}; H.adapter = { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description, features: [...this.features].join(' ') }; const d = await was.apply(this, a); H.device = d; d.lost.then(l => { H.lost.push('device ' + l.reason + ' ' + l.message); put('LOST', [l.reason, l.message]); }); d.addEventListener('uncapturederror', e => put('GPU', [e.error && e.error.message])); return d; }; }
  addEventListener('webglcontextlost', e => { H.lost.push('context ' + (e.statusMessage || '')); put('LOST', ['webgl', e.statusMessage]); }, true);
  addEventListener('webglcontextrestored', () => put('BACK', ['webgl']), true);
}
const front = http.createServer((q, r) => {
  const up = http.request({ host: '127.0.0.1', port: GAME, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, a => {
    const h = { ...a.headers }; delete h['content-security-policy']; if (!/text\/html/.test(h['content-type'] || '')) { r.writeHead(a.statusCode, h); a.pipe(r); return; }
    const parts = []; a.on('data', d => parts.push(d)); a.on('end', () => { const s = Buffer.concat(parts).toString('utf8').replace(/<head>/i, m => m + `<script>{const SHIM=${way !== 'bitmap'};(${early})()}</script>`); delete h['content-length']; delete h.etag; r.writeHead(a.statusCode, h); r.end(s); });
  }); up.on('error', e => { r.writeHead(502); r.end(String(e)); }); q.pipe(up);
});

let session = '';
async function wd(method, path, body) {
  const res = await fetch(`http://localhost:${DRIVER}${session}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await res.json().catch(() => ({})); if (!res.ok || j.value && j.value.error) throw new Error(method + ' ' + path + ' ' + JSON.stringify(j).slice(0, 600)); return j.value;
}
const js = (code, ...args) => wd('POST', '/execute/sync', { script: code, args });
const wait = (code, ...args) => wd('POST', '/execute/async', { script: `const done=arguments[arguments.length-1];(async(...args)=>{${code}})(...[...arguments].slice(0,-1)).then(v=>done(v===undefined?null:v),e=>done('ERR '+(e.stack||e)));`, args });
const STATE = 'const s=window.HollowGame&&HollowGame.snapshot(),w=window.HollowTest&&HollowTest.city&&HollowTest.city();return {frames:__H.frames,state:s&&s.state,fps:s&&s.performance.fps,drawn:s&&s.performance.frames,hidden:document.hidden,focus:document.hasFocus(),curtain:document.getElementById("curtain")&&document.getElementById("curtain").className,loaded:w?w.loaded:null,screens:[...document.querySelectorAll(".screen")].filter(e=>!e.hidden).map(e=>e.id).join()}';
async function until(what, code, limit = 150) { const from = Date.now(); let told = from; for (;;) { const v = await js(code); if (Date.now() - told > 10000) { told = Date.now(); say('waiting for', what, await js(STATE)); await news('meanwhile'); } if (v) { say('ok', what, ((Date.now() - from) / 1000).toFixed(1) + ' s'); return v; } if (Date.now() - from > limit * 1000) throw new Error('gave up waiting for ' + what); await sleep(400); } }
const news = async tag => { const l = await js('const l=window.__log.splice(0);return l;'); const seen = new Set(l || []); if (seen.size) say('console', tag, [...seen].slice(0, 25)); return l; };

async function look(name, view) {
  if (view) await js('HollowTest.guard&&HollowTest.guard();HollowTest.silence();HollowTest.pose({x:arguments[0].x,y:0,z:arguments[0].z,yaw:arguments[0].yaw,pitch:0});', view);
  const from = await js('return __H.frames'), t = Date.now(); while (await js('return __H.frames') < from + 12 && Date.now() - t < 40000) await sleep(200);
  const url = await wait('return new Promise(r=>{__H.grab=r;setTimeout(()=>r("ERR no frame"),15000);});');
  if (url && url.raw) { const [w, h] = url.size; fs.writeFileSync(`${OUT}/${name}.ppm`, Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), Buffer.from(url.raw, 'base64')])); }
  const mean = url && url.mean ? url.mean : url, err = url && url.err;
  const n0 = await js('return HollowGame.snapshot().performance.frames'), t1 = Date.now(); await sleep(6000); const pace = +(((await js('return HollowGame.snapshot().performance.frames')) - n0) / (Date.now() - t1) * 1000).toFixed(1);
  const p = await js('return HollowGame.snapshot().performance'); say('LOOK', name, 'mean', mean, { err, pace, fps: p.fps, quality: p.quality, renderScale: p.renderScale, draws: p.drawCalls }, 'lost', await js('return __H.lost'));
  await news(name);
}

const game = spawn(process.execPath, ['scripts/qa-server.js'], { env: { ...process.env, HOLLOW_TEST_PORT: String(GAME) }, stdio: 'inherit' });
front.listen(FRONT, '127.0.0.1');
const driver = spawn('safaridriver', ['-p', String(DRIVER)], { stdio: 'inherit' });
let bad = 0;
try {
  await sleep(4000);
  const s = await fetch(`http://localhost:${DRIVER}/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ capabilities: { alwaysMatch: { browserName: 'safari' } } }) }).then(r => r.json());
  if (!s.value || !s.value.sessionId) throw new Error('no session ' + JSON.stringify(s).slice(0, 800));
  session = '/session/' + s.value.sessionId; say('Safari', s.value.capabilities);
  await wd('POST', '/timeouts', { script: 300000, pageLoad: 120000 }); await wd('POST', '/window/rect', { x: 0, y: 25, width: 1280, height: 800 }).catch(e => say(e.message));
  const base = `http://localhost:${FRONT}`;
  await wd('POST', '/url', { url: base + '/styles.css' });
  // Which ways of making one picture out of two this Safari can do (town/sky.js, both()).
  say('rAF', await wait('let n=0;const t=performance.now();await new Promise(r=>{const f=()=>{n++;if(performance.now()-t>1500)r();else requestAnimationFrame(f);};requestAnimationFrame(f);setTimeout(r,4000);});return {n,hidden:document.hidden,focus:document.hasFocus()}'));
  await js('localStorage.setItem("hollow.playerName","QA");localStorage.setItem("hollow.settings",JSON.stringify({quality:"medium",motion:false,volume:0}));');
  await wd('POST', '/url', { url: `${base}/?qa=1&bloodmoon=off&follower=0${way === 'webgl' ? '&renderer=webgl' : ''}` });
  await until('the game', 'return !!window.HollowReady&&!!(window.HollowTest&&HollowTest.advance)');
  say('page', await js('return {secure:isSecureContext,gpu:!!navigator.gpu,backend:window.HollowBackend,adapter:__H.adapter,dpr:devicePixelRatio,size:[innerWidth,innerHeight],ua:navigator.userAgent,gl:HollowRenderer.backend.gl?(g=>{const x=g.getExtension("WEBGL_debug_renderer_info");return [g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER),!!g.getExtension("WEBGL_provoking_vertex")];})(HollowRenderer.backend.gl):null}'));
  await js('document.getElementById("startDarkBtn").click()'); await until('play', 'return HollowGame.snapshot().state==="play"'); await news('start');
  // A real run: The Eclipse is there and has been drawn for a while before one leaves it for the town.
  await until('The Eclipse', 'const s=HollowGame.snapshot();return s.floor===HollowTest.route().route[0]&&!document.getElementById("curtain").classList.contains("down")', 240);
  await js('HollowTest.silence();HollowTest.weather&&(HollowTest.weather.force("calm"),HollowTest.weather.freeze(true));'); await look('0-eclipse');
  await js('HollowTest.silence();HollowTest.floor(6,7);');
  await until('the town', 'const w=HollowTest.city();return !!w&&w.loaded===true&&!document.getElementById("curtain").classList.contains("down")&&HollowGame.snapshot().state==="play"', 240);
  await js('HollowTest.silence();HollowTest.weather&&(HollowTest.weather.force("calm"),HollowTest.weather.freeze(true));const C=HollowTest.city();C.cheat&&C.cheat("calm");for(const e of (C.bodies&&C.bodies())||[]){e.state="dead";e.deadT=99;}'); await news('town');
  await look('1-arrival'); await look('2-start', { x: 0, z: 178, yaw: 0 }); await look('3-market', { x: 6, z: 38, yaw: .25 }); 
  for (const [n, i, w] of [['5-blood', 2, 'ossuary'], ['6-heart', 3, 'heart']]) {
    await js('HollowTest.silence();HollowTest.floor(HollowTest.route().route[arguments[0]],7);', i); await sleep(2500);
    await until(n, `const s=HollowGame.snapshot();return s.floor===HollowTest.route().route[${i}]&&s.state==="play"&&!document.getElementById("curtain").classList.contains("down")`, 240); await js('HollowTest.silence();'); await look(n);
  }
} catch (e) { bad = 1; say('FAILED', e.stack || e.message); try { await news('end'); fs.writeFileSync(OUT + '/end-page.png', Buffer.from(await wd('GET', '/screenshot'), 'base64')); } catch (x) { say(x.message.slice(0, 300)); } try { execFileSync('screencapture', ['-x', OUT + '/end-screen.png'], { timeout: 20000 }); } catch {} }
if (session) await wd('DELETE', '').catch(() => {});
driver.kill(); game.kill(); front.close(); process.exit(bad);
