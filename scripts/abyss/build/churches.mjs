// The Hollow: the workshop of the Swallowed Churches. For a thousand years churches sank through the earth and came to
// rest under it: piers and arches, windows still lit, spires, bells, saints without faces.
//   node scripts/abyss/build/churches.mjs [part ...]
//
// How these are made: walls are laid block by block (ashlar), mouldings and tracery are a profile carried along a line
// (run), piers are an outline carried up through its rings (post), figures are carved. Every maker takes a level of detail
// q (0, 1, 2) and lays coarser work with fewer lines for the far ones, so thin tracery never falls to pieces.
// There is no cross in any of it: finials are thorns, hands and rings, tracery is eyes, moons and flames, roses have seven
// petals, nothing has four, and no bar is laid across an upright.
import fs from 'node:fs';
import path from 'node:path';
import { Shape, box, lathe, tube, extrude, sheet, face, put, warp, split, normals, boxUV, compact, carve, flame, S, TILE, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';
import { MeshoptSimplifier, REPO, sharp } from '../../plain/tools.mjs';

const { PI, sin, cos, abs, hypot, max, min, round, floor, atan2, sqrt } = Math, TAU = PI * 2;

/* ---------------------------------------------------------------- colour */
// Colours are asked for as the eye should see them and divided by the mean colour of the surface they lie on.
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, rgb = (r, g, b) => [lin(r / 255), lin(g / 255), lin(b / 255)];
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }, mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const MEAN = {};
for (const name of ['stone', 'wall', 'slate', 'wax', 'iron', 'planks', 'rock', 'bone', 'earth']) {
  const f = ['abyss', 'plain'].map(d => path.join(REPO, 'public/textures', d, name, 'c-512.webp')).find(p => fs.existsSync(p));
  MEAN[name] = f ? await sharp(f).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer().then(d => { const s = [0, 0, 0]; for (let k = 0; k < d.length; k++) s[k % 3] += lin(d[k] / 255); return s.map(v => v / (d.length / 3)); }) : [.62, .52, .36];
}
const paint = (layer, fn, keep = .15) => { const m = MEAN[layer], g = (m[0] + m[1] + m[2]) / 3, d = m.map(v => lerp(v, g, keep)); return (...a) => { const c = typeof fn === 'function' ? fn(...a) : fn; return [min(2, c[0] / d[0]), min(2, c[1] / d[1]), min(2, c[2] / d[2])]; }; };
const PALE = rgb(200, 193, 176), GREY = rgb(148, 146, 138), DAMP = rgb(66, 78, 76), CLAY = rgb(122, 110, 92), DUST = rgb(178, 167, 144), SOOT = rgb(34, 32, 31), LIME = rgb(216, 212, 200);
const LEAD = [.012, .012, .014], SLATE = rgb(76, 84, 90), SLATE_PALE = rgb(122, 128, 126), IRON = rgb(52, 49, 48), RUST = rgb(98, 66, 46), BRONZE = rgb(96, 82, 56), VERDIGRIS = rgb(92, 134, 118), WOOD = rgb(98, 84, 68), WOOD_DARK = rgb(48, 40, 34), WOOD_WORN = rgb(150, 134, 110), WAX = rgb(224, 206, 164);
// Stone that lay a thousand years under the earth: pale, streaked by seeping water, white lime grown down from the ledges,
// clay on every ledge and round the foot. foot: metres the clay reaches up; soot(x, y, z): 0..1.
const stone = ({ seed = 1, foot = 1, streak = .6, lime = .5, dust = .7, soot = null, layer = 'stone', pale = PALE, dim = 1 } = {}) => paint(layer, (x, y, z, nx, ny, nz) => {
  let c = mix(pale, GREY, .42 + .85 * fbm(x * 1.1, y * 1.1, z * 1.1, seed));
  const side = 1 - abs(ny), a = (x + z * .6) * 3.1;
  c = mix(c, DAMP, streak * side * smooth(.05, .65, noise(a * 1.6, y * .22, z * 1.7, seed + 5)) * .85);
  c = mix(c, LIME, lime * side * smooth(.3, .6, noise(a * 2.6, y * .34, z * 3, seed + 9)));
  c = mix(c, DUST, dust * smooth(.4, .85, ny)); c = mix(c, DAMP, .5 * smooth(-.3, -.8, ny));
  if (foot) { const w = y + foot * .35 * noise(x * 2.1, y * 1.3, z * 2.1, seed + 3); c = mix(c, CLAY, .85 * smooth(foot, foot * .35, w)); c = mix(c, DAMP, .75 * smooth(foot * .4, 0, w)); }
  if (soot) c = mix(c, SOOT, soot(x, y, z, nx, ny, nz)); return mul(c, dim);
});
const iron = (seed = 1, foot = .4) => paint('iron', (x, y, z) => mix(IRON, RUST, .7 * smooth(-.2, .5, fbm(x * 2.3, y * 2.3, z * 2.3, seed)) + .4 * smooth(foot, 0, y)), .1);
const wood = (seed = 1) => paint('planks', (x, y, z, nx, ny) => { let c = mix(WOOD, WOOD_DARK, .4 + .8 * noise(x * 4, y * 4, z * 4, seed)); c = mix(c, WOOD_WORN, .6 * smooth(.5, 1, ny) * smooth(-.3, .5, noise(x * 2.2, y * 3, z * 2.2, seed + 2))); return mix(c, CLAY, .6 * smooth(.16, 0, y)); });
const wax = paint('wax', (x, y, z, nx, ny) => mix(WAX, rgb(178, 138, 84), .3 + .5 * noise(x * 6, y * 3, z * 6, 4) - .3 * ny));

/* ---------------------------------------------------------------- flat work: outlines */
const mesh = () => ({ p: [], n: [], uv: [], i: [], c: [] });
// A flat face with one colour (or one a corner), its texture shifted so that no two neighbours show the same patch.
function tile(m, pts, col, glow = 0, off = 0) { const v0 = m.p.length / 3; face(m, pts); if (off) for (let k = v0 * 2; k < m.uv.length; k += 2) { m.uv[k] += off; m.uv[k + 1] += off * 1.7; } pts.forEach((_, k) => { const c = Array.isArray(col[0]) ? col[k] : col; m.c.push(c[0], c[1], c[2], glow); }); return m; }
// The part of a flat convex outline on the left of the line a -> b.
function clip(p, a, b) { const o = [], nx = a[1] - b[1], ny = b[0] - a[0], at = q => (q[0] - a[0]) * nx + (q[1] - a[1]) * ny; for (let k = 0; k < p.length; k++) { const q = p[k], r = p[(k + 1) % p.length], d = at(q), e = at(r); if (d > -1e-9) o.push(q); if (d > 1e-9 && e < -1e-9 || d < -1e-9 && e > 1e-9) { const t = d / (d - e); o.push([lerp(q[0], r[0], t), lerp(q[1], r[1], t)]); } } return o; }
const area = p => { let s = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, hole) => { let r = p; for (let k = 0; k < hole.length && r.length > 2; k++) r = clip(r, hole[k], hole[(k + 1) % hole.length]); return r.length > 2 && area(r) > 1e-5 ? r : null; };
// A convex outline without a convex hole: convex pieces.
function without(p, hole) { const out = []; let r = p; for (let k = 0; k < hole.length && r.length > 2; k++) { const a = hole[k], b = hole[(k + 1) % hole.length]; if (hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue; const o = clip(r, b, a); if (o.length > 2 && area(o) > 1e-5) out.push(o); r = clip(r, a, b); } return out; }
const shrink = (p, d) => { let r = p; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (a[1] - b[1]) / l * d, ny = (b[0] - a[0]) / l * d; r = clip(r, [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]); if (r.length < 3) return null; } return area(r) > 1e-5 ? r : null; };
// A pointed arch over the width 2a: from (-a, foot) up to its springing, over its point `rise` higher, down to (a, foot).
function arch(a, spring, rise, n = 6, foot = null, x = 0) {
  const r = (a * a + rise * rise) / (2 * a), top = atan2(rise, r - a), out = []; if (foot !== null) out.push([x - a, foot]);
  for (let k = 0; k <= n; k++) { const t = k / n * top; out.push([x + r - a - cos(t) * r, spring + sin(t) * r]); }
  for (let k = n - 1; k >= 0; k--) { const t = k / n * top; out.push([x - r + a + cos(t) * r, spring + sin(t) * r]); }
  if (foot !== null) out.push([x + a, foot]); return out;
}
const outline = l => l.slice().reverse();                   // an arch as a hole: anticlockwise
const ring = (r, n, x = 0, y = 0, from = 0) => Array.from({ length: n }, (_, k) => [x + cos(from + k / n * TAU) * r, y + sin(from + k / n * TAU) * r]);

/* ---------------------------------------------------------------- walls */
// A wall of laid stone in the plane z = 0, t thick, front and back: courses of blocks with real open joints between them
// (each block a hand's breadth of face before a dark backing), up to the broken line top(x). holes: convex outlines.
// jut: how many blocks stand proud of the rest. hurt(x, y): where a block has fallen out of the face.
function ashlar(m, { x0, x1, y0 = 0, top, t = .9, course = .5, len = 1, holes = [], q = 0, seed = 1, sides = 3, joint = .014, jut = .06, z = 0, stub = true }) {
  const R = rng(seed * 991), L = len * [1, 1.9, 3.4][q], live = [], open = ps => holes.reduce((l, h) => l.flatMap(p => without(p, h)), [ps]);
  let highest = 0; for (let x = x0; x <= x1; x += .2) highest = max(highest, top(x));
  for (let j = 0, a = y0, H = 0; a < highest - .02; j++, a += H) {
    H = course * [1, 2, 4][q] * (q ? 1 : .8 + R() * .4); const row = []; let x = x0, first = true;
    while (x < x1 - .01) { let w = L * (.7 + R() * .6); if (first && j & 1) w *= .5; first = false; if (x1 - x - w < L * .35) w = x1 - x; const c = x + w / 2, e = top(c) - a; row.push({ a, b: a + (e < H && q ? max(e, .1) : H), x, w, H, on: e > H * (q ? .2 : .45) && (!j || c > live[j - 1][0].x && live[j - 1].some(u => u.on && u.x <= c && u.x + u.w >= c)), r: [R(), R(), R(), R()] }); x += w; }
    live.push(row);
  }
  // (what lies wholly in an opening is no stone at all; what an opening cuts shows its side only outside it: the reveal closes the rest)
  const void_ = (x, y) => holes.some(h => inside([[x - .02, y - .02], [x + .02, y - .02], [x + .02, y + .02], [x - .02, y + .02]], h)); for (const row of live) for (const b of row) b.in = !open([[b.x, b.a], [b.x + b.w, b.a], [b.x + b.w, b.b], [b.x, b.b]]).length;
  // (behind the joints: one dark strip a course, or a piece behind each block along the broken edge)
  const DARK = [.16, .16, .16]; if (!q) live.forEach((row, j) => { const up = live[j + 1], full = b => b.on && up && up.every(u => u.on || u.x + u.w < b.x + .05 || u.x > b.x + b.w - .05); let from = null; row.forEach((b, i) => { const f = full(b); if (f && from === null) from = b.x; if (from !== null && (!f || i === row.length - 1)) { const to = f ? b.x + b.w : b.x; for (const p of open([[from, b.a], [to, b.a], [to, b.b], [from, b.b]])) for (const s of sides === 3 ? [1, -1] : [1]) tile(m, (s > 0 ? p : p.slice().reverse()).map(v => [v[0], v[1], z + s * (t / 2 - .035)]), DARK); from = null; } }); });
  live.forEach((row, j) => {
    const up = live[j + 1], covered = b => up && up.every(u => u.on || u.x + u.w < b.x + .05 || u.x > b.x + b.w - .05), under = x => up && up.some(u => u.on && u.x < x && u.x + u.w > x);
    row.forEach((b, i) => {
      if (!b.on || b.in) return;
      const free = !covered(b), my = (b.a + b.b) / 2, left = (i ? !row[i - 1].on && !row[i - 1].in : stub) && !void_(b.x, my), right = (i < row.length - 1 ? !row[i + 1].on && !row[i + 1].in : stub) && !void_(b.x + b.w, my), k = q ? .74 + b.r[0] * .34 : .84 + b.r[0] * .3, warm = (b.r[1] - .5) * .08, col = [k * (1 + warm), k, k * (1 - warm)], x2 = b.x + b.w;
      const la = free && !q && !under(b.x + .03) ? b.b - b.H * .5 * b.r[2] * (left ? 1 : .4) : b.b, lb = free && !q && !under(x2 - .03) ? b.b - b.H * .5 * b.r[3] * (right ? 1 : .4) : b.b;
      for (const s of sides === 3 ? [1, -1] : [1]) {
        const quad = [[b.x, b.a], [x2, b.a], [x2, lb], [b.x, la]], turned = p => s > 0 ? p.map(v => [v[0], v[1], z + t / 2]) : p.slice().reverse().map(v => [v[0], v[1], z - t / 2]);
        if (q) { for (const p of open(quad)) tile(m, turned(p), col, 0, b.r[1] * 3); continue; }
        if (free) for (const p of open(quad)) tile(m, turned(p).map(v => [v[0], v[1], v[2] - s * .035]), DARK);
        const g = joint * (.7 + b.r[1]), f = shrink(quad, g); if (!f) continue; const proud = b.r[2] < jut ? .045 : (b.r[3] - .5) * .016;
        for (const p of open(f)) {
          const w = turned(p).map(v => [v[0], v[1], v[2] + s * proud]); tile(m, w, w.map(v => mul(col, v[1] > (b.a + b.b) / 2 ? 1.05 : .9)), 0, b.r[1] * 3);
          if (proud > .03 && p.length === 4) for (let e = 0; e < 4; e++) { const c = w[e], d = w[(e + 1) % 4]; tile(m, [d, c, [c[0], c[1], c[2] - s * .08], [d[0], d[1], d[2] - s * .08]], mul(col, .8)); }
        }
      }
      const f = z + t / 2 - (q ? 0 : .002), n = -f + 2 * z, d = mul(col, .8);
      const clear = y => { let u = b.x, v = x2; while (u < x2 && void_(u + .03, y(u))) u += .06; while (v > u && void_(v - .03, y(v))) v -= .06; return [u, v]; };
      if (free) { const e = x => lerp(la, lb, (x - b.x) / b.w) - .01, [u, v] = clear(e); if (v - u > .08) tile(m, [[u, e(u), f], [v, e(v), f], [v, e(v), n], [u, e(u), n]], mul(col, 1.05), 0, b.r[1]); }
      for (const [on, x, y, g] of [[left, b.x, la, 1], [right, x2, lb, -1]]) if (on) { const j = q ? 0 : joint, e = (o, a, c, k) => [[x + o * g, a, g > 0 ? n + k : f - k], [x + o * g, a, g > 0 ? f - k : n + k], [x + o * g, c, g > 0 ? f - k : n + k], [x + o * g, c, g > 0 ? n + k : f - k]]; if (j) tile(m, e(.03, b.a, y, 0), DARK); tile(m, e(0, b.a + j, y - j, j), d, 0, b.r[0] * 2); }
      if (j && live[j - 1].some(u => !u.on && u.x + u.w > b.x + .05 && u.x < x2 - .05)) { const [u, v] = clear(() => b.a + .01); if (v - u > .08) tile(m, [[u, b.a, n], [v, b.a, n], [v, b.a, f], [u, b.a, f]], mul(col, .5)); }
    });
  });
  return m;
}
// A broken line along the top of a wall: rows of [x, height], straight between, ragged by the noise.
const ragged = (pts, seed = 1, amp = .5) => x => { let k = 0; while (k < pts.length - 2 && x > pts[k + 1][0]) k++; const a = pts[k], b = pts[k + 1]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1))) + noise(x * 1.7, seed * 3.1, 0, seed) * amp; };

