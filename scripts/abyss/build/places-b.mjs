// The Hollow: the shapes of eight far landmarks of The Hollow Heart (public/abyss/places-b.js puts them down).
//   node scripts/abyss/build/places-b.mjs [part ...]
// What must be known by its outline from a kilometre off is written for all three levels by hand: thinning by machine eats
// fingers, spires and flames first. Nothing here may read as a cross: windows have no transoms, the great church no transept.
import { Shape, box, lathe, cylinder, tube, face, extrude, carve, S, rng, noise, fbm, warp, split, put, clamp, lerp, smooth, thin, flame, build } from '../kit.mjs';

const TAU = Math.PI * 2, { sin, cos, PI, abs, hypot, atan2, sqrt, min, max, round } = Math;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(l, v.length - 1)];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });
// Height of a pointed arch over its springing, u metres off its middle: w half its width, k how steep (1 round, 2 pointed).
const arch = (u, w, k = 2) => { const R = w * k, d = abs(u) + R - w; return sqrt(max(0, R * R - d * d)); };
// n points round a circle, fn(angle, number); loop: the first again at the end.
const wheel = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n * TAU, i)), loop = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * TAU, i));
const archLine = (w, k, n) => Array.from({ length: n + 1 }, (_, i) => { const u = -w * cos(i / n * PI); return [u, arch(u, w, k)]; });

/* ---------------------------------------------------------------- colours: what a thousand years under the hill do */
const AMBER = [1.5, .84, .3], PALE = [1, .98, .92], DRIP = [.5, .56, .56];
// base: the stone's own colour; run: how much dark water has run down it; foot: metres of damp above the ground; size: its scale.
const aged = ({ base = [1, 1, 1], patch = .3, run = .5, foot = 0, top = .2, seed = 3, size = 1 } = {}) => (x, y, z, nx, ny, nz) => {
  let c = mul3(base, 1 + fbm(x / (4 * size), y / (4 * size), z / (4 * size), seed, 3) * patch * 2);
  const streak = smooth(.02, .5, noise(x * 1.3 / size, y * .09 / size, z * 1.3 / size, seed + 7)) * (1 - abs(ny) * .8); c = mix3(c, mul3(c, DRIP), streak * run);
  if (foot) c = mix3(c, mul3(base, [.34, .38, .36]), smooth(foot, 0, y + noise(x * .8, 0, z * .8, seed + 9) * foot * .5) * .7);
  return mul3(c, 1 + smooth(.4, .9, ny) * top);
};
// A panel w x h standing on y0, facing +z, cut into nu x nv.
const panel = (w, y0, y1, nu = 1, nv = 1, z = 0) => { const m = blank(); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = (i / nu - .5) * w, b = ((i + 1) / nu - .5) * w, c = lerp(y0, y1, j / nv), d = lerp(y0, y1, (j + 1) / nv); face(m, [[a, c, z], [b, c, z], [b, d, z], [a, d, z]]); } return m; };

// The fog leaves a thirtieth of what one sees at a kilometre: from afar everything that burns must burn harder.
const afar = l => [1, 1.5, 2.4][l];

const parts = {};

/* ================================================================ the Upside-down Cathedral */
// Built standing, like any church, foot at 0 and spire at 53, and only then turned over: what was the ground is the vault.
const HANG = 58.6;
// A window in a wall that faces +z: the lit pane, its mouldings standing proud, a mullion with two small heads and an eye.
function gothic(add, glass, l, { w, sill, spring, k = 1.9, at, rot, rich = true, seed = 1 }) {
  const n = by(l, rich ? 4 : 2, 2, 1), line = archLine(w, k, n * 2).map(([u, h]) => [u, spring + h]), o = { at, rot }, hot = .72 + .4 * abs(noise(seed * 3.7, 1.3, seed)), top = spring + arch(0, w, k);
  const pane = blank(); { const c = [0, lerp(sill, spring, .55), .06], ring = [[-w, sill], [w, sill], ...line.slice().reverse()]; const id = [c, ...ring.map(p => [p[0], p[1], .06])].map(p => { pane.p.push(...p); pane.n.push(0, 0, 1); pane.uv.push(p[0], p[1]); return pane.p.length / 3 - 1; }); if (l > 1) for (let j = 2; j + 1 < id.length; j++) pane.i.push(id[1], id[j], id[j + 1]); else for (let j = 1; j < id.length; j++) pane.i.push(id[0], id[j], id[j === id.length - 1 ? 1 : j + 1]); }
  glass(pane, o, (x, y) => mul3(mix3(AMBER, [1.7, 1.08, .5], .5 - .5 * cos(y * 1.1 + seed)), hot));
  if (l > 1 || l && !rich) return;
  add(rod([[-w - .12, sill - .2, .18], ...line.map(([u, h]) => [u * (1 + .12 / w), h + .1, .18]), [w + .12, sill - .2, .18]], by(l, .24, .3), 3), { ...o, warm: 1 });
  if (l || !rich) return;
  add(box(w * 2 + .9, .34, .6), { at: [at[0] + sin(rot[1]) * .3, at[1] + sill - .5, at[2] + cos(rot[1]) * .3], rot });
  add(rod([[0, sill, .12], [0, spring + arch(0, w, k) * .28, .12]], .1, 3), o, .45);
  for (const f of [-1, 1]) add(rod(archLine(w * .47, 1.8, 3).map(([u, h]) => [u + f * w * .5, spring - w * .35 + h, .12]), .09, 3), o, .45);
  if (w > 1) add(rod(loop(6, t => [sin(t) * w * .34, lerp(spring, top, .56) + cos(t) * w * .34, .12]), .09, 3), o, .45);
}
parts.upside_church = levels(l => {
  const up = new Shape(), stone = aged({ base: [.92, .96, .98], patch: .34, run: .75, seed: 31, size: 1.6 }), sooty = (x, y, z, ...n) => mul3(stone(x, y, z, ...n), 1.4 - .6 * smooth(.05, .5, noise(x * .2, y * .16, z * .2, 71)));
  // (warm: stone round a window, with the light of the window on it)
  const add = (m, { warm = 0, ...o } = {}, dark = 1) => up.add(m, 'stone', { tint: (...p) => { const c = mul3(sooty(...p), dark); return warm ? mix3(c, mul3(c, [1.7, 1.15, .62]), .8) : c; }, glow: warm * .1, ...o });
  const laid = (m, o = {}, dark = 1) => up.add({ ...m, uv: m.uv.map(v => v * .32) }, 'brick', { tint: (...p) => mul3(mul3(sooty(...p), [1.7, 1.95, 2.2]), dark), ...o });     // (cut stone in courses: the brick surface, three times its size, its red bleached out)
  const glass = (m, o, tint) => up.add(m, 'wax', { tint, glow: .34 * afar(l), ...o });
  const slate = (m, o = {}) => up.add(m, 'slate', { tint: aged({ base: [1.5, 1.7, 1.8], run: .6, seed: 37, size: 1.4 }), ...o });
  const spike = (x, y, z, w, h, a = PI / 4) => add(lathe(l ? [[w * .75, 0], [0, h]] : [[w * .7, 0], [w * .7, h * .27], [w * .95, h * .31], [w * .1, h * .93], [w * .3, h * .95], [0, h]], l > 1 ? 3 : 4, { hard: 20 }), { at: [x, y, z], rot: [0, a, 0] });
  const NA = 5.6, AI = 10.2, Z0 = -19.6, BAY = 5.6, N = 7, Z1 = Z0 + BAY * N, EAVE = 20.4, RIDGE = 31, AEAVE = 9.6;
  // Sides: aisle, lean-to roof, clerestory, buttresses with their pinnacles and flyers.
  for (const f of [-1, 1]) {
    const yaw = f * PI / 2, mid = (Z0 + Z1) / 2, long = Z1 - Z0, n = by(l, N * 2, N, 1), side = [0, yaw, 0];
    laid(panel(long, -1, AEAVE, n, by(l, 3, 1)), { at: [f * AI, 0, mid], rot: side }); laid(panel(long, 11.4, EAVE, n, by(l, 2, 1)), { at: [f * NA, 0, mid], rot: side });
    { const m = blank(), c = by(l, N, 3, 1); for (let i = 0; i < c; i++) { const a = lerp(Z0, Z1, i / c), b = lerp(Z0, Z1, (i + 1) / c), q = [[f * (AI + .5), AEAVE, a], [f * (AI + .5), AEAVE, b], [f * NA, 12.8, b], [f * NA, 12.8, a]]; face(m, f > 0 ? q.reverse() : q); } slate(m); }
    { const m = blank(), c = by(l, N, 3, 1), rows = by(l, 2, 1, 1); for (let i = 0; i < c; i++) for (let j = 0; j < rows; j++) { const a = lerp(Z0, Z1 + 1, i / c), b = lerp(Z0, Z1 + 1, (i + 1) / c), p = (t, z) => [f * lerp(NA + .7, 0, t), lerp(EAVE - .3, RIDGE, t) - sin(t * PI) * .5, z], q = [p(j / rows, a), p(j / rows, b), p((j + 1) / rows, b), p((j + 1) / rows, a)]; face(m, f > 0 ? q.reverse() : q); } slate(m); }
    if (l < 2) for (const [x, y, k] of [[AI + .2, AEAVE - .1, .5], [NA + .35, EAVE - .4, .7], [AI + .2, 1.1, .5]]) add(box(k, k, long), { at: [f * x, y, mid] });
    for (let i = 0; i < N; i++) {
      const z = Z0 + (i + .5) * BAY, s = i * 7 + f * 3; if (l > 1 && i % 2) continue;
      gothic(add, glass, l, { w: 1.5, sill: 3, spring: 5.8, at: [f * AI, 0, z], rot: side, rich: false, seed: s });
      gothic(add, glass, l, { w: l > 1 ? 2 : 1.62, sill: 13.4, spring: 16.4, at: [f * NA, 0, z], rot: side, seed: s + .5 });
    }
    for (let i = 0; i <= N; i++) {
      const z = Z0 + i * BAY, x = AI + 1.05; if (l > 1 && i % 3) continue;
      if (l < 2) { laid(box(2.6, 8.4, 1.2), { at: [f * x, -1, z] }); laid(box(1.7, 5.4, 1), { at: [f * (x - .3), 7.4, z] }); }
      spike(f * (x - .3), l > 1 ? 6 : 12.6, z, .95, l > 1 ? 11 : 5);
      if (l > 1) continue;
      // the flyer: a quarter of an arch over the aisle's roof, thick at its foot
      const m = blank(), c = by(l, 4, 2), at = (t, up2) => [f * lerp(x - 1, NA, t), 12.6 + sin(t * PI / 2) * 5.4 + (up2 ? .95 - t * .1 : 0) - (up2 ? 0 : (1 - t) * .4), z];
      for (let j = 0; j < c; j++) { const a = at(j / c), b = at((j + 1) / c), d = at((j + 1) / c, 1), e = at(j / c, 1), w = .38, F = (p, q) => [p[0], p[1], p[2] + q]; for (const [q, s2] of [[[a, b, d, e], 1], [[a, b, d, e], -1]]) { const v = q.map(p => F(p, s2 * w)); face(m, (s2 > 0) === (f < 0) ? v : v.reverse()); } const T = [F(e, w), F(d, w), F(d, -w), F(e, -w)], B = [F(a, -w), F(b, -w), F(b, w), F(a, w)]; face(m, f < 0 ? T : T.reverse()); face(m, f < 0 ? B : B.reverse()); }
      add(m);
    }
  }
  // the crest along the ridge: spikes, close together
  if (l < 2) { for (let i = 0, c = by(l, 18, 10); i < c; i++) { const z = lerp(Z0, Z1, (i + .5) / c); if (abs(z + 2.8) < 4.6) continue; add(lathe([[.22, 0], [0, by(l, 1.5, 1.8)]], 3, { hard: 20 }), { at: [0, RIDGE - .15, z] }); } add(box(.5, .5, Z1 - Z0), { at: [0, RIDGE - .3, (Z0 + Z1) / 2] }); }
  // The choir: five sides of a ten-sided drum, tall windows, a ring of chapels round its foot.
  { const seg = by(l, 5, 5, 3), rim = (r, y0, y1, r1 = r, rows = 1) => { const m = blank(); for (let k = 0; k < seg; k++) for (let j = 0; j < rows; j++) { const a = -PI / 2 + k / seg * PI, b = -PI / 2 + (k + 1) / seg * PI, P2 = (t, v) => { const q = lerp(r, r1, v); return [-sin(t) * q, lerp(y0, y1, v), Z0 - cos(t) * q]; }; const q = [P2(a, j / rows), P2(b, j / rows), P2(b, (j + 1) / rows), P2(a, (j + 1) / rows)]; face(m, q); } return m; };
    laid(rim(AI, -1, AEAVE, AI, by(l, 2, 1))); laid(rim(NA, 11, EAVE, NA, by(l, 2, 1))); slate(rim(AI + .5, AEAVE, 12.8, NA)); slate(rim(NA + .7, EAVE - .3, RIDGE, .01, by(l, 2, 1)));
    for (let k = 0; k < seg; k++) { const a = -PI / 2 + (k + .5) / seg * PI, q = cos(PI / seg / 2), at = r => [-sin(a) * r * q, 0, Z0 - cos(a) * r * q], rot = [0, PI + a, 0]; if (l < 2) gothic(add, glass, l, { w: 1.7, sill: 2.8, spring: 6, at: at(AI), rot, rich: false, seed: k + 60 }); gothic(add, glass, l, { w: 1.1, sill: 13, spring: 17, at: at(NA), rot, seed: k + 70 }); }
    if (l < 2) for (let k = 0; k <= seg; k++) { const a = -PI / 2 + k / seg * PI; laid(box(1.1, 13.4, 1.6), { at: [-sin(a) * (AI + .5), -1, Z0 - cos(a) * (AI + .5)], rot: [0, a, 0] }); spike(-sin(a) * (AI + .5), 12.4, Z0 - cos(a) * (AI + .5), .85, 4.4, a + PI / 4); } }
  // A square tower with an eight-sided spire; its corners carry pinnacles, its spire is set with hooks along the edges.
  const tower = (x, z, w, y0, y1, tip, { tiers = [], broken = 0 }) => {
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2, at = [x + sin(a) * w, 0, z + cos(a) * w], rot = [0, a, 0];
      laid(panel(w * 2, y0, y1, by(l, 2, 1), by(l, max(2, round((y1 - y0) / 5)), 1)), { at, rot });
      for (const t of l > 1 ? tiers.slice(-2) : tiers) for (const q of k === 2 && t[1] < 25 ? [] : l > 1 ? [0] : [-1, 1]) gothic(add, glass, l, { w: l > 1 ? w * .55 : w * .27, sill: t[0], spring: t[1], at: [at[0] + cos(a) * q * w * .42, 0, at[2] - sin(a) * q * w * .42], rot, rich: false, seed: x + k * 3 + q + t[0] });
      if (l < 1) { for (const y of [y1 - .5, ...tiers.map(t => t[0] - 1.5)]) add(box(w * 2 + .8, .5, .5), { at: [at[0] + sin(a) * .15, y, at[2] + cos(a) * .15], rot }); }
      const c = a + PI / 4, r = w * 1.41; if (l < 2) { laid(box(1.15, y1 - y0, 1.15), { at: [x + sin(c) * r, y0, z + cos(c) * r] }); } if (l < 2 || k % 2) spike(x + sin(c) * r, y1 - .2, z + cos(c) * r, l > 1 ? 1.2 : .85, w * 1.9);
      if (l < 2 && !broken) { const g = blank(); face(g, [[-w * .62, y1 - .1, .1], [w * .62, y1 - .1, .1], [0, y1 + w * 1.6, -w * .34]]); add(g, { at, rot }); gothic(add, glass, 1, { w: w * .2, sill: y1 + .5, spring: y1 + w * .5, at, rot, seed: k + x }); }
    }
    const R = w * 1.02, seg = by(l, 8, 8, 4), H = tip - y1, rows = broken ? 1 : by(l, 4, 1, 1), top = broken || 1, m = blank(), P2 = (k, v) => { const a = (k + .5) / seg * TAU, r = R * (1 - v) * (1 + sin(v * PI) * -.08); return [x + sin(a) * r, y1 + v * H + (broken && v > .1 ? noise(k * 1.7, 3, 1) * 1.1 : 0), z + cos(a) * r]; };
    for (let k = 0; k < seg; k++) for (let j = 0; j < rows; j++) { const v0 = j / rows * top, v1 = (j + 1) / rows * top, q = [P2(k, v0), P2(k + 1, v0), P2(k + 1, v1), P2(k, v1)]; face(m, v1 > .999 ? q.slice(0, 3) : q); if (broken) face(m, q.slice().reverse()); } slate(m);
    if (l < 2 && !broken) for (let k = 0; k < seg; k++) { if (!l) add(rod([P2(k, 0), P2(k, .5), P2(k, .985)], .13, 3)); if (!l) for (let j = 1; j < 9; j++) { const p = P2(k, j / 9.5), a = (k + .5) / seg * TAU, q = .5 * (1.15 - j / 12); add(lathe([[q * .42, 0], [0, q * 1.5]], 3, { hard: 20 }), { at: [p[0], p[1], p[2]], rot: [1.05, a, 0] }); } }
  };
  tower(0, -2.8, 4, 24, 36.5, 53.2, { tiers: [[27.6, 32.4]] });
  tower(-7.6, Z1 + 2.2, 3.1, -1, 27.5, 41.5, { tiers: [[4, 8], [13, 17], [21, 24.6]] });
  tower(7.6, Z1 + 2.2, 3.1, -1, 27.5, 41.5, { tiers: [[4, 8], [13, 17], [21, 24.6]], broken: .28 });
  // The west front between them: a deep door, the rose with eleven petals, a gable.
  { const z = Z1 + 3.4, at = [0, 0, z], rot = [0, 0, 0]; laid(panel(9.4, -1, 21, by(l, 4, 1), by(l, 6, 1)), { at }); { const g = blank(); face(g, [[-4.7, 21, 0], [4.7, 21, 0], [0, 32.4, 0]]); laid(split(g, by(l, 5, 99)), { at }); }
    if (l < 2) { for (const f of [-1, 1]) add(rod([[f * 5, 20.8, z + .1], [0, 32.8, z + .1]], .32, 3)); add(box(9.4, .5, .6), { at: [0, 11.6, z + .2] }); spike(0, 32, z, .8, 3.2); }
    const R = 3.5, cy = 16.4, n = 11, m = blank(), id = (p) => { m.p.push(...p); m.n.push(0, 0, 1); m.uv.push(p[0], p[1]); return m.p.length / 3 - 1; }, c = id([0, cy, .08]), ring = wheel(by(l, 22, 11, 7), t => id([-sin(t) * R, cy + cos(t) * R, .08])); ring.forEach((v, i) => m.i.push(c, v, ring[(i + 1) % ring.length])); glass(m, { at }, (x, y) => mix3([1.9, 1.35, .75], AMBER, smooth(0, R, hypot(x, y - cy))));
    if (l < 2) { add(rod(loop(by(l, 22, 11), t => [sin(t) * (R + .15), cy + cos(t) * (R + .15), .2]), .32, by(l, 4, 3)), { at }); }
    if (!l) { add(rod(loop(11, t => [sin(t) * .9, cy + cos(t) * .9, .16]), .14, 3), { at }, .45); for (let i = 0; i < n; i++) { const t = (i + .5) / n * TAU; add(rod([[sin(t) * .9, cy + cos(t) * .9, .16], [sin(t) * (R - .1), cy + cos(t) * (R - .1), .16]], .11, 3), { at }, .45); } }
    gothic(add, glass, l, { w: 2.1, sill: .4, spring: 5, k: 1.5, at, rot, rich: false, seed: 91 }); if (l < 2) for (const [q, d] of by(l, [[2.6, .4], [3.1, .75], [3.6, 1.05]], [[3, .6]])) add(rod([[-q, 0, d], ...archLine(q, 1.5, by(l, 6, 4)).map(([u, h]) => [u, 5 + h, d]), [q, 0, d]], .3, by(l, 4, 3)), { at }); }
  up.shade({ reach: 5, dark: .34, ground: false });
  const s = new Shape(); s.join(up, { at: [0, HANG, 2.8], scale: [1, -1, 1] });
  // From the spire's point hangs a crown of candles: the one light within reach of those who kneel.
  const iron = { tint: [.6, .58, .55] }, y = 3.1, n = by(l, 11, 7, 3), tip = HANG - 53.2;
  if (l < 2) { for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; s.add(rod([[0, tip + .5, 0], [sin(a) * 1.5, y, cos(a) * 1.5]], .045, 3), 'iron', iron); } s.add(rod(loop(by(l, 15, 9), a => [sin(a) * 1.5, y, cos(a) * 1.5]), .13, by(l, 4, 3)), 'iron', iron); }
  for (let k = 0; k < n; k++) { const a = k / n * TAU, h = .5 + .35 * abs(noise(k * 2.3, 1, 1)); if (l < 2) s.add(cylinder(.09, h, by(l, 5, 3), { top: .075 }), 'wax', { at: [sin(a) * 1.5, y + .1, cos(a) * 1.5], tint: [1.1, 1, .85], glow: .12 }); flame(s, sin(a) * 1.5, y + .1 + (l > 1 ? .2 : h), cos(a) * 1.5, by(l, .34, .4, 1.8), { lod: l }); }
  return s;
});

