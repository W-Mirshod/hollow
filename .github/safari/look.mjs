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
  const H = window.__H = { frames: 0, grab: null, lost: [] }, raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { try { cb(t); } finally { H.frames++; if (H.grab) { const g = H.grab; H.grab = null; try { g(document.getElementById('game').toDataURL('image/png')); } catch (e) { g('ERR ' + e); } } } });
  if (window.GPUAdapter) { const was = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...a) { const i = this.info || {}; H.adapter = { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description, features: [...this.features].join(' ') }; const d = await was.apply(this, a); H.device = d; d.lost.then(l => { H.lost.push('device ' + l.reason + ' ' + l.message); put('LOST', [l.reason, l.message]); }); d.addEventListener('uncapturederror', e => put('GPU', [e.error && e.error.message])); return d; }; }
  addEventListener('webglcontextlost', e => { H.lost.push('context ' + (e.statusMessage || '')); put('LOST', ['webgl', e.statusMessage]); }, true);
  addEventListener('webglcontextrestored', () => put('BACK', ['webgl']), true);
}
const front = http.createServer((q, r) => {
  const up = http.request({ host: '127.0.0.1', port: GAME, path: q.url, method: q.method, headers: { ...q.headers, 'accept-encoding': 'identity' } }, a => {
    const h = { ...a.headers }; delete h['content-security-policy']; if (!/text\/html/.test(h['content-type'] || '')) { r.writeHead(a.statusCode, h); a.pipe(r); return; }
    const parts = []; a.on('data', d => parts.push(d)); a.on('end', () => { const s = Buffer.concat(parts).toString('utf8').replace(/<head>/i, m => m + `<script>(${early})()</script>`); delete h['content-length']; delete h.etag; r.writeHead(a.statusCode, h); r.end(s); });
  }); up.on('error', e => { r.writeHead(502); r.end(String(e)); }); q.pipe(up);
});