/* ---------------------------------------------------------------- mouldings, bars, piers */
// A profile [[out, z], ...] (anticlockwise with `out` to the right and z up; closed) carried along a flat line of points
// [x, y]; `out` lies to the left of the way the line runs, outward on an arch. skip: sides of the profile nobody sees.
// size(k): the profile's scale along the way (0..1).
function run(line, prof, { closed = false, hard = 50, skip = [], ends = true, size = null, z = 0 } = {}) {
  const m = { p: [], n: [], uv: [], i: [] }, N = line.length, M = prof.length, row = []; let far = 0;
  for (let k = 0; k < N + (closed ? 1 : 0); k++) {
    const p = line[k % N], a = closed ? line[(k + N - 1) % N] : line[max(0, k - 1)], b = closed ? line[(k + 1) % N] : line[min(N - 1, k + 1)];
    const d = (u, v) => { const x = v[0] - u[0], y = v[1] - u[1], l = hypot(x, y) || 1; return [x / l, y / l]; }, t1 = p === a ? d(p, b) : d(a, p), t2 = p === b ? t1 : d(p, b), n1 = [-t1[1], t1[0]], n2 = [-t2[1], t2[0]];
    let n = [n1[0] + n2[0], n1[1] + n2[1]]; const l = hypot(...n) || 1; n = [n[0] / l, n[1] / l]; const w = min(1.8, 1 / max(.3, n[0] * n1[0] + n[1] * n1[1])), s = size ? size(k / (N - 1)) : 1;
    if (k) far += hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]); row.push({ at: prof.map(q => [p[0] + n[0] * q[0] * w * s, p[1] + n[1] * q[0] * w * s, z + q[1] * s]), v: far });
  }
  const around = [0]; for (let j = 0; j < M; j++) { const a = prof[j], b = prof[(j + 1) % M]; around.push(around[j] + hypot(b[0] - a[0], b[1] - a[1])); }
  for (let j = 0; j < M; j++) {
    if (skip.includes(j)) continue; const o = m.p.length / 3, e = (j + 1) % M;
    row.forEach(r => { m.p.push(...r.at[j], ...r.at[e]); m.n.push(0, 0, 1, 0, 0, 1); m.uv.push(around[j], r.v, around[j + 1], r.v); });
    for (let k = 0; k < row.length - 1; k++) { const a = o + k * 2; m.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const out = normals(m, hard);
  if (ends && !closed) for (const [r, s] of [[row[0], 1], [row[row.length - 1], -1]]) { const p = s > 0 ? r.at : r.at.slice().reverse(); if (hypot(p[0][0] - p[1][0], p[0][1] - p[1][1], p[0][2] - p[1][2]) > .004) face(out, p.slice().reverse()); }
  return out;
}
// Profiles: a tracery bar (w wide, d deep, both faces chamfered), a plain square one, and an arch's order: chamfer, roll, hollow.
const bar = (w, d, q = 0) => q > 1 ? [[-w / 2, 0], [0, -d / 2], [w / 2, 0], [0, d / 2]] : [[-w / 2, -d * .2], [-w * .14, -d / 2], [w * .14, -d / 2], [w / 2, -d * .2], [w / 2, d * .2], [w * .14, d / 2], [-w * .14, d / 2], [-w / 2, d * .2]];
const square = (a0, a1, d) => [[a0, -d / 2], [a1, -d / 2], [a1, d / 2], [a0, d / 2]];
// (HIDE: the side of an order that lies in the wall)
const HIDE = [[6], [2], [1]];
const order = (a0, a1, d, q = 0) => { const h = d / 2, w = a1 - a0; return q > 1 ? square(a0, a1, d) : q ? [[a0, -h * .6], [a0 + w * .5, -h], [a1, -h], [a1, h], [a0 + w * .5, h], [a0, h * .6]] : [[a0, -h * .55], [a0 + w * .12, -h * .78], [a0 + w * .34, -h * .84], [a0 + w * .42, -h * .7], [a0 + w * .62, -h * .74], [a0 + w * .7, -h], [a1, -h], [a1, h], [a0 + w * .7, h], [a0 + w * .62, h * .74], [a0 + w * .42, h * .7], [a0 + w * .34, h * .84], [a0 + w * .12, h * .78], [a0, h * .55]]; };
// A plan [[x, z], ...] (anticlockwise seen from above, x right, z toward one) carried up through rings [out, y]: piers,
// bases, capitals. top(x, z): the height it was broken off at (for the last ring); its broken face is closed.
function post(plan, rings, { hard = 55, cap = true, top = null, turn = null } = {}) {
  const m = { p: [], n: [], uv: [], i: [] }, N = plan.length, nor = plan.map((p, k) => { const a = plan[(k + N - 1) % N], b = plan[(k + 1) % N], x = a[1] - b[1], z = b[0] - a[0], l = hypot(x, z) || 1; return [x / l, z / l]; }); const girth = [0]; for (let k = 0; k < N; k++) { const a = plan[k], b = plan[(k + 1) % N]; girth.push(girth[k] + hypot(a[0] - b[0], a[1] - b[1])); }
  const rows = rings.map(([o, y, dx = 0, dz = 0, s = 1], r) => plan.map((p, k) => { let x = (p[0] + nor[k][0] * o) * s, z = (p[1] + nor[k][1] * o) * s; if (turn) { const c = cos(turn(r)), n = sin(turn(r)); [x, z] = [x * c + z * n, z * c - x * n]; } x += dx; z += dz; return [x, top && r === rings.length - 1 ? top(x, z) : y, z]; }));
  rows.forEach((r, j) => { for (let k = 0; k <= N; k++) { const p = r[k % N]; m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(girth[k], p[1]); } if (j) for (let k = 0; k < N; k++) { const a = (j - 1) * (N + 1) + k, b = a + N + 1; m.i.push(a, a + 1, b, a + 1, b + 1, b); } });
  const out = normals(m, hard);
  if (cap) { const r = rows[rows.length - 1], c = [0, 1, 2].map(j => r.reduce((s, p) => s + p[j], 0) / N), dip = top ? .16 : 0, e = { p: [], n: [], uv: [], i: [] }; for (let k = 0; k < N; k++) { const a = r[k], b = r[(k + 1) % N], w = p => [lerp(c[0], p[0], .5), lerp(c[1], p[1], .5) - dip * (k % 3 === 0 ? 1 : .2), lerp(c[2], p[2], .5)]; if (dip && N > 8) face(e, [a, b, c]); else face(e, [a, b, c]); } const o = out.p.length / 3; out.p.push(...e.p); out.n.push(...e.n); out.uv.push(...e.uv); out.i.push(...e.i.map(v => v + o)); }
  return out;
}
// A plan of `n` shafts round a core: the clustered pier. q: how round each is.
const cluster = (n, core, shaft, q = 0, from = 0) => q > 1 ? octagon(core + shaft * .7) : Array.from({ length: n }, (_, k) => { const a = from + k / n * TAU, c = [sin(a) * core, cos(a) * core], half = q ? [-1, 1] : [-1.25, -.42, .42, 1.25]; const s = half.map(t => [c[0] + sin(a + t) * shaft, c[1] + cos(a + t) * shaft]); return s; }).flat();
const octagon = (r, n = 8, from = PI / 8) => Array.from({ length: n }, (_, k) => [sin(from + k / n * TAU) * r, cos(from + k / n * TAU) * r]);
// The rings of a base from y up and of a capital that ends at y: water-holding mouldings, simpler from afar.
const BASE = (y, s = 1, q = 0) => q > 1 ? [[.16 * s, y], [.12 * s, y + .4 * s], [0, y + .5 * s]] : [[.2 * s, y], [.2 * s, y + .22 * s], [.13 * s, y + .27 * s], [.14 * s, y + .36 * s], [.05 * s, y + .42 * s], [.07 * s, y + .5 * s], [0, y + .56 * s]];
const CAPITAL = (y, s = 1, q = 0) => q > 1 ? [[0, y - .55 * s], [.18 * s, y - .12 * s], [.18 * s, y]] : [[0, y - .62 * s], [.05 * s, y - .6 * s], [.05 * s, y - .54 * s], [0, y - .5 * s], [.04 * s, y - .32 * s], [.15 * s, y - .17 * s], [.2 * s, y - .16 * s], [.2 * s, y - .02 * s], [.16 * s, y]];

/* ---------------------------------------------------------------- small carved things */
// A thorn: three sides, bent. From `at`, along `dir`, turning toward `to`.
function thorn(at, dir, to, len, wide, q = 0) { const P = t => [0, 1, 2].map(k => at[k] + dir[k] * len * t + to[k] * len * t * t * .7); return tube(q ? [[...at, wide], [...P(1), .001]] : [[...at, wide], [...P(.5), wide * .62], [...P(1), .001]], 3, { cap: false }); }
// Leaves of a capital that curl like thorns: n round a radius.
function crown(s, n, r, y, len, wide, tint, q = 0, x = 0, z = 0, from = 0) { for (let k = 0; k < n; k++) { const a = from + k / n * TAU; s.add(thorn([x + sin(a) * r, y, z + cos(a) * r], [sin(a) * .35, .94, cos(a) * .35], [sin(a) * .8, -.35, cos(a) * .8], len, wide, q), 'stone', { tint }); } }
// Rough lumps of broken stone.
const lump = (w, h, d, seed, k = .3, bevel = w > .45 ? .12 : 0) => { const R = rng(seed * 57), m = box(w, h, d, min(w, h, d) * bevel), c = [0, 1, 2, 3, 4, 5, 6, 7].map(() => [0, 1, 2].map(() => 1 - R() * k)); return boxUV(warp(m, (x, y, z) => { const e = c[(x > 0 ? 1 : 0) + (y > h / 2 ? 2 : 0) + (z > 0 ? 4 : 0)]; return [x * e[0], (y - h / 2) * e[1] + h / 2, z * e[2]]; }, 20)); };
const at = (x, y, z, rot = [0, 0, 0], scale = 1) => ({ at: [x, y, z], rot, scale });

// Fewer triangles for a carved and painted shape: form, normals and paint compete for them together.
function lighter(s, count, { error = .06, n = .3, c = .25, loose = count < 900 } = {}) {
  const p = [], q = [], idx = [], range = []; for (const [layer, g] of s.groups) { const b = p.length / 3, m = g.p.length / 3; for (const v of g.p) p.push(round(v * 2e4) / 2e4 + 0); for (let v = 0; v < m; v++) q.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2], g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2]); for (const v of g.i) idx.push(v + b); range.push([layer, g, b, b + m]); }
  const [r] = s.triangles <= count ? [idx] : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(q), 6, [n, n, n, c, c, c], null, count * 3, error, loose ? ['Prune', 'Permissive'] : ['Prune']), o = new Shape();
  for (const [layer, g, a, b] of range) { const i = []; for (let k = 0; k < r.length; k += 3) if (r[k] >= a && r[k] < b) i.push(r[k] - a, r[k + 1] - a, r[k + 2] - a); if (i.length) { const m = boxUV(compact({ ...g, i })); m.uv = m.uv.map(v => v / (TILE[layer] || 1)); o.groups.set(layer, m); } }
  return o;
}
const carved = (s, counts) => counts.map((c, k) => lighter(s, c, k === 2 ? { error: .4, c: .06, n: .12 } : k ? { error: .15 } : {}));
// The three levels of a maker that lays its own.
const levels = (make, o = {}) => [0, 1, 2].map(q => make(q).shade({ rays: q ? 24 : 40, reach: 2.6, dark: .3, ...o }));

const parts = {};

/* ---------------------------------------------------------------- windows */
// Lines of tracery. bow: an arc from p to q swelling to the left of the way; loop: a closed ring of arcs.
const bow = (p, q, swell, n = 6) => { const l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, h = 4 * swell * t * (1 - t); return [lerp(p[0], q[0], t) + nx * h, lerp(p[1], q[1], t) + ny * h]; }); };
const loop = (...arcs) => arcs.flatMap(a => a.slice(0, -1));
const eye = (x, y, w, h, n = 6) => loop(bow([x - w / 2, y], [x + w / 2, y], h / 2, n), bow([x + w / 2, y], [x - w / 2, y], h / 2, n));
const moon = (x, y, r, turn, n = 7) => { const f = (u, v) => [x + cos(turn) * u - sin(turn) * v, y + sin(turn) * u + cos(turn) * v], e = .75, back = Array.from({ length: n + 1 }, (_, k) => { const a = e + (TAU - 2 * e) * k / n; return [cos(a) * r, sin(a) * r]; }); return [...back, ...bow(back[n], back[0], r * 1.02, max(3, n - 2)).slice(1, -1)].map(p => f(...p)).reverse(); };
// A flame lying in the ring of a rose or a window's head: a drop bent to one side, from its round belly at p to its point at q.
const tongue = (p, q, wide, bent, n = 5) => loop(bow(p, q, wide + bent, n), bow(q, p, wide - bent, n));

// Glass is amber: lit from behind by candles set low, so it is brightest at its foot. What it shows, always, is a robed
// one with a ring round a hollow hood. Colours as they shine.
const GLASS = { amber: [.5, .265, .066], honey: [.58, .37, .13], deep: [.3, .148, .034], pale: [.68, .51, .27], smoke: [.075, .05, .026], bottle: [.07, .105, .075], hollow: [.004, .004, .005] };
const shine = (heat, k = 1) => (x, y, c) => clamp(heat(x, y) * k * (c === GLASS.smoke || c === GLASS.bottle ? .8 : 1) * .78);
function pane(m, p, z, side, col, glow, x = 0) { const q = side > 0 ? p : p.slice().reverse(), c = col; face(m, q.map(v => [v[0] + x, v[1], z * side])); q.forEach(v => { const d = MEAN.wax; m.c.push(min(2, c[0] / d[0]), min(2, c[1] / d[1]), min(2, c[2] / d[2]), glow(v[0] + x, v[1], col)); }); }
// Glass filling a convex outline. saints: [{ x, y0, y1, a }] the robed ones (a: half the width of their light). back: also
// from behind. dead: how many panes are dark.
function glass(s, out, { saints = [], back = true, heat = () => .5, q = 0, seed = 1, dead = .1, w = .2, h = .34 } = {}) {
  const R = rng(seed * 311), m = mesh(), glow = shine(heat), xs = out.map(p => p[0]), ys = out.map(p => p[1]), x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys), sides = back ? [1, -1] : [1];
  for (const e of sides) pane(m, out, .001, e, LEAD, () => 0);
  for (const e of sides) for (let W = w * [1, 2, 4][q] * (e < 0 && !q ? 1.6 : 1), H = h * [1, 1.8, 3.4][q] * (e < 0 && !q ? 1.5 : 1), j = 0; y0 + j * H < y1; j++) for (let i = -1; x0 + (i + (j & 1) * .5) * W < x1; i++) {
    const x = x0 + (i + (j & 1) * .5) * W, y = y0 + j * H, r = R(), t = R(), c = r < dead * [1, .4, 0][q] ? GLASS.hollow : t < .46 ? GLASS.amber : t < .7 ? GLASS.honey : t < .93 || q ? GLASS.deep : GLASS.bottle, p = [[x, y], [x + W, y], [x + W, y + H], [x, y + H]].map(v => [v[0] + (q ? 0 : noise(v[0] * 5, v[1] * 5, 1, seed) * .03), v[1] + (q ? 0 : noise(v[0] * 5, v[1] * 5, 7, seed) * .05)]), g = shrink(p, q ? 0 : .012), f = g && inside(g, out); if (!f) continue;
    pane(m, f, .006, e, mul(c, .75 + R() * .5), glow);
  }
  for (const f of saints) {
    const H2 = f.y1 - f.y0, A = f.a, P = (u, v) => [f.x + u * A, f.y0 + v * H2], cut = l => inside(l, out), lay = (l, z, col, g = .012) => { const k = shrink(l, q ? 0 : g), c = k && cut(k); if (c) for (const e of sides) pane(m, c, z, e, col, glow); }, dark = (l, z) => { const c = cut(l); if (c) for (const e of sides) pane(m, c, z, e, LEAD, () => 0); };
    const hy = f.y0 + H2 * .72, hr = A * .86;
    if (q < 2) { dark(ring(hr, 11, f.x, hy, .3), .01); const n = q ? 6 : 11; for (let k = 0; k < n; k++) { const a = .3 + k / n * TAU, b = .3 + (k + 1) / n * TAU; lay([[f.x + cos(a) * hr, hy + sin(a) * hr], [f.x + cos(b) * hr, hy + sin(b) * hr], [f.x + cos(b) * hr * .7, hy + sin(b) * hr * .7], [f.x + cos(a) * hr * .7, hy + sin(a) * hr * .7]], .014, k % 3 ? GLASS.pale : GLASS.honey, .008); } }
    const body = [P(-.8, .03), P(-.3, .02), P(.3, .035), P(.8, .03), P(.66, .56), P(.36, .66), P(-.36, .66), P(-.66, .56)]; dark(body, .018);
    const robes = [[P(-.8, .03), P(-.42, .025), P(-.3, .4), P(-.66, .56)], [P(-.42, .025), P(.05, .03), P(-.02, .36), P(-.3, .4)], [P(.05, .03), P(.45, .03), P(.3, .42), P(-.02, .36)], [P(.45, .03), P(.8, .03), P(.66, .56), P(.3, .42)], [P(-.66, .56), P(-.3, .4), P(-.06, .5), P(-.36, .66)], [P(.3, .42), P(.66, .56), P(.36, .66), P(.06, .5)], [P(-.3, .4), P(-.02, .36), P(.3, .42), P(.06, .5), P(-.06, .5)]], tone = [GLASS.smoke, GLASS.deep, GLASS.smoke, GLASS.deep, GLASS.bottle, GLASS.smoke, GLASS.honey];
    if (q < 2) robes.forEach((r, k) => lay(r, .022, tone[k])); else lay([body[0], ...body.slice(3)], .022, mul(GLASS.deep, .3));
    const hood = [P(-.42, .63), P(0, .58), P(.42, .63), P(.4, .74), P(.02, .845), P(-.4, .74)]; dark(hood, .026); if (q < 2) { lay([P(-.42, .63), P(0, .58), P(0, .66), P(-.26, .73), P(.02, .845), P(-.4, .74)].slice(0, 4).concat([P(-.4, .74)]), .03, GLASS.deep); lay([P(0, .58), P(.42, .63), P(.4, .74), P(.26, .73), P(0, .66)], .03, GLASS.smoke); lay([P(-.4, .74), P(-.26, .73), P(.26, .73), P(.4, .74), P(.02, .845)], .03, GLASS.deep); }
    const face_ = [P(0, .615), P(.2, .67), P(.17, .755), P(0, .79), P(-.17, .755), P(-.2, .67)]; for (const e of sides) { const c = cut(face_); if (c) pane(m, c, .034, e, GLASS.hollow, () => 0); }
  }
  s.add(m, 'wax'); return s;
}