/* The stub of vault it was built on, and the four pillars of dripstone that hold it. */
parts.upside_vault = levels(l => {
  const r = rng(12), P4 = [[-26, -27], [27, -25], [-27, 27], [25, 28]], cell = by(l, 1.15, 1.6), top = 70;
  const pillars = P4.map(([x, z], i) => { const lean = [r.range(-2.6, 2.6), r.range(-2.6, 2.6)], w = r.range(2.7, 3.5), waist = r.range(22, 32); return (a, y, b) => { const t = y / 60, cx = x + lean[0] * sin(t * PI), cz = z + lean[1] * sin(t * PI), d = hypot(a - cx, b - cz), ang = atan2(a - cx, b - cz), k = min(1.1, (y - waist) / 30), rad = w + 3.4 * max(0, -k) ** 2.6 + 5.5 * max(0, k) ** 3 + sin(ang * 7 + i + sin(y * .12) * 1.4) * .34 + sin(y * .55 + i) * .22; return max((d - rad) * .78, y - 65); }; });
  // the slab: broken off all round where the vault went on, higher on one side, with the stump of one of the great ribs
  const slab = (x, y, z) => { const e = 35.5 + noise(x * .06, z * .06, 3, 4) * 5 + noise(x * .21, z * .21, 8, 4) * 1.6 - (y - 60) * .3, d = hypot(x, z) * .35 + max(abs(x), abs(z)) * .65 - e, under = 59 - smooth(14, 32, hypot(x, z)) * 1.6 + noise(x * .13, z * .13, 7, 5) * 1.6; return max(d * .8, (under - y) * .85, (y - top - x * .08 - noise(x * .07, z * .07, 1, 6) * 4 - noise(x * .23, z * .23, 2, 6) * 1.5) * .85); };
  const rib = S.union(...[-38, -20, 0, 20, 36].slice(1).map((x, i, a) => { const q = i ? a[i - 1] : -38, h = v => 66 + (1 - (v / 44) ** 2) * 12; return S.limb([q, h(q), -8 + q * .12], [x, h(x), -8 + x * .12], 4.6, 4.6); }));
  const f = S.rough(S.blend(2.2, S.union(...pillars), slab, rib), .34, 2.6, 5, 2);
  // (from afar: four posts and a broken plate)
  const rough = () => merge(...P4.map(([x, z]) => put(lathe([[6.4, 0], [3.3, 20], [3.4, 34], [9, 60]], 5, { hard: 70 }), { at: [x, 0, z] })), warp(lathe([[24, 60], [35, 58.6], [36.5, 64], [29, 70], [0, 72]], 11, { hard: 50 }), (x, y, z) => { const a = atan2(x, z), k = 1 + noise(a * 1.7, 2, 0, 4) * .16 + .1 * abs(sin(a * 2)); return [x * k, y + (y > 62 ? x * .1 + noise(x * .07, z * .07, 1, 6) * 4 : 0), z * k]; }, 40));
  const s = new Shape(), m = l > 1 ? rough() : carve(f, [-46, -1, -46], [46, 86, 46], cell, by(l, 5600, 1300), { floor: true, error: by(l, .012, .03), hard: by(l, 50, 60) });
  const c = aged({ base: [.8, .92, .95], run: .8, foot: 5, patch: .4, seed: 51, size: 2.4 }), tint = (x, y, z, ...n) => mul3(c(x, y, z, ...n), lerp(1.35, .6, smooth(30, 62, y)));
  s.add(m, 'flow', { tint });
  for (let i = 0, n = by(l, 52, 26, 0); i < n; i++) { const a = i * 2.39996, q = r.range(20, 34), h = r.range(3, 13) * (q > 26 ? 1.1 : .7), w = h * r.range(.08, .13) + .25, x = sin(a) * q, z = cos(a) * q; s.add(lathe([[0, -h], [w * .35, -h * .55], [w, 0], [w * 1.3, 2.5]], by(l, 6, 4), { hard: 70 }), 'flow', { at: [x, 58.4, z], rot: [r.range(-.04, .04), a, r.range(-.04, .04)], tint: (px, py, ...n) => mul3(PALE, lerp(1.15, .6, smooth(58 - h, 60, py))) }); }
  return s.shade({ reach: 9, dark: .34 });
});

/* ---------------------------------------------------------------- people */
// Somebody of 1.75 m, worn to the bone, out of the points of his body; sx: how far off the middle his left ones lie (the
// right are mirrored unless given: `r`). cloth: how thick what he wears hangs on him.
function person(j, { cloth = 0, hood = false, thin: lean = 1, big = 1, pits = .03 } = {}) {
  const L = j, R = { ...Object.fromEntries(['shoulder', 'elbow', 'hand', 'hip', 'knee', 'foot'].map(k => [k, [-L[k][0], L[k][1], L[k][2]]])), ...j.r }, o = [], c = cloth;
  const mid = (a, b, t) => mix3(a, b, t), chest = mid(j.pelvis, j.neck, .64);
  for (const q of [L, R]) {
    o.push(S.limb(q.shoulder, q.elbow, .056 * lean + c * .5, .04 * lean + c * .7), S.limb(q.elbow, q.hand, .042 * lean + c * .8, .026 * lean + c * .3), S.limb(q.hand, [q.hand[0] * .92 + (q.reach?.[0] || 0), q.hand[1] + (q.reach?.[1] ?? -.05), q.hand[2] + (q.reach?.[2] ?? .13)], .034, .02));
    o.push(S.limb(q.hip, q.knee, .085 * lean + c, .056 * lean + c), S.limb(q.knee, q.foot, .055 * lean + c * .9, .036 * lean + c * .4), S.limb(q.foot, [q.foot[0], max(.035, q.foot[1] - .03), q.foot[2] + (q.toe ?? .17)], .042, .026));
    o.push(S.limb(q.shoulder, mid(j.pelvis, j.neck, .93), .055 + c * .6, .055 + c * .4));
  }
  o.push(S.limb(chest, mid(j.pelvis, j.neck, .8), .145 * lean + c * .4, .13 * lean + c * .3), S.limb(j.pelvis, chest, .115 * lean + c * .7, .12 * lean + c * .5), S.limb(j.neck, j.head, .05, .056));
  const h = j.head, f = j.face || [0, -.25, 1], fl = hypot(...f), d = f.map(v => v / fl);
  o.push(S.limb([h[0] - d[0] * .045, h[1] - d[1] * .045 + .02, h[2] - d[2] * .045], [h[0] + d[0] * .035, h[1] + d[1] * .035, h[2] + d[2] * .035], .1 * big + (hood ? .034 : 0), .082 * big + (hood ? .04 : 0)));
  if (hood) o.push(S.limb([h[0] - d[0] * .03, h[1] - d[1] * .03 + .05, h[2] - d[2] * .03], [h[0] - d[0] * .2, h[1] - d[1] * .2 + .07, h[2] - d[2] * .2], .1, .02), S.limb([h[0] - d[0] * .02, h[1] - d[1] * .02, h[2] - d[2] * .02], mid(j.pelvis, j.neck, .86), .12, .16));
  // the jaw below the face, and the pits of the eyes
  const down = [0, -d[2], d[1]].map(v => v), dl = hypot(...down) || 1, dn = down.map(v => v / dl * (down[1] > 0 ? -1 : 1));
  o.push(S.limb([h[0] + d[0] * .05 + dn[0] * .05, h[1] + d[1] * .05 + dn[1] * .05, h[2] + d[2] * .05 + dn[2] * .05], [h[0] + d[0] * .055 + dn[0] * .1, h[1] + d[1] * .055 + dn[1] * .1, h[2] + d[2] * .055 + dn[2] * .1], .055, .035));
  let body = S.blend(.045 + c * .6, ...o);
  const eyes = [-1, 1].map(k => S.sphere(pits, [h[0] + d[0] * .125 + k * .036, h[1] + d[1] * .125 + dn[1] * .012, h[2] + d[2] * .125 + dn[2] * .012])), mouth = S.sphere(pits * .85, [h[0] + d[0] * .115 + dn[0] * .085, h[1] + d[1] * .115 + dn[1] * .085, h[2] + d[2] * .115 + dn[2] * .085]);
  if (hood) body = S.carve(.02, body, S.sphere(.092, [h[0] + d[0] * .15 + dn[0] * .03, h[1] + d[1] * .15 + dn[1] * .03, h[2] + d[2] * .15 + dn[2] * .03])); else body = S.carve(.012, body, ...eyes, mouth);
  return body;
}
// Folds of a robe that hangs down to the ground round (x, z).
const folds = (x, z, n = 9, deep = .05) => (px, py, pz) => { const a = atan2(px - x, pz - z); return (1 - abs(sin(a * n / 2 + noise(a * 2, py * 1.2, 0, 4) * 1.4))) * deep * smooth(1.1, .1, py); };

