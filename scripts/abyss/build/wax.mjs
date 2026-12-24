// The Hollow: the wax of The Hollow Heart. Candles from one alone to a carpet of sixty, the lantern and the brazier that
// every land borrows, and the hills a thousand years of them ran into.
//
//   node scripts/abyss/build/wax.mjs [name ...]
//
// How it is made: a candle is a turned stick with a sunk, uneven top, drips and a flame; four finenesses of it, from the one
// at one's feet to three sides and a spark. Whatever is run together (mounds, hills, the dead under it) is a pile of melted
// drums, each with its own curtain of drips, carved as one body; its candles then stand on it where there is room.
import { Shape, S, box, lathe, tube, put, warp, normals, boxUV, carve, thin, rng, noise, clamp, lerp, smooth, flame, build } from '../kit.mjs';

const PI = Math.PI, TAU = PI * 2, hyp = Math.hypot, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), mul = (a, k) => a.map(v => v * k);

/* ---------------------------------------------------------------- one candle */
// What wax they are poured of: ivory, honey, tallow, old bone. And what it looks like with a flame behind it.
const WAX = [[1.02, .98, .9], [1.02, .84, .56], [.86, .84, .8], [1, .93, .78]], LIT = [2, 1.32, .62], SOOT = [.1, .085, .075];
// c: { x, z, y, r, h, wax, lean [x, z], burnt (it went out), size (its flame's height), seed }. q: 0 the finest .. 3 a post far off, 4 a mere spike.
function candle(late, c, q) {
  const { x, z, y = 0, r, h, lean = [0, 0], burnt = false, seed = 1 } = c, wax = WAX[(c.wax ?? seed) % 4], size = c.size || clamp(r * 1.5, .042, .5), R = rng(seed * 7919 + 13);
  const prof = [
    [[r * 1.55, 0], [r * 1.2, h * .05], [r * 1.03, h * .16], [r * .97, h * .55], [r * 1.02, h * .88], [r * 1.05, h - r * .25], [r * .88, h], [r * .62, h - r * .22], [0, h - r * .4]],
    [[r * 1.4, 0], [r * 1.02, h * .16], [r, h * .86], [r * .84, h], [0, h - r * .35]],
    [[r * 1.2, 0], [r * .95, h], [0, h - r * .3]],
    [[r * 1.3, 0], [r * 1.05, h]],
    [[r * 1.6, 0], [0, h * 1.15]]][q];
  const seg = [10, 6, 5, 3, 3][q], cut = R() * TAU, sag = q < 2 ? r * (.35 + R() * .7) : r * .5;       // one side of the rim has run away
  const m = warp(lathe(prof, seg, { hard: 180 }), (px, py, pz) => {
    const a = Math.atan2(px, pz), l = hyp(px, pz), top = smooth(h - r * 2.4, h, py), low = Math.max(0, Math.cos(a - cut)) ** 2 * sag, w = 1 + noise(Math.sin(a) * 1.3, py / r * .4 + seed, Math.cos(a) * 1.3, 11) * (q < 2 ? .13 : .07);
    return [px * w + lean[0] * py, py - top * low * (l / r), pz * w + lean[1] * py];
  }, 75);
  const lit = burnt ? 0 : 1, deep = Math.min(h * .85, r * 5 + .03);
  const shine = py => lit * smooth(y + h - deep, y + h - r * .1, py);
  late.push([m, { at: [x, y, z], tint: (px, py, pz) => {
    const g = shine(py), foot = smooth(y, y + h * .25, py), in_ = burnt && py > y + h - r * .5 ? .45 : 1; return mul(mix(mul(wax, .8 + .2 * foot), LIT, g * .8), in_);
  }, glow: (px, py) => shine(py) ** 1.6 * .3 }]);
  if (q < 2) {                                      // what ran over the rim and set on its way down
    const n = q ? 1 : 4 + Math.floor(R() * 2);
    for (let i = 0; i < n; i++) {
      const a = cut + (i ? (R() - .5) * (q ? 5 : 5.6) : 0), l = Math.min(h * .92, r * (1.6 + R() * (i ? 4 : 7))), t = r * (q ? .24 : .13 + R() * .09), at = (k, e, w) => [Math.sin(a + k * .12) * r * e + lean[0] * (h - l * k), h - r * (i ? .12 : .45) - l * k, Math.cos(a + k * .12) * r * e + lean[1] * (h - l * k), w];
      const pts = q ? [at(0, .86, t * .8), at(.75, .98, t), at(1, .96, .001)] : [at(-.08, .8, t * .7), at(.12, 1, t), at(.6, .99, t * .8), at(.86, 1.02, t * 1.35), at(1, .98, .001)];
      late.push([tube(pts, q ? 3 : 5, { cap: false }), { at: [x, y, z], tint: (px, py) => mix(mul(wax, 1.05), LIT, shine(py) * .7), glow: (px, py) => shine(py) ** 1.6 * .24 }]);
    }
    const w = clamp(r * .14, .0035, .03), b = h - r * .4, t = b + size * .3 + r * .1;
    late.push([tube([[0, b - .002, 0, w], ...(q ? [] : [[w * .6, lerp(b, t, .6), 0, w * .9]]), [w * 1.7, t, w * .5, w * .55]], q ? 3 : 4, { cap: false }), { at: [x + lean[0] * h, y, z + lean[1] * h], tint: (px, py) => lit && py > y + t - .004 ? [2, .9, .2] : SOOT, glow: (px, py) => lit && py > y + t - .004 ? .7 : 0 }]);
    c.wick = [x + lean[0] * h + w * 1.2, y + t - size * .12, z + lean[1] * h + w * .4];
  } else c.wick = [x + lean[0] * h, y + h - r * .25, z + lean[1] * h];
  if (lit) c.size = size;
}
// All candles of a list at once: the wax first, the shade baked, the fires last.
function candles(s, list, q, { shade = true, lod = Math.min(2, q) } = {}) {
  const late = []; for (const c of list) candle(late, c, typeof q === 'function' ? q(c) : q);
  for (const [m, o] of late) s.add(m, 'wax', o);
  if (shade) s.shade(shade === true ? { reach: .6, dark: .4 } : shade);
  for (const c of list) if (!c.burnt) flame(s, ...c.wick, c.size, { lod: typeof lod === 'function' ? lod(c) : lod });
  return s;
}
// Wax that ran out on the ground and set: a low skin with a thick lobed lip. (rx, rz) its half width, h its height.
function pool(rx, rz, h, seg = 18, seed = 1, rings = 3) {
  const prof = [[1, 0], [.985, h * .5], [.9, h * .8], [.5, h * .92], [0, h]].filter((_, k) => rings > 2 || (rings > 1 ? k !== 3 : k !== 1 && k !== 3));
  return boxUV(warp(lathe(prof, seg, { hard: 180 }), (x, y, z) => { const a = Math.atan2(x, z), l = hyp(x, z), c = Math.cos(a), n = Math.sin(a), w = 1 - .34 * clamp(noise(n * 1.7, seed, c * 1.7, 21) * .7 + .5) - .2 * clamp(noise(n * 4.6, seed, c * 4.6, 22) + .3); return [x * rx * w, y * (1 + .3 * noise(x * 3, seed, z * 3, 23) * (l < .9 ? 1 : 0)), z * rz * w]; }, 80));
}
// A crowd of candles in an oval (rx, rz) that keep their distance, tallest in the middle. h: [lowest, highest].
function crowd(n, rx, rz, { seed = 1, r = [.018, .032], h = [.06, .3], gap = 1.12, out = .06, peak = 1, y = () => 0, lean = .1 } = {}) {
  const R = rng(seed), list = []; let tries = 0;
  while (list.length < n && tries++ < n * 60) {
    const a = R() * TAU, d = Math.sqrt(R()), x = Math.sin(a) * d * rx, z = Math.cos(a) * d * rz, q = lerp(r[0], r[1], R() ** 1.6);
    if (list.some(c => hyp(c.x - x, c.z - z) < (c.r + q) * gap)) continue;
    const up = clamp(1 - d * peak + (R() - .5) * .75), hh = lerp(h[0], h[1], up * R.range(.75, 1.1));
    list.push({ x, z, y: y(x, z), r: q, h: Math.max(q * 1.2, hh), wax: R() < .6 ? 0 : 1 + Math.floor(R() * 3), lean: [(R() - .5) * lean, (R() - .5) * lean], burnt: R() < out, seed: Math.floor(R() * 1e6) });
  }
  return list;
}
// Old wax: ivory on top, honey and tallow down its sides, dirt at the foot. size: how large the thing is.
const oldWax = (k = 1, size = 1) => (x, y, z, nx, ny) => { x /= size; y /= size; z /= size; const n = noise(x * 5, y * 2.4, z * 5, 31) * .5 + .5, d = noise(x * 1.7, 3, z * 1.7, 32) * .5 + .5; return mul(mix([1.05, .98, .82], [.6, .47, .3], clamp(n * .55 + d * .5 - ny * .25)), k * (.72 + .28 * smooth(0, .25, y))); };
// Wax near a flame is lit by it and, a little, from within: { tint, glow } for add(). list: the candles; near: how far it reaches, in flames.
function lit(list, tint = oldWax(), near = 2.7, most = .1) {
  const fires = list.filter(c => !c.burnt).map(c => { const f = c.size || clamp(c.r * 1.5, .042, .5); return [c.x, (c.y || 0) + c.h + f * .4, c.z, 1 / (f * near + c.h * .35) ** 2]; });
  const heat = (x, y, z) => { let w = 0; for (const f of fires) { const d = ((x - f[0]) ** 2 + (y - f[1]) ** 2 + (z - f[2]) ** 2) * f[3]; if (d < 6) w += Math.exp(-d); } return 1 - Math.exp(-w * 1.2); };
  return { tint: (x, y, z, ...n) => { const t = tint(x, y, z, ...n), w = heat(x, y, z); return [t[0] * (1 + .7 * w), t[1] * (1 + .22 * w), t[2] * (1 - .3 * w)]; }, glow: (x, y, z) => heat(x, y, z) ** 1.3 * most };
}

