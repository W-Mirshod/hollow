// The Hollow: the last hand on every shape of Helion before it is written. Fewer corners for the same picture.
//
//   import { build } from './seams.mjs';        in place of the kit's own, at the end of each builder file
//
// A file is paid by the corner, and a corner is paid once for every normal, tint and place on the surface it has. A block with
// shaved edges is 24 places and 96 corners. Here
//   - a bevel between two wide faces takes their normals (its light runs round the edge instead of standing in a facet) and
//     their tints, so its corners are theirs. The cheek of a groove has only one wide face beside it: that one stays as it is,
//     a joint lives by its hard dark line;
//   - corners in one place that look nearly the same way become one, small facets more readily than wide ones;
//   - what is wound round a thing (a rope, a column) and meets itself a whole turn later runs there and back instead;
//   - the pieces a surface is laid on in are pushed along until they meet, what is left between them is stretched away over
//     the triangles beside (least squares), and cut open again where that would stretch it more than one sees.
// Places are never moved, no triangle is lost. LIGHTER: what is too dark for this world's shade is lifted, [times, to the
// power of]: the darkest most (a power under one), so that worn bronze still reads as bronze from the side the sun never sees.
import { TILE, build as kitBuild } from '../../plain/kit.mjs';

const LIGHTER = { iron: [1.5, .85], rock: [1.3, 1], bark: [1.4, 1], verdigris: [1.2, .75], gold: [1.08, .8], hull: [1.5, .8] };
const NARROW = .07;                                  // metres: a strip narrower than this is a bevel, a joint, an edge
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const root = (up, j) => { while (up[j] !== j) j = up[j] = up[up[j]]; return j; }, self = n => Int32Array.from({ length: n }, (_, j) => j);
const listOf = (map, k) => { let l = map.get(k); if (!l) map.set(k, l = []); return l; };