// Those under the spire, robed and hooded, run over with stone: one bowed with his hands at his face, one flat on the
// ground with his arms toward the light, one thrown back with his arms up.
const robe = (f, x, z, n) => { const g = folds(x, z, n); return (a, b, c) => f(a, b, c) + g(a, b, c); };
const petrified = (base, seed, warm = 0) => (x, y, z, nx, ny, nz) => { const c = aged({ base, run: .55, foot: .5, patch: .4, top: .5, seed, size: .22 })(x, y, z, nx, ny, nz); return warm ? mix3(c, mul3(c, [1.25, 1.02, .72]), warm * smooth(.2, 1, ny)) : c; };
const people = {
  adorer_a: { f: () => { const b = person({ pelvis: [0, .42, -.16], neck: [0, .98, .04], head: [0, 1.06, .16], face: [0, -.9, .6], shoulder: [.18, .93, .02], elbow: [.2, .68, .26], hand: [.035, .9, .3], reach: [0, .14, .02], hip: [.1, .4, -.14], knee: [.16, .08, .24], foot: [.12, .07, -.3], toe: -.12 }, { cloth: .035, hood: true }), skirt = S.blend(.1, S.limb([0, .5, -.12], [0, .1, -.1], .2, .36), S.ellipsoid([.34, .16, .5], [0, .06, -.12])); return robe(S.blend(.06, b, skirt), 0, -.1, 11); }, box: [[-.55, -.05, -.8], [.55, 1.35, .6]] },
  adorer_b: { f: () => { const b = person({ pelvis: [0, .4, -.42], neck: [0, .3, .16], head: [0, .19, .28], face: [0, -1, .25], shoulder: [.18, .27, .12], elbow: [.27, .1, .46], hand: [.17, .05, .82], reach: [0, -.01, .15], hip: [.1, .36, -.42], knee: [.16, .1, -.08], foot: [.12, .07, -.66], toe: -.12 }, { cloth: .035, hood: true }), skirt = S.blend(.1, S.limb([0, .38, -.42], [0, .16, -.52], .2, .27), S.ellipsoid([.36, .12, .48], [0, .04, -.4])); return robe(S.blend(.06, b, skirt), 0, -.4, 11); }, box: [[-.6, -.05, -1.05], [.6, .75, 1.1]] },
  adorer_c: { f: () => { const b = person({ pelvis: [0, .44, -.14], neck: [0, .99, -.16], head: [0, 1.11, -.2], face: [0, .85, .55], shoulder: [.18, .95, -.15], elbow: [.4, 1.16, .02], hand: [.42, 1.46, .16], reach: [.02, .15, .03], hip: [.1, .42, -.12], knee: [.17, .08, .24], foot: [.13, .07, -.32], toe: -.12, r: { elbow: [-.38, 1.1, .1], hand: [-.34, 1.38, .3], reach: [.02, .14, .06] } }, { cloth: .03 }), skirt = S.blend(.1, S.limb([0, .5, -.12], [0, .1, -.1], .19, .36), S.ellipsoid([.34, .16, .5], [0, .06, -.12])); return robe(S.blend(.06, b, skirt), 0, -.1, 11); }, box: [[-.7, -.05, -.8], [.7, 1.75, .65]] }
};
Object.entries(people).forEach(([name, q], i) => { parts[name] = levels(l => { const s = new Shape(); s.add(carve(S.rough(q.f(), .007, .1, 4 + i, 2), ...q.box, by(l, .026, .05, .085), by(l, 1700, 380, 80), { floor: true, error: by(l, .008, .05, .3), hard: 60 }), 'stone', { tint: petrified([.98, 1.02, 1.02], 60 + i, .6) }); return s.shade({ reach: .7, dark: .25 }); }); });

// The point of the lesser spire: it fell, and stands in the ground like a thrown spear.
parts.upside_spire = levels(l => {
  const s = new Shape(), n = 8, H = 13, R = 2.5, m = blank(), rows = by(l, 5, 2, 1), top = k => 1 - .13 * abs(noise(k * 1.9, 3, 0, 5)) * (l ? .5 : 1), P2 = (k, v) => { k = (k + n) % n; const a = k / n * TAU, h = v * H * top(k), r = R * (h + 1.4) / (H + 1.4) * (1 - sin(v * PI) * .07); return [sin(a) * r, h - .6, cos(a) * r]; };
  for (let k = 0; k < n; k++) for (let j = 0; j < rows; j++) { const q = [P2(k, j / rows), P2(k + 1, j / rows), P2(k + 1, (j + 1) / rows), P2(k, (j + 1) / rows)]; face(m, q); if (j >= rows - 2) face(m, q.slice().reverse()); }
  s.add(m, 'slate', { tint: aged({ base: [1.5, 1.7, 1.8], run: .6, foot: 2, seed: 39, size: .8 }) }); const stone = { tint: aged({ base: [1.3, 1.34, 1.36], seed: 40, foot: 1.5, size: .6 }) };
  if (l < 2) for (let k = 0; k < n; k++) { s.add(rod([P2(k, 0), P2(k, .5), P2(k, 1)], .13, 3), 'stone', stone); if (!l) for (let j = 1; j < 9; j++) if (noise(k * 3, j * 1.7, 2, 9) > -.55) { const p = P2(k, j / 9.4); s.add(lathe([[.2, 0], [.13, .3], [.17, .42], [0, .62]], 4, { hard: 30 }), 'stone', { at: p, rot: [1.9, k / n * TAU, 0], ...stone }); } }
  return s.shade({ reach: 2.5, dark: .3 });
});

/* ---------------------------------------------------------------- hands */
// A right hand, fingers up, its palm to +z, a little over one unit from the wrist (0, 0, 0) to the tip of the middle finger. curl: how far
// each finger is bent (thumb first, radians a joint), spread: how far they stand apart. Returns its field and its fingertips.
function hand({ curl = [.3, .25, .2, .25, .35], spread = 1, thick = 1, seed = 1, bend = 0, wrist = .5 } = {}) {
  const f = [], tips = [], R = v => v * thick;
  const palm = [[-.145, .12, .46], [-.048, .1, .5], [.052, .1, .48], [.142, .12, .42]];
  for (const q of palm) f.push(S.limb([q[0] * .45, .06, -.05], [q[0], q[2] - .01, -.028], R(.03), R(.034)));                                        // the tendons on its back
  f.push(S.limb([-.05, 0, 0], [-.1, .4, 0], R(.07), R(.09)), S.limb([.05, 0, 0], [.095, .38, 0], R(.07), R(.08)), S.limb([0, .05, -.01], [0, .45, -.015], R(.085), R(.08)));      // the palm
  f.push(S.limb([-.06, .12, .06], [-.2, .28, .09], R(.085), R(.07)), S.limb([.1, .1, .05], [.13, .3, .04], R(.07), R(.055)));                                          // the ball of the thumb, the edge
  f.push(S.limb([0, -wrist, 0], [0, .04, 0], R(.115), R(.1)), S.limb([-.055, -wrist, -.01], [-.06, .03, 0], R(.07), R(.075)), S.limb([.055, -wrist, -.01], [.06, .03, 0], R(.07), R(.075)));   // the forearm's two bones
  const chain = (at, len, out, c, r0) => {              // joints, each bent further toward the palm
    let p = at, a = bend + c * .55; const w = [1, .92, .84, .7]; len.forEach((d, j) => { const q = [p[0] + sin(out) * cos(a) * d, p[1] + cos(out) * cos(a) * d, p[2] + sin(a) * d]; f.push(S.limb(p, q, R(r0 * w[j]), R(r0 * w[j + 1] * .94)), S.sphere(R(r0 * w[j] * 1.17), p)); if (j === len.length - 1) { const l = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); tips.push({ p: q, d: [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l], r: R(r0 * .66) }); } p = q; a += c * (j ? .75 : 1.1); });
  };
  { const o = -.95 * (.55 + .45 * spread), a = [-.12, .13, .05], c = curl[0], pts = [a, [a[0] + sin(o) * .2, a[1] + cos(o) * .2, a[2] + .07 + c * .05], [a[0] + sin(o) * .3, a[1] + cos(o) * .3 + .07, a[2] + .1 + c * .14], [a[0] + sin(o) * .34, a[1] + cos(o) * .3 + .19, a[2] + .1 + c * .24]]; for (let j = 0; j < 3; j++) f.push(S.limb(pts[j], pts[j + 1], R([.07, .056, .05][j]), R([.054, .046, .034][j]))); const l = hypot(...pts[3].map((v, k) => v - pts[2][k])); tips.push({ p: pts[3], d: pts[3].map((v, k) => (v - pts[2][k]) / l), r: R(.036) }); }
  [[.26, .175, .125], [.29, .2, .135], [.27, .185, .13], [.2, .135, .11]].forEach((len, k) => chain([palm[k][0], palm[k][2], 0], len, (k - 1.4) * .13 * spread, curl[k + 1], [.047, .049, .046, .04][k]));
  return { f: S.blend(.028, ...f), tips };
}
// A tongue of fire as high as a man or a house: it leans, narrows, and lets a smaller one go.
function blaze(s, x, y, z, size, l, seed = 1) {
  const hot = (px, py) => { const k = clamp((py - y) / size); return [2.4, lerp(1.45, .9, k), lerp(.62, .14, k)]; }, lean = (k, o) => [noise(seed * 3.1 + o, k * 1.6, 1, 8) * k * size * .22, noise(seed * 5.3 + o, k * 1.6, 5, 8) * k * size * .22];
  const drop = (h, w, seg, prof, at, o) => s.add(warp(lathe(prof.map(([r, v]) => [r * w, v * h]), seg, { hard: 180 }), (a, b, c) => { const q = lean(b / h, o); return [a + q[0], b, c + q[1]]; }, 180), 'wax', { at, tint: hot, glow: 1, sway: (a, py) => .35 * clamp((py - y) / size) });
  if (l > 1) return drop(size * 1.5, size * .42, 3, [[1, 0], [0, 1]], [x, y, z], 0);
  drop(size, size * .19, by(l, 8, 5), l ? [[0, 0], [1, .26], [0, 1]] : [[0, 0], [.7, .06], [1, .22], [.8, .42], [.42, .68], [.14, .87], [0, 1]], [x, y, z], 0);
  if (!l) for (let k = 0; k < 2; k++) { const a = seed + k * 2.6; drop(size * (.52 - k * .14), size * .085, 5, [[0, 0], [1, .3], [0, 1]], [x + sin(a) * size * .12, y + size * .05, z + cos(a) * size * .12], k + 1); }
}

