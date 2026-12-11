// The Hollow: The Ossuary. Under the graveyard of The Eclipse the dead were stacked: skulls set into every wall, long
// bones in courses between them, a drowned crypt, a nave where a choir of shrouded figures still faces the altar.
// Some of the figures are not statues. The Still move only while no survivor is looking at them in the light; when
// the candles gutter they are free. The Listener is blind and hunts by sound. Three relics open the bone gate north,
// up into the old garden; the stair south leads back up to The Eclipse.
// The top half is pure rules (map, collision, sight, hearing) and runs in node for tests/ossuary.test.js; create()
// builds the world, the creatures and the sound on the game's own scene.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HollowOssuary = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================================================================ rules */
  const N = 35, CELL = 3, H = 3.2;

  // Co-op guests: dead reckoning between the host's frames (ten a second, and now and then held up on a slow link).
  // A creature's target runs on at its speed between the last two frames, easing off, for at most 0.35 s of travel:
  // a frame held up shows as nothing, and one that never comes leaves the body standing, not sliding away.
  function lead(age) { return age <= .1 ? age : .1 + .25 * (1 - Math.exp(-(age - .1) / .25)); }
  // A frame for body e at (x, z), stamped ts seconds on the host's clock. Before e.tx and e.tz are set to it.
  function reckonFrame(e, x, z, ts) {
    if (!Number.isFinite(ts)) { e.vx = e.vz = 0; e.age = 0; return; }
    if (Number.isFinite(e.hostTs) && ts > e.hostTs) {
      const span = Math.max(.05, ts - e.hostTs), vx = (x - e.tx) / span, vz = (z - e.tz) / span, ok = span < .6 && Math.hypot(vx, vz) < 12;
      e.vx = ok ? vx : 0; e.vz = ok ? vz : 0;
    } else if (!Number.isFinite(e.hostTs)) e.vx = e.vz = 0;
    e.hostTs = ts; e.age = 0;
  }
  const at = c => c * CELL + CELL / 2;

  // The map, cell by cell (1: rock and bone, 0: open). Rows run north (z 0) to south. Columns 0 and 34 stay solid, so
  // the game's own lobby door and east exit (which live on those edges) never touch this floor.
  function buildMap() {
    const g = Array.from({ length: N }, () => new Array(N).fill(1));
    const carve = (x0, z0, x1, z1, v = 0) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) g[z][x] = v; };
    carve(17, 1, 17, 1);                 // the way up to the garden
    carve(17, 2, 17, 2, 1);              // the bone gate (opens on the relics)
    carve(14, 3, 20, 5);                 // the gate chamber
    carve(17, 6, 17, 6);
    carve(2, 7, 32, 7);                  // north gallery
    for (const x of [4, 17, 30]) carve(x, 8, x, 8);
    carve(1, 9, 9, 19);                  // the drowned crypt (west)
    carve(12, 9, 22, 19);                // the choir nave
    carve(25, 9, 33, 19);                // the hanging gallery (east)
    carve(10, 14, 11, 14); carve(23, 14, 24, 14);
    for (const [x, z] of [[13, 10], [21, 10], [13, 12], [21, 12], [13, 16], [21, 16], [13, 18], [21, 18],
      [3, 11], [7, 11], [3, 17], [7, 17], [27, 11], [31, 11], [27, 17], [31, 17]]) g[z][x] = 1;
    for (const x of [4, 17, 30]) carve(x, 20, x, 20);
    carve(2, 21, 32, 21);                // south gallery
    for (const x of [8, 17, 26]) carve(x, 22, x, 27);   // the charnel walks
    carve(8, 25, 26, 25); carve(8, 27, 26, 27);
    carve(4, 23, 7, 23); carve(27, 23, 30, 23);         // dead-end niches
    carve(10, 26, 10, 26); carve(24, 26, 24, 26);
    carve(14, 28, 20, 30);               // the stair landing
    carve(17, 31, 17, 32);               // the way back up
    return g;
  }
  const MAP = buildMap();
  const grid = () => MAP.map(row => row.slice());

  const GATE = Object.freeze({ cx: 17, cz: 2, x: at(17), z: at(2) });
  const START = Object.freeze({ x: at(17), z: 91, yaw: 0 });              // down the stair from The Eclipse
  const BACK_ENTRY = Object.freeze({ x: at(17), z: 13.5, yaw: Math.PI }); // back down from the garden: gate open
  const WATER = Object.freeze({ x0: 1, z0: 9, x1: 9, z1: 19 });
  const RELICS = Object.freeze([
    Object.freeze({ id: 0, name: 'the drowned saint’s jaw', where: 'DROWNED CRYPT', x: at(2) - .4, z: at(10) - .4 }),
    Object.freeze({ id: 1, name: 'the reliquary heart', where: 'CHOIR NAVE · ALTAR', x: at(17), z: at(9) + .2 }),
    Object.freeze({ id: 2, name: 'the hanged bride’s ring', where: 'HANGING GALLERY', x: at(32) + .3, z: at(18) + .3 })
  ]);
  const RELEASE = 25;                    // seconds the bone gate takes to rise
  const NOISE = Object.freeze({ shot: 46, run: 13, walk: 6, crouch: 1.6, water: 1.8, relic: 200, gate: 200, laser: 30 });
  const SIGHT = Object.freeze({ cone: .95, torch: 24, candle: 16, dark: 4.5, touch: 2.2, candleReach: 4.5 });
  const STILL = Object.freeze({ name: 'The Still', speed: 4.3, reach: 1.25, damage: 34, cooldown: 1.4, radius: .36, height: 1.85, head: 1.62, reform: 26 });
  const LISTENER = Object.freeze({ name: 'The Listener', hp: 22, walk: 1.25, seek: 2.6, hunt: 4.7, reach: 1.9, damage: 45, cooldown: 1.9, radius: .55, height: 2.7, head: 2.35, down: 36 });

  // The choir: shrouded figures in rows facing the altar (north). The Still hide among them.
  const CHOIR = Object.freeze((() => {
    const out = [];
    for (const cz of [13, 14, 15, 17]) for (const cx of [15, 16, 18, 19]) out.push(Object.freeze({ x: at(cx) + (cx < 17 ? .3 : -.3), z: at(cz) + .2, yaw: Math.PI }));
    for (const [cx, cz] of [[14, 11], [20, 11]]) out.push(Object.freeze({ x: at(cx), z: at(cz), yaw: Math.PI }));
    return out;
  })());
  // Where the Still wait when a floor begins (and where new ones step out of the walls): out of the way of the stair.
  const NICHES = Object.freeze([[5, 23], [29, 23], [10, 26], [24, 26], [2, 21], [32, 21], [4, 13], [8, 18], [30, 13], [26, 18],
    [12, 9], [22, 9], [2, 7], [32, 7], [14, 3], [20, 3], [33, 9], [1, 19], [15, 19], [19, 19]].map(([x, z]) => Object.freeze({ x: at(x), z: at(z) })));
  // Candle clusters along the walls (x, z, height). The light the Still fear, until it gutters.
  const CANDLES = Object.freeze([
    [at(17), at(9) - 1.1, 1.05], [at(16), at(9) - 1.2, .4], [at(18), at(9) - 1.2, .4], [at(12) - 1.1, at(14), .9], [at(22) + 1.1, at(14), .9],
    [at(14), at(19) + 1.1, .5], [at(20), at(19) + 1.1, .5], [at(2) - 1.2, at(10), 1.2], [at(9) + 1.1, at(15), 1.3], [at(5), at(19) + 1.1, 1.2],
    [at(25) - 1.1, at(10), .9], [at(33) + 1.1, at(13), .9], [at(33) + 1.1, at(18), .9], [at(29), at(9) - 1.1, 1.1],
    [at(9), at(7) - 1.1, 1.1], [at(25), at(7) - 1.1, 1.1], [at(9), at(21) + 1.1, .4], [at(25), at(21) + 1.1, .4],
    [at(17) - 1.1, at(25), 1], [at(8) + 1.1, at(23), .6], [at(26) - 1.1, at(23), .6], [at(14) - 1.1, at(29), .8], [at(20) + 1.1, at(29), .8],
    [at(14) - 1.1, at(4), 1.2], [at(20) + 1.1, at(4), 1.2], [at(17) - 1.1, at(6), .5]
  ].map(([x, z, y]) => Object.freeze({ x, z, y })));
  const HANGING = Object.freeze([[26, 10], [29, 10], [32, 12], [28, 13], [26, 15], [30, 15], [32, 16], [28, 18], [25, 19]]
    .map(([x, z], i) => Object.freeze({ x: at(x) + (i % 2 ? .6 : -.5), z: at(z) + (i % 3 - 1) * .5 })));

  const cellOf = v => Math.floor(v / CELL);
  const solid = (g, cx, cz) => cx < 0 || cz < 0 || cx >= N || cz >= N || g[cz][cx] === 1;
  const inWater = (x, z) => { const cx = cellOf(x), cz = cellOf(z); return cx >= WATER.x0 && cx <= WATER.x1 && cz >= WATER.z0 && cz <= WATER.z1; };

  // A circle pushed out of the walls and any solid circles (in place).
  function resolve(g, p, r, circles) {
    for (let it = 0; it < 3; it++) {
      if (circles) for (const o of circles) {
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), lim = o.r + r;
        if (d < lim && d > 1e-6) { p.x = o.x + dx / d * lim; p.z = o.z + dz / d * lim; }
      }
      const gx = cellOf(p.x), gz = cellOf(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = gx + dx, cz = gz + dz; if (!solid(g, cx, cz)) continue;
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL;
        const nx = Math.max(x0, Math.min(x1, p.x)), nz = Math.max(z0, Math.min(z1, p.z)), ex = p.x - nx, ez = p.z - nz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-6) { p.x = nx + ex / d * r; p.z = nz + ez / d * r; continue; }
        // Inside the block: out by the shortest side.
        const out = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        p.x += out[1] * (out[0] + r); p.z += out[2] * (out[0] + r);
      }
    }
    p.x = Math.max(CELL, Math.min((N - 1) * CELL, p.x)); p.z = Math.max(CELL, Math.min((N - 1) * CELL, p.z));
    return p;
  }
  function blocks(g, x, y, z, circles) {
    if (y < 0 || y > H || solid(g, cellOf(x), cellOf(z))) return true;
    if (circles) for (const o of circles) if (y < (o.h || 2) && Math.hypot(x - o.x, z - o.z) < o.r) return true;
    return false;
  }
  // Nothing solid of rock or bone between a and b (bodies do not count), sampled every 0.25 m.
  function clear(g, ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(d / .25));
    for (let i = 1; i < steps; i++) { const k = i / steps; if (solid(g, cellOf(ax + (bx - ax) * k), cellOf(az + (bz - az) * k))) return false; }
    return true;
  }
  // Steps from cell (cx, cz) to every cell through open cells (4-way); -1 where it cannot go.
  function field(g, cx, cz) {
    const out = new Int16Array(N * N).fill(-1);
    if (solid(g, cx, cz)) return out;
    const q = new Int16Array(N * N * 2); let head = 0, tail = 0;
    out[cz * N + cx] = 0; q[tail++] = cx; q[tail++] = cz;
    while (head < tail) {
      const x = q[head++], z = q[head++], d = out[z * N + x];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (solid(g, nx, nz) || out[nz * N + nx] >= 0) continue;
        out[nz * N + nx] = d + 1; q[tail++] = nx; q[tail++] = nz;
      }
    }
    return out;
  }
  // Path metres from a field (cells along the way, with the straight remainder inside the cell).
  const pathMetres = (f, x, z) => { const v = f[cellOf(z) * N + cellOf(x)]; return v < 0 ? Infinity : v * CELL; };
  // The next point to walk to downhill on field f from (x, z): the centre of the best neighbouring cell, or the goal
  // itself when it is in plain sight.
  function downhill(g, f, x, z, goal) {
    if (goal && clear(g, x, z, goal.x, goal.z) && Math.hypot(goal.x - x, goal.z - z) < CELL * 2.2) return goal;
    const cx = cellOf(x), cz = cellOf(z), here = f[cz * N + cx];
    let best = null, bv = here < 0 ? 1e9 : here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, nz = cz + dz; if (solid(g, nx, nz)) continue;
      const v = f[nz * N + nx]; if (v >= 0 && v < bv) { bv = v; best = { x: at(nx), z: at(nz) }; }
    }
    return best || goal || { x: at(cx), z: at(cz) };
  }

  // How loud a survivor is this moment, in metres of path it carries (0: silent).
  function noiseOf(t) {
    if (!t || t.hidden || !t.moving) return 0;
    const base = t.crouching ? NOISE.crouch : t.running ? NOISE.run : NOISE.walk;
    return base * (inWater(t.x, t.z) ? NOISE.water : 1);
  }
  // Is a point (a Still) seen by any of these survivors? viewer: {x, z, yaw, torch, hidden}; lit(x, z): a candle
  // burns near it; gutter: the candles are out and every torch is down to an ember.
  function observed(g, p, viewers, lit, gutter) {
    for (const v of viewers) {
      if (!v || v.hidden) continue;
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz);
      if (d < SIGHT.touch) return true;
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      if ((fx * dx + fz * dz) / Math.max(d, 1e-6) < Math.cos(SIGHT.cone)) continue;
      const range = gutter ? SIGHT.dark : Math.max(v.torch ? SIGHT.torch : 0, lit && lit(p.x, p.z) ? SIGHT.candle : 0, SIGHT.dark);
      if (d < range && clear(g, v.x, v.z, p.x, p.z)) return true;
    }
    return false;
  }
  // Where the floor is left: 'back' up the south stair, 'forward' through the opened gate, or null.
  function leaving(p, gateOpen) {
    if (p.z > 96.6 && Math.abs(p.x - at(17)) < 1.6) return 'back';
    if (gateOpen && p.z < 4.6 && Math.abs(p.x - at(17)) < 1.6) return 'forward';
    return null;
  }
  const canTake = (relic, p, slack = 0) => Math.hypot(p.x - relic.x, p.z - relic.z) < 2.1 + slack;
  const atGate = (p, slack = 0) => Math.hypot(p.x - GATE.x, p.z - (GATE.z + 3.2)) < 3 + slack;

  /* ================================================================ the world */
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const STATES = Object.freeze(['roam', 'listen', 'seek', 'hunt', 'attack', 'down', 'rise']);
  const POSES = 5;

  function create(env) {
    const THREE = env.THREE, scene = env.scene;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    const angle = (a, b, k) => { const tau = Math.PI * 2, d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return a + d * k; };
    const makeCanvas = env.canvas || ((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });

    const group = new THREE.Group(); group.name = 'ossuary';
    let g = grid(), shown = false, authoritative = true, seed = 1, players = 1;
    let relics = [false, false, false], gate = 0, release = 0, gutter = false, gutterT = 40, gutterWarn = 0, clock = 0;
    let nextId = 1, frameN = 0, ambientT = 4, scrapeT = 0, entered = 'start';
    const stills = [], dealt = new Map(), applied = new Map(), shotSeen = new Map();
    let listener = null, noiseT = 0;
    const heard = [];                    // noises this tick: {x, z, r}

    /* ---------- textures: drawn once on canvases ---------- */
    function tex(c, repeat, srgb) {
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    }
    // A normal map from a height canvas (Sobel).
    function normalFrom(hc, strength) {
      const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
      const c = makeCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
      const hgt = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const sx = (hgt(x + 1, y - 1) + 2 * hgt(x + 1, y) + hgt(x + 1, y + 1)) - (hgt(x - 1, y - 1) + 2 * hgt(x - 1, y) + hgt(x - 1, y + 1));
        const sy = (hgt(x - 1, y + 1) + 2 * hgt(x, y + 1) + hgt(x + 1, y + 1)) - (hgt(x - 1, y - 1) + 2 * hgt(x, y - 1) + hgt(x + 1, y - 1));
        let nx = -sx * strength, ny = -sy * strength, nz = 1; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const i = (y * w + x) * 4; d[i] = (nx * .5 + .5) * 255; d[i + 1] = (ny * .5 + .5) * 255; d[i + 2] = (nz * .5 + .5) * 255; d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }
    const pair = size => { const a = makeCanvas(size, size), b = makeCanvas(size, size); return [a, a.getContext('2d'), b, b.getContext('2d')]; };
    const blob = (ctx, x, y, rx, ry, inner, outer) => {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      gr.addColorStop(0, inner); gr.addColorStop(1, outer);
      ctx.save(); ctx.translate(x, y); ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); ctx.translate(-x, -y);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    };
    // The walls: courses of skulls, then a course of long bones laid end-on and lengthwise, all bedded in black earth.
    function boneWall() {
      const S = 512, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#17110c'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
      const bone = () => { const v = 150 + Math.random() * 70, y = v * .93, b = v * .74; return `rgb(${v | 0},${y | 0},${b | 0})`; };
      const rows = [[0, 'skull'], [72, 'femur'], [104, 'skull'], [176, 'ends'], [208, 'skull'], [280, 'femur'], [312, 'skull'], [384, 'ends'], [416, 'skull'], [488, 'femur']];
      for (const [y0, kind] of rows) {
        if (kind === 'skull') {
          const off = (y0 / 104 % 2) * 23;
          for (let x = -23 + off; x < S + 46; x += 46) {
            const cx = x + rand(-2, 2), cy = y0 + 36 + rand(-2, 2), col = bone();
            // the cranium, a little stained at the crown; height for the normal map
            blob(hx, cx, cy - 4, 21, 24, '#fff', '#222');
            blob(ctx, cx, cy - 4, 21, 24, col, '#3a2c20');
            ctx.fillStyle = 'rgba(40,28,18,.35)'; ctx.beginPath(); ctx.ellipse(cx + rand(-6, 6), cy - 18, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
            // eyes and nose: deep holes
            for (const s of [-1, 1]) { ctx.fillStyle = '#060403'; ctx.beginPath(); ctx.ellipse(cx + s * 8, cy, 6.5, 7.5, s * .25, 0, Math.PI * 2); ctx.fill();
              hx.fillStyle = '#000'; hx.beginPath(); hx.ellipse(cx + s * 8, cy, 6.5, 7.5, s * .25, 0, Math.PI * 2); hx.fill(); }
            ctx.fillStyle = '#0a0705'; ctx.beginPath(); ctx.moveTo(cx, cy + 6); ctx.lineTo(cx - 3.5, cy + 13); ctx.lineTo(cx + 3.5, cy + 13); ctx.fill();
            // upper teeth
            ctx.fillStyle = 'rgba(20,14,9,.8)'; for (let k = -3; k <= 3; k++) ctx.fillRect(cx + k * 3 - .6, cy + 16, 1.2, 5);
          }
        } else if (kind === 'femur') {
          for (let x = -60; x < S + 60; x += 118) {
            const cy = y0 + 16, x0 = x + rand(-8, 8), len = 104, col = bone();
            hx.fillStyle = '#9a9a9a'; hx.fillRect(x0, cy - 6, len, 12); blob(hx, x0, cy, 12, 13, '#fff', '#333'); blob(hx, x0 + len, cy, 12, 13, '#fff', '#333');
            ctx.fillStyle = col; ctx.fillRect(x0, cy - 6, len, 12); blob(ctx, x0, cy, 12, 13, col, '#3a2c20'); blob(ctx, x0 + len, cy, 12, 13, col, '#3a2c20');
            ctx.fillStyle = 'rgba(30,20,12,.4)'; ctx.fillRect(x0, cy + 3, len, 3);
          }
        } else {
          for (let x = 0; x < S; x += 16) for (const dy of [0, 16]) {
            const cx = x + 8 + (dy ? 8 : 0) + rand(-1, 1), cy = y0 + 8 + dy, col = bone();
            blob(hx, cx, cy, 8, 8, '#eee', '#111'); blob(ctx, cx, cy, 7.5, 7.5, col, '#2a1e14');
            ctx.fillStyle = 'rgba(15,10,6,.6)'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      // damp running down from the vault, and soot
      for (let i = 0; i < 26; i++) { const x = rand(0, S), w = rand(6, 22), gr = ctx.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(10,8,6,.55)'); gr.addColorStop(rand(.3, .9), 'rgba(10,8,6,0)'); ctx.fillStyle = gr; ctx.fillRect(x, 0, w, S); }
      speckle(ctx, S, 26);
      return { map: tex(c, null, true), normal: tex(normalFrom(hc, 3.2)) };
    }
    function speckle(ctx, S, amt) {
      const img = ctx.getImageData(0, 0, S, S), d = img.data;
      for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
      ctx.putImageData(img, 0, 0);
    }
    // The floor: packed black earth, chips of bone, wet where the water seeps.
    function earth() {
      const S = 512, [c, ctx, hc, hx] = pair(S);
      ctx.fillStyle = '#1c1611'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#555'; hx.fillRect(0, 0, S, S);
      for (let i = 0; i < 60; i++) blob(ctx, rand(0, S), rand(0, S), rand(20, 70), rand(20, 70), 'rgba(8,6,4,.5)', 'rgba(8,6,4,0)');
      for (let i = 0; i < 420; i++) {
        const x = rand(0, S), y = rand(0, S), r = rand(1.5, 5), v = 120 + Math.random() * 80;
        ctx.fillStyle = `rgba(${v | 0},${v * .9 | 0},${v * .72 | 0},${rand(.5, .95)})`; ctx.beginPath(); ctx.ellipse(x, y, r * rand(1, 2.6), r, rand(0, 3), 0, Math.PI * 2); ctx.fill();
        hx.fillStyle = '#ddd'; hx.beginPath(); hx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2); hx.fill();
      }
      speckle(ctx, S, 22);
      return { map: tex(c, [2, 2], true), normal: tex(normalFrom(hc, 2), [2, 2]) };
    }
    function vault() {
      const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
      ctx.fillStyle = '#120e0b'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 40; i++) blob(ctx, rand(0, S), rand(0, S), rand(10, 50), rand(10, 50), 'rgba(40,32,24,.4)', 'rgba(40,32,24,0)');
      ctx.strokeStyle = 'rgba(70,58,44,.7)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S); ctx.stroke();
      speckle(ctx, S, 18);
      return tex(c, null, true);
    }
    // Old linen, grey-brown, stained toward the hem, with long folds.
    function linen() {
      const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
      ctx.fillStyle = '#6d655a'; ctx.fillRect(0, 0, S, S);
      for (let x = 0; x < S; x += rand(3, 9)) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '20,16,12' : '170,160,140'},${rand(.05, .2)})`; ctx.fillRect(x, 0, rand(1, 4), S); }
      const gr = ctx.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(30,22,14,.6)'); gr.addColorStop(.4, 'rgba(30,22,14,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 9; i++) blob(ctx, rand(0, S), rand(0, S * .5), rand(10, 30), rand(14, 40), 'rgba(52,22,14,.45)', 'rgba(52,22,14,0)');
      speckle(ctx, S, 16);
      return tex(c, null, true);
    }
    function ripples() {
      const S = 256, hc = makeCanvas(S, S), hx = hc.getContext('2d');
      hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) { const x = rand(0, S), y = rand(0, S), r = rand(4, 26); hx.strokeStyle = `rgba(${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},${Math.random() < .5 ? 255 : 0},.12)`; hx.lineWidth = rand(1, 3); hx.beginPath(); hx.arc(x, y, r, 0, Math.PI * 2); hx.stroke(); }
      return tex(normalFrom(hc, 1.2), [6, 6]);
    }

    let mats = null;
    function materials() {
      if (mats) return mats;
      const wall = boneWall(), floor = earth();
      const std = o => new THREE.MeshStandardMaterial(o);
      mats = {
        wall: std({ map: wall.map, normalMap: wall.normal, roughness: .82, metalness: 0, color: 0xd8cbb8 }),
        floor: std({ map: floor.map, normalMap: floor.normal, roughness: .9, metalness: 0 }),
        vault: std({ map: vault(), roughness: .95, metalness: 0, color: 0x9a8a78 }),
        water: std({ color: 0x0b0d0c, roughness: .06, metalness: .1, normalMap: ripples(), transparent: true, opacity: .9 }),
        cloth: std({ map: linen(), roughness: .96, metalness: 0, vertexColors: true, side: THREE.DoubleSide }),
        bone: std({ color: 0xcdbfa6, roughness: .62, metalness: 0, vertexColors: true }),
        rope: std({ color: 0x3a2e22, roughness: 1, metalness: 0 }),
        wax: std({ color: 0xd9cfb0, roughness: .5, metalness: 0, emissive: 0x2a1a08 }),
        flame: new THREE.MeshBasicMaterial({ color: 0xffb35a, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false }),
        relic: std({ color: 0xc9a65a, roughness: .35, metalness: .85, emissive: 0x3a2206 }),
        iron: std({ color: 0x2b2622, roughness: .7, metalness: .6 })
      };
      return mats;
    }

    /* ---------- geometry ---------- */
    // Merges parts {geo, m (Matrix4), c ([r, g, b] vertex colour or a function of the local point)} into one geometry.
    function merge(parts) {
      let count = 0; const flat = parts.map(p => { const geo = p.geo.index ? p.geo.toNonIndexed() : p.geo; count += geo.attributes.position.count; return { ...p, geo }; });
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3);
      const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0;
      for (const p of flat) {
        const P = p.geo.attributes.position, Nn = p.geo.attributes.normal, U = p.geo.attributes.uv; nm.getNormalMatrix(p.m);
        for (let i = 0; i < P.count; i++, o++) {
          v.set(P.getX(i), P.getY(i), P.getZ(i));
          const c = typeof p.c === 'function' ? p.c(v) : p.c || [1, 1, 1];
          v.applyMatrix4(p.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
          if (Nn) { n.set(Nn.getX(i), Nn.getY(i), Nn.getZ(i)).applyMatrix3(nm).normalize(); nor[o * 3] = n.x; nor[o * 3 + 1] = n.y; nor[o * 3 + 2] = n.z; }
          if (U) { uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
          col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return out;
    }
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    // A skull, facing +z: a stretched sphere with dark sockets and a jaw. Vertex colour does the holes.
    function skullParts(m, jawOpen = 0) {
      const head = new THREE.SphereGeometry(.105, 14, 12), jaw = new THREE.BoxGeometry(.11, .045, .08);
      const holes = p => {
        const eye = s => Math.hypot((p.x - s * .038) / .03, (p.y - .0) / .034) < 1 && p.z > .05;
        if (eye(-1) || eye(1)) return [.05, .04, .03];
        if (p.z > .07 && Math.abs(p.x) < .014 && p.y < -.022 && p.y > -.06) return [.08, .06, .05];
        if (p.z > .06 && p.y < -.065) return [.55, .5, .42];
        return [1, .96, .88];
      };
      return [{ geo: head, m: m.clone().multiply(M(0, 0, 0, 0, 0, 0, .92, 1.02, 1.12)), c: holes },
        { geo: jaw, m: m.clone().multiply(M(0, -.095 - jawOpen * .03, .035, jawOpen * .4)), c: [.85, .8, .7] }];
    }
    // One shrouded figure in pose k (0 arms down, 1 reaching, 2 hands over the face, 3 pointing, 4 arms spread), facing
    // +z. Returns { cloth, bone, head (y of the eyes) }.
    const figureCache = new Map();
    function figure(k, kneel = false) {
      const key = k + (kneel ? 'k' : '');
      if (figureCache.has(key)) return figureCache.get(key);
      const sink = kneel ? .55 : 0, lean = [0, .16, .05, .08, -.04][k];
      const prof = [[.42, 0], [.44, .06], [.37, .45], [.3, .9], [.27, 1.2], [.22, 1.4], [.14, 1.52], [.08, 1.56]].map(([r, y]) => new THREE.Vector2(r, Math.max(0, y - (y < .7 ? sink * y / .7 : sink))));
      const robe = new THREE.LatheGeometry(prof, 22);
      const P = robe.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), f = 1 + .07 * Math.sin(a * 7 + y * 2.3) * (1.4 - y / 1.6) + .03 * Math.sin(a * 13);
        P.setXYZ(i, x * f, y, z * f + (y > .3 ? lean * (y - .3) : 0)); }
      robe.computeVertexNormals();
      const top = 1.52 - sink, hz = lean * (top - .3);
      const hood = new THREE.SphereGeometry(.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * .7);
      const headM = M(0, top + .1, hz + .02, [0, .25, .55, .1, -.15][k] - .2, 0, [0, 0, 0, .18, 0][k]);
      const cloth = [{ geo: robe, m: M(), c: [1, 1, 1] }, { geo: hood, m: headM.clone().multiply(M(0, .03, -.04, -.35, 0, 0, 1, 1.15, 1.1)), c: [.86, .84, .8] }];
      const bones = skullParts(headM.clone().multiply(M(0, -.02, .06)), k === 1 || k === 4 ? 1 : 0);
      // arms: [pitch, roll] of each shoulder; sleeves hang from them, the hand at the end
      const arms = [[[0, .12], [0, -.12]], [[-1.35, .1], [-1.25, -.05]], [[-2.55, .6], [-2.55, -.6]], [[-1.55, 0], [-.1, -.1]], [[-.35, 1.2], [-.35, -1.2]]][k];
      arms.forEach(([pitch, roll], i) => {
        const s = i ? -1 : 1, sh = M(s * .22, top - .14, hz * .9, pitch, 0, roll);
        const sleeve = new THREE.CylinderGeometry(.075, .05, .62, 9, 1, true);
        cloth.push({ geo: sleeve, m: sh.clone().multiply(M(0, -.31, 0)), c: [.9, .88, .84] });
        const hand = new THREE.BoxGeometry(.06, .15, .028);
        bones.push({ geo: hand, m: sh.clone().multiply(M(0, -.68, 0, 0, 0, 0)), c: [.92, .87, .78] });
        for (let f = 0; f < 4; f++) bones.push({ geo: new THREE.BoxGeometry(.011, .09, .011), m: sh.clone().multiply(M(-.022 + f * .015, -.79, .005 * f, .3 + f * .08)), c: [.9, .85, .76] });
      });
      const out = { cloth: merge(cloth), bone: merge(bones), head: top + .1 };
      figureCache.set(key, out);
      return out;
    }
    function makeFigure(k, kneel) {
      const f = figure(k, kneel), m = materials(), gr = new THREE.Group();
      const cloth = new THREE.Mesh(f.cloth, m.cloth), bone = new THREE.Mesh(f.bone, m.bone);
      cloth.castShadow = bone.castShadow = true; gr.add(cloth, bone);
      const head = new THREE.Object3D(); head.position.set(0, f.head, .12); gr.add(head);
      gr.userData.head = head; gr.userData.headHeight = f.head; gr.userData.parts = [cloth, bone];
      return gr;
    }
    function setPose(fig, k, kneel) { const f = figure(k, kneel); fig.userData.parts[0].geometry = f.cloth; fig.userData.parts[1].geometry = f.bone; fig.userData.head.position.y = f.head; fig.userData.headHeight = f.head; }

    /* ---------- the level's architecture ---------- */
    const arch = new THREE.Group(); group.add(arch);
    let gateMesh = null, waterMesh = null, relicMeshes = [], candleFlames = null, candleList = [], choirFigs = [], hangers = [];
    const lights = [];
    function quad(list, a, b, c, d, u0, u1, v0, v1) { list.push([a, b, c, d, u0, u1, v0, v1]); }
    function quads(list) {
      const pos = [], uv = [], idx = [];
      for (const [a, b, c, d, u0, u1, v0, v1] of list) {
        const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    }
    function architecture() {
      const m = materials(), walls = [], floors = [], ceil = [], T = 1.6;
      const open = (cx, cz) => !solid(MAP, cx, cz) || cx === GATE.cx && cz === GATE.cz;
      for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
        if (!open(cx, cz)) continue;
        const x0 = cx * CELL, x1 = x0 + CELL, z0 = cz * CELL, z1 = z0 + CELL, wet = inWater(at(cx), at(cz));
        if (!wet) quad(floors, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], x0 / CELL, x1 / CELL, z1 / CELL, z0 / CELL);
        quad(ceil, [x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1], 0, 1, 0, 1);
        // a wall face wherever an open cell meets rock (facing into the open cell)
        if (!open(cx, cz - 1)) quad(walls, [x1, 0, z0], [x0, 0, z0], [x0, H, z0], [x1, H, z0], x1 / T, x0 / T, 0, H / T);
        if (!open(cx, cz + 1)) quad(walls, [x0, 0, z1], [x1, 0, z1], [x1, H, z1], [x0, H, z1], x0 / T, x1 / T, 0, H / T);
        if (!open(cx - 1, cz)) quad(walls, [x0, 0, z0], [x0, 0, z1], [x0, H, z1], [x0, H, z0], z0 / T, z1 / T, 0, H / T);
        if (!open(cx + 1, cz)) quad(walls, [x1, 0, z1], [x1, 0, z0], [x1, H, z0], [x1, H, z1], z1 / T, z0 / T, 0, H / T);
      }
      const add = (geo, mat, shadow) => { const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = !!shadow; arch.add(mesh); return mesh; };
      add(quads(walls), m.wall); add(quads(floors), m.floor); add(quads(ceil), m.vault);
      // The drowned crypt: black water a hand deep over a sunken floor.
      const W0 = WATER.x0 * CELL, W1 = (WATER.x1 + 1) * CELL, Z0 = WATER.z0 * CELL, Z1 = (WATER.z1 + 1) * CELL;
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(W1 - W0, Z1 - Z0), m.floor); bed.rotation.x = -Math.PI / 2; bed.position.set((W0 + W1) / 2, -.18, (Z0 + Z1) / 2); arch.add(bed);
      waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(W1 - W0, Z1 - Z0), m.water); waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.set((W0 + W1) / 2, .02, (Z0 + Z1) / 2); arch.add(waterMesh);
      // Vault ribs across the galleries and halls: arches of stacked bone.
      const ribs = [];
      for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) if (open(cx, cz) && (cx + cz) % 2 === 0 && open(cx + 1, cz) !== open(cx - 1, cz) === false) {
        const span = open(cx - 1, cz) && open(cx + 1, cz) ? 'z' : 'x';
        const arc = new THREE.TorusGeometry(CELL / 2, .09, 6, 14, Math.PI);
        ribs.push({ geo: arc, m: M(at(cx), H - CELL / 2 + .45, at(cz), 0, span === 'x' ? 0 : Math.PI / 2, 0, 1, .3, 1), c: [.78, .72, .62] });
      }
      if (ribs.length) add(merge(ribs), m.bone, false);
      // Skulls in relief where the light falls: real ones, set into the courses beside every candle.
      const skulls = [];
      for (const c of CANDLES) for (let i = 0; i < 14; i++) {
        const a = rand(-1.4, 1.4), y = rand(.3, 2.6), px = c.x + Math.cos(a) * rand(.2, 1.4), pz = c.z + Math.sin(a) * rand(.2, 1.4);
        // push onto the nearest wall face
        const cx = cellOf(c.x), cz = cellOf(c.z); let best = null;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (solid(MAP, cx + dx, cz + dz)) {
          const wx = dx ? (dx > 0 ? (cx + 1) * CELL : cx * CELL) : null, wz = dz ? (dz > 0 ? (cz + 1) * CELL : cz * CELL) : null;
          const d = wx !== null ? Math.abs(c.x - wx) : Math.abs(c.z - wz); if (!best || d < best.d) best = { d, dx, dz, wx, wz };
        }
        if (!best) continue;
        const sx = best.wx !== null ? best.wx - best.dx * .05 : Math.max(cx * CELL + .2, Math.min((cx + 1) * CELL - .2, px));
        const sz = best.wz !== null ? best.wz - best.dz * .05 : Math.max(cz * CELL + .2, Math.min((cz + 1) * CELL - .2, pz));
        skulls.push(...skullParts(M(sx, y, sz, rand(-.15, .15), Math.atan2(-best.dx, -best.dz) + rand(-.25, .25), rand(-.2, .2), rand(.95, 1.15))));
      }
      if (skulls.length) add(merge(skulls), m.bone, false);
      // Bones heaped along the foot of the walls.
      const heap = [];
      for (let i = 0; i < (env.quality && env.quality() === 'low' ? 160 : 420); i++) {
        let cx, cz, tries = 0; do { cx = 1 + (Math.random() * (N - 2) | 0); cz = 1 + (Math.random() * (N - 2) | 0); tries++; } while ((solid(MAP, cx, cz) || inWater(at(cx), at(cz))) && tries < 50);
        if (solid(MAP, cx, cz)) continue;
        const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => solid(MAP, cx + dx, cz + dz)); if (!sides.length) continue;
        const [dx, dz] = sides[Math.random() * sides.length | 0], along = rand(-1.3, 1.3);
        const x = at(cx) + dx * 1.25 + (dz ? along : 0), z = at(cz) + dz * 1.25 + (dx ? along : 0);
        if (Math.random() < .35) heap.push(...skullParts(M(x, .09, z, rand(-.6, .6), rand(0, 6.3), rand(-.5, .5))));
        else heap.push({ geo: new THREE.CylinderGeometry(.022, .018, rand(.28, .46), 6), m: M(x, .03, z, Math.PI / 2, rand(0, 6.3), 0), c: [.8, .74, .62] });
      }
      if (heap.length) add(merge(heap), m.bone, false);
      // The stairs up, past where a survivor turns back: south (to The Eclipse) and north beyond the gate (to the garden).
      const steps = [];
      for (let i = 0; i < 6; i++) {
        steps.push({ geo: new THREE.BoxGeometry(2.6, .2 + i * .22, .45), m: M(at(17), (.2 + i * .22) / 2, 97.2 + i * .45), c: [.5, .46, .4] });
        steps.push({ geo: new THREE.BoxGeometry(2.6, .2 + i * .22, .45), m: M(at(17), (.2 + i * .22) / 2, 4.3 - i * .45), c: [.5, .46, .4] });
      }
      add(merge(steps), m.bone, false);
      // The bone gate: a portcullis of long bones lashed with iron, rising on its release.
      const bars = [];
      for (let i = 0; i < 9; i++) bars.push({ geo: new THREE.CylinderGeometry(.05, .045, H, 7), m: M(GATE.x - 1.35 + i * .34, H / 2, 0), c: [.85, .79, .68] });
      for (const y of [.5, 1.6, 2.7]) bars.push({ geo: new THREE.BoxGeometry(3, .1, .08), m: M(GATE.x, y, 0), c: [.3, .27, .24] });
      for (let i = 0; i < 9; i++) bars.push(...skullParts(M(GATE.x - 1.35 + i * .34, 2.2, .07, 0, 0, 0, .8)));
      gateMesh = new THREE.Mesh(merge(bars), m.bone); gateMesh.position.z = (GATE.cz + 1) * CELL - .1; arch.add(gateMesh);
      // The relics on their stands.
      relicMeshes = RELICS.map(r => {
        const gr = new THREE.Group(); gr.position.set(r.x, 0, r.z);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, 1, 8), m.iron); stand.position.y = .5; gr.add(stand);
        const item = new THREE.Mesh(r.id === 1 ? new THREE.OctahedronGeometry(.13) : r.id === 0 ? new THREE.TorusKnotGeometry(.07, .025, 40, 6) : new THREE.TorusGeometry(.07, .018, 8, 18), m.relic);
        item.position.y = 1.15; gr.add(item); gr.userData.item = item;
        const glow = new THREE.PointLight(0xffc070, 0, 5, 2); glow.position.y = 1.4; gr.add(glow); gr.userData.glow = glow;
        arch.add(gr); return gr;
      });
      // The altar under relic 2 and the sarcophagi in the water.
      const slabs = [{ geo: new THREE.BoxGeometry(2.4, .9, 1), m: M(at(17), .45, at(9) - .6), c: [.45, .41, .36] }];
      for (const [cx, cz] of [[5, 13], [5, 15]]) slabs.push({ geo: new THREE.BoxGeometry(.9, .6, 2.1), m: M(at(cx), .1, at(cz), 0, .1, 0), c: [.4, .38, .34] });
      add(merge(slabs), m.bone, true);
      // Candles: a cluster of stubs at each spot, flames on top (one instanced mesh), and a few real lights shared out.
      const wax = [], flames = [];
      candleList = CANDLES.map((c, i) => {
        const n = 3 + (i % 3);
        for (let k = 0; k < n; k++) { const ox = rand(-.18, .18), oz = rand(-.18, .18), h = rand(.08, .32); wax.push({ geo: new THREE.CylinderGeometry(.025, .03, h, 8), m: M(c.x + ox, c.y + h / 2, c.z + oz), c: [1, 1, 1] }); flames.push([c.x + ox, c.y + h + .035, c.z + oz]); }
        return { ...c, flicker: rand(0, 10), lit: 1 };
      });
      add(merge(wax), m.wax, false);
      candleFlames = new THREE.InstancedMesh(new THREE.ConeGeometry(.018, .07, 6), m.flame, flames.length);
      flames.forEach((f, i) => candleFlames.setMatrixAt(i, M(f[0], f[1], f[2])));
      candleFlames.instanceMatrix.needsUpdate = true; candleFlames.frustumCulled = false; arch.add(candleFlames);
      const count = env.quality && env.quality() === 'low' ? 3 : 6;
      for (let i = 0; i < count; i++) { const l = new THREE.PointLight(0xff9a48, 0, 9, 1.6); l.userData.scale = 1; arch.add(l); lights.push(l); }
      // The choir, and the hanged in the east gallery.
      choirFigs = CHOIR.map((c, i) => {
        const fig = makeFigure(i % 7 === 3 ? 2 : 0, i % 3 !== 1); fig.position.set(c.x, 0, c.z); fig.rotation.y = c.yaw; arch.add(fig);
        fig.userData.look = c.yaw; return fig;
      });
      hangers = HANGING.map((h, i) => {
        const pivot = new THREE.Group(); pivot.position.set(h.x, H, h.z);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .9, 5), m.rope); rope.position.y = -.45; pivot.add(rope);
        const body = makeFigure(i % 2 ? 0 : 2, false); body.position.y = -2.55 - (i % 3) * .15; body.rotation.y = rand(0, 6.3); pivot.add(body);
        pivot.userData.phase = rand(0, 6.3); arch.add(pivot); return pivot;
      });
    }

    /* ---------- the Still ---------- */
    function spawnStill(at0, id) {
      const fig = makeFigure(Math.random() * POSES | 0, false); group.add(fig);
      const s = { id: id || nextId++, kind: 'shrieker', voiceKind: 'shrieker', type: 'still', eclipse: true, ossuary: true, g: fig,
        stats: { name: STILL.name, damage: STILL.damage, head: STILL.head, radius: STILL.radius, height: STILL.height },
        pos: new THREE.Vector3(at0.x, 0, at0.z), yaw: rand(0, 6.3), pose: 0, crumbled: 0, attackN: 0, seenAttack: 0, cool: 0,
        seen: true, wasSeen: true, moved: 0, tx: at0.x, tz: at0.z, tyaw: 0, hp: 1, dead: false };
      setPose(fig, s.pose = Math.random() * POSES | 0, false); stills.push(s); return s;
    }
    // A Still steps out of a niche no one can see.
    function addStill(viewers) {
      const free = NICHES.filter(n => !observed(g, n, viewers, lit, false) && viewers.every(v => Math.hypot(v.x - n.x, v.z - n.z) > 14));
      const pick = (free.length ? free : NICHES)[Math.random() * (free.length || NICHES.length) | 0];
      return spawnStill({ x: pick.x + rand(-.6, .6), z: pick.z + rand(-.6, .6) });
    }
    const lit = (x, z) => { if (gutter) return false; for (const c of CANDLES) if (Math.hypot(c.x - x, c.z - z) < SIGHT.candleReach) return true; return false; };

    /* ---------- the Listener ---------- */
    let rig = null, loading = null, cloneSkinned = null;
    function load() {
      if (loading) return loading;
      if (typeof window === 'undefined') { loading = Promise.resolve(); return loading; }
      loading = (async () => {
        const [{ GLTFLoader }, skeleton] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
        let decoder = null; try { decoder = (await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder; } catch (e) { decoder = null; }
        cloneSkinned = skeleton.clone;
        const loader = new GLTFLoader(); if (decoder) loader.setMeshoptDecoder(decoder);
        const gltf = await loader.loadAsync(stamped(new URL('models/eclipse/ghoul.glb', SCRIPT || location.href).href));
        gltf.scene.updateMatrixWorld(true);
        const take = gltf.animations[0], clips = {};
        for (const [name, [a, b]] of Object.entries({ idle: [.7, 4.6], walk: [29.46, 30.24], attack: [9.8, 10.85], hit: [7.0, 7.65], death: [8.85, 9.62] }))
          clips[name] = THREE.AnimationUtils.subclip(take, name, Math.round(a * 30), Math.round(b * 30), 30);
        // Bleached and wet: something that has not seen light for a century.
        gltf.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; const src = o.material; o.material = new THREE.MeshStandardMaterial({ map: src.map || null, normalMap: src.normalMap || null, color: 0xb8b2a6, roughness: .45, metalness: 0 }); } });
        rig = { scene: gltf.scene, clips };
        if (listener) dressListener(listener);
      })().catch(error => { console.warn('[The Hollow] ossuary: Listener model unavailable, using a stand-in:', error); });
      return loading;
    }
    function standIn() {
      const m = materials(), gr = new THREE.Group(), parts = [];
      parts.push({ geo: new THREE.CapsuleGeometry(.2, 1.1, 4, 10), m: M(0, 1.55, 0, .25), c: [.8, .77, .7] });
      parts.push({ geo: new THREE.SphereGeometry(.16, 12, 10), m: M(0, 2.35, .2, 0, 0, 0, 1, 1.2, 1.05), c: [.85, .8, .74] });
      for (const s of [-1, 1]) { parts.push({ geo: new THREE.CapsuleGeometry(.06, 1.2, 4, 8), m: M(s * .3, 1.45, .15, .3, 0, s * .12), c: [.78, .74, .68] });
        parts.push({ geo: new THREE.CapsuleGeometry(.08, .95, 4, 8), m: M(s * .14, .55, 0, 0, 0, s * .05), c: [.78, .74, .68] }); }
      const mesh = new THREE.Mesh(merge(parts), m.bone); mesh.castShadow = true; gr.add(mesh);
      return gr;
    }
    function dressListener(e) {
      e.inner.clear(); e.mixer = null; e.actions = {}; e.headBone = null;
      if (rig && cloneSkinned) {
        const model = cloneSkinned(rig.scene); e.inner.add(model); e.inner.scale.setScalar(LISTENER.height / 3.15);
        e.mixer = new THREE.AnimationMixer(model);
        model.traverse(o => { if (!e.headBone && o.isBone && /head/i.test(o.name)) e.headBone = o; });
        for (const [name, clip] of Object.entries(rig.clips)) e.actions[name] = e.mixer.clipAction(clip);
        play(e, e.state === 'down' ? 'death' : 'idle');
      } else e.inner.add(standIn());
    }
    function play(e, name, once) {
      const a = e.actions[name]; if (!a || e.current === name) return;
      const prev = e.current && e.actions[e.current];
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!once; a.play();
      if (prev) a.crossFadeFrom(prev, .25, false);
      e.current = name;
    }
    function spawnListener(x, z, id) {
      const gr = new THREE.Group(), inner = new THREE.Group(); gr.add(inner); group.add(gr);
      const head = new THREE.Object3D(); head.position.set(0, LISTENER.head, .15); gr.add(head); gr.userData.head = head; gr.userData.headHeight = LISTENER.head;
      const e = { id: id || nextId++, kind: 'warden', voiceKind: 'warden', type: 'listener', eclipse: true, ossuary: true, g: gr, inner,
        stats: { name: LISTENER.name, damage: LISTENER.damage, head: LISTENER.head, radius: LISTENER.radius, height: LISTENER.height },
        pos: new THREE.Vector3(x, 0, z), yaw: 0, hp: LISTENER.hp, state: 'roam', t: 0, goal: null, heardAt: null, attackN: 0, seenAttack: 0, cool: 0,
        downT: 0, voiceT: 3, tx: x, tz: z, tyaw: 0, hitAt: -9, tilt: 0, dead: false, mixer: null, actions: {}, current: null };
      dressListener(e); listener = e; return e;
    }

    /* ---------- sound ---------- */
    const audio = () => env.audio && env.audio();
    function tone(type, f0, f1, dur, peak, delay = 0, pan = 0) {
      const a = audio(); if (!a) return;
      const n = a.ac.currentTime + delay, o = a.ac.createOscillator(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      o.type = type; o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + Math.min(.06, dur / 4)); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      o.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      o.start(n); o.stop(n + dur + .05);
    }
    function whoosh(freq, dur, peak, delay = 0, q = 1, to = freq, pan = 0) {
      const a = audio(); if (!a || !a.noise) return;
      const n = a.ac.currentTime + delay, s = a.ac.createBufferSource(), f = a.ac.createBiquadFilter(), gn = a.ac.createGain(), p = a.ac.createStereoPanner ? a.ac.createStereoPanner() : null;
      s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), n + dur);
      gn.gain.setValueAtTime(.0001, n); gn.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), n + dur * .15); gn.gain.exponentialRampToValueAtTime(.0001, n + dur);
      s.connect(f); f.connect(gn); if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(a.out); } else gn.connect(a.out);
      s.start(n); s.stop(n + dur + .05);
    }
    const bell = (delay, v) => { for (const [f, k] of [[98, 1], [196.4, .5], [262, .3], [393, .18]]) tone('sine', f, f * .994, 5, v * k, delay); };
    // Where a sound sits for the listener: [volume 0..1, pan].
    function place(x, z, range) {
      const me = env.local && env.local(); if (!me) return [0, 0];
      const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), yaw = me.yaw || 0;
      const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      return [clamp01(1 - d / range) * (clear(g, me.x, me.z, x, z) ? 1 : .45), d > .1 ? right / d : 0];
    }
    let drone = null;
    function startDrone() {
      const a = audio(); if (!a || drone) return;
      const gn = a.ac.createGain(), f = a.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; gn.gain.value = .0001;
      gn.gain.linearRampToValueAtTime(.045, a.ac.currentTime + 6); f.connect(gn); gn.connect(a.out);
      const voices = [41.2, 61.7, 82.4].map((hz, i) => { const o = a.ac.createOscillator(), l = a.ac.createOscillator(), d = a.ac.createGain(); o.type = i ? 'triangle' : 'sine'; o.frequency.value = hz; l.frequency.value = .05 + i * .03; d.gain.value = hz * .01; l.connect(d); d.connect(o.frequency); o.connect(f); o.start(); l.start(); return [o, l]; });
      drone = { g: gn, voices, ac: a.ac };
    }
    function stopSound() {
      if (!drone) return;
      const n = drone.ac.currentTime; drone.g.gain.cancelScheduledValues(n); drone.g.gain.setValueAtTime(drone.g.gain.value, n); drone.g.gain.linearRampToValueAtTime(0, n + .4);
      for (const nodes of drone.voices) for (const node of nodes) try { node.stop(n + .5); } catch (e) { /* stopped */ }
      drone = null;
    }
    function ambience(dt) {
      ambientT -= dt; if (ambientT > 0) return;
      ambientT = rand(2.5, 7);
      const me = env.local && env.local(); if (!me) return;
      const pick = Math.random(), pan = rand(-1, 1);
      if (pick < .4) { const f = rand(900, 1900); tone('sine', f, f * .7, .35, .02, 0, pan); }        // a drip
      else if (pick < .62) whoosh(rand(500, 1200), rand(1.6, 3), .018, 0, 6, rand(300, 900), pan);    // a whisper in the vault
      else if (pick < .78) whoosh(220, 1.4, .02, 0, 2, 140, pan);                                     // bone settling
      else if (pick < .86 && env.voice) env.voice('shrieker', 'whisper', me.x + rand(-6, 6), 1.6, me.z + rand(-6, 6), .5);
    }
    function scrape(s) {
      const [v, pan] = place(s.pos.x, s.pos.z, 20); if (v < .04) return;
      whoosh(rand(260, 420), rand(.25, .5), .09 * v, 0, 4, rand(140, 220), pan);
    }

    /* ---------- the floor's life ---------- */
    function viewersOf(targets) { return targets.filter(t => !t.hidden).map(t => ({ x: t.x, z: t.z, yaw: t.yaw, torch: t.torch, hidden: t.hidden })); }
    function noise(x, z, r) { heard.push({ x, z, r }); }
    function updateListener(dt, targets) {
      const e = listener; if (!e) return;
      e.t += dt; e.cool = Math.max(0, e.cool - dt); e.voiceT -= dt;
      if (e.state === 'down') { if (e.t > LISTENER.down) { e.state = 'rise'; e.t = 0; e.hp = LISTENER.hp; e.dead = false; if (env.voice) env.voice('warden', 'wake', e.pos.x, 2, e.pos.z, 1); } return; }
      if (e.state === 'rise') { if (e.t > 2.2) { e.state = 'listen'; e.t = 0; } return; }
      const ecx = cellOf(e.pos.x), ecz = cellOf(e.pos.z);
      // Hearing: by the way the sound travels, not as the crow flies.
      if (heard.length) {
        const f = field(g, ecx, ecz); let best = null;
        for (const n of heard) { const d = pathMetres(f, n.x, n.z); if (d <= n.r && (!best || n.r - d > best.k)) best = { n, k: n.r - d, d }; }
        if (best) {
          const hunting = best.d < 16 || best.n.r >= NOISE.shot;
          e.heardAt = { x: best.n.x, z: best.n.z };
          if (e.state !== 'attack') { const was = e.state; e.state = hunting ? 'hunt' : 'seek'; if (was !== e.state) e.t = 0;
            if (was !== 'hunt' && e.state === 'hunt' && env.voice) env.voice('warden', 'scream', e.pos.x, 2.4, e.pos.z, 1); }
        }
      }
      // Touch: anyone it walks into is found.
      for (const t of targets) if (!t.hidden && Math.hypot(t.x - e.pos.x, t.z - e.pos.z) < LISTENER.reach && e.cool <= 0 && e.state !== 'attack') {
        e.state = 'attack'; e.t = 0; e.struck = false; e.yaw = Math.atan2(t.x - e.pos.x, t.z - e.pos.z); if (env.voice) env.voice('warden', 'attack', e.pos.x, 2.4, e.pos.z, 1);
      }
      if (e.state === 'attack') {
        if (!e.struck && e.t > .55) { e.struck = true; e.attackN++; }
        if (e.t > 1.3) { e.state = 'listen'; e.t = 0; e.cool = LISTENER.cooldown; }
        return;
      }
      if (e.state === 'listen') { if (e.t > 3.2) { e.state = 'roam'; e.t = 0; e.goal = null; } return; }
      let speed = LISTENER.walk, goal = e.goal;
      if ((e.state === 'seek' || e.state === 'hunt') && e.heardAt) {
        goal = e.heardAt; speed = e.state === 'hunt' ? LISTENER.hunt : LISTENER.seek;
        if (Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) < 1) { e.state = 'listen'; e.t = 0; e.heardAt = null; if (env.voice && Math.random() < .5) env.voice('warden', 'growl', e.pos.x, 2.4, e.pos.z, .8); return; }
      } else if (!goal || Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) < 1) {
        // Roam: a slow walk to somewhere it has not been, then stop and listen.
        if (goal) { e.state = 'listen'; e.t = 0; e.goal = null; return; }
        let cx, cz; do { cx = 1 + (Math.random() * (N - 2) | 0); cz = 1 + (Math.random() * (N - 2) | 0); } while (solid(g, cx, cz));
        e.goal = goal = { x: at(cx), z: at(cz) };
      }
      const f = field(g, cellOf(goal.x), cellOf(goal.z)), step = downhill(g, f, e.pos.x, e.pos.z, goal);
      const dx = step.x - e.pos.x, dz = step.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d > .01) {
        const k = Math.min(d, speed * (inWater(e.pos.x, e.pos.z) ? .7 : 1) * dt);
        e.pos.x += dx / d * k; e.pos.z += dz / d * k; resolve(g, e.pos, LISTENER.radius);
        e.yaw = angle(e.yaw, Math.atan2(dx, dz), Math.min(1, dt * 3));
      }
      if (e.voiceT <= 0 && env.voice) { e.voiceT = rand(5, 11); env.voice('warden', e.state === 'roam' ? 'moan' : 'breath', e.pos.x, 2.4, e.pos.z, .7); }
    }
    function updateStills(dt, targets) {
      const viewers = viewersOf(targets), fields = new Map(), speed = STILL.speed * (gate === 1 ? 1.15 : 1);
      for (const s of stills) {
        s.cool = Math.max(0, s.cool - dt);
        if (s.crumbled > 0) { s.crumbled -= dt; if (s.crumbled <= 0) { s.crumbled = 0; s.seen = observed(g, s.pos, viewers, lit, gutter); } continue; }
        const seen = observed(g, s.pos, viewers, lit, gutter); s.seen = seen;
        if (seen) { s.wasSeen = true; continue; }
        // Unseen: toward the nearest survivor, the way the passages go. Each time it was seen and then lost, it takes
        // another pose.
        let best = null, bd = Infinity;
        for (const t of targets) { if (t.hidden) continue; const d = Math.hypot(t.x - s.pos.x, t.z - s.pos.z); if (d < bd) { bd = d; best = t; } }
        if (!best) continue;
        if (s.wasSeen) { s.wasSeen = false; s.pose = (s.pose + 1 + (Math.random() * (POSES - 1) | 0)) % POSES; }
        if (bd < STILL.reach) { if (s.cool <= 0) { s.cool = STILL.cooldown; s.attackN++; s.yaw = Math.atan2(best.x - s.pos.x, best.z - s.pos.z); } continue; }
        const key = cellOf(best.x) + cellOf(best.z) * N; let f = fields.get(key); if (!f) fields.set(key, f = field(g, cellOf(best.x), cellOf(best.z)));
        const step = downhill(g, f, s.pos.x, s.pos.z, { x: best.x, z: best.z }), dx = step.x - s.pos.x, dz = step.z - s.pos.z, d = Math.hypot(dx, dz);
        if (d < .01) continue;
        const k = Math.min(d, speed * dt);
        s.pos.x += dx / d * k; s.pos.z += dz / d * k; resolve(g, s.pos, STILL.radius);
        // Stop short of a body that is already there.
        for (const o of stills) if (o !== s && Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < .7) { s.pos.x -= dx / d * k * .8; s.pos.z -= dz / d * k * .8; }
        s.yaw = Math.atan2(best.x - s.pos.x, best.z - s.pos.z); s.moved += k;
      }
    }
    function updateGutter(dt) {
      gutterT -= dt;
      if (!gutter && gutterT < 1.4 && gutterWarn <= 0) { gutterWarn = 1; }
      if (!gutter && gutterT <= 0) { gutter = true; gutterT = rand(5.5, 8.5); }
      else if (gutter && gutterT <= 0) { gutter = false; gutterWarn = 0; gutterT = gate === 1 ? rand(10, 14) : rand(26, 44); }
    }
    let lastGutter = false, lastWarn = 0;
    function gutterShow() {
      if (gutterWarn && !lastWarn) { whoosh(900, 1.4, .06, 0, 1.2, 120); if (env.voice) { const me = env.local(); if (me) env.voice('shrieker', 'breath', me.x, 1.7, me.z, .7); } }
      if (gutter && !lastGutter) { whoosh(300, .9, .05, 0, .8, 80); env.msg && env.msg('The candles gutter. Something moves in the dark.', 2.2); }
      if (!gutter && lastGutter) tone('sine', 140, 110, .8, .02);
      lastGutter = gutter; lastWarn = gutterWarn;
    }
    function takeRelic(i, by) {
      if (relics[i]) return false;
      relics[i] = true; const r = RELICS[i];
      noise(r.x, r.z, NOISE.relic);
      if (listener && listener.state !== 'down') { listener.heardAt = { x: r.x, z: r.z }; listener.state = 'hunt'; listener.t = 0; }
      const vs = viewersOf(lastTargets); addStill(vs); addStill(vs);
      announceRelic(i);
      return true;
    }
    function announceRelic(i) {
      const n = relics.filter(Boolean).length;
      bell(0, .12); if (env.shake) env.shake(.3);
      if (env.banner) env.banner(n === 3 ? 'ALL THREE RELICS' : `RELIC ${n} OF 3`, { tone: 'objective', kicker: n === 3 ? 'Set them in the bone gate, north' : `You took ${RELICS[i].name}. The dead heard it.`, duration: 3.4 });
      if (env.voice) env.voice('warden', 'howl', RELICS[i].x, 2, RELICS[i].z + 20, 1);
    }
    function startGate() {
      if (gate !== 0 || relics.some(r => !r)) return false;
      gate = 1; release = 0; gutterT = Math.min(gutterT, 6);
      noise(GATE.x, GATE.z + 3, NOISE.gate);
      if (listener && listener.state !== 'down') { listener.heardAt = { x: GATE.x, z: GATE.z + 4 }; listener.state = 'hunt'; listener.t = 0; }
      announceGate();
      return true;
    }
    function announceGate() {
      if (env.banner) env.banner('THE BONE GATE IS RISING', { tone: 'danger', kicker: `${RELEASE} seconds · keep the candles in sight`, duration: 3.6 });
      tone('sawtooth', 55, 40, 3.5, .05); whoosh(160, 3, .06, 0, .7, 60); if (env.shake) env.shake(.5);
    }
    function openGate() {
      gate = 2; g[GATE.cz][GATE.cx] = 0; if (env.gridChanged) env.gridChanged();
      if (env.banner) env.banner('THE GATE IS OPEN', { tone: 'objective', kicker: 'Up, into the garden', duration: 3.4 });
      bell(0, .14); whoosh(200, 1.8, .06, 0, .6, 60);
    }

    /* ---------- every frame ---------- */
    let lastTargets = [], torchK = 1;
    function update(dt, ctx) {
      if (!shown) return;
      clock += dt; frameN++; solidCache = null;
      const targets = ctx.targets || [];
      lastTargets = targets; authoritative = ctx.authoritative !== false; players = ctx.players || 1;
      startDrone();
      if (authoritative) {
        updateGutter(dt);
        // Noise: every survivor's feet and gunshots (a shot is counted from each survivor's own shot tally).
        noiseT -= dt;
        for (const t of targets) {
          const key = t.id || (t.local ? 'me' : 'x'), shots = t.shots || 0, was = shotSeen.has(key) ? shotSeen.get(key) : shots;
          if (shots > was) noise(t.x, t.z, NOISE.shot);
          shotSeen.set(key, shots);
          if (noiseT <= 0) { const r = noiseOf(t); if (r > 0) noise(t.x, t.z, r); }
        }
        if (noiseT <= 0) noiseT = .25;
        updateListener(dt, targets);
        heard.length = 0;
        updateStills(dt, targets);
        if (gate === 1) {
          release += dt;
          if (Math.floor(release / 5) !== Math.floor((release - dt) / 5)) noise(GATE.x, GATE.z + 3, 60);
          if (release >= RELEASE) openGate();
        }
        // More of them wake as the floor goes on: one every 50 s, up to a dozen.
        const cap = 5 + relics.filter(Boolean).length * 2 + (players - 1);
        if (stills.length < Math.min(12, cap) && Math.floor(clock / 50) !== Math.floor((clock - dt) / 50)) addStill(viewersOf(targets));
      } else {
        // A guest: bodies glide to the host's places, except a Still the guest is looking at right now (it never
        // moves where you can see it; it catches up the moment you look away).
        const me = ctx.local, mine = me ? [{ x: me.x, z: me.z, yaw: me.yaw, torch: me.torch }] : [];
        for (const s of stills) {
          const watched = s.crumbled <= 0 && observed(g, s.pos, mine, lit, gutter);
          if (!watched) { const d = Math.hypot(s.tx - s.pos.x, s.tz - s.pos.z); s.moved += d; s.pos.x = s.tx; s.pos.z = s.tz; s.yaw = s.tyaw; }
        }
        if (listener) {
          const e = listener, k = Math.min(1, dt * 10), ahead = e.dead ? 0 : lead(e.age = (e.age || 0) + dt);
          e.pos.x += (e.tx + (e.vx || 0) * ahead - e.pos.x) * k; e.pos.z += (e.tz + (e.vz || 0) * ahead - e.pos.z) * k; e.yaw = angle(e.yaw, e.tyaw, k);
        }
      }
      // Blows land on whoever is in reach when they fall, judged on each survivor's own screen.
      const me = ctx.local;
      for (const s of stills) if (s.attackN !== s.seenAttack) {
        s.seenAttack = s.attackN;
        if (me && Math.hypot(me.x - s.pos.x, me.z - s.pos.z) < STILL.reach + .55) { env.hurt && env.hurt(s, STILL.damage); tone('square', 90, 50, .25, .05); }
        whoosh(700, .3, .05, 0, 2, 200);
      }
      if (listener && listener.attackN !== listener.seenAttack) {
        listener.seenAttack = listener.attackN;
        if (me && Math.hypot(me.x - listener.pos.x, me.z - listener.pos.z) < LISTENER.reach + .5) env.hurt && env.hurt(listener, LISTENER.damage);
      }
      show(dt, ctx);
    }
    function show(dt, ctx) {
      gutterShow(); ambience(dt);
      // Stills: their pose and place; the grind of stone when one has moved unseen nearby.
      scrapeT -= dt;
      for (const s of stills) {
        const f = s.g; f.visible = s.crumbled <= 0;
        f.position.set(s.pos.x, 0, s.pos.z); f.rotation.y = s.yaw;
        if (f.userData.pose !== s.pose) { setPose(f, s.pose, false); f.userData.pose = s.pose; }
        if (s.moved > .4 && scrapeT <= 0) { scrape(s); scrapeT = rand(.35, .7); s.moved = 0; }
      }
      // The Listener.
      const e = listener;
      if (e) {
        e.g.position.set(e.pos.x, 0, e.pos.z); e.g.rotation.y = e.yaw;
        const st = e.state;
        if (e.mixer) {
          play(e, st === 'down' ? 'death' : st === 'attack' ? 'attack' : st === 'listen' || st === 'rise' ? 'idle' : 'walk', st === 'down' || st === 'attack');
          const walk = e.actions.walk; if (walk) walk.timeScale = st === 'hunt' ? 1.9 : st === 'seek' ? 1.25 : .7;
          e.mixer.update(dt);
          // Listening: the head turns and tilts toward where the sound was.
          e.tilt += ((st === 'listen' ? 1 : 0) - e.tilt) * Math.min(1, dt * 3);
          if (e.headBone && e.tilt > .01) { e.headBone.rotation.z += Math.sin(clock * .7) * .5 * e.tilt; e.headBone.rotation.x += .25 * e.tilt; }
        } else {
          e.inner.rotation.x = st === 'down' ? -1.4 : 0; e.inner.position.y = st === 'down' ? .3 : Math.abs(Math.sin(clock * 6)) * (st === 'hunt' ? .06 : .02);
          e.inner.rotation.z = st === 'listen' ? Math.sin(clock * .7) * .2 : 0;
        }
      }
      // Candles: flicker, the warning shiver before they gutter, out while it lasts. The few real lights go to the
      // clusters nearest the viewer.
      const v = ctx.viewer || env.local(), vx = v ? v.x : 0, vz = v ? v.z : 0;
      const shiver = gutterWarn && !gutter ? .5 + .5 * Math.sin(clock * 37) : 1;
      for (const c of candleList) { c.flicker += dt * rand(6, 11); c.lit += ((gutter ? 0 : 1) - c.lit) * Math.min(1, dt * (gutter ? 14 : 2.5)); }
      if (candleFlames) { candleFlames.visible = !gutter || candleList.some(c => c.lit > .1); candleFlames.material.opacity = .95 * (candleList[0] ? candleList[0].lit : 1) * shiver; }
      const near = candleList.map(c => [c, Math.hypot(c.x - vx, c.z - vz)]).sort((a, b) => a[1] - b[1]);
      lights.forEach((l, i) => {
        const pick = near[i]; if (!pick) { l.intensity = 0; return; }
        const c = pick[0]; l.position.set(c.x, c.y + .3, c.z);
        const k = (.75 + .25 * Math.sin(c.flicker) * Math.sin(c.flicker * 2.3)) * c.lit * shiver;
        if (env.setLight) env.setLight(l, 2.6 * k); else l.intensity = 2.6 * k;
      });
      // The torch gutters with them.
      torchK += ((gutter ? .12 : gutterWarn ? .55 + .45 * Math.sin(clock * 31) : 1) - torchK) * Math.min(1, dt * 8);
      // Relics: a slow turn and a warm glow until taken.
      relicMeshes.forEach((m, i) => { const it = m.userData.item; it.visible = !relics[i]; it.rotation.y += dt * .8; it.position.y = 1.15 + Math.sin(clock * 1.6 + i) * .03;
        const l = m.userData.glow; const k = relics[i] ? 0 : .9 + .1 * Math.sin(clock * 3 + i); if (env.setLight) env.setLight(l, k); else l.intensity = k; });
      if (gateMesh) gateMesh.position.y = gate === 2 ? H - .2 : gate === 1 ? (release / RELEASE) * (H - .3) + Math.sin(clock * 40) * .01 : 0;
      if (gate === 1 && Math.floor(clock * 2) !== Math.floor((clock - dt) * 2)) whoosh(120, .5, .025, 0, 2, 70);
      // The hanged sway; the choir turns its heads to whoever is not looking.
      for (const h of hangers) { h.rotation.z = Math.sin(clock * .6 + h.userData.phase) * .05; h.rotation.x = Math.sin(clock * .45 + h.userData.phase * 1.3) * .04; }
      if (v && frameN % 3 === 0) {
        const me = env.local(), viewer = me ? [{ x: me.x, z: me.z, yaw: me.yaw || 0, torch: true }] : [];
        for (const f of choirFigs) {
          if (observed(g, f.position, viewer, lit, gutter)) continue;
          const want = Math.atan2(vx - f.position.x, vz - f.position.z), d = Math.hypot(vx - f.position.x, vz - f.position.z);
          if (d < 18) f.rotation.y = angle(f.rotation.y, want, .35);
        }
      }
      if (waterMesh && waterMesh.material.normalMap) waterMesh.material.normalMap.offset.set(Math.sin(clock * .05) * .2, clock * .01);
    }

    /* ---------- survivors' guns ---------- */
    // Bullets only find the Listener; the Still and the choir are stone, and the game sees them through blocks().
    function trace(o, d, max) {
      const e = listener; if (!e || e.state === 'down' || e.state === 'rise') return null;
      const ox = o.x - e.pos.x, oz = o.z - e.pos.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) return null;
      const r = LISTENER.radius, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c; if (disc < 0) return null;
      let t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
      if (t < 0 || t >= max) return null;
      const y = o.y + d.y * t; if (y < 0 || y > LISTENER.height) return null;
      return { e, distance: t, y, head: y > LISTENER.height * .82 };
    }
    function hit(e, damage, dir) {
      if (!e || e.type !== 'listener' || e.state === 'down') return false;
      e.hitAt = clock;
      if (env.blood) env.blood(e.pos.x, LISTENER.height * .6, e.pos.z, dir, Math.min(2, damage * .5));
      if (!authoritative) { dealt.set(e.id, (dealt.get(e.id) || 0) + damage); return false; }
      return wound(e, damage);
    }
    function wound(e, damage) {
      e.hp -= damage;
      // Pain tells it exactly where you are.
      const me = lastTargets[0]; if (me && e.state !== 'attack') { e.heardAt = { x: me.x, z: me.z }; e.state = 'hunt'; }
      if (e.hp > 0) return false;
      e.state = 'down'; e.t = 0; e.hp = 0; e.dead = true;
      if (env.voice) env.voice('warden', 'death', e.pos.x, 2.2, e.pos.z, 1);
      if (env.msg) env.msg('The Listener falls. It will not stay down.', 2.6);
      return true;
    }
    // The laser burst: the Still in reach crumble to bone for a while; the Listener is cut down.
    function laser(x, z, range) {
      const out = [];
      for (const s of stills) if (s.crumbled <= 0 && Math.hypot(s.pos.x - x, s.pos.z - z) < range && clear(g, x, z, s.pos.x, s.pos.z)) {
        s.crumbled = STILL.reform; if (env.debris) env.debris(s.pos.x, 1, s.pos.z);
      }
      if (listener && listener.state !== 'down' && Math.hypot(listener.pos.x - x, listener.pos.z - z) < range && clear(g, x, z, listener.pos.x, listener.pos.z) && wound(listener, 14)) out.push(listener);
      noise(x, z, NOISE.laser);
      return out;
    }
    function bodyBlocks(from, to, r) {
      const bodies = stills.filter(s => s.crumbled <= 0).map(s => [s.pos, STILL.radius]);
      if (listener && listener.state !== 'down') bodies.push([listener.pos, LISTENER.radius]);
      for (const [p, rr] of bodies) { const min = r + rr * .8, now = Math.hypot(to.x - p.x, to.z - p.z); if (now < min && now < Math.hypot(from.x - p.x, from.z - p.z)) return true; }
      return false;
    }
    // The solid bodies for bullets and sight lines, gathered once a frame (the game asks many times a frame).
    let solidCache = null;
    const solids = () => {
      if (solidCache) return solidCache;
      const out = CHOIR.map(c => ({ x: c.x, z: c.z, r: .34, h: 1.6 }));
      for (const s of stills) if (s.crumbled <= 0) out.push({ x: s.pos.x, z: s.pos.z, r: STILL.radius, h: STILL.height });
      return solidCache = out;
    };
    function frameHead(e) {
      if (!e || e.type !== 'listener' || !e.headBone) return;
      e.g.updateMatrixWorld(true); const head = e.g.userData.head;
      e.g.worldToLocal(e.headBone.getWorldPosition(head.position)); head.position.y += .08; e.g.userData.headHeight = head.position.y;
    }

    /* ---------- co-op ---------- */
    // Host to guests, ten times a second: [gutter, warn, relics bits, gate, release*10, clock*10,
    //   listener [id, x*10, z*10, yaw*100, state, attacks, hp*10] or 0, stills [[id, x*10, z*10, yaw*100, pose, crumbled, attacks]]]
    function frame() {
      const e = listener;
      return [gutter ? 1 : 0, gutterWarn ? 1 : 0, relics.reduce((b, r, i) => b | (r ? 1 << i : 0), 0), gate, Math.round(release * 10), Math.round(clock * 10),
        e ? [e.id, Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), Math.round(e.yaw * 100), STATES.indexOf(e.state), e.attackN, Math.round(e.hp * 10)] : 0,
        stills.slice(0, 16).map(s => [s.id, Math.round(s.pos.x * 10), Math.round(s.pos.z * 10), Math.round(s.yaw * 100), s.pose, s.crumbled > 0 ? 1 : 0, s.attackN])];
    }
    // ts: the host's clock when it sent the frame, in seconds (absent from an older page).
    function apply(data, ts) {
      if (!Array.isArray(data) || data.length < 8 || !Array.isArray(data[7])) return;
      const num = v => Number.isFinite(v) ? v : 0;
      gutter = !!data[0]; gutterWarn = data[1] ? 1 : 0;
      const bits = num(data[2]);
      for (let i = 0; i < 3; i++) { const on = !!(bits & (1 << i)); if (on && !relics[i]) { relics[i] = true; announceRelic(i); } }
      const was = gate; gate = Math.max(0, Math.min(2, num(data[3]) | 0)); release = num(data[4]) / 10;
      if (gate >= 1 && was === 0) announceGate();
      if (gate === 2 && was !== 2) openGate();
      clock = Math.max(clock, num(data[5]) / 10 - 1);
      const L = data[6];
      if (Array.isArray(L) && L.length >= 7 && L.every(Number.isFinite)) {
        if (!listener) spawnListener(L[1] / 10, L[2] / 10, L[0]);
        const e = listener; reckonFrame(e, L[1] / 10, L[2] / 10, ts); e.tx = L[1] / 10; e.tz = L[2] / 10; e.tyaw = L[3] / 100; const st = STATES[L[4]] || 'roam';
        if (st !== e.state) { e.state = st; e.t = 0; e.dead = st === 'down'; if (st === 'down' && clock - e.hitAt < 1.6 && env.onKill) env.onKill(e, false); }
        e.attackN = L[5]; e.hp = L[6] / 10;
      }
      const seen = new Set();
      for (const v of data[7].slice(0, 16)) {
        if (!Array.isArray(v) || v.length < 7 || !v.every(Number.isFinite)) continue;
        seen.add(v[0]);
        let s = stills.find(o => o.id === v[0]);
        if (!s) { s = spawnStill({ x: v[1] / 10, z: v[2] / 10 }, v[0]); s.seenAttack = v[6]; }
        s.tx = v[1] / 10; s.tz = v[2] / 10; s.tyaw = v[3] / 100; s.pose = Math.max(0, Math.min(POSES - 1, v[4] | 0)); s.crumbled = v[5] ? 1 : 0; s.attackN = v[6];
      }
      for (let i = stills.length - 1; i >= 0; i--) if (!seen.has(stills[i].id)) { group.remove(stills[i].g); stills.splice(i, 1); }
    }
    function report() {
      if (!dealt.size) return null;
      return [...dealt].slice(-8).map(([id, total]) => [id, Math.round(total * 10)]);
    }
    function applyHits(peer, list) {
      if (!Array.isArray(list)) return;
      let done = applied.get(peer); if (!done) applied.set(peer, done = new Map());
      for (const v of list.slice(0, 8)) {
        if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1])) continue;
        const total = v[1] / 10, extra = Math.min(30, total - (done.get(v[0]) || 0)); if (extra <= 0) continue;
        done.set(v[0], total);
        if (listener && listener.id === v[0] && listener.state !== 'down') wound(listener, extra);
      }
    }

    /* ---------- on and off ---------- */
    function clearEnemies() {
      for (const s of stills) group.remove(s.g); stills.length = 0; solidCache = null;
      if (listener) { group.remove(listener.g); listener = null; }
    }
    // from: 'start' (down the stair from The Eclipse) or 'back' (down again from the garden: the gate stands open and
    // the relics are gone from their stands).
    function build(worldSeed, from = 'start') {
      clearEnemies(); stopSound();
      seed = worldSeed | 0 || 1; entered = from;
      g = grid(); relics = [false, false, false]; gate = 0; release = 0; gutter = false; gutterWarn = 0; gutterT = rand(34, 46); clock = 0; nextId = 1;
      dealt.clear(); applied.clear(); shotSeen.clear(); heard.length = 0;
      if (!arch.children.length) architecture();
      if (from === 'back') { relics = [true, true, true]; gate = 2; g[GATE.cz][GATE.cx] = 0; }
      // The Listener starts in the far west, listening; four of the Still wait in the niches, one in the choir.
      if (authoritativeBuild()) {
        spawnListener(at(4), at(15));
        for (const i of [0, 1, 4, 5]) spawnStill({ x: NICHES[i].x, z: NICHES[i].z });
        spawnStill({ x: at(17) + .1, z: at(16) + .2 });
        if (from === 'back') for (const i of [12, 13]) spawnStill({ x: NICHES[i].x, z: NICHES[i].z });
      }
      load();
      return g;
    }
    let guestBuild = false;
    const authoritativeBuild = () => !guestBuild;
    function setShown(on) {
      if (on === shown) return;
      shown = on;
      if (on) scene.add(group); else { scene.remove(group); stopSound(); }
    }
    const status = () => ({ relics: relics.filter(Boolean).length, gate, release, left: Math.max(0, Math.ceil(RELEASE - release)), gutter, warn: !!gutterWarn,
      listener: listener ? listener.state : 'none', stills: stills.length, entered });

    return {
      load, build, update, trace, hit, laser, bodyBlocks, frameHead, frame, apply, report, applyHits, clearEnemies, stopSound,
      show: () => setShown(true), hide: () => setShown(false),
      // A guest builds without creatures: they arrive with the host's first frame.
      guest(on) { guestBuild = !!on; },
      grid: () => g,
      resolve: (p, r) => resolve(g, p, r, CHOIR.map(c => ({ x: c.x, z: c.z, r: .34 }))),
      blocks: (x, y, z) => blocks(g, x, y, z, solids()),
      // Walking in the drowned crypt: slower, and loud.
      wade: p => inWater(p.x, p.z) ? .72 : 1,
      noise,
      // Which relic (index) a survivor at p could take now, or -1. slack: how much further a partner may seem.
      relicAt(p, slack = 0) { for (const r of RELICS) if (!relics[r.id] && canTake(r, p, slack)) return r.id; return -1; },
      take(i) { return authoritative ? takeRelic(i) : false; },
      canStart: (p, slack = 0) => gate === 0 && relics.every(Boolean) && atGate(p, slack),
      atGate: (p, slack = 0) => atGate(p, slack),
      start: () => authoritative ? startGate() : false,
      leaving: p => leaving(p, gate === 2),
      enemies: () => [...stills.filter(s => s.crumbled <= 0), ...(listener && !listener.dead ? [listener] : [])],
      status,
      get torch() { return torchK; },
      get gutter() { return gutter; },
      get gateOpen() { return gate === 2; },
      get loaded() { return !!rig || !loading; },
      get relics() { return relics.slice(); },
      get shown() { return shown; }
    };
  }

  return Object.freeze({
    N, CELL, H, MAP, GATE, START, BACK_ENTRY, WATER, RELICS, RELEASE, NOISE, SIGHT, STILL, LISTENER, CHOIR, NICHES, CANDLES, HANGING, STATES,
    grid, cellOf, solid, inWater, resolve, blocks, clear, field, pathMetres, downhill, noiseOf, observed, leaving, canTake, atGate, create
  });
});
