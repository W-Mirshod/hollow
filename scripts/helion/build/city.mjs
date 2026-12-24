// The Hollow: the houses of Helion's Pilgrims' Quarter. White lime over pale rubble, three to five floors, dried out after
// the sea: thick walls with soft edges, small deep windows set without order, terraces behind parapets, wooden boxes.
//
//   /home/user/helion-tools/build city [name ...]        names may end in *
//
// How a house is made. It is a stack of storeys ("tiers"): rectangles that stand on each other, flush, set back or jutting
// out. Every side of a tier is one flat sheet of plaster with its holes cut out exactly (mosaic: a triangulation that takes
// any outline and any points), so that triangles go where there is something to see: into deep reveals, not into bare wall.
// Corners are cut off narrowly and their normals run round, which reads as a hand-smeared soft edge for two triangles.
// Stains are laid on last, as thin skins whose rims take the wall's own shaded colour, so that no edge of them shows.
// Every maker takes q, the level of detail: 0 near, 1 middle (openings are painted flat), 2 far (plain blocks).
// What is solid stands in public/helion/parts-city.js: keep the two in step.
import fs from 'node:fs';
import { Shape, box, lathe, tube, carve, S, normals, put, rng, noise, fbm, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

/* ---------------------------------------------------------------- small tools */
const abs = Math.abs, max = Math.max, min = Math.min, sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const into = (c, to, k) => { for (let j = 0; j < 3; j++) c[j] += (to[j] - c[j]) * k; return c; }, tone = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lods = make => [0, 1, 2].map(make);
const pen = () => ({ p: [], n: [], uv: [], i: [], c: [] });
const dab = (m, p, n, uv, c = [1, 1, 1]) => { m.p.push(...p); m.n.push(...n); m.uv.push(...uv); m.c.push(c[0], c[1], c[2], c[3] || 0); return m.p.length / 3 - 1; };
// A flat piece from its corners in order round it, turned to look along `want`. ns, cs: a normal, a colour a corner.
// uv: how the texture lies (metres), else laid flat with v up.
function quad(m, pts, want, { ns = null, cs = null, c = [1, 1, 1], uv = null, k = 1, shift = 0, along = null } = {}) {
  let id = pts.map((_, j) => j), f = [0, 0, 0]; for (let j = 2; j < pts.length; j++) f = add(f, cross(sub(pts[j - 1], pts[0]), sub(pts[j], pts[0])));
  if (Math.hypot(...f) < 1e-7) return; const n = unit(f), back = dot(n, want) < 0, N = back ? n.map(v => -v) : n; if (back) id.reverse();
  const V = along && abs(dot(along, N)) < .8 ? along : abs(N[1]) > .8 ? [0, 0, -1] : [0, 1, 0], U = unit(cross(V, N)), W = cross(N, U);
  const at = id.map(j => dab(m, pts[j], ns ? ns[j] : N, uv ? uv[j] : [(dot(pts[j], U) + shift) * k, dot(pts[j], W) * k], cs ? cs[j] : c));
  for (let j = 2; j < at.length; j++) if (Math.hypot(...cross(sub(pts[id[j - 1]], pts[id[0]]), sub(pts[id[j]], pts[id[0]]))) > 1e-8) m.i.push(at[0], at[j - 1], at[j]);
}
// A block given by a frame of reference (map: u right, v up, w out), its back and whatever `skip` names left out.
function block(m, map, u0, u1, v0, v1, w0, w1, { skip = 'k', c, k = 1, taper = 0, grain = '' } = {}) {
  const P = (u, v, w) => map(u, v, w), o = map(0, 0, 0), U = sub(map(1, 0, 0), o), V = sub(map(0, 1, 0), o), N = sub(map(0, 0, 1), o), neg = a => a.map(v => -v), t = taper, along = grain && unit({ u: U, v: V, w: N }[grain]);
  const F = { f: [[P(u0 + t, v0, w1), P(u1 - t, v0, w1), P(u1, v1, w1), P(u0, v1, w1)], N], k: [[P(u0 + t, v0, w0), P(u1 - t, v0, w0), P(u1, v1, w0), P(u0, v1, w0)], neg(N)], t: [[P(u0, v1, w0), P(u1, v1, w0), P(u1, v1, w1), P(u0, v1, w1)], V], b: [[P(u0 + t, v0, w0), P(u1 - t, v0, w0), P(u1 - t, v0, w1), P(u0 + t, v0, w1)], neg(V)], l: [[P(u0 + t, v0, w0), P(u0 + t, v0, w1), P(u0, v1, w1), P(u0, v1, w0)], neg(U)], r: [[P(u1 - t, v0, w0), P(u1 - t, v0, w1), P(u1, v1, w1), P(u1, v1, w0)], U] };
  for (const [name, [pts, want]] of Object.entries(F)) if (!skip.includes(name)) quad(m, pts, want, { c, k, along });
}
const flat = (x = 0, z = 0, yaw = 0, y = 0) => { const c = cos(yaw), e = sin(yaw); return (u, v, w) => [x + c * u + e * w, y + v, z - e * u + c * w]; };

/* ---------------------------------------------------------------- mosaic: triangles over a flat outline with holes
   Delaunay, then every edge of every loop is forced in by turning the edges that lie across it (Sloan). loops: closed
   lists of [u, v], the outline and its holes in any order and sense; free: more points to use. -> { pts, tris (anticlockwise) } */
function mosaic(loops, free = []) {
  const pts = [], at = new Map(), id = p => { const k = Math.round(p[0] * 2e3) + ',' + Math.round(p[1] * 2e3); let j = at.get(k); if (j === undefined) { at.set(k, j = pts.length); pts.push([p[0], p[1]]); } return j; };
  const rings = loops.map(l => l.map(id)); free.forEach(id);
  const n = pts.length, X = pts.map((p, j) => [p[0] + (((j * 7919) % 101) / 101 - .5) * 2e-5, p[1] + (((j * 5087) % 103) / 103 - .5) * 2e-5]); X.push([-900, -700], [1000, -700], [20, 1500]);
  const ori = (a, b, c) => (X[b][0] - X[a][0]) * (X[c][1] - X[a][1]) - (X[b][1] - X[a][1]) * (X[c][0] - X[a][0]);
  const inside = ([a, b, c], p) => { const ax = X[a][0] - X[p][0], ay = X[a][1] - X[p][1], bx = X[b][0] - X[p][0], by = X[b][1] - X[p][1], cx = X[c][0] - X[p][0], cy = X[c][1] - X[p][1]; return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0; };
  let tris = [[n, n + 1, n + 2]];
  for (let p = 0; p < n; p++) {
    const keep = [], rim = new Map(); for (const t of tris) if (inside(t, p)) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (!rim.delete(b * 4096 + a)) rim.set(a * 4096 + b, [a, b]); } else keep.push(t);
    for (const [a, b] of rim.values()) keep.push([a, b, p]); tris = keep;
  }
  const has = (a, b) => tris.findIndex(t => t[0] === a && t[1] === b || t[1] === a && t[2] === b || t[2] === a && t[0] === b), third = (t, a, b) => t.find(v => v !== a && v !== b);
  const crosses = (a, b, c, d) => a !== c && a !== d && b !== c && b !== d && ori(a, b, c) > 0 !== ori(a, b, d) > 0 && ori(c, d, a) > 0 !== ori(c, d, b) > 0;
  const fixed = new Set();
  const force = (a, b) => {
    if (has(a, b) < 0 && has(b, a) < 0) {
      const q = []; for (const t of tris) for (let k = 0; k < 3; k++) { const c = t[k], d = t[(k + 1) % 3]; if (c < d && crosses(a, b, c, d)) q.push([c, d]); }
      for (let guard = 0; q.length && guard < 4000; guard++) {
        const [c, d] = q.shift(), i = has(c, d), j = has(d, c); if (i < 0 || j < 0) continue; const p = third(tris[i], c, d), r = third(tris[j], c, d);
        if (ori(r, p, c) > 0 === ori(r, p, d) > 0 || ori(p, r, c) === 0) { q.push([c, d]); continue; }     // (not convex: later)
        tris[i] = [c, r, p]; tris[j] = [d, p, r]; if (crosses(a, b, p, r)) q.push([p, r]);
      }
    }
    fixed.add(min(a, b) * 4096 + max(a, b));
  };
  for (const r of rings) r.forEach((a, k) => {
    const b = r[(k + 1) % r.length]; if (a === b) return; const A = pts[a], B = pts[b], l = Math.hypot(B[0] - A[0], B[1] - A[1]), on = [];
    pts.forEach((p, j) => { if (j === a || j === b) return; const t = ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / l / l; if (t > 1e-4 && t < 1 - 1e-4 && abs((p[0] - A[0]) * (B[1] - A[1]) - (p[1] - A[1]) * (B[0] - A[0])) / l < 1e-3) on.push([t, j]); });
    const run = [a, ...on.sort((p, q) => p[0] - q[0]).map(v => v[1]), b]; for (let j = 1; j < run.length; j++) force(run[j - 1], run[j]);
  });
  // From outside inward: every loop crossed turns wall into hole and hole into wall.
  const side = new Map(); tris.forEach((t, i) => { for (let k = 0; k < 3; k++) side.set(t[k] * 4096 + t[(k + 1) % 3], i); });
  const depth = new Array(tris.length).fill(-1), todo = [tris.findIndex(t => t.includes(n))]; depth[todo[0]] = 0;
  while (todo.length) { const i = todo.pop(), t = tris[i]; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], j = side.get(b * 4096 + a); if (j === undefined || depth[j] >= 0) continue; depth[j] = depth[i] ^ (fixed.has(min(a, b) * 4096 + max(a, b)) ? 1 : 0); todo.push(j); } }
  const out = tris.filter((t, i) => depth[i] === 1 && max(...t) < n);
  // (it must cover exactly the outline less its holes: say so when it does not)
  const area = l => abs(l.reduce((s, p, k) => { const q = l[(k + 1) % l.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0)), box2 = l => [min(...l.map(p => p[0])), max(...l.map(p => p[0])), min(...l.map(p => p[1])), max(...l.map(p => p[1]))];
  const boxes = loops.map(box2), want = loops.reduce((s, l, i) => s + area(l) * (boxes.some((b, j) => j !== i && b[0] < boxes[i][0] + 1e-6 && b[1] > boxes[i][1] - 1e-6 && b[2] < boxes[i][2] + 1e-6 && b[3] > boxes[i][3] - 1e-6 && area(loops[j]) > area(l)) ? -1 : 1), 0), got = out.reduce((s, t) => s + area(t.map(i => pts[i])), 0); if (abs(want - got) > .02) console.warn('a wall of', process.argv.slice(2).join(' '), 'is not covered:', want.toFixed(2), 'wanted,', got.toFixed(2), 'got, near', loops[0][0].map(v => v.toFixed(2)).join(' '), 'of', loops.length, 'loops', JSON.stringify(loops.map(l => l.map(p => p.map(v => +v.toFixed(3))))).slice(0, 700));
  return { pts, tris: out };
}

/* ---------------------------------------------------------------- the palette */
const TIDE = 6.5, SPREAD = .74;                                // (the plaster's texture laid on a little large: its trowel marks repeat less)
const C = {
  lime: [1.02, 1, .965], dull: [.73, .69, .625], damp: [.56, .5, .43], line: [.36, .29, .225], salt: [1.16, 1.14, 1.11], rubble: [1.62, 1.5, 1.34],
  wood: [1.15, 1.02, .86], grey: [1.25, 1.18, 1.05], hole: [.03, .03, .034], deep: [.02, .02, .023]
};
// Lime that stood in the sea: clean above the tide line, dull and blotched below it, crusted with salt at the foot.
const lime = (base = C.lime, seed = 1, clean = 0) => (x, y, z, nx = 0, ny = 0) => {
  const c = [base[0], base[1] * 1.025, base[2] * 1.045], big = fbm(x * .32, y * .32, z * .32, seed + 40, 2), k = 1 + big * .17 + noise(x * 1.7, y * 1.7, z * 1.7, seed + 7) * .05, old = smooth(.05, .55, noise(x * .21, y * .3, z * .21, seed + 21)); for (let j = 0; j < 3; j++) c[j] *= k * (1 - old * [.03, .08, .2][j]);     // (an older coat has yellowed)
  if (!clean) {
    const low = 1 - smooth(TIDE - .25, TIDE + .15, y + .12 * noise(x * .8, 0, z * .8, seed)); into(c, C.dull, low * (.5 + .4 * smooth(-.4, .5, big)));
    into(c, C.damp, .6 * smooth(3.2, 1.2, y) * smooth(-.15, .5, noise(x * .7, y * .4, z * .7, seed + 3)));
    into(c, C.salt, .75 * (1 - smooth(.1, 1.1 + .8 * noise(x * .9, 0, z * .9, seed + 5), y)));
  }
  if (ny > .5) into(c, [.86, .82, .75], .35);                          // (dust lies on what is level)
  return c;
};
const timber = (k = 1, base = C.wood) => (x, y, z) => { const v = k * (1 + .28 * noise(x * 2.3, y * 1.1, z * 2.3, 9)), c = tone(base, v); return into(c, [1.35, 1.3, 1.2], .3 * smooth(.1, .6, noise(x * 1.3, y * 1.9, z * 1.3, 17))); };

/* ---------------------------------------------------------------- what is set into a wall
   Written as short lines, one side of a tier after another: 'w -1.6 3.9' is a window at u = -1.6 (metres right of the
   side's middle, seen from outside) with its sill 3.9 m above the ground. Kinds:
     w hole   s slats   o one leaf hanging open   c shut by boards   (.9 x 1.2 m; window_lit fits them at scale 1)
     m hole   n slats   (.6 x .8 m; window_lit at scale .667)        t a small three-cornered vent      a arched hole .9 x 1.7
     D a door of boards 1.2 x 2.2    A an open arch, dark within 1.5 x 2.6    G a loggia's arch 1.7 x 2.2    i a niche
     B a wooden box, its floor at the height given    P plaster fallen off, [across, up]    V a row of beam ends [how many, apart]
     S a spout with its long stain    L a ledge [long]    K a crack [down to]    X a doorway to walk through 1.3 x 2.35 */
const parse = t => (t || '').split(';').map(l => l.trim()).filter(Boolean).map(l => { const [kind, ...a] = l.split(/\s+/); const [u, v, p = 0, r = 0] = a.map(Number); return { kind, u, v, p, r }; });
const SIZE = { w: [.9, 1.2], s: [.9, 1.2], o: [.9, 1.2], c: [.9, 1.2], m: [.6, .8], n: [.6, .8], D: [1.2, 2.2], i: [.7, .9], W: [.9, 1.2], X: [1.3, 2.35] };
function outlineOf(o, rnd) {
  const { u, v, kind } = o, j = () => (rnd() - .5) * .05;
  if (SIZE[kind]) { const [w, h] = SIZE[kind], foot = kind === 'D' || kind === 'X'; return [[u - w / 2 + j(), v + (foot ? 0 : j())], [u + w / 2 + j(), v + (foot ? 0 : j())], [u + w / 2 + j(), v + h + j()], [u - w / 2 + j(), v + h + j()]]; }
  if (kind === 't') return [[u - .17, v], [u + .17, v], [u + j(), v + .32]];
  const arch = { a: [.9, 1.7, 4], A: [1.5, 2.6, 5], G: [1.7, 2.2, 5], Y: [2.7, 3, 6] }[kind];
  if (arch) { const [w, h, n] = arch, r = w / 2, l = [[u - r, v], [u + r, v]]; for (let k = 0; k <= n; k++) l.push([u + cos(k / n * Math.PI) * r, v + h - r + sin(k / n * Math.PI) * r]); return l; }
  if (kind === 'P') { const n = 13, l = [], a = rnd() * TAU, b = rnd() * TAU; for (let k = 0; k < n; k++) { const t = (k + rnd() * .6) / n * TAU, r = .9 + .18 * sin(t * 2 + a) + .14 * sin(t * 3 + b) + (rnd() - .5) * .28;     // (three lobes and a broken edge)
     l.push([u + cos(t) * o.p / 2 * r, v + sin(t) * o.r / 2 * r]); } return l; }
  return null;
}

// A patch of fallen plaster gives way to what is set into the wall, and to the wall's own edge: it shrinks until it is clear.
function fit(cut, loops) {
  const box2 = l => [min(...l.map(p => p[0])), max(...l.map(p => p[0])), min(...l.map(p => p[1])), max(...l.map(p => p[1]))], [a, b, c, d] = box2(loops.flat()), G = .09;
  for (const o of cut) if (o.kind === 'P') {
    const near = cut.filter(e => e !== o && e.loop).map(e => box2(e.loop)), hit = l => { const m = box2(l); return m[0] < a + G || m[1] > b - G || m[2] < c + G || m[3] > d - G || near.some(e => l.some((p, k) => { const r = l[(k + 1) % l.length]; for (let i = 0; i < 6; i++) { const u = lerp(p[0], r[0], i / 6), v = lerp(p[1], r[1], i / 6); if (u > e[0] - G && u < e[1] + G && v > e[2] - G && v < e[3] + G) return true; } return false; })); };
    for (let k = 0; k < 12 && hit(o.loop); k++) o.loop = o.loop.map(p => [o.u + (p[0] - o.u) * .9, o.v + (p[1] - o.v) * .9]);
  }
}

/* ---------------------------------------------------------------- a house in the making */
class House {
  constructor(spec, q) { Object.assign(this, { spec, q, s: new Shape(), rnd: rng(spec.seed), walls: [], late: [], windows: [], doors: [], through: [], F: [], paint: spec.paint || lime(spec.lime, spec.seed), shift: spec.seed * .73 }); }
  // One sheet of wall: f its frame { map, n, u }, loops its outline, opens what is set into it.
  wall(f, loops, opens = [], { free = [], thick = .42, paint = this.paint, soft = .1, layer = 'plaster', lift = 0 } = {}) {
    const { q, s, rnd } = this, cut = opens.map(o => ({ ...o, loop: outlineOf(o, rnd) })); fit(cut, loops); const holes = cut.filter(o => o.loop && (q === 0 || !(this.spec.plain || 'Ptimn').includes(o.kind)));
    const clear = p => holes.every(o => { const b = [min(...o.loop.map(v => v[0])), max(...o.loop.map(v => v[0])), min(...o.loop.map(v => v[1])), max(...o.loop.map(v => v[1]))]; return p[0] < b[0] - .22 || p[0] > b[1] + .22 || p[1] < b[2] - .22 || p[1] > b[3] + .22; });
    const M = mosaic([...loops, ...holes.map(o => o.loop)], free.filter(clear)), m = pen(), from = s.groups.get(layer)?.p.length / 3 || 0;
    // (the hand that smeared it left no true plane: the light wanders over it)
    const N = (x, y, z) => { const a = noise(x * .75, y * .75, z * .75, 71) * soft, b = noise(x * .75 + 9, y * .75, z * .75, 72) * soft; return unit([f.n[0] + f.u[0] * a, b, f.n[2] + f.u[2] * a]); };
    for (const [u, v] of M.pts) { const p = f.map(u, v, lift); dab(m, p, N(...p), [(dot(p, f.u) + this.shift) * SPREAD, p[1] * SPREAD]); } for (const t of M.tris) m.i.push(...t);
    s.add(m, layer, { tint: paint }); const W = { f, M, from, layer, lift }; this.walls.push(W);
    for (const o of cut) this.open(W, o, thick, paint);
    return W;
  }
  open(W, o, thick, paint) {
    const { q, s, rnd } = this, { map, n } = W.f, { kind, u, v, loop } = o, back = n.map(k => -k), up = [0, 1, 0], down = [0, -1, 0];
    const [w, h] = SIZE[kind] || (kind === 'Y' ? [2.7, 3] : [.9, 1.7]), yaw = Math.atan2(n[0], n[2]), at = map(u, v, 0), lit = 'wsocmna'.includes(kind);
    const high = v > 3 && kind !== 'D' && !'XWY'.includes(kind); if (lit && !q && kind !== 'a' && kind !== 'c') this.windows.push([...at, yaw, w / .9]); if ('DAXY'.includes(kind) && !q) this.doors.push([...at, yaw]);
    if (q === 2) return;
    if (loop && q === 1 && !(this.spec.open && 'XWY'.includes(kind))) {                                              // painted flat: a dark shape, or a wooden one
      if ((this.spec.plain || 'Ptimn').includes(kind)) return; const m = pen(), wood = 'cD'.includes(kind); quad(m, loop.map(p => map(...p, 0)), n); s.add(m, wood ? 'planks' : 'plaster', { tint: wood ? tone(C.wood, .62) : kind === 's' || kind === 'n' ? [.15, .14, .12] : tone(C.hole, .8) }); return;
    }
    if ('XWY'.includes(kind)) this.through.push({ f: W.f, loop, thick });
    if (kind === 'P') return this.scar(W, o, loop);
    if (loop) {
      const deep = kind === 't' ? .2 : kind === 'i' ? .22 : kind === 'D' ? .3 : kind === 'A' || kind === 'G' ? .9 : thick, m = pen(), b = pen(), mid = [u, v + h / 2], narrow = kind === 'A' || kind === 'G' || 'XWY'.includes(kind) ? 1 : .94, inner = loop.map(p => [mid[0] + (p[0] - mid[0]) * narrow, mid[1] + (p[1] - mid[1]) * narrow]), low = min(...loop.map(p => p[1])) + .06;
      loop.forEach((p, k) => { const e = (k + 1) % loop.length, r = loop[e]; if (p[1] + r[1] < .02 || high && p[1] < low && r[1] < low) return; quad(m, [map(...p, 0), map(...r, 0), map(...inner[e], -deep), map(...inner[k], -deep)], sub(map(...mid, 0), map((p[0] + r[0]) / 2, (p[1] + r[1]) / 2, 0)), { shift: this.shift }); });
      s.add(m, 'plaster', { tint: (...a) => tone(paint(...a), .92) });
      if (!'XWY'.includes(kind)) { quad(b, inner.map(p => map(p[0], high && p[1] < low + .1 ? p[1] - deep : p[1], -deep)), n);     // (a high window has no inner sill, which nobody sees from the lane: its dark back goes on down behind the wall)
      s.add(b, kind === 'D' ? 'planks' : 'plaster', { tint: kind === 'D' ? timber(.8) : kind === 'i' ? (...a) => tone(paint(...a), .8) : kind === 'A' || kind === 'G' ? C.deep : C.hole }); }
      const t = pen();
      if (kind === 's' || kind === 'n') {                               // slats, each leaning out a little at its top
        const k = kind === 's' ? 5 : 4, step = h / k; for (let j = 0; j < k; j++) { if (rnd() < .13) continue; const y = v + step * (j + .12), a = (rnd() < .2 ? (rnd() - .5) * .22 : (rnd() - .5) * .03); quad(t, [map(u - w / 2 - .02, y - a, -.13), map(u + w / 2 + .02, y + a, -.13), map(u + w / 2 + .02, y + a + step * .66, -.08), map(u - w / 2 - .02, y - a + step * .66, -.08)], n, { uv: [[0, 0], [0, w], [step * .66, w], [step * .66, 0]] }); }
      }
      if (kind === 'c') { block(t, map, u - w / 2 + .01, u + .0, v + .03, v + h - .02, -.16, -.09, { skip: 'klt' }); block(t, map, u + .02, u + w / 2 - .01, v + .05, v + h - .05, -.16, -.12, { skip: 'krt' }); }
      if (kind === 'o') { const e = rnd() < .5 ? 1 : -1, d = (rnd() - .5) * .14; block(t, (a, b2, c) => map(u + e * (w / 2 + .03 + a * cos(.25)), v + b2 + a * d, .03 + c + a * sin(.25)), 0, w * .5, -.04, h, 0, .045); quad(t, [map(u - e * w / 2, v + .02, -.12), map(u - e * .03, v + .02, -.12), map(u - e * .03, v + h - .04, -.12), map(u - e * w / 2, v + h - .04, -.12)], n); }
      if (kind === 'D') { block(t, map, u - .85, u + .85, v + h - .02, v + h + .2, -.05, .07, { grain: 'u' }); quad(t, [map(u - w / 2, v + h * .62, -.25), map(u + w / 2, v + h * .6, -.25), map(u + w / 2, v + h * .66, -.25), map(u - w / 2, v + h * .68, -.25)], n, { c: [.6, .6, .6] }); }
      if (t.i.length) s.add(t, 'planks', { tint: timber(1, kind === 'o' || kind === 'c' ? C.grey : C.wood) });
      // A sill for about every other window, worn thin at one end; and what ran down from it.
      if (lit && kind !== 'a' && rnd() < .55) { const l = pen(), x = w / 2 + .1; const d = .14 + rnd() * .05, F = sub(map(0, -.6, 1), map(0, 0, 0)), A = [map(u - x, v - .01, 0), map(u - x, v - .02, d), map(u - x, v - .16, .004)], B = [map(u + x, v - .01, 0), map(u + x, v - .02, d), map(u + x, v - .16, .004)]; quad(l, [A[0], B[0], B[1], A[1]], up); quad(l, [A[1], B[1], B[2], A[2]], F, { ns: [0, 0, 0, 0].map(() => unit(add(n, down, .12))) }); quad(l, A, sub(map(-1, 0, 0), map(0, 0, 0))); quad(l, B, sub(map(1, 0, 0), map(0, 0, 0))); s.add(l, 'plaster', { tint: (...a) => tone(paint(...a), 1.03) }); }
      if (lit) this.late.push(() => this.streak(W, u, v - .02, w * (.8 + rnd() * .35), .9 + rnd() * 1.9, .6 + rnd() * .4)); if (kind === 't') this.late.push(() => this.streak(W, u, v, .2, .8 + rnd(), .5));
      return;
    }
    const t = pen();
    if (kind === 'B') { boxWindow(s, map, u, v, q, rnd); this.late.push(() => this.streak(W, u, v - .35, 1.5, 2.4, .5)); }
    if (kind === 'V' && q === 0) { const k = o.p || 5, step = o.r || 1.1; for (let j = 0; j < k; j++) { const x = u + (j - (k - 1) / 2) * step + (rnd() - .5) * .16, r = .075 + rnd() * .02, out = .32 + rnd() * .3; if (rnd() < .12) continue; const y = v + (rnd() - .5) * .06; block(t, map, x - r, x + r, y - r, y + r, 0, out, { skip: 'kt', grain: 'w' }); quad(t, [map(x - r, y + r, 0), map(x + r, y + r, 0), map(x + r, y + r, out), map(x - r, y + r, out)], up); this.late.push(() => this.streak(W, x, y - r, .2, .7 + rnd() * .9, .5)); } s.add(t, 'planks', { tint: timber(.75) }); }
    if (kind === 'S' && q === 0) { block(t, (a, b, c) => map(u + a, v + b - c * .18, c), -.09, .09, -.08, .07, 0, .62); s.add(t, 'plaster', { tint: tone(C.dull, .9) }); this.late.push(() => this.streak(W, u, v - .1, .34, 3 + rnd() * 2, .85)); }
    // (a ledge: its underside slopes, as a hand with a trowel leaves it, and takes light from the ground: a level one is a black line from the lane)
    if (kind === 'L') { const x = (o.p || 2) / 2, out = sub(map(0, 0, 1), map(0, 0, 0)), E = [[0, .07], [.15, .06], [.16, -.01], [0, -.15]]; for (let j = 0; j < 3; j++) quad(t, [map(u - x, v + E[j][1], E[j][0]), map(u + x, v + E[j][1], E[j][0]), map(u + x, v + E[j + 1][1], E[j + 1][0]), map(u - x, v + E[j + 1][1], E[j + 1][0])], [up, out, add(out, down, .7)][j]); for (const e of [-1, 1]) quad(t, E.map(p => map(u + e * x, v + p[1], p[0])), sub(map(e, 0, 0), map(0, 0, 0))); s.add(t, 'plaster', { tint: (...a) => tone(paint(...a), 1.12) }); }
    if (kind === 'K' && q === 0) this.late.push(() => this.crack(W, u, v, o.p, o.r));
  }
  // Plaster fallen off: the rubble behind it, five centimetres in, under a lip of white.
  scar(W, o, loop) {
    const { map, n } = W.f, m = pen(), r = pen(), D = .06, c = [o.u, o.v], big = loop.map(p => [c[0] + (p[0] - c[0]) * 1 + Math.sign(p[0] - c[0]) * .07, c[1] + (p[1] - c[1]) + Math.sign(p[1] - c[1]) * .07]), k = .4;
    const uv = p => [(p[0] + this.shift) * k, p[1] * k], mid = dab(m, map(...c, -D), n, uv(c), [1.05, 1.05, 1.05]), id = big.map(p => dab(m, map(...p, -D), n, uv(p), [.8, .8, .8]));
    id.forEach((a, j) => m.i.push(mid, a, id[(j + 1) % id.length]));
    loop.forEach((p, j) => { const e = loop[(j + 1) % loop.length]; quad(r, [map(...p, 0), map(...e, 0), map(...e, -D), map(...p, -D)], sub(map(...c, 0), map((p[0] + e[0]) / 2, (p[1] + e[1]) / 2, 0))); });
    const dark = this.paint; this.s.add(m, 'stone', { tint: (x, y, z) => { const a = dark(x, y, z), g = 1 + .2 * noise(x * 3, y * 3, z * 3, 5), l = (a[0] + a[1] + a[2]) / 3 * g; return tone(C.rubble, l); } }); this.s.add(r, 'plaster', { tint: [1.12, 1.1, 1.05] });
  }
  // The other face of a wall `t` thick, with the holes that go right through it; and what closes its broken edges (rubble).
  // whole(p, r): which edges of the outline are no break (they stand on the ground, or meet another wall).
  behind(f, loops, t, { tint = this.paint, whole = p => p[1] < .02, rim = true, opens = [] } = {}) {
    const g = { map: (u, v, w) => f.map(-u, v, -t - w), n: f.n.map(v => -v), u: f.u.map(v => -v) }, turn = l => l.map(p => [-p[0], p[1]]), holes = this.through.filter(h => h.f === f).map(h => turn(h.loop));
    this.wall(g, [...loops.map(turn), ...holes], opens, { paint: tint, thick: .25 }); if (rim) this.rim(f, loops, t, whole); return g;
  }
  rim(f, loops, t, whole = p => p[1] < .02) {
    const m = pen(); for (const l of loops) { let area = 0; l.forEach((p, k) => { const e = l[(k + 1) % l.length]; area += p[0] * e[1] - e[0] * p[1]; }); l.forEach((p, k) => { const e = l[(k + 1) % l.length]; if (whole(p, e) && whole(e, p)) return; const o = f.map(0, 0, 0), d = sub(f.map(e[1] - p[1], p[0] - e[0], 0), o).map(v => v * Math.sign(area)); quad(m, [f.map(...p, 0), f.map(...e, 0), f.map(...e, -t), f.map(...p, -t)], d, { k: .4 }); }); }
    this.s.add(m, 'stone', { tint: (x, y, z) => tone(C.rubble, .95 + .3 * noise(x * 2, y * 2, z * 2, 5)) });
  }
  // A floor (or a roof) of rubble on beams: poly [[x, z], ...] seen from above; broken(p, r): edges that show.
  slab(poly, y, t, broken, { top = [.86, .8, .7], under = [.8, .76, .7] } = {}) {
    const { tris, pts } = mosaic([poly]), m = pen(), b = pen(), e = pen(); for (const l of tris) { quad(m, l.map(i => [pts[i][0], y, pts[i][1]]), [0, 1, 0]); quad(b, l.map(i => [pts[i][0], y - t, pts[i][1]]), [0, -1, 0]); }
    let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; }
    poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length]; if (!broken(p, q)) return; const n = [q[1] - p[1], 0, p[0] - q[0]], s = Math.sign(n[0] * ((p[0] + q[0]) / 2 - cx) + n[2] * ((p[1] + q[1]) / 2 - cz)) || 1; quad(e, [[p[0], y, p[1]], [q[0], y, q[1]], [q[0], y - t, q[1]], [p[0], y - t, p[1]]], n.map(v => v * s), { k: .4 }); });
    this.s.add(m, 'plaster', { tint: top }); this.s.add(b, 'plaster', { tint: under }); this.s.add(e, 'stone', { tint: C.rubble });
  }
  // The wall's own colour and light at a point (after shade()), or nothing where there is a hole.
  sample(W, u, v) {
    const g = this.s.groups.get(W.layer), { pts, tris } = W.M;
    for (const t of tris) { const [a, b, c] = t.map(i => pts[i]), d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (abs(d) < 1e-9) continue; const k = ((u - a[0]) * (c[1] - a[1]) - (v - a[1]) * (c[0] - a[0])) / d, l = ((b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0])) / d; if (k < -1e-3 || l < -1e-3 || k + l > 1.001) continue;
      const mix = (arr, w, j) => arr[(W.from + t[0]) * w + j] * (1 - k - l) + arr[(W.from + t[1]) * w + j] * k + arr[(W.from + t[2]) * w + j] * l; return { c: [0, 1, 2].map(j => mix(g.c, 4, j)), n: unit([0, 1, 2].map(j => mix(g.n, 3, j))) }; }
    return null;
  }
  // A skin over the wall: rows of [u, v, how much]; nothing where any of it would hang over a hole.
  skin(W, rows, col, lift = .018) {
    for (let r = 1; r < rows.length; r++) for (let i = 0; i <= 4; i++) for (let h = 0; h <= 4; h++) { const at = l => { const [a, b] = [l[0], l[l.length - 1]]; return [lerp(a[0], b[0], i / 4), lerp(a[1], b[1], i / 4)]; }, a = at(rows[r - 1]), b = at(rows[r]); if (!this.sample(W, lerp(a[0], b[0], h / 4), lerp(a[1], b[1], h / 4))) return false; }
    const m = pen(), ids = []; for (const r of rows) { const l = []; for (const [u, v, k] of r) { const a = this.sample(W, u, v); if (!a) return false; const p = W.f.map(u, v, W.lift + (k ? lift : lift * .35)); l.push(dab(m, p, a.n, [(dot(p, W.f.u) + this.shift) * SPREAD, p[1] * SPREAD], a.c.map((c, j) => c * lerp(1, col[j], k)))); } ids.push(l); }
    for (let r = 1; r < ids.length; r++) { const a = ids[r - 1], b = ids[r]; for (let k = 1; k < max(a.length, b.length); k++) { const a0 = a[min(k - 1, a.length - 1)], a1 = a[min(k, a.length - 1)], b0 = b[min(k - 1, b.length - 1)], b1 = b[min(k, b.length - 1)]; if (b0 !== b1) m.i.push(a0, b0, b1); if (a0 !== a1) m.i.push(a0, b1, a1); } }
    this.s.add(m, W.layer); return true;
  }
  streak(W, u, v, w, long, k) {
    const f = .5 + this.rnd() * .5, x = w / 2, a = x * .7; for (const l of [long, long * .55, long * .3]) if (this.skin(W, [[[u - x, v, 0], [u - a, v, k], [u + a, v, k], [u + x, v, 0]], [[u - a * .8, v - l * f, 0], [u + a * .8, v - l * (1.5 - f), 0]]], [.42, .335, .26])) return;
  }
  // A crack from (u, v) down to v = to, wandering, a finger wide.
  crack(W, u, v, to, wide = .05) {
    const n = 6; let x = u; const rows = []; for (let k = 0; k <= n; k++) { const y = lerp(v, to, k / n), w = wide * (k === 0 || k === n ? .2 : .6 + this.rnd() * .7); rows.push([[x - w, y, 1], [x + w, y + .03, 1]]); x += (this.rnd() - .5) * .8; }
    for (let k = 1; k < rows.length; k++) this.skin(W, [rows[k - 1], rows[k]], [.09, .085, .08], .021);
  }

  /* ---------- a tier: [x0, x1, z0, z1], from y0 to the top of its parapet ---------- */
  tier(T, k) {
    const { q, spec, s } = this, [x0, x1, z0, z1] = T.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = q ? 0 : T.soft ?? .26, para = T.para ?? .85, floor = T.y1 - para, up = spec.tiers.filter(t => t.on === k), on = T.on === undefined ? null : spec.tiers[T.on], close = (a, b) => abs(a - b) < .02;
    const none = T.none || [], sharp = T.sharp || [], cr = c => sharp.includes(c) ? 0 : r;              // corner c lies between side c and side c + 1
    const F = [
      { half: (x1 - x0) / 2, map: (u, v, w) => [cx + u, v, z1 + w], n: [0, 0, 1], u: [1, 0, 0], at: z1, on: on && on.r[3] }, { half: (z1 - z0) / 2, map: (u, v, w) => [x1 + w, v, cz - u], n: [1, 0, 0], u: [0, 0, -1], at: x1, on: on && on.r[1] },
      { half: (x1 - x0) / 2, map: (u, v, w) => [cx - u, v, z0 - w], n: [0, 0, -1], u: [-1, 0, 0], at: z0, on: on && on.r[2] }, { half: (z1 - z0) / 2, map: (u, v, w) => [x0 - w, v, cz + u], n: [-1, 0, 0], u: [0, 0, 1], at: x0, on: on && on.r[0] }];
    const flush = F.map(f => on && close(f.at, f.on)), foot = F.map((f, j) => !on ? T.y0 || 0 : flush[j] || T.y0 !== undefined ? on.y1 : on.y1 - (on.para ?? .85));
    // where the storey above goes on in the same plane, there is no parapet
    const cover = F.map((f, j) => up.filter(t => { const a = [t.r[3], t.r[1], t.r[2], t.r[0]][j]; return j === 0 || j === 1 ? a > f.at - .02 : a < f.at + .02; }).map(t => { const [a, b] = j === 0 ? [t.r[0] - cx, t.r[1] - cx] : j === 1 ? [cz - t.r[3], cz - t.r[2]] : j === 2 ? [cx - t.r[1], cx - t.r[0]] : [t.r[2] - cz, t.r[3] - cz]; return [a < -f.half + .05 ? -99 : a + r, b > f.half - .05 ? 99 : b - r]; }));
    for (const [j, a, b] of T.gap || []) cover[j].push([a, b]);
    const covered = (j, u) => cover[j].some(([a, b]) => u > a - 1e-6 && u < b + 1e-6);
    const bite = T.bite || [], topAt = (j, u) => { if (covered(j, u) || cover[j].some(([a, b]) => close(a, u) || close(b, u))) return T.y1; const p = F[j].map(u, T.y1, 0); let y = T.y1 + (q === 2 ? 0 : .11 * noise(p[0] * .45, k * 3, p[2] * .45, spec.seed)); for (const [n, a, w, d] of bite) if (n === j) y -= d * (1 - smooth(w * .55, w, abs(u - a))); return y; };
    const step = q === 0 ? 3.1 : 9, tops = F.map((f, j) => {
      const a = -f.half + cr((j + 3) % 4), b = f.half - cr(j), us = new Set([a, b]); for (let u = Math.ceil((a + .5) / step) * step; u < b - .5; u += step) if (!covered(j, u)) us.add(u); for (const [p, e] of cover[j]) { if (p > a) us.add(p); if (e < b) us.add(e); } if (!q) for (const [n, c, w] of bite) if (n === j) for (const o of [-1, -.6, -.15, .35, .7, 1]) if (c + o * w > a && c + o * w < b) us.add(c + o * w + .1 * noise(o * 9, c, 1)); if (T.vault && j % 2 === 0) { us.clear(); const n = [10, 6, 4][q]; for (let c = 0; c <= n; c++) us.add(-cos(c / n * Math.PI) * f.half); }
      return [...us].sort((p, e) => p - e).map(u => [u, T.vault && j % 2 === 0 ? T.y1 + T.vault * Math.sqrt(max(0, 1 - (u / f.half) ** 2)) : T.vault ? T.y1 : topAt(j, u)]);
    });
    this.F[k] = F; if (q === 2) return this.block(T, F, tops, foot, none, floor, up);
    const big = o => (o.kind === 'B' ? 99 : (SIZE[o.kind] || [1.7, 2])[0] * (SIZE[o.kind] || [1.7, 2])[1]), opens = (T.sides || []).map(parse).map(l => q ? l.sort((a, b) => big(b) - big(a)).slice(0, T.mid ?? spec.mid ?? 6) : l), rung = j => [2.4, TIDE + .12].filter(v => v > foot[j] + .4 && v < T.y1 - .4);
    const ring = [];
    F.forEach((f, j) => {
      if (none.includes(j)) return; const top = tops[j], a = top[0][0], b = top[top.length - 1][0], rungs = q ? [] : rung(j), y0 = foot[j];
      // (a door is a hole that begins a finger above the ground: its threshold)
      const doors = (opens[j] || []).filter(o => 'DAXY'.includes(o.kind) && o.v < y0 + .02);
      const loop = [[a, y0], [b, y0], ...rungs.map(v => [b, v]), ...top.slice().reverse(), ...rungs.slice().reverse().map(v => [a, v])];
      const free = []; if (q === 0) for (const v of [2.4, 5.1, TIDE + .15, (T.y1 + TIDE) / 2 + .6]) if (v > y0 + .5 && v < T.y1 - .6) for (let u = a + 1.5; u < b - .8; u += f.half > 5 ? 4 : 3) free.push([u + .5 * noise(u, v, j, 3), v]);
      const list = (opens[j] || []).map(o => doors.includes(o) ? { ...o, v: y0 + .012 } : o);
      this.wall(f, T.loops?.[j] ? T.loops[j](a, b, top[0][1], top[top.length - 1][1], rungs) : [loop], list, { free: T.loops?.[j] ? [] : free, thick: T.thick });
      if (y0 < TIDE - 1 && T.y1 > TIDE + .4 && !T.dry) this.late.push(() => { ring[j] = this.tide(f, a, b, j); });
    });
    // (the tide's mark goes round the corners too)
    if (r) this.late.push(() => { const m = pen(); F.forEach((f, j) => { const a = ring[j]?.[1], b = ring[(j + 1) % 4]?.[0]; if (!cr(j) || !a || !b) return; const v = [a[0], a[1], b[1], b[0]].map(e => dab(m, ...e)); m.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); }); s.add(m, 'plaster'); });
    // The corners, cut off: two triangles between each two heights, their light running round.
    if (r) F.forEach((f, j) => { const g = F[(j + 1) % 4]; if (!cr(j) || none.includes(j) || none.includes((j + 1) % 4)) return; const y0 = max(foot[j], foot[(j + 1) % 4]), l = [y0, ...rung(j).filter(v => v > y0), tops[j][tops[j].length - 1][1]], m = pen(); for (let e = 1; e < l.length; e++) quad(m, [f.map(f.half - r, l[e - 1], 0), g.map(-g.half + r, l[e - 1], 0), g.map(-g.half + r, l[e], 0), f.map(f.half - r, l[e], 0)], add(f.n, g.n), { ns: [f.n, g.n, g.n, f.n], k: SPREAD, shift: this.shift }); s.add(m, 'plaster', { tint: this.paint }); });
    if (T.vault) return this.vault(T, F, tops);
    // Parapet: a rounded top, its inner face, and the terrace behind it.
    const m = pen(), t = .3, inn = (f, u, v) => f.map(clamp(u, -f.half + t, f.half - t), v, -t), soft = (n, e) => unit([n[0] * e, .75, n[2] * e]);
    if (para > 0) {
      F.forEach((f, j) => { const g = F[(j + 1) % 4], top = tops[j], next = tops[(j + 1) % 4]; if (!none.includes(j)) for (let e = 1; e < top.length; e++) { const [a, va] = top[e - 1], [b, vb] = top[e]; if (covered(j, (a + b) / 2)) continue; quad(m, [f.map(a, va, 0), f.map(b, vb, 0), inn(f, b, vb), inn(f, a, va)], [0, 1, 0], { ns: [soft(f.n, 1), soft(f.n, 1), soft(f.n, -1), soft(f.n, -1)] }); if (!q) quad(m, [inn(f, a, va), inn(f, b, vb), inn(f, b, floor), inn(f, a, floor)], f.n.map(v => -v)); }
        const u = f.half - cr(j), w = -g.half + cr(j); if (cr(j) && !none.includes(j) && !none.includes((j + 1) % 4) && !(covered(j, u) && covered((j + 1) % 4, w))) { const v = top[top.length - 1][1]; quad(m, [f.map(u, v, 0), g.map(w, v, 0), inn(g, w, v)], [0, 1, 0], { ns: [soft(f.n, 1), soft(g.n, 1), soft(unit(add(f.n, g.n)), -1)] }); } });
      const a = [x0 + (none.includes(3) ? 0 : t), x1 - (none.includes(1) ? 0 : t), z0 + (none.includes(2) ? 0 : t), z1 - (none.includes(0) ? 0 : t)]; if (!T.bare) quad(m, [[a[0], floor, a[2]], [a[1], floor, a[2]], [a[1], floor, a[3]], [a[0], floor, a[3]]], [0, 1, 0], { c: [.8, .78, .74] });
    }
    // What juts out over the storey below has an underside.
    if (T.y0 !== undefined && on) F.forEach((f, j) => { const d = (j < 2 ? 1 : -1) * (f.at - f.on); if (d > .02) quad(m, [f.map(-f.half + cr((j + 3) % 4), on.y1, 0), f.map(f.half - cr(j), on.y1, 0), f.map(f.half, on.y1, -d), f.map(-f.half, on.y1, -d)], [0, -1, 0], { c: [.7, .66, .6] }); });
    s.add(m, 'plaster', { tint: this.paint });
  }
  vault(T, F, tops) {
    const m = pen(), [f, , g] = F, n = tops[0].length - 1, over = this.q ? 0 : .1; const P = (e, z) => { const [u, v] = tops[0][e]; return [f.map(u, v, 0)[0], v, z]; }, N = e => { const t = (1 - e / n) * Math.PI; return unit([cos(t) / (f.half || 1), sin(t) / (T.vault || 1), 0]); };
    for (let e = 1; e <= n; e++) quad(m, [P(e - 1, f.at + over), P(e, f.at + over), P(e, g.at - over), P(e - 1, g.at - over)], [0, 1, 0], { ns: [N(e - 1), N(e), N(e), N(e - 1)] });
    this.s.add(m, 'plaster', { tint: this.paint });
  }
  // The tide's mark: a stain with a hard upper edge that goes round the house, 6.5 m up.
  tide(f, a, b, j) {
    const n = this.q ? 2 : Math.round((b - a) / 1.5), m = pen(), at = u => { const p = f.map(u, 0, 0); return TIDE + .24 * noise(p[0] * .55, 0, p[2] * .55, this.spec.seed) + .05 * noise(p[0] * 3.1, 0, p[2] * 3.1, 8); }, W = this.walls.filter(w => w.f === f);
    const ends = [], list = [], lift = .024; let last = null;
    // (nor may it hang over a window that stands between two of its corners)
    const wide = (b - a) / n, clear = (w, u, low) => { for (let i = -3; i <= 3; i++) { const x = clamp(u + i * .3 * wide, a + .01, b - .01), top = at(x); for (let h = 0; h <= 4; h++) if (!this.sample(w, x, lerp(low, top, h / 4))) return false; } return true; };
    for (let k = 0; k <= n; k++) {
      const u = lerp(a, b, k / n), x = clamp(u, a + .01, b - .01), y = at(u); let q = null;
      for (const d of [.7 + .7 * abs(noise(u * 1.3, j, 4)), .45, .2]) { if (q) break; for (const w of W) { const c0 = this.sample(w, x, y), c1 = this.sample(w, x, y - d); if (c0 && c1 && clear(w, u, y - d)) q = { u, y, low: y - d, c0, c1 }; } } list.push(q);
    }
    list.forEach((q, k) => {
      if (!q) { last = null; return; } const P = [f.map(q.u, q.y, lift), f.map(q.u, q.low, lift * .3)], uv = P.map(p => [(dot(p, f.u) + this.shift) * SPREAD, p[1] * SPREAD]), cut = k && !list[k - 1] || k < n && !list[k + 1], k0 = cut ? 0 : .8 + .2 * noise(q.u * 2, j, 9);     // (it fades out where a window interrupts it)
      const now = [dab(m, P[0], q.c0.n, uv[0], q.c0.c.map((c, i) => c * lerp(1, C.line[i] * 1.2, k0))), dab(m, P[1], q.c1.n, uv[1], q.c1.c)];
      if (last) m.i.push(last[0], last[1], now[1], last[0], now[1], now[0]); last = now; if (k === 0 || k === n) ends[k ? 1 : 0] = now.map(i => [m.p.slice(i * 3, i * 3 + 3), m.n.slice(i * 3, i * 3 + 3), m.uv.slice(i * 2, i * 2 + 2), m.c.slice(i * 4, i * 4 + 3)]);
    });
    this.s.add(m, 'plaster'); return ends;
  }
  // Far off: a block a tier, cut at the tide line, and its larger openings as dark flecks.
  block(T, F, tops, foot, none, floor, up) {
    const m = pen(), d = pen(), low = !T.whole && T.y1 > TIDE + 1 && foot[0] < TIDE - 1; const y = T.y1;
    F.forEach((f, j) => {
      if (none.includes(j)) return; const h = f.half, Q = (a, b) => quad(m, [f.map(-h, a, 0), f.map(h, a, 0), f.map(h, b, 0), f.map(-h, b, 0)], f.n, { k: SPREAD, shift: this.shift });
      if (T.vault && j % 2 === 0) { quad(m, [f.map(-h, foot[j], 0), f.map(h, foot[j], 0), ...tops[j].slice().reverse().map(p => f.map(...p, 0))], f.n); } else if (low) { Q(foot[j], TIDE); Q(TIDE + .01, y); } else Q(foot[j], y);
      const l = parse(T.sides?.[j]).filter(o => 'wsoaDAGBXY'.includes(o.kind)).slice(0, T.dots ?? 3); for (const o of l) { const [w, e] = { D: [1.2, 2.2], A: [1.4, 2.5], G: [1.6, 2.1], B: [1.6, 2], a: [.9, 1.6], X: [1.3, 2.3], Y: [2.6, 2.8] }[o.kind] || [.95, 1.2]; quad(d, [f.map(o.u - w / 2, o.v, .3), f.map(o.u + w / 2, o.v, .3), f.map(o.u + w / 2, o.v + e, .3), f.map(o.u - w / 2, o.v + e, .3)], f.n); }
    });
    if (T.vault) this.vault(T, F, tops); else { const [x0, x1, z0, z1] = T.r; quad(m, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0]); }
    this.s.add(m, 'plaster', { tint: (...a) => tone(this.paint(...a), .9) }); if (d.i.length) this.s.add(d, 'plaster', { tint: [.045, .043, .043] });
  }
  // Salt blown and dried against the foot of the walls. tall: how high it stands on each side; low at doors, null: none on that side.
  drift([x0, x1, z0, z1], tall = [.6, .6, .6, .6], doors = []) {
    const { q, spec } = this, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, r = .2, ring = [], step = q ? 5 : 1.7;
    const F = [[hx, (u, w) => [cx + u, z1 + w], [0, 1]], [hz, (u, w) => [x1 + w, cz - u], [1, 0]], [hx, (u, w) => [cx - u, z0 - w], [0, -1]], [hz, (u, w) => [x0 - w, cz + u], [-1, 0]]];
    F.forEach(([h, map], j) => { const n = max(1, Math.round((2 * h - 2 * r) / step)); for (let k = 0; k <= n; k++) { const u = lerp(-h + r, h - r, k / n), p = map(u, 0), v = noise(p[0] * .3, j, p[1] * .3, spec.seed + 60) * .5 + .5; let y = .09 + (tall[j] ?? .1) * (smooth(.2, .85, v) * .8 + .08 * noise(p[0] * 1.3, j, p[1] * 1.3, 61) + .08); for (const [x, z, w = 1] of doors) y = lerp(.04, y, smooth(w * .75, w * 1.9, Math.hypot(p[0] - x, p[1] - z))); if (k === 0 || k === n) y *= .55; const o = min(.7, .12 + y * (.8 + .45 * v)); ring.push({ p, y, open: tall[j] === null && k < n, a: k === 0 || k === n ? map(u + (k ? 1 : -1) * o * .4, o * .75) : map(u, o), b: map(u, o * .34) }); } });
    const m = pen(), id = ring.map(({ p, y, a, b }) => { const n = unit([a[0] - p[0], .55 * Math.hypot(a[0] - p[0], a[1] - p[1]) / max(y, .1) + .35, a[1] - p[1]]), l = [[p[0], y, p[1]], ...(q ? [] : [[b[0], y * .4, b[1]]]), [a[0], -.02, a[1]]]; return l.map((e, k) => dab(m, e, unit(add(n, [0, 1, 0], k * .55)), [e[0] + e[1] * .4, e[2] + e[1] * .4])); });
    for (let k = 0; k < id.length; k++) { if (ring[k].open) continue; const a = id[k], b = id[(k + 1) % id.length]; for (let e = 1; e < a.length; e++) { m.i.push(a[e - 1], a[e], b[e], a[e - 1], b[e], b[e - 1]); } }
    this.s.add(m, 'salt', { tint: (x, y, z) => tone(C.salt, .95 + .1 * noise(x, y, z, 6)) });
  }
  // Finish: bake the light, lay on the stains, then lean and sag the whole.
  done({ reach = 2.4, dark = .3 } = {}) {
    this.s.shade({ reach: this.q === 2 ? 1 : reach, dark, rays: 40 }); if (this.q < 2) for (const f of this.late) f();
    const b = this.spec.bend; if (b) { for (const g of this.s.groups.values()) for (let k = 0; k < g.p.length; k += 3) [g.p[k], g.p[k + 1], g.p[k + 2]] = b(g.p[k], g.p[k + 1], g.p[k + 2]); for (const l of [this.windows, this.doors]) for (const w of l) [w[0], w[1], w[2]] = b(w[0], w[1], w[2]); }
    return this.s;
  }
}