/* ================================================================ the Hand of Wax */
// Somebody of thirty fathoms went under in the wax, and this is what still reaches up. Every finger is a wick.
const WAXEN = (seed, size, tips, reach) => ({
  tint: (x, y, z, nx, ny, nz) => { let c = mix3([.98, .95, .86], [.7, .66, .56], smooth(-.1, .5, fbm(x / size, y / (size * 3), z / size, seed, 3))); c = mix3(c, [.4, .36, .3], smooth(.1, .6, noise(x * 2 / size, y * .3 / size, z * 2 / size, seed + 4)) * .4); const d = min(...tips.map(t => hypot(x - t.p[0], y - t.p[1], z - t.p[2]))); return mix3(mul3(c, 1 + .15 * ny), [1.5, .95, .45], smooth(reach, 0, d) * .85); },
  glow: (x, y, z) => { const d = min(...tips.map(t => hypot(x - t.p[0], y - t.p[1], z - t.p[2]))); return .26 * smooth(reach, 0, d) ** 1.6; }
});
// Wax that ran: from the tips down the fingers, and what hangs of it.
function runs(h, r, n, big = 1) {
  const o = []; for (const t of h.tips) for (let k = 0; k < n; k++) { const a = r() * TAU, d = r.range(.1, .34) * big, q = [t.p[0] + sin(a) * t.r * .8, t.p[1] - t.r * .4, t.p[2] + cos(a) * t.r * .8]; let p = q, b = [q[0] - t.d[0] * d * .5 + sin(a) * .008, q[1] - t.d[1] * d * .5, q[2] - t.d[2] * d * .5 + cos(a) * .008], e = [b[0] + sin(a) * .006, b[1] - d * .6, b[2] + cos(a) * .006]; o.push(S.limb(p, b, .02, .015), S.limb(b, e, .015, .021)); }
  return o;
}
parts.wax_hand = levels(l => {
  const r = rng(5), h = hand({ curl: [.35, .34, .12, .3, .55], spread: 1.45, thick: 1, wrist: .62, bend: .05 }), K = 16.8, Y = 9, tips = h.tips.map(t => ({ p: [t.p[0] * K, t.p[1] * K + Y, t.p[2] * K], d: t.d, r: t.r * K }));
  // where the arm goes under: wax drawn up round it in folds, running out flat into the lake
  const skirt = (x, y, z) => { const a = atan2(x, z), d = hypot(x, z), R2 = 1.5 + 10.4 * smooth(5.2, 0, y) ** 2.4 + (1 - abs(sin(a * 5.5 + noise(a * 1.7, y * .3, 0, 3) * 1.8))) * 1.5 * smooth(9, .5, y); return max((d - R2) * .55, y - 8); };
  const webs = [[1, 2, .2], [2, 3, .3], [3, 4, .34]].map(([a, b, t]) => { const p = mix3(h.tips[a].p, [0, .42, 0], .56 + t * .3), q = mix3(h.tips[b].p, [0, .42, 0], .56 + t * .3), m = mix3(p, q, .5); m[1] -= .1; return S.union(S.limb(p, m, .016, .012), S.limb(m, q, .012, .016), S.limb(m, [m[0], m[1] - .07, m[2]], .012, .017)); });
  const body = S.blend(.016, h.f, ...runs(h, r, 4), ...webs), giant = (x, y, z) => body(x / K, (y - Y) / K, z / K) * K, f = S.rough(S.blend(1.4, giant, skirt), .1, 1.1, 7, 2);
  const s = new Shape(); s.add(carve(f, [-13.5, -.5, -13.5], [13.5, 29, 13.5], by(l, .27, .42, .8), by(l, 10500, 2300, 200), { floor: true, error: by(l, .004, .012, .08), hard: by(l, 70, 70, 80) }), 'wax', WAXEN(3, 3.4, tips, 5.4));
  s.shade({ reach: 5, dark: .36 }); tips.forEach((t, k) => blaze(s, t.p[0] + t.d[0] * t.r * .5, t.p[1] + t.r * .5, t.p[2] + t.d[2] * t.r * .5, [3.1, 3.4, 4.1, 3.5, 2.9][k], l, k + 1));
  return s;
});
// The small ones round it, of a man's size: open, and grasping.
const SMALL = { wax_reach_a: { curl: [.2, .3, .15, .25, .4], spread: 1.3, seed: 2 }, wax_reach_b: { curl: [.9, .85, .8, .95, 1.05], spread: .8, seed: 3 }, wax_reach_c: { curl: [.3, .1, .75, .9, .95], spread: 1, seed: 4 } };
for (const [name, o] of Object.entries(SMALL)) parts[name] = levels(l => {
  const r = rng(o.seed), h = hand({ ...o, wrist: .7 }), K = .92, Y = .68, tips = h.tips.map(t => ({ p: [t.p[0] * K, t.p[1] * K + Y, t.p[2] * K], d: t.d, r: t.r * K })), lit = tips.filter((t, k) => t.d[1] > .2);
  const pool = (x, y, z) => { const a = atan2(x, z), d = hypot(x, z); return max((d - (.12 + .3 * smooth(.34, 0, y) ** 2 * (1 + .25 * sin(a * 3 + o.seed)))) * .6, y - .4); }, f = S.blend(.05, (x, y, z) => S.blend(.016, h.f, ...runs(h, r0, 0))(x / K, (y - Y) / K, z / K) * K, pool), r0 = r, drip = runs({ tips: lit.map(t => ({ ...t })) }, r, 2, .7);
  const s = new Shape(); s.add(carve(S.blend(.02, f, ...drip), [-.62, -.04, -.55], [.55, 1.75, .7], by(l, .022, .038, .06), by(l, 1150, 300, 70), { floor: true, error: by(l, .006, .03, .3), hard: 70 }), 'wax', WAXEN(o.seed, .3, lit.length ? lit : tips, .26));
  s.shade({ reach: .5, dark: .32 }); lit.forEach((t, k) => flame(s, t.p[0], t.p[1] + t.r * .6, t.p[2], .13 + .03 * (k % 3), { lod: l })); return s;
});

/* ================================================================ the Audience */
// Hundreds who came to see something and would not leave before it began. Row behind row they are larger; the last are giants.
const seated = {
  a: { pelvis: [0, .54, -.2], neck: [0, .99, .1], head: [0, 1.11, .2], face: [0, -.05, 1], shoulder: [.19, .94, .06], elbow: [.21, .63, .27], hand: [.07, .5, .47], reach: [-.01, -.12, .05], hip: [.1, .52, -.16], knee: [.18, .52, .27], foot: [.15, .08, .25] },
  b: { pelvis: [0, .54, -.18], neck: [0, 1.06, -.14], head: [0, 1.19, -.08], face: [0, -.12, 1], shoulder: [.2, 1, -.14], elbow: [.28, .75, -.02], hand: [.18, .61, .24], reach: [0, -.05, .1], hip: [.1, .52, -.15], knee: [.15, .52, .3], foot: [.13, .08, .31] },
  c: { pelvis: [0, .54, -.2], neck: [.03, 1, .06], head: [.06, 1.13, .15], face: [.12, -.12, 1], shoulder: [.2, .95, .02], elbow: [.27, .68, .12], hand: [.2, .54, .34], reach: [-.02, -.05, .1], hip: [.1, .52, -.16], knee: [.18, .52, .27], foot: [.16, .08, .23], r: { shoulder: [-.18, .93, .06], elbow: [-.16, .63, .26], hand: [-.01, .95, .27], reach: [.05, .05, -.02] } },
  d: { pelvis: [0, .54, -.14], neck: [.05, 1.02, -.24], head: [.1, 1.13, -.3], face: [.18, .55, .85], shoulder: [.22, .97, -.24], elbow: [.31, .7, -.2], hand: [.33, .46, -.08], reach: [0, -.12, .04], hip: [.1, .52, -.12], knee: [.2, .5, .32], foot: [.2, .08, .4], r: { shoulder: [-.16, .99, -.22], elbow: [-.27, .76, -.12], hand: [-.13, .62, .1], reach: [.05, -.04, .09] } }
};
// One who sits on his block, a sheet over his knees; `size` metres to one of ours.
function sitter(pose, l, { size = 1, cells, tris, rough = .008, seed = 1, warm = 0 }) {
  const j = seated[pose];
  if (l > 1) {                                          // (from afar: the same limbs, as sticks and a block)
    const s = new Shape(), q = p => p.map(v => v * size), o = { tint: warm ? (x, y, z, nx, ny, nz) => mix3([.7, .74, .74], [1.15, .86, .54], smooth(-.1, .8, nz) * .7) : [.72, .75, .74], glow: warm ? (x, y, z, nx, ny, nz) => warm * 2.4 * smooth(0, .9, nz) : 0 }, T = (n, ...p) => s.add(rod(p.map(([a, w]) => [...q(a), w * size]), 1, n, true), 'stone', o), R = { ...Object.fromEntries(['shoulder', 'elbow', 'hand'].map(k => [k, [-j[k][0], j[k][1], j[k][2]]])), ...j.r };
    T(5, [j.pelvis, .17], [mix3(j.pelvis, j.neck, .7), .19], [j.neck, .07]); T(5, [[j.head[0], j.head[1] - .1, j.head[2] + .03], .05], [j.head, .105], [[j.head[0], j.head[1] + .1, j.head[2] - .02], .05]); for (const g of [j, R]) T(3, [g.shoulder, .07], [g.elbow, .05], [g.hand, .04]);
    s.add(box(.58, .5, .4), 'stone', { at: q([0, .06, .14]), scale: size, ...o }); s.add(box(.6, .43, .5), 'stone', { at: q([0, 0, -.26]), scale: size, ...o }); return s;
  }
  const sheetOver = S.blend(.07, S.limb([-.12, .53, -.1], [-.16, .52, .24], .11, .1), S.limb([.12, .53, -.1], [.16, .52, .24], .11, .1), S.limb([0, .48, .2], [0, .1, .24], .15, .2), S.limb([-.13, .45, .24], [-.17, .06, .28], .1, .12), S.limb([.13, .45, .24], [.17, .06, .28], .1, .12));
  const pleat = (x, y, z) => sheetOver(x, y, z) + (1 - abs(sin(x * 24 + noise(x * 5, y * 3, 0, seed) * 2))) * .035 * smooth(.6, .15, y) * smooth(-.05, .2, z), block = S.box([.31, .235, .27], [0, .2, -.24], .03);
  const f = S.rough(S.blend(.035, person(j, { cloth: .008, big: 1.08, pits: .038 }), pleat, block), rough, .11, seed, 2), s = new Shape(), K = size;
  s.add(carve((x, y, z) => f(x / K, y / K, z / K) * K, [-.48 * K, -.03 * K, -.6 * K], [.48 * K, 1.4 * K, .75 * K], by(l, ...cells) * K, by(l, ...tris), { floor: true, error: by(l, size > 2 ? .006 : .02, .03), hard: 60 }), 'stone', {
    tint: (x, y, z, nx, ny, nz) => { let c = aged({ base: [1.05, 1.08, 1.06], run: .7, foot: .3 * K, patch: .4, top: .45, seed, size: .24 * K })(x, y, z, nx, ny, nz); return warm ? mix3(c, mul3(c, [1.45, 1.08, .68]), smooth(-.1, .8, nz) * .7) : c; }, glow: warm ? (x, y, z, nx, ny, nz) => warm * smooth(0, .9, nz) * smooth(0, .5 * K, y) : 0 });
  return s.shade({ reach: .7 * K, dark: .24 });
}
Object.keys(seated).forEach((k, i) => { parts['sitter_' + k] = levels(l => sitter(k, l, { cells: [.032, .052], tris: [840, 260], seed: 30 + i, rough: .004 })); });
['a', 'c'].forEach((k, i) => { parts['watcher_' + k] = levels(l => sitter(k, l, { size: 7.4, cells: [.021, .036], tris: [4200, 1050], seed: 40 + i, warm: .07, rough: .007 })); });

// The steps they sit on: a horseshoe of seven tiers open to +z, blind arches and the relief of the dead round its back.
const TIERS = [[14.6, .5], [16.8, 1.4], [19.2, 2.4], [21.8, 3.7], [25, 5.4], [29, 7.8], [34, 11.4]], BACK = 41.6, OPEN = 70 * PI / 180;
parts.audience_steps = levels(l => {
  const s = new Shape(), r = rng(8), from = OPEN, sweep = TAU - 2 * OPEN, seg = by(l, 46, 22, 10), prof = [[TIERS[0][0], 0]]; TIERS.forEach(([q, h], i) => { if (l > 1 && i % 2) return; prof.push([q, h]); prof.push([i + 1 < TIERS.length ? TIERS[min(i + (l > 1 ? 2 : 1), 6)][0] : BACK - 1.2, h]); }); prof.push([BACK - 1.2, 13], [BACK, 13]);
  const wear = m => l > 1 ? m : warp(m, (x, y, z) => { const q = hypot(x, z), a = atan2(x, z), chip = max(0, noise(a * 13, q * .6, y * .4, 6) - .35) * (y > .1 ? 1 : 0), end = smooth(.32, 0, min(abs(a - OPEN), abs(-a - OPEN))) * (a > 0 ? 1 : .4), fall = end * (y > 2 ? .62 : .15) * (.7 + .3 * noise(q * .7, a * 9, 0, 9)); return [x * (1 + chip * .02), max(0, y * (1 - fall) - chip * .5), z * (1 + chip * .02)]; }, 34);
  const seat = aged({ base: [.86, .9, .9], run: .6, foot: .4, patch: .4, seed: 81, size: 1.6 }), warm = (x, y, z, nx, ny, nz) => { const q = hypot(x, z) || 1, k = clamp(-(nx * x + nz * z) / q) * .5 + max(0, ny) * .25; return mix3(seat(x, y, z, nx, ny, nz), mul3(seat(x, y, z, nx, ny, nz), [1.5, 1.05, .62]), k * smooth(40, 15, q)); };
  s.add(wear(lathe(prof.slice().reverse(), seg, { hard: 30, from, sweep, tile: 2.2 })), 'stone', { tint: warm });
  { const m = blank(); for (const f of [-1, 1]) for (let i = 1; i + 1 < prof.length; i++) { const [q0, h] = prof[i], [q1] = prof[i + 1]; if (q1 - q0 < .1 || h < .1) continue; const a = f * OPEN, p = [[q0, 0], [q1, 0], [q1, h], [q0, h]].map(([q, y]) => [sin(a) * q, y, cos(a) * q]); face(m, p); face(m, p.slice().reverse()); } s.add(wear(m), 'rock', { tint: mul3(PALE, 1.5) }); }
  // the back: laid stone below, the climbing dead above it, under blind arches
  const rows = by(l, [[0, 3.2], [3.2, 8.4], [8.4, 13]], [[0, 3.2], [3.2, 13]], [[0, 13]]);
  rows.forEach(([a, b], i) => s.add(wear(lathe([[BACK + .7 - a * .054, a], [BACK + .7 - b * .054, b]], seg, { from, sweep, tile: 9 })), i || l > 1 ? 'dead' : 'stone', { tint: aged({ base: [.8, .86, .88], run: .7, foot: 3, seed: 83, size: 2 }) }));
  if (l < 2) for (let k = 0, n = by(l, 22, 11); k <= n; k++) { const a = from + k / n * sweep, h = 13.4 - smooth(.3, 0, min(a - from, from + sweep - a)) * 7 + (l ? 0 : noise(k * 1.9, 0, 0, 3) * .8); s.add(box(1.1, h, 1.3, l ? 0 : .1), 'stone', { at: [sin(a) * (BACK + .5), 0, cos(a) * (BACK + .5)], rot: [0, a, 0], tint: seat }); if (!l && k < n && k > 0 && k < n - 1) { const w = sweep / n, m = a + w / 2; s.add(rod(archLine(2.55, 1.15, 6).map(([u, v]) => { const t = m + u / 5.4 * w; return [sin(t) * (BACK + .55), 9.2 + v, cos(t) * (BACK + .55)]; }), .34, 4), 'stone', { tint: seat }); } }
  // the two ends, closed by what fell out of them; the stairs between the wedges
  if (l < 2) for (const f of [-1, 1]) for (let k = 0, n = by(l, 26, 9); k < n; k++) { const q = r.range(14.5, BACK), a = f * (OPEN + r.range(-.03, .06) - .02 * r()), w = r.range(.8, 2) * by(l, 1, 1.7), h = lerp(.5, 5.5, smooth(16, BACK, q)); s.add(box(w * 1.3, w * .8, w, l ? 0 : .08), 'stone', { at: [sin(a) * q, h * r() - .2, cos(a) * q], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint: seat }); }
  if (!l) for (let k = 1; k < 5; k++) { const a = from + k / 5 * sweep; for (let i = 0; i < TIERS.length - 1; i++) { const [q, h] = TIERS[i + 1], d = h - TIERS[i][1]; for (let j = 1; j < 3; j++) s.add(box(1.3, d * j / 3, .42), 'stone', { at: [sin(a) * (q - .42 * (3 - j) + .2), TIERS[i][1] - .02, cos(a) * (q - .42 * (3 - j) + .2)], rot: [0, a, 0], tint: mul3([1.05, 1, .9], 1) }); } }
  // the stage, and on it the one thing they all look at
  if (l < 2) s.add(lathe([[8.6, 0], [8.5, .09], [0, .1]], by(l, 30, 14), { hard: 20 }), 'stone', { tint: (x, y, z) => mul3([1, .97, .88], .75 + .3 * noise(x * .9, 0, z * .9, 4)) });
  const candle = l > 1 ? cylinder(.4, 4.2, 4, { top: .3 }) : warp(lathe([[1.5, .08], [1.2, .2], [.62, .4], [.46, .9], [.4, 2.4], [.37, 4.1], [.3, 4.28], [.1, 4.2]], by(l, 14, 7), { hard: 60 }), (x, y, z) => { const a = atan2(x, z), k = 1 + .16 * sin(a * 5 + noise(a * 2, y, 0, 2) * 2) * smooth(4.2, 1, y); return [x * k + noise(y * .4, 1, 0, 3) * .1, y, z * k + noise(y * .4, 7, 0, 3) * .1]; }, 70);
  s.add(candle, 'wax', { tint: (x, y) => mix3([1.05, .98, .82], [1.5, .95, .5], smooth(2.4, 4.2, y)), glow: (x, y) => .3 * smooth(1.8, 4.2, y) });
  s.shade({ reach: 3, dark: .3 }); blaze(s, .02, 4.2, .08, 1.7, l, 4);
  return s;
});