let session = '';
async function wd(method, path, body) {
  const res = await fetch(`http://localhost:${DRIVER}${session}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await res.json().catch(() => ({})); if (!res.ok || j.value && j.value.error) throw new Error(method + ' ' + path + ' ' + JSON.stringify(j).slice(0, 600)); return j.value;
}
const js = (code, ...args) => wd('POST', '/execute/sync', { script: code, args });
const wait = (code, ...args) => wd('POST', '/execute/async', { script: `const done=arguments[arguments.length-1];(async(...args)=>{${code}})(...[...arguments].slice(0,-1)).then(v=>done(v===undefined?null:v),e=>done('ERR '+(e.stack||e)));`, args });
async function until(what, code, limit = 240) { const from = Date.now(); for (;;) { const v = await js(code); if (v) { say('ok', what, ((Date.now() - from) / 1000).toFixed(1) + ' s'); return v; } if (Date.now() - from > limit * 1000) throw new Error('gave up waiting for ' + what); await sleep(400); } }
const news = async tag => { const l = await js('const l=window.__log.splice(0);return l;'); const seen = new Set(l || []); if (seen.size) say('console', tag, [...seen].slice(0, 25)); return l; };

async function look(name, view) {
  if (view) await js('HollowTest.guard&&HollowTest.guard();HollowTest.silence();HollowTest.pose({x:arguments[0].x,y:0,z:arguments[0].z,yaw:arguments[0].yaw,pitch:0});', view);
  const from = await js('return __H.frames'), t = Date.now(); while (await js('return __H.frames') < from + 12 && Date.now() - t < 40000) await sleep(200);
  const url = await wait('return new Promise(r=>{__H.grab=r;setTimeout(()=>r("ERR no frame"),15000);});');
  if (typeof url === 'string' && url.startsWith('data:')) fs.writeFileSync(`${OUT}/${name}-canvas.png`, Buffer.from(url.split(',')[1], 'base64')); else say('no canvas', String(url).slice(0, 200));
  try { fs.writeFileSync(`${OUT}/${name}-page.png`, Buffer.from(await wd('GET', '/screenshot'), 'base64')); } catch (e) { say('no page picture', e.message.slice(0, 200)); }
  try { execFileSync('screencapture', ['-x', `${OUT}/${name}-screen.png`], { timeout: 20000 }); } catch (e) { say('no screen picture', e.message.slice(0, 200)); }
  // (measured on the page itself: the canvas's picture, made small, its mean red, green and blue)
  const mean = typeof url === 'string' && url.startsWith('data:') ? await wait('const i=new Image();i.src=args[0];await i.decode();const c=document.createElement("canvas");c.width=64;c.height=36;const x=c.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(i,0,0,64,36);const d=x.getImageData(0,0,64,36).data,s=[0,0,0];for(let k=0;k<d.length;k+=4)for(let j=0;j<3;j++)s[j]+=d[k+j];return s.map(v=>+(v/2304).toFixed(1));', url) : null;
  const p = await js('return HollowGame.snapshot().performance'); say('LOOK', name, 'mean', mean, { fps: p.fps, quality: p.quality, renderScale: p.renderScale, draws: p.drawCalls }, 'lost', await js('return __H.lost'));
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
  await js('localStorage.setItem("hollow.playerName","QA");localStorage.setItem("hollow.settings",JSON.stringify({motion:false,volume:0}));');
  await wd('POST', '/url', { url: `${base}/?qa=1&bloodmoon=off&follower=0${way === 'webgl' ? '&renderer=webgl' : ''}` });
  await until('the game', 'return !!window.HollowReady&&!!(window.HollowTest&&HollowTest.advance)');
  say('page', await js('return {secure:isSecureContext,gpu:!!navigator.gpu,backend:window.HollowBackend,adapter:__H.adapter,dpr:devicePixelRatio,size:[innerWidth,innerHeight],ua:navigator.userAgent,gl:HollowRenderer.backend.gl?(g=>{const x=g.getExtension("WEBGL_debug_renderer_info");return [g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER),!!g.getExtension("WEBGL_provoking_vertex")];})(HollowRenderer.backend.gl):null}'));
  await js('document.getElementById("startDarkBtn").click()'); await until('play', 'return HollowGame.snapshot().state==="play"'); await news('start');
  await js('HollowTest.silence();HollowTest.floor(6,7);');
  await until('the town', 'const w=HollowTest.city();return !!(w&&w.snapshot&&w.snapshot().loaded)&&!document.getElementById("curtain").classList.contains("down")&&HollowGame.snapshot().state==="play"', 600);
  await js('HollowTest.silence();HollowTest.weather&&(HollowTest.weather.force("calm"),HollowTest.weather.freeze(true));const C=HollowTest.city();C.cheat&&C.cheat("calm");for(const e of (C.bodies&&C.bodies())||[]){e.state="dead";e.deadT=99;}'); await news('town');
  await look('1-arrival'); await look('2-start', { x: 0, z: 178, yaw: 0 }); await look('3-market', { x: 6, z: 38, yaw: .25 }); await look('4-corner', { x: 126, z: 4, yaw: .9 });
  if (await js('return !!document.getElementById("game")')) {
    say('taking the graphics away');
    await wait('const r=HollowRenderer,gl=r.backend.gl;if(gl){const x=gl.getExtension("WEBGL_lose_context");x.loseContext();await new Promise(f=>setTimeout(f,400));x.restoreContext();}else __H.device.destroy();for(let i=0;i<120&&HollowRenderer===r;i++)await new Promise(f=>setTimeout(f,250));await new Promise(f=>setTimeout(f,3000));');
    say('after', await js('return [HollowBackend,HollowGame.snapshot().state]')); await until('the curtain', 'return !document.getElementById("curtain").classList.contains("down")', 240);
    await js('const b=document.getElementById("resumeBtn");b&&b.click();'); await sleep(1500); await look('5-start-again', { x: 0, z: 178, yaw: 0 }); await look('6-market-again', { x: 6, z: 38, yaw: .25 });
  }
} catch (e) { bad = 1; say('FAILED', e.stack || e.message); try { await news('end'); fs.writeFileSync(OUT + '/end-page.png', Buffer.from(await wd('GET', '/screenshot'), 'base64')); } catch (x) { say(x.message.slice(0, 300)); } try { execFileSync('screencapture', ['-x', OUT + '/end-screen.png'], { timeout: 20000 }); } catch {} }
if (session) await wd('DELETE', '').catch(() => {});
driver.kill(); game.kill(); front.close(); process.exit(bad);