/* ---------------------------------------------------------------- things that hang on walls or stand on roofs */
// A projecting box of old boards with slats all round, on three brackets, under a lid that falls outward. u, v: the middle of
// its floor on the wall. Never a bar both ways: slats only.
function boxWindow(s, map, u, v, q, rnd, { w = 1.6, h = 1.95, d = .75 } = {}) {
  const t = pen(), e = pen(), o = w / 2, dark = tone(C.hole, .8);
  if (q) { block(t, map, u - o, u + o, v - .1, v + h, 0, d, { skip: 'k' }); s.add(t, 'planks', { tint: tone(C.wood, .55) }); return; }
  block(t, map, u - o - .04, u + o + .04, v - .1, v + .02, 0, d + .05, { grain: 'u' });                                              // floor
  block(t, map, u - o, u + o, v + .02, v + .62, 0, d, { skip: 'ktb' });                                               // breast
  for (const x of [-1, 1]) block(t, map, u + x * (o - .05) - .05, u + x * (o - .05) + .05, v + .62, v + h - .1, d - .1, d, { skip: 'ktb' });    // corner posts
  quad(t, [map(u - o - .14, v + h + .12, 0), map(u + o + .14, v + h + .12, 0), map(u + o + .14, v + h - .1, d + .2), map(u - o - .14, v + h - .1, d + .2)], [0, 1, 0]); quad(t, [map(u - o - .14, v + h + .05, 0), map(u + o + .14, v + h + .05, 0), map(u + o + .14, v + h - .16, d + .2), map(u - o - .14, v + h - .16, d + .2)], [0, -1, 0]);
  quad(t, [map(u - o - .14, v + h - .16, d + .2), map(u + o + .14, v + h - .16, d + .2), map(u + o + .14, v + h - .1, d + .2), map(u - o - .14, v + h - .1, d + .2)], sub(map(0, 0, 1), map(0, 0, 0)));
  block(e, map, u - o + .08, u + o - .08, v + .5, v + h - .02, 0, d - .1, { skip: 'ktb' }); s.add(e, 'planks', { tint: dark });
  // (the slats of the sides sit between the heights of those in front: nowhere may a bar and a post read as a cross)
  const n = 5, top = h - .72; for (let k = 0; k < n; k++) { const y = v + .68 + top * k / n, g = top / n * .56, a = rnd() < .25 ? .06 : 0; quad(t, [map(u - o + .1, y - a, d - .06), map(u + o - .1, y + a, d - .06), map(u + o - .1, y + a + g, d - .02), map(u - o + .1, y - a + g, d - .02)], sub(map(0, 0, 1), map(0, 0, 0)), { uv: [[0, 0], [0, w], [g, w], [g, 0]] }); const e = y + top / n / 2; if (k % 2 === 0) for (const x of [-1, 1]) quad(t, [map(u + x * (o - .02), e, .02), map(u + x * (o - .02), e, d - .1), map(u + x * o, e + g, d - .1), map(u + x * o, e + g, .02)], sub(map(x, 0, 0), map(0, 0, 0)), { uv: [[0, 0], [0, d], [g, d], [g, 0]] }); }
  for (const x of [-.62, .62]) { const a = u + x * o, r = .055, side = sub(map(1, 0, 0), map(0, 0, 0)); quad(t, [map(a - r, v - .1, d * .9), map(a + r, v - .1, d * .9), map(a + r, v - .62, 0), map(a - r, v - .62, 0)], add(sub(map(0, 0, 1), map(0, 0, 0)), [0, -1, 0])); for (const k of [-1, 1]) quad(t, [map(a + k * r, v - .1, 0), map(a + k * r, v - .1, d * .9), map(a + k * r, v - .62, 0)], side.map(j => j * k)); }
  s.add(t, 'planks', { tint: timber(.95) });
}
// A little dome on a drum.
function cupola(s, x, y, z, r, q, paint, { drum = .5, rise = 1 } = {}) {
  const seg = [9, 6, 5][q], arc = [3, 2, 2][q], prof = [[r * 1.06, y], [r * 1.06, y + drum]]; for (let k = 0; k <= arc; k++) { const a = k / arc * Math.PI / 2; prof.push([cos(a) * r, y + drum + sin(a) * r * rise]); } if (q === 2) prof.splice(0, 9, [r, y], [r * .93, y + drum + r * rise * .45], [0, y + drum + r * rise]); if (q === 0) prof.splice(-1, 1, [.14, y + drum + r * rise - .02], [0, y + drum + r * rise + .3]);
  s.add(lathe(prof, seg, { hard: 35 }), 'plaster', { at: [x, 0, z], tint: paint });
}
// Vents and chimneys: square shafts, thicker at the foot, their mouths dark.
function vent(s, x, y, z, w, h, q, paint, yaw = 0) {
  const m = pen(), d = pen(), f = flat(x, z, yaw, y), t = w / 2, c = w * .4; block(m, f, -t, t, 0, h, -t, t, { skip: 'b' }); if (!q) { block(m, f, -t - .07, t + .07, h, h + .13, -t - .07, t + .07, { skip: '' }); for (const [a, b] of [[0, t], [Math.PI / 2, t]]) for (const e of [1, -1]) { const g = flat(x, z, yaw + a + (e < 0 ? Math.PI : 0), y); quad(d, [g(-c * .6, h * .56, b + .006), g(c * .6, h * .56, b + .006), g(c * .6, h * .56 + w * .7, b + .006), g(-c * .6, h * .56 + w * .7, b + .006)], sub(g(0, 0, 1), g(0, 0, 0))); } s.add(d, 'plaster', { tint: C.hole }); }
  s.add(m, 'plaster', { tint: paint });
}
// Steps up along +u from (0, 0), `wide` deep in w (from w0), n of them, with a solid side.
function steps(m, map, n, rise, going, w0, w1, { side = true, from = 0, y = 0 } = {}) {
  for (let k = from; k < n; k++) { quad(m, [map(k * going, y + k * rise, w1), map(k * going, y + k * rise, w0), map(k * going, y + (k + 1) * rise, w0), map(k * going, y + (k + 1) * rise, w1)], sub(map(-1, 0, 0), map(0, 0, 0))); quad(m, [map(k * going, y + (k + 1) * rise, w0), map(k * going, y + (k + 1) * rise, w1), map((k + 1) * going, y + (k + 1) * rise, w1), map((k + 1) * going, y + (k + 1) * rise, w0)], [0, 1, 0]); if (side) quad(m, [map(k * going, 0, w1), map((k + 1) * going, 0, w1), map((k + 1) * going, y + (k + 1) * rise, w1), map(k * going, y + (k + 1) * rise, w1)], sub(map(0, 0, 1), map(0, 0, 0))); }
}