/* ================================================================ the Hourglass */
// A skull one unit high from chin to crown, its face to +z, the hollow of the neck under it; also where its eyes lie.
function skull({ jaw = 0, seed = 1 } = {}) {
  const r = rng(seed), both = (a, b, r0, r1 = r0) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
  const vault = S.blend(.06, S.ellipsoid([.335, .315, .4], [0, .665, -.08]), S.ellipsoid([.275, .27, .26], [0, .67, .09]), S.ellipsoid([.22, .16, .2], [0, .47, -.24]));
  const face = S.blend(.026, ...both([.035, .572, .325], [.2, .555, .262], .036, .044), S.limb([0, .54, .3], [0, .435, .352], .042, .024), ...both([.095, .385, .24], [.105, .27, .2], .058, .052), S.ellipsoid([.13, .062, .1], [0, .262, .205]), ...both([.15, .385, .265], [.262, .42, .165], .05, .042), ...both([.262, .42, .165], [.325, .45, -.06], .034, .026), ...both([.212, .55, .262], [.268, .44, .18], .032, .032));
  const j = [0, -.015 - jaw, -.01], M = p => [p[0], p[1] + j[1] * clamp((.42 - p[1]) * 4), p[2]];                  // (jaw: how far it hangs)
  const mandible = S.blend(.03, ...both(M([.0, .055, .265]), M([.1, .06, .235]), .056, .05), ...both(M([.1, .062, .235]), M([.225, .1, .02]), .048, .044), ...both(M([.225, .1, .02]), M([.25, .28, -.05]), .05, .045), ...both(M([.25, .28, -.05]), [.262, .42, -.05], .036, .034), ...both(M([.24, .22, .02]), M([.245, .37, .05]), .032, .02), ...both(M([.0, .1, .255]), M([.13, .12, .16]), .034, .03));
  const orbit = k => (x, y, z) => { const a = x * k - .125, b = y - .475 - a * -.12, c = z - .3; return (hypot(a / .094, b / .082, c / .16) - 1) * .084; }, nose = S.union(...both([.027, .325, .4], [.008, .42, .36], .036, .02), ...both([.027, .325, .26], [.012, .4, .26], .034, .022));
  const temple = k => S.ellipsoid([.05, .13, .15], [k * .355, .52, .1]);
  let f = S.blend(.028, S.carve(.03, vault, temple(1), temple(-1)), face);
  f = S.carve(.02, f, orbit(1), orbit(-1), nose, S.ellipsoid([.15, .1, .2], [0, .17, -.04])); f = S.union(f, S.ellipsoid([.2, .15, .1], [0, .46, .06])); f = S.blend(.012, f, mandible);
  // (teeth are too fine for the field: a list of [x, y, z, turn, width, height, up or down], for the maker to set in)
  const row = []; for (let k = 0; k < 14; k++) { const a = (k - 6.5) / 6.5 * 1.32, w = (abs(k - 6.5) < 1 ? .036 : .031) * r.range(.9, 1.1); if (r() > .1) row.push([sin(a) * .116, .222, .122 + cos(a) * .168, a, w, .078 * r.range(.85, 1.05), -1]); if (r() > .14) row.push([sin(a) * .112, .078 - jaw - .015, .112 + cos(a) * .168, a, w * .92, .066 * r.range(.8, 1.05), 1]); }
  return { f, eyes: [[.125, .475, .22], [-.125, .475, .22]], teeth: row };
}
const OLD = ({ base = [1.1, 1.06, .96], seed = 1, size = 1, foot = 0, run = .6 } = {}) => { const c = aged({ base, seed, size, foot, run, patch: .42, top: .2 }); return (x, y, z, ...n) => { const k = c(x, y, z, ...n), crack = smooth(.045, .0, abs(noise(x * .55 / size, y * .55 / size, z * .55 / size, seed + 2))) * smooth(0, .4, noise(x * .2 / size, y * .2 / size, z * .2 / size, seed + 5)); return mul3(k, 1 - crack * .6); }; };
const GLASS = 13.2;                                   // metres a skull of it is high
parts.skull_giant = levels(l => {
  const K = GLASS, q = skull({ jaw: .015, seed: 6 }), neck = S.blend(.02, ...[0, 1, 2].map(k => S.limb([0, .2 - k * .1, -.13], [0, .15 - k * .1, -.13], .085, .07)), ...[0, 1, 2].map(k => S.limb([0, .18 - k * .1, -.15], [0, .15 - k * .1, -.29], .03, .022)), ...[0, 1, 2].map(k => S.limb([-.13, .17 - k * .1, -.14], [.13, .17 - k * .1, -.14], .027))), hole = S.limb([0, .3, -.13], [0, -.3, -.13], .035);
  const f = S.rough(S.carve(.01, S.blend(.02, q.f, neck), hole), .006, .09, 9, 3), s = new Shape(), Y = .14 * K, old = OLD({ seed: 9, size: 2.6 }), deep = (x, y, z) => { const c = q.eyes.map(e => hypot((x / K - e[0]) / .1, ((y - Y) / K - e[1]) / .09, (z / K - e[2]) / .1)); return smooth(1.05, .35, min(...c)); }, inside = (x, y, z) => { const a = x / K, b = (y - Y) / K, c = z / K; return abs(a) < .24 && b > .26 && b < .6 && c > .02 && c < .345 ? smooth(.335, .22, c) : 0; };
  const m = carve((x, y, z) => f(x / K, (y - Y) / K, z / K) * K, [-.4 * K, -.02 * K, -.55 * K], [.4 * K, 1.16 * K, .46 * K], by(l, .165, .26, .5), by(l, 5600, 1500, 240), { floor: true, error: by(l, .004, .012, .1), hard: by(l, 60, 62, 75) });
  s.add(m, 'bone', { tint: (x, y, z, nx, ny, nz) => { const c = old(x, y, z, nx, ny, nz), e = deep(x, y, z), i = inside(x, y, z); return mix3(mix3(c, mul3(c, [.42, .36, .28]), i * .8), [1.7, .95, .36], e); }, glow: (x, y, z) => .3 * deep(x, y, z) ** 1.2 });
  // an ember deep in each eye: what one sees of it from the other end of the country
  for (const [x, y, z] of q.eyes) s.add(lathe([[0, -.62], [.55, -.1], [.42, .4], [0, .62]], by(l, 7, 5, 4), { hard: 180 }), 'wax', { at: [x * K, y * K + Y, (z + by(l, -.02, 0, .05)) * K], scale: by(l, 1, 1.2, 1.9), tint: [2, 1.25, .45], glow: by(l, .7, 1, 1) });
  if (l < 2) for (const [x, y, z, a, w, h, up] of q.teeth) s.add(lathe(l ? [[.5, 0], [.62, .5], [.4, 1]] : [[.42, 0], [.62, .4], [.6, .78], [.3, 1], [0, 1]], by(l, 6, 4), { hard: 60, squash: .7 }), 'bone', { at: [x * K, y * K + Y, z * K], rot: [up < 0 ? PI : 0, a, 0], scale: [w * K, h * K, w * K], tint: (px, py, ...n) => mul3(old(px, py, ...n), [1.05, 1, .85]) });
  return s.shade({ reach: 3.4, dark: .26, ground: false });
});
// One long bone standing `h` high, its ball inward (-x).
const femur = (h, w, seed) => { const S2 = (x, y, z) => { x /= h; y /= h; z /= h; return S.rough(S.blend(.018, S.limb([.012, .12, 0], [.03, .5, .012], w, w * .8), S.limb([.03, .5, .012], [0, .86, 0], w * .8, w), S.limb([0, .86, 0], [-.075, .95, 0], w * .95, w * .8), S.sphere(w * 1.45, [-.088, .962, 0]), S.limb([.02, .86, -.01], [.045, .95, -.008], w * 1.05, w * .9), S.limb([.01, .1, 0], [-.035, .035, .01], w * 1.05, w * 1.35), S.limb([.01, .1, 0], [.045, .035, .01], w * 1.05, w * 1.3), S.ellipsoid([.07, .03, .045], [.004, .03, 0])), .002, .05, seed, 2)(x, y, z) * h; }; return S2; };
const BASE = 1.5, UP = 13.4 + BASE;
parts.hourglass_frame = levels(l => {
  const s = new Shape(), H = 29.6, bone = OLD({ seed: 14, size: 1.8, foot: 0 }), one = carve(femur(H, .032, 5), [-4.6, -.2, -2.4], [3, H + .8, 2.4], by(l, .28, .5, 1.1), by(l, 640, 170, 28), { error: by(l, .008, .02, .3), hard: 65 });
  for (const d of [54, 118, 180, 242, 306]) { const a = d * PI / 180, q = 9.6; s.add(one, 'bone', { at: [sin(a) * q, BASE - .1, cos(a) * q], rot: [0, a - PI / 2, 0], tint: bone }); }
  // head and foot: a ring of heads between two rims of laid bones
  for (const [y, f] of [[0, 1], [BASE + H - 1.2, -1]]) { const p = [[12.2, 0], [12.2, .35], [11.5, .5], [11.5, 1.35], [12, 1.5], [12, 1.75], ...(f < 0 ? [[7, 2.3], [0, 2.6]] : [[8.2, 1.75], [8, 1.2]])], seg = by(l, 30, 15, 7), pr = l > 1 ? [[12, 0], [12, 1.7], [f < 0 ? 0 : 8, 1.9]] : p; s.add(lathe(pr, seg, { hard: 30, tile: 2.4 }), 'skulls', { at: [0, y, 0], tint: OLD({ base: [1.05, 1, .92], seed: 15, size: 2 }) }); if (f < 0) s.add(lathe([[0, 0], [7, 0], [12.2, 0]], seg, { tile: 1.6 }), 'femurs', { at: [0, y, 0], tint: [1.1, 1.05, .92] }); }
  const round_ = by(l, 28, 0, 0); for (let k = 0; k < round_; k++) for (const y of [.5, BASE + H - .7]) { const a = k / round_ * TAU; s.add(lathe([[.0, 0], [.36, .12], [.44, .42], [.3, .74], [0, .84]], 6, { hard: 80 }), 'bone', { at: [sin(a) * 11.55, y, cos(a) * 11.55], tint: mul3([1.05, 1, .9], .7 + .4 * abs(noise(k, y, 3))) }); }
  // the dust: from neck to neck, and out of the lower one's eyes on to the ground
  const dust = { tint: [1.35, 1.3, 1.16], glow: .16 * afar(l) }, fall = (a, b, w, big = 2.2) => { const c = by(l, 7, 4, 2); return rod(Array.from({ length: c + 1 }, (_, i) => { const t = i / c; return [lerp(a[0], b[0], min(1, t * 2.2)) + noise(t * 4, a[0], 1, 3) * w * .5, lerp(a[1], b[1], t ** 1.5), lerp(a[2], b[2], sqrt(t)) + noise(t * 4, 4, a[0], 3) * w * .4, w * (t < .9 ? 1 - .3 * sin(t * PI) : lerp(1, big, (t - .9) * 10))]; }), 1, by(l, 6, 5, 3)); };
  s.add(fall([0, UP + 3.4, -1.7], [0, UP - 1.6, -1.7], .3), 'bone', dust);
  for (const k of [-1, 1]) s.add(fall([k * 1.65, UP - 7.6, 3.6], [k * 1.9, 1.6, 6.2], .2), 'bone', dust);
  const heap = warp(lathe([[6.2, 0], [4.2, .5], [2.2, 1.5], [.7, 2.6], [0, 2.8]], by(l, 22, 12, 6), { hard: 80 }), (x, y, z) => { const a = atan2(x, z), k = 1 + noise(a * 1.4, y * .3, 0, 5) * .28; return [x * k * 1.25, y * (1 + noise(x * .4, 0, z * .4, 6) * .14), z * k]; }, 80);
  s.add(heap, 'bone', { at: [0, .3, 7.6], tint: (x, y, z, nx, ny) => mul3([.98, .95, .84], .8 + .2 * ny + .15 * noise(x, y, z, 7)) });
  return s.shade({ reach: 4, dark: .3 });
});