// g: one surface of a shape { p, n, uv (repeats), c, w, i }; tile: metres a repeat.
export function close(g, tile) {
  const V = g.p.length / 3, sway = v => g.w && g.w[v] || 0, P = v => [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]]; if (!g.i.length) return g;

  /* ---------- places, triangles, corners ---------- */
  const place = new Int32Array(V), at = new Map(); let places = 0;
  for (let v = 0; v < V; v++) { const k = Math.round(g.p[v * 3] * 2e3) + ',' + Math.round(g.p[v * 3 + 1] * 2e3) + ',' + Math.round(g.p[v * 3 + 2] * 2e3); let j = at.get(k); if (j === undefined) at.set(k, j = places++); place[v] = j; }
  const tris = [], corner = [], known = new Map(), here = Array.from({ length: places }, () => []);
  for (let t = 0; t < g.i.length; t += 3) {
    const id = [g.i[t], g.i[t + 1], g.i[t + 2]], [x, y, z] = id.map(v => place[v]); if (x === y || y === z || z === x) continue;
    const [a, b, c] = id.map(P), u = sub(b, a), v = sub(c, a), n = cross(u, v), l = Math.hypot(...n); if (l < 1e-10) continue;
    const T = { n: n.map(v => v / l), area: l / 2, wide: l / Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...sub(c, b))) };
    T.c = id.map(v => {
      const k = place[v] + '|' + [0, 1, 2].map(q => Math.round(g.n[v * 3 + q] * 60)).join() + '|' + Math.round(g.uv[v * 2] * 1e3) + ',' + Math.round(g.uv[v * 2 + 1] * 1e3) + '|' + [0, 1, 2, 3].map(q => Math.round(g.c[v * 4 + q] * 90)).join() + '|' + Math.round(sway(v) * 30);
      let j = known.get(k); if (j === undefined) { known.set(k, j = corner.length); corner.push({ place: place[v], p: P(v), n: [g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]], uv: [g.uv[v * 2] * tile, g.uv[v * 2 + 1] * tile], c: [0, 1, 2, 3].map(q => g.c[v * 4 + q]), w: sway(v), area: 0, wide: 0, bevel: false, tris: [] }); here[place[v]].push(j); } return j;
    });
    for (const j of T.c) { const c = corner[j]; c.area += T.area; c.wide = Math.max(c.wide, T.wide); c.tris.push(tris.length); } tris.push(T);
  }
  const N = corner.length;
  // a bevel: narrow, with wide faces beside it that look different ways
  for (const t of tris) {
    if (t.wide >= NARROW) continue; const beside = t.c.map(j => { let b = null, most = .45; for (const k of here[corner[j].place]) { const c = corner[k], d = dot(c.n, t.n); if (c.wide > t.wide * 2.2 && d > most && d < .995) { most = d; b = c.n; } } return b; });
    if (beside.some((a, i) => a && beside.some((b, k) => k > i && b && dot(a, b) < .8))) for (const j of t.c) corner[j].bevel = true;
  }

  /* ---------- which corners of a place may be one, by how they look ---------- */
  const like = (a, b) => {                           // b: the greater of the two
    if (Math.abs(a.w - b.w) > .06) return false;
    const gives = a.bevel && a.wide < NARROW && b.wide > a.wide * 2.2, wide = Math.max(a.wide, b.wide); let far = 0; for (let q = 0; q < 3; q++) far = Math.max(far, Math.abs(a.c[q] - b.c[q]));
    if (Math.abs(a.c[3] - b.c[3]) > (gives ? .12 : .06)) return false;
    if (gives) return far < .2 && a.tris.every(k => dot(tris[k].n, b.n) > .5);
    return dot(a.n, b.n) > (wide < .06 ? .47 : wide < .1 ? .62 : wide < .2 ? .766 : .84) && far < (wide < .1 ? .2 : .15);
  };
  const look = self(N), join = [];
  for (const list of here) {
    if (list.length < 2) continue; list.sort((a, b) => (corner[b].wide > NARROW) - (corner[a].wide > NARROW) || corner[b].area - corner[a].area); const kept = [];
    for (const j of list) { let best = -1, top = -2; for (const k of kept) if (like(corner[j], corner[k])) { const s = dot(corner[j].n, corner[k].n) - Math.min(.3, Math.hypot(corner[j].uv[0] - corner[k].uv[0], corner[j].uv[1] - corner[k].uv[1]) * .1); if (s > top) { top = s; best = k; } } if (best < 0) kept.push(j); else { look[j] = best; join.push([j, best]); } }
  }
  const mix = new Map(); corner.forEach((c, j) => {  // (a bevel has no say in what it becomes a part of)
    const r = root(look, j), k = r !== j && c.wide < NARROW && corner[r].wide > c.wide * 2.2 ? 0 : c.area + 1e-9; let s = mix.get(r); if (!s) mix.set(r, s = { n: [0, 0, 0], c: [0, 0, 0, 0], k: 0 });
    s.k += k; for (let q = 0; q < 3; q++) s.n[q] += c.n[q] * k; for (let q = 0; q < 4; q++) s.c[q] += c.c[q] * k;
  });
  for (const s of mix.values()) { const l = Math.hypot(...s.n) || 1; s.n = s.n.map(v => v / l); s.c = s.c.map(v => v / s.k); }

  /* ---------- the surface: its pieces pushed together ---------- */
  const chart = self(N), of = j => root(chart, j); for (const t of tris) { const a = of(t.c[0]); chart[of(t.c[1])] = a; chart[of(t.c[2])] = a; }
  { // round and round becomes there and back
    const own = new Map(), all = new Map(); for (const [a, b] of join) if (of(a) === of(b)) { const d = [0, 1].map(q => Math.abs(corner[a].uv[q] - corner[b].uv[q])); if (d[0] + d[1] > .01) listOf(own, of(a)).push(d); }
    if (own.size) for (let j = 0; j < N; j++) if (own.has(of(j))) listOf(all, of(j)).push(j);
    for (const [r, d] of own) for (const q of [0, 1]) {
      const l = d.map(v => v[q]).sort((x, y) => x - y), L = l[l.length >> 1]; if (!(L > .01) || d.filter(v => Math.abs(v[q] - L) < L * .03 + .004 && v[1 - q] < .02 + L * .03).length < d.length * .7) continue;
      const m = all.get(r); let lo = 1e9, hi = -1e9; for (const j of m) { lo = Math.min(lo, corner[j].uv[q]); hi = Math.max(hi, corner[j].uv[q]); } if (hi - lo > L * 1.04) continue;
      const turn = j => (corner[j].uv[q] - lo) / L, rows = new Map(); for (const j of m) { const t = Math.round(turn(j) * 200) / 200; if (t > .3 && t < .7) rows.set(t, (rows.get(t) || 0) + 1); }
      let mid = .5, best = 0; for (const [t, n] of rows) { const k = n * (1 - Math.abs(t - .5) * 1.6); if (k > best) { best = k; mid = t; } }
      let over = 0, sum = 0; const inside = new Set(m); for (const t of tris) if (inside.has(t.c[0])) { const s = t.c.map(j => turn(j) - mid); sum += t.area; if (Math.min(...s) < -.02 && Math.max(...s) > .02) over += t.area; } if (over > sum * .06) continue;   // (it must turn about where corners are)
      for (const j of m) { const t = turn(j); corner[j].uv[q] = lo + L / 2 * (t <= mid ? t / mid : (1 - t) / (1 - mid)); } break;
    }
  }
  const borders = new Map(); for (const [a, b] of join) { const x = of(a), y = of(b); if (x === y) continue; const k = Math.min(x, y) * N + Math.max(x, y); let e = borders.get(k); if (!e) borders.set(k, e = { x: Math.min(x, y), y: Math.max(x, y), d: [] }); const [A, B] = x < y ? [a, b] : [b, a]; e.d.push([corner[A].uv[0] - corner[B].uv[0], corner[A].uv[1] - corner[B].uv[1]]); }
  const meets = []; for (const e of borders.values()) { // how far to push: what brings most of the border together
    let best = null; const some = e.d.length > 60 ? e.d.filter((_, i) => i % Math.ceil(e.d.length / 60) === 0) : e.d;
    for (const [u, v] of some) { let m = 0, su = 0, sv = 0; for (const [p, q] of e.d) { const k = Math.max(0, 1 - Math.hypot(p - u, q - v) / .06); m += k; su += p * k; sv += q * k; } if (!best || m > best.m) best = { m, u: su / m, v: sv / m }; } meets.push({ x: e.x, y: e.y, ...best });
  }
  meets.sort((a, b) => b.m - a.m); const tree = new Map(), up = j => { let u = 0, v = 0; while (tree.has(j)) { const t = tree.get(j); u += t.u; v += t.v; j = t.to; } return [j, u, v]; };
  for (const e of meets) { const [x, xu, xv] = up(e.x), [y, yu, yv] = up(e.y); if (x !== y) tree.set(y, { to: x, u: e.u + xu - yu, v: e.v + xv - yv }); }
  const U = corner.map((c, j) => { const [, u, v] = up(of(j)); return [c.uv[0] + u, c.uv[1] + v]; });

  /* ---------- what is left between them stretched away ---------- */
  // How much a triangle's surface is stretched, the most and the least of it (its two singular values).
  const flat = tris.map(t => { const [a, b, c] = t.c.map(j => corner[j].p), e = sub(b, a), f = sub(c, a), l = Math.hypot(...e), x = e.map(v => v / l); return [l, dot(f, x), dot(f, cross(t.n, x))]; });
  const stretch = (k, a, b, c) => { const [l, p, q] = flat[k], xx = (b[0] - a[0]) / l, yx = (b[1] - a[1]) / l, xy = (c[0] - a[0] - xx * p) / q, yy = (c[1] - a[1] - yx * p) / q, Q = Math.hypot(xx + yy, yx - xy) / 2, R = Math.hypot(xx - yy, yx + xy) / 2; return [Q + R, Math.abs(Q - R)]; };
  const was = tris.map((t, k) => stretch(k, ...t.c.map(j => U[j]))), cut = new Set(), ROUNDS = 5; let to, X;
  for (let round = 0; round < ROUNDS; round++) {
    to = self(N); for (const [a, b] of join) if (!cut.has(a)) { const x = root(to, a), y = root(to, b); if (x !== y) to[x] = y; } for (let j = 0; j < N; j++) to[j] = root(to, j);
    X = U.map(u => u.slice()); const sum = new Map(); corner.forEach((c, j) => { let s = sum.get(to[j]); if (!s) sum.set(to[j], s = [0, 0, 0]); const k = c.area + 1e-9; s[0] += U[j][0] * k; s[1] += U[j][1] * k; s[2] += k; }); for (const [r, s] of sum) X[r] = [s[0] / s[2], s[1] / s[2]];
    const links = new Map(); for (const t of tris) { if (to[t.c[0]] === to[t.c[1]] || to[t.c[1]] === to[t.c[2]] || to[t.c[2]] === to[t.c[0]]) continue; const w = Math.min(4, t.wide / Math.sqrt(t.area)) * Math.max(.02, Math.min(1, t.wide / NARROW)); for (let q = 0; q < 3; q++) { const a = t.c[q], b = t.c[(q + 1) % 3], du = U[b][0] - U[a][0], dv = U[b][1] - U[a][1]; listOf(links, to[a]).push(to[b], -du, -dv, w); listOf(links, to[b]).push(to[a], du, dv, w); } }
    let near = new Set(); for (const [a, b] of join) if (to[a] === to[b]) near.add(to[a]); const seams = near;
    for (let h = 0; h < 9; h++) { const more = new Set(near); for (const x of near) { const l = links.get(x); if (l) for (let i = 0; i < l.length; i += 4) more.add(l[i]); } near = more; }     // (only near a seam does anything move)
    for (let turn = 0; turn < 60; turn++) for (const x of near) { const l = links.get(x); if (!l) continue; let u = 0, v = 0, k = 0; for (let i = 0; i < l.length; i += 4) { const y = X[l[i]], w = l[i + 3]; u += (y[0] + l[i + 1]) * w; v += (y[1] + l[i + 2]) * w; k += w; } X[x][0] += (u / k - X[x][0]) * 1.5; X[x][1] += (v / k - X[x][1]) * 1.5; }
    if (round === ROUNDS - 1) break; let more = false;
    tris.forEach((t, k) => {
      if (t.wide < NARROW * .6 || !t.c.some(j => seams.has(to[j]))) return; const [hi, lo] = stretch(k, ...t.c.map(j => X[to[j]])), slack = Math.min(4, 1.4 + .12 / t.wide); if (hi <= Math.max(was[k][0], 1) * slack && lo >= Math.min(was[k][1], 1) / slack) return;
      for (const j of t.c) for (const o of here[corner[j].place]) if (to[o] === to[j] && look[o] !== o && !cut.has(o)) { cut.add(o); more = true; }
    });
    if (!more) break;
  }

  /* ---------- written out ---------- */
  const o = { p: [], n: [], uv: [], c: [], w: [], i: [] }, made = new Map();
  for (const t of tris) for (const j of t.c) {
    const l = root(look, j), k = to[j] * N + l; let v = made.get(k);
    if (v === undefined) { made.set(k, v = o.p.length / 3); const s = mix.get(l); o.p.push(...corner[j].p); o.n.push(...s.n); o.uv.push(X[to[j]][0] / tile, X[to[j]][1] / tile); o.c.push(...s.c); o.w.push(corner[l].w); } o.i.push(v);
  }
  return o;
}
const done = new WeakSet();
export function finish(shape) {
  if (done.has(shape)) return shape; done.add(shape);
  for (const [layer, g] of shape.groups) { const o = close(g, TILE[layer] || 1), k = LIGHTER[layer]; if (k) for (let v = 0; v < o.c.length; v++) if (v % 4 < 3) o.c[v] = k[0] * Math.max(0, o.c[v]) ** k[1]; shape.groups.set(layer, o); }
  return shape;
}
export const build = parts => kitBuild(Object.fromEntries(Object.entries(parts).map(([name, make]) => [name, async () => { const made = await make(); return Array.isArray(made) ? made.map(finish) : finish(made); }])));