/* ---------------------------------------------------------------- the houses */
const parts = {}, HOUSES = {};
// A soft lean and a sag for every house: no line of it is true, but its corners stay where they were set out.
const sway = (seed, lean = [0, 0], amp = .05) => (x, y, z) => { const k = y / 10; return [x + lean[0] * k + amp * noise(y * .35, z * .3, seed, 4) * min(1, k * 2), y * (1 + .012 * noise(x * .3, seed, z * .3, 5)), z + lean[1] * k + amp * noise(x * .3, y * .35, seed, 6) * min(1, k * 2)]; };
function house(name, spec) {
  parts[name] = () => lods(q => {
    const H = new House(spec, q); spec.tiers.forEach((T, k) => H.tier(T, k)); if (spec.more) spec.more(H, q);
    if (q < 2 && spec.salt) H.drift(spec.tiers[0].r, spec.salt, H.spec.doorsAt || []);
    const s = H.done(); if (q === 0) HOUSES[name] = { windows: H.windows, doors: H.doors }; return s;
  });
}

// 8 x 8, 11 m. A square house with half a floor more at its back left; a wooden box over the door.
house('house_a', {
  seed: 3, lime: [1.04, .975, .85], mid: 7, bend: sway(3), salt: [.55, .9, .5, .7], doorsAt: [[-1.9, 4], [4, .6]],
  tiers: [
    { r: [-4, 4, -4, 4], y1: 7.75, bite: [[1, 1.6, 1.1, .5]], sides: [
      'D -1.9 0; m .35 1.7; n 2.6 1.45; B 1.35 3.75; w -2.2 3.95; P 2.7 2.75 1.5 .9; S -3.1 6.95',
      'D -.6 0; m 2.4 1.7; s -2.3 4.05; w .6 3.8; m 2.5 4.4; P 1 1.1 1.3 1',
      'm -2.5 1.8; m 1 2.1; o -1.7 4; w 1.9 3.85; t 0 5.3; P -.2 3.1 1.5 1.1; V 0 5.95 5 1.3',
      'm 1.9 1.6; w -2 4; n .6 4.2; t 2.8 5.2; P -1.4 1.3 1.7 1.3; S 2.6 6.95'] },
    { r: [-4, 1.2, -4, 1.4], on: 0, y1: 11, sides: ['w -1.1 7.9; m 1 8.2; L 0 10.1 3.6', 'A -1.2 6.9; m 1.4 8.3', 's -1.3 7.95; w 1.1 8.05; t 0 9.6', 'w 1.2 8; m -1.4 8.25; P .2 9.5 1.2 .8'] }
  ],
  more(H, q) { if (q < 2) vent(H.s, 3, 6.9, -2.9, .62, 1.5, q, H.paint, .1); vent(H.s, -2.9, 10.15, -2.8, .5, 1.35, q, H.paint, -.08); }
});
// 8 x 8, 15.4 m. The tower: five floors, small windows in tired rows, the top two floors whiter, a hut on its roof. It leans.
house('house_b', {
  seed: 11, lime: [1, .955, .87], mid: 7, bend: sway(11, [.16, -.06]), salt: [.8, .45, .7, .4], doorsAt: [[1.7, 4]],
  tiers: [
    { r: [-4, 4, -4, 4], y1: 13.6, bite: [[0, -2, 1, .45], [2, 1.2, 1.3, .6]], sides: [
      'D 1.7 0; m -1.8 1.8; n -2.6 3.9; w -.6 3.8; m 1.7 4.1; w -2.1 7.15; s .3 7.2; w 2.5 7.05; a -2 10; a 0 10.05; a 2.1 9.95; P -2.2 1.1 2.2 1.3',
      'm -1.4 1.9; w 2 3.7; n -.7 3.9; w -2.3 7.1; w 2.2 7.2; B -.6 9.7',
      'm -2.2 2; m 2 3.9; s -1.2 3.8; w 1.4 7.15; o -2.2 10.2; w .5 10.1; P 1.5 1.6 2.6 1.4; V 0 12.45 5 1.3',
      'm .8 1.7; s 2.2 3.8; w -1.8 3.9; w .3 7.2; n 2.4 7.3; w 1.8 10.15; P -1.9 8.9 2.4 2'] },
    { r: [-.6, 4, -4, -.6], on: 0, y1: 15.7, para: .45, sides: ['A -.9 12.75; m 1.2 13.9', 'w 0 13.95', 'm -1 14; m 1.1 13.9', 'm 0 14'] }
  ],
  paint: (() => { const low = lime([.97, .92, .83], 11), high = lime([1.09, 1.06, 1], 12); return (...a) => { const c = low(...a), k = smooth(9.15, 9.35, a[1] + .1 * noise(a[0], 0, a[2], 2)); return into(c, high(...a), k); }; })(),
  more(H, q) { if (q < 2) vent(H.s, -2.9, 12.75, -2.9, .6, 1.7, q, H.paint); }
});