/* ================================================================ the Mouth */
// The jaw of the great body: a horseshoe 60 m wide, sunk at the chin so that one walks in between the front teeth, its two
// branches standing up behind like horns. Its open end looks to -z, the chin to +z.
const jawAt = t => [29 * sqrt(t) * (1 - .07 * t), 31 - 59 * t];      // t: 0 at the chin, 1 at the joint; [x, z] on the right side
const JAW = Array.from({ length: 33 }, (_, k) => jawAt((k / 32) ** 1.5));
const jawNear = (x, z) => { let best = 1e9, at = 0, side = 0; for (let k = 0; k < 32; k++) { const a = JAW[k], b = JAW[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), d = hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < best) { best = d; at = ((k + t) / 32) ** 1.5; side = (x - a[0]) * -dz + (z - a[1]) * dx; } } return [best, at, side]; };
// (its upper edge: the gums' ridge, then the branch with its thorn, its notch and its joint)
const jawTop = t => t < .66 ? -1.1 + 9.1 * smooth(.02, .5, t) : 8 + (34 - 8) * smooth(.655, .765, t) - 11 * smooth(.775, .88, t) + 8 * smooth(.88, .955, t);
parts.mouth_jaw = levels(l => {
  const s = new Shape(), r = rng(21), old = OLD({ base: [1.12, 1.08, .96], seed: 71, size: 3.2, foot: 3.5, run: .8 });
  const f = S.rough((x, y, z) => {
    x = abs(x); const [d, t, side] = jawNear(x, z), up = smooth(6, 20, y), w = lerp(2, 3.3, smooth(0, .5, t)) * lerp(1, .42, up) + .5 * smooth(6, 2, abs(y - jawTop(t) + 1)) * (t < .66 ? 1 : 0), q = d - w - (side > 0 ? .7 : 0) * smooth(5, 1, y), h = y - jawTop(t), e = 1.3;
    let v = hypot(max(q + e, 0), max(h + e, 0)) + min(max(q + e, h + e), 0) - e; const c = jawAt(.965), k = hypot((x - c[0]) / 3.3, (y - 30.2) / 2.5, (z - c[1]) / 2.7), g = (k - 1) * 2.5, m2 = clamp(.5 + (v - g) / 3.2); v = lerp(v, g, m2) - 1.6 * m2 * (1 - m2);
    const m = jawAt(.2); v = max(v, 1.1 - hypot(x - m[0] - 1.6, (y - 2.6) * .8, z - m[1] - 1.4)); return v * .86;                  // (the hole in the chin where a nerve came out)
  }, .32, 3.4, 13, 3);
  s.add(carve(f, [-35, -1, -35], [35, 36, 37], by(l, .82, 1.25, 2.6), by(l, 6400, 1500, 118), { floor: true, error: by(l, .006, .016, .09), hard: by(l, 58, 62, 75) }), 'bone', { tint: (x, y, z, ...n) => mix3(old(x, y, z, ...n), [.62, .5, .42], smooth(2.2, .3, abs(y - jawTop(jawNear(abs(x), z)[1]))) * (y < 10 ? .55 : 0)) });
  // Teeth. kind: 0 blade, 1 fang, 2 grinder; [place along the jaw, half width along it, half depth, height, kind]
  const row = [[.034, 2.05, 1.5, 9.4, 0], [.098, 2, 1.5, 8.8, 0], [.17, 2.05, 1.9, 12, 1], [.247, 2.2, 2.1, 8.2, 2], [.33, 2.4, 2.3, 7.8, 2], [.425, 3.1, 2.7, 7, 2], [.53, 3.1, 2.7, 6.6, 2], [.622, 2.6, 2.5, 5.8, 2]];
  const gone = { '1:4': 1, '-1:1': 1, '1:7': 1 }, broken = { '-1:5': .55, '1:1': .7 };
  for (const f2 of [-1, 1]) row.forEach(([t, w, d, h, kind], k) => {
    if (gone[f2 + ':' + k]) return; const c = jawAt(t), e = jawAt(t + .01), yaw = atan2(e[0] - c[0], e[1] - c[1]) + PI / 2, y0 = max(-.5, jawTop(t) - 1.6), seg = by(l, 16, 8, 4), rows = by(l, [0, .1, .28, .5, .7, .84, .94, 1], [0, .3, .7, 1], [0, 1]), cut = broken[f2 + ':' + k] || 1;
    const prof = rows.map(v => [kind === 1 ? (1 - v ** 1.7) * (1 + .5 * sin(v * 3)) * .92 + .03 : v < .05 ? .8 : kind ? .9 + .14 * sin(v * PI) - .16 * smooth(.9, 1, v) : .72 + .3 * smooth(0, .7, v) - .06 * smooth(.85, 1, v), v * h * cut]), m = lathe([...prof, [0, h * cut * (kind === 2 ? .86 : 1)]], seg, { hard: 55, tile: 1.6 });
    const shaped = warp(m, (x, y, z) => { const v = y / h, a = atan2(x, z), cusp = kind === 2 && y > h * cut * .9 && hypot(x, z) > .3 ? .16 * h * (.5 + .5 * cos(a * 4 + .8)) * cut : 0, snap = cut < 1 && v > cut * .8 ? noise(x * 1.7, z * 1.7, k, 3) * h * .14 : 0, blade = kind ? 1 : lerp(1.05, .3, smooth(.2, 1, v)), edge = kind ? 0 : smooth(.6, 1, v) * h * (.1 * abs(x) ** 3 - .035 * sin(x * 5 + k) + .05 * max(0, noise(x * 2.4, k, 0, 5) - .1) * 2), rib = kind ? 0 : .1 * cos(x * 6) * smooth(.1, .8, v) * (z > 0 ? 1 : 0), n = 1 + noise(x * 1.2, y * .5, z * 1.2 + k * 3, 6) * .07; return [x * w * n, y + cusp + snap - edge, (z + rib) * d * blade * n + (kind === 1 ? -v * v * 1.2 : kind ? 0 : .9 * sin(v * 2) - v * v * 1.1)]; }, 58);
    s.add(shaped, 'bone', { at: [f2 * c[0], y0, c[1]], rot: [r.range(-.06, .06), f2 * yaw + (f2 < 0 ? PI : 0), f2 * r.range(-.05, .09)], tint: (x, y, z, nx, ny, nz) => { const v = (y - y0) / h, o = OLD({ base: [1.4, 1.34, 1.16], seed: 72 + k, size: 1.5 })(x, y, z, nx, ny, nz); return mix3(o, [.5, .4, .3], max(smooth(.3, .05, v) * .8, smooth(.45, .8, noise(x * .7, y * .2, z * .7, 8) + .3) * .4)); } });
    // the grinders are worn hollow, and hold fire: a horseshoe of lights is what one sees of it first
    if (kind !== 2) return; const Y = y0 + h * cut * .9; if (l < 2) s.add(lathe([[1.5, -.5], [1.1, .1], [.5, .32], [0, .34]], by(l, 7, 5), { hard: 80 }), 'wax', { at: [f2 * c[0], Y, c[1]], tint: [1.3, 1, .66], glow: .22 });
    for (let j = 0, n = by(l, 5, 3, 1); j < n; j++) { const a = j * 2.4 + k, q = n < 2 ? 0 : .25 + .16 * j; flame(s, f2 * c[0] + sin(a) * q, Y + .15, c[1] + cos(a) * q, by(l, .7, .85, 2.6) * (1.15 - .1 * j), { lod: max(1, l), wide: .22 }); }
  });
  return s.shade({ reach: 6, dark: .32 });
});

// What lies in it: a tongue of flowstone parted down the middle, 6 m of way between its two halves, and at its root the
// gullet, a cave as high as a chapel, full of candles.
parts.mouth_tongue = levels(l => {
  const s = new Shape(), r = rng(31), G = -25;
  const tongue = (x, y, z) => { const a = abs(x), t = clamp((20 - z) / 46), wide = 13 * sqrt(sin(clamp(t * .82 + .06) * PI * .62 + .12)), rise = .7 + 3.6 * smooth(0, .95, t), mid = 3.3 + .5 * sin(z * .3) + (z > 14 ? (z - 14) * -.35 : 0), c = (mid + wide) / 2, w = (wide - mid) / 2, u = (a - c) / max(.5, w), h = rise * sqrt(max(0, 1 - u * u)) * (1 + .1 * sin(z * 1.1 + a * .5)) * sqrt(clamp((20 - z) / 7)) - .4 * smooth(16, 19.4, z); return max((y - h) * .62, (abs(a - c) - w) * .7, (z - 20) * .6, (-28 - z)); };
  const outer = S.blend(2.6, S.ellipsoid([11.4, 16.4, 9.6], [0, 0, G - 5.6]), S.limb([-6.6, 0, G + 1.5], [-4.2, 12.5, G - 1], 3.4, 2.2), S.limb([6.6, 0, G + 1.5], [4.2, 12.5, G - 1], 3.4, 2.2), S.limb([0, 11, G - 4], [1.2, 21, G - 11], 4.6, 1), S.limb([-5, 9, G - 7], [-7.2, 15.5, G - 10], 3, .7), S.limb([5.4, 8, G - 7], [8.4, 13, G - 9.5], 3, .7), S.limb([-13, 0, G - 6], [-24, 0, G - 3], 6.4, 3.4), S.limb([13, 0, G - 6], [24, 0, G - 3], 6.4, 3.4)), hollow = (x, y, z) => { const w = 3.7 + .5 * smooth(G + 1, G - 6, z) * 2.4, h = 9 + .9 * smooth(G, G - 5, z) - 2.6 * smooth(G - 6, G - 11, z), a = abs(x); return max((y < h * .55 ? a - w : hypot(a / w, (y - h * .55) / (h * .45)) * w - w) * .8, G - 11.4 - z); };
  const folds2 = (x, y, z) => .95 * (1 - abs(sin(atan2(x, y + 2) * 8.5 + noise(x * .2, y * .2, z * .2, 3) * 2.2))) * smooth(G - 12, G - 1, z), throat = (x, y, z) => S.carve(.9, outer, hollow)(x, y, z) + folds2(x, y, z) * .5;
  const hang = Array.from({ length: by(l, 15, 9, 0) }, (_, k) => { const u = (k + .5) / by(l, 15, 9, 1) * 2 - 1, a = u * 1.35, x = sin(a) * 4.5, y = 5 + cos(a) * 5, long = (abs(u) < .1 ? 4.4 : r.range(1.2, 3)) * (abs(u) > .75 ? .6 : 1); return S.limb([x, y + 1, G + 1.6], [x * .96, y - long * 1.15, G + 2.2], .74, .1); });
  const f = S.rough(S.blend(.7, S.union(tongue, throat), ...(hang.length ? [S.union(...hang)] : [])), .2, 1.6, 17, 2), heart = [0, 4, G - 8], near = (x, y, z) => smooth(19, 3, hypot(x - heart[0], (y - heart[1]) * .8, z - heart[2])) * (z < G + 4 ? 1 : .5), c = aged({ base: [1.05, .98, .92], run: .8, foot: .6, patch: .5, top: .4, seed: 75, size: 1.6 });
  s.add(carve(f, [-29, -1, -41], [29, 23, 21.5], by(l, .52, .85, 1.7), by(l, 8600, 2100, 210), { floor: true, error: by(l, .005, .014, .1), hard: by(l, 60, 62, 75) }), 'flow', { tint: (x, y, z, ...n) => { const k = c(x, y, z, ...n), t = abs(x) < 14 && z > G + 3 ? mul3(k, [1.05, .86, .8]) : k; return mix3(t, mul3(k, [2, 1.15, .5]), near(x, y, z) * .8); }, glow: (x, y, z) => min(1, .2 * afar(l) ** 1.4 * near(x, y, z) ** 1.2) });
  s.shade({ reach: 4, dark: .3 });
  // the candles of the gullet, on ledges to both sides and round its end, and a few along the tongue
  const list = []; for (let k = 0; k < 46; k++) { const f2 = k % 2 ? 1 : -1, z = G - 1.5 - r() * 9.2, y = [.3, 1.5, 2.9, 4.5][k % 4] * r.range(.85, 1.1); list.push([f2 * (3.9 + .5 * smooth(G + 1, G - 6, z) * 2.4 - .7), y, z, r.range(.3, .8)]); } for (let k = 0; k < 14; k++) { const u = (k - 6.5) / 6.5; list.push([u * 3.8, .8 + 3.4 * (1 - u * u) + r() * .5, G - 10.3, r.range(.4, .9)]); }
  list.forEach(([x, y, z, h], k) => { if (l && k % by(l, 1, 2, 5)) return; if (!l) { s.add(lathe([[.34, -.3], [.3, 0], [.085, .05], [.075, h]], 4, { hard: 60 }), 'wax', { at: [x, y, z], tint: [1.1, 1, .82], glow: .1 }); } flame(s, x, y + h, z, by(l, .2, .34, .95), { lod: max(1, l) }); });
  return s;
});