/* ---------------------------------------------------------------- the wall with a lancet window */
// A window of three lights under one arch, its head an eye with a ring for a pupil between two moons. Returns nothing: adds
// the bars to `s`. a, sill, spring, rise: the opening; broken: which bars are gone.
function tracery(s, { a, sill, spring, rise, q, tint, d = .2, lights = 3, x = 0, gone = [], w = .1 }) {
  const n = [5, 3, 2][q], P = bar(w, d, q), P2 = bar(w * .72, d * .8, q ? 2 : 0), add = (l, o = {}, p = P) => s.add(run(l.map(v => [v[0] + x, v[1]]), p, o), 'stone', { tint }), L = a * 2 / lights;
  for (let k = 1; k < lights; k++) { const u = -a + k * L; if (gone.includes('m' + k)) { add([[u, sill], [u + .01, sill + .9]]); } else add([[u, sill], [u, spring - .1]], { ends: false }); }
  for (let k = 0; k < lights; k++) if (!gone.includes('l' + k)) add(arch(L / 2, spring - .12, L * .78, n, null, -a + (k + .5) * L), { ends: false });
  const y = spring + rise * .46, ew = a * 1.16, eh = rise * .34;
  if (q < 2) {
    if (!gone.includes('eye')) add(eye(0, y, ew, eh, q ? 3 : 6), { closed: true });
    if (!gone.includes('pupil')) add(ring(eh * .32, q ? 6 : 10, 0, y).reverse(), { closed: true }, P2);
    if (!gone.includes('top') && !q) add(moon(0, spring + rise * .75, rise * .1, PI / 2, 5), { closed: true }, P2);
  } else if (!gone.includes('eye')) add([[-ew / 2, y], [0, y + eh * .4], [ew / 2, y]], { ends: false });
}
const FOOT = (o = {}) => stone({ foot: 1.2, ...o });

function window_lit(q) {
  const s = new Shape(), t = FOOT({ seed: 3, foot: .7, soot: (x, y, z) => .55 * smooth(1.6, .5, y) * smooth(.3, .1, abs(z)) }), a = .9, sill = .62, spring = 2.75, rise = 1.62, n = [9, 5, 3][q];
  glass(s, outline(arch(a, spring, rise, [7, 4, 2][q], sill)), { saints: [-1, 1].map(e => ({ x: e * .45, y0: sill, y1: spring + .62, a: .4 })), q, seed: 5, heat: (x, y) => .2 + .55 * smooth(3.9, .7, y) + .12 * noise(x * 2, y, 3), dead: .07 });
  tracery(s, { a, sill, spring, rise, q, tint: t, lights: 2, d: .26, w: .11 });
  // the arch it stood in: two orders, and what still clings of the wall
  s.add(run(arch(a, spring, rise, n, sill - .1), order(-.03, .17, .4, q), { skip: HIDE[q] }), 'stone', { tint: t });
  if (q < 2) s.add(run(arch(a + .17, spring, rise + .13, n), [[0, -.23], [.09, -.23], [.12, -.16], [.12, .16], [.09, .23], [0, .23]], { ends: true }), 'stone', { tint: t });
  s.add(box(2.18, .16, .5, q ? 0 : .03), 'stone', { ...at(0, sill - .16, 0), tint: t }); const R = rng(5), m = mesh();
  ashlar(m, { x0: -1.12, x1: 1.12, y0: 0, top: () => .48, t: .42, course: .235, len: .5, q: min(q, 1), seed: 8 });
  for (const e of [-1, 1]) for (let j = 0, y = sill + .02; y < 3.1 && q < 2; j++) { const h = .3 + R() * .16, w = j & 1 ? .15 : .1 + R() * .02, c = .85 + R() * .3; if (R() > .16) s.add(box(w, h - .02, .3 + R() * .08, q ? 0 : .015), 'stone', { ...at(e * (a + .165 + w / 2 - .03), y, 0), tint: (...v) => mul(t(...v), c) }); y += h; }
  s.add(m, 'stone', { tint: t });
  // crockets like thorns up the arch, and at its point a ring
  const hood = arch(a + .28, spring, rise + .2, 6); if (q < 2) for (const k of [1, 2, 3, 4, 5, 7, 8, 9, 11]) { const p = hood[k], c = [p[0] * .7, p[1] - spring + .7], l = hypot(...c); s.add(thorn([p[0], p[1] - .02, 0], [c[0] / l, c[1] / l, 0], [0, .6, 0], .14, .05, q), 'stone', { tint: t }); }
  s.add(run(ring(.14, [9, 6, 6][q], 0, spring + rise + .39).reverse(), bar(.08, .13, q ? 2 : 0), { closed: true }), 'stone', { tint: t });
  return s;
}
parts.window_lit = () => levels(window_lit);

// A stretch of church wall round a great window, broken off along its top. The window: lit (a) or empty, one looks through (b).
function wall_lancet(q, lit) {
  const s = new Shape(), a = 1.35, sill = 1.7, spring = 4.5, rise = 2.3, X = lit ? 2.7 : 2.6, n = [9, 5, 3][q], seed = lit ? 11 : 23;
  const t = FOOT({ seed, foot: 1.5, soot: lit ? (x, y, z) => .6 * smooth(.5, 0, abs(abs(x) - 1.4)) * smooth(7.6, 5, y) * smooth(3, 6.6, y) * smooth(-.1, .3, noise(x * 3, y, 2)) : null });
  const top = lit ? ragged([[-2.7, 7.1], [-1.4, 8.1], [.4, 7.9], [1.5, 7.5], [2.7, 5.9]], 4, .5) : ragged([[-2.6, 6.8], [-1.6, 7.2], [-.7, 6.5], [-.1, 1], [1.4, 1], [1.5, 3.6], [2.2, 3.4], [2.6, 2.6]], 9, .5);
  const hole = outline(arch(a + .16, spring, rise + .13, [7, 5, 3][q], sill - .1)), m = mesh(), e = a + .1;
  // (from afar the broken one is laid in three pieces, so that its big blocks still find the jambs)
  for (const [x0, x1] of lit || !q ? [[-X, X]] : [[-X, -e], [-e, e], [e, X]]) ashlar(m, { x0, x1, top: x => max(top(x), abs(x) > e ? 0 : sill - .06), t: .8, holes: [hole], q, seed, course: .46, len: .95 }); s.add(m, 'stone', { tint: t });
  if (q < 2) { const p = mesh(), Z = -.44, on = (x, y) => noise(x * .8, y * .8, 3, seed) + .25 * noise(x * 3, y * 3, 1, seed) > (lit ? -.05 : .1) && y < top(x) - .5, H = q ? .7 : .42; for (let y = .55; y < 7; y += H) for (let x = -X; x < X - .1; x += H) { const c = [[x, y], [x + H, y], [x + H, y + H], [x, y + H]].map(v => [clamp(v[0] + noise(v[0] * 3, v[1] * 3, 5, seed) * .16, -X, X), v[1] + noise(v[0] * 3, v[1] * 3, 9, seed) * .16]).filter(v => on(...v)); if (c.length > 2 && area(c) > .01) for (const f of without(c, hole)) tile(p, f.slice().reverse().map(v => [v[0], v[1], Z]), [1, 1, 1]); } s.add(p, 'wall', { tint: stone({ seed: seed + 3, foot: 1.6, streak: .8, lime: .3, layer: 'wall', pale: rgb(206, 196, 172) }) }); }
  // the reveal, moulded; where the arch is gone its jamb stands alone
  const line = arch(a, spring, rise, n, sill - .1), L = lit ? line : line.slice(0, [8, 5, 3][q]); s.add(run(L, order(0, .22, .92, q), { ends: !lit, skip: HIDE[q] }), 'stone', { tint: t }); if (!lit) s.add(run([line[line.length - 1], [a, 3.4]].reverse(), order(0, .22, .92, q), { ends: true }), 'stone', { tint: t });
  s.add(box(a * 2 + .5, .2, 1.1, q ? 0 : .04), 'stone', { ...at(0, sill - .22, 0), tint: t });
  if (lit) {
    glass(s, outline(arch(a, spring, rise, [7, 4, 2][q], sill)), { saints: [-1, 0, 1].map(e => ({ x: e * .9, y0: sill + (e ? 0 : .12), y1: spring + (e ? .45 : .62), a: .4 })), q, seed: 9, heat: (x, y) => .16 + .5 * smooth(6.3, 1.8, y) + .14 * noise(x * 1.6, y, 3), dead: .09, w: .24, h: .4 });
    tracery(s, { a, sill, spring, rise, q, tint: t, d: .3, w: .12 });
  } else { tracery(s, { a, sill, spring, rise, q, tint: t, d: .26, w: .12, gone: ['m2', 'l1', 'l2', 'eye', 'pupil', 'top'] }); }
  // the hood over it, resting on two small hooded heads; a plinth
  const hood = arch(a + .3, spring, rise + .24, n); s.add(run(lit ? hood : hood.slice(0, [7, 4, 3][q]), [[0, .3], [.1, .3], [.13, .4], [.13, .52], [.05, .5], [0, .42]], { hard: 60 }), 'stone', { tint: t });
  for (const e of lit ? [-1, 1] : [-1]) s.add(lump(.24, .34, .3, 3 + e, .25), 'stone', { ...at(e * (a + .36), spring - .32, .42), tint: t });
  s.add(box(X * 2 + .02, .5, 1.02, q ? 0 : .07), 'stone', { tint: t }); return s;
}
parts.wall_lancet_a = () => levels(q => wall_lancet(q, true));
parts.wall_lancet_b = () => levels(q => wall_lancet(q, false));

/* ---------------------------------------------------------------- the nave */
// A pier of clustered shafts from the ground to `h`, drum on drum, each set a little off the one below, its capital at `cap`
// (metres up; 0: none). top(x, z): where it broke.
function pier(s, { r = .46, shaft = .21, n = 6, h, cap = 0, q, tint, seed = 1, x = 0, z = 0, top = null, base = true, sway = .02, from = 0 }) {
  const plan = cluster(n, r, shaft, q, from), R = rng(seed * 71), rings = base ? BASE(0, r * 1.7, q) : [[0, 0]], cuts = [], y0 = rings[rings.length - 1][1], y1 = cap ? cap - .62 * r * 1.7 : h, d = [1.5, 9, 9][q], k = max(1, round((y1 - y0) / d)); let ox = 0, oz = 0;
  s.add(box(r * 3.4, .16, r * 3.4, q ? 0 : .04), 'stone', { ...at(x, -.02, z), tint });
  for (let j = 1; j <= k; j++) { const y = lerp(y0, y1, j / k); if (j < k) { if (!q) rings.push([0, y - .045, ox, oz]); rings.push([q ? 0 : -.03, y - .012, ox, oz]); ox = (R() - .5) * sway * 2; oz = (R() - .5) * sway * 2; if (!q) rings.push([-.03, y + .012, ox, oz], [0, y + .045, ox, oz]); cuts.push(y); } }
  const shades = Array.from({ length: k + 1 }, () => .86 + R() * .26), hue = (...v) => mul(tint(...v), shades[clamp(floor((v[1] - y0) / (y1 - y0) * k), 0, k)] * lerp(.42, 1.04, smooth(r * 1.07, r + shaft * .85, hypot(v[0] - x, v[2] - z))) * (cuts.some(c => abs(v[1] - c) < .02) ? .3 : 1));
  if (cap) { s.add(post(plan, [...rings, ...CAPITAL(cap, r * 1.7, q)], { cap: true }), 'stone', { at: [x, 0, z], tint: hue }); if (q < 2) crown(s, q ? 6 : 12, r + shaft * .8, cap - r * .95, r * .62, .06, tint, q, x, z); }
  else s.add(post(plan, [...rings, [0, h]], { top }), 'stone', { at: [x, 0, z], tint: hue });
}
const broke = (h, dx, dz, seed, amp = .3) => (x, z) => h + x * dx + z * dz + noise(x * 3.1, z * 3.1, seed, seed) * amp;

function pier_broken(q) { const s = new Shape(), t = FOOT({ seed: 31, foot: 1.6 }); pier(s, { r: .47, shaft: .22, h: 5.4, q, tint: t, seed: 3, top: broke(5.2, .7, .45, 7, .45), sway: .035 }); if (q < 2) for (const [x, z, k] of [[1, .3, 1], [-.75, .85, 2]]) s.add(lump(.5, .36, .42, k), 'stone', { ...at(x * .82, -.05, z * .8, [.1, k * 2, .15]), tint: t }); return s; }
parts.pier_broken = () => levels(pier_broken);

// One bay of a nave: its pier at x = -3, the arch to the next pier at +3 (where it rests on a corbel the next pier hides),
// above it a gallery of two small openings with a ring between, and the wall broken off over that.
const BAY = { spring: 4.7, rise: 3.5, a: 2.5, wall: .86 };
function nave_bay(q, whole) {
  const s = new Shape(), { spring, rise, a } = BAY, seed = whole ? 41 : 47, t = FOOT({ seed, foot: 1.7 }), n = [10, 6, 3][q], m = mesh();
  pier(s, { r: .48, shaft: .22, h: 0, cap: spring, q, tint: t, seed, x: -3 });
  const curve = arch(a, spring, rise, n), most = whole ? curve.length : [15, 9, 5][q], line = curve.slice(0, most), end = line[line.length - 1];
  s.add(run(line, order(0, .3, .66, q), { ends: true, skip: HIDE[q] }), 'stone', { tint: t }); s.add(run(line.map(p => [p[0], p[1]]), order(.26, .56, .96, q), { ends: true }), 'stone', { tint: t });
  const hole = outline(arch(a + .5, spring - .02, rise + .42, [8, 5, 3][q], spring - .02));
  const top = whole ? ragged([[-3.7, 11.6], [-2, 12.1], [-.4, 11.2], [1.4, 11.7], [2.4, 10.8], [3, 10.9]], 3, .5) : ragged([[-3.7, 10.3], [-2.6, 9.7], [-1.5, 8.6], [-.2, 8.9], [end[0] + .3, 8.5], [end[0] + .31, 0], [3, 0]], 6, .35);
  const small = [-1, 1].map(e => outline(arch(.52, 10, .62, [4, 3, 2][q], 9.25, e * .95 - .1))), holes = whole ? [hole, ...small] : [hole];
  ashlar(m, { x0: -3.72, x1: 3, y0: spring + .02, top, t: BAY.wall, holes, q, seed, course: .47, len: 1 }); s.add(m, 'stone', { tint: t });
  if (whole) { for (const e of [-1, 1]) s.add(run(arch(.44, 10, .54, [4, 3, 2][q], 9.25, e * .95 - .1), order(0, .14, .8, max(1, q)), { skip: HIDE[max(1, q)] }), 'stone', { tint: t }); s.add(run([[-3.6, 8.98], [3, 8.98]], [[-.1, -.56], [.08, -.5], [.08, .5], [-.1, .56]], {}), 'stone', { tint: t });
    s.add(post(cluster(5, .3, .13, q), [[-.42, spring - 1.1], [-.2, spring - .7], ...CAPITAL(spring, .8, q)]), 'stone', { at: [2.86, 0, 0], tint: t }); }
  // the shafts that carried the vault, up both faces of the wall from the pier's capital
  for (const e of [-1, 1]) for (const k of q > 1 ? [0] : [-1, 0, 1]) { const r = k ? .09 : .14, h = whole ? 9.6 : 7.4 + e * .7; s.add(tube([[-3 + k * .23, spring, e * (.46 + (k ? 0 : .06)), r], [-3 + k * .23, h + k * .2, e * (.46 + (k ? 0 : .06)), r]], [7, 5, 4][q], { cap: !whole }), 'stone', { tint: t }); }
  if (whole) for (const e of [-1, 1]) s.add(post([[-.42, -.2], [-.42, .1], [-.2, .28], [.2, .28], [.42, .1], [.42, -.2]], [[-.05, 9.3], [-.05, 9.5], [.1, 9.85], [.1, 10]], {}), 'stone', { at: [-3, 0, e * .5], tint: t });
  return s;
}
parts.nave_bay_a = () => levels(q => nave_bay(q, true));
parts.nave_bay_b = () => levels(q => nave_bay(q, false));

