// The Hollow: the three holy lands of Helion. The Kneeling Multitude: thousands turned to salt in ordered ranks, facing the
// sun. The Thousand Columns: halls, courts and fallen forests of white columns. The Garden of Hours: sundials from the knee
// to twelve metres, all of one mind, for the sun stands still.
//
// What runs on over a block's border (ranks, aisles, the columns' grid, the ways) is worked out in world metres, so there is
// never a jump; what stands once in a block (a priest, a pool, a great dial) is one of several plans, and neighbours never
// have the same. Pure rules: it runs in node, in the worker and in the game. Contract: docs/ECLIPSE_PLAIN.md, docs/HELION.md.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowHelion);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const { hash, noise, PARTS } = P, SIDE = P.BLOCK, HALF = SIDE / 2, PI = Math.PI, TAU = PI * 2;
  const mod = (a, n) => ((a % n) + n) % n, clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

  /* ================================================================ tools of the trade */
  const MOST = 500, KINDS = 24;                      // things in a block, kinds of things (each is a draw)
  // Metres from the middle of the avenue that belong to the statues and columns along it (core.js): widest where its great
  // ones stand; north of the Wheel only its lanterns.
  const avenue = Z => Z > 256 ? 17 : Z > 96 ? 21.6 : Z > -96 ? 21 : 9.6;
  // The story's places keep their ground whether or not a landmark stands there yet.
  let claims = null;
  const claimed = () => claims || (claims = Object.values(P.PLACES).filter(p => p.r > 10 && !P.LANDMARKS.some(l => Math.hypot(l.x - p.x, l.z - p.z) < 40)));

  // One block at work: what is spoken for (zones), how much stands there, what may still burn.
  class Yard {
    constructor(b, lamps = 7) {
      this.b = b; this.zones = []; this.dead = []; this.kinds = new Set(); this.count = 0; this.lamps = lamps; this.most = MOST;
      this.prize = b.chance(.24);                    // about one block in five hides something worth the walk
      const near = (p, r) => Math.hypot(p.x - b.x0 - HALF, p.z - b.z0 - HALF) < (p.r || r) + 92;
      this.mine = claimed().filter(p => near(p)); this.statues = (P.STATUES || []).filter(p => near(p, 4)); this.slabs = (P.SLABS || []).concat(P.PADS || []).filter(p => near(p, 6));
      this.avenue = b.x0 === 0 || b.x0 === -SIDE;    // the avenue runs along this block's edge ...
      this.core = this.avenue && b.z0 >= -512 && b.z0 < 512;   // ... and here statues line it
      this.side = b.x0 < 0 ? -1 : 1; this.heart = [HALF, HALF];
    }
    // Room for a disc off the roads, the places of the story, the landmarks and the avenue's own dress?
    open(x, z, r, verge = 1.2) {
      const b = this.b, X = b.x0 + x, Z = b.z0 + z;
      if (this.core && Math.abs(X) < avenue(Z) + r) return false;
      for (const p of this.mine) if (Math.hypot(p.x - X, p.z - Z) < p.r + r) return false;
      for (const p of this.statues) if (Math.hypot(p.x - X, p.z - Z) < 2.4 + r) return false;
      for (const p of this.slabs) if (Math.hypot(p.x - X, p.z - Z) < (p.wide || 4) + 1.5 + r) return false;
      return b.free(x, z, r, verge);
    }
    inside(x, z, r = 0) { return x >= r && z >= r && x < SIDE - r && z < SIDE - r; }
    // zones: discs [x, z, r] and boxes [x, z, 0, hx, hz], in the block's metres.
    clear(x, z, r) {
      for (const q of this.zones) if (q[2] ? (q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + r) ** 2 : Math.abs(x - q[0]) < q[3] + r && Math.abs(z - q[1]) < q[4] + r) return false;
      return true;
    }
    keep(x, z, r) { this.zones.push([x, z, r]); }
    keepBox(x, z, hx, hz) { this.zones.push([x, z, 0, hx, hz]); }
    may(name) { return this.count < this.most && (this.kinds.has(name) || this.kinds.size < KINDS); }
    // set: puts a thing down whatever stands there. add: the same, but never on a road or another's ground. put: only where
    // it is free, and keeps the ground for it (r: how much; else the part's own).
    set(name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) {
      if (!this.may(name) || !this.inside(x, z)) return false;
      this.kinds.add(name); this.count++; this.b.add(name, x, z, yaw, s, y, tx, tz); return true;
    }
    add(name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0) { return this.open(x, z, Math.max(.3, PARTS.get(name).reach * s * .9), .8) && this.set(name, x, z, yaw, s, y, tx, tz); }
    put(name, x, z, yaw = 0, s = 1, y = 0, tx = 0, tz = 0, r) {
      r = r ?? Math.max(.4, PARTS.get(name).keep * s); if (!this.clear(x, z, r) || !this.open(x, z, r) || !this.set(name, x, z, yaw, s, y, tx, tz)) return false;
      this.keep(x, z, r); return true;
    }
    // A lamp, if this block may still have one: P.lantern with the same care.
    lantern(name, x, z, yaw = 0, y = 0, more = {}) {
      const lit = name + '_lit', fresh = (this.kinds.has(name) ? 0 : 1) + (this.kinds.has(lit) || more.dead ? 0 : 1), r = more.r ?? Math.max(.4, PARTS.get(name).keep);
      if (this.lamps <= 0 && !more.dead || this.kinds.size + fresh > KINDS || !this.inside(x, z) || !more.over && !this.clear(x, z, r) || !this.open(x, z, r)) return false;
      this.kinds.add(name); if (!more.dead) { this.kinds.add(lit); this.lamps--; } this.count++;
      P.lantern(this.b, name, x, z, yaw, y, more); this.keep(x, z, r); return true;
    }
    // The bronze burner of the temples: coals under a lid (parts-temple.js says where the fire is).
    burner(x, z, s = 1, more = {}) {
      if (!this.put('temple_burner', x, z, this.b.rnd() * TAU, s)) return false; if (this.lamps <= 0) return true; this.lamps--;
      this.b.lamp(x, 1.95 * s, z, [1, .45, .14], 1.6 * s, { reach: 13, power: 1.7, live: .6, group: P.lampGroup(this.b.x0 + x, this.b.z0 + z), ...more }); return true;
    }
    // The dead climb out here, if in the end nothing stands on it.
    grave(x, z) { if (this.inside(x, z, 1)) this.dead.push([x, z]); }
    loot(x, z) {
      if (!this.prize || !this.inside(x, z, 1) || !this.open(x, z, .5, .3)) return; this.prize = false;
      const k = this.b.rnd(); this.b.loot(k < .52 ? 'ammo' : k < .84 ? 'med' : 'cells', x, z);
    }
    // Which of the graves offered are open: well apart, off the roads, and at least a few in every block.
    finish(least = 8, most = 16) {
      const b = this.b, out = [], good = (x, z, zones) => this.open(x, z, .6, .4) && (!zones || this.clear(x, z, 1.2)) && !out.some(g => (g[0] - x) ** 2 + (g[1] - z) ** 2 < 22);
      const n = this.dead.length, from = Math.floor(b.rnd() * n);
      for (let i = 0; i < n && out.length < most; i++) { const g = this.dead[(from + i * 7) % n]; if (good(g[0], g[1], false)) out.push(g); }
      for (let i = 0; i < 120 && out.length < least; i++) { const x = b.rand(4, SIDE - 4), z = b.rand(4, SIDE - 4); if (good(x, z, true)) out.push([x, z]); }
      for (const g of out) b.grave(g[0], g[1]);
    }
  }
  const spread = (b, v) => (b.rnd() + b.rnd() - 1) * v;                       // -v..v, mostly near nothing
  // Which of n plans a block follows: never the one of any of its eight neighbours (n of 5 and more).
  const planOf = (b, n, salt) => mod(b.bx + b.bz * 2 + Math.floor(hash(0, 0, salt, b.seed) * n), n);
  // A floor laid square: strips side by side, for a strip's ends are round.
  function floor(b, x0, z0, x1, z1, ch = 'paved', v = 1, soft = .16) {
    const w = x1 - x0, d = z1 - z0, half = Math.min(5, w / 2, d / 2), n = Math.max(1, Math.ceil(Math.min(w, d) / 8));
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? .5 : i / (n - 1);
      if (w > d) { const z = z0 + half + (d - 2 * half) * k; b.strip(ch, x0 + half * .7, z, x1 - half * .7, z, half, v, soft); } else { const x = x0 + half + (w - 2 * half) * k; b.strip(ch, x, z0 + half * .7, x, z1 - half * .7, half, v, soft); }
    }
  }

  // Where in the block a court of 2 hx by 2 hz metres finds room, off roads and landmarks, as near as may be to (x, z) (by
  // default the block's middle) and on the grid of `step` world metres: [x, z] or null.
  function room(y, hx, hz, { x: wx = HALF, z: wz = HALF, step = 5 } = {}) {
    const { x0, z0 } = y.b, r = Math.min(hx, hz), long = Math.max(hx, hz) - r, list = [], lo = v => Math.ceil(v / step) * step;
    for (let X = lo(x0 + hx - 6); X <= x0 + SIDE - hx + 6; X += step) for (let Z = lo(z0 + hz - 6); Z <= z0 + SIDE - hz + 6; Z += step) list.push([X - x0, Z - z0]);
    list.sort((a, b) => (a[0] - wx) ** 2 + (a[1] - wz) ** 2 - (b[0] - wx) ** 2 - (b[1] - wz) ** 2);
    const n = Math.ceil(long / r) || 0;
    find: for (const [x, z] of list) { for (let k = -n; k <= n; k++) { const d = n ? k / n * long : 0; const px = x + (hx > hz ? d : 0), pz = z + (hx > hz ? 0 : d); if (!y.clear(px, pz, r) || !y.open(px, pz, r, .5)) continue find; } return [x, z]; }
    return null;
  }

  /* ================================================================ The Kneeling Multitude */
  // Files of people stand between aisles that all run to the sun: an aisle every FILE metres (x = k * FILE in the world, 3.2 m
  // clear), rows every ROW metres, and after every RANKS - 1 rows a way across, 4.8 m clear. A company is what stands between
  // two aisles and two ways: seven rows of three things or two. Ranks, gaps, drifts and empty companies come from the world's
  // own numbers, so that a company on a border is drawn alike from both sides.
  const FILE = 9.6, ROW = 2.9, RANKS = 8, COMPANY = ROW * RANKS;
  const FOLK = ['kneel_a', 'kneel_a', 'kneel_a', 'kneel_c', 'kneel_c', 'kneel_b', 'kneel_e', 'kneel_e', 'kneel_d', 'kneel_g', 'kneel_h', 'kneel_f', 'kneel_a', 'kneel_b'];
  const CORE_FOLK = ['kneel_a', 'kneel_e', 'kneel_a', 'kneel_e', 'kneel_d', 'kneel_c'];   // (along the avenue, where all else there is is in view too: fewer kinds, each drawn in one go)
  // How deep the salt has drifted here, 0 to 1: long tongues that lie north and south, as the wind does.
  const drift = (X, Z, seed) => clamp01((noise(X / 34, Z / 62, 811, seed) * .72 + noise(X / 13, Z / 21, 812, seed) * .28 - .6) / .2);
  // Is this file left open as a processional way (12 m wide), all the way through?
  const street = (g, seed) => { const k = g < 0 ? -1 - g : g; return k > 5 && hash(g, 0, 813, seed) < .09; };

  // How sure a company is to be there: all of them along the avenue, then fewer (at the gate and behind the altar, where the
  // avenue's own crowd is thin and there is room in the budget, hardly fewer). Elsewhere they kneel in hosts, company beside
  // company with bare salt between one host and the next, and always round the one thing a block has (y.heart).
  function fullness(y, X, Z, seed) {
    const n = noise(X / 85, Z / 85, 814, seed) - .5; if (y.core) { const end = Z < -192 || Z > 384; return Math.max(end ? .7 : .42, 1.3 - Math.max(0, Math.abs(X) - 34) / (end ? 80 : 40)) + n * .7; }
    const [hx, hz] = y.heart, d = Math.hypot(X - y.b.x0 - hx, Z - y.b.z0 - hz);
    return Math.max(.34 + n * 5.2, 1.5 - d / 34);
  }
  const ROOMY = 440;                                 // things a block's host may come to, its hollows and lights not counted
  function multitude(y) {
    const b = y.b, { seed, x0, z0 } = b, mats = []; let awake = b.chance(.5) ? Math.floor(b.rnd() * 60) : -1, easy = false;
    const stand = (j, X, Z, name) => {
      const x = X - x0, z = Z - z0; if (x < 0 || z < 0 || x >= SIDE || z >= SIDE) return;
      const h = hash(Math.round(X * 4), j, 815, seed), row = name === 'kneel_row'; if (!easy && (!y.clear(x, z, row ? 1.6 : .5) || !y.open(x, z, row ? 1.55 : .55))) return;
      if (!row && h < .055) { mats.push([x, z, h]); return; }                   // someone got up and left
      const d = drift(X, Z, seed), q = hash(j, Math.round(X * 4), 816, seed), s = row ? .9 + q * .22 : .94 + q * .14;
      if (!row && --awake === -1) name = 'one_awake';
      y.set(name, x, z, PI + (q - .5) * (row ? .05 : .24), s, -.06 * q - d * (row ? .5 : .62), (h - .5) * .06, (q - .5) * .05);
    };
    const g0 = Math.floor(x0 / FILE), g1 = Math.floor((x0 + SIDE) / FILE), c0 = Math.floor(z0 / COMPANY), c1 = Math.floor((z0 + SIDE) / COMPANY), host = []; let sum = 0;
    for (let g = g0; g <= g1; g++) if (!street(g, seed)) for (let c = c0; c <= c1; c++) {
      const cx = (g + .5) * FILE, cz = (c + .5) * COMPANY, h = hash(g, c, 817, seed), sure = fullness(y, cx, cz, seed); if (h > sure) continue;
      // How it is made up: of single people where one passes close by, of grown-together fives behind; and where one sees only
      // heads over heads, with every other rank left out.
      const close = y.core && Math.abs(cx) < 30, u = hash(c, g, 818, seed), kind = close || u < .32 ? 1 : 0, inX = Math.max(0, Math.min(1, (Math.min(cx + 3.2, x0 + SIDE) - Math.max(cx - 3.2, x0)) / 6.4)), inZ = Math.max(0, (Math.min(cz + 11, z0 + SIDE) - Math.max(cz - 11, z0)) / 22);
      const q = { g, c, cx, cz, close, kind, u: close ? 2 : u, step: !close && u > (y.core && Math.abs(cx) < 45 ? .7 : .3) ? 2 : 1, ragged: h > sure - .15, n: (kind ? 3.2 : 2.35) * 7 * inX * inZ };
      host.push(q); sum += q.n / q.step;
    }
    // Too many for one block: ranks are left out, here two of three, until there is room for all.
    for (const step of [2, 3]) for (const q of host.slice().sort((a, c) => a.u - c.u)) if (sum > ROOMY && q.step < step && !q.close) { sum += q.n / step - q.n / q.step; q.step = step; }
    for (const { g, c, cx, cz, kind, step, ragged } of host) {
      easy = y.open(cx - x0, cz - z0, 11.4) && y.clear(cx - x0, cz - z0, 11.4);
      for (let rank = 1; rank < RANKS; rank += step) {
        const j = c * RANKS + rank, Z = j * ROW, t = hash(j, g, 819, seed), folk = y.core ? CORE_FOLK : FOLK, pick = i => folk[Math.floor(hash(j * 3 + i, g, 820, seed) * folk.length)];
        if (ragged && t < .3) continue;
        if (kind === 0 && t < .62) { stand(j, cx - 1.56, Z, 'kneel_row'); stand(j, cx + 1.56, Z, 'kneel_row'); }
        else if (kind === 0 && t < .82) { const f = t < .72 ? 1 : -1; stand(j, cx + f * 1.56, Z, 'kneel_row'); stand(j, cx - f * .95, Z, pick(2)); stand(j, cx - f * 2.85, Z, pick(3)); }
        else if (kind === 1 && t > .62) for (let i = 0; i < 4; i++) stand(j, cx - 2.85 + i * 1.9, Z, pick(i));
        else { stand(j, cx - 2.75, Z, pick(0)); stand(j, cx, Z, 'kneel_row'); stand(j, cx + 2.75, Z, pick(1)); }
      }
    }
    // What the ones who left have left: a hollow in the salt, a mat, and now and then the way they went.
    mats.sort((a, c) => a[2] - c[2]);
    mats.forEach(([x, z, h], i) => {
      if (i > 11) return; b.paint('mud', x, z, 1.5, .85, .8);
      if (i < 5) y.add('prayer_mat', x, z, PI + (h * 18 - .5) * .3, 1, .02); else if (i === 5 && !y.core) y.add('sandals', x + .3, z + .6, h * 90);
      if (i === 0) trail(y, x, z);
    });
    // The ways: trodden, and paler where salt has blown over them; the dead come up through them.
    for (let g = g0; g <= g1 + 1; g++) {
      const X = g * FILE; if (y.core && Math.abs(X) < 9) continue; const worn = noise(X / 40, z0 / 128, 821, seed);
      if (worn > .3) { b.strip('salt', X - x0, -4, X - x0, SIDE + 4, 1.8, .42 - worn * .4, .8, true); b.strip('track', X - x0, -4, X - x0, SIDE + 4, 1.9, .45 + worn * .4, .7); }
      for (let c = c0; c <= c1 + 1; c++) { const z = c * COMPANY - z0; if ((g + c) % 2) y.grave(X - x0, z + spread(b, 6)); }
      if (street(g, seed)) b.strip('paved', X + FILE / 2 - x0, -4, X + FILE / 2 - x0, SIDE + 4, 3.2, .8, .3);
    }
    for (let c = c0; c <= c1 + 1; c++) { const X0 = y.core ? (y.side > 0 ? 20 : -4) : -4, X1 = y.core ? (y.side > 0 ? SIDE + 4 : SIDE - 20) : SIDE + 4; b.strip('salt', X0, c * COMPANY - z0, X1, c * COMPANY - z0, 2.4, .18, .8, true); b.strip('track', X0, c * COMPANY - z0, X1, c * COMPANY - z0, 2.6, .7, .7); }
  }
  // Footprints: from a hollow among the ranks to the nearest aisle and south along it, away from the sun; where they end,
  // who made them still crawls, or only the salt is broken.
  function trail(y, x, z) {
    const b = y.b, X = b.x0 + x, ax = Math.round(X / FILE) * FILE - b.x0; let px = x, pz = z + .4; const step = (nx, nz) => { b.strip('mud', px, pz, nx, nz, 1.05, .95, .8); px = nx; pz = nz; };
    step((x + ax) / 2, z + 1.4); step(ax + spread(b, .4), z + 3.6); const n = 3 + Math.floor(b.rnd() * 4);
    for (let i = 0; i < n; i++) step(ax + spread(b, 1), pz + 4.4);
    if (y.inside(px, pz + 1.4, 2) && y.clear(px, pz + 1.2, 1)) { if (y.add('dead_crawl', px, pz + 1.2, spread(b, .4))) { y.keep(px, pz + 1.2, 1.2); y.loot(px + 1, pz + 2.6); } }
  }
  // The crossing of an aisle and a way nearest to a place in the block.
  const crossing = (b, x, z) => [Math.round((b.x0 + x) / FILE) * FILE - b.x0, Math.round((b.z0 + z) / COMPANY) * COMPANY - b.z0];
  // Where in a kneeling block its one thing stands: at the crossing of an aisle and a way that has free ground about it; by the
  // avenue in sight of it, elsewhere near the middle. null: this block has no room for one.
  function focus(y) {
    const b = y.b, wx = y.core ? (y.side > 0 ? b.rand(36, 56) : SIDE - b.rand(36, 56)) : b.rand(42, 86), wz = b.rand(38, 90); let best = null, near = 1e9;
    for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) {
      const [x, z] = crossing(b, 26 + i * FILE, 24 + k * COMPANY), d = (x - wx) ** 2 + (z - wz) ** 2; if (d < near && y.inside(x, z, 14) && y.open(x, z, 10)) { near = d; best = [x, z]; }
    }
    if (best) y.heart = best; return best;
  }

  const KNEELING = [
    // The priest stands with his back to the sun, and they have bent lower before him than anywhere.
    function priest(y, x, z) {
      const b = y.b; y.set('priest_giant', x, z - 5, spread(b, .1), b.rand(.95, 1.1)); y.keep(x, z - 5, 3.2); y.keepBox(x, z + 3, 8.4, 6.4);
      for (const f of [-1, 1]) if (!y.lantern('salt_candles', x + f * 2.1, z - 1.3, f, 0, { over: true })) break;
      y.set('votives_b', x, z - 1.1, 0); y.loot(x + 3.4, z - 4);
      for (let r = 0; r < 4; r++) for (let i = -3; i <= 3; i++) if (i && (r > 0 || Math.abs(i) > 1) && b.chance(.86)) y.set('kneel_b', x + i * 2.1 + spread(b, .12), z + 1.4 + r * 2.4, PI + Math.atan2(i * 2.1, r * 2.4 + 6) * .7 + spread(b, .1), b.rand(.94, 1.06), -b.rnd() * .06);
      floor(b, x - 9, z - 9, x + 9, z + 10, 'paved', .9, .3);
    },
    // A god's head came down among them. Nobody looked round.
    function head(y, x, z) {
      const b = y.b; y.set('fallen_head', x, z, b.pick([-.7, .6, 2.6]) + spread(b, .3), b.rand(1.25, 1.5), -.15, .1, spread(b, .16)); y.keep(x, z, 5.4);
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + b.rnd() * .5, r = b.rand(4.4, 8); y.put(k % 3 ? 'rubble_s' : 'rubble_m', x + Math.sin(a) * r * 1.4, z + Math.cos(a) * r, b.rnd() * TAU, b.rand(.8, 1.2), 0, 0, 0, .5); }
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + b.rnd(), r = b.rand(8, 14); b.strip('mud', x, z, x + Math.sin(a) * r, z + Math.cos(a) * r, 1.3, .9, .9); }
      y.lantern('votives_a', x + 2.6, z + 3.6, 0, 0, { over: true }); y.loot(x - 3.2, z + 3.4);
    },
    // The salt came over them from the south and stayed: a corner of the host is under it to the chin.
    function buried(y, x, z) {
      const b = y.b, f = b.pick([-1, 1]);
      for (let k = 0; k < 6; k++) { const px = x + f * (k * 5.2 - 13) + spread(b, 1.5), pz = z + (k % 2 ? 4.5 : -3.6) + spread(b, 1.4); if (y.inside(px, pz, 5) && y.open(px, pz, 4)) { y.set('arena_salt', px, pz, spread(b, .5), b.rand(.8, 1.25), -.12); y.keep(px, pz, 2.6); b.paint('salt', px, pz, 9, 1, .8); } }
      y.put('hand_reaching', x + f * 1.4, z + 9.4, PI + spread(b, .5), 1.2, -.3); y.put('hand_reaching', x - f * 9.6, z - 8, PI + spread(b, .7), 1, -.6);
      y.lantern('salt_candles', x + f * 2.8, z + 10.2, 0); y.loot(x - f * 4, z + 10.6);
    },
    // A court nobody kneels in: a basin of brine, the sun's slabs round it, a fire.
    function court(y, x, z) {
      const b = y.b; y.set('temple_basin', x, z, b.rnd() * TAU); y.keep(x, z, 10.4); floor(b, x - 10.5, z - 10.5, x + 10.5, z + 10.5, 'paved', 1, .2); b.paint('wet', x, z, 4.4, .8, .7);
      for (let k = 0; k < 7; k++) { const a = PI + (k - 3) * .62; if (b.chance(.88)) y.set('stele_sun', x + Math.sin(a) * 8.6, z + Math.cos(a) * 8.6, a + PI + spread(b, .1), b.rand(.95, 1.1), -b.rnd() * .2, spread(b, .08), spread(b, .08)); }
      for (const f of [-1, 1]) { const at = [x + f * 5.4, z + 4.8]; y.zones.pop(); y.burner(at[0], at[1]); y.keep(x, z, 10.4); } y.loot(x + 4.2, z - 4.4);
    },
    // They were still coming when it happened: litters and lights on their way to the front.
    function procession(y, x) {
      const b = y.b, way = b.rand(-10, 4); y.keepBox(x, HALF, 4.9, HALF); b.strip('paved', x, -4, x, SIDE + 4, 4, .95, .25);
      for (let k = 0; k < 8; k++) {
        const z = k * 15.6 + way + 8, side = k % 2 ? 1 : -1; if (!y.inside(x, z, 2)) continue;
        if (k % 4 !== 3 && y.open(x - side * .9, z, 2)) y.set('dead_litter', x - side * .9, z, PI + spread(b, .12), b.rand(.96, 1.05));
        if (k % 2 === 0 && y.open(x + side * 4.4, z + 4, .6)) y.set('banner_pole', x + side * 4.4, z + 4, side > 0 ? 0 : PI, 1, -.1, spread(b, .07), spread(b, .09));
        else y.lantern('lantern_post', x + side * 4.3, z + 4, side > 0 ? -PI / 2 : PI / 2, 0, { over: true, dead: b.chance(.35) });
        if (k === 3 && y.open(x, z, 1)) y.set('dead_sentry', x + .6, z, PI + spread(b, .3)); if (k === 5) y.loot(x - side * 2.6, z + 3);
        y.grave(x + side * 1.5, z + 7.6);
      }
    },
    // Hands of something far larger, in the ranks as if they had their place there.
    function hands(y, x, z) {
      const b = y.b, n = 5 + Math.floor(b.rnd() * 3);
      for (let k = 0; k < n; k++) { const a = (k / (n - 1) - .5) * 2.5, r = 7 + (k % 2) * 1.2; y.put('hand_reaching', x + Math.sin(a) * r, z + 3 - Math.cos(a) * r, -a + spread(b, .3), b.rand(1.5, 2.1), -b.rand(.1, .7), spread(b, .15), spread(b, .15)); }
      y.keep(x, z, 6.6); b.paint('mud', x, z, 8, .9, .7); y.set('dead_seated', x, z + .4, PI + spread(b, .2)); y.lantern('votives_a', x - 1, z - 1.2, 0, 0, { over: true }); y.lantern('votives_a', x + 1.2, z + 1.6, 1, 0, { over: true }); y.loot(x + 1.8, z - .8);
    }
  ];
  P.land('kneeling', {
    name: 'The Kneeling Multitude',
    ground: { salt: .62, sand: .5, mud: .16, track: .06, wet: .04 },
    make(b) {
      const y = new Yard(b), at = focus(y); if (at) KNEELING[planOf(b, KNEELING.length, 801)](y, at[0], at[1]);
      // Lights set down between them where a place is free; along the avenue in sight of it.
      for (let k = 0; k < 14 && y.lamps > 1; k++) {
        const [x, z] = crossing(b, b.rand(4, SIDE - 4), b.rand(4, SIDE - 4)), f = b.pick([-1, 1]), px = x + f * 1.05, pz = z + b.pick([4, 9.6, 15.4]) + spread(b, .5);
        if (y.core && Math.abs(b.x0 + px) > 62 && k < 9) continue; y.lantern(y.core || b.chance(.6) ? 'salt_candles' : 'votives_a', px, pz, b.rnd() * TAU, 0, { r: .7 });
      }
      multitude(y);
      // One of the dead stands where all kneel.
      if (b.chance(.6)) { const [x, z] = crossing(b, b.rand(24, 104), b.rand(20, 108)); y.put('dead_sentry', x + spread(b, .8), z + spread(b, 1.4), PI + spread(b, .8)); }
      y.finish(9, 16);
    }
  });

  /* ================================================================ The Thousand Columns */
  // Columns stand on a grid of 5 m in the world (the second order on one of 7), so that a row goes on where the next block has
  // one too. What time and the water did to them is the country's: whole halls stand, then a stretch lies in its drums. The
  // state of a column is a matter of its place alone, so a beam knows whether both its ends still stand.
  const WHOLE = 0, BROKEN = 1, STUMP = 2, GONE = 3;
  const ruin = (X, Z, seed) => noise(X / 48, Z / 48, 831, seed) * .72 + noise(X / 14, Z / 14, 832, seed) * .28;
  function stateOf(X, Z, seed, worse = 0) {
    const r = ruin(X, Z, seed) + worse, h = hash(Math.round(X * 2), Math.round(Z * 2), 833, seed);
    if (r < .56) return h < .95 ? WHOLE : BROKEN; if (r < .7) return h < .5 ? WHOLE : h < .74 ? BROKEN : h < .92 ? STUMP : GONE;
    return h < .16 ? WHOLE : h < .36 ? BROKEN : h < .72 ? STUMP : GONE;
  }
  // One column, whatever is left of it. big: of the second order. Returns its state.
  function column(y, x, z, { big = false, worse = 0 } = {}) {
    const b = y.b, st = stateOf(b.x0 + x, b.z0 + z, b.seed, worse); if (st === GONE || !y.open(x, z, big ? 1.5 : 1, 1) || !y.clear(x, z, big ? 1.4 : .9)) return GONE;
    const a = hash(Math.round(x * 2), Math.round(z * 2), 834, b.seed) * TAU, lean = st === WHOLE ? 0 : .05, tx = Math.sin(a * 7) * lean, tz = Math.cos(a * 5) * lean;
    if (st === WHOLE) y.set(big ? 'column_b' : 'column_a', x, z, a); else y.set(st === BROKEN ? 'column_a_broken' : 'column_a_stump', x, z, a, big ? 1.5 : 1, -.05, tx, tz);
    y.keep(x, z, big ? 1.3 : .8); return st;
  }
  // A row of them from (x0, z0) to (x1, z1), n paces of the grid; beams: how likely one still lies over two that stand.
  function row(y, xa, za, xb, zb, { big = false, beams = 0, worse = 0, pitch = big ? 7 : 5, skip } = {}) {
    const n = Math.round(Math.hypot(xb - xa, zb - za) / pitch), dx = (xb - xa) / (n || 1), dz = (zb - za) / (n || 1), b = y.b; let last = GONE;
    for (let i = 0; i <= n; i++) {
      const x = xa + dx * i, z = za + dz * i, st = skip && skip(i, n) ? GONE : column(y, x, z, { big, worse });
      if (i && last === WHOLE && st === WHOLE && beams && hash(Math.round((b.x0 + x) * 2), Math.round((b.z0 + z) * 2), 835, b.seed) < beams) y.set('temple_architrave', x - dx / 2, z - dz / 2, Math.abs(dx) > Math.abs(dz) ? 0 : PI / 2, big ? 1.4 : 1, big ? 13 : 9);
      last = st;
    }
  }
  // What came down: drums, capitals, blocks, thicker where the ruin is worse, and salt on the lee side.
  function litter(y, x0, z0, x1, z1, n) {
    const b = y.b;
    for (let i = 0; i < n; i++) {
      const x = b.rand(x0, x1), z = b.rand(z0, z1), r = ruin(b.x0 + x, b.z0 + z, b.seed), h = b.rnd(); if (r < .34 + h * .25) continue;
      const name = h < .42 ? 'column_drum' : h < .6 ? 'column_capital' : h < .76 || y.core ? 'rubble_m' : h < .88 ? 'marble_scatter' : 'rubble_l';   // (every kind is a draw, and round the avenue there are many already)
      y.put(name, x, z, b.rnd() * TAU, b.rand(.85, 1.15), -b.rnd() * .12, spread(b, .14), spread(b, .14));
    }
  }
  // Ends of axes: something to walk toward. yaw: where it looks.
  function idol(y, x, z, yaw) {
    const b = y.b, k = b.rnd(), c = Math.cos(yaw), n = Math.sin(yaw), at = (u, v) => [x + u * c + v * n, z + v * c - u * n];
    if (k < .5) y.put('priest_giant', x, z, yaw); else y.put('temple_niche', x, z, yaw);
    const [lx, lz] = at(0, 2.9); y.lantern(b.pick(['votives_b', 'salt_candles']), lx, lz, yaw, 0, { over: true }); y.loot(...at(1.7, 3.4));
    for (const f of [-1, 1]) y.burner(...at(f * 3.6, 2.4));
  }

  const COLONNADE = [
    // The hall: a nave of the second order between aisles of the first, open to the sky, and at its north end, against the sun,
    // whoever it was built for.
    { hx: 27, hz: 29, make(y, x, z) {
      const b = y.b; floor(b, x - 28, z - 28, x + 28, z + 30); idol(y, x, z - 27, 0); y.keepBox(x, z, 3.4, 28);
      for (const f of [-1, 1]) {
        row(y, x + f * 5.5, z - 21, x + f * 5.5, z + 28, { big: true, beams: .8 });
        for (let k = 0; k < 4; k++) row(y, x + f * (11 + k * 5), z - 20, x + f * (11 + k * 5), z + 25, { beams: k === 0 || k === 3 ? .72 : .16, worse: k * .02 });
        y.grave(x + f * 13.5, z + 8); y.grave(x + f * 18.5, z - 12);
      }
      litter(y, x - 27, z - 26, x + 27, z + 28, 26); for (let k = 0; k < 5; k++) y.grave(x + spread(b, 2), z - 16 + k * 10);
    } },
    // The black water: a long pool that holds the sun, a double row of columns about it, one of them fallen in.
    { hx: 19, hz: 29, make(y, x, z) {
      const b = y.b; floor(b, x - 19.5, z - 29.5, x + 19.5, z + 29.5); b.strip('wet', x, z - 11, x, z + 11, 9, 1, .3, true); b.strip('paved', x, z - 11, x, z + 11, 8, 0, .3, true); b.strip('mud', x, z - 11, x, z + 11, 8, .9, .3);
      y.keepBox(x, z, 7.4, 18); const f = b.pick([-1, 1]);
      y.set('column_fallen', x + f * 5.4, z + b.rand(-10, 2), f > 0 ? PI - .3 : .3, 1, -.35, 0, .05);
      for (const [w, d, beams, worse] of [[10, 20, .85, -.03], [15, 25, .3, .05]]) {
        row(y, x - w, z - d, x + w, z - d, { beams, worse, skip: i => i * 5 === w }); row(y, x - w, z + d, x + w, z + d, { beams, worse, skip: i => i * 5 === w });
        for (const e of [-1, 1]) row(y, x + e * w, z - d + 5, x + e * w, z + d - 5, { beams, worse });
      }
      idol(y, x, z - 29, 0); for (const e of [-1, 1]) { y.put('sphinx_veiled', x + e * 4.4, z + 28.4, 0); y.grave(x + e * 12.5, z + 6); y.grave(x + e * 12.5, z - 9); }
      litter(y, x - 19, z - 29, x + 19, z + 29, 12);
    } },
    // The way of the veiled ones: two walls of great columns, and between them the beasts that watch who passes.
    { hx: 24, hz: 38, make(y, x, z) {
      const b = y.b; floor(b, x - 8, z - 42, x + 8, z + 42); idol(y, x, z - 37, 0);
      for (const f of [-1, 1]) {
        for (let k = -1; k <= 1; k++) if (hash(b.bx * 9 + k, b.bz * 2 + f, 836, b.seed) < .87) y.put('colonnade_run', x + f * 11, z + k * 19.4 + f * 2, f * PI / 2, 1, 0, 0, 0, 2.4); else for (let i = -1; i <= 1; i++) y.set(i ? 'column_a_stump' : 'column_a_broken', x + f * 11, z + k * 19.4 + i * 6.4, b.rnd() * 6, 1.5, -.05);
        for (let k = 0; k < 6; k++) if (b.chance(.85)) y.set('sphinx_veiled', x + f * 5.2, z - 26 + k * 10.4, -f * PI / 2 + spread(b, .12), 1, -b.rnd() * .15, 0, spread(b, .05));
        for (let k = 0; k < 5; k++) y.grave(x + f * 2, z - 22 + k * 10.4);
        for (let k = 0; k < 2; k++) row(y, x + f * (17.5 + k * 5), z - 30, x + f * (17.5 + k * 5), z + 30, { worse: .12 + k * .06, beams: .3 });
      }
      y.lantern('salt_candles', x, z + 14, 1, 0, { over: true }); litter(y, x - 24, z - 36, x + 24, z + 36, 16);
    } },
    // Where the water came through: all of them lie one way, their heads to the south, in their drums like cut fruit.
    { hx: 27, hz: 27, keep: [32, 34], make(y, x, z) {
      const b = y.b; floor(b, x - 28, z - 28, x + 28, z + 28, 'paved', .85, .3);
      for (let i = -3; i <= 3; i++) for (let k = -1; k <= 1; k++) {
        const X = x + i * 8, Z = z + k * 17 + (i & 1 ? 6 : -2), h = b.rnd(); if (!y.inside(X, Z, 7)) continue;
        if (h < .74) { if (y.open(X, Z, 5) && y.clear(X, Z, 1.6)) { y.set('column_fallen', X, Z, -PI / 2 + spread(b, .3), b.rand(.95, 1.05)); y.keepBox(X, Z, 1.7, 5.6); y.dead.push([X + 3.6, Z]); if (b.chance(.5)) b.paint('salt', X, Z + 3, 5, .95, .8); } }
        else if (h < .9) y.put('column_a', X, Z, h * 60); else y.put('column_leaning', X, Z, b.pick([-.3, .3, PI - .2]) + spread(b, .2));
      }
      row(y, x - 30, z - 32, x + 30, z - 32, { beams: .7, worse: -.1 }); row(y, x - 30, z - 27, x + 30, z - 27, { worse: .12 });
      y.put('fallen_head', x + b.rand(-9, 9), z + 26, spread(b, .7), 1.2, -.2); y.lantern('votives_a', x + 3, z + 4, 0); y.loot(x - 4, z + 4); litter(y, x - 28, z - 26, x + 28, z + 28, 22);
    } },
    // The ring: two circles of columns with their beams still on, like a crown laid down, and a round temple at the heart of it.
    { hx: 28, hz: 28, make(y, x, z) {
      const b = y.b, stone = (r, n, worse, beams) => { let last = GONE, first = GONE; for (let k = 0; k <= n; k++) {
        const a = (k + .5) / n * TAU, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, st = k === n ? first : column(y, X, Z, { worse }); if (!k) first = st;
        if (k && last === WHOLE && st === WHOLE && hash(k, n, 837, b.seed + b.bx * 7 + b.bz) < beams) { const m = a - PI / n, q = r * Math.cos(PI / n); y.set('temple_architrave', x + Math.sin(m) * q, z + Math.cos(m) * q, m, 1, 9); } last = st; } };
      b.paint('paved', x, z, 31, 1, .12); b.paint('salt', x, z, 13, .95, .3); b.paint('paved', x, z, 8, 1, .2, true);
      if (b.chance(.6)) { y.put('temple_rotunda', x, z, b.rnd() * TAU); y.lantern('salt_candles', x, z, 0, .3, { over: true }); y.loot(x - .8, z - .8); } else { y.put('temple_basin', x, z, 0, 1.2); b.paint('wet', x, z, 6, 1, .5); for (const f of [-1, 1]) y.burner(x + f * 6.4, z + 2); }
      stone(15.98, 20, -.08, .85); stone(25.5, 32, .05, .4); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; y.grave(x + Math.sin(a) * 20.6, z + Math.cos(a) * 20.6); }
      for (const f of [-1, 1]) y.put('sphinx_veiled', x + f * 3.4, z + 29.4, 0); litter(y, x - 29, z - 29, x + 29, z + 29, 16);
    } },
    // The closed house: walls, a door to the south, and inside it a double row, a lamp and what they prayed to.
    { hx: 21, hz: 30, make(y, x, z) {
      const b = y.b, wall = (X, Z, yaw) => { const h = b.rnd(); y.put(h < .74 ? 'temple_wall' : 'temple_wall_broken', X, Z, yaw + (h > .87 ? PI : 0), 1, 0, 0, 0, .5); };
      floor(b, x - 21, z - 30, x + 21, z + 32); const w = 12, d = 21;
      for (let i = 0; i < 4; i++) { const X = x - 9 + i * 6; if (i !== 1 && i !== 2) { wall(X, z + d, 0); } wall(X, z - d, 0); }
      y.set('temple_wall_door', x - 3, z + d, 0); y.set('temple_wall_door', x + 3, z + d, 0); for (const f of [-1, 1]) { for (let i = 0; i < 7; i++) if (i !== 2 || f < 0) wall(x + f * w, z - 18 + i * 6, PI / 2); else y.set('temple_wall_door', x + f * w, z - 18 + i * 6, PI / 2); y.set('temple_corner', x + f * w, z + d); y.set('temple_corner', x + f * w, z - d); }
      idol(y, x, z - 17.4, 0); for (const f of [-1, 1]) { row(y, x + f * 5, z - 10, x + f * 5, z + 15, { beams: .6, worse: -.05 }); row(y, x + f * 17.5, z - 25, x + f * 17.5, z + 25, { beams: .55 }); y.grave(x + f * 8.4, z + 2); y.grave(x + f * 1.8, z + 10); }
      for (const e of [-1, 1]) row(y, x - 17.5, z + e * 27.5, x + 17.5, z + e * 27.5, { beams: .6, worse: .03, skip: i => e > 0 && (i === 3 || i === 4) });
      litter(y, x - 21, z - 30, x + 21, z + 31, 16);
    } }
  ];
  // What is left of the block round a composition: rows of the grid that run on over the borders and thin out. In one stretch of
  // the country they run to the sun, in another across it, and between the two they stand like an orchard.
  function outskirts(y) {
    const b = y.b, { x0, z0, seed } = b, lo = v => Math.ceil(v / 5) * 5;
    const there = (X, Z) => { const m = noise(X / 210, Z / 210, 841, seed); return (m < .46 ? mod(X, 15) === 0 : m < .56 ? mod(X, 10) === 0 && mod(Z, 10) === 0 : mod(Z, 15) === 0) && noise(X / 60, Z / 90, 838, seed) > .46; };
    for (let X = lo(x0); X < x0 + SIDE; X += 5) for (let Z = lo(z0); Z < z0 + SIDE; Z += 5) {
      if (y.count > 215 || !there(X, Z)) continue; const x = X - x0, z = Z - z0, st = column(y, x, z, { worse: .1 }); if (st === GONE) continue;
      if (st !== WHOLE) { if (hash(X, Z, 840, seed) < .5) y.grave(x + 2.6, z + 1); continue; }
      const along = mod(X, 15) === 0 && there(X, Z + 5), nx = along ? 0 : 5, nz = along ? 5 : 0;
      if (hash(X, Z, 839, seed) < .45 && there(X + nx, Z + nz) && stateOf(X + nx, Z + nz, seed, .1) === WHOLE && y.inside(x + nx, z + nz, 1) && y.open(x + nx, z + nz, 1, 1) && y.clear(x + nx, z + nz, .9)) y.set('temple_architrave', x + nx / 2, z + nz / 2, along ? PI / 2 : 0, 1, 9);
    }
    litter(y, 2, 2, SIDE - 2, SIDE - 2, 20);
  }
  P.land('colonnade', {
    name: 'The Thousand Columns',
    ground: { paved: .62, sand: .5, salt: .3, mud: .12, wet: .05 },
    make(b) {
      const y = new Yard(b, 7), n = COLONNADE.length, first = planOf(b, n, 802);
      // The plan that fits: where a landmark or a crossing leaves no room for the block's own, the next one that has it.
      for (let k = 0; k < n; k++) { const c = COLONNADE[(first + k) % n], at = room(y, c.hx, c.hz, { x: y.avenue ? HALF + y.side * 12 : HALF }); if (at) { c.make(y, at[0], at[1]); y.keepBox(at[0], at[1], ...(c.keep || [c.hx, c.hz])); break; } }
      outskirts(y); y.finish(8, 16);
    }
  });

  /* ================================================================ The Garden of Hours */
  // The sun stands still, so every gnomon points north (yaw 0, always) and every shadow lies to the south. A court is a dial,
  // what serves it, and raked salt: rings and furrows of pale and dark that nobody has walked on.
  // Rings of raked salt round a place, from r1 in to r0, a band every two metres.
  function raked(b, x, z, r0, r1, step = 4) {
    for (let r = r1, k = 0; r > r0; r -= step / 2, k++) b.paint('salt', x, z, r, k % 2 ? .08 : 1, 1.1 / r, true);
    b.paint('salt', x, z, r0, .1, 1.1 / r0, true); b.paint('paved', x, z, r0, 1, 1.1 / r0);
  }
  // Furrows that run to the sun.
  function furrows(b, x0, z0, x1, z1, step = 4) { for (let x = x0 + 1; x <= x1; x += step) { b.strip('salt', x, z0, x, z1, 1.35, 1, .6, true); b.strip('salt', x + step / 2, z0, x + step / 2, z1, 1.2, .1, .6, true); } }
  // One who still works here, `r` metres from what he looks at.
  function astronomer(y, x, z, r = 2.4, side = 1) {
    const b = y.b, a = side * b.rand(1, 2.2), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, name = b.pick(['dead_seated', 'dead_seated', 'kneel_c', 'kneel_e', 'kneel_a']);
    y.put(name, px, pz, a + PI + spread(b, .2), 1, 0, 0, 0, .7);
  }
  const SMALL = ['dial_equatorial', 'dial_scaphe', 'dial_pointer', 'dial_quadrant', 'dial_armillary', 'dial_disc'];
  const DIALS = [
    // The great wall: twelve metres of stair to nowhere, its shadow ruled along the noon line between the stones of the hours.
    { hx: 24, hz: 28, wall: true, make(y, x, z) {
      const b = y.b, X = x, Z = z - 10; raked(b, X, Z + 4, 9, 27); floor(b, X - 5, Z - 14, X + 5, Z + 36); y.set('dial_wall', X, Z, 0, b.rand(.95, 1.05)); y.keepBox(X, Z, 3.4, 13.4);
      for (let k = 0; k < 5; k++) y.set('dial_line', X, Z + 15 + k * 4, 0); y.keepBox(X, Z + 24, 1.4, 11);
      for (let k = 0; k < 13; k++) { const a = (k - 6) / 6 * 1.45, r = 22; if (k !== 6) y.put('hour_stone', X + Math.sin(a) * r, Z + 6 + Math.cos(a) * r, a + b.pick([0, PI / 2, PI]), b.rand(1.1, 1.5), -.08, spread(b, .12), spread(b, .12)); }
      for (const f of [-1, 1]) { y.put('dial_quadrant', X + f * 9.6, Z - 4, f > 0 ? 0 : PI, 1.2); astronomer(y, X + f * 9.6, Z - 4, 2.6, f); y.grave(X + f * 8, Z + 12); y.grave(X + f * 13, Z + 2); }
      y.lantern('salt_candles', X + 2.2, Z + 14.4, 0); y.loot(X, Z + 2.6); y.grave(X + 6, Z + 24); y.grave(X - 6, Z + 20);
    } },
    // The twelve: two ranks of instruments on one floor, no two alike, one for each hour of a day that does not pass.
    { hx: 31, hz: 17, wall: true, make(y, x, z) {
      const b = y.b, from = Math.floor(b.rnd() * 6); floor(b, x - 31, z - 15, x + 31, z + 17); furrows(b, x - 30, z - 25, x + 30, z - 17); furrows(b, x - 30, z + 19, x + 30, z + 27);
      for (let i = 0; i < 12; i++) {
        const X = x + (i % 6 - 2.5) * 10, Z = z + (i < 6 ? -7.5 : 7.5), name = SMALL[(i * 5 + from + (i < 6 ? 0 : 3)) % 6]; if (b.chance(.08)) { y.put('dial_fallen', X, Z, b.rnd() * TAU); continue; }
        y.put(name, X, Z, 0, b.rand(1, 1.25), 0, spread(b, .03), spread(b, .03)); if (b.chance(.45)) y.put('hour_stone', X + 2.6, Z + 3.4, b.rnd() * TAU, 1.1); if (b.chance(.3)) astronomer(y, X, Z, 3, b.pick([-1, 1])); if (i % 2) y.grave(X + 5, Z + 5);
      }
      for (const f of [-1, 1]) y.burner(x + f * 5, z + .4); y.lantern('votives_b', x, z - 3.4, 0); y.loot(x, z + 1);
    } },
    // Two bowls sunk like eyes, one the other's reflection, and the sky's own rings on their stand between them.
    { hx: 25, hz: 18, wall: true, make(y, x, z) {
      const b = y.b; for (const f of [-1, 1]) { raked(b, x + f * 12.5, z, 5, 14); y.set('dial_bowl', x + f * 12.5, z, 0, 1.25); y.keep(x + f * 12.5, z, 5.4); y.grave(x + f * 12.5, z + 9.5); y.grave(x + f * 20.5, z + 5); y.grave(x + f * 20.5, z - 7); }
      floor(b, x - 3, z - 18, x + 3, z + 18); y.put('dial_armillary', x, z - 6, 0, 1.35); y.lantern('votives_a', x + 1.7, z - 3.8, 0); y.put('dial_pointer', x, z + 9, 0, 1.2); astronomer(y, x, z - 6, 3, -1);
      for (let k = 0; k < 7; k++) { const X = x + (k - 3) * 7.4; y.put(b.chance(.8) ? 'dial_pedestal' : 'dial_fallen', X, z - 16.5, 0, b.rand(1, 1.2), -b.rnd() * .1, spread(b, .06), spread(b, .06)); }
      if (b.chance(.7)) y.put('kneel_a', x + 12.5, z, PI + spread(b, .3)); else y.lantern('salt_candles', x + 12.5, z, 0, 0, { over: true }); y.loot(x - 12.5, z);
    } },
    // The comb: a round house of slabs, an arch missing here and there, and through all of them the sun lays its bars on the salt.
    { hx: 21, hz: 24, make(y, x, z) {
      const b = y.b, gap = Math.floor(b.rnd() * 6); raked(b, x, z, 9.4, 24); b.paint('salt', x, z, 4, .9, .4);
      for (let k = 0; k < 6; k++) { const t = k * PI / 3 + PI / 6; if (k !== gap) y.set('dial_slabs', x + Math.sin(t) * 5.5, z + Math.cos(t) * 5.5, t, 1.2); else y.put('rubble_l', x + Math.sin(t) * 8.6, z + Math.cos(t) * 8.6, t, .8, 0, 0, 0, .5); }
      y.set('dial_obelisk', x, z, 0, .68); y.keep(x, z, 9.8);
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; if (b.chance(.85)) y.put('hour_stone', x + Math.sin(a) * 17, z + Math.cos(a) * 17, a, b.rand(1.2, 1.6), -.1, spread(b, .14), spread(b, .14)); if (k % 2) y.grave(x + Math.sin(a + .26) * 14, z + Math.cos(a + .26) * 14); }
      y.lantern('votives_a', x + 1.2, z + 1.3, 0, 0, { over: true }); y.lantern('salt_candles', x + 3, z + 14, 0); astronomer(y, x, z + 13, 2.6, -1); y.loot(x, z - 1.65);
    } },
    // The needles: a wood of obelisks in rank and file, every shadow the next one's length, every one on its line.
    { hx: 27, hz: 28, make(y, x, z) {
      const b = y.b, w = 11, d = 17; furrows(b, x - 28, z - 28, x + 27, z + 30, 5.5);
      for (let i = -2; i <= 2; i++) for (let k = -1; k <= 1; k++) {
        const X = x + i * w, Z = z + k * d - 3; if (i === 0 && k === 1) continue;
        if (b.chance(.1)) { y.put('dial_fallen', X, Z, b.rnd() * TAU, 1.3); continue; }
        if (y.put('dial_obelisk', X, Z, 0, b.rand(.9, 1.2), 0, spread(b, .05), spread(b, .05))) { b.strip('salt', X, Z, X, Z + 16, 1.4, .1, .5, true); for (let q = 0; q < 3; q++) y.set('dial_line', X, Z + 3.4 + q * 4, 0); }
        y.grave(X + w / 2, Z + 4);
      }
      y.put('dial_disc', x, z + d - 2, 0, 1.15); y.lantern('votives_b', x, z + d + 2.6, 0); astronomer(y, x + w, z + 8, 1.6, 1); astronomer(y, x - w, z - 6, 1.8, -1); y.loot(x + 2.4, z + d + 2);
    } },
    // The makers' yard: a wall that shelters it, wheels and rings of bronze set down for the day, the day not over yet.
    { hx: 22, hz: 20, make(y, x, z) {
      const b = y.b; floor(b, x - 20, z - 18, x + 20, z + 16); for (let i = 0; i < 6; i++) if (i !== 2) y.put(i > 3 || b.chance(.3) ? 'temple_wall_broken' : 'temple_wall', x - 15 + i * 6, z - 17, i > 3 ? 0 : PI * (b.rnd() * 2 | 0), 1, 0, 0, 0, .8);
      y.set('temple_corner', x - 18, z - 17); y.put('dial_astrolabe', x - 10, z - 12, .15, 1.15); y.put('dial_orrery', x + 1, z - 6, b.rand(-.5, .5), 1.2); y.put('dial_gear', x + 9, z - 13.4, .3, 1.2); y.put('dial_gear', x + 12.4, z - 10.6, -.8, .9); y.put('dial_armillary', x + 11, z + 3, 0, 1.2); y.put('dial_quadrant', x - 12, z + 4, 0, 1.15); y.put('dial_wall_broken', x + 26, z + 2, 0, 1, 0, 0, 0, 5);
      y.put('changer_table', x - 4, z - 11, .1, 1.15); y.put('dead_seated', x - 4.1, z - 13.2, .05); y.put('dead_seated', x + 6.6, z - 10.4, 2.2); astronomer(y, x + 11, z + 3, 2.8, -1); astronomer(y, x - 12, z + 4, 2.8, 1);
      for (const [u, v] of [[-6.6, -14], [4, -14.4], [-1.6, 6]]) y.lantern('lantern_post', x + u, z + v, b.rnd() * TAU, 0, { dead: b.chance(.25) }); y.lantern('clay_lamps', x - 3.4, z - 9.4, 0); y.loot(x - 7, z - 9);
      for (let k = 0; k < 6; k++) y.grave(x + b.rand(-18, 18), z + b.rand(6, 15));
    } },
    // The noon line: seventy metres of it, ruled from the needle's foot, with stations where the shadow used to stop.
    { hx: 11, hz: 37, make(y, x, z) {
      const b = y.b; floor(b, x - 5, z - 37, x + 5, z + 37); y.set('dial_obelisk', x, z - 32, 0, 1.3); y.keep(x, z - 32, 2.4); for (let k = 0; k < 15; k++) y.set('dial_line', x, z - 27.6 + k * 4, 0); y.keepBox(x, z, 1, 30);
      for (let k = 0; k < 6; k++) for (const f of [-1, 1]) {
        const Z = z - 24 + k * 10.4, h = b.rnd(); if (h < .62) y.put(k % 2 ? 'hour_stone' : 'dial_pedestal', x + f * 4, Z, k % 2 ? h * 9 : 0, 1.2, 0, spread(b, .06), spread(b, .06)); else if (h < .84) y.put(b.pick(['kneel_a', 'kneel_c', 'dead_seated']), x + f * 3.6, Z, -f * PI / 2 + spread(b, .3));
        if (k % 2) y.put('stele_sun', x + f * 7.6, Z + 3, -f * PI / 2, 1, -b.rnd() * .2, spread(b, .07), spread(b, .07)); y.grave(x + f * 6, Z - 3);
      }
      y.put('dial_disc', x, z + 34.6, 0, 1.1); y.lantern('votives_b', x, z - 28.9, 0, 0, { over: true }); y.lantern('salt_candles', x - 2.6, z + 6, 0); y.loot(x + 2.2, z - 30);
    } },
    // The two that failed: walls begun for a greater shadow than the city could pay for, and what fell from them.
    { hx: 20, hz: 17, make(y, x, z) {
      const b = y.b; b.paint('mud', x, z, 18, .7, .7); y.put('dial_wall_broken', x - 9, z - 1, 0, 1.2, 0, 0, 0, 5); y.put('dial_wall_broken', x + 10, z + 3, 0, .95, -.3, 0, spread(b, .05), 5);
      for (let k = 0; k < 5; k++) y.put(k % 2 ? 'rubble_l' : 'rubble_m', x + b.rand(-6, 7), z + b.rand(-14, 14), b.rnd() * TAU, b.rand(.8, 1.2)); for (let k = 0; k < 5; k++) y.put('hour_stone', x + b.rand(-18, 18), z + b.rand(8, 16), b.rnd() * TAU, 1.3, -.15, spread(b, .3), spread(b, .3));
      y.put('dial_gear', x + 1, z - 4, b.rnd() * TAU, 1.1, -.2, .2, .1); y.lantern('lantern_post', x + .6, z + 5, b.rnd() * TAU); y.put('dead_sentry', x + 2.2, z + 7, PI + spread(b, .4)); y.loot(x - 9, z - 1.6); for (let k = 0; k < 5; k++) y.grave(x + b.rand(-4, 5), z + b.rand(-13, 13));
    } }
  ];
  // A low parapet round a court, open in the middle of every side and wherever a piece has gone.
  function parapet(y, x, z, hx, hz) {
    const b = y.b, side = (X, Z, yaw) => { if (b.chance(.8)) y.put('temple_balustrade', X, Z, yaw + (b.chance(.5) ? PI : 0), 1, -b.rnd() * .12, spread(b, .03), spread(b, .03), .3); };
    for (let u = 4.8; u < hx - 1; u += 4.1) for (const f of [-1, 1]) { side(x + f * u, z - hz, 0); side(x + f * u, z + hz, 0); }
    for (let v = 4.8; v < hz - 1; v += 4.1) for (const f of [-1, 1]) { side(x - hx, z + f * v, PI / 2); side(x + hx, z + f * v, PI / 2); }
  }
  function gardens(y) {
    // Round the court: lesser dials on a loose lattice, each in its ring of raked salt, all with their backs to the same sun.
    const b = y.b;
    for (let i = 0; i < 26; i++) {
      const x = b.rand(5, SIDE - 5), z = b.rand(5, SIDE - 5), h = b.rnd(), name = h < .3 ? 'dial_pedestal' : h < .42 ? 'dial_obelisk' : h < .52 ? 'dial_scaphe' : h < .6 ? 'dial_equatorial' : h < .72 ? 'dial_fallen' : 'hour_stone';
      if (!y.clear(x, z, 4.6) || !y.open(x, z, 3)) continue;
      if (h < .6 && b.chance(.6)) { b.paint('salt', x, z, 6.4, 1, .2, true); b.paint('salt', x, z, 4.2, .1, .26, true); b.paint('salt', x, z, 2.4, 1, .4, true); }
      y.put(name, x, z, h > .6 ? b.rnd() * TAU : 0, b.rand(.9, 1.25), -b.rnd() * .1, spread(b, .07), spread(b, .07)); if (h < .6 && b.chance(.2)) astronomer(y, x, z, 2.4, b.pick([-1, 1]));
      if (i % 2) y.grave(x + 3.6, z + 2);
    }
    for (let k = 0; k < 8 && y.lamps > 0; k++) y.lantern(b.chance(.6) ? 'votives_a' : 'salt_candles', b.rand(5, SIDE - 5), b.rand(5, SIDE - 5), b.rnd() * TAU);
  }
  P.land('dials', {
    name: 'The Garden of Hours',
    ground: { salt: .5, paved: .3, sand: .55, mud: .14, wet: .03 },
    make(b) {
      const y = new Yard(b, 8), n = DIALS.length, first = planOf(b, n, 803);
      // Court beside court, as many as find room (three at most), no two alike.
      const corner = b.pick([[30, 34], [98, 34], [30, 94], [98, 94]]); let done = 0; y.most = 260;
      for (let k = 0; k < n && done < 3; k++) {
        const c = DIALS[(first + k) % n], at = room(y, c.hx + 1, c.hz + 1, { step: 4, x: done ? HALF : corner[0], z: done ? HALF : corner[1] }); if (!at) continue; y.lamps = Math.min(y.lamps, 6 - done);
        if (c.wall && b.chance(.8)) parapet(y, at[0], at[1], c.hx, c.hz); c.make(y, at[0], at[1]); y.keepBox(at[0], at[1], c.hx, c.hz); done++;
      }
      gardens(y); y.finish(8, 14);
    }
  });
  return P;
});