/* ---------------------------------------------------------------- wax run together */
// A pile of melted drums, each the stump of something that burnt here: { x, z, r, top (its height), seed, w (how wide one run
// of wax is), len (how far runs come down), y0 (what it hangs from) }. One field: soft lips, sunk tops, curtains of drips.
const h01 = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function runs(d, a, down, k) {                      // how far the drips stand out at angle a, `down` metres below the lip
  const n = Math.max(5, Math.round(TAU * d.r / d.w * (k ? .62 : 1))), u = (a / TAU + .5) * n, i = Math.floor(u) % n, w = TAU * d.r / n / 2 * (.6 + .4 * h01(i, d.seed, 2 + k)), f = (u - Math.floor(u) - .5) * TAU * d.r / n / w, p = 1 - f * f; if (p <= 0) return 0;
  const l = d.len * lerp(.12, 1.15, h01(i, d.seed, 5 + k) ** 1.4); if (down > l) return 0;
  return Math.sqrt(p) * w * 1.15 * (down < l - w ? .62 + .38 * smooth(l - w * 5, l - w, down) : Math.sqrt(Math.max(0, 1 - ((down - l + w) / w) ** 2)));
}
function melted(drums, { k = .12, flare = .1, cell = 1, rough = .04 } = {}) {
  for (const d of drums) { d.seed ??= 1; d.w ??= d.r * .5; d.len ??= d.top * .7; }
  const grid = new Map(), out = d => d.r * (1 + flare * 2.2) + d.w * 1.2 + k * 2;
  for (const d of drums) for (let i = Math.floor((d.x - out(d)) / cell); i <= Math.floor((d.x + out(d)) / cell); i++) for (let j = Math.floor((d.z - out(d)) / cell); j <= Math.floor((d.z + out(d)) / cell); j++) { const q = i * 4096 + j; let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(d); }
  return (x, y, z) => {
    const l = grid.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)); if (!l) return k * 1.5;
    let v = 1e3;
    for (const d of l) {
      const px = x - d.x, pz = z - d.z, q = hyp(px, pz), down = d.top - y, lim = out(d); if (q > lim || down < -k * 3) { v = Math.min(v, Math.max(q - lim, -down - k) + k); continue; }
      const a = Math.atan2(px, pz), n = noise(Math.sin(a) * 1.4 + d.seed, y / d.r * .5, Math.cos(a) * 1.4, 41), base = d.r * (1 + n * .16 + flare * clamp(down / d.r, 0, 3) * .7), dd = Math.max(0, down);
      const R = base + Math.max(runs(d, a, dd, 0), runs(d, a, dd, 1) * .9), side = q - R, sunk = Math.min(d.r * .16, d.top * .22), dip = sunk * (1 - clamp(q / d.r) ** 3) + noise(x / d.r * 2, d.seed, z / d.r * 2, 42) * sunk * .4, top = -down + dip, e = Math.min(d.r * .3, k * 1.3), h = Math.max(e - Math.abs(side - top), 0) / e, w = Math.max(side, top) + h * h * e * .25;
      const m = clamp(.5 + .5 * (v - w) / k); v = v > 1e2 ? w : lerp(v, w, m) - k * m * (1 - m);
    }
    v = Math.min(v, k * 1.5);                       // (a drum of the next cell may stand no farther off than this)
    return v + (rough && v < k ? noise(x / k * .6, y / k * .6, z / k * .6, 43) * rough * k * 2 : 0);
  };
}
// carve() lays texture on as it goes, which splits its vertices; joined again they can be thinned freely.
function weld(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [] };
  for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); for (let q = 0; q < 3; q++) { o.p.push(m.p[v * 3 + q]); o.n.push(m.n[v * 3 + q]); } o.uv.push(0, 0); } o.i.push(j); }
  return o;
}
// A field carved once and thinned to as many triangles as each level may have. (It is open below, a little under the ground.)
function body(f, min, max, cell, counts, { error = [.02, .05, .12], hard = 70 } = {}) {
  const o = weld(carve(f, [min[0], -cell * 1.6, min[2]], max, cell));
  return counts.map((n, l) => boxUV(normals(thin(o, n, error[l]), hard)));
}
// How high a field's surface lies at (x, z), coming down from `from`.
function surface(f, x, z, from, step = .05) { let y = from; while (y > 0 && f(x, y, z) > 0) y -= step; for (let i = 0; i < 5; i++) { step /= 2; y += f(x, y, z) > 0 ? -step : step; } return Math.max(0, y); }
// The circles a pile stops one with: the largest that fit its outline a metre up, then the next, printed for its row.
function stops(name, f, rx, rz, n = 6, y = 1) {
  if (!process.env.STOPS) return; const step = Math.max(rx, rz) / 22, pts = [], out = [], edge = []; for (let x = -rx; x <= rx; x += step) for (let z = -rz; z <= rz; z += step) (f(x, y, z) < 0 ? pts : edge).push([x, z]);
  const room = pts.map(([x, z]) => Math.min(rx, ...edge.map(e => hyp(e[0] - x, e[1] - z))));
  let bare = pts.slice(); const all = pts.length;
  for (let k = 0; k < n && bare.length > all * .06; k++) { let b = 0, most = 0; for (let i = 0; i < pts.length; i++) { const r = room[i] * .97, c = bare.reduce((a, p) => a + (hyp(p[0] - pts[i][0], p[1] - pts[i][1]) < r), 0); if (c > most) { most = c; b = i; } } out.push([...pts[b], room[b], surface(f, ...pts[b], 14, .1)]); bare = bare.filter(p => hyp(p[0] - pts[b][0], p[1] - pts[b][1]) > room[b] * .97); }
  console.log(name, '[' + out.map(o => `{ x: ${o[0].toFixed(1)}, z: ${o[1].toFixed(1)}, r: ${o[2].toFixed(1)}, h: ${o[3].toFixed(1)} }`).join(', ') + ']');
}
// Candles standing on a pile, where the ground under them is about level and nothing stands over them.
function growOn(f, n, { seed = 1, rx, rz, top, r = [.03, .07], h = [.08, .4], out = .08, gap = 1.3, step = .05, low = 0, where = () => true } = {}) {
  const R = rng(seed), list = []; let tries = 0;
  while (list.length < n && tries++ < n * 40) {
    const a = R() * TAU, d = Math.sqrt(R()), x = Math.sin(a) * d * rx, z = Math.cos(a) * d * rz, q = lerp(r[0], r[1], R() ** 1.7);
    if (list.some(c => hyp(c.x - x, c.z - z) < (c.r + q) * gap)) continue;
    const y = surface(f, x, z, top, step); if (y < low || !where(x, y, z)) continue;
    const e = q * 1.1, ys = [[e, 0], [-e, 0], [0, e], [0, -e]].map(([i, j]) => surface(f, x + i, z + j, top, step)), lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo > q * 1.6) continue;
    const sink = y - lo + q * .3; list.push({ x, z, y: y - sink, r: q, h: Math.max(q * 1.3, lerp(h[0], h[1], R() ** 1.5)) + sink, wax: R() < .6 ? 0 : 1 + Math.floor(R() * 3), lean: [(R() - .5) * .1, (R() - .5) * .1], burnt: R() < out, seed: Math.floor(R() * 1e6) });
  }
  return list;
}