// 8 x 12, 11.4 m. Three terraces going down to its front (+z): a street door at each end, an arch onto the middle terrace.
house('house_c', {
  seed: 21, lime: [1.0, .995, .975], bend: sway(21, [-.05, .05]), salt: [.8, .7, .5, .9], doorsAt: [[1.7, 6], [.8, -6]],
  tiers: [
    { r: [-4, 4, -6, 6], y1: 4.35, dots: 3, bite: [[0, -2.2, 1.2, .55]], sides: [
      'A 1.7 0; w -1.7 1.35; P -.2 2.9 1.6 1.2; S -3.2 3.3', 'm -4.3 1.8; w -.6 1.5; m 2.4 2; P 3.8 1.5 2.6 1.6', 'D -.8 0; m 2.3 1.9; P -2.6 1.6 1.4 1.8', 'w -1 1.5; P 3.4 1.3 2.6 1.6'] },
    { r: [-4, 4, -6, 2.2], on: 0, y1: 8, dots: 3, bite: [[1, -2.8, .9, .45]], sides: [
      'A -1.6 3.52; s 1.1 4.6; m 2.8 4.8; V 0 7 5 1.35', 'w -2.4 4.6; o .9 4.5; m 2.9 5; L -.6 6 5', 'w -2.1 4.5; m .2 4.9; w 2.2 4.4; S 3.3 7.2', 's -2.6 4.6; w .4 4.5; m 2.6 4.8; P -.9 7.3 1.9 .9'] },
    { r: [-4, 1.4, -6, -1.2], on: 1, y1: 11.4, dots: 3, sides: ['w -1.4 8.4; m .9 8.7', 'A .9 7.2; m -1.2 8.8', 'w -1 8.5; w 1.2 8.4', 'B -.2 8.2; m 1.7 8.9; P -1.2 10.05 1.1 .9'] }
  ],
  more(H, q) { if (q < 2) vent(H.s, 3, 7.15, -4.9, .6, 1.5, q, H.paint, .1); }
});
// 8 x 12, 9.3 m. The island house: a room under a barrel vault that looks down its own terrace (+z), a dome beside it.
house('house_d', {
  seed: 34, lime: [1.09, 1.07, 1.03], mid: 5, bend: sway(34, [.04, 0]), salt: [.6, .8, .9, .5], doorsAt: [[-1.4, 6], [4, 3.2]],
  tiers: [
    { r: [-4, 4, -6, 6], y1: 4.3, dots: 2, bite: [[1, -3.6, 1, .4]], sides: [
      'D -1.4 0; w .7 1.4; m 2.6 1.8; L 0 3.25 6.6; P 2.9 .8 1.3 .9', 'D -3.2 0; m -.6 1.8; w 2 1.4; P 4.4 1.4 1.9 1.7', 'w -2.2 1.5; m 0 1.8; P 1.7 1.7 2.5 1.8', 'w -3.9 1.4; n -1.4 1.8; o 2.6 1.4; P .6 1.2 1.7 1.3'] },
    { r: [-4, .8, -6, 3], on: 0, y1: 6.95, vault: 2.05, para: 0, dots: 2, whole: true, sides: ['D 0 3.46; m -1.45 4.6; m 1.45 4.6; i 0 6.75', 'w -1.8 4.4', 'w -1.1 4.8; w 1 4.7; t 0 7.3', 'w -2.6 4.6; m .2 4.9; w 2.4 4.6; P -.8 6.2 1.6 .8'] },
    { r: [.8, 4, -6, -1.6], on: 0, y1: 7.6, para: .4, dots: 2, whole: true, sides: ['A -.2 3.46; t 1.1 5', 'w -1.1 4.6; m 1 4.8; S -1.7 6.9', 's 0 4.6', ''] }
  ],
  more(H, q) { cupola(H.s, 2.4, 7.15, -3.8, 1.25, q, H.paint, { drum: .45, rise: .95 }); if (q < 2) { const m = pen(), f = flat(2.6, 5.2, 0, 3.45); block(m, f, -1.1, 1.1, 0, .45, -.35, .35, { skip: 'b' }); H.s.add(m, 'plaster', { tint: H.paint }); } }
});
// 12 x 12, 17 m. The great house: two wings round a high court that opens to its front right, a domed tower at the back left.
house('house_e', {
  seed: 45, lime: [1.03, .94, .79], bend: sway(45, [-.04, .05]), salt: [.7, .5, .8, .6], doorsAt: [[2.2, 6], [-6, 2.6]], mid: 4,
  tiers: [
    { r: [-6, 6, -6, 6], y1: 7.6, whole: true, dots: 2, bite: [[0, 3.6, 1.2, .5]], sides: [
      'A 2.2 0; m -.6 1.8; w -4.2 4.1; B -1.2 3.6; w 4.4 4', 'w -3.6 1.6; w -1.8 4; s 1.9 4.1; P 3.6 1.7 3.2 2', 'w 3.4 1.6; w -2.3 4; w 1.1 4.1; P -1.4 1.6 3.6 1.7', 'D 2.6 0; w -4 4; o -.4 4.1; w 3.4 4; S 5 6.6'] },
    { r: [-6, 6, -6, -1.4], on: 0, sharp: [3], y1: 11.2, dots: 2, mid: 3, sides: ['A .6 6.77; w 3.7 7.9', 'w 0 7.9', 'w -4 7.8; w 1.4 7.9', ''] },
    { r: [-6, -1.6, -1.4, 6], on: 0, none: [2], sharp: [1, 2], y1: 10.7, dots: 2, mid: 3, sides: ['w -.9 7.8; w 1 7.9', 'A -.8 6.77; m 1.9 8', '', 'w -2 7.9; w 1.4 7.85'] },
    { r: [-6, -1.6, -6, -1.4], on: 1, y1: 14.9, para: .5, dots: 3, sides: ['a -.8 11.5; a .8 11.5', 'a 0 11.4', 'w -.9 11.8', ''] }
  ],
  more(H, q) { cupola(H.s, -3.8, 14.35, -3.7, 1.72, q, H.paint, { drum: .5, rise: 1 }); if (q < 2) vent(H.s, 4.7, 10.35, -4.6, .62, 1.6, q, H.paint); }
});
// 12 x 12, 12.4 m. The upper floors jut .8 m over the street (+z) on beams; on the roof an arcade.
house('house_f', {
  seed: 52, lime: [.95, .95, .925], bend: sway(52, [.03, .08]), salt: [.35, .8, .6, .9], doorsAt: [[-3.4, 5.2, 1.4], [6, 1]], mid: 4,
  tiers: [
    { r: [-6, 6, -6, 5.2], y1: 3.5, para: 0, dots: 3, sides: ['A -3.4 0; m -1 1.7; D 2.6 0', 'D -1.4 0; P -3.6 1.5 2.4 1.7', 'w -3.6 1.4; m 1.6 1.8; P -1 1.5 2.6 1.6', 'w -1 1.4; P 2.6 1.6 3.4 1.8'] },
    { r: [-6, 6, -6, 6], y0: 3.5, on: 0, y1: 8.7, whole: true, dots: 3, bite: [[1, 2, 1.3, .5]], sides: [
      'w -4.5 4.6; s -2.4 4.5; B .4 4.3; w 3.3 4.6', 'w -3.7 4.5; w 3.4 4.6; S -.2 7.7', 'w -4 4.6; o -.8 4.5; w 4 4.5; V -2 7.6 4 1.5', 'w -4.2 4.5; s -1.4 4.6; w 2.5 4.5; P .5 7.5 2.8 1.2'] },
    { r: [-6, 2.6, -6, .6], on: 1, y1: 12.4, dots: 3, sides: ['G -2.9 8.75; G -.6 8.75; G 1.7 8.75; L 0 11.35 8', 'G 0 8.75', 'w 1.9 9.2', 'G -1.5 9; w 1.4 9.2'] }
  ],
  more(H, q) {
    if (q === 2) return; const m = pen(), f = flat(0, 5.2); for (let k = 0; k < (q ? 4 : 8); k++) { const x = -5.5 + k * (q ? 3.6 : 1.57); block(m, f, x - .1, x + .1, 3.26, 3.49, 0, .92, { skip: 'kt', grain: 'w' }); } H.s.add(m, 'planks', { tint: timber(.7) });
    vent(H.s, 4.4, 7.85, -4.2, .7, 1.7, q, H.paint, .1);
  }
});
// 16 x 8, 10.8 m. The long house: a stair up its front (+z) to a door on the annex roof.
house('house_g', {
  seed: 63, lime: [1.06, .96, .87], bend: sway(63, [0, .04]), salt: [.5, .7, .9, .5], doorsAt: [[-5.6, 2.5], [4.6, 4], [3.9, -4]], mid: 5,
  tiers: [
    { r: [-8, 8, -4, 2.5], y1: 7.5, dots: 3, bite: [[0, 6, 1.3, .5], [2, 3, 1.2, .4]], sides: [
      'D -5.6 0; m -3.8 1.8; w -5.8 3.9; w -2.7 4.1; s .2 4; D 3.6 3.36; w 6 4.2; S -7 6.7', 'w -1 1.5; w 1.2 4', 'D -3.9 0; w -6.4 1.5; w -5 4; o -1.7 4; w 1.4 4.1; w 6.2 4; P 3.6 1.6 4 1.9', 'm -1.4 1.8; w 1 4; P 1.2 1.4 2.4 1.7'] },
    { r: [1.6, 8, 2.5, 4], y1: 4.2, none: [2], sharp: [1, 2], bite: [[3, .1, 1.1, .82]], dots: 3, sides: ['A -.2 0; m 2.2 1.7', '', '', ''] },
    { r: [-8, -.6, -4, 2.5], on: 0, y1: 10.8, dots: 3, whole: true, sides: ['w -2 7.9; a .2 7.6; w 2.2 8', 'A 0 6.67', 'B -1.6 7.7; w 1.8 7.9', 'w -1.2 8; w 1.4 7.9'] },
    { r: [4.3, 8, -4, -.2], on: 0, y1: 10, para: .45, dots: 2, sides: ['A -.6 6.67', 'w 0 7.9', 'w 0 7.9', 'm 0 8'] }
  ],
  more(H, q) {
    const m = pen(), f = flat(-3, 2.5); if (q) { const S = [[0, 0], [4.6, 0], [4.6, 3.35]]; quad(m, S.map(p => f(p[0], p[1], 1.35)), [0, 0, 1]); quad(m, [f(0, 0, 0), f(0, 0, 1.35), f(4.6, 3.35, 1.35), f(4.6, 3.35, 0)], [-.6, .8, 0]); } else steps(m, f, 13, 3.35 / 13, 4.6 / 13, 0, 1.35);
    H.s.add(m, 'plaster', { tint: H.paint });
  }
});