// The rib that crossed a nave from wall to wall, standing alone on its two shafts: what is left of a vault. x: the span.
function nave_rib(q) {
  const s = new Shape(), t = FOOT({ seed: 53, foot: 1.5, lime: .8 }), a = 4.15, spring = 8.6, rise = 5, n = [12, 7, 4][q];
  for (const e of [-1, 1]) pier(s, { r: .2, shaft: .13, n: 5, h: 0, cap: spring, q, tint: t, seed: 9 + e, x: e * 4.42, from: e * .3, sway: .01 });
  const line = arch(a, spring, rise, n); s.add(run(line, order(0, .46, .62, q), { hard: 45, ends: false }), 'stone', { tint: t });
  // what still clings to it of the vault's web, and the diagonals that sprang from the same shafts, broken off
  if (q < 2) { const back = arch(a + .46, spring, rise + .4, 14), R = rng(17); for (const [i0, i1] of [[1, 6], [11, 14], [18, 26]]) for (let k = i0; k < i1; k += q + 1) { const p = back[k], d = back[k + q + 1], l = hypot(d[0] - p[0], d[1] - p[1]); s.add(box(l * .97, .16 + R() * .14, .5 + R() * .7, q ? 0 : .02), 'stone', { ...at((p[0] + d[0]) / 2, (p[1] + d[1]) / 2 - .05, (R() - .5) * .5, [0, 0, atan2(d[1] - p[1], d[0] - p[0])]), tint: (...v) => mul(t(...v), .8 + (k % 3) * .12) }); } }
  for (const [e, f, k] of [[-1, 1, 5], [-1, -1, 3], [1, 1, 3], [1, -1, 6]]) { const d = arch(5.4, 0, 5.2, n).slice(0, [k, max(3, k - 1), 3][q] + (q ? 0 : 1)).map(p => [p[0] + 5.4, p[1]]); s.add(run(d, order(-.12, .2, .34, max(1, q)), { hard: 45 }), 'stone', { ...at(e * 4.3, spring, f * .12, [0, e < 0 ? -f * .62 : PI + f * .62, 0]), tint: t }); }
  s.add(post(octagon(.34), [[-.2, -.25], [0, -.12], [.06, .1], [-.08, .4], [-.3, .44]], {}), 'stone', { at: [0, spring + rise + .06, 0], tint: t }); return s;
}
parts.nave_rib = () => levels(nave_rib);

/* ---------------------------------------------------------------- carved figures */
const { asin } = Math, once = fn => { const kept = new Map(); return (...a) => { const k = a.join(); if (!kept.has(k)) kept.set(k, fn(...a)); return kept.get(k); }; };
const chain = (k, ...pts) => S.blend(k, ...pts.slice(1).map((p, i) => S.limb(pts[i].slice(0, 3), p.slice(0, 3), pts[i][3], p[3])));
// A hand reaching up, a metre from wrist to fingertip, its palm toward +z. grip: how far the fingers are bent (0..1).
const hand = once((count, grip = .25, seed = 1, close = 1) => {
  const finger = (x, y, len, r, lean, g) => { lean *= close; const a = grip * 1.5 * g + .1, b = a * 2.1, c = a * 3, d = (t, l) => [sin(lean) * l * cos(t), cos(t) * l, sin(t) * l], p0 = [x, y, .02], q = [p0]; for (const [t, l] of [[a, len * .44], [b, len * .32], [c, len * .26]]) { const o = d(t, l), e = q[q.length - 1]; q.push([e[0] + o[0], e[1] + o[1], e[2] + o[2]]); } return chain(.012, ...q.map((e, k) => [...e, r * [1, .94, .84, .62][k]])); };
  const f = S.blend(.045, S.move(S.box([.155, .19, .055], [0, 0, 0], .05), [0, .33, 0]), S.limb([0, -.05, 0], [0, .2, 0], .105, .1), finger(-.125, .5, .38, .038, -.16, .9), finger(-.045, .53, .44, .042, -.04, 1), finger(.04, .53, .42, .041, .06, 1.1), finger(.12, .49, .33, .035, .2, 1.25),
    chain(.02, [-.13, .24, .02, .055], [-.13 - .12 * close, .36, .08 + grip * .1, .048], [-.13 - .16 * close, .5, .13 + grip * .22, .04], [-.13 - .15 * close, .6, .16 + grip * .32, .028]));
  return carve(S.rough(f, .012, .09, seed), [-.42, -.16, -.2], [.42, 1.1, .75], .021, count, { error: .05 });
});
// A robed figure 2.3 m tall standing on y = 0, bowed, its hood hollow. Folds run down the robe and pool at its foot.
const ease = list => y => { if (y <= list[0][0]) return list[0].slice(1); for (let i = 1; i < list.length; i++) if (y < list[i][0]) { const a = list[i - 1], b = list[i], t = smooth(a[0], b[0], y); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); } return list[list.length - 1].slice(1); };
function robed(seed = 1, arms = 'joined') {
  const body = ease([[0, .43, .4, 0], [.12, .38, .34, 0], [.6, .31, .27, .01], [1.15, .28, .24, .02], [1.5, .3, .235, .01], [1.8, .31, .21, 0], [1.95, .22, .17, 0], [2.1, .1, .1, 0]]);
  const fold = (x, y, z) => { const a = atan2(x, z), w = a * 8 + 1.1 * noise(x * 2, y * .9, z * 2, seed) * 3 + sin(y * 1.7 + seed) * .6; return (1 - abs(sin(w * .5))) ** 1.4; };
  const robe = (x, y, z) => { const [rx, rz, cz] = body(clamp(y, 0, 2.1)), d = (hypot(x / rx, (z - cz) / rz) - 1) * min(rx, rz); return max(d + .062 * smooth(1.6, .1, y) * fold(x, y, z) * smooth(.12, 0, abs(d)) - .02 * smooth(1.6, .1, y), -y, y - 2.1); };
  const cape = (x, y, z) => { const t = clamp((y - 1.56) / .5), rx = lerp(.375, .13, t ** 1.25), rz = lerp(.3, .13, t ** 1.2), d = (hypot(x / rx, z / rz) - 1) * min(rx, rz), hem = 1.6 + .05 * cos(atan2(x, z) * 2) + .025 * noise(x * 7, 1, z * 7, seed); return max(abs(d + .02 * fold(x * 1.3, y, z * 1.3)) - .035, hem - y, y - 2.08); };
  const outer = S.blend(.09, S.ellipsoid([.185, .24, .215], [0, 2.06, .05]), S.limb([0, 2.17, -.02], [0, 2.23, -.13], .13, .035), S.ellipsoid([.2, .1, .19], [0, 1.88, .01])), hollow = S.blend(.05, S.ellipsoid([.118, .175, .2], [0, 2.045, .235]), S.ellipsoid([.1, .13, .1], [0, 1.99, .13]));
  const lip = (x, y, z) => S.carve(.03, outer, hollow)(x, y, z) + .008 * sin((x * x * 40 + y * 9) * 2);
  const sleeves = [-1, 1].map(e => arms === 'joined' ? S.blend(.06, chain(.05, [e * .28, 1.74, .0, .095], [e * .36, 1.36, .1, .105], [e * .12, 1.42, .3, .095]), S.limb([e * .2, 1.36, .24], [e * .2, 1.02, .27], .085, .03)) : S.blend(.06, chain(.05, [e * .28, 1.74, .0, .095], [e * .39, 1.3, .08, .105], [e * .2, 1.2, .3, .09]), S.limb([e * .27, 1.18, .22], [e * .29, .84, .22], .085, .03)));
  return S.union(S.blend(.05, S.union(robe, cape), ...sleeves), lip);
}
const small = once((count, seed) => carve(robed(seed), [-.52, -.05, -.5], [.52, 2.42, .56], .055, count, { error: .06 }));
// A face let go of: closed lids, a long nose, the mouth a little open. .3 x .4 m, looking to +z.
const mask = once(count => { const f = S.carve(.012, S.blend(.02, S.cut(S.ellipsoid([.135, .185, .1]), S.ellipsoid([.12, .17, .085], [0, 0, -.05]), S.plane([0, 0, 1], -.012)), S.limb([0, .055, .1], [0, -.04, .128], .016, .026), ...[-1, 1].flatMap(e => [S.limb([e * .02, .068, .094], [e * .095, .062, .066], .015, .01), S.ellipsoid([.036, .02, .02], [e * .052, .024, .082])]), S.limb([-.035, -.088, .088], [.035, -.088, .088], .015, .013), S.ellipsoid([.045, .035, .04], [0, -.14, .06])), ...[-1, 1].map(e => S.ellipsoid([.036, .006, .03], [e * .052, .012, .1])), S.ellipsoid([.03, .009, .03], [0, -.098, .1])); return carve(f, [-.17, -.22, -.1], [.17, .22, .17], .0095, count, { error: .05 }); });
function statue(kind) {
  const s = new Shape(), seed = kind === 'a' ? 3 : 8, t = stone({ seed, foot: .7, lime: .75, streak: .8 }), hollow = (x, y, z) => .97 * smooth(.2, .1, hypot(x, (y - 2.34) * .62, (z - .2) * .72)) * smooth(-.02, .1, z), tint = (x, y, z, ...n) => mix(t(x, y, z, ...n), [.02, .02, .022], hollow(x, y, z));
  s.add(carve(robed(seed, kind === 'a' ? 'joined' : 'low'), [-.54, -.05, -.52], [.54, 2.42, .6], .024, 5200, { error: .02 }), 'stone', { ...at(0, .25, 0), tint });
  s.add(warp(split(box(.96, .28, .92, .05), .34), (x, y, z) => [x + noise(x * 4, y * 4, z * 4, seed) * .03, y, z + noise(x * 4, y * 4, z * 4, seed + 1) * .03], 30), 'stone', { tint: t });
  if (kind === 'a') for (const e of [-1, 1]) s.add(hand(420, 0, 2, .12), 'stone', { ...at(e * .024, 1.6, .37, [.3, e * -PI / 2, 0], [.3, .32, .3]), tint: t });
  else { s.add(mask(620), 'stone', { ...at(0, 1.53, .43, [-.55, 0, .08], 1.12), tint: t }); for (const e of [-1, 1]) s.add(hand(380, .5, 4), 'stone', { ...at(e * .19, 1.33, .33, [.1, e * -.75, e * .42], [e * .3, .3, .3]), tint: t }); }
  return carved(s.shade({ rays: 48, reach: 1, dark: .22 }), [1900, 480, 110]);
}
parts.statue_hood_a = () => statue('a');
parts.statue_hood_b = () => statue('b');

/* ---------------------------------------------------------------- what lies about */
parts.pew = () => levels(q => {
  const s = new Shape(), t = wood(5), dark = (...v) => mul(t(...v), .8), b = q ? 0 : .012;
  for (const [y, z, w] of q ? [[.43, .04, .4]] : [[.43, .15, .17], [.436, -.03, .17]]) s.add(box(2.2, .045, w, b, { along: [1, 0, 0] }), 'planks', { ...at(0, y, z, [0, 0, .006]), tint: t });
  for (const [y, h] of q ? [[.55, .4]] : [[.52, .15], [.7, .15], [.88, .1]]) s.add(box(2.2, h - .02, .035, b, { along: [1, 0, 0] }), 'planks', { ...at(0, y, -.21 - y * .09, [-.09, 0, y > .8 ? .012 : 0]), tint: t });
  if (q < 2) s.add(box(2.16, .09, .03, 0, { along: [1, 0, 0] }), 'planks', { ...at(0, .06, .1), tint: dark });
  // the ends: a carved board that rises to a thorn
  const side = [[-.33, 0], [.31, 0], [.31, .1], [.25, .16], [.26, .42], [.3, .5], [.24, .58], [.06, .6], [-.1, .72], [-.17, .9], [-.24, 1], [-.33, .84]]; for (const e of [-1, 1]) s.add(extrude(q > 1 ? [[-.33, 0], [.3, 0], [.28, .55], [-.05, .62], [-.26, .98]] : side, .075, { bevel: q ? 0 : .012 }), 'planks', { ...at(e * 1.14, 0, 0, [0, -PI / 2, 0]), tint: dark });
  if (!q) for (const e of [-1, 1]) s.add(lathe([[.075, 0], [.075, .03], [.045, .03], [.045, 0]], 9), 'planks', { ...at(e * 1.18, .28, -.02, [0, 0, e * -PI / 2]), tint: t });
  return s;
});

parts.column_fallen = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 61, foot: .55, dust: .9 }), R = rng(61), P = cluster(6, .3, .14, q);
  const drum = (x0, x1, roll, tilt, off, c, o = {}) => { const L = x1 - x0; s.add(post(P, [[-.02, 0], [0, .03], ...(q ? [] : [[0, L * .5]]), [0, L]], { top: o.top || null }), 'stone', { ...at(x0, .42 + (o.y || 0), off, [0, tilt, -PI / 2]), rot: [roll, tilt, -PI / 2], tint: (...v) => mul(t(...v), c) }); s.add(put(post(P, [[0, 0], [0, .001]]), { rot: [PI, 0, 0] }), 'stone', { at: [x0, .42 + (o.y || 0), off], rot: [roll, tilt, -PI / 2], tint: (...v) => mul(t(...v), c * .8) }); };
  drum(-2.95, -1.55, 0, .05, .06, 1); drum(-1.4, .1, .4, -.05, -.05, .86); drum(.32, 1.6, .2, .1, .04, 1.08, { top: broke(1.25, .25, .3, 5, .14) });
  s.add(post(P, [[0, 0], ...CAPITAL(.72, .75, q).slice(1), [.16, .84]], {}), 'stone', { at: [2.02, .47, -.03], rot: [.5, -.14, -PI / 2 + .1], tint: t }); s.add(put(post(P, [[-.05, 0], [-.05, .001]]), { rot: [PI, 0, 0] }), 'stone', { at: [2.02, .47, -.03], rot: [.5, -.14, -PI / 2 + .1], tint: t });
  if (q < 2) for (let k = 0; k < 5; k++) s.add(lump(.2 + R() * .2, .16 + R() * .12, .2 + R() * .14, k + 3), 'stone', { ...at(-1.5 + k * .75, -.03, (k & 1 ? 1 : -1) * (.34 + R() * .06), [0, k, .2]), tint: t });
  return s;
});
parts.column_stump = () => levels(q => { const s = new Shape(), t = FOOT({ seed: 67, foot: 1 }); pier(s, { r: .3, shaft: .14, h: 2, q, tint: t, seed: 5, top: broke(1.72, .5, -.35, 9, .22) }); if (q < 2) s.add(lump(.34, .26, .3, 6), 'stone', { ...at(.42, -.04, .4, [.2, .6, 0]), tint: t }); return s; });