/* ================================================================ the Spine */
// One bone of it, lying along z as it lies in the back (head end +z), its thorn up; the foot of its body is at y = 0. a: a
// plain one; b: with what is left of its two ribs.
const vertebra = (ribs, seed) => levels(l => {
  const C = 3.1, core = (x, y, z) => { const d = hypot(x * .94, y - C), rad = 2.62 + .62 * smooth(1.2, 2.8, abs(z)) - .1 * sin(atan2(x, y - C) * 5) ** 2, e = .45, a = d - rad + e, b = abs(z) - 2.95 + e; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - e; };
  const two = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
  const thorn = (x, y, z) => { const t = clamp((y - C - 3.4) / 6.8), c = -1.1 - t * 3.4 - t * t * 1.2, k = hypot(max(0, abs(x) - .1) * 1.25, max(0, abs(z - c) - lerp(1.5, .7, t))); return max(k - lerp(.8, .5, t) - .28 * smooth(.85, 1, t), C + 2.6 - y, hypot(max(0, y - C - 9.9), 0) * 1.0 - .4) * .8; };
  const arch2 = S.blend(.5, ...two([1.7, C + 1.7, -.4], [1.75, C + 3.7, -.6], .85, .8), ...two([1.75, C + 3.7, -.6], [0, C + 5, -1.2], .85, .9), ...two([1.8, C + 3, -.5], [6.2, C + 4.3, -1.7], .95, .66), ...two([6.2, C + 4.3, -1.7], [6.6, C + 4.3, -1.8], .92, .8), ...two([1.7, C + 4, .3], [1.6, C + 4.5, 2.6], .62, .55), ...two([1.6, C + 3.6, -1.4], [1.5, C + 3.8, -3.2], .6, .5));
  const rib = (k, long) => { const n = 9, p = Array.from({ length: n + 1 }, (_, j) => { const a = -.55 + j / n * 3.1; return [2.6 + 8.2 * sin(clamp(a + .55, 0, 2.2) * .86) - 2.6 * smooth(1.7, 2.55, a) ** 1.5, C - 5.4 + 8.4 * cos(a * .98) - (a > 1.5 ? (a - 1.5) * 1.6 : 0), -.6 - 1.7 * sin(j / n * 2.6)]; }).slice(0, long), o = []; for (let j = 1; j < p.length; j++) o.push(S.limb([p[j - 1][0] * k, ...p[j - 1].slice(1)], [p[j][0] * k, ...p[j].slice(1)], lerp(.95, .42, (j - 1) / n), lerp(.95, .42, j / n))); return o; };
  const f = S.rough(S.blend(.42, core, arch2, thorn, ...(ribs ? [...rib(1, 10), ...rib(-1, 6)] : [])), .13, 1.1, seed, 2), s = new Shape(), old = OLD({ seed: seed + 60, size: 1.7, base: [1.08, 1.05, .95] });
  s.add(carve(f, [-12.5, ribs ? -14 : -.6, -7.5], [12.5, C + 11, 3.6], by(l, .3, .48, .95), by(l, ribs ? 2700 : 2100, ribs ? 680 : 520, ribs ? 96 : 70), { error: by(l, .008, .025, .3), hard: by(l, 58, 62, 80) }), 'bone', { tint: (x, y, z, nx, ny, nz) => mul3(old(x, y, z, nx, ny, nz), 1 - .45 * smooth(.7, 1, abs(nz)) * smooth(3.4, 1.5, hypot(x, y - C))) });
  return s.shade({ reach: 3, dark: .28, ground: false });
});
parts.spine_a = vertebra(false, 3); parts.spine_b = vertebra(true, 4);
// A lantern as high as a man, hung on a chain: its origin is the hook.
parts.spine_lantern = levels(l => {
  const s = new Shape(), iron = { tint: [.62, .58, .54] }, Y = -9, seg = by(l, 6, 6, 3);
  if (l < 2) s.add(rod([[0, 0, 0], [.05, -3, 0], [0, Y + 1.7, 0]], by(l, .05, .08), 3), 'iron', iron);
  if (!l) for (let k = 0; k < 9; k++) s.add(lathe([[.05, 0], [.13, .2], [.05, .4]], 4, { hard: 80, squash: .4 }), 'iron', { at: [.02, -.6 - k * .8, 0], rot: [0, k % 2 * PI / 2, 0], ...iron });
  s.add(lathe(l > 1 ? [[.95, -.2], [.95, 1.7], [0, 2.1]] : [[0, 0], [.6, .02], [.66, .2], [.6, 1.5], [0, 1.5]], seg, { hard: 30 }), 'wax', { at: [0, Y - .6, 0], tint: (x, y) => mix3([2, 1.25, .5], [1.5, .78, .24], abs(y - Y - .1) * .9), glow: by(l, .7, 1, 1) });
  if (l < 2) { s.add(lathe([[.86, 0], [.8, .16], [.3, .7], [.12, .78], [.1, 1], [0, 1.05]], seg, { hard: 30 }), 'iron', { at: [0, Y + .9, 0], ...iron }); s.add(lathe([[0, -.5], [.2, -.3], [.72, -.06], [.72, .06], [0, .06]], seg, { hard: 30 }), 'iron', { at: [0, Y - .64, 0], ...iron }); for (let k = 0; k < seg; k++) { const a = k / seg * TAU; s.add(rod([[sin(a) * .7, Y - .6, cos(a) * .7], [sin(a) * .7, Y + .95, cos(a) * .7]], .05, 3), 'iron', iron); } }
  return s;
});

/* ================================================================ the Tree of Hands */
// Its trunk is arms wound about one another, its boughs the same arms, and every one ends open, holding light.
// Puts a mesh where a hand is meant to be: its fingers along `up`, its palm looking along `out`.
function held(m, at, up, out, k) {
  const n = v => { const d = hypot(...v) || 1; return v.map(q => q / d); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], y = n(up), x = n(X(y, out)), z = X(x, y), o = { ...m, p: m.p.slice(), n: m.n.slice() };
  for (let q = 0; q < m.p.length; q += 3) for (const [l, s, c] of [[o.p, k, at], [o.n, 1, [0, 0, 0]]]) { const v = [l[q], l[q + 1], l[q + 2]]; for (let e = 0; e < 3; e++) l[q + e] = (x[e] * v[0] + y[e] * v[1] + z[e] * v[2]) * s + c[e]; }
  return o;
}
parts.tree_hands = levels(l => {
  const s = new Shape(), r = rng(77), q = hand({ curl: [.5, .36, .32, .36, .42], spread: 1.25, thick: .95, bend: .08, wrist: .22 }), open_ = c => carve(q.f, [-.56, -.26, -.2], [.34, 1.15, .62], by(l, .034, .06), c, { error: by(l, .03, .09), hard: 70 }), palm = l > 1 ? [] : [open_(by(l, 222, 58)), open_(by(l, 118, 40))];
  const skin = (x, y, z, nx, ny, nz) => { const o = aged({ base: [1.02, 1.5, 1.72], seed: 91, size: .7, run: .6, foot: 4, patch: .45 })(x, y, z, nx, ny, nz); return mul3(o, lerp(.75, 1.4, smooth(3, 20, y))); };
  const arms = 14, offer = []; s.add(lathe([[3.6, 0], [2.2, 2.4], [1.5, 6], [1.5, 13], [.2, 16]], by(l, 9, 6, 4), { hard: 70 }), 'bark', { tint: [.38, .5, .56] });
  for (let i = 0; i < arms; i++) {
    const a0 = i / arms * TAU + r.range(-.12, .12), tw = 1.5 + r() * .7, split2 = 7 + (i * 5 % arms) / arms * 9.5, high = (i * 5 % arms) / arms, R = lerp(14.5, 6.5, high ** 1.4) * r.range(.88, 1.12), top = lerp(12.5, 27.5, high) + r.range(-1, 1), a1 = a0 + tw + r.range(-.35, .35), w = r.range(.9, 1.15);
    const P0 = (a, q2, y, k) => [sin(a) * q2, y, cos(a) * q2, k], pts = [P0(a0 - .15, 6.4 + r() * 2, -.3, .35), P0(a0 - .05, 4, .6, .8), P0(a0 + .1, 2.6, 2.4, 1), P0(a0 + tw * .4, 1.75, 5.4, .92), P0(a0 + tw * .75, 1.5, (5.4 + split2) / 2 + .6, .86), P0(a0 + tw, 1.55, split2, .8)];
    const lift = (top - split2), P1 = t => [lerp(1.55, R, t ** 1.15), split2 + lift * (t * .55 + .45 * smooth(.35, 1, t)) - sin(t * PI) * lift * .06]; for (const t of [.2, .42, .62, .82, 1]) { const [q2, y] = P1(t); pts.push(P0(a1 + sin(t * 4 + i) * .1 * t, q2, y, lerp(.74, .31, t ** .8) * (t === .62 ? 1.2 : 1))); }       // (the elbow is a little thick)
    const smoothed = []; for (let k = 0; k + 1 < pts.length; k++) { const g = by(l, k > 3 ? 2 : 1, 1, 1); for (let c = 0; c < g; c++) { const t = c / g, A = pts[max(0, k - 1)], B = pts[k], C = pts[k + 1], D = pts[min(pts.length - 1, k + 2)]; smoothed.push(B.map((_, e) => .5 * (2 * B[e] + (C[e] - A[e]) * t + (2 * A[e] - 5 * B[e] + 4 * C[e] - D[e]) * t * t + (3 * B[e] - A[e] - 3 * C[e] + D[e]) * t ** 3))); } } smoothed.push(pts[pts.length - 1]);
    const line = (l > 1 ? [pts[4], pts[7], pts[10]] : l ? smoothed.filter((_, k) => k !== 2 && k !== 4 && k !== 9) : smoothed).map(p => [p[0], p[1], p[2], p[3] * w]);
    const gnarl = m => l ? m : warp(m, (x, y, z) => { const k = .13 * smooth(24, 6, y) + .05, n = (q2, c) => noise(x * .9 + q2, y * .55, z * .9 + c, 12) * k * 2; return [x + n(0, 0), y + n(9, 4) * .5, z + n(3, 8)]; }, 70);
    s.add(gnarl(tube(line, by(l, 6, 4, 3), { tile: 1.2, cap: false })), 'bark', { tint: skin });
    const e = pts[pts.length - 1], b = pts[pts.length - 2], out = [e[0] - b[0], (e[1] - b[1]) * .55 + .6, e[2] - b[2]]; offer.push({ at: e.slice(0, 3), up: out, face: [-out[0] * .25, 1, -out[2] * .25], k: 3.6 * w * r.range(.9, 1.15) });
    // a smaller arm grows out of the elbow
    if (l < 2) { const E = pts[8], a2 = a1 + (i % 2 ? 1 : -1) * r.range(.6, 1), d = r.range(2.6, 4), tip = [E[0] + sin(a2) * d, E[1] + r.range(1.4, 3.2), E[2] + cos(a2) * d], m = mix3(E, tip, .5); m[1] -= .5; s.add(tube([[E[0], E[1], E[2], .42], [...m, .3], [...tip, .2]], by(l, 6, 4), { cap: false }), 'bark', { tint: skin }); offer.push({ at: tip, up: [sin(a2), .55, cos(a2)], face: [-sin(a2) * .3, 1, -cos(a2) * .3], k: r.range(1.9, 2.5) }); }
  }
  offer.forEach((h, i) => {
    const n = v => { const d = hypot(...v); return v.map(c => c / d); }, u = n(h.up), at = (t, side, y) => { const x = n([u[2], 0, -u[0]]); return [h.at[0] + (u[0] * t + x[0] * side) * h.k, h.at[1] + (u[1] * t + y) * h.k, h.at[2] + (u[2] * t + x[2] * side) * h.k]; };
    if (l < 2) s.add(held(palm[h.k > 3 ? 0 : 1], h.at, h.up, h.face, h.k), 'bark', { tint: (x, y, z, ...m) => { const d = hypot(...at(.42, 0, .2).map((c, e) => c - [x, y, z][e])) / h.k, c = skin(x, y, z, ...m); return mix3(c, mul3(c, [1.4, 1.12, .72]), smooth(.5, .1, d)); }, glow: (x, y, z) => .1 * smooth(.6, .15, hypot(...at(.42, 0, .2).map((c, e) => c - [x, y, z][e])) / h.k) });
    else { const t = at(1, 0, .28), w = [at(.45, .32, .05), at(.45, -.32, .05)], m = blank(); face(m, [h.at, w[0], t]); face(m, [h.at, t, w[1]]); face(m, [h.at, t, w[0]]); face(m, [h.at, w[1], t]); s.add(m, 'bark', { tint: skin }); }
    const c = by(l, h.k > 3 ? 4 : 2, h.k > 3 ? 2 : 1, 1); for (let j = 0; j < c; j++) { const g = at(.36 + .13 * (j % 2) + r() * .04, c < 2 ? 0 : (j / (c - 1) - .5) * .26, .06), hh = (.14 + .1 * r()) * 3; if (l < 2) s.add(lathe([[.15, 0], [.12, hh], [0, hh]], by(l, 5, 3), { hard: 50 }), 'wax', { at: g, tint: [1.15, 1.02, .8], glow: .14 }); flame(s, g[0], g[1] + (l > 1 ? .1 : hh), g[2], by(l, .44, .6, 2.2), { lod: max(1, l), wide: .26 }); }
  });
  return s.shade({ reach: 4, dark: .3 });
});