// The three levels of a grown thing: its mass, its candles ever simpler, their flames ever larger. `big`: thicker than this
// is worth more sides. tint: what wax it is of. more(s, l): what else stands in it (before the shade).
function grown(mass, list, { reach = 2, dark = .24, tint = oldWax(), near, most, big = .09, more = null } = {}) {
  return [0, 1, 2].map(l => {
    const s = new Shape(), some = (l < 2 ? list : list.filter((c, i) => !c.burnt && (c.r > big || i % 5 < 3)).map(c => ({ ...c, r: c.r * 1.15 }))).map(c => ({ ...c, size: c.size || clamp(c.r * 1.5, .055, .5) }));
    s.add(mass[l], 'wax', lit(some, tint, near, most)); if (more) more(s, l);
    return candles(s, some, l === 0 ? c => c.r > big * .7 ? 1 : 2 : l + 1, { shade: { reach, dark }, lod: l || (c => c.r > big ? 0 : 1) });
  });
}
// A hill of stumps: drums as thick as trunks, tallest about the middle, `tall` its peaks [x, z, height, radius], candles on every ledge.
function mound(name, o) {
  const [W, H, D] = o.size, R = rng(o.seed * 101), rx = W / 2, rz = D / 2, peak = Math.max(...o.tall.map(t => t[2])), drums = o.tall.map(([x, z, top, r], i) => ({ x, z, r, top, seed: i + 1, w: o.w, len: top * .5 }));
  for (let i = 0; i < o.n; i++) {                   // the higher a stump, the nearer a peak; the last ones lie low round the foot
    const a = i * 2.39996 + R() * .5, d = Math.sqrt((i + .6) / o.n), side = 1 + .38 * Math.cos(a - o.seed) + .16 * Math.cos(a * 3 + o.seed), r = lerp(o.r[1], o.r[0], d * .7 + R() * .3), x = Math.sin(a) * d * (rx * 1.07 - r), z = Math.cos(a) * d * (rz * 1.09 - r);
    drums.push({ x, z, r, top: Math.max(H * .035, Math.min(peak * .92, peak * (1 - d) ** 1.15 * R.range(.5, 1) * side)), seed: 10 + i, w: o.w * R.range(.8, 1.2), len: Math.max(H * .05, peak * (1 - d) * R.range(.3, .8)) });
  }
  const f = melted(drums, { k: o.k, cell: o.w * 3, flare: .12 }), mass = body(f, [-rx - .1, 0, -rz - .1], [rx + .1, peak + .3, rz + .1], o.cell, o.counts);
  const tops = o.tall.map(([x, z, top, r], i) => { const q = Math.min(r * .34, o.c[1] * 1.25), h = i ? q * R.range(3.2, 5) : H - top - q * 1.35; return { x, z, y: top - r * .2, r: q, h: h + r * .1, wax: i ? 3 : 0, seed: 40 + i, lean: [(R() - .5) * .06, (R() - .5) * .06] }; });
  stops(name, f, rx, rz);
  if (o.dead) return cinder(mass, tops, growOn(f, o.candles, { seed: o.seed, rx: rx * .9, rz: rz * .9, top: peak + .3, r: o.c, h: o.h, gap: 1.6, step: o.cell * .7 }), H);
  return grown(mass, tops.concat(growOn(f, o.candles, { seed: o.seed, rx: rx * .94, rz: rz * .94, top: peak + .3, r: o.c, h: o.h, gap: 1.5, step: o.cell * .7, where: (x, y, z) => tops.every(c => hyp(c.x - x, c.z - z) > c.r * 2.2) })), { reach: H * .55, tint: oldWax(1, H / 2.4), big: o.c[1] * .5 });
}

// The same where the fire went through it: soot down every run, grey ash on what is level, stubs, a crack or two still alight.
const charred = (k = 1) => (x, y, z, nx, ny) => { x /= k; y /= k; z /= k; const n = noise(x * 4, y * 1.6, z * 4, 71) * .5 + .5, m = noise(x * 1.3, y * .8, z * 1.3, 72) * .5 + .5; return mix(mix([.055, .05, .048], [.34, .27, .19], clamp(n * m * 2.2 - .35)), [.42, .41, .4], smooth(.62, .95, ny) * (.35 + .5 * n)); };
function cinder(mass, tops, rest, H) {
  const embers = (x, y, z) => smooth(.1, .02, Math.abs(noise(x * 1.5, y * 1.1, z * 1.5, 73))) * smooth(.12, .5, noise(x * .7, y * .7, z * .7, 74)) * smooth(H * .7, 0, y), col = charred(H / 2.4);
  return [0, 1, 2].map(l => {
    const s = new Shape(), stubs = tops.concat(rest).map(c => ({ ...c, burnt: true, h: c.h * .62 })).filter((c, i) => l < 2 || i % 3 === 0);
    s.add(mass[l], 'wax', { tint: (...a) => mix(col(...a), [2, .95, .24], embers(...a)), glow: (...a) => embers(...a) * .5 });
    const late = []; for (const c of stubs) candle(late, c, l + 1); for (const [m, o] of late) s.add(m, 'wax', { ...o, tint: (x, y, z, ...n) => mul([.2, .17, .14], .7 + .6 * (noise(x * 9, y * 9, z * 9, 75) * .5 + .5)), glow: 0 });
    return s.shade({ reach: H * .5, dark: .3 });
  });
}

/* ---------------------------------------------------------------- the dead under it */
// o: bow (how far the head hangs, or is thrown back), gone (which side of the face the wax took), arms (where each hand is),
// held and more: candles [x, y, z, r, h]; drowned: the wax stands as high as his waist.
function figure(o) {
  const HY = o.y ?? 1.63, HZ = .03 + Math.max(0, o.bow) * .2, coat = { r: .23, w: .085, len: .95, seed: o.seed * 7, top: 1.42 }, R = rng(o.seed * 31);
  // the robe: narrow at the shoulders, deep folds that open toward the hem
  const robe = (x, y, z) => { const a = Math.atan2(x, z), k = clamp(1.4 - y, 0, 1.4) / 1.4, w = lerp(.135, .27, k ** .9) + .05 * k ** .6 * Math.sin(a * 7 + noise(Math.sin(a) * 2, y * 1.2, Math.cos(a) * 2 + o.seed, 61) * 3), q = hyp(x / 1.14, (z + .02 - .1 * Math.max(0, o.bow) * (1 - k)) / .84); return Math.max(q - w, y - 1.36) * .8; };
  const arm = ([hx, hy, hz]) => {
    const s = Math.sign(hx) || 1, H = [hx, hy, hz], e = [s * (.235 + Math.abs(hx) * .2), Math.min(1.08, hy - .03), .05 + hz * .25], w = mix(e, H, .62), g = [];
    for (let i = 0; i < 4; i++) g.push(S.limb([hx + s * .022, hy - .028 + i * .019, hz - .012], [hx - s * .012, hy - .03 + i * .02, hz + .036], .0115, .0085));
    return { sleeve: S.blend(.045, S.limb([s * .165, 1.31, 0], e, .062, .058), S.limb(e, w, .056, .066), S.limb(mix(e, w, .75), [w[0], w[1] - .2, w[2] - .03], .05, .012)), hand: S.blend(.012, S.limb(mix(e, H, .5), [hx + s * .012, hy, hz - .03], .023, .02), S.ellipsoid([.02, .044, .026], [hx + s * .014, hy, hz - .008]), ...g) };
  };
  const A = o.arms.map(arm), chest = S.blend(.07, S.ellipsoid([.2, .085, .105], [0, 1.31, .0]), S.limb([0, 1.3, 0], [0, HY - .1, HZ * .7], .062, .046));
  const at = f => S.move(f, [0, HY, HZ], .1 * o.gone, o.bow, .12 * o.gone, 1.12), heads = at(skull(o.gone)), holes = at(HOLES);
  const mouth = o.hood ? at(S.union(S.ellipsoid([.083, .135, .13], [0, -.03, .1]), S.ellipsoid([.092, .115, .105], [0, 0, .015]))) : null;
  const cowl = o.hood ? at(S.blend(.05, S.ellipsoid([.118, .15, .135], [0, .015, -.012]), S.limb([0, .1, -.05], [.01, .15, -.15], .06, .015), S.limb([.07, -.1, -.02], [.1, -.22, .0], .05, .03), S.limb([-.07, -.1, -.02], [-.1, -.22, .0], .05, .03))) : null;
  const cloth = S.blend(.035, robe, chest, ...A.map(a => a.sleeve), ...(cowl ? [cowl] : []));
  // what came down over him: thick on the shoulders, in long tongues down the robe
  const over = (x, y, z) => { const down = Math.max(0, coat.top + (o.hood ? .3 : 0) - y), a = Math.atan2(x, z); return .004 + smooth(1.16, 1.4, y) * .012 + (runs(coat, a, down, 0) + (y < 1.36 ? runs(coat, a, down, 1) * .6 : 0)) * .62; };
  const feet = [[0, 0, .4, .05], [.1, .12, .3, .11], [-.13, -.05, .27, .15], [.27, -.14, .16, .07], [-.26, .2, .16, .06], ...(o.drowned ? [[.03, -.06, .33, .5], [-.12, -.02, .25, .74], [.15, -.1, .2, .86], [-.2, .16, .15, .4], [.21, .15, .14, .28]] : [])].map(([x, z, r, top], i) => ({ x, z, r: Math.min(r, .485 - Math.max(Math.abs(x), Math.abs(z)) * .95), top, seed: o.seed * 50 + i, w: .075, len: top * .8 }));
  const foot = melted(feet, { k: .05, cell: .25, flare: .12 }), hands = S.union(...A.map(a => a.hand)), coated = (x, y, z) => cloth(x, y, z) - over(x, y, z), wax = mouth ? S.carve(.012, coated, mouth) : coated;
  // from the brim over the lost half of the face, and down his front
  const tongue = at(S.blend(.02, S.limb([o.gone * .062, .1, .1], [o.gone * .05, -.05, .125], .024, .02), S.limb([o.gone * .05, -.05, .125], [o.gone * .055, -.2, .1], .018, .022), S.limb([o.gone * .085, .06, .07], [o.gone * .084, -.15, .07], .025, .017)));
  const all = S.blend(.025, S.union(o.hood ? S.blend(.02, wax, tongue) : wax, hands), foot);
  const mass = body(all, [-.52, 0, -.5], [.52, 1.86, .52], .0145, [2000, 560, 130], { hard: 80 }), face = carve(heads, [-.18, HY - .23, HZ - .23], [.18, HY + .23, HZ + .23], .0095, 0), faces = [620, 130, 24].map((n, l) => boxUV(normals(thin(weld(face), n, [.02, .06, .2][l]), 75)));
  const list = [...o.held, ...o.more].map(([x, y, z, r, h], i) => ({ x, y, z, r, h, wax: i % 2 ? 3 : 0, seed: o.seed * 90 + i, lean: [(R() - .5) * .08, (R() - .5) * .08] }));
  for (const c of list.slice(o.held.length)) { const y = surface(S.union(all, heads), c.x, c.z, 1.85, .03); c.y = y - c.r * .5; }
  // Where the wax is thin the cloth shows through: brown-black against ivory.
  const robeTint = oldWax(1, .7), tint = (x, y, z, nx, ny, nz) => {
    if (hands(x, y, z) < .006 && all(x, y, z) > -.02) return [.74, .62, .45];
    const n = noise(x * 13, y * 5, z * 13, 63) * .5 + .5, bare = clamp(1.3 - (over(x, y, z) - .004) / .017 - Math.max(0, ny) * 1.6 + (n - .5) * .8) * smooth(.01, .035, foot(x, y, z)) * (o.hood && tongue(x, y, z) < .012 ? 0 : 1);
    return mix(robeTint(x, y, z, nx, ny, nz), mul([.17, .15, .13], .6 + n * .8), bare * .94);
  };
  const bone = (x, y, z) => { const lost = smooth(-.012, .03, x * o.gone + noise(x * 30, y * 22, z * 30, 64) * .016), n = noise(x * 34, y * 30, z * 34, 65) * .5 + .5; return mix(mul(mix([.6, .47, .31], [.05, .04, .035], smooth(.009, -.001, holes(x, y, z))), .7 + n * .5), [1.02, .92, .74], lost); };
  return [0, 1, 2].map(l => {
    const s = new Shape(), some = (l < 2 ? list : list.filter((c, i) => i < o.held.length || i % 2)).map(c => ({ ...c })), L = lit(some, tint, 3, .1), F = lit(some, bone, 3, .05);
    s.add(mass[l], 'wax', L); s.add(faces[l], 'bone', F);
    return candles(s, some, l === 0 ? c => c.r > .03 ? 1 : 2 : l + 1, { shade: { reach: .5, dark: .16 }, lod: l || (c => c.r > .03 ? 0 : 1) });
  });
}
// The holes of a skull: eyes, nose, the open mouth, the hollows of the cheeks.
const HOLES = S.union(S.ellipsoid([.024, .022, .036], [.033, .002, .09]), S.ellipsoid([.023, .023, .036], [-.034, .003, .09]), S.limb([.007, -.034, .1], [.0, -.014, .1], .011, .005), S.limb([-.007, -.034, .1], [0, -.014, .1], .011, .005), S.ellipsoid([.026, .026, .045], [0, -.083, .088]), S.ellipsoid([.02, .03, .03], [.07, -.04, .045]), S.ellipsoid([.02, .03, .03], [-.07, -.04, .045]));
// A dead man's head about the middle of his skull, looking to +z, his mouth fallen open; wax over the side `gone` (1: his left).
function skull(gone) {
  const bone = S.carve(.008, S.blend(.03, S.ellipsoid([.078, .086, .097], [0, .035, -.01]), S.box([.047, .03, .035], [0, -.03, .05], .025), S.ellipsoid([.072, .017, .04], [0, -.018, .055]), S.limb([.052, -.07, .0], [.018, -.118, .068], .019, .02), S.limb([-.052, -.07, 0], [-.018, -.118, .068], .019, .02), S.limb([-.018, -.118, .068], [.018, -.118, .068], .02), S.limb([.045, .026, .08], [-.045, .026, .08], .015)), HOLES);
  const wax = S.blend(.025, S.ellipsoid([.062, .1, .088], [gone * .036, .028, .02]), S.limb([gone * .042, .0, .08], [gone * .046, -.1, .074], .02, .015), S.limb([gone * .02, .05, .092], [gone * .022, -.058, .1], .013, .01), S.limb([gone * .064, -.02, .045], [gone * .066, -.165, .05], .018, .012));
  return S.blend(.014, bone, wax);
}