parts.church_rubble = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 71, foot: .8, dust: 1 }), R = rng(77), n = [24, 15, 7][q];
  s.add(sheet((u, v) => { const x = (u - .5) * 3.9, z = (.5 - v) * 3.5, r = min(1, hypot(x / 1.95, z / 1.75)); return [x * (r > .9 ? .97 : 1), max(-.06, .62 * (1 - r) ** .8 + .1 * noise(x * 2, z * 2, 1, 5) * (1 - r)) - (r >= 1 ? .06 : 0), z]; }, [10, 6, 4][q], [9, 6, 4][q], { width: 3.9, height: 3.5, double: false }), 'earth', { tint: paint('earth', (x, y, z) => mix(CLAY, GREY, .3 + .5 * noise(x * 4, y * 4, z * 4, 3))) });
  for (let k = 0; k < n; k++) { const a = k * 2.4, r = sqrt((k + .5) / 24) * 1.55, w = .8 - k * .017, y = max(0, .7 * (1 - r / 1.7)) - .06; s.add(lump(w * (.8 + R() * .5), w * (.45 + R() * .25), w * (.6 + R() * .3), k + 2, .22, q ? 0 : undefined), 'stone', { ...at(sin(a) * r * 1.05, y, cos(a) * r * .92, [(R() - .5) * .9, R() * 6, (R() - .5) * .9]), tint: ((c) => (...v) => mul(t(...v), c))(.74 + R() * .42) }); }
  // among it: a piece of an arch, a piece of tracery, a cornice, and a hand
  s.add(run(arch(1.3, 0, 1.6, [7, 4, 2][q]).slice(0, [7, 5, 3][q]), order(-.1, .2, .44, q), {}), 'stone', { ...at(.55, .22, .75, [-.95, .5, -.35]), tint: t });
  if (q < 2) { s.add(run(eye(0, 0, 1.15, .62, q ? 3 : 5), bar(.09, .16, q), { closed: true }), 'stone', { ...at(-.95, .74, .62, [-1.1, -.5, .3]), tint: t }); s.add(run([[0, 0], [1.5, 0]], [[-.18, -.2], [.1, -.2], [.18, -.08], [.18, .2], [-.18, .2]], {}), 'stone', { ...at(-1.2, .6, -.7, [.5, .4, .3]), tint: t }); }
  s.add(hand([240, 90, 24][q], .35, 1), 'stone', { ...at(.1, .72, -.35, [-.5, .4, -.5], .78), tint: t });
  return s;
});

// What crunches underfoot: broken paving, slates, crumbs of moulding, and shards of the amber glass that still hold a
// little of their light. Flat enough to walk over.
parts.church_shards = () => levels(q => {
  const s = new Shape(), R = rng(43), t = stone({ seed: 74, foot: 0, dust: .5 }), sl = slates(8), m = { stone: mesh(), slate: mesh(), wax: mesh() };
  for (let k = 0; k < 22; k++) {
    const kind = ['stone', 'slate', 'wax'][k % 3], a = k * 2.4 + R(), r = sqrt((k + .6) / 22) * 1.2, w = kind === 'stone' ? .2 + R() * .22 : kind === 'slate' ? .13 + R() * .1 : .05 + R() * .06, h = kind === 'stone' ? .05 + R() * .07 : .018, n = kind === 'stone' ? 5 : 4, turn = R() * 6, tx = (R() - .5) * .22, tz = (R() - .5) * .22, c = .75 + R() * .5;
    const P = Array.from({ length: n }, (_, j) => { const b = turn - j / n * TAU, l = w * (.75 + R() * .5), x = cos(b) * l, z = sin(b) * l * .8; return [sin(a) * r * 1.02 + x, h + x * tx + z * tz + .015, cos(a) * r * .95 + z]; }), col = kind === 'wax' ? [GLASS.amber, GLASS.honey, GLASS.deep][k % 9 / 3 | 0].map((v, j) => v / MEAN.wax[j]) : [c, c, c], glow = kind === 'wax' ? .16 : 0;
    if (q > 1 && kind === 'wax') continue;
    tile(m[kind], P, col, glow, k * .3); if (!q || q < 2 && kind === 'stone') for (let j = 0; j < n; j++) { const u = P[j], v = P[(j + 1) % n]; tile(m[kind], [v, u, [u[0], -.03, u[2]], [v[0], -.03, v[2]]], mul(col, .7), glow); }
  }
  s.add(m.stone, 'stone', { tint: t }); s.add(m.slate, 'slate', { tint: sl }); if (q < 2) { s.add(m.wax, 'wax'); s.add(run(bow([0, 0], [.62, .1], .2, 3), bar(.09, .14, q), {}), 'stone', { ...at(-.5, .06, .35, [-1.45, .5, 0]), tint: t }); }
  return s;
});

// A bell of a church, taller than a man's chest, fallen on its side: its mouth toward one, the tongue hanging out.
parts.bell_fallen = () => levels(q => {
  const s = new Shape(), seg = [30, 16, 9][q], out = [[0, 1.6], [.36, 1.58], [.47, 1.46], [.5, 1.3], [.525, 1.27], [.54, 1.2], [.56, .9], [.62, .62], [.72, .42], [.745, .4], [.76, .35], [.88, .16], [.93, .06], [.92, 0]], inn = [[.92, 0], [.84, .03], [.74, .26], [.58, .6], [.46, 1], [.4, 1.38], [0, 1.44]], far = l => q > 1 ? l.filter((_, k) => k % 3 === 0 || k === l.length - 1) : q ? l.filter((_, k) => ![4, 9].includes(k)) : l;
  const bronze = paint('iron', (x, y, z, nx, ny) => { let c = mix(BRONZE, rgb(52, 44, 34), .5 + .7 * fbm(x * 2, y * 2, z * 2, 5)); c = mix(c, VERDIGRIS, .8 * smooth(.0, .45, noise(x * 5, y * .9, z * 5, 8) + .25 * ny)); return mix(c, CLAY, .7 * smooth(.35, 0, y)); }, .2), dark = paint('iron', (x, y, z) => mix(rgb(58, 56, 48), VERDIGRIS, .25 + .6 * smooth(-.1, .5, noise(x * 4, y * 2, z * 4, 3))));
  const b = new Shape(), crack = m => warp(m, (x, y, z) => { const a = atan2(x, z) - 2.3 - noise(y * 5, 1, 1, 3) * .12, k = smooth(.09, 0, abs(a)) * smooth(.62, .1, y); return [x * (1 - k * .1), y + k * .03, z * (1 - k * .1)]; }, 35);
  b.add(crack(lathe(far(out).slice().reverse(), seg, { hard: 30 })), 'iron', { tint: bronze }); b.add(crack(lathe(far(inn).slice().reverse(), seg, { hard: 40 })), 'iron', { tint: dark });
  // round its shoulder a row of open hands, cast with it; below them thorns
  if (!q) { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + .1; b.add(hand(46, .02, 1), 'iron', { ...at(sin(a) * .54, .9, cos(a) * .54, [-.1, a, 0], [.28, .28, .1]), tint: bronze }); } }
  for (let k = 0; k < 3 && q < 2; k++) { const a = k / 3 * TAU + .3; b.add(tube([[sin(a) * .2, 1.54, cos(a) * .2, .05], [sin(a) * .26, 1.78, cos(a) * .26, .045], [0, 1.92, 0, .05]], q ? 3 : 5), 'iron', { tint: bronze }); }
  b.add(tube([[0, 1.4, 0, .03], [.02, .7, -.1, .035], [.03, .12, -.24, .05]], q ? 3 : 6), 'iron', { tint: dark }); b.add(lathe([[0, -.16], [.09, -.12], [.12, -.02], [.09, .1], [0, .14]], [9, 6, 4][q]), 'iron', { ...at(.03, .06, -.25), tint: dark });
  s.join(b, { at: [0, 1, .68], rot: [-1.24, .32, 0], scale: 1.05 }); s.add(lump(.5, .3, .4, 4), 'stone', { ...at(-.62, -.04, -.25, [0, .4, .1]), tint: stone({ seed: 3, foot: .5 }) });
  // the beam it hung from
  s.add(box(2.34, .2, .22, q ? 0 : .02, { along: [1, 0, 0] }), 'planks', { ...at(0, .12, -1.06, [.1, .1, .1]), tint: wood(8) });
  return s;
});

/* ---------------------------------------------------------------- furniture of the choir */
// A pulpit held up by a hand that comes out of the ground: six sides, a hollow niche in each, a hood of thorns over it.
parts.pulpit = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 81, foot: .8, streak: .7 }), hex = r => octagon(r, 6, PI / 6), R = .78;
  s.add(pulpit_hand([1500, 420, 120][q]), 'stone', { tint: t });
  s.add(post(hex(R), [[-.5, 1.62], [-.3, 1.7], [-.06, 1.92], [.06, 1.96], [.06, 2.04], [-.02, 2.08], [-.02, 2.86], [.06, 2.9], [.12, 3], [.12, 3.06], [-.08, 3.08]], { cap: false }), 'stone', { tint: t }); s.add(post(hex(R - .1), [[0, 2.55], [0, 2.551]]), 'stone', { tint: (...v) => mul(t(...v), .4) });
  if (q < 2) { const r = R * cos(PI / 6); for (let k = 0; k < 6; k++) { const a = PI / 3 * k; if (k === 3) continue; s.add(run(arch(.2, 2.42, .28, q ? 3 : 5, 2.14), order(-.01, .06, .09, 1), {}), 'stone', { ...at(sin(a) * (r - .015), 0, cos(a) * (r - .015), [0, a, 0]), tint: t }); const m = mesh(); tile(m, outline(arch(.19, 2.42, .27, q ? 2 : 4, 2.14)).map(p => [p[0], p[1], .004]), [.09, .08, .07]); s.add(m, 'stone', { ...at(sin(a) * (r - .015), 0, cos(a) * (r - .015), [0, a, 0]), tint: t }); } }
  // the back and the hood
  s.add(box(.62, 2.1, .13, q ? 0 : .02), 'stone', { ...at(0, 2.8, -.72), tint: t }); s.add(post(hex(.98), [[-.5, 4.58], [-.06, 4.62], [0, 4.6], [0, 4.76], [-.1, 4.8], [-.6, 4.92], [-.9, 5]], {}), 'stone', { tint: t }); s.add(put(post(hex(.98), [[-.5, 0], [-.5, .001]]), { rot: [PI, 0, 0] }), 'stone', { at: [0, 4.6, 0], tint: (...v) => mul(t(...v), .5) });
  for (let k = 0; k < [18, 12, 6][q]; k++) { const n = [18, 12, 6][q], u = k / n * 6, i = floor(u), f = u - i + .5 / 3, a = PI / 6 + i * PI / 3, b = a + PI / 3, g = min(1, f), x = lerp(sin(a), sin(b), g) * .95, z = lerp(cos(a), cos(b), g) * .95; s.add(thorn([x, 4.66, z], [0, -1, 0], [x * .3, 0, z * .3], .3 + (k % 3 === 1 ? .16 : 0), .045, 1), 'stone', { tint: t }); }
  // candles on its rim, run down over the edge
  for (const [a, h] of [[.45, .3], [.62, .2], [-.5, .25], [1.5, .22]]) { const x = sin(a) * .74, z = cos(a) * .74; s.add(lathe([[.05, -.02], [.034, .03], [.032, h], [0, h - .01]], [7, 5, 3][q]), 'wax', { at: [x, 3.06, z], tint: wax }); flame(s, x, 3.07 + h, z, .1, { lod: q }); if (q < 2) for (const d of [-.07, .02, .08]) s.add(tube([[x + d + z * .1, 3.09, z + .04, .03], [x * 1.17 + d, 3.03, z * 1.17, .034], [x * 1.18 + d, 2.8 - abs(d) * 2, z * 1.18, .012]], 4, { cap: false }), 'wax', { tint: wax }); }
  // what is left of its stair
  for (let k = q > 1 ? 1 : 0; k < 4; k += q > 1 ? 2 : 1) { const a = PI * 1.72 - k * .4; s.add(k === 0 ? lump(.7, .24, .5, 6, .3) : box(.72 - (k === 3 ? .2 : 0), .2 + k * .2, .4, q ? 0 : .025), 'stone', { ...at(sin(a) * 1.04, -.03, cos(a) * 1.04, [k === 0 ? .1 : 0, a + PI / 2, 0]), tint: (...v) => mul(t(...v), .85 + (k * 5 % 3) * .12) }); }
  return s;
});
const pulpit_hand = once(count => {
  const f = [S.blend(.1, S.limb([0, -.1, -.1], [0, .75, -.1], .34, .24), S.limb([0, .75, -.1], [0, 1.2, -.02], .24, .27), S.ellipsoid([.5, .2, .46], [0, 1.42, .0]))]; const fingers = [[-.95, .8], [-.42, 1], [.14, 1.05], [.68, .92]].map(([a, l]) => { const d = (r, y, w) => [sin(a) * r, y, cos(a) * r, w]; return chain(.03, d(.3, 1.42, .15), d(.72, 1.5, .115), d(.96, 1.86, .1), d(.94, 2.2 * l + .05, .08), d(.9, 2.45 * l + .05, .055)); });
  const thumb = chain(.03, [.2, 1.36, -.2, .16], [.62, 1.42, -.42, .13], [.84, 1.75, -.46, .11], [.86, 2.12, -.36, .075]), folds = (x, y, z) => .012 * sin(y * 26 + x * 4) * smooth(.9, .5, y);
  const g = S.blend(.07, f[0], ...fingers, thumb); return carve((x, y, z) => { const d = g(x, y, z); return d > .2 || d < -.2 ? d : d + folds(x, y, z) + .014 * fbm(x * 7, y * 7, z * 7, 3, 2); }, [-1.12, -.06, -.75], [1.12, 2.66, 1.15], .045, count, { error: .05, floor: true });
});

// A font brimful of wax, candles standing in it.
parts.font = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 87, foot: .5, streak: .9 }), n = 7, P = octagon(.62, n, 0), R = rng(4);
  s.add(post(octagon(.78, n, 0), [[0, 0], [0, .14], [-.06, .17]], {}), 'stone', { tint: t }); s.add(post(P, [[-.16, .16], [-.16, .24], [-.26, .3], [-.3, .38], [-.3, .62], [-.24, .68], [-.06, .82], [0, .9], [0, 1.12], [.03, 1.15], [.03, 1.22], [-.1, 1.22], [-.12, 1.1]], { cap: false }), 'stone', { tint: t });
  // small hooded heads look down from its corners
  if (q < 2) for (let k = 0; k < n; k++) { const a = k / n * TAU + PI / n; s.add(tube([[sin(a) * .36, .36, cos(a) * .36, .07], [sin(a) * .42, .6, cos(a) * .42, .09], [sin(a) * .56, .8, cos(a) * .56, .1], [sin(a) * .66, .96, cos(a) * .66, .02]], q ? 3 : 5), 'stone', { tint: t }); }
  s.add(post(octagon(.52, n * (q ? 1 : 2), 0), [[0, 1.17], [-.12, 1.185], [-.3, 1.2]], {}), 'wax', { tint: wax });
  for (let k = 0; k < [9, 5, 0][q]; k++) { const a = k * 2.4 + .3, r = .6, h = .3 + R() * .5, w = .06 + R() * .05; s.add(tube([[sin(a) * .5, 1.2, cos(a) * .5, w], [sin(a) * .655, 1.2, cos(a) * .655, w * 1.1], [sin(a) * .69, 1.05, cos(a) * .69, w], [sin(a) * r, 1.2 - h, cos(a) * r, w * .3]], q ? 3 : 5, { cap: false }), 'wax', { tint: wax }); }
  for (const [x, z, h, r] of [[0, .02, .26, .05], [.17, .1, .17, .04], [-.16, .13, .2, .042], [-.1, -.18, .13, .045], [.2, -.14, .1, .04], [.04, .3, .08, .035], [-.3, -.02, .07, .035]]) { s.add(lathe([[r * 1.5, -.02], [r, .03], [r * .95, h], [0, h - .015]], [7, 5, 3][q]), 'wax', { at: [x, 1.19, z], tint: wax }); flame(s, x, 1.2 + h, z, .085, { lod: q }); }
  return s;
});

// Four fingers hooked over an edge, up from below.
const grip = once(count => carve(S.blend(.012, ...[-.12, -.04, .04, .115].map((x, k) => { const l = [.2, .25, .24, .18][k]; return chain(.01, [x * .8, -.32, -.08, .045], [x, .0, -.03, .036], [x * 1.05, .045, .03, .036], [x * 1.1, .03, l * .62, .031], [x * 1.12, -.05, l, .022]); })), [-.24, -.4, -.18], [.24, .14, .36], .017, count, { error: .05 }));