// The colours people chose for their rooms, gone pale: ochre, sea green, rose, white.
const WASH = [[1.0, .84, .6], [.74, .88, .82], [1.04, .82, .72], [1.0, .98, .94]];
const washed = (k, y0 = 0) => { const c = WASH[k % 4]; return (x, y, z) => tone(into(c.slice(), [.86, .84, .78], .35 + .3 * noise(x * .9, y * .9, z * .9, 31)), .92 - .16 * smooth(1.2, 0, y - y0)); };

/* ---------- rubble ---------- */
// A stone or a lump of wall, knocked about: ten triangles, no underside.
function lump(m, x, y, z, w, h, d, rnd, { tilt = .5, c = [1, 1, 1], k = 1 } = {}) {
  const yaw = rnd() * TAU, a = (rnd() - .5) * tilt * 2, b = (rnd() - .5) * tilt * 2, P = []; for (const e of [0, 1]) for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { let u = (p / 2 + (rnd() - .5) * .22) * w * (e ? .86 : 1), v = (e + (rnd() - .5) * .22) * h, r = (q / 2 + (rnd() - .5) * .22) * d * (e ? .86 : 1); v += u * a + r * b; P.push([x + cos(yaw) * u + sin(yaw) * r, y + v, z - sin(yaw) * u + cos(yaw) * r]); }
  const mid = [0, 1, 2].map(j => P.reduce((t, p) => t + p[j], 0) / 8), g = tone(c, .8 + rnd() * .4); for (const f of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { const q = f.map(j => P[j]); quad(m, q, sub(q.reduce((t, p) => add(t, p, .25), [0, 0, 0]), mid), { c: g, k, shift: rnd() * 3 }); }
}
// A heap in the rectangle (cx, cz, hx, hz), h high: the dust under it, stones, lumps of plaster, broken beams.
function heap(s, cx, cz, hx, hz, h, q, seed, { stones = 26, lumps = 6, beams = 4, lean = 0 } = {}) {
  const rnd = rng(seed), top = (x, z) => { const a = clamp((x - cx) / hx, -1, 1), b = clamp((z - cz) / hz, -1, 1), r = max(0, 1 - a * a - (lean ? clamp((b + lean) / (b > -lean ? 1 + lean : 1 - lean), -1, 1) : b) ** 2); return max(0, h * r ** .8 * (.72 + .5 * noise(x * .7, seed, z * .7, seed)) + .12 * noise(x * 2.1, 1, z * 2.1, seed) * min(1, r * 3)); };
  const nx = [7, 4, 3][q], nz = [7, 4, 3][q], m = pen(), id = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / nz * 2 - 1, e = i % nx && j % nz, g = e ? 0 : -.13 * rnd(), x = cx + (u * Math.sqrt(1 - v * v / 2) * (1 + g) + (e && q < 2 ? (rnd() - .5) / nx * .9 : 0)) * hx, z = cz + (v * Math.sqrt(1 - u * u / 2) * (1 + g) + (e && q < 2 ? (rnd() - .5) / nz * .9 : 0)) * hz; id.push(dab(m, [x, i % nx && j % nz ? top(x, z) : -.02, z], [0, 1, 0], [x, z])); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; if ((i + j) % 2) m.i.push(a, c, b, b, c, c + 1); else m.i.push(a, c, c + 1, a, c + 1, b); }
  s.add(normals(m, q === 2 ? 20 : 34), 'stone', { tint: (x, y, z) => tone([1.42, 1.36, 1.26], .85 + .35 * noise(x * 1.3, y, z * 1.3, 3)) });
  if (q === 2) return top; const st = pen(), pl = pen(), be = pen(), some = q ? .2 : 1;
  const spot = () => { const t = rnd() * TAU, r = Math.sqrt(rnd()) * .92; return [cx + cos(t) * r * hx, cz + sin(t) * r * hz]; };
  for (let k = 0; k < stones * some; k++) { const [x, z] = spot(), w = .22 + rnd() ** 2 * .6; lump(st, x, top(x, z) - w * .22, z, w * 1.3, w * .75, w, rnd, { k: .7 }); }
  for (let k = 0; k < lumps * (q ? .4 : 1); k++) { const [x, z] = spot(), w = .7 + rnd() * .9; lump(pl, x, top(x, z) - .06, z, w * 1.3, .34, w, rnd, { tilt: .7 }); }
  for (let k = 0; k < (q ? beams >> 1 : beams); k++) { const [x, z] = spot(), y = top(x, z), l = 1.2 + rnd() * 1.6, a = rnd() * TAU, d = [cos(a) * l / 2, .15 + rnd() * .5, sin(a) * l / 2], f = unit(d), r = .085; const side = unit(cross(f, [0, 1, 0])), up = cross(side, f), P = (e, i, j) => add(add(add([x, y + .1, z], d, e), side, i * r), up, j * r); for (const [i, j, n] of [[[-1, 1], [1, 1], up], [[1, -1], [1, 1], side], [[-1, 1], [-1, -1], side.map(v => -v)]].map(v => v)) quad(be, [P(-1, ...i), P(-1, ...j), P(1, ...j), P(1, ...i)], n, { uv: [[0, 0], [.17, 0], [.17, l], [0, l]] }); quad(be, [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], f); quad(be, [P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1)], f.map(v => -v)); }
  s.add(st, 'stone', { tint: [1.5, 1.45, 1.36] }); s.add(pl, 'plaster', { tint: [1.02, .98, .92] }); if (be.i.length) s.add(be, 'planks', { tint: timber(.85) });
  return top;
}

// 8 x 8, 12.3 m. Split from roof to street by the sinking of its right half: one sees into every room, front (+z) and back.
{
  const FL = [[.1, 0], [-.25, 1.7], [-.45, 3.2], [-.75, 4.8], [-1.15, 6.5], [-1.1, 8.2], [-1.75, 9.7], [-1.9, 11.2], [-2.15, 12.3]], FR = [[1, 0], [1.3, 1.5], [1.2, 3.2], [1.75, 4.9], [1.65, 6.5], [2.2, 8.4], [2.05, 9.8], [2.5, 11.3], [2.45, 12.3]];
  const BL = [[-.9, 0], [-1.15, 2.1], [-1.05, 4.4], [-1.6, 6.5], [-1.5, 9], [-2, 12.3]], BR = [[-.25, 0], [-.4, 2.2], [0, 4.6], [.15, 6.6], [.75, 9.4], [.85, 12.3]];
  const at = (l, y) => { let k = 1; while (k < l.length - 1 && l[k][1] < y) k++; const [a, b] = [l[k - 1], l[k]]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))); }, few = (l, q) => q === 2 ? [l[0], l[l.length - 1]] : q ? l.filter((_, k) => k % 3 === 0 || k === l.length - 1) : l;
  const make = (L, R, q) => (a, b, ya, yb, rungs) => { const l = few(L, q), r2 = few(R, q); return [[[a, 0], ...l, [a, ya], ...rungs.slice().reverse().map(v => [a, v])], [...r2.slice().reverse(), [b, 0], ...rungs.map(v => [b, v]), [b, yb]]]; };
  const mid = (x, y, z) => { const f = clamp((z + 4) / 8); return lerp(-(at(BL, y) + at(BR, y)) / 2, (at(FL, y) + at(FR, y)) / 2, f); };
  parts.house_h = () => lods(q => {
    const spec = { seed: 72, lime: [1.03, .955, .84], mid: 4, bend: (x, y, z) => { const r = x > mid(x, min(y, 12.3), z) ? 1 : 0; return [x + (r ? .05 : -.012) * y, y - (r ? .035 * max(0, x) * min(1, y / 3) : 0), z + (r ? .012 : 0) * y]; }, tiers: [{ r: [-4, 4, -4, 4], y1: 12.3, bare: true, dry: true, gap: [[0, -2.15, 2.45], [2, -2, .85]], bite: [[1, .8, 1.3, .7]], loops: { 0: make(FL, FR, q), 2: make(BL, BR, q) }, sides: [
      'w -2.7 3.8; m -2.6 1.7; w -2.9 7.3; m -3 10.4; m 2.6 1.8; w 3 4; w 3.05 7.4; P -1.7 5.7 1 .9', 'w -2.4 1.6; w -1.9 4; s 1.6 3.9; w -2.2 7.2; w 2.1 7.1; w -.6 10; P 2 1.3 2.6 1.7', 'm -2.6 1.8; w -2.9 4; w 2.4 3.9; m 2.6 7.4; w -3 7.2; w 2.5 10', 'D .6 0; o -1.7 3.9; w 1.9 4; w -2.3 7.2; w .5 7.1; a 1.4 9.8; P -1.6 9.6 2 1.4'] }] };
    const H = new House(spec, q), t = .45; H.tier(spec.tiers[0], 0); if (q === 2) { heap(H.s, .4, 4, 1.3, 1.1, 1.3, 2, 5); const m = pen(); for (const e of [1, -1]) quad(m, [[-3.9, 0, e * 1.5], [3.9, 0, e * 1.5], [3.9, 11.6, e * 1.5], [-3.9, 11.6, e * 1.5]], [0, 0, e]); H.s.add(m, 'plaster', { tint: [.3, .28, .25] }); return H.done(); }
    const F = H.F[0], top = 11.75, levels = [0, 3.25, 6.35, 9.4];
    for (const [j, L, R] of [[0, FL, FR], [2, BL, BR]]) H.rim(F[j], make(L, R, q)(-3.74, 3.74, 12.3, 12.3, []), t, (p, r) => abs(p[0]) > 3 || p[1] < .02 && r[1] < .02 || p[1] > 12.2 && r[1] > 12.2);
    levels.forEach((y, k) => {
      const y1 = (levels[k + 1] ?? top + .3) - .3, wall = washed(k, y), m = pen(), e = 4 - t;
      for (const x of [-1, 1]) quad(m, [[x * e, y, -e], [x * e, y, e], [x * e, y1, e], [x * e, y1, -e]], [-x, 0, 0]);
      for (const [j, L, R] of [[0, FL, FR], [2, BL, BR]]) { const l = few(L, q).filter(p => p[1] > y && p[1] < y1), r2 = few(R, q).filter(p => p[1] > y && p[1] < y1), f = F[j], n = f.n.map(v => -v), s = [[[-e, y], [at(L, y), y], ...l, [at(L, y1), y1], [-e, y1]], [[e, y], [at(R, y), y], ...r2, [at(R, y1), y1], [e, y1]]]; for (const p of s) { const M = mosaic([p]); for (const z of M.tris) quad(m, z.map(i => f.map(...M.pts[i], -t)), n); } }
      H.s.add(m, 'plaster', { tint: wall }); if (!k) return;
      const fl = at(FL, y), fr = at(FR, y), bl = -at(BR, y), br = -at(BL, y), rnd = rng(k + 4), j = () => (rnd() - .5) * .7, cut = p => abs(p[0]) < 3.5;
      H.slab([[-e, e], [fl + .1, e], [lerp(fl, bl, .3) + j(), 1.2], [lerp(fl, bl, .65) + j() - .2, -1], [bl - .1, -e], [-e, -e]], y, .3, (a, b) => cut(a) && cut(b)); H.slab([[e, e], [fr - .1, e], [lerp(fr, br, .3) + j(), 1.3], [lerp(fr, br, .65) + j() + .2, -1.1], [br + .1, -e], [e, -e]], y - .06, .3, (a, b) => cut(a) && cut(b));
      if (q) return; const b = pen(); for (const z of [2.3, .2, -2]) { if (rnd() < .2) continue; const x0 = lerp(bl, fl, (z + e) / 2 / e), x1 = lerp(br, fr, (z + e) / 2 / e); block(b, flat(0, z), -e, x0 + .1 + rnd() * .5, y - .46, y - .3, -.08, .08, { skip: 'klt', grain: 'u' }); if (rnd() < .7) block(b, flat(0, z), x1 - .2 - rnd() * .4, e, y - .52, y - .36, -.08, .08, { skip: 'krt', grain: 'u' }); } H.s.add(b, 'planks', { tint: timber(.8) });
    });
    { const y = top, e = 3.7, rnd = rng(9), j = () => (rnd() - .5) * .7, cut = p => abs(p[0]) < 3.5; H.slab([[-e, e], [-1.95, e], [-1.7 + j(), 1], [-1.1 + j(), -1.2], [-.8, -e], [-e, -e]], y, .3, (a, b) => cut(a) && cut(b)); H.slab([[e, e], [2.3, e], [2.4 + j(), .9], [2 + j(), -1.3], [1.9, -e], [e, -e]], y - .05, .3, (a, b) => cut(a) && cut(b)); }
    heap(H.s, .45, 3.6, 1.5, 1.7, 1.5, q, 5, { stones: 9, lumps: 2, beams: 2, lean: -.2 }); H.drift([-4, 4, -4, 4], [.5, .7, .6, .5], [[.5, 4], [-4, .6]]);
    const s = H.done({ reach: 3, dark: .32 }); if (!q) HOUSES.house_h = { windows: H.windows, doors: H.doors }; return s;
  });
}
// 8 x 12, 12.6 m. Its front (+z) has come down into the street: four rooms above each other stand open, the heap lies before them.
{
  const fl = [3.2, 6.3, 9.35], top = 11.85, zf = 2.4, zb = -1.7;
  const stubs = q => (a, b, ya, yb, rungs) => { const l = [[a, 0], [-3.05, 0], [-3.2, 1.6], [-2.75, 2.9], [-3.25, 4.3], [-3.1, 6.1], [-3.4, 7.6], [-3.3, 9.6], [-3.45, 10.4], [-3.4, ya]], g = [[3.3, yb], [3.2, 11], [2.5, 10.7], [2.7, 9.2], [3.3, 8.4], [3.1, 6.6], [2.4, 5.6], [2.6, 3.6], [3.2, 2.5], [2.9, 1.2], [3, 0]]; const t = l => q === 2 ? [l[0], l[1], l[l.length - 1]] : q ? l.filter((_, k) => k % 2 === 0 || k === l.length - 1) : l; return [[...t(l), [a, ya], ...rungs.slice().reverse().map(v => [a, v])], [...(q === 2 ? [g[0], g[10]] : t(g)), [b, 0], ...rungs.map(v => [b, v]), [b, yb]]]; };
  parts.house_i = () => lods(q => {
    const spec = { seed: 83, lime: [.98, .97, .92], mid: 4, bend: sway(83, [.05, .04], .03), tiers: [{ r: [-4, 4, -6, zf], y1: 12.6, dots: 3, bare: true, gap: [[0, -3.4, 3.3]], bite: [[1, -2.6, 1.6, 1.3], [3, 2.6, 1.5, 1], [2, 1, 1, .5]], loops: { 0: stubs(q) }, sides: [
      '', 'w -1.2 1.5; w 2.6 3.9; s 2.4 7.1; w -.6 7; w 1.8 10; P .8 1.3 2.6 1.7', 'D -1.4 0; w -2.2 4; w 2.3 3.9; o -1.8 7; w 1.4 7.1; w -.2 10; S -3 11.6', 'w .6 1.5; w -2.2 4; w 1.7 3.9; w -2.6 7.1; B -1.6 9.6'] }] };
    const H = new House(spec, q), t = .45, e = 4 - t; H.tier(spec.tiers[0], 0); const m = pen(), levels = [0, ...fl], F = H.F[0];
    if (q < 2) H.rim(F[0], stubs(q)(-3.74, 3.74, 12.6, 12.6, []), t, (p, r) => abs(p[0]) > 3.5 || p[1] < .02 && r[1] < .02);
    levels.forEach((y, k) => {
      const y1 = (levels[k + 1] ?? top + .3) - .3, wall = washed(k + 1, y), f = { map: flat(0, zb), n: [0, 0, 1], u: [1, 0, 0] };
      if (q === 2) { const a = pen(); quad(a, [[-e, y, zb], [e, y, zb], [e, y1, zb], [-e, y1, zb]], [0, 0, 1]); H.s.add(a, 'plaster', { tint: tone(WASH[(k + 1) % 4], .5) }); if (k) { const d = pen(); quad(d, [[-e, y, zf - .6], [e, y, zf - .6], [e, y - .3, zf - .6], [-e, y - .3, zf - .6]], [0, 0, 1]); H.s.add(d, 'plaster', { tint: [.6, .56, .5] }); } return; }
      // the wall at the back of the room, with its door, its niches and the ghost of a shelf
      H.wall(f, [[[-e, y], [e, y], [e, y1], [-e, y1]]], q ? [] : parse(['A 1.6 .01; i -1.6 1', 'A -1.7 3.22; i 1.2 4.5', 'A 1.5 6.32; i -.4 7.5; i -1.9 7.5', 'a -.4 9.37; m 1.9 10.4'][k]), { paint: wall, thick: .3 }); if (q === 1) { const d = pen(), x = [1.6, -1.7, 1.5, -.4][k]; quad(d, [[x - .7, y, zb + .04], [x + .7, y, zb + .04], [x + .7, y + 2.4, zb + .04], [x - .7, y + 2.4, zb + .04]], [0, 0, 1]); H.s.add(d, 'plaster', { tint: C.deep }); }
      const w = pen(); for (const x of [-1, 1]) quad(w, [[x * e, y, zb], [x * e, y, zf - t], [x * e, y1, zf - t], [x * e, y1, zb]], [-x, 0, 0]); H.s.add(w, 'plaster', { tint: wall });
      if (!k) return; const rnd = rng(k * 7 + 3), j = () => rnd() * 1.1, lie = [[-e, zb], [-e, zf - .5], [-2.4, zf - .5 - j()], [-1, zf - .7 - j() * (k === 2 ? 2 : 1)], [.6, zf - .6 - j() * (k === 2 ? 2 : 1)], [2.2, zf - .5 - j()], [e, zf - .5], [e, zb]];
      H.slab(lie, y, .3, (a, b) => a[1] > zb + .1 && b[1] > zb + .1); if (q) return; const b = pen(); for (const x of [-2.6, -.9, .8, 2.6]) { const z1 = zf - .5 + rnd() * .9 - .5, a = rnd() < .3 ? .16 : .02; block(b, (u, v, w) => [x + u, y - .3 + v - w * a, zb + w], -.08, .08, -.17, 0, 0, z1 - zb, { skip: 'kt', grain: 'w' }); } H.s.add(b, 'planks', { tint: timber(.8) });
    });
    const roof = [[-3.7, -5.7], [-3.7, zf - .3], [-2, zf - 1], [-.4, zf - 2.1], [1.2, zf - 1.7], [2.6, zf - .7], [3.7, zf - .3], [3.7, -5.7]]; if (q < 2) H.slab(roof, top, .3, (a, b) => a[1] > -5 && b[1] > -5); else { quad(m, [[-4, 12.3, -6], [4, 12.3, -6], [4, 12.3, zf - 1], [-4, 12.3, zf - 1]], [0, 1, 0]); H.s.add(m, 'plaster', { tint: [.8, .78, .72] }); }
    heap(H.s, 0, 3.4, 3.95, 2.6, 2.7, q, 21, { stones: 6, lumps: 4, beams: 2, lean: .45 }); if (q < 2) H.drift([-4, 4, -6, zf], [0, .8, .6, .7], [[1.4, -6]]);
    const s = H.done({ reach: 3, dark: .32 }); if (!q) HOUSES.house_i = { windows: H.windows, doors: H.doors }; return s;
  });
}
// 8 x 8, 10.2 m. The one that sags: it leans on two buttresses at its right (+x), its roof dips, cracks run from every sill.
house('house_j', {
  seed: 97, lime: [1.0, .925, .8], salt: [.9, .5, .6, .8], doorsAt: [[-2.6, 4]],
  bend: (x, y, z) => { const k = y / 10, e = smooth(3, -4, z) * .1; return [x + (x < 3.1 || y > 4.7 ? .5 * k + .22 * k * k : .1 * k) + .05 * noise(y * .4, z * .3, 3), y * (1 - .035 * smooth(-4, 4, x) - .03 * smooth(3.4, 0, abs(x + .6)) * smooth(3, 8, y)) , z + e * k + .06 * noise(x * .3, y * .4, 9) * min(1, k * 2)]; },
  tiers: [
    { r: [-4, 3.1, -4, 4], y1: 7.5, bite: [[0, .8, 1.5, .5], [1, 1, 1.2, .4]], sides: [
      'D -2.1 0; w .9 1.5; m 2.7 1.9; w -2.2 4; B .5 4; m 2.6 4.4; P -.4 5.9 1.5 .8; K 1 1.4 .1 .05; K -2.3 6.9 5.2 .06', 'w 0 1.4; w -2.2 4.7; s .2 4.8; w 2.3 4.6; P 0 3.7 2.6 1.3', 'w -1.8 1.5; m .5 1.8; w 2.1 3.9; o -.9 4; P 1.6 1.4 2 1.6; K -1.6 6.8 5.2 .05', 'm -2.3 1.8; w .2 1.5; w -1.4 3.9; m 1.1 4.3; w 2.7 4; P -1.2 5.9 1.6 1; K .3 1.4 .1 .05'] },
    { r: [-4, 1.3, -4, .6], on: 0, y1: 10.5, dots: 3, bite: [[0, 1.2, 1, .5]], sides: ['w -1 7.7; A 1.3 6.67', 'w -.6 7.8; m 1.3 8.1', 'w .8 7.8; m -1.3 8', 'w -1 7.8; w 1.3 7.9; P .1 9.75 1.5 .7'] }
  ],
  more(H, q) { for (const z of [2.6, -2.5]) pier(H, flat(3.02, z, Math.PI / 2), 1.3, 4.6, .98, q); }
});
// A sloping pier against a wall: w wide, h high, d deep at its foot; f: a frame of reference on the wall's face.
function pier(H, f, w, h, d, q, back = false) {
  const m = pen(), x = w / 2, P = (e, k) => [f(e * x * lerp(1.08, .92, k), h * k, lerp(d, .16, k ** .8)), f(e * x * lerp(1.08, .92, k), h * k, 0)], L = q === 2 ? [0, 1] : q ? [0, .5, 1] : [0, .22, .5, .78, 1], o = f(0, 0, 0), N = sub(f(0, .2, 1), o), U = sub(f(1, 0, 0), o), s = [U.map(v => -v), U], sn = e => unit(add(N, s[e], .55));
  for (let k = 1; k < L.length; k++) { const a = [P(-1, L[k - 1]), P(1, L[k - 1])], b = [P(-1, L[k]), P(1, L[k])]; quad(m, [a[0][0], a[1][0], b[1][0], b[0][0]], N, { ns: [sn(0), sn(1), sn(1), sn(0)] }); for (const e of [0, 1]) quad(m, [a[e][0], a[e][1], b[e][1], b[e][0]], s[e], { ns: [unit(add(s[e], N, .55)), s[e], s[e], unit(add(s[e], N, .55))] }); }
  quad(m, [P(-1, 1)[0], P(1, 1)[0], P(1, 1)[1], P(-1, 1)[1]], [0, 1, 0]); if (back) quad(m, [P(-1, 0)[1], P(1, 0)[1], P(1, 1)[1], P(-1, 1)[1]], N.map(v => -v)); H.s.add(m, 'plaster', { tint: H.paint });
}