/* ================================================================ the Tram */
// It came down nose first and stayed so. Built standing on its nose: x across, y from front to back, the roof to -z.
const LONG = 13.4;
// Those who are still in it stand at the panes, a hand on the glass: the outline of one, and at which windows (left: minus).
const rider = [[-.3, 0], [.3, 0], [.33, .5], [.46, .8], [.49, 1], [.42, 1.06], [.37, .98], [.25, .7], [.09, .76], [.09, .82], [.14, .92], [.12, 1.04], [.04, 1.11], [-.05, 1.11], [-.12, 1.03], [-.13, .91], [-.09, .82], [-.09, .75], [-.25, .69], [-.31, .55]], RIDERS = [4, 6, -2, -6, -7];
parts.tram_fallen = levels(l => {
  const s = new Shape(), W = 1.18, cream = [1.5, 1.42, 1.16], green = [.3, .6, .5], rust = (c, seed = 1) => (x, y, z, nx, ny, nz) => { const n = fbm(x * .9, y * .6, z * .9, seed, 3), k = smooth(.1, .42, n) * .8 + smooth(2.6, 0, y) * .4; return mix3(mul3(c, 1 + fbm(x * .4, y * .4, z * .4, seed + 3) * .5), [.42, .27, .18], clamp(k)); };
  // where the nose met the ground it is pushed in and folded
  const crush = m => l > 1 ? m : warp(m, (x, y, z) => { const k = smooth(3.4, .2, y); return [x * (1 + k * .16) + k * .3 * noise(x * 1.4, y * 1.8, z, 3), y + k * .34 * noise(x * 1.1, 2, z * 1.1, 4) - k * .2, z + k * .34 * noise(x, y * 1.9, z * 1.2, 5) + k * .25]; }, 40);
  const iron = (m, tint, o = {}) => s.add(crush(m), 'iron', { tint, ...o }), paint = (m, tint, o = {}) => s.add(crush(m), 'wall', { tint, ...o });     // (paint: enamel in flakes, the surface of old plaster)
  // the shell: outline seen from in front [x, z], drawn along the length, narrower at both ends
  const ends = by(l, [[0, .74], [.3, .88], [.62, .96], [1, 1], [1.7, 1], [2.6, 1], [5, 1], [8.6, 1], [LONG - 1, 1], [LONG - .3, .88], [LONG, .74]], [[0, .74], [1, 1], [LONG - 1, 1], [LONG, .74]], [[0, .8], [LONG, .8]]);
  const side = by(l, [[-W, 1.55], [-W, .55], [-W, .42], [-W, -.52], [-W, -.66], [-W * .97, -.9], [-W * .82, -1.2], [-W * .5, -1.4], [0, -1.46]], [[-W, 1.55], [-W, .5], [-W, -.6], [-W * .8, -1.2], [0, -1.46]], [[-W, 1.55], [-W, -.8], [0, -1.46]]), ring = [...side, ...side.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
  for (let j = 0; j + 1 < ends.length; j++) for (let i = 0; i + 1 < ring.length; i++) {
    const [y0, k0] = ends[j], [y1, k1] = ends[j + 1], [a, b] = [ring[i], ring[i + 1]], P2 = (p, y, k) => [p[0] * k, y, p[1] > 0 ? p[1] : p[1] * lerp(.9, 1, k)], z = (a[1] + b[1]) / 2, m = blank(); if (l < 2 && y0 > .9 && y1 < LONG - .9 && z < .5 && z > -.6 && abs(a[0]) === W && abs(b[0]) === W) continue;     // (left open for the windows)
    face(m, [P2(a, y0, k0), P2(b, y0, k0), P2(b, y1, k1), P2(a, y1, k1)].reverse()); paint(m, rust(z < -.75 ? [.62, .64, .62] : z > .5 ? green : cream, 5));
  }
  // both faces: a panel, three lights, a round lamp, a buffer
  for (const f of [0, 1]) { const y = f ? LONG : 0, g = by(l, [.55, .5, -.52], [.55, .5, -.52], [.55, .5, -.52]), k = .74, m = blank(), q = (x0, x1, z0, z1, d = 0) => { const p = [[x0, y + (f ? d : -d), z1], [x1, y + (f ? d : -d), z1], [x1, y + (f ? d : -d), z0], [x0, y + (f ? d : -d), z0]]; return f ? p : p.reverse(); };
    face(m, q(-W * k, W * k, .5, 1.55)); paint(m, rust(green, 7)); const m2 = blank(); face(m2, q(-W * k, W * k, -1.24, -.54)); paint(m2, rust(cream, 8)); const gl = blank(); for (const c of [-1, 0, 1]) face(gl, q(c * .58 - .25, c * .58 + .25, -.5, .46, .02)); iron(gl, [2.1, 1.25, .5], { glow: f ? .5 : .25 }); if (l < 2) for (const x of [-.29, .29, -.86, .86]) paint(box(.08, .1, 1.05), rust(cream, 9), { at: [x, y - .05, -.02] });
    const lampY = y + (f ? .06 : -.06); s.add(crush(lathe(l > 1 ? [[.3, 0], [0, .2]] : [[.2, 0], [.27, .1], [.2, .2], [0, .24]], by(l, 10, 6, 4), { hard: 60 })), 'wax', { at: [0, lampY, 1], rot: [f ? 0 : PI, 0, 0], tint: [2.4, 1.6, .8], glow: 1 }); if (l < 2) { s.add(crush(lathe([[.3, -.05], [.36, .12], [.29, .16]], by(l, 12, 7), { hard: 40 })), 'iron', { at: [0, lampY, 1], rot: [f ? 0 : PI, 0, 0], tint: [.7, .66, .6] }); iron(box(1.9, .34, .24, .05), [.55, .5, .46], { at: [0, y - (f ? 0 : .34), 1.5] }); } }
  // windows down both sides: most lit, two dark, one door gone
  const N = 8, pane = (LONG - 2) / N; for (const f of [-1, 1]) for (let i = 0; i < N; i++) {
    const y0 = 1 + i * pane, dark = f > 0 ? i === 1 || i === 6 : i === 3, door = f > 0 && i === 7, m = blank(), x = f * (W - .05), v = [[x, y0 + .14, .5], [x, y0 + .14, -.6], [x, y0 + pane - .14, -.6], [x, y0 + pane - .14, .5]];
    if (l > 1) { if (i % 2 || dark) continue; const w = f * (W + .02); face(m, (f > 0 ? v : v.slice().reverse()).map(p => [w, p[1] + (p[1] > y0 + 1 ? pane * .8 : 0), p[2]])); s.add(m, 'wax', { tint: [1.8, 1.1, .42], glow: 1 }); continue; }
    face(m, f > 0 ? v : v.reverse()); if (!door) s.add(crush(m), dark ? 'slate' : 'wax', dark ? { tint: [.35, .5, .55] } : { tint: (a, b, c) => mul3(mix3([1.9, 1.15, .48], [1.3, .7, .25], smooth(.1, -.6, c)), .8 + .3 * noise(b * 1.7, f, 0, 5)), glow: .42 * afar(l) });
    if (!l && RIDERS.includes(f * (i + 1))) s.add(crush(extrude(rider, .03)), 'slate', { at: [f * (W - .02), y0 + .13, -.05], rot: [0, f * PI / 2, 0], tint: [.12, .42, .5], glow: .05 });
    paint(box(.12, .28, 1.12), rust(cream, 11), { at: [f * (W - .04), y0 - .14, -.05] }); if (!l && !dark && !door) paint(box(.07, pane - .2, .07), rust(cream, 12), { at: [f * (W - .02), y0 + .1, -.32] });
  }
  if (!l) {
    // the open door: what one sees of the inside, its leaf hanging out, two rails and two steps
    const y0 = 1 + 7 * pane, y1 = y0 + pane, m = blank(), Q = (...v) => face(m, v); Q([.1, y0, .5], [.1, y0, -.6], [.1, y1, -.6], [.1, y1, .5]); Q([.1, y0, .5], [W, y0, .5], [W, y0, -.6], [.1, y0, -.6]); Q([.1, y1, -.6], [W, y1, -.6], [W, y1, .5], [.1, y1, .5]); Q([.1, y0, -.6], [W, y0, -.6], [W, y1, -.6], [.1, y1, -.6]); Q([.1, y1, .5], [W, y1, .5], [W, y0, .5], [.1, y0, .5]);
    s.add(m, 'wall', { tint: (x) => mul3([1.8, 1.05, .45], lerp(1, .5, x / W)), glow: x => .3 - .2 * x }); for (const z of [-.3, .1]) iron(box(.7, .06, .3), [.5, .3, .2], { at: [.5, y0 + .5, z] });
    paint(box(.06, pane - .2, 1.05, .02), rust(green, 21), { at: [W + .42, y0 - .3, .1], rot: [.12, .9, -.16] }); for (const y of [y0 - .02, y1 + .02]) s.add(rod([[W, y, -.45], [W + .13, y, -.36], [W + .13, y, .9], [W, y, 1]], .03, 5), 'iron', { tint: [1.5, 1.2, .7] });
    for (const z of [1.62, 1.95]) iron(box(.5, 1.2, .07, .02), [.4, .38, .36], { at: [W + .1, y0 + .1, z] });
    // seams down its sides, the gutters, the bars it pushed people aside with, springs over the wheels
    for (const f of [-1, 1]) { for (let i = 0; i <= N; i++) paint(box(.05, .06, .9), rust(green, 22), { at: [f * (W + .01), 1 + i * pane - .03, 1.03] }); iron(box(.1, LONG - 1.2, .07), [.5, .5, .46], { at: [f * (W * .96), .6, -.93] }); for (const y of [2.6, 4.6, 9, 11]) { iron(box(.1, 1.1, .1), [.4, .42, .42], { at: [f * .82, y, 1.86] }); iron(box(.09, .7, .1), [.34, .36, .36], { at: [f * .82, y + .2, 1.96] }); } }
    for (const [y, e] of [[-.14, -1], [LONG + .14, 1]]) s.add(crush(rod([[-.98, y - e * .3, 1.42], [-.8, y, 1.46], [0, y + e * .12, 1.48], [.8, y, 1.46], [.98, y - e * .3, 1.42]], .07, 6)), 'iron', { tint: [.6, .56, .5] });
    // stone has begun to run off it, as it runs off everything here
    for (let i = 0; i < 26; i++) { const f = i % 2 ? 1 : -1, w = .05 + .05 * abs(noise(i * 1.7, 3, 0)), y = 1.02 + (i * 5 % 8) * pane; s.add(lathe([[0, -.35 - 6 * w * abs(noise(i, 1, 4))], [w * .6, -.2], [w, 0], [0, .05]], 5), 'flow', { at: [f * (W + .05), y - .12, .58 - (i * 7 % 11) * .11], tint: [1.2, 1.2, 1.1] }); }
  }
  if (l < 2) { for (const f of [-1, 1]) { iron(box(.1, LONG - 1.6, .12), rust([1.5, 1.3, .9], 13), { at: [f * (W + .02), .8, .56] }); paint(box(.1, LONG - 1.6, .1), rust(cream, 14), { at: [f * (W + .01), .8, -.66] }); paint(box(.08, LONG - 1.4, .3), rust(green, 15), { at: [f * W, .7, 1.52] }); }
    // the roof: a raised deck with its vents, the pole that took the current bent back like a feeler
    paint(box(1.1, LONG - 3.4, .3, by(l, .06, 0)), rust([.7, .72, .7], 16), { at: [0, 1.7, -1.5] }); if (!l) for (let i = 0; i < 6; i++) iron(box(.62, .5, .2, .04), rust([.6, .6, .56], 17), { at: [0, 2.6 + i * 1.5, -1.72] });
    s.add(rod([[0, 6.4, -1.6], [.1, 8.6, -2.3], [.7, 10.8, -2.7], [1.9, 12.6, -2.4], [3.1, 13.4, -1.7]], by(l, .06, .08), by(l, 5, 3)), 'iron', { tint: [.6, .52, .46] }); s.add(rod([[0, 5.4, -1.6], [0, 6.4, -1.75], [0, 7.4, -1.6]], .11, 4), 'iron', { tint: [.5, .46, .42] });
    // what one never sees of a tram: its belly, two axles, a wheel hanging
    iron(box(2, LONG - 1.2, .16), [.15, .26, .29], { at: [0, .6, 1.5] }); iron(box(.9, 3, .5, by(l, .06, 0)), [.2, .33, .36], { at: [.2, 5.2, 1.85] });
    for (const [y, tilt, dz] of [[3.6, 0, 0], [9.9, .16, .12]]) { s.add(rod([[-1, y, 2.05 + dz], [1, y + tilt, 2.05 + dz * 2]], .08, by(l, 6, 4)), 'iron', { tint: [.45, .4, .36] }); iron(box(1.5, 1.7, .26), [.19, .31, .34], { at: [0, y - .85, 1.75] }); for (const f of [-1, 1]) s.add(put(lathe([[0, -.07], [.4, -.07], [.4, .02], [.46, .03], [.46, .08], [.14, .1], [0, .14]], by(l, 14, 8), { hard: 40 }), { rot: [0, 0, f * -PI / 2], at: [f * .74, y + (f > 0 ? tilt : 0), 2.08 + dz * (f > 0 ? 2 : 1)] }), 'iron', { tint: (x, y2, z, nx) => mul3([.5, .58, .6], abs(nx) > .8 ? 1 : .7) }); } }
  else { const m = blank(); face(m, [[-1, .6, 1.62], [1, .6, 1.62], [1, LONG - .6, 1.62], [-1, LONG - .6, 1.62]]); iron(m, [.24, .28, .3]); }
  s.shade({ reach: 1.6, dark: .3 });
  // it leans back on its roof against the stone, a little to one side
  const t = new Shape(); t.join(s, { at: [0, -.55, 1.2], rot: [-.17, 0, .05] }); return t;
});
// The stone it leans on: a stalagmite 20 m high that grew there drop by drop, broken by nothing yet.
parts.tram_stone = levels(l => {
  const f = S.rough((x, y, z) => { const t = clamp(y / 20.4), a = atan2(x, z), cx = sin(t * 3) * .5, cz = -t * .7, R2 = lerp(3.5, .75, t ** .72) + 1.5 * smooth(.16, 0, t) + .26 * sin(y * 1.9 + sin(a * 2)) * (1 - t * .5) + .3 * sin(a * 6 + y * .22) * (1 - t); return max((hypot(x - cx, z - cz) - R2) * .75, y - 20.4 + hypot(x, z) * .6); }, .16, 1.3, 25, 3), s = new Shape();
  s.add(carve(f, [-6.5, -.5, -6.5], [6.5, 21, 6.5], by(l, .3, .55, 1.1), by(l, 4000, 900, 60), { floor: true, error: by(l, .005, .02, .2), hard: by(l, 55, 60, 75) }), 'flow', { tint: aged({ base: [1.2, 1.22, 1.16], seed: 95, foot: 2, size: 1.4 }) });
  return s.shade({ reach: 4, dark: .34 });
});
// Trunks and cases, thrown out of it: a heap with a hat box, and one that burst with its clothes.
const CASES = [[.42, .26, .16], [.3, .22, .13], [.24, .2, .15]], leather = [[1.05, .72, .48], [.6, .64, .58], [1.45, 1.28, .98], [.5, .42, .36]];
const trunk = (s, [w, h, d], at, rot, c, l, layer = 'cloth') => { const o = { at, rot }, dark = mul3(c, .75); s.add(box(w * 2, h * 2, d * 2, l ? 0 : .025), layer, { ...o, tint: (x, y, z, nx, ny) => mul3(c, .8 + .3 * ny + .3 * noise(x * 5, y * 5, z * 5, 4)) }); if (l > 1) return; for (const x of [-.55, .55]) s.add(box(.05, h * 2 + .02, d * 2 + .02), 'bark', { at, rot, tint: dark, ...(x ? { at: [at[0] + cos(rot[1]) * x * w, at[1], at[2] - sin(rot[1]) * x * w] } : {}) }); };
parts.luggage_a = levels(l => { const s = new Shape(), a = [[[.1, 0, 0], 0, 0, .1], [[-.55, 0, .35], 1, 1, 1], [[.2, .52, .04], 1, 2, -.25], [[.72, 0, .42], 2, 3, .7], [[.12, .97, .02], 2, 0, .5], [[-.3, 0, -.5], 1, 3, -1.2]]; for (const [at, k, c, y] of a) trunk(s, CASES[k], at, [0, y, 0], leather[c], l); if (l < 2) s.add(cylinder(.22, .24, by(l, 12, 7), { top: .23 }), 'cloth', { at: [-.55, .44, .33], tint: [1.7, 1.5, 1.3] }); return s.shade({ reach: .6, dark: .3 }); });
parts.luggage_b = levels(l => { const s = new Shape(); trunk(s, [.44, .09, .3], [0, 0, 0], [0, .2, 0], leather[0], 2); trunk(s, [.44, .3, .06], [.09, .1, -.4], [-.35, .2, 0], leather[0], l); const r = rng(6); for (let i = 0; i < by(l, 6, 3, 1); i++) { const a = r() * TAU, q = .1 + r() * .75, w = r.range(.3, .5), m = split(box(w * 2, .07, w * 1.3), by(l, .22, .5, 9)); s.add(l > 1 ? m : warp(m, (x, y, z) => [x, y + .1 * noise(x * 4, i, z * 4, 5) * (y > .03 ? 1.4 : .6) + .06 * (1 - hypot(x, z)), z + .08 * noise(x * 3, 2, i, 5)], 70), 'cloth', { at: [sin(a) * q, .02 + (q < .4 ? .16 : 0), cos(a) * q + .1], rot: [0, a, 0], tint: [[1.4, 1.35, 1.25], [.6, .72, .85], [1.1, .95, .7]][i % 3] }); } return s.shade({ reach: .5, dark: .3 }); });

await build(parts);