// A dry well in the middle of a cloister: seven sides, an iron hoop over it, and over its rim the fingers of one who
// has not finished climbing out.
parts.well_dry = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 91, foot: .5, streak: .9 }), n = 7, m = mesh(), I = iron(5, .3), r0 = 1.02, r1 = .74;
  s.add(post(octagon(1.36, n, 0), [[0, 0], [0, .16], [-.05, .19]], {}), 'stone', { tint: t }); s.add(post(octagon(r0, n, 0), [[.04, .19], [.04, .3], [0, .34], [0, .78], [.08, .84], [.08, .98], [.02, 1.02]], { cap: false }), 'stone', { tint: t });
  const A = octagon(r0 + .02, n, 0), B = octagon(r1, n, 0); for (let k = 0; k < n; k++) { const a = A[k], b = A[(k + 1) % n], c = B[(k + 1) % n], d = B[k], g = .9 + (k * 37 % 10) * .025; tile(m, [[a[0], 1.02, a[1]], [b[0], 1.02, b[1]], [c[0], 1.03, c[1]], [d[0], 1.03, d[1]]], [g, g, g]); tile(m, [[d[0], 1.03, d[1]], [c[0], 1.03, c[1]], [c[0], .2, c[1]], [d[0], .2, d[1]]], [[.8, .8, .8], [.8, .8, .8], [.05, .05, .05], [.05, .05, .05]]); } tile(m, B.map(p => [p[0], .22, p[1]]), [.01, .01, .012]); s.add(m, 'stone', { tint: t });
  // the hoop, its ring and three links of chain
  s.add(tube(Array.from({ length: [13, 8, 5][q] }, (_, k, N = [12, 7, 4][q]) => { const a = k / N * PI; return [cos(a) * 1.0 + .06 * sin(a * 2), .95 + sin(a) * 2.35, .02 * sin(a * 3), .04]; }), [6, 4, 3][q]), 'iron', { tint: I }); if (q < 2) for (const k of [3, 6, 9, 12, 15]) { const a = k / 18 * PI; s.add(thorn([cos(a), .95 + sin(a) * 2.35, 0], [cos(a) * .5, sin(a) * .9, 0], [.5, 0, .3], .3, .03, q), 'iron', { tint: I }); }
  s.add(run(ring(.15, [10, 6, 4][q], 0, 3.08).reverse(), bar(.05, .05, 1), { closed: true }), 'iron', { tint: I }); for (let k = 0; k < [5, 2, 0][q]; k++) s.add(run(ring(.075, 6).map(p => [p[0] * .7, p[1] * 1.25]).reverse(), bar(.03, .03, 2), { closed: true }), 'iron', { ...at(0, 2.88 - k * .16, 0, [0, k & 1 ? PI / 2 : 0, 0]), tint: I });
  // the fingers
  const f = grip(q ? 170 : 520);
  if (q < 2) for (const [a, k] of [[.45, 1], [-.12, .94]]) s.add(f, 'stone', { ...at(sin(a) * .8, 1.05, cos(a) * .8, [0, a, 0], [k * (a > 0 ? 1 : -1), 1, 1]), tint: (x, y, z, ...n) => mul(t(x, y + .5, z, ...n), .7) });
  return s;
});

// One bay of a cloister: two twinned columns, a low wall between them, an arch filled with rings, a shelf of roof above.
parts.cloister_bay = () => levels(q => {
  const s = new Shape(), t = FOOT({ seed: 97, foot: .9 }), n = [7, 4, 2][q], y = 2.45, m = mesh();
  s.add(box(4.1, .2, 1), 'stone', { ...at(0, -.04, 0), tint: t }); ashlar(m, { x0: -2.05, x1: 2.05, y0: .14, top: () => .84, t: .5, course: .36, len: .8, q: min(q, 1), seed: 12, stub: true }); s.add(box(4.14, .13, .72, q ? 0 : .03), 'stone', { ...at(0, .84, 0), tint: t });
  for (const x of [-2, 0]) for (const z of q > 1 ? [0] : [-.2, .2]) { const w = q > 1 ? .2 : .1; s.add(lathe(q ? [[w * 1.4, .97], [w, 1.1], [w, 2.1], [w * 2, 2.42]] : [[.17, .97], [.17, 1.02], [.12, 1.07], [.13, 1.11], [.092, 1.14], [.084, 2.02], [.11, 2.04], [.09, 2.08], [.1, 2.2], [.19, 2.36], [.2, 2.45]], [9, 6, 5][q]), 'stone', { at: [x, 0, z], tint: t }); if (!q) crown(s, 7, .1, 2.12, .2, .035, t, 1, x, z); }
  // (the arches: one whole, one that lost its tracery)
  const holes = [-1, 1].map(e => outline(arch(.94, y, 1.05, [6, 4, 2][q], y - .02, e))); ashlar(m, { x0: -2.1, x1: 2.05, y0: y, top: () => 4.02, t: .46, holes, q, seed: 14, course: .4, len: .8 }); s.add(m, 'stone', { tint: t });
  for (const e of [-1, 1]) s.add(run(arch(.84, y, .92, n, null, e), order(0, .15, .56, max(q, 1)), { skip: HIDE[q] }), 'stone', { tint: t });
  if (q < 2) { for (const e of [-.42, .42]) s.add(run(arch(.42, y + .02, .42, q ? 3 : 5, null, -1 + e), bar(.07, .18, 1), {}), 'stone', { tint: t }); s.add(run(ring(.19, q ? 6 : 9, -1, y + .62).reverse(), bar(.06, .16, 1), { closed: true }), 'stone', { tint: t }); s.add(run(arch(.42, y + .02, .42, q ? 3 : 5, null, .58).slice(0, q ? 3 : 5), bar(.07, .18, 1), {}), 'stone', { tint: t }); }
  s.add(box(4.2, .16, .74, q ? 0 : .04), 'stone', { ...at(0, 4.0, 0), tint: t }); s.add(sheet((u, v) => [(u - .5) * 4.3, 4.62 - .5 * (1 - v) + (noise(u * 6, 1, 2, 3) * .03), lerp(.62, -.5, v)], [5, 3, 1][q], 2, { width: 4.3, height: 1.4 }), 'slate', { tint: paint('slate', (x, y_, z) => mix(SLATE, DUST, .3 + .5 * noise(x * 2, z * 3, 1, 5))) }); s.add(box(4.2, .5, .12), 'stone', { ...at(0, 4.12, -.45), tint: t });
  return s;
});

// The corner of an organ loft: a gallery on two corbelled posts, its rail, and over it what is left of the pipes.
parts.organ_loft = () => levels(q => {
  const s = new Shape(), t = FOOT({ seed: 101, foot: 1.2 }), w = wood(11), R = rng(9), y = 3.3, tin = paint('iron', (x, y_, z) => mix(rgb(150, 152, 146), rgb(62, 68, 68), .35 + .8 * noise(x * 9, y_ * 1.2, z * 9, 3)), 0);
  for (const x of [-2.5, 2.5]) { pier(s, { r: .2, shaft: .1, h: 0, cap: y - .3, q, tint: t, seed: 4, x, z: .55 }); }
  for (const x of [-2.5, 2.5]) if (q < 2) s.add(run(arch(1.1, 0, 1, [6, 4, 2][q]).slice(0, [6, 4, 2][q] + 1).map(p => [p[0] + 1.1, p[1]]), order(-.02, .14, .26, 1), {}), 'planks', { ...at(x, y - 1.25, .55, [0, x < 0 ? 0 : PI, 0]), tint: w });
  s.add(box(6.2, .3, 2.1, q ? 0 : .03, { along: [1, 0, 0] }), 'planks', { ...at(0, y - .3, 0), tint: w }); s.add(box(6.35, .14, 2.3, q ? 0 : .03, { along: [1, 0, 0] }), 'planks', { ...at(0, y, 0), tint: w });
  // the rail: slim arches, some gone
  const N = [14, 9, 0][q]; for (let k = 0; k < N; k++) { if (k === 4 || k === 9 || k === 10) continue; const x = -3 + (k + .5) * 6 / N; s.add(lathe(q ? [[.045, 0], [.045, .8]] : [[.05, 0], [.03, .06], [.055, .3], [.028, .5], [.045, .8]], q ? 4 : 6), 'planks', { ...at(x, y + .14, 1.04), tint: w }); }
  if (q > 1) s.add(box(6.1, .8, .04), 'planks', { ...at(0, y + .14, 1.04), tint: (...v) => mul(w(...v), .6) }); s.add(box(3.9, .1, .15, 0, { along: [1, 0, 0] }), 'planks', { ...at(-1.1, y + .92, 1.04), tint: w }); s.add(box(1.2, .1, .15, 0, { along: [1, 0, 0] }), 'planks', { ...at(2.4, y + .9, 1.04, [0, 0, -.05]), tint: w });
  // pipes: three towers of them, mouths dark, some leaning out, some gone
  const P = [11, 9, 5][q]; for (let k = 0; k < P; k++) { const u = k / (P - 1), x = lerp(-2.55, 2.55, u), h = (2.1 + 1.6 * abs(cos(u * PI * 1.5 + .2))) * (k % 5 === 3 ? .55 : 1), r = q > 1 ? .24 : .13 + .06 * abs(cos(u * PI * 1.5 + .2)), g = [9, 6, 4][q], lean = k % 5 === 3 ? .16 : (R() - .5) * .05, o = at(x, y + .5, -.45 + (k & 1 ? .16 : 0), [lean, 0, lean * .8]); s.add(lathe([[.03, -.35], [r, .02], [r, h], [r * .82, h], [r * .82, h - .3]], g), 'iron', { ...o, tint: tin }); if (!q) { const m = mesh(); tile(m, [[-r * .55, .16, r * .9], [r * .55, .16, r * .9], [r * .5, .3, r * .93], [0, .42, r * 1.0], [-r * .5, .3, r * .93]], [.02, .02, .02]); s.add(m, 'iron', { ...o, tint: tin }); } }
  s.add(box(5.7, .42, .95, q ? 0 : .03, { along: [1, 0, 0] }), 'planks', { ...at(0, y + .14, -.42), tint: (...v) => mul(w(...v), .75) });
  // the case that held them: a board at each end, cut like a flame
  for (const e of [-1, 1]) s.add(extrude(q > 1 ? [[-.5, 0], [.5, 0], [.3, 2], [-.05, 3.2]] : [[-.5, 0], [.5, 0], [.46, .7], [.34, .95], [.42, 1.5], [.24, 1.9], [.3, 2.25], [-.05, 3.2 - (e > 0 ? .5 : 0)], [-.14, 2.4], [-.34, 2.1], [-.26, 1.6], [-.46, 1.2], [-.36, .8]], .09, { bevel: q ? 0 : .015 }), 'planks', { ...at(e * 2.88, y + .14, -.42, [0, PI / 2, 0]), tint: w });
  // sway: rags of the bellows hang through the floor
  if (q < 2) for (const [x, z, h] of [[-1.2, .5, 1.1], [.9, .8, .7], [1.7, -.3, 1.3]]) s.add(sheet((u, v) => [x + (u - .5) * .5 + .06 * sin(v * 7), y - .3 - v * h * (1 - .25 * abs(sin(u * 9))), z + .1 * sin(u * 6 + v * 3)], 4, 3, { width: .5, height: h }), 'cloth', { tint: [.42, .36, .28], sway: (a, b) => clamp((y - .3 - b) * .35) });
  return s;
});

/* ---------------------------------------------------------------- spires */
const slates = (seed, soot = 0) => paint('slate', (x, y, z, nx, ny) => { let c = mix(SLATE, rgb(48, 54, 60), .4 + .8 * fbm(x * .9, y * .9, z * .9, seed)); c = mix(c, SLATE_PALE, .55 * smooth(.1, .5, noise(x * 3, y * 1.1, z * 3, seed + 2))); c = mix(c, LIME, .5 * smooth(.35, .6, noise(atan2(x, z) * 4, y * .2, 1, seed + 6))); return soot ? mix(c, SOOT, soot * smooth(8, 5, y)) : c; });
// A steeple sunk to its belfry: louvres with a light behind them, a parapet of thorns, and a spire that turned as it sank.
parts.steeple_sunk = () => levels(q => {
  const s = new Shape(), t = FOOT({ seed: 107, foot: 1.7, streak: .8 }), W = 2.45, H = 5.3, n = [6, 4, 2][q], A = .66, sl = slates(5);
  const holes = [-1, 1].map(e => outline(arch(A + .06, 2.7, 1.2, [6, 4, 2][q], .7, e * .98)));
  for (let k = 0; k < 4; k++) {
    const a = k * PI / 2, side = new Shape(), m = mesh(), T = stone({ seed: 107 + k, foot: 1.7, streak: .9, soot: (x, y, z) => .7 * smooth(3.6, 4.4, y) * smooth(5.4, 4.6, y) * smooth(.75, .1, abs(abs(x) - .98)) });
    ashlar(m, { x0: -W, x1: W, top: () => H, t: .7, holes, q, seed: 31 + k, sides: 1, z: W - .35, stub: false, course: .52, len: 1.05 }); side.add(m, 'stone', { tint: T });
    for (const e of [-1, 1]) {
      if (q < 2) side.add(run(arch(A, 2.7, 1.1, n, .72, e * .98), q ? square(0, .2, .5) : order(0, .2, .5, 0), { skip: q ? [0, 1] : HIDE[0], z: W - .16, ends: false }), 'stone', { tint: T });
      // (the light in the bell chamber: seen between the slats)
      const g = mesh(); tile(g, outline(arch(A, 2.7, 1.1, 3, .7, e * .98)).map(p => [p[0], p[1], W - .62]), [1, 1, 1]); side.add(g, 'wax', { tint: paint('wax', GLASS.amber), glow: (x, y) => .52 * smooth(4, .8, y) + .1 });
      for (let j = 0; j < [8, 6, 3][q]; j++) { const h = 3 / [8, 6, 3][q], y = .82 + j * h, half = y < 2.7 ? A : A * sqrt(max(0, 1 - ((y - 2.7) / 1.12) ** 2)); if (half < .12 || (k * 3 + j + e) % 11 === 4) continue; if (q) { const f = mesh(); tile(f, [[-half, 0, .26], [half, 0, .26], [half, .34, -.06], [-half, .34, -.06]], [1, 1, 1]); side.add(f, 'planks', { ...at(e * .98, y - .06, W - .3), tint: wood(j) }); } else side.add(box(half * 2, .045, .46, 0, { along: [1, 0, 0] }), 'planks', { ...at(e * .98, y + .08, W - .34, [.72, 0, (k + j) % 7 === 2 ? .12 : 0]), tint: wood(j) }); }
    }
    side.add(run([[W + .1, H], [-W - .1, H]], [[-.02, -.3], [.18, -.3], [.3, -.1], [.3, .34], [.12, .4], [-.02, .3]].map(p => [-p[0] + .28, -p[1]]).reverse(), { z: W - .12 }), 'stone', { tint: T });
    if (q < 2) for (let j = 0; j < 7 - q * 7; j++) side.add(lump(.24, .26, .3, j + k * 7, .3), 'stone', { ...at(-1.95 + j * .65, H - .32, W + .08), tint: T });
    s.join(side, { rot: [0, a, 0] });
  }
  // corners: clasping turrets, two of them broken
  for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, x = sin(a) * W * 1.38, z = cos(a) * W * 1.38, short = k === 1 ? 4.3 : k === 2 ? 6 : 0, P = octagon(.5); if (short) s.add(post(P, [[.1, 0], [.1, .8], [0, .95], ...(q ? [] : [[0, 2.4], [.05, 2.44], [.05, 2.56], [0, 2.6]]), [0, short]], { hard: 40, top: broke(short, .4, .5, k, .2) }), 'stone', { at: [x, 0, z], tint: t }); else { s.add(post(P, [[.1, 0], [.1, .8], [0, .95], [0, 2.4], [.05, 2.44], [.05, 2.56], [0, 2.6], [0, 4.4], [.05, 4.44], [.05, 4.56], [0, 4.6], [0, 6.1], [.1, 6.2], [.1, 6.36], [-.06, 6.42], [-.3, 7.4], [-.5, 8.7]].filter((_, i) => !q || ![3, 4, 5, 6, 7, 8, 9, 10].includes(i)), { cap: false, hard: 40 }), 'stone', { at: [x, 0, z], tint: t }); if (q < 2) for (let j = 0; j < 9; j++) { const b = j * TAU / 3 + .4, y = 6.7 + j * .19, r = lerp(.4, .1, (y - 6.4) / 2.3); s.add(thorn([x + sin(b) * r, y, z + cos(b) * r], [sin(b), .4, cos(b)], [0, .8, 0], .24, .05, 1), 'stone', { tint: t }); } } }
  // the spire: eight sides, turning a little as it rises, thorns up every edge
  const rows = [18, 8, 5][q], top = 19.2, y0 = H + .34, rad = v => lerp(2.62, .1, v ** .94), twist = v => v * .95, off = v => .34 * v * v, ringAt = v => [rad(v) - 1, lerp(y0, top, v), off(v), -off(v) * .5];
  const R8 = octagon(1, 8), list = Array.from({ length: rows + 1 }, (_, k) => ringAt(k / rows)).map(r => [0, r[1], r[2], r[3], 1 + r[0]]);
  const body = post(R8, list, { cap: false, turn: k => twist(k / rows), hard: 25 }); for (let k = 0; k < body.uv.length; k += 2) body.uv[k] *= 1.9; s.add(body, 'slate', { tint: (...v) => mul(sl(...v), .86 + .28 * noise(floor(v[1] * 1.6), floor(atan2(v[0], v[2]) * 2), 3, 9)) });
  s.add(post(octagon(2.84), [[0, H + .2], [0, H + .4], [-.2, H + .5]], { cap: false }), 'stone', { tint: t });
  for (let j = 0; j < [13, 7, 0][q]; j++) for (let k = 0; k < 8; k++) { const v = (j + (k * 3 % 8) / 8 + .1) / [13, 7, 0][q] * .93, a = PI / 8 + k * PI / 4 + twist(v), r = rad(v); s.add(thorn([sin(a) * r + off(v), lerp(y0, top, v), cos(a) * r - off(v) * .5], [sin(a) * .8, .5, cos(a) * .8], [0, .9, 0], lerp(.5, .26, v), lerp(.075, .035, v), 1), 'stone', { tint: t }); }
  // two gabled lights in it, one still burning
  if (q < 2) for (const [v, k, glow] of [[.12, 0, .5], [.12, 5, 0], [.38, 6, .42]]) { const a = k * PI / 4 + twist(v), r = rad(v) * cos(PI / 8), o = at(sin(a) * (r - .08) + off(v), lerp(y0, top, v), cos(a) * (r - .08), [0, a, 0]); s.add(run(arch(.3, .7, .45, q ? 2 : 4, 0), order(0, .13, .62, 1), {}), 'stone', { ...o, tint: t }); const g = mesh(); tile(g, outline(arch(.3, .7, .45, 3, 0)).map(p => [p[0], p[1], .24]), [1, 1, 1]); s.add(g, 'wax', { ...o, tint: glow ? paint('wax', GLASS.amber) : [.02, .02, .02], glow }); }
  // and a hand on its point
  s.add(hand([240, 90, 26][q], .3, 2), 'stone', { ...at(off(1), top - .12, -off(1) * .5, [0, .6, .1], .95), tint: t });
  return s;
});