/* ---------------------------------------------------------------- houses one can walk into
   The ground floor is a room with walls half a metre thick, a ceiling on beams at 3.1 m, and floors above like any house. */
const ROOM = 3.1, THICK = .5;
function room(H, T, k, q, { opens = [], wash = 0, floor = [.95, .92, .86] } = {}) {
  const [x0, x1, z0, z1] = T.r, F = H.F[k], tint = washed(wash), t = THICK;
  F.forEach((f, j) => { const e = f.half - t; H.behind(f, [[[-e, 0], [e, 0], [e, ROOM], [-e, ROOM]]], t, { tint, rim: false, opens: q ? [] : parse(opens[j]) }); });
  const m = pen(), a = [x0 + t, x1 - t, z0 + t, z1 - t], n = q ? 1 : 3; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const X = e => lerp(a[0], a[1], e / n), Z = e => lerp(a[2], a[3], e / n); quad(m, [[X(i), .02, Z(j)], [X(i + 1), .02, Z(j)], [X(i + 1), .02, Z(j + 1)], [X(i), .02, Z(j + 1)]], [0, 1, 0]); }
  quad(m, [[a[0], ROOM, a[2]], [a[1], ROOM, a[2]], [a[1], ROOM, a[3]], [a[0], ROOM, a[3]]], [0, -1, 0], { c: [.6, .56, .5] }); H.s.add(m, 'plaster', { tint: floor }); if (q) return;
  const b = pen(), c = (a[2] + a[3]) / 2, l = (a[3] - a[2]) / 2, N = Math.round(l * 2 / 1.35); for (let i = 0; i < N; i++) { const z = lerp(a[2], a[3], (i + .5) / N); block(b, flat((a[0] + a[1]) / 2, z), a[0] - (a[0] + a[1]) / 2, (a[1] - a[0]) / 2, ROOM - .17, ROOM + .02, -.08, .08, { skip: 'tlr', grain: 'u' }); quad(b, [[a[0], ROOM - .17, z - .08], [a[1], ROOM - .17, z - .08], [a[1], ROOM + .02, z - .08], [a[0], ROOM + .02, z - .08]], [0, 0, -1], { along: [1, 0, 0] }); } H.s.add(b, 'planks', { tint: timber(.7) });
}
// Salt blown in and lying in a corner or along a wall.
function mound(s, x, z, rx, rz, h, seed, q) {
  const m = pen(), n = q ? 6 : 11, id = [], top = dab(m, [x + .12 * rx, h * .93, z - .1 * rz], [0, 1, 0], [x, z]); for (const [r, y] of q ? [[1, -.01]] : [[.3, .84], [.62, .36], [1, -.01]]) id.push(Array.from({ length: n }, (_, k) => { const a = (k + r) / n * TAU, w = r * (.78 + .55 * (noise(cos(a) * 1.4, seed, sin(a) * 1.4) * .5 + .5)), p = [x + cos(a) * rx * w, y < 0 ? y : y * h * (.8 + .4 * noise(cos(a) * 2, seed + 5, sin(a) * 2)), z + sin(a) * rz * w]; return dab(m, p, unit([cos(a) * h, max(rx, rz) * (r < .5 ? 1.8 : .9), sin(a) * h]), [p[0], p[2]]); }));
  for (let k = 0; k < n; k++) { const e = (k + 1) % n; m.i.push(top, id[0][e], id[0][k]); for (let r = 1; r < id.length; r++) m.i.push(id[r - 1][k], id[r - 1][e], id[r][e], id[r - 1][k], id[r][e], id[r][k]); }
  s.add(m, 'salt', { tint: C.salt });
}
function openHouse(name, spec, inside) {
  parts[name] = () => lods(q => {
    const H = new House({ open: true, ...spec }, q); spec.tiers.forEach((T, k) => H.tier(T, k)); if (q < 2) { inside(H, q); H.drift(spec.tiers[0].r, spec.salt, spec.doorsAt); }
    const s = H.done(); if (!q) HOUSES[name] = { windows: H.windows, doors: H.doors }; return s;
  });
}
// 8 x 8, 10.9 m. Door in front (+z, x -1.4), two windows; a bench, niches, a stair that breaks off under the ceiling.
openHouse('house_open_a', {
  seed: 104, lime: [1.05, .96, .87], bend: sway(104, [.02, 0], .03), salt: [.6, .8, .5, .7], doorsAt: [[-1.4, 4, 1.4]], mid: 5,
  tiers: [
    { r: [-4, 4, -4, 4], y1: 7.7, thick: THICK, bite: [[0, 2.2, 1.2, .5]], sides: ['X -1.4 0; W 1.7 1.25; w -2.4 4.2; s 0 4; w 2.3 4.1; P .3 3.2 1.6 .8; S 3.2 6.9', 'W .6 1.3; w -1.9 4; m 1.4 4.4; P -2.1 1.4 1.9 1.6', 'w -1.8 4; m .4 4.3; o 2.4 4; P .4 1.5 3 1.7', 'm -2 4.4; w .8 4; P 1.4 1.6 2 1.8; V 0 5.9 5 1.3'] },
    { r: [-1, 4, -4, 1.6], on: 0, y1: 10.9, dots: 3, sides: ['A -1.2 6.87; m 1.2 8.2', 'w -.9 8; w 1.1 8.1', 'w 0 8', 'm .2 8.2'] }
  ]
}, (H, q) => {
  room(H, H.spec.tiers[0], 0, q, { opens: ['', '', 'i -2.2 1.2; i -.9 1.3; i .6 1.15', ''], wash: 1 });
  const m = pen(), d = pen(); block(m, flat(-.7, -3.5), -2.75, 1.9, 0, .46, 0, .55); steps(m, flat(3.5, 2.6, Math.PI / 2), 7, .3, .34, -1.1, 0, { side: false }); if (!q) steps(m, (u, v, w) => [3.5 + w, v, 2.6 - u], 7, .3, .34, 0, -1.1, { side: false });
  const f = (u, v, w) => [2.4 + w, v, 2.6 - u]; for (let k = 0; k < 7; k++) quad(m, [f(k * .34, 0, 0), f((k + 1) * .34, 0, 0), f((k + 1) * .34, (k + 1) * .3, 0), f(k * .34, (k + 1) * .3, 0)], [-1, 0, 0]); quad(m, [f(2.38, 0, 0), f(2.38, 0, 1.1), f(2.38, 2.1, 1.1), f(2.38, 2.1, 0)], [0, 0, -1]);
  quad(d, [[2.4, ROOM - .012, -2.9], [3.5, ROOM - .012, -2.9], [3.5, ROOM - .012, .6], [2.4, ROOM - .012, .6]], [0, -1, 0]); H.s.add(d, 'plaster', { tint: C.deep }); H.s.add(m, 'plaster', { tint: washed(1) }); mound(H.s, -2.9, 2.7, 1.1, 1.3, .55, 4, q);
});
// 8 x 12, 11.2 m. A house one can walk through: a door in front (+z, x 1.3) and one behind (x -1.2), an arch between its two rooms.
openHouse('house_open_b', {
  seed: 113, lime: [.98, .965, .92], bend: sway(113, [-.04, .02], .03), salt: [.7, .9, .4, .6], doorsAt: [[1.3, 6, 1.4], [-1.2, -6, 1.4]], mid: 5,
  tiers: [
    { r: [-4, 4, -6, 6], y1: 7.6, thick: THICK, dots: 3, bite: [[1, 3.2, 1.3, .5]], sides: ['X 1.3 0; W -1.7 1.3; w -2.3 4; B .9 3.9; P -.9 3.1 1.5 .8', 'W -3 1.3; w -3.8 4; m -.9 4.3; w 2.6 4; P 1.6 1.7 3 2; S 4.6 6.8', 'X 1.2 0; w -1.9 4; s 1.4 4.1; P -2 1.6 2 1.6', 'W 2.9 1.3; o -3.4 4; w .2 4.1; m 3 4.4; P -1.7 1.5 3 1.6'] },
    { r: [-4, 4, -6, -.6], on: 0, y1: 11.2, dots: 3, sides: ['A 1.4 6.77; w -1.6 7.9', 'w 0 7.9; L 0 10.2 4', 'w -1.8 7.9; w 1.2 8; V 0 10.1 4 1.7', 'B .4 7.7'] }
  ]
}, (H, q) => {
  room(H, H.spec.tiers[0], 0, q, { opens: ['', 'i -1.6 1.2; i -3 1.3', '', 'i 3.6 1.2'], wash: 2 });
  const f = { map: flat(0, .2), n: [0, 0, 1], u: [1, 0, 0] }, tint = washed(0), l = [[-3.5, 0], [3.5, 0], [3.5, ROOM], [-3.5, ROOM]]; H.wall(f, [l], parse('X -.2 .012'), { paint: tint, thick: .4 }); H.behind(f, [l], .4, { tint, rim: false });
  const m = pen(); block(m, flat(-3.5, -3.3, Math.PI / 2), -2, 1.6, 0, .44, 0, .6, { skip: 'k' }); block(m, flat(3.5, 3.6, -Math.PI / 2), -1.4, 1.4, 0, .8, 0, .7, { skip: 'k' }); H.s.add(m, 'plaster', { tint }); mound(H.s, 2.7, -4.9, 1.2, 1, .7, 7, q); mound(H.s, -2.9, 5, .9, .8, .4, 8, q);
});
// 8 x 8, 8.4 m. The shop: a wide arch onto the street (+z, 2.7 m clear), a counter, shelves cut into the wall, a side door (+x).
openHouse('house_open_c', {
  seed: 121, lime: [1.07, 1.045, 1.0], bend: sway(121, [.03, -.03], .03), salt: [.4, .6, .8, .8], doorsAt: [[-.7, 4, 2], [4, 1.8, 1.4]], mid: 5,
  tiers: [
    { r: [-4, 4, -4, 4], y1: 4.5, thick: THICK, dots: 3, bite: [[0, -3, .9, .4]], sides: ['Y -.7 0; m 2.7 1.8; L 0 3.45 7.4', 'X -1.8 0; m 1.2 1.9; P 2.4 2.9 1.8 1', 'w -1 1.4; m 2 1.8; P .5 1.4 1.4 1.8', 'W .6 1.3; P -2 1.5 2 1.8; S 2.7 3.8'] },
    { r: [-4, 2, -4, 1.2], on: 0, y1: 8.4, dots: 3, sides: ['A -1.2 3.67; s 1.4 4.7', 'w 0 4.8; P -1.3 6 1.2 1', 'w -1.6 4.7; m 1 5', 'B 0 4.6'] }
  ]
}, (H, q) => {
  room(H, H.spec.tiers[0], 0, q, { opens: ['', 'i -1.4 1.3', 'i -2.5 1.95; i -1.3 1.95; i -.1 1.95; i -1.9 .85; i -.7 .85', ''], wash: 0 });
  const m = pen(), t = pen(); block(m, flat(-1.4, -1.2), -1.7, 1.3, 0, .98, -.3, .3); H.s.add(m, 'plaster', { tint: washed(3) }); block(t, flat(-1.4, -1.2, .03), -1.8, 1.4, .98, 1.05, -.36, .38, { skip: 'b', grain: 'u' }); H.s.add(t, 'planks', { tint: timber(1) }); mound(H.s, 2.7, -2.8, 1.1, 1, .8, 5, q); mound(H.s, -2.6, 3, .9, .6, .3, 6, q);
});

