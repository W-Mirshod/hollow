/* The scene behind the menus: The Eclipse at its darkest, the Congregation in front of the black sun and the dead
 * walking up. It is taken from the level itself (scripts/menu/): a plate of the world, and the figures cut out over it
 * twice, far and near. A small shader puts the depth back: the ground slides more than the sky as the pointer moves, the
 * corona burns, fog drifts between the layers, the bodies sway. When the light falters, they have come closer.
 * It costs one rectangle a frame, none while the menus are closed, and it is on screen before the engine arrives.
 * Without a graphics card, with reduced motion or with "Disturbing effects" off, it is a still picture. */
(() => {
  'use strict';
  const root = document.getElementById('menuScene');
  if (!root) return;
  // box: where the cut-out sits on the plate (left, top, right, bottom); sun, horizon: on the plate. Written by scripts/menu/grade.py.
  const VIEWS = {
    wide: { id: 'L', w: 1920, h: 1080, sun: [0.68, 0.403], horizon: 0.70, focus: [0.62, 0.5], far: [0.4349, 0.37315, 0.96042, 1], near: [0.38958, 0.29352, 1, 1] },
    tall: { id: 'V', w: 1080, h: 2160, sun: [0.58, 0.34], horizon: 0.54, focus: [0.56, 0.3], far: [0.1287, 0.32917, 0.97685, 0.76852], near: [0, 0.27083, 1, 0.89306] }
  };
  const stamp = url => window.HollowStamp ? window.HollowStamp(url) : url;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const forced = /[?&]menufx=1\b/.test(location.search);
  const OVERSCAN = 1.05;
  const images = new Map();
  let canvas = null, gl = null, program = null, at = null, textures = null, view = null, loadedView = null;
  let raf = 0, last = 0, clock = 0, scale = 1, slow = 0, frames = 0, running = false, broken = false, closing = 0;
  let near = 0, light = 1, falter = null, nextFalter = 0;
  const aim = { x: 0, y: 0, toX: 0, toY: 0, touched: -1e9 };

  function effects() {
    try { return JSON.parse(localStorage.getItem('hollow.settings') || '{}').effects !== false; } catch (e) { return true; }
  }
  const lively = () => !still.matches && effects() && !broken;
  const open = () => !!document.querySelector('.screen.entry:not([hidden])');

  function image(name) {
    if (!images.has(name)) images.set(name, new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(img));
      img.onerror = () => { images.delete(name); reject(new Error(name)); };
      img.src = stamp('textures/menu/' + name + '.webp');
    }));
    return images.get(name);
  }

  // The part of the plate on screen: it covers the screen and keeps the focus (the sun and what stands under it) in it.
  function crop(v, width, height, over) {
    const ratio = (width / height) / (v.w / v.h);
    const w = Math.min(1, ratio) / over, h = Math.min(1, 1 / ratio) / over;
    const fit = (focus, size) => Math.min(1 - size, Math.max(0, focus - size * focus));
    return [fit(v.focus[0], w), fit(v.focus[1], h), w, h];
  }

  /* ------------------------------------------------------------ the still picture */
  async function drawStill() {
    const v = view;
    let plate, figures;
    try { [plate, figures] = await Promise.all([image(v.id + '-plate'), image(v.id + '-far')]); } catch (e) { return; }
    if (v !== view || gl) return;
    const c = fresh(), ratio = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(innerWidth * ratio); c.height = Math.round(innerHeight * ratio);
    const g = c.getContext('2d');
    if (!g) return;
    const [x, y, w, h] = crop(v, innerWidth, innerHeight, 1), sx = c.width / (w * v.w), sy = c.height / (h * v.h);
    g.setTransform(sx, 0, 0, sy, -x * v.w * sx, -y * v.h * sy);
    g.drawImage(plate, 0, 0, v.w, v.h);
    g.drawImage(figures, v.far[0] * v.w, v.far[1] * v.h, (v.far[2] - v.far[0]) * v.w, (v.far[3] - v.far[1]) * v.h);
    root.classList.add('ready');
  }
  function fresh() {
    if (canvas) canvas.remove();
    canvas = document.createElement('canvas');
    root.appendChild(canvas);
    return canvas;
  }

  /* ------------------------------------------------------------ the living one */
  const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FRAGMENT = `
precision highp float;
varying vec2 v;
uniform sampler2D plate, figures, haze;
uniform vec4 crop, box;
uniform vec2 aim, sun, size;
uniform float t, horizon, light, aspect, near;
float smoke(vec2 p){ return texture2D(haze, p).r; }
void main(){
  vec2 q = crop.xy + v * crop.zw;
  float ground = max(0., (q.y - horizon) / (1. - horizon));
  // Depth: the sky hardly moves, the ground under the camera moves most.
  vec2 uv = q + aim * (.0035 + .03 * pow(ground, 1.2)) * vec2(1., .45);
  vec3 c = texture2D(plate, uv).rgb;
  // Fire: only what burns wavers.
  float fire = smoothstep(.55, .78, c.r - c.b) * smoothstep(.72, .92, c.r);
  float lick = smoke(vec2(uv.x * 5., uv.y * 3.4 + t * .34)) - .5;
  vec3 hot = texture2D(plate, uv + vec2(lick * .012, lick * .02)).rgb;
  c = mix(c, hot * (1.02 + .3 * lick), fire);
  // The corona: rays that burn longer and shorter round the disc.
  vec2 d = (uv - sun) * vec2(aspect, 1.);
  float r = length(d), a = atan(d.y, d.x);
  float rays = sin(a * 5. + t * .23) * sin(a * 9. - t * .31) + .6 * sin(a * 17. + t * .47) * sin(a * 3. - t * .19);
  float halo = smoothstep(.085, .13, r) * exp(-r * 3.6);
  c *= 1. + halo * (.34 * rays + .1 * sin(t * .8));
  // Fog behind the figures, low over the ground, lit by the sun.
  float sway = smoke(vec2(uv.x * 1.3 - t * .008, uv.y * 2.6)) * .6 + smoke(vec2(uv.x * 2.9 + t * .013, uv.y * 5. - t * .003)) * .4;
  float low = exp(-pow((q.y - horizon - .03) * 9., 2.));
  vec3 fog = mix(vec3(.075, .1, .095), vec3(.62, .43, .2), exp(-abs(d.x) * 2.6) * .8);
  c = mix(c, fog, low * smoothstep(.34, .8, sway) * .55);
  // The figures: cut-outs that breathe and sway from the feet up.
  float foot = horizon + .1 + .06 * near, tall = clamp((foot - q.y) * 3., 0., 1.);
  vec2 f = q + aim * (.011 + .005 * near) * vec2(1., .3);
  f.x += tall * .0042 * sin(t * .72 + q.x * 13.);
  f.y += tall * .0030 * sin(t * 1.15 + q.x * 7.);
  vec2 g = (f - box.xy) / (box.zw - box.xy);
  if (g.x > 0. && g.y > 0. && g.x < 1. && g.y < 1.) {
    vec4 body = texture2D(figures, g);
    c = c * (1. - body.a) + body.rgb;
  }
  // Fog in front of them.
  float front = smoke(vec2(uv.x * .9 + t * .017, uv.y * 1.9 + .4)) * .55 + smoke(vec2(uv.x * 2.3 + t * .026, uv.y * 3.7)) * .45;
  c = mix(c, fog * .85, exp(-pow((q.y - horizon - .115) * 8., 2.)) * smoothstep(.42, .86, front) * .5);
  // Embers on the wind.
  for (int i = 0; i < 2; i++) {
    float k = float(i), s = 9. + k * 7.;
    vec2 e = vec2(q.x * aspect * s - t * (.32 + .2 * k) + aim.x * .4 * (k + 1.), q.y * s + t * (.55 + .25 * k));
    vec2 cell = floor(e), in_ = fract(e) - .5;
    float h = fract(sin(dot(cell, vec2(127.1, 311.7)) + k * 17.) * 43758.5);
    in_ += .3 * vec2(sin(t * 1.3 + h * 40.), cos(t * 1.1 + h * 70.));
    c += vec3(1., .45, .12) * step(.9, h) * smoothstep(.055, .0, length(in_)) * (.5 + .5 * sin(t * 5. + h * 90.)) * smoothstep(.15, .6, q.y);
  }
  // The light falters: the corona goes first, the fires last.
  c *= mix(1., light, .94 - .6 * fire);
  c += (fract(sin(dot(v * size, vec2(12.99, 78.23)) + t) * 43758.5) - .5) * .022;
  gl_FragColor = vec4(c, 1.);
}`;

  // Soft tiling noise for the fog, made here: 128 px, four octaves.
  function hazePixels(n) {
    const out = new Uint8Array(n * n), sum = new Float32Array(n * n);
    let seed = 7;
    const random = () => ((seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    for (let cells = 4, weight = 0.5; cells <= 32; cells *= 2, weight *= 0.55) {
      const grid = Float32Array.from({ length: cells * cells }, random), step = cells / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const gx = x * step, gy = y * step, x0 = gx | 0, y0 = gy | 0, x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        const u = (gx - x0) ** 2 * (3 - 2 * (gx - x0)), w = (gy - y0) ** 2 * (3 - 2 * (gy - y0));
        sum[y * n + x] += weight * ((grid[y0 * cells + x0] * (1 - u) + grid[y0 * cells + x1] * u) * (1 - w) + (grid[y1 * cells + x0] * (1 - u) + grid[y1 * cells + x1] * u) * w);
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const value of sum) { lo = Math.min(lo, value); hi = Math.max(hi, value); }
    for (let i = 0; i < sum.length; i++) out[i] = 255 * (sum[i] - lo) / (hi - lo);
    return out;
  }

  function begin() {
    const c = fresh();
    gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !forced });
    if (!gl) { broken = true; return false; }
    const part = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); };
    program = gl.createProgram();
    part(gl.VERTEX_SHADER, VERTEX); part(gl.FRAGMENT_SHADER, FRAGMENT);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('[The Hollow] menu scene:', gl.getProgramInfoLog(program)); end(); broken = true; return false; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    at = {};
    for (const name of ['plate', 'figures', 'haze', 'crop', 'box', 'aim', 'sun', 'size', 't', 'horizon', 'light', 'aspect', 'near']) at[name] = gl.getUniformLocation(program, name);
    gl.uniform1i(at.plate, 0); gl.uniform1i(at.figures, 1); gl.uniform1i(at.haze, 2);
    textures = {};
    gl.activeTexture(gl.TEXTURE2);
    texture(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 128, 128, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, hazePixels(128));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    c.addEventListener('webglcontextlost', event => { event.preventDefault(); if (canvas === c) { gl = null; broken = true; stop(); refresh(); } });
    return true;
  }
  function texture() {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    return made;
  }
  function upload(name, img) {
    gl.activeTexture(name === 'plate' ? gl.TEXTURE0 : gl.TEXTURE1);
    textures[name] = texture();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, name !== 'plate');
    gl.texImage2D(gl.TEXTURE_2D, 0, name === 'plate' ? gl.RGB : gl.RGBA, name === 'plate' ? gl.RGB : gl.RGBA, gl.UNSIGNED_BYTE, img);
  }
  // Gives the graphics memory back: the level needs it more.
  function end() {
    stop();
    if (gl) { const lose = gl.getExtension('WEBGL_lose_context'), old = gl; gl = null; if (canvas) canvas.remove(); canvas = null; if (lose) lose.loseContext(); void old; }
    textures = program = at = null; loadedView = null;
    root.classList.remove('ready');
  }

  async function load() {
    const v = view;
    let plate, far;
    try { [plate, far] = await Promise.all([image(v.id + '-plate'), image(v.id + '-far')]); } catch (e) { return; }
    if (v !== view || !gl || loadedView === v) return;
    for (const name of ['plate', 'far', 'near']) if (textures[name]) { gl.deleteTexture(textures[name]); textures[name] = null; }
    upload('plate', plate); upload('far', far);
    loadedView = v; near = 0; falter = null; nextFalter = clock + 9;
    fit(); draw();
    root.classList.add('ready');
    // The near ones come once the page has settled; until then the light only falters.
    setTimeout(() => image(v.id + '-near').then(img => { if (gl && loadedView === v) upload('near', img); }, () => {}), 4000);
  }

  function fit() {
    if (!gl) return;
    const most = coarse.matches ? 0.8e6 : 2.1e6;
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(most / (innerWidth * innerHeight))) * scale;
    const w = Math.max(1, Math.round(innerWidth * ratio)), h = Math.max(1, Math.round(innerHeight * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }

  // Now and then the light goes, for a breath. When it is back they are nearer; the next time they are where they were.
  function step(dt) {
    clock += dt;
    if (!falter && clock > nextFalter) falter = { at: clock, turned: false };
    if (falter) {
      const s = clock - falter.at;
      const levels = [[.07, .5], [.16, 1], [.22, .3], [.34, .85], [.62, .03], [.7, .5], [.78, .12], [.95, .8], [1.05, .55]];
      const found = levels.find(([until]) => s < until);
      light = found ? found[1] : Math.min(1, .6 + (s - 1.05) * .7);
      if (!falter.turned && s > .45) { falter.turned = true; if (textures.near) near = near ? 0 : 1; }
      if (s > 1.7) { falter = null; light = 1; nextFalter = clock + (near ? 6 + Math.random() * 4 : 11 + Math.random() * 9); }
    }
    // Without a pointer the view drifts by itself.
    const idle = performance.now() - aim.touched > 4000;
    const x = idle ? Math.sin(clock * .21) * .7 : aim.toX, y = idle ? Math.sin(clock * .16 + 1) * .5 : aim.toY, k = 1 - Math.exp(-dt * (idle ? 1.2 : 4));
    aim.x += (x - aim.x) * k; aim.y += (y - aim.y) * k;
  }

  function draw() {
    const v = loadedView, which = near && textures.near ? 'near' : 'far', c = crop(v, innerWidth, innerHeight, OVERSCAN);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures.plate);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures[which]);
    gl.uniform4f(at.crop, c[0], c[1], c[2], c[3]); gl.uniform4fv(at.box, v[which]);
    gl.uniform2f(at.aim, aim.x, aim.y); gl.uniform2fv(at.sun, v.sun); gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.t, clock % 3600); gl.uniform1f(at.horizon, v.horizon); gl.uniform1f(at.light, light); gl.uniform1f(at.aspect, v.w / v.h); gl.uniform1f(at.near, near);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0;
    if (!running || !gl) return;
    const gap = now - last;
    last = now;
    if (loadedView) {
      step(Math.min(.05, Math.max(0, gap / 1000)));
      draw(); frames++;
      // A slow phone gets fewer pixels, not fewer pictures. The engine arriving stalls the page: those gaps do not count.
      if (window.HollowReady && gap < 120) { slow += gap > 21 ? 1 : -1; if (slow < 0) slow = 0; if (slow > 45 && scale > .5) { scale *= .8; slow = 0; fit(); } }
    }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  function refresh() {
    clearTimeout(closing);
    if (!open()) { stop(); closing = setTimeout(end, 1200); return; }
    view = innerWidth / innerHeight < 0.85 ? VIEWS.tall : VIEWS.wide;
    root.dataset.view = view === VIEWS.tall ? 'tall' : 'wide';
    if (document.hidden) { stop(); return; }
    if (lively() && (gl || begin())) { fit(); if (loadedView !== view) load(); start(); return; }
    if (gl) end();
    drawStill();
  }

  addEventListener('pointermove', event => {
    if (!running) return;
    aim.toX = event.clientX / innerWidth * 2 - 1; aim.toY = event.clientY / innerHeight * 2 - 1; aim.touched = performance.now();
  }, { passive: true });
  addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', refresh);
  if (still.addEventListener) still.addEventListener('change', refresh);
  const seen = new MutationObserver(refresh);
  document.querySelectorAll('.screen.entry').forEach(screen => seen.observe(screen, { attributes: true, attributeFilter: ['hidden'] }));
  refresh();

  window.HollowMenuScene = Object.freeze({
    snapshot: () => ({ mode: gl ? 'live' : canvas ? 'still' : 'none', running, frames, near: !!near, light, view: root.dataset.view || '', ready: root.classList.contains('ready'), pixels: canvas ? canvas.width * canvas.height : 0, scale }),
    // QA: makes the light falter now.
    falter: () => { if (gl) nextFalter = clock; }
  });
})();