// The stone cage of a spire, broken off and driven into the ground aslant: eight ribs, pointed arches between them.
parts.spire_lean = () => levels(q => {
  const c = new Shape(), t = stone({ seed: 113, foot: 0, lime: .8 }), H = 14.6, R0 = 2.35, tilt = .2, n = [3, 2, 1][q], r = y => lerp(R0, .16, y / H), P = (k, y) => { const a = PI / 8 + k * PI / 4; return [sin(a) * r(y), y, cos(a) * r(y)]; };
  const tint = (x, y, z, ...m) => { const f = t(x, y, z, ...m), w = y * cos(tilt); return mix(mix(f, CLAY.map((v, k) => v / MEAN.stone[k]), .8 * smooth(1.8, .6, w)), DAMP.map((v, k) => v / MEAN.stone[k]), .7 * smooth(.8, .1, w)); };
  const tops = [14.6, 14.6, 14.6, 9.4, 7.2, 10.8, 14.6, 14.6];
  for (let k = 0; k < 8; k++) { const y1 = tops[k], N = [7, 4, 2][q], w = y => lerp(.2, .07, y / H); c.add(tube(Array.from({ length: N + 1 }, (_, j) => { const y = lerp(0, y1, j / N); return [...P(k, y), w(y)]; }), q ? 4 : 5, { cap: y1 < H }), 'stone', { tint }); for (let j = 0; j < [11, 4, 0][q]; j++) { const y = (j + .7) * H / [11, 4, 1][q]; if (y > y1 - .2) break; const p = P(k, y), a = PI / 8 + k * PI / 4; c.add(thorn(p, [sin(a) * .9, .3, cos(a) * .9], [0, .9, 0], lerp(.5, .2, y / H), .07, 1), 'stone', { tint }); } }
  // storeys of arches between the ribs, lower ones wide, upper ones narrow; the broken side has lost most of its own
  const LV = [0, 3.1, 5.8, 8.1, 10.1, 11.8, 13.2]; for (let j = 0; j < LV.length - 1; j++) for (let k = 0; k < 8; k++) {
    const y0 = LV[j], y1 = LV[j + 1], e = (k + 1) % 8; if (y1 > tops[k] || y1 > tops[e] || (k * 5 + j * 3) % 13 === 4) continue; const a = P(k, lerp(y0, y1, .45)), b = P(e, lerp(y0, y1, .45)), top = [0, 1, 2].map(i => (P(k, y1 - .1)[i] + P(e, y1 - .1)[i]) / 2), w = lerp(.12, .05, y0 / H);
    const side = p => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, h = .28 * (y1 - y0) * u * (1 - u) * 1.6; return [lerp(p[0], top[0], u), lerp(p[1], top[1], u) + h, lerp(p[2], top[2], u), w]; }); for (const p of [a, b]) c.add(tube(side(p), q ? 3 : 4, { cap: false }), 'stone', { tint });
    if (q < 2 && j < 4) { c.add(tube([[...top, w * .9], [...[0, 1, 2].map(i => (P(k, y1 + .9)[i] + P(e, y1 + .9)[i]) / 2), .01]], 3, { cap: false }), 'stone', { tint }); }
  }
  c.add(lathe([[.12, H - .5], [.26, H - .3], [.3, H - .1], [.2, H + .06], [.1, H + .1]], [8, 5, 4][q]), 'stone', { tint }); c.add(run(ring(.3, [10, 6, 4][q], 0, H + .42).reverse(), bar(.09, .13, q ? 2 : 0), { closed: true }), 'stone', { tint });
  const s = new Shape(); s.join(c, { at: [-1.25, -.5, 0], rot: [0, 0, -tilt] });
  for (let k = 0; k < [7, 4, 2][q]; k++) { const a = k * .9 + .3; s.add(lump(1 - k * .06, .7, .8, k + 11, .3), 'stone', { ...at(-1.0 + sin(a) * 1.85, -.12, cos(a) * 1.85, [.2, a, .3 * sin(k)]), tint: stone({ seed: 5, foot: .9 }) }); }
  return s;
});

/* ---------------------------------------------------------------- portal, buttress, rose */
// A portal cut out of its church: four orders of arch stepping in, saints without faces sitting in the bend of them and
// standing along the jambs, a gable over it with an eye. One walks through (2.8 m wide), and comes out nowhere.
parts.portal_saints = () => levels(q => {
  const s = new Shape(), t = FOOT({ seed: 127, foot: 1.4, streak: .8 }), n = [9, 5, 3][q], a = 1.42, spring = 3.6, rise = 2.1, m = mesh(), k = [0, 1, 2, 3], step = .42, X = 3.62;
  // each order: jamb and arch in one line, a little further forward and wider than the last
  for (const i of q > 1 ? [0, 3] : k) { const b = a + i * step, z = -.62 + i * .42; s.add(run(arch(b, spring, rise + i * step * .85, n, .4), order(0, step + .02, .5, q), { z, ends: false }), 'stone', { tint: (...v) => mul(t(...v), .84 + i * .06) }); }
  // (what they stand on, in steps with them)
  for (const e of [-1, 1]) for (const i of q > 1 ? [1.5] : k) s.add(box(q > 1 ? step * 4 : step + .06, .46, .58, q ? 0 : .03), 'stone', { ...at(e * (a + (i + .5) * step), -.03, -.62 + i * .42), tint: (...v) => mul(t(...v), .86 + i * .05) });
  const out = a + 4 * step, top = x => 8.7 - abs(x) * .78 + (x > 1.6 ? -1.5 : 0) + noise(x * 2, 1, 1, 6) * .25;
  ashlar(m, { x0: -X, x1: X, top: x => max(top(x), spring + 1.2), t: 1.9, holes: [outline(arch(out - .04, spring, rise + 4 * step * .85 - .03, [7, 3, 2][q], -.2))], q, seed: 51, course: .5, len: 1 }); s.add(m, 'stone', { tint: t });
  // (the wall's own thickness, seen in the way through)
  s.add(run(arch(out - .06, spring, rise + 4 * step * .85 - .05, n, 0), [[0, -.95], [.02, -.95], [.02, .95], [0, .95]], { skip: [0, 1, 2], ends: false }), 'stone', { tint: (...v) => mul(t(...v), .8) });
  // saints along the jambs, and in the bend of the second and fourth order
  const big = small([270, 90, 34][q], 3), tiny = q ? null : small(84, 5); for (const e of [-1, 1]) for (const i of q > 1 ? [1] : [1, 2, 3]) { const x = e * (a + (i + .3) * step), z = -.42 + i * .42; s.add(big, 'stone', { ...at(x, 1.28, z, [0, -e * .7, 0], [.8, .84, .8]), tint: t }); s.add(post(octagon(.24, q ? 5 : 8), [[-.12, .88], [0, 1.18], [0, 1.28]], {}), 'stone', { at: [x, 0, z], tint: t }); s.add(post(octagon(.25, q ? 5 : 7), [[0, 3.36], [.04, 3.5], [-.16, 3.72]], {}), 'stone', { at: [x, 0, z], tint: t }); }
  if (q < 2) for (const [i, c] of [[1, 8], [3, 12]]) { const r = arch(a + (i + .5) * step, spring, rise + (i + .5) * step * .85, 24); for (let j = 0; j < c; j++) { if ((i * 7 + j) % 9 === 5) continue; const f = (j + .5) / c * 48, p = r[round(f)], d = r[min(48, round(f) + 1)], b = r[max(0, round(f) - 1)], g = atan2(d[1] - b[1], d[0] - b[0]); s.add(q ? box(.3, .62, .3) : tiny, 'stone', { ...at(p[0], p[1], -.3 + i * .42, [0, 0, j < c / 2 ? g - PI / 2 : g + PI / 2], q ? 1 : [.36, .32, .36]), tint: t }); } }
  // the eye in the gable, a ring for its pupil, tears run down from it
  const y = 7.35; s.add(run(eye(-.1, y, 1.7, .8, [6, 4, 2][q]), order(-.05, .13, .3, 1), { closed: true, z: .98 }), 'stone', { tint: t }); { const g = mesh(); tile(g, eye(-.1, y, 1.66, .78, 5).reverse().map(p => [p[0], p[1], .985]).reverse(), [.1, .1, .1]); s.add(g, 'stone', { tint: t }); } if (q < 2) { s.add(run(ring(.2, 9, -.1, y).reverse(), bar(.1, .24, 1), { closed: true, z: .98 }), 'stone', { tint: t }); for (const [x, h] of [[-.42, 1.1], [-.05, 1.6], [.3, .8]]) s.add(tube([[x, y - .34, 1.0, .05], [x + .02, y - .34 - h * .5, .99, .035], [x, y - .34 - h, .97, .012]], 4, { cap: false }), 'stone', { tint: () => LIME.map((v, j) => v / MEAN.stone[j]) }); }
  // a pinnacle on one side, the stump of its fellow on the other; the threshold
  for (const [e, h] of [[-1, 9.4], [1, 5.9]]) { s.add(post(octagon(.48), [[.1, 0], [.1, .9], [0, 1.05], [0, h - (e < 0 ? 2.6 : 0)], ...(e < 0 ? [[.1, h - 2.5], [.1, h - 2.35], [-.05, h - 2.3], [-.46, h]] : [])], { hard: 40, top: e > 0 ? broke(5.8, .4, .3, 5, .2) : null }), 'stone', { at: [e * (X - .06), 0, .55], tint: t }); if (e < 0 && q < 2) for (let j = 0; j < 9; j++) { const b = j * TAU / 3 + .5, y0 = h - 2.1 + (j / 3 | 0) * .62, r = .38 * (h - y0) / 2.3; s.add(thorn([-X + .06 + sin(b) * r, y0, .55 + cos(b) * r], [sin(b), .4, cos(b)], [0, .8, 0], .2, .05, 1), 'stone', { tint: t }); } }
  s.add(box(2 * a + .9, .12, 2.1, q ? 0 : .03), 'stone', { ...at(0, -.03, 0), tint: t }); return s;
});

// A buttress that still leans its arch against a wall that is not there.
parts.buttress_fly = () => levels(q => {
  const s = new Shape(), t = FOOT({ seed: 131, foot: 1.6, streak: .9 }), m = mesh();
  // the pier, in three setbacks, seen from its side: narrow along z
  for (const [x0, x1, y0, y1] of [[-4.5, -2.1, 0, 2.9], [-4.3, -2.3, 2.9, 5.7], [-4.05, -2.5, 5.7, 8.2]]) { ashlar(m, { x0, x1, y0, top: () => y1 - .01, t: 1.3 - y0 * .03, q, seed: 61 + y0, course: .48, len: 1 }); const d = 1.36 - y0 * .03; if (y1 < 8) tile(m, [[x0, y1 - .05, d / 2], [x0 + .25, y1 + .28, d / 2 - .02], [x0 + .25, y1 + .28, -d / 2 + .02], [x0, y1 - .05, -d / 2]].reverse(), [1.1, 1.1, 1.1]); }
  s.add(m, 'stone', { tint: t }); s.add(box(2.7, .4, 1.6, q ? 0 : .06), 'stone', { ...at(-3.3, 0, 0), tint: t });
  s.add(post([[-.8, -.68], [-.8, .68], [.8, .68], [.8, -.68]], [[0, 8.1], [.1, 8.16], [.1, 8.32], [0, 8.36]], {}), 'stone', { at: [-3.28, 0, 0], tint: t });
  // its pinnacle, thorned
  s.add(post(octagon(.52), [[0, 8.3], [0, 9.1], [.09, 9.16], [.09, 9.28], [-.06, 9.32], [-.5, 11.4]], { cap: false, hard: 40 }), 'stone', { at: [-3.28, 0, 0], tint: t }); if (q < 2) for (let j = 0; j < 14; j++) { const b = j * TAU / 7 * 3, y = 9.5 + j * .12, r = .46 * (11.4 - y) / 2.1; s.add(thorn([-3.28 + sin(b) * r, y, cos(b) * r], [sin(b), .4, cos(b)], [0, .8, 0], .24, .05, 1), 'stone', { tint: t }); }
  // the arch: a quarter of a circle under a straight sloping coping, broken where the wall was
  const n = [9, 5, 3][q], P = Array.from({ length: n + 1 }, (_, k) => { const a = .06 + k / n * 1.32; return [-2.4 + 7.4 * (1 - cos(a)) * 1.06, 4.3 + 5.4 * sin(a)]; }), end = P[n], up = x => lerp(7.9, 10.75, (x + 2.5) / 7);
  s.add(run(P, order(-.02, .3, .56, max(q, 0)), { ends: true }), 'stone', { tint: t }); const w = mesh(); for (const e of [1, -1]) for (let k = 0; k < n; k++) { const a = P[k], b = P[k + 1], ya = min(up(a[0]), a[1] + 3.4), yb = up(b[0]); if (ya < a[1] + .2) continue; const g = .85 + (k * 7 % 5) * .06, l = [[a[0], a[1] + .1, e * .22], [b[0], b[1] + .1, e * .22], [b[0], yb, e * .22], [a[0], ya, e * .22]]; tile(w, e > 0 ? l : l.reverse(), [g, g, g], 0, k * .37); } s.add(w, 'stone', { tint: t });
  s.add(run([[-2.5, up(-2.5)], [end[0] - .1, up(end[0] - .1)]], [[-.12, -.3], [.1, -.3], [.2, 0], [.1, .3], [-.12, .3]], {}), 'stone', { tint: t }); if (q < 2) for (let k = 0; k < 5; k++) { const x = -1.6 + k * 1.15; s.add(thorn([x, up(x) + .16, 0], [-.3, .95, 0], [.9, 0, 0], .36, .07, q), 'stone', { tint: t }); }
  for (let k = 0; k < [3, 2, 0][q]; k++) s.add(lump(.42, .36, .42, k + 21, .34), 'stone', { ...at(end[0] + .02 - k * .05, lerp(end[1], up(end[0]), .18 + k * .3), 0, [.1, k, .3]), tint: t });
  return s;
});