/* ---------------------------------------------------------------- ruins, walls, and what stands in the lanes */
const solo = (seed, more) => q => new House({ seed, tiers: [], ...more }, q);
// 8 x 8: three walls still up to 7.6 m, open to the front (+z). A doorway through the back wall (x .9), a corner of the first floor left hanging.
parts.house_ruin = () => lods(q => {
  const H = solo(131, { lime: [1.02, .975, .9], open: true, bend: sway(131, [0, -.05], .04) })(q), t = .5, pick = l => q ? l.filter((_, k) => k < 2 || k % (q * 2) === 0 || k === l.length - 1) : l, F = [[4, (u, v, w) => [u, v, 4 + w], [0, 0, 1], [1, 0, 0]], [4, (u, v, w) => [4 + w, v, -u], [1, 0, 0], [0, 0, -1]], [4, (u, v, w) => [-u, v, -4 - w], [0, 0, -1], [-1, 0, 0]], [4, (u, v, w) => [-4 - w, v, u], [-1, 0, 0], [0, 0, 1]]].map(([half, map, n, u]) => ({ half, map, n, u }));
  const L = [[[-4, 0], [-2.8, 0], [-2.95, .9], [-3.3, 1.3], [-3.4, 2], [-4, 2.3]], [[-4, 0], [4, 0], [4, 5.3], [2.9, 5], [2.3, 3.7], [1.2, 3.6], [.5, 2.6], [-.9, 2.4], [-1.5, 1.3], [-2.9, 1.1], [-3.3, .5], [-4, .4]], [[-4, 0], [4, 0], [4, 7.5], [3, 7.7], [2.1, 7], [1.3, 5.9], [.1, 5.7], [-.8, 6.6], [-1.9, 6.4], [-2.4, 5.2], [-4, 5.3]], [[-4, 0], [4, 0], [4, 2.3], [3.1, 3.4], [2, 3.6], [1.2, 5.3], [-.6, 5.6], [-1.5, 6.9], [-2.8, 7], [-4, 7.5]]];
  const O = ['', 'W 2 1.4; P -.6 1.4 1.4 1.2', 'X -.9 .012; W 2 4.1; W -2.6 1.5; P 1.2 2 2.2 1.5', 'W -1.6 1.4; W -1.4 4.2; m 1.4 1.8; P 2.6 1.8 1.5 1.4'], tint = (...a) => a[1] < 3.2 ? washed(0)(...a) : washed(1, 3.3)(...a);
  F.forEach((f, j) => { const l = [pick(L[j])]; H.wall(f, l, q === 2 ? [] : parse(O[j]), { thick: t }); H.behind(f, l, t, { tint, whole: (p, e) => p[1] < .02 && e[1] < .02 || abs(p[0]) === 4 && p[0] === e[0] && j, opens: q ? [] : parse(['', '', 'i -.7 1.3; i -2.4 1.2', 'i -.4 1.2'][j]) }); });
  if (q < 2) { H.slab([[-3.6, -3.6], [-.2, -3.6], [-.9, -2.4], [-1.5, -2], [-2, -.8], [-3.1, -.1], [-3.6, .4]], 3.3, .3, (a, b) => max(a[0], b[0]) > -3.5 && max(a[1], b[1]) > -3.5); const b = pen(); for (const [z, l] of [[-2.9, 3.4], [-1.7, 2.6], [-.5, 1.5]]) block(b, flat(-3.6, z), 0, l, 2.82, 3, -.08, .08, { skip: 'l', grain: 'u' }); if (!q) H.s.add(b, 'planks', { tint: timber(.8) }); mound(H.s, -2.6, -2.4, 1.3, 1.4, .7, 3, q); }
  heap(H.s, 2, -1.9, 1.9, 2, 1.3, q, 31, { stones: 12, lumps: 3, beams: 3 }); if (q < 2) H.drift([-4, 4, -4, 4], [null, .5, .7, .8], [[.9, -4, 1.5]]);
  return H.done({ reach: 3, dark: .26 });
});
// 8 x 8: what a house leaves when all of it has come down, 2.5 m high in the middle, a piece of its wall sticking out.
parts.house_rubble = () => lods(q => {
  const H = solo(141, { lime: [1.02, .98, .92] })(q), s = H.s; heap(s, 0, 0, 4, 4, 2.3, q, 41, { stones: 34, lumps: 10, beams: 7 });
  const a = .62, f = { map: (u, v, w) => { const y = .55 + v * cos(a) + w * sin(a), z = -1.2 - v * sin(a) + w * cos(a); return [-1.1 + u * .96 + z * .1, y, z + u * .28]; }, n: unit([0, sin(a), cos(a)]), u: unit([.96, 0, .28]) }, l = [[[-1.7, 0], [1.6, 0], [1.75, 1.1], [1.2, 1.9], [.5, 2.1], [.1, 2.8], [-.9, 2.6], [-1.3, 1.8], [-1.8, 1.5]]];
  if (q < 2) { H.wall(f, l, parse('W -.2 .6'), { thick: .42 }); H.spec.open = true; H.behind(f, l, .42); } else { const m = pen(); quad(m, l[0].map(p => f.map(...p, 0)), f.n); quad(m, l[0].map(p => f.map(...p, -.4)), f.n.map(v => -v)); s.add(m, 'plaster', { tint: C.lime }); }
  return H.done({ reach: 1.6 });
});
// 4 m of garden wall, 1.75 m high, .4 thick: whole at its left end (x -2), broken down at its right.
parts.lane_wall = () => lods(q => {
  const H = solo(151, { lime: [1.03, 1, .94] })(q), f = { map: flat(0, .2), n: [0, 0, 1], u: [1, 0, 0] }, l = [[-2, 0], [2, 0], [1.92, .5], [1.5, .62], [1.35, 1.1], [.95, 1.2], [.7, 1.68], ...(q ? [] : [[-.6, 1.78]]), [-2, 1.75]]; if (q === 2) l.splice(3, 2);
  H.wall(f, [l], q ? [] : parse('P -.9 .9 1.3 .8')); H.behind(f, [l], .4, { whole: (p, e) => p[1] < .02 && e[1] < .02 || p[0] === -2 && e[0] === -2 || p[1] > 1.65 && e[1] > 1.65, opens: q ? [] : parse('P -.3 1 1 .7') });
  const m = pen(), top = l.filter(p => p[1] > 1.65); for (let k = 1; k < top.length; k++) quad(m, [[...top[k - 1], .2], [...top[k], .2], [...top[k], -.2], [...top[k - 1], -.2]], [0, 1, 0], { ns: [1, 1, -1, -1].map(e => unit([0, .8, e])) }); quad(m, [[-2, 0, .2], [-2, 1.75, .2], [-2, 1.75, -.2], [-2, 0, -.2]], [-1, 0, 0]); H.s.add(m, 'plaster', { tint: H.paint });
  if (q < 2) { H.drift([-1.95, 1.7, -.2, .2], [.35, .1, .4, .1]); const st = pen(), rnd = rng(5); for (let k = 0; k < (q ? 2 : 6); k++) lump(st, 1.5 + rnd() * .5, 0, (rnd() - .5) * .9, .3 + rnd() * .2, .22, .26, rnd, { k: .7 }); H.s.add(st, 'stone', { tint: [1.45, 1.4, 1.3] }); } return H.done({ reach: 1.2 });
});
// 4 m of high wall, 3.7 m, with an arched gateway 1.9 m clear and 2.6 high in its middle; joins lane_wall and the houses' sides.
parts.lane_gate = () => lods(q => {
  const H = solo(157, { lime: [1.04, 1, .93] })(q), f = { map: flat(0, .25), n: [0, 0, 1], u: [1, 0, 0] }, n = [6, 4, 2][q], arc = [[-.95, 0]]; for (let k = 0; k <= n; k++) { const a = Math.PI * (1 - k / n); arc.push([cos(a) * .95, 1.65 + sin(a) * .95]); } arc.push([.95, 0]);
  const top = q === 2 ? [[2, 3.45], [-2, 3.5]] : [[2, 3.45], [1.1, 3.5], [.3, 3.72], [-.6, 3.74], [-1.2, 3.52], [-2, 3.5]], l = [[-2, 0], ...arc, [2, 0], ...top];
  H.wall(f, [l], q ? [] : parse('P -1.5 1 .7 1.2; P 1.45 2.6 .8 1')); H.behind(f, [l], .5, { rim: false }); const m = pen(); for (let k = 1; k < arc.length; k++) { const a = arc[k - 1], b = arc[k]; quad(m, [[...a, .25], [...b, .25], [...b, -.25], [...a, -.25]], [-(a[0] + b[0]), a[1] < 1.6 || b[1] < 1.6 ? 0 : -1.5, 0]); } for (let k = 1; k < top.length; k++) quad(m, [[...top[k - 1], .25], [...top[k], .25], [...top[k], -.25], [...top[k - 1], -.25]], [0, 1, 0], { ns: [1, 1, -1, -1].map(e => unit([0, .8, e])) });
  for (const x of [-2, 2]) quad(m, [[x, 0, .25], [x, x > 0 ? 3.45 : 3.5, .25], [x, x > 0 ? 3.45 : 3.5, -.25], [x, 0, -.25]], [x, 0, 0]);
  if (q < 2) for (const x of [-1, 1]) block(m, flat(x * .95, 0), -.12, .12, 1.52, 1.66, -.31, .31); H.s.add(m, 'plaster', { tint: H.paint }); if (!q) { const d = H.drift; for (const x of [-1.5, 1.5]) d.call(H, [x - .5, x + .5, -.25, .25], [.5, .05, .6, .05]); } return H.done({ reach: 1.5 });
});
// An arch across a lane 6 m wide, 1.7 m deep, 3 m high at its springing, 4.5 at its crown; its ends (x -3.3 and 3.3) go into the houses.
parts.arch_lane = () => lods(q => {
  const H = solo(163, { lime: [1.04, 1.0, .94], bend: (x, y, z) => [x, y - .1 * smooth(3, 0, abs(x + .5)), z + .05 * sin(x)] })(q), n = [10, 6, 4][q], D = .85, arc = []; for (let k = 0; k <= n; k++) { const a = Math.PI * (1 - k / n); arc.push([cos(a) * 3, 3 + sin(a) * 1.55]); }
  const top = q === 2 ? [[3.3, 6], [-3.3, 6.1]] : [[3.3, 6], [2.2, 5.95], [1.3, 5.62], [.8, 5.55], [.2, 5.98], [-1.4, 6.05], [-3.3, 6.1]], l = [[-3.3, 2.6], [-3, 2.75], ...arc, [3, 2.75], [3.3, 2.6], ...top], F = [1, -1].map(e => ({ map: flat(0, e * D, e > 0 ? 0 : Math.PI), n: [0, 0, e], u: [e, 0, 0] }));
  H.wall(F[0], [l], q ? [] : parse('P 1.9 5 1.3 .9; m -1.9 4.9')); H.wall(F[1], [l.map(p => [-p[0], p[1]])], q ? [] : parse('P 1.6 5.2 1.6 .8')); const m = pen(), P = (p, e) => [p[0], p[1], e * D];
  const under = [[-3.3, 2.6], [-3, 2.75], ...arc, [3, 2.75], [3.3, 2.6]], nn = p => unit([-p[0] / 9, -(p[1] - 2.6) / 2.4 - .02, 0]); for (let k = 1; k < under.length; k++) { const a = under[k - 1], b = under[k]; quad(m, [P(a, 1), P(b, 1), P(b, -1), P(a, -1)], [-(a[0] + b[0]), -2, 0], { ns: k > 2 && k < under.length - 2 ? [nn(a), nn(b), nn(b), nn(a)] : null }); }
  for (let k = 1; k < top.length; k++) quad(m, [P(top[k - 1], 1), P(top[k], 1), P(top[k], -1), P(top[k - 1], -1)], [0, 1, 0], { ns: [1, 1, -1, -1].map(e => unit([0, 1.4, e])) }); H.s.add(m, 'plaster', { tint: H.paint });
  if (!q) H.late.push(() => { for (const [w, u, v] of [[0, -1.2, 5.6], [0, .5, 5.3], [1, -.4, 5.5], [1, -2.2, 5.7]]) H.streak(H.walls[w], u, v, .8, .9, .7); }); return H.done({ reach: 2 });
});
// A room built over a lane: 6.6 m wide (its ends go into the houses), 8 m along the lane, a vaulted way beneath it 5 m clear and
// 4.2 high (roof). Windows look up and down the lane; its two long sides (x) are blank, they stand against the houses.
parts.lane_passage = () => lods(q => {
  const n = [8, 6, 4][q], arc = []; for (let k = 0; k <= n; k++) { const a = Math.PI * (1 - k / n); arc.push([cos(a) * 2.5, 2.6 + sin(a) * 1.6]); }
  const cut = (a, b, ya, yb, r) => [[[a, 0], [-2.5, 0], ...arc, [2.5, 0], [b, 0], ...r.map(v => [b, v]), [b, yb], [a, ya], ...r.slice().reverse().map(v => [a, v])]];
  const T = { r: [-3.3, 3.3, -4, 4], y1: 8.3, para: .7, soft: .12, loops: { 0: cut, 2: cut }, mid: 4, sides: ['B -.3 4.95; m 2 5.4; m -2.3 5.3; S 2.6 7.5', '', 'w -1.4 5; s .9 5.1; P -2.5 5.8 .9 1', ''] }, H = solo(171, { lime: [1.03, .985, .91], tiers: [T], bend: sway(171, [0, 0], .03) })(q); H.tier(T, 0);
  if (q === 2) { const d = pen(); for (const e of [1, -1]) quad(d, [[-2.5, 0, e * 4.05], [2.5, 0, e * 4.05], ...arc.slice().reverse().map(p => [p[0], p[1], e * 4.05])], [0, 0, e]); H.s.add(d, 'plaster', { tint: [.2, .19, .175] }); return H.done(); }
  const m = pen(), z = q ? [-4, 4] : [-4, -1.4, 1.3, 4], N = p => unit([-p[0], -(p[1] - 2.6) * 1.5, 0]); for (let j = 1; j < z.length; j++) { for (let k = 1; k < arc.length; k++) { const a = arc[k - 1], b = arc[k]; quad(m, [[...a, z[j]], [...b, z[j]], [...b, z[j - 1]], [...a, z[j - 1]]], [-(a[0] + b[0]), -2, 0], { ns: [N(a), N(b), N(b), N(a)] }); } for (const x of [-2.5, 2.5]) quad(m, [[x, 0, z[j]], [x, 2.6, z[j]], [x, 2.6, z[j - 1]], [x, 0, z[j - 1]]], [-x, 0, 0]); }
  if (!q) { for (const a of [-1.35, 1.3]) { for (let k = 1; k < arc.length; k++) { const p = [arc[k - 1], arc[k]].map(v => [v[0] * .93, 2.6 + (v[1] - 2.6) * .91]); quad(m, [[...p[0], a + .25], [...p[1], a + .25], [...p[1], a - .25], [...p[0], a - .25]], [-(p[0][0] + p[1][0]), -2, 0]); for (const e of [1, -1]) quad(m, [[...p[0], a + e * .25], [...p[1], a + e * .25], [...arc[k], a + e * .25], [...arc[k - 1], a + e * .25]], [0, 0, e]); } for (const x of [-1, 1]) block(m, flat(x * 2.42, a), -.1, .1, 0, 2.62, -.25, .25, { skip: 'tb' }); } const b = pen(); block(b, flat(-2.5, -2.7, Math.PI / 2), -1, 1, 0, .45, 0, .45); H.s.add(b, 'plaster', { tint: H.paint }); }
  H.s.add(m, 'plaster', { tint: (...a) => tone(H.paint(...a), .9) }); if (!q) for (const [x, zz] of [[-2.4, 1.6], [2.3, -2.9], [2.35, 2.6]]) mound(H.s, x, zz, .5, 1.2, .4, x * 3 + zz, q); return H.done({ reach: 2.6 });
});
// A stair against a wall, 5.5 m long, 4 m up from left to right to a landing 1.2 m long; its back (z -.65) goes against a wall.
parts.lane_stair = () => lods(q => {
  const H = solo(181, { lime: [1.05, 1.01, .94] })(q), n = [14, 7, 3][q], X = -2.75, run = 4.3, H4 = 4, f = { map: flat(0, .65), n: [0, 0, 1], u: [1, 0, 0] }, l = [[X, 0], [2.75, 0], [2.75, H4]], m = pen(), rnd = rng(7), wear = Array.from({ length: n + 1 }, () => q ? 0 : (rnd() - .5) * .05); l.push([X + run, H4]);
  for (let k = n - 1; k >= 0; k--) { const x = X + run * k / n, y = H4 * (k + 1) / n; if (k < n - 1) l.push([X + run * (k + 1) / n, y + (k < n - 1 ? 0 : 0)]); l.push([x, y]); }
  H.wall(f, [l], q > 1 ? [] : parse('A 1.6 .012; P -.4 .8 1.2 .8')); for (let k = 0; k < n; k++) { const x0 = X + run * k / n, x1 = X + run * (k + 1) / n, y0 = H4 * k / n, y1 = H4 * (k + 1) / n, d = wear[k], T = [[x0, y1, .65], [x1, y1, .65], [x1, y1, -.65], [x0, y1, -.65]]; quad(m, [[x0, y0, .65], [x0, y1, .65], [x0, y1, -.65], [x0, y0, -.65]], [-1, 0, 0]); if (q) quad(m, T, [0, 1, 0]); else { const c = [x0 + .02, y1 - .035 + d * .3, 0]; quad(m, [T[0], T[1], [x1, y1, 0], c], [0, 1, 0]); quad(m, [c, [x1, y1, 0], T[2], T[3]], [0, 1, 0]); } }
  quad(m, [[X + run, H4, .65], [2.75, H4, .65], [2.75, H4, -.65], [X + run, H4, -.65]], [0, 1, 0]); quad(m, [[2.75, 0, .65], [2.75, H4, .65], [2.75, H4, -.65], [2.75, 0, -.65]], [1, 0, 0]); { const M = mosaic([l]); for (const t of M.tris) quad(m, t.map(i => [M.pts[i][0], M.pts[i][1], -.65]), [0, 0, -1]); } H.s.add(m, 'plaster', { tint: H.paint }); if (q < 2) H.drift([X + .3, 2.75, -.65, .65], [.45, .3, null, .1], [[1.6, .65, 1.2]]);
  return H.done({ reach: 1.5 });
});
// A buttress: 1.3 m wide, 4.6 high, 1.3 deep at its foot; its back (z -.65) goes against a wall.
parts.lane_buttress = () => lods(q => { const H = solo(187, { lime: [1.02, .98, .91] })(q), f = flat(0, -.65); pier(H, f, 1.25, 4.6, 1.3, q, true); if (!q) { const st = pen(), rnd = rng(3); for (let k = 0; k < 3; k++) lump(st, -.5 + rnd() * 1.1, 0, .72 + rnd() * .1, .3, .2, .24, rnd, { k: .7 }); H.s.add(st, 'stone', { tint: [1.45, 1.4, 1.3] }); } if (q < 2) H.drift([-.6, .6, -.65, .62], [.5, .5, null, .6]); return H.done({ reach: 1.4 }); });