/* ---------------------------------------------------------------- the shapes */
const parts = {
  candle() {
    const c = { x: 0, z: 0, r: .037, h: .272, wax: 0, seed: 4, size: .072, lean: [.03, .015] };
    return [0, 1, 3].map((q, l) => { const s = new Shape(), late = l < 2 ? [[pool(.058, .056, .012, [12, 7][l], 3, 3 - l), { tint: oldWax(1.1) }]] : []; for (const [m, o] of late) s.add(m, 'wax', o); return candles(s, [{ ...c }], q, { shade: { reach: .2, dark: .5 } }); });
  },

  candles_few() {
    const list = () => [[0, -.02, .036, .33, 0], [.105, .035, .03, .215, 1], [-.085, .07, .041, .14, 0], [.03, .125, .026, .09, 3], [-.12, -.055, .024, .225, 0], [.07, -.115, .03, .12, 2], [-.02, -.15, .021, .055, 0]].map(([x, z, r, h, wax], i) => ({ x, z, r, h, wax, seed: 20 + i, lean: [(i % 3 - 1) * .05, (i % 2 - .5) * .06], burnt: i === 6 }));
    return [1, 2, 3].map((q, l) => { const s = new Shape(); if (l < 2) s.add(pool(.29, .28, .04, [18, 9][l], 8, 3 - l), 'wax', lit(list())); return candles(s, list(), l ? q : c => c.seed < 21 ? 0 : 1, { shade: { reach: .4, dark: .4 }, lod: l || (c => c.r > .035 ? 0 : 1) }); });
  },

  // A crowd that burnt down into one lump, with those that came after on top of it.
  candles_many() {
    const stumps = [[0, 0, .2, .2], [-.24, .06, .15, .13], [.23, -.1, .17, .11], [.1, .25, .14, .075], [-.12, -.27, .15, .09], [.46, .14, .13, .05], [-.48, -.14, .13, .06], [-.33, .37, .12, .04], [.33, -.4, .13, .05], [.36, .42, .1, .03], [-.1, -.5, .09, .04]].map(([x, z, r, top], i) => ({ x, z, r, top, seed: 60 + i, w: .08, len: .2 }));
    const f = melted(stumps, { k: .035, cell: .2, flare: .16 }), mass = body(f, [-.66, -.03, -.6], [.66, .32, .6], .017, [640, 180, 44]);
    const list = () => [[.02, 0, .062, .33, 0], [-.21, .07, .05, .3, 1], [.24, -.11, .055, .2, 0], [.1, .24, .042, .26, 3]].map(([x, z, r, h, wax], i) => ({ x, z, y: surface(f, x, z, .5, .02) - .02, r, h, wax, seed: 70 + i, lean: [(i % 3 - 1) * .05, .03] })).concat(growOn(f, 19, { seed: 5, rx: .56, rz: .5, top: .4, r: [.016, .034], h: [.05, .24], step: .02 }).filter(c => hyp(c.x - .02, c.z) > .1 && hyp(c.x + .21, c.z - .07) > .09 && hyp(c.x - .24, c.z + .11) > .09 && hyp(c.x - .1, c.z - .24) > .08));
    return [0, 1, 2].map(l => { const s = new Shape(); let all = list(); s.add(mass[l], 'wax', lit(all)); if (l === 2) all = all.filter((c, i) => !c.burnt && (i < 4 || i % 3)); return candles(s, all, l ? l + 1 : c => c.r > .04 ? 1 : 2, { shade: { reach: .7, dark: .28 }, lod: l ? l : c => c.r > .04 ? 0 : 1 }); });
  },

  // A carpet: low swells of old wax, small lights on every one of them, a few that went out.
  candle_drift() {
    const R = rng(33), swells = [[-1.2, -.5, .62, .15], [.9, .35, .7, .17], [.25, -1.05, .5, .1], [-.75, .95, .55, .11], [1.75, -.55, .42, .08], [-1.95, .35, .36, .07], [.2, .1, .5, .07], [1.5, 1.1, .38, .06], [-.2, -.35, .5, .06], [2.1, .35, .3, .05], [-2, -.9, .3, .05], [.45, 1.45, .35, .05], [-1.55, 1.35, .28, .04], [1.2, -1.4, .34, .05], [-.6, -1.5, .36, .05]].map(([x, z, r, top], i) => ({ x, z, r, top, seed: 200 + i, w: .13, len: .2 }));
    const f = melted(swells, { k: .07, cell: .5, flare: .7 }), mass = body(f, [-2.5, -.05, -2.05], [2.5, .34, 2.05], .045, [320, 110, 22], { error: [.035, .12, .3] });
    const list = growOn(f, 48, { seed: 17, rx: 2.3, rz: 1.8, top: .3, r: [.022, .062], h: [.05, .27], out: .1, gap: 2, step: .04 }); for (const c of list) c.h = Math.min(c.h, .4 - c.y);
    return [0, 1, 2].map(l => {
      const s = new Shape(), some = (l === 0 ? list : l === 1 ? list.filter((c, i) => c.r > .036 || i % 5 < 3) : list.filter(c => !c.burnt).slice(0, 35).map(c => ({ ...c, r: c.r * 1.25, size: clamp(c.r * 1.7, .06, .5) }))).map(c => ({ ...c }));
      s.add(mass[l], 'wax', lit(some));
      return candles(s, some, [2, 3, 4][l], { shade: { reach: .5, dark: .42 }, lod: Math.max(1, l) });
    });
  },

  // Three steps of an altar's stair, drowned: rows of lights, each row's wax hanging over the next.
  candle_bank() {
    const R = rng(71), steps = [[1.34, .24, .4], [1.24, .52, 0], [1.1, .8, -.36]], drums = [];
    for (const [hx, top, z] of steps) for (let x = -hx; x <= hx; x += .26 + R() * .16) drums.push({ x: clamp(x + (R() - .5) * .1, -hx, hx), z: z + (R() - .5) * .07 + .05, r: .16 + R() * .07, top: top + (R() - .5) * .07, seed: drums.length + 300, w: .13, len: .42 });
    const f = melted(drums, { k: .05, cell: .3, flare: .1 }), solid = S.union(f, ...steps.map(([hx, top, z]) => S.box([hx, top / 2, .24], [0, top / 2 - .03, z - .06], .01)));
    const mass = body(solid, [-1.56, -.05, -.74], [1.56, .98, .74], .028, [1150, 330, 70]);
    const list = growOn(solid, 40, { seed: 9, rx: 1.75, rz: .85, top: 1, r: [.024, .058], h: [.07, .3], gap: 1.7, step: .03, low: .1, where: x => Math.abs(x) < 1.36, out: .1 }); for (const c of list) c.h = Math.min(c.h, 1.1 - c.y - .06);
    return [0, 1, 2].map(l => {
      const s = new Shape(), some = (l < 2 ? list : list.filter((c, i) => !c.burnt && i % 5 < 2 + (c.r > .04)).map(c => ({ ...c, r: c.r * 1.2, size: clamp(c.r * 1.7, .06, .5) }))).map(c => ({ ...c }));
      s.add(mass[l], 'wax', lit(some));
      return candles(s, some, l === 0 ? c => c.r > .045 ? 1 : 2 : 3, { shade: { reach: 1, dark: .25 }, lod: l ? l : c => c.r > .048 ? 0 : 1 });
    });
  },

  // An iron stand: three clawed feet, a twisted stem, a pan with one thick light and a ring of thin ones, long drips under it.
  candle_tall() {
    const iron = (x, y, z) => { const n = noise(x * 21, y * 9, z * 21, 51) * .5 + .5; return mul(mix([.5, .47, .44], [.62, .42, .27], n * n), .55 + .45 * smooth(0, .4, y)); };
    const list = () => [{ x: 0, z: 0, r: .05, h: .32, wax: 0, seed: 501, lean: [.03, -.02], y: 1.44 }, ...[0, 1, 2, 3, 4, 5].map(i => ({ x: Math.sin(i * 1.047 + .3) * .17, z: Math.cos(i * 1.047 + .3) * .17, y: 1.43, r: .019 + (i % 3) * .003, h: [.2, .1, .26, .05, .15, .21][i], wax: i % 3, seed: 510 + i, lean: [(i % 2 - .5) * .1, (i % 3 - 1) * .08], burnt: i === 3 }))];
    return [0, 1, 2].map(l => {
      const s = new Shape(), seg = [8, 5, 3][l], all = l === 2 ? list().filter((c, i) => i !== 3 && i !== 4) : list(), R = rng(8);
      const twist = m => l ? m : warp(m, (x, y, z) => { const a = y * 9; return [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)]; }, 50);
      s.add(twist(lathe(l === 2 ? [[.03, .1], [.024, 1.4]] : l ? [[.03, .2], [.045, .3], [.022, .4], [.022, 1.3], [.05, 1.4]] : [[.022, .16], [.045, .24], [.05, .29], [.026, .36], [.023, .5], [.021, .68], [.022, .78], [.046, .82], [.022, .87], [.02, 1.05], [.021, 1.28], [.034, 1.34], [.075, 1.41]], l ? seg : 5, { hard: 45 })), 'iron', { tint: iron });
      s.add(lathe(l === 2 ? [[.06, 1.36], [.235, 1.42], [0, 1.43]] : [[.06, 1.385], [.21, 1.39], [.245, 1.43], [.235, 1.45], [.2, 1.42], [0, 1.42]], [16, 9, 6][l], { hard: 40 }), 'iron', { tint: iron });
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5, p = (r, y, w) => [Math.sin(a) * r, y, Math.cos(a) * r, w]; s.add(tube(l === 2 ? [p(.01, .3, .022), p(.225, .01, .02)] : l ? [p(.01, .33, .02), p(.12, .21, .02), p(.225, .02, .022)] : [p(.015, .34, .018), p(.09, .33, .018), p(.15, .2, .017), p(.18, .07, .018), p(.215, .025, .026), p(.245, .02, .008)], l ? 3 : 5, { cap: false }), 'iron', { tint: iron }); }
      if (l < 2) s.add(pool(.225, .225, .05, l ? 8 : 14, 4, 2), 'wax', { at: [0, 1.425, 0], ...lit(all.map(c => ({ ...c, y: 1.43 }))) });
      for (let i = 0; i < [11, 5, 2][l]; i++) { const a = i * TAU / [11, 5, 2][l] + R() * .35, L = .07 + R() ** 1.6 * .34, w = [.011, .015, .024][l] * (.8 + R() * .6), p = (y, k) => [Math.sin(a) * .235, y, Math.cos(a) * .235, w * k]; s.add(tube(l ? [p(1.44, 1.2), p(1.44 - L, .1)] : [p(1.455, .8), p(1.42, 1.2), p(1.42 - L * .7, .6), p(1.42 - L * .95, .75), p(1.42 - L, .05)], l ? 3 : 5, { cap: false }), 'wax', { tint: (x, y) => mix([.8, .66, .44], [1.5, 1.15, .7], smooth(1.1, 1.46, y)), glow: (x, y) => .06 * smooth(1.2, 1.46, y) }); }
      if (!l) s.add(pool(.16, .13, .03, 11, 9, 2), 'wax', { at: [.06, 0, .05], tint: oldWax(.8) });
      return candles(s, all, l === 0 ? c => c.r > .03 ? 0 : 1 : l + 1, { shade: { reach: .7, dark: .35 }, lod: l || (c => c.r > .03 ? 0 : 1) });
    });
  },

  // A lantern of horn: thin scraped panes in an iron cage, lit from within; one pane is gone and there the candle shows.
  lantern() {
    const rust = (x, y, z) => { const n = noise(x * 40, y * 40, z * 40, 53) * .5 + .5; return mix([.42, .4, .38], [.66, .44, .28], n * n); };
    return [0, 1, 2].map(l => {
      const s = new Shape(), n = 6, at = (i, r, y) => [Math.sin(i * TAU / n + .52) * r, y, Math.cos(i * TAU / n + .52) * r];
      s.add(lathe(l === 2 ? [[.13, 0], [.12, .05]] : [[.125, 0], [.14, .012], [.14, .035], [.118, .05], [0, .05]], n, { hard: 30, from: .52 }), 'iron', { tint: rust });
      s.add(lathe(l === 2 ? [[.148, .33], [.03, .43]] : [[.1, .33], [.148, .325], [.146, .345], [.1, .385], [.05, .405], [.042, .43], [.056, .437], [.02, .455]], n, { hard: 30, from: .52 }), 'iron', { tint: (x, y, z, ...m) => mul(rust(x, y, z), y > .38 ? .62 : 1) });
      if (l < 2) { const ring = []; for (let k = 0; k <= (l ? 5 : 10); k++) { const a = k / (l ? 5 : 10) * TAU; ring.push([Math.sin(a) * .032, .468 - Math.cos(a) * .026, 0, .0055]); } s.add(tube(ring, l ? 3 : 4, { cap: false }), 'iron', { tint: rust }); }
      for (let i = 0; i < n; i++) {
        const a = at(i, .118, .04), b = at(i, .13, .338);
        if (l < 2) s.add(tube([[...a, .0085], [...b, .0085]], l ? 3 : 4, { cap: false }), 'iron', { tint: rust });
        if (l === 0 && i !== 4) { const c = at(i + 1, .1265, .24), d = at(i, .1265, .24); s.add(tube([[...d, .0045], [...c, .0045]], 3, { cap: false }), 'iron', { tint: rust }); }
        if (i === 4 && l < 2) continue;
        const A = at(i, .113, .045), B = at(i + 1, .113, .045), C = at(i + 1, .124, .335), D = at(i, .124, .335), g = l ? 1 : 3, m = { p: [], n: [], uv: [], i: [] };
        for (let v = 0; v <= g; v++) for (let u = 0; u <= g; u++) { const e = mix(A, B, u / g), h = mix(D, C, u / g), q = mix(e, h, v / g), out = 1 + (l ? 0 : .05 * Math.sin(u / g * PI) * Math.sin(v / g * PI)); m.p.push(q[0] * out, q[1], q[2] * out); m.n.push(q[0], 0, q[2]); m.uv.push(u / g * .12, v / g * .3); }
        for (let v = 0; v < g; v++) for (let u = 0; u < g; u++) { const o = v * (g + 1) + u; m.i.push(o, o + 1, o + g + 1, o + 1, o + g + 2, o + g + 1); }
        const pane = 1 - .22 * (i % 3 === 1), hot = y => Math.exp(-(((y - .19) / .085) ** 2));
        s.add(normals(m, 60), 'wax', { tint: (x, y, z) => l ? [1.75, .98, .36] : mul(mix([1.1, .52, .16], [2, 1.25, .5], hot(y)), pane * (.85 + .25 * noise(x * 30, y * 24, z * 30, 54))), glow: (x, y) => l ? .5 : (.2 + .5 * hot(y)) * pane });
      }
      s.shade({ reach: .3, dark: .45 }); const flames = new Shape();
      if (l < 2) candles(flames, [{ x: 0, z: 0, y: .045, r: .032, h: .1, seed: 3, wax: 0, size: .075 }], l + 1, { shade: false, lod: l });
      return l < 2 ? s.join(flames) : s;
    });
  },

  // A basket of iron bands on three legs, heaped with embers, five tongues of fire standing in it. (Amber: nothing here burns red.)
  brazier() {
    const iron = (x, y, z) => { const n = noise(x * 13, y * 13, z * 13, 55) * .5 + .5, h = smooth(.5, .72, y) * (1 - smooth(.78, .9, y)); return mix(mix([.44, .41, .39], [.6, .4, .26], n * n), [.95, .5, .2], h * .3); };
    return [0, 1, 2].map(l => {
      const s = new Shape(), seg = [18, 10, 6][l], R = rng(12), bowl = y => lerp(.2, .43, smooth(.36, .86, y) ** .8);
      s.add(lathe(l === 2 ? [[.12, .4], [.43, .86], [.36, .8]] : [[.05, .4], [.2, .42], [.24, .47], [.22, .5], [0, .47]], seg, { hard: 40 }), 'iron', { tint: iron });
      if (l < 2) {
        for (const [y, w] of [[.64, .02], [.85, .03]]) { const r = bowl(y); s.add(lathe([[r - .012, y - w], [r + .012, y - w], [r + .014, y + w], [r - .01, y + w], [r - .012, y - w]], seg, { hard: 30 }), 'iron', { tint: iron }); }
        for (let i = 0; i < (l ? 7 : 11); i++) { const a = i / (l ? 7 : 11) * TAU, p = (y, r, w) => [Math.sin(a) * r, y, Math.cos(a) * r, w]; s.add(tube(l ? [p(.44, .21, .018), p(.93, .45, .014)] : [p(.44, .21, .016), p(.6, .31, .015), p(.8, .41, .014), p(.93, .447, .012), p(.99, .43, .004)], l ? 3 : 4, { cap: false }), 'iron', { tint: iron }); }
      }
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .3, p = (y, r, w) => [Math.sin(a) * r, y, Math.cos(a) * r, w]; s.add(tube(l ? [p(.48, .2, .026), p(0, .4, .022)] : [p(.52, .24, .02), p(.4, .2, .026), p(.2, .27, .022), p(.06, .36, .022), p(.012, .42, .02), p(.012, .445, .008)], l ? 3 : 5, { cap: false }), 'iron', { tint: iron }); }
      // the embers: dark lumps with light in the cracks between them
      const coal = (x, y, z) => clamp(.24 - noise(x * 19, y * 19, z * 19, 56) * 2.1 - (y - .78) * 1.2);
      s.add(warp(lathe(l === 2 ? [[.38, .78], [0, .9]] : [[.24, .52], [.34, .7], [.38, .79], [.27, .85], [.13, .875], [0, .88]], seg, { hard: 60 }), (x, y, z) => { const n = noise(x * 11, y * 11, z * 11, 57); return [x * (1 + n * .1), y + n * .045, z * (1 + n * .1)]; }, 35), 'rock', { tint: (x, y, z) => { const c = coal(x, y, z); return mix([.3, .26, .24], [2, .92, .24], c); }, glow: (x, y, z) => coal(x, y, z) * .9 });
      if (!l) for (let i = 0; i < 5; i++) { const a = i * 1.3 + .4, e = .5 + R() * .4; s.add(tube([[Math.sin(a) * .28, .8, Math.cos(a) * .28, .045], [Math.sin(a) * .05, .86, Math.cos(a) * .05, .05], [Math.sin(a + e) * -.24, .98 + R() * .05, Math.cos(a + e) * -.24, .034]], 5), 'bark', { tint: (x, y, z) => mix([.2, .17, .15], [1.8, .8, .2], clamp(noise(x * 24, y * 24, z * 24, 58) * 1.6 - .3)), glow: (x, y, z) => clamp(noise(x * 24, y * 24, z * 24, 58) * 1.6 - .3) * .8 }); }
      s.shade({ reach: .8, dark: .35 });
      for (const [x, z, h, i] of [[.02, .01, .27, 0], [-.13, .05, .23, 1], [.13, -.06, .25, 2], [.05, .14, .2, 3], [-.05, -.15, .21, 4], [.2, .12, .13, 5], [-.21, -.09, .14, 6]].slice(0, [7, 5, 3][l])) flame(s, x, .84, z, h / (l === 1 ? 1.2 : l ? 1.7 : 1), { lod: l, wide: [.27, .3, .2][l], sway: .3, tint: [2.5, 1, .26] });
      return s;
    });
  },

  wax_mound_a: () => mound('wax_mound_a', { size: [6, 2.4, 5], seed: 4, n: 17, cell: .075, k: .13, r: [.42, .95], w: .24, counts: [1500, 420, 100], candles: 26, c: [.045, .15], h: [.12, .7], tall: [[.25, -.1, 1.72, .5], [-1.05, .35, 1.25, .55]] }),
  wax_mound_b: () => mound('wax_mound_b', { size: [10, 4.6, 9], seed: 9, n: 30, cell: .115, k: .2, r: [.6, 1.5], w: .36, counts: [2300, 620, 130], candles: 34, c: [.06, .2], h: [.2, 1], tall: [[-.4, .2, 3.55, .7], [1.5, -.8, 2.9, .8], [-2, -.9, 2.3, .8]] }),
  wax_hill: () => mound('wax_hill', { size: [24, 11, 22], seed: 21, n: 66, cell: .2, k: .3, r: [.9, 2.7], w: .62, counts: [4600, 1100, 220], candles: 104, c: [.07, .34], h: [.3, 1.7], tall: [[.6, -.5, 9.3, 1.15], [-2.6, .8, 7.6, 1.35], [3.2, 1.4, 6.6, 1.3], [-.4, -4, 7, 1.4], [2.6, -3.6, 5.2, 1.3]] }),

  // One light lit on the stump of the last, a hundred times over.
  wax_pillar() {
    const drums = [[0, 0, .66, .38, .5], [.03, .02, .55, 1.05, .8], [-.03, .03, .47, 1.85, .9], [.04, -.03, .42, 2.7, 1.1], [0, 0, .35, 3.5, 1.1], [.02, .02, .28, 4.15, 1], [.34, .2, .24, .75, .5], [-.38, -.1, .22, .62, .4], [-.12, .4, .22, .95, .5], [.3, -.28, .2, 1.4, .8]].map(([x, z, r, top, len], i) => ({ x, z, r, top, len, seed: 800 + i, w: .15 }));
    const f = melted(drums, { k: .07, cell: .4, flare: .1 }), mass = body(f, [-.95, 0, -.95], [.95, 4.4, .95], .05, [1300, 380, 90]);
    const list = [{ x: .02, z: .02, y: 4.02, r: .085, h: .72, wax: 0, seed: 810, lean: [.02, .02], size: .17 }].concat(growOn(f, 24, { seed: 3, rx: .74, rz: .74, top: 4.4, r: [.028, .06], h: [.1, .38], gap: 1.2, step: .04, where: (x, y) => y < 3.9 }));
    return grown(mass, list, { reach: 1.6 });
  },

  // Three of the pilgrims who stayed. The wax ran over them while they stood and prayed; under it a robe, a hand, half a face.
  wax_figure_a: () => figure({ seed: 1, y: 1.61, bow: .3, hood: true, gone: 1, arms: [[.03, 1.12, .3], [-.03, 1.04, .3]], held: [[0, .98, .315, .03, .33]], more: [[.17, 1.4, -.02, .025, .13], [-.19, 1.4, .02, .029, .2], [-.13, 1.42, -.06, .02, .09]] }),
  wax_figure_b: () => figure({ seed: 2, y: 1.63, bow: -.42, hood: false, gone: -1, arms: [[.34, 1.17, .22], [-.35, 1.03, .25]], held: [[.325, 1.13, .235, .028, .26], [-.335, .99, .265, .032, .33]], more: [[.17, 1.4, 0, .024, .11], [-.16, 1.4, -.02, .027, .16], [.25, 1.2, .03, .02, .08]] }),
  wax_figure_c: () => figure({ seed: 3, y: 1.5, bow: .62, hood: true, gone: 1, drowned: true, arms: [[.1, 1.0, .34], [-.04, .96, .35]], held: [[.03, .93, .37, .035, .3]], more: [[.0, 1.6, .02, .03, .17], [.08, 1.58, .04, .021, .1], [-.07, 1.58, -.02, .025, .13], [.19, 1.36, -.03, .024, .13], [-.2, 1.34, .02, .03, .1]] }),

  wax_cinder: () => mound('wax_cinder', { dead: true, size: [6.5, 2.6, 5.5], seed: 14, n: 16, cell: .085, k: .1, r: [.4, 1], w: .26, counts: [1500, 420, 100], candles: 12, c: [.06, .16], h: [.12, .8], tall: [[.5, .1, 1.75, .55], [-1.1, -.3, 1.3, .6], [1.6, -.6, 1, .5]] }),

  // What was lit for somebody great: as thick as a trunk, still burning, its own children round its foot.
  candle_giant() {
    const drums = [[0, 0, .43, 3.35, 2.9], [.03, .02, .5, 1.5, 1.1], [.12, .1, .58, .5, .45], [-.3, .16, .4, .3, .25], [.25, -.3, .38, .72, .6], [-.2, -.26, .36, 1.15, .9], [.42, .22, .28, .24, .2], [-.5, -.12, .24, .16, .1]].map(([x, z, r, top, len], i) => ({ x, z, r, top, len, seed: 900 + i, w: i ? .13 : .2 }));
    const f = melted(drums, { k: .06, cell: .5, flare: .03 }), mass = body(S.carve(.06, f, S.ellipsoid([.3, .3, .3], [.04, 3.42, .03]), S.ellipsoid([.17, .5, .26], [.26, 3.42, .26])), [-.95, 0, -.95], [.95, 3.7, .95], .045, [1600, 420, 100]);
    const shine = { x: .02, z: .02, y: 3.0, r: .2, h: .3, size: .8 }, list = growOn(f, 13, { seed: 31, rx: .8, rz: .8, top: 1.2, r: [.028, .06], h: [.1, .36], step: .04, low: .05, where: (x, y, z) => hyp(x, z) > .5 });
    return [0, 1, 2].map(l => {
      const s = new Shape(), some = (l < 2 ? list : list.filter((c, i) => !c.burnt && i % 2)).map(c => ({ ...c })), L = lit([...some, shine], oldWax(1, 1.6), 2.6, .16);
      s.add(mass[l], 'wax', { tint: L.tint, glow: (x, y, z) => Math.max(L.glow(x, y, z), .34 * smooth(2.1, 3.35, y) ** 1.5) }); s.add(tube(l === 2 ? [[.03, 3.1, .02, .04], [.03, 3.42, .03, .02]] : [[.02, 3.05, .02, .045], [.03, 3.28, .02, .036], [.08, 3.44, .04, .026]], l ? 3 : 6), 'wax', { tint: (x, y) => y > 3.4 ? [2, 1, .3] : SOOT, glow: (x, y) => y > 3.4 ? .8 : 0 });
      candles(s, some, l === 0 ? c => c.r > .04 ? 1 : 2 : l + 1, { shade: { reach: 1, dark: .28 }, lod: Math.max(1, l) });
      return flame(s, .05, 3.36, .03, [1.0, .86, .62][l], { lod: l, sway: .4 });
    });
  },
  // And one that is done: a hollow stump, its rim broken, soot down its throat.
  candle_stump() {
    const drums = [[0, 0, .58, 1.72, 1.4], [.05, .04, .64, .7, .5], [.35, .3, .36, .5, .4], [-.42, .1, .34, .34, .3], [.1, -.42, .36, .95, .8], [.5, -.25, .26, .22, .15], [-.3, .46, .26, .16, .1]].map(([x, z, r, top, len], i) => ({ x, z, r, top, len, seed: 940 + i, w: i ? .16 : .21 }));
    const f = melted(drums, { k: .06, cell: .5, flare: .06 }), hollow = S.carve(.05, f, S.rough(S.ellipsoid([.42, 1.25, .42], [.02, 1.75, .02]), .08, .2, 7), S.rough(S.ellipsoid([.34, .95, .5], [.22, 1.75, .6]), .1, .25, 8), S.rough(S.ellipsoid([.45, .3, .3], [-.5, 1.8, -.25]), .07, .2, 9));
    const mass = body(hollow, [-1, 0, -1], [1, 1.95, 1], .045, [1000, 300, 80]), tint = oldWax(.8, 1.2);
    return mass.map((m, l) => {
      const s = new Shape(), soot = (x, y, z) => { const q = hyp(x - .02, z - .02), a = Math.atan2(x, z); return Math.max(smooth(.56, .42, q) * smooth(.35, .5, y) * .95, smooth(.05, .5, noise(a * 3.1, y * .7, 4, 91) + (y - 1) * .45) * .85); };
      s.add(m, 'wax', { tint: (x, y, z, ...n) => mix(mul(tint(x, y, z, ...n), 1 - .5 * smooth(1.1, 1.7, y)), SOOT, soot(x, y, z)) }); s.add(tube([[.02, .45, .02, .05], [.05, .95, .03, .04], [.19, 1.12, .05, .022]], l ? 3 : 5), 'wax', { tint: SOOT });
      return s.shade({ reach: .8, dark: .24 });
    });
  },

  // A wall somebody built to keep it back.
  wax_fall() {
    const R = rng(5), tops = x => 4.9 - .32 * Math.abs(x - .8) - smooth(1.6, 3.6, -x) * 1.5 + noise(x * 1.1, 2, 3, 81) * .7, drums = [];
    for (const [z, k, r, n, w] of [[-.35, .97, .62, 8, .3], [.35, .66, .62, 7, .32], [.85, .36, .66, 7, .34], [1.05, .1, .62, 6, .34]]) for (let i = 0; i < n; i++) { const x = lerp(-2.7, 3, (i + .5 + (R() - .5) * .5) / n), top = Math.max(.12, tops(x) * k * R.range(.86, 1.04)); drums.push({ x, z: z + (R() - .5) * .25, r: r * R.range(.8, 1.1), top, seed: drums.length + 600, w, len: top * R.range(.4, .95) }); }
    const f = melted(drums, { k: .12, cell: .9, flare: .06 }), mass = body((x, y, z) => Math.max(f(x, y, z), -.72 - z), [-3.6, 0, -.8], [3.9, 5.4, 1.95], .085, [2100, 600, 150]);
    const list = growOn(f, 40, { seed: 12, rx: 3.7, rz: 1.7, top: 5.6, r: [.04, .12], h: [.12, .6], gap: 1.5, step: .06, where: (x, y, z) => z > -.55 && y < 5.05 }), late = [];
    for (let c = 0; c < 9; c++) for (let x = -3.9 + R() * .4; x < 3.9;) { const w = R.range(.6, 1.25), h = .52, y = c * h; if (y + h < tops(x + w / 2) + .12 && x + w < 4) late.push([x + w / 2, y, w - .025, h - .02, -.92 + (R() - .5) * .07, R()]); x += w; }
    return grown(mass, list, { reach: 1.8, tint: oldWax(1, 2), big: .075, more: (s, l) => { for (const [x, y, w, h, z, r] of late) if (l < 2) s.add(box(w, h, .62, l || x > -2.6 && x < 2.4 && y > 1 && y < 3 ? 0 : .035), 'stone', { at: [x, y, z], rot: [0, (r - .5) * .05, 0], tint: (px, py, pz, nx, ny) => mul([.62, .62, .6], (.62 + r * .4) * (.75 + .3 * smooth(0, 3, py)) * (ny > .5 ? .8 : 1)) }); if (l === 2) for (const [x, w, h] of [[-3.1, 1.5, 2.3], [-1.1, 2.5, 4], [1.4, 2.5, 4.6], [3.2, 1.3, 3.9]]) s.add(box(w, h, .62), 'stone', { at: [x, 0, -.92], tint: [.45, .45, .44] }); } });
  },

  // Two hills that met over the road.
  wax_arch() {
    const R = rng(77), drums = []; for (const s of [-1, 1]) for (const [x, z, r, top] of [[3.1, 0, .62, 4.2], [3.5, .28, .48, 3.0], [3.3, -.42, .46, 3.6], [2.78, .42, .38, 1.9], [3.72, -.22, .4, 2.1], [2.9, -.68, .36, 1.15], [3.45, .7, .38, .85], [2.62, -.25, .34, .55], [3.15, .92, .28, .3], [3.7, -.75, .26, .4]]) drums.push({ x: s * x, z: z * s, r: r * R.range(.9, 1.1), top: top * R.range(.88, 1.08), seed: drums.length + 700, w: .2, len: top * R.range(.4, .9) });
    const legs = melted(drums, { k: .1, cell: .7, flare: .1 }), span = (x, y, z) => {        // thin at its crown, thick in the haunches, ribbed by what ran over it
      const h = Math.max(0, y - 2.6) / 2.5, q = hyp(x / 3.1, h), a = Math.atan2(x / 3.1, h), k = Math.abs(a) / 1.571, w = .3 + .3 * k * k + .1 * noise(a * 2.4, 1, 5, 82), rib = Math.sqrt(Math.max(0, Math.sin(a * 17 + noise(a * 5, z, 2, 84) * 2.5))) * .09;
      return Math.max((hyp((q - 1) * 2.7, z * .82 + noise(a * 2.6, 3, 1, 83) * .34) - w - rib) * .8, 1 - y);
    };
    const f = S.blend(.22, legs, span), mass = body(f, [-4.15, 0, -1.3], [4.15, 6, 1.3], .09, [2000, 620, 210], { error: [.02, .04, .06] });
    const list = growOn(f, 44, { seed: 6, rx: 4.1, rz: 1.1, top: 6, r: [.035, .1], h: [.1, .5], gap: 1.4, step: .06, where: (x, y) => Math.abs(x) > 2.3 || y > 3 });
    const hung = []; for (let i = 0; i < 46; i++) { const x = (R() - .5) * 4.4, z = (R() - .5) * .8; let y = 2.9 + R() * .1; if (f(x, y, z) < 0) continue; while (y < 5.6 && f(x, y, z) > 0) y += .05; hung.push([x, y + .06, z, Math.min(y - 2.75, .25 + R() ** 2 * 1.5), .03 + R() * .035]); }
    return grown(mass, list, { reach: 1.6, tint: oldWax(1, 2), big: .07, more: (s, l) => { for (const [x, y, z, L, w] of hung.filter((h, i) => l < 2 || i % 4 === 0)) s.add(tube(l ? [[x, y, z, w * (l + 1) * .7], [x, y - L, z, .004]] : [[x, y, z, w * 1.3], [x + .01, y - L * .3, z, w * .75], [x, y - L * .85, z, w * .5], [x, y - L * .95, z, w * .62], [x, y - L, z, .003]], l ? 3 : 5, { cap: false }), 'wax', { tint: (px, py) => mix([1, .86, .6], [.66, .5, .32], (py - 3) / 2) }); } });
  },

  // An altar nobody has seen the stone of for some hundred years: only a corner of it stands out.
  wax_altar() {
    const R = rng(41), drums = []; for (let i = 0; i < 9; i++) drums.push({ x: lerp(-1.25, 1.35, i / 8) + (R() - .5) * .15, z: .1 + (R() - .5) * .3, r: R.range(.24, .36), top: 1.12 + R() * .12, len: R.range(.5, 1) });
    for (const [x, z, r, top] of [[0, -.35, .34, 1.75], [-.55, -.4, .28, 1.5], [.52, -.42, .3, 1.58], [-1.05, -.4, .24, 1.3], [1.1, -.38, .22, 1.36], [.05, .62, .36, .42], [-.65, .66, .32, .3], [.75, .6, .34, .34], [-1.35, .5, .26, .2], [1.4, .45, .28, .16]]) drums.push({ x, z, r, top, len: top * .6 });
    drums.forEach((d, i) => { d.seed = 1000 + i; d.w = .13; });
    const f = melted(drums, { k: .05, cell: .5, flare: .07 }), mass = body(f, [-1.75, 0, -.85], [1.75, 1.95, 1.05], .042, [2000, 560, 130]);
    const tall = [[0, -.35, .075, .95, 1.7], [-.55, -.4, .055, .7, 1.45], [.52, -.42, .06, .78, 1.53], [-1.05, -.4, .045, .6, 1.25], [1.1, -.38, .05, .42, 1.31]].map(([x, z, r, h, y], i) => ({ x, z, y, r, h, wax: i % 2 ? 3 : 0, seed: 1040 + i, lean: [(i % 3 - 1) * .03, .01] }));
    const list = tall.concat(growOn(f, 38, { seed: 8, rx: 1.7, rz: 1, top: 1.9, r: [.022, .05], h: [.06, .3], gap: 1.5, step: .035, low: .1, where: (x, y, z) => tall.every(c => hyp(c.x - x, c.z - z) > .13) }));
    return grown(mass, list, { reach: 1.2, big: .042, more: (s, l) => { const st = (x, y, z, nx, ny) => mul([.6, .6, .57], .6 + .35 * (noise(x * 4, y * 4, z * 4, 85) * .5 + .5) + .1 * ny); s.add(box(3.1, .2, 1.05, l ? 0 : .03), 'stone', { at: [.02, .93, -.1], tint: st }); s.add(box(2.7, .95, .8, l ? 0 : .03), 'stone', { at: [0, 0, -.12], tint: st }); } });
  },

  // A pew somebody knelt at too long.
  wax_pew() {
    const R = rng(61), drums = []; for (let i = 0; i < 7; i++) drums.push({ x: lerp(-1, .85, i / 6) + (R() - .5) * .12, z: -.34 + (R() - .5) * .06, r: R.range(.12, .19), top: 1.06 + (R() - .5) * .08 - .2 * (i === 5), len: R.range(.3, .8) });
    for (const [x, z, r, top] of [[-.85, .05, .3, .56], [-.35, .1, .27, .52], [.2, .02, .24, .5], [-.7, .45, .3, .2], [0, .42, .26, .12], [.7, .3, .24, .1], [-1.1, .3, .2, .3]]) drums.push({ x, z, r, top, len: top * .7 }); drums.forEach((d, i) => { d.seed = 1100 + i; d.w = .1; });
    const f = melted(drums, { k: .04, cell: .4, flare: .08 }), mass = body(f, [-1.35, 0, -.7], [1.3, 1.25, .9], .035, [1000, 300, 80]);
    const list = growOn(f, 22, { seed: 13, rx: 1.25, rz: .8, top: 1.3, r: [.02, .045], h: [.05, .26], gap: 1.6, step: .03 }), wood = (x, y, z) => mul([.5, .42, .34], .55 + .5 * (noise(x * 3, y * 9, z * 9, 86) * .5 + .5));
    return grown(mass, list, { reach: .9, big: .04, more: (s, l) => {
      for (const x of [-1.16, 1.16]) { s.add(box(.075, 1.02, .52, l ? 0 : .012), 'planks', { at: [x, 0, -.1], tint: wood }); if (l < 2) s.add(lathe([[.05, 0], [.075, .05], [.06, .11], [0, .16]], l ? 5 : 8), 'planks', { at: [x, 1, -.3], tint: wood }); }
      s.add(box(2.28, .05, .44), 'planks', { at: [0, .44, -.06], tint: wood }); s.add(box(2.28, .44, .045), 'planks', { at: [0, .52, -.32], rot: [-.1, 0, 0], tint: wood }); if (l < 2) s.add(box(2.28, .06, .09), 'planks', { at: [0, .95, -.37], tint: wood });
    } });
  },

  // A wheel of lights on four chains. Its origin is its hook; hang a chain_long over it.
  candle_wheel() {
    const iron = (x, y, z) => { const n = noise(x * 7, y * 7, z * 7, 87) * .5 + .5; return mix([.42, .4, .38], [.6, .4, .26], n * n); }, R = rng(19), Y = -3.55;
    const ring = (r, n, y, k) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + k; return { x: Math.sin(a) * r, z: Math.cos(a) * r, y, r: .036 + R() * .018, h: R.range(.1, .4), wax: Math.floor(R() * 4), seed: 1200 + i + n, burnt: R() < .1, lean: [(R() - .5) * .06, (R() - .5) * .06] }; }), list = [...ring(1.6, 16, Y + .06, 0), ...ring(.72, 7, Y + .5, .3)];
    const hoop = (r, y, h, seg, w = .05) => lathe([[r - w, y], [r + w, y], [r + w, y + h], [r - w, y + h], [r - w, y]], seg, { hard: 30 });
    return [0, 1, 2].map(l => {
      const s = new Shape(), seg = [32, 16, 9][l], add = (m) => s.add(m, 'iron', { tint: iron });
      add(hoop(1.6, Y - .05, .11, seg)); add(hoop(.72, Y + .42, .09, l === 2 ? 6 : seg / 2)); add(lathe([[0, Y - .28], [.06, Y - .2], [.13, Y - .02], [.07, Y + .16], [.05, Y + .62], [.12, Y + .72], [.03, Y + .85]], [9, 6, 3][l], { hard: 40 }));
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .2, c = Math.sin(a), n = Math.cos(a); add(tube([[c * .05, Y + .02, n * .05, .026], [c * .8, Y - .07, n * .8, .024], [c * 1.6, Y, n * 1.6, .026]], l ? 3 : 4, { cap: false }));
        const L = l === 2 ? 1 : 12; if (l) add(tube([[c * 1.6, Y + .03, n * 1.6, .022], [0, -.1, 0, .022]], 3, { cap: false })); else for (let k = 0; k < L * 2; k++) { const t = (k + .5) / (L * 2), y = lerp(Y + .06, -.12, t), len = hyp(1.6, 3.4) / (L * 2), e = Math.atan2(1.6, 3.4), m = lathe([[.021, -len * .62], [.034, 0], [.021, len * .62]], 4, { hard: 180 }); add(put(put(m, { scale: k % 2 ? [1, 1, .4] : [.4, 1, 1] }), { rot: [-e, a, 0], at: [c * 1.6 * (1 - t), y, n * 1.6 * (1 - t)] })); } }
      add(tube(Array.from({ length: l ? 5 : 9 }, (_, i) => { const a = i / (l ? 4 : 8) * TAU; return [Math.sin(a) * .07, -.09 + Math.cos(a) * .085, 0, .018]; }), l ? 3 : 5, { cap: false }));
      for (const [i, c] of list.entries()) if (l < 2) { s.add(lathe([[.03, c.y - .03], [.085, c.y], [.09, c.y + .025], [0, c.y + .015]], l ? 5 : 8, { hard: 40 }), 'iron', { at: [c.x, 0, c.z], tint: iron }); if (i % (l + 1) === 0) { const L = .06 + R() * .3; s.add(tube([[c.x * 1.03, c.y + .02, c.z * 1.03, .016], [c.x * 1.035, c.y - L * .7, c.z * 1.035, .011], [c.x * 1.035, c.y - L, c.z * 1.035, .001]], 3, { cap: false }), 'wax', { tint: [1.1, .9, .6], glow: .04 }); } }
      return candles(s, l < 2 ? list.map(c => ({ ...c })) : list.filter((c, i) => !c.burnt && i % 3).map(c => ({ ...c, r: c.r * 1.2 })), l === 0 ? 2 : l + 1, { shade: { reach: .6, dark: .4, ground: false }, lod: Math.max(1, l) });
    });
  },
};

await build(parts);