// A rose window lying on its back in the ground, lit from beneath: seven flames turning round an eye. It is stepped on
// like paving.
parts.rose_flat = () => levels(q => {
  const c = new Shape(), t = stone({ seed: 137, foot: 0, dust: .55, lime: .7 }), n = [5, 3, 2][q], N = [28, 18, 12][q], P = bar(.17, .26, q ? 2 : 0), P2 = bar(.12, .2, q ? 2 : 0), add = (l, p = P, o = { closed: true }) => c.add(run(l, p, o), 'stone', { tint: t }), gone = [3];
  const heat = (x, y) => clamp(.18 + .34 * smooth(3.4, .4, hypot(x, y)) + .2 * smooth(1.6, .2, hypot(x - 2.2, y + 1.6)) + .16 * smooth(1.4, .2, hypot(x + 2.4, y - 1.2))) * (hypot(x + .8, y + 3) < 1 ? .15 : 1);
  // glass: rings of panes, each ring shifted; every flame's panes glow in its own colour
  const g = mesh(), glow = shine(heat), R = rng(9), rings = q > 1 ? [.5, 2.2, 4.05] : q ? [.32, 1.1, 2.1, 3.1, 4.05] : [.3, .72, 1.1, 1.6, 2.1, 2.62, 3.1, 3.58, 4.05]; pane(g, ring(4.1, N), .0, 1, LEAD, () => 0);
  for (let j = 0; j < rings.length - 1; j++) { const m = (q ? [7, 14, 14, 21] : [7, 14, 14, 21, 21, 28, 28, 35])[j], r0 = rings[j], r1 = rings[j + 1]; for (let k = 0; k < m; k++) { const s0 = (k + (j & 1) * .5) / m * TAU, s1 = s0 + TAU / m, w = floor(((s0 + r0 * .42) / TAU * 7 % 7 + 7) % 7), u = R(), col = u < .06 ? GLASS.hollow : j < 1 ? GLASS.pale : [GLASS.amber, GLASS.deep, GLASS.honey, GLASS.amber, GLASS.deep, GLASS.bottle, GLASS.honey][w], p = shrink([[cos(s0) * r0, sin(s0) * r0], [cos(s0) * r1, sin(s0) * r1], [cos(s1) * r1, sin(s1) * r1], [cos(s1) * r0, sin(s1) * r0]], q ? .01 : .018); if (p) pane(g, p, .012, 1, mul(col, .75 + u * .5), glow); } }
  if (q < 2) pane(g, ring(.27, 9), .02, 1, GLASS.hollow, () => 0); c.add(g, 'wax');
  c.add(run(ring(4.12, N).reverse(), [[0, -.1], [.32, -.1], [.38, .06], [.38, .2], [.26, .27], [.08, .2], [0, .1]], { closed: true, z: .02 }), 'stone', { tint: t });
  if (!q) for (let k = 0; k < 28; k++) { if (k % 9 === 4) continue; const a = (k + .5) / 28 * TAU; c.add(thorn([cos(a) * 4.48, sin(a) * 4.48, .1], [cos(a), sin(a), .1], [0, 0, .6], .2, .07, 1), 'stone', { tint: t }); }
  add(ring(.36, [12, 7, 5][q]).reverse(), P2); add(ring(1.08, [21, 14, 7][q]).reverse());
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, D = (r, b) => [cos(a + b) * r, sin(a + b) * r]; if (gone.includes(k)) { add(bow(D(1.1, .1), D(2.1, .52), .16, 3), P, {}); continue; } const l = q > 1 ? null : tongue(D(3.72, .78), D(1.12, .02), .5, .3, n); if (l) add(l.reverse()); else add([D(1.1, .05), D(2.6, .3), D(3.9, .75)], P, {}); if (q < 2 && k !== 5) add(ring(.33, [9, 6][q], ...D(3.62, 1.17)).reverse(), P2); }
  // rubble that came down with it
  const s = new Shape(); s.join(c, { rot: [-PI / 2, 0, 0], at: [0, .05, 0] }); if (q < 2) for (const [x, z, k] of [[-.9, 3.1, 1], [-1.5, 2.6, 2], [3.4, 2.3, 3]]) s.add(lump(.5, .24, .42, k), 'stone', { ...at(x, .04, z, [.1, k, .12]), tint: t });
  return s;
});

/* ---------------------------------------------------------------- the church on its side */
// It came to rest on its north wall: what was its floor is a wall now, with the pews still on it; what was its vault
// stands on the right like the inside of a hull. x: from the old floor (left) to the ridge of the vault; its west front
// looks to +z, and one goes in through the rose.
const place = (m, X, Y, Z, O) => { const T = (v, k, o) => X[k] * v[0] + Y[k] * v[1] + Z[k] * v[2] + (o ? O[k] : 0), r = { ...m, p: [], n: [] }; for (let v = 0; v < m.p.length; v += 3) { const p = m.p.slice(v, v + 3), n = m.n.slice(v, v + 3); r.p.push(T(p, 0, 1), T(p, 1, 1), T(p, 2, 1)); r.n.push(T(n, 0), T(n, 1), T(n, 2)); } return r; };
const LOW = 2.6;                                             // metres from the ground to the middle line of the old nave
parts.tipped_front = () => levels(q => {
  const c = new Shape(), t = stone({ seed: 141, foot: 0, streak: 0, lime: .3, dust: .3 }), m = mesh(), n = [7, 4, 2][q], gable = x => 14.3 - abs(x + .2) * 1.25 + noise(x * 1.9, 2, 2, 4) * .35, C = 7, R = 3.2;
  // stood upright: x across the front, y up it; then turned on its side
  const rose = ring(R + .1, [20, 12, 8][q], 0, C), door = outline(arch(1.02, 1.3, 1.2, [4, 3, 2][q], -.1)); ashlar(m, { x0: -5.5, x1: 2.75, top: gable, t: 1.3, holes: [rose, door], q: min(q, 1), seed: 71, course: .55, len: 1.15 });
  c.add(m, 'stone', { tint: t }); const arc = Array.from({ length: [22, 13, 9][q] }, (_, k, N = [21, 12, 8][q]) => { const a = lerp(PI * 1.78, PI * .22, k / N); return [cos(a) * R, C + sin(a) * R]; });
  c.add(run(arc, order(-.02, .55, 1.5, q), { ends: false, skip: HIDE[q] }), 'stone', { tint: t }); c.add(run(arch(.9, 1.3, 1.05, n, 0), order(0, .3, 1.5, max(1, q)), {}), 'stone', { tint: t }); { const g = mesh(); for (const e of [1, -1]) tile(g, (e > 0 ? x => x : x => x.slice().reverse())(outline(arch(.9, 1.3, 1.05, 4, 0)).map(p => [p[0], p[1], e * .1])), [1.1, 1.05, 1]); c.add(g, 'planks', { tint: wood(4) }); }
  // what is left of the tracery: broken flames round the upper rim, a few panes in them
  const g = mesh(), glow = () => .34; for (let k = 0; k < 6; k++) { const a = PI * .62 + k * .33, D = (r, b) => [cos(a + b) * r, C + sin(a + b) * r], long = [1.2, .7, 1.5, .5, 1.1, .8][k]; c.add(run(bow(D(R + .05, 0), D(R - long, .24), .12, q ? 2 : 4), bar(.16, .3, q ? 2 : 0), { size: v => 1 - .4 * v }), 'stone', { tint: t }); if (q < 2) { const p = [D(R, .02), D(R, .3), D(R - long * .55, .25), D(R - long * .6, .14)]; const f = area(p) > 0 ? p : p.slice().reverse(); for (const e of [1, -1]) pane(g, f, .02, e, [GLASS.amber, GLASS.honey, GLASS.deep][k % 3], glow); } } if (g.p.length) c.add(g, 'wax');
  // strings, a buttress along what is now its top, a coping of thorns up the gable
  for (const e of [1, -1]) c.add(run([[-5.6, 3.25], [-1.6, 3.25]], [[-.1, -.1], [.1, -.1], [.1, .1], [0, .18], [-.1, .1]].map(p => [p[0], p[1] * e])[e > 0 ? 'slice' : 'reverse'](), { z: e * .66 }), 'stone', { tint: t });
  c.add(split(box(.95, 7, .8, q ? 0 : .05), q ? 9 : 1.2), 'stone', { ...at(-4.9, 0, 1), tint: t }); c.add(warp(box(.95, .8, .8, 0), (x, y, w) => [x, y * (w > 0 ? .1 : 1), w], 20), 'stone', { ...at(-4.9, 7, 1), tint: t });
  if (!q) for (let k = 0; k < 8; k++) { const x = -5 + k * .85; c.add(thorn([x, gable(x) - .1, 0], [-.4, .9, 0], [.7, .6, 0], .55, .11, q), 'stone', { tint: t }); }
  const s = new Shape(), d = stone({ seed: 9, foot: 1, streak: .7, lime: .5 }); for (const [l, G] of c.groups) s.add({ ...place(G, [0, -1, 0], [1, 0, 0], [0, 0, 1], [-C, LOW, 0]), uv: G.uv.map(v => v * TILE[l]), c: G.c, w: G.w }, l, { tint: l === 'stone' ? (x, y, z, nx, ny, nz) => { const f = d(x, y, z, nx, ny, nz), w = f.map((v, j) => v * MEAN.stone[j] / PALE[j]); return w.map(v => clamp(v * 1.05, .12, 1.25)); } : [1, 1, 1] });
  const G = s.groups.get('stone'), keep = []; for (let k = 0; k < G.i.length; k += 3) if (max(G.p[G.i[k] * 3 + 1], G.p[G.i[k + 1] * 3 + 1], G.p[G.i[k + 2] * 3 + 1]) > .02) keep.push(G.i[k], G.i[k + 1], G.i[k + 2]); G.i = keep; s.groups.set('stone', compact(G));
  for (const [x, z, k] of [[-2.9, 1.2, 1], [3.1, 1.3, 2], [3.6, .9, 3], [-3.5, 1.4, 4], [2.9, -1.2, 5], [-2.8, -1.2, 6]].slice(0, [6, 4, 2][q])) s.add(lump(1, .8, .9, k, .3), 'stone', { ...at(x, -.1, z, [.2, k, .2]), tint: d }); return s;
});
parts.tipped_bay = () => levels(q => {
  const s = new Shape(), t = stone({ seed: 151, foot: 1.2, streak: .7, lime: .7, dust: .5 }), D = 6, F = -6, T = LOW + 4.8, n = [8, 5, 3][q];
  // the old floor, paved, now the left wall; six metres of it
  const m = mesh(); ashlar(m, { x0: -D / 2, x1: D / 2, y0: -.1, top: () => T + .5, t: .5, course: .95, len: .95, joint: .02, q, seed: 81, jut: 0 }); s.add(place(m, [0, 0, -1], [0, 1, 0], [1, 0, 0], [F - .25, 0, 0]), 'stone', { tint: t });
  // its pews, still fast to it
  const w = wood(21), pew = new Shape(); for (const [y, z, h, d] of [[.42, .03, .05, .4], [.5, -.24, .48, .045]]) pew.add(box(3, h, d, 0, { along: [1, 0, 0] }), 'planks', { ...at(0, y, z), tint: w }); for (const e of [-1.5, 1.5]) pew.add(q > 1 ? box(.07, .9, .5) : extrude([[-.28, 0], [.26, 0], [.26, .5], [0, .6], [-.16, .82], [-.24, 1.02], [-.3, .8]], .07), 'planks', { ...at(e, 0, 0, q > 1 ? [0, 0, 0] : [0, -PI / 2, 0]), tint: w });
  for (let k = 0; k < 4; k++) for (const [y, on] of [[2, k !== 2], [5.7, k !== 1]]) if (on && (q < 2 || k & 1)) s.join(pew, { at: [F, y, -2.2 + k * 1.45], rot: [0, 0, -PI / 2 + (k === 3 && y > 5 ? -.12 : 0)] });
  // the old south wall, overhead now, with its window: one looks up through it
  const c = mesh(), win = outline(arch(.95, 6.1, 1.5, [6, 4, 2][q], 2.4)); ashlar(c, { x0: -D / 2, x1: D / 2, top: () => 7.1, t: .8, holes: [win], q, seed: 83, course: .55, len: 1.1 }); s.add(place(c, [0, 0, 1], [1, 0, 0], [0, 1, 0], [F, T + .4, 0]), 'stone', { tint: t });
  const reveal = new Shape(); reveal.add(run(arch(.86, 6.1, 1.36, n, 2.4), order(0, .2, .95, max(q, 1)), {}), 'stone', { tint: [1, 1, 1] }); if (q < 2) { reveal.add(run([[0, 2.4], [0, 5.6]], bar(.11, .24, 1), {}), 'stone', { tint: [1, 1, 1] }); for (const e of [-1, 1]) reveal.add(run(arch(.43, 5.5, .7, q ? 2 : 4, null, e * .43), bar(.1, .22, 1), {}), 'stone', { tint: [1, 1, 1] }); } const G = reveal.groups.get('stone'); s.add(place({ ...G, uv: G.uv.map(v => v * TILE.stone) }, [0, 0, 1], [1, 0, 0], [0, 1, 0], [F, T + .4, 0]), 'stone', { tint: t });
  // the vault: courses bent round its two halves, a piece gone; under it ribs, five that meet like the fingers of a hand
  const a = 4.8, h = 5, r = (a * a + h * h) / (2 * a), full = asin(h / r), L = full * r, bend = (v, o) => { const g = v / r; return [1 + sin(g) * (r + o), T - r + cos(g) * (r + o)]; };
  const half = (y0, sd, holes) => { const b = mesh(); ashlar(b, { x0: -D / 2, x1: D / 2, y0, top: () => L + .1, t: .34, holes, q, seed: sd, course: .55, len: 1.2, stub: true }); return b; };
  const up = half(0, 85, [outline([[-1.9, 2.2], [-.6, 3.4], [.7, 3.1], [1.2, 1.9], [.3, .9], [-1.2, 1]])]), bent = (b, flip) => { const o = { ...b, p: [], n: [] }; for (let v = 0; v < b.p.length; v += 3) { const [x, y] = bend(b.p[v + 1], b.p[v + 2] + .17), g = b.p[v + 1] / r, ny = b.n[v + 1], nz = b.n[v + 2], X = cos(g) * ny + sin(g) * nz, Y = -sin(g) * ny + cos(g) * nz; o.p.push(x, flip ? 2 * LOW - y : y, b.p[v]); o.n.push(X, flip ? -Y : Y, b.n[v]); } if (!flip) return o; o.i = o.i.slice(); for (let k = 0; k < o.i.length; k += 3) [o.i[k + 1], o.i[k + 2]] = [o.i[k + 2], o.i[k + 1]]; return o; };
  s.add(bent(up, false), 'stone', { tint: t }); s.add(bent(half(4.7, 87, []), true), 'stone', { tint: t });
  const rib = (z0, z1, w, halves = [1, -1]) => { const N = [9, 5, 3][q]; for (const f of halves) { const l = []; for (let k = 0; k <= N; k++) { const v = k / N * L, [x, y] = bend(v, -.14); if (f < 0 && 2 * LOW - y < -.4) continue; l.push([x, f > 0 ? y : 2 * LOW - y, lerp(z0, z1, k / N), w]); } s.add(tube(l, [6, 4, 3][q], { cap: false }), 'stone', { tint: t }); } }; rib(-D / 2 + .12, -D / 2 + .12, .24); rib(-D / 2 + .2, 0, .15, [1]); rib(.35, 0, .13, [1]); rib(D / 2, 0, .15, [1]); rib(-1.7, 0, .15, [-1]); rib(2.1, 0, .15, [-1]);
  s.add(post(octagon(.4), [[-.16, -.3], [0, -.1], [0, .12], [-.2, .3]], {}), 'stone', { at: [6 - .28, LOW, 0], rot: [0, 0, PI / 2], tint: t });
  // the shafts of the nave's pier, lying along the ceiling to the spring of the vault
  for (const k of q > 1 ? [0] : [-1, 0, 1]) s.add(tube([[F + .1, T + .02 - (k ? 0 : .1), -D / 2 + .12 + k * .24, k ? .11 : .17], [1.1, T + .02 - (k ? 0 : .1), -D / 2 + .12 + k * .24, k ? .11 : .17]], [7, 5, 4][q], { cap: false }), 'stone', { tint: t }); s.add(post(cluster(5, .3, .13, max(q, 1)), CAPITAL(.5, .9, q)), 'stone', { at: [.6, T, -D / 2 + .12], rot: [0, 0, -PI / 2], tint: t });
  return s;
});
await build(parts);