/* ---------------------------------------------------------------- what hangs on walls, stands on roofs and in small squares */
// The wooden box: its back (z 0) on the wall, the feet of its brackets at y 0, its floor at .62.
parts.box_window = () => lods(q => { const s = new Shape(); boxWindow(s, flat(0, 0), 0, .62, q, rng(12), { w: 1.7, h: 2, d: .8 }); return s.shade({ reach: 1, ground: false, dark: .35 }); });
// A door's leaf for the openings of house_open_*: its hinge at x 0, reaching to x 1.26; three boards, two rails, a bronze ring.
parts.house_door = () => lods(q => {
  const s = new Shape(), m = pen(), f = flat(0, 0), rnd = rng(8);
  if (q) block(m, f, .01, 1.26, .03, 2.28, -.035, .035, { skip: '' }); else {
    for (let k = 0; k < 4; k++) { const x = .01 + k * .3125, a = k === 2 ? .16 : rnd() * .05, b = rnd() * .04; block(m, f, x, x + .3, .03 + a, 2.28 - b, -.03, .03, { skip: '' }); }
    for (const [y, x1] of [[.36, 1.22], [1.86, 1.24]]) for (const e of [1, -1]) block(m, (u, v, w) => [u, v + u * .01, w * e], .03, x1, y, y + .15, .03, .065, { skip: 'k', grain: 'u' });
    const r = pen(); for (const y of [.43, 1.94]) block(r, f, -.03, .5, y - .025, y + .025, -.075, .075, { skip: '' }); s.add(r, 'verdigris', {}); for (const e of [1, -1]) s.add(tube(Array.from({ length: 9 }, (_, k) => { const a = k / 8 * TAU; return [1.1 + sin(a) * .07, 1.12 - cos(a) * .07 - .02, e * .055, .011]; }), 4, { cap: false }), 'verdigris');
  }
  s.add(m, 'planks', { tint: (x, y, z) => into(timber(1, C.wood)(x, y, z), C.salt.map(v => v * 1.6), .45 * smooth(.5, .05, y)) }); return s.shade({ reach: .5, dark: .4 });
});
// A dead shutter, hanging by its upper hinge; back at z 0, .55 x 1.25 m. It goes beside any window.
parts.house_shutter = () => lods(q => {
  const s = new Shape(), m = pen(), a = .2, f = (u, v, w) => [-.2 + u * cos(a) + (v - 1.2) * sin(a), 1.24 - u * sin(a) + (v - 1.2) * cos(a), .02 + w + (1.2 - v) * .05];
  if (q) block(m, f, 0, .46, .05, 1.2, 0, .04, { skip: 'k' }); else { for (let k = 0; k < 3; k++) block(m, f, k * .155, k * .155 + .146, .04 + [0, .07, .02][k], 1.2, 0, .032, { skip: '' }); for (const y of [.2, .9]) block(m, f, .01, .45, y, y + .1, .032, .058, { skip: 'k', grain: 'u' }); const r = pen(); block(r, f, -.05, .2, 1.0, 1.04, .03, .07, { skip: 'k' }); s.add(r, 'verdigris', {}); }
  s.add(m, 'planks', { tint: timber(1, C.grey) }); return s.shade({ reach: .4, ground: false, dark: .45 });
});
// A light behind the slats of a window of .9 x 1.2 m. Its origin is the middle of the sill on the wall's face, z outward, so
// b.whileLit(id, 'window_lit', x, z, yaw, s, y) with a row of P.HOUSES[...].windows puts it right into the hole. The lamp that
// belongs to it hangs .5 m before the wall at the sill's height + .6.
parts.window_lit = () => lods(q => {
  const s = new Shape(), m = pen(), t = pen(), n = q ? 1 : 3; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const X = k => lerp(-.47, .47, k / n), Y = k => lerp(-.02, 1.22, k / n), P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; quad(m, P.map(([a, b]) => [X(a), Y(b), -.17]), [0, 0, 1], { cs: P.map(([a, b]) => { const d = q ? .45 : Math.hypot(X(a) - .06, (Y(b) - .42) * .8), k = lerp(1.25, .3, smooth(.05, .8, d)); return [k, k * lerp(.8, 1.05, smooth(.8, .1, d)), k, .06 + .2 * smooth(.85, .05, d)]; }) }); }
  s.add(m, 'plaster', { tint: [1.6, .62, .16] }); if (q < 2) for (let k = 0; k < 5; k++) { if (k === 3) continue; const y = .05 + k * .235, a = [0, .015, -.02, 0, .05][k]; quad(t, [[-.47, y - a, -.12], [.47, y + a, -.12], [.47, y + a + .13, -.07], [-.47, y - a + .13, -.07]], [0, 0, 1]); } if (t.i.length) s.add(t, 'planks', { tint: [.3, .22, .15] }); return s;
});
// Chimneys and wind vents on one footing, for the roofs. 2.3 x 1.5 m, 2.5 high.
parts.roof_vents = () => lods(q => {
  const H = solo(193, { lime: [1.05, 1.02, .96] })(q), m = pen(), clean = lime([1.05, 1.02, .96], 193, 1), S = [[-.62, .1, .62, 1.75, .1], [.2, -.25, .5, 1.25, -.14], [.75, .22, .42, 2.1, .2]];
  block(m, flat(0, 0), -1.12, 1.12, 0, .3, -.7, .7, { skip: 'b', taper: -.05 }); H.s.add(m, 'plaster', { tint: clean });
  for (const [x, z, w, h, yaw] of S) { if (q === 2) { vent(H.s, x, .3, z, w * 1.1, h, 2, clean, yaw); continue; } vent(H.s, x, .28, z, w, h, q, clean, yaw); if (!q) { const c = pen(), f = flat(x, z, yaw, h + .41), t = w * .5; quad(c, [f(-t, 0, t), f(t, 0, t), f(0, .24, 0)], [0, .4, 1]); quad(c, [f(t, 0, t), f(t, 0, -t), f(0, .24, 0)], [1, .4, 0]); quad(c, [f(t, 0, -t), f(-t, 0, -t), f(0, .24, 0)], [0, .4, -1]); quad(c, [f(-t, 0, -t), f(-t, 0, t), f(0, .24, 0)], [-1, .4, 0]); H.s.add(c, 'plaster', { tint: clean }); } }
  return H.done({ reach: 1 });
});
// A dome on its drum, 4 m across, 3.4 high, with eight small lights round it: for roofs, or low on the ground as a cistern's.
parts.roof_dome = () => lods(q => {
  const s = new Shape(), seg = [20, 12, 8][q], arc = [7, 4, 2][q], prof = [[1.98, 0], [1.94, 1.0], [2.06, 1.04], [2.04, 1.16], [1.88, 1.2]]; if (q) prof.splice(2, 2); for (let k = 1; k < arc; k++) { const a = k / arc * Math.PI / 2; prof.push([cos(a) * 1.88, 1.2 + sin(a) * 1.82]); } prof.push(...(q ? [[0, 3.1]] : [[.2, 3.0], [.17, 3.12], [.1, 3.22], [0, 3.42]]));
  const m = lathe(prof, seg, { hard: 34 }), clean = lime([1.06, 1.03, .97], 201, 1), hurt = (x, y, z) => { const c = clean(x, y, z), a = Math.atan2(x, z); return into(c, [.62, .52, .42], .55 * smooth(.05, .6, noise(a * 3.2, y * .25, 3, 11)) * smooth(3, 1.4, y)); };
  for (let k = 0; k < m.p.length; k += 3) { const y = m.p[k + 1], b = 1 + .02 * noise(m.p[k], y, m.p[k + 2], 5); m.p[k] *= b; m.p[k + 2] *= b; } s.add(m, 'plaster', { tint: hurt });
  if (q < 2) { const d = pen(); for (let k = 0; k < 8; k++) { const f = flat(sin(k / 8 * TAU + .2) * 1.965, cos(k / 8 * TAU + .2) * 1.965, k / 8 * TAU + .2); quad(d, q ? [f(-.17, .3, .03), f(.17, .3, .03), f(.17, .78, .03), f(-.17, .78, .03)] : [f(-.17, .28, .012), f(.17, .28, .012), f(.17, .6, .012), f(.1, .75, .012), f(0, .8, .012), f(-.1, .75, .012), f(-.17, .6, .012)], sub(f(0, 0, 1), f(0, 0, 0))); if (!q) { const l = pen(); block(l, f, -.23, .23, .2, .28, -.03, .08, { skip: 'k' }); s.add(l, 'plaster', { tint: clean }); } } s.add(d, 'plaster', { tint: C.hole }); }
  return s.shade({ reach: 1.2 });
});
// A well: a curb worn by ropes, two piers and a beam with its wheel, filled to a metre under the rim with salt. 2.6 m.
parts.city_well = () => lods(q => {
  const s = new Shape(), seg = [16, 10, 6][q], paint = lime([1.03, .99, .93], 211), rnd = rng(6), prof = q === 2 ? [[1.02, 0], [.98, .86], [0, .82]] : [[1.5, 0], [1.46, .16], [1.08, .2], [1.0, .62], [1.1, .7], [1.09, .86], [1.0, .92], [.8, .9], [.72, .82], [.7, .1]], m = lathe(prof, seg, { hard: 38 });
  for (let k = 0; k < m.p.length; k += 3) { const [x, y, z] = m.p.slice(k, k + 3), a = Math.atan2(x, z), r = Math.hypot(x, z); if (y > .8 && r > .6 && r < 1.05) m.p[k + 1] -= .09 * max(0, sin(a * 5 + 1)) ** 6 + .03 * noise(a * 2, 1, 4); const j = 1 + .03 * noise(x * 2, y * 2, z * 2, 9); m.p[k] *= j; m.p[k + 2] *= j; } s.add(m, 'marble', { tint: (...a) => tone(paint(...a), 1.0) });
  if (q < 2) { s.add(lathe([[.76, .3], [.3, .42], [0, .38]], seg, { hard: 80 }), 'salt', { tint: tone(C.salt, .75) }); const H = new House({ seed: 212, tiers: [], lime: [1.03, .99, .93] }, q); for (const e of [1, -1]) { const p = pen(), f = flat(e * 1.3, 0, 0, .1); block(p, (u, v, w) => f(u * lerp(1.15, .85, v / 2.2), v, w * lerp(1.15, .85, v / 2.2)), -.2, .2, 0, e > 0 ? 2.25 : 2.2, -.24, .24, { skip: 'b' }); s.add(p, 'plaster', { tint: paint }); } const b = pen(); block(b, (u, v, w) => [u, 2.3 + v + .012 * u, w], -1.56, 1.5, 0, .17, -.1, .1, { skip: '', grain: 'u' }); s.add(b, 'planks', { tint: timber(.9) });
    if (!q) { s.add(tube(Array.from({ length: 11 }, (_, k) => { const a = k / 10 * TAU; return [cos(a) * .2, 2.02 + sin(a) * .2, 0, .03]; }), 5, { cap: false }), 'verdigris'); const w = pen(); block(w, flat(0, 0, 0, 0), -.03, .03, 1.98, 2.32, -.07, -.05, { skip: 'b' }); block(w, flat(0, 0, 0, 0), -.03, .03, 1.98, 2.32, .05, .07, { skip: 'b' }); block(w, flat(0, 0), -.04, .04, 1.98, 2.06, -.08, .08, { skip: '' }); s.add(w, 'verdigris', {}); s.add(tube([[.2, 2.0, 0, .016], [.21, 1.5, .02, .016], [.18, 1.05, .1, .016], [.3, .93, .3, .016], [.5, .9, .72, .016], [.62, .5, 1.12, .016], [.75, .22, 1.3, .016]], 4, { tile: .3 }), 'cloth', { tint: [1.3, 1.2, 1.0] }); }
    mound(s, .5, 1.25, .8, .5, .32, 5, q); mound(s, -1.4, -.4, .5, .6, .4, 6, q); }
  else { const p = pen(); for (const e of [1, -1]) block(p, flat(e * 1.3, 0), -.2, .2, 0, 2.3, -.2, .2, { skip: 'bt' }); block(p, flat(0, 0), -1.55, 1.5, 2.3, 2.46, -.1, .1, { skip: '' }); s.add(p, 'plaster', { tint: [.95, .92, .86] }); }
  return s.shade({ reach: 1.1 });
});
// A public fountain, dry: a basin 3 m wide against a stele with the rising sun on it (front +z). What ran last from its three
// mouths ran as brine and stayed: beards of salt, and a crust that fills the basin.
parts.city_fountain = () => lods(q => {
  const s = new Shape(), rnd = rng(14), paint = lime([1.02, .985, .93], 223), stone = (...a) => tone(paint(...a), 1.02), m = pen(), f = flat(0, 0);
  // basin: a rim of slabs with a rounded nose, open to the stele behind
  const ring = q === 2 ? [[-1.5, -.5], [-1.5, 1.05], [1.5, 1.05], [1.5, -.5]] : [[-1.5, -.55], [-1.5, .55], [-1.32, .9], [-.95, 1.08], [.95, 1.08], [1.32, .9], [1.5, .55], [1.5, -.55]], inn = ring.map(([x, z]) => [x * .82, z > 0 ? z * .8 : z]), hh = .72;
  for (let k = 1; k < ring.length; k++) { const a = ring[k - 1], b = ring[k], n = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2 + (abs(a[0] - b[0]) < .01 ? -(a[1] + b[1]) / 2 : 0)], P = (p, y, g = 1) => [p[0] * g, y, p[1] * (p[1] > 0 ? g : 1)]; quad(m, [P(a, 0, 1), P(b, 0, 1), P(b, hh - .16, .97), P(a, hh - .16, .97)], n); if (q < 2) { quad(m, [P(a, hh - .16, .97), P(b, hh - .16, .97), P(b, hh - .12, 1.03), P(a, hh - .12, 1.03)], add(n, [0, -1, 0])); quad(m, [P(a, hh - .12, 1.03), P(b, hh - .12, 1.03), P(b, hh, 1.01), P(a, hh, 1.01)], n); } quad(m, [P(a, hh, 1.01), P(b, hh, 1.01), [inn[k][0], hh, inn[k][1]], [inn[k - 1][0], hh, inn[k - 1][1]]], [0, 1, 0]); quad(m, [[inn[k - 1][0], hh, inn[k - 1][1]], [inn[k][0], hh, inn[k][1]], [inn[k][0], .3, inn[k][1]], [inn[k - 1][0], .3, inn[k - 1][1]]], n.map(v => -v)); }
  // stele: a round-headed slab, stepped at its foot
  const n = [12, 6, 4][q], head = [[1.25, 0], [1.25, 1.75]]; for (let k = 0; k <= n; k++) { const a = k / n * Math.PI; head.push([cos(a) * 1.12, 1.95 + sin(a) * 1.0]); } head.push([-1.25, 1.75], [-1.25, 0]); const z0 = -1.05, z1 = -.5; const face = (l, z, want) => { const M = mosaic([l]); for (const t of M.tris) quad(m, t.map(i => [M.pts[i][0], M.pts[i][1], z]), want); }; face(head, z1, [0, 0, 1]); face(head, z0, [0, 0, -1]); for (let k = 1; k < head.length; k++) quad(m, [[...head[k - 1], z1], [...head[k], z1], [...head[k], z0], [...head[k - 1], z0]], [head[k][0] + head[k - 1][0], max(0, head[k][1] + head[k - 1][1] - 3.6), 0]);
  s.add(m, 'marble', { tint: stone }); if (q === 2) { const e = pen(); quad(e, [[-1.2, .5, -.5], [1.2, .5, -.5], [1.2, .5, .85], [-1.2, .5, .85]], [0, 1, 0]); s.add(e, 'salt', { tint: C.salt }); return s.shade({ reach: 1 }); }
  // the sign: half a disc rising, nine rays
  const g = pen(), D = q ? .03 : .07, c = [0, 1.98], half = [[-.34, 0], [.34, 0]]; for (let k = 1; k < 8; k++) half.push([cos(k / 8 * Math.PI) * .34, sin(k / 8 * Math.PI) * .34]); const P = (p, w) => [c[0] + p[0], c[1] + p[1], z1 + w]; quad(g, half.map(p => P(p, D)), [0, 0, 1]); if (!q) half.forEach((p, k) => { const e = half[(k + 1) % half.length]; quad(g, [P(p, 0), P(e, 0), P(e, D), P(p, D)], [p[0] + e[0], p[1] + e[1] - .1, 0]); });
  for (let k = 0; k < (q ? 5 : 9); k++) { const a = (k + .5) / (q ? 5 : 9) * Math.PI, d = [cos(a), sin(a)], o = [-d[1], d[0]], w = q ? .06 : .035, r0 = .42, r1 = .8, l = [[d[0] * r0 - o[0] * w, d[1] * r0 - o[1] * w], [d[0] * r0 + o[0] * w, d[1] * r0 + o[1] * w], [d[0] * r1, d[1] * r1]]; quad(g, l.map(p => P(p, D * .8)), [0, 0, 1]); if (!q) l.forEach((p, j) => { const e = l[(j + 1) % 3]; quad(g, [P(p, 0), P(e, 0), P(e, D * .8), P(p, D * .8)], [p[0] + e[0] - 2 * d[0] * .55, p[1] + e[1] - 2 * d[1] * .55, 0]); }); } s.add(g, 'marble', { tint: tone([1.08, 1.04, .97], 1) }); { const l = pen(); block(l, f, -1.12, 1.12, 1.8, 1.92, z1, z1 + .1, { skip: 'k' }); s.add(l, 'marble', { tint: stone }); }
  // three mouths of old bronze, and the salt that hangs from them
  for (const x of [-.7, 0, .7]) {
    s.add(tube([[x, 1.32, z1 - .02, .085], [x, 1.33, z1 + .16, .07], [x, 1.27, z1 + .24, .075]], q ? 5 : 8, { cap: true }), 'verdigris'); const len = [.95, .7, 1.0][Math.round(x / .7) + 1];
    const strands = q ? [[0, .11]] : [[0, .1], [.07, .055], [-.08, .06]]; for (const [d, r] of strands) { const l = len * (d ? .55 + rnd() * .3 : 1), y = 1.27; s.add(tube([[x + d * .6, y, z1 + .24, r * .5], [x + d, y - l * .3, z1 + .3, r], [x + d * 1.2, y - l * .62, z1 + .31, r * .72], [x + d * 1.1, y - l, z1 + .33, d ? .008 : r * 1.4]], q ? 4 : 6, { tile: .6 }), 'salt', { tint: C.salt }); }
  }
  { const id = [], l = pen(), nx = q ? 3 : 8, nz = q ? 2 : 5; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(-1.24, 1.24, i / nx), z = lerp(-.5, .88, j / nz), y = .44 + .1 * noise(x * 2.4, 3, z * 2.4) + .3 * smooth(.55, 0, min(...[-.7, 0, .7].map(k => Math.hypot(x - k, z + .15)))) + .08 * smooth(.9, 1.2, abs(x)); id.push(dab(l, [x, y, z], [0, 1, 0], [x, z])); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; l.i.push(a, b, b + 1, a, b + 1, a + 1); } s.add(normals(l, 60), 'salt', { tint: C.salt }); }
  if (!q) { for (let k = 0; k < 9; k++) { const e = ring[1 + Math.floor(rnd() * 5)], w = ring[2 + Math.floor(rnd() * 5)] || e, t = rnd(), x = lerp(e[0], w[0], t), z = max(.2, lerp(e[1], w[1], t)), h = .16 + rnd() * .3; s.add(tube([[x * 1.02, hh - .03, z * 1.02, .05], [x * 1.04, hh - .1 - h * .4, z * 1.04, .04], [x * 1.04, hh - .1 - h, z * 1.04, .006]], 4, { tile: .6, cap: false }), 'salt', { tint: C.salt }); } mound(s, -1.35, .9, .6, .45, .34, 3, q); mound(s, 1.2, -1.15, .8, .4, .5, 9, q); }
  return s.shade({ reach: 1.1 });
});

await build(parts);
// For the lands: where every window and door of a house is (CITY_LIST=/tmp/x.json writes them out; parts-city.js holds them).
if (process.env.CITY_LIST) fs.writeFileSync(process.env.CITY_LIST, JSON.stringify(HOUSES));
